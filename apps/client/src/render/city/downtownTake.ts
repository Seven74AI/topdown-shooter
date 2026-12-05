/**
 * Story 9.2 (DT-A, BD-A, VG-A, PL-A): Downtown in five decay states, drawn in code. Ported from the approved proposal
 * page `docs/art/9-2/src/takeA.ts` (designer 2026-12-05: the page code is the look and the spec); only the page's own
 * switches (BD-B, VG-B, the element inspector, timing) are taken out. The game's CityView bakes it per stage
 * (`bakeTiles` painters `downtownBase` / `downtownOverlay`) with the materials from the pre-rendered atlas
 * (`cityMaterialsAtlas.ts`), and lights it with its own lightmap and glow (unchanged).
 *
 * DESIGN BRIEF: one driving idea
 *   "An old downtown that the rain takes apart. Every crack, stain, collapse and weed is where the water ran, pooled
 *    or got in; fire only finishes what the water started."
 *
 * Why each element is there and where, because of the others (one light from the upper left, the game's night per
 * stage on top, the approved 9.14 props kept exactly):
 * - The ROAD is crowned: water runs from the centre line to the curbs, so the gutters are the wettest, darkest band,
 *   the drains sit in them, and the potholes open where the wheel paths cross a gutter or a sealed crack. Traffic
 *   polished two wheel paths per lane (lighter streaks), dripped oil down the lane middle and wore the crosswalk paint
 *   exactly where tyres run. Old utility trenches are patched (rectangles of newer, blacker asphalt).
 * - ONE kind of damage per material, growing over the 5 stages:
 *   asphalt   = cracks that water opens: sealed tar snakes (1) → skids over them (2) → wet, potholes full (3) →
 *               sealant torn, edges spalled, gravel, star cracks where masonry hit (4) → standing water, weeds (5);
 *   concrete  = slabs crack at their corners and tilt: hairlines (1–3) → broken slabs by the rubble (4) → weeds in
 *               the joints (5);
 *   roofs     = ponding: water stains round the drains (1–2) → ponds shine in the rain (3) → the caved corners sag
 *               into them (4) → moss in the ponds, the second corner caves (5);
 *   shop glass= breaks exactly where the map's window spawns open (the horde climbs out through it): corner shop,
 *               diner, offices at 2; apartments, warehouse, kiosk at 3; the glass lies OUTSIDE on the sidewalk, the
 *               sign band above it goes dark;
 *   fire      = the Breakdown car fires (FI-R) burn waves 5–6; their cars STAY burnt with soot after (today they turn
 *               back into clean cars at stage 4: a game bug, fixed here), and the rain washes the soot to the gutter.
 * - The decay PROPS come from the run's own events: skid marks from each Panic car's curb spot to where it slewed,
 *   litter where people ran (stage-2/3 debris spots), the bus's crash skid and glass, mud (masonry dust + rain) round
 *   the Ruins rubble, and at Collapse the flood and ash styles.
 * - VEGETATION (VG-A / VG-B, a real choice): A = it was always there (an old downtown: weeds in the lot, alleys and
 *   gutters from stage 1, barely seen at night; the same plants read more at 4–5 because the light falls on bare
 *   cracks); B = time-lapse (weeds sprout at 4, spread at 5, moss in the roof ponds).
 * - BUILDINGS keep footprint, height (shadow length) and role. BD-A: strictly top-down like everything else; the shop
 *   front is the lit sign band along the roof's street edge, inside the footprint. BD-B: the street face drawn as
 *   from the barricades' raised camera, inside the footprint (only south faces can show: see the page).
 */
import { DOWNTOWN_MAP, shopfrontsOf, type CoverObject, type DistrictMap, type MapBox, type VisualProp } from "@topdown/shared";
import { drawOverlay, mulberry, rng, type Bounds, type CityScene } from "./drawCity";
import { DOWNTOWN_DRESSING, MAP_PX_PER_M, type Dressing } from "./dressing";
import { GROUND, LIGHT_DIR, ROOFS, shadowLenPx } from "./palette";
import { PROP_PUMP, type AtlasCanvas } from "./spriteAtlas";
import { ROOF_KIND, pfbm, roofKey, TILE_PPM, type Tile } from "./cityMaterials";

type G = CanvasRenderingContext2D;
/** A region of the map in metres. */
interface Region {
  x0: number;
  y0: number;
  w: number;
  h: number;
}
const MAP = DOWNTOWN_MAP;

/** The material tiles the bake lays as patterns (the atlas's pictures, or code-made ones in tests and the tool). */
export interface MaterialTiles {
  tile(key: string): Tile | null;
}

/**
 * What one bake of the take reads (set by `downtownBase` / `downtownOverlay` from the game's CityScene): the active
 * cover and walls, the cars that burned this run (Q1), the Ruins material and Collapse style, the street atlas.
 */
interface TakeState {
  stage: number;
  cover: readonly CoverObject[];
  walls: readonly MapBox[];
  burnt: readonly string[];
  ruinsLook: number;
  collapseStyle: number;
  /** Review L5: the power is out (`isPowerOut`): the sign bands are dark, like the lamps and shop glow. */
  powerOut: boolean;
  atlas: AtlasCanvas;
  tiles: MaterialTiles;
  map: DistrictMap;
}
let S: TakeState;
/** The picks: BD-A (strictly top-down buildings), VG-A (weeds from stage 1). */
interface TakeOpts {
  bd: "A";
  vg: "A";
}
const DEFAULT_OPTS: TakeOpts = { bd: "A", vg: "A" };

const P = MAP_PX_PER_M;
const D: Dressing = DOWNTOWN_DRESSING;
const TAU = Math.PI * 2;
/** Cracks drawn per bake step (review M3: the stage bake runs in slices). */
const CRACKS_PER_STEP = 3;
/** Soft blobs (oil drips, CO3 ash) drawn per bake step, and the asphalt fill's band height (m). */
const BLOBS_PER_STEP = 60;
const FILL_BAND_M = 6;
let PX = 1 / 64; // one device pixel in metres (set per render)

/* ------------------------------------------------------------------------------------------------ helpers */
/**
 * The patterns of the bake under way (a pattern belongs to the context that made it). Review M2: emptied at every base
 * bake (`downtownBase`): a pattern is a copy of its tile taken when it was made, so after a lost graphics context the
 * recut tiles must make new ones; `resetTakeCache` also lets the last run's canvas go (`CityView.destroy`).
 */
const patCache = new Map<string, CanvasPattern | string>();
let patCtx: G | null = null;
/** The tile as a pattern on the world grid (metres); a missing tile falls back to its mean colour. */
function pat(g: G, key: string, fallback: string): CanvasPattern | string {
  if (patCtx !== g) {
    patCache.clear();
    patCtx = g;
  }
  const m = patCache;
  const hit = m.get(key);
  if (hit) return hit;
  const t = S.tiles.tile(key);
  const p = t ? g.createPattern(t.canvas, "repeat") : null;
  if (p) p.setTransform({ a: 1 / TILE_PPM, b: 0, c: 0, d: 1 / TILE_PPM, e: 0, f: 0 });
  const out = p ?? fallback;
  m.set(key, out);
  return out;
}
const T = {
  asphalt: (g: G) => pat(g, "asphalt", GROUND.asphalt),
  patch: (g: G) => pat(g, "patch", "#17181b"),
  alley: (g: G) => pat(g, "alley", GROUND.alley),
  lot: (g: G) => pat(g, "lot", GROUND.lot),
  sidewalk: (g: G) => pat(g, "sidewalk", GROUND.sidewalk),
  forecourt: (g: G) => pat(g, "forecourt", GROUND.forecourt),
  roof: (g: G, name: string) => pat(g, roofKey(name), ROOFS[name] ?? "#7e7b75"),
};
const boxOf = (b: MapBox): { x: number; y: number; w: number; h: number; name: string } => ({ x: b.minX, y: b.minY, w: b.maxX - b.minX, h: b.maxY - b.minY, name: b.name });
const rgba = (r: number, g: number, b: number, a: number): string => `rgba(${r | 0},${g | 0},${b | 0},${a.toFixed(3)})`;
function softBlob(g: G, x: number, y: number, rx: number, ry: number, col: string, a: number, rot = 0): void {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.scale(1, ry / rx);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx);
  gr.addColorStop(0, `rgba(${col},${a})`);
  gr.addColorStop(1, `rgba(${col},0)`);
  g.fillStyle = gr;
  g.fillRect(-rx, -rx, 2 * rx, 2 * rx);
  g.restore();
}
function noisyBlob(g: G, x: number, y: number, rx: number, ry: number, seed: number, amp: number): void {
  const R = mulberry(seed);
  const ph = [R() * TAU, R() * TAU, R() * TAU];
  g.beginPath();
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * TAU;
    const k = 1 + amp * (0.5 * Math.sin(a * 2 + ph[0]!) + 0.3 * Math.sin(a * 3 + ph[1]!) + 0.2 * Math.sin(a * 5 + ph[2]!));
    const px = x + Math.cos(a) * rx * k;
    const py = y + Math.sin(a) * ry * k;
    if (i) g.lineTo(px, py);
    else g.moveTo(px, py);
  }
  g.closePath();
}
/** An element group (the page's inspector groups, kept as names in the code: the element table of the page). */
function el(_g: G, _name: string, fn: () => void): void {
  fn();
}
/** A tapering crack with a lit lip on the light side and a dark shadow side (the GD technique, in metres). */
function crack(g: G, pts: readonly number[], w0: number, opts: { sealed?: boolean; open?: number; wet?: boolean } = {}): void {
  const n = pts.length / 2;
  if (n < 2) return;
  const open = opts.open ?? 0;
  g.lineCap = "round";
  g.lineJoin = "round";
  if (opts.sealed) {
    // crack sealant: a glossy black band ~4–6 cm wide over the crack, with a soft sheen on its upper-left edge
    // overband sealant: a flat squeegeed band, wider and softer than the crack, matte dry / glossy wet
    for (let i = 1; i < n; i++) {
      const wv = 0.05 + 0.03 * Math.sin(i * 1.7 + pts[0]!) + w0;
      g.strokeStyle = opts.wet ? "rgba(7,8,10,0.72)" : "rgba(10,10,12,0.58)";
      g.lineWidth = Math.max(PX, wv);
      g.beginPath();
      g.moveTo(pts[(i - 1) * 2]!, pts[(i - 1) * 2 + 1]!);
      g.lineTo(pts[i * 2]!, pts[i * 2 + 1]!);
      g.stroke();
    }
    if (opts.wet) {
      g.strokeStyle = "rgba(150,165,190,0.13)";
      g.lineWidth = Math.max(PX * 0.7, 0.01);
      g.beginPath();
      g.moveTo(pts[0]! - 0.012, pts[1]! - 0.014);
      for (let i = 1; i < n; i++) g.lineTo(pts[i * 2]! - 0.012, pts[i * 2 + 1]! - 0.014);
      g.stroke();
    }
    if (open <= 0) return;
  }
  const W = w0 * (1 + open * 1.8);
  const R = mulberry(((pts[0]! * 1000) | 0) ^ ((pts[1]! * 777) | 0));
  if (open > 0) {
    // raveling: the aggregate loosened along an open crack, a lighter rough band 3× its width
    g.strokeStyle = opts.wet ? "rgba(70,72,74,0.28)" : "rgba(98,95,89,0.24)";
    for (let i = 1; i < n; i++) {
      g.lineWidth = Math.max(PX, W * (2.4 + 1.6 * R()));
      g.beginPath();
      g.moveTo(pts[(i - 1) * 2]!, pts[(i - 1) * 2 + 1]!);
      g.lineTo(pts[i * 2]!, pts[i * 2 + 1]!);
      g.stroke();
    }
  }
  // the lit lip (upper-left wall catches the key light), then the dark core, its width wandering
  const widths: number[] = [];
  for (let i = 1; i < n; i++) {
    const t = i / (n - 1);
    const taper = 1 - Math.pow(Math.abs(t - 0.45) * 1.7, 2) * 0.8;
    widths.push(Math.max(PX * 0.7, W * Math.max(0.25, taper) * (0.6 + 0.8 * R())));
  }
  for (const [ox, oy, col, k] of [
    [-1, -1, open > 0 ? "rgba(178,172,162,0.22)" : "rgba(170,166,158,0.12)", 0.9],
    [0, 0, opts.wet ? "rgba(3,4,6,0.95)" : open > 0 ? "rgba(5,5,6,0.92)" : "rgba(8,8,9,0.6)", 1],
  ] as const) {
    g.strokeStyle = col;
    for (let i = 1; i < n; i++) {
      g.lineWidth = widths[i - 1]! * k;
      g.beginPath();
      g.moveTo(pts[(i - 1) * 2]! + ox * PX, pts[(i - 1) * 2 + 1]! + oy * PX);
      g.lineTo(pts[i * 2]! + ox * PX, pts[i * 2 + 1]! + oy * PX);
      g.stroke();
    }
  }
  if (open > 0.4) {
    // spalled flakes along the edges and loose chips in and beside the crack
    for (let i = 0; i < n; i++) {
      if (R() > 0.55) continue;
      const x = pts[i * 2]!;
      const y = pts[i * 2 + 1]!;
      const side = R() < 0.5 ? -1 : 1;
      const fx = x + side * W * 1.2;
      const fy = y - side * W * 0.8;
      g.fillStyle = "rgba(0,0,0,0.45)";
      g.beginPath();
      g.ellipse(fx + 0.008, fy + 0.01, W * 1.4, W * 0.8, R() * 3, 0, TAU);
      g.fill();
      const v = 62 + R() * 38;
      g.fillStyle = rgba(v, v - 2, v - 6, 0.8);
      const s2 = Math.max(PX, 0.012 + R() * 0.02);
      g.fillRect(x + (R() - 0.5) * W * 3, y + (R() - 0.5) * W * 3, s2, s2 * 0.8);
    }
  }
}
/** A crack polyline from a start, wandering with straight runs and sharp kinks (GD style). */
function crackPath(R: () => number, x: number, y: number, ang: number, len: number, step = 0.12): number[] {
  const pts = [x, y];
  let a = ang;
  for (let t = 0; t < len; t += step) {
    a += (R() - 0.5) * 0.3 + (R() < 0.08 ? (R() - 0.5) * 1.2 : 0);
    x += Math.cos(a) * step;
    y += Math.sin(a) * step;
    pts.push(x, y);
  }
  return pts;
}

