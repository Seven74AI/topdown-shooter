import { STICK_RADIUS_CSS_PX } from "../input/TouchSticks";
import type { ButtonRect } from "../input/routePointer";
import { hudBandTop, type HudInsets } from "../scenes/hudTopLayout";
import { MENU_BUTTON_CSS_PX, MENU_BUTTON_INSET_CSS_PX, PING_BUTTON_CSS_PX, PING_BUTTON_GAP_CSS_PX, PING_CHIP_GAP_CSS_PX, PING_CHIP_H_CSS_PX, PING_CHIP_W_CSS_PX } from "../ui/sizes";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Story 16.3: where everything on the controller goes (CSS px; look PH A of the TV mode page): two resting stick pads
 * at the bottom corners, my plates in the column between them, my health and the wave along the top, ping and ☰ top right
 * as in the phone game. Pure: the layout test checks 568 × 320 to 932 × 430 with insets.
 *
 * The column has four rows, and nothing moves when a wave starts or ends (review M1: a late second tap on Ready must not
 * land on another button): the status line, or between waves the shop and building row (`later`, Story 16.7); the weapon; Swap and the consumable side by side; Ready between waves, else nothing.
 */
export interface ControllerLayout {
  health: Rect;
  wave: Rect;
  ping: Rect;
  menu: Rect;
  chips: [Rect, Rect, Rect, Rect];
  /** The resting pads' centres; a thumb that lands elsewhere on its half takes the pad there (floating sticks). */
  moveX: number;
  aimX: number;
  padY: number;
  rows: [Rect, Rect, Rect, Rect];
  weapon: Rect;
  swap: Rect;
  consumable: Rect;
  ready: Rect;
  /** The shop and building row between waves (Story 16.7): Shop, Undo, Build; with a building in hand Cancel, Rotate, Place. */
  later: [Rect, Rect, Rect];
  /** Story 16.7, in the weapon's row between waves: what I can do with the building I stand by … */
  near: { repair: Rect; upgrade: Rect; sell: Rect; move: Rect };
  /** … or the one in my hands, and Undo beside it. */
  carry: Rect;
  undoHeld: Rect;
}

const EDGE = 16;
/** From a pad to the screen's edge, at least. */
const PAD_EDGE = 12;
const GAP = 12;
/** From a pad to the column. */
const COLUMN_GAP = 8;
const COLUMN_MAX_W = 260;
const ROW_MIN_H = 44;
const ROW_MAX_H = 56;
/** A pad's centre: this share of the screen in from the corner, within what fits and what a thumb reaches. */
const PAD_IN = 0.11;
const PAD_UP = 0.24;
const PAD_REACH = 110;

/** Story 16.7: between the buttons of one row, and how much wider Upgrade is than the other three by a building. */
const NEAR_GAP = 4;
const UPGRADE_EXTRA = 10;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

