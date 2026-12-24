/**
 * Stories 14.3 / 14.4: the Screamer's and the Riot zombie's actions as functions of time: the approved action plan
 * (`docs/art/14-3/src/plan.ts › planAt`, designer 2026-12-24, all numbers) ported to the game. Pure: no Phaser, no allocation
 * (each function writes the caller's sample).
 *
 * A picture is −1 (the zombie's own walk picture at that moment) or an index into `SCREAMER_PICS` / `RIOT_PICS`. Between two poses
 * the fade is `FADE_S` around the change, or the arms, the megaphone and the shield show twice; the walk keeps the game's own fade.
 */
import { clamp01, easeOut, newSample, ramp, xfade, type AnimSample } from "./animSample";
import { RIOT_PICS, SCREAMER_PICS, type NewZombieType } from "./city/newZombieFrames";
import type { RiotKey } from "./city/riotArt";
import type { ScreamKey } from "./city/screamerArt";

export interface PoseSample extends AnimSample {
  /** Shift sideways (m): the shaking. */
  side: number;
  /** Body scale (1 = as drawn); 0 = this action leaves the breathing alone. */
  swell: number;
}
export const newPoseSample = (): PoseSample => ({ ...newSample(), side: 0, swell: 0 });

const sc = (k: ScreamKey): number => SCREAMER_PICS.findIndex((p) => p.key === k);
const rz = (k: RiotKey): number => RIOT_PICS.findIndex((p) => p.key === k);
const SC = { strike: sc("strike"), inhale: sc("inhale"), warn: sc("warn"), scream: sc("scream"), sag: sc("sag"), heap: sc("heap") } as const;
const RZ = { pull: rz("pull"), shove: rz("shove"), brace: rz("brace"), flinch: rz("flinch"), kneel: rz("kneel"), tip: rz("tip"), fall: rz("fall"), down: rz("down") } as const;
/** The walk picture showing now. */
const WALK = -1;

/** The plan's numbers (s, m). The rules' own times (warning, scream, windup) are in the balance; a test holds the two together. */
export const PLAN = Object.freeze({
  screamer: Object.freeze({
    loopS: 1.5,
    warnS: 1.5,
    screamS: 0.8,
    settleS: 0.4,
    waveS: 0.6,
    waveM: 15,
    strike: Object.freeze({ inS: 0.06, holdS: 0.16, outS: 0.42, stepM: 0.05 }),
    deathS: 0.7,
    backM: 0.22,
  }),
  riot: Object.freeze({
    loopS: 1.7,
    /** Times from the start of the pull back. */
    shove: Object.freeze({ windupS: 0.35, hitS: 0.41, holdS: 0.55, outS: 0.9, stepM: 0.08, coilM: 0.03 }),
    block: Object.freeze({ inS: 0.06, stayS: 0.3, outS: 0.25, jarM: 0.02, jarS: 0.12 }),
    flinch: Object.freeze({ inS: 0.06, holdS: 0.16, outS: 0.42 }),
    clangS: 0.5,
    dustS: 0.62,
    /** His chest lands this far ahead of where he stood (m). */
    chestM: 0.45,
    deathS: 0.8,
  }),
});
/** Half the time of a pose change: it is centred on its moment. */
export const FADE_S = 0.05;

/** The Screamer's head snaps back this long into the warning, and comes down again this long after the scream (s). */
export const FACE_UP_S = 0.12;
export const FACE_DOWN_S = 0.3;

const step = (s: AnimSample, a: number, b: number, t: number, at: number): void => xfade(s, a, b, (t - at) / (2 * FADE_S) + 0.5);
const pulse = (t: number, at: number, d: number): number => (t < at || t > at + d ? 0 : 1 - (t - at) / d);
function clear(s: PoseSample): void {
  s.a = WALK;
  s.b = -2;
  s.w = 0;
  s.fwd = 0;
  s.back = 0;
  s.dark = 0;
  s.alpha = 1;
  s.glow = 0;
  s.turn = 0;
  s.side = 0;
  s.swell = 0;
}
function only(s: AnimSample, a: number): void {
  s.a = a;
  s.b = -2;
  s.w = 0;
}

/* ------------------------------------------------------------------ Screamer */

