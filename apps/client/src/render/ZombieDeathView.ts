import { offSplit, toMiddle2 } from "./split/offSplit";
import * as Phaser from "phaser";
import { ZOMBIE_TYPES, type ZombieTypeId } from "@topdown/shared";
import { charReady, needSheet } from "./city/charactersAtlas";
import { ATLAS_FX, FX_DUST } from "./city/spriteAtlas";
import { PLAN } from "./newZombiePlan";
import { ANIM_FRAMES, animFrame, animSheetFor } from "./city/zombieAnimFrames";
import { NEW_ZOMBIE_LOOKS, isNewZombie } from "./city/newZombieFrames";
import { emptyBag } from "./newZombiePlan";
import {
  BRUTE_DUST_S,
  SKIN_AT_S,
  SKIN_FRAME,
  SKIN_IN_S,
  SKIN_THROW_M,
  PIECE_SLIDE_S,
  flightAt,
  goreBody,
  goreDeathAt,
  goreFlights,
  halvesAt,
  isHeavy,
  killKindOf,
  newFlight,
  newSample,
  pieceIndex,
  settledS,
  type GoreBody,
  type KillKind,
  type PieceFlight,
} from "./zombieAnimPlan";

/** Story 9.4 (layer order, page): a dying body is drawn under every living zombie (the Crawler, lowest, is 4.5). */
export const DYING_DEPTH = 4.4;
/** Pieces lying on the street: over the blood and a body that fell first, under the living. */
export const LANDED_PIECE_DEPTH = 4.42;
/** Story 9.5: pieces in the air, with 9.16's bits: over every body, living or dead, until they land. */
export const FLYING_PIECE_DEPTH = 6.1;
/** GL-A: when no more than this many slots are free, the oldest piece starts fading early (review L1). */
const EARLY_FADE_FREE = 2;
/** GL-A: a piece lies this long, then sinks and fades over `PIECE_FADE_MS`. */
export const PIECE_REST_MS = 15_000;
export const PIECE_FADE_MS = 1_500;
/** The Brute's chest lands this far ahead of where it stood (m): its fall dust starts there. */
const BRUTE_CHEST_M = 0.9;
/** Story 14.4 (the approved plan): the Riot zombie's own fall: a puff to either side of his chest, sliding out. */
const RIOT_DUST = Object.freeze({ side: 0.45, out: 0.25, w: 0.64, alpha: 0.3, inMs: 30, ms: 500 });
/** Under the dying body (4.4), over the blood: dust pushed out along the ground (FX 5 BD-R). */
export const FALL_DUST_DEPTH = 4.35;
/**
 * The Brute's fall dust (the page's numbers): `n` soft puffs fanned ±1.1 rad ahead, pushed 0.3 → 1.1 m out, 0.5 → 1.2 m
 * wide, alpha 0.42 fading to 0 over 0.6 s; drawn with the Behemoth's dust texture (`FX_DUST`, BD-R's soft disc) in its
 * grey. `?fx=low`: half the puffs.
 */
export const FALL_DUST = Object.freeze({ n: 6, fan: 0.45, d0: 0.3, d1: 1.1, w0: 0.5, w1: 1.2, alpha: 0.42, inMs: 50, ms: 600, tint: 0x8a8580 });
/**
 * DE-P-A: a dead Spitter's last drool, a dark wet olive stain with no glow (dead acid: never the AC-N zone), growing
 * to 0.45 × 0.26 m from 0.4 s to 0.9 s just downrange of its head; it lies like the pieces (GL-A). Ground: with the blood.
 */
export const DROOL = Object.freeze({ atS: 0.4, growMs: 500, w: 0.45, aspect: 0.57, alpha: 0.8, tint: 0x242816, ahead: 0.17, depth: 1.3 });
/** Story 9.5 (FD-A): the soot mark where a burnt body lay (1.1 m for a Walker, × radius / 0.35), grown over 0.6 s. */
export const SOOT = Object.freeze({ ahead: 0.22, w: 1.1, aspect: 0.8, alpha: 0.6, growMs: 600, tint: 0x0e0c0a });
/** FD-A: 3 smoke wisps (one every 0.2 s) rising off the charred body, 1.4 s each, drifting 0.35 m and growing 0.4 → 1.24 m. */
export const SMOKE = Object.freeze({ n: 3, everyMs: 200, ms: 1400, w0: 0.4, w1: 1.24, alpha: 0.35, inMs: 80, tint: 0x3a3836, depth: 8.5 });
/** A kill this far outside the camera's view (m) plays no death (it is not seen). */
const VIEW_MARGIN_M = 2;
/** A blast reaches a body this far past its radius (the zombie's radius: the sim tests overlap). */
const BLAST_SLACK_M = 0.7;

/** What the dying zombie looked like the frame it died (`ZombieView.killed` fills it). */
export interface DeathStart {
  type: ZombieTypeId;
  variant: number;
  x: number;
  y: number;
  /** Its heading (rad): a pitch falls forward along it. */
  rot: number;
  /** Story 15.8: it was drawn the other way round (`flipY`). */
  mirror?: boolean;
  /** Its radius (m): the pictures' size. */
  radiusM: number;
  /** The picture it showed (sheet + frame) and that picture's side (m): the death starts from it. */
  standSheet: string;
  standFrame: string;
  standSide: number;
  /** A Spitter's glow frame of that picture (null: none). */
  glowFrame: string | null;
  /** Story 9.5: the kill's weapon (`zombie.killed.weapon`; "" online for consumables and hazards). */
  weapon: string;
  /** It was burning when it died (FD-A for a kill with no gun or blade). */
  burning: boolean;
  /** Re-review RR1-L1: a nameless kill inside a live fire (online molotov / street fire): burnt, unless this frame's explosion reaches it. */
  inFire: boolean;
  /** The gore setting at the kill (GB-A: false = "Blood only"). */
  gore: boolean;
  /** Story 15.3: a Looter with nothing in its bag. */
  emptyBag: boolean;
}

