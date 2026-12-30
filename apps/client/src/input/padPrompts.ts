import { PAD, type PadButton, type PadFamily } from "./gamepads";

/**
 * Story 17.1 (AC 2, decision 17.1-B6): what a controller's button is called on screen, by family: the Xbox letters and
 * shoulder names, or the PlayStation shapes and names. One table for every button of Epic 17's map, so Story 17.2's
 * menus and building prompts read the same names.
 */
const XBOX: Readonly<Record<PadButton, string>> = Object.freeze({
  [PAD.a]: "A",
  [PAD.b]: "B",
  [PAD.x]: "X",
  [PAD.y]: "Y",
  [PAD.lb]: "LB",
  [PAD.rb]: "RB",
  [PAD.lt]: "LT",
  [PAD.rt]: "RT",
  [PAD.back]: "VIEW",
  [PAD.start]: "MENU",
  [PAD.ls]: "LS",
  [PAD.rs]: "RS",
  [PAD.up]: "▲",
  [PAD.down]: "▼",
  [PAD.left]: "◀",
  [PAD.right]: "▶",
});

const PLAYSTATION: Readonly<Record<PadButton, string>> = Object.freeze({
  [PAD.a]: "✕",
  [PAD.b]: "○",
  [PAD.x]: "□",
  [PAD.y]: "△",
  [PAD.lb]: "L1",
  [PAD.rb]: "R1",
  [PAD.lt]: "L2",
  [PAD.rt]: "R2",
  [PAD.back]: "CREATE",
  [PAD.start]: "OPTIONS",
  [PAD.ls]: "L3",
  [PAD.rs]: "R3",
  [PAD.up]: "▲",
  [PAD.down]: "▼",
  [PAD.left]: "◀",
  [PAD.right]: "▶",
});

/** The on-screen name of `button` for a controller of `family`. */
export function padPrompt(family: PadFamily, button: PadButton): string {
  return (family === "playstation" ? PLAYSTATION : XBOX)[button];
}

/** The fight's actions (Epic 17's button map) and the button each sits on. */
export const FIGHT_BUTTONS = Object.freeze({ swap: PAD.rb, consumable: PAD.lb, ping: PAD.lt, menu: PAD.start } as const);
export type FightAction = keyof typeof FIGHT_BUTTONS;

/** The prompt of a fight action ("RB" / "R1" for swap …). */
export const fightPrompt = (family: PadFamily, action: FightAction): string => padPrompt(family, FIGHT_BUTTONS[action]);

/** Decision 17.1-B5: the right stick's four ways on the ping chips, in chip order (1–4). */
export const PING_STICK_ARROWS: readonly string[] = Object.freeze(["▲", "▶", "▼", "◀"]);

/**
 * Story 17.2: the build phase's buttons on the HUD and the controller button each one answers to (Epic 17's map):
 * `id` is the HUD button's id (`HudButtons`), `button` the controller's button, or `text` for a pair (◀ ▶).
 */
export const BUILD_PROMPTS: readonly { readonly id: string; readonly button: PadButton | null; readonly text: string }[] = Object.freeze([
  { id: "confirm", button: PAD.a, text: "" },
  { id: "cancel", button: PAD.b, text: "" },
  { id: "rotate", button: PAD.x, text: "" },
  { id: "undo", button: PAD.y, text: "" },
  { id: "ready", button: PAD.a, text: "" },
  { id: "build", button: null, text: "◀ ▶" },
  { id: "shopchip", button: PAD.up, text: "" },
  { id: "move", button: PAD.x, text: "" },
  { id: "repairClose", button: PAD.b, text: "" },
]);

/** The words of build prompt `i` for a controller of `family`. */
export function buildPrompt(family: PadFamily, i: number): string {
  const p = BUILD_PROMPTS[i];
  if (!p) return "";
  return p.button === null ? p.text : padPrompt(family, p.button);
}

/** Story 17.2: the menus' two buttons. */
export const MENU_BUTTONS = Object.freeze({ confirm: PAD.a, back: PAD.b } as const);
