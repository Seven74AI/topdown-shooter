/**
 * Story 14.5: the side objectives cut into their parts, drawable at ANY progress (ported from `docs/art/14-5/src/models.ts`). Each
 * part is lit once on its own (`picturesOf`; a part that turns has its own lit pictures every few degrees, so the light never
 * turns with it) and `opsOf` puts them together again for one moment: which pictures, where, bottom to top.
 */
import { c01, lerp, type ObjectiveCode, type ObjectiveParts } from "../objectivePlan";
import { DRAW, DX, DY, LEAF, MARKS, VH, crate, lid } from "./objectiveDraw";
import { all, at, bx, el, line, strokes, type Group, type Part, type Shape } from "./objectiveKit";

const TAU = Math.PI * 2;
const pick = (c: ObjectiveCode, s: number, name: string, nth = 0): Group => {
  const g = DRAW[c](s).filter((x) => x.name === name)[nth];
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

/** Every picture of a look, by key. `mark` is special: the ammo mark alone, taken off the tarp (`objectiveBake.ts`). */
export function picturesOf(c: ObjectiveCode): Record<string, Group> {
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

/** One picture of the moment. Reused every frame (`OpList`). */
export interface Op {
  /** The part it belongs to (the plan's layer table), and its picture. */
  el: string;
  pic: string;
  x: number;
  y: number;
  /** Turn (rad) about (px, py): only the few degrees left between two lit pictures; scale about the same point. */
  rot: number;
  px: number;
  py: number;
  sx: number;
  sy: number;
  alpha: number;
  /** Only between these x (and, `clipY`, these y), in metres. */
  clip: boolean;
  cx0: number;
  cx1: number;
  clipY: boolean;
  cy0: number;
  cy1: number;
  /** A part that gets shorter: its whole shadow is squeezed from `fa0…fa1` to `fb0…fb1` (m), so both its ends stay soft. */
  fit: boolean;
  fa0: number;
  fa1: number;
  fb0: number;
  fb1: number;
  /** Carried this high (m): its shadow moves away from it. */
  lift: number;
  shadow: boolean;
}
const newOp = (): Op => ({ el: "", pic: "", x: 0, y: 0, rot: 0, px: 0, py: 0, sx: 1, sy: 1, alpha: 1, clip: false, cx0: 0, cx1: 0, clipY: false, cy0: 0, cy1: 0, fit: false, fa0: 0, fa1: 1, fb0: 0, fb1: 1, lift: 0, shadow: true });
/** The most pictures one moment of any look needs (checked by the tests). */
export const MAX_OPS = 32;
/** A moment's pictures, bottom to top; its records are made once. */
export class OpList {
  n = 0;
  readonly ops: readonly Op[] = Array.from({ length: MAX_OPS }, newOp);

  add(elm: string, pic: string): Op {
    const o = this.ops[Math.min(this.n, MAX_OPS - 1)] as Op;
    if (this.n < MAX_OPS) this.n++;
    o.el = elm;
    o.pic = pic;
    o.x = o.y = o.rot = o.px = o.py = o.lift = 0;
    o.sx = o.sy = o.alpha = 1;
    o.clip = o.clipY = o.fit = false;
    o.shadow = true;
    return o;
  }
}
const clipX = (o: Op, x0: number, x1: number): Op => {
  o.clip = true;
  o.cx0 = x0;
  o.cx1 = x1;
  return o;
};
const clipBox = (o: Op, x0: number, y0: number, x1: number, y1: number): void => {
  clipX(o, x0, x1).clipY = true;
  o.cy0 = y0;
  o.cy1 = y1;
};
/** Fades in over the picture it replaces, which keeps its shadow. */
const over = (o: Op, k: number): void => {
  o.alpha = k;
  o.shadow = k >= 1;
};
const names = (k: string, n: number): readonly string[] => Array.from({ length: n }, (_, i) => `${k}${i}`);
const P_BLADES = names("blades", BLADE_N + 1);
const P_LEAF = names("leaf", LEAF_N + 1);
const P_CRATE = names("crate", 8);
const P_OPEN = names("open", 8);
const P_LID = names("lid", LID_N);
const P_ROLL = names("roll", 5);
const P_DOOR_U = names("doorU", DOOR_N + 1);
const P_DOOR_L = names("doorL", DOOR_N + 1);
const P_DISH = names("dish", DISH_N);
const P_FEED = names("feed", FEED_N);
const P_MARK = names("mark", 4);
const P_BOOM = names("boom", BOOM_N + 1);
const P_FOLD = names("fold", BOOM_N + 1);
const P_ARM = ARMS.map((_, i) => names(`arm${i}_`, ARM_N + 1));
/** AT-A: which lid (of `ObjectiveParts.lids`) each crate has, −1: it stays shut. */
const LID_OF_A = CRATES_A.map((_, i) => OPENS_A.indexOf(i));

const near = (k: number, n: number): number => Math.min(n, Math.max(0, Math.round(k * n)));
/** The lamps' own glass changes from the amber picture to the done one. */
function glass(l: OpList, elm: string, white: string, k: number): void {
  if (k < 1) l.add(elm, elm);
  if (k > 0) over(l.add(elm, white), k);
}
function lidOp(l: OpList, L: typeof LID_A | typeof LID_B, k: number, high: number): void {
  if (k <= 0) return;
  const o = l.add("lid", P_LID[near(k, LID_N - 1)] as string);
  o.x = (L.from[0] - L.to[0]) * (1 - k);
  o.y = (L.from[1] - L.to[1]) * (1 - k);
  o.alpha = c01(k * 6);
  o.lift = high * Math.sin(k * Math.PI);
}
function crateB(l: OpList, P: ObjectiveParts, i: number, moving: boolean): void {
  const k = P.out[i] as number;
  if (k <= 0 || k < 1 !== moving) return;
  const y = i < 2 ? ((TWO_B[i] as number) - (CRATES_B[i] as readonly number[])[1]!) * (1 - P.shift) : 0;
  const open = moving ? 0 : (P.lids[i] as number);
  for (let q = 0; q < 2; q++) {
    if (q === 0 ? open >= 1 : open <= 0) continue;
    const o = l.add(moving ? "carried" : "crates", (q === 0 ? P_CRATE : P_OPEN)[i] as string);
    o.x = 1.02 * (1 - k);
    o.y = y;
    o.lift = 0.7 * (1 - c01((k - 0.6) / 0.4));
    if (q === 1) over(o, open);
  }
}
function doorB(l: OpList, k: number, pics: readonly string[], q: number): void {
  const i = near(q, DOOR_N);
  const o = l.add("doors", pics[i] as string);
  o.rot = doorAngle(k, q) - doorAngle(k, i / DOOR_N);
  o.px = T;
  o.py = k * 1.08;
  o.alpha = c01(q * 12);
}
/** A turning part that repeats every `period`: the nearest of its `n` lit pictures, turned by the little that is left. */
function turnA(l: OpList, elm: string, pics: readonly string[], a: number, n: number, period: number): void {
  const q = (a % period) / (period / n);
  const o = l.add(elm, pics[Math.round(q) % n] as string);
  o.rot = ((q - Math.round(q)) * period) / n;
  o.px = DX;
  o.py = DY;
}
function onMast(o: Op, rot: number): void {
  o.rot = rot;
  o.px = AX;
  o.py = AY;
}

function opsGen(l: OpList, P: ObjectiveParts, white: number): void {
  l.add("floor", "floor");
  l.add("tank", "tank");
  l.add("coils", "coils");
  glass(l, "yoke", "yokeW", white);
  l.add("panel", "panel");
  l.add("blades", P_BLADES[near(P.blades, BLADE_N)] as string);
  l.add("rim", "rim");
  l.add("leafUp", "leafUp");
  l.add("leafLow", P_LEAF[near(P.leaf, LEAF_N)] as string);
  l.add("rails", "rails");
  glass(l, "beacon", "beaconW", white);
}
function opsArmy(l: OpList, u: number, P: ObjectiveParts, white: number): void {
  l.add("wheels", "wheels");
  l.add("chassis", "chassis");
  l.add("bonnet", "bonnet");
  l.add("bed", "bed");
  const edge = u > 0 ? P.tail + 0.1 : -99; // what the tarp has uncovered so far
  for (let i = 0; i < CRATES_A.length; i++) {
    if ((CRATES_A[i] as readonly number[])[0]! - 0.5 >= edge) continue;
    const q = LID_OF_A[i] as number;
    const k = q >= 0 ? (P.lids[q] as number) : 0;
    if (k < 1) clipX(l.add("crates", P_CRATE[i] as string), -4, edge);
    if (k > 0) over(clipX(l.add("crates", P_OPEN[i] as string), -4, edge), k);
  }
  if (-2.1 < edge) clipX(l.add("cans", "cans0"), -4, edge);
  if (-0.24 < edge) {
    clipX(l.add("cans", "cans1"), -4, edge);
    clipX(l.add("cans", "cans2"), -4, edge);
  }
  lidOp(l, LID_A, P.lid, 0.6);
  l.add("boards", "boards");
  if (-3.1 < edge) clipX(l.add("hoops", "hoops"), -4, P.tail);
  if (u < 1) {
    const last = c01((u - 0.94) / 0.06); // the front lashings come off last
    const front = last > 0 ? lerp(0.85, 0.42, last) : 2;
    const tarp = l.add("tarp", "tarp");
    if (u > 0) {
      clipX(tarp, P.tail, front);
      tarp.fit = true;
      tarp.fa0 = -3.28;
      tarp.fa1 = 0.8;
      tarp.fb0 = P.tail;
      tarp.fb1 = Math.min(0.8, front);
    }
    const mark = l.add("mark", "mark");
    mark.x = P.mark + 1.27;
    mark.shadow = false;
    if (u > 0) clipX(mark, P.tail, front);
  }
  if (u > 0) l.add("roll", P_ROLL[near(P.roll, 4)] as string).x = P.tail + 1.35;
  glass(l, "cab", "cabW", white);
}
function opsPolice(l: OpList, P: ObjectiveParts, white: number): void {
  l.add("wheels", "wheels");
  for (let i = 0; i < 3; i++) crateB(l, P, i, false);
  lidOp(l, LID_B, P.lid, 0.5);
  if (P.cans >= 1) l.add("cans", "cans0");
  l.add("step", "step");
  for (let i = 0; i < 3; i++) crateB(l, P, i, true);
  if (P.cans > 0 && P.cans < 1) {
    const o = l.add("carried", "cans0");
    o.x = 1.9 * (1 - P.cans);
    o.y = -0.32 * Math.min(1, 3 * (1 - P.cans));
    o.lift = 0.7 * (1 - c01((P.cans - 0.7) / 0.3));
  }
  l.add("hull", "hull");
  if (P.doors > 0) {
    doorB(l, -1, P_DOOR_U, P.doors);
    doorB(l, 1, P_DOOR_L, P.doors);
  }
  l.add("roof", "roof");
  glass(l, "bar", "barW", white);
}
function opsTable(l: OpList, u: number, P: ObjectiveParts): void {
  const b = P.bar;
  if (b > 0) {
    const w = lerp(0.46, 1.05, b);
    const h = lerp(0.1, 0.23, c01(b / 0.25));
    const roll = b < 1 ? c01(b / 0.25) * c01((1 - b) / 0.05) : 0;
    if (b < 1) {
      clipBox(l.add("cloth", "cloth"), -w, 1.02 - h, w, 1.02 + h);
      if (roll > 0) for (let k = -1; k <= 1; k += 2) {
        const o = l.add("cloth", "rollV");
        o.x = k * w;
        o.y = 1.02;
        o.sx = lerp(1, 0.4, b);
        o.alpha = roll;
      }
    }
    const low = 1.25 + 1.24 * P.stem;
    if (b >= 1) {
      const o = l.add("cloth", "cloth");
      if (P.stem < 1) clipBox(o, -1.2, 0.7, 1.2, low);
    }
    if (P.stem < 1) {
      const o = l.add("cloth", "rollH");
      o.y = low;
      o.sy = lerp(1, 0.4, P.stem);
      o.alpha = c01(b / 0.4) * c01((1 - P.stem) / 0.04);
    }
  }
  l.add("cable", "cable");
  l.add("stool", "stool").y = -0.08 * P.ready;
  if (b < 0.25) {
    const o = l.add("bundle", "bundle");
    o.x = -0.3 * P.ready;
    o.y = 0.36 * P.ready;
    o.rot = 0.12 * P.ready;
    o.px = 0.3;
    o.py = 0.66;
    o.alpha = 1 - c01(b / 0.25);
  }
  l.add("table", "table");
  l.add("map", "map");
  l.add("set", "set");
  glass(l, "lantern", "lanternW", c01(u / 0.02));
  l.add("tripod", "tripod");
  turnA(l, "dish", P_DISH, P.dish * TAU, DISH_N, TAU / 10);
  turnA(l, "feed", P_FEED, P.dish * TAU, FEED_N, TAU / 3);
}
function opsCase(l: OpList, P: ObjectiveParts): void {
  l.add("ropes", "ropes");
  for (let i = 0; i < 4; i++) if ((P.lamps[i] as number) >= 1) l.add("lamps", P_MARK[i] as string);
  l.add("tray", "tray");
  glass(l, "set", "setW", c01((P.lamps[2] as number) * 4));
  l.add("lid", "lid");
  l.add("tripod", "tripod");
  for (let i = 0; i < 4; i++) {
    const k = P.lamps[i] as number;
    if (k <= 0 || k >= 1) continue;
    const [x, y] = MARKS[i] as readonly [number, number];
    const o = l.add("carried", P_MARK[i] as string);
    o.x = (-0.5 - x) * (1 - k);
    o.y = (0.27 - y) * (1 - k);
    o.alpha = c01(k * 8);
    o.lift = 0.5 * Math.sin(k * Math.PI);
  }
  const i = near(P.swing, BOOM_N);
  const left = boomAngle(P.swing) - boomAngle(i / BOOM_N);
  onMast(l.add("boom", P_BOOM[i] as string), left);
  if ((P.arms[5] as number) >= 1) l.add("arms", "spread");
  else if (P.swing < 1) onMast(l.add("arms", P_FOLD[i] as string), left);
  else for (let j = 0; j < 6; j++) l.add("arms", (P_ARM[j] as readonly string[])[near(P.arms[j] as number, ARM_N)] as string);
}
/** The parts of `c` at this moment, bottom to top, into `l`. `white`: the lamps' glass, 0 amber … 1 done. */
export function opsOf(l: OpList, c: ObjectiveCode, u: number, P: ObjectiveParts, white: number): OpList {
  l.n = 0;
  if (c === "GN-E") opsGen(l, P, white);
  else if (c === "AT-A") opsArmy(l, u, P, white);
  else if (c === "AT-B") opsPolice(l, P, white);
  else if (c === "RD-A") opsTable(l, u, P);
  else opsCase(l, P);
  return l;
}
/** Parts drawn above survivors and zombies: the radio case's aerial. */
export const overPeople = (c: ObjectiveCode, elm: string): boolean => c === "RD-B" && (elm === "boom" || elm === "arms");
