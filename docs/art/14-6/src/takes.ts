// The Smart turret's looks (Story 14.6), drawn with the 14.5 proposals' relief kit (the game's own renderer). Proposal code
// only: the game does not import it. Metres, origin = the middle of the 1 x 1 m footprint, light fixed (upper left), so every
// moving part is drawn AT its angle and lit there: a turned picture would carry its light round with it.
//
// WHAT STAYS (all looks, `gun()`): today's turret (`TurretView.ts`), same sizes and colours: plank base 1 x 1, steel plate
// 0.76, round head 0.56 across, barrel 0.14 wide reaching 0.70. Only its rendering is raised (today's is still the Story 3.6
// placeholder of flat shapes). The barrel sweeps every direction, so nothing may stand up beside the head: the new part sits
// ON TOP of the head, on its axis (ST-A, ST-B), or lies lower than the barrel (ST-C's eyes).
//
// ONE SIGNAL (all looks): a small cold cyan light, the colour of the turret's own bullets (`ProjectileView › TURRET_COLOR`).
// Not red (danger), amber (events), green (gas, acid) or plain white (pick-ups, people). The gun fires cyan: the thing that
// decides where the cyan goes is cyan too.
//
// DAMAGE: one kind, claws and blows. Raked paint, dents, a split board; the brain takes the same blow. It still works down
// to 0 HP, so its light goes dim, never out.
//
// ST-A "THE LOOKOUT": a street camera off a traffic pole, bolted on the gun's axis on its own pan head. It has the one thing
//   everyone reads as "it is watching": a lens on a body that turns.
//   Bottom to top: planks · plate (bolted on the planks) · bearing ring · barrel (goes into the head) · head · pan head (on
//   the head's axis, so camera and gun turn apart) · cable (from the camera's tail down the hollow axis) · camera body ·
//   sun hood (over the body, past the lens: from above the glass is only an edge) · light from under the hood.
// ST-B "THE EAR": a TV dish with a microphone at its focus. It HEARS the Screamer draw breath, which is exactly what this
//   turret does first. The dish is a bow with an arrow: its curve and arm point even at 20 px.
//   Bottom to top: the same turret · clamp and pan head · battery behind (weighs against the dish) · dish (tilted up a little,
//   so its hollow shows) · arm (from the dish's foot, forward) · microphone (at the focus, over the arm) · its lamp.
// ST-C "THE BACKPACK BRAIN": a survivor's tablet taped on the head, four doorbell cameras screwed to the corners of the
//   base. Nothing turns: the eye that sees the target lights up, and the tablet shows what it sees.
//   Bottom to top: planks · eyes (on the bare corners of the planks, 0.08 high: the barrel passes over them) · plate · wires
//   (over the plate, under the head, up its hollow axis) · barrel · head · tablet · tape (over the tablet's ends) · screen light.
import { all, at, bx, cable, el, halo, line, poly, ringS, strokes, type Box, type Group, type Part, type Shape } from "../../14-5/src/kit";
import type { G } from "../../../../apps/client/src/render/city/lootObjects";

export const CYAN = "111,227,255";
export interface State {
  /** Where the gun and the brain point (rad, y down). */
  readonly gun: number;
  readonly brain: number;
  readonly hurt: boolean;
  /** The brain's light: 0.45 watching · 1 it has chosen · 0.3 badly damaged. */
  readonly light: number;
}
export interface Take { readonly id: string; readonly name: string; readonly groups: (s: State) => Group[]; readonly glow: (g: G, s: State) => void }

const P = (shape: Shape, blur: number, amount: number, col: string, mat: Part["mat"] = "paint", o: Partial<Part> = {}): Part => ({ shape, blur, amount, col, mat, ...o });
const FULL: Box = [-1, -1, 1, 1];
const D = Math.PI / 180;
/** A point given along / across a part turned by `a`, in the footprint's frame. */
const pt = (a: number, u: number, v: number): [number, number] => [u * Math.cos(a) - v * Math.sin(a), u * Math.sin(a) + v * Math.cos(a)];
const rake = (x: number, y: number, a: number, len: number, gap: number, w: number): Shape => at(x, y, a, strokes(w, [-len / 2, -gap, len / 2, -gap * 1.3], [-len * 0.42, 0, len * 0.55, 0], [-len / 2, gap, len * 0.4, gap * 1.2]));

