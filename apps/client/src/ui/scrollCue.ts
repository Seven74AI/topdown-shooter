import { useEffect, useState } from "preact/hooks";

/**
 * Story 9.7g (P1 Field plates, MF5 / MF6): the menus show where a list goes on. The Progress hub's list shows a fade and a
 * "▾ N more" chip (N = rows not fully shown below its visible bottom); the survivor editor's swatch row and tile grid fade
 * at their edge while more is hidden. Measured on mount, on scroll and on resize only (never per frame).
 */

/** Rows whose bottom edge is below the list's visible bottom (`bottom`, same coordinates), with a 1 px tolerance. */
export function rowsBelow(
  bottom: number,
  rowBottoms: readonly number[],
): number {
  let n = 0;
  for (const b of rowBottoms) if (b > bottom + 1) n++;
  return n;
}

/** More content past the end of a scroller on that axis (1 px tolerance for fractional layouts). */
export function overflowsEnd(
  scrollPos: number,
  clientSize: number,
  scrollSize: number,
): boolean {
  return scrollPos + clientSize < scrollSize - 1;
}

/** The "▾ N more" chip's text. */
export const moreText = (n: number): string => `▾ ${n} more`;

/**
 * Watches a scroller (found by `selector` under `root`, or `root` itself when `selector` is ""; re-found when `key`
 * changes: a tab switch renders a new list) and returns `measure(el)`'s latest value. `measure` must be cheap.
 */
export function useScrollCue<T>(
  root: { current: HTMLElement | null },
  selector: string,
  key: unknown,
  measure: (el: HTMLElement) => T,
  initial: T,
): T {
  const [value, setValue] = useState<T>(initial);
  useEffect(() => {
    const el = selector === "" ? root.current : (root.current?.querySelector<HTMLElement>(selector) ?? null);
    if (!el) {
      setValue(initial);
      return;
    }
    const update = (): void => setValue(measure(el));
    update();
    // A late layout (fonts, images, the server's answer) re-measures once more after it settles.
    const late = setTimeout(update, 250);
    el.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      clearTimeout(late);
      el.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [root.current, selector, key]);
  return value;
}

/** Hub list: rows below the visible bottom. */
export function measureRowsBelow(list: HTMLElement): number {
  const bottom =
    list.getBoundingClientRect().bottom -
    parseFloat(getComputedStyle(list).borderBottomWidth || "0");
  return rowsBelow(
    bottom,
    [...list.querySelectorAll(".ph-row")].map(
      (r) => r.getBoundingClientRect().bottom,
    ),
  );
}

/**
 * Start (re-review RR1-L1): the cue shows only while the bottom row's MIDDLE is below the visible bottom (the scroller's
 * bottom minus its bottom padding, i.e. above the safe area): a row that is mostly on screen gets no cue over it. Story
 * 16.8 re-review R2: its middle, not its top: a few pixels of the TV line say nothing.
 */
export function measureRowBelowFold(scroller: HTMLElement, rowSelector = ".start-tv"): boolean {
  const row = scroller.querySelector(rowSelector);
  if (!row) return false;
  const visibleBottom = scroller.getBoundingClientRect().bottom - parseFloat(getComputedStyle(scroller).paddingBottom || "0");
  const r = row.getBoundingClientRect();
  return (r.top + r.bottom) / 2 > visibleBottom + 0.5;
}

export const measureMoreX = (el: HTMLElement): boolean =>
  overflowsEnd(el.scrollLeft, el.clientWidth, el.scrollWidth);
export const measureMoreY = (el: HTMLElement): boolean =>
  overflowsEnd(el.scrollTop, el.clientHeight, el.scrollHeight);
