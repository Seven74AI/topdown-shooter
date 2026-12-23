import { MAX_ATLAS_PX } from "./atlasLayout";
import { CULL_MARGIN_PX, baseKey, drawBase, drawOverlay, type Bounds, type CityScene } from "./drawCity";
import { MAP_PX_PER_M } from "./dressing";
import { downtownBase, downtownBaseKey, downtownOverlay, takeApplies } from "./downtownTake";

/**
 * Story 4.9 re-review: the per-stage tile bake of `CityView.showStage`, without Phaser (so a test can
 * run it on fake canvases). Each tile's base (`drawBase`) is cached in `tile.base` and redrawn only
 * when `baseKey` changes; the overlay and the light are redrawn on every call.
 */

type Ctx = CanvasRenderingContext2D;
/** The canvas part of a bake tile (CityView's Layer): `x`, `y` in metres. */
export interface BakeTile {
  readonly canvas: { readonly width: number; readonly height: number; getContext(id: "2d"): unknown };
  readonly base: { readonly width: number; readonly height: number; getContext(id: "2d"): unknown };
  /** Story 9.2 re-review R2-L1: the take's overlay layer (transparent, the tile's size): the overlay is drawn into it
   * once and composited from it, so a sliced stage change never draws it twice. Absent: drawn straight on the tile. */
  readonly over?: { readonly width: number; readonly height: number; getContext(id: "2d"): unknown } | null;
  readonly x: number;
  readonly y: number;
}
type Draw = (g: Ctx, s: number, cs: CityScene, bd: Bounds) => void;
/** The two layer painters (tests pass spies; the view uses the real ones). */
export interface BakePainters {
  readonly base: Draw;
  readonly overlay: Draw;
}
const REAL: BakePainters = { base: drawBase, overlay: drawOverlay };
/** Story 9.2 (DT-A, PL-A): Downtown in the approved look, when its material atlas is in (`CityScene.materials`). */
const TAKE: BakePainters = { base: downtownBase, overlay: downtownOverlay };

/**
 * Bakes every tile at `bakePxPerM`, the lightmap multiplied and the glow added on top. Returns the
 * base key now shown (pass it back next time as `shownBaseKey`) and whether the base was redrawn.
 */
export function bakeTiles(
  tiles: readonly BakeTile[],
  cs: CityScene,
  bakePxPerM: number,
  shownBaseKey: string | null,
  light: CanvasImageSource,
  glow: CanvasImageSource,
  paint: BakePainters = REAL,
  /** Story 10.1 (B5): the Light glow setting (1 / 0.5 / 0): the glow layer's strength; 0 skips it. */
  glowK = 1,
): { baseKey: string; baseRedrawn: boolean } {
  const s = bakePxPerM / MAP_PX_PER_M;
  const take = paint === REAL && takeApplies(cs);
  if (take) paint = TAKE;
  const bk = take ? downtownBaseKey(cs) : baseKey(cs);
  const redrawBase = bk !== shownBaseKey;
  for (const t of tiles) {
    // the tile's area in map px, grown so shadows and blur from outside still land on it
    const x0 = t.x * MAP_PX_PER_M;
    const y0 = t.y * MAP_PX_PER_M;
    const bd = { x0: x0 - CULL_MARGIN_PX, y0: y0 - CULL_MARGIN_PX, x1: x0 + t.canvas.width / s + CULL_MARGIN_PX, y1: y0 + t.canvas.height / s + CULL_MARGIN_PX };
    if (redrawBase) {
      const b = t.base.getContext("2d") as Ctx;
      b.setTransform(1, 0, 0, 1, 0, 0);
      b.clearRect(0, 0, t.base.width, t.base.height);
      b.setTransform(s, 0, 0, s, -t.x * bakePxPerM, -t.y * bakePxPerM);
      paint.base(b, s, cs, bd);
    }
    if (take && t.over) paintOverLayer(t, cs, bakePxPerM, paint.overlay);
    const it = compositeSteps(t, cs, bakePxPerM, light, glow, paint.overlay, glowK, take);
    while (!it.next().done);
  }
  return { baseKey: bk, baseRedrawn: redrawBase };
}

/** The overlay painter `bakeTiles` uses for a scene (the take's on Downtown with its materials, else today's). */
export function overlayPainterOf(cs: CityScene): Draw {
  return takeApplies(cs) ? TAKE.overlay : REAL.overlay;
}

