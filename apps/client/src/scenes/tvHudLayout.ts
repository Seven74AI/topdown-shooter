import { MAX_PLAYERS } from "@topdown/shared";
import type { SplitMap } from "../render/split/splitMap";
import type { HudRect } from "./hudTopLayout";

/**
 * Story 16.6 part B (designer picks PL A, TP A, BO A, LN B of `docs/art/tv-display`): where everything stands on the TV. One idea:
 * everything is told once, on plates inside the screen's edge band (107 of 1080), and the street belongs to the survivors: a plate
 * a survivor walks under turns see-through. All numbers are the page's, in 1/1080 of the screen's height. Phaser-free.
 */
export const TV = {
  /** From the screen's edges. */
  M: 26,
  /** A player's plate. */
  PW: 316,
  PH: 76,
  GAP: 12,
  /** The wave plate, its text, its padding and the room round the line between its two parts. */
  WAVE_H: 76,
  WAVE_PX: 44,
  WAVE_PAD: 26,
  WAVE_SEP: 40,
  NEWS_H: 60,
  NEWS_PX: 32,
  NEWS_PAD: 20,
  NEWS_GAP: 14,
  /** The sign under the wave plate. */
  SIGN_GAP: 14,
  SIGN_W: 620,
  SIGN_MAX_W: 1180,
  SIGN_PAD: 34,
  SIGN_TITLE_PX: 60,
  SIGN_TITLE_H: 92,
  SIGN_LINE_PX: 32,
  SIGN_LINE_H: 44,
  SIGN_KICKER_PX: 28,
  SIGN_KICKER_H: 30,
  VOTE_W: 820,
  VOTE_H: 140,
  BOSS_H: 78,
  BOSS_GAP: 16,
  /** Room at the right for the attack's sign, during the whole fight. */
  ATTACK_ROOM: 300,
  ATTACK_W: 330,
  ATTACK_H: 114,
  ARRIVAL_W: 760,
  ARRIVAL_H: 183,
  ARRIVAL_Y: 4,
  TAG_PX: 28,
  TAG_SECS_PX: 34,
  TAG_H: 34,
  TAG_DOWN_H: 72,
  TAG_GAP: 6,
  /** The smallest text on a TV: readable from 3 m. */
  MIN_PX: 28,
  /** Room for a survivor and the ring round them (m). */
  RING_M: 0.6,
  /** What is left of a plate while a survivor stands under it, and how long it takes to give way (ms). */
  SEE_THROUGH: 0.35,
  /** The boss's arrival banner keeps more: it is a warning (review M1). */
  ARRIVAL_SEE: 0.55,
  FADE_MS: 140,
} as const;

/** Canvas px per page unit: by the height; a screen narrower than 4:3 by its width. */
export const tvUnit = (w: number, h: number): number => Math.min(h / 1080, w / 1440);

const rect = (): HudRect => ({ x: 0, y: 0, w: 0, h: 0 });
const set = (r: HudRect, x: number, y: number, w: number, h: number): void => {
  r.x = x;
  r.y = y;
  r.w = w;
  r.h = h;
};

/** The TV's blocks: which one stands where (canvas px). `w` 0: it isn't there. */
export const BLOCK = { P0: 0, WAVE: 4, NEWS_L: 5, NEWS_R: 6, SIGN: 7, TOAST: 8, BOSS: 9, ATTACK: 10, ARRIVAL: 11, N: 12 } as const;

/** What the HUD shows now, with its texts' widths (canvas px). */
export interface TvShown {
  seats: number; // bit = slot
  waveW: number; // both parts' texts together
  waveTail: boolean;
  newsL: number;
  newsR: number;
  /** The sign's size (0: none), and the toast's text. */
  signW: number;
  signH: number;
  vote: boolean;
  toastW: number;
  boss: boolean;
  /** The boss's fight: the wave plate stands at the left, its bar beside it. */
  attack: boolean;
  arrival: boolean;
  /** The new zombie's card stands where the sign does (its height). */
  cardH: number;
}

export const newTvShown = (): TvShown => ({ seats: 0, waveW: 0, waveTail: false, newsL: 0, newsR: 0, signW: 0, signH: 0, vote: false, toastW: 0, boss: false, attack: false, arrival: false, cardH: 0 });

export class TvLayout {
  u = 1;
  w = 1;
  h = 1;
  readonly rects: readonly HudRect[] = Array.from({ length: BLOCK.N }, rect);
  /** The top of what stands under the wave plate. */
  signY = 0;
  /** The new zombie's card there (null: none): a name steps aside for it as for a plate. */
  card: Readonly<HudRect> | null = null;

