import type * as Phaser from "phaser";
import { ABOVE_DARK } from "./darkness/aboveDark";
import { fxFrame, fxTextureKey } from "./fx/fxAtlases";
import { cropOrigin } from "./fx/fxKitCore";
import type { ChunkLook } from "./bossTelegraph";
import {
  bitsLive,
  BOSS_FX_FAMILY,
  BW_FRAME,
  CL,
  CL_EDGE,
  CR,
  SD,
  SD_RIM,
  TH,
  TH_RIM,
  bitAt,
  chevronWave,
  flare,
  headAngle,
  headPoolRadius,
  litTicks,
  sparkAt,
  sparkCount,
  tickAlpha,
  tickAngle,
  type BitLook,
  type RingSegSpec,
  type SparkLook,
} from "./bossWarnLook";

/** `Phaser.BlendModes` ADD / NORMAL as numbers (this module imports Phaser's types only). */
const BLEND_ADD = 1;
const BLEND_NORMAL = 0;

/**
 * One frame of the `fx_boss` atlas as the view draws it: its page canvas size (the size every display size refers to),
 * its crop, and its origins (the picture's centre by `cropOrigin`, or a pivot given on the page canvas).
 */
export interface BwFrame {
  readonly name: string;
  readonly sw: number;
  readonly sh: number;
  readonly ox: number;
  readonly oy: number;
  readonly w: number;
  readonly h: number;
  /** The origin for the page canvas's centre. */
  readonly cx: number;
  readonly cy: number;
}

/** Looks a frame up once (null when the atlas has no such frame: the caller then keeps today's look). */
export function bwFrame(name: string): BwFrame | null {
  const f = fxFrame(BOSS_FX_FAMILY, name);
  if (!f) return null;
  const o = cropOrigin(f, { x: 0.5, y: 0.5 });
  return { name, sw: f.sw, sh: f.sh, ox: f.ox, oy: f.oy, w: f.w, h: f.h, cx: o.x, cy: o.y };
}
/** The origin (in the cropped frame) of a pivot at (px, py) of the page canvas (0–1 each). */
export function pivotOrigin(f: BwFrame, px: number, py: number, out: { x: number; y: number }): { x: number; y: number } {
  out.x = f.w > 0 ? (px * f.sw - f.ox) / f.w : px;
  out.y = f.h > 0 ? (py * f.sh - f.oy) / f.h : py;
  return out;
}

/**
 * Immediate-mode pooled sprites: `cap` images made once at the view's creation; each frame `begin()`, then `put` the
 * pictures in draw order (an image's place in the display list = its slot: the order of the puts), then `end()` hides
 * the slots the frame did not use. No allocation after the constructor.
 */
export class SpriteLayer {
  private readonly imgs: Phaser.GameObjects.Image[] = [];
  private used = 0;
  private shown = 0;

  constructor(scene: Phaser.Scene, readonly cap: number, texture: string, depth: number, blend: number) {
    for (let i = 0; i < cap; i++) this.imgs.push(scene.add.image(0, 0, texture).setDepth(depth).setBlendMode(blend).setVisible(false));
  }

  begin(): void {
    this.used = 0;
  }

  /**
   * Puts frame `f` at (x, y) turned by `rot`, its PAGE canvas shown `wM` × `hM` metres, at `alpha`; origin = the page
   * centre, or `org` (from `pivotOrigin`). Returns the image (for a crop) or null when the layer is full / invisible.
   */
  put(f: BwFrame, x: number, y: number, rot: number, wM: number, hM: number, alpha: number, org?: { x: number; y: number }): Phaser.GameObjects.Image | null {
    if (alpha <= 0.003 || this.used >= this.cap) return null;
    const img = this.imgs[this.used++] as Phaser.GameObjects.Image;
    if (img.frame.name !== f.name) img.setFrame(f.name);
    img
      .setOrigin(org ? org.x : f.cx, org ? org.y : f.cy)
      .setScale(wM / f.sw, hM / f.sh)
      .setPosition(x, y)
      .setRotation(rot)
      .setAlpha(Math.min(1, alpha))
      .setVisible(true);
    return img;
  }

  end(): void {
    for (let i = this.used; i < this.shown; i++) (this.imgs[i] as Phaser.GameObjects.Image).setVisible(false);
    this.shown = this.used;
  }

  /** Slots used this frame (tests, the perf block). */
  get count(): number {
    return this.used;
  }

  destroy(): void {
    for (const i of this.imgs) i.destroy();
    this.imgs.length = 0;
  }
}

