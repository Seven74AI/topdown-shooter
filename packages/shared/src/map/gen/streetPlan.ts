import type { Rng } from "../../core/rng";

/**
 * Story 11.1: the street plan of a generated city. Every length here is in HALF METRES (integers: one
 * unit = one `FLOW_CELL_M` cell), so each engine builds the same city. No `Math.sqrt` / trigonometry in
 * `map/gen/` (ESLint): V8 and JavaScriptCore may round those differently.
 *
 * Plan: a 12 m avenue runs west–east through the middle (the team starts on it). A 12 m main street
 * reaches it from the north edge and one from the south edge: at the same x (a crossing) or apart (two
 * T junctions). The four quarters left are cut again and again across their longer side, first by a
 * 5–7 m side street, then by 3–4 m alleys, until a block is small enough for a building, a parking lot
 * or the gas station. An alley nothing opens onto may be closed at the map edge (a dead end).
 */
export const CITY_UNITS = 140;
export const AVENUE_W = 24;
/** Area C, the open start area: 8 × 8 m round the map centre. */
export const START_AREA = Object.freeze({ x0: 62, y0: 62, x1: 78, y1: 78 });

export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export type StreetKind = "avenue" | "street" | "alley";

export interface Street extends Rect {
  readonly kind: StreetKind;
  /** The way it runs. */
  readonly axis: "x" | "y";
  /** Its low / high end lies on the map edge (else on another street, or closed by a dead end). */
  loEdge: boolean;
  hiEdge: boolean;
  /** Another street opens onto its side. */
  joined: boolean;
}

export interface StreetPlan {
  readonly avenues: { readonly main: Street; readonly north: Street; readonly south: Street };
  /** Side streets and alleys (never the avenues). */
  readonly streets: Street[];
  readonly blocks: Rect[];
  /** Buildings that close a dead end at the map edge. */
  readonly caps: Rect[];
}

export const rectW = (r: Rect): number => r.x1 - r.x0;
export const rectH = (r: Rect): number => r.y1 - r.y0;
export const overlap = (a: Rect, b: Rect): boolean => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
/** They share a stretch of side (corners alone don't count). */
export function touches(a: Rect, b: Rect): boolean {
  const xs = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  const ys = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  return (xs > 0 && ys === 0) || (ys > 0 && xs === 0);
}

const isEdge = (v: number): boolean => v === 0 || v === CITY_UNITS;

function cut(rng: Rng, r: Rect, depth: number, streets: Street[], blocks: Rect[]): void {
  const w = rectW(r);
  const h = rectH(r);
  const long = Math.max(w, h);
  if (long <= rng.int(38, 44)) {
    blocks.push(r);
    return;
  }
  const width = depth === 0 ? rng.int(10, 14) : rng.int(6, 8);
  const at = Math.floor((long * rng.int(42, 58)) / 100) - (width >> 1);
  const kind: StreetKind = depth === 0 ? "street" : "alley";
  if (w >= h) {
    const x0 = r.x0 + at;
    streets.push({ x0, y0: r.y0, x1: x0 + width, y1: r.y1, kind, axis: "y", loEdge: isEdge(r.y0), hiEdge: isEdge(r.y1), joined: false });
    cut(rng, { ...r, x1: x0 }, depth + 1, streets, blocks);
    cut(rng, { ...r, x0: x0 + width }, depth + 1, streets, blocks);
  } else {
    const y0 = r.y0 + at;
    streets.push({ x0: r.x0, y0, x1: r.x1, y1: y0 + width, kind, axis: "x", loEdge: isEdge(r.x0), hiEdge: isEdge(r.x1), joined: false });
    cut(rng, { ...r, y1: y0 }, depth + 1, streets, blocks);
    cut(rng, { ...r, y0: y0 + width }, depth + 1, streets, blocks);
  }
}

export function planStreets(rng: Rng): StreetPlan {
  const my = rng.int(54, 62);
  const crossing = rng.int(0, 99) < 45;
  let nx = rng.int(54, 62);
  let sx = nx;
  if (!crossing) {
    nx = rng.int(32, 44);
    sx = rng.int(72, 84);
    if (rng.int(0, 1) === 1) {
      const t = nx;
      nx = sx;
      sx = t;
    }
  }
  const main: Street = { x0: 0, y0: my, x1: CITY_UNITS, y1: my + AVENUE_W, kind: "avenue", axis: "x", loEdge: true, hiEdge: true, joined: true };
  const north: Street = { x0: nx, y0: 0, x1: nx + AVENUE_W, y1: my, kind: "avenue", axis: "y", loEdge: true, hiEdge: false, joined: true };
  const south: Street = { x0: sx, y0: main.y1, x1: sx + AVENUE_W, y1: CITY_UNITS, kind: "avenue", axis: "y", loEdge: false, hiEdge: true, joined: true };
  const streets: Street[] = [];
  const blocks: Rect[] = [];
  cut(rng, { x0: 0, y0: 0, x1: north.x0, y1: my }, 0, streets, blocks);
  cut(rng, { x0: north.x1, y0: 0, x1: CITY_UNITS, y1: my }, 0, streets, blocks);
  cut(rng, { x0: 0, y0: main.y1, x1: south.x0, y1: CITY_UNITS }, 0, streets, blocks);
  cut(rng, { x0: south.x1, y0: main.y1, x1: CITY_UNITS, y1: CITY_UNITS }, 0, streets, blocks);
  for (const s of streets) for (const t of streets) if (s !== t && s.axis !== t.axis && touches(s, t) && (s.axis === "x" ? t.y1 === s.y0 || t.y0 === s.y1 : t.x1 === s.x0 || t.x0 === s.x1)) s.joined = true;
  // Dead ends: an alley from the edge that nothing opens onto, closed by a 3–5 m deep building at the edge.
  const caps: Rect[] = [];
  for (const s of streets) {
    if (s.kind !== "alley" || s.joined || s.loEdge === s.hiEdge || rng.int(0, 99) >= 35) continue;
    const d = rng.int(6, 10);
    const cap: Rect = { x0: s.x0, y0: s.y0, x1: s.x1, y1: s.y1 };
    if (s.axis === "x") {
      if (s.loEdge) s.x0 = cap.x1 = d;
      else s.x1 = cap.x0 = CITY_UNITS - d;
    } else if (s.loEdge) s.y0 = cap.y1 = d;
    else s.y1 = cap.y0 = CITY_UNITS - d;
    s.loEdge = false;
    s.hiEdge = false;
    caps.push(cap);
  }
  return { avenues: { main, north, south }, streets, blocks, caps };
}
