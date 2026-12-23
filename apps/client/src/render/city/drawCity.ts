import { isRubble, shopfrontsOf, type CoverObject, type DistrictMap, type FireRecord, type MapBox } from "@topdown/shared";
import { alleyHeap, breachHole, brokenRoof, deadLampHead, fallenLamp, flatSpill, floodPuddle, looseDebris, rubblePile, soot } from "./ruinsArt";
import { SCORCH_FULL_FRAC } from "./fireRing";
import { releaseCanvas } from "./canvasTexture";
import type { AtlasCanvas } from "./spriteAtlas";
import { CAR_BURNT_FRAMES, CAR_FRAMES, PROP_BARRIER_CONCRETE, PROP_BLOCK, PROP_DUMPSTER, PROP_PUMP, PROP_SANDBAGS, VEHICLE_BUS } from "./spriteAtlas";
import { POLICE_DRUM, POLICE_DRUM_LAMP_DY_M, policeLineLayout, type PolicePiece } from "./streetPropsFrames";
import { HEIGHT_BY_KIND, MAP_PX_PER_M, barrierStyle, carStyle, nameHash, powerOff, type Dressing, type Front } from "./dressing";
import {
  GROUND,
  LAMP,
  LAMP_FLICKER_A,
  LAMP_GLOW,
  LAMP_GLOW_A,
  LAMP_GLOW_R_PX,
  LAMP_HALO_A,
  LAMP_HALO_R_PX,
  LAMP_R_PX,
  LAMP_TAIL,
  LAMP_TAIL_A,
  LIGHT_DIR,
  ROOFS,
  ROOF_DEFAULT,
  SPILL_GLOW_K,
  TOP_LIGHT,
  nightAt,
  shadowLenPx,
} from "./palette";
import { bevel, circle, drawBarrier, ell, outline, rrect, shade } from "./spriteArt";
import { blockNames, drawnWalls, hazardsAt, stageGroupAt } from "./stageFilter";

/**
 * Story 4.9: the static city (look B "Dead City"), ported from `downtown-look-study.html` to Canvas
 * 2D. Everything here runs only when the static layers are (re)drawn (load, stage change), never per
 * frame. Coordinates are map px (32 per metre, like the study and the Tiled file); the caller's
 * transform scales them to the bake resolution.
 */

type G = CanvasRenderingContext2D;

/** Everything one bake of the static layers depends on. */
export interface CityScene {
  readonly map: DistrictMap;
  readonly dressing: Dressing;
  readonly stage: number;
  /** The active cover (`world.obstacles.cover`: stage-filtered, mutated by Story 4.5). */
  readonly cover: readonly CoverObject[];
  /** The walls (`world.obstacles.walls`: map collision boxes not removed + `block` mutations, 4.5). */
  readonly walls: readonly MapBox[];
  /** The burning cars (`world.decay.fires`, 4.5: which car burns is picked per run). */
  readonly fires: readonly FireRecord[];
  readonly atlas: AtlasCanvas;
  /** Story 6.2: the Ruins material (`ruinsLookAt`: 0 RU1 concrete … 3 RU4 fire-gutted); default 0. */
  readonly ruinsLook?: number;
  /** Story 6.4: the Collapse weather style (`collapseStyleAt`: −1 none, 0 haze, 1 fog bank, 2 ash, 3 flood). */
  readonly collapseStyle?: number;
  /** Story 6.4 (F1): the power is out (`isPowerOut`): no lamps, shop glow, neon, canopy light, headlights. */
  readonly powerOut?: boolean;
  /** `?fx=low`: CO4 puddles without reflections. */
  readonly lowFx?: boolean;
  /**
   * Story 9.17 (FI-R, review H1): true when the run draws the `fire` atlas look (`FireView.atlas`): the soot under a
   * burning car is car-shaped (`carSoot`), not the round scorch, so no dark disc draws the damage circle.
   */
  readonly carSoot?: boolean;
  /**
   * Story 9.2 (Q1): every car that has burned this run (burning now or burnt out: `burntCars`), so a car stays burnt at
   * stages 4–5 after its fire is out, and the running car's headlights go out once it burned (Q2).
   */
  readonly burnt?: readonly FireRecord[];
  /**
   * Story 9.2 (PL-A): the material tiles of the approved Downtown look (the pre-rendered atlas). Set: the bake draws
   * Downtown with `downtownTake.ts`; unset (the image not in yet, another map): today's drawing (B1).
   */
  readonly materials?: { tile(key: string): { readonly canvas: HTMLCanvasElement; readonly m: number } | null } | null;
}

/** Story 6.4: the dressing whose lights the bake draws (power out: `powerOff`, floodlights and fires are not dressing). */
const litDressing = (cs: CityScene): Dressing => (cs.powerOut ? powerOff(cs.dressing) : cs.dressing);

