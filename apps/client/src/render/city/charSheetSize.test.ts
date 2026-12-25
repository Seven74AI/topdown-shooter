import { describe, expect, it } from "vitest";
import { packAtlas } from "./atlasLayout";
import { CHAR_SHEET_PX, charSheetPx } from "./charactersAtlas";
import { charArts, charSheetSpecs } from "./charactersFrames";

/** Story 15.3: a sheet over the limit throws in the browser only (`makeSheet`), in the middle of a run: caught here for every sheet. */
describe("character sheets", () => {
  it("every one packs within its widest, with no more pixels than a full 512 × 512", () => {
    const keys = [...new Set(charArts().map((a) => a.sheet))];
    expect(keys.length).toBeGreaterThan(30);
    expect(keys.filter((k) => k.startsWith("chars_looter")).length).toBe(3 * 5);
    expect(keys.filter((k) => k.startsWith("chars_firefighter")).length).toBe(3 * 4); // Story 15.5
    for (const k of keys) {
      const s = packAtlas(charSheetSpecs(k), charSheetPx(k)); // throws when it doesn't fit
      expect(s.width * s.height, k).toBeLessThanOrEqual(CHAR_SHEET_PX * CHAR_SHEET_PX);
    }
  });
});