/* ------------------------------------------------------------------------------------------------ the run's plan */
interface Plan {
  cracks: { pts: number[]; w: number; road: boolean }[];
  potholes: { x: number; y: number; r: number; seed: number }[];
  patches: { x: number; y: number; w: number; h: number }[];
}
let planCache: Plan | null = null;
/**
 * The cracks, potholes and patches of the street, decided once from fixed seeds (a crack is the same crack at every
 * stage; it only opens). Along the wheel paths and the centre joint (longitudinal), across lanes (transverse), and a
 * few on the sidewalks' slab corners.
 */
function plan(): Plan {
  if (planCache) return planCache;
  const R = rng("dt_a_cracks");
  const cracks: Plan["cracks"] = [];
  // main street (y 12–20): wheel paths y 13.2, 14.8, 17.2, 18.8; centre joint y 16
  for (const wy of [13.2, 14.8, 16, 17.2, 18.8]) {
    for (let x = 0.5; x < 47; ) {
      const len = 1.2 + R() * 3.2;
      if (R() < 0.55) cracks.push({ pts: crackPath(R, x, wy + (R() - 0.5) * 0.2, (R() - 0.5) * 0.15, len, 0.14), w: 0.012 + R() * 0.01, road: true });
      x += len + 0.8 + R() * 3;
    }
  }
  // cross street (x 20–28): wheel paths x 21.2, 22.8, 25.2, 26.8; centre x 24
  for (const wx of [21.2, 22.8, 24, 25.2, 26.8]) {
    for (let y = 0.5; y < 31.5; ) {
      const len = 1.2 + R() * 3;
      if ((y < 10.5 || y > 21.5) && R() < 0.55) cracks.push({ pts: crackPath(R, wx + (R() - 0.5) * 0.2, y, Math.PI / 2 + (R() - 0.5) * 0.15, len, 0.14), w: 0.012 + R() * 0.01, road: true });
      y += len + 0.8 + R() * 3;
    }
  }
  // transverse cracks every 5–9 m, curb to curb (they start at a gutter: water)
  for (let x = 2; x < 47; x += 5 + R() * 4) if (x < 18.5 || x > 29.5) cracks.push({ pts: crackPath(R, x, 12.2, Math.PI / 2 + (R() - 0.5) * 0.3, 2.5 + R() * 5.2, 0.15), w: 0.01 + R() * 0.012, road: true });
  for (let y = 2; y < 31; y += 5 + R() * 4) if (y < 10 || y > 22) cracks.push({ pts: crackPath(R, 20.2, y, (R() - 0.5) * 0.3, 2.5 + R() * 5.2, 0.15), w: 0.01 + R() * 0.012, road: true });
  // sidewalk slab corners
  for (const s of DOWNTOWN_MAP.stages[0] ?? []) {
    if (s.kind !== "sidewalk") continue;
    const n = Math.round(((s.maxX - s.minX) * (s.maxY - s.minY)) / 9);
    for (let i = 0; i < n; i++) {
      const cx = Math.floor(s.minX + R() * (s.maxX - s.minX)) + (R() < 0.5 ? 0 : 1);
      const cy = Math.floor(s.minY + R() * (s.maxY - s.minY)) + (R() < 0.5 ? 0 : 1);
      if (cx <= s.minX || cx >= s.maxX || cy <= s.minY || cy >= s.maxY) continue;
      cracks.push({ pts: crackPath(R, cx, cy, R() * TAU, 0.35 + R() * 0.5, 0.07), w: 0.006, road: false });
    }
  }
  // potholes where a gutter meets a crack / a wheel path (old, small; water fills them at Breakdown)
  const potholes: Plan["potholes"] = [
    { x: 6.8, y: 12.55, r: 0.28, seed: 1 },
    { x: 16.4, y: 19.45, r: 0.34, seed: 2 },
    { x: 33.5, y: 19.4, r: 0.26, seed: 3 },
    { x: 44.6, y: 12.6, r: 0.3, seed: 4 },
    { x: 20.6, y: 25.4, r: 0.26, seed: 5 },
    { x: 27.4, y: 6.4, r: 0.3, seed: 6 },
    { x: 22.8, y: 14.6, r: 0.22, seed: 7 },
    { x: 11.6, y: 14.8, r: 0.2, seed: 8 },
  ];
  const patches: Plan["patches"] = [
    { x: 3.2, y: 15.2, w: 2.6, h: 1.1 },
    { x: 23.4, y: 23.5, w: 1.2, h: 4.2 },
    { x: 37.5, y: 12.4, w: 1.4, h: 3.4 },
    { x: 13.5, y: 18.6, w: 3.4, h: 1.0 },
    { x: 20.8, y: 3.2, w: 2.2, h: 2.2 },
  ];
  planCache = { cracks, potholes, patches };
  return planCache;
}

/** When each shop front's glass breaks: the stage its window spawn opens (map `spawns`, Story 4.3). */
export const GLASS_BREAK: Readonly<Record<string, { stage: number; x: number }>> = {
  shopfront_corner_shop: { stage: 2, x: 4 },
  shopfront_diner: { stage: 2, x: 3.5 },
  shopfront_offices: { stage: 2, x: 34 },
  shopfront_gas_kiosk: { stage: 3, x: 44.5 },
  shopfront_apartments: { stage: 3, x: 14.5 },
};

/* ------------------------------------------------------------------------------------------------ ground */
/** The ground, as resumable steps (review M3: the stage bake runs in slices; a step is one element or a few cracks). */
function* groundSteps(g: G, stage: number, r: Region): Generator<void, void, void> {
  const pl = plan();
  const x0 = Math.max(0, r.x0 - 2);
  const y0 = Math.max(0, r.y0 - 2);
  const x1 = Math.min(MAP.widthM, r.x0 + r.w + 2);
  const y1 = Math.min(MAP.heightM, r.y0 + r.h + 2);
  // "asphalt": the fill in bands (review M3: one band per step), then the patches, polish and oil
  for (let by = y0; by < y1; by += FILL_BAND_M) {
    g.fillStyle = T.asphalt(g);
    g.fillRect(x0, by, x1 - x0, Math.min(FILL_BAND_M, y1 - by));
    yield;
  }
  {
    // utility patches: newer, blacker asphalt with a sealed rim
    for (const p of pl.patches) {
      g.fillStyle = T.patch(g);
      g.fillRect(p.x, p.y, p.w, p.h);
      g.strokeStyle = "rgba(6,6,8,0.4)";
      g.lineWidth = 0.06;
      g.strokeRect(p.x, p.y, p.w, p.h);
      g.strokeStyle = "rgba(140,140,140,0.05)";
      g.lineWidth = 0.015;
      g.strokeRect(p.x - 0.03, p.y - 0.03, p.w, p.h);
    }
    // wheel-path polish (lighter) and the oil line down each lane's middle
    const wet = stage >= 3;
    for (const wy of [13.2, 14.8, 17.2, 18.8]) {
      for (const [a, b] of [
        [0, 20],
        [28, 48],
      ] as const) {
        const gr = g.createLinearGradient(0, wy - 0.4, 0, wy + 0.4);
        gr.addColorStop(0, "rgba(150,150,150,0)");
        gr.addColorStop(0.5, wet ? "rgba(160,175,200,0.07)" : "rgba(150,150,150,0.045)");
        gr.addColorStop(1, "rgba(150,150,150,0)");
        g.fillStyle = gr;
        g.fillRect(a, wy - 0.4, b - a, 0.8);
      }
    }
    for (const wx of [21.2, 22.8, 25.2, 26.8]) {
      const gr = g.createLinearGradient(wx - 0.4, 0, wx + 0.4, 0);
      gr.addColorStop(0, "rgba(150,150,150,0)");
      gr.addColorStop(0.5, wet ? "rgba(160,175,200,0.07)" : "rgba(150,150,150,0.045)");
      gr.addColorStop(1, "rgba(150,150,150,0)");
      g.fillStyle = gr;
      g.fillRect(wx - 0.4, 0, 0.8, 32);
    }
  }
  yield;
  const Ro = rng("dt_a_oil");
  let blobs = 0;
  for (const ly of [14, 18])
    for (let x = 0.5; x < 47.5; x += 0.3 + Ro() * 0.9)
      if (x < 19.5 || x > 28.5) {
        softBlob(g, x, ly + (Ro() - 0.5) * 0.25, 0.1 + Ro() * 0.18, 0.06 + Ro() * 0.08, "4,4,6", 0.35 * Ro(), Ro());
        if (++blobs % BLOBS_PER_STEP === 0) yield;
      }
  for (const lx of [22, 26])
    for (let y = 0.5; y < 31.5; y += 0.3 + Ro() * 0.9)
      if (y < 10 || y > 22) {
        softBlob(g, lx + (Ro() - 0.5) * 0.25, y, 0.06 + Ro() * 0.08, 0.1 + Ro() * 0.18, "4,4,6", 0.35 * Ro(), Ro());
        if (++blobs % BLOBS_PER_STEP === 0) yield;
      }
  yield;
  el(g, "alley", () => {
    for (const [ax, ay, aw, ah] of D.alleys) {
      const x = ax / P;
      const y = ay / P;
      const w = aw / P;
      const h = ah / P;
      g.fillStyle = T.alley(g);
      g.fillRect(x, y, w, h);
      // centre V-channel: where the alley's water runs; grime and a wet streak along it
      const gr = g.createLinearGradient(x, 0, x + w, 0);
      gr.addColorStop(0, "rgba(0,0,0,0.35)");
      gr.addColorStop(0.12, "rgba(0,0,0,0)");
      gr.addColorStop(0.42, "rgba(0,0,0,0)");
      gr.addColorStop(0.5, stage >= 3 ? "rgba(25,35,50,0.55)" : "rgba(10,12,16,0.4)");
      gr.addColorStop(0.58, "rgba(0,0,0,0)");
      gr.addColorStop(0.88, "rgba(0,0,0,0)");
      gr.addColorStop(1, "rgba(0,0,0,0.35)");
      g.fillStyle = gr;
      g.fillRect(x, y, w, h);
      if (stage >= 3) for (let k = 0; k < h; k += 0.7) softBlob(g, x + w / 2, y + k, 0.18, 0.4, "120,140,170", 0.06, 0);
    }
  });
  yield;
  el(g, "lot", () => lot(g, stage));
  yield;
  el(g, "forecourt", () => fore(g, stage));
  yield;
  el(g, "sidewalk", () => {
    for (const s of DOWNTOWN_MAP.stages[0] ?? []) {
      if (s.kind !== "sidewalk") continue;
      const b = boxOf(s);
      g.fillStyle = T.sidewalk(g);
      g.fillRect(b.x, b.y, b.w, b.h);
      // the strip by the building is cleaner (less traffic), the curb side grimier: one soft band along the curb
      if (stage >= 3) {
        g.fillStyle = "rgba(20,30,45,0.18)";
        g.fillRect(b.x, b.y, b.w, b.h);
      }
    }
    curbs(g, stage);
  });
  yield;
  yield* markingsSteps(g, stage); // "markings"
  el(g, "furniture", () => furniture(g, stage));
  yield;
  // "cracks" (in steps of CRACKS_PER_STEP)
  for (let i = 0; i < pl.cracks.length; i++) {
    const c = pl.cracks[i] as Plan["cracks"][number];
    const sealed = c.road && stage <= 3;
    const open = c.road ? (stage >= 4 ? 1 : 0) : stage >= 4 ? 0.5 : 0;
    crack(g, c.pts, c.w, { sealed, open, wet: stage >= 3 });
    if (i % CRACKS_PER_STEP === CRACKS_PER_STEP - 1) yield;
  }
  yield;
  // crown: the gutters (0.6 m along every road curb) are darker, wet from the first stage (rain 0.5): the water film
  // lies OVER the paint and the cracks (layer order), under the potholes' own water
  el(g, "asphalt", () => gutters(g, stage));
  yield;
  el(g, "potholes", () => {
    for (const p of pl.potholes) pothole(g, p.x, p.y, p.r * (stage >= 4 ? 1.45 : 1), p.seed, stage >= 3, stage >= 4);
  });
  yield;
}