/** R2-L1: draws a scene's overlay into the tile's overlay layer (cleared first); `compositeSteps` lays it on. */
export function paintOverLayer(t: BakeTile, cs: CityScene, bakePxPerM: number, overlay: Draw): void {
  const o = t.over;
  if (!o) return;
  const s = bakePxPerM / MAP_PX_PER_M;
  const x0 = t.x * MAP_PX_PER_M;
  const y0 = t.y * MAP_PX_PER_M;
  const bd = { x0: x0 - CULL_MARGIN_PX, y0: y0 - CULL_MARGIN_PX, x1: x0 + o.width / s + CULL_MARGIN_PX, y1: y0 + o.height / s + CULL_MARGIN_PX };
  const g = o.getContext("2d") as Ctx;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = "source-over";
  g.globalAlpha = 1;
  g.clearRect(0, 0, o.width, o.height);
  g.setTransform(s, 0, 0, s, -t.x * bakePxPerM, -t.y * bakePxPerM);
  overlay(g, s, cs, bd);
}

/**
 * One tile's composite onto its texture canvas (the base, the overlay, the lightmap multiplied, the glow added), as
 * resumable steps: Story 9.2 re-review (the sliced stage change composites over frames, the old texture still shown,
 * then uploads in a frame of its own). `bakeTiles` runs it to the end in one go.
 */
export function* compositeSteps(
  t: BakeTile,
  cs: CityScene,
  bakePxPerM: number,
  light: CanvasImageSource,
  glow: CanvasImageSource,
  overlay: Draw,
  glowK = 1,
  /** R2-L1: lay the tile's overlay layer (`paintOverLayer`, already drawn) instead of drawing the overlay. */
  fromLayer = false,
): Generator<void, void, void> {
  const s = bakePxPerM / MAP_PX_PER_M;
  const mapW = cs.map.widthM * MAP_PX_PER_M;
  const mapH = cs.map.heightM * MAP_PX_PER_M;
  const x0 = t.x * MAP_PX_PER_M;
  const y0 = t.y * MAP_PX_PER_M;
  const bd = { x0: x0 - CULL_MARGIN_PX, y0: y0 - CULL_MARGIN_PX, x1: x0 + t.canvas.width / s + CULL_MARGIN_PX, y1: y0 + t.canvas.height / s + CULL_MARGIN_PX };
  const g = t.canvas.getContext("2d") as Ctx;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = "source-over";
  g.globalAlpha = 1;
  g.clearRect(0, 0, t.canvas.width, t.canvas.height);
  g.drawImage(t.base as unknown as CanvasImageSource, 0, 0);
  yield;
  if (fromLayer && t.over) g.drawImage(t.over as unknown as CanvasImageSource, 0, 0);
  g.setTransform(s, 0, 0, s, -t.x * bakePxPerM, -t.y * bakePxPerM);
  if (!(fromLayer && t.over)) overlay(g, s, cs, bd);
  yield;
  g.globalCompositeOperation = "multiply";
  g.drawImage(light, 0, 0, mapW, mapH);
  yield;
  if (glowK > 0) {
    g.globalCompositeOperation = "lighter";
    g.globalAlpha = Math.min(1, glowK);
    g.drawImage(glow, 0, 0, mapW, mapH);
    g.globalAlpha = 1;
  }
  g.globalCompositeOperation = "source-over";
}

/**
 * Bake density clamp (device px per metre, D2). Review perf: at most what fits the whole map in ONE
 * ≤ 2048 px tile (Downtown 48 m → 42 px/m, 2016 × 1344): phones (zoom ≈ 70) looked the same as at
 * 64 px/m in a DPR-2 side-by-side, at half the memory and bake time.
 */
const BAKE_MIN_PX_PER_M = 32;
const BAKE_MAX_PX_PER_M = 64;
/**
 * The bake density (px per metre): the zoom's, within what one 2048² texture holds. Story 11.6: a generated city is too
 * big for that at a sharp density, so it is cut into tiles (`tileRects`) at the least density the look allows (32).
 */
export const bakeDensity = (widthM: number, heightM: number, zoomPxPerM: number): number => {
  const oneTile = Math.floor(MAX_ATLAS_PX / Math.max(widthM, heightM));
  return Math.round(Math.min(BAKE_MAX_PX_PER_M, Math.max(BAKE_MIN_PX_PER_M, Math.min(oneTile, Math.max(BAKE_MIN_PX_PER_M, zoomPxPerM)))));
};
