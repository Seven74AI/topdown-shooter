import type * as Phaser from "phaser";
import { EVENT_KINDS, EVENT_PHASE, NPC_STATE, playerIdOfSlot, type World } from "@topdown/shared";
import { EVENT_ATLAS, EVENT_FRAMES, EVENT_GAS_HEX, EVENT_SMOKE_RGB, EVENT_WHITE, EVENT_WHITE_HEX, NPC_PX, NPC_R_PX, PIN_H, PIN_TIP_Y, PIN_W, npcFrame } from "./city/eventArt";
import { aboveDarkness } from "./darkness/aboveDark";
import { dashedCircle } from "./dashes";
import { NPC_PIN_LIFT_M, type EventMarkerLook } from "./eventMarkers";
import { EVENT_ARROW_TIP_FRAC, EVENT_ARROW_TIP_OFFSET } from "./eventArrow";
import { fxAtlasReady } from "./fx/fxAtlases";
import { fxLow, halfCap } from "./fx/fxQuality";
import { AMBIENT, ambientImage, cropScale } from "./fx/ambientAtlas";

/**
 * Stories 6.9 + 6.10 (GL1, SD2 + SD3, SV1–SV3, white flag): the parts of the gas leak, the supply
 * drop and the survivor that `EventView` (6.8's pin, pulse ring and edge arrow) does not draw:
 *
 * - Gas leak: the tank's two caps, the yellow-green vapour pouring from the fill cap (pooled,
 *   ≤ `events.json › fx.maxGasParticles`), the dashed 6 m ring and the countdown arc round the tank
 *   (drawn from the server's phase tick: it ends on the blast, G4), the label.
 * - Supply drop: the flare and its green smoke (pooled, ≤ `fx.maxFlareParticles`), the crate falling
 *   on its chute over the flare's last 1.2 s (shadow shrinking), the crate on the ground, the white
 *   fill ring while someone stands on it (G6), the weapon label (G5).
 * - Survivor: the NPC (SV1/SV2/SV3, standing or crouched; no gun, no slot ring: S1), its HP bar and
 *   label, a faint dashed 3 m circle round its leader, the white flag's pin with its 2 m ground ring
 *   and its own edge arrow.
 *
 * Above the darkness (brief 24): the crate, the NPC, its HP bar and the rings in `ABOVE_DARK.pickup`,
 * pins / arcs / labels / arrows in `ABOVE_DARK.marker`. Pooled; nothing created per frame.
 */
const PIN_M = 1.3;
const ARROW_M = 0.9;
const TANK_W_M = 2;
const CRATE_M = 1.0;
const CHUTE_M = 1.9;
const NPC_M = (NPC_PX / NPC_R_PX) * 0.4; // a 0.4 m body
const PUFF_M = 1.4;
const GAS_LIFE_S = 2.2;
const GAS_PER_S = 22;
const SMOKE_LIFE_S = 3;
const SMOKE_PER_S = 16;
const LABEL_PX = 28;
const LABEL_PX_PER_M = 40;
const NPC_SMOOTH_PER_S = 14;
const ARC_R_M = 1.3;
const FILL_R_M = 0.75;
const LEADER_RING_M = 3;
const DASH_M = 0.5;
/** Review L6: under the survivors' rings (8.5) and bodies (10): a player on the crate stays visible. */
export const CRATE_DEPTH = 8.4;
const SLOT_IDS = [0, 1, 2, 3].map((s) => playerIdOfSlot(s) ?? "");
/**
 * Story 9.20 (AC 1, EV-A): the photoreal plumes and flare from the `ambient` atlas (matter.ts › evDraw's numbers): the
 * vapour leaves fast and hangs (×0.6 of its free flight, eased), the signal smoke rises 0.5 m off the flare then bends
 * with its drift (B5: EV-A keeps today's up-right drift), lit billows turned by a seeded angle. The flare: a dark stick
 * with a white-hot green head (FLARE_STICK) and two ADD glows (a 2.4 m pool, a 0.35 m head), flickering.
 */
