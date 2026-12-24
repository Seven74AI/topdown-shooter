/**
 * Story 14.6: the turrets' drawings, ported as they are from the approved plan (`docs/art/14-6/src/basic.ts`, `smart.ts`; picks
 * BT-A the drum lid, BT-B the patrol car, ST-A the camera, ST-B the TV dish; designer 2026-12-24). Metres, origin = the middle of the
 * 1 x 1 m footprint, +u = where the gun points, +v = the gun's right. Drawn with the relief kit the side objectives use
 * (`objectiveKit.ts`), so every moving part is drawn AT its angle and lit there (upper left), never as a turned picture.
 *
 * What lies on what, bottom to top:
 * BT-A: pallet stringers, boards, steel plate, bolts, turntable | barrel (from UNDER the lid) | lid, cheeks.
 * BT-B: crossed planks, tyre, concrete, wiper motor, fan belt | cradle, shield | magazines, rifle (IN the shield's notch), top cover.
 * The smart part stands on a bracket at the back left of the part that TURNS (`MOUNT`), so the barrel can never pass under or over
 * it; its cable comes out of the hollow pin and plugs into the gun, so it never winds up.
 * DAMAGE: claws and blows. 1 = raked, 2 = one big thing broken per layer. The gun stays straight: it still works.
 */
import { all, at, bx, cable, el, halo, line, poly, ringS, strokes, type Box, type Group, type Part, type Shape } from "./objectiveKit";
import type { G } from "./lootObjects";

export type Hurt = 0 | 1 | 2;
interface Basic {
  /** `low` and `mid`: the foot. `top`: what turns. */
  readonly layers: (a: number, h: Hurt) => { low: Group[]; mid: Group[]; top: Group[] };
}
export const CYAN = "111,227,255";
const P = (shape: Shape, blur: number, amount: number, col: string, mat: Part["mat"] = "paint", o: Partial<Part> = {}): Part => ({ shape, blur, amount, col, mat, ...o });
const FULL: Box = [-1, -1, 1, 1];
const D = Math.PI / 180;
const when = (c: boolean, ...s: Shape[]): Shape[] => (c ? s : []);
/** Three claw marks: deep where the claw lands, thin where it leaves, no two the same. */
const claw = (x: number, y: number, len: number, w: number, bend: number): Shape => (g) => {
  g.beginPath();
  g.moveTo(x - len * 0.5, y);
  g.quadraticCurveTo(x - len * 0.2, y - w + bend, x + len * 0.5, y + bend * 2);
  g.quadraticCurveTo(x - len * 0.2, y + w + bend, x - len * 0.5, y);
  g.fill();
};
const rake = (x: number, y: number, a: number, len: number, gap: number, w: number): Shape => at(x, y, a, all(claw(-len * 0.04, -gap, len * 0.8, w * 0.75, -0.004), claw(0, 0, len * 1.1, w, 0.003), claw(len * 0.07, gap * 1.1, len * 0.7, w * 0.7, 0.006)));

