/**
 * Story 9.7d R3 (designer 2026-11-29, "Page 3 ok"): notices and toasts (the toast queue, a crate's line, the auto-quality
 * "Lowered quality … · Settings" notice) use ONE lane at the bottom centre, never the banner zone at the top. The lane
 * keeps clear of every HUD control shown at its height (Ready, centred in the Build phase; the weapon block; the Build
 * cluster, swap, quick-use, ↶): beside them where the row leaves room (shrunk to ≥ 11 px text if it must), else lifted
 * above them; a control across the screen's middle (Ready) is always passed over the top. Each lift is the smallest
 * step (above the row's lowest-topped control), so the lane stays as low as the controls allow. Pure: HudScene draws from it, the one HUD layout test checks it. (The loot line keeps its top place: R2.)
 */
import type { HudRect } from "./hudTopLayout";

/**
 * The weapon plate (CSS px): 206 × 46 at least, its right edge 16 px and bottom 24 px inside the safe area (HudScene
 * draws it; here so the layout test places the same block; the other weapon's line sits 12 px above it).
 */
export const WPN_PLATE_W = 206;
export const WPN_PLATE_H = 46;
export const WPN_RIGHT_CSS = 16;
export const AMMO_MARGIN = 24;

/** The lane's bottom above the safe area's bottom (CSS px: Ready's own margin) and its gap to a control. */
export const NOTICE_BOTTOM_CSS_PX = 24;
export const NOTICE_GAP_CSS_PX = 6;
/** The notice's side margin inside the safe area (CSS px). */
export const NOTICE_SIDE_CSS_PX = 4;
/** The toast's text size (CSS px) and the smallest it may shrink to (the HUD's 11 px floor). */
export const NOTICE_TEXT_CSS_PX = 15;
export const NOTICE_MIN_SCALE = 11 / NOTICE_TEXT_CSS_PX;
/** A notice too wide for its row wraps at this share of its one-line width (two lines, centred). */
export const NOTICE_WRAP_FRAC = 0.62;

export interface NoticePlace extends HudRect {
  /** The plate's (and its text's) scale, NOTICE_MIN_SCALE … 1. */
  scale: number;
  /** 1: the notice on one line (`pw` × `ph`); 2: wrapped on two (`pw2` × `ph2`). */
  lines: 1 | 2;
}

/**
 * Story 9.7d D2 (designer 2026-11-29, "b"): does the notice wait for the centre banner? Yes when its place in the lane
 * (`r`) comes within NOTICE_GAP_CSS_PX of the banner showing now (`banner`, null: none). HudScene then hides it and
 * GameScene holds the toast queue's timer, so no notice is dropped and its time starts when it shows.
 */
export function noticeWaits(r: Readonly<HudRect>, banner: Readonly<HudRect> | null, k: number): boolean {
  if (!banner || banner.w <= 0) return false;
  const g = NOTICE_GAP_CSS_PX * k;
  return r.x < banner.x + banner.w + g && banner.x < r.x + r.w + g && r.y < banner.y + banner.h + g && banner.y < r.y + r.h + g;
}

export function newNoticePlace(): NoticePlace {
  return { x: 0, y: 0, w: 0, h: 0, scale: 1, lines: 1 };
}

/** One row's free span (module scratch: no allocation). */
const row = { lo: 0, hi: 0, top: -Infinity, straddles: false };

function scanRow(keep: readonly HudRect[], n: number, bottom: number, ph: number, gap: number, cx: number, k: number, safeL: number, safeR: number): void {
  const top = bottom - ph;
  row.lo = safeL;
  row.hi = safeR;
  row.top = -Infinity;
  row.straddles = false;
  for (let i = 0; i < n; i++) {
    const r = keep[i] as HudRect;
    if (r.w <= 0 || r.h <= 0) continue;
    if (!(r.y < bottom + gap && top - gap < r.y + r.h)) continue; // not at the lane's height
    row.top = Math.max(row.top, r.y);
    // a control across the screen's middle (Ready) is passed over the top; any other one by its side of the middle
    if (r.x < cx && r.x + r.w > cx) row.straddles = true;
    else if (r.x + r.w <= cx) row.lo = Math.max(row.lo, r.x + r.w + gap);
    else row.hi = Math.min(row.hi, r.x - gap);
  }
}

