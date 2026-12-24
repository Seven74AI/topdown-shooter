/**
 * Story 14.5: the side objectives' action plan as data and as ONE function of time, `planAt(prop, look, action, t)`: the
 * build's spec. Pure: no drawing. It gives the job's progress `u` (0 to 1), the finishing beat `v` (0 to 1), the light levels, the
 * ring and the marker. `partsAt(code, u, v)` turns progress into real parts (leaf, coils, tarp, doors, aerial …): any value
 * of `u` can be drawn, so the prop itself is the progress bar. `NUM` holds every number.
 */
export type PropId = "generator" | "truck" | "radio";
export type Code = "GN-E" | "AT-A" | "AT-B" | "RD-A" | "RD-B";
export const PROPS: readonly PropId[] = ["generator", "truck", "radio"];
export const LOOKS: Readonly<Record<PropId, readonly { code: Code; name: string }[]>> = {
  generator: [{ code: "GN-E", name: "transformer vault" }],
  truck: [{ code: "AT-A", name: "army truck" }, { code: "AT-B", name: "police truck" }],
  radio: [{ code: "RD-A", name: "table and dish" }, { code: "RD-B", name: "case and aerial" }],
};
export const CODES: readonly Code[] = ["GN-E", "AT-A", "AT-B", "RD-A", "RD-B"];
export const propOf = (c: Code): PropId => (c[0] === "G" ? "generator" : c[0] === "A" ? "truck" : "radio");

export const NUM = {
  holdS: { generator: 20, truck: 30, radio: 20 }, // agreed
  ringM: 4, // agreed, one dash per second
  appearS: 1, blinkS: 1.5, blinkOnS: 0.55, blinkFloor: 0.12,
  /** Lamps from blinking to steady and back when someone steps in or out. */
  stepS: 0.2, pausedWork: 0.4,
  /** The finishing beat: parts finish, amber turns white; the ring's white flash. */
  finishS: 1.2, whiteS: 0.15, flashS: 0.4, ringOutS: 0.3, pinOutS: 1.2,
  lampOutS: 0.3, fadeFromS: 0.5, fadeToS: 1.5,
} as const;

/** The progress at which each prop looks exactly like the "being held" picture the designer picked. */
export const HELD_U: Readonly<Record<Code, number>> = { "GN-E": 0.7, "AT-A": 0.52, "AT-B": 0.68, "RD-A": 0.6, "RD-B": 0.6 };

/** Solid boxes: x0, y0, x1, y1 in metres from the prop's middle. `late`: solid only from when the doors open. */
export interface Solid { readonly box: readonly [number, number, number, number]; readonly late?: boolean }
export const SOLID: Readonly<Record<Code, readonly Solid[]>> = {
  "GN-E": [{ box: [-2.05, -0.82, 2.05, 0.82] }],
  "AT-A": [{ box: [-3.4, -1.25, 3.4, 1.25] }],
  "AT-B": [{ box: [-2.3, -1.2, 3.7, 1.2] }, { box: [-3.7, -1.2, -2.3, 1.2], late: true }],
  "RD-A": [{ box: [-1.1, -0.95, 1.7, 0.3] }],
  "RD-B": [{ box: [-1.3, -0.8, 1.4, 0.6] }],
};
/** The part of the street each prop needs in a close-up: width, height, middle (m). */
export const FRAME: Readonly<Record<Code, readonly [number, number, number, number]>> = { "GN-E": [4.8, 3.6, 0, 0.05], "AT-A": [7.9, 3.7, 0, 0.1], "AT-B": [8.3, 3.7, 0.1, 0.1], "RD-A": [4.4, 4.5, 0.15, 0.75], "RD-B": [4.4, 4.5, 0, 0] };
/** The marker's tip, above the prop's top edge (m from the middle). */
export const PIN_Y: Readonly<Record<Code, number>> = { "GN-E": -1.75, "AT-A": -1.55, "AT-B": -1.55, "RD-A": -1.2, "RD-B": -1.25 };
/** Where the Radio's crate lands (m from the middle). */
export const CRATE_AT: readonly [number, number] = [0, 2.4];