// ─── BT-A ───
const BOARDS: readonly (readonly [number, number, number, string])[] = [[-0.405, 0.185, 0.004, "#7d6145"], [-0.2, 0.17, -0.006, "#6d533a"], [0, 0.175, 0.005, "#86694a"], [0.2, 0.17, -0.003, "#74593d"], [0.405, 0.185, 0.003, "#7f6346"]];
const BT_A: Basic = {
  layers: (a, h) => {
    const T = (f: Shape): Shape => at(0, 0, a, f);
    const boards = BOARDS.flatMap(([x, w, dy, col], i): Part[] => {
      const l = x - w / 2, r = x + w / 2;
      const o = { rust: 0 };
      // bad: the right board is bitten off half way, the left one has lost its lower end
      if (h === 2 && i === 4) return [P(poly([l, -0.495], [r, -0.495], [r, -0.2], [r - 0.05, -0.13], [r - 0.08, -0.22], [l + 0.04, -0.1], [l, -0.17]), 0.012, 0.4, col, "wood", o), P(at(0.425, 0.3, 0.13, poly([-0.09, -0.12], [-0.02, -0.2], [0.02, -0.08], [0.08, -0.16], [0.08, 0.17], [-0.09, 0.17])), 0.012, 0.4, col, "wood", o)];
      if (h === 2 && i === 0) return [P(poly([l, -0.49], [r, -0.49], [r, 0.4], [r - 0.06, 0.31], [r - 0.09, 0.38], [l + 0.03, 0.24], [l, 0.3]), 0.012, 0.4, col, "wood", o)];
      if (h === 1 && i === 4) return [P(poly([l, -0.49], [r, -0.49], [r, 0.33], [r - 0.05, 0.42], [r - 0.09, 0.36], [l, 0.49]), 0.012, 0.4, col, "wood", o)];
      return [P(bx(x, dy, w, 0.99, 0.01), 0.012, 0.4, col, "wood", o)];
    });
    const plate = h === 2 ? poly([-0.38, -0.38], [0.38, -0.38], [0.38, 0.2], [0.31, 0.27], [0.27, 0.38], [-0.38, 0.38]) : poly([-0.38, -0.35], [-0.35, -0.38], [0.38, -0.38], [0.38, 0.38], [-0.38, 0.38]);
    const bolts = [[-1, -1], [1, -1], [-1, 1], ...(h === 2 ? [] : [[1, 1]])] as [number, number][];
    // the lid: flat, inside a rolled rim, with a cut in the rim for the barrel
    const lid: Shape = T((g) => { g.beginPath(); g.arc(0, 0, 0.285, 0.2, Math.PI * 2 - 0.2); g.lineTo(0.2, -0.057); g.lineTo(0.2, 0.057); g.closePath(); g.fill(); });
    const rim: Shape = T((g) => { g.lineWidth = 0.03; g.lineCap = "butt"; g.beginPath(); g.arc(0, 0, 0.268, 0.23, Math.PI * 2 - 0.23); g.stroke(); });
    return {
      low: [
        { name: "stringers", box: FULL, z: 0.1, seed: 2, mud: 0.7, parts: [-0.42, 0, 0.42].map((y) => P(bx(0, y, 0.98, 0.09, 0.005), 0.01, 0.3, "#4a3826", "wood")) },
        { name: "boards", box: FULL, z: 0.05, lift: 0.1, seed: 3, mud: 0.6, engrave: all(...BOARDS.flatMap(([x]) => [-0.44, 0.44].flatMap((y) => [el(x - 0.045, y, 0.01), el(x + 0.045, y, 0.01)])), ...when(h > 0, rake(-0.4, -0.02, 1.35, 0.26, 0.032, 0.012), line(0.008, [0.4, -0.49], [0.385, -0.3], [0.41, -0.12]))), parts: boards },
      ],
      mid: [
        { name: "plate", box: FULL, z: 0.05, seed: 11, mud: 0.55, depth: 0.45, engrave: all(ringS(0, 0, 0.335, 0.01), ...when(h > 0, rake(-0.25, 0.27, 0.75, 0.26, 0.04, 0.016)), ...when(h > 1, rake(0.27, -0.28, 0.6, 0.24, 0.04, 0.018), line(0.012, [0.2, 0.38], [0.25, 0.25], [0.38, 0.13]))),
          parts: [P(plate, 0.014, 0.6, "#5b6670", "steel", { rust: 1.5 + h * 0.4 })] },
        { name: "bolts", box: FULL, z: 0.05, seed: 12, mud: 0.2, parts: bolts.flatMap(([x, y]) => [P(el(x * 0.318, y * 0.318, 0.036), 0.006, 0.25, "#6f787f", "steel", { rust: 1.6 }), P(at(x * 0.318, y * 0.318, x + y * 2, bx(0, 0, 0.036, 0.036, 0.008)), 0.008, 0.5, "#939ca3", "steel")]) },
      ],
      top: [
        { name: "turntable", box: FULL, z: 0.3, seed: 14, mud: 0.2, parts: [P(el(0, 0, 0.3), 0.012, 0.35, "#262b30", "steel"), P(ringS(0, 0, 0.292, 0.014), 0.005, 0.4, "#59626a", "steel", { rust: 1.4 })] },
        { name: "barrel", box: FULL, z: 0.75, lift: 0.5, seed: 21, mud: 0.1, depth: 0.7, engrave: T(all(...[0.36, 0.43, 0.5].map((x) => bx(x, 0, 0.04, 0.034, 0.016)))),
          parts: [P(T(bx(0.37, 0, 0.44, 0.112, 0.012)), 0.045, 1.3, "#7d878f", "steel", { rust: 0.7 }), P(T(bx(0.61, 0, 0.09, 0.066, 0.008)), 0.028, 0.9, "#646d74", "steel"), P(T(bx(0.665, 0, 0.07, 0.125, 0.014)), 0.03, 0.8, "#8f999f", "steel"), P(T(bx(0.697, 0, 0.014, 0.06, 0.004)), 0.004, -0.4, "#0b0d0f", "rubber")] },
        { name: "lid", box: FULL, z: 0.14, lift: 0, seed: 24, mud: 0.4, depth: 0.5,
          engrave: T(all(ringS(0, 0, 0.238, 0.008), ringS(-0.165, -0.09, 0.038, 0.007), ringS(-0.17, 0.11, 0.023, 0.006), ...when(h > 0, rake(-0.02, 0.15, 0.35, 0.24, 0.036, 0.014)), ...when(h > 1, rake(0.08, -0.13, -0.5, 0.26, 0.042, 0.02)))),
          heightAt: (x, y) => { if (h < 2) return 0; const u = x * Math.cos(a) + y * Math.sin(a), v = -x * Math.sin(a) + y * Math.cos(a); const q = Math.hypot((u + 0.17) / 0.13, (v + 0.02) / 0.1); return q < 1 ? -(1 - q * q) * 0.9 : 0; },
          parts: [P(lid, 0.012, 0.55, "#7f8d99", "steel", { rust: 1.0 + h * 0.45 }), P(rim, 0.013, 0.75, "#95a2ad", "steel", { rust: 0.9 + h * 0.4 }), P(T(el(-0.165, -0.09, 0.03)), 0.008, 0.45, "#6b757d", "steel"), P(T(el(-0.17, 0.11, 0.017)), 0.006, 0.4, "#6b757d", "steel")] },
        { name: "cheeks", box: FULL, z: 0.07, seed: 27, mud: 0.2, depth: 0.4, engrave: T(all(el(0.17, -0.09, 0.009), el(0.17, 0.09, 0.009))),
          parts: [P(T(poly([0.1, -0.115], [0.3, -0.115], [0.34, -0.095], [0.34, -0.062], [0.1, -0.062])), 0.012, 0.8, "#a3adb4", "steel", { rust: 0.9 }), P(T(h === 2 ? poly([0.1, 0.062], [0.25, 0.062], [0.29, 0.1], [0.24, 0.125], [0.1, 0.115]) : poly([0.1, 0.062], [0.34, 0.062], [0.34, 0.095], [0.3, 0.115], [0.1, 0.115])), 0.012, 0.8, "#a3adb4", "steel", { rust: 0.9 })] },
      ],
    };
  },
};