/** Each look's attack / death frame names (built once: no string per frame). */
const FRAMES: readonly (readonly (readonly string[])[])[] = ZOMBIE_TYPES.map((t) => {
  const looks = t === "walker" ? 4 : t === "brute" || t === "bloater" ? 5 : isNewZombie(t) ? NEW_ZOMBIE_LOOKS[t] : 2;
  return Array.from({ length: looks }, (_, v) => ANIM_FRAMES[t].map((f) => animFrame(t, v, f.key)));
});
/** Each picture's sheet (the look's attack / death sheet, or its gore sheet). */
const SHEETS: readonly (readonly (readonly string[])[])[] = ZOMBIE_TYPES.map((t, ti) => (FRAMES[ti] as readonly (readonly string[])[]).map((_, v) => ANIM_FRAMES[t].map((f) => animSheetFor(t, v, f.key))));
/** Each look's distinct sheets (built once). */
const LOOK_SHEETS: readonly (readonly (readonly string[])[])[] = SHEETS.map((looks) => looks.map((l) => [...new Set(l)]));
const KINDS: readonly KillKind[] = ["plain", "axe", "saw", "shotgun", "blast", "fire"];
/** Each piece key's picture index per type (−1: none). */
const PIECE_IX: Readonly<Record<string, readonly number[]>> = Object.fromEntries(["pArmR", "pArmL", "pHead", "pChunk", "pUpper", "pLower"].map((k) => [k, ZOMBIE_TYPES.map((t) => pieceIndex(t, k))]));
const UPPER_IX: readonly number[] = ZOMBIE_TYPES.map((t) => pieceIndex(t, "pUpper"));
const LOWER_IX: readonly number[] = ZOMBIE_TYPES.map((t) => pieceIndex(t, "pLower"));
/** A gore kill's extra blood (9.16's drops), in the kill's frame. */
export type GoreBlood = (x: number, y: number, dx: number, dy: number, kind: KillKind, radiusM: number, gore: boolean) => void;

/**
 * Story 9.4 (DE-W-A, DE-R-A, DE-C-A, DE-P-A, DE-B-A, DE-X, ZC-A, CAP-A) and 9.5 (GO-*, FD-A, GB-A, GL-A): the zombies'
 * death animations, client only. On `zombie.killed` the dying zombie's picture is taken over here (its slot's image is
 * gone the same frame): it plays its type's fall (`zombieAnimPlan`), darkens, and fades 0.8 → 1.2 s after the kill
 * (ZC-A), leaving 9.16's pool. Heavy blows cut it (an arm, the head, the Chainsaw's halves) and throw the pieces;
 * explosions burst it apart; fire chars it (no blood, a soot mark, smoke). Pieces fly, land and lie 15 s + 1.5 s
 * (GL-A). Pooled: at most `maxDeathAnims` deaths and `maxGorePieces` pieces (`?fx=low` halves both), deaths nearest
 * the camera first; beyond the cap (or before the look's pictures are baked) a zombie vanishes as before.
 */
