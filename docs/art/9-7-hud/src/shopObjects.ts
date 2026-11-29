/**
 * Story 9.7 UI art, page 4: the shop's OBJECTS, shared by the three takes (one world, one light: the takes differ in
 * what the object lies on, never in the object).
 *
 * Brief (dead-city-model §1): "every item is a real thing you could pick up in the Dead City, photographed under the
 * street's key light". So:
 *  - One key light from the upper left (palette.ts LIGHT_DIR), cool tint; shading is soft colour steps only (§4: no
 *    baked hot highlights, no hard specks, no fine parallel lines, grooves ~-0.26), so the game's static relight
 *    (`render/city/relight.ts`, the 9.14 atlas way) turns the colour regions into volumes. Every object goes through
 *    that relight here, exactly as an atlas bake would.
 *  - Keep the chosen design, raise the rendering (§3): the weapons are the game's own painters (`paintWeaponIcon`,
 *    every look I / III / IV) relit; the gear (GR6) and consumables (CI4) keep their objects, colours and silhouettes
 *    (olive vest, dark plate carrier with three plates, red runner with white sole, red kit bag with cross and syringe,
 *    black torch with beam, white medkit, olive grenade, green molotov) but lose the cartoon (black outline, speed
 *    lines, flat fills) and gain their materials: Cordura weave and webbing on the vests, mesh and rubber on the shoe,
 *    nylon on the bag, anodised aluminium on the torch, enamelled steel on the medkit, cast iron on the grenade, glass
 *    on the bottle. Damage is one kind per object (wear on the edges the hands touch: scuffs, not wounds).
 *  - One glow system: only the molotov's rag flame and the torch's beam emit (flame hue: the relight's own emissive
 *    test keeps them bright); nothing else glows.
 *  - The Pistol has no shop icon today (its upgrade row has none); it gets one here, drawn the same way.
 */
import { paintWeaponIcon, ICON_W, ICON_H } from "../../../../apps/client/src/render/city/weaponArt";
import { relight } from "../../../../apps/client/src/render/city/relight";

type G = CanvasRenderingContext2D;
export const mk = (w: number, h: number): HTMLCanvasElement => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Output density of an object picture: 3 px per CSS px (crisp on dpr 3). */
export const OBJ_K = 3;
/** Supersampling of the drawing fed to the relight (as the atlas bake does). */
const SS = 3;

