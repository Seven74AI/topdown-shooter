/**
 * Story 9.2 (DT-A, PL-A), ported from the approved proposal page `docs/art/9-2/src/mat.ts`: the MATERIALS of Downtown, drawn in code as small tileable pictures (the would-be pre-rendered
 * atlas, 9.14 way). Each is a height field + an albedo, lit per pixel by the one key light from the upper left
 * (`palette.ts › LIGHT_DIR`), the technique of the approved R1+R2+R3 ground damage (`groundDamageArt.ts`): value-noise
 * fbm, a slope-shaded relief, no flat fills. Every tile wraps (periodic noise), so the bake lays it as a pattern on a
 * world grid that matches the game's joints (1 m sidewalk slabs, 3 m forecourt slabs).
 *
 * Each material keeps today's mean colour (`palette.ts › GROUND`, `ROOFS`), so the lightmap, the roof-over-sidewalk
 * contrast rule (`ROOF_MARGIN`) and every gameplay colour reading stay as they are.
 */
import { GROUND, ROOFS, hexRgb } from "./palette";

export const TILE_PPM = 64;
const LX = -0.55;
const LY = -0.83;
const LZ = 0.9;

/* ---------- periodic value noise ---------- */
function h2(x: number, y: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
/** Value noise wrapping every `per` cells. */
function vn(x: number, y: number, per: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const w = (n: number): number => ((n % per) + per) % per;
  const a = h2(w(xi), w(yi), seed);
  const b = h2(w(xi + 1), w(yi), seed);
  const c = h2(w(xi), w(yi + 1), seed);
  const d = h2(w(xi + 1), w(yi + 1), seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
/** fbm over a tile: (x, y) in 0..1 of the tile, `cells` lattice cells across at the first octave. */
export function pfbm(x: number, y: number, cells: number, seed: number, oct = 4): number {
  let s = 0;
  let amp = 0.5;
  let c = cells;
  for (let i = 0; i < oct; i++) {
    s += amp * vn(x * c, y * c, c, seed + i * 31);
    c *= 2;
    amp *= 0.5;
  }
  return s / (1 - Math.pow(0.5, oct));
}
const sstep = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** A canvas maker (the game: `document.createElement`; tests: a node canvas). */
export type MakeCanvas = (w: number, h: number) => HTMLCanvasElement;
let makeCanvas: MakeCanvas = (w, h) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
};
/** Tests / the offline atlas tool: where the tiles are drawn. */
export function setMaterialCanvas(make: MakeCanvas): void {
  makeCanvas = make;
}

export interface Tile {
  readonly canvas: HTMLCanvasElement;
  /** metres across (square) */
  readonly m: number;
  readonly ms: number;
}

/**
 * Makes a tile `m` metres square: `fn(u, v)` (0..1 across the tile, wrapping) returns [height (m-ish), r, g, b]. The
 * relief is lit by the key light; `relief` scales the slope shading; `mean` pulls the tile's mean colour to a target.
 */
function tile(m: number, relief: number, fn: (u: number, v: number, out: number[]) => void, mean?: readonly [number, number, number]): Tile {
  const t0 = performance.now();
  const N = Math.round(m * TILE_PPM);
  const H = new Float32Array(N * N);
  const A = new Float32Array(N * N * 3);
  const o = [0, 0, 0, 0];
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      fn(x / N, y / N, o);
      const i = y * N + x;
      H[i] = o[0] as number;
      A[i * 3] = o[1] as number;
      A[i * 3 + 1] = o[2] as number;
      A[i * 3 + 2] = o[3] as number;
    }
  }
  const c = makeCanvas(N, N);
  const g = c.getContext("2d")!;
  const img = g.createImageData(N, N);
  const d = img.data;
  let sr = 0;
  let sg = 0;
  let sb = 0;
  const px = 1 / TILE_PPM;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = y * N + x;
      const hx = (H[y * N + ((x + 1) % N)] as number) - (H[y * N + ((x + N - 1) % N)] as number);
      const hy = (H[((y + 1) % N) * N + x] as number) - (H[((y + N - 1) % N) * N + x] as number);
      // normal of the height field (metres), lambert vs the key light, centred on a flat face
      const nx = (-hx / (2 * px)) * relief;
      const ny = (-hy / (2 * px)) * relief;
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + 1);
      const lam = (nx * LX + ny * LY + LZ) * inv;
      const k = 0.62 + 0.42 * (lam / LZ) ** 1.4;
      const r = (A[i * 3] as number) * k;
      const gg = (A[i * 3 + 1] as number) * k;
      const b = (A[i * 3 + 2] as number) * k;
      sr += r;
      sg += gg;
      sb += b;
      d[i * 4] = r;
      d[i * 4 + 1] = gg;
      d[i * 4 + 2] = b;
      d[i * 4 + 3] = 255;
    }
  }
  if (mean) {
    const n = N * N;
    const fr = mean[0] / (sr / n);
    const fg = mean[1] / (sg / n);
    const fb = mean[2] / (sb / n);
    for (let i = 0; i < n; i++) {
      d[i * 4] = (d[i * 4] as number) * fr;
      d[i * 4 + 1] = (d[i * 4 + 1] as number) * fg;
      d[i * 4 + 2] = (d[i * 4 + 2] as number) * fb;
    }
  }
  g.putImageData(img, 0, 0);
  return { canvas: c, m, ms: performance.now() - t0 };
}

