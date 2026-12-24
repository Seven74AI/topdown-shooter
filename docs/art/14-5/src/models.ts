/**
 * Story 14.5: the five picked props, drawable at ANY progress. The picked drawings (`takes.ts`, `generators.ts`) are cut into
 * their parts, each lit once on its own (`picsOf`), and put together again per moment (`opsOf`): parts slide, turn and open,
 * and the light never turns with them, because a part that turns has its own lit pictures every few degrees. At progress 0, at
 * `HELD_U` and when done the result is the picked picture (`bake.ts › runChecks` measures it).
 *
 * One idea for the group: "somebody left this job half finished". Every moving part is that job going on:
 *   GN-E: the hatch opens, the switch closes, the three coils come alive one after the other.
 *   AT-A: the tarp is pulled forward off the ammo.     AT-B: the back doors open, three crates come out.
 *   RD-A: the dish turns once round while the set's bar fills, then the white drop-zone cloth is laid out.
 *   RD-B: the aerial swings to face the sky, its six arms unfold, four lamps go to the corners.
 */
import { LIGHT_DIR } from "../../../../apps/client/src/render/city/palette";
import type { G } from "../../../../apps/client/src/render/city/lootObjects";
import { AMBER, LAMPW, all, at, bx, el, halo, lamp, line, panel, strokes, type Group, type Look, type Part, type Shape } from "./kit";
import { COIL, LEAF, VH, WHITE, coilLight } from "./generators";
import { DX, DY, HOLD_R, MARKS, TAKES, crate, lid } from "./takes";
import { HELD_U, OVER_PEOPLE, c01, lerp, type Code, type Parts } from "./plan";

const TAU = Math.PI * 2;
export const lookOf = (c: Code): Look => TAKES.find((t) => t.id === c) as Look;
const pick = (c: Code, s: number, name: string, nth = 0): Group => {
  const g = lookOf(c).groups(s).filter((x) => x.name === name)[nth];
  if (!g) throw new Error(`${c} ${s} ${name}`);
  return g;
};

/* ------------------------------------------------------------------ the pictures: one part, lit alone */

const LEAF_N = 10;
const BLADE_N = 6;
const DOOR_N = 6;
const DISH_N = 6;
const FEED_N = 12;
const BOOM_N = 8;
const ARM_N = 6;
const LID_N = 4;
const X = 0.75; // AT-B's hull middle and tail (takes.ts)
const T = X - 2.75;
const AX = 0.86; // RD-B's aerial
const AY = 0.1;
const BOOM0 = 1.2;
const BOOM1 = -0.62;
const ARMS: readonly (readonly [number, number])[] = [[-0.85, 0.98], [-0.5, 0.9], [-0.16, 0.84], [0.2, 0.78], [0.56, 0.72], [0.9, 0.66]];
const CRATES_A: readonly (readonly [number, number, number])[] = [[-2.7, -0.66, 0.03], [-2.72, 0.02, -0.02], [-2.68, 0.7, 0.02], [-1.72, -0.64, -0.03], [-1.7, 0.06, 0.02], [-0.72, -0.66, 0.02], [-0.7, 0.04, -0.02], [-0.72, 0.7, 0.01]];
const OPENS_A: readonly number[] = [0, 1, 2, 3, 5, 6];
/** AT-B's crates on the ground: with two of them (the picked "held"), and at the end. */
const CRATES_B: readonly (readonly [number, number, number])[] = [[T - 0.62, -0.62, 0.1], [T - 0.6, 0.08, -0.06], [T - 0.66, 0.78, 0.14]];
const TWO_B: readonly number[] = [-0.34, 0.38];
const LID_A = { from: [-1.72, -0.64, -0.03], to: [-1.72, 0.06, 0.5] } as const;
const LID_B = { from: [T - 0.62, -0.62, 0.1], to: [T - 1.35, -0.25, 1.25] } as const;

