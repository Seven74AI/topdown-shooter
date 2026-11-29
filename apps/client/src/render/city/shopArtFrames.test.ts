import { describe, expect, it } from "vitest";
import { consumableIds, gearIds, loadBalance, weaponIds } from "@topdown/shared";
import { fxFamilies, fxFrame } from "../fx/fxAtlases";
import { CONSUMABLE_ICON_FRAMES } from "./consumableIcons";
import { GEAR_ICON_FRAMES } from "./gearIcons";
import { SHOP_ART_CONSUMABLES, SHOP_ART_FAMILY, SHOP_ART_GEAR, shopArtJobs, shopItemFrame, shopWeaponFrame } from "./shopArtFrames";

const has = (f: string | null): boolean => f !== null && fxFrame(SHOP_ART_FAMILY, f) !== null;

describe("Story 9.7e: the shop picture atlas (S1 Field plates) against the game's one frame list", () => {
  it("the build ships the shop family with every frame of shopArtJobs, named fx_shop_<name>_<variant>", () => {
    expect(fxFamilies()).toContain(SHOP_ART_FAMILY);
    const jobs = shopArtJobs().map((j) => j.frame);
    expect(new Set(jobs).size).toBe(jobs.length);
    for (const f of jobs) {
      expect(f).toMatch(/^fx_shop_[a-z0-9]+(?:_[a-z0-9]+)*_[a-z0-9]+$/);
      expect(has(f), f).toBe(true);
    }
  });

  it("every weapon at every level has a picture (F5: the Pistol too), its look following the upgrade looks", () => {
    for (const w of weaponIds(loadBalance())) for (let lvl = 1; lvl <= 4; lvl++) expect(has(shopWeaponFrame(w, lvl)), `${w} ${lvl}`).toBe(true);
    expect(shopWeaponFrame("pistol", 4)).toBe("fx_shop_wpn_pistol_i");
    expect(shopWeaponFrame("smg", 1)).toBe("fx_shop_wpn_smg_i");
    expect(shopWeaponFrame("smg", 3)).toBe("fx_shop_wpn_smg_iii");
    expect(shopWeaponFrame("smg", 4)).toBe("fx_shop_wpn_smg_iv");
    expect(shopWeaponFrame("shotgun", 4)).toBe("fx_shop_wpn_shotgun_iii"); // no IV look: the III look stays
    expect(shopWeaponFrame("nope", 1)).toBeNull();
  });

  it("the gear and consumables are today's icon sets and the balance's items (none without a picture)", () => {
    const b = loadBalance();
    expect([...SHOP_ART_GEAR].sort()).toEqual(Object.keys(GEAR_ICON_FRAMES).sort());
    expect([...SHOP_ART_CONSUMABLES].sort()).toEqual(Object.keys(CONSUMABLE_ICON_FRAMES).sort());
    for (const id of gearIds(b)) expect(has(shopItemFrame(id)), id).toBe(true);
    for (const id of consumableIds(b)) expect(has(shopItemFrame(id)), id).toBe(true);
    expect(shopItemFrame("smg")).toBeNull();
  });
});