export function controllerLayout(w: number, h: number, safe: Readonly<HudInsets>): ControllerLayout {
  const top = MENU_BUTTON_INSET_CSS_PX + hudBandTop(safe.top);
  const menu = { x: w - safe.right - MENU_BUTTON_INSET_CSS_PX - MENU_BUTTON_CSS_PX, y: top, w: MENU_BUTTON_CSS_PX, h: MENU_BUTTON_CSS_PX };
  const ping = { x: menu.x - PING_BUTTON_GAP_CSS_PX - PING_BUTTON_CSS_PX, y: top, w: PING_BUTTON_CSS_PX, h: PING_BUTTON_CSS_PX };
  const chips = [0, 1, 2, 3].map((i) => ({
    x: menu.x + menu.w - PING_CHIP_W_CSS_PX - (i % 2 === 0 ? PING_CHIP_W_CSS_PX + PING_CHIP_GAP_CSS_PX : 0),
    y: top + MENU_BUTTON_CSS_PX + PING_CHIP_GAP_CSS_PX + (i >> 1) * (PING_CHIP_H_CSS_PX + PING_CHIP_GAP_CSS_PX),
    w: PING_CHIP_W_CSS_PX,
    h: PING_CHIP_H_CSS_PX,
  })) as ControllerLayout["chips"];
  const health = { x: safe.left + EDGE, y: top, w: clamp(w * 0.28, 170, 240), h: MENU_BUTTON_CSS_PX };
  const waveX = health.x + health.w + GAP;
  const wave = { x: waveX, y: top, w: ping.x - GAP - waveX, h: MENU_BUTTON_CSS_PX };

  const r = STICK_RADIUS_CSS_PX;
  const inX = clamp(w * PAD_IN, PAD_EDGE + r, PAD_REACH);
  const moveX = safe.left + inX;
  const aimX = w - safe.right - inX;
  const padY = h - safe.bottom - clamp(h * PAD_UP, PAD_EDGE + r, PAD_REACH);

  const left = moveX + r + COLUMN_GAP;
  const right = aimX - r - COLUMN_GAP;
  const cw = Math.min(COLUMN_MAX_W, right - left);
  const cx = left + (right - left - cw) / 2;
  const cy = top + MENU_BUTTON_CSS_PX + 6;
  const room = h - safe.bottom - MENU_BUTTON_INSET_CSS_PX - cy;
  const gap = room >= 4 * ROW_MIN_H + 3 * 8 ? 8 : 4;
  const rh = clamp((room - 3 * gap) / 4, ROW_MIN_H, ROW_MAX_H);
  const rows = [0, 1, 2, 3].map((i) => ({ x: cx, y: cy + i * (rh + gap), w: cw, h: rh })) as ControllerLayout["rows"];
  const itemW = Math.max(66, cw * 0.33); // the longest weapon name needs the most
  const swapW = cw - 8 - itemW;
  const inset = Math.max(0, cx + cw + 2 - chips[0].x); // the ping chips open beside the weapon on the smallest phones
  const third = (cw - 2 * NEAR_GAP) / 3;
  const later = [0, 1, 2].map((i) => ({ ...rows[0], x: cx + i * (third + NEAR_GAP), w: third })) as ControllerLayout["later"];
  const nearW = (cw - 3 * NEAR_GAP - UPGRADE_EXTRA) / 4;
  const nearAt = (x: number, extra = 0): Rect => ({ ...rows[1], x: cx + x, w: nearW + extra });
  return {
    health,
    wave,
    ping,
    menu,
    chips,
    moveX,
    aimX,
    padY,
    rows,
    weapon: { ...rows[1], x: cx + inset, w: cw - 2 * inset },
    swap: { ...rows[2], w: swapW },
    consumable: { ...rows[2], x: cx + swapW + 8, w: itemW },
    ready: rows[3],
    later,
    near: {
      repair: nearAt(0),
      upgrade: nearAt(nearW + NEAR_GAP, UPGRADE_EXTRA),
      sell: nearAt(2 * (nearW + NEAR_GAP) + UPGRADE_EXTRA),
      move: nearAt(3 * (nearW + NEAR_GAP) + UPGRADE_EXTRA),
    },
    carry: { ...rows[1], w: cw - third - NEAR_GAP },
    undoHeld: { ...rows[1], x: cx + cw - third, w: third },
  };
}

export const CONTROLLER_BUTTONS = ["menu", "ping", "swap", "consumable", "ready", "ping0", "ping1", "ping2", "ping3", "shop", "undo", "build", "cancel", "rotate", "place", "undoHeld", "repair", "upgrade", "sell", "move"] as const;
export type ControllerButton = (typeof CONTROLLER_BUTTONS)[number];

export function buttonRect(l: Readonly<ControllerLayout>, id: ControllerButton): Rect {
  if (id === "menu" || id === "ping" || id === "swap" || id === "consumable" || id === "ready" || id === "undoHeld") return l[id];
  if (id === "shop" || id === "cancel") return l.later[0];
  if (id === "undo" || id === "rotate") return l.later[1];
  if (id === "build" || id === "place") return l.later[2];
  if (id === "repair" || id === "upgrade" || id === "sell" || id === "move") return l.near[id];
  return l.chips[Number(id.slice(4))] as Rect;
}

/** Copies a layout rect into a routed button (its visibility stays). */
export function placeButton(b: ButtonRect, r: Readonly<Rect>): void {
  b.x = r.x;
  b.y = r.y;
  b.w = r.w;
  b.h = r.h;
}
