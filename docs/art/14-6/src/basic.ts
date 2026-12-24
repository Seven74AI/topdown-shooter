// The basic Auto-turret's looks (Story 14.6), drawn with the same relief kit and light as the Smart turret's (`takes.ts`).
// Proposal code only: the game does not import it. Metres, origin = the middle of the 1 x 1 m footprint, +u = where the gun
// points. Every moving part is drawn AT its angle and lit there (upper left), never as a turned picture.
//
// THE CONTRACT (all looks), so that each one can carry ST-A, ST-B or ST-C unchanged:
//   - the gun turns round the middle, and there is a level SEAT on that axis: camera and dish stand on it, the tablet lies on it;
//   - the four corners of the footprint are solid and lower than the barrel: ST-C's eyes sit there;
//   - the muzzle is at 0.70, like today's: the game's flash and bullets start where they do now;
//   - nothing on the base is taller than the barrel, which sweeps every direction. No lights of its own: the only light
//     is the flash, and later the smart part's cyan.
// READS ITS DIRECTION: at game size the barrel is 3 to 5 px wide. So front and back differ in the big shape too.
// DAMAGE: one kind, claws and blows. Light = raked and chipped. Bad = one big thing broken per layer. It still fires, so the
//   gun itself stays straight in both.
//
// BT-A "THE DRUM LID": today's turret, but every shape is now a real thing: the round head IS the lid of an oil drum (0.57 m
//   across, today's size exactly), a rain and claw cover for the gun under it.
//   Bottom to top: pallet stringers (the gaps show them) · pallet boards · [eyes] · steel plate (bolted through the boards) ·
//   bolts · [wires] · turntable (stands on the plate) · barrel (comes out from UNDER the lid, through a cut in its rim) · lid ·
//   cheeks (welded on the lid's rim, either side of the cut: they say "front") · [smart part].
// BT-B "THE PATROL CAR": a police car died here; its parts still guard the street. The wheel is the foot (poured full of
//   concrete so the shots don't walk it away), the door skin is the shield, the patrol rifle from the boot is the gun, the
//   wiper motor turns it.
//   Bottom to top: crossed planks (stop the wheel tipping) · [eyes, on the plank ends] · tyre (lies on the planks) · concrete
//   (inside the tyre) · wiper motor (bolted on the tyre) · [wires] · fan belt (motor to post) · post and cradle · drum
//   magazines (hang under the rifle, one each side) · shield (stands on the cradle, folded in a V: an arrowhead) · rifle
//   (lies in the notch cut in the shield) · seat on its rail · [smart part].
// BT-C "THE CHECKPOINT GUN": what the army left at the roadblock: a belt-fed gun on its tripod, feet under sandbags.
//   Bottom to top: spent brass (on the road) · tripod legs · sandbags (lie ON the feet) · [eyes, on the bags] · [wires] ·
//   tripod head · cradle and its box tray · barrel · receiver · ammo box (left) · belt (out of the box, over the edge, into the
//   gun) · feed cover (closes over the belt's end; its flat top is the seat) · [smart part].
import { all, at, bx, el, line, poly, ringS, strokes, type Box, type Group, type Part, type Shape } from "../../14-5/src/kit";
import { TAKES, type State, type Take } from "./takes";

