import type { DecayState, FireRecord } from "@topdown/shared";

/**
 * Story 9.2: the client-side numbers and helpers of the Downtown look (visual only: never the balance JSON, nothing
 * here touches play).
 */

/**
 * Q1: every car that has burned this run, burning now (`fires`) or out (`firesOut` bit i = `fireSlots[i]` burned and
 * went out; the same test as `boss/throw.ts`), in slot order. Bake-time only (allocates).
 */
export function burntCarsOf(d: Readonly<DecayState>): FireRecord[] {
  const out: FireRecord[] = [];
  for (let i = 0; i < d.fireSlots.length; i++) {
    const f = d.fireSlots[i];
    if (!f) continue;
    if (d.fires.includes(f) || (d.firesOut & (1 << i)) !== 0) out.push(f);
  }
  return out;
}

/**
 * Q3 (main session, designer pick): a broken shop front keeps its light and flickers until stage 4 (the Ruins light
 * takes over). One additive glow per broken front over the bake, keyed by a hash of (time step, front): on most steps.
 */
export const SHOP_FLICKER = {
  /** Steps per second. */
  hz: 9,
  /** A step is "on" when its hash is above this (≈ 70 % on). */
  onAbove: 0.3,
  /** Glow alpha on / off (× the Light glow setting). */
  alphaOn: 0.16,
  alphaOff: 0.02,
  /** The glow's size across (m) and its depth into the street from the facade (m). */
  widthM: 3,
  depthM: 2.2,
  /** Flicker from the front's break stage until this stage (exclusive). */
  untilStage: 4,
} as const;

/**
 * Q3: a broken shop front's flicker glow shows from its break stage until stage 4 while the power is on, and only with
 * the approved look (review L6: the fallback is today's look, whose fronts don't break).
 */
export function shopFlickerOn(stage: number, breakStage: number, powerOut: boolean, approvedLook: boolean): boolean {
  return approvedLook && !powerOut && stage >= breakStage && stage < SHOP_FLICKER.untilStage;
}
