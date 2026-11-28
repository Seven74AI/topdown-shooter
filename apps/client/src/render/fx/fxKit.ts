import * as Phaser from "phaser";
import { PoolCore } from "./fxKitCore";

export { BLOOD, FX_WIND, FxRand, KEY_LIGHT, cropOrigin, fxRand, halfCap, PoolCore, type FxFrame } from "./fxKitCore";

/** The blends an effect sprite uses (Phaser 4 `BlendModes`). */
export type FxBlend = "normal" | "add";

/**
 * Story 9.6 (AC 5): a fixed pool of effect images for the photoreal effects (9.16–9.22). Images are made up front
 * (`eager`) or lazily up to `cap`; `take()` gives a hidden-to-visible image, reusing the OLDEST live one when the pool
 * is full (`PoolCore`), with no closure, no tween config and no new object after the pool is full. The caller sets the
 * frame, place, scale, alpha per frame (views animate in their own `update`, by time, not with tweens).
 */
export class SpritePool {
  private readonly core: PoolCore;
  private readonly images: Phaser.GameObjects.Image[] = [];
  private readonly blendMode: Phaser.BlendModes;

  constructor(
    private readonly scene: Phaser.Scene,
    cap: number,
    private readonly texture: string,
    private readonly depth: number,
    blend: FxBlend = "normal",
    eager = false,
  ) {
    this.core = new PoolCore(cap);
    this.blendMode = blend === "add" ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL;
    if (eager) for (let i = 0; i < cap; i++) this.make();
  }

  get cap(): number {
    return this.core.cap;
  }
  /** Images in use. */
  get live(): number {
    return this.core.live;
  }
  /** Images made so far (≤ cap). */
  get made(): number {
    return this.images.length;
  }

  private make(): Phaser.GameObjects.Image {
    const img = this.scene.add.image(0, 0, this.texture).setDepth(this.depth).setBlendMode(this.blendMode).setVisible(false);
    this.images.push(img);
    return img;
  }

  /** The slot of the image the last `take` returned (for `release`; index into `all`). */
  lastSlot = -1;

  /** A pool image, visible, at full alpha, frame `frame` (the oldest live one is reused when the pool is full). */
  take(frame: string): Phaser.GameObjects.Image {
    const slot = this.core.take();
    const img = slot < this.images.length ? (this.images[slot] as Phaser.GameObjects.Image) : this.make();
    this.lastSlot = slot;
    img.setFrame(frame).setAlpha(1).setVisible(true);
    return img;
  }

  /** Frees one image (hidden). */
  release(slot: number): void {
    if (!this.core.isLive(slot)) return;
    this.core.release(slot);
    this.images[slot]?.setVisible(false);
  }

  /** Every image hidden and free (a run ends, the view is reset). */
  releaseAll(): void {
    this.core.releaseAll();
    for (const img of this.images) img.setVisible(false);
  }

  /** The images made so far (a view's per-frame loop over them: index = slot). */
  get all(): readonly Phaser.GameObjects.Image[] {
    return this.images;
  }

  /** True when slot `i` is in use. */
  isLive(i: number): boolean {
    return this.core.isLive(i);
  }

  destroy(): void {
    for (const img of this.images) img.destroy();
    this.images.length = 0;
  }
}
