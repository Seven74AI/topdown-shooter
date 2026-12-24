/**
 * Story 14.5: the approved action plan of the side objectives (`docs/art/14-5/src/plan.ts › planAt`) as the game runs it. Pure:
 * no drawing, no Phaser, and nothing allocated by the functions a frame calls (they write into records the view keeps).
 *
 * - `partsAt(out, u, v)`: what the job's progress `u` (0–1) and the finishing beat `v` (0–1) do to the props' parts, so the
 *   prop itself is the progress bar.
 * - `objectiveLook(out, in)`: lights, ring and marker from the job's state and its clocks.
 * - `ObjectiveClock`: those clocks, kept by the view from the state it sees.
 */
export type ObjectiveCode = "GN-E" | "AT-A" | "AT-B" | "RD-A" | "RD-B";
export type ObjectiveProp = "generator" | "truck" | "radio";
export const OBJECTIVE_CODES: readonly ObjectiveCode[] = ["GN-E", "AT-A", "AT-B", "RD-A", "RD-B"];
/** The looks of each objective, in the order of the rules' look number. */
export const OBJECTIVE_LOOKS: Readonly<Record<ObjectiveProp, readonly ObjectiveCode[]>> = { generator: ["GN-E"], truck: ["AT-A", "AT-B"], radio: ["RD-A", "RD-B"] };

/** The plan's timings (seconds). Looks only: how long a job takes and how far its ring reaches are the rules' numbers. */
export const OBJECTIVE_NUM = {
  appearS: 1, blinkS: 1.5, blinkOnS: 0.55, blinkFloor: 0.12,
  /** Lamps from blinking to steady and back when someone steps in or out; the work lamps' level while paused. */
  stepS: 0.2, pausedWork: 0.4,
  /** The finishing beat: parts finish, amber turns white; the ring's white flash. */
  finishS: 1.2, whiteS: 0.15, flashS: 0.4, ringOutS: 0.3, pinOutS: 1.2, pinFadeS: 0.3,
  /** Leaving: the lamps go out, then the whole prop fades. */
  lampOutS: 0.3, fadeFromS: 0.5, fadeToS: 1.5,
} as const;
/** The progress at which each prop looks exactly like the "being held" picture the designer picked. */
export const HELD_U: Readonly<Record<ObjectiveCode, number>> = { "GN-E": 0.7, "AT-A": 0.52, "AT-B": 0.68, "RD-A": 0.6, "RD-B": 0.6 };
/** The marker's tip, above the prop's top edge (m from the middle). */
export const PIN_Y: Readonly<Record<ObjectiveCode, number>> = { "GN-E": -1.75, "AT-A": -1.55, "AT-B": -1.55, "RD-A": -1.2, "RD-B": -1.25 };

export const c01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
const seg = (u: number, a: number, b: number): number => c01((u - a) / (b - a));
export const ease = (x: number): number => {
  const k = c01(x);
  return k * k * (3 - 2 * k);
};

/* ------------------------------------------------------------------ progress → parts */

