/**
 * New zombies (designer 2026-12-24, "Let's start drawing"): the shared bench of the proposal page.
 * Every zombie is one module in `z/<id>.ts` exporting `zombie: Zombie`. Art = game code: the Brute's art kit
 * (`bruteArt.ts › artKit`), relit by the characters' in-game relight (`charactersFrames.ts › charBakeSteps`).
 * Drawings are in METRES, facing +y (like commonzArt.ts); `metres()` turns them to the game's +x.
 */
import { artKit, setArtPixel } from "../../../../apps/client/src/render/city/bruteArt";
import { charBakeSteps } from "../../../../apps/client/src/render/city/charactersFrames";

export type G = CanvasRenderingContext2D;
export type Pt = [number, number];
export const TAU = Math.PI * 2;
export { artKit };
const { mulberry, shade, E, blobPath, fillP, strokeP, part, skinTex, clothTex, drawLimb, wound } = artKit;

/** One device px in metres while a drawing runs (line widths: `1.3 * px()`). */
let P = 1;
export const px = (): number => P;

// ───────────────────────────── the module contract ─────────────────────────────

export interface LookDef { code: string; name: string; note: string }
/** `loop`: frames at k/n; otherwise k/(n−1), so the last frame is the finished pose. */
export interface PoseDef { id: string; label: string; when: string; frames: number; loop?: boolean }
/** One picture placed in an action, in metres (+x right, +y down, rot 0 = facing right). `frame`: a pose id of this zombie, or a REFS id. `k` 0–1 in the pose. */
export interface Sprite { frame: string; x: number; y: number; rot?: number; k?: number; a?: number; glow?: number; scale?: number; look?: number }
export interface ActionDef {
  id: string; name: string;
  /** What the player must read or feel, one sentence. */
  goal: string;
  /** Length of one play (s), then it repeats. */
  seconds: number;
  /** Key moments shown as stills: [time s, what the player sees]. */
  keys: readonly (readonly [number, string])[];
  /** Each part's job: [part, job]. */
  parts: readonly (readonly [string, string])[];
  /** Half-width × half-height of the stage (m). Default 3.2 × 1.8. */
  view?: readonly [number, number];
  stage(t: number, look: number): Sprite[];
  /** Sketches of game FX, in metres on the same stage (+x right, +y down): under / over the sprites. */
  under?(g: G, t: number, look: number): void;
  over?(g: G, t: number, look: number): void;
}
export interface Zombie {
  id: string; name: string;
  /** The one driving idea. */
  idea: string;
  /** What you read at game size. */
  sees: string;
  /** What it does in play, plain English, with the numbers of bestiary.md. */
  does: string;
  radiusM: number;
  /** Half-side of the frame (m): nothing may be cut off. */
  extentM: number;
  looks: readonly LookDef[];
  poses: readonly PoseDef[];
  /** Every element: why it is there, and why it sits at that height. Keys = the `layer()` names. */
  elements: Readonly<Record<string, string>>;
  actions: readonly ActionDef[];
  /** Honest notes for the designer: anything unsure, or that needs the game to change. */
  notes: readonly string[];
  /** Draws the body in metres facing +y, centred on the collision circle. */
  draw(c: G, look: number, pose: string, k: number): void;
}

// ───────────────────────────── layers (z order + inspector) ─────────────────────────────

let highlight: string | null = null;
let order: string[] | null = null;
export function setHighlight(n: string | null): void { highlight = n; }
/** Records the draw order (bottom to top) of what `fn` draws. */
export function recordLayers(fn: () => void): string[] {
  order = [];
  fn();
  const o = order;
  order = null;
  return o;
}
/** Draws one named element. The real draw order IS the layer table; the inspector paints the chosen one cyan, the rest grey. */
export function layer(c: G, name: string, fn: (c: G) => void): void {
  if (order && order[order.length - 1] !== name) order.push(name);
  if (highlight === null) { fn(c); return; }
  const t = document.createElement("canvas");
  t.width = c.canvas.width; t.height = c.canvas.height;
  const g = t.getContext("2d")!;
  g.setTransform(c.getTransform());
  fn(g);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = "source-atop";
  g.fillStyle = name === highlight ? "rgba(0,235,255,0.92)" : "rgba(92,96,102,0.86)";
  g.fillRect(0, 0, t.width, t.height);
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.drawImage(t, 0, 0);
  c.restore();
}

