// The picked turrets (Story 14.6, designer 2026-12-24: "BTA BTB. Camera and tv dish. Should not sit a the center so it does
// not overlap the gun too much"), as ONE machine. This file, not `takes.ts` (the first proposal), is what the build ports.
// Metres, origin = the middle of the 1 x 1 m footprint, +u = where the gun points, +v = the gun's right.
//
// DRIVING IDEA: a gunner and a spotter. The gun does the work; the spotter stands at its left shoulder, looks past it, and
// tells it where to shoot. A cable is all they say to each other.
//
// WHERE THE SPOTTER STANDS (`MOUNT`): on a steel bracket at the back left of the part that TURNS, not on a corner of the base.
//   - The barrel reaches 0.70 m, past every corner. A camera on a corner would hide the barrel each time the gun points that
//     way, or, if it were low enough to go under it, be hidden itself. On the turning head it goes round WITH the gun, so
//     the barrel can never pass under or over it: 0 % covered at every angle of both.
//   - Back left, because the brass flies out on the right and the shield (BT-B) stands in front.
//   - It turns on its own pin. Its longest reach round that pin is REACH: MOUNT + REACH stays inside the footprint, and
//     clear of the gun.
//   - The cable comes out of the hollow pin, so it never winds up, and plugs into the gun's left side.
// ST-A keeps its body, sun hood and light under the hood; ST-B its bow, arm and lamp at the focus. Smaller than the first
// proposal: camera 0.35 m long (was 0.42), dish 0.37 m wide (was 0.60).
//
// DAMAGE: claws and blows, as on the turret. Light = raked. Bad = the camera's hood torn and its head knocked aside; the
// dish's end folded and its arm bent. The bracket and the gun stay straight: it still works.
//
// Bottom to top: base · gun and its cover (order per look) · bracket · cable · pin · the part · its light (added).
import { all, at, bx, cable, el, halo, line, poly, strokes, type Box, type Group, type Part, type Shape } from "../../14-5/src/kit";
import type { G } from "../../../../apps/client/src/render/city/lootObjects";
import { BASICS, dress, type Hurt } from "./basic";
import { CYAN, type Take } from "./takes";

export type LookId = 0 | 1;
export type PartId = 0 | 1;
export const LOOK = [{ code: "BT-A", name: "drum lid" }, { code: "BT-B", name: "patrol car" }] as const;
export const PART = [{ code: "ST-A", name: "camera" }, { code: "ST-B", name: "TV dish" }] as const;
/** The pin, in the gun's frame, and how far the part reaches round it (m). */
export const MOUNT: readonly [number, number] = [-0.155, -0.262];
export const REACH = 0.193;

const P = (shape: Shape, blur: number, amount: number, col: string, mat: Part["mat"] = "paint", o: Partial<Part> = {}): Part => ({ shape, blur, amount, col, mat, ...o });
const FULL: Box = [-1, -1, 1, 1];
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
    q.addColorStop(0, `rgba(${CYAN},0.55)`);
    q.addColorStop(0.35, `rgba(${CYAN},0.22)`);
    q.addColorStop(1, `rgba(${CYAN},0)`);
    g.fillStyle = q;
    g.filter = `blur(${(0.05 * Math.hypot(g.getTransform().a, g.getTransform().b)).toFixed(1)}px)`;
    g.beginPath();
    g.moveTo(0, 0);
    g.arc(0, 0, 0.5, -0.6, 0.6);
    g.fill();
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
  if (layer === "arm" || layer === "cable") return [bracket(look, a)[layer === "arm" ? 0 : 1]!];
  const l = BASICS[look]!.layers(a, h, 0);
  const own = [...l.low, ...l.mid, ...l.top].filter((d) => LAYER_OF[d.name] === layer);
  return layer === "gun" && look === 1 ? own.sort((x, y) => ["drums", "rifle", "seat"].indexOf(x.name) - ["drums", "rifle", "seat"].indexOf(y.name)) : own;
}
const moved = (d: Group, x: number, y: number): Group => ({ ...d, parts: d.parts.map((p) => ({ ...p, shape: at(x, y, 0, p.shape) })), ...(d.engrave ? { engrave: at(x, y, 0, d.engrave) } : {}), ...(d.heightAt ? { heightAt: (X: number, Y: number) => d.heightAt!(X - x, Y - y) } : {}) });
/** Everything, bottom to top. `part` undefined = the basic turret. */
export function turret(look: LookId, part: PartId | undefined, gun: number, brain: number, h: Hurt): Group[] {
  const o = STACK[look].filter((l) => (l !== "arm" && l !== "cable") || part !== undefined).flatMap((l) => layerGroups(look, l, gun, h));
  if (part === undefined) return o;
  const [x, y] = turn(gun, ...MOUNT);
  return [...o, ...partGroups(part, brain, h).map((d) => moved(d, x, y))];
}
export const asTake = (look: LookId, part: PartId | undefined, gun: number, brain: number, h: Hurt, light: number): Take => ({
  id: LOOK[look].code, name: LOOK[look].name, groups: () => turret(look, part, gun, brain, h),
  glow: (g) => {
    if (part === undefined) return;
    const [x, y] = turn(gun, ...MOUNT);
    g.save();
    g.globalAlpha = light;
    g.translate(x, y);
    g.rotate(brain);
    partGlow(g, part, h === 2);
    g.restore();
  },
});
/** The first proposal: the part on the gun's axis. */
export const first = (look: LookId, part: PartId, gun: number, brain: number, light: number): Take => dress(BASICS[look]!, { gun, brain, add: part, light });
/** What counts as "the gun" when measuring what is covered. BT-A's works are under its lid: what shows is barrel and cheeks. */
export const GUN_PARTS: Readonly<Record<LookId, readonly string[]>> = { 0: ["barrel", "cheeks"], 1: ["drums", "rifle", "seat"] };