// ─── today's turret, properly lit ───
const PLANKS: readonly (readonly [number, number])[] = [[-0.375, 0], [-0.125, 0.006], [0.125, -0.004], [0.375, 0.003]];
export function base(s: State, over: readonly Group[] = [], wires: readonly Group[] = []): Group[] {
  const h = s.hurt;
  const boards = PLANKS.map(([x, dy], i): Part => P(h && i === 3 ? poly([0.255, -0.5], [0.497, -0.5], [0.497, -0.12], [0.43, -0.2], [0.4, -0.05], [0.33, -0.16], [0.255, -0.06]) : h && i === 0 ? poly([-0.497, -0.49], [-0.255, -0.49], [-0.255, 0.49], [-0.36, 0.42], [-0.4, 0.47], [-0.497, 0.31]) : bx(x, dy, 0.242, 0.99, 0.012), 0.012, 0.3, ["#7a5230", "#6a4526", "#805734", "#70492a"][i]!, "wood"));
  if (h) boards.push(P(at(0.385, 0.24, 0.07, poly([-0.12, -0.1], [-0.03, -0.18], [0.03, -0.06], [0.12, -0.13], [0.12, 0.25], [-0.12, 0.25])), 0.012, 0.3, "#70492a", "wood"));
  const nails = all(...[-0.43, -0.32, -0.18, -0.07, 0.07, 0.18, 0.32, 0.43].flatMap((x) => [el(x, -0.445, 0.011), el(x, 0.445, 0.011)]));
  return [
    { name: "planks", box: FULL, z: 0.14, seed: 3, mud: 0.5, engrave: all(nails, ...(h ? [rake(-0.36, 0.43, -0.9, 0.2, 0.035, 0.014)] : [])), parts: boards },
    ...over,
    { name: "plate", box: FULL, z: 0.22, seed: 11, mud: 0.45, depth: 0.42,
      engrave: all(ringS(0, 0, 0.335, 0.012), ...(h ? [rake(-0.24, 0.26, 0.75, 0.3, 0.045, 0.02), rake(0.3, -0.29, 0.5, 0.18, 0.03, 0.014)] : [])),
      parts: [P(h ? poly([-0.38, -0.38], [0.38, -0.38], [0.38, 0.24], [0.33, 0.3], [0.3, 0.38], [-0.38, 0.38]) : bx(0, 0, 0.76, 0.76, 0.03), 0.016, 0.55, "#56626e", "steel", { rust: h ? 2.1 : 1.1 }), ...[[-1, -1], [1, -1], [-1, 1], ...(h ? [] : [[1, 1]])].map(([x, y]) => P(el(x! * 0.315, y! * 0.315, 0.032), 0.012, 0.35, "#8a949c", "steel"))] },
    ...wires,
    { name: "ring", box: FULL, z: 0.12, seed: 14, mud: 0.2, parts: [P(el(0, 0, 0.305), 0.014, 0.4, "#23292f", "steel")] },
  ];
}
export function gun(s: State): Group[] {
  const a = s.gun;
  const h = s.hurt;
  const slots = strokes(0.03, ...[0.36, 0.42, 0.48, 0.54].map((x) => [x, -0.028, x, 0.028] as const));
  return [
    { name: "barrel", box: FULL, z: 0.9, lift: 0.55, seed: 21, mud: 0.15, depth: 0.55, engrave: at(0, 0, a, slots),
      parts: [P(at(0, 0, a, bx(0.32, 0, 0.64, 0.14, 0.02)), 0.045, 1.1, "#3a424b", "steel"), P(at(0, 0, a, bx(0.645, 0, 0.11, 0.155, 0.025)), 0.03, 0.5, "#2a3037", "steel"), P(at(0, 0, a, bx(0.685, 0, 0.03, 0.07, 0.01)), 0.006, -0.4, "#0c0e10", "rubber")] },
    { name: "head", box: FULL, z: 0.55, seed: 24, mud: 0.3, depth: 0.45,
      engrave: all(at(0, 0, a, all(ringS(0, 0, 0.205, 0.009), strokes(0.01, [-0.27, 0.0, -0.205, 0.0]))), ...(h ? [at(0, 0, a, all(rake(-0.13, 0.13, 0.6, 0.26, 0.045, 0.02), rake(0.1, -0.19, -0.35, 0.16, 0.03, 0.014)))] : [])),
      heightAt: (x, y) => { const r2 = (x * x + y * y) / 0.0784; const [du, dv] = pt(a, -0.12, -0.13); const q = Math.hypot(x - du, y - dv) / 0.09; return Math.max(0, 1 - r2) * 0.7 - (h && q < 1 ? (1 - q * q) * 0.55 : 0); },
      parts: [P(el(0, 0, 0.28), 0.022, 0.8, "#83909c", "steel", { rust: h ? 1.9 : 0.8 }), ...[45, 135, 225, 315].map((d) => P(el(...pt(a + d * D, 0.243, 0), 0.017), 0.006, 0.2, "#59636c", "steel"))] },
  ];
}