// ───────────────────────────── anatomy (copied from commonzArt.ts, where it is private) ─────────────────────────────

/** A clawed open hand at `at`, pointing `ang` (radians, π/2 = forward), size `s` (~0.045 m), fingers spread `spread`. */
export function hand(c: G, at: Pt, ang: number, s: number, skin: string, seed: number, spread = 0.35, curl = 0.2): void {
  c.save();
  c.translate(at[0], at[1]);
  c.rotate(ang - Math.PI / 2);
  for (let k = 0; k < 4; k++) {
    const a = (k - 1.5) * spread * 0.5;
    const bx = (k - 1.5) * s * 0.42;
    const len = s * (k === 1 || k === 2 ? 1.25 : 1.05);
    const mx = bx + Math.sin(a) * len * 0.55;
    const my = s * 0.4 + Math.cos(a) * len * 0.55;
    const ex = bx + Math.sin(a + curl * (k % 2 ? 1 : -1)) * len;
    const ey = s * 0.4 + Math.cos(a) * len * (1 - curl * 0.4);
    drawLimb(c, [bx, s * 0.3, mx, my, ex, ey], [s * 0.36, s * 0.3, s * 0.22], skin, seed + k, { tex: null, hi: 0.25, knobs: false });
    fillP(c, (q) => E(q, ex, ey + s * 0.04, s * 0.09, s * 0.07), "rgba(40,30,24,0.85)");
  }
  drawLimb(c, [-s * 0.55, 0, -s * 0.85, s * 0.45, -s * 0.8, s * 0.75], [s * 0.38, s * 0.3, s * 0.2], skin, seed + 9, { tex: null, hi: 0.25, knobs: false });
  part(c, (q) => blobPath(q, 0, 0, s * 0.82, s * 0.7, seed, 0.12, 32), { base: skin, lit: "radial", box: [-s, -s, s, s], hi: 0.3, lo: 0.45, rim: 0.3, tex: skinTex(seed, 0.6), line: 1 });
  c.restore();
}
/** The torso outline (shoulders at y = f, back at y = b, half width w). */
export const torsoPath = (w: number, f: number, b: number, seed: number, lean = 0) => (q: G): void => blobPath(q, lean, (f + b) / 2, w, (f - b) / 2, seed, 0.06, 64);
/** A head from above (face +y): skull, ears, nose, matted hair (`bald` 0–1), a scalp wound (`hurt`). */
export function head(c: G, x: number, y: number, s: number, skin: string, hair: string, seed: number, bald: number, tilt = 0, hurt = true): void {
  c.save();
  c.translate(x, y);
  c.rotate(tilt);
  for (const sx of [-1, 1]) part(c, (q) => E(q, sx * s * 0.92, -s * 0.05, s * 0.16, s * 0.24), { base: shade(skin, -0.05), lit: "radial", box: [-s, -s, s, s], hi: 0.2, lo: 0.4, line: 0.8 });
  part(c, (q) => E(q, 0, s * 0.95, s * 0.16, s * 0.14), { base: skin, lit: "radial", box: [-s, -s, s, s], hi: 0.2, lo: 0.4, line: 0.8 });
  part(c, (q) => blobPath(q, 0, 0, s * 0.86, s, seed, 0.05, 48), { base: skin, lit: "radial", box: [-s, -s, s, s], hi: 0.34, lo: 0.55, rim: 0.3, tex: skinTex(seed, 1.2), line: 1.2 });
  const r = mulberry(seed + 7);
  c.save();
  c.beginPath();
  blobPath(c, 0, -s * (0.15 + bald * 0.25), s * 0.82, s * (0.82 - bald * 0.3), seed + 1, 0.18, 40);
  c.clip();
  fillP(c, (q) => blobPath(q, 0, -s * 0.2, s, s, seed + 2, 0.1, 40), hair);
  for (let i = 0; i < 70; i++) {
    const a = r() * TAU;
    const d = r() * s * 0.85;
    const x0 = Math.cos(a) * d;
    const y0 = Math.sin(a) * d - s * 0.2;
    strokeP(c, (q) => {
      q.moveTo(x0, y0);
      q.quadraticCurveTo(x0 + (r() - 0.5) * s * 0.3, y0 - s * 0.18, x0 + (r() - 0.5) * s * 0.4, y0 - s * (0.3 + r() * 0.25));
    }, r() < 0.5 ? shade(hair, 0.35) : "rgba(0,0,0,0.45)", (0.5 + r() * 0.8) * P);
  }
  c.restore();
  if (hurt) wound(c, s * 0.35, -s * 0.25, s * 0.22, seed + 30);
  c.restore();
}
/** Blood soaked into cloth around a point. */
export function bloodStain(c: G, x: number, y: number, s: number, seed: number): void {
  fillP(c, (q) => blobPath(q, x, y, s, s * 0.8, seed, 0.45, 32), "rgba(42,10,8,0.55)");
  fillP(c, (q) => blobPath(q, x, y, s * 0.55, s * 0.45, seed + 1, 0.4, 24), "rgba(26,5,4,0.6)");
}
/** Outline of a clipped-and-detailed part, drawn last (the characters' grey see-through outline comes from it). */
export function outline(c: G, path: (c: G) => void): void {
  c.beginPath();
  path(c);
  c.strokeStyle = "rgba(6,6,7,0.85)";
  c.lineWidth = 1.4 * P;
  c.stroke();
}
export { clothTex };