// ---------------------------------------------------------------------------------------------- material helpers (unit box)
type Path = (g: G) => void;
const fillPath = (g: G, p: Path, f: string | CanvasGradient | CanvasPattern): void => { g.beginPath(); p(g); g.fillStyle = f; g.fill(); };
/** A region in its base colour with a soft key-light step (upper-left lighter, lower-right darker). */
function region(g: G, p: Path, base: string, box: [number, number, number, number], tex?: CanvasPattern, texA = 0.25): void {
  fillPath(g, p, base);
  g.save(); g.beginPath(); p(g); g.clip();
  const [x, y, w, h] = box;
  const gr = g.createLinearGradient(x, y, x + w, y + h);
  gr.addColorStop(0, "rgba(255,255,255,0.16)"); gr.addColorStop(0.45, "rgba(255,255,255,0)"); gr.addColorStop(1, "rgba(0,0,0,0.30)");
  g.fillStyle = gr; g.fillRect(x - 0.1, y - 0.1, w + 0.2, h + 0.2);
  if (tex) { g.globalAlpha = texA; g.globalCompositeOperation = "overlay"; g.fillStyle = tex; g.fillRect(x - 0.1, y - 0.1, w + 0.2, h + 0.2); }
  g.restore();
}
/** A soft groove / seam (§4: about -0.26, thin, never a second outline). */
function groove(g: G, p: Path, w: number, a = 0.26): void {
  g.save(); g.beginPath(); p(g); g.strokeStyle = `rgba(0,0,0,${a})`; g.lineWidth = w; g.lineCap = "round"; g.lineJoin = "round"; g.stroke(); g.restore();
}
/** The lit lip just above-left of a groove (the edge that faces the light). */
function lip(g: G, p: Path, w: number, a = 0.12): void {
  g.save(); g.translate(-w * 0.6, -w * 0.6); g.beginPath(); p(g); g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = w * 0.7; g.lineCap = "round"; g.stroke(); g.restore();
}
/** Soft wear patches (radial, low contrast: §4 no hard specks). */
function wear(g: G, p: Path, seed: number, n: number, light: boolean, r0 = 0.04): void {
  const r = rng(seed);
  g.save(); g.beginPath(); p(g); g.clip();
  for (let i = 0; i < n; i++) {
    const x = r(), y = r(), rr = r0 * (0.6 + r());
    const gr = g.createRadialGradient(x, y, 0, x, y, rr);
    gr.addColorStop(0, light ? "rgba(255,250,240,0.10)" : "rgba(20,16,10,0.16)"); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2);
  }
  g.restore();
}
let WEAVE: HTMLCanvasElement | null = null, MESH: HTMLCanvasElement | null = null, NOISE: HTMLCanvasElement | null = null;
/** Cordura weave: soft basket cells (no parallel striations). */
function weave(g: G, scale: number): CanvasPattern {
  WEAVE ??= (() => { const c = mk(16, 16), x = c.getContext("2d") as G; x.fillStyle = "#808080"; x.fillRect(0, 0, 16, 16);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const gr = x.createRadialGradient(i * 4 + 2, j * 4 + 2, 0, i * 4 + 2, j * 4 + 2, 2.6); const v = (i + j) % 2 ? 150 : 105; gr.addColorStop(0, `rgb(${v},${v},${v})`); gr.addColorStop(1, "rgb(128,128,128)"); x.fillStyle = gr; x.fillRect(i * 4, j * 4, 4, 4); }
    return c; })();
  const p = g.createPattern(WEAVE, "repeat") as CanvasPattern; p.setTransform(new DOMMatrix().scale(scale)); return p;
}
function mesh(g: G, scale: number): CanvasPattern {
  MESH ??= (() => { const c = mk(12, 12), x = c.getContext("2d") as G; x.fillStyle = "#909090"; x.fillRect(0, 0, 12, 12);
    for (const [cx, cy] of [[3, 3], [9, 9]]) { const gr = x.createRadialGradient(cx, cy, 0, cx, cy, 2.8); gr.addColorStop(0, "#3a3a3a"); gr.addColorStop(1, "#909090"); x.fillStyle = gr; x.fillRect(cx - 3, cy - 3, 6, 6); }
    return c; })();
  const p = g.createPattern(MESH, "repeat") as CanvasPattern; p.setTransform(new DOMMatrix().scale(scale)); return p;
}
function noise(g: G, scale: number): CanvasPattern {
  NOISE ??= (() => { const c = mk(64, 64), x = c.getContext("2d") as G, r = rng(41); const d = x.createImageData(64, 64);
    for (let i = 0; i < d.data.length; i += 4) { const v = 96 + r() * 64; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } x.putImageData(d, 0, 0);
    const b = mk(64, 64), bx = b.getContext("2d") as G; bx.filter = "blur(0.8px)"; for (const dx of [-64, 0, 64]) for (const dy of [-64, 0, 64]) bx.drawImage(c, dx, dy); return b; })();
  const p = g.createPattern(NOISE, "repeat") as CanvasPattern; p.setTransform(new DOMMatrix().scale(scale)); return p;
}
const RR = (x: number, y: number, w: number, h: number, r: number): Path => (g) => g.roundRect(x, y, w, h, r);
const ELL = (x: number, y: number, rx: number, ry: number, rot = 0): Path => (g) => g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
const POLY = (pts: number[]): Path => (g) => { g.moveTo(pts[0]!, pts[1]!); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i]!, pts[i + 1]!); g.closePath(); };