  update(w: number, h: number, s: Readonly<TvShown>): void {
    const u = (this.u = tvUnit(w, h));
    this.w = w;
    this.h = h;
    const R = this.rects as HudRect[];
    const M = TV.M * u;
    for (let slot = 0; slot < MAX_PLAYERS; slot++) {
      const step = (TV.PW + TV.GAP) * u;
      const x = slot < 2 ? M + slot * step : w - M - TV.PW * u - (3 - slot) * step;
      set(R[slot] as HudRect, x, h - M - TV.PH * u, (s.seats & (1 << slot)) !== 0 ? TV.PW * u : 0, TV.PH * u);
    }
    const wave = R[BLOCK.WAVE] as HudRect;
    const ww = s.waveW + (2 * TV.WAVE_PAD + (s.waveTail ? TV.WAVE_SEP : 0)) * u;
    set(wave, s.boss ? M : (w - ww) / 2, M, ww, TV.WAVE_H * u);
    const news = !s.boss && !s.vote;
    const ny = M + ((TV.WAVE_H - TV.NEWS_H) / 2) * u;
    const lw = news && s.newsL > 0 ? s.newsL + 2 * TV.NEWS_PAD * u : 0;
    const rw = news && s.newsR > 0 ? s.newsR + 2 * TV.NEWS_PAD * u : 0;
    set(R[BLOCK.NEWS_L] as HudRect, wave.x - TV.NEWS_GAP * u - lw, ny, lw, TV.NEWS_H * u);
    set(R[BLOCK.NEWS_R] as HudRect, wave.x + wave.w + TV.NEWS_GAP * u, ny, rw, TV.NEWS_H * u);
    const bx = wave.x + wave.w + TV.BOSS_GAP * u;
    set(R[BLOCK.BOSS] as HudRect, bx, M, s.boss && !s.arrival ? w - M - TV.ATTACK_ROOM * u - bx : 0, TV.BOSS_H * u);
    set(R[BLOCK.ATTACK] as HudRect, w - M - 146 * u - (TV.ATTACK_W / 2) * u, M + 38 * u - (TV.ATTACK_H / 2) * u, s.attack ? TV.ATTACK_W * u : 0, TV.ATTACK_H * u);
    // (in the middle; on a 4:3 screen beside a long wave plate)
    set(R[BLOCK.ARRIVAL] as HudRect, Math.max((w - TV.ARRIVAL_W * u) / 2, bx), TV.ARRIVAL_Y * u, s.arrival ? TV.ARRIVAL_W * u : 0, TV.ARRIVAL_H * u);
    let y = (this.signY = (s.arrival ? TV.ARRIVAL_Y + TV.ARRIVAL_H : TV.M + TV.WAVE_H + TV.SIGN_GAP) * u);
    const sw = s.vote ? TV.VOTE_W * u : s.signW;
    const sh = s.vote ? TV.VOTE_H * u : s.signH;
    set(R[BLOCK.SIGN] as HudRect, (w - sw) / 2, y, sw, sh);
    if (sw > 0) y += sh + TV.SIGN_GAP * u;
    else if (s.cardH > 0) y += s.cardH + TV.SIGN_GAP * u;
    const tw = s.toastW > 0 ? s.toastW + 2 * TV.NEWS_PAD * u : 0;
    set(R[BLOCK.TOAST] as HudRect, (w - tw) / 2, y, tw, TV.NEWS_H * u);
  }

  /** The widest text a news chip can hold on this screen beside a wave plate of `waveW` (canvas px). */
  newsRoom(waveW: number): number {
    return (this.w - waveW) / 2 - (TV.M + TV.NEWS_GAP + 2 * TV.NEWS_PAD) * this.u;
  }

  /** A plate stands within `pad` px of the box round (x, y). */
  hits(x: number, y: number, halfW: number, halfH: number, pad = 0): boolean {
    for (const r of this.rects) if (r.w > 0 && over(r, x, y, halfW + pad, halfH + pad)) return true;
    return this.card !== null && over(this.card, x, y, halfW + pad, halfH + pad);
  }

  /** Moves a label (its middle in `at`) off the plates and onto the screen: under what stands at the top, over what stands at the foot. */
  clear(at: { x: number; y: number }, halfW: number, halfH: number): void {
    at.x = Math.min(this.w - halfW, Math.max(halfW, at.x));
    at.y = Math.min(this.h - halfH, Math.max(halfH, at.y));
    for (const r of this.rects) {
      if (r.w <= 0 || !over(r, at.x, at.y, halfW, halfH)) continue;
      at.y = r.y + r.h / 2 < this.h / 2 ? r.y + r.h + halfH : r.y - halfH;
    }
  }
}