const tint = (h: string, k: number): string => "#" + [1, 3, 5].map((i) => Math.min(255, Math.round(parseInt(h.slice(i, i + 2), 16) * k)).toString(16).padStart(2, "0")).join("");
/** A flat leaf seen from above at `a` radians from shut: its width shrinks with the cosine, its height grows with the sine. */
function leafAt(a: number): Group {
  const shut = pick("GN-E", 0, "leaf (shut)");
  const open = pick("GN-E", 1, "leaf (open)", 1);
  const top = a < Math.PI / 2;
  const src = top ? shut : open;
  const hinge0 = LEAF - 0.015;
  const hinge1 = VH / 2 + 0.145;
  const hinge = lerp(hinge0, hinge1, a / Math.PI);
  const c = Math.max(0.08, Math.abs(Math.cos(a)));
  const own = top ? hinge0 : hinge1;
  const wrap = (f: Shape): Shape => (g) => {
    g.save();
    g.translate(0, hinge);
    g.scale(1, c);
    g.translate(0, -own);
    f(g);
    g.restore();
  };
  const lit = top ? 1 - 0.4 * Math.sin(a) : 1 + 0.4 * Math.sin(a); // the top face turns away from the light, the underside into it
  return { ...src, name: "leaf", box: [-1.8, -0.2, 1.8, 1.75], z: 0.1 + 0.55 * Math.sin(a), parts: src.parts.map((p) => ({ ...p, shape: wrap(p.shape), col: tint(p.col, lit) })), ...(src.engrave ? { engrave: wrap(src.engrave) } : {}) };
}
function bladesAt(k: number): Group {
  const s = Math.sin((k * Math.PI) / 2);
  const src = pick("GN-E", 1, "blades (shut)");
  const w = lerp(0.07, 0.46, s);
  const parts: Part[] = [
    { ...(src.parts[0] as Part), shape: all(...[-0.38, 0, 0.38].map((y) => bx(1.095 + w / 2 - 0.03 * s, y, w, 0.085, 0.01))) },
    { ...(src.parts[1] as Part), shape: bx(lerp(1.08, 1.4, s), 0, 0.075, 1.02, 0.03) },
  ];
  return { ...src, z: lerp(0.35, 0.08, s), parts };
}
/** AT-B: one back door, `q` 0 shut across the back … 1 swung open. `k` −1 upper, +1 lower. */
const doorAngle = (k: number, q: number): number => k * lerp(Math.PI / 2, -0.22, q);
const doorAt = (k: number, q: number): Group => ({
  ...pick("AT-B", 1, "back doors (open)"), name: "door", box: k < 0 ? [T - 1, -1.55, T + 0.15, -0.1] : [T - 1, 0.1, T + 0.15, 1.55],
  parts: [{ shape: at(T, k * 1.08, doorAngle(k, q), bx(-0.42, 0, 0.88, 0.1, 0.01)), blur: 0.012, amount: 0.7, col: "#323a45", mat: "paint", rust: 0.3 }],
});
const turnedDish = (a: number): Group => ({ ...pick("RD-A", 0, "dish"), engrave: all(...Array.from({ length: 10 }, (_, i) => { const b = a + (i / 10) * TAU; return strokes(0.016, [DX + Math.cos(b) * 0.1, DY + Math.sin(b) * 0.1, DX + Math.cos(b) * 0.56, DY + Math.sin(b) * 0.56]); })) });
const turnedFeed = (a: number): Group => {
  const g = pick("RD-A", 0, "feed");
  return { ...g, parts: [{ ...(g.parts[0] as Part), shape: all(...[-0.6, 1.5, 3.6].map((b) => line(0.022, [DX, DY], [DX + Math.cos(b + a) * 0.44, DY + Math.sin(b + a) * 0.44]))) }, g.parts[1] as Part] };
};
const clothRoll = (w: number, h: number): Group => ({
  name: "cloth roll", box: [-w / 2 - 0.06, -h / 2 - 0.06, w / 2 + 0.06, h / 2 + 0.06], seed: 53, z: 0.16, mud: 0.4,
  parts: [{ shape: bx(0, 0, w, h, 0.06), blur: 0.05, amount: 0.8, col: "#d9d6cb", mat: "cloth" }],
});
const boomAngle = (k: number): number => lerp(BOOM0, BOOM1, k);
const onBoom = (a: number, f: Shape): Shape => at(AX, AY, a, f);
const boomAt = (a: number): Group => {
  const g = pick("RD-B", 0, "boom");
  return { ...g, parts: [{ ...(g.parts[0] as Part), shape: onBoom(a, bx(0, 0, 2.05, 0.065, 0.01)) }, { ...(g.parts[1] as Part), shape: onBoom(a, bx(0, 0, 0.18, 0.15, 0.02)) }] };
};
const armShape = (i: number, k: number): Shape => {
  const [x, l] = ARMS[i] as readonly [number, number];
  const y0 = (i % 2 ? 0.075 : -0.075) + (i % 3) * 0.02;
  return at(x * lerp(0.55, 1, k), lerp(y0, 0, k), lerp(Math.PI / 2 - 0.03 * (i % 3), 0, k), bx(0, 0, 0.05, l, 0.015));
};
const armsAt = (a: number, list: readonly number[], k: number): Group => {
  const g = pick("RD-B", 0, "elements");
  return { ...g, parts: [{ ...(g.parts[0] as Part), shape: onBoom(a, all(...list.map((i) => armShape(i, k)))) }] };
};
const rollAt = (w: number): Group => {
  const g = pick("AT-A", 1, "tarp roll");
  const m = -1.35;
  const strap = w >= 0.3 ? 0.44 : w + 0.04;
  return { ...g, parts: [{ ...(g.parts[0] as Part), shape: bx(m, 0, w, 2.5, Math.min(0.1, w * 0.45)) }, { ...(g.parts[1] as Part), shape: all(...[-0.8, 0, 0.8].map((y) => bx(m, y, strap, 0.06, 0.02))) }] };
};
const lidPics = (L: typeof LID_A | typeof LID_B, seed: number): Record<string, Group> => Object.fromEntries(Array.from({ length: LID_N }, (_, i) => [`lid${i}`, lid(L.to[0], L.to[1], 0.88, 0.54, lerp(L.from[2], L.to[2], i / (LID_N - 1)), seed)]));