// ---------------------------------------------------------------------------------------------- the items (unit box, facing the viewer, light upper left)
const U = 1 / 360; // one design px at 360 px: textures are scaled in these
const VEST: Path = (g) => {
  g.moveTo(0.27, 0.12); g.lineTo(0.39, 0.12); g.quadraticCurveTo(0.42, 0.3, 0.5, 0.33); g.quadraticCurveTo(0.58, 0.3, 0.61, 0.12); g.lineTo(0.73, 0.12);
  g.lineTo(0.76, 0.3); g.quadraticCurveTo(0.86, 0.36, 0.86, 0.46); g.lineTo(0.86, 0.86); g.quadraticCurveTo(0.86, 0.9, 0.82, 0.9); g.lineTo(0.18, 0.9); g.quadraticCurveTo(0.14, 0.9, 0.14, 0.86);
  g.lineTo(0.14, 0.46); g.quadraticCurveTo(0.14, 0.36, 0.24, 0.3); g.closePath();
};
function webbing(g: G, x0: number, x1: number, ys: number[], col: string): void {
  for (const y of ys) {
    region(g, RR(x0, y, x1 - x0, 0.045, 0.006), col, [x0, y, x1 - x0, 0.045], weave(g, U * 1.2), 0.35);
    groove(g, (q) => { q.moveTo(x0, y + 0.047); q.lineTo(x1, y + 0.047); }, 0.008, 0.22);
    for (let x = x0 + 0.07; x < x1 - 0.03; x += 0.11) groove(g, (q) => { q.moveTo(x, y + 0.006); q.lineTo(x, y + 0.04); }, 0.01, 0.2);
  }
}
const ITEMS: Record<string, (g: G) => void> = {
  body_armor_1(g) {
    // soft olive vest: Cordura, a zip down the centre, two webbing rows, worn shoulder edges
    region(g, VEST, "#5f6844", [0.14, 0.12, 0.72, 0.78], weave(g, U * 1.4), 0.32);
    wear(g, VEST, 3, 9, true, 0.06); wear(g, VEST, 4, 6, false, 0.05);
    groove(g, (q) => { q.moveTo(0.5, 0.34); q.lineTo(0.5, 0.9); }, 0.018, 0.3);
    lip(g, (q) => { q.moveTo(0.5, 0.34); q.lineTo(0.5, 0.9); }, 0.012);
    webbing(g, 0.18, 0.46, [0.58, 0.68], "#4f5838"); webbing(g, 0.54, 0.82, [0.58, 0.68], "#4f5838");
    groove(g, VEST, 0.012, 0.22);
  },
  body_armor_2(g) {
    // plate carrier: dark nylon, a raised front plate (steel grey), three olive mag pouches, laser-cut slots
    region(g, VEST, "#2c3034", [0.14, 0.12, 0.72, 0.78], weave(g, U * 1.4), 0.3);
    wear(g, VEST, 7, 8, true, 0.06);
    const plate = RR(0.27, 0.33, 0.46, 0.33, 0.05);
    region(g, plate, "#575e66", [0.27, 0.33, 0.46, 0.33], noise(g, U * 2), 0.25);
    groove(g, plate, 0.012, 0.3); lip(g, plate, 0.01, 0.1);
    for (const y of [0.42, 0.5, 0.58]) groove(g, (q) => { q.moveTo(0.34, y); q.lineTo(0.66, y); }, 0.022, 0.24);
    for (const x of [0.15, 0.4, 0.65]) { const p = RR(x, 0.7, 0.2, 0.18, 0.025); region(g, p, "#4c5432", [x, 0.7, 0.2, 0.18], weave(g, U * 1.2), 0.3); groove(g, (q) => { q.moveTo(x + 0.01, 0.745); q.lineTo(x + 0.19, 0.745); }, 0.01, 0.25); groove(g, p, 0.01, 0.25); }
    groove(g, VEST, 0.012, 0.22);
  },
  running_shoes(g) {
    // a red runner seen from the side, toe right: mesh upper, white foam sole with a darker tread, laces, a reflective stripe
    const up: Path = (q) => { q.moveTo(0.1, 0.66); q.quadraticCurveTo(0.1, 0.38, 0.22, 0.33); q.lineTo(0.36, 0.3); q.quadraticCurveTo(0.44, 0.42, 0.56, 0.48); q.quadraticCurveTo(0.8, 0.5, 0.9, 0.62); q.quadraticCurveTo(0.93, 0.68, 0.88, 0.7); q.lineTo(0.1, 0.7); q.closePath(); };
    region(g, up, "#b8352a", [0.1, 0.3, 0.83, 0.4], mesh(g, U * 1.6), 0.3);
    wear(g, up, 11, 5, false, 0.05);
    const heel: Path = (q) => { q.moveTo(0.1, 0.66); q.quadraticCurveTo(0.1, 0.4, 0.2, 0.35); q.lineTo(0.27, 0.34); q.quadraticCurveTo(0.24, 0.5, 0.26, 0.69); q.lineTo(0.1, 0.7); q.closePath(); };
    region(g, heel, "#8f281f", [0.1, 0.34, 0.17, 0.36]);
    const stripe: Path = (q) => { q.moveTo(0.33, 0.62); q.quadraticCurveTo(0.48, 0.5, 0.66, 0.5); q.lineTo(0.7, 0.54); q.quadraticCurveTo(0.52, 0.56, 0.4, 0.66); q.closePath(); };
    region(g, stripe, "#d9dbd8", [0.33, 0.5, 0.37, 0.16]);
    for (let i = 0; i < 4; i++) { const x = 0.38 + i * 0.045, y = 0.36 + i * 0.03; groove(g, (q) => { q.moveTo(x - 0.03, y + 0.025); q.lineTo(x + 0.035, y - 0.01); }, 0.016, 0.35); g.save(); g.translate(-0.003, -0.004); groove(g, (q) => { q.moveTo(x - 0.03, y + 0.025); q.lineTo(x + 0.035, y - 0.01); }, 0.012, 0); g.restore(); fillPath(g, (q) => { q.moveTo(x - 0.03, y + 0.022); q.lineTo(x + 0.035, y - 0.013); q.lineTo(x + 0.035, y - 0.003); q.lineTo(x - 0.03, y + 0.032); q.closePath(); }, "#e9e6dd"); }
    const sole: Path = (q) => { q.moveTo(0.08, 0.68); q.lineTo(0.9, 0.68); q.quadraticCurveTo(0.95, 0.7, 0.92, 0.76); q.quadraticCurveTo(0.9, 0.8, 0.84, 0.8); q.lineTo(0.12, 0.8); q.quadraticCurveTo(0.07, 0.79, 0.08, 0.68); q.closePath(); };
    region(g, sole, "#e4e0d6", [0.07, 0.68, 0.88, 0.12], noise(g, U * 2), 0.2);
    region(g, RR(0.1, 0.765, 0.81, 0.035, 0.012), "#6d6a63", [0.1, 0.765, 0.81, 0.035]);
    groove(g, (q) => { q.moveTo(0.09, 0.7); q.lineTo(0.91, 0.7); }, 0.008, 0.22);
    groove(g, up, 0.01, 0.22);
  },
  revive_kit(g) {
    // a red nylon trauma bag with a white cross, a syringe tucked under its strap
    const handle: Path = (q) => { q.moveTo(0.3, 0.34); q.quadraticCurveTo(0.3, 0.14, 0.47, 0.14); q.quadraticCurveTo(0.64, 0.14, 0.64, 0.34); };
    g.save(); g.beginPath(); handle(g); g.strokeStyle = "#3a1310"; g.lineWidth = 0.07; g.lineCap = "round"; g.stroke(); g.strokeStyle = "rgba(255,255,255,0.08)"; g.lineWidth = 0.02; g.translate(-0.01, -0.01); g.beginPath(); handle(g); g.stroke(); g.restore();
    const bag = RR(0.1, 0.32, 0.74, 0.56, 0.08);
    region(g, bag, "#a82a20", [0.1, 0.32, 0.74, 0.56], weave(g, U * 1.4), 0.3);
    wear(g, bag, 17, 7, true, 0.06);
    groove(g, (q) => { q.moveTo(0.13, 0.44); q.lineTo(0.81, 0.44); }, 0.014, 0.3); // the zip
    const cross: Path = (q) => { q.moveTo(0.4, 0.5); q.lineTo(0.5, 0.5); q.lineTo(0.5, 0.58); q.lineTo(0.58, 0.58); q.lineTo(0.58, 0.68); q.lineTo(0.5, 0.68); q.lineTo(0.5, 0.78); q.lineTo(0.4, 0.78); q.lineTo(0.4, 0.68); q.lineTo(0.32, 0.68); q.lineTo(0.32, 0.58); q.lineTo(0.4, 0.58); q.closePath(); };
    region(g, cross, "#ece8df", [0.32, 0.5, 0.26, 0.28], weave(g, U * 1.1), 0.2);
    groove(g, cross, 0.008, 0.18);
    // syringe: clear barrel (pale blue-grey), steel needle, grey plunger
    g.save(); g.translate(0.69, 0.46); g.rotate(-0.85);
    region(g, RR(-0.18, -0.035, 0.1, 0.07, 0.01), "#3d4146", [-0.18, -0.035, 0.1, 0.07]);
    region(g, RR(-0.1, -0.045, 0.26, 0.09, 0.02), "#cfd9df", [-0.1, -0.045, 0.26, 0.09]);
    region(g, RR(-0.07, -0.03, 0.15, 0.06, 0.01), "#9fb0a0", [-0.07, -0.03, 0.15, 0.06]);
    for (let i = 0; i < 3; i++) groove(g, (q) => { q.moveTo(-0.04 + i * 0.05, -0.045); q.lineTo(-0.04 + i * 0.05, -0.015); }, 0.008, 0.25);
    region(g, RR(0.16, -0.012, 0.14, 0.024, 0.01), "#b9c2ca", [0.16, -0.012, 0.14, 0.024]);
    g.restore();
    groove(g, bag, 0.012, 0.22);
  },
  tactical_flashlight(g) {
    // a black anodised torch, head up-right, its beam (the one emissive here) leaving the lens
    g.save(); g.globalCompositeOperation = "lighter";
    const bg = g.createLinearGradient(0.62, 0.38, 0.95, 0.06); bg.addColorStop(0, "rgba(255,238,190,0.55)"); bg.addColorStop(1, "rgba(255,230,170,0)");
    fillPath(g, POLY([0.6, 0.36, 0.7, 0.46, 0.98, 0.2, 0.84, 0.02]), bg); g.restore();
    g.save(); g.translate(0.42, 0.62); g.rotate(-0.8);
    const body = RR(-0.36, -0.06, 0.5, 0.12, 0.03);
    region(g, body, "#24272b", [-0.36, -0.06, 0.5, 0.12], noise(g, U * 1.5), 0.3);
    for (let i = 0; i < 5; i++) groove(g, (q) => { q.moveTo(-0.3 + i * 0.05, -0.055); q.lineTo(-0.3 + i * 0.05, 0.055); }, 0.016, 0.3); // knurled grip: few, large
    const head = RR(0.12, -0.095, 0.17, 0.19, 0.03);
    region(g, head, "#35393e", [0.12, -0.095, 0.17, 0.19], noise(g, U * 1.5), 0.3);
    groove(g, (q) => { q.moveTo(0.15, -0.09); q.lineTo(0.15, 0.09); }, 0.012, 0.3);
    region(g, RR(0.27, -0.08, 0.03, 0.16, 0.01), "#fff1c2", [0.27, -0.08, 0.03, 0.16]); // lens (warm white: lamp, kept bright)
    region(g, RR(-0.4, -0.05, 0.05, 0.1, 0.015), "#3a3e43", [-0.4, -0.05, 0.05, 0.1]);
    wear(g, body, 23, 5, true, 0.05);
    g.restore();
  },
  medkit(g) {
    // an enamelled white steel first-aid box: lid seam, chipped corner enamel (wear where hands open it), red cross
    const handle: Path = (q) => { q.moveTo(0.38, 0.3); q.lineTo(0.38, 0.2); q.lineTo(0.62, 0.2); q.lineTo(0.62, 0.3); };
    g.save(); g.beginPath(); handle(g); g.strokeStyle = "#2b2d31"; g.lineWidth = 0.06; g.lineJoin = "round"; g.stroke(); g.restore();
    const box = RR(0.1, 0.28, 0.8, 0.6, 0.06);
    region(g, box, "#e6e2d8", [0.1, 0.28, 0.8, 0.6], noise(g, U * 2), 0.18);
    wear(g, box, 31, 6, false, 0.05);
    groove(g, (q) => { q.moveTo(0.11, 0.42); q.lineTo(0.89, 0.42); }, 0.016, 0.28);
    lip(g, (q) => { q.moveTo(0.11, 0.42); q.lineTo(0.89, 0.42); }, 0.012, 0.15);
    for (const x of [0.2, 0.8]) region(g, RR(x - 0.04, 0.39, 0.08, 0.06, 0.012), "#8d9299", [x - 0.04, 0.39, 0.08, 0.06]); // latches
    const cross: Path = (q) => { q.moveTo(0.44, 0.48); q.lineTo(0.56, 0.48); q.lineTo(0.56, 0.57); q.lineTo(0.65, 0.57); q.lineTo(0.65, 0.69); q.lineTo(0.56, 0.69); q.lineTo(0.56, 0.78); q.lineTo(0.44, 0.78); q.lineTo(0.44, 0.69); q.lineTo(0.35, 0.69); q.lineTo(0.35, 0.57); q.lineTo(0.44, 0.57); q.closePath(); };
    region(g, cross, "#b8261c", [0.35, 0.48, 0.3, 0.3]);
    // chipped enamel on the lower corners: dark steel showing, soft-edged
    for (const [cx, cy] of [[0.86, 0.84], [0.14, 0.85]] as const) { const gr = g.createRadialGradient(cx, cy, 0, cx, cy, 0.05); gr.addColorStop(0, "rgba(60,58,54,0.55)"); gr.addColorStop(1, "rgba(60,58,54,0)"); g.save(); g.beginPath(); box(g); g.clip(); g.fillStyle = gr; g.fillRect(cx - 0.06, cy - 0.06, 0.12, 0.12); g.restore(); }
    groove(g, box, 0.012, 0.22);
  },
  grenades(g) {
    // a cast-iron frag grenade: olive paint worn to dark iron on the ridges, steel fuze, spoon and ring
    g.save(); g.beginPath(); g.arc(0.3, 0.2, 0.065, 0, Math.PI * 2); g.strokeStyle = "#9da3aa"; g.lineWidth = 0.026; g.stroke(); g.restore();
    const spoon: Path = (q) => { q.moveTo(0.52, 0.26); q.quadraticCurveTo(0.72, 0.26, 0.76, 0.44); q.quadraticCurveTo(0.78, 0.56, 0.72, 0.62); q.lineTo(0.68, 0.6); q.quadraticCurveTo(0.72, 0.46, 0.62, 0.34); q.lineTo(0.5, 0.34); q.closePath(); };
    region(g, RR(0.38, 0.22, 0.18, 0.14, 0.02), "#7e817c", [0.38, 0.22, 0.18, 0.14], noise(g, U * 1.5), 0.25);
    region(g, spoon, "#8c8e88", [0.5, 0.26, 0.28, 0.36]);
    const body = ELL(0.45, 0.6, 0.28, 0.3);
    region(g, body, "#59623f", [0.17, 0.3, 0.56, 0.6], noise(g, U * 2.2), 0.35);
    for (const y of [0.48, 0.6, 0.72]) { groove(g, (q) => { q.ellipse(0.45, y, 0.27, 0.035, 0, 0.1, Math.PI - 0.1); }, 0.016, 0.26); }
    for (const x of [0.32, 0.45, 0.58]) groove(g, (q) => { q.moveTo(x, 0.33); q.quadraticCurveTo(x + (x - 0.45) * 0.4, 0.6, x, 0.88); }, 0.014, 0.24);
    wear(g, body, 37, 7, true, 0.05);
    g.save(); g.beginPath(); body(g); g.clip(); const sh = g.createRadialGradient(0.36, 0.48, 0.02, 0.45, 0.6, 0.32); sh.addColorStop(0, "rgba(255,255,255,0.10)"); sh.addColorStop(1, "rgba(0,0,0,0.25)"); g.fillStyle = sh; g.fillRect(0, 0, 1, 1); g.restore();
  },
  molotovs(g) {
    // a green glass bottle, amber fuel inside, a cotton rag in the neck, lit (the one emissive: flame hue)
    const glow = g.createRadialGradient(0.5, 0.16, 0, 0.5, 0.16, 0.2); glow.addColorStop(0, "rgba(255,170,60,0.45)"); glow.addColorStop(1, "rgba(255,120,30,0)");
    g.save(); g.globalCompositeOperation = "lighter"; g.fillStyle = glow; g.fillRect(0.25, 0, 0.5, 0.4); g.restore();
    const flame: Path = (q) => { q.moveTo(0.5, 0.03); q.quadraticCurveTo(0.6, 0.14, 0.58, 0.22); q.quadraticCurveTo(0.55, 0.28, 0.5, 0.28); q.quadraticCurveTo(0.43, 0.27, 0.43, 0.2); q.quadraticCurveTo(0.43, 0.13, 0.5, 0.03); q.closePath(); };
    const fg = g.createLinearGradient(0.5, 0.05, 0.5, 0.28); fg.addColorStop(0, "#ff8a2a"); fg.addColorStop(0.55, "#ffb347"); fg.addColorStop(1, "#ffe9a8");
    fillPath(g, flame, fg);
    const rag: Path = (q) => { q.moveTo(0.44, 0.24); q.quadraticCurveTo(0.5, 0.21, 0.56, 0.24); q.lineTo(0.58, 0.33); q.quadraticCurveTo(0.66, 0.35, 0.68, 0.42); q.quadraticCurveTo(0.6, 0.4, 0.55, 0.38); q.lineTo(0.45, 0.38); q.closePath(); };
    region(g, rag, "#cfc3a5", [0.44, 0.21, 0.24, 0.21], weave(g, U * 1.1), 0.3);
    wear(g, rag, 43, 3, false, 0.04);
    const bottle: Path = (q) => { q.moveTo(0.45, 0.36); q.lineTo(0.55, 0.36); q.lineTo(0.55, 0.47); q.quadraticCurveTo(0.68, 0.52, 0.68, 0.62); q.lineTo(0.68, 0.88); q.quadraticCurveTo(0.68, 0.92, 0.64, 0.92); q.lineTo(0.36, 0.92); q.quadraticCurveTo(0.32, 0.92, 0.32, 0.88); q.lineTo(0.32, 0.62); q.quadraticCurveTo(0.32, 0.52, 0.45, 0.47); q.closePath(); };
    region(g, bottle, "#2c5232", [0.32, 0.36, 0.36, 0.56]);
    const fuel: Path = (q) => { q.moveTo(0.335, 0.66); q.lineTo(0.665, 0.66); q.lineTo(0.665, 0.88); q.quadraticCurveTo(0.665, 0.905, 0.64, 0.905); q.lineTo(0.36, 0.905); q.quadraticCurveTo(0.335, 0.905, 0.335, 0.88); q.closePath(); };
    region(g, fuel, "#8f6a24", [0.33, 0.66, 0.34, 0.25]);
    g.save(); g.beginPath(); bottle(g); g.clip(); fillPath(g, RR(0.36, 0.52, 0.05, 0.34, 0.025), "rgba(255,255,255,0.16)"); g.restore(); // the glass's one soft reflection (left = the light's side)
    groove(g, bottle, 0.01, 0.25);
  },
};