function gutters(g: G, stage: number): void {
  for (const e of curbEdges()) {
    // e: the curb line, the road side direction (nx, ny)
    const len = e.b - e.a;
    const wide = stage >= 3 ? 0.8 : 0.55;
    g.save();
    if (e.o === "h") {
      const y = e.c;
      const gr = g.createLinearGradient(0, y, 0, y + e.side * wide);
      gr.addColorStop(0, stage >= 3 ? "rgba(18,26,40,0.62)" : "rgba(10,12,16,0.45)");
      gr.addColorStop(1, "rgba(10,12,16,0)");
      g.fillStyle = gr;
      g.fillRect(e.a, Math.min(y, y + e.side * wide), len, wide);
      if (stage >= 3) {
        // a running sheet of water: a broken sheen line just off the curb
        for (let x = e.a; x < e.b; x += 0.5) softBlob(g, x + 0.25, y + e.side * 0.18, 0.5, 0.07, "150,170,200", 0.05 + 0.05 * pfbm(x / 12, y / 12, 6, 5, 2), 0);
      }
    } else {
      const x = e.c;
      const gr = g.createLinearGradient(x, 0, x + e.side * wide, 0);
      gr.addColorStop(0, stage >= 3 ? "rgba(18,26,40,0.62)" : "rgba(10,12,16,0.45)");
      gr.addColorStop(1, "rgba(10,12,16,0)");
      g.fillStyle = gr;
      g.fillRect(Math.min(x, x + e.side * wide), e.a, wide, len);
      if (stage >= 3) {
        for (let y = e.a; y < e.b; y += 0.5) softBlob(g, x + e.side * 0.18, y + 0.25, 0.07, 0.5, "150,170,200", 0.05 + 0.05 * pfbm(x / 12, y / 12, 6, 5, 2), 0);
      }
    }
    g.restore();
  }
}

/** The curb lines (sidewalk edges facing the road or lot), as the game finds them (`drawGround`'s curb pass). */
interface Edge {
  o: "h" | "v";
  c: number;
  a: number;
  b: number;
  /** +1: the road is on the +x / +y side of the line */
  side: number;
}
let edgeCache: Edge[] | null = null;
function curbEdges(): Edge[] {
  if (edgeCache) return edgeCache;
  const sw = (DOWNTOWN_MAP.stages[0] ?? []).filter((o) => o.kind === "sidewalk");
  const blockers = [...sw, ...DOWNTOWN_MAP.solids.filter((s) => !["gas_pump_a", "gas_pump_b", "city_bus", "parking_wall"].includes(s.name))];
  const out: Edge[] = [];
  const sub = (iv: [number, number][], a: number, b: number): [number, number][] => {
    const r: [number, number][] = [];
    for (const [p, q] of iv) {
      if (b <= p || a >= q) r.push([p, q]);
      else {
        if (a > p) r.push([p, a]);
        if (b < q) r.push([b, q]);
      }
    }
    return r;
  };
  for (const s of sw) {
    const edges = [
      { o: "h" as const, c: s.minY, a: s.minX, b: s.maxX, side: -1 },
      { o: "h" as const, c: s.maxY, a: s.minX, b: s.maxX, side: 1 },
      { o: "v" as const, c: s.minX, a: s.minY, b: s.maxY, side: -1 },
      { o: "v" as const, c: s.maxX, a: s.minY, b: s.maxY, side: 1 },
    ];
    for (const e of edges) {
      if (e.c <= 0 || e.c >= (e.o === "h" ? MAP.heightM : MAP.widthM)) continue;
      let iv: [number, number][] = [[e.a, e.b]];
      for (const q of blockers) {
        if (q === s) continue;
        const [qa, qb, c1, c2] = e.o === "h" ? [q.minX, q.maxX, q.minY, q.maxY] : [q.minY, q.maxY, q.minX, q.maxX];
        const probe = e.c + e.side * 0.03;
        if (probe > c1 && probe < c2) iv = sub(iv, qa, qb);
      }
      for (const [a, b] of iv) if (b - a > 0.06) out.push({ o: e.o, c: e.c, a, b, side: e.side });
    }
  }
  edgeCache = out;
  return out;
}

/** Granite-look concrete curb 0.15 m wide, lit top edge, its face's shadow onto the gutter, chipped at random. */
function curbs(g: G, stage: number): void {
  const R = rng("dt_a_curb");
  for (const e of curbEdges()) {
    const cw = 0.15;
    if (e.o === "h") {
      const top = e.side > 0 ? e.c - cw : e.c;
      g.fillStyle = "rgba(0,0,0,0.55)";
      g.fillRect(e.a, e.side > 0 ? e.c : e.c - 0.07, e.b - e.a, 0.07);
      g.fillStyle = "#4e4e4b";
      g.fillRect(e.a, top, e.b - e.a, cw);
      g.fillStyle = "rgba(255,255,255,0.13)";
      g.fillRect(e.a, top, e.b - e.a, 0.03);
      g.fillStyle = "rgba(0,0,0,0.25)";
      g.fillRect(e.a, top + cw - 0.025, e.b - e.a, 0.025);
      for (let x = e.a + 1.2; x < e.b; x += 1.2 + R() * 0.2) {
        g.fillStyle = "rgba(0,0,0,0.4)";
        g.fillRect(x, top, 0.012, cw);
      }
      for (let k = 0; k < (e.b - e.a) / 2.5; k++) {
        const x = e.a + R() * (e.b - e.a);
        g.fillStyle = "rgba(20,20,20,0.7)";
        g.beginPath();
        g.ellipse(x, e.side > 0 ? e.c - 0.02 : e.c + 0.02, 0.04 + R() * 0.05, 0.02, 0, 0, TAU);
        g.fill();
      }
    } else {
      const left = e.side > 0 ? e.c - cw : e.c;
      g.fillStyle = "rgba(0,0,0,0.55)";
      g.fillRect(e.side > 0 ? e.c : e.c - 0.07, e.a, 0.07, e.b - e.a);
      g.fillStyle = "#4e4e4b";
      g.fillRect(left, e.a, cw, e.b - e.a);
      g.fillStyle = "rgba(255,255,255,0.13)";
      g.fillRect(left, e.a, 0.03, e.b - e.a);
      g.fillStyle = "rgba(0,0,0,0.25)";
      g.fillRect(left + cw - 0.025, e.a, 0.025, e.b - e.a);
      for (let y = e.a + 1.2; y < e.b; y += 1.2 + R() * 0.2) {
        g.fillStyle = "rgba(0,0,0,0.4)";
        g.fillRect(left, y, cw, 0.012);
      }
    }
  }
  void stage;
}

/** Thermoplastic markings, worn where tyres run (two bands per lane), cracked with the asphalt under them. */
/** Markings as steps (review M3): one painted mark per step. */
function* markingsSteps(g: G, stage: number): Generator<void, void, void> {
  const wear = (x: number, y: number): number => {
    // 0 (fresh) … 1 (worn off): wheel paths of both streets
    let w = 0;
    for (const wy of [13.2, 14.8, 17.2, 18.8]) w = Math.max(w, 1 - Math.abs(y - wy) / 0.45);
    for (const wx of [21.2, 22.8, 25.2, 26.8]) w = Math.max(w, 1 - Math.abs(x - wx) / 0.45);
    return Math.max(0, w) * 0.85 + pfbm(x / 6, y / 6, 4, 77, 3) * 0.35;
  };
  const paint = (x: number, y: number, w: number, h: number, col: [number, number, number], a: number): void => {
    // cut into 0.1 m cells, each faded by the wear and a grain (the paint flakes, it doesn't fade evenly)
    const c = 0.1;
    for (let yy = y; yy < y + h - 1e-6; yy += c) {
      for (let xx = x; xx < x + w - 1e-6; xx += c) {
        const k = Math.max(0, 1 - wear(xx, yy)) * (0.75 + 0.25 * pfbm(xx * 2, yy * 2, 8, 91, 2));
        if (k < 0.05) continue;
        g.fillStyle = rgba(col[0], col[1], col[2], a * k);
        g.fillRect(xx, yy, Math.min(c, x + w - xx) + 0.002, Math.min(c, y + h - yy) + 0.002);
      }
    }
  };
  for (const z of DOWNTOWN_MAP.stages[0] ?? []) {
    if (z.kind === "crosswalk") {
      const horiz = z.maxX - z.minX > z.maxY - z.minY;
      const L = horiz ? z.maxX - z.minX : z.maxY - z.minY;
      for (let p = 0.25; p + 0.375 <= L; p += 0.75) {
        if (horiz) paint(z.minX + p, z.minY + 0.125, 0.375, z.maxY - z.minY - 0.25, [205, 205, 195], 0.32);
        else paint(z.minX + 0.125, z.minY + p, z.maxX - z.minX - 0.25, 0.375, [205, 205, 195], 0.32);
        yield;
      }
    } else if (z.kind === "lane") {
      const horiz = z.maxX - z.minX > z.maxY - z.minY;
      // double yellow centre line (US): two 0.1 m lines 0.1 m apart, continuous, worn
      if (horiz) {
        paint(z.minX, 15.85, z.maxX - z.minX, 0.1, [190, 160, 60], 0.5);
        yield;
        paint(z.minX, 16.05, z.maxX - z.minX, 0.1, [190, 160, 60], 0.5);
        yield;
      } else {
        paint(23.85, z.minY, 0.1, z.maxY - z.minY, [190, 160, 60], 0.5);
        yield;
        paint(24.05, z.minY, 0.1, z.maxY - z.minY, [190, 160, 60], 0.5);
        yield;
      }
    }
  }
  // stop bars before each crosswalk
  // (right-hand traffic: eastbound in the south half stops at the west crosswalk, and so on)
  paint(18.05, 16.15, 0.3, 3.7, [205, 205, 195], 0.3);
  yield;
  paint(29.65, 12.15, 0.3, 3.7, [205, 205, 195], 0.3);
  yield;
  paint(20.15, 10.05, 3.7, 0.3, [205, 205, 195], 0.3);
  yield;
  paint(24.15, 21.65, 3.7, 0.3, [205, 205, 195], 0.3);
  yield;
  void stage;
}

function lot(g: G, stage: number): void {
  for (const l of DOWNTOWN_MAP.stages[0] ?? []) {
    if (l.kind !== "lot") continue;
    const b = boxOf(l);
    g.fillStyle = T.lot(g);
    g.fillRect(b.x, b.y, b.w, b.h);
    // bay lines every 3 m (the game's), their back line, a concrete wheel stop and an oil stain per bay
    const top = b.y + 3;
    const bottom = b.y + b.h - 1;
    for (let x = b.x + 0.5; x <= b.x + b.w; x += 3) {
      g.fillStyle = "rgba(205,205,195,0.26)";
      g.fillRect(x - 0.05, top, 0.1, bottom - top);
    }
    g.fillRect(b.x + 0.5, bottom - 0.06, b.w - 0.5, 0.1);
    const R = rng("dt_a_lot");
    for (let x = b.x + 0.5; x + 3 <= b.x + b.w + 0.01; x += 3) {
      const cx = x + 1.5;
      softBlob(g, cx + (R() - 0.5) * 0.4, b.y + b.h - 2.6 + (R() - 0.5) * 0.4, 0.5, 0.75, "4,4,6", 0.5, 0);
      softBlob(g, cx, b.y + b.h - 3.6, 0.3, 0.4, "4,4,6", 0.3, 0);
      // wheel stop
      g.fillStyle = "rgba(0,0,0,0.5)";
      g.fillRect(cx - 0.8 + 0.03, bottom - 0.42 + 0.04, 1.6, 0.18);
      g.fillStyle = "#5a5955";
      g.fillRect(cx - 0.8, bottom - 0.42, 1.6, 0.18);
      g.fillStyle = "rgba(255,255,255,0.12)";
      g.fillRect(cx - 0.8, bottom - 0.42, 1.6, 0.03);
    }
    if (stage >= 2) {
      // parked_car_3 was driven off (Story 4.5): reverse arcs out of its bay
      const R2 = rng("dt_a_reverse");
      for (const off of [-0.75, 0.75]) {
        g.strokeStyle = "rgba(5,5,6,0.45)";
        g.lineWidth = 0.18;
        g.beginPath();
        g.moveTo(18.5 + off, 29.5);
        g.bezierCurveTo(18.5 + off, 26.5, 18.5 + off + 0.4, 24.2, 16.8 + off + R2() * 0.2, 23.2);
        g.stroke();
      }
    }
  }
}

function fore(g: G, stage: number): void {
  for (const f of DOWNTOWN_MAP.stages[0] ?? []) {
    if (f.kind !== "forecourt") continue;
    const b = boxOf(f);
    g.fillStyle = T.forecourt(g);
    g.fillRect(b.x, b.y, b.w, b.h);
    // fuel and oil stains round the pump island, a drain grate, worn tyre paths in and out
    const R = rng("dt_a_forecourt");
    for (let i = 0; i < 14; i++) softBlob(g, 32 + R() * 4, 2.5 + R() * 6, 0.3 + R() * 0.6, 0.2 + R() * 0.4, "4,4,6", 0.3 + R() * 0.25, R() * 3);
    for (let i = 0; i < 8; i++) softBlob(g, 29 + R() * 18, 1 + R() * 10.5, 0.4 + R() * 0.8, 0.3 + R() * 0.5, "6,6,8", 0.18, R() * 3);
    // pump island kerb (a raised concrete pad under the pumps, 3 × 6.5 m)
    g.fillStyle = "rgba(0,0,0,0.5)";
    g.fillRect(32.05 + 0.06, 2.6 + 0.08, 3, 6.3);
    g.fillStyle = "#353634";
    g.fillRect(32.05, 2.6, 3, 6.3);
    g.fillStyle = "rgba(255,255,255,0.1)";
    g.fillRect(32.05, 2.6, 3, 0.05);
    g.fillRect(32.05, 2.6, 0.05, 6.3);
    if (stage >= 3) softBlob(g, 33.5, 9.6, 1.2, 0.5, "120,140,170", 0.08, 0);
  }
}