export class ZombieDeathView {
  private readonly n: number;
  private readonly on: Uint8Array;
  private readonly typeIx: Uint8Array;
  private readonly variant: Uint8Array;
  private readonly x: Float32Array;
  private readonly y: Float32Array;
  private readonly rot: Float32Array;
  private readonly mirror: Uint8Array;
  private readonly kdx: Float32Array;
  private readonly kdy: Float32Array;
  private readonly r: Float32Array;
  private readonly standSide: Float32Array;
  private readonly since: Float64Array;
  private readonly dust: Uint8Array;
  private readonly drool: Uint8Array;
  private readonly skin: Uint8Array;
  /** Story 9.5: the kill's kind (index in `KINDS`), the gore setting, the blow's side (±1), and "not started yet". */
  private readonly kind: Uint8Array;
  private readonly gore: Uint8Array;
  /** Story 15.3: a Looter that had nothing. */
  private readonly empty: Uint8Array;
  private readonly inFire: Uint8Array;
  /** Story 9.23 (RR2-N1): the zombie slot each entry's kill came from (`fireBlast`). */
  private readonly slotOf: Int32Array;
  private readonly side: Float32Array;
  private readonly fresh: Uint8Array;
  private readonly weapon: string[];
  private readonly bodies: GoreBody[];
  private readonly standSheet: string[];
  private readonly standFrame: string[];
  private readonly glowFrame: (string | null)[];
  /** Two pictures (the crossfade), a Spitter's dying glow, and the standing picture under the halves, per entry. */
  private readonly imgA: Phaser.GameObjects.Image[] = [];
  private readonly imgB: Phaser.GameObjects.Image[] = [];
  private readonly imgG: Phaser.GameObjects.Image[] = [];
  private readonly imgC: Phaser.GameObjects.Image[] = [];
  /** The entry each zombie slot's kill started this frame (its blood's direction comes later in the frame). */
  private readonly slotEntry: Int16Array;
  private readonly slotFrame: Int32Array;
  private frameNo = 0;
  private readonly s = newSample();
  private readonly hv = { lowerX: 0, upperX: 0, upperY: 0, upperRot: 0, inA: 0, standA: 0 };
  private readonly flights: PieceFlight[] = Array.from({ length: 6 }, newFlight);
  /** This frame's explosions (`explosion.happened`, `bloater.burst`): a kill with no name inside one burst. */
  private readonly blastX = new Float32Array(16);
  private readonly blastY = new Float32Array(16);
  private readonly blastR = new Float32Array(16);
  private blasts = 0;
  /** Pieces (DE-X's skins, the gore) and ground marks (the Spitter's drool, the soot). */
  private readonly pieces: PiecePool;
  private readonly marks: PiecePool;
  private readonly dustPuffs: PuffPool;
  private readonly smoke: PuffPool;
  private readonly dustN: number;
  private readonly low: boolean;
  /** Deaths playing now (tests, the perf overlay) and kills that vanished at the cap. */
  playing = 0;
  skipped = 0;
  /** Fall-dust bursts started (tests). */
  dustBursts = 0;
  /** My screen's fog (as ZombieView's). */
  fog: { visibility(x: number, y: number): number } | null = null;
  /** Story 9.5: a gore kill's extra blood (`GunfireFx.goreBlood`) and a piece's landing smear (`GunfireFx.smear`). */
  goreBlood: GoreBlood | null = null;
  smear: ((x: number, y: number, rot: number) => void) | null = null;
  /**
   * Story 9.23 (RR2-N1): a nameless kill inside a live fire (`inFire`, online) was given no blood at its kill event
   * (`burnt`), and this frame's explosion reached it: it bursts as a blast, so it gets the kill's base pool and drops
   * now (zombie slot, place, the blast's push direction, its radius from its type: review N3, not the reused slot).
   * Called before `goreBlood` (the pool lies under the extra blood).
   */
  fireBlast: ((slot: number, x: number, y: number, dx: number, dy: number, radiusM: number) => void) | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    cap: number,
    pieceCap: number,
    capacity: number,
    low = false,
  ) {
    this.n = cap;
    this.low = low;
    this.on = new Uint8Array(cap);
    this.typeIx = new Uint8Array(cap);
    this.variant = new Uint8Array(cap);
    this.x = new Float32Array(cap);
    this.y = new Float32Array(cap);
    this.rot = new Float32Array(cap);
    this.mirror = new Uint8Array(cap);
    this.kdx = new Float32Array(cap);
    this.kdy = new Float32Array(cap);
    this.r = new Float32Array(cap);
    this.standSide = new Float32Array(cap);
    this.since = new Float64Array(cap);
    this.dust = new Uint8Array(cap);
    this.skin = new Uint8Array(cap);
    this.drool = new Uint8Array(cap);
    this.kind = new Uint8Array(cap);
    this.gore = new Uint8Array(cap);
    this.empty = new Uint8Array(cap);
    this.inFire = new Uint8Array(cap);
    this.slotOf = new Int32Array(cap).fill(-1);
    this.side = new Float32Array(cap).fill(1);
    this.fresh = new Uint8Array(cap);
    this.weapon = new Array<string>(cap).fill("");
    this.bodies = Array.from({ length: cap }, () => ({ cut: "" as const, halves: false, gone: false }));
    this.standSheet = new Array<string>(cap).fill("");
    this.standFrame = new Array<string>(cap).fill("");
    this.glowFrame = new Array<string | null>(cap).fill(null);
    this.slotEntry = new Int16Array(capacity).fill(-1);
    this.slotFrame = new Int32Array(capacity).fill(-1);
    this.pieces = new PiecePool(scene, pieceCap);
    this.marks = new PiecePool(scene, cap * 2, DROOL.depth);
    this.dustN = low ? FALL_DUST.n >> 1 : FALL_DUST.n;
    this.dustPuffs = new PuffPool(scene, this.dustN * 4, FALL_DUST_DEPTH, FALL_DUST.tint);
    this.smoke = new PuffPool(scene, SMOKE.n * 6, SMOKE.depth, SMOKE.tint);
  }

  /** The look's death pictures are all relit and uploaded (else the zombie vanishes as before). */
  private ready(ti: number, v: number): boolean {
    const names = FRAMES[ti]?.[v];
    if (!names) return false;
    for (let k = 0; k < names.length; k++) if (!charReady(names[k] as string)) return false;
    return true;
  }

  /**
   * Zombie slot `slot` died now, looking like `d`: plays its death if the cap allows (nearest the camera first) and
   * its pictures are in. Returns true when it plays. The kill direction defaults to straight back from its facing
   * until `killDir` gives the real one (9.16's blood, later this frame); its kind is settled on its first update,
   * after the frame's events (an explosion is announced after its kills).
   */
  start(slot: number, d: DeathStart, nowMs: number): boolean {
    if (this.n === 0) return this.skip();
    const ti = ZOMBIE_TYPES.indexOf(d.type);
    if (ti < 0 || !this.ready(ti, d.variant)) return this.skip();
    const v = this.scene.cameras.main.worldView;
    const cx = v.x + v.width / 2;
    const cy = v.y + v.height / 2;
    if (d.x < v.x - VIEW_MARGIN_M || d.y < v.y - VIEW_MARGIN_M || d.x > v.right + VIEW_MARGIN_M || d.y > v.bottom + VIEW_MARGIN_M || offSplit(d.x, d.y, VIEW_MARGIN_M)) return this.skip();
    let e = -1;
    for (let k = 0; k < this.n; k++) {
      if (this.on[k] === 0) {
        e = k;
        break;
      }
    }
    if (e < 0) {
      // full (CAP-A, nearest first): a nearer kill takes the entry of the farthest body already on the ground; a body
      // still falling is never cut (review L2): with none down, the new kill vanishes with its blood as before
      let far = -1;
      let farD = toMiddle2(d.x, d.y, cx, cy);
      for (let k = 0; k < this.n; k++) {
        if ((nowMs - (this.since[k] as number)) / 1000 < settledS(ZOMBIE_TYPES[this.typeIx[k] as number] as ZombieTypeId)) continue;
        if (ZOMBIE_TYPES[this.typeIx[k] as number] === "bloater" && this.skin[k] === 0) continue; // re-review RR1-L1: down once its skin lies
        const dd = toMiddle2(this.x[k] as number, this.y[k] as number, cx, cy);
        if (dd > farD) {
          farD = dd;
          far = k;
        }
      }
      if (far < 0) return this.skip();
      this.end(far);
      e = far;
    }
    this.on[e] = 1;
    this.typeIx[e] = ti;
    this.variant[e] = d.variant;
    this.x[e] = d.x;
    this.y[e] = d.y;
    this.rot[e] = d.rot;
    this.mirror[e] = d.mirror === true ? 1 : 0;
    this.kdx[e] = -Math.cos(d.rot);
    this.kdy[e] = -Math.sin(d.rot);
    this.r[e] = d.radiusM;
    this.standSide[e] = d.standSide;
    this.standSheet[e] = d.standSheet;
    this.standFrame[e] = d.standFrame;
    this.glowFrame[e] = d.glowFrame;
    this.since[e] = nowMs;
    this.dust[e] = 0;
    this.skin[e] = 0;
    this.drool[e] = 0;
    this.kind[e] = KINDS.indexOf(killKindOf(d.weapon, d.burning));
    this.weapon[e] = d.weapon;
    this.gore[e] = d.gore ? 1 : 0;
    this.empty[e] = d.emptyBag ? 1 : 0;
    this.inFire[e] = d.inFire ? 1 : 0;
    this.slotOf[e] = slot;
    this.fresh[e] = 1;
    goreBody(d.type, "plain", false, this.bodies[e] as GoreBody);
    for (const sh of LOOK_SHEETS[ti]?.[d.variant] ?? []) needSheet(sh);
    if (slot >= 0 && slot < this.slotEntry.length) {
      this.slotEntry[slot] = e;
      this.slotFrame[slot] = this.frameNo;
    }
    return true;
  }
  private skip(): false {
    this.skipped++;
    return false;
  }

  /** The kill kind of slot `slot`'s death started this frame (tests; null: none playing). */
  kindOf(slot: number): KillKind | null {
    const e = slot >= 0 && slot < this.slotEntry.length ? (this.slotEntry[slot] as number) : -1;
    return e >= 0 && this.on[e] === 1 ? (KINDS[this.kind[e] as number] as KillKind) : null;
  }

  /** The kill direction of slot `slot`'s death started this frame (9.16's blood: it falls onto its pool). */
  killDir(slot: number, dx: number, dy: number): void {
    if (slot < 0 || slot >= this.slotEntry.length || this.slotFrame[slot] !== this.frameNo) return;
    const e = this.slotEntry[slot] as number;
    const l = Math.hypot(dx, dy);
    if (e < 0 || this.on[e] === 0 || !(l > 1e-6)) return;
    this.kdx[e] = dx / l;
    this.kdy[e] = dy / l;
  }

  /** Story 9.5: an explosion at (x, y), reach `radiusM`, this frame (`explosion.happened`, `bloater.burst`). */
  explosion(x: number, y: number, radiusM: number): void {
    if (this.blasts >= this.blastX.length) return;
    const k = this.blasts++;
    this.blastX[k] = x;
    this.blastY[k] = y;
    this.blastR[k] = radiusM;
  }

  private img(list: Phaser.GameObjects.Image[], e: number, depth: number, add: boolean): Phaser.GameObjects.Image {
    let i = list[e];
    if (!i) {
      i = this.scene.add.image(0, 0, "__WHITE").setVisible(false).setDepth(depth);
      if (add) i.setBlendMode(Phaser.BlendModes.ADD);
      list[e] = i;
    }
    return i;
  }
  private end(e: number): void {
    this.on[e] = 0;
    this.hide(e);
  }
  private hide(e: number): void {
    this.imgA[e]?.setVisible(false);
    this.imgB[e]?.setVisible(false);
    this.imgG[e]?.setVisible(false);
    this.imgC[e]?.setVisible(false);
  }

  /**
   * An entry's first update (after the frame's events): its kind settled (a nameless kill inside this frame's
   * explosion bursts), its body pictures and blow side chosen, its pieces thrown, a burnt one's soot and smoke.
   */
  private begin(e: number, nowMs: number): void {
    this.fresh[e] = 0;
    const ti = this.typeIx[e] as number;
    const type = ZOMBIE_TYPES[ti] as ZombieTypeId;
    let kind = KINDS[this.kind[e] as number] as KillKind;
    const x = this.x[e] as number;
    const y = this.y[e] as number;
    const r = this.r[e] as number;
    if (kind === "plain" && this.weapon[e] === "") {
      for (let k = 0; k < this.blasts; k++) {
        const dx = x - (this.blastX[k] as number);
        const dy = y - (this.blastY[k] as number);
        const reach = (this.blastR[k] as number) + r + BLAST_SLACK_M;
        if (dx * dx + dy * dy > reach * reach) continue;
        kind = "blast";
        const l = Math.hypot(dx, dy);
        if (l > 1e-3) {
          this.kdx[e] = dx / l;
          this.kdy[e] = dy / l;
        }
        break;
      }
      if (kind === "plain" && this.inFire[e] === 1) kind = "fire"; // re-review RR1-L1: no blast reached it: the fire
      this.kind[e] = KINDS.indexOf(kind);
    }
    const gore = this.gore[e] === 1;
    goreBody(type, kind, gore, this.bodies[e] as GoreBody);
    // the blow's side: the body turns away from the blade (the page's blow comes from the zombie's right)
    const ux = this.kdx[e] as number;
    const uy = this.kdy[e] as number;
    const hx = Math.cos(this.rot[e] as number);
    const hy = Math.sin(this.rot[e] as number);
    this.side[e] = hx * uy - hy * ux >= 0 ? 1 : -1;
    const v = this.variant[e] as number;
    const n = goreFlights(type, kind, gore, this.low, (this.since[e] as number) | 0, this.flights);
    for (let i = 0; i < n; i++) {
      const p = this.flights[i] as PieceFlight;
      const k = PIECE_IX[p.key]?.[ti] ?? -1;
      if (k < 0) continue;
      this.pieces.fly(SHEETS[ti]?.[v]?.[k] as string, FRAMES[ti]?.[v]?.[k] as string, this.picSide(ti, k, r), p, x, y, ux, uy, this.side[e] as number, this.since[e] as number, nowMs, this.smear);
    }
    // RR2-N1: the fire was thought to cauterise it (no blood at the kill event); the blast won
    if (kind === "blast" && this.inFire[e] === 1) this.fireBlast?.(this.slotOf[e] as number, x, y, ux, uy, r);
    // the bigger blood of a heavy or explosive kill (with Blood only too); a Bloater bursts in its own bile (BX-G)
    if (type !== "bloater" && (isHeavy(kind) || kind === "blast")) this.goreBlood?.(x, y, ux, uy, kind, r, this.gore[e] === 1);
    if (kind === "fire" && type !== "bloater") {
      // FD-A: a soot mark where it lay, smoke wisps rising off the charred body
      const k = r / 0.35;
      this.marks.lay(ATLAS_FX, FX_DUST, SOOT.w * k, x + ux * SOOT.ahead, y + uy * SOOT.ahead, Math.atan2(uy, ux), nowMs, 0, { aspect: SOOT.aspect, alpha: SOOT.alpha, growMs: SOOT.growMs, tint: SOOT.tint });
      for (let j = 0; j < SMOKE.n; j++) {
        const ox = 0.22 + 0.1 * j;
        const oy = -0.1 + 0.1 * j;
        this.smoke.spawn(x + ux * ox - uy * oy, y + uy * ox + ux * oy, ux * 0.35 + uy * 0.21, uy * 0.35 - ux * 0.21, SMOKE.w0 * k, SMOKE.w1 * k, SMOKE.alpha, SMOKE.inMs, SMOKE.ms, nowMs + j * SMOKE.everyMs);
      }
    }
  }

  /** Once per frame (after the frame's events): every death plays on; the pieces fly, lie and fade. */
  update(nowMs: number): void {
    this.frameNo++;
    let playing = 0;
    const s = this.s;
    for (let e = 0; e < this.n; e++) {
      if (this.on[e] === 0) continue;
      if (this.fresh[e] === 1) this.begin(e, nowMs);
      const ti = this.typeIx[e] as number;
      const type = ZOMBIE_TYPES[ti] as ZombieTypeId;
      const v = this.variant[e] as number;
      const kind = KINDS[this.kind[e] as number] as KillKind;
      const g = this.bodies[e] as GoreBody;
      const t = (nowMs - (this.since[e] as number)) / 1000;
      const side = this.side[e] as number;
      const ux = this.kdx[e] as number;
      const uy = this.kdy[e] as number;
      if (type === "bloater" && this.skin[e] === 0 && t >= SKIN_AT_S) {
        // DE-X: the empty skin lies in the bile, thrown downrange (further by a heavy blow or a blast; charred by fire)
        this.skin[e] = 1;
        const throwM = kind === "plain" || kind === "fire" ? SKIN_THROW_M : 0.35;
        this.pieces.lay(SHEETS[ti]?.[v]?.[SKIN_FRAME] as string, FRAMES[ti]?.[v]?.[SKIN_FRAME] as string, this.picSide(ti, SKIN_FRAME, this.r[e] as number), (this.x[e] as number) + ux * throwM, (this.y[e] as number) + uy * throwM, (this.rot[e] as number) + 0.2, nowMs, SKIN_IN_S * 1000, kind === "fire" ? { tint: 0x666666 } : undefined);
      }
      if (type === "spitter" && this.drool[e] === 0 && t >= DROOL.atS && kind !== "fire" && !g.gone && !g.halves) {
        this.drool[e] = 1;
        this.marks.lay(ATLAS_FX, FX_DUST, DROOL.w, (this.x[e] as number) + ux * DROOL.ahead, (this.y[e] as number) + uy * DROOL.ahead, Math.atan2(uy, ux) + 0.3, nowMs, 0, { aspect: DROOL.aspect, alpha: DROOL.alpha, growMs: DROOL.growMs, tint: DROOL.tint });
      }
      if (g.gone) {
        // a blast: the body is gone at once (its pieces fly), its picture held one frame (0.03 s)
        if (t >= 0.03) {
          this.end(e);
          continue;
        }
        playing++;
        this.showAt(this.img(this.imgA, e, DYING_DEPTH, false), e, ti, v, -1, this.x[e] as number, this.y[e] as number, this.rot[e] as number, this.vis(this.x[e] as number, this.y[e] as number), 0xffffff);
        continue;
      }
      if (!goreDeathAt(type, kind, g, t, s)) {
        if (type !== "bloater" || this.skin[e] === 1) {
          this.end(e);
          continue;
        }
        this.hide(e);
        continue;
      }
      if (this.empty[e] === 1) emptyBag(s);
      playing++;
      const gc = Math.round(255 * (1 - s.dark));
      const tint = (gc << 16) | (gc << 8) | gc;
      if (g.halves) {
        this.drawHalves(e, ti, v, t, s.alpha, tint, ux, uy, side);
        continue;
      }
      const rot = (this.rot[e] as number) + side * s.turn;
      const hx = Math.cos(rot);
      const hy = Math.sin(rot);
      if (type === "brute" && this.dust[e] === 0 && t >= BRUTE_DUST_S && kind !== "fire") {
        this.dust[e] = 1;
        this.fallDust((this.x[e] as number) + hx * BRUTE_CHEST_M, (this.y[e] as number) + hy * BRUTE_CHEST_M, hx, hy, nowMs);
      }
      if (type === "riot" && this.dust[e] === 0 && t >= PLAN.riot.dustS && kind !== "fire") {
        this.dust[e] = 1;
        this.dustBursts++;
        const D = RIOT_DUST;
        const cx = (this.x[e] as number) + hx * PLAN.riot.chestM;
        const cy = (this.y[e] as number) + hy * PLAN.riot.chestM;
        for (let k = -1; k <= 1; k += 2) this.dustPuffs.spawn(cx - hy * k * D.side, cy + hx * k * D.side, -hy * k * D.out, hx * k * D.out, D.w, D.w, D.alpha, D.inMs, D.ms, nowMs);
      }
      const x = (this.x[e] as number) + hx * s.fwd + ux * s.back;
      const y = (this.y[e] as number) + hy * s.fwd + uy * s.back;
      const alpha = s.alpha * this.vis(x, y);
      this.showAt(this.img(this.imgA, e, DYING_DEPTH, false), e, ti, v, s.a, x, y, rot, alpha, tint);
      if (s.b >= -1 && s.w > 0) this.showAt(this.img(this.imgB, e, DYING_DEPTH + 0.0001, false), e, ti, v, s.b, x, y, rot, alpha * s.w, tint);
      else this.imgB[e]?.setVisible(false);
      const gf = this.glowFrame[e];
      if (gf && s.glow > 0 && s.a === -1) {
        const gi = this.img(this.imgG, e, DYING_DEPTH + 0.0002, true);
        const sd = this.standSide[e] as number;
        gi.setTexture(this.standSheet[e] as string, gf).setPosition(x, y).setRotation(rot).setDisplaySize(sd, sd).setAlpha(alpha * s.glow).setVisible(alpha * s.glow > 0.003);
      } else this.imgG[e]?.setVisible(false);
    }
    this.playing = playing;
    this.blasts = 0;
    this.pieces.update(nowMs, this.fog);
    this.marks.update(nowMs, this.fog);
    this.dustPuffs.update(nowMs, this.fog);
    this.smoke.update(nowMs, this.fog);
  }

  private vis(x: number, y: number): number {
    return this.fog ? this.fog.visibility(x, y) : 1;
  }

  /** The Chainsaw's halves: the hips fold where they stood, the top topples off to the sweep's side (kill frame). */
  private drawHalves(e: number, ti: number, v: number, t: number, fade: number, tint: number, ux: number, uy: number, side: number): void {
    const h = this.hv;
    halvesAt(t, h);
    const x0 = this.x[e] as number;
    const y0 = this.y[e] as number;
    const vx = -uy * side;
    const vy = ux * side;
    const rot = this.rot[e] as number;
    const vis = this.vis(x0, y0);
    this.showAt(this.img(this.imgA, e, DYING_DEPTH, false), e, ti, v, LOWER_IX[ti] as number, x0 + ux * h.lowerX, y0 + uy * h.lowerX, rot, fade * h.inA * vis, tint);
    this.showAt(this.img(this.imgB, e, DYING_DEPTH + 0.0001, false), e, ti, v, UPPER_IX[ti] as number, x0 + ux * h.upperX + vx * h.upperY, y0 + uy * h.upperX + vy * h.upperY, rot + side * h.upperRot, fade * h.inA * vis, tint);
    if (h.standA > 0) this.showAt(this.img(this.imgC, e, DYING_DEPTH + 0.0002, false), e, ti, v, -1, x0, y0, rot, h.standA * vis, 0xffffff);
    else this.imgC[e]?.setVisible(false);
    this.imgG[e]?.setVisible(false);
  }

  /** A Brute's chest hits the ground at (x, y), facing (hx, hy): its dust puffs start (fanned ahead along the street). */
  private fallDust(x: number, y: number, hx: number, hy: number, nowMs: number): void {
    this.dustBursts++;
    const th = Math.atan2(hy, hx);
    const n = this.dustN;
    for (let j = 0; j < n; j++) {
      const a = th + (j - (n - 1) / 2) * FALL_DUST.fan * (FALL_DUST.n / n);
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      this.dustPuffs.spawn(x + ca * FALL_DUST.d0, y + sa * FALL_DUST.d0, ca * (FALL_DUST.d1 - FALL_DUST.d0), sa * (FALL_DUST.d1 - FALL_DUST.d0), FALL_DUST.w0, FALL_DUST.w1, FALL_DUST.alpha, FALL_DUST.inMs, FALL_DUST.ms, nowMs);
    }
  }

  /** A picture's side (m) for a zombie of radius `r`. */
  private picSide(ti: number, k: number, r: number): number {
    const f = ANIM_FRAMES[ZOMBIE_TYPES[ti] as ZombieTypeId][k];
    return f ? 2 * f.ext * r : 2 * r;
  }

  private showAt(img: Phaser.GameObjects.Image, e: number, ti: number, v: number, k: number, x: number, y: number, rot: number, alpha: number, tint: number): void {
    let side: number;
    if (k < 0) {
      if (img.texture.key !== this.standSheet[e] || img.frame.name !== this.standFrame[e]) img.setTexture(this.standSheet[e] as string, this.standFrame[e] as string);
      side = this.standSide[e] as number;
    } else {
      const sheet = SHEETS[ti]?.[v]?.[k] as string;
      const frame = FRAMES[ti]?.[v]?.[k] as string;
      if (img.texture.key !== sheet || img.frame.name !== frame) img.setTexture(sheet, frame);
      side = this.picSide(ti, k, this.r[e] as number);
    }
    img.setPosition(x, y).setRotation(rot).setFlipY(this.mirror[e] === 1).setDisplaySize(side, side).setAlpha(alpha).setVisible(alpha > 0.003);
    if (tint === 0xffffff) img.clearTint();
    else img.setTint(tint).setTintMode(Phaser.TintModes.MULTIPLY);
  }

  /** Pieces alive now, in the air now (tests). */
  get pieceCount(): number {
    return this.pieces.live;
  }
  get flyingCount(): number {
    return this.pieces.flying;
  }

  destroy(): void {
    for (const list of [this.imgA, this.imgB, this.imgG, this.imgC]) {
      for (const i of list) i?.destroy();
      list.length = 0;
    }
    this.pieces.destroy();
    this.marks.destroy();
    this.dustPuffs.destroy();
    this.smoke.destroy();
  }
}

