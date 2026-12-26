import { goreKillSound, gorePieceLandedSound } from "../audio/animationSoundHooks";
import type * as Phaser from "phaser";
import { MAX_PLAYERS, ZOMBIE_POOL_CAPACITY, buildingStats, consumableIds, footprint, type Balance, type Box, type BuildingRotation, type SimEvent, type World } from "@topdown/shared";
import { tvSound } from "../audio/ears";
import { playSfx, playSfxAt, playSfxHere, playTeammateReload, playTeammateSfxAt, playWeaponReload, reloadNeedsReadyClick, stopTeammateReload, stopWeaponReload, type SfxName } from "../audio/placeholderSfx";
import type { ZombieView } from "./ZombieView";
import { GAME_MUZZLE_R, MUZZLE_R } from "./city/survivorPose";
import { blastLengthFor, fireSfxFor, meleeHitSfxFor, muzzleScaleFor, swingLookFor } from "./weaponLook";
import { MateMeleeSounds, MeleeSoundGate } from "./meleeSound";
import { ChainsawCutFx, SPARK_BLOOD, SPARK_STEEL, SawClock, SparkPool, countInArc } from "./meleeFx";
import { fxAtlasReady } from "./fx/fxAtlases";
import { fxLow } from "./fx/fxQuality";
import { GunfireFx } from "./GunfireFx";
import { GUNFIRE_FAMILY } from "./gunFx";

const SPLAT_CAP = 200;
const SPLAT_FADE_MS = 10_000;
const SPLAT_RADIUS_M = 0.35;
const PUFF_MS = 200;
const MUZZLE_MS = 50;
const SWING_MS = 120;
const SWING_COLOR = 0xe8eef2;
const SWING_ALPHA = 0.35;
const DEG_TO_RAD = Math.PI / 180;
const BLOOD = 0x5a0f0f;
/** Story 3.5: building debris. */
const DEBRIS = 0x8b5a2b;
const DEBRIS_PUFFS = 6;
const DEBRIS_MS = 450;
/** Story 3.7: a green ring that grows from the repaired building's centre. */
const REPAIR_COLOR = 0x7cff8a;
const REPAIR_RING_M = 0.6;
const REPAIR_MS = 450;
/** Story 5.20 (ux-spec §10): a sold building's footprint lifts 0.15 m and fades in 200 ms. */
const SOLD_FILL = 0xe8dcc0;
const SOLD_ALPHA = 0.55;
const SOLD_LIFT_M = 0.15;
const SOLD_MS = 200;
/** Story 5.14: the snap ring (m) and its time. */
const SNAP_RING_M = 0.45;
const SNAP_MS = 180;
/** Story 5.3: the Shotgun's blast cone (warm outer cone, brighter core), fading quickly. */
const BLAST_OUTER = 0xffc46b;
const BLAST_INNER = 0xfff1c4;
const BLAST_MS = 110;
/** Story 5.2: the Fire Axe's heavy arc (wider fade, a warm smear on the leading edge). */
const AXE_SWING_MS = 200;
const AXE_FILL = 0xf2e6dc;
const AXE_FILL_ALPHA = 0.3;
const AXE_EDGE = 0xffd2b8;
const AXE_EDGE_M = 0.22;
/** Story 5.2: the Chainsaw's faint standing wedge (refreshed every 0.1 s while it cuts) and its sparks. */
const SAW_FILL = 0xffc98a;
const SAW_FILL_ALPHA = 0.16;
const SAW_SWING_MS = 140;
const SPARK_STEEL_COLOR = 0xffe2a0;
const SPARK_BLOOD_COLOR = 0x8a1010;
const SPARK_M = 0.1;

/**
 * The client-side event dispatcher for effects: hit flashes, blood splats, death puffs, muzzle
 * flashes, melee swing arcs and placeholder sounds. GameScene drains events once per frame and passes each one here.
 */
/** Story 9.10: a one-off sound older than this (a woken tab's backlog) stays silent. */
const STALE_SOUND_S = 1;

