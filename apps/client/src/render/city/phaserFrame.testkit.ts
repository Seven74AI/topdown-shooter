// @ts-expect-error Phaser's source has no types of its own
import FrameSource from "../../../../../node_modules/phaser/src/textures/Frame.js";

/** What a view may read of a frame. */
export interface PhaserFrame {
  readonly name: string;
  readonly width: number;
  readonly height: number;
  readonly realWidth: number;
  readonly realHeight: number;
  readonly cutWidth: number;
  setTrim(w: number, h: number, x: number, y: number, dw: number, dh: number): this;
}
/** Phaser's own `Frame` (it needs no browser), so that a test sees what a trimmed one really says. */
const Frame = FrameSource as new (texture: unknown, name: string, source: number, x: number, y: number, w: number, h: number) => PhaserFrame;

export const newPhaserFrame = (name: string, x: number, y: number, w: number, h: number): PhaserFrame => new Frame({ source: [{ width: 512, height: 512, glTexture: null }] }, name, 0, x, y, w, h);
/** A square picture `n` px wide: whole in its sheet, or only its part `box` (x, y, w, h). */
export function phaserFrame(n: number, box: readonly [number, number, number, number] | null, name = "pic"): PhaserFrame {
  if (!box) return newPhaserFrame(name, 0, 0, n, n);
  const [x, y, w, h] = box;
  return newPhaserFrame(name, 0, 0, w, h).setTrim(n, n, x, y, w, h);
}
