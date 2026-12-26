/**
 * Story 16.4 (AC 5): how this TV splits its screen, kept on the device (a TV has no account): slanted lines that follow the
 * survivors, or straight halves and quarters. Storage that is off or throws: the slanted lines, and a change lasts until the
 * page is left.
 */
export type TvSplit = "diagonal" | "straight";
/** Story 16.6. */
export const TV_SLOW_TEXT = "This computer is slow: straight lines until this game ends";
const KEY = "topdown.tv.split";

let split: TvSplit | null = null;
/** Story 16.5: this computer is too slow for the slanted lines: straight ones until the run ends, the choice stays. */
let slowRun = false;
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
  /** How the running game splits: the choice, or straight on a slow computer. */
  get inRun(): TvSplit {
    return slowRun ? "straight" : this.split;
  },
  /** The slanted lines were given up for this run (the screen says so once: `TV_SLOW_TEXT`). */
  get tooSlow(): boolean {
    return slowRun && this.split === "diagonal";
  },
  setTooSlow(on: boolean): void {
    if (slowRun === on) return;
    slowRun = on;
    for (const l of listeners) l(this.split);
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
    slowRun = false;
  },
};