export interface ObjectiveParts {
  /** GN-E: the lower leaf (0 shut … 1 flat on the road), the knife switch (0 open … 1 shut), the three coils. */
  leaf: number; blades: number; readonly coils: Float64Array;
  /** AT-A: where the tarp starts (m), the ammo mark's middle (m), the roll's thickness (0–1). */
  tail: number; mark: number; roll: number;
  /** AT-A, AT-B: each crate's lid (0 shut … 1 open), the lid that is put aside. */
  readonly lids: Float64Array; lid: number;
  /** AT-B: back doors, three crates on their way out, the first two sliding up for the third, the cans. */
  doors: number; readonly out: Float64Array; shift: number; cans: number;
  /** RD-A: the dish's turn (= the set's bar), the cloth: laid ready, bar of the T, stem of the T. */
  dish: number; ready: number; bar: number; stem: number;
  /** RD-B: the boom's swing, its six arms, the four lamps on their way out. */
  swing: number; readonly arms: Float64Array; readonly lamps: Float64Array;
}
export const newParts = (): ObjectiveParts => ({
  leaf: 0, blades: 0, coils: new Float64Array(3), tail: 0, mark: 0, roll: 0, lids: new Float64Array(8), lid: 0,
  doors: 0, out: new Float64Array(3), shift: 0, cans: 0, dish: 0, ready: 0, bar: 0, stem: 0, swing: 0, arms: new Float64Array(6), lamps: new Float64Array(4),
});
const B0 = -3.28; // the tarp's tail edge, shut
const HELD_TAIL = -1.35;
const DONE_TAIL = 0.42;
/** `u` progress, `v` finishing beat → every look's parts (even progress, no easing on what fills: the progress bar must not lie). */
export function partsAt(o: ObjectiveParts, u: number, v: number): ObjectiveParts {
  o.leaf = ease(seg(u, 0, 0.14));
  o.blades = ease(seg(u, 0.14, 0.2));
  o.coils[0] = seg(u, 0.2, 0.45);
  o.coils[1] = seg(u, 0.45, 0.7);
  o.coils[2] = seg(u, 0.7, 1);
  const h = HELD_U["AT-A"];
  o.tail = u <= h ? lerp(B0, HELD_TAIL, u / h) : lerp(HELD_TAIL, DONE_TAIL, (u - h) / (1 - h));
  o.mark = Math.min(0.16, 0.8 - lerp(0.5074, 0.5116, c01(u / h)) * (0.8 - o.tail));
  o.roll = c01(u / 0.05) * 0.5 + 0.5 * seg(u, h, 1);
  for (let i = 0; i < 8; i++) o.lids[i] = ease(seg(v, 0.05 + i * 0.07, 0.3 + i * 0.07));
  o.lid = ease(seg(v, 0.1, 0.6));
  o.doors = ease(seg(u, 0, 0.1));
  o.out[0] = seg(u, 0.08, 0.38);
  o.out[1] = seg(u, 0.38, 0.68);
  o.out[2] = seg(u, 0.68, 0.94);
  o.shift = ease(seg(u, 0.68, 0.76));
  o.cans = ease(seg(u, 0.92, 1));
  o.dish = seg(u, 0, 0.6);
  o.ready = ease(seg(u, 0.6, 0.68));
  o.bar = seg(u, 0.68, 0.82);
  o.stem = seg(u, 0.82, 1);
  o.swing = ease(seg(u, 0, 0.24));
  for (let i = 0; i < 6; i++) o.arms[i] = ease(seg(u, 0.24 + i * 0.06, 0.24 + (i + 1) * 0.06));
  for (let i = 0; i < 4; i++) o.lamps[i] = ease(seg(u, 0.6 + i * 0.1, 0.6 + (i + 0.85) * 0.1));
  return o;
}

/* ------------------------------------------------------------------ state and clocks → lights, ring, marker */

/** Where the job stands. `-1` on a clock: that hasn't happened. */
export interface ObjectiveInput {
  /** Seconds since it appeared. */
  ageS: number;
  /** Progress 0–1. */
  u: number;
  /** 0 nobody … 1 someone holds it (the step in or out takes `stepS`). */
  k: number;
  /** The work was begun and then left: the work lamps stay on low, the next dash blinks. */
  started: boolean;
  /** Someone has held it at least once (no more pulse, the marker gets its arc). */
  touched: boolean;
  /** The blink's clock (seconds). */
  blinkS: number;
  /** Seconds since the job was done, and since it began to leave. */
  doneS: number;
  leaveS: number;
  /** An ammo truck: every survivor's weapon flashes when it is done. */
  truck: boolean;
}
export const newObjectiveInput = (): ObjectiveInput => ({ ageS: 0, u: 0, k: 0, started: false, touched: false, blinkS: 0, doneS: -1, leaveS: -1, truck: false });
export interface ObjectiveLook {
  /** The job's progress and the finishing beat (0–1). */
  u: number;
  v: number;
  /** Light: the "you can use me" lamp (blinks), the amber work lamps, the warm white; `glass`: the lamps' own glass, 0 amber … 1 white. */
  beacon: number;
  work: number;
  white: number;
  glass: number;
  /** The whole prop. */
  alpha: number;
  held: boolean;
  /** Ring: alpha, 1 = someone in it, white flash, the next dash's blink. */
  ringA: number;
  ringOn: number;
  flash: number;
  next: number;
  /** Marker: alpha, its arc (−1: no arc yet), 1 = white, pulse ring 0–1 (−1: none), how bright its arc is. */
  pinA: number;
  arc: number;
  pinWhite: number;
  pulse: number;
  dim: number;
  /** Each survivor's weapon flashes warm (Ammo truck). */
  gift: number;
}
export const newObjectiveLook = (): ObjectiveLook => ({ u: 0, v: 0, beacon: 0, work: 0, white: 0, glass: 0, alpha: 0, held: false, ringA: 0, ringOn: 0, flash: 0, next: 0, pinA: 0, arc: -1, pinWhite: 0, pulse: -1, dim: 1, gift: 0 });

