/**
 * Story 14.5: the five picked side objectives as the designer approved them (`docs/art/14-5`): Generator GN-E, Ammo trucks AT-A and
 * AT-B, Radios RD-A and RD-B, ported as they are from `docs/art/14-5/src/{generators,takes}.ts`. Each `groups(s)` gives the parts of
 * one state, bottom to top (`s`: 0 idle, 1 being held, 2 done); `objectiveParts.ts` cuts them into the pictures the game bakes.
 *
 * One idea for the group: "somebody left this job half finished". Idle the thing is parked, closed or folded; held, the crew's work
 * goes on; done, the amber is out and it works in the streetlights' warm white. Red is for danger: none here.
 */
import type { ObjectiveCode } from "../objectivePlan";
import { fbm, type G } from "./lootObjects";
import { all, at, bx, cable, el, lamp, line, outline, poly, ringS, row, strokes, type Group, type Part, type Shape } from "./objectiveKit";

const TAU = Math.PI * 2;
/** Tyre seen from above: tread blocks across it. */
const tyre = (name: string, seed: number, list: readonly (readonly [number, number, number, number])[], box: Group["box"], z = 0.5): Group => ({
  name, box, seed, z, mud: 0.9,
  parts: [{ shape: all(...list.map(([x, y, l, w]) => bx(x, y, l, w, 0.05))), blur: 0.03, amount: 0.6, col: "#1b1c1e", mat: "rubber" }],
  engrave: (g) => list.forEach(([x, y, l, w]) => { for (let u = -l / 2 + 0.05; u < l / 2; u += 0.085) strokes(0.02, [x + u, y - w / 2, x + u, y + w / 2])(g); }),
});
/** The ammo stencil: three rounds side by side, nose up on the screen, `h` tall. Real load marks, and readable without a word. */
export const rounds = (x: number, y: number, h: number, n = 3): Shape => row(n, (i) => {
  const w = h * 0.24;
  const cx = x + (i - (n - 1) / 2) * w * 1.42;
  return (g) => {
    g.beginPath();
    g.moveTo(cx - w * 0.42, y - h * 0.16);
    g.quadraticCurveTo(cx - w * 0.36, y - h * 0.4, cx, y - h * 0.5);
    g.quadraticCurveTo(cx + w * 0.36, y - h * 0.4, cx + w * 0.42, y - h * 0.16);
    g.closePath();
    g.fill();
    g.fillRect(cx - w * 0.5, y - h * 0.1, w, h * 0.46);
    g.fillRect(cx - w * 0.5, y + h * 0.41, w, h * 0.09);
  };
});

// ─────────────────────────────── ammo crates (both trucks) ───────────────────────────────
/** One wooden ammo box, long side along x (or turned): closed with battens, or open on its rows of brass. */
export function crate(x: number, y: number, l: number, w: number, a: number, open: boolean, seed: number): Group {
  const R = Math.hypot(l, w) / 2 + 0.05;
  const n = Math.floor((l - 0.16) / 0.105);
  const parts: Part[] = open
    ? [
        { shape: at(x, y, a, bx(0, 0, l, w, 0.015)), blur: 0.01, amount: 0.7, col: "#7a6a47", mat: "wood" },
        { shape: at(x, y, a, bx(0, 0, l - 0.09, w - 0.09, 0.01)), blur: 0.006, amount: -0.65, col: "#17150f", mat: "wood" },
        { shape: at(x, y, a, row(2, (j) => row(n, (i) => el((i - (n - 1) / 2) * 0.105, (j - 0.5) * (w - 0.1) * 0.46, 0.043)))), blur: 0.018, amount: 0.5, col: "#c79a45", mat: "brass" },
      ]
    : [
        { shape: at(x, y, a, bx(0, 0, l, w, 0.015)), blur: 0.01, amount: 0.7, col: "#6a6440", mat: "wood" },
        { shape: at(x, y, a, all(bx(-l * 0.33, 0, 0.09, w, 0.005), bx(l * 0.33, 0, 0.09, w, 0.005))), blur: 0.006, amount: 0.16, col: "#7d734b", mat: "wood" },
        { shape: at(x, y, a, all(bx(-l * 0.33, w * 0.5 - 0.02, 0.06, 0.04), bx(l * 0.33, w * 0.5 - 0.02, 0.06, 0.04))), blur: 0.004, amount: 0.1, col: "#7c7f80", mat: "steel", rust: 0.6 },
        { shape: at(x, y, a, bx(0, 0, l * 0.3, w * 0.3, 0)), blur: 0.002, amount: 0.01, col: "#c9c2a4", mat: "paper", wear: 0.45 },
      ];
  return {
    name: open ? "crate (open)" : "crate", box: [x - R, y - R, x + R, y + R], seed, z: 0.42, mud: 0.3, parts,
    engrave: at(x, y, a, open ? () => undefined : strokes(0.012, [-l / 2, -w / 6, l / 2, -w / 6], [-l / 2, w / 6, l / 2, w / 6])), depth: 0.16,
  };
}
/** A lid lifted off its box, leaning or lying: planks and two battens. */
export const lid = (x: number, y: number, l: number, w: number, a: number, seed: number): Group => ({
  name: "lid", box: [x - l * 0.62, y - l * 0.62, x + l * 0.62, y + l * 0.62], seed, z: 0.1, lift: 0.02, mud: 0.4,
  parts: [
    { shape: at(x, y, a, bx(0, 0, l, w, 0.01)), blur: 0.006, amount: 0.3, col: "#7c7049", mat: "wood" },
    { shape: at(x, y, a, all(bx(-l * 0.33, 0, 0.08, w, 0.005), bx(l * 0.33, 0, 0.08, w, 0.005))), blur: 0.005, amount: 0.12, col: "#8a7d54", mat: "wood" },
  ],
  engrave: at(x, y, a, strokes(0.012, [-l / 2, -w / 6, l / 2, -w / 6], [-l / 2, w / 6, l / 2, w / 6])), depth: 0.16,
});
/** Steel ammo cans, handles up. */
const cans = (x: number, y: number, n: number, seed: number): Group => ({
  name: "cans", box: [x - 0.12, y - 0.2, x + n * 0.21 + 0.05, y + 0.2], seed, z: 0.22, mud: 0.2,
  parts: [
    { shape: row(n, (i) => bx(x + i * 0.21, y, 0.17, 0.32, 0.015)), blur: 0.01, amount: 0.5, col: "#454d33", mat: "paint", rust: 0.5 },
    { shape: row(n, (i) => bx(x + i * 0.21, y, 0.035, 0.18, 0.015)), blur: 0.006, amount: 0.16, col: "#8b8f86", mat: "steel" },
  ],
});

