/**
 * Story 14.5, look proposals for the side objective's props: Generator (GN-A, GN-B), Ammo truck (AT-A, AT-B), Radio
 * (RD-A, RD-B), each idle (0), being held (1) and done (2), and the hold area they share (`drawHoldArea`).
 *
 * THE GROUP'S ONE IDEA: "somebody left this job half finished". Idle, the thing is parked, closed or folded, with one amber
 * lamp blinking on it. Held, the crew's work goes on: it opens up and its amber work lamps burn. Done, the amber is OUT and
 * the promised thing is there, under the warm white of the streetlights. So the state is told twice, by shape and by lamp:
 *   amber blinking = you can use it · amber steady = it is working · warm white, no amber, no ring = finished.
 * No red (danger), no green (supply smoke, med station), no text. One light, upper left; only the lamps glow.
 *
 * GN-A · mobile light tower. Idea: "a road crew's light trailer: switch it on and there is light". 2 m canopy on a road trailer,
 *   four outriggers. Layers, bottom to top:
 *     1 outriggers + pads (on the asphalt)       2 wheels (carry the body, so under it)     3 drawbar (bolted under the canopy's nose)
 *     4 mudguards (over the wheels)              5 canopy: grille, doors, exhaust (sits on the frame)
 *     6 mast: folded, a tube lying along the roof / raised, seen end-on in its socket       7 lamp bar + 4 heads (top of the mast)
 *     8 beacon (on its own stalk at the canopy's edge). Held: mast up, two heads warming, beacon steady. Done: four heads blaze.
 * GN-B · open diesel set wired into the street cabinet. Idea: "the street's lamp circuit, hot-wired to an engine". 2.3 m skid.
 *     1 cables (lie on the ground, go UNDER the skid and INTO the cabinet)   2 skid rails, fuel tank   3 radiator, engine block, alternator
 *     4 rocker cover, exhaust pipe + silencer, air filter, control box (bolted on top of 3)   5 cabinet box, its busbars, its open door
 *     (the door hangs outside the box). Held: cables plugged, controls lit amber, exhaust haze. Done: the cabinet's lamp burns white.
 * AT-A · army cargo truck. Idea: "the ammo is under the tarp". 6.6 × 2.4 m bonneted 6×6. Layers:
 *     1 wheels (only their edges show)   2 chassis + bumper   3 bonnet, wings, cab floor   4 bed floor   5 crates and cans (stand on the
 *     floor)   6 side boards (stand higher than the floor, outside the crates)   7 hoops (span the bed over the crates)   8 tarp (over the
 *     hoops) and its roll   9 cab roof, mirrors, lamps. Idle: tarp shut. Held: rolled half way. Done: open, lids off, brass showing.
 * AT-B · armoured police truck. Idea: "a rolling strongroom, unloaded from its back doors". 5.6 × 2.3 m. Layers:
 *     1 wheels   2 crates on the ground (behind the doors)   3 tail step   4 hull with bonnet and glass   5 back doors
 *     (hinged on the hull's edge, over the step)   6 roof plate   7 stencil, hatch, rails, light bar (bolted on the roof).
 * RD-A · army radio table. Idea: "an abandoned drop-zone post". 1.5 m folding table + 1.1 m petal dish on a tripod. Layers:
 *     1 drop-zone panel (cloth, on the asphalt; rolled up until done)   2 cable   3 stool   4 table top (hides its legs)   5 map (paper, under
 *     the set's corner)   6 radio set, lantern, headset (stand on the table)   7 dish tripod   8 dish   9 feed (held in front of the dish).
 *     Held: set lit amber, lantern on. Done: the white cloth T laid out = "drop here", set lit white.
 * RD-B · radio case and beam aerial. Idea: "a rescue team's kit unpacked on the kerb". Hard case 0.95 m, 2 m Yagi on a tripod. Layers:
 *     1 guy ropes, coax (ground)   2 four marker lamps (ground; in the case until done)   3 case tray, 4 radio + battery (in the foam)
 *     5 lid (hinged, leaning back)   6 tripod, sandbag on its foot   7 boom   8 elements (clamped on the boom).
 *     Idle: aerial folded along its boom. Held: spread, set lit amber. Done: four white lamps mark the landing square.
 */
