import { describe, expect, it } from "vitest";
import { DEFAULT_LOOK, encodeLook } from "@topdown/shared";
import { WEAR_TEXT, canWear, isWorn, splitPartKey, wearButton, withPart } from "./wearItModel";

/** Story 7.13 (7.11 D8): the Results "Wear it" rules. */
const DEFAULT = encodeLook(DEFAULT_LOOK);

describe("wearItModel (Story 7.13)", () => {
  it("W1: only my new item / my find with a catalogue part, and only on saved rewards", () => {
    for (const kind of ["new", "found"] as const) {
      expect(canWear({ kind, key: "head:riot" }, "saved")).toBe(true);
      for (const st of ["saving", "failed", "not_saved", "practice"] as const) expect(canWear({ kind, key: "head:riot" }, st)).toBe(false);
    }
    expect(canWear({ kind: "team", key: "pack:cat" }, "saved")).toBe(false); // a teammate's find is theirs
    expect(canWear({ kind: "collector", key: null }, "saved")).toBe(false);
    expect(canWear({ kind: "lost", key: null }, "saved")).toBe(false);
    expect(canWear({ kind: "new", key: "head:nope" }, "saved")).toBe(false); // not in my catalogue (an older tab)
    expect(canWear({ kind: "new", key: "acc:riot" }, "saved")).toBe(false);
  });

  it("splitPartKey reads slot:id for catalogue parts only", () => {
    expect(splitPartKey("pack:cat")).toEqual({ slot: "pack", id: "cat" });
    expect(splitPartKey(null)).toBeNull();
    expect(splitPartKey("cat")).toBeNull();
  });

  it("W4: puts the part in its slot and keeps every other slot and the colours", () => {
    const mine = encodeLook({ ...DEFAULT_LOOK, top: "camo", hair: "mohawk", colours: { top: "#112233", hair: "#445566", accent: "#778899" } });
    const out = withPart(mine, "head:riot")!;
    expect(out).toBe(encodeLook({ ...DEFAULT_LOOK, top: "camo", hair: "mohawk", head: "riot", colours: { top: "#112233", hair: "#445566", accent: "#778899" } }));
    expect(withPart(null, "pack:cat")).toBe(encodeLook({ ...DEFAULT_LOOK, pack: "cat" })); // no look yet: the default look
    expect(withPart(undefined, "skin:3")).toBe(encodeLook({ ...DEFAULT_LOOK, skin: "3" }));
    expect(withPart(DEFAULT, "head:nope")).toBeNull();
  });

  it("W2: worn means the look already has that part; two parts of one slot exclude each other", () => {
    const riot = withPart(DEFAULT, "head:riot");
    expect(isWorn(riot, "head:riot")).toBe(true);
    expect(isWorn(riot, "head:fire")).toBe(false);
    expect(isWorn(withPart(riot, "head:fire"), "head:riot")).toBe(false);
    expect(isWorn(null, "head:cap")).toBe(true); // the default look's cap
    expect(isWorn("garbage", "head:riot")).toBe(false);
  });

  it("the button: Wear it → … while saving → Wearing (disabled)", () => {
    expect(wearButton({ worn: false, busy: false })).toEqual({ label: WEAR_TEXT.wear, disabled: false });
    expect(wearButton({ worn: false, busy: true })).toEqual({ label: WEAR_TEXT.working, disabled: true });
    expect(wearButton({ worn: true, busy: false })).toEqual({ label: "Wearing", disabled: true });
    expect(WEAR_TEXT.failed).toBe("Couldn't save · try in the editor");
  });
});