const VAPOUR_FRAMES = ["fx_ambient_vapour_0", "fx_ambient_vapour_1"] as const;
const SMOKE_FRAMES = ["fx_ambient_smoke_0", "fx_ambient_smoke_1", "fx_ambient_smoke_2"] as const;
const FLARE_STICK = "fx_ambient_flare_stick";
const FLARE_LIGHT = "fx_ambient_flare_light";
/** The stick picture is 48 × 24 px for the 0.6 m flare (its head is the right end). */
const FLARE_M = 0.6;
const FLARE_ROT = -0.35;
const FLARE_POOL_M = 2.4;
const FLARE_HEAD_M = 0.35;
const FLARE_POOL_A = 0.32;
const FLARE_HEAD_A = 0.9;
const VAPOUR_ALPHA = 0.6;
const SMOKE_ALPHA = 0.85;
const SMOKE_LIFT_M = 0.5;

interface Puff {
  img: Phaser.GameObjects.Image;
  age: number;
  life: number;
  vx: number;
  vy: number;
  /** Story 9.20: where it left from, its seeded turn and size, its crop scale. */
  x0: number;
  y0: number;
  rot: number;
  k: number;
  crop: { x: number; y: number };
}

const GAS_LEAK = EVENT_KINDS.indexOf("gas_leak");
const SUPPLY_DROP = EVENT_KINDS.indexOf("supply_drop");
const SURVIVOR = EVENT_KINDS.indexOf("survivor");

export class EventPickupsView {
  private readonly tank: Phaser.GameObjects.Image;
  private readonly rings: Phaser.GameObjects.Graphics;
  private readonly marks: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.Text;
  private readonly npcLabel: Phaser.GameObjects.Text;
  private readonly gas: Puff[] = [];
  private readonly smoke: Puff[] = [];
  private nextGas = 0;
  private nextSmoke = 0;
  private gasAcc = 0;
  private smokeAcc = 0;
  private readonly flare: Phaser.GameObjects.Image;
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly chute: Phaser.GameObjects.Image;
  private readonly crate: Phaser.GameObjects.Image;
  private readonly npc: Phaser.GameObjects.Image;
  private readonly flagPin: Phaser.GameObjects.Image;
  private readonly flagArrow: Phaser.GameObjects.Image;
  private readonly flagTip: Phaser.GameObjects.Image;
  private npcX = 0;
  private npcY = 0;
  private npcFace = 0;
  private npcShown = false;
  private shownLabel = "";
  private shownNpcLabel = "";
  private seed = 7;
  /** Story 9.20: the EV-A look this run (`fxAtlasReady` once, at creation); `?fx=low` halves the rates and caps. */
  readonly photo: boolean;
  private readonly rateK: number;
  private readonly flareStick: Phaser.GameObjects.Image | null = null;
  private readonly flarePool: Phaser.GameObjects.Image | null = null;
  private readonly flareHead: Phaser.GameObjects.Image | null = null;