/**
 * Pieces (DE-X's skins, 9.5's gore) and ground marks: a thrown piece flies (arc, spin, a soft shadow down-right that
 * grows with its height, drawn over every body: 6.1), lands (a smear, a 0.08 m slide) and lies (4.42); GL-A: it lies
 * `PIECE_REST_MS` then sinks and fades over `PIECE_FADE_MS`; at most `cap` (when full the oldest gives way). Pooled.
 */
class PiecePool {
  private readonly imgs: (Phaser.GameObjects.Image | undefined)[] = [];
  private readonly shadows: (Phaser.GameObjects.Image | undefined)[] = [];
  private readonly at: Float64Array;
  private readonly inMs: Float32Array;
  private readonly fadeAt: Float64Array;
  private readonly px: Float32Array;
  private readonly py: Float32Array;
  private readonly side: Float32Array;
  private readonly aspect: Float32Array;
  private readonly peak: Float32Array;
  private readonly growMs: Float32Array;
  private readonly alive: Uint8Array;
  /** In flight: 1 until it lands; its flight (kill frame), the kill's origin, direction and side. */
  private readonly air: Uint8Array;
  private readonly thrown: Uint8Array;
  /** The fog visibility a resting piece was last drawn with (−1: not resting). */
  private readonly restVis: Float32Array;
  private readonly flight: PieceFlight[];
  private readonly ox: Float32Array;
  private readonly oy: Float32Array;
  private readonly ux: Float32Array;
  private readonly uy: Float32Array;
  private readonly sd: Float32Array;
  private readonly landCb: (((x: number, y: number, rot: number) => void) | null)[];
  private readonly f = { x: 0, y: 0, z: 0, rot: 0, landed: false };
  live = 0;
  flying = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    readonly cap: number,
    private readonly depth = LANDED_PIECE_DEPTH,
  ) {
    this.aspect = new Float32Array(cap).fill(1);
    this.peak = new Float32Array(cap).fill(1);
    this.growMs = new Float32Array(cap);
    this.at = new Float64Array(cap);
    this.inMs = new Float32Array(cap);
    this.fadeAt = new Float64Array(cap);
    this.px = new Float32Array(cap);
    this.py = new Float32Array(cap);
    this.side = new Float32Array(cap);
    this.alive = new Uint8Array(cap);
    this.air = new Uint8Array(cap);
    this.thrown = new Uint8Array(cap);
    this.restVis = new Float32Array(cap).fill(-1);
    this.flight = Array.from({ length: cap }, newFlight);
    this.ox = new Float32Array(cap);
    this.oy = new Float32Array(cap);
    this.ux = new Float32Array(cap);
    this.uy = new Float32Array(cap);
    this.sd = new Float32Array(cap);
    this.landCb = new Array<((x: number, y: number, rot: number) => void) | null>(cap).fill(null);
  }

  /**
   * Review L1 (GL-A "the oldest fades early"): a free slot, else the oldest piece gives way; and while the pool is nearly
   * full the oldest piece that isn't fading yet starts its 1.5 s fade now, so a slot frees softly.
   */
  private slot(nowMs: number): number {
    let k = -1;
    let free = 0;
    let oldest = -1;
    for (let j = 0; j < this.cap; j++) {
      if (this.alive[j] === 0) {
        if (k < 0) k = j;
        free++;
      } else if (oldest < 0 || (this.at[j] as number) < (this.at[oldest] as number)) oldest = j;
    }
    if (k < 0) k = oldest;
    if (free <= EARLY_FADE_FREE) {
      let o = -1;
      for (let j = 0; j < this.cap; j++) if (j !== k && this.alive[j] === 1 && (this.fadeAt[j] as number) > nowMs && (o < 0 || (this.at[j] as number) < (this.at[o] as number))) o = j;
      if (o >= 0) this.fadeAt[o] = nowMs;
    }
    return k;
  }
  private image(k: number, sheet: string, frame: string): Phaser.GameObjects.Image {
    let img = this.imgs[k];
    if (!img) {
      img = this.scene.add.image(0, 0, sheet, frame).setDepth(this.depth);
      this.imgs[k] = img;
    }
    return img;
  }

  lay(sheet: string, frame: string, side: number, x: number, y: number, rot: number, nowMs: number, inMs: number, opt?: { aspect?: number; alpha?: number; growMs?: number; tint?: number }): void {
    if (this.cap === 0) return;
    const k = this.slot(nowMs);
    const img = this.image(k, sheet, frame);
    if (opt?.tint !== undefined) img.setTint(opt.tint);
    else img.clearTint();
    this.aspect[k] = opt?.aspect ?? 1;
    this.peak[k] = opt?.alpha ?? 1;
    this.growMs[k] = opt?.growMs ?? 0;
    img.setTexture(sheet, frame).setPosition(x, y).setRotation(rot).setFlipY(false).setDepth(this.depth).setDisplaySize(side, side).setAlpha(0).setVisible(true);
    this.shadows[k]?.setVisible(false);
    this.alive[k] = 1;
    this.air[k] = 0;
    this.thrown[k] = 0;
    this.restVis[k] = -1;
    this.at[k] = nowMs;
    this.inMs[k] = inMs;
    this.fadeAt[k] = nowMs + PIECE_REST_MS;
    this.px[k] = x;
    this.py[k] = y;
    this.side[k] = side;
  }

  /** A piece thrown from (x, y) along `p` (kill frame: +x = (ux, uy), +y its side × the left normal). */
  fly(sheet: string, frame: string, side: number, p: PieceFlight, x: number, y: number, ux: number, uy: number, sd: number, startMs: number, nowMs: number, land: ((x: number, y: number, rot: number) => void) | null): void {
    if (this.cap === 0) return;
    const k = this.slot(nowMs);
    const img = this.image(k, sheet, frame);
    img.clearTint();
    img.setTexture(sheet, frame).setFlipY(p.flip !== sd < 0).setDepth(FLYING_PIECE_DEPTH).setDisplaySize(side, side).setAlpha(1).setVisible(false);
    let sh = this.shadows[k];
    if (!sh) {
      sh = this.scene.add.image(0, 0, sheet, frame);
      this.shadows[k] = sh;
    }
    sh.setTexture(sheet, frame).setTint(0x000000).setFlipY(p.flip !== sd < 0).setDepth(FLYING_PIECE_DEPTH - 0.001).setDisplaySize(side, side).setVisible(false);
    const q = this.flight[k] as PieceFlight;
    Object.assign(q, p);
    this.alive[k] = 1;
    this.air[k] = 1;
    this.thrown[k] = 1;
    this.restVis[k] = -1;
    this.at[k] = startMs;
    this.inMs[k] = 0;
    this.fadeAt[k] = startMs + p.fly * 1000 + PIECE_REST_MS;
    this.ox[k] = x;
    this.oy[k] = y;
    this.ux[k] = ux;
    this.uy[k] = uy;
    this.sd[k] = sd;
    this.side[k] = side;
    this.aspect[k] = 1;
    this.peak[k] = 1;
    this.growMs[k] = 0;
    this.landCb[k] = land;
    this.place(k, nowMs);
  }

  /** Positions a thrown piece at `nowMs` (its flight in the kill frame, mapped to the world). */
  private place(k: number, nowMs: number): void {
    const f = this.f;
    const q = this.flight[k] as PieceFlight;
    flightAt(q, (nowMs - (this.at[k] as number)) / 1000, f);
    const ux = this.ux[k] as number;
    const uy = this.uy[k] as number;
    const sd = this.sd[k] as number;
    const x = (this.ox[k] as number) + ux * f.x - uy * sd * f.y;
    const y = (this.oy[k] as number) + uy * f.x + ux * sd * f.y;
    const rot = Math.atan2(uy, ux) + sd * f.rot;
    this.px[k] = x;
    this.py[k] = y;
    const img = this.imgs[k] as Phaser.GameObjects.Image;
    img.setPosition(x, y).setRotation(rot);
    const sh = this.shadows[k] as Phaser.GameObjects.Image;
    if (f.landed && this.air[k] === 1) {
      this.air[k] = 0;
      img.setDepth(this.depth);
      sh.setVisible(false);
      // a smear where it lands
      this.landCb[k]?.(x, y, rot);
    }
    if (this.air[k] === 1) sh.setPosition(x + f.z * 0.45, y + f.z * 0.6).setRotation(rot).setAlpha(0.32 * Math.max(0.3, 1 - f.z));
  }

  update(nowMs: number, fog: { visibility(x: number, y: number): number } | null): void {
    let live = 0;
    let flying = 0;
    for (let k = 0; k < this.cap; k++) {
      if (this.alive[k] === 0) continue;
      const img = this.imgs[k] as Phaser.GameObjects.Image;
      const t = nowMs - (this.at[k] as number);
      const f = nowMs - (this.fadeAt[k] as number);
      if (f >= PIECE_FADE_MS) {
        this.alive[k] = 0;
        img.setVisible(false);
        this.shadows[k]?.setVisible(false);
        continue;
      }
      live++;
      // a thrown piece moves through its flight and its landing slide; one still in the air past that window (no frame
      // fell inside it: a hidden-tab wake, an app switch, a long hitch) lands at once (review M1)
      if (this.thrown[k] === 1 && (this.air[k] === 1 || t < ((this.flight[k] as PieceFlight).fly + PIECE_SLIDE_S) * 1000 + 20)) this.place(k, nowMs);
      if (this.air[k] === 1) flying++;
      const g = this.growMs[k] as number;
      // a resting piece (landed, settled, not fading yet) only follows the fog
      const settled = this.air[k] === 0 && f <= 0 && t >= Math.max(this.inMs[k] as number, g, this.thrown[k] === 1 ? ((this.flight[k] as PieceFlight).fly + PIECE_SLIDE_S) * 1000 + 20 : 0);
      const vis = fog ? fog.visibility(this.px[k] as number, this.py[k] as number) : 1;
      if (settled && this.restVis[k] === vis) continue;
      if (settled) this.restVis[k] = vis;
      else this.restVis[k] = -1;
      const inA = (this.inMs[k] as number) > 0 ? Math.min(1, Math.max(0, t / (this.inMs[k] as number))) : 1;
      const outA = f > 0 ? 1 - f / PIECE_FADE_MS : 1;
      const sink = f > 0 ? 1 - 0.15 * (f / PIECE_FADE_MS) : 1;
      const grow = g > 0 ? Math.min(1, Math.max(0.02, t / g)) : 1;
      const side = (this.side[k] as number) * sink * grow;
      img.setDisplaySize(side, side * (this.aspect[k] as number)).setAlpha(inA * outA * vis * (this.peak[k] as number)).setVisible(vis > 0);
      if (this.air[k] === 1) this.shadows[k]?.setVisible(vis > 0);
    }
    this.live = live;
    this.flying = flying;
  }

  destroy(): void {
    for (const list of [this.imgs, this.shadows]) {
      for (const i of list) i?.destroy();
      list.length = 0;
    }
  }
}

