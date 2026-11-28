import { FX_WIND } from "../fx/fxKitCore";

/**
 * Story 9.20 (AC 3, RD-G "Cause first, then a low drift"): the Ruins' falls, Phaser-free (DustView draws them).
 * Goal: "the ruins are still falling apart around you, and it never hurts".
 *
 * A fall = 3 big + 5 small chips (today's 8 grit) that drop first, accelerating, their shadows closing in (0–0.4 s),
 * land, hop once, rest and fade (1.1 s, today's grit life); only when a big chip lands does a low puff rise where it hit
 * (3 puffs, today's 3, 1.8 s, today's smoke life), drifting along the street's one wind (`FX_WIND`, 0.15 m/s) and
 * stretched along it, peak alpha 0.36. B4: ONE `debris_fall` per fall, on its first big chip's landing (today: on the
 * spawn). Numbers from docs/art/photoreal-5/src/matter-g.ts › rdG. Fixed typed arrays made once; free slots only (as
 * today: a full pool skips the rest of a fall); a seeded random (the view's); no allocation per frame.
 */
export const FALL_CHIPS = 8;
export const FALL_BIG = 3;
/** `?fx=low`: 4 chips per fall (the 3 big ones + 1), no chip shadows. */
export const FALL_CHIPS_LOW = 4;
export const CHIP_LIFE_S = 1.1;
export const PUFF_LIFE_S = 1.8;
export const PUFF_PEAK_ALPHA = 0.36;
/** The drift along the wind (m/s), today's 0.15 down the screen. */
export const PUFF_DRIFT_MPS = 0.15;
const CHIP_FALL_M = 1.2;
const HOP_S = 0.18;
const SOUNDS = 8;
/** Review N2: a landing's sound later than this (s) is dropped. */
export const SOUND_LATE_S = 0.25;
const WL = Math.hypot(FX_WIND.x, FX_WIND.y);
const WX = FX_WIND.x / WL;
const WY = FX_WIND.y / WL;
/** Lit puffs are never turned (their light stays upper left): they stretch along the wind instead (it is near-horizontal). */
const WIND_STRETCH = Math.abs(Math.cos(Math.atan2(WY, WX)));

export interface ChipLook {
  x: number;
  y: number;
  size: number;
  alpha: number;
  /** Its shadow on the street (down-right, by the chip's height). */
  sx: number;
  sy: number;
  sSize: number;
  sAlpha: number;
}
export interface PuffLook {
  x: number;
  y: number;
  w: number;
  h: number;
  alpha: number;
}

export class DustFalls {
  readonly maxChips: number;
  readonly maxPuffs: number;
  /** Per chip: age (s; < 0 = not yet falling), landing point, fall time, big, variant, live. */
  readonly cAge: Float32Array;
  readonly cX: Float32Array;
  readonly cY: Float32Array;
  readonly cFall: Float32Array;
  readonly cBig: Uint8Array;
  readonly cVar: Uint8Array;
  readonly cLive: Uint8Array;
  /** Per puff: age (s; < 0 = its chip has not landed yet), where it rises, variant, live. */
  readonly pAge: Float32Array;
  readonly pX: Float32Array;
  readonly pY: Float32Array;
  readonly pVar: Uint8Array;
  readonly pLive: Uint8Array;
  private readonly sLeft = new Float32Array(SOUNDS);
  private readonly sPan = new Float32Array(SOUNDS);
  private readonly sLive = new Uint8Array(SOUNDS);
  /** Falls started / sounds played (tests). */
  falls = 0;
  sounds = 0;

  constructor(
    maxPuffs: number,
    maxChips: number,
    private readonly rnd: () => number,
    private readonly low = false,
  ) {
    this.maxPuffs = maxPuffs;
    this.maxChips = maxChips;
    this.cAge = new Float32Array(maxChips);
    this.cX = new Float32Array(maxChips);
    this.cY = new Float32Array(maxChips);
    this.cFall = new Float32Array(maxChips);
    this.cBig = new Uint8Array(maxChips);
    this.cVar = new Uint8Array(maxChips);
    this.cLive = new Uint8Array(maxChips);
    this.pAge = new Float32Array(maxPuffs);
    this.pX = new Float32Array(maxPuffs);
    this.pY = new Float32Array(maxPuffs);
    this.pVar = new Uint8Array(maxPuffs);
    this.pLive = new Uint8Array(maxPuffs);
  }

