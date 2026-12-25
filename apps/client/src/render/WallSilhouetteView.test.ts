import { describe, expect, it, vi } from "vitest";

vi.mock("phaser", () => ({ TintModes: { FILL: 1 } }));

import { WallSilhouetteView } from "./WallSilhouetteView";
import { phaserFrame } from "./city/phaserFrame.testkit";

/** A body half behind a wall, its picture whole in the sheet or only a part of it; the silhouette's crop. */
function crop(trim: boolean, rotation: number): { shown: number; crop: number[] } {
  let at: number[] = [];
  const sil: unknown = new Proxy({ texture: { key: "sheet" }, frame: { name: "pic" } } as Record<string, unknown>, {
    get: (t, k: string) => (k in t ? t[k] : (...a: number[]) => (k === "setCrop" && (at = a), sil)),
  });
  const v = new WallSilhouetteView({ add: { image: () => sil } } as never, 4);
  const wall = { visible: true, x: 10, y: 10, originX: 0.5, originY: 1, displayWidth: 4, displayHeight: 1.6, frame: { name: "wall" } };
  const img = { visible: true, x: 10, y: 9.2, rotation, displayWidth: 2.45, displayHeight: 2.45, originX: 0.5, originY: 0.5, texture: { key: "sheet" }, frame: phaserFrame(238, trim ? [38, 64, 166, 110] : null) };
  v.update([wall] as never, [{ img, color: 0xff0000, r: 0.35 }] as never, 1, 0, false);
  return { shown: v.shown, crop: at };
}

describe("the silhouette behind a wall", () => {
  it("review of choice 27 B, M2: a picture of which only a part lies in the sheet is cut like the whole square, whichever way it is turned", () => {
    for (const r of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const whole = crop(false, r);
      expect(whole.shown).toBe(1);
      expect(Math.max(whole.crop[2] as number, whole.crop[3] as number)).toBeCloseTo(238, 5); // the wall is wider than he is
      expect(crop(true, r)).toEqual(whole);
    }
  });
});