// ───────────────────────────── baking ─────────────────────────────

export const make = (w: number, h: number): HTMLCanvasElement => {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
};
function run<T>(g: Generator<number, T, void>): T {
  for (;;) { const r = g.next(); if (r.done) return r.value; }
}
/** Runs `fn` in metres facing +y on a context centred on the body (which faces +x). `ppm`: px per metre. */
export function metres(c: G, ppm: number, fn: () => void): void {
  c.save();
  c.rotate(-Math.PI / 2);
  c.scale(ppm, ppm);
  // the handedness of commonzArt's frame(): a pure rotation
  P = 1 / ppm;
  setArtPixel(P);
  fn();
  c.restore();
}
export const poseK = (p: PoseDef, i: number): number => (p.loop ? i / p.frames : p.frames < 2 ? 1 : i / (p.frames - 1));
export interface Baked { base: HTMLCanvasElement; glow: HTMLCanvasElement | null }
/** The game's own bake: drawn at 2×, relit, at `ppm` px per metre (the game's own density for a 0.35 m body is 97). */
export function bake(draw: (c: G, ppm: number) => void, radiusM: number, extentM: number, seed: number, ppm: number): Baked {
  const r = run(charBakeSteps((c, rr) => draw(c, rr / radiusM), extentM / radiusM, seed, true, undefined, make, false, radiusM * ppm));
  return { base: r.base, glow: r.glow };
}
export const bakeZombie = (z: Zombie, look: number, pose: string, k: number, ppm: number): Baked =>
  bake((c, m) => metres(c, m, () => z.draw(c, look, pose, k)), z.radiusM, z.extentM, 4000 + look * 13, ppm);

// ───────────────────────────── small FX sketch helpers (metres, on an action's stage) ─────────────────────────────

/** A dashed ring on the ground. Red = danger, amber = usable, white = people (keep the meanings). */
export function ring(g: G, x: number, y: number, r: number, col: string, a = 0.7, w = 0.04): void {
  g.save(); g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = w; g.setLineDash([0.18, 0.12]);
  g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); g.restore();
}
export function glowDot(g: G, x: number, y: number, r: number, rgb: string, a: number): void {
  if (a <= 0) return;
  g.save(); g.globalCompositeOperation = "lighter";
  const q = g.createRadialGradient(x, y, 0, x, y, r);
  q.addColorStop(0, `rgba(${rgb},${a})`); q.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); g.restore();
}
export const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
export const ramp = (t: number, a: number, b: number): number => { const x = clamp01((t - a) / (b - a)); return x * x * (3 - 2 * x); };