// ─────────────────────────────── GN-E · the transformer vault ───────────────────────────────
export const VW = 3.3;
export const VH = 1.4;
export const COIL: readonly number[] = [-1.08, -0.3, 0.48];
export const LEAF = 0.72;
const pit = bx(0, 0, VW, VH, 0);
/** A street lamp as a load mark: post, arm, head and three rays (`h` tall). */
const lampMark = (x: number, y: number, h: number): Shape => all(
  line(h * 0.1, [x - h * 0.24, y + h * 0.48], [x - h * 0.24, y - h * 0.3], [x - h * 0.12, y - h * 0.44], [x + h * 0.14, y - h * 0.44]),
  bx(x + h * 0.24, y - h * 0.38, h * 0.34, h * 0.16, h * 0.03),
  ...[-0.34, 0, 0.34].map((a) => line(h * 0.07, [x + h * 0.24 + Math.sin(a) * h * 0.28, y - h * 0.38 + Math.cos(a) * h * 0.28], [x + h * 0.24 + Math.sin(a) * h * 0.6, y - h * 0.38 + Math.cos(a) * h * 0.6])),
);
/** A leaf of the hatch, `k` −1 the upper one, +1 the lower; shut it covers its half of the pit, open it lies on the road, underside up. */
export function leaf(k: number, open: boolean, seed: number): Group {
  const y = open ? k * (VH / 2 + 0.13 + LEAF / 2) : (k * LEAF) / 2;
  const inner = VW + 0.06;
  return {
    name: open ? "leaf (open)" : "leaf (shut)", box: [-1.8, y - 0.45, 1.8, y + 0.45], seed, z: 0.1, mud: 0.55,
    parts: open
      ? [
          { shape: bx(0, y, inner, LEAF - 0.03, 0.01), blur: 0.01, amount: 0.3, col: "#474b4e", mat: "steel", rust: 0.8 },
          { shape: all(outline(0, y, inner - 0.08, LEAF - 0.11, 0.01, 0.07), row(4, (i) => bx((i - 1.5) * 0.66, y, 0.06, LEAF - 0.08, 0))), blur: 0.016, amount: 0.28, col: "#6b7073", mat: "steel", rust: 0.7 },
        ]
      : [
          { shape: bx(0, y, inner, LEAF - 0.03, 0.01), blur: 0.01, amount: 0.4, col: "#73787b", mat: "steel", rust: 0.6 },
          { shape: all(bx(-1.35, y + k * 0.2, 0.22, 0.09, 0.03), bx(1.35, y + k * 0.2, 0.22, 0.09, 0.03)), blur: 0.008, amount: -0.3, col: "#191b1d", mat: "steel" },
          { shape: lampMark(0, y, 0.54), blur: 0.002, amount: 0.01, col: "#e0ddcf", mat: "paper", wear: 0.36 },
        ],
    ...(open ? {} : {
      engrave: (g: G) => { // tread plate: bars laid alternately
        for (let i = 0; i < 24; i++) for (let j = 0; j < 5; j++) {
          const x = -VW / 2 + 0.07 + i * 0.138;
          const yy = y - LEAF / 2 + 0.08 + j * 0.14;
          if (Math.abs(x) > 0.36) strokes(0.02, (i + j) % 2 ? [x - 0.04, yy - 0.04, x + 0.04, yy + 0.04] : [x - 0.04, yy + 0.04, x + 0.04, yy - 0.04])(g);
        }
      },
      depth: -0.16,
    }),
  };
}
function gnE(s: number): Group[] {
  const on = s > 0;
  const g: Group[] = [
    { name: "pit floor", box: [-1.8, -0.85, 1.8, 0.85], seed: 91, z: 0, parts: [{ shape: pit, blur: 0.01, amount: 0.1, col: "#17191c", mat: "cloth" }] },
    {
      name: "tank + cooling fins", box: [-1.65, -0.72, 1.0, 0.72], seed: 92, z: 0.25, mud: 0.3,
      parts: [
        { shape: row(15, (i) => bx(-1.4 + i * 0.157, 0, 0.055, 1.28, 0.01)), blur: 0.012, amount: 0.5, col: "#6a7478", mat: "paint", rust: 0.5 },
        { shape: bx(-0.3, 0, 2.46, 0.94, 0.06), blur: 0.02, amount: 0.8, col: "#7a868b", mat: "paint", rust: 0.5 },
        { shape: bx(-0.3, 0, 2.32, 0.8, 0.04), blur: 0.006, amount: -0.7, col: "#101215", mat: "paint" },
      ],
    },
    {
      name: "coils", box: [-1.5, -0.45, 0.9, 0.45], seed: 93, z: 0.2, mud: 0.05,
      parts: [
        { shape: all(...COIL.map((x) => el(x, 0, 0.35))), blur: 0.05, amount: 0.9, col: "#b5713c", mat: "brass" },
        { shape: all(...COIL.map((x) => ringS(x, 0, 0.225, 0.035))), blur: 0.008, amount: -0.45, col: "#2a1c12", mat: "wood" },
      ],
    },
    {
      name: "iron yoke", box: [-1.5, -0.2, 0.9, 0.2], seed: 94, z: 0.18, mud: 0.15,
      parts: [
        { shape: bx(-0.3, 0, 2.24, 0.2, 0.01), blur: 0.012, amount: 0.6, col: "#565b5f", mat: "steel", rust: 0.5 },
        { shape: all(...COIL.map((x) => el(x, 0, 0.1))), blur: 0.012, amount: 0.4, col: "#24272a", mat: "rubber" },
        { shape: all(...COIL.map((x) => el(x, 0, 0.075))), blur: 0.03, amount: 0.4, col: s === 2 ? "#d8d2c0" : "#5a4a30", mat: "glass" },
      ],
    },
    {
      name: "switch panel", box: [0.95, -0.7, 1.65, 0.7], seed: 95, z: 0.2, mud: 0.2,
      parts: [
        { shape: bx(1.3, 0, 0.54, 1.18, 0.01), blur: 0.01, amount: 0.6, col: "#8f8d84", mat: "paint" },
        { shape: all(...[-0.38, 0, 0.38].flatMap((y) => [bx(1.13, y, 0.1, 0.17, 0.01), bx(1.47, y, 0.1, 0.17, 0.01)])), blur: 0.01, amount: 0.4, col: "#a9713c", mat: "brass" },
      ],
    },
    {
      name: on ? "blades (shut)" : "blades (open, seen end-on)", box: [0.95, -0.7, 1.7, 0.7], seed: 96, z: on ? 0.08 : 0.35, lift: 0.02,
      parts: on
        ? [
            { shape: all(...[-0.38, 0, 0.38].map((y) => bx(1.3, y, 0.46, 0.085, 0.01))), blur: 0.012, amount: 0.5, col: "#d29a58", mat: "brass" },
            { shape: bx(1.4, 0, 0.075, 1.02, 0.03), blur: 0.02, amount: 0.6, col: "#202225", mat: "rubber" },
          ]
        : [
            { shape: all(...[-0.38, 0, 0.38].map((y) => bx(1.13, y, 0.07, 0.085, 0.01))), blur: 0.012, amount: 0.5, col: "#d29a58", mat: "brass" },
            { shape: bx(1.08, 0, 0.075, 1.02, 0.03), blur: 0.02, amount: 0.6, col: "#202225", mat: "rubber" },
          ],
    },
    {
      name: "pit rim", box: [-1.85, -0.9, 1.85, 0.9], seed: 97, z: 0.55, shadowIn: pit, mud: 0.6,
      parts: [{ shape: outline(0, 0, VW + 0.13, VH + 0.13, 0.02, 0.13), blur: 0.012, amount: 0.4, col: "#8b8982", mat: "sack" }],
    },
    leaf(-1, true, 98),
    leaf(1, on, 99),
    {
      name: "end rails", box: [-2.2, -0.95, 2.2, 0.95], seed: 100, z: 1.0, mud: 0.2,
      parts: [
        { shape: all(...[-1, 1].flatMap((k) => [-0.62, 0.62].map((y) => bx(k * 1.96, y, 0.36, 0.07, 0.02)))), blur: 0.01, amount: 0.3, col: "#4c5053", mat: "steel", rust: 0.7 },
        { shape: all(...[-1, 1].map((k) => bx(k * 1.96, 0, 0.085, 1.62, 0.03))), blur: 0.02, amount: 0.6, col: "#c9c6ba", mat: "paint", wear: 0.2, rust: 0.4 },
      ],
    },
    {
      name: "beacon", box: [-2.15, -0.98, -1.77, -0.6], seed: 101, z: 0.25,
      parts: [
        { shape: el(-1.96, -0.78, 0.11), blur: 0.01, amount: 0.3, col: "#26282b", mat: "rubber" },
        { shape: el(-1.96, -0.78, 0.08), blur: 0.03, amount: 0.4, col: s === 2 ? "#5e4a26" : "#2a1a06", mat: "glass" },
      ],
    },
  ];
  return g;
}