/* ------------------------------------------------------------------ helpers */
export const c01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
/** Even progress from a to b, no easing: the progress bar must not lie. */
export const seg = (u: number, a: number, b: number): number => c01((u - a) / (b - a));
export const ease = (x: number): number => { const k = c01(x); return k * k * (3 - 2 * k); };

/* ------------------------------------------------------------------ progress → parts */

export interface Parts {
  /** GN-E: the lower leaf (0 shut … 1 flat on the road), the knife switch (0 open … 1 shut), the three coils (0 to 1). */
  leaf: number; blades: number; coils: readonly [number, number, number];
  /** AT-A: where the tarp starts (m), the ammo mark's middle (m; it rides forward on the cloth until the front stops it, then the roll takes it), the roll's thickness (0 to 1 of its final one). */
  tail: number; mark: number; roll: number;
  /** AT-A, AT-B: each crate's lid (0 shut … 1 open), the lid that is put aside (0 to 1). */
  lids: readonly number[]; lid: number;
  /** AT-B: back doors (0 to 1), three crates on their way out (0 inside … 1 on the ground), the first two sliding up for the third, the cans. */
  doors: number; out: readonly [number, number, number]; shift: number; cans: number;
  /** RD-A: the set's bar (0 to 1), the dish's turn (0 to 1 = once round), the cloth: laid ready, bar of the T, stem of the T. */
  signal: number; dish: number; ready: number; bar: number; stem: number;
  /** RD-B: the boom's swing, its six arms, the four lamps on their way to the corners. */
  swing: number; arms: readonly number[]; lamps: readonly [number, number, number, number];
}
/** What each stretch of progress does, per look: shared by `partsAt`, the page's timeline and the checks. */
export const STAGE = {
  "GN-E": { leaf: [0, 0.14], blades: [0.14, 0.2], coils: [[0.2, 0.45], [0.45, 0.7], [0.7, 1]] },
  "AT-A": { back: [0, 1] },
  "AT-B": { doors: [0, 0.1], out: [[0.08, 0.38], [0.38, 0.68], [0.68, 0.94]], shift: [0.68, 0.76], cans: [0.92, 1] },
  "RD-A": { dish: [0, 0.6], ready: [0.6, 0.68], bar: [0.68, 0.82], stem: [0.82, 1] },
  "RD-B": { swing: [0, 0.24], arms: [0.24, 0.6], lamps: [0.6, 1] },
} as const;
const B0 = -3.28; // the tarp's tail edge, shut
const HELD_TAIL = -1.35;
const DONE_TAIL = 0.42;
export function partsAt(code: Code, u: number, v: number): Parts {
  const G = STAGE["GN-E"];
  const P = STAGE["AT-B"];
  const R = STAGE["RD-A"];
  const Q = STAGE["RD-B"];
  const h = HELD_U["AT-A"];
  const tail = u <= h ? lerp(B0, HELD_TAIL, u / h) : lerp(HELD_TAIL, DONE_TAIL, (u - h) / (1 - h));
  const s = (r: readonly [number, number]): number => seg(u, r[0], r[1]);
  const sixth = (Q.arms[1] - Q.arms[0]) / 6;
  const quarter = (Q.lamps[1] - Q.lamps[0]) / 4;
  void code;
  return {
    leaf: ease(s(G.leaf)), blades: ease(s(G.blades)), coils: [s(G.coils[0]), s(G.coils[1]), s(G.coils[2])],
    tail, mark: Math.min(0.16, 0.8 - lerp(0.5074, 0.5116, c01(u / h)) * (0.8 - tail)), roll: c01(u / 0.05) * 0.5 + 0.5 * seg(u, h, 1),
    lids: Array.from({ length: 8 }, (_, i) => ease(seg(v, 0.05 + i * 0.07, 0.3 + i * 0.07))), lid: ease(seg(v, 0.1, 0.6)),
    doors: ease(s(P.doors)), out: [s(P.out[0]), s(P.out[1]), s(P.out[2])], shift: ease(s(P.shift)), cans: ease(s(P.cans)),
    signal: s(R.dish), dish: s(R.dish), ready: ease(s(R.ready)), bar: s(R.bar), stem: s(R.stem),
    swing: ease(s(Q.swing)), arms: Array.from({ length: 6 }, (_, i) => ease(seg(u, Q.arms[0] + i * sixth, Q.arms[0] + (i + 1) * sixth))),
    lamps: [0, 1, 2, 3].map((i) => ease(seg(u, Q.lamps[0] + i * quarter, Q.lamps[0] + (i + 0.85) * quarter))) as unknown as Parts["lamps"],
  };
}

