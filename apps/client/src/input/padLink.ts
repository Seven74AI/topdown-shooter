/** Story 17.1 (AC 3): the notice when my controller goes away mid-run. */
export const PAD_LOST_TEXT = "Controller disconnected";

/** The disconnect rule's memory (one object, kept by the Game scene). */
export interface PadLink {
  /** My controller was gone at the last frame. */
  lost: boolean;
  /** The disconnect opened the in-run menu (so coming back may close it). */
  openedMenu: boolean;
}

/**
 * Story 17.1 (AC 3, decision B7), once per frame. `isPad`: the controller is my input; `padLost`: and it is gone;
 * `playing`: a run is on screen; `menu`: the in-run menu's state ("closed" when none).
 *
 * - It is gone while a run is on screen (it went away now, or earlier under the shop or before the run showed, review
 *   M3): "open" if the menu is closed (the scene opens it: Story 2.11's
 *   stand-still rule then stops my survivor; the reader already reads the controller as neutral).
 * - It is back (still my input): "close" if the disconnect opened the menu and it is still on its first page — a player
 *   who went on into Settings or Leave game, or who took the mouse or the keyboard meanwhile, closes it themselves.
 * - Otherwise "none".
 */
export function padLink(s: PadLink, isPad: boolean, padLost: boolean, playing: boolean, menu: string): "none" | "open" | "close" {
  if (menu === "closed" && s.openedMenu && s.lost === padLost) s.openedMenu = false; // the player closed it themselves
  if (padLost && !s.lost) {
    if (!playing) return "none"; // review M3: not swallowed: it counts once a run is on screen (the shop closed…)
    s.lost = true;
    if (menu === "closed") {
      s.openedMenu = true;
      return "open";
    }
    return "none";
  }
  if (!padLost && s.lost) {
    s.lost = false;
    const close = s.openedMenu && isPad && playing && menu === "open";
    s.openedMenu = false;
    return close ? "close" : "none";
  }
  return "none";
}

/**
 * Re-review L-e: the in-run menu shows the notice while my controller is gone, whether the disconnect opened the menu
 * or the menu was already open when it died (`lost` is only ever set with a run on screen and the controller my input).
 */
export const padLostNote = (s: Readonly<PadLink>): boolean => s.lost;

/**
 * Review L1: whether the in-run menu shows the notice (the disconnect opened it and my controller is still gone). A
 * tiny store the menu subscribes to; the Game scene sets it each frame (listeners run only on a change).
 */
let notice = false;
const listeners = new Set<(on: boolean) => void>();
export const padNotice = {
  get: (): boolean => notice,
  set(on: boolean): void {
    if (on === notice) return;
    notice = on;
    for (const l of listeners) l(on);
  },
  subscribe(l: (on: boolean) => void): () => void {
    listeners.add(l);
    return () => void listeners.delete(l);
  },
};