  /**
   * A fall at (x, y) m. `pan` (−1…1): its `debris_fall` plays on the first big chip's landing; NaN: silent (the collapse
   * burst, which has its own `ruins_rumble`).
   */
  spawn(x: number, y: number, pan: number): void {
    this.falls++;
    const n = this.low ? FALL_CHIPS_LOW : FALL_CHIPS;
    let ci = 0;
    let pi = 0;
    let firstLand = Infinity;
    for (let k = 0; k < n; k++) {
      const big = k < FALL_BIG;
      const lx = x + (this.rnd() - 0.5) * (big ? 1.4 : 1.8);
      const ly = y + (this.rnd() - 0.5) * (big ? 0.8 : 1.2);
      const t0 = this.rnd() * 0.12;
      const fall = 0.3 + this.rnd() * 0.1;
      while (ci < this.maxChips && this.cLive[ci]) ci++;
      if (ci < this.maxChips) {
        this.cLive[ci] = 1;
        this.cAge[ci] = -t0;
        this.cX[ci] = lx;
        this.cY[ci] = ly;
        this.cFall[ci] = fall;
        this.cBig[ci] = big ? 1 : 0;
        this.cVar[ci] = k % 3;
      }
      if (!big) continue;
      firstLand = Math.min(firstLand, t0 + fall);
      // the puff rises where this big chip lands, when it lands
      while (pi < this.maxPuffs && this.pLive[pi]) pi++;
      if (pi < this.maxPuffs) {
        this.pLive[pi] = 1;
        this.pAge[pi] = -(t0 + fall);
        this.pX[pi] = lx;
        this.pY[pi] = ly;
        this.pVar[pi] = k % 3;
      }
    }
    if (Number.isNaN(pan)) return;
    for (let s = 0; s < SOUNDS; s++) {
      if (this.sLive[s]) continue;
      this.sLive[s] = 1;
      this.sLeft[s] = firstLand;
      this.sPan[s] = pan;
      return;
    }
  }

  /** Ages everything by `dtS`; a fall's sound plays when its first big chip lands. */
  step(dtS: number, playSound: (pan: number) => void): void {
    for (let s = 0; s < SOUNDS; s++) {
      if (!this.sLive[s]) continue;
      const left = (this.sLeft[s] as number) - dtS;
      this.sLeft[s] = left;
      if (left <= 0) {
        this.sLive[s] = 0;
        // review N2: after a hitch or a woken tab, a landing heard more than 0.25 s late is dropped (no burst of sounds)
        if (left < -SOUND_LATE_S) continue;
        this.sounds++;
        playSound(this.sPan[s] as number);
      }
    }
    for (let i = 0; i < this.maxChips; i++) {
      if (!this.cLive[i]) continue;
      const a = (this.cAge[i] as number) + dtS;
      this.cAge[i] = a;
      if (a >= CHIP_LIFE_S) this.cLive[i] = 0;
    }
    for (let i = 0; i < this.maxPuffs; i++) {
      if (!this.pLive[i]) continue;
      const a = (this.pAge[i] as number) + dtS;
      this.pAge[i] = a;
      if (a >= PUFF_LIFE_S) this.pLive[i] = 0;
    }
  }

  /** Chip `i` now (false: free or not falling yet). */
  chip(i: number, out: ChipLook): boolean {
    const age = this.cAge[i] as number;
    if (!this.cLive[i] || age < 0) return false;
    const tl = this.cFall[i] as number;
    const big = this.cBig[i] === 1;
    const f = Math.min(1, age / tl);
    const hgt = CHIP_FALL_M * (1 - f * f); // accelerates down (today: an ease-out from the top)
    const hop = age > tl && age < tl + HOP_S ? Math.sin(((age - tl) / HOP_S) * Math.PI) * (big ? 0.05 : 0.03) : 0;
    const a = age < 0.75 ? 1 : Math.max(0, 1 - (age - 0.75) / 0.35);
    const size = big ? 0.12 : 0.07;
    const x = this.cX[i] as number;
    const y = this.cY[i] as number;
    out.x = x;
    out.y = y - (hgt * 0.25 + hop);
    out.size = size * (1 + 0.15 * hgt);
    out.alpha = a;
    out.sx = x + (0.36 * hgt + 0.02);
    out.sy = y + (0.48 * hgt + 0.03);
    out.sSize = size * (1 + 0.6 * hgt);
    out.sAlpha = a * (0.25 + 0.5 * f);
    return true;
  }

  /** Puff `i` now (false: free, or its chip has not landed yet). */
  puff(i: number, out: PuffLook): boolean {
    const age = this.pAge[i] as number;
    if (!this.pLive[i] || age < 0) return false;
    const u = age / PUFF_LIFE_S;
    const d = PUFF_DRIFT_MPS * age + 0.25 * (1 - (1 - u) * (1 - u));
    const size = 0.6 * (1 + 1.3 * u);
    out.x = (this.pX[i] as number) + WX * d;
    out.y = (this.pY[i] as number) + WY * d;
    out.w = size * (1.3 + 0.4 * u) * WIND_STRETCH + size * 0.2;
    out.h = size * 0.75;
    out.alpha = PUFF_PEAK_ALPHA * Math.sin(Math.PI * Math.min(1, u * 1.6)) * (1 - u);
    return true;
  }

  /** Live chips + puffs (scheduled ones included). */
  get live(): number {
    let n = 0;
    for (let i = 0; i < this.maxChips; i++) n += this.cLive[i] as number;
    for (let i = 0; i < this.maxPuffs; i++) n += this.pLive[i] as number;
    return n;
  }

  clear(): void {
    this.cLive.fill(0);
    this.pLive.fill(0);
    this.sLive.fill(0);
  }
}
