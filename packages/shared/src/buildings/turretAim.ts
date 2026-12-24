import type { TurretStats } from "../config/balanceSchema";

/** Below this length an aim has no direction. */
export const MIN_AIM = 1e-6;

/**
 * The grid's cell lists are one tick old here: a zombie moves far less than this per tick (Walkers
 * 1.2 m/s × crowd factor 2 = 0.12 m), so widening the query by 1 m finds every zombie whose
 * current centre is in range.
 */
export const GRID_STALE_MARGIN_M = 1;

/** `leadAim`'s answer: the unit direction, and how far away the aimed point is (below `MIN_AIM`: no direction). One record, valid until the next call. */
const out = { x: 1, y: 0, lenM: 0 };

/**
 * Story 3.6: where a turret at (cx, cy) aims for a target at (zx, zy) that was at (pzx, pzy) a tick ago: a first-order
 * lead, the place it will be after the shot's flight at its last-tick velocity. No allocation.
 */
export function leadAim(t: Readonly<TurretStats>, cx: number, cy: number, zx: number, zy: number, pzx: number, pzy: number, dtS: number): Readonly<typeof out> {
  const dist = Math.sqrt((zx - cx) * (zx - cx) + (zy - cy) * (zy - cy));
  const flightTicks = Math.max(0, dist - t.muzzleM) / (t.projectileSpeedMps * dtS);
  let ax = zx + (zx - pzx) * flightTicks - cx;
  let ay = zy + (zy - pzy) * flightTicks - cy;
  let al = Math.sqrt(ax * ax + ay * ay);
  if (al < MIN_AIM) {
    ax = zx - cx;
    ay = zy - cy;
    al = Math.sqrt(ax * ax + ay * ay);
  }
  out.lenM = al;
  if (al >= MIN_AIM) {
    out.x = ax / al;
    out.y = ay / al;
  }
  return out;
}
