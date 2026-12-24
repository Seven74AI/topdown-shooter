import * as Phaser from "phaser";
import { ZOMBIE_TYPES, buildingById, buildingStats, footprint, turretStats, type Balance, type Box, type World } from "@topdown/shared";
import { fxFrame, fxTextureKey } from "./fx/fxAtlases";
import { cropOrigin, fxRand, halfCap, type FxFrame } from "./fx/fxKitCore";
import { PartSpec } from "./fxParts";
import { FxPartsView, frameSet, type FrameSet } from "./FxPartsView";
import { KillDirs, PendingKills, SawSwings, poolGeometry, seededTurn } from "./bloodFx";
import { BF, BL, CS, GUNFIRE_FAMILY, HT, ML, MZ, SG, breaksInHalves, gf, halfTint, materialOf, muzzleShapeFor, shapeK, splinterAngle, sweepSideM, type MuzzleShape } from "./gunFx";
import { SPARK_BLOOD, type SparkPool } from "./meleeFx";

type FxCaps = Balance["controls"]["fx"];

/** The parts of one look group: sets are indices into the view's frame book. */
const L_MZ: Readonly<Record<MuzzleShape, number>> = { pistol: 0, rifle: 1, shotgun: 2, turret: 3 };
const L_MZ_POOL = 4;
const L_SG_BLOOM = 5;
const L_SG_LIGHT = 6;
const L_GLINT = 7;
const L_MOTE = 8;
const L_SAW_LIGHT = 9;
const M_HIT = 0;
const M_KILL = 1;
const M_SAW = 2;
const M_SAW_DROP = 3;
const SW_MACHETE = 0;
const SW_AXE = 1;
const SW_WEDGE = 2;
const B_JAW = 0;
const B_PRINT = 1;
const B_HALVES = 2;
const B_SAWDUST = 3;
const SP_WOOD = 0;
const SP_METAL = 1;
/** Depths: marks under the bodies (splats were 1), matter over them, light on top (muzzle / rings were 9). */
const D = Object.freeze({ pools: 1, gloss: 1.05, killDrops: 1.1, hitDrops: 1.15, sawSmear: 1.2, sawSplats: 1.25, dust: 6, bits: 6.1, splinters: 6.2, mist: 6.3, sweeps: 7, smoke: 10.15, sparks: 10.18, light: 10.2, rings: 9 }); // Story 9.3 (Q7): gunfire light / smoke / sparks above the survivor (body 10), under the flame stream (10.25)
/** Fixed pool sizes of the parts without a cap of their own in `controls.json` (rare or short-lived). */
const LIGHT_CAP = 64;
const RING_CAP = 16;
const BITS_CAP = 48;
const GHOST_CAP = 8;
const SMEAR_CAP = 8;

const DEG = Math.PI / 180;

/**
 * Story 9.16: the photoreal gunfire, hits and blood (MZ-A, SG-G, TR-G's dust handover, HT-G, BL-G, ML-A, CS-A,
 * BF-G), drawn from the `gunfire` atlas with pooled parts (`FxPartsView`). Made by `FxView` only when the atlas is
 * ready at the run's start (9.6 B2); otherwise FxView draws today's effects for the whole run.
 *
 * Everything is animated on this view's own clock (stopped while a solo run is paused), by time, in `update`: no
 * tween, no `Array.find`, no allocation per event or per frame. Caps from `controls.json › fx` (halved by `?fx=low`),
 * per-event counts halved by `?fx=low` too.
 */
/** Story 9.5 (DC-200): kill blood stays until the wave ends (then fades over `BLOOD_CLEAR_MS`). */
const BLOOD_STAY_MS = 3_600_000;
const BLOOD_CLEAR_MS = 1_000;

