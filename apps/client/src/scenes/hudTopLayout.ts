/**
 * The HUD's top-left HP block (bar, HP text, money line) and the top-centre wave line, as numbers and
 * rects (CSS px × k). HudScene draws them from these constants; Story 6.8 (re-review R1) keeps the
 * event edge arrow off them and the one HUD layout test checks it. No Phaser here (tests import it).
 */
import { waveLine } from "./hudModel";
import { MENU_BUTTON_CSS_PX, MENU_BUTTON_INSET_CSS_PX, PING_BUTTON_CSS_PX, PING_BUTTON_GAP_CSS_PX } from "../ui/sizes";
export const HP_MARGIN = 16;
export const HP_BAR_W = 200;
export const HP_BAR_H = 16;
export const HP_TEXT_PX = 14;
export const MONEY_TEXT_PX = 16;
export const MONEY_GAP_PX = 4;
export const LINE_HEIGHT = 1.3;
export const WAVE_TOP_PX = 12;
export const WAVE_TEXT_PX = 16;
/**
 * Story 10.5 (decision 10.5-B5, main session 2026-11-27): the top band's own margins OVERLAP a top safe-area inset
 * instead of stacking under it (the CSS `max(margin, env(safe-area-inset-top) + gap)` idea): every top-band y is
 * counted from `hudBandTop(inset)`, so the first row (☰, ping, wave line: 12 px margins) sits at
 * max(12, inset + 4) px and the rest keeps its spacing under it. 0 inset: unchanged; 47 px: 8 px higher.
 */
export const TOP_BAND_INSET_OVERLAP_CSS_PX = 8;
export function hudBandTop(insetTop: number): number {
  return Math.max(0, insetTop - TOP_BAND_INSET_OVERLAP_CSS_PX);
}
/**
 * Re-review 3 RR3-3: the widest strings the HUD can show — built with the same functions HudScene uses
 * (`waveLine`, `hpRowText`). HudScene measures them with its own text styles at create and reports
 * the widths (`reportHudTextWidths`); the layouts reserve max(the fallback below, the measurement).
 * `hudTopLayout.test` checks these are the widest strings those functions make.
 */
export const WIDEST_WAVE_LINE = waveLine({ wave: 999, remaining: 9999, buildSecs: -1, endless: true, voting: false });
/** Story 8.7 (decision 8.7 B3): the widest compact wave line (`waveLine(…, true)`), used where the full one would shrink under 11 px. */
export const WIDEST_WAVE_LINE_COMPACT = waveLine({ wave: 999, remaining: 9999, buildSecs: -1, endless: true, voting: false }, true);
/** Story 8.7: the wave line's smallest scale (11 px of 16); under it HudScene shows the compact line. */
export const WAVE_LINE_MIN_SCALE = 11 / 16;
export const WIDEST_HP_TEXT = hpRowText(9999, 9999, true, false);
export const WIDEST_MONEY_TEXT = "$999999";
/** Gear icons beside the HP text at most (one per gear item), each `GEAR_ICON_CSS_PX` + 4 px gap, after an 8 px gap. */
export const MAX_GEAR_ICONS = 5;
export const GEAR_ICON_STEP_CSS_PX = 24 + 4;

/**
 * Fallback widths (CSS px) until HudScene has measured (tests, the first frame): Chromium canvas at
 * 16 / 14 px system-ui measured "Wave 99 · Endless · Zombies 9999" 261.5 px and "HP 175 / 175
 * Burning" 143.4 px (re-review 2 RR2 / RR3), with margins; the money line "$999999" ≈ 60 px.
 */
export const WAVE_LINE_RESERVE_CSS_PX = 296; // Story 9.7a: the widest H1 wave plate, 291.5 px in Oswald
export const HP_TEXT_RESERVE_CSS_PX = 166;
export const MONEY_RESERVE_CSS_PX = 72;
/** The widest HP row: HP text, 8 px, then the gear icons. */
export const HP_ROW_RESERVE_CSS_PX = HP_TEXT_RESERVE_CSS_PX + 8 + MAX_GEAR_ICONS * GEAR_ICON_STEP_CSS_PX;

/**
 * What HudScene measured (CSS px; 0 = not yet). Story 9.7a (H1 plates): `waveLine` = the widest wave PLATE (text +
 * its pads and separator), `hpText` = the widest HP row content (numbers + status chip, no pads, no gear), `money` =
 * the widest money text; measured in Oswald once the face has loaded (HudScene re-reports then).
 */
