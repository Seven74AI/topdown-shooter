/**
 * Story 16.2 review L6: the TV page's one automatic reload when the server has a newer version (nobody holds a TV's
 * remote). In `sessionStorage`, so the reloaded page knows that it was tried; a page that opens a room clears it.
 */
const KEY = "topdown.tv.reloaded";
const FIRST = "1";

export const tvReloadStore = {
  /**
   * True once: the reload may happen now. False when it was tried already, or can't be remembered (it could loop).
   * Story 16.8: `note` is how the last game ended (`note()` after the reload: "your run is saved" isn't lost).
   */
  take(note = ""): boolean {
    try {
      if (sessionStorage.getItem(KEY) !== null) return false;
      sessionStorage.setItem(KEY, FIRST + note);
      return sessionStorage.getItem(KEY) === FIRST + note;
    } catch {
      return false;
    }
  },
  note(): string {
    try {
      return (sessionStorage.getItem(KEY) ?? "").slice(FIRST.length, FIRST.length + 200);
    } catch {
      return "";
    }
  },
  clear(): void {
    try {
      sessionStorage.removeItem(KEY);
    } catch {
      // storage is off: nothing was remembered
    }
  },
};