// ─── light ───
/** Light thrown forward from (x, y) along `a`: a soft cone, `len` long. */
function beam(g: G, x: number, y: number, a: number, len: number, half: number, k: number): void {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  const q = g.createRadialGradient(0, 0, 0, 0, 0, len);
  q.addColorStop(0, `rgba(${CYAN},${0.5 * k})`);
  q.addColorStop(0.35, `rgba(${CYAN},${0.2 * k})`);
  q.addColorStop(1, `rgba(${CYAN},0)`);
  g.fillStyle = q;
  g.filter = `blur(${(0.055 * Math.hypot(g.getTransform().a, g.getTransform().b)).toFixed(1)}px)`; // spill from a lamp, not a ray
  g.beginPath();
  g.moveTo(0, 0);
  g.arc(0, 0, len, -half, half);
  g.fill();
  g.restore();
}
function lit(g: G, k: number, shape: Shape, core = 0.75): void {
  g.save();
  g.globalCompositeOperation = "source-over";
  g.fillStyle = g.strokeStyle = `rgba(${CYAN},${k})`;
  shape(g);
  g.restore();
  g.save();
  g.globalAlpha = core * k * 0.5;
  g.fillStyle = g.strokeStyle = "#fff";
  shape(g);
  g.restore();
}

// ─── ST-A ───
/** The camera's own shift: a blow knocks it off its axis. */
const camAt = (s: State): [number, number, number] => (s.hurt ? [0.03, 0.05, s.brain + 0.12] : [0, 0, s.brain]);
const A: Take = {
  id: "ST-A", name: "The lookout: a street camera on the gun",
  groups: (s) => {
    const [cx, cy, a] = camAt(s);
    const C = (f: Shape): Shape => at(cx, cy, a, f);
    const t1 = pt(a, -0.2, 0), t2 = pt(a, -0.33, 0.05), t3 = pt(a, -0.27, 0.16), t4 = pt(a, -0.1, 0.13);
    const w = (p: [number, number]): [number, number] => [p[0] + cx, p[1] + cy];
    return [
      ...base(s), ...gun(s),
      { name: "pan head", box: FULL, z: 0.14, seed: 31, mud: 0.1, parts: [P(el(0, 0, 0.1), 0.02, 0.6, "#2c3238", "steel"), P(C(bx(0.02, 0, 0.11, 0.215, 0.012)), 0.01, 0.4, "#3b434a", "steel")] },
      { name: "cable", box: FULL, z: 0.08, seed: 33, mud: 0, parts: [P(cable(0.026, w(t1), w(t2), w(t3), w(t4)), 0.01, 0.4, "#15171a", "rubber")] },
      { name: "camera", box: FULL, z: 0.42, lift: 0.14, seed: 35, mud: 0.28, depth: 0.4,
        engrave: C(all(strokes(0.008, [-0.15, -0.08, -0.15, 0.08]), ...(s.hurt ? [rake(-0.02, 0.01, 0.9, 0.17, 0.035, 0.016)] : []))),
        parts: [P(C(bx(0.03, 0, 0.42, 0.15, 0.03)), 0.035, 1.1, "#c6cac7", "paint", { rust: 0.2 }), P(C(bx(0.245, 0, 0.03, 0.135, 0.01)), 0.008, -0.2, "#14181c", "glass")] },
      { name: "hood", box: FULL, z: 0.06, seed: 38, mud: 0.16, depth: 0.35, engrave: C(all(el(-0.08, 0, 0.012), el(0.13, 0, 0.012))),
        parts: [P(C(s.hurt ? poly([-0.13, -0.095], [0.2, -0.095], [0.235, -0.05], [0.18, 0.0], [0.23, 0.03], [0.16, 0.095], [-0.13, 0.095]) : bx(0.065, 0, 0.39, 0.19, 0.022)), 0.022, 0.5, "#eceee9", "paint", { rust: s.hurt ? 1.5 : 0.35 })] },
    ];
  },
  glow: (g, s) => {
    const [cx, cy, a] = camAt(s);
    const [x, y] = pt(a, 0.275, 0);
    beam(g, cx + x, cy + y, a, 0.5, 0.6, s.light);
    halo(g, cx + x, cy + y, 0.2, CYAN, 0.75 * s.light);
    lit(g, Math.min(1, s.light * 1.2), at(cx, cy, a, bx(0.272, 0, 0.026, s.hurt ? 0.06 : 0.12, 0.012)));
  },
};