// ─── BT-B ───
const MOTOR = [-0.2, 0.2] as const;
const BT_B: Basic = {
  layers: (a, h) => {
    const T = (f: Shape): Shape => at(0, 0, a, f);
    const G = T;
    const beamS = (d: number, snap: boolean): Shape => at(0, 0, d * D, snap ? poly([-0.62, -0.075], [0.47, -0.075], [0.5, -0.03], [0.44, -0.01], [0.49, 0.04], [0.45, 0.075], [-0.62, 0.075]) : bx(0, 0, 1.24, 0.15, 0.008));
    const tread: Shape = all(...Array.from({ length: 20 }, (_, i) => at(0, 0, (i * 18 + 4) * D, strokes(0.014, [0.345, 0, 0.385, 0.012]))));
    // each wing: the edge of the door skin nearest the muzzle is folded down, so it stays in shade; the face catches the light
    const wing = (v: 1 | -1, torn: boolean): Shape => torn ? poly([0.375, 0.02 * v], [0.325, 0.125 * v], [0.29, 0.11 * v], [0.265, 0.165 * v], [0.22, 0.12 * v], [0.19, 0.15 * v], [0.225, 0.02 * v]) : poly([0.375, 0.02 * v], [0.255, 0.285 * v], [0.115, 0.285 * v], [0.225, 0.02 * v]);
    const band = (v: 1 | -1, torn: boolean): Shape => torn ? poly([0.315, 0.02 * v], [0.27, 0.12 * v], [0.24, 0.12 * v], [0.283, 0.02 * v]) : poly([0.315, 0.02 * v], [0.195, 0.285 * v], [0.163, 0.285 * v], [0.283, 0.02 * v]);
    return {
      low: [
        { name: "plank under", box: FULL, z: 0.05, seed: 3, mud: 0.6, engrave: at(0, 0, -45 * D, all(el(0.57, 0.03, 0.01), el(-0.57, -0.03, 0.01))), parts: [P(beamS(-45, false), 0.012, 0.45, "#7b6044", "wood")] },
        { name: "plank over", box: FULL, z: 0.05, lift: 0.04, seed: 5, mud: 0.6, engrave: at(0, 0, 45 * D, all(el(-0.57, 0.03, 0.01), ...when(h > 0, rake(-0.5, 0, 0.3, 0.16, 0.03, 0.012)))), parts: [P(beamS(45, h === 2), 0.012, 0.45, "#86694a", "wood")] },
      ],
      mid: [
        { name: "tyre", box: FULL, z: 0.22, seed: 11, mud: 0.7, depth: 0.55, engrave: all(tread, ringS(0, 0, 0.3, 0.007), ...when(h > 0, rake(0.12, 0.31, 0.2, 0.17, 0.028, 0.013)), ...when(h > 1, rake(-0.29, -0.12, 1.9, 0.26, 0.036, 0.024))),
          heightAt: (x, y) => { const q = (Math.hypot(x, y) - 0.305) / 0.085; return Math.abs(q) < 1 ? Math.sqrt(1 - q * q) * 0.9 : 0; },
          parts: [P(el(0, 0, 0.385), 0.014, 0.6, "#34373a", "rubber")] },
        { name: "concrete", box: FULL, z: 0.02, seed: 13, mud: 0.5, depth: 0.5, engrave: h === 2 ? all(line(0.013, [-0.22, 0.03], [-0.13, 0.05], [-0.07, -0.02]), line(0.013, [0.03, 0.22], [0.05, 0.14], [0.0, 0.07], [0.02, 0.0]), line(0.01, [0.05, 0.14], [0.14, 0.15])) : h === 1 ? line(0.01, [0.03, 0.22], [0.05, 0.14], [0.0, 0.07]) : all(),
          heightAt: (x, y) => Math.sin(x * 23 + Math.sin(y * 17) * 1.4) * 0.05,
          parts: [P(ringS(0, 0, 0.226, 0.022), 0.006, 0.35, "#6b7277", "steel", { rust: 2 }), P(el(0, 0, 0.217), 0.012, -0.15, "#a5a49d", "paper")] },
        { name: "wiper motor", box: FULL, z: 0.12, seed: 15, mud: 0.3, parts: [P(at(MOTOR[0], MOTOR[1], -45 * D, bx(-0.03, 0, 0.17, 0.09, 0.03)), 0.025, 0.9, "#7d868d", "steel", { rust: 1.2 }), P(el(MOTOR[0] + 0.02, MOTOR[1] - 0.02, 0.043), 0.012, 0.5, "#3a4046", "steel")] },
      ],
      top: [
        { name: "fan belt", box: FULL, z: 0.03, seed: 17, mud: 0, parts: [P(strokes(0.016, [MOTOR[0] - 0.01, MOTOR[1] - 0.05, -0.065, -0.065], [MOTOR[0] + 0.05, MOTOR[1] + 0.01, 0.065, 0.065]), 0.006, 0.4, "#17191b", "rubber")] },
        { name: "cradle", box: FULL, z: 0.3, seed: 19, mud: 0.2, parts: [P(el(0, 0, 0.1), 0.015, 0.5, "#40474d", "steel", { rust: 1.2 }), P(T(bx(0.03, 0, 0.34, 0.12, 0.01)), 0.012, 0.5, "#565f66", "steel", { rust: 1.4 })] },
        { name: "drums", box: FULL, z: 0.16, lift: 0.05, seed: 21, mud: 0.15, engrave: G(all(ringS(0.03, -0.085, 0.036, 0.007), ringS(0.03, 0.085, 0.036, 0.007))), parts: [-1, 1].map((v) => P(G(el(0.03, v * 0.085, 0.062)), 0.016, 0.8, "#3b4147", "rubber")) },
        { name: "shield", box: FULL, z: 0.6, lift: 0.1, seed: 23, mud: 0.42, depth: 0.5,
          engrave: T(all(...when(h > 0, rake(0.235, -0.16, 1.2, 0.16, 0.026, 0.014)), ...when(h > 1, line(0.012, [0.27, -0.24], [0.22, -0.2], [0.2, -0.23], [0.15, -0.21])))),
          parts: [P(T(wing(-1, false)), 0.014, 0.8, "#eceee9", "paint", { rust: 0.5 + h * 0.45 }), P(T(wing(1, h === 2)), 0.014, 0.8, "#e4e6e1", "paint", { rust: 0.5 + h * 0.45 }), P(T(band(-1, false)), 0.004, 0.08, "#26303c", "paint", { wear: 0.24 + h * 0.08 }), P(T(band(1, h === 2)), 0.004, 0.08, "#26303c", "paint", { wear: 0.24 + h * 0.08 })] },
        { name: "rifle", box: FULL, z: 0.72, lift: 0.5, seed: 25, mud: 0.08, depth: 0.6, engrave: G(all(...[0.29, 0.35, 0.41, 0.47].map((x) => bx(x, 0, 0.03, 0.03, 0.01)), strokes(0.008, [-0.15, -0.04, -0.15, 0.04], [0.115, -0.04, 0.115, 0.04]))),
          parts: [P(G(bx(-0.215, 0, 0.13, 0.05, 0.02)), 0.022, 0.8, "#4d555b", "steel"), P(G(bx(-0.02, 0, 0.28, 0.082, 0.014)), 0.03, 1.1, "#4b5359", "steel"), P(G(bx(0.33, 0, 0.42, 0.1, 0.018)), 0.036, 1.2, "#727c84", "steel", { rust: 0.3 }), P(G(bx(0.59, 0, 0.12, 0.058, 0.008)), 0.02, 0.9, "#828c93", "steel"), P(G(bx(0.665, 0, 0.07, 0.086, 0.012)), 0.024, 0.9, "#8f999f", "steel"), P(G(bx(0.698, 0, 0.012, 0.036, 0.004)), 0.004, -0.4, "#0b0d0f", "rubber")] },
        { name: "seat", box: FULL, z: 0.05, seed: 27, mud: 0.1, engrave: G(all(el(-0.055, 0, 0.01), el(0.055, 0, 0.01))), parts: [P(G(bx(0, 0, 0.16, 0.1, 0.008)), 0.01, 0.5, "#8b959c", "steel", { rust: 0.9 })] },
      ],
    };
  },
};