export const hudTextWidths = { waveLine: 0, hpText: 0, money: 0, q1Wave: 0 };

/**
 * Story 9.7a (H1): the HP plate as drawn now (CSS px; 0 = not drawn yet). It grows to fit the status chip and the gear
 * icons (the pick: "the HP plate grows to fit"), so the wave line beside it starts a band gap right of its CURRENT
 * width (`layoutHpBar`); the keep-off rects of arrows and banners keep using the widest reserve (`layoutHpBlock`).
 */
export const hudLive = { hpPlateW: 0, gearBelow: false };
export function reportHpPlateWidth(css: number): void {
  hudLive.hpPlateW = css;
}

/**
 * Story 9.7d Q1 (designer pick A, 2026-11-29): when the status chip and the gear icons don't fit beside the HP numbers
 * without squeezing the wave line, the gear icons go to a row under the HP bar: the plate grows `HP_GEAR_ROW_CSS_PX`
 * taller and everything under it (the money plate, the held chips) moves down by as much. HudScene reports the choice.
 */
export const HP_GEAR_ROW_CSS_PX = 24;
export function reportHpGearBelow(below: boolean): void {
  hudLive.gearBelow = below;
}
/** The extra height of the HP block now (CSS px): the gear row, or 0. */
export const hpGearRowCss = (): number => (hudLive.gearBelow ? HP_GEAR_ROW_CSS_PX : 0);

/**
 * Q1's reference wave line: the wave plate that must keep its 16 px beside the HP plate (wave 99, 999 zombies: a long
 * in-play line; the endless 9999 one is the keep-off reserve, `WIDEST_WAVE_LINE`). HudScene measures its plate.
 */
export const Q1_WAVE_LINE = waveLine({ wave: 99, remaining: 999, buildSecs: -1, endless: false, voting: false });
/** Until HudScene has measured the Q1 line's plate (tests, the first frame): its Oswald 16 px plate, ≈ 206 px. */
export const Q1_WAVE_RESERVE_CSS_PX = 210;
const q1WaveW = (): number => (hudTextWidths.q1Wave > 0 ? hudTextWidths.q1Wave : Q1_WAVE_RESERVE_CSS_PX);

/**
 * Q1: the HP plate's width (CSS px) with the gear beside the numbers — the pads, the numbers at full HP (`numbersCss`),
 * the WIDEST status chip (8 px gap + `chipCss`, whether a chip shows or not: so Burning / Acid coming and going never
 * flips the layout) and `n` gear icons (8 px, then 24 px apart, 20 px wide); at least the old bar's 204 px.
 */
export function hpPlateBesideCss(numbersCss: number, chipCss: number, n: number): number {
  const gear = n > 0 ? 8 + n * HP_GEAR_STEP_CSS_PX - (HP_GEAR_STEP_CSS_PX - HP_GEAR_ICON_CSS_PX) : 0;
  return Math.max(HP_BAR_W + 4, 2 * HP_PLATE_PAD_X + numbersCss + 8 + chipCss + gear);
}

/**
 * Q1: do the gear icons go under the HP bar? Yes when there are some and, with them beside the numbers (`besideCss`,
 * `hpPlateBesideCss`), the room left for the wave line (a band gap right of the plate to a band gap before the ping
 * button) is narrower than the Q1 wave plate (`waveCss`). It depends only on the gear count, the max HP, the screen and
 * the measured widths, never on the HP or the status chip of a frame, so it never flickers. While the Behemoth is on
 * (`bossOn`: its bar, until it fades after the kill, or its P1 banner) the gear stays beside, as built in 9.7a: the taller plate would push the boss bar
 * down and shrink the P1 banner at 568 × 320 (to 36 % of its art; 20 % under a 20 px top inset). One switch at its
 * arrival and one at its end.
 */
export function hpGearBelow(width: number, insets: Pick<HudInsets, "left" | "right">, k: number, besideCss: number, n: number, waveCss = q1WaveW(), bossOn = false): boolean {
  if (n <= 0 || bossOn) return false;
  const left = HP_MARGIN + insets.left - 2 + besideCss + HUD_BAND_GAP_CSS_PX;
  const right = pingButtonLeft(width, insets, k) / k - HUD_BAND_GAP_CSS_PX;
  return right - left < waveCss;
}