/* ------------------------------------------------------------------ the plan as a function of time */

export type ActionId = "wait" | "hold" | "pause" | "finish" | "done" | "leave";
export const ACTIONS: readonly { id: ActionId; name: string }[] = [
  { id: "wait", name: "Waiting" },
  { id: "hold", name: "Being held" },
  { id: "pause", name: "Paused" },
  { id: "finish", name: "Finishing" },
  { id: "done", name: "Done" },
  { id: "leave", name: "Not used" },
];
export const PAUSE = { u0: 0.42, outS: 2, backS: 6 } as const;
export const FINISH_AT = 1; // the last second of the hold, then the beat
export const lenOf = (p: PropId, a: ActionId): number => (a === "hold" ? NUM.holdS[p] : { wait: 5.5, pause: 8, finish: 3.5, done: 3, leave: 2 }[a]);

export interface PlanState {
  /** The job's progress 0–1; the finishing beat 0–1. */
  u: number;
  v: number;
  /** Light: the "you can use me" lamp (blinks), the amber work lamps, the warm white. */
  beacon: number;
  work: number;
  white: number;
  /** The whole prop. */
  alpha: number;
  held: boolean;
  solid: boolean;
  /** Ring: alpha, 1 = someone in it, white flash, the next dash's blink. */
  ringA: number;
  ringOn: number;
  flash: number;
  next: number;
  /** Marker: alpha, its arc (−1: no arc yet), 1 = white, pulse ring 0–1 (−1: none). */
  pinA: number;
  arc: number;
  pinWhite: number;
  pulse: number;
  /** Each survivor's weapon flashes warm (Ammo truck). */
  gift: number;
}
/** The lamp's blink: quick on, hold, slower off; never quite dark, slower than the car alarm's. */
export function blink(t: number): number {
  const x = ((t % NUM.blinkS) + NUM.blinkS) % NUM.blinkS;
  const on = NUM.blinkOnS;
  const k = x < 0.08 ? x / 0.08 : x < on ? 1 : x < on + 0.25 ? 1 - (x - on) / 0.25 : 0;
  return NUM.blinkFloor + (1 - NUM.blinkFloor) * k;
}
export function planAt(prop: PropId, look: number, action: ActionId, t: number): PlanState {
  void look; // both looks of a prop share every time; `partsAt` tells their parts apart
  const H = NUM.holdS[prop];
  const s: PlanState = { u: 0, v: 0, beacon: 0, work: 0, white: 0, alpha: 1, held: false, solid: true, ringA: 1, ringOn: 0, flash: 0, next: 0, pinA: 1, arc: -1, pinWhite: 0, pulse: -1, gift: 0 };
  /** `k`: 1 = someone holds it, 0 = nobody. */
  const lights = (k: number, bt: number, started: boolean): void => {
    s.beacon = lerp(blink(bt), 1, k);
    s.work = started ? lerp(NUM.pausedWork, 1, k) : k;
    s.ringOn = k;
    s.held = k > 0.5;
    s.next = started ? (1 - k) * blink(bt) : 0;
  };
  if (action === "wait") {
    const a = NUM.appearS;
    s.alpha = ease(t / a);
    s.ringA = s.pinA = ease((t - a * 0.6) / 0.4);
    s.solid = t >= a;
    s.beacon = t < a ? 0 : blink(t - a);
    s.pulse = t < a ? -1 : ((t - a) / NUM.blinkS) % 1;
  } else if (action === "hold") {
    s.u = c01(t / H);
    lights(c01(t / NUM.stepS), 0.2, false);
    s.arc = s.u;
  } else if (action === "pause") {
    const away = t > PAUSE.outS ? Math.min(t, PAUSE.backS) - PAUSE.outS : 0;
    s.u = PAUSE.u0 + (t - away) / H;
    lights(t < PAUSE.outS ? 1 : t < PAUSE.backS ? 1 - c01((t - PAUSE.outS) / NUM.stepS) : c01((t - PAUSE.backS) / NUM.stepS), t - PAUSE.outS, true);
    s.arc = s.u;
  } else if (action === "finish") {
    const x = t - FINISH_AT;
    s.u = c01(1 + x / H);
    lights(1, 0, true);
    s.arc = s.u;
    if (x >= 0) {
      const w = c01(x / NUM.whiteS);
      s.v = c01(x / NUM.finishS);
      s.white = w;
      s.beacon = s.work = 1 - w;
      s.flash = x < NUM.flashS ? 1 : 1 - c01((x - NUM.flashS) / NUM.ringOutS);
      s.ringA = s.flash;
      s.pinWhite = w;
      s.pinA = 1 - c01((x - NUM.pinOutS) / 0.3);
      s.gift = prop === "truck" ? w * (1 - ease((x - 0.3) / 0.7)) : 0;
      s.held = false;
    }
  } else if (action === "done") {
    s.u = s.v = s.white = 1;
    s.ringA = s.pinA = 0;
  } else {
    const o = 1 - c01(t / NUM.lampOutS);
    s.beacon = o;
    s.ringA = s.pinA = o;
    s.alpha = 1 - ease((t - NUM.fadeFromS) / (NUM.fadeToS - NUM.fadeFromS));
    s.solid = t < NUM.fadeFromS;
  }
  return s;
}

