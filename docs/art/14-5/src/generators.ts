/**
 * Story 14.5, three more looks for the Generator (designer 2026-12-24: GN-A taken, "Maybe try new idea for GN"). GN-A's weak
 * spot is that the prop itself seems to light the street, so each of these says "the STREET's lights" in its own way. States and
 * signals are the group's (`takes.ts`): amber blinking = usable, amber steady = working, warm white and no amber = done.
 *
 * GN-C · a run of temporary street lamps. Idea: "the street's own lamps, coming back one after the other". 5.9 × 3.4 m: three real
 *   lamp columns in concrete blocks (as put up at roadworks), fed from the street's own cable through a drum. The city's lamp shape
 *   IS the message, and the row is the progress bar: lamp 1 at 0 s, lamp 2 half way, lamp 3 at the end.
 *     1 joint box in the road, its lid beside it (below ground: everything else lies over it)   2 cables (on the asphalt, INTO the box, UNDER
 *     drum and blocks)   3 concrete blocks (stand on the road, on the cable)   4 cable drum on its stand (stands beside them)
 *     5 column foot (bolted on the block)   6 pole-to-pole wire (5 m up, over blocks, drum and people)
 *     7 arm (over the wire: it leaves the pole's top)   8 lamp head (the arm's end; the glass is wider than its shell, so its light
 *     shows from above)   9 battery beacon (on the first block's corner)   10 glow. Idle: plug lies loose, all lamps dead. Held: the plug is in, the drum has paid cable out, lamps 1 and 2 burn amber. Done: all three white.
 * GN-D · the street board. Idea: "the control room's map of the street lamps: every lamp on it is one out here". 2.9 × 1.9 m steel map
 *   board on two trestles, wired down a manhole: raised blocks, dark streets, a pilot lamp for each street lamp, a big throw switch.
 *     1 manhole (a hole in the road)   2 its cover, dragged aside (on the asphalt)   3 cable (over the hole's rim, down INTO it, UNDER the
 *     board)   4 trestles (carry the board, only their ends show)   5 board: frame, streets, then the city blocks standing on it
 *     6 lamp sockets (screwed into the streets)   7 switch box (bolted on the board's edge)   8 lever (turns ON the box)   9 glow.
 *     Held: lever thrown, lamps come on amber along the streets from the switch outward. Done: the whole map burns warm white.
 * GN-E · the transformer vault. Idea: "the street's power sleeps under the street: open it up and wake it". 3.4 × 1.6 m pit with two steel
 *   leaves; in it the lamp circuit's transformer (three copper coils) and a three-blade knife switch.
 *     1 pit floor (lowest)   2 transformer tank and cooling fins   3 three coils (stand in the tank)   4 iron yoke (clamped OVER the coils)
 *     and a pilot lamp per coil on it   5 switch panel, 6 its blades (hinged on it)   7 pit rim (road level: ABOVE all of 1–6, its
 *     shadow falls down into the pit)   8 leaves (hinged on the rim: shut they cover the pit, open they lie flat on the road)
 *     9 stencil of a street lamp (paint on the leaf's top face, so gone from view once that leaf is open)   10 end rails (stand on the
 *     road) and beacon. Held: both leaves open, blades shut, coils lit amber one by one. Done: all three white, light out of the pit.
 */
import { AMBER, LAMPW, all, at, bx, cable, el, halo, lamp, line, outline, ringS, row, strokes, type Group, type Look, type Shape } from "./kit";
import type { G } from "../../../../apps/client/src/render/city/lootObjects";

const TAU = Math.PI * 2;
export const WHITE = "255,240,214";
const VOID = "#07080a";
type P2 = readonly [number, number];

