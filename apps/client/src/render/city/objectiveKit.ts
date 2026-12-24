/**
 * Story 14.5: the side objectives' drawing kit, ported as it is from the approved plan (`docs/art/14-5/src/kit.ts`): the game's
 * relief renderer (`lootObjects.ts › render`: one key light from the upper left, cool tint) for props of any size, drawn PART BY
 * PART from the ground up. Each part is lit on its own and drops its own shadow (down-right, `LIGHT_DIR`). Metres, origin at the
 * prop's middle, +x = a vehicle's front, light fixed to the screen (a turned part is baked turned). Canvas 2D only.
 */
import { LIGHT_DIR } from "./palette";
import { canvas, cl, ctx, fbm, mix, renderSteps, scratchDone, type G, type Layer, type Rgb } from "./lootObjects";

export type Shape = (g: G) => void;
type Pt = readonly [number, number];
export type Box = readonly [number, number, number, number];
const TAU = Math.PI * 2;
export const hex = (s: string): Rgb => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
export const sm = (a: number, b: number, v: number): number => {
  const t = cl((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Rounded box from its middle. */
export const bx = (cx: number, cy: number, w: number, h: number, r = 0.01): Shape => (g) => {
  g.beginPath();
  g.roundRect(cx - w / 2, cy - h / 2, w, h, r);
  g.fill();
};
export const el = (x: number, y: number, rx: number, ry = rx, a = 0): Shape => (g) => {
  g.beginPath();
  g.ellipse(x, y, rx, ry, a, 0, TAU);
  g.fill();
};
export const poly = (...p: readonly (readonly [number, number])[]): Shape => (g) => {
  g.beginPath();
  p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.fill();
};
export const line = (w: number, ...p: readonly (readonly [number, number])[]): Shape => (g) => {
  g.lineWidth = w;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.beginPath();
  p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();
};
/** A cable: a smooth curve through its points. */
export const cable = (w: number, ...p: readonly (readonly [number, number])[]): Shape => (g) => {
  g.lineWidth = w;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo((p[0] as Pt)[0], (p[0] as Pt)[1]);
  for (let i = 1; i < p.length - 1; i++) {
    const a = p[i] as Pt;
    const b = p[i + 1] as Pt;
    const last = i === p.length - 2;
    g.quadraticCurveTo(a[0], a[1], last ? b[0] : (a[0] + b[0]) / 2, last ? b[1] : (a[1] + b[1]) / 2);
  }
  g.stroke();
};
export const ringS = (x: number, y: number, r: number, w: number): Shape => (g) => {
  g.lineWidth = w;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.stroke();
};
export const all = (...s: readonly Shape[]): Shape => (g) => s.forEach((f) => f(g));
/** A shape turned by `a` about (x, y), drawn round its own origin. */
export const at = (x: number, y: number, a: number, s: Shape): Shape => (g) => {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  s(g);
  g.restore();
};

export const row = (n: number, f: (i: number) => Shape): Shape => all(...Array.from({ length: n }, (_, i) => f(i)));
export const strokes = (w: number, ...s: readonly (readonly [number, number, number, number])[]): Shape => (g) => {
  g.lineWidth = w;
  g.beginPath();
  for (const [a, b, c, d] of s) {
    g.moveTo(a, b);
    g.lineTo(c, d);
  }
  g.stroke();
};
export const outline = (x: number, y: number, w: number, h: number, r: number, lw: number): Shape => (g) => {
  g.lineWidth = lw;
  g.beginPath();
  g.roundRect(x - w / 2, y - h / 2, w, h, r);
  g.stroke();
};

export type Mat = "paint" | "steel" | "cloth" | "rubber" | "wood" | "glass" | "paper" | "brass" | "sack";
/** gloss, and the brightness texture of each material (X, Y metres; large marks: nothing under ~1 px in play). */
const GLOSS: Record<Mat, number> = { paint: 0.4, steel: 0.7, cloth: 0.06, rubber: 0.18, wood: 0.08, glass: 1, paper: 0.1, brass: 0.9, sack: 0.04 };
function texK(m: Mat, X: number, Y: number, seed: number): number {
  const n = fbm(X * 14, Y * 14, seed, 4) - 0.5;
  switch (m) {
    case "cloth": return (0.96 + 0.04 * Math.sin(X * 420) * Math.sin(Y * 420)) * (1 + n * 0.5);
    case "sack": return (0.92 + 0.08 * Math.sin(X * 300) * Math.sin(Y * 300)) * (1 + n * 0.4);
    case "wood": return 1 + (fbm(X * 6, Y * 70, seed, 3) - 0.5) * 0.7;
    case "steel": return 1 + n * 0.35;
    default: return 1 + n * 0.22;
  }
}

export interface Part {
  readonly shape: Shape;
  /** Edge softness (m) and the height it adds. */
  readonly blur: number;
  readonly amount: number;
  readonly col: string;
  readonly mat: Mat;
  /** Worn print / chipped paint: 0 whole … 1 mostly gone. */
  readonly wear?: number;
  readonly rust?: number;
}
export interface Group {
  readonly name: string;
  readonly box: Box;
  readonly parts: readonly Part[];
  readonly engrave?: Shape;
  readonly depth?: number;
  readonly heightAt?: (X: number, Y: number) => number;
  /** Height of its top over what it stands on (m), and of its underside: the length and start of its shadow. */
  readonly z: number;
  readonly lift?: number;
  /** Its shadow falls only inside this shape (a pit's rim shades the pit, not the road round it). */
  readonly shadowIn?: Shape;
  readonly mud?: number;
  readonly seed: number;
}
export interface Look {
  /** Bottom to top. `s`: 0 idle, 1 being held, 2 done. */
  readonly groups: (s: number) => Group[];
}

/** One part, lit on its own, in the frame of its box at `RM` px per metre; in short steps (`renderSteps`). */
export function renderGroup(d: Group, RM: number): Generator<void, HTMLCanvasElement, void> {
  const [x0, y0, x1, y1] = d.box;
  const w = Math.ceil((x1 - x0) * RM);
  const h = Math.ceil((y1 - y0) * RM);
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const inM = (f: Shape): Shape => (g) => {
    g.save();
    g.scale(RM, RM);
    g.translate(-cx, -cy);
    f(g);
    g.restore();
  };
  const layers: Layer[] = [{ draw: inM(all(...d.parts.map((p) => p.shape))), blur: 0.009 * RM, amount: 0.15 }];
  const regions: Record<string, Shape> = {};
  d.parts.forEach((p, i) => {
    layers.push({ draw: inM(p.shape), blur: Math.max(0.3, p.blur * RM), amount: p.amount });
    regions["p" + i] = inM(p.shape);
  });
  const cols = d.parts.map((p) => hex(p.col));
  const X = (x: number): number => (x - w / 2) / RM + cx;
  const Y = (y: number): number => (y - h / 2) / RM + cy;
  const inside = (i: number, r: number, x: number, y: number): number => {
    const p = d.parts[i] as Part;
    return p.wear ? r * sm(p.wear - 0.06, p.wear + 0.06, fbm(x * 16, y * 16, d.seed + 31 + i, 4) * 0.9 + 0.05) : r;
  };
  return renderSteps({
    w, h, layers, seed: d.seed, ss: 2, detail: 0.05, grain: 0.03 * RM, edgeAO: 0.3,
    ...(d.engrave ? { engrave: inM(d.engrave) } : {}),
    engraveDepth: d.depth ?? 0.3,
    regions,
    ...(d.heightAt ? { heightAt: (x: number, y: number) => (d.heightAt as (X: number, Y: number) => number)(X(x), Y(y)) } : {}),
    tint: [0.93, 0.98, 1.06], ambient: [0.2, 0.21, 0.24], key: 1.05, slope: (6 * RM) / 220,
    albedo(px, py, s): Rgb {
      const x = X(px);
      const y = Y(py);
      let c: Rgb = cols[0] as Rgb;
      d.parts.forEach((p, i) => {
        const r0 = s.r["p" + i] ?? 0;
        if (r0 < 0.01) return;
        const k = texK(p.mat, x, y, d.seed + i);
        const b = cols[i] as Rgb;
        let pc: Rgb = [b[0] * k, b[1] * k, b[2] * k];
        if (p.rust) pc = mix(pc, [104, 58, 32], sm(0.66 - p.rust * 0.1, 0.8 - p.rust * 0.1, fbm(x * 11 + 9, y * 11, d.seed + 60 + i, 5)) * 0.62);
        c = mix(c, pc, inside(i, r0, x, y));
      });
      c = mix(c, [58, 50, 38], sm(0.52, 0.78, fbm(x * 2.2 + 3, y * 2.2, d.seed + 5, 5)) * (d.mud ?? 0.4) * 0.8);
      c = mix(c, [16, 15, 14], s.cav * 0.6);
      const wet = sm(0.46, 0.64, fbm(x * 1.7, y * 1.7 + 7, d.seed + 9, 3));
      return [c[0] * (1 - wet * 0.18), c[1] * (1 - wet * 0.18), c[2] * (1 - wet * 0.18)];
    },
    spec(px, py, s): number {
      const x = X(px);
      const y = Y(py);
      let gl = 0;
      d.parts.forEach((p, i) => (gl += (GLOSS[p.mat] - gl) * (s.r["p" + i] ?? 0)));
      return Math.min(1, gl + sm(0.46, 0.64, fbm(x * 1.7, y * 1.7 + 7, d.seed + 9, 3)) * 0.22) * (1 - s.cav * 0.6);
    },
  });
}

/** Shadow length per metre of height (the street bake's look: short, so a truck's shadow never hides a zombie). */
const SHADOW_K = 0.36;
/** Draws the shadow of `d` alone (black, soft) into `g`, whose canvas is `w × h` px with the prop's middle at (`ox`, `oy`) px. */
export function groupShadow(g: G, d: Group, w: number, h: number, ox: number, oy: number, RM: number): void {
  const c = canvas(w, h);
  const q = ctx(c);
  q.translate(ox, oy);
  q.scale(RM, RM);
  q.fillStyle = q.strokeStyle = "#000";
  const from = (d.lift ?? 0) * SHADOW_K;
  const to = d.z * SHADOW_K;
  const n = Math.max(2, Math.ceil((to - from) / 0.02));
  for (let i = 0; i <= n; i++) {
    const L = from + ((to - from) * i) / n;
    q.save();
    q.translate(LIGHT_DIR.x * L, LIGHT_DIR.y * L);
    d.parts.forEach((p) => p.shape(q));
    q.restore();
  }
  if (d.shadowIn) {
    q.globalCompositeOperation = "destination-in";
    d.shadowIn(q);
  }
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 0.62;
  g.filter = `blur(${(0.02 + to * 0.07) * RM}px)`;
  g.drawImage(c, 0, 0);
  g.restore();
  scratchDone(c);
}

// ─── light (additive) ───
/** The two light colours: amber = "you can use this" (idle, held); the streetlights' warm white = "it works" (done). */
export const AMBER = "255,182,72";
export const LAMPW = "255,226,178";
export function halo(g: G, x: number, y: number, r: number, rgb: string, a: number): void {
  const q = g.createRadialGradient(x, y, 0, x, y, r);
  q.addColorStop(0, `rgba(${rgb},${a})`);
  q.addColorStop(0.25, `rgba(${rgb},${a * 0.42})`);
  q.addColorStop(0.6, `rgba(${rgb},${a * 0.1})`);
  q.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = q;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}
/** A lit lamp: a bright core and its bloom. */
export function lamp(g: G, x: number, y: number, r: number, rgb: string, k = 1): void {
  halo(g, x, y, r * 7, rgb, 0.75 * k);
  g.save();
  g.globalCompositeOperation = "source-over"; // the core replaces its own bloom: amber stays amber, not yellow
  g.fillStyle = `rgba(${rgb},${k})`;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
  g.fillStyle = `rgba(255,255,255,${0.55 * k})`;
  g.beginPath();
  g.arc(x, y, r * 0.45, 0, TAU);
  g.fill();
  g.restore();
}
/** A lit panel (a screen, a lamp's glass). */
export function panel(g: G, x: number, y: number, w: number, h: number, rgb: string, k: number, bloom = 4): void {
  halo(g, x, y, Math.max(w, h) * bloom * 0.5, rgb, 0.5 * k);
  g.save();
  g.globalCompositeOperation = "source-over";
  g.fillStyle = `rgba(${rgb},${k})`;
  g.beginPath();
  g.roundRect(x - w / 2, y - h / 2, w, h, Math.min(w, h) * 0.2);
  g.fill();
  g.restore();
}
