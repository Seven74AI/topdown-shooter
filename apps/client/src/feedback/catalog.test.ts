import { STALKER_PICS } from "../render/city/newZombieFrames";
import { feedbackAssetIdSchema } from "@topdown/shared/feedback";
import { describe, expect, it } from "vitest";
import { buildArtCatalog, PREVIEW_FRAMES, place, SECTIONS, stem, type GalleryFrame } from "./catalog";

/** Story 10.13: the catalog rules (the browser check runs them on the live gallery's ≈ 2,000 frames). */
const f = (group: string, name: string): GalleryFrame => ({ id: `${group}/${name}`, group, name, w: 8, h: 8 });

describe("Story 10.13: the feedback catalog", () => {
  it("stem drops frame, layer and variant suffixes", () => {
    expect(stem("fx_blastflame_c")).toBe("fx_blastflame");
    expect(stem("acid_7")).toBe("acid");
    expect(stem("zombie_walker_a_w0_sheen3")).toBe("zombie_walker");
  });

  it("folds a zombie's walk loop, sheen and veins and its flat source into one item; its deaths into another", () => {
    const frames = [
      f("chars_walker_a", "zombie_walker_a_w0"),
      f("chars_walker_a", "zombie_walker_a_w0_sheen0"),
      f("chars_walker_a", "zombie_walker_a_w1"),
      f("atlas_characters", "zombie_walker_a"),
      f("chars_walker_a_x", "zx_walker_a_heap"),
      f("chars_walker_a_g", "zx_walker_a_phead"),
      f("chars_bloaterveins_c", "zombie_bloater_c_vein0"),
      f("chars_bloater_c_x", "zx_bloater_c_skin"),
    ];
    const items = buildArtCatalog(frames);
    expect(items.map((i) => [i.id, i.title, i.frames.length])).toEqual([
      ["zombies/bloater_c", "Bloater C", 2],
      ["zombies/walker_a", "Walker A", 4],
      ["zombies/walker_a_deaths", "Walker A: deaths and gore", 2],
    ]);
    // the card shows the relit plain frames, not the flat source or the sheen layer
    expect(items[1]!.preview).toEqual(["chars_walker_a/zombie_walker_a_w0", "chars_walker_a/zombie_walker_a_w1"]);
  });

  it("Stories 14.3, 14.4: the Screamer's and the Riot zombie's sheets are zombies, never \"Other art\"", () => {
    const frames = [
      f("chars_screamer_a", "zombie_screamer_a_w0"),
      f("atlas_characters", "zombie_screamer_a"),
      f("chars_screamer_b_x", "zx_screamer_b_heap"),
      f("chars_riot_b", "zombie_riot_b_w0"),
      f("chars_riot_a_x", "zx_riot_a_heap"),
    ];
    expect(buildArtCatalog(frames).map((i) => [i.id, i.title]).sort()).toEqual([
      ["zombies/riot_a_deaths", "Riot zombie A: deaths and gore"],
      ["zombies/riot_b", "Riot zombie B"],
      ["zombies/screamer_a", "Screamer A"],
      ["zombies/screamer_b_deaths", "Screamer B: deaths and gore"],
    ]);
  });

  it("names the other kinds (survivors, Behemoth, weapons, buildings, streets, events, effects, UI)", () => {
    const cases: [string, string, string][] = [
      ["chars_survivorgun_shotgun_a", "survivorgun_shotgun_a", "survivors/holding_shotgun_a"],
      ["survivorpose_gallery_rifle_3", "arms_rifle_hold_under", "survivors/arms_rifle"],
      ["bossr_s5", "bossr_slam_a_e", "behemoth/slam"],
      ["bossr_s1", "bossr_slamhit_a", "behemoth/slamhit"],
      ["shop_weapon_icons", "hunting_rifle_level3", "weapons/hunting_rifle"],
      ["hud_gear", "icon_gear_armor1_a", "weapons/body_armor_1"],
      ["atlas_buildings_wood", "building_wall_woodin0", "buildings/wall_wood"],
      ["atlas_buildings", "building_beartrap_open", "buildings/beartrap"],
      ["atlas_downtown", "prop_policefront_2b", "streets/policefront"],
      ["roof_life", "fan_blades_1", "streets/roof_fans"],
      ["roof_life", "puff_2", "streets/roof_smoke"],
      ["roof_fans_whole", "fan_whole_1", "streets/roof_fans"],
      ["event_atlas", "event_crate_a", "events/supply_drop"],
      ["objective_gne", "body", "events/objective_gne"],
      ["objective_ata", "body", "events/objective_ata"],
      ["objective_atb", "body", "events/objective_atb"],
      ["objective_rda", "body", "events/objective_rda"],
      ["objective_rdb", "body", "events/objective_rdb"],
      ["objective_fx", "ring", "events/objective_fx"],
      ["event_atlas", "event_npc_sv2_stand", "survivors/rescue"],
      ["fx_gunfire", "fx_gunfire_mz_rifle_1", "effects/gunfire_mz"],
      ["fx_fire", "fx_fire_bottleshadow0_crisp", "effects/fire_bottle"],
      ["atlas_fx", "fx_glow_a", "effects/glow"],
      ["hud_h1_plates", "wpn_smg_tier", "ui/hud_weapons"],
      ["fx_boss", "fx_boss_plate_slam_a", "ui/boss_hud"],
    ];
    for (const [g, n, id] of cases) {
      const p = place(g, n);
      expect(p && `${p.section}/${p.slug}`, `${g}/${n}`).toBe(id);
    }
  });

  it("Story 15.4: the Stalker's pictures are one item with its name, and its feet are in the list of sounds", async () => {
    const items = buildArtCatalog([f("chars_stalker_a", "zombie_stalker_a_w0"), f("chars_stalker_a_x", "zx_stalker_a_still"), f("chars_stalker_a_xblow", "zx_stalker_a_blow1")]);
    expect(items.map((i) => [i.section, i.title])).toEqual([["zombies", "Stalker A"], ["zombies", "Stalker A: deaths and gore"]]);
    const { soundItems } = await import("./sounds");
    expect(soundItems().map((i) => i.id).join()).toContain("loop_stalker_run");
  });

  it("35 D: every Stalker sheet is on its cards, and no card shows its legs alone", () => {
    const pics = Object.keys(STALKER_PICS).map((k) => f(k.startsWith("blow") ? "chars_stalker_b_xblow" : "chars_stalker_b_x", `zx_stalker_b_${k}`));
    const items = buildArtCatalog([f("chars_stalker_b", "zombie_stalker_b_w0"), f("chars_stalker_b", "zombie_stalker_b_w5"), ...pics]);
    expect(items.map((i) => [i.title, i.frames.length])).toEqual([["Stalker B", 16], ["Stalker B: deaths and gore", pics.length - 14]]);
    expect(items[0]?.preview).toEqual(["chars_stalker_b/zombie_stalker_b_w0", "chars_stalker_b/zombie_stalker_b_w5"]);
    expect(items[1]?.preview).toHaveLength(4);
    expect(items[1]?.preview.join()).not.toContain("legs");
  });

  it("Story 9.24: the roof fans' card shows whole fans, not their loose layers", () => {
    const frames = [f("roof_life", "fan_well_0"), f("roof_life", "fan_blades_0"), f("roof_life", "fan_top_0"), f("roof_fans_whole", "fan_whole_0"), f("roof_fans_whole", "fan_whole_2")];
    const [item] = buildArtCatalog(frames);
    expect(item?.frames).toHaveLength(5);
    expect(item?.preview).toEqual(["roof_fans_whole/fan_whole_0", "roof_fans_whole/fan_whole_2"]);
  });

  it("every frame lands in exactly one item; an unknown texture becomes its own 'Other art' item; ids are valid answer keys", () => {
    const frames = [f("chars_runner_b", "zombie_runner_b_w0"), f("brand_new_tex", "thing_a"), f("brand_new_tex", "thing_b"), f("atlas_heli", "heli_body_0"), f("fx_status", "fx_status_heart_a")];
    const items = buildArtCatalog(frames);
    expect(items.flatMap((i) => i.frames).sort()).toEqual(frames.map((x) => x.id).sort());
    expect(items.find((i) => i.section === "other")).toMatchObject({ id: "other/brand_new_tex", frames: ["brand_new_tex/thing_a", "brand_new_tex/thing_b"] });
    for (const i of items) {
      expect(feedbackAssetIdSchema.safeParse(i.id).success, i.id).toBe(true);
      expect(i.preview.length).toBeGreaterThan(0);
      expect(i.preview.length).toBeLessThanOrEqual(PREVIEW_FRAMES);
      expect(i.preview.every((p) => i.frames.includes(p))).toBe(true);
    }
    // section order, as listed
    const order = items.map((i) => SECTIONS.findIndex((s) => s.key === i.section));
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });
});
