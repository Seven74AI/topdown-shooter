import type { LayoutView } from "./screenLayout";
import type { SplitMap } from "./splitMap";

/**
 * Story 16.5: the TV's views, for what asks "is this on the screen?" with the scene's own camera: on a split screen that camera spans
 * everything between the views, which nobody sees. Set by GameScene; null: a phone.
 */
export const tvViews: { map: SplitMap | null } = { map: null };

/** The screen is split and no view comes within `marginM` of (x, y). */
export function offSplit(x: number, y: number, marginM: number): boolean {
  const map = tvViews.map;
  if (map?.on !== true) return false;
  for (let i = 0; i < map.layout.count; i++) {
    const v = map.layout.views[i] as LayoutView;
    const p = v.poly;
    if (x >= v.x + p.minX - marginM && x <= v.x + p.maxX + marginM && y >= v.y + p.minY - marginM && y <= v.y + p.maxY + marginM) return false;
  }
  return true;
}

/** (x, y) to the middle of the nearest view (m²); (cx, cy): the middle of an unsplit screen. */
export function toMiddle2(x: number, y: number, cx: number, cy: number): number {
  const map = tvViews.map;
  if (map?.on !== true) return (x - cx) * (x - cx) + (y - cy) * (y - cy);
  let best = Infinity;
  for (let i = 0; i < map.layout.count; i++) {
    const v = map.layout.views[i] as LayoutView;
    const dx = x - v.x - v.poly.cx;
    const dy = y - v.y - v.poly.cy;
    best = Math.min(best, dx * dx + dy * dy);
  }
  return best;
}
