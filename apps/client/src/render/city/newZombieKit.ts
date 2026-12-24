/**
 * Stories 14.3 / 14.4: the drawing kit of the Screamer and the Riot zombie (`screamerArt.ts`, `riotArt.ts`), ported from the
 * approved action plan (`docs/art/14-3/src/models.ts`, designer 2026-12-24). Metres, facing +y (`frame` turns it to the game's
 * +x). Built on the Brute's kit (`bruteArt.ts › artKit`). Pure: the bake worker imports it.
 *
 * Every element is drawn through `el()`, so a test can ask for a pose's layer order (`logElements`) and hold it to the plan's.
 */
import { artKit, setArtPixel } from "./bruteArt";

export type G = CanvasRenderingContext2D;
export type Pt = readonly [number, number];
export type Tex = (c: G, x0: number, y0: number, x1: number, y1: number) => void;
const { mulberry, blobPath, part, skinTex, drawLimb } = artKit;
export const TAU = Math.PI * 2;
let P = 1;
/** One picture px in metres (inside `frame`). */
export const px = (): number => P;

let log: string[] | null = null;
/** Runs `draw` without drawing its elements and returns their names, bottom to top (tests). */
export function logElements(draw: () => void): string[] {
  const out: string[] = [];
  log = out;
  try {
    draw();
  } finally {
    log = null;
  }
  return out;
}
let alone: string | null = null;
/** Runs `draw` with only element `name` drawn (tests). */
export function onlyElement(name: string, draw: () => void): void {
  alone = name;
  try {
    draw();
  } finally {
    alone = null;
  }
}
/** One element of a model, in its own saved state. */
export function el(c: G, name: string, fn: (c: G) => void): void {
  if (alone !== null && alone !== name) return;
  if (log) {
    log.push(name);
    return;
  }
  c.save();
  fn(c);
  c.restore();
}

export function frame(c: G, r: number, refR: number, fn: () => void): void {
  const ppm = r / refR;
  c.save();
  c.rotate(-Math.PI / 2);
  c.scale(ppm, ppm);
  P = 1 / ppm;
  setArtPixel(P);
  fn();
  c.restore();
}

// ─────────────────────────────── kit ───────────────────────────────

export const mix = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export function tone(h: string, t: number): string {
  const n = parseInt(h.slice(1), 16);
  const f = t < 0 ? 0 : 255;
  return "#" + [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (f - v) * Math.abs(t)).toString(16).padStart(2, "0")).join("");
}
/** Worn cloth: soft patches only. The relight adds the weave; lines drawn here came out as hatching. */
export const cloth = (seed: number, stain = "60,30,20"): Tex => (c, x0, y0, x1, y1) => {
  const r = mulberry(seed);
  const w = x1 - x0;
  const h = y1 - y0;
  for (let i = 0; i < 8; i++) {
    const x = x0 + r() * w;
    const y = y0 + r() * h;
    const rr = Math.min(w, h) * (0.16 + r() * 0.3);
    const col = i % 4 === 0 ? stain : "16,15,14";
    const g = c.createRadialGradient(x, y, 0, x, y, rr);
    g.addColorStop(0, `rgba(${col},${0.12 + r() * 0.18})`);
    g.addColorStop(1, `rgba(${col},0)`);
    c.fillStyle = g;
    c.fillRect(x - rr, y - rr, 2 * rr, 2 * rr);
  }
};
/** A soft patch (soaked blood, dirt, scraped paint): no edge, so the relight makes no crease ring round it. */
export function soft(c: G, x: number, y: number, rx: number, ry: number, rgb: string, a: number): void {
  c.save();
  c.translate(x, y);
  c.scale(1, ry / rx);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, `rgba(${rgb},${a})`);
  g.addColorStop(0.5, `rgba(${rgb},${a * 0.7})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = g;
  c.fillRect(-rx, -rx, 2 * rx, 2 * rx);
  c.restore();
}
export function clipTo(c: G, path: (q: G) => void, fn: () => void): void {
  c.save();
  c.beginPath();
  path(c);
  c.clip();
  fn();
  c.restore();
}
export function edge(c: G, path: (q: G) => void): void {
  c.beginPath();
  path(c);
  c.strokeStyle = "rgba(6,6,7,0.85)";
  c.lineWidth = 1.4 * P;
  c.stroke();
}
/** A limb through shoulder, elbow, wrist with a round elbow; drawn up to `to` (0–1: a sleeve's cuff). */
export function limb(c: G, S: Pt, El: Pt, W: Pt, w: readonly [number, number, number], col: string, seed: number, tex: Tex, to = 1, hi = 0.28): void {
  const a = mix(S, El, 0.6);
  const b = mix(El, W, 0.4);
  const n = 12;
  const pts: number[] = [];
  const ws: number[] = [];
  for (let i = 0; i <= n; i++) {
    const u = (i / n) * to;
    let p: Pt;
    if (u < 0.35) p = mix(S, a, u / 0.35);
    else if (u < 0.65) {
      const t = (u - 0.35) / 0.3;
      p = mix(mix(a, El, t), mix(El, b, t), t);
    } else p = mix(b, W, (u - 0.65) / 0.35);
    pts.push(p[0], p[1]);
    ws.push(u < 0.5 ? lerp(w[0], w[1], u * 2) : lerp(w[1], w[2], u * 2 - 1));
  }
  drawLimb(c, pts, ws, col, seed, { tex, knobs: false, hi });
}
export function hand(c: G, at: Pt, ang: number, s: number, skin: string, seed: number, spread: number, curl: number): void {
  c.save();
  c.translate(at[0], at[1]);
  c.rotate(ang - Math.PI / 2);
  for (let k = 0; k < 4; k++) {
    const a = (k - 1.5) * spread * 0.5;
    const bx = (k - 1.5) * s * 0.42;
    const len = s * (k === 1 || k === 2 ? 1.5 : 1.25);
    drawLimb(c, [bx, s * 0.3, bx + Math.sin(a) * len * 0.55, s * 0.4 + Math.cos(a) * len * 0.55, bx + Math.sin(a + curl * (k % 2 ? 1 : -1)) * len, s * 0.4 + Math.cos(a) * len * (1 - curl * 0.4)], [s * 0.36, s * 0.32, s * 0.24], skin, seed + k, { tex: null, hi: 0.25, knobs: false });
  }
  part(c, (q) => blobPath(q, 0, 0, s * 0.78, s * 0.68, seed, 0.12, 32), { base: skin, lit: "radial", box: [-s, -s, s, s], hi: 0.3, lo: 0.45, rim: 0.3, tex: skinTex(seed, 0.6), line: 1 });
  c.restore();
}
/** Stretch along the body about the shoulder: an arm swinging fore and aft keeps its own detail (nothing is redrawn). */
export function swing(c: G, S: Pt, f: number, fn: () => void): void {
  c.save();
  c.translate(S[0], S[1]);
  c.scale(1, 1 + f);
  c.translate(-S[0], -S[1]);
  fn();
  c.restore();
}

/** One arm of a pose: elbow, wrist, fingers' spread and curl. Left arms are written with x > 0 and mirrored. */
export interface Arm {
  E: Pt;
  W: Pt;
  /** Fingers: spread, curl. */
  sp: number;
  cu: number;
}
export const arm = (ex: number, ey: number, wx: number, wy: number, sp: number, cu: number): Arm => ({ E: [ex, ey], W: [wx, wy], sp, cu });