const N = OBJECTIVE_NUM;
/** The lamp's blink: quick on, hold, slower off; never quite dark, slower than the car alarm's. */
export function blink(t: number): number {
  const x = ((t % N.blinkS) + N.blinkS) % N.blinkS;
  const k = x < 0.08 ? x / 0.08 : x < N.blinkOnS ? 1 : x < N.blinkOnS + 0.25 ? 1 - (x - N.blinkOnS) / 0.25 : 0;
  return N.blinkFloor + (1 - N.blinkFloor) * k;
}
export function objectiveLook(o: ObjectiveLook, i: ObjectiveInput): ObjectiveLook {
  const b = blink(i.blinkS);
  o.u = i.u;
  o.v = o.white = o.glass = o.flash = o.pinWhite = o.gift = 0;
  o.pulse = -1;
  // it appears
  o.alpha = ease(i.ageS / N.appearS);
  o.ringA = o.pinA = ease((i.ageS - N.appearS * 0.6) / 0.4);
  const here = i.ageS >= N.appearS || i.touched;
  // waiting, being held, paused
  o.beacon = here ? lerp(b, 1, i.k) : 0;
  o.work = i.started ? lerp(N.pausedWork, 1, i.k) : i.k;
  o.ringOn = i.k;
  o.held = i.k > 0.5;
  o.next = i.started ? (1 - i.k) * b : 0;
  o.arc = i.touched ? i.u : -1;
  if (here && !i.touched) o.pulse = (((i.ageS - N.appearS) / N.blinkS) % 1 + 1) % 1;
  if (i.doneS >= 0) {
    const x = i.doneS;
    const w = c01(x / N.whiteS);
    o.alpha = 1;
    o.u = o.arc = 1;
    o.v = c01(x / N.finishS);
    o.white = o.glass = o.pinWhite = w;
    o.beacon = o.work = 1 - w;
    o.ringOn = 1;
    o.next = 0;
    o.held = false;
    o.pulse = -1;
    o.flash = o.ringA = x < N.flashS ? 1 : 1 - c01((x - N.flashS) / N.ringOutS);
    o.pinA = 1 - c01((x - N.pinOutS) / N.pinFadeS);
    o.gift = i.truck ? w * (1 - ease((x - 0.3) / 0.7)) : 0;
  }
  if (i.leaveS >= 0) {
    const out = 1 - c01(i.leaveS / N.lampOutS);
    if (i.doneS < 0) o.beacon = out; // the plan: the lamp comes on once more and goes out
    else o.beacon *= out;
    o.work *= out;
    o.white *= out;
    o.ringA *= out;
    o.pinA *= out;
    o.next *= out;
    o.pulse = -1;
    o.held = false;
    o.alpha *= 1 - ease((i.leaveS - N.fadeFromS) / (N.fadeToS - N.fadeFromS));
  }
  o.dim = o.held || o.v > 0 ? 1 : o.next;
  return o;
}

/** What the view sees of a job each frame. */
export interface ObjectiveSeen {
  readonly ageS: number;
  /** Progress 0–1. */
  readonly progress: number;
  readonly held: boolean;
  /** Seconds since it was done / since it began to leave (−1: not). */
  readonly doneS: number;
  readonly leaveS: number;
}
/** Turns what the view sees into the plan's clocks: the step in and out, the blink that starts anew when they leave. */
export class ObjectiveClock {
  readonly input = newObjectiveInput();
  private wasHeld = false;

  /** A new job (the scene and its pools are reused). */
  reset(truck: boolean): void {
    const i = this.input;
    i.ageS = i.u = i.k = i.blinkS = 0;
    i.started = i.touched = false;
    i.doneS = i.leaveS = -1;
    i.truck = truck;
    this.wasHeld = false;
  }

  update(s: ObjectiveSeen, dtS: number): ObjectiveInput {
    const i = this.input;
    i.ageS = s.ageS;
    i.u = c01(s.progress);
    i.doneS = s.doneS;
    i.leaveS = s.leaveS;
    if (s.held && !this.wasHeld) i.touched = true;
    if (!s.held && (this.wasHeld || !i.touched) && i.u > 0) {
      // they stepped out (or this screen joined a job already begun): the lamps stay on low
      i.touched = i.started = true;
      i.blinkS = 0;
    } else i.blinkS = i.started || i.touched ? i.blinkS + dtS : s.ageS - N.appearS;
    this.wasHeld = s.held;
    i.k = c01(i.k + ((s.held ? 1 : -1) * dtS) / N.stepS);
    return i;
  }
}
