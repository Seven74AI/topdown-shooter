/**
 * Story 14.6: the turrets' looks and moves, ported from the approved plan (`docs/art/14-6/src/plan.ts`, designer 2026-12-24: every
 * proposal accepted). Pure: numbers and functions of time, no drawing, no allocation.
 *
 * RULE ABOVE ALL: nothing here moves, holds or skips a shot. The rules choose and shoot in the same tick; the view only draws. The
 * camera or dish gets its head start from the time the gun reloads anyway (0.2 s between shots).
 */
import { MOUNT, type LookId, type PartId } from "./city/turretDraw";
export type { Hurt, LookId, PartId } from "./city/turretDraw";

const D = Math.PI / 180;
export const TURRET = {
  /** Pictures per full turn; the last few degrees (7.5 at most) turn the picture itself. */
  angles: 24,
  /** The gun's turn (1/s, exponential): 95 % of the way in 0.12 s. */
  gunTurnRate: 25,
  part: { turnS: 0.08, sweepDeg: 50, sweepS: 6, earSteps: 5, followM: 12, /** Back to watching: a calm turn. */ calmS: 0.6 },
  light: { watch: 0.45, chosen: 1, bad: 0.45, riseS: 0.05, fallS: 0.3 },
  recoil: { backM: 0.028, inS: 0.02, outS: 0.13 },
  brass: { flyS: 0.35, arcM: 0.3, stayS: 2, max: 12 },
  place: { dropM: 0.15, dropS: 0.12, tryDeg: 14, tryS: 0.55, waitS: 0.1, flickS: 0.24 },
  upgrade: { armS: 0.15, partFrom: 0.2, partS: 0.12, plugS: 0.42, lightS: 0.5, flickS: 0.2, lookS: 0.6, lookDeg: 40, endS: 1.2, relaxS: 0.2 },
  hurt: { jolt: 0.022, joltS: 0.16, flickS: 0.35, chipsS: 0.45, chipsFadeS: 0.5, chips: 9 },
  destroy: { fallS: 0.3, chipsS: 0.45, stayS: 4 },
  /** The health bar (m): its middle this far above the turret's middle, clear of the barrel at every angle. */
  bar: { w: 0.76, h: 0.14, y: -0.84 },
} as const;
const N = TURRET;

/** Which look and which part: from the turret's own number, half and half. Every player sees the same and it never changes. */
const looksHash = (id: number): number => {
  let v = Math.imul(id ^ (id >>> 7), 0x9e3779b1);
  v = Math.imul(v ^ (v >>> 15), 0x85ebca6b); // mixed twice: neighbours in a run (1, 2, 3…) must not all look the same
  return (v ^ (v >>> 13)) >>> 0;
};
export const lookOf = (id: number): LookId => ((looksHash(id) >>> 13) & 1) as LookId;
export const partOf = (id: number): PartId => ((looksHash(id) >>> 21) & 1) as PartId;

export const c01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
export const ease = (x: number): number => {
  const k = c01(x);
  return k * k * (3 - 2 * k);
};
/** The short way round, -PI to PI. */
export const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** Falls faster and faster, then lands (m above the ground, `dt` s after it was let go). */
export const drop = (dt: number, s: number, m: number): number => (dt < 0 ? m : dt >= s ? 0 : m * (1 - (dt / s) ** 2));
/** The gun's slide back, `age` s after a shot (m). */
export const kickAt = (age: number): number => N.recoil.backM * (age < 0 ? 0 : age < N.recoil.inS ? age / N.recoil.inS : 1 - ease((age - N.recoil.inS) / (N.recoil.outS - N.recoil.inS)));
const DIPS = [0.15, 1, 0.3, 1] as const;
/** Two short dips of the light, then steady. */
export const flicker = (dt: number, s: number): number => (dt < 0 || dt >= s ? 1 : (DIPS[Math.floor((dt / s) * 4)] as number));