/** Soft puffs (BD-R's dust texture, tinted): the Brute's fall dust, FD-A's smoke. Pooled; the oldest is reused. */
class PuffPool {
  private readonly imgs: (Phaser.GameObjects.Image | undefined)[] = [];
  private readonly at: Float64Array;
  private readonly f: Float32Array;
  private next = 0;
  static readonly N = 9;

  constructor(
    private readonly scene: Phaser.Scene,
    readonly cap: number,
    private readonly depth: number,
    private readonly tint: number,
  ) {
    this.at = new Float64Array(cap).fill(-1e9);
    this.f = new Float32Array(cap * PuffPool.N);
  }

  /** A puff starting at `atMs` at (x, y), pushed (dx, dy) (eased out), growing w0 → w1, fading from `alpha` over `ms`. */
  spawn(x: number, y: number, dx: number, dy: number, w0: number, w1: number, alpha: number, inMs: number, ms: number, atMs: number): void {
    if (this.cap === 0) return;
    const k = this.next;
    this.next = (this.next + 1) % this.cap;
    this.at[k] = atMs;
    const o = k * PuffPool.N;
    const f = this.f;
    f[o] = x;
    f[o + 1] = y;
    f[o + 2] = dx;
    f[o + 3] = dy;
    f[o + 4] = w0;
    f[o + 5] = w1;
    f[o + 6] = alpha;
    f[o + 7] = inMs;
    f[o + 8] = ms;
  }