  constructor(
    scene: Phaser.Scene,
    private readonly world: Readonly<World>,
  ) {
    const fx = world.balance.events.fx;
    const style = { fontFamily: "sans-serif", fontSize: `${LABEL_PX}px`, fontStyle: "bold", color: EVENT_WHITE, stroke: "#000000", strokeThickness: 6 };
    this.tank = aboveDarkness(scene.add.image(0, 0, EVENT_ATLAS, EVENT_FRAMES.tank).setDisplaySize(TANK_W_M, TANK_W_M / 2).setVisible(false), "pickup");
    // Review L6: the crate, its chute, shadow and flare sit UNDER the survivors (a player standing on it
    // stays visible); only its fill ring and the pin / label are above the darkness.
    this.shadow = scene.add.image(0, 0, EVENT_ATLAS, EVENT_FRAMES.shadow).setDepth(CRATE_DEPTH - 0.02).setVisible(false);
    this.flare = scene.add.image(0, 0, EVENT_ATLAS, EVENT_FRAMES.flare).setDisplaySize(0.6, 0.3).setDepth(CRATE_DEPTH - 0.01).setVisible(false);
    this.crate = scene.add.image(0, 0, EVENT_ATLAS, EVENT_FRAMES.crate).setDisplaySize(CRATE_M * (80 / 72), CRATE_M).setDepth(CRATE_DEPTH).setVisible(false);
    this.chute = scene.add.image(0, 0, EVENT_ATLAS, EVENT_FRAMES.chute).setDisplaySize(CHUTE_M, CHUTE_M * (56 / 96)).setOrigin(0.5, 1).setDepth(CRATE_DEPTH + 0.01).setVisible(false);
    this.npc = aboveDarkness(scene.add.image(0, 0, EVENT_ATLAS, npcFrame(0, true)).setDisplaySize(NPC_M, NPC_M).setVisible(false), "pickup");
    this.rings = aboveDarkness(scene.add.graphics().setVisible(false), "pickup");
    this.marks = aboveDarkness(scene.add.graphics().setVisible(false), "marker");
    this.label = aboveDarkness(scene.add.text(0, 0, "", style).setOrigin(0.5, 1).setScale(1 / LABEL_PX_PER_M).setVisible(false), "marker");
    this.npcLabel = aboveDarkness(scene.add.text(0, 0, "", style).setOrigin(0.5, 1).setScale(1 / LABEL_PX_PER_M).setVisible(false), "marker");
    this.flagPin = aboveDarkness(scene.add.image(0, 0, EVENT_ATLAS, EVENT_FRAMES.pinFlag).setDisplaySize((PIN_M * PIN_W) / PIN_H, PIN_M).setOrigin(0.5, PIN_TIP_Y / PIN_H).setVisible(false), "marker");
    this.flagArrow = aboveDarkness(scene.add.image(0, 0, EVENT_ATLAS, EVENT_FRAMES.arrowFlag).setDisplaySize(ARROW_M, ARROW_M).setVisible(false), "marker");
    this.flagTip = aboveDarkness(scene.add.image(0, 0, EVENT_ATLAS, EVENT_FRAMES.arrowTipWhite).setDisplaySize(ARROW_M * 0.5, ARROW_M * 0.5).setVisible(false), "marker");
    const low = fxLow();
    this.rateK = low ? 0.5 : 1;
    this.photo = fxAtlasReady(scene, AMBIENT);
    const nGas = halfCap(fx.maxGasParticles);
    const nSmoke = halfCap(fx.maxFlareParticles);
    const puff = (img: Phaser.GameObjects.Image, crop: { x: number; y: number }): Puff => ({ img, age: 1, life: 1, vx: 0, vy: 0, x0: 0, y0: 0, rot: 0, k: 1, crop });
    if (this.photo) {
      for (let i = 0; i < nGas; i++) {
        const f = VAPOUR_FRAMES[i % 2] as string;
        this.gas.push(puff(aboveDarkness(ambientImage(scene, f, 0), "pickup"), cropScale(f, { x: 1, y: 1 })));
      }
      for (let i = 0; i < nSmoke; i++) {
        const f = SMOKE_FRAMES[i % 3] as string;
        this.smoke.push(puff(aboveDarkness(ambientImage(scene, f, 0), "pickup"), cropScale(f, { x: 1, y: 1 })));
      }
      const sk = cropScale(FLARE_STICK, { x: 1, y: 1 });
      const lk = cropScale(FLARE_LIGHT, { x: 1, y: 1 });
      this.flarePool = ambientImage(scene, FLARE_LIGHT, CRATE_DEPTH - 0.015).setBlendMode(1).setDisplaySize(FLARE_POOL_M * lk.x, FLARE_POOL_M * lk.y);
      this.flareStick = ambientImage(scene, FLARE_STICK, CRATE_DEPTH - 0.01).setDisplaySize(FLARE_M * sk.x, FLARE_M * 0.5 * sk.y).setRotation(FLARE_ROT);
      this.flareHead = ambientImage(scene, FLARE_LIGHT, CRATE_DEPTH - 0.005).setBlendMode(1).setDisplaySize(FLARE_HEAD_M * lk.x, FLARE_HEAD_M * lk.y);
    } else {
      const one = { x: 1, y: 1 };
      for (let i = 0; i < nGas; i++) this.gas.push(puff(aboveDarkness(scene.add.image(0, 0, EVENT_ATLAS, EVENT_FRAMES.vapour).setVisible(false), "pickup"), one));
      for (let i = 0; i < nSmoke; i++) this.smoke.push(puff(aboveDarkness(scene.add.image(0, 0, EVENT_ATLAS, EVENT_FRAMES.smoke).setVisible(false), "pickup"), one));
    }
  }

  private rand(): number {
    this.seed = (Math.imul(this.seed, 1103515245) + 12345) >>> 0;
    return this.seed / 4294967296;
  }

  /** Live particle counts (tests: the caps hold). */
  liveParticles(): { gas: number; smoke: number } {
    let gas = 0;
    let smoke = 0;
    for (const p of this.gas) if (p.age < p.life) gas++;
    for (const p of this.smoke) if (p.age < p.life) smoke++;
    return { gas, smoke };
  }