/** Emissive layers (drawn unrelit over the relit body): the molotov's flame, the torch's lens. */
const EMIT: Record<string, (g: G) => void> = {
  molotovs(g) {
    const glow = g.createRadialGradient(0.5, 0.17, 0, 0.5, 0.17, 0.2); glow.addColorStop(0, "rgba(255,160,50,0.5)"); glow.addColorStop(1, "rgba(255,120,30,0)");
    g.save(); g.globalCompositeOperation = "lighter"; g.fillStyle = glow; g.fillRect(0.25, 0, 0.5, 0.42); g.restore();
    const fg = g.createLinearGradient(0.5, 0.04, 0.5, 0.27); fg.addColorStop(0, "#ff7a1e"); fg.addColorStop(0.5, "#ffab3a"); fg.addColorStop(1, "#ffe39a");
    fillPath(g, (q) => { q.moveTo(0.5, 0.03); q.quadraticCurveTo(0.6, 0.14, 0.58, 0.21); q.quadraticCurveTo(0.55, 0.26, 0.5, 0.26); q.quadraticCurveTo(0.43, 0.25, 0.43, 0.2); q.quadraticCurveTo(0.43, 0.13, 0.5, 0.03); q.closePath(); }, fg);
    fillPath(g, ELL(0.5, 0.2, 0.025, 0.045), "rgba(255,250,225,0.8)");
  },
  tactical_flashlight(g) {
    g.save(); g.translate(0.42, 0.62); g.rotate(-0.8); fillPath(g, RR(0.27, -0.08, 0.03, 0.16, 0.01), "#fff4cf"); g.restore();
  },
};