/* ---------- the materials ---------- */
const rgb = (hex: string): [number, number, number] => hexRgb(hex) as [number, number, number];

/**
 * Road asphalt (6 m tile): an old dense-graded surface. Binder mottle, aggregate stones standing proud where the
 * binder wore off, fine sand. Height: the stones (≤ 4 mm) + a slow undulation (ruts are drawn per lane, not here).
 */
export function asphalt(seed = 1, base: string = GROUND.asphalt, m = 6): Tile {
  const [r0, g0, b0] = rgb(base);
  return tile(
    m,
    1.0,
    (u, v, o) => {
      const cells = m * 2;
      const und = pfbm(u, v, cells / 4, seed, 3);
      const mott = pfbm(u, v, cells, seed + 7, 4);
      const st = pfbm(u, v, m * 18, seed + 3, 2); // stones ~ 2–3 cm
      const stone = sstep(0.56, 0.78, st);
      const sand = h2(Math.floor(u * m * TILE_PPM), Math.floor(v * m * TILE_PPM), seed + 99);
      o[0] = und * 0.004 + stone * 0.0035 + sand * 0.0006;
      const lift = (mott - 0.5) * 12 + (und - 0.5) * 12 + stone * 10 + (sand - 0.5) * 4;
      o[1] = r0 + lift;
      o[2] = g0 + lift;
      o[3] = b0 + lift * 1.04;
    },
    rgb(base),
  );
}

/** Concrete sidewalk slabs (4 m tile, 1 m slabs on the world grid): broom finish, slab-to-slab tone, joints, edge grime. */
export function sidewalk(seed = 2, base: string = GROUND.sidewalk): Tile {
  const [r0, g0, b0] = rgb(base);
  const m = 4;
  return tile(
    m,
    1.0,
    (u, v, o) => {
      const X = u * m;
      const Y = v * m;
      const sx = Math.floor(X);
      const sy = Math.floor(Y);
      const fx = X - sx;
      const fy = Y - sy;
      const de = Math.min(fx, 1 - fx, fy, 1 - fy); // distance to the slab edge (m)
      const joint = 1 - sstep(0.004, 0.016, de);
      const slabTone = (h2(sx, sy, seed) - 0.5) * 7;
      const aggr = pfbm(u, v, m * 10, seed + 5, 3);
      const broom = pfbm(u * 0.25, v, m * 24, seed + 11, 2); // soft streaks across the slab (low contrast)
      const grime = (1 - sstep(0.02, 0.12, de)) * 0.6;
      const mott = pfbm(u, v, m * 1.5, seed + 3, 3);
      o[0] = -joint * 0.006 + aggr * 0.0012 + broom * 0.0005;
      const lift = slabTone + (aggr - 0.5) * 6 + (broom - 0.5) * 3 + (mott - 0.5) * 8 - grime * 9 - joint * 14;
      o[1] = r0 + lift;
      o[2] = g0 + lift;
      o[3] = b0 + lift;
    },
    rgb(base),
  );
}

/** Gas forecourt: big 3 m concrete slabs with sealed expansion joints, smoother finish (6 m tile). */
export function forecourt(seed = 4, base: string = GROUND.forecourt): Tile {
  const [r0, g0, b0] = rgb(base);
  const m = 6;
  return tile(
    m,
    1.0,
    (u, v, o) => {
      const X = u * m;
      const Y = v * m;
      const fx = X / 3 - Math.floor(X / 3);
      const fy = Y / 3 - Math.floor(Y / 3);
      const de = Math.min(fx, 1 - fx, fy, 1 - fy) * 3;
      const joint = 1 - sstep(0.006, 0.02, de);
      const aggr = pfbm(u, v, m * 8, seed + 5, 3);
      const mott = pfbm(u, v, m * 0.8, seed + 3, 4);
      o[0] = -joint * 0.006 + aggr * 0.001;
      const lift = (aggr - 0.5) * 5 + (mott - 0.5) * 12 - joint * 18;
      o[1] = r0 + lift;
      o[2] = g0 + lift;
      o[3] = b0 + lift;
    },
    rgb(base),
  );
}

