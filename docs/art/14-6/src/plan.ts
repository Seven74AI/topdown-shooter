/**
 * Story 14.6: the turrets' action plan as data and as ONE function of time, `planAt(look, part, action, t)`: the build's
 * spec. Pure: no drawing. `NUM` holds every number. Angles in rad, screen axes (y down), 0 = right.
 * RULE ABOVE ALL: nothing here may move, hold or skip a shot. The rules choose and shoot in the same tick, as today; the view
 * only draws. The part's head start uses the time the gun is reloading anyway (0.2 s between shots).
 */
import { MOUNT, turn, type LookId, type PartId } from "./smart";
export type { LookId, PartId } from "./smart";
export type Part = PartId | -1; // -1: basic turret
export type ActionId = "idle" | "target" | "fire" | "place" | "upgrade" | "damage" | "destroy";
export const ACTIONS: readonly { id: ActionId; name: string }[] = [
  { id: "idle", name: "Idle, watching" },
  { id: "target", name: "New target" },
  { id: "fire", name: "Firing" },
  { id: "place", name: "Being placed" },
  { id: "upgrade", name: "Upgraded to smart" },
  { id: "damage", name: "Damaged" },
  { id: "destroy", name: "Destroyed" },
];
const D = Math.PI / 180;
export const NUM = {
  angles: 24, // pictures per full turn; the last few degrees (7.5 at most) turn the picture itself
  rateHz: 5, // today's
  gunTurnRate: 25, // today's (TurretView › TURN_RATE): 95 % of the way in 0.12 s
  part: { turnS: 0.08, sweepDeg: 50, sweepS: 6, earSteps: 5, followM: 12 },
  light: { watch: 0.45, chosen: 1, bad: 0.45, riseS: 0.05 },
  recoil: { backM: 0.028, inS: 0.02, outS: 0.13 },
  flashS: 0.05, poolS: 0.08, // today's
  brass: { flyS: 0.35, arcM: 0.3, stayS: 2, max: 12 },
  place: { dropM: 0.15, dropS: 0.12, tryDeg: 14, tryS: 0.55 }, // the drop is today's
  upgrade: { bandS: 0.45, armS: 0.15, partFrom: 0.2, partS: 0.12, plugS: 0.42, lightS: 0.5, lookS: 0.6, endS: 1.2 }, // the band is today's
  hurt: { light: 0.6, bad: 0.3, jolt: 0.022, joltS: 0.16, flickS: 0.35, chipsS: 0.45 }, // where today's bar turns yellow and red
  destroy: { fallS: 0.3, chipsS: 0.45, stayS: 4 }, // chips and stay are today's
  /** Today's bar (0.76 x 0.14 m), its middle this far above the turret's middle. */
  bar: { w: 0.76, h: 0.14, y: -0.84 },
} as const;
export const LEN: Readonly<Record<ActionId, number>> = { idle: 6, target: 3, fire: 2, place: 1.4, upgrade: 1.8, damage: 5, destroy: 5 };