function put(out: NoticePlace, pw: number, ph: number, scale: number, lines: 1 | 2, bottom: number, cx: number): NoticePlace {
  out.scale = scale;
  out.lines = lines;
  out.w = pw * scale;
  out.h = ph * scale;
  out.x = Math.min(Math.max(cx - out.w / 2, row.lo), row.hi - out.w);
  out.y = bottom - out.h;
  return out;
}

/**
 * Tries the plate (`pw` × `ph` at full size, `lines` lines) on the row ending at `bottom`: at the largest scale ≤ 1 its
 * span allows (`small` false: the row scanned at full height), or at exactly NOTICE_MIN_SCALE (`small`: the row scanned
 * at that smaller height, so a control just above the full plate's top doesn't count). True when it fits (`out` set).
 */
function tryRow(out: NoticePlace, keep: readonly HudRect[], n: number, bottom: number, pw: number, ph: number, lines: 1 | 2, small: boolean, g: { gap: number; cx: number; k: number; safeL: number; safeR: number }): boolean {
  scanRow(keep, n, bottom, small ? ph * NOTICE_MIN_SCALE : ph, g.gap, g.cx, g.k, g.safeL, g.safeR);
  if (row.straddles) return false;
  const fit = Math.min(1, (row.hi - row.lo) / Math.max(1e-6, pw));
  if (fit < NOTICE_MIN_SCALE - 1e-9) return false;
  put(out, pw, ph, small ? NOTICE_MIN_SCALE : fit, lines, bottom, g.cx);
  return true;
}

const geo = { gap: 0, cx: 0, k: 1, safeL: 0, safeR: 0 };

/**
 * The notice plate (`pw` × `ph` canvas px at full size on one line; `pw2` × `ph2` wrapped on two, 0 = it can't wrap) in
 * the bottom-centre lane. `keep[0..n)` are the controls to keep clear of (zero-size rects are skipped), `insets` in CSS
 * px, `k` = canvas px per CSS px. Starting at the bottom, a row with a control across the screen's middle (Ready, also
 * where it steps left of the Build cluster) lifts the lane above it; otherwise the plate takes the free span between the
 * row's controls left and right of the middle, centred where it can, in this order: one line (shrunk if it
 * must, ≥ NOTICE_MIN_SCALE), two lines, one line at the smallest size, two lines at the smallest size. A row where none
 * fits lifts the lane above its lowest-topped control (the smallest step up) and tries again. No allocation.
 */
export function layoutNoticeLane(
  width: number,
  height: number,
  insets: { top: number; right: number; bottom: number; left: number },
  k: number,
  pw: number,
  ph: number,
  pw2: number,
  ph2: number,
  keep: readonly HudRect[],
  n: number,
  out: NoticePlace,
): NoticePlace {
  geo.gap = NOTICE_GAP_CSS_PX * k;
  geo.safeL = (insets.left + NOTICE_SIDE_CSS_PX) * k;
  geo.safeR = width - (insets.right + NOTICE_SIDE_CSS_PX) * k;
  geo.cx = width / 2;
  geo.k = k;
  const wraps = pw2 > 0 && ph2 > 0;
  let bottom = height - (NOTICE_BOTTOM_CSS_PX + insets.bottom) * k;
  // each pass lifts the lane above one control at least: n + 1 passes always end on a free row
  for (let pass = 0; pass <= n; pass++) {
    if (tryRow(out, keep, n, bottom, pw, ph, 1, false, geo)) return out;
    if (wraps && tryRow(out, keep, n, bottom, pw2, ph2, 2, false, geo)) return out;
    if (tryRow(out, keep, n, bottom, pw, ph, 1, true, geo)) return out;
    if (wraps && tryRow(out, keep, n, bottom, pw2, ph2, 2, true, geo)) return out;
    scanRow(keep, n, bottom, ph, geo.gap, geo.cx, k, geo.safeL, geo.safeR);
    if (row.top === -Infinity) {
      // nothing at this height and still too long even wrapped: fitted to the safe width
      put(out, pw, ph, Math.min(1, (row.hi - row.lo) / Math.max(1e-6, pw)), 1, bottom, geo.cx);
      return out;
    }
    bottom = row.top - geo.gap; // above the one-line row's lowest-topped control
  }
  // (not reached: each pass lifts above one more control, and a row with none returns) centred at the last height
  row.lo = geo.safeL;
  row.hi = geo.safeR;
  return put(out, pw, ph, Math.min(1, (geo.safeR - geo.safeL) / Math.max(1e-6, pw)), 1, bottom, geo.cx);
}
