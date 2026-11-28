import * as Phaser from "phaser";
import { cropOrigin, type FxFrame } from "./fxKitCore";
import type { FxSink } from "./fxSink";

/**
 * Story 9.17: one layer of an atlas look (one depth, one blend), filled in order every frame through the `FxSink`
 * interface the pure layouts write to (`render/fireLook.ts`). Images are made lazily up to `cap` (a peak makes them
 * once; later frames reuse them: no allocation after the peak), each showing a frame of the family's atlas. Sizes are
 * given for the FULL page canvas (the proposal page's `sprite()`); a cropped frame is scaled to its share of it and
 * placed with `cropOrigin` (9.15 B8), so it sits exactly where the uncropped picture would. `h < 0` keeps the page
 * canvas's aspect.
 */
export class FrameLayer implements FxSink {
  private readonly imgs: Phaser.GameObjects.Image[] = [];
  /** Per image: the frame index shown (-1: hidden). */
  private shown: Int16Array;
  /** Per image: the page height (m) it was last drawn at (browser checks: a cropped image's own size is smaller). */
  private pageH: Float32Array;
  private used = 0;
  private readonly o = { x: 0.5, y: 0.5 };
  private readonly blend: Phaser.BlendModes;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly texture: string,
    private readonly names: readonly string[],
    private readonly meta: readonly (FxFrame | null)[],
    private readonly depth: number,
    add: boolean,
    readonly cap: number,
  ) {
    this.blend = add ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL;
    this.shown = new Int16Array(Math.min(cap, 16)).fill(-1);
    this.pageH = new Float32Array(this.shown.length);
  }

  /** Images drawn this frame so far. */
  get count(): number {
    return this.used;
  }

  /** Images visible after the last `end()` (tests, browser checks). */
  get visible(): number {
    let n = 0;
    for (let i = 0; i < this.imgs.length; i++) if ((this.shown[i] as number) >= 0) n++;
    return n;
  }

  /** Image `i`'s page height (m) when last drawn. */
  pageHeight(i: number): number {
    return (this.pageH[i] as number) || 0;
  }

  /** The images made so far (browser checks read their places). */
  get images(): readonly Phaser.GameObjects.Image[] {
    return this.imgs;
  }

  put(f: number, x: number, y: number, w: number, h: number, rot: number, alpha: number): void {
    if (alpha <= 0.003 || this.used >= this.cap) return;
    const m = this.meta[f];
    if (!m) return;
    const i = this.used++;
    if (i >= this.imgs.length) {
      if (i >= this.shown.length) {
        const s = new Int16Array(Math.min(this.cap, this.shown.length * 2)).fill(-1);
        s.set(this.shown);
        this.shown = s;
        const h = new Float32Array(s.length);
        h.set(this.pageH);
        this.pageH = h;
      }
      this.imgs.push(this.scene.add.image(0, 0, this.texture, this.names[f]).setDepth(this.depth).setBlendMode(this.blend).setVisible(false));
    }
    const img = this.imgs[i] as Phaser.GameObjects.Image;
    const was = this.shown[i] as number;
    if (was !== f) {
      img.setFrame(this.names[f] as string);
      cropOrigin(m, this.o);
      img.setOrigin(this.o.x, this.o.y);
      if (was < 0) img.setVisible(true);
      this.shown[i] = f;
    }
    const hh = h < 0 ? (w * m.sh) / m.sw : h;
    this.pageH[i] = hh;
    img
      .setPosition(x, y)
      .setDisplaySize((w * m.w) / m.sw, (hh * m.h) / m.sh)
      .setRotation(rot)
      .setAlpha(alpha > 1 ? 1 : alpha);
  }

  /** Hides the images not used this frame and starts the next. */
  end(): void {
    for (let i = this.used; i < this.imgs.length; i++) {
      if ((this.shown[i] as number) < 0) continue;
      (this.imgs[i] as Phaser.GameObjects.Image).setVisible(false);
      this.shown[i] = -1;
    }
    this.used = 0;
  }

  destroy(): void {
    for (const img of this.imgs) img.destroy();
    this.imgs.length = 0;
  }
}
