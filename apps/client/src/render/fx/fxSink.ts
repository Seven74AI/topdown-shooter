/**
 * Story 9.17: where a pure atlas layout puts its sprites (the proposal page's `sprite()`): frame index `f` (the
 * family's frame list), centre (x, y) m, width `w` m of the FULL page canvas, height `h` m (< 0: the canvas's aspect),
 * rotation, alpha. The game's sink is `FrameLayer` (Phaser images); tests use `DrawRecorder`.
 */
export interface FxSink {
  put(f: number, x: number, y: number, w: number, h: number, rot: number, alpha: number): void;
}

/** A sink that records what was put (tests and the pure checks). Grows; not for the game's frame loop. */
export class DrawRecorder implements FxSink {
  readonly items: {
    f: number;
    x: number;
    y: number;
    w: number;
    h: number;
    rot: number;
    alpha: number;
  }[] = [];
  put(f: number, x: number, y: number, w: number, h: number, rot: number, alpha: number): void {
    if (alpha <= 0.003) return;
    this.items.push({ f, x, y, w, h, rot, alpha });
  }
  clear(): void {
    this.items.length = 0;
  }
}

/** A sink that drops everything (a layer a test doesn't look at). */
export const NO_SINK: FxSink = { put: () => undefined };
