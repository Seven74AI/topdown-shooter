/** Story 16.4 test kit: walks survivors in 0.01 m steps through a `ScreenLayout` and keeps the worst of every rule. */
import type { LayoutView, ScreenLayout, SplitStyle } from "./screenLayout";

export const STEP_M = 0.01;
export const SPEED_MPS = 5;
export const MAP_W = 48;
export const MAP_H = 32;
export const ASPECT = 16 / 9;

export interface Worst {
  steps: number;
  views: Set<number>;
  /** The least distance of a survivor from the edges of their own view (the map's border apart) while nothing slides, and ever. */
  marginAtRestM: number;
  marginM: number;
  /** The longest stretch (s) someone was nearer than 1.99 m to such an edge while nothing slid. */
  tightS: number;
  /** The same in whichever view shows them best, ever: below 0 = out of sight. */
  seenM: number;
  /** How far a view reached past the map. */
  outsideM: number;
  /** The smallest view while nothing slides, and ever (share of the screen). */
  shareAtRest: number;
  shareEver: number;
  /** The most a view's outline, and what it looks at, moved in one step (m). */
  lineJumpM: number;
  lookJumpM: number;
  changes: number;
  /** Slides cut short so that nobody is hidden. */
  cuts: number;
  minW: number;
  maxW: number;
}

export type Path = (d: number, slot: number, out: { x: number; y: number }) => void;

const DIRS = Array.from({ length: 24 }, (_, i) => [Math.cos((i * Math.PI) / 12), Math.sin((i * Math.PI) / 12)] as const);
const reach = (v: LayoutView, k: number): number => {
  const [dx, dy] = DIRS[k] as readonly [number, number];
  let m = -Infinity;
  for (let i = 0; i < v.poly.n; i++) m = Math.max(m, dx * (v.poly.x[i] as number) + dy * (v.poly.y[i] as number));
  return m;
};

/** How far a point stands inside its view; the map's border is no edge for those standing by it. */
export function insideM(v: LayoutView, x: number, y: number): number {
  const px = x - v.x;
  const py = y - v.y;
  let least = Infinity;
  const p = v.poly;
  for (let k = 0; k < p.n; k++) {
    const j = k + 1 === p.n ? 0 : k + 1;
    const ax = p.x[k] as number;
    const ay = p.y[k] as number;
    const ex = (p.x[j] as number) - ax;
    const ey = (p.y[j] as number) - ay;
    const len = Math.hypot(ex, ey);
    if (len < 1e-5) continue;
    const nx = -ey / len;
    const ny = ex / len;
    if (Math.abs(nx) > 0.999 || Math.abs(ny) > 0.999) {
      // a side square to the map: on its border nothing more can be shown
      const wx = ax + v.x;
      const wy = ay + v.y;
      if ((nx > 0.999 && wx < 2e-3) || (nx < -0.999 && wx > MAP_W - 2e-3) || (ny > 0.999 && wy < 2e-3) || (ny < -0.999 && wy > MAP_H - 2e-3)) continue;
    }
    least = Math.min(least, nx * (px - ax) + ny * (py - ay));
  }
  return least;
}

export function sweep(l: ScreenLayout, slots: number, lengthM: number, path: Path, style: SplitStyle = "diagonal", stepM = STEP_M): Worst {
  const w: Worst = { steps: 0, views: new Set(), marginAtRestM: Infinity, marginM: Infinity, tightS: 0, seenM: Infinity, outsideM: 0, shareAtRest: 1, shareEver: 1, lineJumpM: 0, lookJumpM: 0, changes: 0, cuts: 0, minW: Infinity, maxW: 0 };
  const x = new Float64Array(4);
  const y = new Float64Array(4);
  const here = new Uint8Array(4).fill(1, 0, slots);
  const at = { x: 0, y: 0 };
  const lastLook = new Float64Array(8);
  let last = new Map<number, number[]>();
  const from = l.changes;
  const fromCuts = l.cuts;
  let tight = 0;
  for (let i = 0; i * stepM <= lengthM; i++) {
    let near = false;
    for (let s = 0; s < slots; s++) {
      path(i * stepM, s, at);
      x[s] = Math.min(MAP_W - 0.35, Math.max(0.35, at.x));
      y[s] = Math.min(MAP_H - 0.35, Math.max(0.35, at.y));
    }
    l.update(stepM / SPEED_MPS, x, y, here, ASPECT, MAP_W, MAP_H, style);
    const now = new Map<number, number[]>();
    w.views.add(l.count);
    w.minW = Math.min(w.minW, l.widthM);
    w.maxW = Math.max(w.maxW, l.widthM);
    for (let k = 0; k < l.count; k++) {
      const v = l.views[k] as LayoutView;
      const p = v.poly;
      const share = p.area / (l.widthM * l.heightM);
      w.shareEver = Math.min(w.shareEver, share);
      if (!l.sliding) w.shareAtRest = Math.min(w.shareAtRest, share);
      w.outsideM = Math.max(w.outsideM, -(p.minX + v.x), -(p.minY + v.y), p.maxX + v.x - MAP_W, p.maxY + v.y - MAP_H);
      now.set(v.mask, DIRS.map((_, d) => reach(v, d)));
      for (let s = 0; s < slots; s++) {
        if (!(v.mask & (1 << s))) continue;
        const own = insideM(v, x[s] as number, y[s] as number);
        w.marginM = Math.min(w.marginM, own);
        if (!l.sliding) w.marginAtRestM = Math.min(w.marginAtRestM, own);
        if (!l.sliding && own < 1.99) near = true;
        let seen = own;
        for (let q = 0; q < l.count; q++) seen = Math.max(seen, insideM(l.views[q] as LayoutView, x[s] as number, y[s] as number));
        w.seenM = Math.min(w.seenM, seen);
        if (i > 0) w.lookJumpM = Math.max(w.lookJumpM, Math.hypot(v.x - (lastLook[s * 2] as number), v.y - (lastLook[s * 2 + 1] as number)));
        lastLook[s * 2] = v.x;
        lastLook[s * 2 + 1] = v.y;
      }
    }
    if (now.size === last.size) for (const [mask, r] of now) last.get(mask)?.forEach((q, d) => (w.lineJumpM = Math.max(w.lineJumpM, Math.abs(q - (r[d] as number)))));
    last = now;
    tight = near ? tight + stepM / SPEED_MPS : 0;
    w.tightS = Math.max(w.tightS, tight);
    w.steps++;
  }
  w.changes = l.changes - from;
  w.cuts = l.cuts - fromCuts;
  return w;
}
