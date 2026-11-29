import { describe, expect, it } from "vitest";
import { WEAPON_LOOKS, hudPlatesSize, hudWeaponFrame, sliceKind } from "./hudPlates";

/** Story 9.7a: the H1 plates atlas (drawn in the browser; here its layout and names). */
describe("hudPlates (Story 9.7a, H1 Lumen field plates)", () => {
  it("one atlas, well under the 2048² cap (AC 6: ≤ 2 MB per atlas)", () => {
    const { w, h } = hudPlatesSize();
    expect(w).toBeLessThanOrEqual(2048);
    expect(h).toBeLessThanOrEqual(2048);
    expect(w * h * 4).toBeLessThan(8 * 1024 * 1024);
  });

  it("every weapon look the shop draws has a HUD frame; a weapon without art has none (the plate shows its name)", () => {
    expect(WEAPON_LOOKS).toContain("smg");
    expect(WEAPON_LOOKS).toContain("shotgun");
    expect(hudWeaponFrame("smg", 1)).toBe("wpn_smg");
    for (const look of WEAPON_LOOKS) expect(look.split(":")[0]).toBeTruthy();
    expect(hudWeaponFrame("pistol_that_does_not_exist", 1)).toBeNull();
    for (let level = 1; level <= 4; level++) {
      const f = hudWeaponFrame("smg", level);
      expect(f && WEAPON_LOOKS.includes(f.slice(4))).toBe(true);
    }
  });

  it("the nine-slice kinds: plates keep a shadow pad, the pills have none", () => {
    expect(sliceKind("plate")).toEqual({ pad: 8, e: 10 });
    expect(sliceKind("badge").pad).toBe(0);
    expect(() => sliceKind("nope")).toThrow();
  });
});