/** Every picture of a look, by key. `mark` is special: the ammo mark alone, taken off the tarp (bake.ts). */
export function picsOf(c: Code): Record<string, Group> {
  const o: Record<string, Group> = {};
  const n = (k: string, s: number, name: string, nth = 0): void => { o[k] = pick(c, s, name, nth); };
  if (c === "GN-E") {
    n("floor", 0, "pit floor"); n("tank", 0, "tank + cooling fins"); n("coils", 0, "coils"); n("yoke", 0, "iron yoke"); n("yokeW", 2, "iron yoke");
    n("panel", 0, "switch panel"); n("rim", 0, "pit rim"); n("leafUp", 0, "leaf (open)"); n("rails", 0, "end rails"); n("beacon", 0, "beacon"); n("beaconW", 2, "beacon");
    for (let i = 0; i <= BLADE_N; i++) o[`blades${i}`] = i === 0 ? pick(c, 0, "blades (open, seen end-on)") : i === BLADE_N ? pick(c, 1, "blades (shut)") : bladesAt(i / BLADE_N);
    for (let i = 0; i <= LEAF_N; i++) o[`leaf${i}`] = i === 0 ? pick(c, 0, "leaf (shut)") : i === LEAF_N ? pick(c, 1, "leaf (open)", 1) : leafAt((i / LEAF_N) * Math.PI);
  } else if (c === "AT-A") {
    n("wheels", 0, "wheels"); n("chassis", 0, "chassis + bumper"); n("bonnet", 0, "bonnet + wings"); n("bed", 0, "bed floor");
    CRATES_A.forEach(([x, y, a], i) => {
      o[`crate${i}`] = crate(x, y, 0.88, 0.54, a, false, 300 + i);
      if (OPENS_A.includes(i)) o[`open${i}`] = crate(x, y, 0.88, 0.54, a, true, 300 + i);
    });
    for (let i = 0; i < 3; i++) n(`cans${i}`, 2, "cans", i);
    Object.assign(o, lidPics(LID_A, 330));
    n("boards", 0, "side boards"); n("hoops", 2, "hoops"); n("cab", 0, "cab roof"); n("cabW", 2, "cab roof");
    const tarp = pick(c, 0, "tarp");
    o.tarp = { ...tarp, parts: [tarp.parts[0] as Part] };
    o.mark = tarp;
    o.roll0 = rollAt(0.1); o.roll1 = rollAt(0.2); o.roll2 = pick(c, 1, "tarp roll"); o.roll3 = rollAt(0.36); o.roll4 = rollAt(0.42);
  } else if (c === "AT-B") {
    n("wheels", 0, "wheels"); n("step", 0, "tail step + ram bar"); n("hull", 0, "hull"); n("roof", 0, "roof plate"); n("bar", 0, "hatch, rails, light bar"); n("barW", 2, "hatch, rails, light bar");
    CRATES_B.forEach(([x, y, a], i) => {
      o[`crate${i}`] = crate(x, y, 0.88, 0.54, a, false, 400 + i);
      o[`open${i}`] = crate(x, y, 0.88, 0.54, a, true, 400 + i);
    });
    Object.assign(o, lidPics(LID_B, 410));
    n("cans0", 2, "cans");
    for (let i = 0; i <= DOOR_N; i++) { o[`doorU${i}`] = doorAt(-1, i / DOOR_N); o[`doorL${i}`] = doorAt(1, i / DOOR_N); }
  } else if (c === "RD-A") {
    n("cloth", 2, "drop-zone panel (laid out)"); n("cable", 0, "cable"); n("stool", 0, "stool"); n("bundle", 0, "drop-zone panel (rolled)"); n("table", 0, "table"); n("map", 0, "map"); n("set", 0, "radio set");
    n("lantern", 0, "lantern + headset"); n("lanternW", 1, "lantern + headset"); n("tripod", 0, "dish tripod");
    o.rollV = clothRoll(0.15, 0.46); o.rollH = clothRoll(0.46, 0.15);
    for (let i = 0; i < DISH_N; i++) o[`dish${i}`] = turnedDish(((i / DISH_N) * TAU) / 10);
    for (let i = 0; i < FEED_N; i++) o[`feed${i}`] = i === 0 ? pick(c, 0, "feed") : turnedFeed(((i / FEED_N) * TAU) / 3);
  } else {
    n("ropes", 0, "guy ropes + coax"); n("tray", 0, "case tray"); n("set", 0, "radio + battery"); n("setW", 2, "radio + battery"); n("lid", 0, "lid (open)"); n("tripod", 0, "tripod + sandbag");
    const m = pick(c, 2, "marker lamps");
    MARKS.forEach(([x, y], i) => { o[`mark${i}`] = { ...m, box: [x - 0.2, y - 0.2, x + 0.2, y + 0.2], parts: [{ ...(m.parts[0] as Part), shape: el(x, y, 0.13) }, { ...(m.parts[1] as Part), shape: el(x, y, 0.085) }] }; });
    for (let i = 0; i <= BOOM_N; i++) {
      o[`boom${i}`] = i === 0 ? pick(c, 0, "boom") : i === BOOM_N ? pick(c, 1, "boom") : boomAt(boomAngle(i / BOOM_N));
      o[`fold${i}`] = i === 0 ? pick(c, 0, "elements") : armsAt(boomAngle(i / BOOM_N), [0, 1, 2, 3, 4, 5], 0);
    }
    o.spread = pick(c, 1, "elements");
    for (let i = 0; i < 6; i++) for (let k = 0; k <= ARM_N; k++) o[`arm${i}_${k}`] = armsAt(BOOM1, [i], k / ARM_N);
  }
  return o;
}

