/**
 * Story 9.21: the Behemoth's photoreal warnings and ground damage — the picked looks' numbers and their pure geometry
 * (no Phaser: tested). The pictures are the `boss` FX atlas (`docs/art/photoreal-5/src/atlas/boss.atlas.ts`, which
 * reads the page numbers below so both agree); `bossWarnFx.ts` draws them; `BossView.ts` decides per run (9.6
 * `fxAtlasReady`) and keeps today's look as the fallback.
 *
 * Picks (designer, `docs/art/photoreal-decisions.md` › FX group 5): SD-A (slam countdown as light on the street), TH-R
 * (TH-A with SD-A's clockwork; the crater from `drawGroundDamage`), CL-A (charge lane as light), CR-R (CR-A without the
 * CRASH word; the stun icon is Story 9.22's), P1-G (the warning display steady during a warning, a time bar under the
 * plate, no hazard bar), GD-R (one family of ground damage, unrotated), BD-R (the boss's dust drawn under its body).
 * Every sim number and timing is unchanged (boss.json, `bossTelegraph.ts`); visual numbers live here (FX 8).
 */

import { BOSS_ATTACK, BOSS_STATE } from "@topdown/shared";

export { BOSS_FX_FAMILY, BW_FRAME, BW_PX, CL_EDGE, SD_RIM, TH_RIM, ringPageSidePx, ringSegBox, type RingSegSpec } from "./bossWarnFrames";

/** SD-A (AC 1). */
export const SD = {
  /** Countdown ticks (72 = today's `TELE_TICKS`), a major every 6, the inset of the dial (today's texture px × m/px). */
  ticks: 72,
  major: 6,
  /** A tick cools from hot to an ember over this many ticks (¼ turn). */
  cool: 18,
  majorM: 0.5,
  minorM: 0.28,
  /** Tick height = this × its length. */
  tickH: 0.28,
  /** Today's dial inset (texture px of the 252-px disc: `TELE_TICK_IN_PX` 12) plus 10 / 5 px for a major / minor tick. */
  insetPx: 12,
  insetMajorPx: 10,
  insetMinorPx: 5,
  /** The rim's alpha: base + gain × progress, + the release flare. */
  rimBase: 0.4,
  rimGain: 0.6,
  rimFlare: 0.6,
  /** The hot head and its pool of red light (m), riding the rim 0.07 m in. */
  headM: 0.55,
  headPoolM: 2,
  headPoolA: 0.5,
  headInM: 0.07,
  /** The release flare: a pool of 2.1 × the radius (9.45 m) at this alpha, over `flashS`. */
  flashK: 2.1,
  flashA: 0.55,
  /** Sparks: 30 → 100 (halved with `?fx=low`), drifting in over 0.55 of the rim-to-body gap, streak length (m). */
  sparksMin: 30,
  sparksMax: 100,
  sparkDrift: 0.55,
  sparkMinM: 0.18,
  sparkSpreadM: 0.22,
  sparkH: 0.2,
  /** The decal fades in with the flare (s), to this alpha. */
  markInS: 0.05,
  markA: 0.95,
} as const;

/** TH-R (AC 2). */
export const TH = {
  ticks: 48,
  major: 6,
  cool: 12,
  hatchA: 0.3,
  headM: 0.47,
  headPoolM: 1.7,
  markInS: 0.04,
  markA: 1,
  /** The chunk (m, today's `BOSS_CHUNK_M`) and its shadow on the road. */
  chunkM: 1.3,
  /** Bits off the impact: count (halved low), reach (m). */
  bits: 9,
  bitsReachM: 2.4,
} as const;

/** CL-A (AC 3). */
export const CL = {
  hatchA: 0.4,
  fillColor: 0xff2a20,
  fillA: 0.24,
  frontM: 0.5,
  frontA: 0.9,
  edgeBase: 0.55,
  edgeGain: 0.45,
  edgeFlare: 0.5,
  /** Chevrons: from 3 m, every 2 m, to 1 m before the end (≤ 6 on the 14 m lane); 0.9 m wide; the wave runs forward at 6 m/s. */
  chevFromM: 3,
  chevStepM: 2,
  chevEndM: 1,
  chevM: 0.9,
  chevWaveMps: 6,
  chevWaveM: 4,
} as const;

/** CR-R (AC 4): at the wall (the body's front at the stop). */
export const CR = {
  barM: [0.55, 4.6] as const,
  barBackM: 0.1,
  flashM: 5,
  flashA: 0.7,
  flashBackM: 0.4,
  bits: 10,
  bitsReachM: 2.2,
  bitsBackM: 0.2,
} as const;

/** The release flare's length (s): the boss's own 0.15 s flash (`BOSS_ANIM.glow.flashS`). */
export const FLARE_S = 0.15;

