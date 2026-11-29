import { afterEach, describe, expect, it } from "vitest";
import type * as Phaser from "phaser";
import { CONSUMABLE_ICON_FRAMES, CONSUMABLE_ICON_TEXTURE } from "./consumableIcons";
import { GEAR_ICON_FRAMES, GEAR_ICON_TEXTURE } from "./gearIcons";
import { fitIcon, hudItemArt, loadShopArt, resetShopArtForTests, shopArtState, shopArtUrl } from "./shopItemArt";
import { rowsBelow } from "../../ui/ShopScreen";

/** A fake image: just the parts `fitIcon` touches. */
function img(w: number, h: number) {
  const o = { frame: { width: w, height: h }, ox: 0, oy: 0, s: 0 } as { frame: { width: number; height: number }; ox: number; oy: number; s: number; setOrigin(x: number, y: number): typeof o; setScale(s: number): typeof o };
  o.setOrigin = (x, y) => ((o.ox = x), (o.oy = y), o);
  o.setScale = (s) => ((o.s = s), o);
  return o;
}
const scene = (exists: boolean) => ({ textures: { exists: () => exists, get: () => ({}) } }) as unknown as Phaser.Scene;

afterEach(() => resetShopArtForTests());

describe("Story 9.7e: the shop pictures on the HUD and in the DOM", () => {
  it("fitIcon keeps the picture's shape inside the square box, centred (the page's drawObj)", () => {
    const wide = img(100, 50);
    fitIcon(wide as unknown as Phaser.GameObjects.Image, 20);
    expect([wide.ox, wide.oy, wide.s]).toEqual([0.5, 0.5, 0.2]);
    const tall = img(48, 111);
    fitIcon(tall as unknown as Phaser.GameObjects.Image, 34);
    expect(tall.s).toBeCloseTo(34 / 111, 6);
    const square = img(96, 96); // today's GR6 frames: the old scale (box / 96)
    fitIcon(square as unknown as Phaser.GameObjects.Image, 20);
    expect(square.s).toBeCloseTo(20 / 96, 6);
  });

  it("the per-run choice: today's GR6 / CI4 atlases until the shop atlas has landed, then fx_shop frames", () => {
    const today = hudItemArt(scene(false));
    expect(today.photo).toBe(false);
    expect(today.gearTexture).toBe(GEAR_ICON_TEXTURE);
    expect(today.consTexture).toBe(CONSUMABLE_ICON_TEXTURE);
    expect(today.gearFrames).toBe(GEAR_ICON_FRAMES);
    expect(today.consFrames).toBe(CONSUMABLE_ICON_FRAMES);
    const photo = hudItemArt(scene(true));
    expect(photo.photo).toBe(true);
    expect(photo.gearTexture).toBe("fx_shop");
    expect(photo.gearFrames.running_shoes).toBe("fx_shop_item_running_shoes_a");
    expect(photo.consFrames.medkit).toBe("fx_shop_item_medkit_a");
    expect(Object.keys(photo.gearFrames).sort()).toEqual(Object.keys(GEAR_ICON_FRAMES).sort());
  });

  it("no DOM picture before the atlas image is in (the shop shows today's icons or an empty box)", () => {
    expect(shopArtState()).toBe("idle");
    expect(shopArtUrl("fx_shop_item_medkit_a")).toBeNull();
    expect(shopArtUrl(null)).toBeNull();
  });

  it("review N1: without a browser image the load settles as failed at once (today's icons, never a lasting blank)", () => {
    loadShopArt();
    expect(shopArtState()).toBe("failed");
  });

  it("F4: rowsBelow counts the rows hidden at or below the column's foot; none once scrolled to the bottom", () => {
    const row = (bottom: number) => ({ getBoundingClientRect: () => ({ bottom }) });
    const col = (scrollTop: number, rows: number[]) => ({ scrollTop, clientHeight: 200, scrollHeight: 400, getBoundingClientRect: () => ({ bottom: 300 }), querySelectorAll: () => rows.map(row) });
    expect(rowsBelow(col(0, [150, 230, 276, 290, 360]), 26)).toBe(3); // foot at 274 (+1 px slack): 276, 290, 360
    expect(rowsBelow(col(200, [150, 230, 275, 290, 360]), 26)).toBe(0); // at the bottom
    expect(rowsBelow(col(0, [150, 230]), 26)).toBe(0);
  });
});