export class FxView {
  private readonly splats: Phaser.GameObjects.Arc[] = [];
  private nextSplat = 0;
  private readonly puffs: Phaser.GameObjects.Arc[] = [];
  private readonly flashes: Phaser.GameObjects.Arc[] = [];
  private readonly swings: Phaser.GameObjects.Graphics[] = [];
  /** Story 5.3: pooled blast cones (a few at most: 4 Shotguns × 1.2 shots/s × 0.11 s). */
  private readonly blasts: Phaser.GameObjects.Graphics[] = [];
  private readonly debrisPuffs: Phaser.GameObjects.Arc[] = [];
  private readonly box: Box = { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  private bal: Balance | null = null;
  /** Story 3.5: for building footprints (set by GameScene with the host's World balance). Story 9.16: setting it
   * makes the photoreal look for the run when the `gunfire` atlas was ready at this view's creation. */
  get balance(): Balance | null {
    return this.bal;
  }
  set balance(b: Balance | null) {
    this.bal = b;
    if (b && this.atlasReady && !this.photo) {
      this.photo = GunfireFx.create(this.scene, b, ZOMBIE_POOL_CAPACITY, fxLow());
      const p = this.photo;
      if (p) {
        // Story 9.4: a dying body falls along its blood's direction; 9.5: gore's extra blood and the pieces' smears
        p.onKillDir = (id, dx, dy) => this.zombies.killDir(id, dx, dy);
        // Story 9.10b: and their sounds (the Axe's arm / the Chainsaw's cut with gore on; each piece landing)
        this.zombies.deaths.goreBlood = (x, y, dx, dy, kind, r, gore) => { p.goreBlood(x, y, dx, dy, kind, r, gore); if (gore) goreKillSound(kind, x, y); };
        this.zombies.deaths.smear = (x, y, rot) => { p.pieceSmear(x, y, rot); gorePieceLandedSound(x, y); };
      }
    }
  }
  /**
   * Story 9.16 (9.6 B2): the `gunfire` atlas was ready when this view was made for the run (asked once). True → the
   * photoreal looks (`photo`) for the whole run; false → today's effects below, for the whole run.
   */
  readonly atlasReady: boolean;
  /** Story 9.16: the photoreal gunfire, hits and blood (null: today's effects). */
  photo: GunfireFx | null = null;
  /** Story 14.4: sparks where zombie slot `id`'s shield stopped a bullet flying along (dirX, dirY) (`NewZombieFxView`). */
  shieldHit: ((id: number, dirX: number, dirY: number) => void) | null = null;
  /** Story 9.16: the direction of the Chainsaw swing being cut (its zombies get the lit flash). */
  private sawDx = 1;
  /** …and where it cuts. */
  private sawX = 0;
  private sawY = 0;
  private sawDy = 0;
  private readonly repairs: Phaser.GameObjects.Arc[] = [];
  /** Story 5.9: the upgrade ring. (Story 5.5: the mine blast is drawn by `ExplosionView` from `explosion.happened`, EX2.) */
  private readonly upgrades: Phaser.GameObjects.Arc[] = [];
  /** Story 5.20: lifting, fading footprints of sold buildings (pooled). */
  private readonly solds: Phaser.GameObjects.Rectangle[] = [];
  /** Story 5.14: bear-trap snap rings (pooled). */
  private readonly snaps: Phaser.GameObjects.Arc[] = [];
  /** Story 5.2: next swing Graphics to reuse once the pool is at `fx.maxSwingArcs` (oldest first). */
  private nextSwing = 0;
  /** Story 5.2: the Chainsaw's sparks (fixed pool, drawn into one Graphics per frame). */
  private sparks: SparkPool | null = null;
  private sparkGfx: Phaser.GameObjects.Graphics | null = null;
  /** Story 5.2: when each player's Chainsaw last cut (running frame, my rev loop). */
  saw: SawClock | null = null;
  /** Story 5.2: the drawn World (the mirror online): the zombies a Chainsaw cut flashes; set by GameScene. */
  world: Readonly<World> | null = null;
  /** Story 9.3 (MF-A, review L1): whether a player is drawn from the pose pictures now (set by GameScene). */
  posing: (playerId: string) => boolean = () => false;
  /** Story 9.5 review L1: online, whether a body circle is inside a live fire (molotov zone, street fire); null offline. */
  fireAt: ((x: number, y: number, r: number) => boolean) | null = null;
  /** Story 5.2 review M1: Chainsaw cuts flash the zombies in the arc and play the hit sound (no zombie.hit). */
  private readonly sawFx = new ChainsawCutFx(
    ZOMBIE_POOL_CAPACITY,
    (id) => (this.photo ? this.zombies.flashLit(id, this.sawDx, this.sawDy) : this.zombies.flash(id)),
    () => playSfxHere("zombie_hit", this.sawX, this.sawY),
  );

  /** Story 9.10: my last reload played its recording (its "reloaded" click is then part of it). */
  private reloadRecorded = false;
  /** Designer S4 b: my recorded reload ends before the reload: play the "reloaded" click at its end. */
  private reloadReadyClick = false;
  /** Story 9.10: my Machete / Fire Axe swing waits for this frame's hits (the hit clip plays alone). */
  private readonly melee = new MeleeSoundGate((name) => playSfx(name));
  /** Story 9.10a: teammates' Machete / Fire Axe swings wait for their frame's hits too (positional, their own voices). */
  private readonly mateMelee = new MateMeleeSounds(MAX_PLAYERS, (name, id, x, y) => playTeammateSfxAt(name, id, x, y));

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly zombies: ZombieView,
    private readonly localPlayerId: string,
    /** Story 3.6 review L2: the owner of a building id (the turret click plays only for mine or on screen). */
    private readonly buildingOwner: (buildingId: number) => string | undefined = () => undefined,
  ) {
    this.atlasReady = fxAtlasReady(scene, GUNFIRE_FAMILY);
    // Story 9.23 (RR2-N1): a nameless kill in a fire that a same-frame blast burst gets the blood its kill event held back
    zombies.deaths.fireBlast = (id, x, y, dx, dy, r) => {
      if (this.photo) this.photo.blastKilled(id, x, y, r, dx, dy);
      else this.splat(x, y);
    };
  }