export class GunfireFx {
  private clock = 0;
  /** Frames drained so far (a kill and its hit arrive in the same one). */
  private frameNo = 0;
  private readonly spec = new PartSpec();
  private readonly rnd = fxRand(0x9_16);
  private readonly box: Box = { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  private readonly v = { x: 0, y: 0 };
  private readonly pool = { x: 0, y: 0, along: 0, across: 0 };
  private readonly light: FxPartsView;
  private readonly smoke: FxPartsView;
  private readonly dust: FxPartsView;
  private readonly mist: FxPartsView;
  private readonly hitDrops: FxPartsView;
  private readonly pools: FxPartsView;
  private readonly gloss: FxPartsView;
  private readonly killDrops: FxPartsView;
  private readonly sawSplats: FxPartsView;
  private readonly sawSmear: FxPartsView;
  private readonly sweeps: FxPartsView;
  private readonly rings: FxPartsView;
  private readonly bits: FxPartsView;
  private readonly splinters: FxPartsView;
  private readonly ghosts: FxPartsView;
  private readonly all: readonly FxPartsView[];
  /** Story 9.4: told the direction of every kill's blood once it is known (the dying body falls onto its pool). */
  onKillDir: ((id: number, dx: number, dy: number) => void) | null = null;
  /** The Chainsaw's sparks drawn as streaks (steel, ADD) and drops (blood), one image per spark slot. */
  private readonly sparkImgs: Phaser.GameObjects.Image[] = [];
  private readonly sparkBlood: Phaser.GameObjects.Image[] = [];
  private readonly sparkFrames: readonly string[];
  private readonly sparkShown: Int8Array;
  /** Display origins of the spark frames (cropped: `cropOrigin`) and of the blood drop. */
  private readonly sparkOx: Float32Array;
  private readonly sparkOy: Float32Array;
  private readonly sparkSw: number;
  private readonly sparkSh: number;
  private readonly sawDropSw: number;
  /** BL-G kill direction (CC-B1). */
  readonly killDirs: KillDirs;
  private readonly pending = new PendingKills();
  private readonly sawSwings = new SawSwings();
  private kills = 0;
  private dustCount = 0;
  private cuts = 0;
  /** The saw's wet smear under each running saw (per player: slot, last cut, place). */
  private readonly smearOwner: (string | null)[] = new Array<string | null>(SMEAR_CAP).fill(null);
  private readonly smearSlot = new Int32Array(SMEAR_CAP).fill(-1);
  private readonly smearAt = new Float64Array(SMEAR_CAP);
  private readonly smearX = new Float32Array(SMEAR_CAP);
  private readonly smearY = new Float32Array(SMEAR_CAP);
  private readonly n: Readonly<{ smoke: number; sgSmoke: number; jet: number; hitDrops: number; mist: number; killDrops: number; sawDrops: number; motes: number; snapDust: number; splinters: number; dust: number }>;
  /** Baked sweep ranges (ML-A pictures: machete 1.8 m, axe 2.2 m) and the wedge's (1.5 m). */
  private static readonly MACHETE_R = 1.8;
  private static readonly AXE_R = 2.2;

  private constructor(
    private readonly scene: Phaser.Scene,
    private readonly balance: Balance,
    sets: SetBook,
    caps: FxCaps,
    capacity: number,
    low: boolean,
  ) {
    const tex = fxTextureKey(GUNFIRE_FAMILY);
    const mk = (cap: number, depth: number, add: boolean, s: readonly FrameSet[], texture = tex): FxPartsView => new FxPartsView(scene, cap, texture, depth, add, s);
    this.light = mk(LIGHT_CAP, D.light, true, sets.light);
    this.smoke = mk(halfCap(caps.maxGunSmoke, low), D.smoke, false, sets.smoke);
    this.dust = mk(halfCap(caps.maxShotDust, low), D.dust, false, sets.dust);
    this.mist = mk(halfCap(BL.mistCap, low), D.mist, false, sets.mist);
    this.hitDrops = mk(halfCap(caps.maxHitDrops, low), D.hitDrops, false, sets.hitDrops);
    this.pools = mk(halfCap(caps.maxBloodPools, low), D.pools, false, sets.pools);
    this.gloss = mk(halfCap(caps.maxBloodPools, low), D.gloss, true, sets.gloss);
    this.killDrops = mk(halfCap(BL.dropCap, low), D.killDrops, false, sets.killDrops);
    this.sawSplats = mk(halfCap(caps.maxSawSplats, low), D.sawSplats, false, sets.sawSplats);
    this.sawSmear = mk(SMEAR_CAP, D.sawSmear, false, sets.sawSplats);
    this.sweeps = mk(caps.maxSwingArcs, D.sweeps, false, sets.sweeps);
    this.rings = mk(RING_CAP, D.rings, true, sets.rings);
    this.bits = mk(BITS_CAP, D.bits, false, sets.bits);
    this.splinters = mk(halfCap(caps.maxSplinters, low), D.splinters, false, sets.splinters);
    this.ghosts = mk(GHOST_CAP, D.bits, false, [WHITE_SET], "__WHITE");
    this.all = [this.light, this.smoke, this.dust, this.mist, this.hitDrops, this.pools, this.gloss, this.killDrops, this.sawSplats, this.sawSmear, this.sweeps, this.rings, this.bits, this.splinters, this.ghosts];
    this.killDirs = new KillDirs(capacity);
    const h = (k: number): number => (low ? Math.max(1, k >> 1) : k);
    this.n = { smoke: low ? 1 : 2, sgSmoke: low ? 1 : 2, jet: low ? 1 : 2, hitDrops: h(4), mist: h(4), killDrops: h(6), sawDrops: low ? 3 : CS.dropsPerCut, motes: h(BF.motes), snapDust: h(BF.snapDust), splinters: h(BF.splinters), dust: low ? 2 : BF.dust };
    this.low = low;
    this.sparkFrames = sets.sparkFrames;
    this.sparkOx = sets.sparkOx;
    this.sparkOy = sets.sparkOy;
    this.sparkShown = new Int8Array(caps.maxChainsawSparks).fill(-1);
    const sf = sets.sparkFrame;
    this.sparkSw = sf.sw;
    this.sparkSh = sf.sh;
    this.sawDropSw = sets.sawDropSw;
  }
  private readonly low: boolean;

  /**
   * The view for this run, or null when the atlas isn't there (or a frame is missing: never a blank effect). The
   * caller decided the atlas is ready (`fxAtlasReady`, once); this looks every frame up once.
   */
  static create(scene: Phaser.Scene, balance: Balance, capacity: number, low: boolean, lookup: (name: string) => FxFrame | null = (n) => fxFrame(GUNFIRE_FAMILY, n)): GunfireFx | null {
    const sets = buildSets(lookup);
    if (!sets) return null;
    return new GunfireFx(scene, balance, sets, balance.controls.fx, capacity, low);
  }

  /* ------------------------------------------------------------------ helpers */
  private s(): PartSpec {
    return this.spec.reset();
  }

  /* ------------------------------------------------------------------ MZ-A + SG-G */
  /** A shot from (x, y) along (dx, dy): MZ-A's flash, light pool and smoke; the shotgun's SG-G bloom instead. */
  fired(x: number, y: number, dx: number, dy: number, weapon: string, scale: number): void {
    const now = this.clock;
    const rot = Math.atan2(dy, dx);
    if (weapon === "shotgun") {
      this.shotgun(x, y, dx, dy, rot, now);
      return;
    }
    this.muzzle(x, y, dx, dy, rot, muzzleShapeFor(weapon), scale, now);
  }

  /** `turret.fired`: the turret's twin jets at scale 1. */
  turret(x: number, y: number, dx: number, dy: number): void {
    this.muzzle(x, y, dx, dy, Math.atan2(dy, dx), "turret", 1, this.clock);
  }

  private muzzle(x: number, y: number, dx: number, dy: number, rot: number, shape: MuzzleShape, scale: number, now: number): void {
    const k = scale / shapeK(shape);
    let s = this.s();
    s.set = L_MZ[shape];
    s.stepMs = MZ.frameMs;
    s.lifeMs = MZ.ms;
    s.x = x;
    s.y = y;
    s.w0 = s.w1 = MZ.wM * k;
    s.h0 = s.h1 = MZ.hM * k;
    s.rot = rot;
    s.outTo = 0; // no fade: 3 frames, then gone
    this.light.spawn(s, now);
    s = this.s();
    s.set = L_MZ_POOL;
    s.lifeMs = MZ.poolMs;
    s.x = x + dx * MZ.poolAheadM;
    s.y = y + dy * MZ.poolAheadM;
    s.w0 = s.w1 = s.h0 = s.h1 = MZ.poolM * scale;
    s.alpha = MZ.poolAlpha;
    s.outTo = MZ.poolMs;
    this.light.spawn(s, now);
    for (let j = 0; j < this.n.smoke; j++) {
      s = this.s();
      const delay = MZ.smokeDelayMs + j * MZ.smokeStaggerMs;
      const ahead = (MZ.smokeAheadM + j * MZ.smokeStepM) * scale;
      const side = j ? 0.05 : -0.04;
      s.set = 0;
      s.frame = j & 1;
      s.delayMs = delay;
      s.lifeMs = delay + MZ.smokeMs;
      s.x = x + dx * ahead - dy * side;
      s.y = y + dy * ahead + dx * side;
      s.dx = dx * MZ.smokeDriftM * scale;
      s.dy = dy * MZ.smokeDriftM * scale - MZ.smokeRiseM;
      s.moveMs = delay + MZ.smokeMs;
      s.w0 = s.h0 = MZ.smokeW0 * scale;
      s.w1 = s.h1 = MZ.smokeW1 * scale;
      s.growMs = delay + MZ.smokeMs;
      s.rot = j;
      s.spin = 0.8;
      s.alpha = MZ.smokeAlpha;
      s.inMs = MZ.smokeInMs;
      s.outFrom = delay;
      s.outTo = delay + MZ.smokeMs;
      this.smoke.spawn(s, now);
    }
  }

  private shotgun(x: number, y: number, dx: number, dy: number, rot: number, now: number): void {
    let s = this.s();
    s.set = L_SG_BLOOM;
    s.stepMs = SG.bloomFrameMs;
    s.lifeMs = SG.bloomMs;
    s.x = x;
    s.y = y;
    s.w0 = s.w1 = SG.bloomW;
    s.h0 = s.h1 = SG.bloomH;
    s.rot = rot;
    s.outTo = 0;
    this.light.spawn(s, now);
    s = this.s();
    s.set = L_SG_LIGHT;
    s.lifeMs = SG.lightMs;
    s.x = x - dx * SG.lightBehindM;
    s.y = y - dy * SG.lightBehindM;
    s.w0 = s.w1 = s.h0 = s.h1 = SG.lightM;
    s.alpha = SG.lightAlpha;
    s.outTo = SG.lightMs;
    this.light.spawn(s, now);
    for (let j = 0; j < this.n.sgSmoke; j++) {
      s = this.s();
      const delay = MZ.smokeDelayMs + j * 30;
      const ahead = SG.smokeAheadM + j * SG.smokeStepM;
      const side = -0.05 + j * 0.06;
      s.set = 0;
      s.frame = 2 + (j & 1);
      s.delayMs = delay;
      s.lifeMs = delay + SG.smokeMs;
      s.x = x + dx * ahead - dy * side;
      s.y = y + dy * ahead + dx * side;
      // drifts sideways (across the shot), a little back: the fan stays clear
      s.dx = dx * (0.2 - SG.smokeBackM) + dy * SG.smokeSideM;
      s.dy = dy * (0.2 - SG.smokeBackM) - dx * SG.smokeSideM;
      s.moveMs = delay + SG.smokeMs;
      s.w0 = s.h0 = SG.smokeW0;
      s.w1 = s.h1 = SG.smokeW1;
      s.growMs = delay + SG.smokeMs;
      s.rot = j;
      s.spin = 0.6;
      s.alpha = SG.smokeAlpha;
      s.inMs = SG.smokeInMs;
      s.outFrom = delay;
      s.outTo = delay + SG.smokeMs;
      this.smoke.spawn(s, now);
    }
  }

  /** SG-G: a pellet stopped at (x, y) (its range or what it hit): one lit dust kick (low: every other). */
  pelletEnded(x: number, y: number): void {
    const k = this.dustCount++;
    if (this.low && (k & 1) === 1) return;
    const s = this.s();
    s.set = 0;
    s.frame = k % 3;
    s.lifeMs = SG.dustMs;
    s.x = x;
    s.y = y;
    s.dx = SG.dustDx;
    s.dy = SG.dustDy;
    s.moveMs = SG.dustMs;
    s.ease = false;
    s.w0 = s.h0 = SG.dustW0;
    s.w1 = s.h1 = SG.dustW1;
    s.growMs = SG.dustMs;
    s.rot = k;
    s.alpha = SG.dustAlpha;
    s.inMs = SG.dustInMs;
    s.outTo = SG.dustMs;
    this.dust.spawn(s, this.clock);
  }

  /* ------------------------------------------------------------------ HT-G */
  /** A hit on zombie slot `id` at (x, y) going (dx, dy): the exit jet and the drops on the line (the flash is ZombieView's). */
  hit(id: number, x: number, y: number, dx: number, dy: number): void {
    const l = Math.hypot(dx, dy);
    if (!(l > 1e-6)) return;
    dx /= l;
    dy /= l;
    this.killDirs.hit(id, dx, dy, this.frameNo);
    const now = this.clock;
    const th = Math.atan2(dy, dx);
    const ex = x + dx * HT.edgeM;
    const ey = y + dy * HT.edgeM;
    for (let j = 0; j < this.n.jet; j++) {
      const s = this.s();
      const a = th + (j - 0.5) * HT.jetSpread;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const delay = j * HT.jetStaggerMs;
      s.set = M_HIT;
      s.frame = j & 1;
      s.delayMs = delay;
      s.lifeMs = delay + HT.jetMs;
      s.x = ex + ca * HT.jetD0;
      s.y = ey + sa * HT.jetD0;
      s.dx = ca * (HT.jetD1 - HT.jetD0);
      s.dy = sa * (HT.jetD1 - HT.jetD0);
      s.moveMs = delay + HT.jetMs;
      s.w0 = HT.jetW0;
      s.w1 = HT.jetW1;
      s.h0 = HT.jetH0;
      s.h1 = HT.jetH1;
      s.growMs = delay + HT.jetMs;
      s.rot = a;
      s.alpha = HT.jetAlpha;
      s.outFrom = delay;
      s.outTo = delay + HT.jetMs;
      this.mist.spawn(s, now);
    }
    const r = this.rnd;
    r.seed(0x4854 + id * 131 + (this.kills + this.cuts + this.frameNo) * 7);
    for (let j = 0; j < this.n.hitDrops; j++) {
      const a = th + (r.next() - 0.5) * 2 * HT.dropHalf;
      const d = HT.dropD0 + r.next() * (HT.dropD1 - HT.dropD0);
      const s = this.s();
      s.set = 0;
      s.frame = j % 3;
      s.lifeMs = HT.dropFlyMs + HT.dropStayMs;
      s.x = ex;
      s.y = ey;
      s.dx = Math.cos(a) * d;
      s.dy = Math.sin(a) * d;
      s.moveMs = HT.dropFlyMs;
      s.arcM = HT.dropArcM;
      s.w0 = s.h0 = 0.05;
      s.w1 = s.h1 = HT.dropW;
      s.growMs = HT.dropFlyMs;
      s.rot = a;
      s.alpha = HT.dropAlpha;
      s.outFrom = HT.dropFlyMs;
      s.outTo = HT.dropFlyMs + HT.dropStayMs;
      this.hitDrops.spawn(s, now);
    }
  }

  /* ------------------------------------------------------------------ BL-G */
  /** `zombie.killed`: the blood of zombie slot `id` (radius from its type), thrown along its kill direction. */
  killed(id: number, x: number, y: number, weapon: string, world: Readonly<World> | null): void {
    const r = this.radiusOf(id, world);
    if (this.killDirs.dirOf(id, this.frameNo, this.v)) {
      this.killDirs.reset(id);
      this.blood(id, x, y, r, this.v.x, this.v.y);
      return;
    }
    // no hit with it (a quiet Chainsaw cut, a trap, fire …): wait for the frame's saw swings (they come after)
    if (!this.pending.add(id, x, y, r, weapon === "chainsaw")) {
      seededTurn(id, this.kills, this.v);
      this.blood(id, x, y, r, this.v.x, this.v.y);
    }
  }

  /**
   * Story 9.23 (RR2-N1): the blood `killed` would have laid for zombie slot `id` (radius `radiusM`) at (x, y), thrown
   * along (dx, dy): a nameless kill in a fire that a same-frame blast burst (`ZombieDeathView.fireBlast`; the kill event
   * gave it none).
   */
  blastKilled(id: number, x: number, y: number, radiusM: number, dx: number, dy: number): void {
    this.blood(id, x, y, radiusM, dx, dy);
  }

  private radiusOf(id: number, world: Readonly<World> | null): number {
    const z = world?.zombies;
    const t = z && id >= 0 && id < z.type.length ? z.type[id] : undefined;
    const types = this.balance.zombies.types as Record<string, { radiusM: number } | undefined>;
    const name = t !== undefined ? ZOMBIE_NAMES[t as number] : undefined;
    return (name ? types[name]?.radiusM : undefined) ?? 0.35;
  }

  private blood(id: number, x: number, y: number, radiusM: number, dx: number, dy: number): void {
    this.onKillDir?.(id, dx, dy);
    const now = this.clock;
    const k = this.kills++;
    const th = Math.atan2(dy, dx);
    const p = poolGeometry(x, y, dx, dy, radiusM, this.pool);
    let s = this.s();
    s.set = 0;
    s.frame = (id + k) % 3;
    s.delayMs = BL.poolDelayMs;
    s.lifeMs = BLOOD_STAY_MS;
    s.x = p.x;
    s.y = p.y;
    s.w0 = p.along * 0.3;
    s.w1 = p.along;
    s.h0 = p.across * 0.3;
    s.h1 = p.across;
    s.growMs = 300;
    s.rot = th;
    s.alpha = BL.poolAlpha;
    s.inMs = BL.poolInMs;
    s.outFrom = BLOOD_STAY_MS; // no fade until the wave ends (then `waveEnded`)
    s.outTo = BLOOD_STAY_MS;
    this.pools.spawn(s, now);
    s.alpha = BL.glossAlpha;
    s.out2From = BL.glossDryFrom;
    s.out2To = BL.glossDryTo;
    this.gloss.spawn(s, now);
    const r = this.rnd;
    r.seed(0xb1 + id * 977 + k * 31);
    for (let j = 0; j < this.n.killDrops; j++) {
      const a = th + (r.next() - 0.5) * 2 * BL.dropHalf;
      const d = BL.dropD0 + r.next() * (BL.dropD1 - BL.dropD0);
      s = this.s();
      s.set = 0;
      s.frame = j & 1;
      s.lifeMs = BLOOD_STAY_MS;
      s.x = x;
      s.y = y;
      s.dx = Math.cos(a) * d;
      s.dy = Math.sin(a) * d;
      s.moveMs = BL.dropFlyMs;
      s.arcM = BL.dropArcM;
      s.w0 = s.h0 = 0.05;
      s.w1 = s.h1 = BL.dropW;
      s.growMs = BL.dropFlyMs;
      s.rot = a;
      s.alpha = BL.dropAlpha;
      s.outFrom = BLOOD_STAY_MS; // no fade until the wave ends (then `waveEnded`)
      s.outTo = BLOOD_STAY_MS;
      this.killDrops.spawn(s, now);
    }
    for (let j = 0; j < this.n.mist; j++) {
      const a = th + (j - (this.n.mist - 1) / 2) * BL.mistFan;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const delay = j * BL.mistStaggerMs;
      s = this.s();
      s.set = M_KILL;
      s.frame = j % 3;
      s.delayMs = delay;
      s.lifeMs = delay + BL.mistMs;
      s.x = x + ca * BL.mistD0;
      s.y = y + sa * BL.mistD0;
      s.dx = ca * (BL.mistD1 - BL.mistD0);
      s.dy = sa * (BL.mistD1 - BL.mistD0);
      s.moveMs = delay + BL.mistMs;
      s.w0 = s.h0 = BL.mistW0;
      s.w1 = s.h1 = BL.mistW1;
      s.growMs = delay + BL.mistMs;
      s.rot = j;
      s.alpha = BL.mistAlpha;
      s.inMs = BL.mistInMs;
      s.outFrom = delay;
      s.outTo = delay + BL.mistMs;
      this.mist.spawn(s, now);
    }
  }

  /**
   * Story 9.5 (DC-200): the wave ended: every kill pool, gloss and drop fades out over `BLOOD_CLEAR_MS` (they stay
   * until then, capped at `controls.fx.maxBloodPools`: the oldest gives way when full).
   */
  waveEnded(): void {
    for (const v of [this.pools, this.gloss, this.killDrops]) v.fadeOutAll(this.clock, BLOOD_CLEAR_MS);
  }

  /**
   * Story 9.5 (GO-*): a gore kill's extra blood at (x, y), thrown along (dx, dy): more drops, further (the page's
   * `bloodBLG` × 1.5 for the Chainsaw, × 1.3 for the Shotgun, × 1.4 for a blast), and the Fire Axe's stump spurting 3
   * times to the side. Stays with the pools.
   */
  goreBlood(x: number, y: number, dx: number, dy: number, kind: string, radiusM: number, gore = true): void {
    // the page's `bloodBLG(more)`: round(6 × more) drops in all (saw 9, shotgun 8, blast 8); with Blood only the shotgun
    // throws a plain kill's and the blast × 1.3 (review N2)
    const more = kind === "saw" ? 1.5 : kind === "blast" ? (gore ? 1.4 : 1.3) : kind === "shotgun" && gore ? 1.3 : 1;
    const th = Math.atan2(dy, dx);
    const k = radiusM / 0.35;
    const r = this.rnd;
    r.seed(0x90e + this.kills * 131);
    const extra = Math.round(this.n.killDrops * more) - this.n.killDrops; // on top of the kill's own drops
    for (let j = 0; j < extra; j++) this.goreDrop(x, y, th + (r.next() - 0.5) * 2 * BL.dropHalf * more, (BL.dropD0 + r.next() * (BL.dropD1 - BL.dropD0) * more) * k, BL.dropW + 0.04 * (more - 1), j * 15);
    if (kind === "axe" && gore) for (let j = 0; j < 3; j++) this.goreDrop(x, y, th - Math.PI / 2 + (r.next() - 0.5) * 0.5, (0.25 + 0.12 * j) * k, BL.dropW * 1.4, j * 100);
  }
  /** Story 9.5: a piece landed at (x, y): a smear under it. */
  pieceSmear(x: number, y: number, rot: number): void {
    this.goreDrop(x, y, rot, 0, BL.dropW * 2.3, 0);
  }
  private goreDrop(x: number, y: number, a: number, d: number, w: number, delayMs: number): void {
    const s = this.s();
    s.set = 0;
    s.frame = (this.cuts + this.kills) & 1;
    s.delayMs = delayMs;
    s.lifeMs = BLOOD_STAY_MS;
    s.x = x;
    s.y = y;
    s.dx = Math.cos(a) * d;
    s.dy = Math.sin(a) * d;
    s.moveMs = d > 0 ? delayMs + BL.dropFlyMs : 0;
    s.arcM = d > 0 ? BL.dropArcM : 0;
    s.w0 = s.h0 = d > 0 ? 0.05 : w;
    s.w1 = s.h1 = w;
    s.growMs = delayMs + BL.dropFlyMs;
    s.rot = a;
    s.alpha = BL.dropAlpha;
    s.outFrom = BLOOD_STAY_MS; // no fade until the wave ends (then `waveEnded`)
    s.outTo = BLOOD_STAY_MS;
    this.killDrops.spawn(s, this.clock);
  }

  /* ------------------------------------------------------------------ ML-A */
  /** A machete / axe swing from (x, y) along (dx, dy): the sector swept in 4 frames + a glint riding the blade. */
  swing(x: number, y: number, dx: number, dy: number, arcDeg: number, rangeM: number, heavy: boolean): void {
    const now = this.clock;
    const rot = Math.atan2(dy, dx);
    const baked = heavy ? GunfireFx.AXE_R : GunfireFx.MACHETE_R;
    const side = sweepSideM(baked) * (rangeM / baked);
    const sweepMs = heavy ? ML.axeSweepMs : ML.sweepMs;
    const endMs = heavy ? ML.axeEndMs : ML.endMs;
    let s = this.s();
    s.set = heavy ? SW_AXE : SW_MACHETE;
    s.stepMs = sweepMs / 4;
    s.lifeMs = endMs;
    s.x = x;
    s.y = y;
    s.w0 = s.w1 = s.h0 = s.h1 = side;
    s.rot = rot;
    s.outFrom = sweepMs;
    s.outTo = endMs;
    this.sweeps.spawn(s, now);
    const half = (arcDeg / 2) * DEG;
    s = this.s();
    s.set = L_GLINT;
    s.lifeMs = sweepMs + ML.glintTailMs;
    s.x = x;
    s.y = y;
    s.orbitR = rangeM * ML.glintR;
    s.orbitA0 = rot - half;
    s.orbitDA = 2 * half;
    s.moveMs = sweepMs;
    s.ease = false;
    s.w0 = s.w1 = s.h0 = s.h1 = heavy ? ML.axeGlintM : ML.glintM;
    s.inMs = (sweepMs + ML.glintTailMs) / 2;
    s.outFrom = (sweepMs + ML.glintTailMs) / 2;
    s.outTo = sweepMs + ML.glintTailMs;
    this.light.spawn(s, now);
  }

  /* ------------------------------------------------------------------ CS-A */
  /** One Chainsaw tick (the sparks are FxView's `SparkPool`; `cut` > 0 when it cut flesh): wedge, light, blood. */
  sawCut(playerId: string, x: number, y: number, dx: number, dy: number, arcDeg: number, rangeM: number, cut: number): void {
    const now = this.clock;
    const c = this.cuts++;
    const rot = Math.atan2(dy, dx);
    this.sawSwings.add(x, y, dx, dy, rangeM, arcDeg, 0.6);
    let s = this.s();
    s.set = SW_WEDGE;
    s.lifeMs = CS.wedgeMs;
    s.x = x;
    s.y = y;
    s.w0 = s.w1 = s.h0 = s.h1 = ((Math.ceil(CS.wedgeR * 2 * CS.wedgePxPerM) + 4) / CS.wedgePxPerM) * (rangeM / CS.wedgeR);
    s.rot = rot;
    s.outTo = CS.wedgeMs;
    this.sweeps.spawn(s, now);
    const tip = rangeM * 0.75;
    const tx = x + dx * tip;
    const ty = y + dy * tip;
    s = this.s();
    s.set = L_SAW_LIGHT;
    s.lifeMs = CS.lightMs;
    s.x = tx;
    s.y = ty;
    s.w0 = s.w1 = s.h0 = s.h1 = CS.lightM;
    s.alpha = 0.3 + 0.15 * Math.abs(Math.sin(c * 2.7));
    s.outTo = CS.lightMs / 0.6;
    this.light.spawn(s, now);
    if (cut <= 0) return;
    const bx = tx + dx * 0.1;
    const by = ty + dy * 0.1;
    s = this.s();
    s.set = M_SAW;
    s.lifeMs = CS.mistMs;
    s.x = bx + dx * 0.2;
    s.y = by + dy * 0.2;
    s.w0 = s.h0 = CS.mistW0;
    s.w1 = s.h1 = CS.mistW1;
    s.growMs = CS.mistMs;
    s.rot = c * 1.7;
    s.alpha = CS.mistAlpha;
    s.outTo = CS.mistMs;
    this.mist.spawn(s, now);
    const r = this.rnd;
    r.seed(0xc5 + c * 97);
    for (let j = 0; j < this.n.sawDrops; j++) {
      const a = rot + (r.next() - 0.5) * 2 * CS.dropHalf + (j & 1 ? CS.dropBias : -CS.dropBias);
      const d = CS.dropD0 + r.next() * (CS.dropD1 - CS.dropD0);
      const fly = CS.dropFly0 + r.next() * (CS.dropFly1 - CS.dropFly0);
      const w = CS.splatW0 + r.next() * (CS.splatW1 - CS.splatW0);
      const ex = Math.cos(a) * d;
      const ey = Math.sin(a) * d;
      s = this.s();
      s.set = M_SAW_DROP;
      s.frame = j & 1;
      s.lifeMs = fly;
      s.x = bx;
      s.y = by;
      s.dx = ex;
      s.dy = ey;
      s.moveMs = fly;
      s.w0 = s.w1 = s.h0 = s.h1 = CS.dropW;
      s.rot = a;
      s.alpha = 0.95;
      s.outTo = 0;
      this.mist.spawn(s, now);
      // the splat it leaves, from the moment it lands (the ring keeps the last N)
      s.set = 0;
      s.delayMs = fly;
      s.lifeMs = fly + CS.splatStayMs;
      s.x = bx + ex;
      s.y = by + ey;
      s.dx = s.dy = 0;
      s.moveMs = 0;
      s.w0 = s.w1 = s.h0 = s.h1 = w;
      s.rot = c + j;
      s.alpha = CS.splatAlpha;
      s.outFrom = fly + CS.splatStayMs - 1000;
      s.outTo = fly + CS.splatStayMs;
      this.sawSplats.spawn(s, now);
    }
    this.smear(playerId, bx + dx * CS.smearAheadM, by + dy * CS.smearAheadM, rot, now);
  }

  /** CS-A: the wet smear under the cut grows while this player's saw keeps biting the same spot. */
  private smear(playerId: string, x: number, y: number, rot: number, now: number): void {
    let k = -1;
    let free = -1;
    let oldest = 0;
    for (let i = 0; i < SMEAR_CAP; i++) {
      if (this.smearOwner[i] === playerId) k = i;
      if (free < 0 && (this.smearSlot[i] as number) < 0) free = i;
      if ((this.smearAt[i] as number) < (this.smearAt[oldest] as number)) oldest = i;
    }
    const slot = k >= 0 ? (this.smearSlot[k] as number) : -1;
    const near = k >= 0 && now - (this.smearAt[k] as number) <= 300 && Math.hypot(x - (this.smearX[k] as number), y - (this.smearY[k] as number)) < 0.6;
    if (near && slot >= 0 && this.sawSmear.core.isLive(slot)) {
      this.sawSmear.core.extend(slot, now, CS.smearStayMs);
      this.smearAt[k] = now;
      return;
    }
    const e = k >= 0 ? k : free >= 0 ? free : oldest;
    const s = this.s();
    s.set = 0;
    s.frame = 1;
    s.lifeMs = CS.smearStayMs;
    s.x = x;
    s.y = y;
    s.w0 = s.h0 = CS.smearW0;
    s.w1 = s.h1 = CS.smearW1;
    s.growMs = CS.smearGrowMs;
    s.rot = rot + 0.6;
    s.alpha = CS.smearAlpha;
    s.outTo = CS.smearStayMs;
    this.smearOwner[e] = playerId;
    this.smearSlot[e] = this.sawSmear.spawn(s, now);
    this.smearAt[e] = now;
    this.smearX[e] = x;
    this.smearY[e] = y;
  }

  /** CS-A: the Chainsaw's sparks as hot streaks cooling white-yellow → dull red; its blood sparks as drops. */
  drawSparks(sp: SparkPool): void {
    const imgs = this.sparkImgs;
    const blood = this.sparkBlood;
    for (let k = 0; k < sp.cap; k++) {
      const alive = (sp.lifeMs[k] as number) > 0;
      const isBlood = sp.kind[k] === SPARK_BLOOD;
      const steel = imgs[k];
      const drop = blood[k];
      if (!alive) {
        if (steel?.visible) steel.setVisible(false);
        if (drop?.visible) drop.setVisible(false);
        continue;
      }
      const a = sp.alpha(k);
      const x = sp.x[k] as number;
      const y = sp.y[k] as number;
      if (isBlood) {
        if (steel?.visible) steel.setVisible(false);
        const img = drop ?? (blood[k] = this.scene.add.image(0, 0, fxTextureKey(GUNFIRE_FAMILY), this.sparkFrames[3]).setOrigin(this.sparkOx[3] as number, this.sparkOy[3] as number).setDepth(D.sparks));
        const sc = CS.bloodSparkM / this.sawDropSw;
        img.setPosition(x, y).setScale(sc).setAlpha(0.95).setVisible(true);
        continue;
      }
      if (drop?.visible) drop.setVisible(false);
      const img = steel ?? (imgs[k] = this.scene.add.image(0, 0, fxTextureKey(GUNFIRE_FAMILY), this.sparkFrames[0]).setDepth(D.sparks).setBlendMode(Phaser.BlendModes.ADD));
      const u = 1 - a;
      const fi = u < 0.33 ? 0 : u < 0.66 ? 1 : 2;
      if (this.sparkShown[k] !== fi) {
        this.sparkShown[k] = fi;
        img.setFrame(this.sparkFrames[fi] as string).setOrigin(this.sparkOx[fi] as number, this.sparkOy[fi] as number);
      }
      const vx = sp.vx[k] as number;
      const vy = sp.vy[k] as number;
      const len = CS.sparkW0 + Math.hypot(vx, vy) * CS.sparkWv;
      img
        .setPosition(x, y)
        .setRotation(Math.atan2(vy, vx))
        .setScale(len / this.sparkSw, CS.sparkH / this.sparkSh)
        .setAlpha(1 - u * 0.5)
        .setVisible(true);
    }
  }

  /** Live spark images (tests). */
  get visibleSparks(): number {
    let n = 0;
    for (const i of this.sparkImgs) if (i?.visible) n++;
    for (const i of this.sparkBlood) if (i?.visible) n++;
    return n;
  }

  /* ------------------------------------------------------------------ BF-G */
  /** The footprint of building `id` (a live one) or of a type at a grid place; its long axis and size. */
  private foot(minX: number, minY: number, maxX: number, maxY: number, out: Foot): Foot {
    const w = maxX - minX;
    const h = maxY - minY;
    out.x = (minX + maxX) / 2;
    out.y = (minY + maxY) / 2;
    out.long = Math.max(w, h);
    out.short = Math.min(w, h);
    out.rot = w >= h ? 0 : Math.PI / 2;
    out.minX = minX;
    out.minY = minY;
    return out;
  }
  private readonly ft: Foot = { x: 0, y: 0, long: 0, short: 0, rot: 0, minX: 0, minY: 0 };

  private liveFoot(world: Readonly<World> | null, buildingId: number, x: number, y: number): Foot {
    const b = world ? buildingById(world, buildingId) : undefined;
    if (b) return this.foot(b.minX, b.minY, b.maxX, b.maxY, this.ft);
    return this.foot(x - 0.5, y - 0.5, x + 0.5, y + 0.5, this.ft);
  }

  /** Story 14.6: a turret is square, the band pictures are made for a wall: `TurretView` draws a turret's own. */
  private squareBand(world: Readonly<World> | null, buildingId: number): boolean {
    const b = world ? buildingById(world, buildingId) : undefined;
    return world !== null && b !== undefined && turretStats(world.balance, b.type) !== undefined;
  }

  /** `building.repaired`: a green band on the footprint's outline spreading 1 → 1.25× and fading, + motes. */
  repaired(world: Readonly<World> | null, buildingId: number, x: number, y: number): void {
    const f = this.liveFoot(world, buildingId, x, y);
    const now = this.clock;
    const oW = f.long + 2 * BF.padM;
    const oH = f.short + 2 * BF.padM;
    let s = this.s();
    s.set = 0;
    s.lifeMs = BF.ms;
    s.x = f.x;
    s.y = f.y;
    s.w0 = oW;
    s.w1 = oW * (1 + BF.repairGrow);
    s.h0 = oH;
    s.h1 = oH * (1 + 0.6 * BF.repairGrow);
    s.growMs = BF.ms;
    s.rot = f.rot;
    s.outFrom = BF.ms * 0.3;
    s.outTo = BF.ms;
    if (!this.squareBand(world, buildingId)) this.rings.spawn(s, now);
    const ca = Math.cos(f.rot);
    const sa = Math.sin(f.rot);
    for (let j = 0; j < this.n.motes; j++) {
      const along = (-0.75 + j * (1.5 / Math.max(1, this.n.motes - 1))) * (f.long / 2);
      const across = j & 1 ? 0.1 : -0.1;
      const delay = j * BF.moteStaggerMs;
      s = this.s();
      s.set = L_MOTE;
      s.delayMs = delay;
      s.lifeMs = BF.moteMs;
      s.x = f.x + ca * along - sa * across;
      s.y = f.y + sa * along + ca * across;
      s.dy = -BF.moteRiseM;
      s.moveMs = BF.moteMs;
      s.ease = false;
      s.w0 = s.w1 = s.h0 = s.h1 = BF.moteM;
      s.alpha = BF.moteAlpha;
      s.outFrom = delay;
      s.outTo = BF.moteMs;
      this.light.spawn(s, now);
    }
  }

  /** `building.upgraded`: a steel-blue band clamping 1.3 → 1× onto the footprint, holding, fading; a corner glint. */
  upgraded(world: Readonly<World> | null, buildingId: number, x: number, y: number): void {
    const f = this.liveFoot(world, buildingId, x, y);
    const now = this.clock;
    const oW = f.long + 2 * BF.padM;
    const oH = f.short + 2 * BF.padM;
    let s = this.s();
    s.set = 1;
    s.lifeMs = BF.ms;
    s.x = f.x;
    s.y = f.y;
    s.w0 = oW * BF.upgradeFrom;
    s.w1 = oW;
    s.h0 = oH * (1 + 0.6 * (BF.upgradeFrom - 1));
    s.h1 = oH;
    s.growMs = BF.upgradeClampMs;
    s.rot = f.rot;
    s.outFrom = BF.upgradeHoldMs;
    s.outTo = BF.ms;
    if (!this.squareBand(world, buildingId)) this.rings.spawn(s, now);
    s = this.s();
    s.set = L_GLINT;
    s.delayMs = BF.glintFrom;
    s.lifeMs = BF.glintFrom + BF.glintMs;
    s.x = f.minX + 0.05;
    s.y = f.minY + 0.03;
    s.w0 = s.w1 = s.h0 = s.h1 = BF.glintM;
    s.inMs = BF.glintMs / 2;
    s.outFrom = BF.glintFrom + BF.glintMs / 2;
    s.outTo = BF.glintFrom + BF.glintMs;
    this.light.spawn(s, now);
  }

  /** `bear_trap.snapped`: two toothed jaws fold and meet in 40 ms, a glint where they meet, dust kicks. */
  snapped(x: number, y: number): void {
    const now = this.clock;
    for (let j = 0; j < 2; j++) {
      const sgn = j ? 1 : -1;
      const s = this.s();
      s.set = B_JAW;
      s.lifeMs = BF.snapMs;
      s.x = x;
      s.y = y + (sgn * BF.jawH) / 2;
      s.dy = (-sgn * BF.jawH * (1 - BF.jawShut)) / 2;
      s.moveMs = BF.jawShutMs;
      s.w0 = s.w1 = BF.jawW;
      s.h0 = BF.jawH;
      s.h1 = BF.jawH * BF.jawShut;
      s.growMs = BF.jawShutMs;
      s.rot = j ? Math.PI : 0;
      s.outFrom = BF.snapMs - 40;
      s.outTo = BF.snapMs;
      this.bits.spawn(s, now);
    }
    let s = this.s();
    s.set = L_GLINT;
    s.delayMs = BF.snapGlintFrom;
    s.lifeMs = BF.snapGlintFrom + BF.snapGlintMs;
    s.x = x + 0.05;
    s.y = y;
    s.w0 = s.w1 = s.h0 = s.h1 = BF.snapGlintM;
    s.inMs = BF.snapGlintMs / 2;
    s.outFrom = BF.snapGlintFrom + BF.snapGlintMs / 2;
    s.outTo = BF.snapGlintFrom + BF.snapGlintMs;
    this.light.spawn(s, now);
    for (let j = 0; j < this.n.snapDust; j++) {
      const sx = j ? 1 : -1;
      s = this.s();
      s.set = B_SAWDUST;
      s.frame = j;
      s.delayMs = BF.jawShutMs;
      s.lifeMs = BF.jawShutMs + BF.snapDustMs;
      s.x = x + sx * 0.3;
      s.y = y + 0.05;
      s.dx = sx * 0.2;
      s.dy = -0.05;
      s.moveMs = BF.jawShutMs + BF.snapDustMs;
      s.ease = false;
      s.w0 = s.h0 = 0.25;
      s.w1 = s.h1 = 0.55;
      s.growMs = BF.jawShutMs + BF.snapDustMs;
      s.rot = j;
      s.alpha = 0.4;
      s.outFrom = BF.jawShutMs;
      s.outTo = BF.jawShutMs + BF.snapDustMs;
      this.bits.spawn(s, now);
    }
  }

  /** `building.sold`: the footprint lifts 0.15 m and fades (200 ms); a pale print stays 1.5 s. */
  sold(type: string, rot: number, x: number, y: number): void {
    const stats = buildingStats(this.balance, type);
    if (!stats) return;
    const b = footprint(stats, 0, 0, rot, this.box);
    const f = this.foot(x + b.minX - (b.minX + b.maxX) / 2, y + b.minY - (b.minY + b.maxY) / 2, x + b.maxX - (b.minX + b.maxX) / 2, y + b.maxY - (b.minY + b.maxY) / 2, this.ft);
    const now = this.clock;
    let s = this.s();
    s.set = B_PRINT;
    s.delayMs = 20;
    s.lifeMs = BF.printMs;
    s.x = f.x;
    s.y = f.y;
    s.w0 = s.w1 = f.long + BF.printPadM;
    s.h0 = s.h1 = f.short + BF.printPadM;
    s.rot = f.rot;
    s.alpha = BF.printAlpha;
    s.inMs = 100;
    s.outTo = BF.printMs;
    this.bits.spawn(s, now);
    s = this.s();
    s.lifeMs = BF.soldMs;
    s.x = f.x;
    s.y = f.y;
    s.dy = -BF.soldLiftM;
    s.moveMs = BF.soldMs;
    s.ease = false;
    s.w0 = s.w1 = f.long;
    s.h0 = s.h1 = f.short;
    s.rot = f.rot;
    s.alpha = BF.soldAlpha;
    s.outTo = BF.soldMs;
    this.ghosts.spawn(s, now, BF.soldFill);
  }

  /** `building.destroyed`: a barricade's halves slump to its ends and stay 4 s; splinters by material out of the
   * long faces, landing and staying; sawdust along the footprint (visual only: the sim freed the cell). */
  destroyed(id: number, type: string, gx: number, gy: number, rot: number): void {
    const stats = buildingStats(this.balance, type);
    if (!stats) return;
    const b = footprint(stats, gx, gy, rot, this.box);
    const f = this.foot(b.minX, b.minY, b.maxX, b.maxY, this.ft);
    const now = this.clock;
    const ca = Math.cos(f.rot);
    const sa = Math.sin(f.rot);
    const mat = materialOf(type);
    if (breaksInHalves(type)) {
      const wk = f.long / 2;
      const hk = f.short / 0.5;
      for (let j = 0; j < 2; j++) {
        const sg = j ? 1 : -1;
        const s = this.s();
        s.set = B_HALVES;
        s.frame = j;
        s.lifeMs = 450 + BF.wreckStayMs;
        s.x = f.x;
        s.y = f.y;
        const along = sg * BF.slumpM * wk;
        const across = j ? -0.03 : 0.04;
        s.dx = ca * along - sa * across;
        s.dy = sa * along + ca * across;
        s.moveMs = BF.slumpMs;
        s.w0 = s.w1 = BF.halfW * wk;
        s.h0 = s.h1 = BF.halfH * hk;
        s.rot = f.rot;
        s.spin = j ? 0.13 : -0.1;
        s.outFrom = 450;
        s.outTo = 450 + BF.wreckStayMs;
        this.bits.spawn(s, now, halfTint(mat));
      }
    }
    const r = this.rnd;
    r.seed(0xbf + id * 53);
    const set = this.splinters;
    for (let j = 0; j < this.n.splinters; j++) {
      const face = j & 1 ? 1 : -1;
      const along = (r.next() - 0.5) * 1.2 * (f.long / 2);
      const a = splinterAngle(face, r.next());
      const d = BF.splinterD0 + r.next() * (BF.splinterD1 - BF.splinterD0);
      const metal = mat === "metal" || (mat === "mixed" && (j & 1) === 1);
      // in the building's frame (x along its length), then turned with it
      const lx = along + Math.cos(a) * d;
      const ly = face * (f.short / 2) + Math.sin(a) * d;
      const ox = along;
      const oy = face * (f.short / 2);
      const s = this.s();
      s.set = metal ? SP_METAL : SP_WOOD;
      s.frame = j % 6;
      s.lifeMs = BF.splinterFlyMs + BF.wreckStayMs;
      s.x = f.x + ca * ox - sa * oy;
      s.y = f.y + sa * ox + ca * oy;
      s.dx = ca * (lx - ox) - sa * (ly - oy);
      s.dy = sa * (lx - ox) + ca * (ly - oy);
      s.moveMs = BF.splinterFlyMs;
      s.arcM = BF.splinterArcM;
      const fset = set.frames(s.set);
      const sw = fset.sw[s.frame] as number;
      const sh = fset.sh[s.frame] as number;
      s.w0 = s.w1 = sw / 120;
      s.h0 = s.h1 = sh / 120;
      s.rot = a + f.rot;
      s.spin = j & 1 ? 4 : -3;
      s.outFrom = BF.splinterFlyMs;
      s.outTo = BF.splinterFlyMs + BF.wreckStayMs;
      set.spawn(s, now);
    }
    for (let j = 0; j < this.n.dust; j++) {
      const along = (j - (this.n.dust - 1) / 2) * 0.7 * (f.long / 2);
      const across = j & 1 ? 0.1 : -0.12;
      const s = this.s();
      s.set = B_SAWDUST;
      s.frame = j % 3;
      s.lifeMs = BF.dustMs;
      s.x = f.x + ca * along - sa * across;
      s.y = f.y + sa * along + ca * across;
      s.dx = -sa * across;
      s.dy = ca * across;
      s.moveMs = BF.dustMs;
      s.w0 = s.h0 = BF.dustW0;
      s.w1 = s.h1 = BF.dustW1;
      s.growMs = BF.dustMs;
      s.rot = j;
      s.alpha = BF.dustAlpha;
      s.outTo = BF.dustMs;
      this.bits.spawn(s, now);
    }
  }

  /* ------------------------------------------------------------------ frame */
  /** Once per frame (after the frame's events): resolves the waiting kills, then animates every part. */
  update(deltaMs: number): void {
    const p = this.pending;
    for (let k = 0; k < p.n; k++) {
      const id = p.id[k] as number;
      const x = p.x[k] as number;
      const y = p.y[k] as number;
      if (!(p.saw[k] === 1 && this.sawSwings.match(x, y, this.v))) seededTurn(id, this.kills, this.v);
      this.blood(id, x, y, p.r[k] as number, this.v.x, this.v.y);
    }
    p.clear();
    this.sawSwings.clear();
    this.frameNo++;
    if (deltaMs > 0) this.clock += deltaMs;
    const now = this.clock;
    for (const v of this.all) v.update(now);
  }

  /** Parts alive per group (tests, the browser check). */
  counts(): Record<string, number> {
    return {
      light: this.light.live,
      smoke: this.smoke.live,
      dust: this.dust.live,
      mist: this.mist.live,
      hitDrops: this.hitDrops.live,
      pools: this.pools.live,
      gloss: this.gloss.live,
      killDrops: this.killDrops.live,
      sawSplats: this.sawSplats.live,
      sawSmear: this.sawSmear.live,
      sweeps: this.sweeps.live,
      rings: this.rings.live,
      bits: this.bits.live,
      splinters: this.splinters.live,
      ghosts: this.ghosts.live,
    };
  }
  /** Pool caps per group (tests: `?fx=low` halves them). */
  caps(): { smoke: number; dust: number; hitDrops: number; pools: number; killDrops: number; sawSplats: number; splinters: number; mist: number } {
    return { smoke: this.smoke.cap, dust: this.dust.cap, hitDrops: this.hitDrops.cap, pools: this.pools.cap, killDrops: this.killDrops.cap, sawSplats: this.sawSplats.cap, splinters: this.splinters.cap, mist: this.mist.cap };
  }
  /** The view's clock (ms). */
  get now(): number {
    return this.clock;
  }

  clear(): void {
    for (const v of this.all) v.releaseAll();
    this.killDirs.clear();
    this.pending.clear();
    this.sawSwings.clear();
  }

  destroy(): void {
    for (const v of this.all) v.destroy();
    for (const i of this.sparkImgs) i?.destroy();
    for (const i of this.sparkBlood) i?.destroy();
    this.sparkImgs.length = 0;
    this.sparkBlood.length = 0;
  }
}

interface Foot {
  x: number;
  y: number;
  long: number;
  short: number;
  rot: number;
  minX: number;
  minY: number;
}

/** The zombie type names by index (`ZOMBIE_TYPES` order), for a dead slot's radius. */
const ZOMBIE_NAMES: readonly string[] = ZOMBIE_TYPES;

/** `__WHITE` (Phaser's 4 × 4 white texture): the sold building's lifting footprint, tinted. */
const WHITE_SET: FrameSet = { names: ["__BASE"], ox: new Float32Array([0.5]), oy: new Float32Array([0.5]), sw: new Float32Array([4]), sh: new Float32Array([4]) };

interface SetBook {
  light: FrameSet[];
  smoke: FrameSet[];
  dust: FrameSet[];
  mist: FrameSet[];
  hitDrops: FrameSet[];
  pools: FrameSet[];
  gloss: FrameSet[];
  killDrops: FrameSet[];
  sawSplats: FrameSet[];
  sweeps: FrameSet[];
  rings: FrameSet[];
  bits: FrameSet[];
  splinters: FrameSet[];
  sparkFrames: string[];
  sparkOx: Float32Array;
  sparkOy: Float32Array;
  sparkFrame: { sw: number; sh: number };
  sawDropSw: number;
}

/** Every frame set of the looks, or null when the atlas misses one (the caller keeps today's effects). */
export function buildSets(lookup: (name: string) => FxFrame | null): SetBook | null {
  const fs = (names: readonly string[], ax = 0.5, ay = 0.5): FrameSet | null => frameSet(lookup, names.map(gf), ax, ay);
  const seq = (base: string, n: number): string[] => Array.from({ length: n }, (_, i) => `${base}_${i}`);
  const list = (...xs: (FrameSet | null)[]): FrameSet[] | null => (xs.every((x) => x !== null) ? (xs as FrameSet[]) : null);
  const light = list(
    fs(seq("mz_pistol", 3)),
    fs(seq("mz_rifle", 3)),
    fs(seq("mz_shotgun", 3)),
    fs(seq("mz_turret", 3)),
    fs(["mz_pool_a"]),
    fs(seq("sg_bloom", 3), SG.bloomMuzzle, 0.5),
    fs(["sg_light_a"]),
    fs(["glint_a"]),
    fs(["mote_a"]),
    fs(["saw_light_a"]),
  );
  const smoke = list(fs(["gunsmoke_a", "gunsmoke_b", "gunsmoke_big_a", "gunsmoke_big_b"]));
  const dust = list(fs(["pellet_dust_a", "pellet_dust_b", "pellet_dust_c"]));
  const mist = list(fs(["hit_mist_a", "hit_mist_b"]), fs(["kill_mist_a", "kill_mist_b", "kill_mist_c"]), fs(["saw_mist_a"]), fs(["saw_drop_a", "saw_drop_b"]));
  const hitDrops = list(fs(["hit_drop_a", "hit_drop_b", "hit_drop_c"]));
  const pools = list(fs(seq("blood_pool", 3)));
  const gloss = list(fs(seq("blood_gloss", 3)));
  const killDrops = list(fs(["kill_drop_a", "kill_drop_b"]));
  const sawSplats = list(fs(["saw_drop_a", "saw_drop_b"]));
  const sweeps = list(fs(seq("sweep_machete", 4)), fs(seq("sweep_axe", 4)), fs(["saw_wedge_a"]));
  const rings = list(fs(["outline_repair_a"]), fs(["outline_upgrade_a"]));
  const bits = list(fs(["trap_jaw_a"]), fs(["sold_print_a"]), fs(["wreck_half_0", "wreck_half_1"]), fs(["sawdust_a", "sawdust_b", "sawdust_c"]));
  const splinters = list(fs(seq("splinter_wood", 6)), fs(seq("splinter_metal", 6)));
  const sparkFrames = [gf("spark_0"), gf("spark_1"), gf("spark_2"), gf("saw_drop_a")];
  const sparkOx = new Float32Array(4);
  const sparkOy = new Float32Array(4);
  const o = { x: 0.5, y: 0.5 };
  for (let i = 0; i < 4; i++) {
    const f = lookup(sparkFrames[i] as string);
    if (!f) return null;
    cropOrigin(f, o);
    sparkOx[i] = o.x;
    sparkOy[i] = o.y;
  }
  const spark = lookup(gf("spark_0")) as FxFrame;
  const sawDrop = lookup(gf("saw_drop_a")) as FxFrame;
  if (!light || !smoke || !dust || !mist || !hitDrops || !pools || !gloss || !killDrops || !sawSplats || !sweeps || !rings || !bits || !splinters) return null;
  return { light, smoke, dust, mist, hitDrops, pools, gloss, killDrops, sawSplats, sweeps, rings, bits, splinters, sparkFrames, sparkOx, sparkOy, sparkFrame: { sw: spark.sw, sh: spark.sh }, sawDropSw: sawDrop.sw };
}