/* ------------------------------------------------------------------ layers */

/** Draw order, bottom to top. The build's checks compare it with what is really drawn. */
export const ORDER: Readonly<Record<Code, readonly string[]>> = {
  "GN-E": ["floor", "tank", "coils", "yoke", "panel", "blades", "rim", "leafUp", "leafLow", "rails", "beacon"],
  "AT-A": ["wheels", "chassis", "bonnet", "bed", "crates", "cans", "lid", "boards", "hoops", "tarp", "mark", "roll", "cab"],
  "AT-B": ["wheels", "crates", "lid", "cans", "step", "carried", "hull", "doors", "roof", "bar"],
  "RD-A": ["cloth", "cable", "stool", "bundle", "table", "map", "set", "lantern", "tripod", "dish", "feed"],
  "RD-B": ["ropes", "lamps", "tray", "set", "lid", "tripod", "carried", "boom", "arms"],
};
/** Parts drawn above survivors and zombies. */
export const OVER_PEOPLE: Readonly<Partial<Record<Code, readonly string[]>>> = { "RD-B": ["boom", "arms"] };
/** What may change while the bar fills; everything else must stay the same. */
export const MOVERS: Readonly<Record<Code, readonly string[]>> = {
  "GN-E": ["leafLow", "blades"],
  "AT-A": ["crates", "cans", "hoops", "tarp", "mark", "roll"],
  "AT-B": ["crates", "cans", "carried", "doors"],
  "RD-A": ["cloth", "stool", "bundle", "lantern", "dish", "feed"],
  "RD-B": ["lamps", "carried", "set", "boom", "arms"],
};