const BASICS: readonly [Basic, Basic] = [BT_A, BT_B];

// ─── the smart part ───
export type LookId = 0 | 1;
export type PartId = 0 | 1;
/** The pin, in the gun's frame, and how far the part reaches round it (m). */
export const MOUNT: readonly [number, number] = [-0.155, -0.262];
export const REACH = 0.193;

const claws = (x: number, y: number, a: number, len: number, gap: number, w: number): Shape => at(x, y, a, strokes(w, [-len / 2, -gap, len / 2, -gap * 1.3], [-len * 0.42, 0, len * 0.55, 0], [-len / 2, gap, len * 0.4, gap * 1.2]));
/** A point of the gun's frame, in the footprint's. */
export const turn = (a: number, u: number, v: number): [number, number] => [u * Math.cos(a) - v * Math.sin(a), u * Math.sin(a) + v * Math.cos(a)];

/** The bracket and the cable: they turn with the gun. */
export function bracket(look: LookId, a: number): Group[] {
  const T = (f: Shape): Shape => at(0, 0, a, f);
  const [mu, mv] = MOUNT;
  // from where it is bolted (on the lid / clamped to the cradle) out to the pin
  const from: readonly [number, number] = look === 0 ? [-0.07, -0.12] : [-0.09, -0.03];
  const d = Math.atan2(mv - from[1], mu - from[0]);
  const L = Math.hypot(mv - from[1], mu - from[0]);
  const S = (f: Shape): Shape => T(at(from[0], from[1], d, f));
  const plug: readonly [number, number] = look === 0 ? [0.095, -0.13] : [-0.02, -0.05];
  return [
    { name: "bracket", box: FULL, z: 0.1, lift: 0.02, seed: 61, mud: 0.25, depth: 0.45, engrave: S(all(el(0.005, -0.022, 0.009), el(0.005, 0.022, 0.009))),
      parts: [P(S(bx(L / 2, 0, L + 0.06, 0.09, 0.014)), 0.012, 0.6, "#6d777f", "steel", { rust: 1.1 }), P(T(el(mu, mv, 0.075)), 0.012, 0.6, "#6d777f", "steel", { rust: 1.1 })] },
    { name: "cable", box: FULL, z: 0.05, seed: 63, mud: 0, parts: [
      P(T(look === 0 ? cable(0.024, [mu + 0.04, mv + 0.01], [mu + 0.14, mv - 0.02], [mu + 0.23, mv + 0.03], plug) : cable(0.024, [mu + 0.04, mv], [mu + 0.12, mv + 0.02], [mu + 0.16, mv + 0.1], plug)), 0.009, 0.45, "#17191c", "rubber"),
      P(T(at(plug[0], plug[1], look === 0 ? 0.9 : 1.2, bx(0, 0, 0.045, 0.036, 0.008))), 0.008, 0.6, "#8b959c", "steel")] },
  ];
}
/** The camera or the dish, drawn round (0, 0) = its pin, pointing along `a`. */
export function partGroups(part: PartId, a: number, h: Hurt): Group[] {
  const bad = h === 2;
  const b = bad ? a + (part === 0 ? 0.14 : 0.2) : a;
  const C = (f: Shape): Shape => at(0, 0, b, f);
  if (part === 0) return [
    { name: "pin", box: FULL, z: 0.14, lift: 0.1, seed: 31, mud: 0.1, parts: [P(el(0, 0, 0.062), 0.014, 0.6, "#2c3238", "steel"), P(C(bx(0, 0, 0.085, 0.172, 0.01)), 0.01, 0.4, "#3b434a", "steel")] },
    { name: "camera", box: FULL, z: 0.3, lift: 0.18, seed: 35, mud: 0.28, depth: 0.4, engrave: C(strokes(0.007, [-0.135, -0.05, -0.135, 0.05])),
      parts: [P(C(bx(0, 0, 0.33, 0.118, 0.026)), 0.028, 1.1, "#c6cac7", "paint", { rust: 0.2 }), P(C(bx(0.166, 0, 0.022, 0.104, 0.008)), 0.006, -0.2, "#14181c", "glass")] },
    { name: "hood", box: FULL, z: 0.05, seed: 38, mud: 0.16, depth: 0.35, engrave: C(all(el(-0.095, 0, 0.01), el(0.08, 0, 0.01), ...(h > 0 ? [claws(-0.015, 0.0, 0.9, 0.13, 0.03, 0.013)] : []))),
      parts: [P(C(bad ? poly([-0.125, -0.073], [0.14, -0.073], [0.17, -0.035], [0.125, 0.0], [0.16, 0.024], [0.105, 0.073], [-0.125, 0.073]) : bx(0.022, 0, 0.3, 0.147, 0.018)), 0.018, 0.5, "#eceee9", "paint", { rust: bad ? 1.5 : 0.35 + h * 0.4 })] },
  ];
  const cu = -0.02, RX = 0.1, RY = 0.183;
  const own = (x: number, y: number): [number, number] => [x * Math.cos(b) + y * Math.sin(b), -x * Math.sin(b) + y * Math.cos(b)];
  const shell: Shape = (g) => { g.beginPath(); g.ellipse(cu, 0, RX + 0.055, RY, 0, Math.PI / 2, Math.PI * 1.5); g.ellipse(cu, 0, RX, RY, 0, -Math.PI / 2, Math.PI / 2); g.closePath(); g.fill(); };
  const rim: Shape = (g) => { g.lineWidth = 0.016; g.beginPath(); g.ellipse(cu, 0, RX - 0.008, RY - 0.008, 0, 0, Math.PI * 2); g.stroke(); };
  return [
    { name: "pin", box: FULL, z: 0.14, lift: 0.1, seed: 41, mud: 0.1, parts: [P(el(0, 0, 0.062), 0.014, 0.6, "#2c3238", "steel"), P(C(bx(-0.06, 0, 0.1, 0.1, 0.012)), 0.012, 0.5, "#30363c", "steel")] },
    { name: "dish", box: FULL, z: 0.3, lift: 0.16, seed: 44, mud: 0.35, depth: 0.45,
      engrave: C(all(el(cu, -0.06, 0.008), el(cu, 0.06, 0.008), ...(h > 0 ? [claws(cu, -0.08, 1.2, 0.11, 0.02, 0.012)] : []), ...(bad ? [line(0.01, [cu, 0.178], [cu - 0.02, 0.12], [cu + 0.015, 0.085])] : []))),
      heightAt: (x, y) => { const [u, v] = own(x, y); const q = ((u - cu) / RX) ** 2 + (v / RY) ** 2; const f = bad ? Math.max(0, 1 - Math.hypot((u - cu) / 0.07, (v - 0.13) / 0.065)) * 1.1 : 0; return (q < 1 ? q * 1.35 - 1.0 : 0.2) - f; },
      parts: [P(C(shell), 0.016, 0.7, "#9aa09f", "paint", { rust: bad ? 1.7 : 1 }), P(C(el(cu, 0, RX, RY)), 0.005, 0.1, "#cdd1cc", "paint", { rust: bad ? 1.8 : 0.9 }), P(C(rim), 0.005, 0.45, "#dadcd6", "paint", { wear: bad ? 0.45 : 0.2 })] },
    { name: "feed", box: FULL, z: 0.1, lift: 0.02, seed: 47, mud: 0.15,
      parts: [P(C(bad ? line(0.02, [cu, 0], [0.07, 0.01], [0.12, 0.052]) : line(0.02, [cu, 0], [0.14, 0])), 0.007, 0.5, "#525b63", "steel"), P(C(bad ? at(0.13, 0.06, 0.6, bx(0, 0, 0.06, 0.058, 0.016)) : bx(0.157, 0, 0.062, 0.062, 0.018)), 0.014, 0.7, "#22272c", "rubber")] },
  ];
}
const CONE_STEPS = 10;
/** The part's light at full strength, round its pin, pointing along +x. Light has no light side: one picture, turned freely. */
export function partGlow(g: G, part: PartId, bad: boolean): void {
  g.save();
  g.rotate(bad ? (part === 0 ? 0.14 : 0.2) : 0);
  const lit = (shape: Shape): void => {
    g.save();
    g.globalCompositeOperation = "source-over";
    g.fillStyle = `rgb(${CYAN})`;
    shape(g);
    g.globalAlpha *= 0.3;
    g.fillStyle = "#fff";
    shape(g);
    g.restore();
  };
  if (part === 0) {
    g.save();
    g.translate(0.175, 0);
    const q = g.createRadialGradient(0, 0, 0, 0, 0, 0.5);
    q.addColorStop(0, `rgba(${CYAN},${0.55 / CONE_STEPS})`);
    q.addColorStop(0.35, `rgba(${CYAN},${0.22 / CONE_STEPS})`);
    q.addColorStop(1, `rgba(${CYAN},0)`);
    g.fillStyle = q;
    for (let i = 0; i < CONE_STEPS; i++) { // soft sides without a canvas filter (Safari has none)
      const a = 0.45 + (0.3 * i) / (CONE_STEPS - 1);
      g.beginPath();
      g.moveTo(0, 0);
      g.arc(0, 0, 0.5, -a, a);
      g.fill();
    }
    g.restore();
    halo(g, 0.175, 0, 0.2, CYAN, 0.8);
    lit(bx(0.178, 0, 0.026, bad ? 0.055 : 0.108, 0.012));
  } else {
    const [mx, my] = bad ? [0.13, 0.06] : [0.157, 0];
    g.save(); // the lamp shines back into the dish: at night the whole bow is lit from inside
    g.beginPath();
    g.ellipse(-0.02, 0, 0.1, 0.183, 0, 0, Math.PI * 2);
    g.clip();
    halo(g, 0.1, my * 0.6, 0.3, CYAN, 0.75);
    halo(g, 0.04, 0, 0.25, CYAN, 0.4);
    g.restore();
    halo(g, mx, my, 0.22, CYAN, 0.75);
    lit(el(mx, my, 0.027));
  }
  g.restore();
}

