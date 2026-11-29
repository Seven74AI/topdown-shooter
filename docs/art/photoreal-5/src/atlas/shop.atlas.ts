/**
 * Story 9.7e (T1): the `shop` picture atlas page — the designer's pick S1 "Field plates" (2026-11-29,
 * `docs/art/photoreal-decisions.md` › Page 4). The objects are the approved page's own (`docs/art/9-7-hud/src/
 * shopObjects.ts`, the same in every take): the game's weapon painters relit with the static relight, the Pistol
 * (F5), and the gear / consumables redrawn as real objects and relit; each cropped and lifted exactly as the page's
 * cards show them (`trimLit`). The frame list is the game's (`render/city/shopArtFrames.ts › shopArtJobs`), so the
 * game and this page can't disagree. Rendered by `npm run art:fx -- shop` into
 * `apps/client/src/render/fx/atlas/shop.{webp,json}`; used by the DOM shop, the HUD's gear icons and the consumable
 * disc.
 */
import { itemObj, trimLit, weaponObj } from "../../../9-7-hud/src/shopObjects";
import { shopArtJobs } from "../../../../../apps/client/src/render/city/shopArtFrames";

export const frames: Record<string, HTMLCanvasElement> = {};
for (const j of shopArtJobs()) frames[j.frame] = trimLit("item" in j ? itemObj(j.item) : weaponObj(j.weapon, j.level));