/* ------------------------------------------------------------------ one moment: which pictures, where */

export interface Op {
  el: string;
  pic: string;
  x?: number;
  y?: number;
  /** Turn (rad) about (px, py): only the few degrees left between two lit pictures. */
  rot?: number;
  px?: number;
  py?: number;
  /** Scale about (px, py). */
  sx?: number;
  sy?: number;
  alpha?: number;
  /** Only inside this box (m). */
  clip?: readonly [number, number, number, number];
  /** A part that gets shorter: its whole shadow is squeezed from this x-range (m) to that one, so both its ends stay soft. */
  shadeFit?: readonly [number, number, number, number];
  /** Carried this high (m): its shadow moves away from it. */
  lift?: number;
  noShadow?: boolean;
}
const near = (k: number, n: number): number => Math.min(n, Math.max(0, Math.round(k * n)));
/** The parts of `c` at this moment, bottom to top. `white`: 0 amber … 1 done. */
export function opsOf(c: Code, u: number, P: Parts, white: number): Op[] {
  const o: Op[] = [];
  const p = (elm: string, pic = elm, x: Partial<Op> = {}): void => { o.push({ el: elm, pic, ...x }); };
  const glass = (elm: string, k: number): void => { // the lamps' own glass changes from the amber picture to the done one
    if (k < 1) p(elm);
    if (k > 0) p(elm, elm + "W", k < 1 ? { alpha: k, noShadow: true } : {});
  };
  if (c === "GN-E") {
    p("floor"); p("tank"); p("coils"); glass("yoke", white); p("panel"); p("blades", `blades${near(P.blades, BLADE_N)}`); p("rim"); p("leafUp"); p("leafLow", `leaf${near(P.leaf, LEAF_N)}`); p("rails"); glass("beacon", white);
  } else if (c === "AT-A") {
    p("wheels"); p("chassis"); p("bonnet"); p("bed");
    const open = [-4, -2, P.tail + 0.1, 2] as const;
    const seen = (x: number): boolean => u > 0 && x < P.tail + 0.1;
    CRATES_A.forEach(([x], i) => {
      if (!seen(x - 0.5)) return;
      const k = OPENS_A.includes(i) ? (P.lids[OPENS_A.indexOf(i)] as number) : 0;
      if (k < 1) p("crates", `crate${i}`, { clip: open });
      if (k > 0) p("crates", `open${i}`, { clip: open, ...(k < 1 ? { alpha: k, noShadow: true } : {}) });
    });
    if (seen(-2.1)) p("cans", "cans0", { clip: open });
    if (seen(-0.24)) { p("cans", "cans1", { clip: open }); p("cans", "cans2", { clip: open }); }
    if (P.lid > 0) p("lid", `lid${near(P.lid, LID_N - 1)}`, { x: (LID_A.from[0] - LID_A.to[0]) * (1 - P.lid), y: (LID_A.from[1] - LID_A.to[1]) * (1 - P.lid), alpha: c01(P.lid * 6), lift: 0.6 * Math.sin(P.lid * Math.PI) });
    p("boards");
    if (seen(-3.1)) p("hoops", "hoops", { clip: [-4, -2, P.tail, 2] });
    if (u < 1) {
      const last = c01((u - 0.94) / 0.06); // the front lashings come off last
      const front = last > 0 ? lerp(0.85, 0.42, last) : 2;
      const cloth = u > 0 ? ([P.tail, -2, front, 2] as const) : undefined;
      p("tarp", "tarp", cloth ? { clip: cloth, shadeFit: [-3.28, 0.8, P.tail, Math.min(0.8, front)] } : {});
      p("mark", "mark", { x: P.mark + 1.27, ...(cloth ? { clip: cloth } : {}), noShadow: true });
    }
    if (u > 0) p("roll", `roll${near(P.roll, 4)}`, { x: P.tail + 1.35 });
    glass("cab", white);
  } else if (c === "AT-B") {
    p("wheels");
    const moving: Op[] = [];
    CRATES_B.forEach(([, y], i) => {
      const k = P.out[i] as number;
      if (k <= 0) return;
      const at2 = i < 2 ? ((TWO_B[i] as number) - y) * (1 - P.shift) : 0;
      const op: Op = { el: k < 1 ? "carried" : "crates", pic: `crate${i}`, x: 1.02 * (1 - k), y: at2, lift: 0.7 * (1 - c01((k - 0.6) / 0.4)) };
      if (k < 1) { moving.push(op); return; }
      const l = P.lids[i] as number;
      if (l < 1) o.push(op);
      if (l > 0) o.push({ ...op, pic: `open${i}`, ...(l < 1 ? { alpha: l, noShadow: true } : {}) });
    });
    if (P.lid > 0) p("lid", `lid${near(P.lid, LID_N - 1)}`, { x: (LID_B.from[0] - LID_B.to[0]) * (1 - P.lid), y: (LID_B.from[1] - LID_B.to[1]) * (1 - P.lid), alpha: c01(P.lid * 6), lift: 0.5 * Math.sin(P.lid * Math.PI) });
    if (P.cans >= 1) p("cans", "cans0");
    else if (P.cans > 0) moving.push({ el: "carried", pic: "cans0", x: 1.9 * (1 - P.cans), y: -0.32 * Math.min(1, 3 * (1 - P.cans)), lift: 0.7 * (1 - c01((P.cans - 0.7) / 0.3)) });
    p("step");
    o.push(...moving);
    p("hull");
    if (P.doors > 0) for (const [k, n] of [[-1, "doorU"], [1, "doorL"]] as const) {
      const i = near(P.doors, DOOR_N);
      p("doors", `${n}${i}`, { rot: doorAngle(k, P.doors) - doorAngle(k, i / DOOR_N), px: T, py: k * 1.08, alpha: c01(P.doors * 12) });
    }
    p("roof"); glass("bar", white);
  } else if (c === "RD-A") {
    const b = P.bar;
    if (b > 0) {
      const w = lerp(0.46, 1.05, b);
      const h = lerp(0.1, 0.23, c01(b / 0.25));
      const roll = b < 1 ? c01(b / 0.25) * c01((1 - b) / 0.05) : 0;
      if (b < 1) {
        p("cloth", "cloth", { clip: [-w, 1.02 - h, w, 1.02 + h] });
        for (const k of [-1, 1]) if (roll > 0) p("cloth", "rollV", { x: k * w, y: 1.02, sx: lerp(1, 0.4, b), alpha: roll });
      }
      const low = 1.25 + 1.24 * P.stem;
      if (b >= 1) p("cloth", "cloth", P.stem < 1 ? { clip: [-1.2, 0.7, 1.2, low] } : {});
      if (P.stem < 1) p("cloth", "rollH", { y: low, sy: lerp(1, 0.4, P.stem), alpha: c01(b / 0.4) * c01((1 - P.stem) / 0.04) });
    }
    p("cable"); p("stool", "stool", { y: -0.08 * P.ready });
    if (b < 0.25) p("bundle", "bundle", { x: -0.3 * P.ready, y: 0.36 * P.ready, rot: 0.12 * P.ready, px: 0.3, py: 0.66, alpha: 1 - c01(b / 0.25) });
    p("table"); p("map"); p("set");
    glass("lantern", c01(u / 0.02));
    p("tripod");
    const a = P.dish * TAU;
    const turn = (pic: string, n: number, period: number): void => {
      const q = (a % period) / (period / n);
      const i = Math.round(q) % n;
      p(pic, `${pic}${i}`, { rot: ((q - Math.round(q)) * period) / n, px: DX, py: DY });
    };
    turn("dish", DISH_N, TAU / 10);
    turn("feed", FEED_N, TAU / 3);
  } else {
    p("ropes");
    const moving: Op[] = [];
    MARKS.forEach(([x, y], i) => {
      const k = P.lamps[i] as number;
      if (k >= 1) p("lamps", `mark${i}`);
      else if (k > 0) moving.push({ el: "carried", pic: `mark${i}`, x: (-0.5 - x) * (1 - k), y: (0.27 - y) * (1 - k), alpha: c01(k * 8), lift: 0.5 * Math.sin(k * Math.PI) });
    });
    p("tray"); glass("set", c01((P.lamps[2] as number) * 4)); p("lid"); p("tripod");
    o.push(...moving);
    const i = near(P.swing, BOOM_N);
    const left = { rot: boomAngle(P.swing) - boomAngle(i / BOOM_N), px: AX, py: AY };
    p("boom", `boom${i}`, left);
    if (P.arms.every((k) => k >= 1)) p("arms", "spread");
    else if (P.swing < 1) p("arms", `fold${i}`, left);
    else P.arms.forEach((k, j) => p("arms", `arm${j}_${near(k, ARM_N)}`));
  }
  return o;
}