export type Hurt = 0 | 1 | 2;
export interface Basic {
  readonly id: string;
  readonly name: string;
  /** `low`: what the eyes stand on. `mid`: what the wires cross. `top`: what turns. */
  readonly layers: (a: number, h: Hurt, kick: number) => { low: Group[]; mid: Group[]; top: Group[] };
  /** The tablet can be taped to a lid; without one it comes on its own board. */
  readonly lid: boolean;
}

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
const BA: Basic = {
  id: "BT-A", name: "The drum lid", lid: true,
  layers: (a, h, kick) => {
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
    const k = -kick;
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
        { name: "barrel", box: FULL, z: 0.75, lift: 0.5, seed: 21, mud: 0.1, depth: 0.7, engrave: T(at(k, 0, 0, all(...[0.36, 0.43, 0.5].map((x) => bx(x, 0, 0.04, 0.034, 0.016))))),
          parts: [P(T(at(k, 0, 0, bx(0.37, 0, 0.44, 0.112, 0.012))), 0.045, 1.3, "#7d878f", "steel", { rust: 0.7 }), P(T(at(k, 0, 0, bx(0.61, 0, 0.09, 0.066, 0.008))), 0.028, 0.9, "#646d74", "steel"), P(T(at(k, 0, 0, bx(0.665, 0, 0.07, 0.125, 0.014))), 0.03, 0.8, "#8f999f", "steel"), P(T(at(k, 0, 0, bx(0.697, 0, 0.014, 0.06, 0.004))), 0.004, -0.4, "#0b0d0f", "rubber")] },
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
const BB: Basic = {
  id: "BT-B", name: "The patrol car", lid: false,
  layers: (a, h, kick) => {
    const T = (f: Shape): Shape => at(0, 0, a, f);
    const G = (f: Shape): Shape => at(0, 0, a, at(-kick, 0, 0, f));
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

// ─── BT-C ───
// four bags in a pinwheel: each one lies over a corner, its tail on the next bag's side
const BAGS: readonly (readonly [number, number, number, string])[] = [[-0.215, -0.368, 0.02, "#8f8163"], [0.37, -0.205, 92 * D, "#9a8a69"], [0.205, 0.372, -0.03, "#877a5e"], [-0.372, 0.2, 88 * D, "#948565"]];
const bag = (l: number, w: number): Shape => (g) => {
  const x = l / 2, y = w / 2;
  g.beginPath();
  g.moveTo(-x, -y * 0.72);
  g.quadraticCurveTo(-x * 0.8, -y * 1.02, 0, -y);
  g.quadraticCurveTo(x * 0.8, -y * 1.02, x, -y * 0.72);
  g.quadraticCurveTo(x * 0.93, 0, x, y * 0.72);
  g.quadraticCurveTo(x * 0.8, y * 1.02, 0, y);
  g.quadraticCurveTo(-x * 0.8, y * 1.02, -x, y * 0.72);
  g.quadraticCurveTo(-x * 0.93, 0, -x, -y * 0.72);
  g.fill();
};
/** A shape without a hard edge: `m` metres of blur. */
const soft = (m: number, f: Shape): Shape => (g) => {
  const t = g.getTransform();
  g.save();
  g.filter = `blur(${(m * Math.hypot(t.a, t.b)).toFixed(1)}px)`;
  f(g);
  g.restore();
};
/** Sand run out of a gash at (x, y) toward `a`: a tongue that widens and thins out. */
const spill = (x: number, y: number, a: number, r: number): Shape => at(x, y, a, soft(0.012, all(el(0, 0, r * 0.7, r * 0.3), el(r * 0.6, r * 0.08, r * 0.75, r * 0.42), el(r * 1.25, -r * 0.05, r * 0.6, r * 0.62), el(r * 1.5, r * 0.4, r * 0.35, r * 0.28), el(r * 1.75, -r * 0.35, r * 0.25, r * 0.2))));
const BC: Basic = {
  id: "BT-C", name: "The checkpoint gun", lid: false,
  layers: (a, h, kick) => {
    const T = (f: Shape): Shape => at(0, 0, a, f);
    const G = (f: Shape): Shape => at(0, 0, a, at(-kick, 0, 0, f));
    const legs = [80, 235, 350].map((d) => [Math.cos(d * D), Math.sin(d * D)] as const);
    const bags: Group[] = BAGS.map(([x, y, r, col], i) => {
      const flat = h === 2 && (i === 2 || i === 1);
      return {
        name: "bag " + i, box: FULL, z: flat ? 0.1 : 0.19, seed: 31 + i * 7, mud: 0.55, depth: 0.4,
        engrave: at(x, y, r, all(strokes(0.005, [-0.25, -0.06, -0.25, 0.06], [0.25, -0.06, 0.25, 0.06]), ...when(h === 1 && i === 2, rake(0.02, 0, 0.5, 0.17, 0.034, 0.016)), ...when(h === 2 && i === 0, rake(-0.05, 0, 0.6, 0.2, 0.036, 0.018)), ...when(flat, claw(i === 2 ? -0.05 : 0.04, i === 2 ? -0.03 : 0.045, 0.26, 0.036, 0.008)))),
        heightAt: (px, py) => { const dx = px - x, dy = py - y; const u = dx * Math.cos(r) + dy * Math.sin(r), v = -dx * Math.sin(r) + dy * Math.cos(r); const q = (u / 0.29) ** 2 + (v / 0.125) ** 2; return (q < 1 ? (1 - q) * (flat ? 0.5 : 1.3) : 0) + Math.sin(u * 34 + v * 20 + i) * 0.045 - (flat ? Math.exp(-(((u - 0.02) / 0.1) ** 2) - (v / 0.07) ** 2) * 0.45 : 0); },
        parts: [P(at(x, y, r, bag(0.56, flat ? 0.25 : 0.236)), 0.03, 0.9, col, "cloth")],
      };
    });
    const spills: Group[] = h === 2 ? [{ name: "sand", box: FULL, z: 0.005, seed: 61, mud: 0.2, parts: [P(all(spill(0.16, 0.335, -1.9, 0.1), spill(0.325, -0.165, 2.8, 0.085)), 0.045, 0.08, "#d9c08a", "paper")] }]
      : h === 1 ? [{ name: "sand", box: FULL, z: 0.005, seed: 61, mud: 0.2, parts: [P(spill(0.215, 0.33, -1.9, 0.065), 0.04, 0.08, "#d9c08a", "paper")] }] : [];
    const brass = [[0.2, 0.13, 0.4], [0.13, 0.2, 1.7], [0.22, 0.2, 2.6], [0.05, 0.24, 0.1], [-0.2, 0.05, 1.1]] as const;
    const cartridges = Array.from({ length: 11 }, (_, i) => -0.287 + i * 0.023);
    return {
      low: [
        { name: "brass", box: FULL, z: 0.02, seed: 29, mud: 0.1, parts: brass.map(([x, y, r]) => P(at(x, y, r, bx(0, 0, 0.046, 0.017, 0.006)), 0.006, 0.4, "#a5803c", "brass")) },
        { name: "legs", box: FULL, z: 0.28, seed: 30, mud: 0.2, parts: legs.map(([x, y]) => P(line(0.05, [0, 0], [x * 0.4, y * 0.4]), 0.018, 0.9, "#565f55", "steel", { rust: 0.9 })) },
        ...bags, ...spills,
      ],
      mid: [],
      top: [
        { name: "tripod head", box: FULL, z: 0.2, seed: 33, mud: 0.15, parts: [P(el(0, 0, 0.115), 0.02, 0.7, "#4a524a", "steel", { rust: 0.8 })] },
        { name: "cradle", box: FULL, z: 0.3, lift: 0.1, seed: 35, mud: 0.2, parts: [P(T(bx(0, 0, 0.36, 0.13, 0.01)), 0.012, 0.5, "#59625a", "steel", { rust: 1 }), P(T(bx(-0.02, -0.17, 0.1, 0.24, 0.01)), 0.01, 0.4, "#4a524a", "steel")] },
        { name: "barrel", box: FULL, z: 0.72, lift: 0.5, seed: 37, mud: 0.05, depth: 0.7, engrave: G(all(...[0.26, 0.32, 0.38, 0.44].map((x) => bx(x, 0, 0.034, 0.028, 0.013)))),
          parts: [P(G(bx(0.35, 0, 0.32, 0.104, 0.014)), 0.038, 1.2, "#76818a", "steel", { rust: 0.4 }), P(G(bx(0.57, 0, 0.17, 0.06, 0.008)), 0.024, 1, "#858f96", "steel"), P(G(poly([0.625, -0.03], [0.7, -0.05], [0.7, 0.05], [0.625, 0.03])), 0.022, 0.9, "#949ea5", "steel"), P(G(bx(0.697, 0, 0.012, 0.046, 0.004)), 0.004, -0.4, "#0b0d0f", "rubber")] },
        { name: "receiver", box: FULL, z: 0.34, lift: 0.1, seed: 39, mud: 0.1, depth: 0.5, engrave: G(strokes(0.008, [-0.19, -0.055, -0.19, 0.055])),
          parts: [P(G(bx(-0.02, 0, 0.44, 0.125, 0.012)), 0.022, 0.9, "#4f585e", "steel", { rust: 0.3 }), P(G(bx(-0.275, 0, 0.09, 0.075, 0.02)), 0.022, 0.8, "#3b4247", "rubber"), P(G(bx(0.03, 0.082, 0.1, 0.045, 0.01)), 0.012, 0.6, "#5f686e", "steel")] },
        { name: "ammo box", box: FULL, z: 0.32, lift: 0.1, seed: 41, mud: 0.35, depth: 0.5, engrave: T(all(...when(h > 0, rake(-0.09, -0.275, 0.3, 0.12, 0.022, 0.012)))),
          parts: [P(T(h === 2 ? poly([-0.15, -0.31], [0.07, -0.33], [0.13, -0.28], [0.1, -0.23], [0.13, -0.15], [-0.15, -0.15]) : bx(-0.01, -0.235, 0.28, 0.165, 0.01)), 0.012, 0.8, "#66704c", "paint", { rust: 0.8 + h * 0.5 }), P(T(bx(-0.01, -0.235, h === 2 ? 0.2 : 0.235, 0.12, 0.006)), 0.008, -0.5, "#1c1f18", "paint")] },
        { name: "belt", box: FULL, z: 0.05, seed: 43, mud: 0, depth: 0.5,
          parts: cartridges.flatMap((v, i) => { const u = 0.01 + Math.sin(i * 0.9) * 0.008; return [P(G(bx(u - 0.012, v, 0.1, 0.0175, 0.005)), 0.006, 0.6, "#c09a4c", "brass"), P(G(bx(u + 0.052, v, 0.03, 0.011, 0.005)), 0.004, 0.4, "#96603c", "brass")]; }) },
        { name: "feed cover", box: FULL, z: 0.05, seed: 45, mud: 0.15, depth: 0.5, engrave: G(all(strokes(0.008, [-0.1, -0.03, 0.11, -0.03], [-0.1, 0.03, 0.11, 0.03]), ...when(h > 0, rake(0.03, 0, 0.9, 0.1, 0.022, 0.012)))),
          parts: [P(G(bx(0.005, 0.005, 0.27, 0.104, 0.012)), 0.014, 0.8, "#8d989f", "steel", { rust: 0.3 + h * 0.5 }), P(G(bx(-0.16, 0, 0.035, 0.05, 0.006)), 0.01, 0.6, "#3b4247", "steel")] },
      ],
    };
  },
};
export const BASICS: readonly Basic[] = [BA, BB, BC];

export interface BState { readonly gun: number; readonly hurt?: Hurt; readonly kick?: number; /** Which smart part it carries: index in `TAKES`. */ readonly add?: number; readonly brain?: number; readonly light?: number }
const FLOOR = new Set(["planks", "plate", "ring", "barrel", "head"]);
/** A basic look, with or without a smart part, as a `Take` that `stage.ts › bake` can draw. The smart parts are `takes.ts`' own groups. */
export function dress(b: Basic, st: BState): Take {
  const s: State = { gun: st.gun, brain: st.brain ?? st.gun, light: st.light ?? 0, hurt: false };
  const smart = st.add === undefined ? undefined : TAKES[st.add];
  const extra = smart ? smart.groups(s).filter((g) => !FLOOR.has(g.name)) : [];
  const pick = (n: string): Group[] => extra.filter((g) => g.name === n);
  const { low, mid, top } = b.layers(st.gun, st.hurt ?? 0, st.kick ?? 0);
  let over = extra.filter((g) => g.name !== "eyes" && g.name !== "wires");
  if (!b.lid && pick("tape").length) {
    // no lid to stick the tape to: a board under the tablet, the tape goes round both
    const tm = (f: Shape): Shape => at(-0.045 * Math.cos(st.gun), -0.045 * Math.sin(st.gun), st.gun + 0.03, f);
    over = [
      { name: "board", box: FULL, z: 0.05, seed: 56, mud: 0.3, parts: [P(tm(bx(0, 0, 0.27, 0.39, 0.006)), 0.008, 0.4, "#7b6044", "wood")] },
      ...pick("tablet"),
      { name: "tape", box: FULL, z: 0.012, seed: 59, mud: 0.25, parts: [-0.15, 0.15].map((v) => P(tm(bx(0, v, 0.285, 0.052, 0.004)), 0.005, 0.25, "#8f9390", "cloth")) },
    ];
  }
  return { id: b.id, name: b.name, groups: () => [...low, ...pick("eyes"), ...mid, ...pick("wires"), ...top, ...over], glow: (g) => smart?.glow(g, s) };
}