/** Manholes, storm drains (in the gutters; overflowing from Breakdown) and the bus's crash marks. */
function furniture(g: G, stage: number): void {
  for (const [mx, my] of D.manholes) {
    const x = mx / P;
    const y = my / P;
    g.fillStyle = "rgba(0,0,0,0.6)";
    g.beginPath();
    g.arc(x + 0.02, y + 0.03, 0.36, 0, TAU);
    g.fill();
    const gr = g.createRadialGradient(x - 0.1, y - 0.12, 0.02, x, y, 0.35);
    gr.addColorStop(0, "#3a3a3b");
    gr.addColorStop(1, "#1d1d1f");
    g.fillStyle = gr;
    g.beginPath();
    g.arc(x, y, 0.34, 0, TAU);
    g.fill();
    g.strokeStyle = "rgba(0,0,0,0.6)";
    g.lineWidth = 0.025;
    for (let k = 1; k <= 3; k++) {
      g.beginPath();
      g.arc(x, y, 0.09 * k, 0, TAU);
      g.stroke();
    }
    g.strokeStyle = "rgba(255,255,255,0.10)";
    g.lineWidth = 0.02;
    g.beginPath();
    g.arc(x, y, 0.33, Math.PI * 0.95, Math.PI * 1.75);
    g.stroke();
  }
  D.drains.forEach(([dx, dy, v], i) => {
    const x = dx / P;
    const y = dy / P;
    const w = v ? 0.35 : 0.8;
    const h = v ? 0.8 : 0.35;
    if (stage >= 3) {
      // backed up: a fan of water and a ring of trash round the grate
      softBlob(g, x, y, 1.1, 0.7, "70,90,120", 0.35, v ? Math.PI / 2 : 0);
      softBlob(g, x - 0.15, y - 0.12, 0.5, 0.25, "190,205,225", 0.1, v ? Math.PI / 2 : 0);
      const R = mulberry(500 + i);
      for (let k = 0; k < 7; k++) {
        const a = R() * TAU;
        const d = 0.35 + R() * 0.3;
        g.fillStyle = R() < 0.5 ? "rgba(90,80,60,0.6)" : "rgba(130,125,110,0.5)";
        g.fillRect(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.6, 0.08 + R() * 0.06, 0.04 + R() * 0.04);
      }
    }
    g.fillStyle = "#0b0b0c";
    g.fillRect(x - w / 2, y - h / 2, w, h);
    g.fillStyle = "#3b3b3c";
    for (let k = 0; k < 6; k++) {
      if (v) g.fillRect(x - w / 2 + 0.04, y - h / 2 + 0.06 + k * 0.12, w - 0.08, 0.045);
      else g.fillRect(x - w / 2 + 0.06 + k * 0.12, y - h / 2 + 0.04, 0.045, h - 0.08);
    }
    g.strokeStyle = "rgba(255,255,255,0.12)";
    g.lineWidth = 0.02;
    g.strokeRect(x - w / 2, y - h / 2, w, h);
  });
  // the bus slid in from the east (the game's skid lines and glass field, kept, redrawn as tyre rubber)
  const R = rng("dt_a_bus");
  for (const yy of D.busSkidY) {
    for (const off of [-0.12, 0.12]) {
      g.strokeStyle = "rgba(4,4,5,0.42)";
      g.lineWidth = 0.14;
      g.beginPath();
      g.moveTo(40 + 0.3, yy / P + 0.12 + off);
      g.bezierCurveTo(43.1, yy / P + 0.3 + off, 45.3, yy / P + 0.95 + off, 47.8, yy / P + 1.45 + off);
      g.stroke();
    }
  }
  const gl = D.busGlass;
  if (gl) {
    for (let i = 0; i < 160; i++) {
      const x = gl[0] / P + R() * (gl[2] / P);
      const y = gl[1] / P + R() * (gl[3] / P);
      glassBit(g, x, y, R);
    }
  }
}

function bigShard(g: G, x: number, y: number, R: () => number): void {
  const s = 0.05 + R() * 0.07;
  const a = R() * TAU;
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.fillStyle = "rgba(0,0,0,0.35)";
  g.beginPath();
  g.moveTo(0.012, 0.012);
  g.lineTo(s + 0.012, s * 0.25 + 0.012);
  g.lineTo(s * 0.3 + 0.012, s * 0.7 + 0.012);
  g.closePath();
  g.fill();
  const gr = g.createLinearGradient(0, 0, s, s * 0.7);
  gr.addColorStop(0, "rgba(200,215,228,0.55)");
  gr.addColorStop(0.5, "rgba(70,85,98,0.45)");
  gr.addColorStop(1, "rgba(150,168,182,0.5)");
  g.fillStyle = gr;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(s, s * 0.25);
  g.lineTo(s * 0.3, s * 0.7);
  g.closePath();
  g.fill();
  g.strokeStyle = "rgba(225,235,245,0.5)";
  g.lineWidth = Math.max(PX * 0.6, 0.006);
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(s, s * 0.25);
  g.stroke();
  g.restore();
}
function glassBit(g: G, x: number, y: number, R: () => number): void {
  const s = 0.01 + R() * 0.025;
  g.fillStyle = "rgba(0,0,0,0.3)";
  g.fillRect(x + 0.008, y + 0.008, s, s * 0.8);
  g.fillStyle = R() < 0.18 ? "rgba(210,224,236,0.6)" : "rgba(95,112,125,0.5)";
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x + s, y + s * 0.2);
  g.lineTo(x + s * 0.4, y + s);
  g.closePath();
  g.fill();
}

/** A pothole: a dish lit from the upper left (dark upper-left wall, lit lower-right lip), gravel; water from stage 3. */
function pothole(g: G, x: number, y: number, r: number, seed: number, water: boolean, raw: boolean): void {
  const R = mulberry(seed * 977);
  const blob = (k: number): void => {
    g.beginPath();
    for (let i = 0; i <= 18; i++) {
      const a = (i / 18) * TAU;
      const rr = r * k * (0.8 + 0.3 * Math.sin(a * 3 + seed) * 0.5 + 0.15 * Math.sin(a * 5 + seed * 2));
      const px = x + Math.cos(a) * rr * 1.25;
      const py = y + Math.sin(a) * rr * 0.85;
      if (i) g.lineTo(px, py);
      else g.moveTo(px, py);
    }
    g.closePath();
  };
  // broken rim (raw edges at Ruins)
  blob(raw ? 1.25 : 1.12);
  g.fillStyle = "rgba(40,40,40,0.35)";
  g.fill();
  blob(1);
  const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r * 1.2);
  gr.addColorStop(0, "#060607");
  gr.addColorStop(0.6, "#121214");
  gr.addColorStop(1, "#2c2c2e");
  g.fillStyle = gr;
  g.fill();
  // lit far lip (lower right) and the shadowed near wall (upper left)
  g.save();
  blob(1);
  g.clip();
  softBlob(g, x + r * 0.55, y + r * 0.45, r * 0.6, r * 0.35, "150,145,138", 0.25, 0.6);
  softBlob(g, x - r * 0.45, y - r * 0.4, r * 0.7, r * 0.45, "0,0,0", 0.6, 0.6);
  for (let i = 0; i < 18; i++) {
    const v = 50 + R() * 50;
    g.fillStyle = rgba(v, v - 2, v - 6, 0.85);
    g.fillRect(x + (R() - 0.5) * r * 1.6, y + (R() - 0.5) * r, 0.02 + R() * 0.025, 0.018 + R() * 0.02);
  }
  if (water) {
    blob(0.82);
    const wg = g.createLinearGradient(x - r, y - r, x + r, y + r);
    wg.addColorStop(0, "rgba(28,38,55,0.92)");
    wg.addColorStop(0.5, "rgba(18,26,40,0.92)");
    wg.addColorStop(1, "rgba(40,52,72,0.92)");
    g.fillStyle = wg;
    g.fill();
    // a sky / lamp reflection streak (the light comes from the upper left, the reflection sits lower right)
    softBlob(g, x + r * 0.2, y + r * 0.1, r * 0.55, r * 0.12, "170,190,215", 0.28, -0.5);
  }
  g.restore();
}

/* ------------------------------------------------------------------------------------------------ buildings */
const HEIGHT: Readonly<Record<string, number>> = D.heightByName as Record<string, number>;
/**
 * A box's cast shadow along the light (`castBoxShadow`'s lengths): no blur filter (costly on a whole-map bake); a soft
 * edge from three nested extrusions (umbra + two penumbra steps), then the contact line at the footprint.
 */
function extrudePath(g: G, x: number, y: number, w: number, h: number, len: number, grow: number): void {
  const dx = LIGHT_DIR.x * len;
  const dy = LIGHT_DIR.y * len;
  g.beginPath();
  g.moveTo(x - grow, y - grow);
  g.lineTo(x + w + grow, y - grow);
  g.lineTo(x + w + dx + grow, y + dy - grow);
  g.lineTo(x + w + dx + grow, y + h + dy + grow);
  g.lineTo(x + dx - grow, y + h + dy + grow);
  g.lineTo(x - grow, y + h + grow);
  g.closePath();
}
function softBoxShadow(g: G, x: number, y: number, w: number, h: number, len: number, alpha: number): void {
  const pen = Math.max(0.03, len * 0.22);
  for (const [k, a] of [
    [1, 0.3],
    [0.55, 0.35],
    [0, 0.45],
  ] as const) {
    g.fillStyle = `rgba(0,0,0,${(alpha * a).toFixed(3)})`;
    extrudePath(g, x, y, w, h, len * (1 + 0.25 * k), pen * k);
    g.fill();
  }
}
function buildingShadow(g: G, b: { x: number; y: number; w: number; h: number }, hM: number, alpha: number): void {
  softBoxShadow(g, b.x, b.y, b.w, b.h, shadowLenPx(hM) / P, alpha);
  g.fillStyle = "rgba(0,0,0,0.5)";
  g.fillRect(b.x - 0.03, b.y - 0.03, b.w + 0.06, b.h + 0.06);
}