/* ------------------------------------------------------------------ drawing */

/** A lit picture and its shadow, each with its place in metres (x, y, w, h). */
export interface Pic { img: CanvasImageSource; at: readonly [number, number, number, number]; shade: CanvasImageSource | null; shadeAt: readonly [number, number, number, number] }
export type Lib = Readonly<Record<string, Pic>>;
/** `inspect`: one part in cyan, the rest grey. */
export type Mode = { kind: "show" } | { kind: "inspect"; el: string } | { kind: "only"; el: string } | { kind: "flat" };
const flat = new WeakMap<object, Map<string, HTMLCanvasElement>>();
/** The part's own shape in one colour, with a little of its light left. */
function recolour(p: Pic, col: string, keep: number): HTMLCanvasElement {
  const m = flat.get(p) ?? new Map<string, HTMLCanvasElement>();
  flat.set(p, m);
  let c = m.get(col);
  if (!c) {
    const i = p.img as HTMLImageElement | HTMLCanvasElement;
    c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(i.width / 2));
    c.height = Math.max(1, Math.round(i.height / 2));
    const g = c.getContext("2d") as G;
    g.filter = "grayscale(1) brightness(1.5)";
    g.drawImage(i, 0, 0, c.width, c.height);
    g.filter = "none";
    g.globalCompositeOperation = "source-atop";
    g.globalAlpha = 1 - keep;
    g.fillStyle = col;
    g.fillRect(0, 0, c.width, c.height);
    m.set(col, c);
  }
  return c;
}
/** Draws the parts. `over`: only the parts above people (true), only those below (false), or all (undefined). */
export function drawParts(g: G, c: Code, lib: Lib, ops: readonly Op[], mode: Mode = { kind: "show" }, over?: boolean): void {
  const high = OVER_PEOPLE[c] ?? [];
  for (const o of ops) {
    if (over !== undefined && high.includes(o.el) !== over) continue;
    if (mode.kind === "only" && o.el !== mode.el) continue;
    const p = lib[o.pic];
    if (!p) throw new Error(`${c} ${o.pic}`);
    g.save();
    const cut = (b?: readonly [number, number, number, number]): void => {
      if (!b) return;
      g.beginPath();
      g.rect(b[0], b[1], b[2] - b[0], b[3] - b[1]);
      g.clip();
    };
    g.globalAlpha *= o.alpha ?? 1;
    const place = (dx: number, dy: number): void => {
      g.translate((o.x ?? 0) + dx, (o.y ?? 0) + dy);
      if (o.rot || o.sx || o.sy) {
        g.translate(o.px ?? 0, o.py ?? 0);
        g.rotate(o.rot ?? 0);
        g.scale(o.sx ?? 1, o.sy ?? 1);
        g.translate(-(o.px ?? 0), -(o.py ?? 0));
      }
    };
    if (mode.kind === "show" && p.shade && !o.noShadow) {
      g.save();
      if (o.shadeFit) {
        const [a0, a1, b0, b1] = o.shadeFit;
        const k = Math.max(0.02, (b1 - b0) / (a1 - a0));
        g.translate(b1 - a1 * k, 0);
        g.scale(k, 1);
      } else cut(o.clip);
      const L = (o.lift ?? 0) * 0.36;
      place(LIGHT_DIR.x * L, LIGHT_DIR.y * L);
      g.drawImage(p.shade, ...p.shadeAt);
      g.restore();
    }
    cut(o.clip);
    place(0, 0);
    if (mode.kind === "inspect") g.drawImage(o.el === mode.el ? recolour(p, "#19e3f2", 0.12) : recolour(p, "#4a5056", 0.45), ...p.at);
    else g.drawImage(p.img, ...p.at);
    g.restore();
  }
}