  /**
   * Story 9.10 review M1: my Machete / Fire Axe swing hits a zombie on the drawn world (the mirror online, where my
   * server `zombie.hit` arrives RTT later than my local swing). Only for the weapons whose hit clip plays alone.
   */
  private swingHits(e: Extract<SimEvent, { type: "melee.swung" }>): boolean {
    if (this.world === null || meleeHitSfxFor(e.weapon) === null) return false;
    return countInArc(this.world, e.x, e.y, e.dirX, e.dirY, e.arcDeg, e.rangeM) > 0;
  }

  /**
   * Story 9.10a (designer S3 a): a teammate whose weapon sounds are heard: another player on the drawn world. Held players
   * (8.1: dropped / quiet) are not on the drawn world. No status check (review L1): the status is the latest patch while
   * events drain at the render tick (≥ 100 ms later), so a shot fired just before going down would lose its sound; the sim
   * only lets alive players fire (`combat/firing.ts`). My own shots never come back as a teammate's (online my server shots
   * are dropped: `NetSimHost.receiveEvents`).
   */
  private audibleMate(playerId: string): Readonly<{ x: number; y: number }> | null {
    if (playerId === this.localPlayerId || this.world === null) return null;
    return this.world.players.get(playerId) ?? null;
  }

  /** Mine; on a TV everybody's, each somebody's own (Story 16.6). */
  private myOwn(playerId: string | null | undefined): boolean {
    return playerId === this.localPlayerId || (tvSound() && typeof playerId === "string" && playerId !== "");
  }

  /** Story 16.6 (a TV): a cue of this survivor's own, from where they stand. */
  private atPlayer(name: SfxName, playerId: string): void {
    const p = this.world?.players.get(playerId);
    if (p) playSfxHere(name, p.x, p.y);
  }
  /** A TV: whose reload still needs its "ready" click (`reloadReadyClick`, for everyone). */
  private readonly readyClicks = new Set<string>();