const over = (r: Readonly<HudRect>, x: number, y: number, hw: number, hh: number): boolean => x + hw > r.x && x - hw < r.x + r.w && y + hh > r.y && y - hh < r.y + r.h;

/** A survivor's name on the TV this frame (canvas px, its middle). */
export interface TvTag {
  on: boolean;
  x: number;
  y: number;
  halfW: number;
  halfH: number;
  /** It stands under the survivor (a plate or the view's edge is above them). */
  below: boolean;
  /** The survivor on the screen, and what is drawn over them (the heart badge) reaches this far up. */
  bx: number;
  by: number;
  up: number;
}
export const newTvTags = (): TvTag[] => Array.from({ length: MAX_PLAYERS }, () => ({ on: false, x: 0, y: 0, halfW: 0, halfH: 0, below: false, bx: 0, by: 0, up: 0 }));

/** Once a name stands under its survivor it goes back up only with this much more room (page units): no flicker at a plate's edge. */
const BACK_UP = 10;

/**
 * The name of the survivor in `slot`: over them (over the heart badge of who is down: `badgeM` metres up), or under their ring where
 * a plate or the edge of their view is in the way. `textW`: its width.
 */
export function placeTag(layout: TvLayout, map: SplitMap, slot: number, textW: number, downed: boolean, badgeM: number, t: TvTag, at: { x: number; y: number }): void {
  const u = layout.u;
  const wx = map.x[slot] as number;
  const wy = map.y[slot] as number;
  map.project(wx, wy, at, slot);
  const x = (t.bx = at.x);
  const y = (t.by = at.y);
  const ring = TV.RING_M * map.ppm;
  t.up = downed ? Math.max(ring, badgeM * map.ppm) : ring;
  const gap = TV.TAG_GAP * u;
  const hw = (t.halfW = textW / 2 + gap);
  const hh = (t.halfH = ((downed ? TV.TAG_DOWN_H : TV.TAG_H) / 2) * u);
  const wasBelow = t.on && t.below;
  t.on = true;
  // over them
  const ay = y - t.up - gap - hh;
  map.keepIn(wx, wy, slot, x, ay, hw, hh + gap, at);
  const ax = x + at.x;
  const aMoved = Math.abs(at.y);
  const aTop = ay + at.y;
  const aBad = aMoved > (wasBelow ? 0 : gap) || layout.hits(ax, aTop, hw, hh, wasBelow ? BACK_UP * u : 0);
  t.x = ax;
  t.y = aTop;
  t.below = false;
  if (!aBad) return;
  // under them
  const by = y + ring + gap + hh;
  map.keepIn(wx, wy, slot, x, by, hw, hh + gap, at);
  const bMoved = Math.abs(at.y);
  const bBad = bMoved > gap || layout.hits(x + at.x, by + at.y, hw, hh);
  if (bBad && aMoved <= bMoved) return; // no clear place at all: the one that covers them least, and the plate gives way
  t.x = x + at.x;
  t.y = by + at.y;
  t.below = true;
}

/** Block `i` stands over a survivor, their ring, the badge over them or their name: it gives way. */
export function overSurvivor(r: Readonly<HudRect>, tags: readonly TvTag[], ringPx: number): boolean {
  if (r.w <= 0) return false;
  for (const t of tags) {
    if (!t.on) continue;
    if (over(r, t.bx, t.by - (t.up - ringPx) / 2, ringPx, (t.up + ringPx) / 2)) return true;
    if (over(r, t.x, t.y, t.halfW, t.halfH)) return true;
  }
  return false;
}

/** One step towards see-through (`over` a survivor), `least` at the least, or back. */
export function eased(see: number, over: boolean, dtMs: number, least: number = TV.SEE_THROUGH): number {
  const step = ((1 - least) * dtMs) / TV.FADE_MS;
  return over ? Math.max(least, see - step) : Math.min(1, see + step);
}

/** `s` cut to `max` px with "…" (`width` measures); called on a change only. */
export function fitName(s: string, max: number, width: (s: string) => number): string {
  if (width(s) <= max) return s;
  for (let n = s.length - 1; n > 0; n--) {
    const cut = `${s.slice(0, n).trimEnd()}…`;
    if (width(cut) <= max) return cut;
  }
  return "…";
}