export interface Lights { beacon: number; work: number; white: number }
const withA = (g: G, a: number, f: () => void): void => {
  if (a <= 0.004) return;
  g.save();
  g.globalAlpha *= Math.min(1, a);
  f();
  g.restore();
};
/** Light on the ground, under the prop and under people. Additive. */
export function drawPool(g: G, c: Code, u: number, L: Lights): void {
  const k = lookOf(c);
  const grown = c === "GN-E" || c === "AT-B" ? c01(u / HELD_U[c]) : c01(0.4 + (0.6 * u) / HELD_U[c]);
  withA(g, L.beacon * (1 - L.work * grown), () => k.pool?.(g, 0));
  withA(g, L.work * grown, () => k.pool?.(g, 1));
  withA(g, L.white, () => k.pool?.(g, 2));
}
/** Lamps and bloom. Additive: draw on an empty canvas, then add it. `over`: only the lamps above people, or only those below. */
export function drawGlow(g: G, c: Code, u: number, P: Parts, L: Lights, over?: boolean): void {
  if (c === "RD-B" && over !== false) withA(g, L.work * P.swing, () => lamp(g, AX, AY, 0.065, AMBER, 1));
  if (over === true) return;
  const k = lookOf(c);
  if (c === "GN-E") {
    withA(g, L.beacon, () => lamp(g, -1.96, -0.78, 0.08, AMBER, 1));
    COIL.forEach((x, i) => withA(g, L.work * (P.coils[i] as number), () => coilLight(g, x, AMBER, 1)));
  } else if (c === "AT-A") {
    for (const s of [-1, 1]) {
      withA(g, L.beacon, () => lamp(g, 0.98, s * 0.86, lerp(0.075, 0.085, L.work), AMBER, 1));
      withA(g, L.work, () => lamp(g, -3.32, s * 0.95, 0.06, AMBER, 1));
    }
    withA(g, L.work * c01(u / HELD_U[c]), () => halo(g, -2.3, 0, 1.5, AMBER, 0.3));
  } else if (c === "AT-B") {
    withA(g, L.beacon, () => panel(g, 1.7, -0.52, 0.13, 0.38, AMBER, 1, 5));
    withA(g, L.work, () => panel(g, 1.7, 0.52, 0.13, 0.38, AMBER, 1, 5));
    withA(g, L.work * P.doors, () => halo(g, -2.4, 0, 1.1, AMBER, 0.35));
  } else if (c === "RD-A") {
    withA(g, L.beacon, () => lamp(g, DX, DY, lerp(0.055, 0.075, L.work), AMBER, 1));
    withA(g, L.work * 0.22, () => panel(g, -0.22, -0.24, 0.28, 0.13, AMBER, 0.95, 1));
    if (P.signal > 0) withA(g, L.work, () => panel(g, -0.36 + 0.14 * P.signal, -0.24, 0.28 * P.signal, 0.13, AMBER, 0.95, 4));
    withA(g, L.work, () => lamp(g, 0.31, -0.36, 0.07, AMBER, 1));
  } else {
    withA(g, L.beacon, () => lamp(g, -0.5, 0, lerp(0.055, 0.07, L.work), AMBER, 1));
    withA(g, L.work, () => panel(g, -0.97, 0.01, 0.3, 0.15, AMBER, 0.95, 4));
    MARKS.forEach(([x, y], i) => withA(g, L.work * c01((P.lamps[i] as number) * 8 - 7), () => lamp(g, x, y, 0.1, AMBER, 1)));
  }
  withA(g, L.white, () => k.glow(g, 2));
}

