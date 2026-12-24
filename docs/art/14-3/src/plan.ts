/**
 * Stories 14.3 and 14.4: the action plan as data and as ONE function of time, `planAt(type, look, action, t)`: the
 * build's spec. Pure: no drawing. Same system as the game's `zombieAnimPlan.ts`: baked pictures, two at a time, the second
 * faded over the first. Walk steps fade over the middle half of the step (as in the game); between two poses that differ a lot
 * the fade is short (`FADE_S`), or the arms, the megaphone and the shield show twice. Shifts, turns and scales are transforms of the sprite.
 * `NUM` holds every number: `agreed` ones are the designer's, the others are proposals until they say yes.
 */
import type { RiotKey, ScreamKey } from "./models";

export type TypeId = "screamer" | "riot";
export const LOOKS: Readonly<Record<TypeId, readonly { code: string; name: string }[]>> = {
  screamer: [{ code: "SC-A", name: "the mourner" }, { code: "SC-C", name: "the steward" }],
  riot: [{ code: "RZ-A", name: "riot police" }, { code: "RZ-C", name: "car door" }],
};
export const REF_R: Readonly<Record<TypeId, number>> = { screamer: 0.35, riot: 0.42 };
export const WALK_N = 10; // the game's LOOP_FRAMES

export const NUM = {
  screamer: {
    warnS: 1.5, screamRangeM: 15, hasteS: 5, hasteSpeed: 4, // agreed
    speed: 1.5, loopS: 1.5, stopRangeM: 10, againS: 12, screamS: 0.8, settleS: 0.4, waveS: 0.6,
    strike: { inS: 0.06, holdS: 0.16, outS: 0.42, everyS: 1, damage: 8 },
    deathS: 0.7, backM: 0.22,
  },
  riot: {
    speed: 1.0, loopS: 1.7,
    shove: { windupS: 0.35, hitS: 0.41, holdS: 0.55, outS: 0.9, everyS: 1.5, damage: 15, pushM: 1, stepM: 0.08 },
    block: { inS: 0.06, stayS: 0.3, outS: 0.25, jarM: 0.02 }, frontDeg: 120, turnDegPerS: 120,
    flinch: { inS: 0.06, holdS: 0.16, outS: 0.42 },
    kneesS: 0.3, tipS: 0.65, clangS: 0.5, deathS: 0.8,
  },
  fadeFromS: 0.8, fadeToS: 1.2,
} as const;

/** Every picture the build bakes: key, half size in radii, density (px per radius in the game). */
export interface Pic {
  key: string;
  k: ScreamKey | RiotKey;
  ph: number;
  ext: number;
  pxPerR: number;
}
const walkPics = (ext: number): Pic[] => Array.from({ length: WALK_N }, (_, i) => ({ key: `w${i}`, k: "walk", ph: i / WALK_N, ext, pxPerR: 34 }));
const pic = (k: ScreamKey | RiotKey, ext: number, pxPerR = 34): Pic => ({ key: k, k, ph: 0, ext, pxPerR });
export const PICS: Readonly<Record<TypeId, readonly Pic[]>> = {
  screamer: [...walkPics(1.7), ...(["strike", "inhale", "warn", "scream"] as const).map((k) => pic(k, 1.7)), pic("sag", 1.7, 17), pic("heap", 1.7, 17)],
  riot: [...walkPics(1.5), ...(["pull", "shove", "brace", "flinch"] as const).map((k) => pic(k, 1.5)), pic("kneel", 1.5, 17), pic("tip", 3.4, 17), pic("fall", 3.4, 17), pic("down", 3.4, 17)],
};
export const picOf = (type: TypeId, key: string): Pic => PICS[type].find((p) => p.key === key) as Pic;

/* ------------------------------------------------------------------ layers */

/** Draw order, bottom to top, per pose (checked against what the drawing really does at every build). */
export function orderOf(type: TypeId, look: number, k: string): readonly string[] {
  if (type === "screamer") {
    if (look === 0) {
      if (k === "heap") return ["gown", "armL", "armR", "hair", "head", "fringe", "chest"];
      if (k === "warn" || k === "scream") return ["gown", "armL", "armR", "chest", "hair", "face"];
      if (k === "inhale") return ["gown", "armL", "armR", "chest", "hair", "head", "face"];
      return ["gown", "armL", "armR", "chest", "hair", "head", "fringe"];
    }
    if (k === "heap") return ["megaphone", "armL", "armR", "tape", "head", "jacket", "staff", "strap", "cap"];
    if (k === "inhale" || k === "warn" || k === "scream") return ["armL", "armR", "jacket", "staff", "strap", "cap", "face", "peak", "megaphone", "tape"];
    return ["armL", "armR", "jacket", "staff", "strap", "head", "cap", "megaphone", "tape"];
  }
  const lying = k === "tip" || k === "fall" || k === "down";
  const legs = lying || k === "kneel" ? ["legs"] : [];
  const police = look === 0;
  const body = [...legs, ...(police ? ["baton"] : []), "armR", "handR", "armL", "handL", "torso", "back", "tear", ...(police ? ["pads"] : []), "helmet", ...(police ? ["visor"] : [])];
  return lying ? ["shield", ...body] : [...body, "shield"];
}
/** What may move between two walk pictures; everything else must be the same to the pixel. */
export const WALK_MOVERS: Readonly<Record<string, readonly string[]>> = {
  "SC-A": ["gown", "armL", "armR", "hair", "head", "fringe"],
  "SC-C": ["armL", "armR", "head", "cap", "megaphone", "tape"],
  "RZ-A": ["baton", "armR", "handR", "armL", "torso", "back", "tear", "pads", "helmet", "visor"],
  "RZ-C": ["armR", "handR", "armL", "torso", "back", "tear", "helmet"],
};