  /** `arrowDiscM`: the edge-arrow disc size in metres this frame (6.8's screen-px rule). */
  update(dtS: number, look: Readonly<EventMarkerLook>, clockS: number, arrowDiscM = ARROW_M): void {
    const a = this.world.special.active;
    const gasOn = a.kind === GAS_LEAK && a.phase === EVENT_PHASE.HISS;
    const crateOn = a.kind === SUPPLY_DROP && (a.phase === EVENT_PHASE.FLARE || a.phase === EVENT_PHASE.LANDED);
    const npcOn = a.kind === SURVIVOR && look.visible;
    this.rings.clear();
    this.marks.clear();
    this.rings.setVisible(gasOn || crateOn || npcOn);
    this.marks.setVisible(gasOn);
    // Label (one text, set only when it changes).
    const text = gasOn || crateOn ? look.label : "";
    if (text !== this.shownLabel) {
      this.shownLabel = text;
      this.label.setText(text).setColor(gasOn ? "#dfe878" : EVENT_WHITE);
    }
    this.label.setVisible(text !== "" && look.visible);
    if (text !== "") this.label.setPosition(look.x, look.y - PIN_M - 0.15);

    // ---- gas leak (GL1)
    this.tank.setVisible(gasOn);
    if (gasOn) {
      this.tank.setPosition(a.x, a.y);
      this.rings.lineStyle(0.08, EVENT_GAS_HEX, 0.55 + 0.3 * Math.sin(clockS * 8));
      dashedCircle(this.rings, a.x, a.y, look.ringM, DASH_M);
      this.rings.strokePath();
      if (look.arc >= 0) {
        this.marks.lineStyle(0.1, EVENT_GAS_HEX, 0.9);
        this.marks.beginPath();
        this.marks.arc(a.x, a.y, ARC_R_M, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * look.arc, false);
        this.marks.strokePath();
      }
      this.gasAcc += GAS_PER_S * this.rateK * dtS;
      while (this.gasAcc >= 1) {
        this.gasAcc--;
        const p = this.gas[this.nextGas] as Puff;
        this.nextGas = (this.nextGas + 1) % this.gas.length;
        const ang = this.rand() * 1.2 - 0.6 - Math.PI * 0.7;
        const sp = 0.6 + this.rand();
        p.age = 0;
        p.life = GAS_LIFE_S * (0.7 + this.rand() * 0.5);
        p.vx = Math.cos(ang) * sp;
        p.vy = Math.sin(ang) * sp;
        p.x0 = a.x - 0.5 + (this.rand() - 0.5) * 0.2;
        p.y0 = a.y + (this.rand() - 0.5) * 0.2;
        p.rot = this.rand() * 6;
        p.k = 0.9;
        p.img.setPosition(p.x0, p.y0).setVisible(true);
      }
    } else this.gasAcc = 0;
    if (this.photo) stepVapour(this.gas, dtS);
    else stepPuffs(this.gas, dtS, PUFF_M, 0.7);

    // ---- supply drop (SD2 + SD3)
    this.flare.setVisible(crateOn && !this.photo);
    if (this.flareStick && this.flarePool && this.flareHead) {
      this.flareStick.setVisible(crateOn);
      this.flarePool.setVisible(crateOn);
      this.flareHead.setVisible(crateOn);
      if (crateOn) {
        // the flare burns: a flickering pool of green light round it, the white-hot head on the stick's right end
        const fl = 0.85 + 0.15 * Math.sin(clockS * 23) * Math.sin(clockS * 7.3);
        this.flareStick.setPosition(a.x + 0.5, a.y + 0.4);
        this.flarePool.setPosition(a.x + 0.75, a.y + 0.4).setAlpha(FLARE_POOL_A * fl);
        this.flareHead.setPosition(a.x + 0.5 + 0.25 * Math.cos(FLARE_ROT), a.y + 0.4 + 0.25 * Math.sin(FLARE_ROT)).setAlpha(FLARE_HEAD_A * fl);
      }
    }
    if (crateOn) {
      this.flare.setPosition(a.x + 0.5, a.y + 0.4);
      if (a.phase === EVENT_PHASE.FLARE) {
        this.smokeAcc += SMOKE_PER_S * this.rateK * dtS;
        while (this.smokeAcc >= 1) {
          this.smokeAcc--;
          const p = this.smoke[this.nextSmoke] as Puff;
          this.nextSmoke = (this.nextSmoke + 1) % this.smoke.length;
          p.age = 0;
          p.life = SMOKE_LIFE_S * (0.7 + this.rand() * 0.5);
          p.vx = 0.35 + (this.rand() - 0.5) * 0.4;
          p.vy = -0.3 + (this.rand() - 0.5) * 0.4;
          p.x0 = a.x + 0.55;
          p.y0 = a.y + 0.4;
          p.rot = this.rand() * 6;
          p.k = 0.85 + 0.3 * this.rand();
          p.img.setPosition(p.x0, p.y0).setVisible(true);
        }
      }
    }
    if (this.photo) stepSmoke(this.smoke, dtS);
    else stepPuffs(this.smoke, dtS, PUFF_M * 1.2, 0.75);
    const falling = crateOn && look.crateFall >= 0;
    const down = crateOn && look.crateDown;
    this.crate.setVisible(falling || down);
    this.chute.setVisible(falling && look.crateFall < 1);
    this.shadow.setVisible(falling || down);
    if (falling || down) {
      const z = falling ? (1 - look.crateFall) * 8 : 0; // metres up
      const s = 1 + z * 0.08;
      this.shadow.setPosition(a.x + z * 0.15 + 0.1, a.y + z * 0.2 + 0.12).setDisplaySize(1.1 * s, 0.8 * s).setAlpha(0.4 * (0.4 + (1 - z / 8) * 0.6));
      this.crate.setPosition(a.x, a.y - z * 0.2).setScale((CRATE_M / 72) * s);
      this.chute.setPosition(a.x, a.y - z * 0.2 - CRATE_M * 0.3 * s).setScale((CHUTE_M / 96) * s);
    }
    if (down && look.fill >= 0) {
      this.rings.lineStyle(0.08, EVENT_WHITE_HEX, 0.95);
      this.rings.beginPath();
      this.rings.arc(a.x, a.y, FILL_R_M, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * look.fill, false);
      this.rings.strokePath();
    }

    // ---- survivor (SV1–SV3) and the white flag
    this.updateSurvivor(dtS, look, npcOn, arrowDiscM);
  }