export const WHITE = "255,240,214";
/** A live coil: its lamp on the yoke, and the copper it lights on both sides of the yoke. */
export const coilLight = (g: G, x: number, rgb: string, k: number): void => {
  g.save();
  g.beginPath();
  g.rect(x - 0.4, -0.4, 0.8, 0.29);
  g.rect(x - 0.4, 0.11, 0.8, 0.29);
  g.clip();
  g.strokeStyle = `rgba(${rgb},${0.3 * k})`;
  for (const [r, w] of [[0.295, 0.09], [0.155, 0.06]] as const) {
    g.lineWidth = w;
    g.beginPath();
    g.arc(x, 0, r, 0, TAU);
    g.stroke();
  }
  g.restore();
  lamp(g, x, 0, 0.08, rgb, k);
};

// ─────────────────────────────── AT-A · army cargo truck ───────────────────────────────
const OD = "#4e5337";
function atA(s: number): Group[] {
  const B0 = -3.25; // tail
  const B1 = 0.72; // bed's front board
  const tail = s === 0 ? B0 - 0.03 : s === 1 ? -1.35 : 0.42; // where the tarp starts
  const open = s === 2;
  const g: Group[] = [
    tyre("wheels", 30, [-2.55, -1.45, 2.42].flatMap((x) => [-1, 1].map((k) => [x, k * 1.1, 0.95, 0.28] as const)), [-3.2, -1.3, 3.1, 1.3], 0.9),
    {
      name: "chassis + bumper", box: [-3.45, -1.25, 3.5, 1.25], seed: 31, z: 0.7, lift: 0.3, mud: 0.7,
      parts: [
        { shape: all(bx(0, 0, 6.5, 0.9, 0.03), bx(3.33, 0, 0.17, 2.24, 0.03), bx(-3.32, 0, 0.12, 2.1, 0.02)), blur: 0.02, amount: 0.5, col: "#2b2d25", mat: "paint", rust: 0.6 },
        { shape: all(bx(0.86, -0.98, 0.3, 0.34, 0.05), bx(0.86, 0.98, 0.3, 0.34, 0.05)), blur: 0.02, amount: 0.4, col: "#3a3e2b", mat: "paint" },
      ],
    },
    {
      name: "bonnet + wings", box: [1.85, -1.25, 3.4, 1.25], seed: 32, z: 1.3, mud: 0.5,
      parts: [
        { shape: all(...[-1, 1].map((k) => bx(2.5, k * 0.93, 1.32, 0.52, 0.16))), blur: 0.09, amount: 0.9, col: OD, mat: "paint", rust: 0.4 },
        { shape: poly([1.9, -0.72], [3.2, -0.5], [3.24, 0.5], [1.9, 0.72]), blur: 0.07, amount: 1.2, col: "#575c3d", mat: "paint", rust: 0.4 },
        { shape: bx(3.22, 0, 0.07, 0.94, 0.01), blur: 0.01, amount: 0.1, col: "#1d1f18", mat: "paint" },
        { shape: all(el(3.12, -0.86, 0.1, 0.12), el(3.12, 0.86, 0.1, 0.12)), blur: 0.02, amount: 0.2, col: "#7f8788", mat: "glass" },
      ],
      engrave: strokes(0.016, [1.98, 0, 3.18, 0], [2.3, -0.62, 2.3, 0.62], [2.4, -0.38, 2.9, -0.33], [2.4, 0.38, 2.9, 0.33]), depth: 0.22,
    },
    {
      name: "bed floor", box: [-3.3, -1.2, 0.8, 1.2], seed: 33, z: 1.1, mud: 0.5,
      parts: [{ shape: bx((B0 + B1) / 2, 0, B1 - B0, 2.3, 0.02), blur: 0.01, amount: 0.4, col: "#5b5038", mat: "wood" }],
      engrave: strokes(0.016, ...[-0.84, -0.56, -0.28, 0, 0.28, 0.56, 0.84].map((y) => [B0, y, B1, y] as const)), depth: 0.22,
    },
  ];
  if (s > 0) {
    const C: readonly (readonly [number, number, number])[] = [[-2.7, -0.66, 0.03], [-2.72, 0.02, -0.02], [-2.68, 0.7, 0.02], [-1.72, -0.64, -0.03], [-1.7, 0.06, 0.02], [-0.72, -0.66, 0.02], [-0.7, 0.04, -0.02], [-0.72, 0.7, 0.01]];
    C.forEach(([x, y, a], i) => {
      if (s === 2 || x < -1.3) g.push(crate(x, y, 0.88, 0.54, a, open && i !== 4 && i !== 7, 300 + i));
    });
    g.push(cans(-1.98, 0.76, 3, 320));
    if (open) g.push(lid(-1.72, 0.06, 0.88, 0.54, 0.5, 330), cans(-0.12, -0.62, 2, 321), cans(-0.12, 0.5, 2, 322));
  }
  g.push({
    name: "side boards", box: [-3.4, -1.3, 0.85, 1.3], seed: 34, z: 0.6, mud: 0.5,
    parts: [
      { shape: all(bx((B0 + B1) / 2, -1.17, B1 - B0 + 0.1, 0.1, 0.01), bx((B0 + B1) / 2, 1.17, B1 - B0 + 0.1, 0.1, 0.01), bx(B1, 0, 0.1, 2.4, 0.01), bx(B0, 0, 0.1, 2.4, 0.01)), blur: 0.01, amount: 0.6, col: OD, mat: "paint", rust: 0.6 },
      { shape: row(6, (i) => all(bx(-3.05 + i * 0.68, -1.21, 0.09, 0.1, 0), bx(-3.05 + i * 0.68, 1.21, 0.09, 0.1, 0))), blur: 0.008, amount: 0.2, col: "#5e6443", mat: "paint" },
    ],
  });
  const hoops = [-3.05, -2.2, -1.35, -0.5, 0.35];
  const bare = hoops.filter((x) => x < tail - 0.05);
  if (bare.length)
    g.push({
      name: "hoops", box: [-3.2, -1.2, 0.5, 1.2], seed: 35, z: 1.3, lift: 1.15, mud: 0.1,
      parts: [{ shape: all(...bare.map((x) => bx(x, 0, 0.05, 2.3, 0.02))), blur: 0.012, amount: 0.4, col: "#6b7050", mat: "steel", rust: 0.5 }],
    });
  const T1 = B1 + 0.08;
  if (s < 2)
    g.push({
      name: "tarp", box: [tail - 0.1, -1.36, T1 + 0.1, 1.36], seed: 36, z: 1.0, mud: 0.5,
      parts: [
        { shape: bx((tail + T1) / 2, 0, T1 - tail, 2.52, 0.05), blur: 0.03, amount: 0.3, col: "#5a5a3d", mat: "cloth" },
        { shape: rounds(s === 0 ? -1.27 : -0.3, 0, 1.3), blur: 0.004, amount: 0.01, col: "#cfc8aa", mat: "cloth", wear: 0.36 },
      ],
      // an arch over the hoops: ridges where they push the cloth up, sagging and creased between them
      heightAt: (x, y) => {
        const a = Math.max(0, 1 - Math.abs(y / 1.3) ** 3.2) * 5;
        let r = 0;
        for (const hx of hoops) r += Math.exp(-(((x - hx) / 0.08) ** 2)) * 0.55;
        const sag = (fbm(x * 2.2, y * 1.1, 77, 3) - 0.5) * 1.7 * (0.4 + Math.abs(y));
        return a + r * (1 - (y / 1.3) ** 4) + sag;
      },
      engrave: all(...hoops.flatMap((x) => (x > tail ? [-1, 1].map((k) => strokes(0.02, [x, k * 1.2, x + 0.08, k * 1.27])) : []))), depth: 0.2,
    });
  if (s > 0)
    g.push({
      name: "tarp roll", box: [tail - 0.3, -1.36, tail + 0.3, 1.36], seed: 37, z: 0.35, mud: 0.4,
      parts: [
        { shape: bx(tail, 0, s === 1 ? 0.3 : 0.42, 2.5, 0.1), blur: 0.09, amount: 1.5, col: "#5a5a3d", mat: "cloth" },
        { shape: all(bx(tail, -0.8, 0.44, 0.06, 0.02), bx(tail, 0, 0.44, 0.06, 0.02), bx(tail, 0.8, 0.44, 0.06, 0.02)), blur: 0.01, amount: 0.12, col: "#2c2b20", mat: "cloth" },
      ],
    });
  g.push(
    {
      name: "cab roof", box: [0.75, -1.35, 2.2, 1.35], seed: 38, z: 1.0, mud: 0.4,
      parts: [
        { shape: bx(1.42, 0, 1.12, 2.06, 0.06), blur: 0.04, amount: 0.9, col: OD, mat: "paint", rust: 0.4 },
        { shape: all(bx(1.96, -0.49, 0.14, 0.86, 0.015), bx(1.96, 0.49, 0.14, 0.86, 0.015)), blur: 0.01, amount: -0.1, col: "#1a222a", mat: "glass" },
        { shape: bx(1.34, 0, 0.8, 1.8, 0.05), blur: 0.03, amount: 0.2, col: "#5a5a3d", mat: "cloth" },
        { shape: all(...[-1, 1].map((k) => all(line(0.03, [1.86, k * 1.0], [1.98, k * 1.2]), bx(1.98, k * 1.23, 0.09, 0.2, 0.02)))), blur: 0.01, amount: 0.3, col: "#23251d", mat: "paint" },
        { shape: all(el(0.98, -0.86, 0.09), el(0.98, 0.86, 0.09)), blur: 0.02, amount: 0.3, col: s === 2 ? "#5e4a26" : "#2a1a06", mat: "glass" },
      ],
    },
  );
  return g;
}