/** Which look and which part: from the turret's own number, so every player sees the same and it never changes. */
export function looksOf(id: number): { look: LookId; part: PartId } {
  let h = Math.imul(id ^ (id >>> 7), 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = (h ^ (h >>> 13)) >>> 0;
  return { look: ((h >>> 13) & 1) as LookId, part: ((h >>> 21) & 1) as PartId };
}

/* ------------------------------------------------------------------ the little scenes */
/** Where the others stand (m from the turret) and where the gun points. */
export const AT = {
  walker: [3.9, 1.05], screamer: [1.35, -3.7], biter: [-0.98, 0.42],
} as const;
const ang = (p: readonly [number, number]): number => Math.atan2(p[1], p[0]);
export const REST = -20 * D;
export const TARGET = { chosen1: 0.62, shot1: 0.8, back: 2.2 } as const;
export const PLACE_AT = 0.3;
export const UP_AT = 0.4;
export const DIE_AT = 0.5;
/** The bites: when, and the health left after each. */
export const BITES: readonly (readonly [number, number])[] = [[0.4, 0.9], [0.9, 0.78], [1.4, 0.58], [1.9, 0.5], [2.4, 0.42], [2.9, 0.34], [3.4, 0.26], [3.9, 0.2]];
export const STEP1 = 1.4, STEP2 = 3.4;

/* ------------------------------------------------------------------ helpers */
export const c01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
export const ease = (x: number): number => { const k = c01(x); return k * k * (3 - 2 * k); };
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
/** Today's gun: goes the short way, fast first (exponential). Today it only STARTS with the shot; see `target` below. */
const gunTurn = (from: number, to: number, dt: number): number => (dt <= 0 ? from : from + wrap(to - from) * (1 - Math.exp(-NUM.gunTurnRate * dt)));
const partTurn = (from: number, to: number, dt: number): number => from + wrap(to - from) * ease(dt / NUM.part.turnS);
/** The drop of today's placed buildings: falls faster and faster, then lands. */
const drop = (dt: number, s: number, m: number): number => (dt < 0 ? m : dt >= s ? 0 : m * (1 - (dt / s) ** 2));
const recoil = (age: number): number => (age < 0 ? 0 : age < NUM.recoil.inS ? age / NUM.recoil.inS : 1 - ease((age - NUM.recoil.inS) / (NUM.recoil.outS - NUM.recoil.inS)));
/** Two short dips, then steady. */
const flicker = (dt: number, s: number): number => (dt < 0 || dt >= s ? 1 : [0.15, 1, 0.3, 1][Math.floor((dt / s) * 4)]!);

export interface Shot { readonly t: number; readonly a: number; readonly dist: number }
/** Every shot of the scene. The same with and without a smart part: the look never changes them. */
export function shotsOf(a: ActionId): readonly Shot[] {
  const every = 1 / NUM.rateHz;
  const o: Shot[] = [];
  const W = Math.hypot(...AT.walker), S = Math.hypot(...AT.screamer), B = Math.hypot(...AT.biter);
  if (a === "fire") for (let t = 0.2; t < 1.5; t += every) o.push({ t, a: ang(AT.walker), dist: W });
  if (a === "target") for (let i = 1; i < 15; i++) { const t = i * every; const s = t > TARGET.shot1 - 0.01 && t < TARGET.back - 0.01; o.push({ t, a: ang(s ? AT.screamer : AT.walker), dist: s ? S : W }); }
  if (a === "damage") for (let i = 0; i < 24; i++) o.push({ t: 0.1 + i * every, a: ang(AT.biter), dist: B });
  return o;
}

export interface PlanState {
  /** Where the gun and the part point; the part's pin (m). */
  gun: number;
  brain: number;
  pin: readonly [number, number];
  /** The gun's slide back (m). The part's light 0 to 1. */
  kick: number;
  light: number;
  hurt: 0 | 1 | 2;
  /** Health left, 0 to 1; 1 = no bar. */
  hp: number;
  /** Whole turret: height above the ground (m) and shake (m). `there`: 0 before it is placed. */
  lift: number;
  jolt: readonly [number, number];
  there: number;
  /** The upgrade: bracket (0 to 1), part's height above it (m; -1 = not there yet), cable plugged in. */
  arm: number;
  partLift: number;
  plugged: boolean;
  /** Seconds since the last shot (big = none), since landing, since the upgrade, since the last step of damage, since it broke (-1 = not yet). */
  shot: number;
  landed: number;
  upgraded: number;
  step: number;
  broken: number;
  /** How much of the wreck still shows. */
  wreck: number;
  solid: boolean;
}
export function planAt(look: LookId, part: Part, action: ActionId, t: number): PlanState {
  void look; // both looks share every time; their pictures differ, not their moves
  const smart = part !== -1;
  const L = NUM.light;
  const walker = ang(AT.walker);
  const s: PlanState = { gun: REST, brain: REST, pin: [0, 0], kick: 0, light: L.watch, hurt: 0, hp: 1, lift: 0, jolt: [0, 0], there: 1, arm: 1, partLift: 0, plugged: true, shot: 99, landed: -1, upgraded: -1, step: -1, broken: -1, wreck: 1, solid: true };
  const last = shotsOf(action).filter((q) => q.t <= t + 1e-9).pop();
  if (last) { s.shot = t - last.t; s.kick = NUM.recoil.backM * recoil(s.shot); }
  if (action === "idle") {
    const x = (t / NUM.part.sweepS) % 1;
    const w = NUM.part.sweepDeg * D;
    if (part === 1) { // the dish listens: turns a step, stops, listens
      const n = NUM.part.earSteps - 1;
      const k = x * 2 * n;
      const i = Math.floor(k);
      const p = i + ease((k - i) / 0.3);
      s.brain = REST + w * (1 - 2 * (p <= n ? p : 2 * n - p) / n) * -1;
    } else s.brain = REST - w * Math.cos(x * 2 * Math.PI); // the camera pans, and slows down at each end
  } else if (action === "target") {
    const scr = ang(AT.screamer);
    const T = TARGET;
    const lead = smart ? T.chosen1 + NUM.part.turnS : T.shot1; // the gun may follow the part before the shot; a basic gun jumps with its shot
    // a shot always leaves along the barrel: if the gun is not there yet, it jumps the rest of the way with the flash
    s.gun = t >= T.back - 1e-9 ? walker : t >= T.shot1 - 1e-9 ? scr : gunTurn(walker, scr, t - lead);
    s.brain = t < T.back ? partTurn(walker, scr, t - T.chosen1) : partTurn(scr, walker, t - T.back);
    s.light = L.chosen;
  } else if (action === "fire") {
    s.gun = s.brain = walker;
    s.light = t < 1.6 ? L.chosen : lerp(L.chosen, L.watch, ease((t - 1.6) / 0.3));
  } else if (action === "place") {
    const x = t - PLACE_AT;
    s.there = x < 0 ? 0 : 1;
    s.lift = drop(x, NUM.place.dropS, NUM.place.dropM);
    s.landed = x - NUM.place.dropS;
    s.solid = x >= 0;
    const k = c01((s.landed - 0.1) / NUM.place.tryS);
    s.gun = REST + NUM.place.tryDeg * D * Math.sin(k * 2 * Math.PI) * (1 - k * 0.3);
    s.brain = REST;
    s.light = s.landed < 0.1 ? 0 : L.watch * flicker(s.landed - 0.1, 0.24);
  } else if (action === "upgrade") {
    const U = NUM.upgrade;
    const x = t - UP_AT;
    s.upgraded = x;
    s.arm = ease(x / U.armS);
    s.partLift = x < U.partFrom ? -1 : drop(x - U.partFrom, U.partS, NUM.place.dropM);
    s.plugged = x >= U.plugS;
    s.light = x < U.lightS ? 0 : L.chosen * flicker(x - U.lightS, 0.2) * (x < U.endS ? 1 : lerp(1, L.watch, ease((x - U.endS) / 0.2)));
    const k = c01((x - U.lightS - 0.1) / U.lookS); // one look left, one look right, back to the gun's side
    s.brain = REST + 40 * D * Math.sin(k * 2 * Math.PI);
  } else if (action === "damage") {
    s.gun = s.brain = ang(AT.biter);
    const b = BITES.filter((q) => q[0] <= t).pop();
    s.hp = b ? b[1] : 1;
    s.hurt = s.hp < NUM.hurt.bad ? 2 : s.hp < NUM.hurt.light ? 1 : 0;
    if (b) { const j = NUM.hurt.jolt * (1 - ease((t - b[0]) / NUM.hurt.joltS)); const a = ang(AT.biter); s.jolt = [-Math.cos(a) * j, -Math.sin(a) * j]; }
    s.step = t >= STEP2 ? t - STEP2 : t >= STEP1 ? t - STEP1 : -1;
    s.light = (s.hurt === 2 ? L.bad : L.chosen) * (s.step >= 0 ? flicker(s.step, NUM.hurt.flickS) : 1);
  } else {
    s.hurt = 2;
    s.gun = s.brain = ang(AT.biter);
    s.hp = t < DIE_AT ? 0.05 : 1;
    s.light = t < DIE_AT ? L.bad : 0;
    if (t >= DIE_AT) { s.broken = t - DIE_AT; s.solid = false; s.wreck = 1 - c01((s.broken - NUM.destroy.chipsS) / NUM.destroy.stayS); }
  }
  s.pin = turn(s.gun, ...MOUNT);
  return s;
}
/** The pieces of a broken turret, `x` seconds after: the base in two halves, the gun off its pivot, the part off its bracket. */
export function piecesAt(gun: number, x: number): { gap: number; gun: readonly [number, number, number]; part: readonly [number, number, number] } {
  const k = 1 - (1 - c01(x / NUM.destroy.fallS)) ** 2;
  const [px, py] = turn(gun, ...MOUNT);
  const out = Math.hypot(px, py);
  return {
    gap: 0.07 * k,
    gun: [Math.cos(gun + 1.35) * 0.2 * k, Math.sin(gun + 1.35) * 0.2 * k, gun + 0.62 * k],
    part: [px + (px / out) * 0.36 * k, py + (py / out) * 0.36 * k, gun - 1.9 * k],
  };
}
/** A spent case: out on the gun's right, in an arc, onto the road. `k`: 0 out … 1 landed. Never on the part's side. */
export function brassAt(q: Shot, i: number, t: number): { x: number; y: number; r: number; k: number; a: number } | null {
  const B = NUM.brass;
  const age = t - q.t;
  if (age < 0 || age > B.flyS + B.stayS) return null;
  const k = c01(age / B.flyS);
  const n = (i * 0.618) % 1;
  const [x0, y0] = turn(q.a, 0.0, 0.08);
  const [x1, y1] = turn(q.a, -0.42 + 0.66 * n, 0.7 + 0.38 * ((i * 0.381) % 1));
  return { x: lerp(x0, x1, k), y: lerp(y0, y1, k) - B.arcM * 4 * k * (1 - k) * 0.6, r: i * 2.4 + k * 9, k, a: age < B.flyS + B.stayS - 0.5 ? 1 : c01((B.flyS + B.stayS - age) / 0.5) };
}