/** A compact pistol (side view, muzzle right), drawn in the weapon icon's 96 × 44 box like the game's painters. */
function drawPistol(g: G): void {
  g.save(); g.translate(48, 22); g.scale(1.25, 1.25);
  const slide: Path = (q) => q.roundRect(-16, -8.5, 34, 7.5, 1.2);
  const frame: Path = (q) => { q.moveTo(-12, -1); q.lineTo(16, -1); q.lineTo(16, 1.6); q.lineTo(-3, 1.6); q.quadraticCurveTo(-4, 6, -1, 6); q.lineTo(2, 6); q.lineTo(1, 1.6); q.lineTo(-3, 1.6); q.lineTo(-8, 14); q.lineTo(-16, 13); q.lineTo(-13, 1); q.closePath(); };
  region(g, frame, "#2b2e32", [-16, -1, 32, 15], noise(g, 0.35), 0.3);
  region(g, (q) => { q.moveTo(-13.2, 3); q.lineTo(-7.2, 3.4); q.lineTo(-9, 12.6); q.lineTo(-15, 12); q.closePath(); }, "#3d3a35", [-15, 3, 8, 10], noise(g, 0.25), 0.4); // grip panel
  region(g, slide, "#4b5057", [-16, -8.5, 34, 7.5], noise(g, 0.35), 0.25);
  for (let i = 0; i < 4; i++) { g.save(); g.beginPath(); g.moveTo(-13 + i * 1.8, -8); g.lineTo(-13 + i * 1.8, -2); g.strokeStyle = "rgba(0,0,0,0.3)"; g.lineWidth = 0.8; g.stroke(); g.restore(); }
  region(g, (q) => q.roundRect(4, -6.2, 6, 2, 0.6), "#1f2124", [4, -6.2, 6, 2]); // ejection port
  g.save(); g.beginPath(); slide(g); g.strokeStyle = "rgba(0,0,0,0.5)"; g.lineWidth = 0.6; g.stroke(); g.beginPath(); frame(g); g.stroke(); g.restore();
  g.restore();
}

