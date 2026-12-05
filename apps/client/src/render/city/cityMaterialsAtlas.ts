import imageUrl from "./cityMaterials.webp?url";
import meta from "./cityMaterials.json";
import type { Tile } from "./cityMaterials";

/**
 * Story 9.2 (PL-A): Downtown's materials (asphalt ×4, sidewalk, forecourt, the roof decks: `cityMaterials.ts`) ship as
 * one pre-rendered image (`npm run art:city`, the 9.14 way). It downloads in the background and nothing waits for it;
 * a run uses it if it is in when the run builds its city (`takeCityMaterials`, from `CityView`), else that run draws
 * today's Downtown (B1, as 9.14 B26). The bake lays each tile as a pattern, so each frame is cut once into its own
 * small canvas (a pattern can't repeat part of an image). Those canvases are CPU-side bake inputs, not textures: a lost
 * graphics context (Story 4.13) recuts them from the kept image (`recut`, called by `CityView.invalidateBake`).
 *
 * B12 (review M1): the download is a plain `Image`, not a scene loader file (a Boot scene that shuts down when a run
 * starts drops its loader's listeners), and it starts only once the first batch of background images (the street
 * props and the FX atlases) has settled, so on a slow line it never holds a connection the characters' bake worker
 * needs. `scheduleCityMaterials` checks on a page timer (not a scene clock), at most `CITY_MATERIALS_MAX_WAIT_MS`;
 * a download still unsettled after `CITY_MATERIALS_SETTLE_MS` fails (one warning; today's look for the page).
 */
/** The gallery's texture key for the image (the game never makes a texture of it). */
export const CITY_MATERIALS_KEY = "city_materials_src";
export const CITY_MATERIALS_URL: string = imageUrl;
/** How often the start condition is checked, and the longest wait for the first batch before starting anyway. */
export const CITY_MATERIALS_POLL_MS = 250;
export const CITY_MATERIALS_MAX_WAIT_MS = 25_000;
/** A download still unsettled this long after it started fails (the image never came or never decoded). */
export const CITY_MATERIALS_SETTLE_MS = 60_000;

export interface CityMaterialFrame {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  /** metres across (square tile) */
  readonly m: number;
}
export const CITY_MATERIALS_WIDTH: number = meta.width;
export const CITY_MATERIALS_HEIGHT: number = meta.height;
export const CITY_MATERIALS_FRAMES: Readonly<Record<string, CityMaterialFrame>> = meta.frames;

export type CityMaterialsState = "idle" | "loading" | "ready" | "failed";
let state: CityMaterialsState = "idle";
let image: HTMLImageElement | null = null;
let scheduled = false;

export function cityMaterialsState(): CityMaterialsState {
  return state;
}

/** The page's timers and image maker (tests swap them). */
export interface CityMaterialsEnv {
  setTimeout(fn: () => void, ms: number): unknown;
  now(): number;
  makeImage(): HTMLImageElement;
}
const DOM_ENV: CityMaterialsEnv = { setTimeout: (fn, ms) => setTimeout(fn, ms), now: () => performance.now(), makeImage: () => new Image() };
let env: CityMaterialsEnv = DOM_ENV;

function fail(why: string): void {
  if (state !== "loading") return;
  state = "failed";
  if (image) image.src = ""; // stop a hung download
  image = null;
  console.warn(`city materials atlas did not load (${why}): Downtown is drawn with today's look (Story 9.2 B1)`);
}

/** Starts the image's download now, once per page (nothing when it is under way, done or failed). */
export function loadCityMaterials(): void {
  if (state !== "idle") return;
  state = "loading";
  const img = env.makeImage();
  image = img;
  img.onload = () => {
    if (state !== "loading" || image !== img) return;
    if (img.naturalWidth === CITY_MATERIALS_WIDTH && img.naturalHeight === CITY_MATERIALS_HEIGHT) state = "ready";
    else fail("wrong size");
  };
  img.onerror = () => {
    if (image === img) fail("download failed");
  };
  img.src = imageUrl;
  env.setTimeout(() => {
    if (image === img) fail("timed out");
  }, CITY_MATERIALS_SETTLE_MS);
}

/**
 * B12: starts the download once `firstBatchSettled()` (the street props and FX atlases are no longer loading), or after
 * `CITY_MATERIALS_MAX_WAIT_MS` whatever they do. Once per page; a page timer, so it outlives the Boot scene.
 */
export function scheduleCityMaterials(firstBatchSettled: () => boolean): void {
  if (scheduled || state !== "idle") return;
  scheduled = true;
  const t0 = env.now();
  const check = (): void => {
    if (state !== "idle") return;
    if (firstBatchSettled() || env.now() - t0 >= CITY_MATERIALS_MAX_WAIT_MS) loadCityMaterials();
    else env.setTimeout(check, CITY_MATERIALS_POLL_MS);
  };
  check();
}

/** The material tiles cut from the image (one canvas per frame), what `CityScene.materials` carries. */
export class CityMaterials {
  private readonly tiles = new Map<string, Tile>();
  constructor(
    private readonly img: CanvasImageSource,
    private readonly make: (w: number, h: number) => HTMLCanvasElement = (w, h) => {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      return c;
    },
  ) {
    for (const [key, f] of Object.entries(CITY_MATERIALS_FRAMES)) this.tiles.set(key, { canvas: this.make(f.w, f.h), m: f.m, ms: 0 });
    this.recut();
  }

  /** Paints every tile canvas from the image (load, and after a lost graphics context). */
  recut(): void {
    for (const [key, t] of this.tiles) {
      const f = CITY_MATERIALS_FRAMES[key] as CityMaterialFrame;
      const g = t.canvas.getContext("2d") as CanvasRenderingContext2D;
      g.clearRect(0, 0, f.w, f.h);
      g.drawImage(this.img, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h);
    }
  }

  tile(key: string): Tile | null {
    return this.tiles.get(key) ?? null;
  }

  /** The tile canvases (the texture registry's restore check). */
  canvases(): HTMLCanvasElement[] {
    return [...this.tiles.values()].map((t) => t.canvas);
  }
}

let materials: CityMaterials | null = null;

/**
 * The material tiles if the image is in, else null (this run draws today's Downtown, B1). The tiles are cut once and
 * kept for later runs (the image too, for recuts).
 */
export function takeCityMaterials(): CityMaterials | null {
  if (materials) return materials;
  if (state !== "ready" || !image) return null;
  materials = new CityMaterials(image);
  return materials;
}

/** Tests: back to a fresh page. */
export function resetCityMaterialsForTests(e: CityMaterialsEnv = DOM_ENV): void {
  state = "idle";
  image = null;
  materials = null;
  scheduled = false;
  env = e;
}
