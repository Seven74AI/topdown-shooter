/**
 * Story 9.7d R1 (designer 2026-11-29, "Page 3 ok"): the Behemoth's DANGER edge panel (the P1 look, unchanged) steps inward
 * past the HUD buttons at its height — ☰, ping, swap, quick-use — so it never sits on one, with a gap, and still points at
 * the boss (its chevrons keep the marker's angle). Pure: BossHud draws from it, the one HUD layout test checks it.
 */
import type { HudRect } from "./hudTopLayout";

/** BossHud's numbers for the panel (CSS px): the marker's edge margin, the panel's scale of its art, the chevrons' room. */
export const MARKER_MARGIN_CSS_PX = 30;
export const PANEL_SCALE = 0.75;
export const CHEVRON_ROOM_CSS_PX = 38;
/** R1: the gap the panel (and its chevrons) keeps from a button (CSS px). */
export const DANGER_BUTTON_GAP_CSS_PX = 6;
/**
 * Review M1 (hysteresis): a button the panel stepped past last frame keeps it stepped until the panel is this much
 * further clear of it (CSS px, on every side), so a bearing at the threshold can't flip it between its two places.
 */
export const DANGER_HOLD_CSS_PX = 8;

export interface DangerPlace {
  /** The panel's centre (canvas px). */
  x: number;
  y: number;
  /** The panel and the chevrons on the boss's side, the rect R1 keeps off the buttons (canvas px). */
  fx: number;
  fy: number;
  fw: number;
  fh: number;
  /** Review M1: bit i set = the panel stepped past `keep[i]` (the last call; HudScene keeps one slot per button). */
  stepped: number;
}

export function newDangerPlace(): DangerPlace {
  return { x: 0, y: 0, fx: 0, fy: 0, fw: 0, fh: 0, stepped: 0 };
}

function footprint(out: DangerPlace, pw: number, ph: number, ca: number, sa: number, room: number): void {
  // the chevrons march out of the panel toward the boss: count their room on that side
  const ex = room * Math.abs(ca);
  const ey = room * Math.abs(sa);
  out.fx = out.x - pw / 2 - (ca < 0 ? ex : 0);
  out.fw = pw + ex;
  out.fy = out.y - ph / 2 - (sa < 0 ? ey : 0);
  out.fh = ph + ey;
}

/**
 * Where the panel goes for a marker at (`mx`, `my`) pointing at `angle` (canvas px, radians): stepped in from the edge so
 * its chevrons fit on the boss's side and kept inside the safe area (as before 9.7d); then (R1) moved inward along the
 * screen's width past every rect of `keep[0..n)` its footprint would touch (`gap` px clear). A rect it stepped past
 * on the last call (`out.stepped`, so pass the same `out` every frame and keep each button in its own slot) counts
 * `DANGER_HOLD_CSS_PX` wider (review M1). `pw` × `ph` = the panel's size, `insets` in CSS px, `k` = canvas px per CSS px.
 * No allocation.
 */
export function placeDangerPanel(
  mx: number,
  my: number,
  angle: number,
  w: number,
  h: number,
  insets: { top: number; right: number; bottom: number; left: number },
  k: number,
  pw: number,
  ph: number,
  keep: readonly HudRect[],
  n: number,
  out: DangerPlace,
): DangerPlace {
  const room = CHEVRON_ROOM_CSS_PX * k;
  const margin = MARKER_MARGIN_CSS_PX * k;
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  const minX = pw / 2 + (insets.left + 4) * k;
  const maxX = w - pw / 2 - (insets.right + 4) * k;
  out.x = Math.max(minX, Math.min(maxX, mx - ca * (room + pw / 2 - margin)));
  out.y = Math.max(ph / 2 + insets.top * k + 4 * k, Math.min(h - ph / 2 - (insets.bottom + 4) * k, my - sa * (room + ph / 2 - margin)));
  footprint(out, pw, ph, ca, sa, room);
  const gap = DANGER_BUTTON_GAP_CSS_PX * k;
  const hold = DANGER_HOLD_CSS_PX * k;
  const was = out.stepped;
  let now = 0;
  // R1: step inward (toward the screen's middle) past each button it touches; a step can bring it onto another one, so
  // repeat (at most once per button)
  for (let pass = 0; pass <= n; pass++) {
    let moved = false;
    for (let i = 0; i < n; i++) {
      const r = keep[i] as HudRect;
      if (r.w <= 0 || r.h <= 0) continue;
      const g = (was >> i) & 1 ? gap + hold : gap; // review M1: held a little longer once stepped past
      const hit = out.fx < r.x + r.w + g && r.x - g < out.fx + out.fw && out.fy < r.y + r.h + g && r.y - g < out.fy + out.fh;
      if (!hit) continue;
      now |= 1 << i;
      const rightSide = out.x >= w / 2;
      // inward only (a hit inside the hold margin alone never pushes it back out)
      const dx = rightSide ? Math.min(0, r.x - gap - (out.fx + out.fw)) : Math.max(0, r.x + r.w + gap - out.fx);
      if (dx === 0) continue;
      out.x += dx;
      out.fx += dx;
      moved = true;
    }
    if (!moved) break;
  }
  out.stepped = now;
  return out;
}