// ─────────────────────────────── AT-B · armoured police truck ───────────────────────────────
const NAVY = "#2b323b";
function atB(s: number): Group[] {
  const X = 0.75; // the hull's middle: the load area is behind it, all inside the hold ring
  const T = X - 2.75; // tail
  const g: Group[] = [tyre("wheels", 40, [[X - 1.6, -1.08, 0.95, 0.26], [X - 1.6, 1.08, 0.95, 0.26], [X + 1.75, -1.08, 0.95, 0.26], [X + 1.75, 1.08, 0.95, 0.26]], [X - 2.3, -1.3, X + 2.4, 1.3], 0.9)];
  if (s > 0) {
    const C: readonly (readonly [number, number, number])[] = s === 1 ? [[T - 0.62, -0.34, 0.1], [T - 0.6, 0.38, -0.06]] : [[T - 0.62, -0.62, 0.1], [T - 0.6, 0.08, -0.06], [T - 0.66, 0.78, 0.14]];
    C.forEach(([x, y, a], i) => g.push(crate(x, y, 0.88, 0.54, a, s === 2, 400 + i)));
    if (s === 2) g.push(lid(T - 1.35, -0.25, 0.88, 0.54, 1.25, 410), cans(T - 1.4, 0.75, 2, 411));
  }
  g.push(
    {
      name: "tail step + ram bar", box: [T - 0.3, -1.2, X + 3.1, 1.2], seed: 41, z: 0.6, lift: 0.35, mud: 0.6,
      parts: [
        { shape: bx(T - 0.08, 0, 0.3, 1.9, 0.02), blur: 0.01, amount: 0.4, col: "#4a4d50", mat: "steel", rust: 0.5 },
        { shape: all(bx(X + 2.86, 0, 0.12, 1.9, 0.04), bx(X + 2.72, -0.5, 0.3, 0.1, 0.02), bx(X + 2.72, 0.5, 0.3, 0.1, 0.02)), blur: 0.02, amount: 0.5, col: "#1e2023", mat: "steel", rust: 0.3 },
      ],
      engrave: strokes(0.014, ...[-0.7, -0.35, 0, 0.35, 0.7].map((y) => [T - 0.22, y, T, y] as const)),
    },
    {
      name: "hull", box: [T - 0.05, -1.25, X + 2.8, 1.25], seed: 42, z: 1.9, mud: 0.45,
      parts: [
        { shape: poly([T, -1.12], [X + 1.0, -1.12], [X + 1.35, -1.08], [X + 2.62, -0.92], [X + 2.72, -0.7], [X + 2.72, 0.7], [X + 2.62, 0.92], [X + 1.35, 1.08], [X + 1.0, 1.12], [T, 1.12]), blur: 0.05, amount: 0.9, col: NAVY, mat: "paint", rust: 0.25 },
        { shape: poly([X + 1.62, -0.72], [X + 2.6, -0.62], [X + 2.6, 0.62], [X + 1.62, 0.72]), blur: 0.03, amount: 0.25, col: "#323a45", mat: "paint", rust: 0.25 },
        { shape: all(poly([X + 1.24, -0.86], [X + 1.52, -0.8], [X + 1.52, -0.04], [X + 1.24, -0.04]), poly([X + 1.24, 0.86], [X + 1.52, 0.8], [X + 1.52, 0.04], [X + 1.24, 0.04])), blur: 0.01, amount: 0.02, col: "#121a22", mat: "glass" },
        { shape: all(el(X + 2.62, -0.78, 0.07, 0.11), el(X + 2.62, 0.78, 0.07, 0.11)), blur: 0.015, amount: 0.15, col: "#868e90", mat: "glass" },
        { shape: all(bx(X + 1.3, -1.2, 0.12, 0.2, 0.03), bx(X + 1.3, 1.2, 0.12, 0.2, 0.03)), blur: 0.015, amount: 0.3, col: "#1b1e22", mat: "paint" },
      ],
      engrave: all(strokes(0.016, [X + 1.62, 0, X + 2.6, 0], [X + 0.95, -1.1, X + 0.95, -0.9], [X + 0.95, 1.1, X + 0.95, 0.9]), row(4, (i) => strokes(0.02, [X + 1.85 + i * 0.09, -0.35, X + 1.85 + i * 0.09, 0.35]))), depth: 0.2,
    },
  );
  if (s > 0)
    g.push({
      name: "back doors (open)", box: [T - 0.95, -1.5, T + 0.1, 1.5], seed: 43, z: 1.8, lift: 0.4, mud: 0.4,
      parts: [
        { shape: all(...[-1, 1].map((k) => at(T, k * 1.08, k * -0.22, bx(-0.42, 0, 0.88, 0.1, 0.01)))), blur: 0.012, amount: 0.7, col: "#323a45", mat: "paint", rust: 0.3 },
      ],
    });
  g.push(
    {
      name: "roof plate", box: [T, -1.05, X + 1.25, 1.05], seed: 44, z: 0.15, mud: 0.4,
      parts: [
        { shape: bx((T + 0.1 + X + 1.14) / 2, 0, X + 1.04 - T, 1.86, 0.04), blur: 0.015, amount: 0.3, col: "#313944", mat: "paint", rust: 0.35 },
        { shape: rounds(T + 1.1, 0, 1.12), blur: 0.003, amount: 0.01, col: "#cfd0c8", mat: "paint", wear: 0.36 },
      ],
      engrave: strokes(0.014, [T + 2.0, -0.92, T + 2.0, 0.92], [X + 0.72, -0.92, X + 0.72, 0.92]), depth: 0.18,
    },
    {
      name: "hatch, rails, light bar", box: [T, -1.1, X + 1.25, 1.1], seed: 45, z: 0.22, mud: 0.25,
      parts: [
        { shape: all(bx(X - 0.75, -0.98, 3.5, 0.05, 0.02), bx(X - 0.75, 0.98, 3.5, 0.05, 0.02)), blur: 0.01, amount: 0.3, col: "#17191c", mat: "steel" },
        { shape: el(X + 0.02, 0, 0.42), blur: 0.03, amount: 0.4, col: "#272e37", mat: "paint", rust: 0.4 },
        { shape: el(X + 0.02, 0, 0.32), blur: 0.015, amount: 0.25, col: "#39424e", mat: "paint", rust: 0.4 },
        { shape: bx(X + 0.02, 0.14, 0.26, 0.05, 0.02), blur: 0.01, amount: 0.3, col: "#8c9194", mat: "steel" },
        { shape: bx(X + 0.95, 0, 0.2, 1.5, 0.05), blur: 0.02, amount: 0.5, col: "#1b1d20", mat: "paint" },
        { shape: all(bx(X + 0.95, -0.52, 0.15, 0.4, 0.04), bx(X + 0.95, 0.52, 0.15, 0.4, 0.04)), blur: 0.03, amount: 0.2, col: s === 2 ? "#5e4a26" : "#2a1a06", mat: "glass" },
      ],
    },
  );
  return g;
}