/* ------------------------------------------------------------------ the layers the build bakes */
export type LayerId = "base" | "gun" | "mount" | "arm" | "cable";
const LAYER_OF: Readonly<Record<string, LayerId>> = {
  stringers: "base", boards: "base", plate: "base", bolts: "base", turntable: "base", barrel: "gun", lid: "mount", cheeks: "mount",
  "plank under": "base", "plank over": "base", tyre: "base", concrete: "base", "wiper motor": "base", "fan belt": "base",
  cradle: "mount", shield: "mount", drums: "gun", rifle: "gun", seat: "gun",
};
/** Which layer lies on which, per look: the gun comes out from UNDER the lid; the rifle lies IN the shield's notch. */
export const STACK: Readonly<Record<LookId, readonly LayerId[]>> = { 0: ["base", "gun", "mount", "arm", "cable"], 1: ["base", "mount", "arm", "cable", "gun"] };
export function layerGroups(look: LookId, layer: LayerId, a: number, h: Hurt): Group[] {
  if (layer === "arm" || layer === "cable") return [bracket(look, a)[layer === "arm" ? 0 : 1] as Group];
  const l = BASICS[look].layers(a, h);
  const own = [...l.low, ...l.mid, ...l.top].filter((d) => LAYER_OF[d.name] === layer);
  return layer === "gun" && look === 1 ? own.sort((x, y) => ["drums", "rifle", "seat"].indexOf(x.name) - ["drums", "rifle", "seat"].indexOf(y.name)) : own;
}