  /** A building broke, there. */
  private brokeSound(e: Extract<SimEvent, { type: "building.destroyed" }>): void {
    const stats = this.bal ? buildingStats(this.bal, e.buildingType) : undefined;
    if (!stats) return playSfx("zombie_hit");
    const b = footprint(stats, e.gx, e.gy, (e.rot & 3) as BuildingRotation, this.box);
    playSfxHere("zombie_hit", (b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2);
  }

  /** Story 9.10a: a teammate's shot, from their muzzle (positional). */
  private mateFired(e: Extract<SimEvent, { type: "weapon.fired" }>): void {
    if (this.audibleMate(e.playerId) !== null) playTeammateSfxAt(fireSfxFor(e.weapon), e.playerId, e.x, e.y);
  }

  /** Story 9.10a: a teammate's swing (Machete / Fire Axe wait for their hits; the Chainsaw has no swing sound). */
  private mateSwung(e: Extract<SimEvent, { type: "melee.swung" }>): void {
    if (this.audibleMate(e.playerId) !== null) this.mateMelee.swung(e.playerId, e.weapon, e.x, e.y);
  }

  /** Story 9.10c: a teammate's grenade / molotov throw (the flick, then the swoosh) where they stand, in their 2 voices. */
  private mateThrew(playerId: string, cue: "weapon_grenade_throw" | "weapon_molotov_throw"): void {
    const mate = this.audibleMate(playerId);
    if (mate !== null) playTeammateSfxAt(cue, playerId, mate.x, mate.y);
  }

  handle(e: SimEvent): void {
    if (this.photo && this.handlePhoto(this.photo, e)) return;
    switch (e.type) {
      case "zombie.hit":
        this.zombies.flash(e.zombieId);
        playSfxHere("zombie_hit", e.x, e.y);
        this.melee.hitBy(e.sourceId, this.localPlayerId, e.weapon);
        this.mateMelee.hitBy(e.sourceId, e.weapon);
        break;
      case "zombie.shot_blocked": // Story 14.4 (its sound: `epic14EventSound`): he ducks behind the shield and it sparks; never the hit flash
        if ((e.ageS ?? 0) > STALE_SOUND_S) break;
        this.zombies.blocked(e.zombieId);
        this.shieldHit?.(e.zombieId, e.dirX, e.dirY);
        break;
      case "zombie.killed": {
        if (this.zombies.diedLying(e.zombieId, e.x, e.y)) break; // Story 15.2: a Sleeper shot where it lay: the kill pays, the body shows nothing
        this.zombies.fireKill(e.zombieId, e.weapon, e.x, e.y, this.fireAt); // review L1: online fire kills have no name
        const burnt = this.zombies.burnt(e.zombieId, e.weapon); // Story 9.5 (FD-A): a burnt kill sheds no blood
        this.zombies.killed(e.zombieId, e.weapon); // Story 9.4: its death animation (before its blood: the blood gives the direction)
        if (!burnt) this.splat(e.x, e.y);
        this.puff(e.x, e.y);
        break;
      }
      case "explosion.happened":
        this.zombies.explosion(e.x, e.y, e.radiusM); // Story 9.5: its nameless kills burst apart
        break;
      case "bloater.burst":
        this.zombies.explosion(e.x, e.y, this.bal?.zombies.types.bloater?.explodes?.blastRadiusM ?? 2.5);
        break;
      case "wave.ended":
        this.photo?.waveEnded(); // Story 9.5 (DC-200): the blood stays until the wave ends
        break;
      case "player.damaged":
        // Story 9.4 (AN-A): the biting zombie strikes when its bite lands (client only)
        if (e.tag === "zombie" && e.sourceZombieId >= 0) this.zombies.strike(e.sourceZombieId);
        break;
      case "spitter.spat":
        this.zombies.strike(e.zombieId); // Story 9.4 (AT-P): the release after the windup
        break;
      case "building.destroyed":
        this.debris(e.buildingId, e.buildingType, e.gx, e.gy, e.rot);
        this.brokeSound(e); // placeholder thud until Story 9's sounds
        break;
      case "weapon.fired": {
        const ahead = this.muzzleAheadM(e.weapon, e.playerId); // Story 9.3 (MF-A): at the drawn muzzle
        this.muzzle(e.x + e.dirX * ahead, e.y + e.dirY * ahead, muzzleScaleFor(e.weapon)); // Story 5.3: flash size and sound by weapon
        if (blastLengthFor(e.weapon) > 0) this.blast(e.x + e.dirX * ahead, e.y + e.dirY * ahead, e.dirX, e.dirY, e.weapon);
        if (e.playerId === this.localPlayerId) playSfx(fireSfxFor(e.weapon));
        else this.mateFired(e);
        break;
      }
      case "turret.fired": // Story 3.6 (online the host put the muzzle at its building; NaN = no building)
        if (Number.isFinite(e.x) && Number.isFinite(e.y)) {
          this.muzzle(e.x, e.y);
          // Review L2: the click only for my turrets or one in the camera's view.
          if (this.myOwn(this.buildingOwner(e.buildingId)) || this.scene.cameras.main.worldView.contains(e.x, e.y)) playSfxHere("turret_fire", e.x, e.y);
        }
        break;
      case "melee.swung": {
        // Story 5.2: the swing's look by weapon; every look draws exactly the sim's sector (F1).
        const look = swingLookFor(e.weapon);
        if (look === "saw") this.sawCut(e.playerId, e.x, e.y, e.dirX, e.dirY, e.arcDeg, e.rangeM, e.hits, e.ageS ?? 0);
        else this.swing(e.x, e.y, e.dirX, e.dirY, e.arcDeg, e.rangeM, look === "heavy");
        if (e.playerId === this.localPlayerId) this.melee.swung(e.weapon, this.swingHits(e));
        else this.mateSwung(e);
        break;
      }
      case "weapon.reload_started":
        // Story 9.10: the weapon's recorded reload over its reload time (Shotgun / Grenade Launcher once per round);
        // without its clip, today's two clicks (start now, the "reloaded" click at the end).
        if (e.playerId === this.localPlayerId) {
          const stats = this.world?.balance.weapons[e.weapon];
          this.reloadRecorded = playWeaponReload(e.weapon, e.reloadS, stats && "magazine" in stats ? stats.magazine : 0);
          if (!this.reloadRecorded) playSfx("weapon_reload_start");
          // designer S4 b: a recording shorter than the reload gets the "ready" click when the reload ends
          this.reloadReadyClick = this.reloadRecorded && reloadNeedsReadyClick(e.weapon, e.reloadS);
        } else {
          // Story 9.10a: a teammate's recorded reload where they stand (no procedural clicks, no "ready" click)
          const mate = this.audibleMate(e.playerId);
          const stats = this.world?.balance.weapons[e.weapon];
          if (mate !== null) {
            const played = playTeammateReload(e.weapon, e.playerId, mate.x, mate.y, e.reloadS, stats && "magazine" in stats ? stats.magazine : 0);
            // Story 16.6: on a TV it is somebody's own: the two clicks as on their phone (above)
            if (tvSound() && !played) playSfxHere("weapon_reload_start", mate.x, mate.y);
            if (tvSound() && (!played || reloadNeedsReadyClick(e.weapon, e.reloadS))) this.readyClicks.add(e.playerId);
            else this.readyClicks.delete(e.playerId);
          }
        }
        break;
      case "weapon.reloaded":
        if (e.playerId === this.localPlayerId && (!this.reloadRecorded || this.reloadReadyClick)) playSfx("weapon_reloaded");
        else if (this.readyClicks.delete(e.playerId)) this.atPlayer("weapon_reloaded", e.playerId);
        this.reloadRecorded = false;
        this.reloadReadyClick = false;
        break;
      case "weapon.swap_started": // Story 9.10 review L1: a swap cancels my reload: its recording stops with it
        if (e.playerId === this.localPlayerId) {
          stopWeaponReload();
          this.reloadReadyClick = false; // no "ready" click for a cancelled reload (its weapon.reloaded never comes)
        } else {
          this.readyClicks.delete(e.playerId);
          stopTeammateReload(e.playerId);
        } // Story 9.10a: a teammate's swap cuts their reload sound
        break;
      case "weapon.swapped": // Story 9.10: pulling the Chainsaw's cord when I take it out
        if (e.weapon !== "chainsaw") break;
        if (e.playerId === this.localPlayerId) playSfx("weapon_chainsaw_start");
        else if (tvSound()) this.atPlayer("weapon_chainsaw_start", e.playerId);
        break;
      case "consumable.used": { // Story 9.10: my grenade / molotov leaves my hand
        if (!this.world) break;
        const id = consumableIds(this.world.balance)[e.item];
        const cue = id === "grenades" ? "weapon_grenade_throw" : id === "molotovs" ? "weapon_molotov_throw" : null;
        if (cue === null) break;
        if (e.playerId === this.localPlayerId) playSfx(cue);
        else if ((e.ageS ?? 0) <= STALE_SOUND_S) this.mateThrew(e.playerId, cue); // Story 9.10c (review L1: not a woken tab's backlog)
        break;
      }
      case "molotov.ignited": // Story 9.10: the bottle smashes where it lands (positional; none for a woken tab's backlog)
        if ((e.ageS ?? 0) <= STALE_SOUND_S) playSfxAt("fx_molotov_smash", e.x, e.y);
        break;
      case "building.upgraded": // Story 5.9: a steel-blue ring and a clank
        this.upgraded(e.x, e.y);
        if (this.myOwn(e.playerId)) playSfxHere("building_upgraded", e.x, e.y);
        break;
      case "bear_trap.snapped": // Story 5.14: a short steel snap ring and a clang (rate-limited); closed/open is state
        this.snapped(e.x, e.y);
        playSfxHere("building_bear_trap_snap", e.x, e.y);
        break;
      case "building.sold": // Story 5.20: lift and fade for everyone; coins for the seller (the "+$N" is the HUD's)
        this.sold(e.buildingType, e.rot, e.x, e.y);
        if (this.myOwn(e.ownerId)) playSfxHere("building_sold", e.x, e.y);
        break;
      case "building.repaired":
        this.repaired(e.x, e.y);
        if (this.myOwn(e.playerId)) playSfxHere("building_repaired", e.x, e.y);
        break;
      default:
        break;
    }
  }

  /**
   * Story 9.16: the events the photoreal look draws (true = handled; sounds as today). Reloads and the rest fall
   * through to `handle`.
   */
  private handlePhoto(p: GunfireFx, e: SimEvent): boolean {
    switch (e.type) {
      case "zombie.hit":
        this.zombies.flashLit(e.zombieId, e.dirX, e.dirY);
        p.hit(e.zombieId, e.x, e.y, e.dirX, e.dirY);
        playSfxHere("zombie_hit", e.x, e.y);
        this.melee.hitBy(e.sourceId, this.localPlayerId, e.weapon);
        this.mateMelee.hitBy(e.sourceId, e.weapon);
        return true;
      case "zombie.killed": {
        if (this.zombies.diedLying(e.zombieId, e.x, e.y)) return true; // Story 15.2 (as above)
        this.zombies.fireKill(e.zombieId, e.weapon, e.x, e.y, this.fireAt); // review L1: online fire kills have no name
        const burnt = this.zombies.burnt(e.zombieId, e.weapon); // Story 9.5 (FD-A): the flame cauterises: no blood
        this.zombies.killed(e.zombieId, e.weapon); // Story 9.4: before the blood (it gives the death its direction)
        if (!burnt) p.killed(e.zombieId, e.x, e.y, e.weapon, this.world);
        return true;
      }
      case "building.destroyed":
        p.destroyed(e.buildingId, e.buildingType, e.gx, e.gy, e.rot);
        this.brokeSound(e);
        return true;
      case "weapon.fired": {
        const ahead = this.muzzleAheadM(e.weapon, e.playerId); // Story 9.3 (MF-A): flash, light and smoke at the drawn muzzle
        p.fired(e.x + e.dirX * ahead, e.y + e.dirY * ahead, e.dirX, e.dirY, e.weapon, muzzleScaleFor(e.weapon)); // SG-G: the shotgun's bloom replaces flash + cone
        if (e.playerId === this.localPlayerId) playSfx(fireSfxFor(e.weapon));
        else this.mateFired(e);
        return true;
      }
      case "turret.fired":
        if (Number.isFinite(e.x) && Number.isFinite(e.y)) {
          p.turret(e.x, e.y, e.dirX, e.dirY);
          if (this.myOwn(this.buildingOwner(e.buildingId)) || this.scene.cameras.main.worldView.contains(e.x, e.y)) playSfxHere("turret_fire", e.x, e.y);
        }
        return true;
      case "melee.swung": {
        const look = swingLookFor(e.weapon);
        if (look === "saw") this.sawCut(e.playerId, e.x, e.y, e.dirX, e.dirY, e.arcDeg, e.rangeM, e.hits, e.ageS ?? 0);
        else p.swing(e.x, e.y, e.dirX, e.dirY, e.arcDeg, e.rangeM, look === "heavy");
        if (e.playerId === this.localPlayerId) this.melee.swung(e.weapon, this.swingHits(e));
        else this.mateSwung(e);
        return true;
      }
      case "building.upgraded":
        p.upgraded(this.world, e.buildingId, e.x, e.y);
        if (this.myOwn(e.playerId)) playSfxHere("building_upgraded", e.x, e.y);
        return true;
      case "bear_trap.snapped":
        p.snapped(e.x, e.y);
        playSfxHere("building_bear_trap_snap", e.x, e.y);
        return true;
      case "building.sold":
        p.sold(e.buildingType, e.rot, e.x, e.y);
        if (this.myOwn(e.ownerId)) playSfxHere("building_sold", e.x, e.y);
        return true;
      case "building.repaired":
        p.repaired(this.world, e.buildingId, e.x, e.y);
        if (this.myOwn(e.playerId)) playSfxHere("building_repaired", e.x, e.y);
        return true;
      default:
        return false;
    }
  }

  /** Story 9.16 (SG-G): a pellet stopped at (x, y) (ProjectileView): a dust kick there (photoreal look only). */
  pelletEnded(x: number, y: number): void {
    this.photo?.pelletEnded(x, y);
  }

  private splat(x: number, y: number): void {
    // Ring buffer of decals: the oldest is reused once the cap is reached (memory stays flat).
    let s = this.splats[this.nextSplat];
    if (!s) {
      s = this.scene.add.circle(0, 0, SPLAT_RADIUS_M, BLOOD).setDepth(1);
      this.splats[this.nextSplat] = s;
    }
    this.nextSplat = (this.nextSplat + 1) % SPLAT_CAP;
    this.scene.tweens.killTweensOf(s);
    s.setPosition(x, y).setAlpha(0.85).setVisible(true);
    this.scene.tweens.add({ targets: s, alpha: 0, duration: SPLAT_FADE_MS, onComplete: () => s.setVisible(false) });
  }

  /**
   * Story 9.3 (MF-A, designer 2026-12-05): how far ahead of the sim's shot point (radius + 0.1 m = 1.25 r) the held
   * weapon's drawn muzzle is (m). Visual only: the shot itself keeps the sim's origin.
   */
  private muzzleAheadM(weapon: string, playerId: string): number {
    if (!this.posing(playerId)) return 0; // review L1: today's body + gun (the fallback) keeps today's flash point
    const m = MUZZLE_R[weapon];
    const r = this.balance?.player.radiusM ?? 0;
    return m === undefined ? 0 : (m - GAME_MUZZLE_R) * r;
  }

  private take(pool: Phaser.GameObjects.Arc[], radius: number, color: number, depth: number): Phaser.GameObjects.Arc {
    const free = pool.find((o) => !o.visible);
    if (free) return free;
    const o = this.scene.add.circle(0, 0, radius, color).setDepth(depth).setVisible(false);
    pool.push(o);
    return o;
  }

  private puff(x: number, y: number): void {
    const p = this.take(this.puffs, 0.3, 0x8a1c1c, 6);
    p.setPosition(x, y).setScale(0.5).setAlpha(0.8).setVisible(true);
    this.scene.tweens.add({ targets: p, scale: 1.4, alpha: 0, duration: PUFF_MS, onComplete: () => p.setVisible(false) });
  }

  /** Story 3.5: a building broke: a few wood-coloured puffs around its centre (pooled). */
  private debris(id: number, type: string, gx: number, gy: number, rot: number): void {
    const stats = this.balance ? buildingStats(this.balance, type) : undefined;
    if (!stats) return;
    const b = footprint(stats, gx, gy, rot, this.box); // grid → metres: the one shared helper
    const x = (b.minX + b.maxX) / 2;
    const y = (b.minY + b.maxY) / 2;
    for (let k = 0; k < DEBRIS_PUFFS; k++) {
      const p = this.take(this.debrisPuffs, 0.22, DEBRIS, 6);
      const a = (k / DEBRIS_PUFFS) * Math.PI * 2 + id;
      p.setPosition(x + Math.cos(a) * 0.5, y + Math.sin(a) * 0.3).setScale(0.6).setAlpha(0.9).setVisible(true);
      this.scene.tweens.add({ targets: p, x: x + Math.cos(a) * 1.3, y: y + Math.sin(a) * 0.9, scale: 1.3, alpha: 0, duration: DEBRIS_MS, onComplete: () => p.setVisible(false) });
    }
  }

  /** Story 5.20: the sold footprint (centre x, y; size from its type and rotation) rises and fades (pooled). */
  private sold(type: string, rot: number, x: number, y: number): void {
    const stats = this.balance ? buildingStats(this.balance, type) : undefined;
    if (!stats) return;
    const b = footprint(stats, 0, 0, rot, this.box);
    let r = this.solds.find((o) => !o.visible);
    if (!r) {
      r = this.scene.add.rectangle(0, 0, 1, 1, SOLD_FILL).setDepth(6).setVisible(false);
      this.solds.push(r);
    }
    const rect = r;
    rect.setSize(b.maxX - b.minX, b.maxY - b.minY).setPosition(x, y).setAlpha(SOLD_ALPHA).setVisible(true);
    this.scene.tweens.add({ targets: rect, y: y - SOLD_LIFT_M, alpha: 0, duration: SOLD_MS, onComplete: () => rect.setVisible(false) });
  }

  private muzzle(x: number, y: number, scale = 1): void {
    const m = this.take(this.flashes, 0.18, 0xffe9a8, 9);
    m.setPosition(x, y).setScale(scale).setAlpha(1).setVisible(true);
    this.scene.tweens.add({ targets: m, alpha: 0, duration: MUZZLE_MS, onComplete: () => m.setVisible(false) });
  }

  /** Story 5.9: a pooled steel-blue ring at an upgraded building. */
  /** Story 5.14: the jaws closing: a small fast white-steel ring pulled IN (pooled with the upgrade rings' list type). */
  private snapped(x: number, y: number): void {
    let r = this.snaps.find((o) => !o.visible);
    if (!r) {
      r = this.scene.add.circle(0, 0, SNAP_RING_M).setStrokeStyle(0.08, 0xe8ecef, 1).setDepth(9).setVisible(false);
      this.snaps.push(r);
    }
    const ring = r;
    ring.setPosition(x, y).setScale(1.6).setAlpha(0.9).setVisible(true);
    this.scene.tweens.add({ targets: ring, scale: 0.5, alpha: 0, duration: SNAP_MS, onComplete: () => ring.setVisible(false) });
  }

  private upgraded(x: number, y: number): void {
    let r = this.upgrades.find((o) => !o.visible);
    if (!r) {
      r = this.scene.add.circle(0, 0, REPAIR_RING_M).setStrokeStyle(0.12, 0x90caf9, 1).setDepth(9).setVisible(false);
      this.upgrades.push(r);
    }
    const ring = r;
    ring.setPosition(x, y).setScale(0.4).setAlpha(1).setVisible(true);
    this.scene.tweens.add({ targets: ring, scale: 2.4, alpha: 0, duration: REPAIR_MS, onComplete: () => ring.setVisible(false) });
  }

  /**
   * Story 5.3: a pellet gun's blast: a warm cone over the weapon's spread from the muzzle, fading in
   * `BLAST_MS` (the 8 pellet streaks live ~2 ticks; the cone makes the spray readable). Pooled Graphics.
   */
  private blast(x: number, y: number, dirX: number, dirY: number, weapon: string): void {
    const w = this.balance?.weapons[weapon];
    const spreadDeg = w?.kind === "gun" ? w.spreadDeg : 30;
    let g = this.blasts.find((o) => !o.visible);
    if (!g) {
      g = this.scene.add.graphics().setDepth(8.6).setVisible(false);
      this.blasts.push(g);
    }
    const graphics = g;
    const facing = Math.atan2(dirY, dirX);
    const half = (spreadDeg / 2) * DEG_TO_RAD;
    const len = blastLengthFor(weapon);
    graphics.clear();
    graphics.fillStyle(BLAST_OUTER, 0.18);
    graphics.slice(0, 0, len, facing - half, facing + half, false);
    graphics.fillPath();
    graphics.fillStyle(BLAST_INNER, 0.4);
    graphics.slice(0, 0, len * 0.45, facing - half * 0.7, facing + half * 0.7, false);
    graphics.fillPath();
    graphics.setPosition(x, y).setAlpha(1).setVisible(true);
    this.scene.tweens.add({ targets: graphics, alpha: 0, duration: BLAST_MS, onComplete: () => graphics.setVisible(false) });
  }

  /** Story 3.7: a pooled green ring at a repaired building (stroke only, grows and fades). */
  private repaired(x: number, y: number): void {
    let r = this.repairs.find((o) => !o.visible);
    if (!r) {
      r = this.scene.add.circle(0, 0, REPAIR_RING_M).setStrokeStyle(0.1, REPAIR_COLOR, 1).setDepth(9).setVisible(false);
      this.repairs.push(r);
    }
    const ring = r;
    ring.setPosition(x, y).setScale(0.4).setAlpha(1).setVisible(true);
    this.scene.tweens.add({ targets: ring, scale: 2, alpha: 0, duration: REPAIR_MS, onComplete: () => ring.setVisible(false) });
  }

  /**
   * A pooled swing Graphics: a hidden one, else a new one up to `controls.json › fx.maxSwingArcs`
   * (Story 5.2, brief line 12), else the oldest is reused.
   */
  private takeSwing(): Phaser.GameObjects.Graphics {
    const free = this.swings.find((o) => !o.visible);
    if (free) return free;
    const cap = this.balance?.controls.fx.maxSwingArcs ?? 1;
    if (this.swings.length < cap) {
      const g = this.scene.add.graphics().setDepth(7).setVisible(false);
      this.swings.push(g);
      return g;
    }
    const g = this.swings[this.nextSwing % this.swings.length] as Phaser.GameObjects.Graphics;
    this.nextSwing = (this.nextSwing + 1) % this.swings.length;
    this.scene.tweens.killTweensOf(g);
    return g;
  }

  /**
   * Translucent arc wedge for a melee swing: a pooled Graphics, redrawn only on the swing, then hidden.
   * Story 5.2: `heavy` (the Fire Axe): denser, slower to fade, with a warm smear along the arc's rim.
   */
  private swing(x: number, y: number, dirX: number, dirY: number, arcDeg: number, rangeM: number, heavy = false, fill = SWING_COLOR, alpha = SWING_ALPHA, ms = SWING_MS): void {
    const graphics = this.takeSwing();
    const facing = Math.atan2(dirY, dirX);
    const half = (arcDeg / 2) * DEG_TO_RAD;
    graphics.clear();
    graphics.fillStyle(heavy ? AXE_FILL : fill, heavy ? AXE_FILL_ALPHA : alpha);
    graphics.slice(0, 0, rangeM, facing - half, facing + half, false);
    graphics.fillPath();
    if (heavy) {
      graphics.lineStyle(AXE_EDGE_M, AXE_EDGE, 0.55);
      graphics.beginPath();
      graphics.arc(0, 0, rangeM - AXE_EDGE_M / 2, facing - half, facing + half, false);
      graphics.strokePath();
    }
    graphics.setPosition(x, y).setAlpha(1).setVisible(true);
    this.scene.tweens.add({ targets: graphics, alpha: 0, duration: heavy ? AXE_SWING_MS : ms, onComplete: () => graphics.setVisible(false) });
  }

  /**
   * Story 5.2: one Chainsaw tick: the faint 60° wedge (the sim's sector), sparks at the blade tip and
   * blood when it cut someone (`hits` from the server; my own online swings count the drawn zombies).
   */
  private sawCut(playerId: string, x: number, y: number, dirX: number, dirY: number, arcDeg: number, rangeM: number, hits: number | undefined, ageS = 0): void {
    if (!this.photo) this.swing(x, y, dirX, dirY, arcDeg, rangeM, false, SAW_FILL, SAW_FILL_ALPHA, SAW_SWING_MS);
    if (ageS <= STALE_SOUND_S) this.saw?.swung(playerId, this.scene.time.now); // 9.10c review L1: no rev blip from a woken tab's backlog
    const fx = this.balance?.controls.fx;
    if (!fx) return;
    if (!this.sparks) this.sparks = new SparkPool(fx.maxChainsawSparks, fx.chainsawSparkMs);
    this.sawDx = dirX;
    this.sawDy = dirY;
    this.sawX = x;
    this.sawY = y;
    const cut = this.sawFx.cut(this.world, hits, x, y, dirX, dirY, arcDeg, rangeM);
    this.photo?.sawCut(playerId, x, y, dirX, dirY, arcDeg, rangeM, cut);
    const tipM = rangeM * 0.75;
    const tx = x + dirX * tipM;
    const ty = y + dirY * tipM;
    this.sparks.spawn(tx, ty, dirX, dirY, cut > 0 ? fx.chainsawSparksPerHit : fx.chainsawSparksPerMiss, SPARK_STEEL);
    if (cut > 0) this.sparks.spawn(tx, ty, dirX, dirY, Math.ceil(fx.chainsawSparksPerHit / 2), SPARK_BLOOD);
  }

  private steelSparks(x: number, y: number, dirX: number, dirY: number): void {
    const fx = this.balance?.controls.fx;
    if (!fx) return;
    if (!this.sparks) this.sparks = new SparkPool(fx.maxChainsawSparks, fx.chainsawSparkMs);
    this.sparks.spawn(x, y, dirX, dirY, fx.chainsawSparksPerMiss, SPARK_STEEL);
  }

  /** Story 5.2: once per frame: moves the sparks and redraws them into one Graphics (no objects per spark). */
  update(deltaMs: number): void {
    this.mateMelee.flush(); // Story 9.10a
    this.melee.flush(); // after this frame's events (GameScene calls update once the event batch is handled)
    const sp = this.sparks;
    const photo = this.photo;
    if (photo) {
      photo.update(deltaMs);
      if (sp) {
        sp.update(deltaMs);
        photo.drawSparks(sp);
      }
      return;
    }
    if (!sp) return;
    const live = sp.update(deltaMs);
    if (!this.sparkGfx) this.sparkGfx = this.scene.add.graphics().setDepth(8.8);
    const g = this.sparkGfx;
    g.clear();
    if (live === 0) return;
    for (let k = 0; k < sp.cap; k++) {
      if ((sp.lifeMs[k] as number) <= 0) continue;
      g.fillStyle(sp.kind[k] === SPARK_BLOOD ? SPARK_BLOOD_COLOR : SPARK_STEEL_COLOR, sp.alpha(k));
      g.fillRect((sp.x[k] as number) - SPARK_M / 2, (sp.y[k] as number) - SPARK_M / 2, SPARK_M, SPARK_M);
    }
  }

  /** Story 5.2: live sparks (tests, the stress check). */
  get liveSparks(): number {
    const sp = this.sparks;
    if (!sp) return 0;
    let n = 0;
    for (let k = 0; k < sp.cap; k++) if ((sp.lifeMs[k] as number) > 0) n++;
    return n;
  }

  destroy(): void {
    this.sparkGfx?.destroy();
    this.sparkGfx = null;
    this.sparks = null;
    this.saw?.dispose();
    this.photo?.destroy();
    this.photo = null;
    // Story 9.16: the sold footprints and snap rings were never destroyed (fixed in passing)
    for (const o of [...this.splats, ...this.puffs, ...this.flashes, ...this.swings, ...this.blasts, ...this.debrisPuffs, ...this.repairs, ...this.upgrades, ...this.solds, ...this.snaps]) o.destroy();
    this.solds.length = 0;
    this.blasts.length = 0;
    this.debrisPuffs.length = 0;
    this.splats.length = 0;
    this.puffs.length = 0;
    this.flashes.length = 0;
    this.swings.length = 0;
    this.repairs.length = 0;
    this.upgrades.length = 0;
    this.snaps.length = 0;
  }
}
