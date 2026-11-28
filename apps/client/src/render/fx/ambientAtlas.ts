import type * as Phaser from "phaser";
import { fxFrame, fxTextureKey } from "./fxAtlases";
import { cropOrigin } from "./fxKitCore";

/**
 * Story 9.20: helpers for the `ambient` FX atlas (event smoke / dust / flare / stampede arrow, the Ruins' falls, place
 * dust, rain; `docs/art/photoreal-5/src/atlas/ambient.atlas.ts`). A view decides ONCE, at its creation, with
 * `fxAtlasReady(scene, AMBIENT)`, and makes its pooled images here (frames looked up then, never per frame).
 */
export const AMBIENT = "ambient";
const origin = { x: 0.5, y: 0.5 };

/** A hidden image of frame `frame`, its cropped picture placed where the full (uncropped) picture would sit. */
export function ambientImage(scene: Phaser.Scene, frame: string, depth: number): Phaser.GameObjects.Image {
  const img = scene.add.image(0, 0, fxTextureKey(AMBIENT), frame).setDepth(depth).setVisible(false);
  const f = fxFrame(AMBIENT, frame);
  if (f) {
    cropOrigin(f, origin);
    img.setOrigin(origin.x, origin.y);
  }
  return img;
}

/** Scale factors (cropped / full picture) of a frame: `w × fx`, `h × fy` is the display size of a full w × h m picture. */
export function cropScale(frame: string, out: { x: number; y: number }): { x: number; y: number } {
  const f = fxFrame(AMBIENT, frame);
  out.x = f && f.sw > 0 ? f.w / f.sw : 1;
  out.y = f && f.sh > 0 ? f.h / f.sh : 1;
  return out;
}

/** Sizes `img` (frame `frame`) so its FULL picture is `w` × `h` m. Looks the frame up: prefer `cropScale` once + setDisplaySize per frame in hot loops. */
export function fullSize(img: Phaser.GameObjects.Image, frame: string, w: number, h: number): void {
  const f = fxFrame(AMBIENT, frame);
  if (f && f.sw > 0 && f.sh > 0) img.setDisplaySize((w * f.w) / f.sw, (h * f.h) / f.sh);
  else img.setDisplaySize(w, h);
}