// ─── ST-B ───
const RX = 0.115, RY = 0.3;
const dishAt = (s: State): [number, number, number] => (s.hurt ? [-0.02, 0.03, s.brain + 0.2] : [0, 0, s.brain]);
const B: Take = {
  id: "ST-B", name: "The ear: a TV dish with a microphone",
  groups: (s) => {
    const [cx, cy, a] = dishAt(s);
    const C = (f: Shape): Shape => at(cx, cy, a, f);
    const own = (x: number, y: number): [number, number] => { const dx = x - cx, dy = y - cy; return [dx * Math.cos(a) + dy * Math.sin(a), -dx * Math.sin(a) + dy * Math.cos(a)]; };
    // the back shell bulges behind the rim; hurt, one end is folded in
    const shell: Shape = (g) => { g.beginPath(); g.ellipse(0.03, 0, RX + 0.075, RY, 0, Math.PI / 2, Math.PI * 1.5); g.ellipse(0.03, 0, RX, RY, 0, -Math.PI / 2, Math.PI / 2); g.closePath(); g.fill(); };
    const bite: Shape = (g) => { shell(g); };
    const rim: Shape = (g) => { g.lineWidth = 0.02; g.beginPath(); g.ellipse(0.03, 0, RX - 0.01, RY - 0.01, 0, 0, Math.PI * 2); g.stroke(); };
    return [
      ...base(s), ...gun(s),
      { name: "battery", box: FULL, z: 0.2, seed: 41, mud: 0.2, engrave: C(strokes(0.008, [-0.21, -0.075, -0.21, 0.075])),
        parts: [P(C(bx(-0.175, 0, 0.11, 0.17, 0.012)), 0.014, 0.7, "#24282c", "rubber"), P(C(bx(-0.175, 0, 0.045, 0.176, 0.004)), 0.006, 0.15, "#8b8d88", "cloth"), P(el(0, 0, 0.095), 0.02, 0.5, "#30363c", "steel")] },
      { name: "dish", box: FULL, z: 0.42, lift: 0.18, seed: 44, mud: 0.4, depth: 0.5,
        engrave: C(all(el(0.03, -0.09, 0.01), el(0.03, 0.09, 0.01), ...(s.hurt ? [rake(0.03, -0.12, 1.2, 0.17, 0.026, 0.016), line(0.012, [0.03, 0.29], [0.0, 0.2], [0.05, 0.14])] : []))),
        heightAt: (x, y) => { const [u, v] = own(x, y); const q = ((u - 0.03) / RX) ** 2 + (v / RY) ** 2; const f = s.hurt ? Math.max(0, 1 - Math.hypot((u - 0.02) / 0.1, (v - 0.21) / 0.1)) * 1.1 : 0; return (q < 1 ? q * 1.35 - 1.0 : 0.2) - f; },
        parts: [P(C(bite), 0.02, 0.7, "#9aa09f", "paint", { rust: s.hurt ? 1.7 : 1 }), P(C(el(0.03, 0, RX, RY)), 0.006, 0.1, "#c3c7c2", "paint", { rust: s.hurt ? 1.8 : 1.1 }), P(C(rim), 0.006, 0.45, "#dadcd6", "paint", { wear: s.hurt ? 0.45 : 0.28 })] },
      { name: "arm", box: FULL, z: 0.12, lift: 0.02, seed: 47, mud: 0.15,
        parts: [P(C(s.hurt ? line(0.026, [0.03, 0], [0.18, 0.015], [0.29, 0.09]) : line(0.026, [0.03, 0], [0.31, 0])), 0.009, 0.5, "#525b63", "steel"), P(C(s.hurt ? at(0.3, 0.1, 0.6, bx(0, 0, 0.09, 0.085, 0.025)) : bx(0.325, 0, 0.09, 0.085, 0.025)), 0.018, 0.7, "#22272c", "rubber")] },
    ];
  },
  glow: (g, s) => {
    const [cx, cy, a] = dishAt(s);
    const m = s.hurt ? [0.3, 0.1] as const : [0.325, 0] as const;
    const p = pt(a, m[0], m[1]);
    // the lamp shines back into the dish: at night the whole bow is lit from inside
    g.save();
    g.translate(cx, cy);
    g.rotate(a);
    g.beginPath();
    g.ellipse(0.03, 0, RX, RY, 0, 0, Math.PI * 2);
    g.clip();
    halo(g, 0.2, m[1] * 0.6, 0.42, CYAN, 0.6 * s.light);
    halo(g, 0.1, 0, 0.36, CYAN, 0.32 * s.light);
    g.restore();
    halo(g, cx + p[0], cy + p[1], 0.24, CYAN, 0.7 * s.light);
    lit(g, Math.min(1, s.light * 1.2), el(cx + p[0], cy + p[1], 0.03));
  },
};