/** Roof materials, each keeping the building's palette colour (`ROOFS`). */
export type RoofKind = "gravel" | "rolled" | "tpo" | "metal" | "membrane";
export const ROOF_KIND: Readonly<Record<string, RoofKind>> = {
  nw_corner_shop: "gravel", // a one-storey 1950s shop: tar and gravel
  nw_apartments: "rolled", // a 1920s brick walk-up: rolled roofing in 1 m courses
  gas_kiosk: "membrane", // a 1990s kiosk: single-ply
  sw_diner: "gravel", // a diner: tar and gravel
  se_offices: "tpo", // a 1970s office block: pale welded single-ply, 3 m rolls
  se_warehouse: "metal", // a warehouse: corrugated steel
};
export function roof(name: string, seed = 6): Tile {
  const kind = ROOF_KIND[name] ?? "membrane";
  const [r0, g0, b0] = rgb(ROOFS[name] ?? "#7e7b75");
  const m = 4;
  return tile(
    m,
    kind === "metal" ? 1.4 : 1.0,
    (u, v, o) => {
      const mott = pfbm(u, v, 3, seed + 3, 4);
      if (kind === "gravel") {
        const pb = pfbm(u, v, m * 26, seed, 2);
        const peb = sstep(0.42, 0.7, pb);
        const tone = (h2(Math.floor(u * m * 40), Math.floor(v * m * 40), seed + 2) - 0.5) * 22;
        o[0] = peb * 0.006 + mott * 0.002;
        const lift = peb * 10 + tone * peb + (mott - 0.5) * 14;
        o[1] = r0 + lift;
        o[2] = g0 + lift * 0.96;
        o[3] = b0 + lift * 0.9;
      } else if (kind === "rolled") {
        // 1 m courses, each overlapping the next (a lap edge every 1 m across v), granules
        const Y = v * m;
        const f = Y - Math.floor(Y);
        const lap = sstep(0.0, 0.04, f) * (1 - sstep(0.04, 0.1, f));
        const gr = pfbm(u, v, m * 30, seed + 9, 2);
        const course = (h2(0, Math.floor(Y), seed) - 0.5) * 8;
        o[0] = (1 - f) * 0.003 + gr * 0.0012;
        const lift = course + (gr - 0.5) * 10 + (mott - 0.5) * 12 - lap * 10;
        o[1] = r0 + lift;
        o[2] = g0 + lift;
        o[3] = b0 + lift * 1.02;
      } else if (kind === "tpo") {
        const X = u * m;
        const f = X / 2 - Math.floor(X / 2); // welded seams every 2 m
        const seam = 1 - sstep(0.0, 0.02, Math.min(f, 1 - f) * 2);
        const fine = pfbm(u, v, m * 12, seed + 4, 2);
        o[0] = seam * 0.002 + fine * 0.0004 + mott * 0.004;
        const lift = (fine - 0.5) * 4 + (mott - 0.5) * 18 - seam * 6;
        o[1] = r0 + lift;
        o[2] = g0 + lift;
        o[3] = b0 + lift;
      } else if (kind === "metal") {
        // corrugation every 0.25 m (the game's 8 px stripes), sheet laps every 2 m along v, fixings
        const X = u * m;
        const prof = Math.sin(((X % 0.25) / 0.25) * Math.PI * 2);
        const Y = v * m;
        const lapf = Y / 2 - Math.floor(Y / 2);
        const lap = 1 - sstep(0.0, 0.01, Math.min(lapf, 1 - lapf) * 2);
        const fine = pfbm(u, v, m * 6, seed + 4, 3);
        o[0] = prof * 0.012 + lap * 0.004;
        const streak = pfbm(u * 6, v * 0.6, 4, seed + 8, 3);
        const lift = (fine - 0.5) * 8 + (mott - 0.5) * 12 - lap * 10 - Math.max(0, streak - 0.62) * 30;
        o[1] = r0 + lift + Math.max(0, streak - 0.62) * 12;
        o[2] = g0 + lift;
        o[3] = b0 + lift - Math.max(0, streak - 0.62) * 6;
      } else {
        const fine = pfbm(u, v, m * 10, seed + 4, 2);
        o[0] = fine * 0.0006 + mott * 0.004;
        const lift = (fine - 0.5) * 5 + (mott - 0.5) * 16;
        o[1] = r0 + lift;
        o[2] = g0 + lift;
        o[3] = b0 + lift;
      }
    },
    rgb(ROOFS[name] ?? "#7e7b75"),
  );
}

/** The roof material's tile seed per building (the page's `6 + name.length`). */
export const roofSeed = (name: string): number => 6 + name.length;

/** Every material tile of the district by key (the atlas frames): what the take lays as patterns. */
export const MATERIAL_TILES: Readonly<Record<string, () => Tile>> = {
  asphalt: () => asphalt(1, GROUND.asphalt, 6),
  patch: () => asphalt(21, "#17181b", 4),
  alley: () => asphalt(5, GROUND.alley, 4),
  lot: () => asphalt(9, GROUND.lot, 6),
  sidewalk: () => sidewalk(2),
  forecourt: () => forecourt(4),
};
/** The atlas frame name of a building's roof deck. */
export const roofKey = (name: string): string => `roof_${name}`;
/** Makes a material tile in code by its key (`MATERIAL_TILES` or `roof_<building>`). */
export function makeMaterialTile(key: string): Tile {
  const f = MATERIAL_TILES[key];
  if (f) return f();
  if (key.startsWith("roof_")) {
    const name = key.slice(5);
    return roof(name, roofSeed(name));
  }
  throw new Error(`no material tile ${key}`);
}

/** Every frame of the materials atlas: the ground materials, then one roof deck per building (`ROOF_KIND`). */
export const MATERIAL_KEYS: readonly string[] = [...Object.keys(MATERIAL_TILES), ...Object.keys(ROOF_KIND).map(roofKey)];