// ─────────────────────────────── GN-C · a run of temporary street lamps ───────────────────────────────
const COLS: readonly number[] = [-2.45, 0, 2.45];
/** Pole line and lamp-head middle (m): the arms reach over the road, up the screen. */
const PY = 0.15;
const HY = -1.3;
const DRUM: P2 = [-1.22, 1.0];
const JOINT: P2 = [0.55, 1.12];
/** The road crew's battery beacon, on the first block's corner: the lamps themselves are dead until the plug is in. */
const BEAC: P2 = [-2.8, -0.18];
function gnC(s: number): Group[] {
  const on = s > 0;
  const wound = on ? 0.74 : 1.06;
  return [
    {
      name: "joint box in the road", box: [JOINT[0] - 0.4, JOINT[1] - 0.4, JOINT[0] + 1.0, JOINT[1] + 0.5], seed: 71, z: 0.03, mud: 0.6,
      parts: [
        { shape: bx(...JOINT, 0.56, 0.5, 0.02), blur: 0.01, amount: 0.3, col: "#6f7376", mat: "steel", rust: 0.7 },
        { shape: bx(...JOINT, 0.44, 0.38, 0.01), blur: 0.004, amount: -0.6, col: VOID, mat: "cloth" },
        { shape: at(JOINT[0] + 0.62, JOINT[1] + 0.12, 0.3, bx(0, 0, 0.52, 0.46, 0.02)), blur: 0.008, amount: 0.3, col: "#5d6164", mat: "steel", rust: 0.7 },
        { shape: at(JOINT[0] + 0.62, JOINT[1] + 0.12, 0.3, bx(0, 0, 0.2, 0.06, 0.02)), blur: 0.006, amount: -0.2, col: "#1b1c1e", mat: "steel" },
      ],
    },
    {
      name: "cables", box: [-3.1, -0.2, 1.0, 1.75], seed: 72, z: 0.05, mud: 0.4,
      parts: [
        {
          shape: on
            ? all(cable(0.065, [DRUM[0], 1.0], [-0.3, 1.35], [0.05, 1.0], [JOINT[0] - 0.17, JOINT[1]]), cable(0.065, [DRUM[0] - 0.2, 1.05], [-2.0, 1.45], [-2.95, 1.25], [-2.6, 0.75], [COLS[0]!, 0.35]))
            : all(cable(0.065, [DRUM[0], 1.0], [-0.3, 1.35], [0.05, 1.0], [JOINT[0] - 0.17, JOINT[1]]), cable(0.065, [DRUM[0] - 0.2, 1.05], [-1.85, 1.3], [-2.1, 1.1], [-2.3, 1.28])),
          blur: 0.02, amount: 0.4, col: "#1c1d20", mat: "rubber",
        },
        ...(on ? [] : [{ shape: at(-2.36, 1.32, 2.6, bx(0, 0, 0.24, 0.13, 0.03)), blur: 0.015, amount: 0.4, col: "#8d9396", mat: "paint" as const }]),
      ],
    },
    {
      name: "concrete blocks", box: [-3.05, -0.45, 3.05, 0.75], seed: 73, z: 0.6, mud: 0.6,
      parts: [
        { shape: all(...COLS.map((x) => bx(x, PY, 1.0, 0.92, 0.05))), blur: 0.03, amount: 0.8, col: "#8b8982", mat: "sack" },
        { shape: all(...COLS.flatMap((x) => [-1, 1].map((k) => bx(x + k * 0.4, PY, 0.09, 0.92, 0.01)))), blur: 0.004, amount: 0.01, col: "#c4c1b4", mat: "paper", wear: 0.42 },
        { shape: all(...COLS.flatMap((x) => [-1, 1].map((k) => bx(x + k * 0.26, PY + 0.33, 0.14, 0.05, 0.02)))), blur: 0.008, amount: 0.25, col: "#54575a", mat: "steel", rust: 0.9 },
      ],
      engrave: all(...COLS.map((x) => outline(x, PY, 0.62, 0.6, 0.03, 0.012))), depth: 0.12,
    },
    {
      name: "cable drum on its stand", box: [DRUM[0] - 0.75, DRUM[1] - 0.75, DRUM[0] + 0.75, DRUM[1] + 0.75], seed: 74, z: 0.6, mud: 0.4,
      parts: [
        { shape: all(bx(DRUM[0] - 0.51, DRUM[1], 0.2, 0.08, 0.02), bx(DRUM[0] + 0.51, DRUM[1], 0.2, 0.08, 0.02), bx(DRUM[0] - 0.56, DRUM[1], 0.07, 0.8, 0.02), bx(DRUM[0] + 0.56, DRUM[1], 0.07, 0.8, 0.02)), blur: 0.012, amount: 0.3, col: "#63676a", mat: "steel", rust: 0.7 },
        { shape: bx(DRUM[0], DRUM[1], 0.72, wound, 0.03), blur: 0.12, amount: 0.9, col: "#25272b", mat: "rubber" },
        { shape: all(bx(DRUM[0] - 0.39, DRUM[1], 0.085, 1.3, 0.02), bx(DRUM[0] + 0.39, DRUM[1], 0.085, 1.3, 0.02)), blur: 0.02, amount: 0.9, col: "#8a744c", mat: "wood" },
      ],
      heightAt: (X, Y) => (Math.abs(X - DRUM[0]) < 0.34 && Math.abs(Y - DRUM[1]) < wound / 2 ? Math.abs(Math.sin((X - DRUM[0]) * 46)) * 0.14 : 0),
    },
    {
      name: "column feet", box: [-2.75, -0.15, 2.8, 0.5], seed: 75, z: 0.3, mud: 0.2,
      parts: [
        { shape: all(...COLS.map((x) => bx(x, PY, 0.36, 0.36, 0.03))), blur: 0.01, amount: 0.3, col: "#5c6063", mat: "steel", rust: 0.6 },
        { shape: all(...COLS.map((x) => el(x, PY, 0.12))), blur: 0.03, amount: 0.7, col: "#868b8e", mat: "steel" },
      ],
    },
    {
      name: "pole-to-pole wire", box: [-2.6, -0.1, 2.6, 0.4], seed: 76, z: 1.5, lift: 1.35,
      parts: [{ shape: cable(0.035, [COLS[0]!, PY], [-1.2, PY + 0.09], [0, PY], [1.2, PY + 0.09], [COLS[2]!, PY]), blur: 0.01, amount: 0.4, col: "#2b2d31", mat: "rubber" }],
    },
    {
      name: "arms", box: [-2.7, -1.2, 2.7, 0.4], seed: 77, z: 1.7, lift: 1.45, mud: 0.1,
      parts: [
        { shape: all(...COLS.map((x) => line(0.1, [x, PY], [x, HY + 0.2]))), blur: 0.03, amount: 0.6, col: "#8d9295", mat: "steel" },
        { shape: all(...COLS.map((x) => el(x, PY, 0.095))), blur: 0.03, amount: 0.5, col: "#a4a9ac", mat: "steel" },
      ],
    },
    // a burning lamp lights the ground under itself: it drops no shadow there
    ...COLS.map((x, i): Group => {
      const lit = s === 2 || (s === 1 && i < 2);
      return {
        name: "lamp head", box: [x - 0.35, -1.85, x + 0.35, -0.8], seed: 78 + i, z: lit ? 0.05 : 1.7, lift: lit ? 0 : 1.45, mud: 0.05,
        parts: [
          { shape: el(x, HY - 0.08, 0.19, 0.36), blur: 0.03, amount: 0.5, col: lit ? "#2c2416" : "#5d666d", mat: "glass" },
          { shape: bx(x, HY + 0.12, 0.23, 0.4, 0.09), blur: 0.04, amount: 0.6, col: "#7a7f82", mat: "steel" },
        ],
        engrave: strokes(0.014, [x - 0.11, HY + 0.04, x + 0.11, HY + 0.04]), depth: 0.2,
      };
    }),
    {
      name: "beacon", box: [BEAC[0] - 0.2, BEAC[1] - 0.2, BEAC[0] + 0.2, BEAC[1] + 0.2], seed: 81, z: 0.25,
      parts: [
        { shape: el(...BEAC, 0.11), blur: 0.01, amount: 0.3, col: "#26282b", mat: "rubber" },
        { shape: el(...BEAC, 0.08), blur: 0.03, amount: 0.4, col: s === 2 ? "#5e4a26" : "#2a1a06", mat: "glass" },
      ],
    },
  ];
}
/** A burning street lamp: the glass under its shell, and its bloom. */
const headLight = (g: G, x: number, rgb: string, k: number): void => {
  halo(g, x, HY - 0.2, 1.15, rgb, 0.55 * k);
  g.save();
  g.globalCompositeOperation = "source-over";
  g.fillStyle = `rgba(${rgb},${k})`;
  g.beginPath();
  g.ellipse(x, HY - 0.25, 0.15, 0.165, 0, 0, TAU);
  g.fill();
  g.fillStyle = `rgba(255,255,255,${0.5 * k})`;
  g.beginPath();
  g.ellipse(x, HY - 0.26, 0.075, 0.09, 0, 0, TAU);
  g.fill();
  g.restore();
};
export const GNC: Look = {
  id: "GN-C", name: "A run of temporary street lamps", w: 11, h: 8.4, groups: gnC,
  pool: (g, s) => {
    if (s === 0) halo(g, ...BEAC, 1.6, AMBER, 0.22);
    if (s === 1) COLS.slice(0, 2).forEach((x) => halo(g, x, HY, 2.5, AMBER, 0.42));
    if (s === 2) COLS.forEach((x) => { halo(g, x, HY, 2.8, LAMPW, 0.5); halo(g, x, HY + 0.6, 2.8, LAMPW, 0.2); });
  },
  glow: (g, s) => {
    if (s < 2) lamp(g, ...BEAC, 0.08, AMBER, 1);
    if (s === 1) COLS.slice(0, 2).forEach((x) => headLight(g, x, AMBER, 1));
    if (s === 2) COLS.forEach((x) => headLight(g, x, WHITE, 1));
  },
};

