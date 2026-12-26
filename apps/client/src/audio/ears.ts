/**
 * Who listens, and from where (Story 9.10; Story 16.6: the TV). Pure numbers, no WebAudio, no allocation.
 *
 * - **A phone** has one ear, on my survivor (`setListener`, once per frame from the Game scene): full within 2 m, silent at
 *   24 m (curve ^1.6), pan = side offset / 12 m, at most ±0.85.
 * - **A TV** (`setTvEars`) has one ear per view, and a view hears from each of its survivors: a sound is as loud as for the
 *   survivor nearest to it, whoever shares a view with whom, so nothing gets louder or quieter when views split, turn or join.
 *   Left and right are the screen's: where the sound is seen, or, when no view shows it, the edge of the view that hears it
 *   best. One view of 24 m gives a phone's own numbers.
 */
import type { LayoutView } from "../render/split/screenLayout";
import type { SplitMap } from "../render/split/splitMap";

/** R1 page rules (AC 5). */
export const POS_FULL_M = 2;
export const POS_SILENT_M = 24;
export const POS_PAN_M = 12;
export const POS_PAN_MAX = 0.85;

const listener = { x: 0, y: 0, set: false };
let tv: SplitMap | null = null;
let onTv = false;

/** How fast a running sound's volume and pan follow (s, time constant): a phone; a TV, whose views split, turn and join under it. */
export const EAR_FOLLOW_S = 0.05;
export const TV_EAR_FOLLOW_S = 0.25;

/** This run is drawn on a TV (set once per run by the Game scene): every survivor is somebody's own, and running sounds glide. */
export function setTvSound(on: boolean): void {
  onTv = on;
  tv = null;
}
export const tvSound = (): boolean => onTv;
export const earFollowS = (): number => (onTv ? TV_EAR_FOLLOW_S : EAR_FOLLOW_S);

/** The one ear's position (once per frame, from the Game scene). */
export function setListener(x: number, y: number): void {
  listener.x = x;
  listener.y = y;
  listener.set = true;
  tv = null;
}
export function clearListener(): void {
  listener.set = false;
  tv = null;
}
/** The TV's views and survivors as drawn (kept, not copied: they move under it). */
export function setTvEars(map: SplitMap): void {
  tv = map;
}

/** How far (x, y) is from the nearest ear (m); −1: nobody listens yet. */
function earM(x: number, y: number): number {
  if (tv) {
    const m = tv.nearestOf(-1, x, y);
    return m < Infinity ? m : -1;
  }
  return listener.set ? Math.hypot(x - listener.x, y - listener.y) : -1;
}

/** (x, y) is within `m` of who listens: of (meX, meY), my survivor, on a phone; of any survivor on a TV. */
export function nearEar(x: number, y: number, m: number, meX: number, meY: number): boolean {
  return tv ? tv.nearestOf(-1, x, y) <= m : (x - meX) ** 2 + (y - meY) ** 2 <= m * m;
}

/** Volume (0–1) of a sound at world (x, y) for the ear that hears it best; 1 when nobody listens yet. */
export function positionalGain(x: number, y: number): number {
  const d = earM(x, y);
  if (d < 0) return 1;
  const k = Math.max(0, Math.min(1, 1 - (d - POS_FULL_M) / (POS_SILENT_M - POS_FULL_M)));
  return Math.pow(k, 1.6);
}

/** True when (x, y) is within `m` of an ear (false while nobody listens). */
export function withinHearing(x: number, y: number, m: number): boolean {
  const d = earM(x, y);
  return d >= 0 && d <= m;
}

const clampPan = (p: number): number => Math.max(-POS_PAN_MAX, Math.min(POS_PAN_MAX, p));

/** Stereo pan (−0.85…0.85) of a sound at world (x, y); 0 when nobody listens yet. */
export function positionalPan(x: number, y: number): number {
  if (!tv) return listener.set ? clampPan((x - listener.x) / POS_PAN_M) : 0;
  const l = tv.layout;
  let best: LayoutView | null = null;
  let bestSeen = false;
  let bestM = Infinity;
  for (let i = 0; i < l.count; i++) {
    const v = l.views[i] as LayoutView;
    const seen = v.poly.holds(x - v.x, y - v.y);
    if (bestSeen && !seen) continue;
    const m = tv.nearestOf(v.mask, x, y);
    if (best !== null && seen === bestSeen && m >= bestM) continue;
    best = v;
    bestSeen = seen;
    bestM = m;
  }
  if (!best) return 0;
  const p = best.poly;
  const at = Math.max(p.minX, Math.min(p.maxX, x - best.x)); // out of sight: from that view's edge
  return clampPan((at * 2) / l.widthM);
}
