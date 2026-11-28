import * as Phaser from "phaser";
import { cropOrigin, type FxFrame } from "./fx/fxKitCore";
import { PartsCore, type PartSample, type PartSpec } from "./fxParts";

/**
 * Story 9.16: frames of an effects atlas grouped into sets (a flash's 3 frames, a sweep's 4, 3 pool shapes), looked up
 * ONCE when a view is made (9.6 › FX 8: never per event). Each frame keeps its display origin: the full picture's
 * anchor (`ax, ay` as fractions of the uncropped page canvas; the centre by default, `cropOrigin`) and its page size,
 * so a part sized in metres for the full picture draws its cropped frame exactly where the full one would be.
 */
export interface FrameSet {
  readonly names: readonly string[];
  readonly ox: Float32Array;
  readonly oy: Float32Array;
  /** Page canvas size (px) per frame. */
  readonly sw: Float32Array;
  readonly sh: Float32Array;
}

const tmp = { x: 0.5, y: 0.5 };
/** The display origin of a cropped frame whose full picture's anchor is (ax, ay) (fractions of the page canvas). */
export function anchorOrigin(f: FxFrame, ax: number, ay: number, out: { x: number; y: number }): { x: number; y: number } {
  if (ax === 0.5 && ay === 0.5) return cropOrigin(f, out);
  out.x = f.w > 0 ? (ax * f.sw - f.ox) / f.w : ax;
  out.y = f.h > 0 ? (ay * f.sh - f.oy) / f.h : ay;
  return out;
}

/** A set from atlas frames (null when any is missing: the caller then keeps today's look). */
export function frameSet(lookup: (name: string) => FxFrame | null, names: readonly string[], ax = 0.5, ay = 0.5): FrameSet | null {
  const n = names.length;
  const set: FrameSet = { names, ox: new Float32Array(n), oy: new Float32Array(n), sw: new Float32Array(n), sh: new Float32Array(n) };
  for (let i = 0; i < n; i++) {
    const f = lookup(names[i] as string);
    if (!f) return null;
    anchorOrigin(f, ax, ay, tmp);
    set.ox[i] = tmp.x;
    set.oy[i] = tmp.y;
    set.sw[i] = f.sw;
    set.sh[i] = f.sh;
  }
  return set;
}

/**
 * Pooled images of one texture, depth and blend, driven by `PartsCore`: `spawn` takes a slot (the oldest live one
 * when full), `update(now)` samples every live part, writes its image and frees the finished ones. Images are made
 * lazily up to the cap and never destroyed before the view is. No allocation per event or per frame.
 */
export class FxPartsView {
  readonly core: PartsCore;
  private readonly images: Phaser.GameObjects.Image[] = [];
  /** Frame shown per slot (set × 256 + frame), −1 = none: `setFrame` only on a change. */
  private readonly shown: Int32Array;
  private readonly s: PartSample = { x: 0, y: 0, w: 0, h: 0, rot: 0, alpha: 0, frame: 0 };
  private readonly blend: Phaser.BlendModes;
  /** Tint per slot (0xffffff = none). */
  private readonly tint: Int32Array;

  constructor(
    private readonly scene: Phaser.Scene,
    cap: number,
    private readonly texture: string,
    private readonly depth: number,
    add: boolean,
    private readonly sets: readonly FrameSet[],
  ) {
    this.core = new PartsCore(Math.max(1, cap));
    this.shown = new Int32Array(this.core.cap).fill(-1);
    this.tint = new Int32Array(this.core.cap).fill(0xffffff);
    this.blend = add ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL;
  }

  get cap(): number {
    return this.core.cap;
  }
  get live(): number {
    return this.core.live;
  }
  /** Images made so far. */
  get made(): number {
    return this.images.length;
  }
  /** Frame set `i` (its page sizes: a part sized by its picture). */
  frames(i: number): FrameSet {
    return this.sets[i] as FrameSet;
  }
  /** Image of slot `i` (tests, the browser checks). */
  image(i: number): Phaser.GameObjects.Image | undefined {
    return this.images[i];
  }

  /** A part from `spec` at `now` (tint: a multiply tint for the whole part, 0xffffff = none). Returns its slot. */
  spawn(spec: PartSpec, now: number, tint = 0xffffff): number {
    const i = this.core.spawn(spec, now);
    if (i >= this.images.length) {
      const set = this.sets[spec.set] as FrameSet;
      const img = this.scene.add.image(0, 0, this.texture, set.names[0]).setDepth(this.depth).setBlendMode(this.blend).setVisible(false);
      this.images.push(img);
    }
    const img = this.images[i] as Phaser.GameObjects.Image;
    if (this.tint[i] !== tint) {
      this.tint[i] = tint;
      if (tint === 0xffffff) img.clearTint();
      else img.setTint(tint);
    }
    this.shown[i] = -1;
    this.draw(i, now);
    return i;
  }

  private draw(i: number, now: number): void {
    const img = this.images[i] as Phaser.GameObjects.Image;
    const s = this.core.sample(i, now, this.s);
    if (s.alpha <= 0.003) {
      if (img.visible) img.setVisible(false);
      return;
    }
    const setIx = this.core.set[i] as number;
    const set = this.sets[setIx] as FrameSet;
    const last = set.names.length - 1;
    const fi = s.frame > last ? last : s.frame;
    const key = setIx * 256 + fi;
    if (this.shown[i] !== key) {
      this.shown[i] = key;
      img.setFrame(set.names[fi] as string);
      img.setOrigin(set.ox[fi] as number, set.oy[fi] as number);
    }
    img
      .setPosition(s.x, s.y)
      .setScale(s.w / (set.sw[fi] as number), s.h / (set.sh[fi] as number))
      .setRotation(s.rot)
      .setAlpha(s.alpha > 1 ? 1 : s.alpha);
    if (!img.visible) img.setVisible(true);
  }

  /** Once per frame: draws every live part and frees the finished ones. */
  update(now: number): void {
    const c = this.core;
    for (let i = 0; i < c.created; i++) {
      if (!c.isLive(i)) continue;
      if (c.done(i, now)) {
        c.release(i);
        (this.images[i] as Phaser.GameObjects.Image).setVisible(false);
        continue;
      }
      this.draw(i, now);
    }
  }

  /** Visible images (tests, the browser check). */
  get visibleCount(): number {
    let n = 0;
    for (const img of this.images) if (img.visible) n++;
    return n;
  }

  releaseAll(): void {
    this.core.releaseAll();
    for (const img of this.images) img.setVisible(false);
  }

  destroy(): void {
    for (const img of this.images) img.destroy();
    this.images.length = 0;
  }
}
