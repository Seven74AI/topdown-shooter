import type * as Phaser from "phaser";
import { addGeneratedTexture, isPlaceholderTexture } from "../city/canvasTexture";
import type { FxFrame } from "./fxKitCore";
import { DOWNLOAD_TIMES, loaderFile, watchDownload } from "../downloadWatch";

/**
 * Story 9.6 (AC 3, B1, B2): the photoreal effect pictures, rendered offline (`npm run art:fx`, `tools/art/fx.ts`) into
 * one image atlas per family (`./atlas/<family>.webp` + `<family>.json`; 9.16 `gunfire`, 9.17 `fire`, 9.18 `molotov`,
 * 9.19 `matter`, 9.20 `ambient`, 9.21 `boss`, 9.22 `status`). Found by glob: a family story adds its two files, no list
 * to edit.
 *
 * - The Boot scene starts every download in the background (`loadFxAtlases` in `create()`); nothing waits (9.14 B26).
 * - A landed image becomes the texture `fx_<family>`: a canvas painted from the image through `addGeneratedTexture`
 *   (an Android wipe or a lost graphics context repaints it from the kept image), frames from the JSON. The loader's
 *   own texture is removed (one GPU copy, not two).
 * - **Per-run switch (B2):** a view calls `fxAtlasReady(scene, family)` ONCE, when it is made for the run, and keeps
 *   the answer for the whole run: true → the new look; false (not landed yet, or failed) → today's effect, until the
 *   run ends. No texture is swapped under pooled sprites mid-run, and no effect is ever blank.
 * - Failure: one `console.warn` per page, today's effects.
 *
 * NR-2: the image URLs are Vite `?url` imports (no `location.origin`); nothing is saved (NR-1).
 */

/** The JSON the tool writes next to each atlas image. */
export interface FxAtlasMeta {
  readonly family: string;
  readonly image: string;
  readonly imageSha: string;
  readonly sourcesHash: string;
  readonly sources: readonly string[];
  readonly chromium: string;
  readonly width: number;
  readonly height: number;
  readonly frames: Readonly<Record<string, FxFrame>>;
}

/** One family found in `./atlas/`: its JSON and its image's URL. */
export interface FxAtlasEntry {
  readonly family: string;
  readonly meta: FxAtlasMeta;
  readonly url: string;
}

/**
 * Review L1, Story 9.23: the downloads have no XHR timeout (a fixed 12 s one made Slow 4G download every atlas twice:
 * the loader retries a timed-out request from zero); `watchDownload` fails one when it stops moving
 * (`DOWNLOAD_TIMES`), on page timers, so it settles even when the Boot scene (and its loader's listeners) is gone. A
 * download whose progress can't be read and that nothing settled fails this long after it started.
 */
export const FX_ATLAS_SETTLE_MS = DOWNLOAD_TIMES.firstByteMs;
/** The atlas texture of a family. */
export const fxTextureKey = (family: string): string => `fx_${family}`;
/** The loader's temporary texture of a family's image (removed when the atlas texture is made). */
export const fxSourceKey = (family: string): string => `fx_${family}_src`;

const baseName = (path: string): string => (path.split("/").pop() ?? path).replace(/\.[^.]+$/, "");

/** Pairs each `<family>.json` with its `<family>.webp` URL (pure; sorted by family). A JSON without its image is skipped. */
export function catalogueOf(metas: Readonly<Record<string, FxAtlasMeta>>, urls: Readonly<Record<string, string>>): FxAtlasEntry[] {
  const byName = new Map<string, string>();
  for (const [p, u] of Object.entries(urls)) byName.set(baseName(p), u);
  const out: FxAtlasEntry[] = [];
  for (const [p, meta] of Object.entries(metas)) {
    const family = baseName(p);
    const url = byName.get(family);
    if (url) out.push({ family, meta, url });
  }
  return out.sort((a, b) => (a.family < b.family ? -1 : a.family > b.family ? 1 : 0));
}

const metas = import.meta.glob<FxAtlasMeta>("./atlas/*.json", { eager: true, import: "default" });
const urls = import.meta.glob<string>("./atlas/*.webp", { eager: true, query: "?url", import: "default" });
let catalogue: readonly FxAtlasEntry[] = catalogueOf(metas, urls);
/** Review N1: the catalogue by family (built once; lookups without a closure). */
let byFamily = new Map<string, FxAtlasEntry>(catalogue.map((e) => [e.family, e]));
let families: readonly string[] = catalogue.map((e) => e.family);

/** idle: not asked yet; loading; ready: the image is in (on the loader's texture until taken); failed: it won't come. */
export type FxAtlasState = "idle" | "loading" | "ready" | "failed";
interface Slot {
  state: FxAtlasState;
  image: HTMLImageElement | null;
}
const slots = new Map<string, Slot>();
let warned = false;

const slotOf = (family: string): Slot => {
  let s = slots.get(family);
  if (!s) slots.set(family, (s = { state: "idle", image: null }));
  return s;
};

/** The families shipped in this build (sorted). */
export function fxFamilies(): readonly string[] {
  return families;
}

export function fxAtlasState(family: string): FxAtlasState {
  return byFamily.has(family) ? slotOf(family).state : "failed";
}

function fail(family: string, why: string): void {
  slotOf(family).state = "failed";
  if (warned) return;
  warned = true;
  console.warn(`effects atlas "${family}" did not load (${why}): today's effects are drawn (Story 9.6)`);
}

