/**
 * Story 10.13 B9 = c (designer 2026-12-16): the "Menus" group of the feedback page: one item per real menu screen, shown
 * by its screenshot. The menus are HTML (Preact), not code-drawn textures, so the gallery can't draw them; the
 * screenshots are made from the game itself by `npm run feedback:menus` (`tools/feedback/shootMenus.mjs`, Chromium,
 * 800 × 360 landscape at ×2, WebP) into `./menus/<id>.webp`. They are imported here only, so they ship with the feedback
 * page's own build pass, never with the game.
 *
 * The ids are the answers' database keys (`menus/<id>`): keep them when a screen is re-shot or restyled, so answers
 * survive a regenerated image. `tools/checks/feedbackMenus.test.ts` fails when a listed screen has no image (or an image is not listed).
 */
export interface MenuScreen {
  readonly id: string;
  readonly title: string;
}

export const MENU_SCREENS: readonly MenuScreen[] = [
  { id: "start", title: "Start screen" },
  { id: "lobby", title: "Lobby (host)" },
  { id: "progress_unlocks", title: "Progress: unlocks" },
  { id: "progress_training", title: "Progress: training" },
  { id: "survivor_editor", title: "Survivor editor" },
  { id: "account_save", title: "Account: save my progress" },
  { id: "account_login", title: "Account: log in" },
  { id: "account_forgot", title: "Account: forgot password" },
  { id: "account_code", title: "Account: recovery code" },
  { id: "account_logout", title: "Account: log out" },
  { id: "settings", title: "Settings" },
  { id: "settings_delete", title: "Settings: delete my progress" },
  { id: "report", title: "Report a problem" },
  { id: "run_menu", title: "In-run menu" },
  { id: "run_menu_leave", title: "In-run menu: leave the run?" },
  { id: "run_menu_settings", title: "In-run menu: settings" },
  { id: "shop", title: "Shop" },
  { id: "evac_vote", title: "Evacuation vote" },
  { id: "results_extracted", title: "Results: extracted" },
  { id: "results_wiped", title: "Results: wiped (practice)" },
  { id: "rotate", title: "Rotate your phone" },
];

const URLS = import.meta.glob<string>("./menus/*.webp", { eager: true, query: "?url", import: "default" });

/** Screen id → its screenshot URL (absent: not shot yet; the page then shows no picture). */
export const MENU_IMAGES: ReadonlyMap<string, string> = new Map(Object.entries(URLS).map(([path, url]) => [path.slice(path.lastIndexOf("/") + 1, path.lastIndexOf(".")), url]));