// ─────────────────────────────── RD-A · army radio table and petal dish ───────────────────────────────
export const DX = 1.12;
export const DY = -0.35;
function rdA(s: number): Group[] {
  const g: Group[] = [];
  const cloth = "#d9d6cb";
  if (s === 2)
    g.push({
      name: "drop-zone panel (laid out)", box: [-1.2, 0.72, 1.2, 2.6], seed: 50, z: 0.02, mud: 0.5,
      parts: [{ shape: all(bx(0, 1.02, 2.1, 0.46, 0.02), bx(0, 1.84, 0.46, 1.3, 0.02)), blur: 0.02, amount: 0.15, col: cloth, mat: "cloth" }],
      heightAt: (x, y) => (fbm(x * 4, y * 4, 9, 3) - 0.5) * 0.4,
    });
  g.push({
    name: "cable", box: [-0.6, -0.6, 1.4, 0.7], seed: 51, z: 0.04, mud: 0.4,
    parts: [{ shape: cable(0.035, [0.2, 0.0], [0.6, 0.35], [0.75, 0.1], [DX, DY]), blur: 0.012, amount: 0.3, col: "#141517", mat: "rubber" }],
  });
  g.push({
    name: "stool", box: [-0.95, 0.3, -0.35, 0.95], seed: 52, z: 0.45, lift: 0.3, mud: 0.4,
    parts: [
      { shape: bx(-0.65, s === 2 ? 0.52 : 0.6, 0.4, 0.34, 0.03), blur: 0.03, amount: 0.4, col: "#565a3f", mat: "cloth" },
      { shape: all(bx(-0.65, (s === 2 ? 0.52 : 0.6) - 0.17, 0.46, 0.035, 0.01), bx(-0.65, (s === 2 ? 0.52 : 0.6) + 0.17, 0.46, 0.035, 0.01)), blur: 0.008, amount: 0.3, col: "#85898a", mat: "steel" },
    ],
  });
  if (s < 2)
    g.push({
      name: "drop-zone panel (rolled)", box: [-0.25, 0.4, 0.85, 0.9], seed: 53, z: 0.2, mud: 0.4,
      parts: [
        { shape: at(0.3, 0.66, -0.12, bx(0, 0, 0.92, 0.2, 0.06)), blur: 0.06, amount: 0.9, col: cloth, mat: "cloth" },
        { shape: at(0.3, 0.66, -0.12, all(bx(-0.25, 0, 0.05, 0.22, 0.01), bx(0.25, 0, 0.05, 0.22, 0.01))), blur: 0.006, amount: 0.1, col: "#3a3c2c", mat: "cloth" },
      ],
    });
  g.push(
    {
      name: "table", box: [-1.15, -0.62, 0.55, 0.34], seed: 54, z: 0.74, lift: 0.68, mud: 0.35,
      parts: [
        { shape: bx(-0.3, -0.14, 1.56, 0.8, 0.03), blur: 0.008, amount: 0.4, col: "#7c8081", mat: "steel", rust: 0.4 },
        { shape: bx(-0.3, -0.14, 1.48, 0.72, 0.015), blur: 0.005, amount: -0.04, col: "#6a6248", mat: "wood" },
      ],
      engrave: strokes(0.014, [-0.3, -0.5, -0.3, 0.22]), depth: 0.2,
    },
    {
      name: "map", box: [-1.1, -0.5, -0.5, 0.22], seed: 55, z: 0.01, mud: 0.4,
      parts: [
        { shape: at(-0.77, -0.13, 0.08, bx(0, 0, 0.46, 0.6, 0.005)), blur: 0.004, amount: 0.04, col: "#a9a288", mat: "paper" },
        { shape: at(-0.77, -0.13, 0.08, all(cable(0.03, [-0.2, 0.2], [-0.05, 0.02], [0.05, 0.1], [0.2, -0.2]), line(0.022, [-0.18, -0.12], [0.2, 0.06]))), blur: 0.003, amount: 0, col: "#6d7466", mat: "paper" },
      ],
      engrave: at(-0.77, -0.13, 0.08, strokes(0.01, [0, -0.3, 0, 0.3], [-0.23, 0, 0.23, 0])), depth: 0.1,
    },
    {
      name: "radio set", box: [-0.52, -0.5, 0.18, 0.2], seed: 56, z: 0.26, mud: 0.15,
      parts: [
        { shape: bx(-0.16, -0.14, 0.56, 0.5, 0.03), blur: 0.015, amount: 0.9, col: "#454d38", mat: "paint", rust: 0.4 },
        { shape: bx(-0.16, -0.14, 0.48, 0.42, 0.015), blur: 0.006, amount: -0.12, col: "#23271f", mat: "paint" },
        { shape: bx(-0.22, -0.24, 0.3, 0.15, 0.01), blur: 0.005, amount: -0.03, col: "#0f1a1c", mat: "glass" },
        { shape: all(el(0.0, -0.25, 0.045), el(-0.32, 0.0, 0.045), el(-0.19, 0.0, 0.045), el(-0.04, 0.0, 0.055)), blur: 0.01, amount: 0.35, col: "#8d9289", mat: "steel" },
      ],
    },
    {
      name: "lantern + headset", box: [0.08, -0.55, 0.52, 0.25], seed: 57, z: 0.22, mud: 0.1,
      parts: [
        { shape: el(0.31, -0.36, 0.09), blur: 0.012, amount: 0.5, col: "#3b3d40", mat: "steel" },
        { shape: el(0.31, -0.36, 0.06), blur: 0.02, amount: 0.3, col: s === 0 ? "#8d938c" : "#e0c894", mat: "glass" },
        { shape: all((q) => { q.lineWidth = 0.035; q.beginPath(); q.arc(0.3, 0.02, 0.11, Math.PI * 0.95, TAU + 0.15); q.stroke(); }, bx(0.19, 0.06, 0.08, 0.12, 0.03), bx(0.41, 0.06, 0.08, 0.12, 0.03)), blur: 0.012, amount: 0.4, col: "#17181a", mat: "rubber" },
      ],
    },
    {
      name: "dish tripod", box: [DX - 0.8, DY - 0.8, DX + 0.8, DY + 0.8], seed: 58, z: 0.5, mud: 0.3,
      parts: [{ shape: all(...[0.5, 2.6, 4.7].map((a) => line(0.045, [DX, DY], [DX + Math.cos(a) * 0.68, DY + Math.sin(a) * 0.68]))), blur: 0.01, amount: 0.3, col: "#4d5052", mat: "steel" }],
    },
    {
      name: "dish", box: [DX - 0.62, DY - 0.62, DX + 0.62, DY + 0.62], seed: 59, z: 0.95, lift: 0.7, mud: 0.25,
      parts: [{ shape: el(DX, DY, 0.56), blur: 0.008, amount: 0.3, col: "#8b8d7c", mat: "paint", rust: 0.2 }],
      // a hollow bowl: the wall facing the light (lower right) is the bright one
      heightAt: (x, y) => ((x - DX) ** 2 + (y - DY) ** 2) * 14,
      engrave: all(...Array.from({ length: 10 }, (_, i) => strokes(0.016, [DX + Math.cos((i / 10) * TAU) * 0.1, DY + Math.sin((i / 10) * TAU) * 0.1, DX + Math.cos((i / 10) * TAU) * 0.56, DY + Math.sin((i / 10) * TAU) * 0.56]))), depth: 0.2,
    },
    {
      name: "feed", box: [DX - 0.5, DY - 0.5, DX + 0.5, DY + 0.5], seed: 60, z: 0.35, lift: 0.3,
      parts: [
        { shape: all(...[-0.6, 1.5, 3.6].map((a) => line(0.022, [DX, DY], [DX + Math.cos(a) * 0.44, DY + Math.sin(a) * 0.44]))), blur: 0.006, amount: 0.3, col: "#2f3133", mat: "steel" },
        { shape: el(DX, DY, 0.09), blur: 0.02, amount: 0.5, col: "#34373a", mat: "paint" },
      ],
    },
  );
  return g;
}