/** `t` s into the warning of `warnS`: it only builds, nothing pulses against the countdown. */
export function warningAt(t: number, warnS: number, s: PoseSample): void {
  clear(s);
  if (t < 0.25) step(s, WALK, SC.inhale, t, FACE_UP_S);
  else step(s, SC.inhale, SC.warn, t, 0.4);
  s.swell = 1 + 0.05 * ramp(t, 0.1, warnS);
  s.side = 0.01 * ramp(t, 0.5, warnS) * Math.sin(t * 80);
}
/** `u` s after the scream started: everything lets go at once, then it settles back into the walk. */
export function screamAt(u: number, s: PoseSample): void {
  const N = PLAN.screamer;
  clear(s);
  if (u < 0.06) xfade(s, SC.warn, SC.scream, u / 0.06);
  else if (u < N.screamS) only(s, SC.scream);
  else if (u < N.screamS + N.settleS / 2) step(s, SC.scream, SC.inhale, u, N.screamS + 0.1);
  else step(s, SC.inhale, WALK, u, N.screamS + FACE_DOWN_S);
  const h = 1 - ramp(u, 0.45, N.screamS); // the body gives out before the voice does
  s.swell = 1.05 - 0.05 * ramp(u, 0, 0.12);
  s.fwd = 0.05 * ramp(u, 0, 0.05) * h;
  s.side = u < N.screamS ? 0.008 * h * Math.sin(u * 95) : 0;
}
/** The claw `t` s after its hit; false once it is over. */
export function clawAt(t: number, s: PoseSample): boolean {
  const T = PLAN.screamer.strike;
  if (t < 0 || t >= T.outS) return false;
  clear(s);
  if (t < T.inS) xfade(s, WALK, SC.strike, t / T.inS);
  else if (t < T.holdS) only(s, SC.strike);
  else step(s, SC.strike, WALK, t, 0.29);
  s.fwd = T.stepM * (ramp(t, 0, T.inS) - ramp(t, T.holdS, T.outS));
  return true;
}
/** The red ring on the ground closes in on it, brighter and brighter: when it is tight, time is up. */
export const ringRadius = (t: number, warnS: number): number => 1.7 - 1.1 * clamp01(t / warnS);
export const ringAlpha = (t: number, warnS: number): number => 0.35 + 0.6 * clamp01(t / warnS);
/** Killed in the warning: the ring dies with it in this time (s), from this alpha. */
export const RING_OUT_S = 0.1;
export const RING_OUT_ALPHA = 0.5;
/** The scream's wave `u` s after the scream started: its radius out to `reachM`, and its alpha (0 = over). */
export const waveRadius = (u: number, reachM: number): number => reachM * easeOut(u / PLAN.screamer.waveS);
export const waveAlpha = (u: number): number => (u < 0 ? 0 : 0.9 * (1 - ramp(u, 0.15, PLAN.screamer.waveS)));

/* ------------------------------------------------------------------ Riot zombie */

/** The shove, `t` s after he starts pulling the shield in; false once it is over. The view holds `t` below the windup until the rules let go. */
export function shoveAt(t: number, s: PoseSample): boolean {
  const T = PLAN.riot.shove;
  if (t < 0 || t >= T.outS) return false;
  clear(s);
  if (t < T.windupS) step(s, WALK, RZ.pull, t, 0.1);
  else if (t < T.hitS) xfade(s, RZ.pull, RZ.shove, (t - T.windupS) / (T.hitS - T.windupS));
  else if (t < T.holdS) only(s, RZ.shove);
  else step(s, RZ.shove, WALK, t, 0.72);
  s.fwd = -T.coilM * ramp(t, 0, T.windupS * 0.8) + (T.stepM + T.coilM) * ramp(t, T.windupS, T.hitS) - T.stepM * ramp(t, T.holdS, T.outS);
  return true;
}
/** Ducked behind the shield: `sinceFirst` s after the first bullet of the burst, `sinceLast` s after the newest one; false once he is up again. */
export function blockAt(sinceFirst: number, sinceLast: number, s: PoseSample): boolean {
  const T = PLAN.riot.block;
  if (sinceFirst < 0 || sinceLast < 0 || sinceLast >= T.stayS + T.outS) return false;
  clear(s);
  if (sinceFirst < T.inS) xfade(s, WALK, RZ.brace, sinceFirst / T.inS);
  else if (sinceLast < T.stayS) only(s, RZ.brace);
  else xfade(s, RZ.brace, WALK, (sinceLast - T.stayS) / T.outS);
  s.fwd = -T.jarM * pulse(sinceLast, 0, T.jarS);
  return true;
}
/** Hit where it hurts: a short twist, for the eye only; false once it is over. */
export function flinchAt(t: number, s: PoseSample): boolean {
  const T = PLAN.riot.flinch;
  if (t < 0 || t >= T.outS) return false;
  clear(s);
  if (t < T.inS) xfade(s, WALK, RZ.flinch, t / T.inS);
  else if (t < T.holdS) only(s, RZ.flinch);
  else step(s, RZ.flinch, WALK, t, 0.3);
  return true;
}

/* ------------------------------------------------------------------ deaths */

/** The falls (the darkening and the fade are every zombie's: `zombieAnimPlan.deathAt`). */
export function newZombieFall(type: NewZombieType, t: number, s: AnimSample): void {
  if (type === "screamer") {
    // folds up like empty clothes, pushed back onto its blood
    if (t < 0.18) step(s, WALK, SC.sag, t, 0.08);
    else step(s, SC.sag, SC.heap, t, 0.27);
    s.back = PLAN.screamer.backM * easeOut(t / 0.25);
    return;
  }
  // knees, the shield tips away and lands face down, he lies on it
  if (t < 0.25) step(s, WALK, RZ.kneel, t, 0.14);
  else if (t < 0.44) step(s, RZ.kneel, RZ.tip, t, 0.36);
  else if (t < 0.58) step(s, RZ.tip, RZ.fall, t, PLAN.riot.clangS);
  else step(s, RZ.fall, RZ.down, t, 0.7);
}
