/**
 * Story 9.3: the survivor poses' visual animation numbers (the approved page's plan, `docs/art/9-3/src/plan.ts`). They
 * never touch play: a client config, not the balance JSON (dead-city-model §7). Durations of game actions (reload,
 * swap, fire rate, downed, revive) come from the balance / the events, never from here.
 */
export const SURV_POSE = {
  /** WK-B: one step per this many metres walked (distance-locked on the drawn position: no foot sliding). */
  stepM: 1.1,
  /** Moving faster than this (m/s, smoothed) shows the shoes and the shoulder roll. */
  walkMinMps: 0.35,
  /** Smoothing of the drawn speed (per second) and how fast the shoes / roll fade in and out (per second). */
  speedSmooth: 12,
  walkFade: 8,
  /** Shoulder roll (rad) and head bob (scale) per step. */
  roll: 0.05,
  bob: 0.01,
  /** The shoes: half a stride (r) and their side offset (r); turned by half the travel angle. */
  stride: 0.42,
  shoeSide: 0.24,
  /** The body's sway while walking (× the idle sway). */
  walkSwayK: 0.3,
  /** The kick lifts the head back by this share of the kick. */
  headKick: 0.2,
  /** Q1: a flame weapon's head turn (rad) away from the heat, held this long after the flame stops. */
  flameHead: 0.28,
  flameHoldS: 0.3,
  /** A flame weapon's brace (r) while firing, ramped over `flameBraceRiseS`. */
  flameBrace: 0.04,
  flameBraceRiseS: 0.1,
  /** The chainsaw eases into / out of the cut over this long. */
  sawEaseS: 0.08,
  /** Reload: every plan ends with this long back on target in the hold key. */
  reloadEndS: 0.12,
  /** Downed (DN-A): one wave per this many ring pulses; the late slump starts this many seconds before the end. */
  wavePulses: 2,
  lateS: 5,
  /** Revive: the wave → reach crossfade, the head's turn toward the reviver (clamped). */
  reachInS: 0.25,
  reviveHeadMax: 1.2,
  /** Review L5: the reach side's hysteresis (rad) round straight ahead and straight behind. */
  reviveSideHyst: 0.15,
  /** A crossfade between two arms pictures: the second picture's alpha is `min(1, 2 × mix)` (the page's dissolve). */
} as const;

/** Gun kicks per weapon (the page's fire plans): peak back along the aim (r), rise / fall (s), torso jolt (rad). */
export interface KickDef {
  readonly amp: number;
  readonly rise: number;
  readonly fall: number;
  readonly tw: number;
}
export const KICKS: Readonly<Record<string, KickDef>> = {
  pistol: { amp: 0.1, rise: 0.03, fall: 0.15, tw: 0 },
  smg: { amp: 0.05, rise: 0.02, fall: 0.075, tw: 0.02 }, // review L8: the page's min(0.1, 0.9 / 12 Hz)
  assault_rifle: { amp: 0.08, rise: 0.02, fall: 0.1, tw: 0.02 },
  shotgun: { amp: 0.22, rise: 0.035, fall: 0.22, tw: 0.06 },
  hunting_rifle: { amp: 0.24, rise: 0.035, fall: 0.22, tw: 0.06 },
  grenade_launcher: { amp: 0.34, rise: 0.04, fall: 0.5, tw: 0.1 },
};
/** Shotgun / Hunting Rifle: the pump / lever key between shots (s after the shot). */
export const CYCLE_KEY: Readonly<Record<string, { readonly key: string; readonly t0: number; readonly t1: number }>> = {
  shotgun: { key: "pump", t0: 0.26, t1: 0.4 },
  hunting_rifle: { key: "lever", t0: 0.26, t1: 0.4 },
};
/** Melee swing keys (s after the hit): the axe and the machete's forehand / backhand (page plan). */
export const SWING = {
  axe: { mid: 0.05, end: 0.3, back: 0.45 },
  machete: { mid: 0.03, end: 0.16, back: 0.03, guard: 0.2 },
} as const;