interface Box {
  readonly name: string;
  readonly kind: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

const P = MAP_PX_PER_M;
const toBox = (b: MapBox, kind: string): Box => ({ name: b.name, kind, x: b.minX * P, y: b.minY * P, w: (b.maxX - b.minX) * P, h: (b.maxY - b.minY) * P });

/** Deterministic random stream (mulberry32): the same city on every bake and every phone. */
export function mulberry(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Review L: one random stream per thing (keyed by its name or a fixed label), so adding or moving
 * one object (stage debris, a mutated car) never changes how another looks (rooftop units stay put).
 */
export function rng(key: string): () => number {
  return mulberry(nameHash(key));
}

/** A rectangle in map px (a bake tile, grown by `CULL_MARGIN_PX`). */
export interface Bounds {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}
/** Shadows (≤ 60 px), soft blur and the skid marks reach this far outside an object. */
export const CULL_MARGIN_PX = 96;
const meets = (b: Bounds, x: number, y: number, w: number, h: number): boolean => x < b.x1 && x + w > b.x0 && y < b.y1 && y + h > b.y0;
const boxIn = (b: Bounds, o: Box): boolean => meets(b, o.x - CULL_MARGIN_PX, o.y - CULL_MARGIN_PX, o.w + 2 * CULL_MARGIN_PX, o.h + 2 * CULL_MARGIN_PX);
const pointIn = (b: Bounds, x: number, y: number, r: number): boolean => meets(b, x - r, y - r, 2 * r, 2 * r);

// ---------------------------------------------------------------------------
// Shadows (soft: the shape is drawn far off-canvas and its blurred shadow offset back)
// ---------------------------------------------------------------------------
const OFF = 20000;
function softShadow(g: G, s: number, blur: number, color: string, drawFn: () => void): void {
  g.save();
  g.shadowColor = color;
  g.shadowBlur = blur * s;
  g.shadowOffsetX = OFF * s;
  g.shadowOffsetY = 0;
  g.translate(-OFF, 0);
  g.fillStyle = "#000";
  drawFn();
  g.restore();
}
function boxShadowPath(g: G, x: number, y: number, w: number, h: number, len: number): void {
  const dx = LIGHT_DIR.x * len;
  const dy = LIGHT_DIR.y * len;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x + w, y);
  g.lineTo(x + w + dx, y + dy);
  g.lineTo(x + w + dx, y + h + dy);
  g.lineTo(x + dx, y + h + dy);
  g.lineTo(x, y + h);
  g.closePath();
}
/** `contact`: a tight dark band at the footprint (tall things); low cover (barrier, sandbags) skips it, so its shadow stays short and soft. */
function castBoxShadow(g: G, s: number, b: Box, len: number, alpha: number, contact = true): void {
  softShadow(g, s, Math.max(1.5, len * 0.22), `rgba(0,0,0,${alpha})`, () => {
    boxShadowPath(g, b.x, b.y, b.w, b.h, len);
    g.fill();
  });
  if (contact) softShadow(g, s, 2.5, "rgba(0,0,0,0.6)", () => g.fillRect(b.x - 1, b.y - 1, b.w + 2, b.h + 2));
}
function carShadow(g: G, s: number, b: Box, len: number): void {
  softShadow(g, s, len * 0.3, "rgba(0,0,0,0.62)", () => {
    g.beginPath();
    for (let k = 0; k <= 6; k++) {
      const t = (k / 6) * len;
      rrect(g, b.x + 2 + LIGHT_DIR.x * t, b.y + 2 + LIGHT_DIR.y * t, b.w - 4, b.h - 4, 4);
      g.fill();
    }
  });
  softShadow(g, s, 2.5, "rgba(0,0,0,0.6)", () => {
    rrect(g, b.x, b.y, b.w, b.h, 4);
    g.fill();
  });
}

/**
 * Story 9.14: the pre-rendered props cast their own silhouette (not a box): the same soft smear along the light as
 * `carShadow`, from the picture's alpha, and a lighter contact shadow (the picture already darkens its own edge).
 */
function frameShadow(g: G, s: number, atlas: AtlasCanvas, name: string, b: Box, front: Front, len: number, alpha = 0.62): void {
  if (typeof document === "undefined") return paintFrameShadow(g, s, atlas, name, b, front, len, alpha); // tests (fake context)
  // Perf: one blurred stamp per picture, facing, size and bake density, kept between bakes (a stage change only
  // copies it); `resetPatternTiles` drops them with the other cached tiles after a lost context, and a new bake density
  // drops them all (review L1: a stamp is only reused at its own density).
  if (s !== stampScale) {
    releaseShadowStamps();
    stampScale = s;
  }
  const key = `${name}|${front}|${b.w}|${b.h}|${len}|${alpha}`;
  let st = shadowStamps.get(key);
  if (st && !stampIntact(st)) {
    // review L6: the browser emptied this canvas (Android drops 2D canvases in the background): paint it again
    releaseCanvas(st.c);
    shadowStamps.delete(key);
    st = undefined;
  }
  if (!st) {
    const pad = Math.ceil(len + 3 * Math.max(1.5, len * 0.3) + 4);
    const c = document.createElement("canvas");
    c.width = Math.ceil((b.w + 2 * pad) * s);
    c.height = Math.ceil((b.h + 2 * pad) * s);
    const sg = c.getContext("2d") as G;
    sg.setTransform(s, 0, 0, s, 0, 0);
    paintFrameShadow(sg, s, atlas, name, { ...b, x: pad, y: pad }, front, len, alpha);
    st = { c, pad, probe: darkPixel(sg, c.width, c.height) };
    shadowStamps.set(key, st);
  }
  g.drawImage(st.c, b.x - st.pad, b.y - st.pad, st.c.width / s, st.c.height / s);
}
interface ShadowStamp {
  readonly c: HTMLCanvasElement;
  readonly pad: number;
  /** A pixel that is dark in the stamp, read to see it's still there (null: none found, never checked). */
  readonly probe: readonly [number, number] | null;
}
/** The first dark pixel of a 3 × 3 grid round the stamp's middle (under the picture's contact shadow). */
function darkPixel(g: G, w: number, h: number): [number, number] | null {
  try {
    for (const fy of [0.5, 0.4, 0.6]) {
      for (const fx of [0.5, 0.4, 0.6]) {
        const x = Math.floor(w * fx);
        const y = Math.floor(h * fy);
        if ((g.getImageData(x, y, 1, 1).data[3] ?? 0) > 0) return [x, y];
      }
    }
  } catch {
    return null;
  }
  return null;
}
const shadowStamps = new Map<string, ShadowStamp>();
let stampScale = 0;
function stampIntact(st: ShadowStamp): boolean {
  if (st.c.width === 0) return false;
  if (!st.probe) return true;
  try {
    return ((st.c.getContext("2d") as G).getImageData(st.probe[0], st.probe[1], 1, 1).data[3] ?? 0) > 0;
  } catch {
    return false;
  }
}
/** Story 9.14: frees the shadow stamps (a lost context, a new bake density, the city view going away). */
export function releaseShadowStamps(): void {
  for (const st of shadowStamps.values()) releaseCanvas(st.c);
  shadowStamps.clear();
}
function paintFrameShadow(g: G, s: number, atlas: AtlasCanvas, name: string, b: Box, front: Front, len: number, alpha: number): void {
  softShadow(g, s, Math.max(1.5, len * 0.3), `rgba(0,0,0,${alpha})`, () => {
    for (let k = 1; k <= FRAME_SHADOW_STEPS; k++) {
      const t = (k / FRAME_SHADOW_STEPS) * len;
      drawFrame(g, atlas, name, { ...b, x: b.x + LIGHT_DIR.x * t, y: b.y + LIGHT_DIR.y * t }, front);
    }
  });
  softShadow(g, s, 2, "rgba(0,0,0,0.45)", () => drawFrame(g, atlas, name, b, front));
}
/** Copies of the picture in its cast shadow (`carShadow` smears 7 boxes). */
const FRAME_SHADOW_STEPS = 4;

/** Story 9.14: the downtown atlas is the pre-rendered photoreal set (it has the standing police pictures). */
export const isPhotoAtlas = (atlas: AtlasCanvas): boolean => atlas.frames.has(POLICE_DRUM);
/** Story 9.14 (AC 4): a sawhorse police line stands (a sprite view draws it) instead of lying in the ground bake. */
export const standsUp = (cs: CityScene, b: { readonly name: string; readonly kind: string }): boolean => b.kind === "barrier" && barrierStyle(b.name) === "sawhorse" && isPhotoAtlas(cs.atlas);

function heightOf(d: Dressing, b: Box): number {
  return d.heightByName[b.name] ?? HEIGHT_BY_KIND[b.kind] ?? HEIGHT_BY_KIND.solid ?? 2;
}

// ---------------------------------------------------------------------------
// Noise patterns (grain without tens of thousands of fillRects)
// ---------------------------------------------------------------------------
function noiseTile(seed: number, size: number, count: number, light: string, dark: string, lightShare: number, fleck: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const g = c.getContext("2d") as G;
  const R = mulberry(seed);
  for (let i = 0; i < count; i++) {
    g.fillStyle = R() < lightShare ? light : dark;
    g.fillRect(R() * size, R() * size, fleck, fleck);
  }
  return c;
}
function wetTile(seed: number, size: number, count: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const g = c.getContext("2d") as G;
  const R = mulberry(seed);
  for (let i = 0; i < count; i++) {
    g.fillStyle = `rgba(150,175,205,${0.03 + R() * 0.05})`;
    g.fillRect(R() * size, R() * size, 1 + R() * 2.5, 1);
  }
  return c;
}

interface Patterns {
  readonly grain: CanvasPattern;
  readonly fine: CanvasPattern;
  readonly wet: CanvasPattern;
}
let patternTiles: { grain: HTMLCanvasElement; fine: HTMLCanvasElement; wet: HTMLCanvasElement } | null = null;
/** Story 4.13: drops the cached noise tiles (the browser may have emptied them with a lost graphics context). */
export function resetPatternTiles(): void {
  patternTiles = null;
  releaseShadowStamps(); // Story 9.14
}
function patterns(g: G): Patterns {
  patternTiles ??= {
    grain: noiseTile(7, 128, 300, "rgba(255,255,255,0.03)", "rgba(0,0,0,0.16)", 0.5, 1.3),
    fine: noiseTile(9, 128, 700, "rgba(255,255,255,0.03)", "rgba(0,0,0,0.12)", 0.5, 1.2),
    wet: wetTile(11, 256, 250),
  };
  return {
    grain: g.createPattern(patternTiles.grain, "repeat") as CanvasPattern,
    fine: g.createPattern(patternTiles.fine, "repeat") as CanvasPattern,
    wet: g.createPattern(patternTiles.wet, "repeat") as CanvasPattern,
  };
}

function subtract(iv: [number, number][], a: number, b: number): [number, number][] {
  const out: [number, number][] = [];
  for (const [p, q] of iv) {
    if (b <= p || a >= q) {
      out.push([p, q]);
      continue;
    }
    if (a > p) out.push([p, a]);
    if (b < q) out.push([b, q]);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Classification of the static boxes
// ---------------------------------------------------------------------------
interface Classified {
  readonly buildings: Box[];
  readonly pumps: Box[];
  readonly walls: Box[];
  readonly cover: Box[];
  /** Ground props of stage 1 (sidewalks, lot, crosswalks, lanes, canopy): the base layer. */
  readonly ground: Box[];
  /** The visible stage group (swap model: `stageN_*` for N ≥ 2). */
  readonly stageProps: Box[];
  /** `block` mutations in force (dumpster, rubble): low props. */
  readonly blocks: Box[];
}
function classify(cs: CityScene): Classified {
  const d = cs.dressing;
  const buildings: Box[] = [];
  const pumps: Box[] = [];
  const walls: Box[] = [];
  const blocks: Box[] = [];
  const blockSet = blockNames(cs.map);
  for (const s of drawnWalls(cs.walls, cs.cover)) {
    if (blockSet.has(s.name)) blocks.push(toBox(s, "block"));
    else if (d.pumps.includes(s.name)) pumps.push(toBox(s, "pump"));
    else if (d.walls.includes(s.name)) walls.push(toBox(s, "wall"));
    else buildings.push(toBox(s, "building"));
  }
  const cover = cs.cover.map((c) => toBox(c, c.kind));
  const ground = (cs.map.stages[0] ?? []).map((p) => toBox(p, p.kind));
  const stageProps = stageGroupAt(cs.map, cs.stage).map((p) => toBox(p, p.kind));
  return { buildings, pumps, walls, cover, ground, stageProps, blocks };
}

// ---------------------------------------------------------------------------
// Ground
// ---------------------------------------------------------------------------
function drawGround(g: G, cs: CityScene, k: Classified, pat: Patterns, bd: Bounds): void {
  const W = cs.map.widthM * P;
  const H = cs.map.heightM * P;
  let R = rng("ground_patches");
  const ofKind = (kind: string): Box[] => k.ground.filter((o) => o.kind === kind && boxIn(bd, o));
  const bx = Math.max(0, bd.x0);
  const by = Math.max(0, bd.y0);
  const bw = Math.min(W, bd.x1) - bx;
  const bh = Math.min(H, bd.y1) - by;
  g.fillStyle = GROUND.asphalt;
  g.fillRect(bx, by, bw, bh);
  g.fillStyle = GROUND.alley;
  for (const [x, y, w, h] of cs.dressing.alleys) g.fillRect(x, y, w, h);
  g.fillStyle = pat.grain;
  g.fillRect(bx, by, bw, bh);
  for (let i = 0; i < 22; i++) {
    g.fillStyle = R() > 0.5 ? "rgba(255,255,255,0.012)" : "rgba(0,0,0,0.06)";
    g.fillRect(R() * W, R() * H, 30 + R() * 90, 20 + R() * 50);
  }
  for (const f of ofKind("forecourt")) {
    R = rng(f.name);
    g.fillStyle = GROUND.forecourt;
    g.fillRect(f.x, f.y, f.w, f.h);
    g.fillStyle = pat.fine;
    g.fillRect(f.x, f.y, f.w, f.h);
    g.strokeStyle = "rgba(0,0,0,0.35)";
    g.lineWidth = 1;
    g.beginPath();
    for (let x = f.x; x <= f.x + f.w; x += 96) {
      g.moveTo(x, f.y);
      g.lineTo(x, f.y + f.h);
    }
    for (let y = f.y; y <= f.y + f.h; y += 96) {
      g.moveTo(f.x, y);
      g.lineTo(f.x + f.w, y);
    }
    g.stroke();
    for (let i = 0; i < 14; i++) {
      g.fillStyle = "rgba(0,0,0,0.22)";
      ell(g, f.x + R() * f.w, f.y + R() * f.h, 6 + R() * 16, 4 + R() * 10, R() * 3);
      g.fill();
    }
    g.strokeStyle = "rgba(255,255,255,0.07)";
    g.lineWidth = 2;
    g.strokeRect(f.x + 1, f.y + 1, f.w - 2, f.h - 2);
  }
  for (const l of ofKind("lot")) {
    g.fillStyle = GROUND.lot;
    g.fillRect(l.x, l.y, l.w, l.h);
    g.fillStyle = pat.grain;
    g.fillRect(l.x, l.y, l.w, l.h);
    // bay lines every 3 m across the lot, the bays' back line near its far edge
    g.fillStyle = GROUND.lotLine;
    const top = l.y + 96;
    const bottom = l.y + l.h - 32;
    for (let x = l.x + 16; x <= l.x + l.w; x += 96) g.fillRect(x - 1.5, top, 3, bottom - top);
    g.fillRect(l.x + 16, bottom - 2, l.w - 16, 3);
  }
  const sw = k.ground.filter((o) => o.kind === "sidewalk");
  for (const s of sw) {
    if (!boxIn(bd, s)) continue;
    R = rng(s.name);
    g.fillStyle = GROUND.sidewalk;
    g.fillRect(s.x, s.y, s.w, s.h);
    g.fillStyle = pat.fine;
    g.fillRect(s.x, s.y, s.w, s.h);
    g.strokeStyle = GROUND.joint;
    g.lineWidth = 1;
    g.beginPath();
    for (let x = s.x; x <= s.x + s.w; x += 32) {
      g.moveTo(x, s.y);
      g.lineTo(x, s.y + s.h);
    }
    for (let y = s.y; y <= s.y + s.h; y += 32) {
      g.moveTo(s.x, y);
      g.lineTo(s.x + s.w, y);
    }
    g.stroke();
    for (let i = 0; i < (s.w * s.h) / 4000; i++) {
      g.fillStyle = "rgba(0,0,0,0.1)";
      g.fillRect(s.x + Math.floor((R() * s.w) / 32) * 32, s.y + Math.floor((R() * s.h) / 32) * 32, 32, 32);
    }
  }
  // curbs: sidewalk edges facing the road or the lot (not those against buildings, other sidewalks or the map edge)
  const blockers = sw.concat(k.buildings);
  for (const s of sw) {
    if (!boxIn(bd, s)) continue;
    const edges = [
      { o: "h", c: s.y, a: s.x, b: s.x + s.w, side: -1 },
      { o: "h", c: s.y + s.h, a: s.x, b: s.x + s.w, side: 1 },
      { o: "v", c: s.x, a: s.y, b: s.y + s.h, side: -1 },
      { o: "v", c: s.x + s.w, a: s.y, b: s.y + s.h, side: 1 },
    ] as const;
    for (const e of edges) {
      if (e.c <= 0 || e.c >= (e.o === "h" ? H : W)) continue;
      let iv: [number, number][] = [[e.a, e.b]];
      for (const q of blockers) {
        if (q === s) continue;
        const [qa, qb, c1, c2] = e.o === "h" ? [q.x, q.x + q.w, q.y, q.y + q.h] : [q.y, q.y + q.h, q.x, q.x + q.w];
        const probe = e.c + e.side;
        if (probe > c1 && probe < c2) iv = subtract(iv, qa, qb);
      }
      for (const [a, b] of iv) {
        if (b - a < 2) continue;
        const out = e.side < 0 ? e.c - 4 : e.c;
        const top = e.side < 0 ? e.c : e.c - 4;
        const hi = e.side < 0 ? e.c : e.c - 1;
        if (e.o === "h") {
          g.fillStyle = "rgba(0,0,0,0.5)";
          g.fillRect(a, out, b - a, 4);
          g.fillStyle = GROUND.curb;
          g.fillRect(a, top, b - a, 4);
          g.fillStyle = "rgba(255,255,255,0.12)";
          g.fillRect(a, hi, b - a, 1);
        } else {
          g.fillStyle = "rgba(0,0,0,0.5)";
          g.fillRect(out, a, 4, b - a);
          g.fillStyle = GROUND.curb;
          g.fillRect(top, a, 4, b - a);
          g.fillStyle = "rgba(255,255,255,0.12)";
          g.fillRect(hi, a, 1, b - a);
        }
      }
    }
  }
  g.fillStyle = GROUND.lane;
  for (const l of ofKind("lane")) {
    if (l.w > l.h) for (let x = l.x; x < l.x + l.w; x += 112) g.fillRect(x, l.y, Math.min(64, l.x + l.w - x), l.h);
    else for (let y = l.y; y < l.y + l.h; y += 112) g.fillRect(l.x, y, l.w, Math.min(64, l.y + l.h - y));
  }
  for (const z of ofKind("crosswalk")) {
    const horiz = z.w > z.h;
    g.fillStyle = GROUND.zebra;
    for (let i = 0; ; i++) {
      const p = 8 + i * 24;
      if (p + 12 > (horiz ? z.w : z.h)) break;
      if (horiz) g.fillRect(z.x + p, z.y + 4, 12, z.h - 8);
      else g.fillRect(z.x + 4, z.y + p, z.w - 8, 12);
    }
    g.fillStyle = "rgba(28,29,32,0.55)";
    R = rng(z.name);
    for (let i = 0; i < (z.w * z.h) / 90; i++) g.fillRect(z.x + R() * z.w, z.y + R() * z.h, 1.5, 1.5);
  }
  g.strokeStyle = "rgba(0,0,0,0.45)";
  g.lineWidth = 1;
  R = rng("ground_cracks");
  for (let i = 0; i < 70; i++) {
    let x = R() * W;
    let y = R() * H;
    const seen = pointIn(bd, x, y, 110);
    if (seen) {
      g.beginPath();
      g.moveTo(x, y);
    }
    for (let q = 0; q < 6; q++) {
      x += (R() - 0.5) * 34;
      y += (R() - 0.5) * 34;
      if (seen) g.lineTo(x, y);
    }
    if (seen) g.stroke();
  }
  for (const [x, y] of cs.dressing.manholes) {
    g.fillStyle = "#18191b";
    circle(g, x, y, 11);
    g.fill();
    g.strokeStyle = "rgba(255,255,255,0.08)";
    g.lineWidth = 1.2;
    g.stroke();
    g.strokeStyle = "rgba(0,0,0,0.5)";
    g.beginPath();
    for (let q = -6; q <= 6; q += 4) {
      g.moveTo(x - 8, y + q);
      g.lineTo(x + 8, y + q);
    }
    g.stroke();
  }
  g.fillStyle = "#0e0e10";
  for (const [x, y, v] of cs.dressing.drains) {
    if (v) g.fillRect(x - 3, y - 12, 6, 24);
    else g.fillRect(x - 12, y - 3, 24, 6);
  }
  // the bus slid in from the east: skid marks and broken glass at its front
  const bus = k.cover.find((c) => c.kind === "bus");
  if (bus) {
    g.strokeStyle = "rgba(0,0,0,0.38)";
    g.lineWidth = 5;
    for (const yy of cs.dressing.busSkidY) {
      g.beginPath();
      g.moveTo(bus.x + bus.w + 10, yy + 4);
      g.bezierCurveTo(bus.x + bus.w + 100, yy + 10, bus.x + bus.w + 170, yy + 30, bus.x + bus.w + 250, yy + 46);
      g.stroke();
    }
    const gl = cs.dressing.busGlass;
    R = rng("bus_glass");
    if (gl) {
      for (let i = 0; i < 90; i++) {
        g.fillStyle = R() > 0.5 ? "rgba(170,190,205,0.35)" : "rgba(120,140,160,0.25)";
        g.fillRect(gl[0] + R() * gl[2], gl[1] + R() * gl[3], 1.6, 1.6);
      }
    }
  }
  R = rng("ground_litter");
  for (let i = 0; i < 160; i++) {
    g.fillStyle = R() > 0.6 ? "rgba(0,0,0,0.35)" : "rgba(190,185,170,0.14)";
    g.fillRect(R() * W, R() * H, 3 + R() * 4, 2 + R() * 2);
  }
}

function wetGround(g: G, cs: CityScene, pat: Patterns, bd: Bounds): void {
  const W = cs.map.widthM * P;
  const H = cs.map.heightM * P;
  const R = rng("wet_puddles");
  const bx = Math.max(0, bd.x0);
  const by = Math.max(0, bd.y0);
  g.fillStyle = "rgba(40,60,90,0.10)";
  g.fillRect(bx, by, Math.min(W, bd.x1) - bx, Math.min(H, bd.y1) - by);
  g.fillStyle = pat.wet;
  g.fillRect(bx, by, Math.min(W, bd.x1) - bx, Math.min(H, bd.y1) - by);
  const n = Math.round((W * H) / 34000);
  for (let i = 0; i < n; i++) {
    const x = R() * W;
    const y = R() * H;
    const rx = 18 + R() * 46;
    const ry = 7 + R() * 16;
    const a = R() * 0.6 - 0.3;
    if (!pointIn(bd, x, y, rx)) continue;
    const gr = g.createRadialGradient(x, y, 0, x, y, rx);
    gr.addColorStop(0, "rgba(70,92,120,0.42)");
    gr.addColorStop(0.8, "rgba(60,80,105,0.28)");
    gr.addColorStop(1, "rgba(60,80,105,0)");
    g.fillStyle = gr;
    ell(g, x, y, rx, ry, a);
    g.fill();
    g.fillStyle = "rgba(190,210,230,0.10)";
    ell(g, x - rx * 0.2, y - ry * 0.25, rx * 0.4, ry * 0.18, a);
    g.fill();
  }
}

// ---------------------------------------------------------------------------
// Obstacles
// ---------------------------------------------------------------------------
function roofBox(g: G, s: number, x: number, y: number, w: number, h: number, col: string, hgt: number): void {
  softShadow(g, s, 2, "rgba(0,0,0,0.55)", () => {
    boxShadowPath(g, x, y, w, h, hgt);
    g.fill();
  });
  g.fillStyle = col;
  g.fillRect(x, y, w, h);
  bevel(g, x, y, w, h, 1.5, "rgba(255,255,255,0.22)", "rgba(0,0,0,0.4)");
  outline(g, x, y, w, h, 1);
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
function placeAll(R: () => number, ix: number, iy: number, iw: number, ih: number, n: number, minW: number, maxW: number, avoid: Rect[]): Rect[] {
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

function building(g: G, s: number, o: Box, d: Dressing): void {
  const R = rng(o.name);
  const { x, y, w, h } = o;
  const col = ROOFS[d.roofLike?.[o.name] ?? o.name] ?? ROOF_DEFAULT;
  const pad = Math.min(6, w / 6, h / 6);
  g.fillStyle = shade(col, 0.16);
  g.fillRect(x, y, w, h);
  const ix = x + pad;
  const iy = y + pad;
  const iw = w - 2 * pad;
  const ih = h - 2 * pad;
  g.fillStyle = col;
  g.fillRect(ix, iy, iw, ih);
  const feature = d.roofFeature[o.name];
  if (feature === "metal") {
    for (let xx = ix; xx < ix + iw; xx += 8) {
      g.fillStyle = "rgba(255,255,255,0.06)";
      g.fillRect(xx, iy, 3, ih);
      g.fillStyle = "rgba(0,0,0,0.16)";
      g.fillRect(xx + 4, iy, 2, ih);
    }
    for (let q = 0; q < Math.floor((iw - 20) / 48); q++) {
      g.fillStyle = "rgba(140,160,175,0.22)";
      g.fillRect(ix + 20 + q * 48, iy + 30, 24, Math.max(0, ih - 60));
    }
  } else {
    for (let i = 0; i < (iw * ih) / 40; i++) {
      g.fillStyle = R() > 0.5 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.14)";
      g.fillRect(ix + R() * iw, iy + R() * ih, 1.3, 1.3);
    }
    for (let i = 0; i < 5; i++) {
      g.fillStyle = "rgba(0,0,0,0.08)";
      ell(g, ix + R() * iw, iy + R() * ih, 15 + R() * 30, 10 + R() * 18, R() * 3);
      g.fill();
    }
  }
  // parapet shadow on the roof (inner top and left) and its lit inner edge
  g.fillStyle = "rgba(0,0,0,0.32)";
  g.fillRect(ix, iy, iw, 5);
  g.fillRect(ix, iy, 4, ih);
  g.fillStyle = "rgba(255,255,255,0.08)";
  g.fillRect(ix, iy + ih - 2, iw, 2);
  g.fillRect(ix + iw - 2, iy, 2, ih);
  const m = 16;
  const units: Rect[] = [];
  if (feature === "tank") {
    const tx = ix + iw * 0.7;
    const ty = iy + ih * 0.25;
    softShadow(g, s, 3, "rgba(0,0,0,0.55)", () => {
      g.beginPath();
      for (let q = 0; q <= 10; q++) g.arc(tx + LIGHT_DIR.x * q * 1.6, ty + LIGHT_DIR.y * q * 1.6, 18, 0, Math.PI * 2);
      g.fill();
    });
    g.fillStyle = "#7a6f66";
    circle(g, tx, ty, 18);
    g.fill();
    g.strokeStyle = "#08080a";
    g.lineWidth = 1.2;
    g.stroke();
    g.strokeStyle = "rgba(0,0,0,0.3)";
    circle(g, tx, ty, 12);
    g.stroke();
    units.push({ x: tx - 26, y: ty - 26, w: 52, h: 52 });
    roofBox(g, s, ix + 18, iy + ih - 70, 46, 40, shade(col, 0.1), 14);
    units.push({ x: ix + 18, y: iy + ih - 70, w: 46, h: 40 });
  }
  if (feature === "skylights") {
    roofBox(g, s, ix + 30, iy + 40, 70, 56, shade(col, 0.12), 18);
    units.push({ x: ix + 30, y: iy + 40, w: 70, h: 56 });
    for (let q = 0; q < 3; q++) {
      g.fillStyle = "rgba(120,150,175,0.28)";
      g.fillRect(ix + 130, iy + 120 + q * 46, 80, 30);
      g.strokeStyle = "rgba(0,0,0,0.5)";
      g.lineWidth = 1;
      g.strokeRect(ix + 130, iy + 120 + q * 46, 80, 30);
      units.push({ x: ix + 130, y: iy + 120 + q * 46, w: 80, h: 30 });
    }
  }
  const sign = d.signs[o.name];
  if (sign) {
    g.save();
    g.fillStyle = "rgba(0,0,0,0.28)";
    g.font = `800 ${sign.length > 5 ? 30 : 34}px system-ui, sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    const sy = h > w * 1.2 ? y + h * 0.3 : y + h * 0.62;
    g.fillText(sign, x + w / 2, sy);
    g.restore();
    units.push({ x: x + w / 2 - 80, y: sy - 22, w: 160, h: 44 });
  }
  const n = Math.round((iw * ih) / 9000);
  if (iw > 2 * m + 40 && ih > 2 * m + 40) {
    for (const u of placeAll(R, ix + m, iy + m, iw - 2 * m, ih - 2 * m, n, 18, 34, units)) {
      roofBox(g, s, u.x, u.y, u.w, u.h, "#7d807f", 5);
      g.strokeStyle = "rgba(0,0,0,0.45)";
      g.lineWidth = 1;
      circle(g, u.x + u.w / 2, u.y + u.h / 2, Math.min(u.w, u.h) * 0.32);
      g.stroke();
    }
    for (let i = 0; i < 4; i++) {
      const vx = ix + m + R() * (iw - 2 * m);
      const vy = iy + m + R() * (ih - 2 * m);
      g.fillStyle = "#3a3b3c";
      circle(g, vx, vy, 3.5);
      g.fill();
      g.fillStyle = "rgba(0,0,0,0.5)";
      circle(g, vx + 2, vy + 3, 3.5);
      g.fill();
      g.fillStyle = "#5a5c5c";
      circle(g, vx, vy, 2.5);
      g.fill();
    }
  }
  bevel(g, x, y, w, h, 2, "rgba(255,255,255,0.26)", "rgba(0,0,0,0.5)");
  outline(g, x + 1, y + 1, w - 2, h - 2, 2);
}

function wall(g: G, o: Box): void {
  const { x, y, w, h } = o;
  g.fillStyle = "#5b5b58";
  g.fillRect(x, y, w, h);
  g.strokeStyle = "rgba(0,0,0,0.3)";
  g.lineWidth = 1;
  g.beginPath();
  const long = h >= w;
  for (let p = 32; p < (long ? h : w); p += 32) {
    if (long) {
      g.moveTo(x, y + p);
      g.lineTo(x + w, y + p);
    } else {
      g.moveTo(x + p, y);
      g.lineTo(x + p, y + h);
    }
  }
  g.stroke();
  bevel(g, x, y, w, h, 2, "rgba(255,255,255,0.22)", "rgba(0,0,0,0.45)");
  outline(g, x + 0.75, y + 0.75, w - 1.5, h - 1.5, 1.5);
}

/** Draws atlas frame `name` into box `b`, rotated so the frame's +x points to `front`. */
export function drawFrame(g: G, atlas: AtlasCanvas, name: string, b: Box, front: Front): void {
  const f = atlas.frames.get(name);
  if (!f) return;
  const ang = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 }[front];
  const across = front === "up" || front === "down";
  const L = across ? b.h : b.w;
  const Wd = across ? b.w : b.h;
  g.save();
  g.translate(b.x + b.w / 2, b.y + b.h / 2);
  g.rotate(ang);
  g.drawImage(atlas.canvas, f.x, f.y, f.w, f.h, -L / 2, -Wd / 2, L, Wd);
  g.restore();
}

/** The picture and facing a cover piece is drawn with (null: drawn another way). */
function coverFrame(cs: CityScene, b: Box): [string, Front] | null {
  const horiz = b.w >= b.h;
  if (b.kind === "bus") return [VEHICLE_BUS, horiz ? "right" : "down"];
  if (b.kind === "car") {
    const st = carStyle(cs.dressing, b.name, b.w, b.h);
    const frames = hasBurned(cs, b.name) ? CAR_BURNT_FRAMES : CAR_FRAMES; // Story 9.2 (Q1): stays burnt
    return [frames[st.variant % frames.length] as string, st.front];
  }
  if (b.kind === "sandbags") return [PROP_SANDBAGS, horiz ? "right" : "down"];
  return null;
}

/** Story 9.14 (B3): the concrete police barrier lies flat with the pilot's 6 m picture, repeated along a longer line. */
function concreteLine(g: G, cs: CityScene, b: Box): void {
  const horiz = b.w >= b.h;
  const L = horiz ? b.w : b.h;
  const D = horiz ? b.h : b.w;
  const f = cs.atlas.frames.get(PROP_BARRIER_CONCRETE);
  if (!f) return;
  const seg = (f.w / f.h) * D; // the picture at the line's depth, never stretched
  g.save();
  g.beginPath();
  g.rect(b.x, b.y, b.w, b.h);
  g.clip();
  for (let p = 0; p < L - 0.01; p += seg) {
    const part: Box = horiz ? { ...b, x: b.x + p, w: seg } : { ...b, y: b.y + p, h: seg };
    drawFrame(g, cs.atlas, PROP_BARRIER_CONCRETE, part, horiz ? "right" : "down");
  }
  g.restore();
}

function coverPiece(g: G, cs: CityScene, b: Box): void {
  const horiz = b.w >= b.h;
  if (isPhotoAtlas(cs.atlas)) {
    // Story 9.14: the pre-rendered pictures (fire still swaps a car to its burnt frame: `coverFrame`)
    if (b.kind === "barrier") {
      if (barrierStyle(b.name) === "concrete") concreteLine(g, cs, b);
      return; // a sawhorse line stands (`PoliceLineView`)
    }
    const fr = coverFrame(cs, b);
    if (fr) drawFrame(g, cs.atlas, fr[0], b, fr[1]);
    return;
  }
  // the bus frame's front (crushed) is at its −x end: unrotated it faces west, turned it faces north
  if (b.kind === "bus") drawFrame(g, cs.atlas, VEHICLE_BUS, b, horiz ? "right" : "down");
  else if (b.kind === "car") {
    const st = carStyle(cs.dressing, b.name, b.w, b.h);
    // Story 4.12: a burning car is the same car, charred (fire-lab panel D)
    const frames = hasBurned(cs, b.name) ? CAR_BURNT_FRAMES : CAR_FRAMES; // Story 9.2 (Q1): stays burnt
    drawFrame(g, cs.atlas, frames[st.variant % frames.length] as string, b, st.front);
  } else if (b.kind === "barrier") {
    // Drawn at its real length (sawhorses / blocks repeat; a stretched picture smeared them), +x along the line.
    g.save();
    g.translate(b.x + b.w / 2, b.y + b.h / 2);
    if (!horiz) g.rotate(Math.PI / 2);
    const L = horiz ? b.w : b.h;
    const D = horiz ? b.h : b.w;
    g.translate(-L / 2, -D / 2);
    drawBarrier(g, L, D, barrierStyle(b.name));
    g.restore();
  }
  else if (b.kind === "sandbags") drawFrame(g, cs.atlas, PROP_SANDBAGS, b, horiz ? "right" : "down");
}

function canopy(g: G, o: Box): void {
  // Overhead roof (walkable under it): a see-through frame so the pumps stay visible.
  const { x, y, w, h } = o;
  g.fillStyle = "rgba(190,200,210,0.05)";
  g.fillRect(x, y, w, h);
  g.strokeStyle = "rgba(160,48,40,0.42)";
  g.lineWidth = 3;
  g.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
  g.fillStyle = "rgba(220,230,240,0.16)";
  for (let q = 0; q < Math.floor((w - 22) / 60); q++) {
    g.fillRect(x + 22 + q * 60, y + 16, 28, 4);
    g.fillRect(x + 22 + q * 60, y + h - 20, 28, 4);
    g.fillRect(x + 22 + q * 60, y + h / 2 - 2, 28, 4);
  }
}

/** Hazard zones of this stage: a faint hatch only (no outline, no label: never fights the canopy frame, D8). */
function hazards(g: G, cs: CityScene): void {
  for (const hz of hazardsAt(cs.map, cs.stage)) {
    const z = toBox(hz, hz.kind);
    const col = hz.kind === "gas_leak" ? "170,200,60" : "230,120,40";
    g.save();
    g.beginPath();
    g.rect(z.x, z.y, z.w, z.h);
    g.clip();
    g.strokeStyle = `rgba(${col},0.07)`;
    g.lineWidth = 6;
    g.beginPath();
    for (let dd = -z.h; dd < z.w; dd += 22) {
      g.moveTo(z.x + dd, z.y + z.h);
      g.lineTo(z.x + dd + z.h, z.y);
    }
    g.stroke();
    g.restore();
  }
}

/** Debris (walkable): flat rubble, no shadow, no bevel. */
function debris(g: G, o: Box): void {
  const R = rng(o.name);
  const n = Math.max(4, Math.round((o.w * o.h) / 60));
  for (let i = 0; i < n; i++) {
    const cx = o.x + R() * o.w;
    const cy = o.y + R() * o.h;
    const r = 1.5 + R() * 3.5;
    g.fillStyle = R() > 0.5 ? "rgba(92,88,82,0.75)" : "rgba(60,58,55,0.8)";
    g.beginPath();
    for (let q = 0; q < 5; q++) {
      const a = (q / 5) * Math.PI * 2 + R() * 0.6;
      const rr = r * (0.6 + R() * 0.5);
      if (q === 0) g.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      else g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    g.closePath();
    g.fill();
  }
}

function lampHeads(g: G, d: Dressing, mapW: number): void {
  d.lamps.forEach(([x, y], i) => {
    const toRoad = d.lampDirs?.[i] ?? (y > 300 && y < 512 ? [0, 1] : y > 512 && y < 700 ? [0, -1] : x < mapW / 2 ? [1, 0] : [-1, 0]);
    g.fillStyle = "rgba(0,0,0,0.4)";
    g.fillRect(x + 1, y + 2, 6, 6);
    g.strokeStyle = "#2a2b2d";
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(x - (toRoad[0] ?? 0) * 10, y - (toRoad[1] ?? 0) * 10);
    g.lineTo(x, y);
    g.stroke();
    g.fillStyle = i === d.flickerLamp ? "#5a5650" : "#efd9a8";
    ell(g, x, y, toRoad[0] ? 5 : 3, toRoad[0] ? 3 : 5);
    g.fill();
  });
}

/**
 * Burnt ground around a burning car, under the car. Story 4.8 review M3: near full strength out to
 * `SCORCH_FULL_FRAC` of the radius, then a hard falloff to nothing at the damage edge (the view's
 * ember ring), so the burnt patch reads as the zone.
 */
function scorch(g: G, f: FireRecord): void {
  const x = f.x * P;
  const y = f.y * P;
  const r = f.radiusM * P;
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, "rgba(8,6,5,0.8)");
  gr.addColorStop(SCORCH_FULL_FRAC, "rgba(14,10,8,0.66)");
  gr.addColorStop(1, "rgba(20,14,10,0)");
  g.fillStyle = gr;
  g.fillRect(x - r, y - r, 2 * r, 2 * r);
}

/**
 * Story 9.17 (FI-R, review H1): the soot burnt into the asphalt under a burning car, in the car's own shape (the page's
 * `fire-car.ts` stain: 70 soft dark puffs, mulberry seed 19, over a 160 × 96 canvas drawn (len + 0.9) × (wid + 1.0) m
 * at the car's centre, along its long side, at 0.9). Under the car (the bake draws the car after it). False when the
 * fire's car isn't found (the round scorch is drawn then).
 */
function carSoot(g: G, cs: CityScene, target: string): boolean {
  const car = cs.cover.find((c) => c.name === target);
  if (!car) return false;
  const w = car.maxX - car.minX;
  const h = car.maxY - car.minY;
  const along = w >= h;
  const len = along ? w : h;
  const wid = along ? h : w;
  const SW = 160;
  const SH = 96;
  g.save();
  g.translate(((car.minX + car.maxX) / 2) * P, ((car.minY + car.maxY) / 2) * P);
  if (!along) g.rotate(Math.PI / 2);
  g.scale(((len + 0.9) * P) / SW, ((wid + 1.0) * P) / SH);
  g.translate(-SW / 2, -SH / 2);
  g.globalAlpha = 0.9;
  const r = mulberry(19);
  for (let i = 0; i < 70; i++) {
    const x = SW * (0.08 + r() * 0.84);
    const y = SH * (0.15 + r() * 0.7);
    const rad = 10 + r() * 18;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, `rgba(8,7,6,${0.1 + r() * 0.08})`);
    gr.addColorStop(1, "rgba(8,7,6,0)");
    g.fillStyle = gr;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  g.restore();
  return true;
}

/** Story 9.2 (Q1, Q2): the car burns now or burned earlier this run. */
export function hasBurned(cs: CityScene, name: string): boolean {
  return cs.fires.some((f) => f.target === name) || (cs.burnt?.some((f) => f.target === name) ?? false);
}

/** The map's whole area in map px (a bounds that culls nothing). */
export function mapBounds(map: DistrictMap): Bounds {
  return { x0: 0, y0: 0, x1: map.widthM * P, y1: map.heightM * P };
}

/**
 * Review perf: what never changes with the stage (ground, wet layer, the static solids' shadows,
 * roofs, walls, pumps), into `g` (transform: map px → bake; `s` = bake px per map px, for blur
 * radii), culled to `bd`. The view caches it per tile and redraws it only when the set of static
 * solids changes.
 */
export function drawBase(g: G, s: number, cs: CityScene, bd: Bounds): void {
  const k = classify(cs);
  const pat = patterns(g);
  const d = cs.dressing;
  drawGround(g, cs, k, pat, bd);
  wetGround(g, cs, pat, bd);
  for (const o of k.buildings) if (boxIn(bd, o)) castBoxShadow(g, s, o, shadowLenPx(heightOf(d, o)), 0.55);
  const photo = isPhotoAtlas(cs.atlas);
  for (const o of k.walls) if (boxIn(bd, o)) castBoxShadow(g, s, o, shadowLenPx(heightOf(d, o)), 0.6);
  for (const o of k.pumps) {
    if (!boxIn(bd, o)) continue;
    if (photo) frameShadow(g, s, cs.atlas, PROP_PUMP, o, o.w >= o.h ? "right" : "down", shadowLenPx(heightOf(d, o)), 0.6); // Story 9.14
    else castBoxShadow(g, s, o, shadowLenPx(heightOf(d, o)), 0.6);
  }
  for (const o of k.buildings) if (boxIn(bd, o)) building(g, s, o, d);
  for (const o of k.walls) if (boxIn(bd, o)) wall(g, o);
  for (const o of k.pumps) if (boxIn(bd, o)) drawFrame(g, cs.atlas, PROP_PUMP, o, o.w >= o.h ? "right" : "down");
}

/**
 * Key of what `drawBase` shows: the buildings, pumps and walls drawn (their names), and every cover
 * box `drawGround` reads (re-review L2: the bus's skid marks and glass sit in the base, so a moved or
 * removed bus must redraw it).
 */
export function baseKey(cs: CityScene): string {
  const k = classify(cs);
  const solids = [...k.buildings, ...k.pumps, ...k.walls].map((b) => b.name).join("|");
  const bus = k.cover.find((c) => c.kind === "bus");
  return bus ? `${solids}#bus@${bus.x},${bus.y},${bus.w},${bus.h}` : `${solids}#nobus`;
}

/**
 * What changes with the stage, on top of the base: cover shadows, hazards, stage debris, cover,
 * the canopy, lamp heads. Culled to `bd`.
 */
export function drawOverlay(g: G, s: number, cs: CityScene, bd: Bounds): void {
  const k = classify(cs);
  const d = cs.dressing;
  const photo = isPhotoAtlas(cs.atlas);
  for (const o of k.cover) {
    if (!boxIn(bd, o)) continue;
    if (photo) {
      // Story 9.14: picture-shaped shadows (no box shadow under a shorter sedan); a standing line carries its own
      const fr = coverFrame(cs, o);
      if (fr) frameShadow(g, s, cs.atlas, fr[0], o, fr[1], shadowLenPx(heightOf(d, o)), o.kind === "sandbags" ? 0.45 : 0.62);
      else if (o.kind === "barrier" && !standsUp(cs, o)) castBoxShadow(g, s, { ...o, x: o.x + 3, y: o.y + 3, w: o.w - 6, h: o.h - 6 }, shadowLenPx(heightOf(d, o)), 0.45, false);
      continue;
    }
    if (o.kind === "car") carShadow(g, s, o, shadowLenPx(heightOf(d, o)));
    else if (o.kind === "bus") castBoxShadow(g, s, { ...o, x: o.x + 1, y: o.y + 1, w: o.w - 2, h: o.h - 2 }, shadowLenPx(heightOf(d, o)), 0.6);
    else castBoxShadow(g, s, { ...o, x: o.x + 3, y: o.y + 3, w: o.w - 6, h: o.h - 6 }, shadowLenPx(heightOf(d, o)), 0.45, false);
  }
  for (const o of k.blocks) {
    if (!boxIn(bd, o) || isRubble(o)) continue; // rubble casts its own
    if (photo) frameShadow(g, s, cs.atlas, blockFrame(o), o, "right", shadowLenPx(heightOf(d, o)), 0.55);
    else castBoxShadow(g, s, o, shadowLenPx(heightOf(d, o)), 0.5);
  }
  hazards(g, cs);
  for (const f of cs.fires) if (!(cs.carSoot && carSoot(g, cs, f.target))) scorch(g, f);
  // Story 9.2 (Q1): a car whose fire is out stays burnt, its soot stays on the asphalt, in the same shape as while it
  // burned (review L4: car-shaped with the FI-R look, else the round scorch)
  if (cs.burnt) for (const f of cs.burnt) if (!cs.fires.includes(f) && !(cs.carSoot && carSoot(g, cs, f.target))) scorch(g, f);
  ruinsUnder(g, cs, k, bd);
  for (const o of k.stageProps) if (boxIn(bd, o)) stageProp(g, cs, o);
  for (const o of k.blocks) {
    if (!boxIn(bd, o)) continue;
    if (isRubble(o)) rubbleOf(g, cs, o);
    else drawFrame(g, cs.atlas, blockFrame(o), o, "right");
  }
  for (const o of k.cover) if (boxIn(bd, o)) coverPiece(g, cs, o);
  for (const o of k.ground) if (o.kind === "canopy" && boxIn(bd, o)) canopy(g, o);
  if (cs.powerOut) deadLampHeads(g, cs, k);
  else lampHeads(g, d, cs.map.widthM * P);
}

/** Story 4.5's `block` mutations: the dumpster, or the generic blockage. */
const blockFrame = (o: Box): string => (o.name.includes("dumpster") ? PROP_DUMPSTER : PROP_BLOCK);

// ---------------------------------------------------------------------------
// Stories 6.2 / 6.4: Ruins and Collapse (painters in `ruinsArt.ts`, drawn in metres)
// ---------------------------------------------------------------------------

/** Run `fn` with the context in metres (map px → m). */
function inMetres(g: G, fn: () => void): void {
  g.save();
  g.scale(P, P);
  fn();
  g.restore();
}

const lookOf = (cs: CityScene): number => cs.ruinsLook ?? 0;

/** Story 6.2: a rubble box (hard cover): the collapsed alley's heap wall to wall, or a street pile. */
function rubbleOf(g: G, cs: CityScene, o: Box): void {
  const seed = nameHash(o.name) & 0xffff;
  const mat = lookOf(cs);
  inMetres(g, () => {
    const x = o.x / P;
    const y = o.y / P;
    const w = o.w / P;
    const h = o.h / P;
    if (o.name.startsWith("rubble_alley") && w * h >= 4) {
      // The street end of the alley: the side facing the map's middle row.
      const streetEnd = y + h / 2 < cs.map.heightM / 2 ? "max" : "min";
      alleyHeap(g, x, y, w, h, seed, mat, streetEnd);
    } else rubblePile(g, x + w / 2, y + h / 2, w, h, seed, mat);
  });
}

/** A stage-group visual prop: 4.x debris, Ruins loose debris and spills, the Collapse fallen streetlight. */
function stageProp(g: G, cs: CityScene, o: Box): void {
  if (cs.stage < 4) {
    debris(g, o);
    return;
  }
  const seed = nameHash(o.name) & 0xffff;
  inMetres(g, () => {
    const x = o.x / P;
    const y = o.y / P;
    const w = o.w / P;
    const h = o.h / P;
    if (o.kind === "fallen_lamp") fallenLamp(g, x, y + h / 2, FALLEN_LAMP_ANGLE, w);
    else if (o.kind === "spill") flatSpill(g, x, y, w, h, seed, lookOf(cs));
    else looseDebris(g, x, y, w, h, seed, lookOf(cs));
  });
}

/** Story 6.4: the fallen streetlight lies at this angle (rad) from its foot (the lab's 0.45). */
const FALLEN_LAMP_ANGLE = 0.45;

/**
 * Ruins at stage ≥ 4 under the rubble: caved roof corners (the dressing's `ruinedRoofs` of each
 * stage reached), the breach holes (`breach` spawn points open at this stage), RU4 soot; Collapse
 * CO4 flood puddles. All visual only.
 */
function ruinsUnder(g: G, cs: CityScene, k: Classified, bd: Bounds): void {
  if (cs.stage < 4) return;
  const mat = lookOf(cs);
  inMetres(g, () => {
    for (const r of cs.dressing.ruinedRoofs) {
      if (r.stage > cs.stage) continue;
      brokenRoof(g, r.poly, r.seed, mat);
      if (mat === 3) soot(g, r.poly[0] as number, r.poly[1] as number, 3.4, 2.4, 0.55);
    }
    for (const sp of cs.map.spawnPoints) {
      if (sp.kind !== "breach" || sp.minStage > cs.stage) continue;
      if (!pointIn(bd, sp.x * P, sp.y * P, 3 * P)) continue;
      const out = breachOutward(k, sp.x, sp.y, sp.jitterAxis);
      breachHole(g, sp.x - out[0] * BREACH_OFF_M, sp.y - out[1] * BREACH_OFF_M, out[0], out[1], BREACH_W_M, nameHash(sp.name) & 0xffff, mat);
      if (mat === 3) soot(g, sp.x - out[0] * 1.2, sp.y - out[1] * 1.2, 1.6, 1.6, 0.45);
    }
    if (cs.stage >= 5 && cs.collapseStyle === 3) {
      const fire = cs.fires[0];
      for (const [x, y, rx, ry] of cs.dressing.floodPuddles) floodPuddle(g, x, y, rx, ry, (x * 7) | 0, fire ? fire.x : Number.NaN, fire ? fire.y : Number.NaN, !cs.lowFx);
    }
  });
}

/** Story 6.2: a breach spawn sits this far off its wall face; the hole is this wide (m). */
const BREACH_OFF_M = 0.6;
const BREACH_W_M = 1.8;

/** The outward normal of the wall a breach spawn faces: the side whose probe point lies in a building. */
function breachOutward(k: Classified, x: number, y: number, axis: "x" | "y"): [number, number] {
  const inside = (px: number, py: number): boolean => k.buildings.some((b) => px * P >= b.x && px * P <= b.x + b.w && py * P >= b.y && py * P <= b.y + b.h);
  if (axis === "x") return inside(x, y - 1) ? [0, 1] : [0, -1];
  return inside(x + 1, y) ? [-1, 0] : [1, 0];
}

/** Story 6.4: dead lamp heads (the power is out); none where the fallen streetlight lies. */
function deadLampHeads(g: G, cs: CityScene, k: Classified): void {
  const fallen = k.stageProps.filter((o) => o.kind === "fallen_lamp");
  inMetres(g, () => {
    for (const [lx, ly] of cs.dressing.lamps) {
      const x = lx / P;
      const y = ly / P;
      if (fallen.some((o) => Math.hypot(o.x / P - x, o.y / P + o.h / P / 2 - y) < 0.8)) continue;
      deadLampHead(g, x, y);
    }
  });
}

/** Base + overlay in one go (tests, one-off bakes). */
export function drawStatic(g: G, s: number, cs: CityScene): void {
  const bd = mapBounds(cs.map);
  drawBase(g, s, cs, bd);
  drawOverlay(g, s, cs, bd);
}

/** Story 4.7 review: the view's pool of barrier lamps — two on every police barrier (Downtown stage 2: 3 barriers; room for 4). */
export const BARRIER_LAMPS = 8;
/** The barrier lamps a map can need at once: two per barrier it has or gets as it decays (Story 11.6 review M2). */
export const barrierLampsOf = (map: DistrictMap): number => {
  let n = map.cover.filter((c) => c.kind === "barrier").length;
  for (const d of map.decay) if (d.action === "add" && d.kind === "barrier") n++;
  return Math.max(BARRIER_LAMPS, 2 * n);
};

/**
 * Bus hazard blinkers and barrier lamps (the view animates them): positions in map px. Story 9.14 (AC 4): a standing
 * sawhorse line's two blinkers sit on the lamps of its end drums, and `barrierStand[i]` is that drum's spot y (m: the
 * view draws the glow just over the drum); −1 for a flat barrier's lamp.
 */
export function blinkerSpots(cs: CityScene): { bus: [number, number][]; barrier: [number, number][]; barrierStand: number[] } {
  const bus: [number, number][] = [];
  const barrier: [number, number][] = [];
  const barrierStand: number[] = [];
  for (const c of cs.cover) {
    const b = toBox(c, c.kind);
    if (c.kind === "bus") bus.push([b.x + 4, b.y + 12], [b.x + 4, b.y + b.h - 12]);
    if (c.kind === "barrier" && standsUp(cs, c)) {
      for (const p of policeLineLayout(c)) {
        if (!p.drum) continue;
        barrier.push([p.x * P, (p.y + POLICE_DRUM_LAMP_DY_M) * P]);
        barrierStand.push(p.sortY);
      }
    } else if (c.kind === "barrier") {
      barrierStand.push(-1, -1);
      // At both ends along the barrier's length (police_line_gas runs north–south).
      if (b.w >= b.h) barrier.push([b.x + 5, b.y + b.h / 2], [b.x + b.w - 5, b.y + b.h / 2]);
      else barrier.push([b.x + b.w / 2, b.y + 5], [b.x + b.w / 2, b.y + b.h - 5]);
    }
  }
  return { bus, barrier, barrierStand };
}

/** Story 9.14 (AC 4): the standing pictures of every sawhorse police line in the cover (empty with the code atlas). */
export function policePieces(cs: CityScene, out: PolicePiece[] = []): PolicePiece[] {
  out.length = 0;
  for (const c of cs.cover) if (c.kind === "barrier" && standsUp(cs, c)) for (const p of policeLineLayout(c)) out.push(p);
  return out;
}

// ---------------------------------------------------------------------------
// Light (low resolution; the view stretches them over the map)
// ---------------------------------------------------------------------------
function radial(g: G, x: number, y: number, r: number, col: string, a: number, mid = 0.45): void {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, `rgba(${col},${a})`);
  gr.addColorStop(0.5, `rgba(${col},${a * mid})`);
  gr.addColorStop(1, `rgba(${col},0)`);
  g.fillStyle = gr;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}
function oval(g: G, x: number, y: number, rx: number, ry: number, col: string, a: number): void {
  g.save();
  g.translate(x, y);
  g.scale(1, ry / rx);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx);
  gr.addColorStop(0, `rgba(${col},${a})`);
  gr.addColorStop(1, `rgba(${col},0)`);
  g.fillStyle = gr;
  g.fillRect(-rx, -rx, rx * 2, rx * 2);
  g.restore();
}

type Spill = readonly [number, number, number, number, number, number, string, number];
const SHOP_LIGHT_DEFAULT: readonly [string, number] = ["255,190,120", 0.5];
const spillCache = new WeakMap<DistrictMap, WeakMap<Dressing, readonly Spill[]>>();

/**
 * Story 4.6 (FR59): the window light on the street — every lit shop front of the map
 * (`shopfrontsOf`: the strip and the face touching its shop) as a facade segment on that face,
 * shining outward across the strip, coloured by `dressing.shopLight`; then the dressing's other
 * window light (side facades). So the glow is exactly where the map says a good build spot is.
 * Cached per (map, dressing): bakes call it, never per frame.
 */
export function windowSpill(map: DistrictMap, d: Dressing): readonly Spill[] {
  let byD = spillCache.get(map);
  if (!byD) spillCache.set(map, (byD = new WeakMap()));
  const hit = byD.get(d);
  if (hit) return hit;
  const out: Spill[] = [];
  for (const f of shopfrontsOf(map)) {
    const [col, a] = d.shopLight[f.name] ?? SHOP_LIGHT_DEFAULT;
    const x0 = f.minX * P;
    const x1 = f.maxX * P;
    const y0 = f.minY * P;
    const y1 = f.maxY * P;
    if (f.face === "n") out.push([x0, y0, x1, y0, 0, 1, col, a]);
    else if (f.face === "s") out.push([x0, y1, x1, y1, 0, -1, col, a]);
    else if (f.face === "w") out.push([x0, y0, x0, y1, 1, 0, col, a]);
    else out.push([x1, y0, x1, y1, -1, 0, col, a]);
  }
  for (const s of d.spill) out.push(s);
  byD.set(d, out);
  return out;
}

/** The lightmap (drawn with MULTIPLY): ambient, lit tops, lamp pools, window spill, canopy, headlights; roofs at a fixed level (D6). */
export function drawLightmap(g: G, cs: CityScene): void {
  const d = litDressing(cs);
  const k = classify(cs);
  const W = cs.map.widthM * P;
  const H = cs.map.heightM * P;
  g.globalCompositeOperation = "source-over";
  const night = nightAt(cs.stage);
  g.fillStyle = `rgb(${night.ambient})`;
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = "lighter";
  g.fillStyle = `rgba(${TOP_LIGHT},${night.topLightA})`;
  for (const o of k.pumps.concat(k.walls, k.cover)) g.fillRect(o.x, o.y, o.w, o.h);
  d.lamps.forEach(([x, y], i) => radial(g, x, y, LAMP_R_PX, LAMP, i === d.flickerLamp ? LAMP_FLICKER_A : night.lampA));
  for (const [x1, y1, x2, y2, nx, ny, col, a0] of windowSpill(cs.map, d)) {
    const a = Math.min(1, a0 * night.spillK);
    const dist = 70;
    const gr = g.createLinearGradient(x1, y1, x1 + nx * dist, y1 + ny * dist);
    gr.addColorStop(0, `rgba(${col},${a})`);
    gr.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = gr;
    g.fillRect(Math.min(x1, x1 + nx * dist), Math.min(y1, y1 + ny * dist), Math.abs(x2 - x1) + Math.abs(nx * dist), Math.abs(y2 - y1) + Math.abs(ny * dist));
  }
  const cp = k.ground.find((o) => o.name === d.canopy);
  if (cp) radial(g, cp.x + cp.w / 2, cp.y + cp.h / 2, 190, "200,225,255", 0.5);
  const sc = k.cover.find((o) => o.name === d.runningCar && !hasBurned(cs, o.name)); // Story 9.2 (Q2): off once it burned
  if (sc) {
    const st = carStyle(d, sc.name, sc.w, sc.h);
    if (st.front === "right") {
      const hx = sc.x + sc.w;
      const hy = sc.y + sc.h / 2;
      const gr = g.createRadialGradient(hx, hy, 0, hx, hy, 220);
      gr.addColorStop(0, "rgba(255,240,200,0.55)");
      gr.addColorStop(1, "rgba(255,240,200,0)");
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(hx, hy - 20);
      g.lineTo(hx + 220, hy - 80);
      g.lineTo(hx + 220, hy + 80);
      g.lineTo(hx, hy + 20);
      g.closePath();
      g.fill();
    }
  }
  // review M3: the light stays inside the ring. Story 9.17 (re-review M): not with the FI-R look (`carSoot`), whose
  // view draws the fire's light itself (the heat glow, the car light): a baked R-sized warm disc made the circle
  if (!cs.carSoot) for (const f of cs.fires) radial(g, f.x * P, f.y * P, f.radiusM * P, "255,120,40", 0.45);
  // roofs: one fixed light level, whatever lamps are near (streetlights hang below the roofs)
  g.globalCompositeOperation = "source-over";
  g.fillStyle = `rgb(${night.roofLight})`;
  for (const o of k.buildings) g.fillRect(o.x, o.y, o.w, o.h);
}

/** The glow layer (drawn with ADD over a black field): lamp heads, their tails, spill, neon, canopy, headlights. */
export function drawGlow(g: G, cs: CityScene): void {
  const d = litDressing(cs);
  const k = classify(cs);
  const W = cs.map.widthM * P;
  const H = cs.map.heightM * P;
  g.globalCompositeOperation = "source-over";
  g.fillStyle = "#000";
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = "lighter";
  const night = nightAt(cs.stage);
  if (night.skyA > 0) {
    g.fillStyle = `rgba(${night.sky},${night.skyA})`;
    g.fillRect(0, 0, W, H);
  }
  d.lamps.forEach(([x, y], i) => {
    if (i === d.flickerLamp) return;
    oval(g, x, y, LAMP_GLOW_R_PX, LAMP_GLOW_R_PX, LAMP_GLOW, LAMP_GLOW_A);
    const dir = d.lampDirs?.[i];
    if (dir && dir[0] !== 0) oval(g, x + dir[0] * 40, y, 60, 18, LAMP_TAIL, LAMP_TAIL_A);
    else oval(g, x, y + (dir ? dir[1] * 40 : y < H / 2 ? 40 : -40), 18, 60, LAMP_TAIL, LAMP_TAIL_A);
    oval(g, x, y, LAMP_HALO_R_PX, LAMP_HALO_R_PX, LAMP_TAIL, LAMP_HALO_A);
  });
  for (const [x1, y1, x2, y2, nx, ny, col, a0] of windowSpill(cs.map, d)) {
    const a = Math.min(1, a0 * night.spillK);
    const n = Math.max(1, Math.round(Math.hypot(x2 - x1, y2 - y1) / 40));
    for (let q = 0; q <= n; q++) oval(g, x1 + ((x2 - x1) * q) / n + nx * 8, y1 + ((y2 - y1) * q) / n + ny * 8, 24, 24, col, a * SPILL_GLOW_K);
  }
  for (const [x, y, rx, ry, col, a] of d.neon) oval(g, x, y, rx, ry, col, a * night.neonK); // Story 6.2 (D8): × 0.3 at stage 4
  if (cs.stage >= 5 && cs.collapseStyle === 2) {
    // Story 6.4 CO3 ash: the city burning beyond the district glows orange along the east edge (baked).
    const gr = g.createLinearGradient(W, 0, W * 0.55, H * 0.3);
    gr.addColorStop(0, "rgba(255,110,40,0.28)");
    gr.addColorStop(1, "rgba(255,110,40,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
  }
  // review M3: no glow past the ring. Story 9.17 (re-review M): none with the FI-R look (its view lights the fire)
  if (!cs.carSoot) for (const f of cs.fires) oval(g, f.x * P, f.y * P, f.radiusM * P, f.radiusM * P, "255,130,50", 0.12);
  const cp = k.ground.find((o) => o.name === d.canopy);
  if (cp) oval(g, cp.x + cp.w / 2, cp.y + cp.h / 2, 110, 120, "190,215,255", 0.12);
  const sc = k.cover.find((o) => o.name === d.runningCar && !hasBurned(cs, o.name)); // Story 9.2 (Q2): off once it burned
  if (sc) {
    const st = carStyle(d, sc.name, sc.w, sc.h);
    if (st.front === "right") {
      oval(g, sc.x + sc.w + 4, sc.y + 12, 10, 10, "255,245,210", 0.7);
      oval(g, sc.x + sc.w + 4, sc.y + sc.h - 12, 10, 10, "255,245,210", 0.7);
    }
  }
}