/** 0 → 1 between a and b, smoothed (the page's `ramp`). */
export function ramp(t: number, a: number, b: number): number {
  const x = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
}
/** The release flare at `sinceS` after the hit (1 at the hit, 0 after `FLARE_S`; 0 before the hit). */
export function flare(sinceS: number): number {
  return sinceS >= 0 ? 1 - ramp(sinceS, 0, FLARE_S) : 0;
}

/** Review M2: a warning's additive light may cross its edge (slam 4.5 m, throw 3 m) by this bloom at most (not the flares). */
export const WARN_BLOOM_M = 0.3;
/**
 * Review M2: the head's red pool is centred inward of the head so its edge stays at R + `WARN_BLOOM_M` (the page centred
 * it on the head, lighting ~1 m past the danger edge for the whole countdown).
 */
export function headPoolRadius(R: number, poolM: number): number {
  return Math.min(R - SD.headInM, R + WARN_BLOOM_M - poolM / 2);
}

/** The dial (SD-A, TH-R): the ticks lit at progress p (all of them from the hit on). */
export function litTicks(p: number, n: number): number {
  return Math.max(0, Math.min(n, Math.floor(p * n)));
}
/** Tick i's angle (clockwise from the top), its alpha (fresh = hot, older = ember) and length. */
export function tickAngle(i: number, n: number): number {
  return -Math.PI / 2 + (i / n) * Math.PI * 2;
}
export function tickAlpha(i: number, p: number, n: number, cool: number, alpha: number): number {
  const age = Math.min(1, Math.max(0, (p * n - i) / cool));
  return alpha * (0.95 - 0.45 * age);
}
/** The head's angle at progress p (the same clock as the ticks). */
export function headAngle(p: number): number {
  return -Math.PI / 2 + p * Math.PI * 2;
}