/** The frames the view draws, looked up once. */
interface Frames {
  sdRim: BwFrame;
  thRim: BwFrame;
  tick: BwFrame;
  head: BwFrame;
  pool: BwFrame;
  poolAmber: BwFrame;
  spark: BwFrame;
  chunk: BwFrame[];
  shadow: BwFrame;
  bit: BwFrame[];
  edge: BwFrame;
  front: BwFrame;
  chevron: BwFrame;
  crashBar: BwFrame;
}
function framesOf(): Frames | null {
  const one = (n: string): BwFrame | null => bwFrame(n);
  const all = (ns: readonly string[]): BwFrame[] | null => {
    const out: BwFrame[] = [];
    for (const n of ns) {
      const f = one(n);
      if (!f) return null;
      out.push(f);
    }
    return out;
  };
  const sdRim = one(BW_FRAME.sdRim);
  const thRim = one(BW_FRAME.thRim);
  const tick = one(BW_FRAME.tick);
  const head = one(BW_FRAME.head);
  const pool = one(BW_FRAME.pool);
  const poolAmber = one(BW_FRAME.poolAmber);
  const spark = one(BW_FRAME.spark);
  const chunk = all(BW_FRAME.chunk);
  const shadow = one(BW_FRAME.shadow);
  const bit = all(BW_FRAME.bit);
  const edge = one(BW_FRAME.edge);
  const front = one(BW_FRAME.front);
  const chevron = one(BW_FRAME.chevron);
  const crashBar = one(BW_FRAME.crashBar);
  if (!sdRim || !thRim || !tick || !head || !pool || !poolAmber || !spark || !chunk || !shadow || !bit || !edge || !front || !chevron || !crashBar) return null;
  return { sdRim, thRim, tick, head, pool, poolAmber, spark, chunk, shadow, bit, edge, front, chevron, crashBar };
}

/** Depths: everything above the darkness in the telegraph slot (under `bodyTop` at +0.002); the bits on the street. */
export const BW_DEPTH = {
  light: ABOVE_DARK.telegraph + 0.0006,
  edge: ABOVE_DARK.telegraph + 0.0007,
  chunk: ABOVE_DARK.telegraph + 0.0012,
} as const;
/** The light layer's size: 2 slam slots × (8 rim + flare + head + pool + 72 ticks + 100 sparks), a throw (8 + flare + 48 + 2), a lane (front + 6), a crash (2). */
export const BW_LIGHT_CAP = 2 * (8 + 3 + SD.ticks + SD.sparksMax) + (8 + 1 + TH.ticks + 2) + 7 + 2;

/**
 * Story 9.21 (AC 1–4): the Behemoth's warnings drawn as light on the street (SD-A, TH-R, CL-A, CR-R), from the `boss`
 * FX atlas. `BossView` keeps the attacks' timing (the server's ticks) and calls one method per warning between
 * `begin()` and `end()` each frame; this class only places pooled sprites. Made only when the atlas is ready for the run
 * (9.6 B2): `create` returns null otherwise and `BossView` keeps today's look.
 */
export class BossWarnFx {
  private readonly light: SpriteLayer;
  private readonly edges: SpriteLayer;
  private readonly chunk: SpriteLayer;
  private readonly bits: SpriteLayer;
  private readonly spark: SparkLook = { d: 0, a: 0, alpha: 0, len: 0 };
  private readonly bit: BitLook = { x: 0, y: 0, hop: 0, size: 0, rot: 0, fade: 0 };
  private readonly sparkOrg = { x: 1, y: 0.5 };
  private readonly edgeOrg = { x: 0, y: 0.5 };

  static create(scene: Phaser.Scene, low: boolean, bitsDepth: number): BossWarnFx | null {
    const f = framesOf();
    return f ? new BossWarnFx(scene, f, low, bitsDepth) : null;
  }

  private constructor(
    scene: Phaser.Scene,
    private readonly f: Frames,
    private readonly low: boolean,
    bitsDepth: number,
  ) {
    const key = fxTextureKey(BOSS_FX_FAMILY);
    this.light = new SpriteLayer(scene, BW_LIGHT_CAP, key, BW_DEPTH.light, BLEND_ADD);
    this.edges = new SpriteLayer(scene, 2, key, BW_DEPTH.edge, BLEND_ADD);
    this.chunk = new SpriteLayer(scene, 2, key, BW_DEPTH.chunk, BLEND_NORMAL);
    this.bits = new SpriteLayer(scene, 2 * (TH.bits + CR.bits), key, bitsDepth, BLEND_NORMAL);
    pivotOrigin(f.spark, 1, 0.5, this.sparkOrg);
    pivotOrigin(f.edge, 0, 0.5, this.edgeOrg);
  }

  begin(): void {
    this.light.begin();
    this.edges.begin();
    this.chunk.begin();
    this.bits.begin();
  }