/* ------------------------------------------------------------------ the plan as a function of time */

export type ActionId = "walk" | "strike" | "scream" | "cancel" | "shove" | "block" | "flinch" | "death";
export const ACTIONS: Readonly<Record<TypeId, readonly { id: ActionId; name: string; len: number }[]>> = {
  screamer: [
    { id: "walk", name: "Walk", len: 3 },
    { id: "strike", name: "Strike", len: 1 },
    { id: "scream", name: "Warning and scream", len: 2.7 },
    { id: "cancel", name: "Killed in the warning", len: 2.2 },
    { id: "death", name: "Death", len: 1.3 },
  ],
  riot: [
    { id: "walk", name: "Walk", len: 3.4 },
    { id: "shove", name: "Shield shove", len: 1.5 },
    { id: "block", name: "Shield block", len: 1.7 },
    { id: "flinch", name: "Hit where it hurts", len: 0.9 },
    { id: "death", name: "Death", len: 1.3 },
  ],
};
export interface PlanState {
  /** Picture `a`, and `b` over it at alpha `w`. */
  a: string;
  b: string;
  w: number;
  /** Shift along the heading and sideways (m), turn (rad), scale. */
  fwd: number;
  side: number;
  turn: number;
  scale: number;
  dark: number;
  alpha: number;
  /** Walking speed over the ground now (m/s). */
  speed: number;
  /** The warning ring on the ground (m, alpha); the scream's wave (m, alpha). */
  ringR: number;
  ringA: number;
  waveR: number;
  waveA: number;
  /** Bullet sparks on the shield (0–1), dust (0–1), the white hit flash (0–1), the blood pool (0–1). */
  spark: number;
  dust: number;
  flash: number;
  pool: number;
  /** Zombies near it are hurried (the scream landed). */
  haste: boolean;
}
const c01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const ramp = (t: number, a: number, b: number): number => {
  const x = c01((t - a) / (b - a));
  return x * x * (3 - 2 * x);
};
const easeOut = (x: number): number => 1 - Math.pow(1 - c01(x), 3);
const pulse = (t: number, at: number, d: number): number => (t < at || t > at + d ? 0 : 1 - (t - at) / d);
function xf(s: PlanState, a: string, b: string, k: number): void {
  const w = c01((k - 0.25) / 0.5);
  s.a = w >= 1 ? b : a;
  s.b = w > 0 && w < 1 ? b : "";
  s.w = w > 0 && w < 1 ? w : 0;
}
/** A pose change centred on time `at`: a short fade, so nothing shows twice for long. */
export const FADE_S = 0.05;
const step = (s: PlanState, a: string, b: string, t: number, at: number): void => xf(s, a, b, (t - at) / (2 * FADE_S) + 0.5);
function walkAt(s: PlanState, t: number, loopS: number, speed: number): void {
  const f = ((t / loopS) % 1) * WALK_N;
  const i = Math.floor(f);
  xf(s, `w${i % WALK_N}`, `w${(i + 1) % WALK_N}`, f - i);
  s.speed = speed;
}
export const SHOTS: readonly number[] = [0.3, 0.55, 0.8];

