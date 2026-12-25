/**
 * Story 16.4 (AC 5): how this TV splits its screen, kept on the device (a TV has no account): slanted lines that follow the
 * survivors, or straight halves and quarters. Storage that is off or throws: the slanted lines, and a change lasts until the
 * page is left.
 */
export type TvSplit = "diagonal" | "straight";
const KEY = "topdown.tv.split";

let split: TvSplit | null = null;
const listeners = new Set<(s: TvSplit) => void>();

export const tvSettingsStore = {
  /** Read every frame: from storage only once. */
  get split(): TvSplit {
    if (split === null) {
      split = "diagonal";
      try {
        if (localStorage.getItem(KEY) === "straight") split = "straight";
      } catch {
        // storage is off
      }
    }
    return split;
  },
  setSplit(s: TvSplit): void {
    split = s;
    try {
      localStorage.setItem(KEY, s);
    } catch {
      // storage is off: until the page is left
    }
    for (const l of listeners) l(s);
  },
  subscribe(l: (s: TvSplit) => void): () => void {
    listeners.add(l);
    return () => void listeners.delete(l);
  },
  /** Tests: as on a fresh page. */
  forget(): void {
    split = null;
  },
};