// ─── ST-C ───
const EYES = [45, 135, 225, 315].map((d) => ({ a: d * D, x: Math.sign(Math.cos(d * D)) * 0.435, y: Math.sign(Math.sin(d * D)) * 0.435 }));
/** How much eye `i` sees the target: the nearest one or two light up. */
const sees = (i: number, a: number): number => { const c = Math.cos(EYES[i]!.a - a); return c < 0.55 ? 0 : Math.min(1, (c - 0.55) / 0.3); };
const SW = 0.21, SH = 0.3; // the tablet: 0.24 x 0.33 with its frame, across the gun
const C: Take = {
  id: "ST-C", name: "The backpack brain: a taped tablet and four eyes",
  groups: (s) => {
    const a = s.gun + (s.hurt ? 0.16 : 0.03);
    const T = (f: Shape): Shape => at(...pt(s.gun, -0.045, 0), a, f);
    const wire = (i: number, col: string): Part => { const e = EYES[i]!; return P(s.hurt && i === 0 ? cable(0.024, [e.x * 0.95, e.y * 0.95], [e.x * 0.62, e.y * 0.98], [0.16, 0.45]) : cable(0.024, [e.x * 0.95, e.y * 0.95], [e.x * (i % 2 ? 0.72 : 0.9), e.y * (i % 2 ? 0.9 : 0.66)], [e.x * 0.5, e.y * 0.45], [0, 0]), 0.009, 0.45, col, "rubber"); };
    const eyes: Group = { name: "eyes", box: FULL, z: 0.08, seed: 52, mud: 0.15, parts: EYES.flatMap((e) => [P(at(e.x, e.y, e.a, bx(0, 0, 0.1, 0.12, 0.028)), 0.014, 0.6, "#d0d3cf", "paint"), P(at(e.x, e.y, e.a, el(0.028, 0, 0.026)), 0.005, 0.15, "#12161a", "glass")]) };
    const wires: Group = { name: "wires", box: FULL, z: 0.03, seed: 54, mud: 0.05, parts: [wire(0, "#17191c"), wire(1, "#a9adab"), wire(2, "#17191c"), wire(3, "#a9adab")] };
    return [
      ...base(s, [eyes], [wires]), ...gun(s),
      { name: "tablet", box: FULL, z: 0.05, seed: 57, mud: 0.05, parts: [P(T(bx(0, 0, SW + 0.04, SH + 0.05, 0.026)), 0.012, 0.6, "#1b1e22", "rubber"), P(T(bx(0, 0, SW, SH, 0.006)), 0.003, -0.05, "#101a20", "glass")] },
      { name: "tape", box: FULL, z: 0.012, seed: 59, mud: 0.25, engrave: T(strokes(0.006, [-0.12, -0.152, 0.16, -0.146], [-0.16, 0.148, 0.1, 0.154])),
        parts: [P(T(at(0, -0.15, 0.05, bx(0, 0, 0.42, 0.055, 0.004))), 0.005, 0.25, "#8f9390", "cloth"), ...(s.hurt ? [P(T(at(-0.08, 0.15, -0.3, bx(0, 0, 0.2, 0.055, 0.004))), 0.005, 0.25, "#8f9390", "cloth")] : [P(T(at(0, 0.15, -0.06, bx(0, 0, 0.42, 0.055, 0.004))), 0.005, 0.25, "#8f9390", "cloth")])] },
    ];
  },
  glow: (g, s) => {
    const a = s.gun + (s.hurt ? 0.16 : 0.03);
    const [tx, ty] = pt(s.gun, -0.045, 0);
    const k = 0.55 + 0.45 * s.light;
    halo(g, tx, ty, 0.42, CYAN, 0.34 * k);
    g.save();
    g.translate(tx, ty);
    g.rotate(a);
    g.beginPath();
    g.rect(-SW / 2, -SH / 2 + 0.028, SW, SH - 0.056);
    g.clip();
    g.fillStyle = `rgba(16,40,50,${0.95 * k})`;
    g.fillRect(-0.2, -0.2, 0.4, 0.4);
    // a doorbell app: the picture of the eye that sees the target, large, a dark figure in it; the other three small beside it
    g.globalCompositeOperation = "source-over"; // the picture has darks in it
    const L = 0.35 + 0.65 * s.light;
    const pic = g.createLinearGradient(-0.03, 0, 0.1, 0);
    pic.addColorStop(0, `rgba(96,168,186,${L})`);
    pic.addColorStop(0.55, `rgba(176,226,236,${L})`);
    pic.addColorStop(1, `rgba(120,190,206,${L})`);
    g.fillStyle = pic;
    g.fillRect(-0.035, -0.118, 0.135, 0.236);
    g.fillStyle = `rgba(10,24,30,${0.4 + 0.5 * s.light})`; // the figure stands up in the picture (its head toward the gun's muzzle)
    g.beginPath();
    g.ellipse(0.062, 0.012, 0.017, 0.015, 0, 0, 7);
    g.ellipse(0.004, 0.012, 0.045, 0.034, 0, 0, 7);
    g.fill();
    for (let i = 0; i < 3; i++) {
      g.fillStyle = `rgba(62,104,118,${0.8 * k})`;
      g.fillRect(-0.1, -0.114 + i * 0.079, 0.055, 0.068);
      g.fillStyle = "rgba(10,22,28,0.6)";
      g.fillRect(-0.1, -0.1 + i * 0.079, 0.024, 0.03);
    }
    if (s.hurt) { // the cracked glass: dark lines and a dead corner
      g.globalCompositeOperation = "destination-out";
      g.lineWidth = 0.009;
      g.beginPath();
      for (const [x, y] of [[0.12, -0.12], [-0.12, -0.05], [-0.1, 0.13], [0.03, 0.14], [0.12, 0.05]] as const) { g.moveTo(0.03, 0.02); g.lineTo(x, y); }
      g.stroke();
      g.beginPath();
      g.moveTo(0.03, 0.02); g.lineTo(0.12, 0.05); g.lineTo(0.12, 0.15); g.lineTo(0.03, 0.15);
      g.fill();
    }
    g.restore();
    // the barrel passes over the eyes: it hides the lamp, never its light on the street beyond
    const barrel: Shape = at(0, 0, s.gun, bx(0.35, 0, 0.7, 0.155, 0.02));
    EYES.forEach((e, i) => {
      const n = sees(i, s.brain) * s.light;
      if (n < 0.05 || (s.hurt && i === 0)) return;
      const [x, y] = [e.x + Math.cos(e.a) * 0.028, e.y + Math.sin(e.a) * 0.028];
      beam(g, x, y, s.brain, 0.4, 0.65, n);
      halo(g, x, y, 0.17, CYAN, 0.7 * n);
      lit(g, n, el(x, y, 0.027));
    });
    g.save();
    g.globalCompositeOperation = "destination-out";
    g.beginPath();
    g.arc(0, 0, 1, 0, Math.PI * 2);
    g.arc(0, 0, 0.29, 0, Math.PI * 2, true);
    g.clip();
    g.fillStyle = "#000";
    barrel(g);
    g.restore();
  },
};
export const TAKES: readonly Take[] = [A, B, C];

/** The cue (proposal): four short ticks close in on the chosen zombie's feet, once, when the brain picks one that is NOT the nearest. */
export function drawCue(g: G, r = 0.62): void {
  g.lineCap = "round";
  for (const [w, c] of [[0.13, "rgba(6,12,15,0.55)"], [0.07, `rgba(${CYAN},0.95)`]] as const) {
    g.lineWidth = w;
    g.strokeStyle = c;
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.arc(0, 0, r, (i * 90 + 45 - 17) * D, (i * 90 + 45 + 17) * D);
      g.stroke();
    }
  }
}
