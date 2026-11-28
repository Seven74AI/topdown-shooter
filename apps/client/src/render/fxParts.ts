import { PoolCore, cropOrigin, type FxFrame } from "./fx/fxKitCore";

/**
 * Story 9.16: the motion of pooled effect parts, pure (no Phaser, no allocation after construction). A part is one
 * sprite with a start, an end offset, a size curve, a fade and an optional frame sequence; the Phaser side
 * (`FxPartsView`) samples it every frame and writes the image. Every photoreal gunfire effect (flash, smoke, dust,
 * mist, drops, pools, splinters, sweeps, outlines) is one or more parts, so there is no tween config per event and
 * no `Array.find`: the slot comes from `PoolCore` (the oldest live part is reused when the pool is full).
 *
 * Times are ms on the owning view's clock (it stops while a solo run is paused).
 */

/** What a part does, written into a reused spec and copied into the slot by `spawn` (the caller never allocates). */
export class PartSpec {
  /** Frame set (an index into the view's frame book) and the first frame. */
  set = 0;
  frame = 0;
  /** ms per frame of the set's sequence (0: stays on `frame`). */
  stepMs = 0;
  /** The part shows nothing before `delayMs` and is freed at `lifeMs` (both from its birth). */
  delayMs = 0;
  lifeMs = 100;
  x = 0;
  y = 0;
  /** End offset (m), reached at `moveMs` (eased out when `ease`), then held. */
  dx = 0;
  dy = 0;
  moveMs = 0;
  ease = true;
  /** A throw: lifted by `arcM` × 4u(1 − u) toward −y (the screen's "up") during the move. */
  arcM = 0;
  /** Size (m) of the FULL picture (before its crop), w0 → w1 and h0 → h1 over `growMs` (eased out). h < 0 mirrors. */
  w0 = 1;
  w1 = 1;
  h0 = 1;
  h1 = 1;
  growMs = 0;
  rot = 0;
  /** Extra turn (rad) over the move. */
  spin = 0;
  /** Peak alpha, a ramp in over `inMs`, a linear fade from `outFrom` to `outTo`, and a second one (gloss drying). */
  alpha = 1;
  inMs = 0;
  outFrom = 0;
  outTo = 100;
  out2From = 0;
  out2To = 0;
  /** Multiplied into the alpha from `out2Floor` (the second fade's end value, e.g. a gloss that dries to 0). */
  out2Floor = 0;
  /** An orbit instead of the straight move (m, 0 = none): at angle orbitA0 → orbitA0 + orbitDA round (x, y) over
   * `moveMs` (eased out when `ease`), radius `orbitR` (ML-A's glint riding the blade). */
  orbitR = 0;
  orbitA0 = 0;
  orbitDA = 0;

  reset(): this {
    this.set = 0;
    this.frame = 0;
    this.stepMs = 0;
    this.delayMs = 0;
    this.lifeMs = 100;
    this.x = this.y = this.dx = this.dy = 0;
    this.moveMs = 0;
    this.ease = true;
    this.arcM = 0;
    this.w0 = this.w1 = this.h0 = this.h1 = 1;
    this.growMs = 0;
    this.rot = this.spin = 0;
    this.alpha = 1;
    this.inMs = 0;
    this.outFrom = 0;
    this.outTo = 100;
    this.out2From = this.out2To = 0;
    this.out2Floor = 0;
    this.orbitR = this.orbitA0 = this.orbitDA = 0;
    return this;
  }
}

/** A sampled part (written by `sample`). */
export interface PartSample {
  x: number;
  y: number;
  w: number;
  h: number;
  rot: number;
  alpha: number;
  frame: number;
}

export const easeOut = (u: number): number => 1 - (1 - u) * (1 - u);
const clamp01 = (u: number): number => (u <= 0 ? 0 : u >= 1 ? 1 : u);

/** Fixed slots of parts: struct of arrays, the oldest reused when full. */
export class PartsCore {
  readonly pool: PoolCore;
  readonly set: Uint8Array;
  readonly frame0: Uint8Array;
  readonly f: Float32Array;
  /** Birth time per slot (ms). */
  readonly born: Float64Array;
  /** Fields per slot in `f`. */
  static readonly N = 27;

  constructor(readonly cap: number) {
    this.pool = new PoolCore(cap);
    this.set = new Uint8Array(cap);
    this.frame0 = new Uint8Array(cap);
    this.f = new Float32Array(cap * PartsCore.N);
    this.born = new Float64Array(cap);
  }

  get live(): number {
    return this.pool.live;
  }
  isLive(i: number): boolean {
    return this.pool.isLive(i);
  }
  /** Slots made so far (a loop bound). */
  get created(): number {
    return this.pool.created;
  }

  /** Copies `s` into a slot, born at `now`; returns the slot. */
  spawn(s: PartSpec, now: number): number {
    const i = this.pool.take();
    const o = i * PartsCore.N;
    const f = this.f;
    this.set[i] = s.set;
    this.frame0[i] = s.frame;
    this.born[i] = now;
    f[o] = s.stepMs;
    f[o + 1] = s.delayMs;
    f[o + 2] = s.lifeMs;
    f[o + 3] = s.x;
    f[o + 4] = s.y;
    f[o + 5] = s.dx;
    f[o + 6] = s.dy;
    f[o + 7] = s.moveMs;
    f[o + 8] = s.ease ? 1 : 0;
    f[o + 9] = s.arcM;
    f[o + 10] = s.w0;
    f[o + 11] = s.w1;
    f[o + 12] = s.h0;
    f[o + 13] = s.h1;
    f[o + 14] = s.growMs;
    f[o + 15] = s.rot;
    f[o + 16] = s.spin;
    f[o + 17] = s.alpha;
    f[o + 18] = s.inMs;
    f[o + 19] = s.outFrom;
    f[o + 20] = s.outTo;
    f[o + 21] = s.out2From;
    f[o + 22] = s.out2To;
    f[o + 23] = s.out2Floor;
    f[o + 24] = s.orbitR;
    f[o + 25] = s.orbitA0;
    f[o + 26] = s.orbitDA;
    return i;
  }

