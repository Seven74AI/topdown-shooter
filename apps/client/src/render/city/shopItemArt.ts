import type * as Phaser from "phaser";
import { fxAtlasReady, fxAtlasUrl, fxFrame, fxTextureKey } from "../fx/fxAtlases";
import { CONSUMABLE_ICON_FRAMES, CONSUMABLE_ICON_TEXTURE } from "./consumableIcons";
import { GEAR_ICON_FRAMES, GEAR_ICON_TEXTURE } from "./gearIcons";
import { SHOP_ART_CONSUMABLES, SHOP_ART_FAMILY, SHOP_ART_GEAR, shopItemFrame } from "./shopArtFrames";

/**
 * Story 9.7e (designer pick S1 "Field plates", 2026-11-29): where the shop's relit pictures are used.
 *
 * ONE source: the offline `shop` atlas (`render/fx/atlas/shop.{webp,json}`, `npm run art:fx -- shop`, frames from
 * `shopArtFrames.ts`). The Boot scene downloads it with every FX family (`loadFxAtlases`, no wait).
 *
 *  - **DOM shop:** `shopArtUrl(frame)` cuts a frame out of the atlas image into a PNG data URL, once per frame (cached).
 *    The image is fetched on the first shop open (`loadShopArt`; normally from the HTTP cache: Boot fetched it). While
 *    it loads the art box stays empty for a moment; if it fails, the shop shows today's icons (`shopArtState` "failed").
 *  - **HUD:** `hudItemArt(scene)` is the per-run switch (Story 9.6 B2): called once when the HUD scene is made, it picks
 *    the `fx_shop` texture and frame tables when the atlas is ready, else today's GR6 / CI4 atlases. No texture swap
 *    mid-run, never a blank icon. `fitIcon` fits a frame of either kind in a square box (atlas frames are cropped to the
 *    object, so not square), reading the image's own frame: no allocation.
 *
 * NR-1: nothing saved. NR-2: the image URL is the Vite `?url` import, never `location.origin`.
 */

export type ShopArtState = "idle" | "loading" | "ready" | "failed";
let state: ShopArtState = "idle";
let image: HTMLImageElement | null = null;
const listeners = new Set<() => void>();
const urls = new Map<string, string | null>();

function settle(next: ShopArtState): void {
  state = next;
  for (const l of [...listeners]) l();
}

/** Starts fetching the atlas image once per page; "failed" at once (today's icons) without a browser image or a `shop` atlas. */
export function loadShopArt(): void {
  if (state !== "idle") return;
  const url = typeof Image === "undefined" ? null : fxAtlasUrl(SHOP_ART_FAMILY);
  if (!url) {
    settle("failed");
    return;
  }
  state = "loading";
  const im = new Image();
  im.decoding = "async";
  im.onload = () => {
    image = im;
    settle("ready");
  };
  im.onerror = () => {
    console.warn("shop pictures did not load: today's icons are shown (Story 9.7e)");
    settle("failed");
  };
  im.src = url;
}

export function shopArtState(): ShopArtState {
  return state;
}

/** Calls `fn` when the image lands or fails; returns the unsubscribe. */
export function onShopArt(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** The picture of `frame` as a data URL (cut once, cached), or null: no such frame, or the image is not in yet. */
export function shopArtUrl(frame: string | null): string | null {
  if (frame === null || state !== "ready" || !image) return null;
  const hit = urls.get(frame);
  if (hit !== undefined) return hit;
  const f = fxFrame(SHOP_ART_FAMILY, frame);
  let out: string | null = null;
  if (f) {
    const c = document.createElement("canvas");
    c.width = f.w;
    c.height = f.h;
    const g = c.getContext("2d");
    if (g) {
      g.drawImage(image, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h);
      out = c.toDataURL("image/png");
    }
  }
  urls.set(frame, out);
  return out;
}

/** The HUD's gear and consumable icon textures and frames for this run. */
export interface HudItemArt {
  readonly photo: boolean;
  readonly gearTexture: string;
  readonly gearFrames: Readonly<Record<string, string>>;
  readonly consTexture: string;
  readonly consFrames: Readonly<Record<string, string>>;
}

const frameTable = (ids: readonly string[]): Readonly<Record<string, string>> => Object.freeze(Object.fromEntries(ids.map((id) => [id, shopItemFrame(id) as string])));
const PHOTO_GEAR = frameTable(SHOP_ART_GEAR);
const PHOTO_CONS = frameTable(SHOP_ART_CONSUMABLES);
const TODAY: HudItemArt = Object.freeze({ photo: false, gearTexture: GEAR_ICON_TEXTURE, gearFrames: GEAR_ICON_FRAMES, consTexture: CONSUMABLE_ICON_TEXTURE, consFrames: CONSUMABLE_ICON_FRAMES });
const PHOTO: HudItemArt = Object.freeze({ photo: true, gearTexture: fxTextureKey(SHOP_ART_FAMILY), gearFrames: PHOTO_GEAR, consTexture: fxTextureKey(SHOP_ART_FAMILY), consFrames: PHOTO_CONS });

/** The per-run choice (B2): call once at the HUD scene's creation and keep it for the run. */
export function hudItemArt(scene: Phaser.Scene): HudItemArt {
  return fxAtlasReady(scene, SHOP_ART_FAMILY) ? PHOTO : TODAY;
}

/** The S1 consumable picture's box on the HUD disc (CSS px; the page's `hudStrip`: 34 px in the r 26 disc). */
export const HUD_CONS_PHOTO_CSS_PX = 34;

/** Scales `img` (centre origin) so its current frame fits a `box` × `box` square, keeping its shape (the page's `drawObj`). */
export function fitIcon<T extends Phaser.GameObjects.Image>(img: T, box: number): T {
  const w = img.frame.width || 1;
  const h = img.frame.height || 1;
  return img.setOrigin(0.5, 0.5).setScale(Math.min(box / w, box / h));
}

/** Tests: back to a fresh page. */
export function resetShopArtForTests(): void {
  state = "idle";
  image = null;
  urls.clear();
  listeners.clear();
}