  update(nowMs: number, fog: { visibility(x: number, y: number): number } | null): void {
    const f = this.f;
    for (let k = 0; k < this.cap; k++) {
      const o = k * PuffPool.N;
      const t = nowMs - (this.at[k] as number);
      const ms = f[o + 8] as number;
      let img = this.imgs[k];
      if (t < 0 || t >= ms) {
        if (img?.visible) img.setVisible(false);
        continue;
      }
      if (!img) {
        img = this.scene.add.image(0, 0, ATLAS_FX, FX_DUST).setDepth(this.depth).setTint(this.tint);
        this.imgs[k] = img;
      }
      const u = t / ms;
      const e = 1 - (1 - u) * (1 - u) * (1 - u);
      const x = (f[o] as number) + (f[o + 2] as number) * e;
      const y = (f[o + 1] as number) + (f[o + 3] as number) * e;
      const w = (f[o + 4] as number) + ((f[o + 5] as number) - (f[o + 4] as number)) * u;
      const vis = fog ? fog.visibility(x, y) : 1;
      const inMs = f[o + 7] as number;
      const a = (f[o + 6] as number) * (1 - u) * (inMs > 0 ? Math.min(1, t / inMs) : 1) * vis;
      img.setPosition(x, y).setDisplaySize(w, w).setAlpha(a).setVisible(a > 0.003);
    }
  }

  destroy(): void {
    for (const i of this.imgs) i?.destroy();
    this.imgs.length = 0;
  }
}