  private updateSurvivor(dtS: number, look: Readonly<EventMarkerLook>, on: boolean, discM: number): void {
    const n = this.world.special.survivor;
    const showNpc = on && (n.state === NPC_STATE.WAITING || n.state === NPC_STATE.FOLLOWING || n.state === NPC_STATE.SAVED);
    this.npc.setVisible(showNpc);
    if (!showNpc) this.npcShown = false;
    if (showNpc) {
      // DD3: drawn from the server's position, smoothed (it is never predicted).
      if (!this.npcShown) {
        this.npcX = n.x;
        this.npcY = n.y;
        this.npcShown = true;
      }
      const k = 1 - Math.exp(-NPC_SMOOTH_PER_S * dtS);
      const dx = n.x - this.npcX;
      const dy = n.y - this.npcY;
      if (dx * dx + dy * dy > 1e-6) this.npcFace = Math.atan2(dy, dx);
      this.npcX += dx * k;
      this.npcY += dy * k;
      this.npc.setFrame(npcFrame(n.look, look.crouch)).setPosition(this.npcX, this.npcY).setRotation(this.npcFace).setDisplaySize(NPC_M, NPC_M);
      // HP bar (white), over its head
      const hpFrac = Math.max(0, Math.min(1, n.hp / this.world.balance.events.survivor.hp));
      const bw = 0.9;
      this.rings.fillStyle(0x000000, 0.6);
      this.rings.fillRect(this.npcX - bw / 2 - 0.03, this.npcY - 0.75 - 0.03, bw + 0.06, 0.16);
      this.rings.fillStyle(EVENT_WHITE_HEX, 0.95);
      this.rings.fillRect(this.npcX - bw / 2, this.npcY - 0.75, bw * hpFrac, 0.1);
      // the leader's faint dashed 3 m pick-up circle
      if (look.leaderSlot >= 0) {
        const leader = this.world.players.get(SLOT_IDS[look.leaderSlot] ?? "");
        if (leader) {
          this.rings.lineStyle(0.05, EVENT_WHITE_HEX, 0.3);
          dashedCircle(this.rings, leader.x, leader.y, LEADER_RING_M, DASH_M);
          this.rings.strokePath();
        }
      }
    }
    const npcText = showNpc ? look.label : "";
    if (npcText !== this.shownNpcLabel) {
      this.shownNpcLabel = npcText;
      this.npcLabel.setText(npcText);
    }
    this.npcLabel.setVisible(npcText !== "");
    if (npcText !== "") this.npcLabel.setPosition(this.npcX, this.npcY - NPC_PIN_LIFT_M - PIN_M - 0.1);
    // the safe flag (S1) and its 2 m ring (S5)
    const f = look.flag;
    this.flagPin.setVisible(on && f.visible);
    if (on && f.visible) {
      this.flagPin.setPosition(f.x, f.y);
      this.rings.lineStyle(0.07, EVENT_WHITE_HEX, 0.8);
      this.rings.strokeCircle(f.x, f.y, this.world.balance.events.survivor.saveRadiusM);
    }
    this.flagArrow.setVisible(on && f.edge.visible);
    this.flagTip.setVisible(on && f.edge.visible);
    if (on && f.edge.visible) {
      this.flagArrow.setDisplaySize(discM, discM).setPosition(f.edge.x, f.edge.y);
      this.flagTip
        .setDisplaySize(discM * EVENT_ARROW_TIP_FRAC, discM * EVENT_ARROW_TIP_FRAC)
        .setPosition(f.edge.x + Math.cos(f.edge.angle) * discM * EVENT_ARROW_TIP_OFFSET, f.edge.y + Math.sin(f.edge.angle) * discM * EVENT_ARROW_TIP_OFFSET)
        .setRotation(f.edge.angle);
    }
  }
}