// ─────────────────────────────── GN-D · the street board ───────────────────────────────
const BW = 2.9;
const BH = 1.9;
/** The map's streets: two avenues, two cross streets (middle, width). */
const AVE: readonly P2[] = [[-0.5, 0.26], [0.5, 0.26]];
const STR: readonly P2[] = [[-0.33, 0.24], [0.35, 0.24]];
/** Pilot lamps along the streets, in the order they come on: from the switch (right side) outward. */
const PILOTS: readonly P2[] = (() => {
  const p: P2[] = [];
  for (const [y] of STR) for (const x of [-1.16, -0.83, -0.5, 0, 0.5, 0.83, 1.16]) p.push([x, y]);
  for (const [x] of AVE) for (const y of [-0.7, 0.01, 0.72]) p.push([x, y]);
  return p.sort((a, b) => Math.hypot(a[0] - 1.6, a[1]) - Math.hypot(b[0] - 1.6, b[1]));
})();
const HOLE: P2 = [-2.0, 1.12];
const cuts = (len: number, s: readonly P2[]): P2[] => {
  const e = [-len / 2, ...s.flatMap(([m, w]) => [m - w / 2, m + w / 2]), len / 2];
  return [0, 2, 4].map((i) => [(e[i]! + e[i + 1]!) / 2, e[i + 1]! - e[i]!]);
};
const BLOCKS = cuts(BW - 0.2, AVE).flatMap(([x, w]) => cuts(BH - 0.2, STR).map(([y, h]) => [x, y, w, h] as const));
function gnD(s: number): Group[] {
  const thrown = s > 0;
  const SX = 1.72;
  return [
    {
      name: "manhole", box: [HOLE[0] - 0.55, HOLE[1] - 0.55, HOLE[0] + 0.55, HOLE[1] + 0.55], seed: 81, z: 0.02, mud: 0.6,
      parts: [
        { shape: el(...HOLE, 0.43), blur: 0.012, amount: 0.3, col: "#5b5f62", mat: "steel", rust: 0.8 },
        { shape: el(...HOLE, 0.34), blur: 0.006, amount: -0.7, col: VOID, mat: "cloth" },
      ],
    },
    {
      name: "manhole cover, dragged aside", box: [HOLE[0] - 1.0, HOLE[1] - 1.25, HOLE[0] + 0.4, HOLE[1] - 0.2], seed: 82, z: 0.08, mud: 0.7,
      parts: [{ shape: el(HOLE[0] - 0.24, HOLE[1] - 0.74, 0.36), blur: 0.012, amount: 0.4, col: "#63676a", mat: "steel", rust: 0.8 }],
      engrave: all(ringS(HOLE[0] - 0.24, HOLE[1] - 0.74, 0.27, 0.025), ringS(HOLE[0] - 0.24, HOLE[1] - 0.74, 0.15, 0.025)), depth: 0.25,
    },
    {
      name: "cables", box: [-2.3, 0.2, 0.2, 1.6], seed: 83, z: 0.06, mud: 0.4,
      parts: [{ shape: all(cable(0.075, [-0.5, 0.6], [-0.75, 1.3], [-1.3, 1.35], [HOLE[0] + 0.27, HOLE[1] + 0.1]), cable(0.075, [-0.75, 0.6], [-1.0, 1.12], [-1.4, 1.12], [HOLE[0] + 0.28, HOLE[1] - 0.05])), blur: 0.02, amount: 0.4, col: "#1c1d20", mat: "rubber" }],
    },
    {
      name: "trestles", box: [-1.3, -1.25, 1.3, 1.25], seed: 84, z: 0.6, mud: 0.6,
      parts: [{ shape: all(...[-0.98, 0.98].flatMap((x) => [bx(x, 0, 0.12, 2.24, 0.01), ...[-1, 1].map((k) => line(0.07, [x - 0.16, k * 1.12], [x + 0.16, k * 1.12]))])), blur: 0.012, amount: 0.4, col: "#7d6a48", mat: "wood" }],
    },
    {
      name: "board: frame, streets, blocks", box: [-1.55, -1.05, 1.55, 1.05], seed: 85, z: 0.95, lift: 0.5, mud: 0.25,
      parts: [
        { shape: bx(0, 0, BW, BH, 0.04), blur: 0.014, amount: 0.7, col: "#666c70", mat: "steel", rust: 0.5 },
        { shape: bx(0, 0, BW - 0.13, BH - 0.13, 0.02), blur: 0.006, amount: -0.2, col: "#14181c", mat: "paint" },
        { shape: all(...BLOCKS.map(([x, y, w, h]) => bx(x, y, w, h, 0.02))), blur: 0.008, amount: 0.34, col: "#7f877f", mat: "paint", rust: 0.35 },
        // roofs of a few buildings on each block, so the plates read as city blocks
        { shape: all(...BLOCKS.flatMap(([x, y, w, h], i) => [bx(x - w * 0.22, y, w * 0.4, h * (0.5 + 0.1 * (i % 3)), 0.01), bx(x + w * 0.24, y + h * 0.08 * ((i % 3) - 1), w * 0.32, h * 0.62, 0.01)])), blur: 0.006, amount: 0.2, col: "#99a097", mat: "paint", rust: 0.3 },
      ],
    },
    {
      name: "lamp sockets", box: [-1.35, -0.9, 1.35, 0.9], seed: 86, z: 0.05,
      parts: [
        { shape: all(...PILOTS.map(([x, y]) => el(x, y, 0.082))), blur: 0.012, amount: 0.4, col: "#8d9295", mat: "steel" },
        { shape: all(...PILOTS.map(([x, y]) => el(x, y, 0.058))), blur: 0.02, amount: 0.3, col: s === 2 ? "#d8d2c0" : "#3b3a35", mat: "glass" },
      ],
    },
    {
      name: "switch box", box: [SX - 0.4, -0.5, SX + 0.35, 0.5], seed: 87, z: 1.0, lift: 0.5, mud: 0.3,
      parts: [
        { shape: bx(SX - 0.02, 0, 0.5, 0.84, 0.03), blur: 0.014, amount: 0.7, col: "#4a5054", mat: "paint", rust: 0.5 },
        { shape: all(bx(SX + 0.02, -0.33, 0.2, 0.08, 0.01), bx(SX + 0.02, 0.33, 0.2, 0.08, 0.01)), blur: 0.008, amount: 0.3, col: "#b07a45", mat: "brass" },
      ],
    },
    {
      name: "lever", box: [SX - 0.6, -0.9, SX + 0.7, 0.9], seed: 88, z: 0.25, mud: 0.05,
      parts: [
        { shape: at(SX + 0.02, 0, thrown ? -Math.PI / 2 : Math.PI / 2, all(bx(0.26, -0.055, 0.6, 0.035, 0.01), bx(0.26, 0.055, 0.6, 0.035, 0.01))), blur: 0.012, amount: 0.5, col: "#c08a52", mat: "brass" },
        { shape: at(SX + 0.02, 0, thrown ? -Math.PI / 2 : Math.PI / 2, bx(0.62, 0, 0.14, 0.34, 0.06)), blur: 0.03, amount: 0.7, col: "#1e2023", mat: "rubber" },
        { shape: el(SX + 0.02, 0, 0.1), blur: 0.02, amount: 0.5, col: "#92979a", mat: "steel" },
      ],
    },
  ];
}
const pilot = (g: G, [x, y]: P2, rgb: string, k: number): void => {
  halo(g, x, y, 0.34, rgb, 0.45 * k);
  lamp(g, x, y, 0.066, rgb, k);
};
export const GND: Look = {
  id: "GN-D", name: "The street board", w: 8, h: 6.6, groups: gnD,
  pool: (g, s) => {
    if (s === 0) halo(g, 1.5, 0, 1.6, AMBER, 0.2);
    if (s === 1) halo(g, 0.4, 0, 2.6, AMBER, 0.34);
    if (s === 2) halo(g, 0, 0, 3.1, LAMPW, 0.5);
  },
  glow: (g, s) => {
    if (s === 0) { halo(g, ...PILOTS[0]!, 0.7, AMBER, 0.5); lamp(g, ...PILOTS[0]!, 0.075, AMBER, 1); }
    if (s === 1) PILOTS.slice(0, Math.round(PILOTS.length * 0.62)).forEach((p) => pilot(g, p, AMBER, 0.95));
    if (s === 2) { halo(g, 0, 0, 1.9, LAMPW, 0.16); PILOTS.forEach((p) => pilot(g, p, WHITE, 1)); }
  },
};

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
          if (Math.abs(x) > 0.36) (i + j) % 2 ? strokes(0.02, [x - 0.04, yy - 0.04, x + 0.04, yy + 0.04])(g) : strokes(0.02, [x - 0.04, yy + 0.04, x + 0.04, yy - 0.04])(g);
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
export const GNE: Look = {
  id: "GN-E", name: "The transformer vault", w: 8, h: 7, groups: gnE,
  pool: (g, s) => {
    if (s === 0) halo(g, -1.96, -0.8, 1.6, AMBER, 0.2);
    if (s === 1) halo(g, -0.4, 0, 2.9, AMBER, 0.36);
    if (s === 2) halo(g, -0.2, 0, 3.3, LAMPW, 0.55);
  },
  glow: (g, s) => {
    if (s < 2) lamp(g, -1.96, -0.78, 0.08, AMBER, 1);
    if (s === 1) COIL.slice(0, 2).forEach((x) => coilLight(g, x, AMBER, 1));
    if (s === 2) { halo(g, -0.3, 0, 2.2, LAMPW, 0.2); COIL.forEach((x) => coilLight(g, x, WHITE, 1)); }
  },
};