interface URect {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** The game's own roof-unit placement (`drawCity.ts › placeAll`, same random stream): the units stay where they are. */
function placeAll(R: () => number, ix: number, iy: number, iw: number, ih: number, n: number, minW: number, maxW: number, avoid: URect[]): URect[] {
  const out = avoid.slice();
  for (let t = 0; t < n * 30 && out.length < n + avoid.length; t++) {
    const w = minW + R() * (maxW - minW);
    const h = w * (0.55 + R() * 0.5);
    const x = ix + R() * (iw - w);
    const y = iy + R() * (ih - h);
    if (out.some((o) => x < o.x + o.w + 8 && x + w + 8 > o.x && y < o.y + o.h + 8 && y + h + 8 > o.y)) continue;
    out.push({ x, y, w, h });
  }
  return out.slice(avoid.length);
}

/** A raised box on a roof (HVAC, plant room): shadow along the light, body lit top-left, louvres and a fan. */
function roofUnit(g: G, x: number, y: number, w: number, h: number, hM: number, col: string, fan: boolean, stage: number): void {
  softBoxShadow(g, x, y, w, h, shadowLenPx(hM) / P, 0.55);
  const gr = g.createLinearGradient(x, y, x + w, y + h);
  gr.addColorStop(0, col);
  gr.addColorStop(1, shadeHex(col, -0.25));
  g.fillStyle = gr;
  g.fillRect(x, y, w, h);
  g.fillStyle = "rgba(255,255,255,0.22)";
  g.fillRect(x, y, w, 0.03);
  g.fillRect(x, y, 0.03, h);
  g.fillStyle = "rgba(0,0,0,0.45)";
  g.fillRect(x, y + h - 0.03, w, 0.03);
  g.fillRect(x + w - 0.03, y, 0.03, h);
  if (fan) {
    const r = Math.min(w, h) * 0.32;
    const cx = x + w * 0.62;
    const cy = y + h / 2;
    g.fillStyle = "#1b1c1d";
    g.beginPath();
    g.arc(cx, cy, r, 0, TAU);
    g.fill();
    g.strokeStyle = "rgba(120,125,128,0.5)";
    g.lineWidth = Math.max(PX, 0.015);
    for (let k = 0; k < 4; k++) {
      g.beginPath();
      g.arc(cx, cy, r * (0.3 + k * 0.22), 0, TAU);
      g.stroke();
    }
    g.fillStyle = "rgba(0,0,0,0.35)";
    for (let k = 0; k < 4; k++) g.fillRect(x + 0.05, y + 0.08 + k * ((h - 0.16) / 4), w * 0.22, 0.03);
  }
  if (stage >= 3) {
    // rain on a steel top: a cool sheen on the lit half
    g.fillStyle = "rgba(170,190,215,0.08)";
    g.fillRect(x, y, w * 0.5, h * 0.5);
  }
}
function shadeHex(hex: string, t: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = t < 0 ? 0 : 255;
  const a = Math.abs(t);
  const c = (v: number): number => Math.round(v + (f - v) * a);
  return `rgb(${c((n >> 16) & 255)},${c((n >> 8) & 255)},${c(n & 255)})`;
}

/** Roof drains: where the water goes (two per roof, the low corners away from the light). */
function roofDrains(b: { x: number; y: number; w: number; h: number }): [number, number][] {
  return [
    [b.x + b.w * 0.72, b.y + b.h * 0.78],
    [b.x + b.w * 0.26, b.y + b.h * 0.6],
  ];
}

function building(g: G, b: { x: number; y: number; w: number; h: number; name: string }, stage: number, o: TakeOpts): void {
  const kind = ROOF_KIND[b.name] ?? "membrane";
  const col = ROOFS[b.name] ?? "#7e7b75";
  const parapet = Math.min(0.32, b.w / 12);
  // the roof deck
  g.fillStyle = T.roof(g, b.name);
  g.fillRect(b.x, b.y, b.w, b.h);
  // ponding round the drains: tide-line stains (water stood there), wet at Breakdown, moss later
  const ix = b.x + parapet;
  const iy = b.y + parapet;
  const iw = b.w - 2 * parapet;
  const ih = b.h - 2 * parapet;
  g.save();
  g.beginPath();
  g.rect(ix, iy, iw, ih);
  g.clip();
  el(g, "ponding", () => {
    roofDrains(b).forEach(([dx, dy], i) => {
      const R = mulberry(nameSeed(b.name) + i);
      const rx = 0.9 + R() * 0.8;
      const ry = 0.6 + R() * 0.5;
      // tide lines: irregular (the deck isn't flat), soft, low contrast; a dark silt film inside
      for (let k = 3; k >= 1; k--) {
        noisyBlob(g, dx, dy, rx * (0.45 + k * 0.25), ry * (0.45 + k * 0.25), nameSeed(b.name) + i * 13 + k, 0.22);
        g.fillStyle = "rgba(25,22,18,0.07)";
        g.fill();
        g.strokeStyle = "rgba(28,24,20,0.12)";
        g.lineWidth = 0.05;
        g.stroke();
      }
      if (stage >= 3) {
        softBlob(g, dx, dy, rx * 0.9, ry * 0.9, "40,55,75", 0.55, 0);
        softBlob(g, dx - rx * 0.25, dy - ry * 0.3, rx * 0.4, ry * 0.15, "190,205,225", 0.18, -0.4);
      }
      if (vegK(stage, o.vg) > 0.2) mossPatch(g, dx, dy, rx * (0.6 + 0.5 * vegK(stage, o.vg)), ry * (0.6 + 0.5 * vegK(stage, o.vg)), nameSeed(b.name) + i * 7, vegK(stage, o.vg));
      // the drain itself
      g.fillStyle = "#121314";
      g.beginPath();
      g.arc(dx, dy, 0.09, 0, TAU);
      g.fill();
      g.strokeStyle = "rgba(160,160,160,0.25)";
      g.lineWidth = 0.02;
      g.stroke();
    });
  });
  g.restore();
  // painted roof letters (the game's identity signs), faded into the membrane
  const sign = D.signs[b.name];
  if (sign) {
    g.save();
    g.font = `800 ${sign.length > 5 ? 0.95 : 1.06}px system-ui, sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    const sy = b.h > b.w * 1.2 ? b.y + b.h * 0.3 : b.y + b.h * 0.62;
    g.fillStyle = "rgba(230,226,215,0.16)";
    g.fillText(sign, b.x + b.w / 2, sy);
    // worn: flecks of the roof colour over the paint (no erase: it would cut through the deck)
    const R = mulberry(nameSeed(b.name) + 99);
    g.fillStyle = col;
    for (let i = 0; i < 260; i++) g.fillRect(b.x + b.w / 2 - 2.6 + R() * 5.2, sy - 0.6 + R() * 1.2, 0.03 + R() * 0.08, 0.03 + R() * 0.05);
    g.restore();
  }
  // roof furniture, at the game's positions (same random stream as `drawCity.ts › building`)
  el(g, "roof units", () => roofFurniture(g, b, stage));
  // parapet: a coping 0.3 m wide, lit on its top-left edges, its inner shadow on the deck
  el(g, "parapet", () => {
    g.fillStyle = "rgba(0,0,0,0.3)";
    g.fillRect(ix, iy, iw, 0.16);
    g.fillRect(ix, iy, 0.12, ih);
    const cg = shadeHex(col, kind === "metal" ? -0.12 : 0.08);
    g.fillStyle = cg;
    g.fillRect(b.x, b.y, b.w, parapet);
    g.fillRect(b.x, b.y + b.h - parapet, b.w, parapet);
    g.fillRect(b.x, b.y, parapet, b.h);
    g.fillRect(b.x + b.w - parapet, b.y, parapet, b.h);
    // coping stones every 0.6 m
    g.fillStyle = "rgba(0,0,0,0.28)";
    for (let x = b.x + 0.6; x < b.x + b.w; x += 0.6) {
      g.fillRect(x, b.y, 0.012, parapet);
      g.fillRect(x, b.y + b.h - parapet, 0.012, parapet);
    }
    for (let y = b.y + 0.6; y < b.y + b.h; y += 0.6) {
      g.fillRect(b.x, y, parapet, 0.012);
      g.fillRect(b.x + b.w - parapet, y, parapet, 0.012);
    }
    g.fillStyle = "rgba(255,255,255,0.24)";
    g.fillRect(b.x, b.y, b.w, 0.04);
    g.fillRect(b.x, b.y, 0.04, b.h);
    g.fillRect(ix - 0.03, iy + ih, iw + 0.06, 0.03); // inner lip catching the light on the far side
    g.fillRect(ix + iw, iy - 0.03, 0.03, ih + 0.06);
    g.fillStyle = "rgba(0,0,0,0.5)";
    g.fillRect(b.x, b.y + b.h - 0.045, b.w, 0.045);
    g.fillRect(b.x + b.w - 0.045, b.y, 0.045, b.h);
    // streaks of grime down from the coping joints (rain runs off the parapet)
    const R = mulberry(nameSeed(b.name) + 5);
    for (let i = 0; i < 10; i++) softBlob(g, ix + R() * iw, iy + 0.25, 0.12, 0.45, "20,18,16", 0.18, 0);
    if (vegK(stage, o.vg) > 0.25) {
      // moss on the shaded inner corners of the parapet (bottom-right, where water stays)
      const v = vegK(stage, o.vg);
      for (let i = 0; i < 6 * v; i++) mossPatch(g, ix + iw - 0.2 - R() * 0.4, iy + R() * ih, 0.25, 0.4, nameSeed(b.name) + 40 + i, v * 0.8);
    }
  });
  // outline as in the game (a dark edge so a roof never melts into the street)
  g.strokeStyle = "rgba(8,8,10,0.9)";
  g.lineWidth = Math.max(PX * 1.5, 0.04);
  g.strokeRect(b.x + 0.02, b.y + 0.02, b.w - 0.04, b.h - 0.04);
}
const nameSeed = (s: string): number => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0) & 0xffff;
};

function roofFurniture(g: G, b: { x: number; y: number; w: number; h: number; name: string }, stage: number): void {
  // in map px, like the game, then converted
  const R = rng(b.name);
  const X = b.x * P;
  const Y = b.y * P;
  const Wp = b.w * P;
  const Hp = b.h * P;
  const pad = Math.min(6, Wp / 6, Hp / 6);
  const ix = X + pad;
  const iy = Y + pad;
  const iw = Wp - 2 * pad;
  const ih = Hp - 2 * pad;
  const feature = D.roofFeature[b.name];
  // consume the game's stream exactly as `building` does before placing units
  if (feature !== "metal") {
    for (let i = 0; i < (iw * ih) / 40; i++) {
      R();
      R();
      R();
    }
    for (let i = 0; i < 5; i++) {
      R();
      R();
      R();
      R();
      R();
    }
  }
  const units: URect[] = [];
  if (feature === "tank") {
    const tx = (ix + iw * 0.7) / P;
    const ty = (iy + ih * 0.25) / P;
    waterTank(g, tx, ty, 18 / P, stage);
    units.push({ x: tx * P - 26, y: ty * P - 26, w: 52, h: 52 });
    roofUnit(g, (ix + 18) / P, (iy + ih - 70) / P, 46 / P, 40 / P, 2.4, "#6f6c66", false, stage);
    units.push({ x: ix + 18, y: iy + ih - 70, w: 46, h: 40 });
  }
  if (feature === "skylights") {
    roofUnit(g, (ix + 30) / P, (iy + 40) / P, 70 / P, 56 / P, 3, "#6d7176", false, stage);
    units.push({ x: ix + 30, y: iy + 40, w: 70, h: 56 });
    for (let q = 0; q < 3; q++) {
      skylight(g, (ix + 130) / P, (iy + 120 + q * 46) / P, 80 / P, 30 / P, stage);
      units.push({ x: ix + 130, y: iy + 120 + q * 46, w: 80, h: 30 });
    }
  }
  const sign = D.signs[b.name];
  if (sign) {
    const sy = Hp > Wp * 1.2 ? Y + Hp * 0.3 : Y + Hp * 0.62;
    units.push({ x: X + Wp / 2 - 80, y: sy - 22, w: 160, h: 44 });
  }
  const m = 16;
  const n = Math.round((iw * ih) / 9000);
  if (iw > 2 * m + 40 && ih > 2 * m + 40) {
    for (const u of placeAll(R, ix + m, iy + m, iw - 2 * m, ih - 2 * m, n, 18, 34, units)) roofUnit(g, u.x / P, u.y / P, u.w / P, u.h / P, 0.9, "#7a7d7c", true, stage);
    for (let i = 0; i < 4; i++) {
      const vx = (ix + m + R() * (iw - 2 * m)) / P;
      const vy = (iy + m + R() * (ih - 2 * m)) / P;
      ventPipe(g, vx, vy);
    }
  }
}
function waterTank(g: G, x: number, y: number, r: number, stage: number): void {
  // a wooden water tank on a steel frame (New York style): its shadow, the staves, the conical lid, hoops
  for (let q = 0; q <= 8; q++) {
    g.fillStyle = `rgba(0,0,0,${(0.09 + 0.02 * (8 - q) / 8).toFixed(3)})`;
    g.beginPath();
    g.arc(x + LIGHT_DIR.x * q * 0.06, y + LIGHT_DIR.y * q * 0.06, r * (1 + q * 0.012), 0, TAU);
    g.fill();
  }
  const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r);
  gr.addColorStop(0, "#9a8a76");
  gr.addColorStop(0.7, "#6e5f4f");
  gr.addColorStop(1, "#3d332a");
  g.fillStyle = gr;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
  g.strokeStyle = "rgba(0,0,0,0.35)";
  g.lineWidth = Math.max(PX, 0.012);
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * TAU;
    g.beginPath();
    g.moveTo(x + Math.cos(a) * r * 0.15, y + Math.sin(a) * r * 0.15);
    g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    g.stroke();
  }
  g.strokeStyle = "rgba(20,20,22,0.8)";
  g.lineWidth = 0.03;
  g.beginPath();
  g.arc(x, y, r * 0.97, 0, TAU);
  g.stroke();
  g.fillStyle = "#2d2925";
  g.beginPath();
  g.arc(x, y, r * 0.12, 0, TAU);
  g.fill();
  if (stage >= 3) softBlob(g, x - r * 0.3, y - r * 0.35, r * 0.5, r * 0.3, "190,205,225", 0.15, -0.6);
}
function skylight(g: G, x: number, y: number, w: number, h: number, stage: number): void {
  g.fillStyle = "rgba(0,0,0,0.5)";
  g.fillRect(x + 0.06, y + 0.08, w, h);
  g.fillStyle = "#4f5357";
  g.fillRect(x, y, w, h);
  const gr = g.createLinearGradient(x, y, x + w, y + h);
  gr.addColorStop(0, "rgba(150,175,200,0.55)");
  gr.addColorStop(0.5, "rgba(60,80,100,0.6)");
  gr.addColorStop(1, "rgba(25,35,45,0.7)");
  g.fillStyle = gr;
  g.fillRect(x + 0.06, y + 0.06, w - 0.12, h - 0.12);
  g.fillStyle = "rgba(20,22,25,0.8)";
  for (let k = 1; k < 4; k++) g.fillRect(x + (w * k) / 4 - 0.015, y + 0.06, 0.03, h - 0.12);
  if (stage >= 4) {
    // a pane cracked from the shaking
    g.strokeStyle = "rgba(220,230,240,0.5)";
    g.lineWidth = Math.max(PX, 0.01);
    g.beginPath();
    g.moveTo(x + w * 0.3, y + h * 0.3);
    g.lineTo(x + w * 0.42, y + h * 0.8);
    g.moveTo(x + w * 0.3, y + h * 0.3);
    g.lineTo(x + w * 0.1, y + h * 0.7);
    g.stroke();
  }
}
function ventPipe(g: G, x: number, y: number): void {
  g.fillStyle = "rgba(0,0,0,0.5)";
  g.beginPath();
  g.arc(x + 0.07, y + 0.1, 0.11, 0, TAU);
  g.fill();
  const gr = g.createRadialGradient(x - 0.03, y - 0.04, 0.01, x, y, 0.11);
  gr.addColorStop(0, "#8a8c8c");
  gr.addColorStop(1, "#3a3b3c");
  g.fillStyle = gr;
  g.beginPath();
  g.arc(x, y, 0.11, 0, TAU);
  g.fill();
  g.fillStyle = "#151617";
  g.beginPath();
  g.arc(x, y, 0.055, 0, TAU);
  g.fill();
}

/** The caved roof corners (the dressing's `ruinedRoofs`, stage 4 diner / 5 apartments): joists, sagging deck, pond. */
function cavedRoof(g: G, poly: readonly number[], seed: number, stage: number): void {
  const R = mulberry(seed);
  let cx = 0;
  let cy = 0;
  const n = poly.length / 2;
  for (let i = 0; i < n; i++) {
    cx += poly[i * 2]!;
    cy += poly[i * 2 + 1]!;
  }
  cx /= n;
  cy /= n;
  const path = (k: number): void => {
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const x = cx + (poly[i * 2]! - cx) * k;
      const y = cy + (poly[i * 2 + 1]! - cy) * k;
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    }
    g.closePath();
  };
  // the deck sags toward the hole (a darker ring), then the hole: the dark inside of the building
  path(1.25);
  g.fillStyle = "rgba(0,0,0,0.25)";
  g.fill();
  path(1);
  const gr = g.createRadialGradient(cx - 0.4, cy - 0.5, 0.2, cx, cy, 3);
  gr.addColorStop(0, "#050505");
  gr.addColorStop(1, "#141210");
  g.fillStyle = gr;
  g.fill();
  g.save();
  path(1);
  g.clip();
  // broken joists across the hole (0.4 m centres), lit on their top-left, ends splintered
  const minX = Math.min(...poly.filter((_, i) => i % 2 === 0));
  const maxX = Math.max(...poly.filter((_, i) => i % 2 === 0));
  const minY = Math.min(...poly.filter((_, i) => i % 2 === 1));
  const maxY = Math.max(...poly.filter((_, i) => i % 2 === 1));
  for (let x = minX + 0.2; x < maxX; x += 0.4) {
    if (R() < 0.3) continue;
    const len = (maxY - minY) * (0.4 + R() * 0.6);
    const sag = R() * 0.25;
    g.save();
    g.translate(x, minY);
    g.rotate(sag * (R() < 0.5 ? -1 : 1));
    g.fillStyle = "rgba(0,0,0,0.6)";
    g.fillRect(0.04, 0.06, 0.07, len);
    g.fillStyle = "#4b3a2a";
    g.fillRect(0, 0, 0.07, len);
    g.fillStyle = "rgba(255,230,190,0.18)";
    g.fillRect(0, 0, 0.018, len);
    g.restore();
  }
  // fallen deck boards and membrane flaps hanging into the hole
  for (let i = 0; i < 6; i++) {
    g.fillStyle = R() < 0.5 ? "rgba(80,74,66,0.85)" : "rgba(55,50,45,0.85)";
    g.save();
    g.translate(minX + R() * (maxX - minX), minY + R() * (maxY - minY));
    g.rotate(R() * TAU);
    g.fillRect(-0.3, -0.1, 0.6 + R() * 0.4, 0.2);
    g.restore();
  }
  if (stage >= 4) softBlob(g, cx + 0.3, cy + 0.4, 1.2, 0.8, "40,55,75", 0.5, 0); // rain pooling inside
  g.restore();
  // torn membrane edge: a jagged lit lip
  path(1);
  g.strokeStyle = "rgba(200,195,185,0.3)";
  g.lineWidth = 0.04;
  g.stroke();
}

/** The breach (Story 6.2): a hole blown in the wall at the breach spawn: brick/concrete spilled out onto the street. */
function breach(g: G, x: number, y: number, ox: number, oy: number, mat: number): void {
  const R = mulberry(((x * 100) | 0) + ((y * 37) | 0));
  // the wall line is 0.6 m behind the spawn; the hole bites 0.9 m into the roof edge, 1.8 m wide
  const wx = x - ox * 0.6;
  const wy = y - oy * 0.6;
  const tx = -oy;
  const ty = ox;
  g.beginPath();
  for (let i = 0; i <= 10; i++) {
    const t = i / 10 - 0.5;
    const depth = 0.9 * Math.cos(t * Math.PI) * (0.75 + R() * 0.4);
    const px = wx + tx * t * 1.8 - ox * depth;
    const py = wy + ty * t * 1.8 - oy * depth;
    if (i) g.lineTo(px, py);
    else g.moveTo(px, py);
  }
  g.closePath();
  g.fillStyle = "#070707";
  g.fill();
  g.strokeStyle = "rgba(190,180,165,0.3)";
  g.lineWidth = 0.035;
  g.stroke();
  const cols = mat === 1 ? ["#7b3f2c", "#8a4a33", "#6a3424", "#94553a"] : ["#8f8b82", "#7d7a72", "#a09b90", "#6c6962"];
  for (let i = 0; i < 70; i++) {
    const t = (R() - 0.5) * 2.2;
    const d = Math.pow(R(), 1.6) * 1.9;
    const px = wx + tx * t + ox * d;
    const py = wy + ty * t + oy * d;
    const s = 0.05 + R() * (d < 0.6 ? 0.18 : 0.09);
    g.fillStyle = "rgba(0,0,0,0.5)";
    g.fillRect(px + 0.03, py + 0.04, s, s * 0.7);
    g.fillStyle = cols[(R() * cols.length) | 0]!;
    g.save();
    g.translate(px, py);
    g.rotate(R() * TAU);
    g.fillRect(-s / 2, -s * 0.35, s, s * 0.7);
    g.fillStyle = "rgba(255,255,255,0.15)";
    g.fillRect(-s / 2, -s * 0.35, s, s * 0.12);
    g.restore();
  }
  // masonry dust, turned to grey mud by the rain, fanning out of the hole
  softBlob(g, wx + ox * 0.9, wy + oy * 0.9, 1.4, 1.0, "120,114,104", 0.22, Math.atan2(oy, ox));
}

/** Shop fronts (BD-A): the lit sign band along the roof's street edge, inside the footprint; broken at its stage. */
function shopFronts(g: G, stage: number): void {
  for (const f of shopfrontsOf(DOWNTOWN_MAP)) {
    const br = GLASS_BREAK[f.name];
    const broken = br && stage >= br.stage;
    const lit = stage < 5 && !S.powerOut; // review L5: dark in a power-out too
    const [col] = D.shopLight[f.name] ?? ["255,190,120", 0.5];
    const horiz = f.face === "n" || f.face === "s";
    const lineY = f.face === "n" ? f.minY : f.maxY; // the facade line
    const inward = f.face === "n" ? -1 : 1; // toward the building
    const a = f.minX + 0.2;
    const b = f.maxX - 0.2;
    if (!horiz) continue;
    const band = 0.42;
    const y0 = inward < 0 ? lineY - band : lineY;
    // the fascia (sign band): painted sheet metal, a lightbox strip at its street edge
    g.fillStyle = "#2a2724";
    g.fillRect(a, y0, b - a, band);
    g.fillStyle = "rgba(255,255,255,0.1)";
    g.fillRect(a, y0, b - a, 0.03);
    g.fillStyle = "rgba(0,0,0,0.5)";
    g.fillRect(a, y0 + band - 0.03, b - a, 0.03);
    const stripY = inward < 0 ? lineY - 0.12 : lineY + 0.02;
    for (let x = a + 0.1; x < b - 0.1; x += 0.05) {
      const dead = broken && Math.abs(x - br!.x) < 1.1;
      const k = dead ? 0 : lit ? (stage >= 4 ? 0.35 : stage >= 3 ? 0.75 : 1) : 0;
      g.fillStyle = k > 0 ? `rgba(${col},${0.55 * k})` : "rgba(30,30,32,0.9)";
      g.fillRect(x, stripY, 0.05, 0.1);
    }
    // mullions every 1.5 m (the glass wall's frames seen end-on along the facade line)
    g.fillStyle = "rgba(10,10,12,0.9)";
    for (let x = a; x <= b; x += 1.5) g.fillRect(x - 0.03, stripY - 0.02, 0.06, 0.14);
    if (broken) {
      // the broken bay: the lightbox torn, hanging, the glass outside on the sidewalk
      const bx = br!.x;
      g.fillStyle = "#0a0a0a";
      g.fillRect(bx - 1.1, stripY - 0.03, 2.2, 0.16);
      g.save();
      g.translate(bx + 0.3, lineY);
      g.rotate(0.35 * -inward);
      g.fillStyle = "#3a3632";
      g.fillRect(-0.5, -0.04, 1.0, 0.08);
      g.restore();
      const R = mulberry(((bx * 100) | 0) + stage);
      // the glass, mostly within 0.8 m of the facade, a few big shards against it, fewer further out
      for (let i = 0; i < 110; i++) {
        const t = (R() - 0.5) * 2.2;
        const d = Math.pow(R(), 2.2) * 1.3;
        glassBit(g, bx + t, lineY - inward * (0.04 + d), R);
      }
      for (let i = 0; i < 9; i++) bigShard(g, bx + (R() - 0.5) * 1.9, lineY - inward * (0.08 + R() * 0.35), R);
      // a dark wet frame of the empty window seen from above (the zombies' way out)
      softBlob(g, bx, lineY - inward * 0.25, 1.3, 0.35, "0,0,0", 0.3, 0);
    }
  }
}

/* ------------------------------------------------------------------------------------------------ decay props */
/** VG-A: the plants were always there (an old downtown); they read more at 4–5 on bare cracks. */
function vegK(stage: number, vg: "A"): number {
  return vg === "A" ? (VEG_A[stage - 1] ?? 0) : 0;
}
const VEG_A = [0.3, 0.3, 0.32, 0.45, 0.55] as const;
/** A weed tuft: dark, low-saturation blades from one root (≥ 1 px at game scale: ~0.2–0.45 m across). */
function weed(g: G, x: number, y: number, s: number, seed: number, wet: boolean): void {
  // a low rosette of leaves (dandelion / plantain in a crack), muted olive, lit on its upper-left leaves
  const R = mulberry(seed);
  softBlob(g, x + 0.03, y + 0.045, s * 0.55, s * 0.4, "0,0,0", 0.3, 0);
  const n = 5 + ((R() * 4) | 0);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + R() * 0.6;
    const l = s * (0.3 + R() * 0.25);
    const lx = x + Math.cos(a) * l * 0.55;
    const ly = y + Math.sin(a) * l * 0.55;
    const lit = Math.cos(a - Math.atan2(-0.83, -0.55)) * 0.5 + 0.5;
    const v = 38 + R() * 14 + lit * 18 + (wet ? 6 : 0);
    g.fillStyle = `rgba(${(v * 0.78) | 0},${v | 0},${(v * 0.5) | 0},0.85)`;
    g.beginPath();
    g.ellipse(lx, ly, l * 0.55, l * 0.22, a, 0, TAU);
    g.fill();
  }
  if (wet) softBlob(g, x - s * 0.08, y - s * 0.1, s * 0.18, s * 0.1, "170,200,160", 0.12, 0);
}
function mossPatch(g: G, x: number, y: number, rx: number, ry: number, seed: number, k: number): void {
  const R = mulberry(seed);
  for (let i = 0; i < 26 * k; i++) {
    const a = R() * TAU;
    const d = Math.sqrt(R());
    softBlob(g, x + Math.cos(a) * rx * d, y + Math.sin(a) * ry * d, 0.08 + R() * 0.14, 0.06 + R() * 0.1, `${40 + R() * 20},${62 + R() * 22},${30 + R() * 12}`, 0.45 * k, R() * 3);
  }
}
function vegetation(g: G, stage: number, o: TakeOpts): void {
  const k = vegK(stage, o.vg);
  if (k <= 0) return;
  const R = rng("dt_a_weeds_" + o.vg);
  const wet = stage >= 3;
  // in the open cracks (only where the crack is open, or old enough in VG-A: the lot and gutters)
  const pl = plan();
  for (const c of pl.cracks) {
    if (R() > k * (c.road ? 0.6 : 0.9)) continue;
    const i = (((R() * (c.pts.length / 2)) | 0) * 2) % c.pts.length;
    weed(g, c.pts[i]!, c.pts[i + 1]!, 0.14 + R() * 0.2 * k, (R() * 1e6) | 0, wet);
  }
  // along the curbs (gutter silt) and the building feet, alleys, the lot edges
  for (const e of curbEdges()) {
    const n = Math.round(((e.b - e.a) / 3) * k);
    for (let i = 0; i < n; i++) {
      const t = e.a + R() * (e.b - e.a);
      const off = e.side * (0.1 + R() * 0.15);
      if (e.o === "h") weed(g, t, e.c + off, 0.15 + R() * 0.2, (R() * 1e6) | 0, wet);
      else weed(g, e.c + off, t, 0.15 + R() * 0.2, (R() * 1e6) | 0, wet);
    }
  }
  for (const [ax, ay, aw, ah] of D.alleys) {
    const n = Math.round(14 * k);
    for (let i = 0; i < n; i++) weed(g, ax / P + (R() < 0.5 ? 0.15 : aw / P - 0.15) + (R() - 0.5) * 0.1, ay / P + R() * (ah / P), 0.18 + R() * 0.25, (R() * 1e6) | 0, wet);
  }
  for (let i = 0; i < 18 * k; i++) weed(g, 10.6 + R() * 9.2, 22.15 + R() * 0.3, 0.16 + R() * 0.2, (R() * 1e6) | 0, wet);
  // sidewalk joints
  for (const s of DOWNTOWN_MAP.stages[0] ?? []) {
    if (s.kind !== "sidewalk") continue;
    const n = Math.round(((s.maxX - s.minX) * (s.maxY - s.minY) * k) / 5);
    for (let i = 0; i < n; i++) weed(g, Math.round(s.minX + R() * (s.maxX - s.minX)), s.minY + R() * (s.maxY - s.minY), 0.1 + R() * 0.12, (R() * 1e6) | 0, wet);
  }
}

/** Panic (stage 2+): skid marks from each slewed car's curb spot to where it ended in the road. */
function panicSkids(g: G, stage: number): void {
  if (stage < 2) return;
  const now = S.cover;
  const before = S.map.cover; // where each car stood at stage 1 (the map's own cover)
  for (const c of now) {
    if (!c.name.endsWith("_in_road")) continue;
    const from = before.find((b) => b.name === c.name.replace("_in_road", ""));
    if (!from) continue;
    const fx = (from.minX + from.maxX) / 2;
    const fy = (from.minY + from.maxY) / 2;
    const tx = (c.minX + c.maxX) / 2;
    const ty = (c.minY + c.maxY) / 2;
    const dx = tx - fx;
    const dy = ty - fy;
    const L = Math.hypot(dx, dy) || 1;
    const nx = -dy / L;
    const ny = dx / L;
    for (const s of [-0.8, 0.8]) {
      for (const lead of [-1.2, 1.2]) {
        g.strokeStyle = "rgba(4,4,5,0.38)";
        g.lineWidth = 0.17;
        g.lineCap = "round";
        g.beginPath();
        const ax = fx + nx * s + (dx / L) * lead * 0.3;
        const ay = fy + ny * s + (dy / L) * lead * 0.3;
        const bx = tx + nx * s * 0.9;
        const by = ty + ny * s * 0.9;
        g.moveTo(ax, ay);
        g.bezierCurveTo(ax + dx * 0.5 + nx * 1.2, ay + dy * 0.5 + ny * 1.2, bx - dx * 0.2, by - dy * 0.2, bx, by);
        g.stroke();
      }
    }
  }
}

/** Litter where people ran (stage-2/3 debris spots, kept from the map): bags, papers, a shoe, police tape bits. */
function litter(g: G, x: number, y: number, w: number, h: number, seed: number, wet: boolean): void {
  const R = mulberry(seed);
  const cx = x + w / 2;
  const cy = y + h / 2;
  const n = 8 + ((w * h * 10) | 0);
  for (let i = 0; i < n; i++) {
    const px = cx + (R() - 0.5) * w * 1.6;
    const py = cy + (R() - 0.5) * h * 1.6;
    const k = R();
    g.save();
    g.translate(px, py);
    g.rotate(R() * TAU);
    if (k < 0.35) {
      // paper: flat, pale, darkened when wet
      g.fillStyle = "rgba(0,0,0,0.35)";
      g.fillRect(-0.09 + 0.02, -0.06 + 0.02, 0.18, 0.12);
      g.fillStyle = wet ? "rgba(140,138,128,0.8)" : "rgba(190,186,172,0.75)";
      g.fillRect(-0.09, -0.06, 0.18, 0.12);
    } else if (k < 0.6) {
      // a trash bag: dark glossy blob with a highlight on its upper left
      const r = 0.16 + R() * 0.12;
      g.fillStyle = "rgba(0,0,0,0.5)";
      g.beginPath();
      g.ellipse(0.04, 0.06, r, r * 0.8, 0, 0, TAU);
      g.fill();
      const gr = g.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.05, 0, 0, r);
      gr.addColorStop(0, "#4a4d52");
      gr.addColorStop(0.5, "#1c1d20");
      gr.addColorStop(1, "#0b0b0c");
      g.fillStyle = gr;
      g.beginPath();
      g.ellipse(0, 0, r, r * 0.8, 0, 0, TAU);
      g.fill();
    } else if (k < 0.75) {
      // a can / bottle
      g.fillStyle = "rgba(0,0,0,0.4)";
      g.fillRect(-0.06 + 0.02, -0.03 + 0.02, 0.12, 0.06);
      g.fillStyle = R() < 0.5 ? "#6a7c86" : "#8c5a2b";
      g.fillRect(-0.06, -0.03, 0.12, 0.06);
      g.fillStyle = "rgba(255,255,255,0.35)";
      g.fillRect(-0.06, -0.03, 0.12, 0.015);
    } else if (k < 0.85) {
      // a lost shoe
      g.fillStyle = "rgba(0,0,0,0.45)";
      g.beginPath();
      g.ellipse(0.02, 0.03, 0.14, 0.055, 0, 0, TAU);
      g.fill();
      g.fillStyle = "#2b2622";
      g.beginPath();
      g.ellipse(0, 0, 0.14, 0.055, 0, 0, TAU);
      g.fill();
      g.fillStyle = "#cfc8bc";
      g.fillRect(-0.14, -0.012, 0.28, 0.024);
    } else {
      // cardboard
      g.fillStyle = "rgba(0,0,0,0.4)";
      g.fillRect(-0.2 + 0.03, -0.14 + 0.03, 0.4, 0.28);
      g.fillStyle = wet ? "#5e4c38" : "#7a6346";
      g.fillRect(-0.2, -0.14, 0.4, 0.28);
      g.strokeStyle = "rgba(0,0,0,0.3)";
      g.lineWidth = 0.01;
      g.strokeRect(-0.2, -0.14, 0.4, 0.28);
    }
    g.restore();
  }
}

/** Ruins (stage 4+): masonry fallen flat on the ground (a spill prop): chunks of the run's material, its mud. */
function masonry(g: G, x: number, y: number, w: number, h: number, seed: number, mat: number, k: number): void {
  const R = mulberry(seed);
  const cols = mat === 1 ? ["#7b3f2c", "#8a4a33", "#6a3424", "#94553a"] : mat === 3 ? ["#2b2725", "#36302c", "#3e3631"] : ["#8f8b82", "#7d7a72", "#a09b90", "#6c6962"];
  softBlob(g, x + w / 2, y + h / 2, w * 0.8, h * 0.8, "118,112,102", 0.22 * k, 0);
  const n = Math.round(w * h * 60 * k);
  for (let i = 0; i < n; i++) {
    const px = x + w / 2 + (R() - 0.5) * w * (0.6 + R() * 0.8);
    const py = y + h / 2 + (R() - 0.5) * h * (0.6 + R() * 0.8);
    const s2 = 0.04 + Math.pow(R(), 2) * 0.16;
    g.save();
    g.translate(px, py);
    g.rotate(R() * TAU);
    g.fillStyle = "rgba(0,0,0,0.5)";
    g.fillRect(-s2 / 2 + 0.025, -s2 * 0.35 + 0.035, s2, s2 * 0.7);
    g.fillStyle = cols[(R() * cols.length) | 0]!;
    g.fillRect(-s2 / 2, -s2 * 0.35, s2, s2 * 0.7);
    g.fillStyle = "rgba(255,255,255,0.14)";
    g.fillRect(-s2 / 2, -s2 * 0.35, s2, s2 * 0.14);
    g.restore();
  }
}

/** Ruins (stage 4+): where masonry hit the street: star cracks from the impact, chips, mud fanning downhill (rain). */
function impact(g: G, x: number, y: number, rad: number, seed: number): void {
  const R = mulberry(seed);
  // masonry dust turned to mud by the rain, fanning downhill (toward the nearest gutter)
  softBlob(g, x, y, rad * 1.4, rad * 1.0, "118,112,102", 0.24, R() * 3);
  // the crushed zone where the blocks landed: a rough darker patch, broken into plates
  noisyBlob(g, x, y, rad * 0.55, rad * 0.42, seed, 0.35);
  g.fillStyle = "rgba(10,10,11,0.35)";
  g.fill();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + R() * 0.6;
    crack(g, crackPath(R, x + Math.cos(a) * rad * 0.45, y + Math.sin(a) * rad * 0.35, a + (R() - 0.5) * 0.6, rad * (0.35 + R() * 0.7), 0.08), 0.016, { open: 0.8, wet: true });
  }
  for (let i = 0; i < 46; i++) {
    const a = R() * TAU;
    const d = rad * (0.2 + Math.pow(R(), 0.8) * 1.3);
    const s2 = 0.02 + R() * (d < rad * 0.6 ? 0.07 : 0.035);
    const px = x + Math.cos(a) * d;
    const py = y + Math.sin(a) * d * 0.8;
    g.fillStyle = "rgba(0,0,0,0.5)";
    g.fillRect(px + 0.015, py + 0.018, s2, s2 * 0.8);
    const v = 70 + R() * 50;
    g.fillStyle = rgba(v, v - 3, v - 8, 0.95);
    g.fillRect(px, py, s2, s2 * 0.8);
    g.fillStyle = "rgba(255,255,255,0.12)";
    g.fillRect(px, py, s2, s2 * 0.2);
  }
}

/** Fire (stages 3–5): soot from each burnt car, washed toward the gutter by the rain from stage 4 (the fire is out). */
function sootRunoff(g: G, stage: number, burnt: readonly string[]): void {
  if (stage < 4) return;
  const cover = S.cover;
  for (const name of burnt) {
    const c = cover.find((x) => x.name === name);
    if (!c) continue;
    const cx = (c.minX + c.maxX) / 2;
    const cy = (c.minY + c.maxY) / 2;
    // runoff: toward the nearest road gutter (the crown), dark streaks a couple of metres long
    const toY = cy < 16 ? -1 : 1;
    for (let i = 0; i < 6; i++) softBlob(g, cx - 1.6 + i * 0.6, cy + toY * (1.4 + (i % 2) * 0.3), 0.4, 0.9, "6,5,4", 0.22, 0);
  }
}

/* ------------------------------------------------------------------------------------------------ lamps + canopy */
function lampHeads(g: G, stage: number, powerOut: boolean, fallenAt: [number, number] | null): void {
  D.lamps.forEach(([lx, ly], i) => {
    const x = lx / P;
    const y = ly / P;
    if (fallenAt && Math.hypot(fallenAt[0] - x, fallenAt[1] - y) < 0.9) return;
    const toRoad = ly > 300 && ly < 512 ? [0, 1] : ly > 512 && ly < 700 ? [0, -1] : lx < (MAP.widthM * P) / 2 ? [1, 0] : [-1, 0];
    const [tx, ty] = toRoad as [number, number];
    // pole foot on the sidewalk (0.5 m behind the head), arm, cobra head
    const px = x - tx * 0.55;
    const py = y - ty * 0.55;
    g.fillStyle = "rgba(0,0,0,0.5)";
    g.beginPath();
    g.arc(px + 0.05, py + 0.08, 0.13, 0, TAU);
    g.fill();
    g.fillStyle = "#3c3d3f";
    g.beginPath();
    g.arc(px, py, 0.12, 0, TAU);
    g.fill();
    g.strokeStyle = "#2a2b2d";
    g.lineWidth = 0.06;
    g.beginPath();
    g.moveTo(px, py);
    g.lineTo(x, y);
    g.stroke();
    g.save();
    g.translate(x, y);
    g.rotate(Math.atan2(ty, tx));
    g.fillStyle = "rgba(0,0,0,0.45)";
    g.beginPath();
    g.ellipse(0.08 + 0.05, 0.08, 0.3, 0.13, 0, 0, TAU);
    g.fill();
    g.fillStyle = "#4a4c4f";
    g.beginPath();
    g.ellipse(0.08, 0, 0.3, 0.13, 0, 0, TAU);
    g.fill();
    g.fillStyle = "rgba(255,255,255,0.18)";
    g.beginPath();
    g.ellipse(0.02, -0.04, 0.18, 0.05, 0, 0, TAU);
    g.fill();
    const flicker = i === D.flickerLamp;
    const on = !powerOut && !flicker;
    g.fillStyle = on ? "#f3dcae" : "#3a3833";
    g.beginPath();
    g.ellipse(0.14, 0, 0.16, 0.07, 0, 0, TAU);
    g.fill();
    g.restore();
  });
  void stage;
}
function canopy(g: G, stage: number, powerOut: boolean): void {
  const c = (DOWNTOWN_MAP.stages[0] ?? []).find((o) => o.kind === "canopy");
  if (!c) return;
  const b = boxOf(c);
  // an overhead steel canopy, walkable under: a see-through deck (the pumps show), its fascia, the lights under it
  g.fillStyle = "rgba(190,200,210,0.06)";
  g.fillRect(b.x, b.y, b.w, b.h);
  g.strokeStyle = "rgba(0,0,0,0.5)";
  g.lineWidth = 0.14;
  g.strokeRect(b.x + 0.2, b.y + 0.2, b.w, b.h);
  g.strokeStyle = "rgba(150,52,44,0.55)";
  g.lineWidth = 0.12;
  g.strokeRect(b.x + 0.06, b.y + 0.06, b.w - 0.12, b.h - 0.12);
  g.strokeStyle = "rgba(255,255,255,0.15)";
  g.lineWidth = 0.025;
  g.strokeRect(b.x + 0.01, b.y + 0.01, b.w - 0.02, b.h - 0.02);
  // girders
  g.strokeStyle = "rgba(200,205,210,0.09)";
  g.lineWidth = 0.08;
  for (let x = b.x + 1.5; x < b.x + b.w; x += 1.5) {
    g.beginPath();
    g.moveTo(x, b.y);
    g.lineTo(x, b.y + b.h);
    g.stroke();
  }
  for (const yy of [b.y + 0.6, b.y + b.h / 2, b.y + b.h - 0.6]) {
    for (let x = b.x + 0.7; x < b.x + b.w - 0.6; x += 1.9) {
      g.fillStyle = powerOut ? "rgba(60,62,66,0.5)" : "rgba(225,235,245,0.32)";
      g.fillRect(x, yy - 0.06, 0.9, 0.12);
    }
  }
  void stage;
}
function fallenLampProp(g: G, x: number, y: number, a: number, L: number): void {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.fillStyle = "rgba(0,0,0,0.5)";
  g.fillRect(0.06, -0.04, L, 0.16);
  g.fillStyle = "#3b3c3e";
  g.fillRect(0, -0.08, L, 0.14);
  g.fillStyle = "rgba(255,255,255,0.16)";
  g.fillRect(0, -0.08, L, 0.03);
  g.fillStyle = "#4a4c4f";
  g.beginPath();
  g.ellipse(L + 0.15, 0, 0.32, 0.14, 0, 0, TAU);
  g.fill();
  g.fillStyle = "#29282a";
  g.beginPath();
  g.ellipse(L + 0.2, 0.01, 0.17, 0.07, 0, 0, TAU);
  g.fill();
  // the broken base and its torn wires
  g.fillStyle = "#2a2b2c";
  g.beginPath();
  g.arc(0, 0, 0.16, 0, TAU);
  g.fill();
  g.strokeStyle = "rgba(160,120,60,0.8)";
  g.lineWidth = 0.015;
  g.beginPath();
  g.moveTo(-0.05, 0);
  g.quadraticCurveTo(-0.3, 0.2, -0.25, 0.35);
  g.stroke();
  g.restore();
  // the crushed paint and glass where its head hit the crosswalk
  const R = mulberry(4242);
  for (let i = 0; i < 70; i++) glassBit(g, x + Math.cos(a) * (L + 0.3) + (R() - 0.5) * 0.9, y + Math.sin(a) * (L + 0.3) + (R() - 0.5) * 0.6, R);
}

/* ------------------------------------------------------------------------------------------------ the bake */
/** The game's overlay with what the take redraws taken out (ground props, stage props, lamps, ruined roofs, breaches). */
const strippedCache = new WeakMap<CityScene, CityScene>();
function strippedScene(cs: CityScene): CityScene {
  const hit = strippedCache.get(cs);
  if (hit) return hit;
  const map = { ...cs.map, stages: cs.map.stages.map(() => []), spawnPoints: [] } as unknown as CityScene["map"];
  const dressing = { ...cs.dressing, lamps: [], ruinedRoofs: [], floodPuddles: [], flickerLamp: -1 } as Dressing;
  const out = { ...cs, map, dressing };
  strippedCache.set(cs, out);
  return out;
}

/** Review M2: drops the patterns and the last bake's state (its canvas, scene and tiles). */
export function resetTakeCache(): void {
  patCache.clear();
  patCtx = null;
  S = undefined as unknown as TakeState; // set again by the next bake's `setState`
}

/** Whether a scene is drawn by the take: Downtown, with the material tiles in. */
export function takeApplies(cs: CityScene): boolean {
  return cs.map.name === DOWNTOWN_MAP.name && !!cs.materials;
}

function setState(cs: CityScene, s: number): void {
  PX = 1 / (s * P);
  S = {
    stage: cs.stage,
    cover: cs.cover,
    walls: cs.walls,
    burnt: cs.burnt ? cs.burnt.map((f) => f.target) : [],
    ruinsLook: cs.ruinsLook ?? 0,
    collapseStyle: cs.collapseStyle ?? -1,
    powerOut: !!cs.powerOut,
    atlas: cs.atlas,
    tiles: cs.materials as MaterialTiles,
    map: cs.map,
  };
}

/**
 * The take's key of what `downtownBase` shows (the bake's base cache): stage, Ruins material, Collapse style, power, the
 * burnt cars, the walls and the cover (the Panic skids end at the slewed cars; the soot sits under the burnt ones).
 */
export function downtownBaseKey(cs: CityScene): string {
  const walls = cs.walls.map((w) => w.name).join("|");
  const cover = cs.cover.map((c) => `${c.name}@${c.minX},${c.minY}`).join("|");
  return `take:${cs.stage}:${cs.ruinsLook ?? 0}:${cs.collapseStyle ?? -1}:${cs.powerOut ? 1 : 0}:${(cs.burnt ?? []).map((f) => f.target).join(",")}#${walls}#${cover}`;
}

/**
 * The take's static part of a stage (`bakeTiles` base painter): ground, decay props on it, building shadows, roofs,
 * the parking wall and pumps, caved corners, shop fronts, breaches and rubble impacts, stage props, vegetation.
 * `g`'s transform maps map px to the bake; `s` = bake px per map px; `bd` (map px) is the tile's area.
 */
export function downtownBase(g: G, s: number, cs: CityScene, bd: Bounds): void {
  const it = downtownBaseSteps(g, s, cs, bd);
  while (!it.next().done);
}

/**
 * Review M3: `downtownBase` as resumable steps, so a stage change can bake the new base over several frames into a back
 * buffer (`CityView`, `slicedBake.ts`). The same drawing in the same order; a step is one element, one building, a few
 * cracks or a few props. The context stays as the drawing left it between steps (one save for the whole base, as the
 * page draws: canvas state carries from one element to the next), so nothing else may draw on it until the last step.
 */
export function* downtownBaseSteps(g: G, s: number, cs: CityScene, bd: Bounds): Generator<void, void, void> {
  resetTakeCache(); // review M2: fresh patterns from the (maybe recut) tiles
  const stage = cs.stage;
  const o = DEFAULT_OPTS;
  const r: Region = { x0: bd.x0 / P, y0: bd.y0 / P, w: (bd.x1 - bd.x0) / P, h: (bd.y1 - bd.y0) / P };
  /** Runs `fn` with this bake's state (another bake may have run between two steps). */
  const step = (fn: () => void): void => {
    setState(cs, s);
    fn();
  };
  setState(cs, s);
  g.save();
  g.scale(P, P);
  const ground = groundSteps(g, stage, r);
  while (!ground.next().done) {
    yield;
    setState(cs, s);
  }
  step(() =>
    el(g, "decay props", () => {
      panicSkids(g, stage);
      sootRunoff(g, stage, S.burnt);
    }),
  );
  yield;
  // buildings: shadows first (all), then roofs
  const buildings = cs.walls.filter((w) => HEIGHT[w.name] !== undefined && !NOT_BUILDINGS.includes(w.name));
  const pw = cs.walls.find((w) => w.name === "parking_wall");
  step(() => {
    for (const w of buildings) buildingShadow(g, boxOf(w), HEIGHT[w.name] ?? 8, 0.55);
    if (pw) buildingShadow(g, boxOf(pw), 1.1, 0.6);
  });
  yield;
  for (const w of buildings) {
    step(() => el(g, "roofs", () => building(g, boxOf(w), stage, o)));
    yield;
  }
  step(() => {
    if (pw) parkingWall(g, boxOf(pw), stage);
    pumps(g);
    el(g, "roofs", () => {
      if (stage >= 4) for (const rr of D.ruinedRoofs) if (rr.stage <= stage) cavedRoof(g, rr.poly, rr.seed, stage);
    });
  });
  yield;
  step(() => el(g, "shop fronts", () => shopFronts(g, stage)));
  yield;
  step(() =>
    el(g, "decay props", () => {
      if (stage < 4) return;
      for (const sp of MAP.spawnPoints) {
        if (sp.kind !== "breach" || sp.minStage > stage) continue;
        const out = sp.jitterAxis === "x" ? ([0, 1] as const) : ([-1, 0] as const);
        breach(g, sp.x, sp.y, out[0], out[1], S.ruinsLook);
      }
      // the rubble boxes (9.14 keeps their art) hit the street: impacts round each pile / the alley's street end
      for (const w of S.walls) if (w.name.startsWith("rubble_pile")) impact(g, (w.minX + w.maxX) / 2 + 0.6, (w.minY + w.maxY) / 2 + 0.8, 0.9, nameSeed(w.name));
      for (const w of S.walls) if (w.name.startsWith("rubble_alley") && w.maxY - w.minY > 5) impact(g, (w.minX + w.maxX) / 2, w.minY < 5 ? w.maxY + 0.6 : w.minY - 0.6, 1.1, nameSeed(w.name));
    }),
  );
  yield;
  for (const p of stageProps(stage)) {
    if (p.kind === "fallen_lamp") continue;
    step(() =>
      el(g, "decay props", () => {
        const w = p.maxX - p.minX;
        const hh = p.maxY - p.minY;
        if (stage >= 4 && p.kind === "spill") masonry(g, p.minX, p.minY, w, hh, nameSeed(p.name), S.ruinsLook, 1);
        else if (stage >= 4) {
          masonry(g, p.minX, p.minY, w, hh, nameSeed(p.name), S.ruinsLook, 0.5);
          litter(g, p.minX + w * 0.2, p.minY + hh * 0.2, w * 0.6, hh * 0.6, nameSeed(p.name) + 1, true);
        } else litter(g, p.minX, p.minY, w, hh, nameSeed(p.name), stage >= 3);
      }),
    );
    yield;
  }
  step(() =>
    el(g, "decay props", () => {
      if (stage >= 5 && S.collapseStyle === 3) for (const [x, y, rx, ry] of D.floodPuddles) flood(g, x, y, rx, ry);
    }),
  );
  yield;
  if (stage >= 5 && S.collapseStyle === 2) {
    const ash = ashFilmSteps(g, { x0: 0, y0: 0, w: MAP.widthM, h: MAP.heightM });
    while (!ash.next().done) {
      yield;
      setState(cs, s);
    }
  }
  step(() => el(g, "vegetation", () => vegetation(g, stage, o)));
  g.restore();
}

/**
 * The take's stage-changing part (`bakeTiles` overlay painter): the game's own overlay (the approved 9.14 props, their
 * shadows, rubble boxes, hazards, car soot) with what the take redraws taken out, then the canopy, the fallen lamp and
 * the lamp heads.
 */
export function downtownOverlay(g: G, s: number, cs: CityScene, bd: Bounds): void {
  setState(cs, s);
  const stage = cs.stage;
  drawOverlay(g, s, strippedScene(cs), bd);
  const fallen = stageProps(stage).find((p) => p.kind === "fallen_lamp");
  g.save();
  g.scale(P, P);
  el(g, "lamps", () => {
    canopy(g, stage, !!cs.powerOut);
    if (fallen) fallenLampProp(g, fallen.minX, (fallen.minY + fallen.maxY) / 2, 0.45, fallen.maxX - fallen.minX);
    lampHeads(g, stage, !!cs.powerOut, fallen ? [fallen.minX, (fallen.minY + fallen.maxY) / 2] : null);
  });
  g.restore();
}
/** Walls with a height that are not buildings (the take draws them apart). */
const NOT_BUILDINGS = ["gas_pump_a", "gas_pump_b", "city_bus", "bus_hull", "parking_wall"];

function stageProps(stage: number): readonly VisualProp[] {
  return stage >= 2 ? (MAP.stages[stage - 1] ?? []) : [];
}

function parkingWall(g: G, b: { x: number; y: number; w: number; h: number }, stage: number): void {
  // a low concrete-block wall: blocks 0.4 m long, a cap, lit top-left
  g.fillStyle = "#5c5b57";
  g.fillRect(b.x, b.y, b.w, b.h);
  g.fillStyle = "rgba(0,0,0,0.3)";
  for (let y = b.y + 0.4; y < b.y + b.h; y += 0.4) g.fillRect(b.x, y, b.w, 0.015);
  g.fillStyle = "rgba(255,255,255,0.2)";
  g.fillRect(b.x, b.y, 0.05, b.h);
  g.fillStyle = "rgba(0,0,0,0.45)";
  g.fillRect(b.x + b.w - 0.05, b.y, 0.05, b.h);
  if (stage >= 4) {
    g.fillStyle = "#151515";
    g.fillRect(b.x, b.y + 5.2, b.w, 0.35);
  }
}
function pumps(g: G): void {
  const at = S.atlas;
  const f = at.frames.get(PROP_PUMP);
  if (!f) return;
  for (const w of S.walls) {
    if (!w.name.startsWith("gas_pump")) continue;
    const b = boxOf(w);
    softBoxShadow(g, b.x + 0.1, b.y + 0.05, b.w - 0.2, b.h - 0.1, shadowLenPx(1.8) / P, 0.6);
    g.drawImage(at.canvas, f.x, f.y, f.w, f.h, b.x, b.y, b.w, b.h);
  }
}
function flood(g: G, x: number, y: number, rx: number, ry: number): void {
  const gr = g.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry));
  gr.addColorStop(0, "rgba(22,32,48,0.92)");
  gr.addColorStop(0.85, "rgba(22,32,48,0.85)");
  gr.addColorStop(1, "rgba(22,32,48,0)");
  g.save();
  g.translate(x, y);
  g.scale(1, ry / rx);
  g.translate(-x, -y);
  g.fillStyle = gr;
  g.beginPath();
  g.arc(x, y, rx, 0, TAU);
  g.fill();
  g.restore();
  softBlob(g, x + rx * 0.2, y, rx * 0.6, ry * 0.2, "170,190,215", 0.18, 0);
}
/** The CO3 ash film as steps (review M3: `BLOBS_PER_STEP` patches a step). */
function* ashFilmSteps(g: G, r: Region): Generator<void, void, void> {
  const R = rng("dt_a_ash");
  for (let i = 0; i < r.w * r.h * 0.6; i++) {
    softBlob(g, r.x0 + R() * r.w, r.y0 + R() * r.h, 0.3 + R() * 0.6, 0.2 + R() * 0.4, "120,112,104", 0.08, R() * 3);
    if (i % BLOBS_PER_STEP === BLOBS_PER_STEP - 1) yield;
  }
}