// ─────────────────────────────── RD-B · radio case and beam aerial ───────────────────────────────
/**
 * The four marker lamps stand round the place where the supply crate lands (`CRATE_AT`), not round the radio (the designer's answer to
 * the plan's question R2: "move"). In the order they are carried out: clockwise from the upper left.
 */
export const MARKS: readonly (readonly [number, number])[] = [[-1.15, 1.4], [1.15, 1.4], [1.15, 3.4], [-1.15, 3.4]];
function rdB(s: number): Group[] {
  const AX = 0.86;
  const AY = 0.1;
  const ang = s === 0 ? 1.2 : -0.62; // idle: folded and turned away from the case
  const boom = (f: Shape): Shape => at(AX, AY, ang, f);
  const els: readonly (readonly [number, number])[] = [[-0.85, 0.98], [-0.5, 0.9], [-0.16, 0.84], [0.2, 0.78], [0.56, 0.72], [0.9, 0.66]];
  const g: Group[] = [
    {
      name: "guy ropes + coax", box: [-0.9, -1.2, 2.1, 1.5], seed: 70, z: 0.05, mud: 0.4,
      parts: [
        { shape: cable(0.04, [-0.55, 0.1], [-0.1, 0.65], [0.35, 0.5], [AX, AY]), blur: 0.012, amount: 0.3, col: "#141517", mat: "rubber" },
        { shape: all(...[-1.0, 1.1, 3.2].map((a) => all(line(0.02, [AX, AY], [AX + Math.cos(a) * 1.15, AY + Math.sin(a) * 1.15]), bx(AX + Math.cos(a) * 1.15, AY + Math.sin(a) * 1.15, 0.07, 0.07, 0.01)))), blur: 0.006, amount: 0.2, col: "#8b8574", mat: "cloth" },
      ],
    },
  ];
  if (s === 2)
    g.push({
      name: "marker lamps", box: [-1.4, 1.15, 1.4, 3.65], seed: 71, z: 0.12, mud: 0.2,
      parts: [
        { shape: all(...MARKS.map(([x, y]) => el(x, y, 0.13))), blur: 0.015, amount: 0.4, col: "#2a2c2f", mat: "rubber" },
        { shape: all(...MARKS.map(([x, y]) => el(x, y, 0.085))), blur: 0.03, amount: 0.4, col: "#e6e2d6", mat: "glass" },
      ],
    });
  g.push(
    {
      name: "case tray", box: [-1.35, -0.35, -0.2, 0.55], seed: 72, z: 0.3, mud: 0.4,
      parts: [
        { shape: bx(-0.78, 0.1, 1.0, 0.68, 0.06), blur: 0.02, amount: 0.8, col: "#8a7a55", mat: "paint" },
        { shape: bx(-0.78, 0.1, 0.88, 0.56, 0.03), blur: 0.008, amount: -0.55, col: "#1a1b1d", mat: "sack" },
      ],
    },
    {
      name: "radio + battery", box: [-1.25, -0.2, -0.3, 0.42], seed: 73, z: 0.06, mud: 0.05,
      parts: [
        { shape: bx(-0.94, 0.1, 0.46, 0.44, 0.02), blur: 0.01, amount: 0.5, col: "#50565a", mat: "paint" },
        { shape: bx(-0.97, 0.01, 0.32, 0.17, 0.01), blur: 0.004, amount: -0.04, col: "#0f1a1c", mat: "glass" },
        { shape: all(el(-1.08, 0.22, 0.05), el(-0.94, 0.22, 0.04), el(-0.81, 0.22, 0.04)), blur: 0.01, amount: 0.35, col: "#a3a8a6", mat: "steel" },
        { shape: bx(-0.5, 0.0, 0.26, 0.24, 0.01), blur: 0.01, amount: 0.4, col: "#33363a", mat: "paint" },
        ...(s < 2 ? [{ shape: all(el(-0.57, 0.27, 0.055), el(-0.43, 0.27, 0.055)), blur: 0.015, amount: 0.3, col: "#d8d4c8", mat: "glass" as const }] : []),
      ],
    },
    {
      name: "lid (open)", box: [-1.35, -0.95, -0.2, -0.2], seed: 74, z: 0.55, lift: 0.1, mud: 0.4,
      parts: [
        { shape: bx(-0.78, -0.52, 1.0, 0.5, 0.05), blur: 0.02, amount: 0.7, col: "#8a7a55", mat: "paint" },
        { shape: bx(-0.78, -0.5, 0.88, 0.4, 0.03), blur: 0.012, amount: -0.3, col: "#232427", mat: "sack" },
        { shape: all(bx(-1.1, -0.255, 0.12, 0.05, 0.01), bx(-0.46, -0.255, 0.12, 0.05, 0.01)), blur: 0.006, amount: 0.3, col: "#7c8082", mat: "steel" },
      ],
    },
    {
      name: "tripod + sandbag", box: [AX - 0.85, AY - 0.85, AX + 0.85, AY + 0.85], seed: 75, z: 0.8, mud: 0.4,
      parts: [
        { shape: all(...[0.55, 2.65, 4.75].map((a) => line(0.05, [AX, AY], [AX + Math.cos(a) * 0.66, AY + Math.sin(a) * 0.66]))), blur: 0.012, amount: 0.3, col: "#3b3e41", mat: "steel" },
        { shape: at(AX + 0.44, AY + 0.28, 0.55, bx(0, 0, 0.46, 0.26, 0.11)), blur: 0.06, amount: 0.8, col: "#8b7c5e", mat: "sack" },
        { shape: el(AX, AY, 0.08), blur: 0.02, amount: 0.4, col: "#5c6063", mat: "steel" },
      ],
    },
    {
      name: "boom", box: [AX - 1.15, AY - 1.15, AX + 1.15, AY + 1.15], seed: 76, z: 1.35, lift: 1.25, mud: 0,
      parts: [
        { shape: boom(bx(0, 0, 2.05, 0.065, 0.01)), blur: 0.015, amount: 0.5, col: "#a4a9ab", mat: "steel" },
        { shape: boom(bx(0, 0, 0.18, 0.15, 0.02)), blur: 0.015, amount: 0.4, col: "#2d3033", mat: "paint" },
      ],
    },
    {
      name: "elements", box: [AX - 1.35, AY - 1.35, AX + 1.35, AY + 1.35], seed: 77, z: 0.12, lift: 0.1, mud: 0,
      parts: [{ shape: boom(all(...els.map(([x, l], i) => at(x * (s === 0 ? 0.55 : 1), s === 0 ? (i % 2 ? 0.075 : -0.075) + (i % 3) * 0.02 : 0, s === 0 ? Math.PI / 2 - 0.03 * (i % 3) : 0, bx(0, 0, 0.05, l, 0.015))))), blur: 0.012, amount: 0.5, col: "#c0c5c6", mat: "steel" }],
    },
  );
  return g;
}

export const DRAW: Readonly<Record<ObjectiveCode, (s: number) => Group[]>> = { "GN-E": gnE, "AT-A": atA, "AT-B": atB, "RD-A": rdA, "RD-B": rdB };
