/**
 * Story 17.7 (B6, re-review M1b): where the controller's prompt strip stands. Four corners inside the safe area, tried
 * in this order: bottom left, top right, top left, bottom right. The first corner whose box covers no control of the
 * screen (and no line marked `data-pad-clear`) wins; if every corner covers something, the first that leaves the ringed
 * control free. Pure numbers: `ui/padMenu.ts` measures, `overlay.css` places (`.pad-hints--tr / --tl / --br`).
 */
export type HintsPlace = "" | "tr" | "tl" | "br";
export const HINTS_PLACES: readonly HintsPlace[] = ["", "tr", "tl", "br"];

/** The strip's distance from the safe area's side and top / bottom (overlay.css `.pad-hints`), and the room kept round a box (CSS px). */
export const HINTS_SIDE = 10;
export const HINTS_EDGE = 8;
export const HINTS_GAP = 10;

/**
 * The strip's width for its entries (`[button name, words]`, `ui/padHintItems.ts`), worked out before it is drawn: its
 * padding, the gaps, a button's pill and 7 px a letter. A little more than the browser draws (measured: 166 for
 * "A Select, B Back", 263 for "◀ ▶ Change, A Select, B Back", 203 for "Tap the field to type, B Back"), never less.
 */
export function hintsWidth(items: readonly (readonly [string, string])[]): number {
  let w = 20 + 12 * Math.max(0, items.length - 1);
  for (let i = 0; i < items.length; i++) {
    const item = items[i] as readonly [string, string];
    if (item[0] !== "") w += item[0].length === 1 ? 37 : 46;
    w += 7 * item[1].length;
  }
  return w;
}

export interface Insets {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

/**
 * Does corner `place` cover box `i` of `boxes` (left, top, right, bottom per box)? The corner's box runs from the
 * screen's own corner (a control under the notch side counts) to the strip's far edges plus the gap.
 */
function covers(place: HintsPlace, boxes: ArrayLike<number>, i: number, vw: number, vh: number, safe: Insets, w: number, h: number): boolean {
  const l = boxes[i * 4] as number;
  const t = boxes[i * 4 + 1] as number;
  const r = boxes[i * 4 + 2] as number;
  const b = boxes[i * 4 + 3] as number;
  const leftSide = place === "" || place === "tl";
  const topSide = place === "tr" || place === "tl";
  const inX = leftSide ? l < safe.left + HINTS_SIDE + w + HINTS_GAP : r > vw - safe.right - HINTS_SIDE - w - HINTS_GAP;
  const inY = topSide ? t < safe.top + HINTS_EDGE + h + HINTS_GAP : b > vh - safe.bottom - HINTS_EDGE - h - HINTS_GAP;
  return inX && inY;
}

/**
 * The corner for the strip. `boxes`: `n` boxes on screen (4 numbers each), the ringed control's box at index `ringed`
 * (−1: none). `w`, `h`: the strip's size with room for its longest line. No allocation.
 */
export function pickHintsPlace(boxes: ArrayLike<number>, n: number, ringed: number, vw: number, vh: number, safe: Insets, w: number, h: number): HintsPlace {
  for (let p = 0; p < HINTS_PLACES.length; p++) {
    const place = HINTS_PLACES[p] as HintsPlace;
    let free = true;
    for (let i = 0; i < n && free; i++) free = !covers(place, boxes, i, vw, vh, safe, w, h);
    if (free) return place;
  }
  if (ringed >= 0 && ringed < n) {
    for (let p = 0; p < HINTS_PLACES.length; p++) {
      const place = HINTS_PLACES[p] as HintsPlace;
      if (!covers(place, boxes, ringed, vw, vh, safe, w, h)) return place;
    }
  }
  return "";
}
