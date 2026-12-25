import { describe, expect, it } from "vitest";
import { packAtlas } from "./atlasLayout";
import { CHAR_SHEET_PX, atlasNameOfLoop, charSheetPx } from "./charactersAtlas";
import { LOOP_TYPES, charArts, charSheetSpecs } from "./charactersFrames";
import { characterSpecs } from "./spriteAtlas";

/** Story 15.3: a sheet over the limit throws in the browser only (`makeSheet`), in the middle of a run: caught here for every sheet. */
describe("character sheets", () => {
  it("every one packs within its widest, with no more pixels than a full 512 × 512", () => {
    const keys = [...new Set(charArts().map((a) => a.sheet))];
    expect(keys.length).toBeGreaterThan(30);
    expect(keys.filter((k) => k.startsWith("chars_looter")).length).toBe(3 * 5);
    expect(keys.filter((k) => k.startsWith("chars_stalker")).length).toBe(2 * 3); // 35 D: the run, the blow, the rest
    expect(keys.filter((k) => k.startsWith("chars_firefighter")).length).toBe(3 * 4); // Story 15.5
    expect(keys.filter((k) => k.startsWith("chars_lineman")).length).toBe(3 * 4); // Story 15.6
    expect(keys.filter((k) => k.startsWith("chars_grabber")).length).toBe(2 * 4); // Story 15.7: the walk, the warning and the snatch, the hold, the slip and the fall
    expect(keys.filter((k) => k.startsWith("chars_chained")).length).toBe((6 + 3 + 3) * 3); // Story 15.8: six on a rope, three owners, their dogs; the walk, the run, the fall
    for (const k of keys) {
      const s = packAtlas(charSheetSpecs(k), charSheetPx(k)); // throws when it doesn't fit
      expect(s.width * s.height, k).toBeLessThanOrEqual(CHAR_SHEET_PX * CHAR_SHEET_PX);
    }
  });
  it("choice 27 B, 35 D: the Grabber's and the Stalker's sheets need no wider limit than anybody's", () => {
    expect(CHAR_SHEET_PX).toBe(512);
    for (const k of new Set(charArts().map((a) => a.sheet))) if (/^chars_(grabber|stalker)/.test(k)) expect(charSheetPx(k), k).toBe(CHAR_SHEET_PX);
  });
  it("every walk loop's first picture is in the ready-made atlas, so a zombie (and its card) shows before its bake is in", () => {
    const names = new Set(characterSpecs().map((x) => x.name));
    const firsts = charArts().filter((a) => /_w0$/.test(a.frame));
    for (const t of LOOP_TYPES) expect(firsts.some((a) => a.frame.startsWith(`zombie_${t}_`)), t).toBe(true);
    for (const a of firsts) expect(names, a.frame).toContain(atlasNameOfLoop(a.frame));
  });
});
