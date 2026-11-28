import type * as Phaser from "phaser";
import { fxFrame } from "./fxAtlases";
import { cropOrigin, type FxFrame } from "./fxKitCore";

/**
 * Story 9.19: one pooled image of an FX atlas that remembers its frame (the frame, the crop origin and the size
 * ratios are set only when the frame changes) and is sized for the FULL page canvas (`show(…, wM, hM)`: the size the
 * uncropped picture would have on the street), so a cropped frame sits and turns exactly as the page drew it.
 * No allocation after construction.
 */
export class FrameImage {
  private frame = "";
  private kw = 1;
  private kh = 1;
  private readonly o = { x: 0.5, y: 0.5 };

  constructor(
    readonly img: Phaser.GameObjects.Image,
    private readonly family: string,
  ) {}

  /** Shows frame `name` at (x, y), `wM` × `hM` metres for the full page canvas, turned `rot`, alpha `a`. */
  show(name: string, x: number, y: number, wM: number, hM: number, rot: number, a: number): Phaser.GameObjects.Image {
    const img = this.img;
    if (name !== this.frame) {
      this.frame = name;
      img.setFrame(name);
      const m: FxFrame | null = fxFrame(this.family, name);
      if (m) {
        cropOrigin(m, this.o);
        img.setOrigin(this.o.x, this.o.y);
        this.kw = m.sw > 0 ? m.w / m.sw : 1;
        this.kh = m.sh > 0 ? m.h / m.sh : 1;
      } else {
        img.setOrigin(0.5, 0.5);
        this.kw = 1;
        this.kh = 1;
      }
    }
    img.setPosition(x, y).setDisplaySize(wM * this.kw, hM * this.kh).setRotation(rot).setAlpha(a > 1 ? 1 : a);
    if (!img.visible) img.setVisible(true);
    return img;
  }

  hide(): void {
    if (this.img.visible) this.img.setVisible(false);
  }

  get visible(): boolean {
    return this.img.visible;
  }

  destroy(): void {
    this.img.destroy();
  }
}