/** Ages, drifts, grows and fades the live puffs (the dead ones hide once). */
function stepPuffs(pool: Puff[], dtS: number, sizeM: number, alpha: number): void {
  for (const p of pool) {
    if (p.age >= p.life) {
      if (p.img.visible) p.img.setVisible(false);
      continue;
    }
    p.age += dtS;
    const u = Math.min(1, p.age / p.life);
    const s = sizeM * (0.5 + u * 1.3);
    p.img.setPosition(p.img.x + p.vx * dtS, p.img.y + p.vy * dtS).setDisplaySize(s, s).setAlpha(alpha * (1 - u));
  }
}

/**
 * Story 9.20 (EV-A): the gas jet leaves fast and hangs (0.6 × its free flight, eased out), grows, fades in fast.
 * Exported for tests (pure over the puff records).
 */
export function stepVapour(pool: Puff[], dtS: number): void {
  for (const p of pool) {
    if (p.age >= p.life) {
      if (p.img.visible) p.img.setVisible(false);
      continue;
    }
    p.age += dtS;
    const u = Math.min(1, p.age / p.life);
    const ease = (1 - (1 - u) * (1 - u)) * p.life * 0.6;
    const s = PUFF_M * (0.5 + u * 1.3) * p.k;
    p.img
      .setPosition(p.x0 + p.vx * ease, p.y0 + p.vy * ease)
      .setDisplaySize(s * p.crop.x, s * p.crop.y)
      .setRotation(p.rot)
      .setAlpha(VAPOUR_ALPHA * (1 - u) * Math.min(1, u * 8));
  }
}

/** Story 9.20 (EV-A): the signal smoke rises off the flare (0.5 m, eased over half its life) while it drifts, then hangs. */
export function stepSmoke(pool: Puff[], dtS: number): void {
  for (const p of pool) {
    if (p.age >= p.life) {
      if (p.img.visible) p.img.setVisible(false);
      continue;
    }
    p.age += dtS;
    const u = Math.min(1, p.age / p.life);
    const r = Math.min(1, u * 2);
    const lift = SMOKE_LIFT_M * (1 - (1 - r) * (1 - r));
    const s = PUFF_M * 1.2 * (0.5 + u * 1.3) * p.k;
    p.img
      .setPosition(p.x0 + p.vx * p.age, p.y0 + p.vy * p.age - lift)
      .setDisplaySize(s * p.crop.x, s * p.crop.y)
      .setRotation(p.rot + p.age * 0.3)
      .setAlpha(SMOKE_ALPHA * (1 - u) * Math.min(1, u * 10));
  }
}

/** SD2's smoke colour (tests / readability sheet). */
export const SUPPLY_SMOKE_RGB = EVENT_SMOKE_RGB;