import { AMBER, LAMPW, all, at, bx, cable, el, halo, lamp, line, panel, poly, ringS, type Group, type Look, type Part, type Shape } from "./kit";
import { fbm, type G } from "../../../../apps/client/src/render/city/lootObjects";

const TAU = Math.PI * 2;
const row = (n: number, f: (i: number) => Shape): Shape => all(...Array.from({ length: n }, (_, i) => f(i)));
const strokes = (w: number, ...s: readonly (readonly [number, number, number, number])[]): Shape => (g) => {
  g.lineWidth = w;
  g.beginPath();
  for (const [a, b, c, d] of s) {
    g.moveTo(a, b);
    g.lineTo(c, d);
  }
  g.stroke();
};
const outline = (x: number, y: number, w: number, h: number, r: number, lw: number): Shape => (g) => {
  g.lineWidth = lw;
  g.beginPath();
  g.roundRect(x - w / 2, y - h / 2, w, h, r);
  g.stroke();
};
/** Tyre seen from above: tread blocks across it. */
const tyre = (name: string, seed: number, list: readonly (readonly [number, number, number, number])[], box: Group["box"], z = 0.5): Group => ({
  name, box, seed, z, mud: 0.9,
  parts: [{ shape: all(...list.map(([x, y, l, w]) => bx(x, y, l, w, 0.05))), blur: 0.03, amount: 0.6, col: "#1b1c1e", mat: "rubber" }],
  engrave: (g) => list.forEach(([x, y, l, w]) => { for (let u = -l / 2 + 0.05; u < l / 2; u += 0.085) strokes(0.02, [x + u, y - w / 2, x + u, y + w / 2])(g); }),
});
/** The ammo stencil: three rounds side by side, nose up on the screen, `h` tall. Real load marks, and readable without a word. */
const rounds = (x: number, y: number, h: number, n = 3): Shape => row(n, (i) => {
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
function crate(x: number, y: number, l: number, w: number, a: number, open: boolean, seed: number): Group {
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
const lid = (x: number, y: number, l: number, w: number, a: number, seed: number): Group => ({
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

// ─────────────────────────────── GN-A · mobile light tower ───────────────────────────────
const YEL = "#9c7a2c";
const HEADS: readonly (readonly [number, number, number])[] = [[0.62, -0.72, -0.35], [0.62, -0.26, -0.12], [0.62, 0.26, 0.12], [0.62, 0.72, 0.35]];
function gnA(s: number): Group[] {
  const up = s > 0;
  const g: Group[] = [
    {
      name: "outriggers", box: [-1.35, -1.4, 1.35, 1.4], seed: 11, z: 0.18, mud: 0.7,
      parts: [
        { shape: all(...[-0.82, 0.82].flatMap((x) => [-1, 1].map((k) => line(0.085, [x, k * 0.4], [x, k * 1.18])))), blur: 0.015, amount: 0.4, col: "#6d7072", mat: "steel", rust: 0.7 },
        { shape: all(...[-0.82, 0.82].flatMap((x) => [-1, 1].map((k) => bx(x, k * 1.2, 0.27, 0.27, 0.03)))), blur: 0.012, amount: 0.25, col: "#54575a", mat: "steel", rust: 0.8 },
        { shape: all(...[-0.82, 0.82].flatMap((x) => [-1, 1].map((k) => el(x, k * 1.2, 0.06)))), blur: 0.012, amount: 0.4, col: "#8d9193", mat: "steel" },
      ],
    },
    tyre("wheels", 12, [[-0.1, -0.68, 0.62, 0.2], [-0.1, 0.68, 0.62, 0.2]], [-0.5, -0.82, 0.3, 0.82]),
    {
      name: "drawbar", box: [0.85, -0.45, 2.15, 0.45], seed: 13, z: 0.4, lift: 0.25, mud: 0.5,
      parts: [
        { shape: all(line(0.085, [0.95, -0.36], [1.78, 0]), line(0.085, [0.95, 0.36], [1.78, 0]), line(0.1, [1.7, 0], [1.98, 0])), blur: 0.018, amount: 0.45, col: "#4b4d50", mat: "steel", rust: 0.7 },
        { shape: el(2.0, 0, 0.075), blur: 0.02, amount: 0.4, col: "#7d8184", mat: "steel" },
        { shape: all(bx(1.62, 0.17, 0.12, 0.24, 0.04), el(1.62, 0.05, 0.05)), blur: 0.012, amount: 0.3, col: "#24262a", mat: "rubber" },
      ],
    },
    {
      name: "mudguards", box: [-0.6, -0.86, 0.4, 0.86], seed: 14, z: 0.6, mud: 0.8,
      parts: [{ shape: all(bx(-0.1, -0.66, 0.76, 0.2, 0.05), bx(-0.1, 0.66, 0.76, 0.2, 0.05)), blur: 0.03, amount: 0.4, col: "#2c2e31", mat: "paint", rust: 0.5 }],
    },
    {
      name: "canopy", box: [-1.12, -0.64, 1.12, 0.64], seed: 15, z: 1.25, mud: 0.45,
      parts: [
        { shape: bx(0, 0, 2.1, 1.16, 0.07), blur: 0.03, amount: 0.9, col: YEL, mat: "paint", rust: 0.5 },
        { shape: bx(-0.84, 0, 0.3, 0.92, 0.02), blur: 0.006, amount: -0.12, col: "#1a1b1d", mat: "steel" },
        { shape: row(6, (i) => bx(-0.945 + i * 0.043, 0, 0.018, 0.88, 0)), blur: 0.004, amount: 0.1, col: "#55585a", mat: "steel" },
        { shape: bx(0.62, 0, 0.36, 0.36, 0.02), blur: 0.01, amount: 0.1, col: "#3b3d40", mat: "steel" },
        { shape: all(el(-0.46, 0.37, 0.085), el(-0.12, 0.38, 0.05)), blur: 0.012, amount: 0.3, col: "#4a3a30", mat: "steel", rust: 1 },
        { shape: el(-0.46, 0.37, 0.05), blur: 0.006, amount: -0.4, col: "#090909", mat: "cloth" },
        { shape: bx(0.17, 0.42, 0.26, 0.2, 0.015), blur: 0.006, amount: 0.05, col: s === 0 ? "#22252a" : "#2c3138", mat: "glass" },
      ],
      engrave: all(strokes(0.014, [-0.62, -0.54, -0.62, 0.54], [0.36, -0.54, 0.36, 0.54], [-0.62, -0.38, 0.36, -0.38]), outline(-0.13, 0.12, 0.8, 0.34, 0.03, 0.012)),
      depth: 0.22,
    },
  ];
  g.push(
    up
      ? {
          name: "mast (raised, end-on)", box: [0.4, -0.2, 0.84, 0.2], seed: 16, z: 1.6, mud: 0.1,
          parts: [
            { shape: bx(0.62, 0, 0.22, 0.22, 0.02), blur: 0.012, amount: 0.5, col: "#7f8385", mat: "steel" },
            { shape: bx(0.62, 0, 0.13, 0.13, 0.015), blur: 0.01, amount: 0.4, col: "#a6abad", mat: "steel" },
          ],
        }
      : {
          name: "mast (folded on the roof)", box: [-1.3, -0.2, 0.84, 0.2], seed: 16, z: 0.24, lift: 0.08, mud: 0.2,
          parts: [
            { shape: bx(-0.2, 0, 1.74, 0.2, 0.02), blur: 0.02, amount: 0.5, col: "#74787a", mat: "steel", rust: 0.4 },
            { shape: bx(-0.42, 0, 1.5, 0.12, 0.015), blur: 0.012, amount: 0.3, col: "#9ba0a2", mat: "steel" },
            { shape: all(bx(0.62, 0, 0.12, 0.32, 0.02), bx(-0.3, 0, 0.07, 0.3, 0.01)), blur: 0.01, amount: 0.3, col: "#494c4f", mat: "steel" },
          ],
        },
  );
  // the lamp bar: at the raised mast's head, or hanging over the tail while the mast is folded
  const hx = up ? 0 : -1.82;
  g.push({
    name: "lamp bar + heads", box: [0.28 + hx, -1.02, 0.98 + hx, 1.02], seed: 17, z: up ? 1.0 : 0.5, lift: up ? 0.6 : 0.2, mud: 0.05,
    parts: [
      { shape: bx(0.62 + hx, 0, 0.09, 1.72, 0.02), blur: 0.012, amount: 0.4, col: "#5d6163", mat: "steel" },
      { shape: all(...HEADS.map(([x, y, a]) => at(x + hx, y, up ? a : 0, bx(0.03, 0, 0.42, 0.36, 0.04)))), blur: 0.018, amount: 0.5, col: "#34373a", mat: "paint" },
      { shape: all(...HEADS.map(([x, y, a]) => at(x + hx, y, up ? a : 0, bx(0.06, 0, 0.3, 0.28, 0.03)))), blur: 0.008, amount: -0.05, col: s === 2 ? "#d8d2c0" : "#77818a", mat: "glass" },
    ],
    engrave: all(...HEADS.map(([x, y, a]) => at(x + hx, y, up ? a : 0, strokes(0.012, [-0.02, -0.14, -0.02, 0.14], [0.08, -0.14, 0.08, 0.14], [-0.09, 0, 0.21, 0])))), depth: 0.12,
  });
  g.push({
    name: "beacon", box: [-0.86, -0.62, -0.5, -0.28], seed: 18, z: 0.25,
    parts: [
      { shape: el(-0.68, -0.45, 0.1), blur: 0.01, amount: 0.3, col: "#26282b", mat: "rubber" },
      { shape: el(-0.68, -0.45, 0.075), blur: 0.03, amount: 0.4, col: s === 2 ? "#5e4a26" : "#2a1a06", mat: "glass" },
    ],
  });
  return g;
}
const GNA: Look = {
  id: "GN-A", name: "Mobile light tower", w: 7.6, h: 7.2, groups: gnA,
  pool: (g, s) => {
    if (s === 2) for (const [x, y] of [[1.5, -1.5], [1.7, -0.4], [1.7, 0.4], [1.5, 1.5]] as const) halo(g, x, y, 2.0, LAMPW, 0.34);
    if (s === 2) halo(g, 0.6, 0, 3.0, LAMPW, 0.3);
    if (s === 1) halo(g, -0.4, -0.3, 2.4, AMBER, 0.3);
    if (s === 0) halo(g, -0.68, -0.6, 1.5, AMBER, 0.2);
  },
  glow: (g, s) => {
    if (s < 2) lamp(g, -0.68, -0.45, 0.075, AMBER, s === 0 ? 0.9 : 1);
    if (s === 1) {
      panel(g, 0.17, 0.42, 0.2, 0.14, AMBER, 0.75, 3);
      HEADS.slice(1, 3).forEach(([x, y, a]) => at(x, y, a, (q) => panel(q, 0.06, 0, 0.28, 0.26, AMBER, 0.6, 3))(g));
    }
    if (s === 2) {
      HEADS.forEach(([x, y, a]) => at(x, y, a, (q) => panel(q, 0.06, 0, 0.3, 0.28, "255,240,214", 1, 5.5))(g));
      panel(g, 0.17, 0.42, 0.2, 0.14, LAMPW, 0.5, 2);
    }
  },
};

// ─────────────────────────────── GN-B · diesel set wired into the street cabinet ───────────────────────────────
function gnB(s: number): Group[] {
  const on = s > 0;
  const CX = 1.72;
  const CY = -0.62;
  return [
    {
      name: "cables", box: [0.2, -1.3, 2.4, 1.4], seed: 20, z: 0.05, mud: 0.5,
      parts: [{
        shape: on
          ? all(cable(0.06, [0.7, 0.1], [1.35, 0.35], [1.35, -0.3], [CX, CY + 0.1]), cable(0.06, [0.7, 0.18], [1.55, 0.6], [1.55, -0.2], [CX + 0.08, CY + 0.1]), cable(0.06, [0.7, 0.26], [1.75, 0.85], [1.8, -0.1], [CX + 0.16, CY + 0.1]))
          : all(ringS(1.5, 0.72, 0.3, 0.06), ringS(1.53, 0.7, 0.22, 0.06), ringS(1.48, 0.74, 0.37, 0.055), cable(0.06, [0.7, 0.2], [1.0, 0.45], [1.22, 0.55]), cable(0.06, [1.78, 0.5], [2.0, 0.3], [1.92, 0.1])),
        blur: 0.02, amount: 0.4, col: "#17181a", mat: "rubber",
      }],
    },
    {
      name: "skid + fuel tank", box: [-1.35, -0.62, 1.1, 0.62], seed: 21, z: 0.35, mud: 0.6,
      parts: [
        { shape: all(bx(-0.12, -0.47, 2.34, 0.13, 0.01), bx(-0.12, 0.47, 2.34, 0.13, 0.01), bx(-1.2, 0, 0.12, 1.0, 0.01), bx(0.96, 0, 0.12, 1.0, 0.01)), blur: 0.012, amount: 0.5, col: "#5a4a22", mat: "paint", rust: 0.8 },
        { shape: bx(-0.12, 0, 2.05, 0.8, 0.03), blur: 0.02, amount: 0.3, col: "#26282b", mat: "paint", rust: 0.4 },
      ],
    },
    {
      name: "radiator, block, alternator", box: [-1.28, -0.5, 1.0, 0.5], seed: 22, z: 1.0, lift: 0.1, mud: 0.3,
      parts: [
        { shape: bx(-1.08, 0, 0.2, 0.9, 0.02), blur: 0.012, amount: 0.8, col: "#1d1f21", mat: "paint" },
        { shape: bx(-0.9, 0, 0.18, 0.74, 0.05), blur: 0.03, amount: 0.4, col: "#33363a", mat: "paint" },
        { shape: bx(-0.34, 0, 0.98, 0.5, 0.03), blur: 0.03, amount: 0.7, col: "#2f5a63", mat: "paint", rust: 0.6 },
        { shape: all(bx(0.17, 0, 0.12, 0.62, 0.05), bx(0.46, 0, 0.5, 0.56, 0.08)), blur: 0.09, amount: 0.9, col: "#6d7274", mat: "paint", rust: 0.3 },
      ],
      engrave: all(strokes(0.014, ...[0.3, 0.38, 0.46, 0.54, 0.62].map((x) => [x, -0.24, x, 0.24] as const)), strokes(0.02, [-1.08, -0.4, -1.08, 0.4])), depth: 0.22,
    },
    {
      name: "bolted on top", box: [-1.05, -0.62, 1.05, 0.66], seed: 23, z: 0.3, mud: 0.2,
      parts: [
        { shape: bx(-0.34, -0.05, 0.84, 0.24, 0.05), blur: 0.03, amount: 0.5, col: "#3c6e78", mat: "paint", rust: 0.4 },
        { shape: row(4, (i) => el(-0.64 + i * 0.2, -0.05, 0.035)), blur: 0.01, amount: 0.25, col: "#a3a8aa", mat: "steel" },
        { shape: all(line(0.09, [-0.7, 0.24], [0.02, 0.24]), row(4, (i) => line(0.06, [-0.64 + i * 0.2, 0.12], [-0.64 + i * 0.2, 0.24]))), blur: 0.025, amount: 0.4, col: "#6b4530", mat: "steel", rust: 1 },
        { shape: bx(-0.4, 0.44, 0.8, 0.22, 0.1), blur: 0.06, amount: 0.9, col: "#55402f", mat: "steel", rust: 0.9 },
        { shape: el(-0.88, 0.44, 0.07), blur: 0.01, amount: 0.4, col: "#3a2b22", mat: "steel" },
        { shape: el(-0.88, 0.44, 0.042), blur: 0.005, amount: -0.4, col: "#070707", mat: "cloth" },
        { shape: bx(-0.42, -0.42, 0.44, 0.25, 0.11), blur: 0.06, amount: 0.9, col: "#a9a596", mat: "paint" },
        { shape: bx(-0.1, -0.36, 0.22, 0.1, 0.03), blur: 0.02, amount: 0.3, col: "#1d1f21", mat: "rubber" },
        { shape: bx(0.8, 0, 0.32, 0.62, 0.02), blur: 0.012, amount: 0.5, col: YEL, mat: "paint", rust: 0.4 },
        { shape: bx(0.82, 0, 0.22, 0.48, 0.01), blur: 0.005, amount: -0.08, col: "#1b1e22", mat: "glass" },
      ],
    },
    {
      name: "street cabinet", box: [CX - 0.5, CY - 0.36, CX + 0.5, CY + 0.36], seed: 24, z: 1.2, mud: 0.4,
      parts: [
        { shape: bx(CX, CY, 0.86, 0.5, 0.02), blur: 0.012, amount: 0.9, col: "#7e858a", mat: "paint", rust: 0.4 },
        { shape: bx(CX, CY + 0.05, 0.74, 0.34, 0.01), blur: 0.006, amount: -0.7, col: "#101214", mat: "paint" },
        { shape: row(3, (i) => bx(CX - 0.2 + i * 0.2, CY + 0.04, 0.05, 0.28, 0.005)), blur: 0.006, amount: 0.35, col: "#b07a45", mat: "brass" },
      ],
    },
    {
      name: "cabinet door (open)", box: [CX - 0.62, CY + 0.12, CX - 0.24, CY + 1.0], seed: 25, z: 1.2, mud: 0.4,
      parts: [{ shape: at(CX - 0.43, CY + 0.25, 0.12, bx(0, 0.32, 0.055, 0.66, 0.01)), blur: 0.008, amount: 0.6, col: "#8d9499", mat: "paint", rust: 0.3 }],
    },
  ];
}
const GNB: Look = {
  id: "GN-B", name: "Diesel set wired into the street cabinet", w: 8.6, h: 5.8, groups: gnB,
  pool: (g, s) => {
    if (s === 0) halo(g, 0.95, 0.2, 1.3, AMBER, 0.2);
    if (s === 1) halo(g, 0.9, 0.3, 2.1, AMBER, 0.32);
    if (s === 2) { halo(g, 1.72, -0.2, 2.5, LAMPW, 0.45); halo(g, 0.8, 0.4, 1.7, LAMPW, 0.25); }
  },
  glow: (g, s) => {
    if (s === 0) lamp(g, 0.82, -0.14, 0.055, AMBER, 0.9);
    if (s === 1) { panel(g, 0.82, 0, 0.18, 0.42, AMBER, 0.85, 4); lamp(g, 1.72, -0.72, 0.05, AMBER, 0.9); }
    if (s === 2) { panel(g, 1.72, -0.57, 0.7, 0.28, "255,240,214", 0.85, 3.6); panel(g, 0.82, 0, 0.18, 0.42, LAMPW, 0.7, 2.5); }
    if (s > 0) { // exhaust haze: grey, drifting down-wind from the pipe
      for (let i = 0; i < 5; i++) halo(g, -1.0 - i * 0.2, 0.5 + i * 0.1, 0.16 + i * 0.09, "120,122,128", 0.3 - i * 0.045);
    }
  },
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
const ATA: Look = {
  id: "AT-A", name: "Army cargo truck", w: 9, h: 5.8, groups: atA,
  pool: (g, s) => {
    if (s === 0) for (const k of [-1, 1]) halo(g, 0.98, k * 1.2, 1.1, AMBER, 0.22);
    if (s === 1) for (const k of [-1, 1]) { halo(g, 0.98, k * 1.3, 1.5, AMBER, 0.35); halo(g, -3.4, k * 0.9, 1.0, AMBER, 0.35); }
    if (s === 2) halo(g, -1.6, 0, 2.6, LAMPW, 0.4);
  },
  glow: (g, s) => {
    if (s === 0) for (const k of [-1, 1]) lamp(g, 0.98, k * 0.86, 0.075, AMBER, 0.9);
    if (s === 1) {
      for (const k of [-1, 1]) { lamp(g, 0.98, k * 0.86, 0.085, AMBER, 1); lamp(g, -3.32, k * 0.95, 0.06, AMBER, 1); }
      halo(g, -2.3, 0, 1.5, AMBER, 0.3);
    }
    if (s === 2) { // the bed's load lamps, on the cab's back
      for (const k of [-1, 1]) lamp(g, 0.7, k * 0.5, 0.07, LAMPW, 1);
      halo(g, -0.9, 0, 2.0, LAMPW, 0.42);
      halo(g, -2.3, 0, 1.4, LAMPW, 0.25);
    }
  },
};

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
const ATB: Look = {
  id: "AT-B", name: "Armoured police truck", w: 9.4, h: 4.8, groups: atB,
  pool: (g, s) => {
    if (s === 0) halo(g, 1.7, -0.9, 1.3, AMBER, 0.2);
    if (s === 1) { halo(g, 1.7, 0, 2.2, AMBER, 0.4); halo(g, -2.6, 0, 1.6, AMBER, 0.4); }
    if (s === 2) halo(g, -2.7, 0, 1.9, LAMPW, 0.6);
  },
  glow: (g, s) => {
    if (s === 0) panel(g, 1.7, -0.52, 0.12, 0.36, AMBER, 0.85, 4);
    if (s === 1) { for (const k of [-1, 1]) panel(g, 1.7, k * 0.52, 0.13, 0.38, AMBER, 1, 5); halo(g, -2.4, 0, 1.1, AMBER, 0.35); }
    if (s === 2) { panel(g, -2.0, 0, 0.05, 1.5, "255,240,214", 0.85, 1.2); halo(g, -2.6, 0.05, 1.5, LAMPW, 0.5); }
  },
};

// ─────────────────────────────── RD-A · army radio table and petal dish ───────────────────────────────
const DX = 1.12;
const DY = -0.35;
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
const RDA: Look = {
  id: "RD-A", name: "Army radio table and dish", w: 5.4, h: 6.8, groups: rdA,
  pool: (g, s) => {
    if (s === 0) halo(g, 0.9, -0.2, 1.1, AMBER, 0.2);
    if (s === 1) halo(g, 0.2, 0.1, 2.0, AMBER, 0.42);
    if (s === 2) halo(g, 0.1, 0.8, 2.5, LAMPW, 0.42);
  },
  glow: (g, s) => {
    if (s === 0) lamp(g, DX, DY, 0.055, AMBER, 0.9);
    if (s === 1) { lamp(g, DX, DY, 0.075, AMBER, 1); panel(g, -0.22, -0.24, 0.28, 0.13, AMBER, 0.95, 4); lamp(g, 0.31, -0.36, 0.07, AMBER, 1); }
    if (s === 2) { panel(g, -0.22, -0.24, 0.28, 0.13, LAMPW, 0.8, 3); lamp(g, 0.31, -0.36, 0.07, LAMPW, 1); halo(g, 0, 1.3, 1.5, LAMPW, 0.28); }
  },
};

// ─────────────────────────────── RD-B · radio case and beam aerial ───────────────────────────────
const MARKS: readonly (readonly [number, number])[] = [[-1.55, -1.45], [1.55, -1.45], [1.55, 1.45], [-1.55, 1.45]];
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
      name: "marker lamps", box: [-1.8, -1.7, 1.8, 1.7], seed: 71, z: 0.12, mud: 0.2,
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
const RDB: Look = {
  id: "RD-B", name: "Radio case and beam aerial", w: 5.4, h: 5.4, groups: rdB,
  pool: (g, s) => {
    if (s === 0) halo(g, -0.8, 0.2, 1.1, AMBER, 0.2);
    if (s === 1) halo(g, -0.5, 0.1, 2.0, AMBER, 0.42);
    if (s === 2) MARKS.forEach(([x, y]) => halo(g, x, y, 1.1, LAMPW, 0.5));
  },
  glow: (g, s) => {
    if (s === 0) lamp(g, -0.5, 0.0, 0.055, AMBER, 0.9);
    if (s === 1) { panel(g, -0.97, 0.01, 0.3, 0.15, AMBER, 0.95, 4); lamp(g, -0.5, 0.0, 0.07, AMBER, 1); lamp(g, 0.86, 0.1, 0.065, AMBER, 1); }
    if (s === 2) { MARKS.forEach(([x, y]) => lamp(g, x, y, 0.1, "255,240,214", 1)); panel(g, -0.97, 0.01, 0.3, 0.15, LAMPW, 0.7, 2.5); }
  },
};

export const TAKES: readonly Look[] = [GNA, GNB, ATA, ATB, RDA, RDB];

// ─────────────────────────────── the hold area, the same for all three ───────────────────────────────
/** PROPOSAL: a survivor's centre within 4 m of the prop's middle holds it (8 m across: ~⅓ of a phone's view, 0.3 m (AT-B) to 0.6 m (AT-A) past the trucks' bumpers). */
export const HOLD_R = 4;
/**
 * A ring of ground dashes, ONE PER SECOND of the job (20 or 30), like a clock: they light amber clockwise from the top as the
 * hold runs, so the ring is both "stand in here" and "this much left". Idle: all dashes faint. Held: the done ones bright
 * with a soft inner band, the current one half lit, a faint amber wash inside. Done: all flash warm white once (0.4 s), then the ring goes.
 * Lies on the ground: over the asphalt, UNDER the prop, survivors and zombies. `u`: progress 0–1, `on`: someone holds it.
 */
export function drawHoldArea(g: G, seconds: number, u: number, on: boolean): void {
  const R = HOLD_R;
  if (on) {
    const q = g.createRadialGradient(0, 0, R * 0.55, 0, 0, R);
    q.addColorStop(0, `rgba(${AMBER},0)`);
    q.addColorStop(1, `rgba(${AMBER},0.13)`);
    g.fillStyle = q;
    g.beginPath();
    g.arc(0, 0, R, 0, TAU);
    g.fill();
  }
  const gap = 0.16 / R;
  const lit = u * seconds;
  for (let i = 0; i < seconds; i++) {
    const a0 = -Math.PI / 2 + (i / seconds) * TAU + gap / 2;
    const span = TAU / seconds - gap;
    const arc = (r: number, w: number, a: number, k = 1): void => {
      g.strokeStyle = `rgba(${AMBER},${a})`;
      g.lineWidth = w;
      g.beginPath();
      g.arc(0, 0, r, a0, a0 + span * k);
      g.stroke();
    };
    arc(R - 0.04, 0.07, on ? 0.3 : 0.42);
    const k = Math.max(0, Math.min(1, lit - i));
    if (k > 0) {
      arc(R - 0.07, 0.14, 0.95, k);
      arc(R - 0.26, 0.26, 0.16, k);
    }
  }
}
