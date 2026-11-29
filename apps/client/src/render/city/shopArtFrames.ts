import { WEAPON_ART, WEAPON_ICON_ART, WEAPON_TIER_ICON, WEAPON_TOP_TIER_ICON, weaponIconKey } from "./weaponArt";

/**
 * Story 9.7e (designer pick S1 "Field plates", 2026-11-29): the frames of the `shop` picture atlas, ONE list shared by
 * the offline atlas page (`docs/art/photoreal-5/src/atlas/shop.atlas.ts`, which paints them with the approved
 * `docs/art/9-7-hud/src/shopObjects.ts`) and the game (the DOM shop, the HUD's gear icons and consumable disc). Pure: no
 * Phaser, no DOM.
 *
 *  - weapons: one frame per distinct look (`weaponIconKey`: level I, the III look, the IV look) — `fx_shop_wpn_<id>_i`,
 *    `_iii`, `_iv` — plus the Pistol (F5: its upgrade row gets an icon; one look at every level).
 *  - gear and consumables: `fx_shop_item_<id>_a`.
 */
export const SHOP_ART_FAMILY = "shop";
/** The Pistol is not a card and has no shop painter in `weaponArt.ts`: the approved page draws it (`drawPistol`). */
export const SHOP_PISTOL = "pistol";
/** Gear (`gear.json`) and consumables (`consumables.json`) with a relit object (a test keeps them = the icon tables). */
export const SHOP_ART_GEAR: readonly string[] = ["body_armor_1", "body_armor_2", "running_shoes", "revive_kit", "tactical_flashlight"];
export const SHOP_ART_CONSUMABLES: readonly string[] = ["medkit", "grenades", "molotovs"];

const LOOK_SUFFIX = { base: "i", tier: "iii", top: "iv" } as const;

/** The atlas frame of `weapon` at upgrade `level` (null: no picture → the shop shows today's icon or none). */
export function shopWeaponFrame(weapon: string, level = 1): string | null {
  if (weapon === SHOP_PISTOL) return "fx_shop_wpn_pistol_i";
  const key = weaponIconKey(weapon, level);
  if (key === null) return null;
  const look = key.endsWith(":top") ? "top" : key.endsWith(":tier") ? "tier" : "base";
  return `fx_shop_wpn_${weapon}_${LOOK_SUFFIX[look]}`;
}

/** The atlas frame of gear / consumable `id` (null: none). */
export function shopItemFrame(id: string): string | null {
  return SHOP_ART_GEAR.includes(id) || SHOP_ART_CONSUMABLES.includes(id) ? `fx_shop_item_${id}_a` : null;
}

/** One picture to paint: a weapon at a level (its look), or an item. */
export type ShopArtJob = { readonly frame: string; readonly weapon: string; readonly level: number } | { readonly frame: string; readonly item: string };

/** Every frame of the atlas, in a fixed order (the atlas page paints exactly these). */
export function shopArtJobs(): ShopArtJob[] {
  const out: ShopArtJob[] = [{ frame: "fx_shop_wpn_pistol_i", weapon: SHOP_PISTOL, level: 1 }];
  const weapons = [...new Set([...Object.keys(WEAPON_ART), ...Object.keys(WEAPON_ICON_ART)])].filter((w) => w !== SHOP_PISTOL).sort();
  for (const w of weapons) {
    out.push({ frame: shopWeaponFrame(w, 1) as string, weapon: w, level: 1 });
    if (WEAPON_TIER_ICON[w]) out.push({ frame: shopWeaponFrame(w, 3) as string, weapon: w, level: 3 });
    if (WEAPON_TOP_TIER_ICON[w]) out.push({ frame: shopWeaponFrame(w, 4) as string, weapon: w, level: 4 });
  }
  for (const id of [...SHOP_ART_GEAR, ...SHOP_ART_CONSUMABLES]) out.push({ frame: shopItemFrame(id) as string, item: id });
  return out;
}