/** Story 9.7a (H1): the plates' numbers (CSS px). The HP plate fills the HP block (`layoutHpBlock`). */
export const HP_PLATE_PAD_X = 10;
/** The gear icons on the HP plate (20 px, 24 px apart; the page's `h1` HP row). */
export const HP_GEAR_ICON_CSS_PX = 20;
export const HP_GEAR_STEP_CSS_PX = 24;
/** The money plate under the HP plate: 25 px tall, the text 11 px in from its left. */
export const MONEY_PLATE_H_CSS_PX = 25;
export const MONEY_PLATE_PAD_X = 11;
/** The wave plate reaches 3 px above and below the wave text's line. */
export const WAVE_PLATE_PAD_Y = 3;
export const WAVE_PLATE_PAD_X = 12;
/** Between the wave plate's two parts: 6 px, a 1.5 px tick, 6.5 px. */
export const WAVE_SEP_W = 14;

/**
 * Story 9.7a (H1): a wave line in the plate's two parts, upper case — the head in white ("WAVE 1") and the tail in grey
 * or amber ("ZOMBIES 14", "IN 29 S"), split at the first " · " or " in "; a line with neither has no tail ("GET READY").
 */
export function splitWaveLine(line: string): [string, string] {
  const dot = line.indexOf("·");
  const at = line.indexOf(" in ");
  let head = line;
  let tail = "";
  if (dot >= 0 && (at < 0 || dot < at)) {
    head = line.slice(0, dot);
    tail = line.slice(dot + 1);
  } else if (at >= 0) {
    head = line.slice(0, at);
    tail = line.slice(at + 1);
  }
  return [head.trim().toUpperCase(), tail.trim().replace(/\s+·\s+/g, " · ").toUpperCase()];
}

/**
 * HudScene: the measured widths of the widest strings, in CSS px — at create, and again once Oswald has loaded
 * (Story 9.7a: the HUD's face is a web font; a fallback measurement never stays the reserve). Stored in CSS px, so a
 * resize or DPR change moves them by < 1 px (inside the reserves' margins).
 */
export function reportHudTextWidths(waveLineCss: number, hpTextCss: number, moneyCss: number, q1WaveCss = 0): void {
  hudTextWidths.q1Wave = q1WaveCss;
  hudTextWidths.waveLine = waveLineCss;
  hudTextWidths.hpText = hpTextCss;
  hudTextWidths.money = moneyCss;
}

const waveLineW = (): number => Math.max(WAVE_LINE_RESERVE_CSS_PX, hudTextWidths.waveLine + 8);
// Story 9.7d Q1: with the gear row under the bar, the row holds only the numbers and the chip (the gear row is narrower)
const hpRowW = (): number =>
  hudLive.gearBelow
    ? Math.max(HP_BAR_W + 4, Math.max(HP_TEXT_RESERVE_CSS_PX, hudTextWidths.hpText + 4), 2 * HP_PLATE_PAD_X + MAX_GEAR_ICONS * HP_GEAR_STEP_CSS_PX)
    : Math.max(HP_BAR_W + 4, Math.max(HP_TEXT_RESERVE_CSS_PX, hudTextWidths.hpText + 4) + 8 + MAX_GEAR_ICONS * GEAR_ICON_STEP_CSS_PX);
const moneyW = (): number => Math.max(MONEY_RESERVE_CSS_PX, hudTextWidths.money + 2 * MONEY_PLATE_PAD_X + 2);

/** The HP text exactly as HudScene draws it (Story 4.8: Burning / Acid). */
export function hpRowText(hp: number, maxHp: number, burning: boolean, inAcid: boolean): string {
  return burning ? `HP ${Math.ceil(hp)} / ${maxHp}   Burning` : inAcid ? `HP ${Math.ceil(hp)} / ${maxHp}   Acid` : `HP ${Math.ceil(hp)} / ${maxHp}`;
}

