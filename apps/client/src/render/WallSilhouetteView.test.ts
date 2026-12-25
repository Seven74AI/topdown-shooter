import { describe, expect, it, vi } from "vitest";

vi.mock("phaser", () => ({ TintModes: { FILL: 1 } }));

import { WallSilhouetteView } from "./WallSilhouetteView";
import { phaserFrame } from "./city/phaserFrame.testkit";

/** A body half behind a wall, its picture whole in the sheet or only a part of it; the silhouette's crop. */
function crop(trim: boolean, rotation: number, flipY = false): { shown: number; crop: number[]; tall: number } {
  let at: number[] = [];
  let tall = 0;
  const sil: unknown = new Proxy({ texture: { key: "sheet" }, frame: { name: "pic" } } as Record<string, unknown>, {
    get: (t, k: string) => (k in t ? t[k] : (...a: number[]) => (k === "setCrop" && (at = a), k === "setDisplaySize" && (tall = a[1] as number), sil)),
  });
  const v = new WallSilhouetteView({ add: { image: () => sil } } as never, 4);
  const wall = { visible: true, x: 10, y: 10, originX: 0.5, originY: 1, displayWidth: 4, displayHeight: 1.6, frame: { name: "wall" } };
  const img = { visible: true, x: 10, y: 9.2, rotation, flipY, displayWidth: 2.45, displayHeight: 2.45, originX: 0.5, originY: 0.5, texture: { key: "sheet" }, frame: phaserFrame(238, trim ? [38, 64, 166, 110] : null) };
  v.update([wall] as never, [{ img, color: 0xff0000, r: 0.35 }] as never, 1, 0, false);
  return { shown: v.shown, crop: at, tall };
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
  it("Story 15.8: a mirrored body is cut at the same place on the screen: its picture upside down, the cut measured from the other edge", () => {
    for (const r of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const [a, b] = [crop(true, r), crop(true, r, true)];
      expect([a.tall, b.tall]).toEqual([2.45, -2.45]);
      const [x, y, w, h] = a.crop as [number, number, number, number];
      expect(b.crop[0]).toBeCloseTo(x, 5);
      expect(b.crop[1]).toBeCloseTo(238 - y - h, 5);
      expect(b.crop.slice(2)).toEqual([w, h]);
    }
    expect(crop(true, 0).crop).not.toEqual(crop(true, 0, true).crop); // (it is cut off on one side only)
  });
});