// ---------------------------------------------------------------------------------------------- relit object pictures (cached)
const cache = new Map<string, HTMLCanvasElement>();
/** `weapon` at upgrade `level`, relit: ICON_W × ICON_H CSS px at OBJ_K px per CSS px. */
export function weaponObj(weapon: string, level: number): HTMLCanvasElement {
  const key = `w:${weapon}:${level}`;
  const hit = cache.get(key); if (hit) return hit;
  const ow = ICON_W * OBJ_K, oh = ICON_H * OBJ_K;
  const src = mk(ow * SS, oh * SS), g = src.getContext("2d") as G;
  g.scale(OBJ_K * SS, OBJ_K * SS);
  if (weapon === "pistol") drawPistol(g); else paintWeaponIcon(g, weapon, level);
  const r = relight(src, ow, oh, SS, { dir: "x", glints: 3, seed: weapon.length * 13 + level }, mk);
  const out = r.base;
  if (r.bloom) { const o = out.getContext("2d") as G; o.globalCompositeOperation = "lighter"; o.globalAlpha = 0.7; o.drawImage(r.bloom, 0, 0, ow, oh); }
  cache.set(key, out);
  return out;
}
/** Gear / consumable `id`, relit: a `css` × `css` square at OBJ_K px per CSS px. */
export function itemObj(id: string, css = 40): HTMLCanvasElement {
  const key = `i:${id}:${css}`;
  const hit = cache.get(key); if (hit) return hit;
  const o = css * OBJ_K, src = mk(o * SS, o * SS), g = src.getContext("2d") as G;
  g.scale(o * SS, o * SS); g.lineJoin = "round"; g.lineCap = "round";
  ITEMS[id]?.(g);
  const r = relight(src, o, o, SS, { dir: "y", glints: 1, seed: id.length * 7 }, mk);
  const out = r.base;
  if (r.bloom) { const x = out.getContext("2d") as G; x.globalCompositeOperation = "lighter"; x.globalAlpha = 0.8; x.drawImage(r.bloom, 0, 0, o, o); }
  // the one glow system: emitters are their own layer over the relit body (as the game keeps glow separate)
  const em = EMIT[id];
  if (em) { const x = out.getContext("2d") as G; x.save(); x.scale(o, o); em(x); x.restore(); }
  cache.set(key, out);
  return out;
}
export const hasItem = (id: string): boolean => id in ITEMS;
/** The unrelit drawing (for the page's "before relight" check). */
export function itemRaw(id: string, px: number): HTMLCanvasElement { const c = mk(px, px), g = c.getContext("2d") as G; g.scale(px, px); ITEMS[id]?.(g); return c; }

/**
 * The object cropped to its own pixels (the painters leave room in their boxes) and exposed for a lit card: × 1.18
 * brightness, the one "photographed under the key light" lift, the same in every take and at every size. (Moved here
 * from `shop.ts › trim` for Story 9.7e: the page and the game's `shop` atlas page share it.)
 */
const trimCache = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
export function trimLit(img: HTMLCanvasElement): HTMLCanvasElement {
  const hit = trimCache.get(img); if (hit) return hit;
  const d = (img.getContext("2d") as G).getImageData(0, 0, img.width, img.height).data;
  let x0 = img.width, y0 = img.height, x1 = -1, y1 = -1;
  for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) if ((d[(y * img.width + x) * 4 + 3] as number) > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const p = 2, w = Math.max(1, x1 - x0 + 1 + p * 2), h = Math.max(1, y1 - y0 + 1 + p * 2);
  const c = mk(w, h), g = c.getContext("2d") as G; g.filter = "brightness(1.18) saturate(1.05)"; g.drawImage(img, x0 - p, y0 - p, w, h, 0, 0, w, h);
  trimCache.set(img, c); return c;
}