  end(): void {
    this.light.end();
    this.edges.end();
    this.chunk.end();
    this.bits.end();
  }

  /** Sprites drawn this frame (the perf block): [light, edges, chunk, bits]. */
  counts(out: number[]): number[] {
    out[0] = this.light.count;
    out[1] = this.edges.count;
    out[2] = this.chunk.count;
    out[3] = this.bits.count;
    return out;
  }

  private rim(spec: RingSegSpec, f: BwFrame, cx: number, cy: number, a: number): void {
    const side = f.sw / spec.pxm;
    for (let k = 0; k < 8; k++) this.light.put(f, cx, cy, (k * Math.PI) / 4, side, side, a);
  }

  /** The dial (SD-A's, TH-R's): `n` ticks lit to `p` round R, a major every `major`, cooling over `cool`. */
  private dial(cx: number, cy: number, R: number, p: number, alpha: number, n: number, cool: number): void {
    const lit = litTicks(p, n);
    const k = SD_RIM.R / 252; // today's dial inset: texture px of the slam disc (`BOSS_TELE_RADIUS_PX`) in metres
    for (let i = 0; i < lit; i++) {
      const a = tickAngle(i, n);
      const major = i % SD.major === 0;
      const r = R - (SD.insetPx + (major ? SD.insetMajorPx : SD.insetMinorPx)) * k;
      const L = major ? SD.majorM : SD.minorM;
      this.light.put(this.f.tick, cx + Math.cos(a) * r, cy + Math.sin(a) * r, a, L, L * SD.tickH, tickAlpha(i, p, n, cool, alpha));
    }
  }

  private headAt(cx: number, cy: number, R: number, p: number, alpha: number, headM: number, poolM: number): void {
    if (p >= 1) return;
    const a = headAngle(p);
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const pr = headPoolRadius(R, poolM); // review M2: the pool inward, its edge at R + 0.3 m
    this.light.put(this.f.pool, cx + ca * pr, cy + sa * pr, 0, poolM, poolM, SD.headPoolA * alpha);
    this.light.put(this.f.head, cx + ca * (R - SD.headInM), cy + sa * (R - SD.headInM), 0, headM, headM, alpha);
  }

  /**
   * SD-A (AC 1): the slam's 4.5 m ring as light — the 8 rim segments, the release flare's 9.45 m pool, the 72 ticks lit
   * to `p`, the head and its pool, the sparks (the view's clock). `sinceHitS` < 0 before the hit.
   */
  slam(cx: number, cy: number, R: number, bodyR: number, p: number, alpha: number, sinceHitS: number, clockS: number): void {
    if (alpha <= 0) return;
    const rel = flare(sinceHitS);
    this.rim(SD_RIM, this.f.sdRim, cx, cy, alpha * (SD.rimBase + SD.rimGain * p) + rel * SD.rimFlare);
    if (rel > 0) this.light.put(this.f.pool, cx, cy, 0, R * SD.flashK, R * SD.flashK, SD.flashA * rel);
    this.dial(cx, cy, R, p, alpha, SD.ticks, SD.cool);
    this.headAt(cx, cy, R, p, alpha, SD.headM, SD.headPoolM);
    const n = sparkCount(p, this.low);
    const s = this.spark;
    for (let i = 0; i < n; i++) {
      sparkAt(i, clockS, R, bodyR, p, alpha, s);
      this.light.put(this.f.spark, cx + Math.cos(s.a) * s.d, cy + Math.sin(s.a) * s.d, s.a + Math.PI, s.len, s.len * SD.sparkH, s.alpha, this.sparkOrg);
    }
  }

  /**
   * TH-R (AC 2): the 3 m rim, the flare's 6.3 m pool, SD-A's dial with 48 ticks over the whole 1.8 s, the head; the
   * chunk with its shadow on the road; the bits off the impact (`sinceHitS` 0 … 0.55 s).
   */
  throwRing(cx: number, cy: number, R: number, p: number, alpha: number, sinceHitS: number, ch: ChunkLook | null, chunkKind: number): void {
    if (alpha > 0) {
      const rel = flare(sinceHitS);
      this.rim(TH_RIM, this.f.thRim, cx, cy, alpha * (SD.rimBase + SD.rimGain * p) + rel * SD.rimFlare);
      if (rel > 0) this.light.put(this.f.pool, cx, cy, 0, R * SD.flashK, R * SD.flashK, SD.flashA * rel);
      this.dial(cx, cy, R, sinceHitS >= 0 ? 1 : p, alpha, TH.ticks, TH.cool);
      this.headAt(cx, cy, R, p, alpha, TH.headM, TH.headPoolM);
    }
    if (ch?.visible) {
      const h = ch.heightM;
      this.chunk.put(this.f.shadow, ch.x + h * 0.22, ch.y + h * 0.28, 0, TH.chunkM * (1 + h * 0.12), TH.chunkM * (1 + h * 0.12), 0.55 - h * 0.06);
      const s = TH.chunkM * (1 + h / 6);
      this.chunk.put(this.f.chunk[chunkKind] ?? this.f.chunk[0] as BwFrame, ch.x, ch.y - h * 0.35, ch.f * 5, s, s, 1);
    }
    this.bitsAt(cx, cy, sinceHitS, TH.bits, TH.bitsReachM, 40);
  }

