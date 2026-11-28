/**
 * Story 9.6 (AC 5): the effects kit's pure parts (no Phaser), shared by every photoreal effects story (9.16–9.22).
 * `fxKit.ts` puts Phaser images on top of `PoolCore`.
 */

/** The street's one wind (`fireParticles.ts › WIND_X / WIND_Y`), m/s-ish lean for smoke, ash, embers. */
export const FX_WIND: Readonly<{ x: number; y: number }> = Object.freeze({ x: 0.55, y: 0.32 });
/**
 * The key light, from the upper left (`groundDamageArt.ts`: `nx * -0.55 + ny * -0.83`): a unit-ish vector pointing
 * FROM the light (a highlight sits on the side facing −KEY_LIGHT, a shadow falls along +KEY_LIGHT).
 */
export const KEY_LIGHT: Readonly<{ x: number; y: number }> = Object.freeze({ x: -0.55, y: -0.83 });

/**
 * One blood palette (BL-A's dark red-brown, `docs/art/photoreal-5/src/gunfire-art.ts › BLOOD_*`). Replaces the four
 * bloods of today (#5a0f0f splat, #8a1c1c puff, #4a0c0c trail, #8a1010 saw) in Story 9.16. Never the warning red.
 */
export const BLOOD = Object.freeze({
  deep: 0x340906,
  mid: 0x56120b,
  thin: 0x702214,
  deepRgb: Object.freeze([52, 9, 6] as const),
  midRgb: Object.freeze([86, 18, 11] as const),
  thinRgb: Object.freeze([112, 34, 20] as const),
});

/** `?fx=low` halves a particle cap (`low` = `fxLow()` at the view's creation). */
export const halfCap = (cap: number, low: boolean): number => (low ? cap >> 1 : cap);

/**
 * Seeded random for views (mulberry32, the same stream as `fireParticles.ts › FxRandom`): no `Math.random` in effects,
 * so a replay or a test draws the same picture. No allocation.
 */
export class FxRand {
  private s: number;
  constructor(seed: number) {
    this.s = seed | 0;
  }
  /** Restart the stream (a view's per-event seed). */
  seed(seed: number): void {
    this.s = seed | 0;
  }
  /** [0, 1). */
  next(): number {
    this.s = (this.s + 0x6d2b79f5) | 0;
    let t = Math.imul(this.s ^ (this.s >>> 15), 1 | this.s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a: number, b: number): number {
    return a + this.next() * (b - a);
  }
  /** A whole number in [0, n). */
  int(n: number): number {
    return Math.floor(this.next() * n);
  }
}
/** `fxRand(seed)`: a new seeded stream (make one per view at creation, never per event). */
export const fxRand = (seed: number): FxRand => new FxRand(seed);

/**
 * The slot bookkeeping of a fixed pool of `cap` sprites (no Phaser, no allocation after construction):
 * - `take()` returns a free slot (most recently released first), else a never-used slot while fewer than `cap` exist
 *   (the caller makes its object then: `created` tells which), else the OLDEST live slot (taken longest ago), reused;
 * - `release(slot)` frees one; `releaseAll()` frees every slot;
 * - `live` = slots in use.
 * The oldest is found by a plain loop over the take stamps (caps are small: ≤ a few hundred), no closure.
 */
export class PoolCore {
  readonly cap: number;
  /** Slots made so far (≤ cap): slot i exists for i < created. */
  created = 0;
  live = 0;
  /** Take stamp per slot (0 = free). */
  private readonly stamp: Float64Array;
  private readonly free: Int32Array;
  private nFree = 0;
  private clock = 0;

  constructor(cap: number) {
    if (!(cap >= 1) || !Number.isInteger(cap)) throw new Error(`PoolCore: cap must be a whole number ≥ 1, got ${cap}`);
    this.cap = cap;
    this.stamp = new Float64Array(cap);
    this.free = new Int32Array(cap);
  }

  /** True when `slot` is in use. */
  isLive(slot: number): boolean {
    return (this.stamp[slot] as number) > 0;
  }

  /** A slot to use now (see the class note). A slot ≥ the old `created` is new: the caller makes its object. */
  take(): number {
    let slot: number;
    if (this.nFree > 0) slot = this.free[--this.nFree] as number;
    else if (this.created < this.cap) slot = this.created++;
    else {
      slot = 0;
      let best = Infinity;
      for (let i = 0; i < this.cap; i++) {
        const s = this.stamp[i] as number;
        if (s < best) {
          best = s;
          slot = i;
        }
      }
      this.live--; // reused: it was live
    }
    this.stamp[slot] = ++this.clock;
    this.live++;
    return slot;
  }

  release(slot: number): void {
    if (slot < 0 || slot >= this.created || !this.isLive(slot)) return;
    this.stamp[slot] = 0;
    this.free[this.nFree++] = slot;
    this.live--;
  }

  releaseAll(): void {
    this.nFree = 0;
    // free in reverse so the next takes come back in slot order (0, 1, 2 …)
    for (let i = this.created - 1; i >= 0; i--) {
      this.stamp[i] = 0;
      this.free[this.nFree++] = i;
    }
    this.live = 0;
  }
}

/** One frame of an FX atlas (`render/fx/atlas/<family>.json`). */
export interface FxFrame {
  /** The cropped picture's rectangle in the atlas (px). */
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  /** Where the crop starts in the page's full canvas (`cropToOpaque`, 9.15 B8): the transparent margin cut off. */
  readonly ox: number;
  readonly oy: number;
  /** The page canvas's full size (9.6 B6): the picture's centre is (sw / 2, sh / 2) in it. */
  readonly sw: number;
  readonly sh: number;
}

/**
 * Display origin (0–1) of a cropped frame that puts the FULL page canvas's centre at the sprite's position, so a
 * cropped additive sprite sits exactly where the uncropped one would (`setOrigin(ox, oy)`). Writes into `out`.
 */
export function cropOrigin(f: FxFrame, out: { x: number; y: number }): { x: number; y: number } {
  out.x = f.w > 0 ? (f.sw / 2 - f.ox) / f.w : 0.5;
  out.y = f.h > 0 ? (f.sh / 2 - f.oy) / f.h : 0.5;
  return out;
}