export interface HudRect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface HudInsets {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/**
 * The HP block's top part (re-review 3 RR3-2): the bar's backing (2 px round it) and the HP row under
 * it (text + gear icons, at its widest).
 */
export function layoutHpBlock(insets: HudInsets, k: number, out: HudRect): HudRect {
  out.x = (HP_MARGIN + insets.left - 2) * k;
  out.y = (HP_MARGIN + hudBandTop(insets.top) - 2) * k;
  out.w = (hpRowW() + 2) * k;
  out.h = (2 + HP_BAR_H + 4 + HP_TEXT_PX * LINE_HEIGHT + hpGearRowCss()) * k; // Story 9.7d Q1: + the gear row under the bar
  return out;
}

/** The money line under the HP row (its own short rect: re-review 3 RR3-2). */
export function layoutMoneyLine(insets: HudInsets, k: number, out: HudRect): HudRect {
  out.x = (HP_MARGIN + insets.left - 2) * k;
  out.y = (HP_MARGIN + hudBandTop(insets.top) + HP_BAR_H + 4 + HP_TEXT_PX * LINE_HEIGHT + hpGearRowCss()) * k; // Q1: under the gear row
  out.w = (moneyW() + 2) * k;
  out.h = (MONEY_GAP_PX + MONEY_PLATE_H_CSS_PX) * k; // Story 9.7a: the money plate (4 px under the HP plate)
  return out;
}

/** Story 6.14: the gap kept between two top-band blocks (HP bar, wave line, boss bar, banner; CSS px). */
export const HUD_BAND_GAP_CSS_PX = 6;
/** The centre banner (HudScene): 34 px bold, centred at 32 % of the screen height unless pushed down (Story 6.14). */
export const BANNER_TEXT_PX = 34;
export const BANNER_Y_FRAC = 0.32;
/** The banner's side margin inside the safe area (CSS px; it wraps there, Story 6.14). */
export const BANNER_SIDE_CSS_PX = 8;

/**
 * The HP bar with its 2 px backing (top left). Story 9.7a (H1): the HP plate as drawn NOW — the HP block's height,
 * at least the old bar's 204 px wide, wider while it holds the status chip and the gear icons (`hudLive`).
 */
export function layoutHpBar(insets: HudInsets, k: number, out: HudRect): HudRect {
  out.x = (HP_MARGIN + insets.left - 2) * k;
  out.y = (HP_MARGIN + hudBandTop(insets.top) - 2) * k;
  out.w = Math.max(HP_BAR_W + 4, hudLive.hpPlateW) * k;
  out.h = (2 + HP_BAR_H + 4 + HP_TEXT_PX * LINE_HEIGHT + hpGearRowCss()) * k; // Story 9.7d Q1
  return out;
}

/** Story 6.14: the HP row under the bar (HP text + gear icons, at its widest). */
export function layoutHpRow(insets: HudInsets, k: number, out: HudRect): HudRect {
  layoutHpBlock(insets, k, out);
  const top = (HP_MARGIN + hudBandTop(insets.top) + HP_BAR_H + 2) * k;
  out.h = out.y + out.h - top;
  out.y = top;
  return out;
}

const barScratch: HudRect = { x: 0, y: 0, w: 0, h: 0 };

/** Story 8.7: the ping button's left edge (canvas px): `PING_BUTTON_GAP_CSS_PX` left of ☰. */
export function pingButtonLeft(width: number, insets: Pick<HudInsets, "right">, k: number): number {
  return width - (MENU_BUTTON_INSET_CSS_PX + insets.right + MENU_BUTTON_CSS_PX + PING_BUTTON_GAP_CSS_PX + PING_BUTTON_CSS_PX) * k;
}

/**
 * Story 8.7 (AC 2, Q14): the ping button — 48 CSS px, top right, left of ☰ with a 12 px gap, at ☰'s height. Laid out
 * in every mode (HudScene hides it while holding a building, reconnecting, out, in the lobby and on Results).
 */
export function layoutPingButton(width: number, insets: Pick<HudInsets, "right" | "top">, k: number, out: HudRect): HudRect {
  out.x = pingButtonLeft(width, insets, k);
  out.y = (MENU_BUTTON_INSET_CSS_PX + hudBandTop(insets.top)) * k;
  out.w = out.h = PING_BUTTON_CSS_PX * k;
  return out;
}

/**
 * The wave line ("Wave n · Zombies m"): centred at the top; Story 6.14 — where that would touch the
 * HP bar (568 × 320, 640 × 360, 800 × 360), its rect starts `HUD_BAND_GAP_CSS_PX` right of the bar and
 * ends that far before ☰ at most (HudScene shrinks a line wider than that: `placeWaveText`).
 */
export function layoutWaveLine(width: number, insets: HudInsets, k: number, out: HudRect): HudRect {
  const reserve = waveLineW() * k;
  const gap = HUD_BAND_GAP_CSS_PX * k;
  const bar = layoutHpBar(insets, k, barScratch);
  const left = Math.max(width / 2 - reserve / 2, bar.x + bar.w + gap);
  // Story 8.7 (AC 2, R11): it ends a band gap before the ping button (left of ☰).
  const pingLeft = pingButtonLeft(width, insets, k);
  out.x = left;
  out.w = Math.max(0, Math.min(reserve, pingLeft - gap - left));
  out.y = (WAVE_TOP_PX - WAVE_PLATE_PAD_Y + hudBandTop(insets.top)) * k; // Story 9.7a: the wave plate
  out.h = (WAVE_TEXT_PX * LINE_HEIGHT + 2 * WAVE_PLATE_PAD_Y) * k;
  return out;
}

const waveScratch: HudRect = { x: 0, y: 0, w: 0, h: 0 };

/**
 * Story 6.14: where HudScene draws a wave line `textW` px wide (unscaled): its centre x (the text's
 * origin is 0.5, 0) — the screen's centre when the line fits there — and a scale ≤ 1 so it fits the rect.
 */
export function placeWaveText(width: number, insets: HudInsets, k: number, textW: number, out: { x: number; scale: number }): { x: number; scale: number } {
  const r = layoutWaveLine(width, insets, k, waveScratch);
  out.scale = textW > r.w && textW > 0 ? r.w / textW : 1;
  const dw = textW * out.scale;
  out.x = Math.min(Math.max(width / 2, r.x + dw / 2), r.x + r.w - dw / 2);
  return out;
}

/**
 * Story 8.7 (decision 8.7 B3): which wave line HudScene draws — the full one (`fullW` px wide, unscaled) unless it would
 * shrink under `WAVE_LINE_MIN_SCALE` (11 px) beside the ping button, then the compact one (`compactW`). Writes the
 * choice, its centre x and scale into `out`.
 */
export function fitWaveText(width: number, insets: HudInsets, k: number, fullW: number, compactW: number, out: { x: number; scale: number; compact: boolean }): { x: number; scale: number; compact: boolean } {
  placeWaveText(width, insets, k, fullW, out);
  out.compact = out.scale < WAVE_LINE_MIN_SCALE && compactW < fullW;
  if (out.compact) placeWaveText(width, insets, k, compactW, out);
  return out;
}

/** Story 6.14: the banner's wrap width — inside the safe area, `BANNER_SIDE_CSS_PX` from its sides. */
export function bannerWrapWidth(width: number, insets: HudInsets, k: number): number {
  return Math.min(width * 0.92, width - (insets.left + insets.right + 2 * BANNER_SIDE_CSS_PX) * k);
}

const bandScratch: HudRect[] = [0, 1, 2, 3].map(() => ({ x: 0, y: 0, w: 0, h: 0 }));

/**
 * Story 6.14: the banner (`textW` × `textH` px, centred) at 32 % of the height, pushed down below every
 * top-band block it would cross (HP block, money line, wave line and — while it shows — the boss bar:
 * `boss`, its rect), `HUD_BAND_GAP_CSS_PX` clear.
 */
export function layoutBanner(width: number, height: number, insets: HudInsets, k: number, textW: number, textH: number, boss: Readonly<HudRect> | null, out: HudRect): HudRect {
  out.w = textW;
  out.h = textH;
  out.x = width / 2 - textW / 2;
  let top = height * BANNER_Y_FRAC - textH / 2;
  const gap = HUD_BAND_GAP_CSS_PX * k;
  const band = bandScratch;
  layoutHpBlock(insets, k, band[0] as HudRect);
  layoutMoneyLine(insets, k, band[1] as HudRect);
  layoutWaveLine(width, insets, k, band[2] as HudRect);
  const n = boss ? 4 : 3;
  if (boss) Object.assign(band[3] as HudRect, boss);
  for (let i = 0; i < n; i++) {
    const r = band[i] as HudRect;
    if (out.x < r.x + r.w + gap && r.x < out.x + out.w + gap && top < r.y + r.h + gap) top = r.y + r.h + gap;
  }
  out.y = top;
  return out;
}

/** The status line's widest letter on average (CSS px): its text is never wider than this times its length. */
const STATUS_CHAR_CSS_PX = 9.5;
/** Story 14.5: where HudScene draws the status line (under the wave line, centred) when it has `chars` letters; a safe upper bound of its width. */
export function statusLineRect(width: number, insets: HudInsets, k: number, chars: number, out: HudRect): HudRect {
  out.w = chars * STATUS_CHAR_CSS_PX * k;
  out.x = (width - out.w) / 2;
  out.y = (WAVE_TOP_PX + hudBandTop(insets.top) + WAVE_TEXT_PX + 12) * k;
  out.h = 24 * k;
  return out;
}

/**
 * Story 7.12 (BF2, brief 31 / R11): the toast line (HudScene: under the wave line and the status line,
 * centred) and, for a loot find, the bag icon left of it. Its top in CSS px from the top inset — the
 * same sum HudScene places the toast at (wave text, 12 px, status text, 12 px).
 */
export const TOAST_TOP_CSS_PX = WAVE_TOP_PX + WAVE_TEXT_PX + 12 + 18 + 12;
export const TOAST_TEXT_CSS_PX = 18;
/** The loot line's bag icon (CSS px) and its gap to the text. */
export const LOOT_ICON_CSS_PX = 22;
export const LOOT_ICON_GAP_CSS_PX = 6;
/** The widest loot line: a 16-character lobby name + " found a bag!". */
export const WIDEST_LOOT_LINE = "WWWWWWWWWWWWWWWW found a bag!";

const moneyScratch: HudRect = { x: 0, y: 0, w: 0, h: 0 };
const hpBlockScratch: HudRect = { x: 0, y: 0, w: 0, h: 0 };

/**
 * The loot line for a text `textW` px wide (unscaled, scaled px): icon + gap + text, centred on the
 * screen (the toast's centre), `TOAST_TOP_CSS_PX` below the top inset; where that would touch the
 * money line (568 × 320 with a long name) it starts `HUD_BAND_GAP_CSS_PX` right of it, and a line
 * wider than the room left before the right inset is scaled down (`scale` ≤ 1, ≥ 11/18). While the
 * boss bar shows (`boss`, its rect: wave 10), the line goes `HUD_BAND_GAP_CSS_PX` under it. Story 9.7d R2 (designer
 * 2026-11-29): while a centre banner shows (`banner`, its rect: the M1 plate or the boss's P1 arrival banner), the line
 * goes just under it the same way (under whichever of the two it would touch last). Writes the whole rect (icon
 * included) and `scale`; the text's centre is `x + icon + gap + w_text / 2`.
 */
export function layoutLootLine(width: number, insets: HudInsets, k: number, textW: number, out: HudRect & { scale: number }, boss: Readonly<HudRect> | null = null, height = Infinity, banner: Readonly<HudRect> | null = null): HudRect & { scale: number } {
  const gap = HUD_BAND_GAP_CSS_PX * k;
  const fullH = Math.max(LOOT_ICON_CSS_PX, TOAST_TEXT_CSS_PX * LINE_HEIGHT) * k;
  out.y = (TOAST_TOP_CSS_PX + hudBandTop(insets.top)) * k;
  out.scale = 1;
  // the rect to go under: the boss bar, then (R2) the centre banner if the line would still touch it
  let under: Readonly<HudRect> | null = null;
  if (boss && out.y < boss.y + boss.h + gap && boss.y < out.y + fullH + gap) under = boss;
  const top = under ? under.y + under.h + gap : out.y;
  if (banner && banner.w > 0 && top < banner.y + banner.h + gap && banner.y < top + fullH + gap) under = banner;
  if (under) {
    // under the boss bar (or, R2, the centre banner); on a short screen (568 × 320) the line shrinks (≥ 11 px text)
    // and the gap narrows (≥ 2 px) so it keeps the survivor's `LOOT_LINE_CENTRE_CLEAR_CSS_PX` where it can
    const room = height / 2 - LOOT_LINE_CENTRE_CLEAR_CSS_PX * k - (under.y + under.h);
    // Story 10.5 (B5): under a top inset (568 × 320 + 20 px) the gap may close to 0 (touching, never overlapping)
    // before the line would cross the survivor's clear zone.
    const g = Math.max(0, Math.min(gap, room - fullH * LOOT_LINE_MIN_SCALE));
    out.y = under.y + under.h + g;
    out.scale = Math.max(LOOT_LINE_MIN_SCALE, Math.min(1, (room - g) / fullH));
  }
  const money = layoutMoneyLine(insets, k, moneyScratch);
  out.h = fullH * out.scale;
  const icon = (LOOT_ICON_CSS_PX + LOOT_ICON_GAP_CSS_PX) * k * out.scale;
  const maxRight = width - insets.right * k;
  let touchesMoney = out.y < money.y + money.h + gap && money.y < out.y + out.h + gap;
  let minLeft = touchesMoney ? money.x + money.w + gap : insets.left * k;
  // Story 9.7d Q1: the taller HP plate (gear row under the bar) can reach the line's height too: start right of it, or,
  // where the line would shrink under 11 px there (568 × 320, a long name), go just under the plate
  const hp = layoutHpBlock(insets, k, hpBlockScratch);
  if (out.y < hp.y + hp.h + gap && hp.y < out.y + out.h + gap) {
    if ((maxRight - (hp.x + hp.w + gap) - icon) / Math.max(1e-6, textW) >= LOOT_LINE_MIN_SCALE) minLeft = Math.max(minLeft, hp.x + hp.w + gap);
    else {
      out.y = hp.y + hp.h + gap;
      touchesMoney = out.y < money.y + money.h + gap && money.y < out.y + out.h + gap;
      minLeft = touchesMoney ? money.x + money.w + gap : insets.left * k;
    }
  }
  out.scale = Math.min(out.scale, Math.max(0, (maxRight - minLeft - icon) / Math.max(1e-6, textW)));
  out.w = icon + textW * out.scale;
  out.x = Math.min(Math.max(width / 2 - (out.w - icon) / 2 - icon, minLeft), maxRight - out.w); // the text centred when it fits
  return out;
}

/**
 * Story 9.7d (review L2): the M1 loot text as drawn on the loot line's rect `r` (`layoutLootLine`). `leadW` = the dot
 * spot before the text, `textW` = "BAG FOUND · name" at full size, `padW` = the pad after it (canvas px), `minTs` = the
 * text scale of its 11 px floor. The text takes the layout's scale (it was measured at the drawn size), never under
 * the floor; where the floor makes it wider than `r`, the plate widens and shifts left so it never passes the safe
 * right edge (`maxRight`). Writes the text scale `ts` and the plate's `x` / `w`.
 */
export function fitLootText(r: Readonly<HudRect> & { scale: number }, leadW: number, textW: number, padW: number, minTs: number, maxRight: number, out: { ts: number; x: number; w: number }): { ts: number; x: number; w: number } {
  out.ts = Math.min(1, Math.max(r.scale, minTs));
  out.w = Math.max(r.w, leadW + textW * out.ts + padW);
  out.x = r.x + Math.min(0, maxRight - (r.x + out.w));
  return out;
}

const waitScratch = { x: 0, y: 0, w: 0, h: 0, scale: 1 };

/**
 * Story 9.7d D1 (designer 2026-11-29, "b"): does the loot line wait for the centre banner? Yes when, laid out under
 * `banner` (`layoutLootLine`), it would still reach into the survivor's 48 px (no room under the banner even at its
 * smallest): HudScene then hides it and GameScene holds its timer until the banner ends (≤ 1.9 s), when it shows in its
 * normal place. With room, or with no banner, it never waits.
 */
export function lootLineWaits(width: number, insets: HudInsets, k: number, textW: number, boss: Readonly<HudRect> | null, height: number, banner: Readonly<HudRect> | null): boolean {
  if (!banner || banner.w <= 0) return false;
  const r = layoutLootLine(width, insets, k, textW, waitScratch, boss, height, banner);
  const underBanner = r.y >= banner.y + banner.h - 1e-6;
  return underBanner && r.y + r.h > height / 2 - LOOT_LINE_CENTRE_CLEAR_CSS_PX * k + 1e-6;
}

/** The smallest loot line (11 px text of 18) and the survivor's clearance it keeps (the HUD's 48 px rule). */
export const LOOT_LINE_MIN_SCALE = 11 / 18;
export const LOOT_LINE_CENTRE_CLEAR_CSS_PX = 48;