  /** Bits hopping out of an impact at (x, y), `tS` after it, with their shadows (shadows first: under the bits). */
  private bitsAt(x: number, y: number, tS: number, n0: number, reach: number, seed: number): void {
    if (!bitsLive(tS)) return; // review L5: NaN fails every comparison
    const n = this.low ? n0 >> 1 : n0;
    const b = this.bit;
    for (let i = 0; i < n; i++) {
      bitAt(i, seed, tS, reach, b);
      const sz = b.size * 1.2;
      this.bits.put(this.f.shadow, x + b.x + b.hop * 0.25, y + b.y + b.hop * 0.3, 0, sz, sz, 0.45 * b.fade);
    }
    for (let i = 0; i < n; i++) {
      bitAt(i, seed, tS, reach, b);
      const sz = b.size * (1 + b.hop * 0.3);
      this.bits.put(this.f.bit[i % 3] as BwFrame, x + b.x, y + b.y - b.hop * 0.35, b.rot, sz, sz, b.fade);
    }
  }

  /**
   * CL-A (AC 3): the lane of `L` × `w` m from its back edge (x0, y0) along `angle`: two edges of red light (cropped to the
   * lane), the sweep's bright front during the warning, the chevrons with their wave. `sinceHitS` = since the rush
   * started (the edges flare). The hatching and the fill are BossView's.
   */
  lane(x0: number, y0: number, angle: number, L: number, w: number, p: number, alpha: number, sinceHitS: number, clockS: number): void {
    if (alpha <= 0) return;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const rel = flare(sinceHitS);
    const cropPx = Math.round(L * CL_EDGE.pxm) - this.f.edge.ox;
    for (let side = -1; side <= 1; side += 2) {
      const v = (side * w) / 2;
      const img = this.edges.put(this.f.edge, x0 - s * v, y0 + c * v, angle, CL_EDGE.lenM, this.f.edge.sh / CL_EDGE.pxm, alpha * (CL.edgeBase + CL.edgeGain * p) + rel * CL.edgeFlare, this.edgeOrg);
      img?.setCrop(0, 0, Math.max(0, Math.min(this.f.edge.w, cropPx)), this.f.edge.h);
    }
    if (sinceHitS < 0.05) {
      const u = L * p - CL.frontM / 2;
      this.light.put(this.f.front, x0 + c * u, y0 + s * u, angle, CL.frontM, w, alpha * CL.frontA);
    }
    const ch = (CL.chevM * this.f.chevron.sh) / this.f.chevron.sw;
    for (let x = CL.chevFromM; x < L - CL.chevEndM; x += CL.chevStepM) {
      this.light.put(this.f.chevron, x0 + c * x, y0 + s * x, angle, CL.chevM, ch, alpha * (0.35 + 0.65 * chevronWave(x, clockS)) * (0.5 + 0.5 * p));
    }
  }

  /**
   * CR-R (AC 4): at the wall (the body's front at the stop, `fx, fy`, the lane's direction `angle`): the amber bar
   * (fading with the lane: `alpha`), the 0.15 s amber flash, the concrete bits. `sinceStopS` < 0 before the stop.
   */
  crash(fx: number, fy: number, angle: number, alpha: number, sinceStopS: number): void {
    if (sinceStopS < 0) return;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const rel = flare(sinceStopS);
    if (rel > 0) this.light.put(this.f.poolAmber, fx - c * CR.flashBackM, fy - s * CR.flashBackM, 0, CR.flashM, CR.flashM, CR.flashA * rel);
    if (alpha > 0) this.light.put(this.f.crashBar, fx - c * CR.barBackM, fy - s * CR.barBackM, angle, CR.barM[0], CR.barM[1], alpha);
    this.bitsAt(fx - c * CR.bitsBackM, fy - s * CR.bitsBackM, sinceStopS, CR.bits, CR.bitsReachM, 80);
  }

  destroy(): void {
    this.light.destroy();
    this.edges.destroy();
    this.chunk.destroy();
    this.bits.destroy();
  }
}