  /** Age of slot `i` at `now` (ms). */
  age(i: number, now: number): number {
    return now - (this.born[i] as number);
  }

  /** Keeps slot `i` alive `stayMs` more from `now`, fading over that stay (the saw's smear while it bites). */
  extend(i: number, now: number, stayMs: number): void {
    const o = i * PartsCore.N;
    const t = now - (this.born[i] as number);
    this.f[o + 2] = t + stayMs;
    this.f[o + 19] = t;
    this.f[o + 20] = t + stayMs;
  }

  /** True when slot `i`'s life is over at `now` (the caller frees it). */
  done(i: number, now: number): boolean {
    return this.age(i, now) >= (this.f[i * PartsCore.N + 2] as number);
  }

  release(i: number): void {
    this.pool.release(i);
  }
  releaseAll(): void {
    this.pool.releaseAll();
  }

  /** Samples slot `i` at `now` into `out` (alpha 0 before its delay). */
  sample(i: number, now: number, out: PartSample): PartSample {
    const f = this.f;
    const o = i * PartsCore.N;
    const t = now - (this.born[i] as number);
    const step = f[o] as number;
    const delay = f[o + 1] as number;
    const moveMs = f[o + 7] as number;
    const um = moveMs > 0 ? clamp01(t / moveMs) : 1;
    const em = (f[o + 8] as number) > 0 ? easeOut(um) : um;
    const orbitR = f[o + 24] as number;
    if (orbitR > 0) {
      const a = (f[o + 25] as number) + (f[o + 26] as number) * em;
      out.x = (f[o + 3] as number) + Math.cos(a) * orbitR;
      out.y = (f[o + 4] as number) + Math.sin(a) * orbitR;
    } else {
      out.x = (f[o + 3] as number) + (f[o + 5] as number) * em;
      out.y = (f[o + 4] as number) + (f[o + 6] as number) * em - (f[o + 9] as number) * 4 * um * (1 - um);
    }
    const growMs = f[o + 14] as number;
    const ug = growMs > 0 ? easeOut(clamp01(t / growMs)) : 1;
    out.w = (f[o + 10] as number) + ((f[o + 11] as number) - (f[o + 10] as number)) * ug;
    out.h = (f[o + 12] as number) + ((f[o + 13] as number) - (f[o + 12] as number)) * ug;
    out.rot = (f[o + 15] as number) + (f[o + 16] as number) * um;
    let a = 0;
    if (t >= delay) {
      a = f[o + 17] as number;
      const inMs = f[o + 18] as number;
      if (inMs > 0) a *= clamp01((t - delay) / inMs);
      const from = f[o + 19] as number;
      const to = f[o + 20] as number;
      if (to > from && t > from) a *= 1 - clamp01((t - from) / (to - from));
      const f2 = f[o + 21] as number;
      const t2 = f[o + 22] as number;
      if (t2 > f2 && t > f2) {
        const floor = f[o + 23] as number;
        a *= 1 - (1 - floor) * clamp01((t - f2) / (t2 - f2));
      }
    }
    out.alpha = a;
    out.frame = (this.frame0[i] as number) + (step > 0 ? Math.floor(Math.max(0, t) / step) : 0);
    return out;
  }
}

/**
 * Story 9.16: frames of an effects atlas grouped into sets (a flash's 3 frames, a sweep's 4, 3 pool shapes), looked up
 * ONCE when a view is made (9.6 › FX 8: never per event). Each frame keeps its display origin: the full picture's
 * anchor (`ax, ay` as fractions of the uncropped page canvas; the centre by default, `cropOrigin`) and its page size,
 * so a part sized in metres for the full picture draws its cropped frame exactly where the full one would be.
 */
export interface FrameSet {
  readonly names: readonly string[];
  readonly ox: Float32Array;
  readonly oy: Float32Array;
  /** Page canvas size (px) per frame. */
  readonly sw: Float32Array;
  readonly sh: Float32Array;
}

const tmp = { x: 0.5, y: 0.5 };
/** The display origin of a cropped frame whose full picture's anchor is (ax, ay) (fractions of the page canvas). */
export function anchorOrigin(f: FxFrame, ax: number, ay: number, out: { x: number; y: number }): { x: number; y: number } {
  if (ax === 0.5 && ay === 0.5) return cropOrigin(f, out);
  out.x = f.w > 0 ? (ax * f.sw - f.ox) / f.w : ax;
  out.y = f.h > 0 ? (ay * f.sh - f.oy) / f.h : ay;
  return out;
}

/** A set from atlas frames (null when any is missing: the caller then keeps today's look). */
export function frameSet(lookup: (name: string) => FxFrame | null, names: readonly string[], ax = 0.5, ay = 0.5): FrameSet | null {
  const n = names.length;
  const set: FrameSet = { names, ox: new Float32Array(n), oy: new Float32Array(n), sw: new Float32Array(n), sh: new Float32Array(n) };
  for (let i = 0; i < n; i++) {
    const f = lookup(names[i] as string);
    if (!f) return null;
    anchorOrigin(f, ax, ay, tmp);
    set.ox[i] = tmp.x;
    set.oy[i] = tmp.y;
    set.sw[i] = f.sw;
    set.sh[i] = f.sh;
  }
  return set;
}

