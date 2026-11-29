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
/** The attack plate's gap to the panel when it sits beside it (CSS px; BossHud's number). */
export const PLATE_GAP_CSS_PX = 4;

/** Story 9.7d D4: the SLAM / CHARGE / THROW plate beside the panel (its centre) and its rect with the time bar under it. */
export interface AttackPlace {
  qx: number;
  qy: number;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Re-review RR1-L1: the side it took — 1 above / below the panel, 0 beside it, −1 not placed yet. */
  vertical: number;
}

/** Re-review RR1-L1: the plate keeps its side until the panel is this far past the screen's diagonal (CSS px). */
export const PLATE_SIDE_HOLD_CSS_PX = 8;

/**
 * Where the attack plate (`lw` × `lh`, plus `below` px of time bar under it) sits next to the panel at (`x`, `y`)
 * (`pw` × `ph`): on the side toward the screen centre — above / below it when the centre is more that way (relative to
 * the screen's shape), else beside it — kept on screen horizontally. The side is judged from (`ax`, `ay`): the panel's
 * place before R1 stepped it (default: where it is), so a panel stepped past the middle keeps its plate on the same side.
 * Near the diagonal it keeps the side it had (`prev`, the last frame's `vertical`) until the anchor is
 * PLATE_SIDE_HOLD_CSS_PX past it (re-review RR1-L1). BossHud draws it here; R1 keeps it off the buttons.
 */
export function placeAttackPlate(x: number, y: number, pw: number, ph: number, lw: number, lh: number, below: number, w: number, h: number, k: number, out: AttackPlace, ax = x, ay = y, prev = -1): AttackPlace {
  const towardX = w / 2 - ax;
  const towardY = h / 2 - ay;
  let qx = x;
  let qy = y;
  // the diagonal test as a distance (px) from the screen's diagonal through the centre
  const d = (Math.abs(towardY) * w - Math.abs(towardX) * h) / Math.hypot(w, h);
  const m = PLATE_SIDE_HOLD_CSS_PX * k;
  const vertical = prev === 1 ? d >= -m : prev === 0 ? d > m : d >= 0;
  out.vertical = vertical ? 1 : 0;
  if (vertical) qy = y + Math.sign(towardY || 1) * ((ph + lh) / 2 - 8 * k);
  else qx = x + Math.sign(towardX) * ((pw + lw) / 2 + PLATE_GAP_CSS_PX * k);
  qx = Math.max(lw / 2, Math.min(w - lw / 2, qx));
  out.qx = qx;
  out.qy = qy;
  out.x = qx - lw / 2;
  out.y = qy - lh / 2;
  out.w = lw;
  out.h = lh + below;
  return out;
}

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
  /** Re-review RR1-M1: the same for the attack plate (its own hold; never the panel's). */
  plateStepped: number;
  /** Story 9.7d D4: the attack plate's place (w = 0: no plate this call). */
  plate: AttackPlace;
}

export function newDangerPlace(): DangerPlace {
  return { x: 0, y: 0, fx: 0, fy: 0, fw: 0, fh: 0, stepped: 0, plateStepped: 0, plate: { qx: 0, qy: 0, x: 0, y: 0, w: 0, h: 0, vertical: -1 } };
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
 * Story 9.7d D4 (designer 2026-11-29, "a"): with an attack plate (`lw` × `lh` + `below`, `placeAttackPlate`) its rect
 * steps past the buttons too, with the panel (same hold). No allocation.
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
  lw = 0,
  lh = 0,
  below = 0,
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
  const pl = out.plate;
  const plate = lw > 0 && lh > 0;
  const ax = out.x; // the plate's side is judged from here (before any step)
  const ay = out.y;
  const side = pl.vertical; // RR1-L1: the side it had last frame
  if (plate) placeAttackPlate(out.x, out.y, pw, ph, lw, lh, below, w, h, k, pl, ax, ay, side);
  else {
    pl.w = 0;
    pl.vertical = -1;
  }
  const gap = DANGER_BUTTON_GAP_CSS_PX * k;
  const hold = DANGER_HOLD_CSS_PX * k;
  // re-review RR1-M1: one memory per rect — the panel's hold follows only the panel's hits, the plate's only the plate's
  // (a plate resting inside a button's hold margin must not keep the panel's hold on)
  const was = out.stepped;
  const wasPlate = out.plateStepped;
  let now = 0;
  let nowPlate = 0;
  // R1: step inward (toward the screen's middle) past each button it touches; a step can bring it onto another one, so
  // repeat (at most once per button)
  for (let pass = 0; pass <= n; pass++) {
    let moved = false;
    for (let i = 0; i < n; i++) {
      const r = keep[i] as HudRect;
      if (r.w <= 0 || r.h <= 0) continue;
      const g = (was >> i) & 1 ? gap + hold : gap; // review M1: held a little longer once stepped past
      const gp = (wasPlate >> i) & 1 ? gap + hold : gap;
      const hitPanel = out.fx < r.x + r.w + g && r.x - g < out.fx + out.fw && out.fy < r.y + r.h + g && r.y - g < out.fy + out.fh;
      const hitPlate = plate && pl.x < r.x + r.w + gp && r.x - gp < pl.x + pl.w && pl.y < r.y + r.h + gp && r.y - gp < pl.y + pl.h;
      if (!hitPanel && !hitPlate) continue;
      if (hitPanel) now |= 1 << i;
      if (hitPlate) nowPlate |= 1 << i;
      const rightSide = out.x >= w / 2;
      // inward only (a hit inside the hold margin alone never pushes it back out); the more inward of the two rects' steps
      let dx = 0;
      if (rightSide) {
        if (hitPanel) dx = Math.min(dx, r.x - gap - (out.fx + out.fw));
        if (hitPlate) dx = Math.min(dx, r.x - gap - (pl.x + pl.w));
      } else {
        if (hitPanel) dx = Math.max(dx, r.x + r.w + gap - out.fx);
        if (hitPlate) dx = Math.max(dx, r.x + r.w + gap - pl.x);
      }
      if (dx === 0) continue;
      out.x += dx;
      out.fx += dx;
      if (plate) placeAttackPlate(out.x, out.y, pw, ph, lw, lh, below, w, h, k, pl, ax, ay, side); // (same side as before the step)
      moved = true;
    }
    if (!moved) break;
  }
  out.stepped = now;
  out.plateStepped = nowPlate;
  return out;
}