function settle(textures: Phaser.Textures.TextureManager, family: string, ok: boolean): void {
  const s = slotOf(family);
  if (s.state !== "loading") return;
  if (ok) s.state = "ready";
  else {
    if (textures.exists(fxSourceKey(family))) textures.remove(fxSourceKey(family));
    fail(family, "download failed");
  }
}

/**
 * Starts every family's image download once per page (a family under way, done or failed is skipped). `start`: false
 * from a `preload` (the scene manager runs the loader there); true from `create` (a background download). Success is
 * heard on the game's texture manager (it outlives the scene), failure on the scene's loader: an error, or the queue
 * ending without the texture (an image that doesn't decode). Mirrors `streetPropsAtlas.ts › loadStreetProps`.
 */
export function loadFxAtlases(scene: Phaser.Scene, start = true): void {
  const textures = scene.textures;
  const asked: string[] = [];
  for (const e of catalogue) {
    const s = slotOf(e.family);
    if (s.state !== "idle") continue;
    s.state = "loading";
    asked.push(e.family);
    const family = e.family;
    textures.once(`addtexture-${fxSourceKey(family)}`, () => {
      // landed after the settle timer failed it: drop the loader's copy (today's effects stay for the page)
      if (slotOf(family).state === "failed") textures.remove(fxSourceKey(family));
      else settle(textures, family, true);
    });
    scene.load.image(fxSourceKey(family), e.url, { responseType: "blob", timeout: 0 }); // 9.23: no fixed clock (the watch)
    // review L1: settles even when Boot is gone; 9.23: fails only a download that stopped moving
    watchDownload(loaderFile(scene.load, fxSourceKey(family)), () => slotOf(family).state !== "loading", () => settle(textures, family, false));
  }
  if (asked.length === 0) return;
  scene.load.on("loaderror", (file: { key?: string }) => {
    for (const f of asked) if (file.key === fxSourceKey(f)) settle(textures, f, false);
  });
  scene.load.once("complete", () => {
    for (const f of asked) settle(textures, f, textures.exists(fxSourceKey(f)));
  });
  if (start) scene.load.start();
}

/**
 * The per-run decision (B2): true when the family's atlas texture `fx_<family>` exists or can be made now from the
 * landed image; false while it is downloading, when it failed, or when this build has no such family. Call it ONCE
 * per view per run (at the view's creation) and keep the answer. A texture that failed to be made and became the
 * Story 13.10a placeholder (1 × 1, nothing on screen) is not ready: the family fails (one warning), today's effects.
 */
export function fxAtlasReady(scene: Phaser.Scene, family: string): boolean {
  const key = fxTextureKey(family);
  if (scene.textures.exists(key)) return usableAtlas(family, scene.textures.get(key));
  const e = byFamily.get(family);
  if (!e) return false;
  const s = slotOf(family);
  if (!s.image) {
    if (s.state !== "ready" || !scene.textures.exists(fxSourceKey(family))) return false;
    const src = scene.textures.get(fxSourceKey(family)).getSourceImage();
    scene.textures.remove(fxSourceKey(family));
    if (typeof HTMLImageElement !== "undefined" && src instanceof HTMLImageElement && src.naturalWidth === e.meta.width && src.naturalHeight === e.meta.height) s.image = src;
    else {
      fail(family, "the image is not the atlas's size");
      return false;
    }
  }
  const image = s.image;
  const canvas = document.createElement("canvas");
  canvas.width = e.meta.width;
  canvas.height = e.meta.height;
  const tex = addGeneratedTexture(
    scene,
    key,
    canvas,
    (g) => g.drawImage(image, 0, 0),
    (t) => {
      for (const [name, f] of Object.entries(e.meta.frames)) t.add(name, 0, f.x, f.y, f.w, f.h);
    },
  );
  if (tex) return usableAtlas(family, tex);
  return scene.textures.exists(key) && usableAtlas(family, scene.textures.get(key));
}

/** 13.10a L3: false (and the family failed, one warning) when `tex` is a placeholder; true otherwise. */
function usableAtlas(family: string, tex: object): boolean {
  if (!isPlaceholderTexture(tex)) return true;
  if (slotOf(family).state !== "failed") fail(family, "its texture could not be made");
  return false;
}

/**
 * A frame of a family's atlas (its rectangle, crop offset and page size: `cropOrigin`), or null. No allocation, but a
 * view looks its frames up once, at its creation, and keeps them (review N1).
 */
export function fxFrame(family: string, name: string): FxFrame | null {
  return byFamily.get(family)?.meta.frames[name] ?? null;
}

/** Story 9.7e: the URL of a family's atlas image (the DOM shop cuts its pictures from it), or null when not shipped. */
export function fxAtlasUrl(family: string): string | null {
  return byFamily.get(family)?.url ?? null;
}

/** Tests: a fake catalogue (null = the build's), and back to a fresh page. */
export function setFxCatalogueForTests(c: readonly FxAtlasEntry[] | null): void {
  catalogue = c ? [...c].sort((a, b) => (a.family < b.family ? -1 : a.family > b.family ? 1 : 0)) : catalogueOf(metas, urls);
  byFamily = new Map(catalogue.map((e) => [e.family, e]));
  families = catalogue.map((e) => e.family);
  slots.clear();
  warned = false;
}