export function planAt(type: TypeId, look: number, action: ActionId, t: number): PlanState {
  void look; // both looks of a type share every time and picture name; only the drawings differ
  const s: PlanState = { a: "w0", b: "", w: 0, fwd: 0, side: 0, turn: 0, scale: 1 + 0.012 * Math.sin(t * 0.35 * Math.PI * 2), dark: 0, alpha: 1, speed: 0, ringR: 0, ringA: 0, waveR: 0, waveA: 0, spark: 0, dust: 0, flash: 0, pool: 0, haste: false };
  if (type === "screamer") {
    const N = NUM.screamer;
    if (action === "walk") walkAt(s, t, N.loopS, N.speed);
    else if (action === "strike") {
      const T = N.strike;
      if (t < T.inS) xf(s, "w0", "strike", t / T.inS);
      else if (t < T.holdS) s.a = "strike";
      else step(s, "strike", "w0", t, 0.29);
      s.fwd = 0.05 * (ramp(t, 0, T.inS) - ramp(t, T.holdS, T.outS));
    } else if (action === "scream") {
      const W = N.warnS;
      if (t < W) warning(s, t, N);
      else {
        const u = t - W;
        if (u < 0.06) xf(s, "warn", "scream", u / 0.06);
        else if (u < N.screamS) s.a = "scream";
        else if (u < N.screamS + N.settleS / 2) step(s, "scream", "inhale", u, N.screamS + 0.1);
        else step(s, "inhale", "w0", u, N.screamS + 0.3);
        const h = 1 - ramp(u, 0.45, N.screamS); // the body gives out before the voice does
        s.scale = 1.05 - 0.05 * ramp(u, 0, 0.12);
        s.fwd = 0.05 * ramp(u, 0, 0.05) * h;
        s.side = u < N.screamS ? 0.008 * h * Math.sin(u * 95) : 0;
        s.waveR = N.screamRangeM * easeOut(u / N.waveS);
        s.waveA = 0.9 * (1 - ramp(u, 0.15, N.waveS));
        s.haste = true;
      }
    } else {
      const at = action === "cancel" ? 1.0 : 0;
      if (t < at) warning(s, t, N);
      else {
        const u = t - at;
        const from = at > 0 ? "warn" : "w0";
        if (u < 0.18) step(s, from, "sag", u, 0.08);
        else step(s, "sag", "heap", u, 0.27);
        if (at > 0) { // the ring dies with it, at once
          s.ringR = ringR(at, N.warnS);
          s.ringA = 0.5 * (1 - c01(u / 0.1));
        }
        s.fwd = -N.backM * easeOut(u / 0.25);
        endBody(s, u);
      }
    }
    return s;
  }
  const N = NUM.riot;
  if (action === "walk") walkAt(s, t, N.loopS, N.speed);
  else if (action === "shove") {
    const T = N.shove;
    if (t < T.windupS) step(s, "w0", "pull", t, 0.1);
    else if (t < T.hitS) xf(s, "pull", "shove", (t - T.windupS) / (T.hitS - T.windupS));
    else if (t < T.holdS) s.a = "shove";
    else step(s, "shove", "w0", t, 0.72);
    s.fwd = -0.03 * ramp(t, 0, T.windupS * 0.8) + (T.stepM + 0.03) * ramp(t, T.windupS, T.hitS) - T.stepM * ramp(t, T.holdS, T.outS);
  } else if (action === "block") {
    const T = N.block;
    walkAt(s, t, N.loopS, N.speed);
    const first = SHOTS[0] as number;
    const end = (SHOTS[SHOTS.length - 1] as number) + T.stayS;
    const held = s.a;
    if (t >= first && t < first + T.inS) xf(s, held, "brace", (t - first) / T.inS);
    else if (t >= first && t < end) xf(s, "brace", "brace", 1);
    else if (t >= end && t < end + T.outS) xf(s, "brace", held, (t - end) / T.outS);
    for (const at of SHOTS) {
      s.fwd -= T.jarM * pulse(t, at, 0.12);
      s.spark = Math.max(s.spark, pulse(t, at, 0.12));
    }
  } else if (action === "flinch") {
    const T = N.flinch;
    const u = t - 0.2;
    if (u < 0) s.a = "w0";
    else if (u < T.inS) xf(s, "w0", "flinch", u / T.inS);
    else if (u < T.holdS) s.a = "flinch";
    else step(s, "flinch", "w0", u, 0.3);
    s.flash = u >= 0 && u < 0.08 ? 1 : 0;
  } else {
    if (t < 0.25) step(s, "w0", "kneel", t, 0.14);
    else if (t < 0.44) step(s, "kneel", "tip", t, 0.36);
    else if (t < 0.58) step(s, "tip", "fall", t, N.clangS);
    else step(s, "fall", "down", t, N.tipS + 0.05);
    s.dust = pulse(t, 0.62, 0.5);
    endBody(s, t);
  }
  return s;
}
const ringR = (t: number, W: number): number => 1.7 - 1.1 * c01(t / W);
/** The 1.5 s warning: it only builds, nothing pulses against the countdown. */
function warning(s: PlanState, t: number, N: typeof NUM.screamer): void {
  if (t < 0.25) step(s, "w0", "inhale", t, 0.12);
  else step(s, "inhale", "warn", t, 0.4);
  s.scale = 1 + 0.05 * ramp(t, 0.1, N.warnS);
  s.side = 0.01 * ramp(t, 0.5, N.warnS) * Math.sin(t * 80);
  s.ringR = ringR(t, N.warnS);
  s.ringA = 0.35 + 0.6 * c01(t / N.warnS);
}
/** As every zombie: darkens as it dies, fades 0.8 to 1.2 s after the kill, the pool stays. */
function endBody(s: PlanState, u: number): void {
  s.scale = 1;
  s.dark = 0.15 * ramp(u, 0.3, 0.8);
  s.alpha = 1 - ramp(u, NUM.fadeFromS, NUM.fadeToS);
  s.pool = easeOut(u / 0.9);
}
