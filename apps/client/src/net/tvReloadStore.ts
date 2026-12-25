/**
 * Story 16.2 review L6: the TV page's one automatic reload when the server has a newer version (nobody holds a TV's
 * remote). In `sessionStorage`, so the reloaded page knows that it was tried; a page that opens a room clears it.
 */
const KEY = "topdown.tv.reloaded";

export const tvReloadStore = {
  /** True once: the reload may happen now. False when it was tried already, or can't be remembered (it could loop). */
  take(): boolean {
    try {
      if (sessionStorage.getItem(KEY) !== null) return false;
      sessionStorage.setItem(KEY, "1");
      return sessionStorage.getItem(KEY) === "1";
    } catch {
      return false;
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
