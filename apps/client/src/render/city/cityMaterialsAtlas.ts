import type * as Phaser from "phaser";
import imageUrl from "./cityMaterials.webp?url";
import meta from "./cityMaterials.json";
import type { Tile } from "./cityMaterials";

/**
 * Story 9.2 (PL-A): Downtown's materials (asphalt ×4, sidewalk, forecourt, the roof decks: `cityMaterials.ts`) ship as
 * one pre-rendered image (`npm run art:city`, the 9.14 way). The Boot scene starts its download (`loadCityMaterials`)
 * and never waits for it; a run uses it if it is in when the run builds its city (`takeCityMaterials`, from
 * `CityView`), else that run draws today's Downtown (B1, as 9.14 B26). The bake lays each tile as a pattern, so each
 * frame is cut once into its own small canvas (a pattern can't repeat part of an image). Those canvases are CPU-side
 * bake inputs, not textures: a lost graphics context (Story 4.13) recuts them from the kept image (`recut`, called by
 * `CityView.invalidateBake`).
 */
export const CITY_MATERIALS_KEY = "city_materials_src";
/** The download's XHR timeout (a hung request ends as a failure; nothing waits for it). */
export const CITY_MATERIALS_TIMEOUT_MS = 12_000;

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

export function cityMaterialsState(): CityMaterialsState {
  return state;
}

function settle(textures: Phaser.Textures.TextureManager, ok: boolean): void {
  if (state !== "loading") return;
  state = ok ? "ready" : "failed";
  if (!ok) {
    if (textures.exists(CITY_MATERIALS_KEY)) textures.remove(CITY_MATERIALS_KEY);
    console.warn("city materials atlas did not load: Downtown is drawn with today's look (Story 9.2 B1)");
  }
}

/** Starts the image's download once per page (as `loadStreetProps`: `start` false from a `preload`). */
export function loadCityMaterials(scene: Phaser.Scene, start = true): void {
  if (state !== "idle") return;
  const textures = scene.textures;
  state = "loading";
  textures.once(`addtexture-${CITY_MATERIALS_KEY}`, () => settle(textures, true));
  scene.load.on("loaderror", (file: { key?: string }) => {
    if (file.key === CITY_MATERIALS_KEY) settle(textures, false);
  });
  scene.load.once("complete", () => settle(textures, textures.exists(CITY_MATERIALS_KEY)));
  scene.load.image(CITY_MATERIALS_KEY, imageUrl, { responseType: "blob", timeout: CITY_MATERIALS_TIMEOUT_MS });
  if (start) scene.load.start();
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
 * The material tiles if the image is in, else null (this run draws today's Downtown). The first call takes the image
 * from the loader's texture and removes that texture (one copy: the image, kept for recuts); later runs reuse it.
 */
export function takeCityMaterials(scene: Phaser.Scene): CityMaterials | null {
  if (materials) return materials;
  if (state !== "ready" || !scene.textures.exists(CITY_MATERIALS_KEY)) return null;
  const src = scene.textures.get(CITY_MATERIALS_KEY).getSourceImage();
  if (typeof HTMLImageElement !== "undefined" && src instanceof HTMLImageElement && src.naturalWidth === CITY_MATERIALS_WIDTH && src.naturalHeight === CITY_MATERIALS_HEIGHT) image = src;
  scene.textures.remove(CITY_MATERIALS_KEY);
  if (!image) {
    state = "failed";
    return null;
  }
  materials = new CityMaterials(image);
  return materials;
}

/** Tests: back to a fresh page. */
export function resetCityMaterialsForTests(): void {
  state = "idle";
  image = null;
  materials = null;
}