/** A stable 0–1 value per index and channel (the page's `sh`: every client draws the same sparks and bits). */
export function fxHash(i: number, ch: number): number {
  let h = Math.imul(i + 1, 374761393) ^ Math.imul(ch, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

/** A spark: distance from the centre, angle, alpha, streak length (m), from its index and the view's clock. */
export interface SparkLook {
  d: number;
  a: number;
  alpha: number;
  len: number;
}
export function sparkAt(i: number, clockS: number, R: number, bodyR: number, p: number, alpha: number, out: SparkLook): SparkLook {
  const life = (clockS / (1 + fxHash(i, 3) * 1.5) + fxHash(i, 4)) % 1;
  out.a = fxHash(i, 1) * Math.PI * 2 + clockS * 0.15 * (fxHash(i, 2) - 0.5);
  out.d = R - life * (R - bodyR) * SD.sparkDrift;
  out.alpha = Math.sin(life * Math.PI) * (0.45 + p * 0.55) * alpha;
  out.len = SD.sparkMinM + fxHash(i, 6) * SD.sparkSpreadM;
  return out;
}
export function sparkCount(p: number, low: boolean): number {
  return Math.round((SD.sparksMin + p * (SD.sparksMax - SD.sparksMin)) * (low ? 0.5 : 1));
}

/** Bits hopping out of an impact (the page's `debris`): live 0.55 s, out by 0.45 s, fading 0.4 → 0.55 s. */
export const BITS_S = 0.55;
/** Review L5: bits are drawn from the impact to `BITS_S` after it, and never without a real time (NaN / ±Infinity). */
export function bitsLive(tS: number): boolean {
  return tS >= 0 && tS <= BITS_S;
}
export interface BitLook {
  x: number;
  y: number;
  hop: number;
  size: number;
  rot: number;
  fade: number;
}
export function bitAt(i: number, seed: number, tS: number, reach: number, out: BitLook): BitLook {
  const k = 1 - Math.pow(1 - Math.min(1, Math.max(0, tS / 0.45)), 3);
  const a = fxHash(i + seed, 1) * Math.PI * 2;
  const d = reach * (0.5 + fxHash(i + seed, 2) * 0.6) * k;
  out.hop = Math.sin(Math.min(1, Math.max(0, tS / 0.45)) * Math.PI) * (0.25 + fxHash(i + seed, 3) * 0.4);
  out.x = Math.cos(a) * d;
  out.y = Math.sin(a) * d;
  out.size = 0.16 + fxHash(i + seed, 4) * 0.16;
  out.rot = a + tS * 9;
  out.fade = 1 - ramp(tS, 0.4, 0.55);
  return out;
}

/** CL-A: chevron k's distance along the lane (m), and how many fit on a lane of `L` m. */
export function chevronCount(L: number): number {
  let n = 0;
  for (let x = CL.chevFromM; x < L - CL.chevEndM; x += CL.chevStepM) n++;
  return n;
}
/** The chevron wave's brightness at `x` m along the lane (a wave running forward). */
export function chevronWave(x: number, clockS: number): number {
  return Math.pow(0.5 + 0.5 * Math.cos(((x - clockS * CL.chevWaveMps) / CL.chevWaveM) * Math.PI * 2), 3);
}

/**
 * P1-G (AC 5, B5; review M1 / L7): the warning's progress to its hit tick (0–1), −1 when no warning is on. A warning is
 * the TELEGRAPH state, and for a throw also its flight up to the impact (`hitTick` is the impact: a throw is TELEGRAPH
 * only during the lift). Clamped: under lag (still TELEGRAPH past the hit) it stays full, never snaps back to empty.
 * The HUD's time bar and the lock's steady display read it.
 */
export function warnProgress(state: number, kind: number, serverTick: number, startTick: number, hitTick: number): number {
  if (!Number.isFinite(serverTick) || !(hitTick > startTick)) return -1;
  const flight = kind === BOSS_ATTACK.THROW && serverTick >= startTick && serverTick <= hitTick;
  if (state !== BOSS_STATE.TELEGRAPH && !flight) return -1;
  return Math.min(1, Math.max(0, (serverTick - startTick) / (hitTick - startTick)));
}

/** P1-G (AC 5): the display's level — steady during a warning, building 0.8 → 1 with its progress; else the flicker. */
export function displayLevel(warnP: number, flicker: number): number {
  return warnP >= 0 ? 0.8 + 0.2 * Math.min(1, warnP) : flicker;
}
/** The P1-G time bar under the attack plate (CSS px at the art scale: the plate's 174 × 60 frame shown at 0.75). */
export const P1_BAR = { insetCss: 8, gapCss: 2, hCss: 3, color: 0xff5a44, trackColor: 0xff4632, trackA: 0.35 } as const;

/** The Behemoth's world depths (`BossView`): its body, and the decals on the street. */
export const BOSS_DEPTH: Readonly<{ body: number; decal: number }> = { body: 6.2, decal: 1.6 };

/** BD-R (AC 7). */
export const BD = {
  /** Depths: the ground dust one under the body (still above the decals at 1.6), the grit above it. */
  dustDz: -0.01,
  gritDz: 0.01,
  /** A ground billow: wide across its motion, short along it. */
  across: 1.4,
  along: 0.85,
  /** The skirt from under each fist in the first 0.4 s of a slam. */
  skirtS: 0.4,
  skirtA: 0.55,
  skirtInS: 0.03,
  /** No visible puff (`bossDust.ts › burstOut`) past the slam radius minus this (4.2 m of 4.5). */
  edgeInM: 0.3,
  /** The bits (TH-R, CR-R) on the street: above the dust, under the body. */
  bitsDz: -0.006,
} as const;

/** BD-R: the billow's display size (w, h) for a puff of diameter d moving (vx, vy): never turned, stretched. */
export function billowSize(d: number, vx: number, vy: number, out: { w: number; h: number }): { w: number; h: number } {
  const sp = Math.hypot(vx, vy);
  if (sp < 1e-6) {
    out.w = d;
    out.h = d;
    return out;
  }
  const ax = Math.abs(vx / sp);
  const ay = Math.abs(vy / sp);
  out.w = d * (BD.along * ax + BD.across * ay);
  out.h = d * (BD.across * ax + BD.along * ay);
  return out;
}

/** The skirt's look (`skirtLook`'s out). */
export interface SkirtLook {
  x: number;
  y: number;
  w: number;
  h: number;
  alpha: number;
}
/**
 * BD-R: the skirt from under a fist `tS` after the slam (side −1 / 1), as BD-R's page draws it (ahead of the fist and out
 * to its side, along × across its facing, never turned). Review L1: shrunk so its drawn extent stays inside `maxR` of
 * the boss's centre (cx, cy), as the bursts are.
 */
export function skirtLook(tS: number, fistX: number, fistY: number, cx: number, cy: number, rot: number, side: number, maxR: number, out: SkirtLook): SkirtLook {
  const u = Math.min(1, Math.max(0, tS / BD.skirtS));
  const e = 1 - Math.pow(1 - u, 3);
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const ahead = 0.2 + 0.5 * e;
  const outM = side * 0.3 * e;
  out.x = fistX + c * ahead - s * outM;
  out.y = fistY + s * ahead + c * outM;
  const along = 1.4 + 1.8 * e;
  const across = 1.1 + 1.4 * e;
  let w = along * Math.abs(c) + across * Math.abs(s);
  let h = along * Math.abs(s) + across * Math.abs(c);
  const ax = Math.abs(out.x - cx);
  const ay = Math.abs(out.y - cy);
  // the largest k with hypot(ax + k w / 2, ay + k h / 2) ≤ maxR (bisection: a few steps, no allocation)
  if (Math.hypot(ax + w / 2, ay + h / 2) > maxR) {
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 20; i++) {
      const m = (lo + hi) / 2;
      if (Math.hypot(ax + (m * w) / 2, ay + (m * h) / 2) <= maxR) lo = m;
      else hi = m;
    }
    w *= lo;
    h *= lo;
  }
  out.w = w;
  out.h = h;
  out.alpha = BD.skirtA * (1 - u * u) * Math.min(1, tS / BD.skirtInS);
  return out;
}