/** Watching: where the camera or dish looks, from the gun's line, `t` s into its round. The camera pans; the dish turns a step, stops, listens. */
export function watchTurn(part: PartId, t: number): number {
  const x = (t / N.part.sweepS) % 1;
  const w = N.part.sweepDeg * D;
  if (part === 0) return -w * Math.cos(x * 2 * Math.PI);
  const n = N.part.earSteps - 1;
  const k = x * 2 * n;
  const i = Math.floor(k);
  const p = i + ease((k - i) / 0.3);
  return -w * (1 - (2 * (p <= n ? p : 2 * n - p)) / n);
}
/** Just placed: the gun tries its pivot, `t` s after it landed (rad from its line). */
export function tryTurn(t: number): number {
  const k = c01((t - N.place.waitS) / N.place.tryS);
  return N.place.tryDeg * D * Math.sin(k * 2 * Math.PI) * (1 - k * 0.3);
}
/** The light of a smart turret that was just put down, `t` s after it landed (a share of "watching"). */
export const placeLight = (t: number): number => (t < N.place.waitS ? 0 : flicker(t - N.place.waitS, N.place.flickS));

/** Just upgraded, `x` s ago. */
export const upgradeArm = (x: number): number => ease(x / N.upgrade.armS);
/** The part's height above its pin (m); -1: not there yet. */
export const upgradeLift = (x: number): number => (x < N.upgrade.partFrom ? -1 : drop(x - N.upgrade.partFrom, N.upgrade.partS, N.place.dropM));
export const upgradeLight = (x: number): number =>
  x < N.upgrade.lightS ? 0 : N.light.chosen * flicker(x - N.upgrade.lightS, N.upgrade.flickS) * (x < N.upgrade.endS ? 1 : lerp(1, N.light.watch, ease((x - N.upgrade.endS) / N.upgrade.relaxS)));
/** One look to each side, then along the gun (rad from its line). */
export const upgradeLook = (x: number): number => N.upgrade.lookDeg * D * Math.sin(c01((x - N.upgrade.lightS - 0.1) / N.upgrade.lookS) * 2 * Math.PI);
export const UPGRADE_S = N.upgrade.endS + N.upgrade.relaxS;

/** The pieces of a broken turret, `x` s after: the foot in two halves `gap` apart, the gun off its pivot, the part off its bracket. */
export interface Pieces { gap: number; gx: number; gy: number; ga: number; px: number; py: number; pa: number }
export function piecesAt(o: Pieces, gun: number, x: number): Pieces {
  const k = 1 - (1 - c01(x / N.destroy.fallS)) ** 2;
  const mx = turnX(gun, MOUNT[0], MOUNT[1]);
  const my = turnY(gun, MOUNT[0], MOUNT[1]);
  const out = Math.hypot(mx, my);
  o.gap = 0.07 * k;
  o.gx = Math.cos(gun + 1.35) * 0.2 * k;
  o.gy = Math.sin(gun + 1.35) * 0.2 * k;
  o.ga = gun + 0.62 * k;
  o.px = mx + (mx / out) * 0.36 * k;
  o.py = my + (my / out) * 0.36 * k;
  o.pa = gun - 1.9 * k;
  return o;
}
export const wreckAlpha = (x: number): number => 1 - c01((x - N.destroy.chipsS) / N.destroy.stayS);

/** A point of the gun's frame (u along the gun, v to its right), in the footprint's. */
export const turnX = (a: number, u: number, v: number): number => u * Math.cos(a) - v * Math.sin(a);
export const turnY = (a: number, u: number, v: number): number => u * Math.sin(a) + v * Math.cos(a);

/** A spent case, the `i`th of its turret, `age` s after a shot along `a`: out on the gun's right in an arc, then on the road. */
export interface Case { x: number; y: number; r: number; k: number; alpha: number }
export function brassAt(o: Case, a: number, i: number, age: number): Case {
  const B = N.brass;
  const k = c01(age / B.flyS);
  const n = (i * 0.618) % 1;
  const u1 = -0.42 + 0.66 * n;
  const v1 = 0.7 + 0.38 * ((i * 0.381) % 1);
  o.x = lerp(turnX(a, 0, 0.08), turnX(a, u1, v1), k);
  o.y = lerp(turnY(a, 0, 0.08), turnY(a, u1, v1), k) - B.arcM * 4 * k * (1 - k) * 0.6;
  o.r = i * 2.4 + k * 9;
  o.k = k;
  o.alpha = c01((B.flyS + B.stayS - age) / 0.5);
  return o;
}