/* ------------------------------------------------------------------ the shared ring and the marker */

/** `drawHoldArea` with its in-between looks: `on` 0–1 someone is in it, `flash` 0–1 the white flash, `next` the waiting dash's blink. */
export function drawRing(g: G, seconds: number, r: { u: number; a: number; on: number; flash: number; next: number }): void {
  if (r.a <= 0) return;
  const R = HOLD_R;
  g.save();
  g.globalAlpha *= r.a;
  if (r.on > 0) {
    const q = g.createRadialGradient(0, 0, R * 0.55, 0, 0, R);
    const col = r.flash > 0 ? LAMPW : AMBER;
    q.addColorStop(0, `rgba(${col},0)`);
    q.addColorStop(1, `rgba(${col},${0.13 * r.on})`);
    g.fillStyle = q;
    g.beginPath();
    g.arc(0, 0, R, 0, TAU);
    g.fill();
  }
  const gap = 0.16 / R;
  const lit = r.u * seconds;
  for (let i = 0; i < seconds; i++) {
    const a0 = -Math.PI / 2 + (i / seconds) * TAU + gap / 2;
    const span = TAU / seconds - gap;
    const arc = (rad: number, w: number, col: string, a: number, k = 1): void => {
      g.strokeStyle = `rgba(${col},${a})`;
      g.lineWidth = w;
      g.beginPath();
      g.arc(0, 0, rad, a0, a0 + span * k);
      g.stroke();
    };
    if (r.flash > 0) {
      arc(R - 0.07, 0.14, WHITE, 1);
      arc(R - 0.26, 0.3, LAMPW, 0.24);
      continue;
    }
    arc(R - 0.04, 0.07, AMBER, lerp(0.42, 0.3, r.on));
    const k = c01(lit - i);
    if (k > 0) {
      arc(R - 0.07, 0.14, AMBER, lerp(0.6, 0.95, r.on), k);
      arc(R - 0.26, 0.26, AMBER, 0.16 * r.on, k);
    }
    if (r.next > 0 && i === Math.floor(lit)) arc(R - 0.07, 0.14, AMBER, 0.95 * r.next);
  }
  g.restore();
}
/** The marker's size on the map (m), as the game's event pins. */
export const PIN = { disc: 0.35, up: 0.84, arc: 0.44, arcW: 0.09 } as const;
const icon = (g: G, c: Code, col: string): void => {
  g.fillStyle = g.strokeStyle = col;
  g.lineWidth = 0.045;
  g.lineCap = "round";
  g.beginPath();
  if (c === "GN-E") { // a street lamp, the mark on the vault's leaf
    g.moveTo(-0.09, 0.2); g.lineTo(-0.09, -0.12); g.quadraticCurveTo(-0.09, -0.19, -0.02, -0.19); g.lineTo(0.06, -0.19); g.stroke();
    g.fillRect(0.01, -0.19, 0.16, 0.07);
    g.lineWidth = 0.03;
    g.beginPath(); g.moveTo(0.05, -0.06); g.lineTo(0.0, 0.08); g.moveTo(0.09, -0.06); g.lineTo(0.09, 0.09); g.moveTo(0.13, -0.06); g.lineTo(0.18, 0.08); g.stroke();
  } else if (c[0] === "A") { // the three rounds painted on both trucks
    for (const x of [-0.13, 0, 0.13]) { g.beginPath(); g.moveTo(x - 0.045, -0.05); g.quadraticCurveTo(x - 0.04, -0.15, x, -0.2); g.quadraticCurveTo(x + 0.04, -0.15, x + 0.045, -0.05); g.closePath(); g.fill(); g.fillRect(x - 0.045, -0.02, 0.09, 0.2); }
  } else { // an aerial calling
    g.moveTo(0, 0.2); g.lineTo(0, -0.06); g.stroke();
    g.beginPath(); g.arc(0, -0.09, 0.04, 0, TAU); g.fill();
    for (const r of [0.11, 0.19]) for (const s of [0, Math.PI]) { g.beginPath(); g.arc(0, -0.09, r, s - 0.65, s + 0.65); g.stroke(); }
  }
};
/** The marker with its tip at (0, 0); `edge`: at the screen's edge instead, a disc with an arrow at this angle. */
export function drawPin(g: G, c: Code, r: { a: number; arc: number; white: number; pulse: number; dim: number }, edge?: number): void {
  if (r.a <= 0) return;
  const col = r.white > 0.5 ? "#fff0d6" : "#ffb648";
  g.save();
  g.globalAlpha *= r.a;
  if (r.pulse >= 0 && edge === undefined) {
    g.save();
    g.globalAlpha *= 0.6 * (1 - r.pulse);
    g.strokeStyle = col;
    g.lineWidth = 0.05;
    g.beginPath();
    g.arc(0, 0, 0.25 + 0.55 * r.pulse, 0, TAU);
    g.stroke();
    g.restore();
  }
  g.fillStyle = col;
  if (edge === undefined) {
    const top = r.arc >= 0 ? PIN.arc + PIN.arcW / 2 : 0.22; // with an arc the tip hangs under its band, not behind it
    const half = (0.19 * (PIN.up - top)) / (PIN.up - 0.22);
    g.beginPath(); g.moveTo(0, 0); g.lineTo(-half, -PIN.up + top); g.lineTo(half, -PIN.up + top); g.closePath(); g.fill();
    g.translate(0, -PIN.up);
  } else {
    g.save(); g.rotate(edge);
    g.beginPath(); g.moveTo(0.78, 0); g.lineTo(0.56, -0.17); g.lineTo(0.56, 0.17); g.closePath(); g.fill();
    g.restore();
  }
  if (r.arc >= 0) { // the ring's progress again, on a dark band so it reads over anything
    g.strokeStyle = "rgba(12,14,16,0.85)"; g.lineWidth = PIN.arcW + 0.05;
    g.beginPath(); g.arc(0, 0, PIN.arc, 0, TAU); g.stroke();
    g.strokeStyle = col; g.lineWidth = PIN.arcW; g.lineCap = "butt";
    g.globalAlpha *= lerp(0.5, 1, r.dim);
    g.beginPath(); g.arc(0, 0, PIN.arc, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(0.002, r.arc)); g.stroke();
    g.globalAlpha /= lerp(0.5, 1, r.dim);
  }
  g.beginPath(); g.arc(0, 0, PIN.disc, 0, TAU); g.fill();
  g.fillStyle = "#14181c";
  g.beginPath(); g.arc(0, 0, PIN.disc - 0.055, 0, TAU); g.fill();
  icon(g, c, col);
  g.restore();
}
