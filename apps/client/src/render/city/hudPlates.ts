import type * as Phaser from "phaser";
import { addGeneratedTexture } from "./canvasTexture";
import { ICON_H, ICON_W, WEAPON_ART, WEAPON_ICON_ART, WEAPON_TIER_ICON, WEAPON_TOP_TIER_ICON, paintWeaponIcon, weaponIconKey } from "./weaponArt";
import { upgradeIcon } from "./turretIcons";

/**
 * Story 9.7a: the in-play HUD's H1 "Lumen field plates" (designer pick 2026-11-29, `docs/art/photoreal-decisions.md`
 * › UI art (Story 9.7); approved code `docs/art/9-7-hud/src/hud.ts` › `h1Plate`, `h1Disc`, `H1`).
 *
 * Design brief (dead-city-model §1). One driving idea: "the menus' Field Ops kit, carried into the street". Every HUD
 * block sits on ONE kind of plate: matte charcoal glass (~0.80) in a thin gunmetal bevel, lit from the upper left like
 * the street (light bevel top-left, dark bottom-right, soft shadow down-right), two corner ticks on the lit / shadow
 * corners. Round buttons are the same plate as a disc with two ring notches where the ticks would be. White Oswald
 * numerals, steel-grey labels; colour only where it means something (HP fill green → red, amber = money you can spend,
 * the build countdown, Ready's accent line and the shop ring).
 *
 * Everything is baked ONCE into one atlas (`HUD_PLATES`, through `addGeneratedTexture`): rect plates as nine-slice
 * sources (drawn as 9 Images by `PlateView`: NineSlice is WebGL-only and the game keeps a Canvas fallback), the fixed
 * buttons (☰, ping, Ready) and the discs at their CSS size × `BAKE`, a white pixel for bars and rules, and the weapon
 * icons lifted for the dark plate (the shop's dark silhouettes, `brightness(2.4) contrast(1.1)` as on the page).
 */
export const HUD_PLATES = "hud_h1_plates";
/** Texture px per CSS px (crisp at DPR 3; scaled down below). */
export const PLATE_BAKE = 3;

export const H1 = {
  face: "rgba(17,19,22,0.80)",
  frameA: "#6b727b",
  frameB: "#262a2f",
  tick: "#a7aeb6",
  label: "#9ba4ae",
  white: "#f2f4f6",
  amber: "#f0a640",
  /** The low-HP number (red-ish, the HP rule's danger end). */
  lowHp: "#ff8a80",
  /** Burning chip text / Acid chip text. */
  burn: "#ffb070",
  acid: "#c4f27a",
  badge: "#1a1d21",
  tag: "#3a3f46",
} as const;
export const H1_AMBER = 0xf0a640;
export const H1_WHITE = 0xf2f4f6;
/** The HUD's display face (main.ts imports Oswald 500 / 600 / 700; the fallbacks are condensed too). */
export const H1_FONT = 'Oswald, "Arial Narrow", system-ui, sans-serif';

/** Nine-slice kinds: `pad` = shadow room round the plate, `e` = the fixed edge (corner) size, all CSS px. */
interface SliceKind {
  readonly id: string;
  readonly pad: number;
  readonly e: number;
  readonly draw: (g: CanvasRenderingContext2D, w: number, h: number) => void;
}
/** The stretched middle of each nine-slice source (CSS px). */
const MID = 4;

function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}
/** A colour between the bevel's lit and shadow ends (0 = frameA). */
function bevel(t: number): string {
  const a = [0x6b, 0x72, 0x7b];
  const b = [0x26, 0x2a, 0x2f];
  return `rgb(${a.map((v, i) => Math.round(v + ((b[i] as number) - v) * t)).join(",")})`;
}

/**
 * `h1Plate` (page): face with a soft down-right shadow, the bevel (lit top / left, dark bottom / right: in a nine-slice
 * the edges stretch, so each side gets its own shade instead of one diagonal gradient), the inner hairline and the
 * two corner ticks. `r` = corner radius.
 */
function plate(g: CanvasRenderingContext2D, w: number, h: number, ticks: boolean, r = 3, face: string = H1.face): void {
  g.save();
  g.shadowColor = "rgba(0,0,0,0.55)";
  g.shadowBlur = 6 * PLATE_BAKE;
  g.shadowOffsetX = 1.5 * PLATE_BAKE;
  g.shadowOffsetY = 2 * PLATE_BAKE;
  rr(g, 0, 0, w, h, r);
  g.fillStyle = face;
  g.fill();
  g.restore();
  g.lineWidth = 1.4;
  const x0 = 0.5;
  const y0 = 0.5;
  const x1 = w - 0.5;
  const y1 = h - 0.5;
  // top + left: lit; bottom + right: shadow (the corners blend through the arcs)
  g.strokeStyle = bevel(0.2);
  g.beginPath();
  g.moveTo(x0, y1 - r);
  g.lineTo(x0, y0 + r);
  g.arcTo(x0, y0, x0 + r, y0, r);
  g.lineTo(x1 - r, y0);
  g.stroke();
  g.strokeStyle = bevel(0.5);
  g.beginPath();
  g.moveTo(x1 - r, y0);
  g.arcTo(x1, y0, x1, y0 + r, r);
  g.stroke();
  g.beginPath();
  g.moveTo(x0, y1 - r);
  g.arcTo(x0, y1, x0 + r, y1, r);
  g.stroke();
  g.strokeStyle = bevel(0.8);
  g.beginPath();
  g.moveTo(x0 + r, y1);
  g.lineTo(x1 - r, y1);
  g.arcTo(x1, y1, x1, y1 - r, r);
  g.lineTo(x1, y0 + r);
  g.stroke();
  rr(g, 2, 2, w - 4, h - 4, Math.max(1, r - 1.5));
  g.strokeStyle = "rgba(255,255,255,0.05)";
  g.lineWidth = 1;
  g.stroke();
  if (ticks) {
    g.strokeStyle = H1.tick;
    g.lineWidth = 1.5;
    g.lineCap = "square";
    g.beginPath();
    g.moveTo(1, 8);
    g.lineTo(1, 1);
    g.lineTo(8, 1);
    g.stroke();
    g.beginPath();
    g.moveTo(w - 1, h - 8);
    g.lineTo(w - 1, h - 1);
    g.lineTo(w - 8, h - 1);
    g.stroke();
  }
}

/** A flat pill / chip (no shadow): the count badges, the status chip, the upgrade tag. */
function pill(fill: string, edge: string, r: number): (g: CanvasRenderingContext2D, w: number, h: number) => void {
  return (g, w, h) => {
    rr(g, 0.5, 0.5, w - 1, h - 1, r);
    g.fillStyle = fill;
    g.fill();
    g.strokeStyle = edge;
    g.lineWidth = 1;
    g.stroke();
  };
}

export const SLICE_PLATE = "plate";
export const SLICE_PLATE_PLAIN = "plain";
export const SLICE_BADGE = "badge";
export const SLICE_BURN = "burn";
export const SLICE_ACID = "acid";
export const SLICE_TAG = "tag";
/** Story 16.6: the TV's plate, its glass darker (0.86, as on the design page) in the plate itself: one see-through layer, not two. */
export const SLICE_TV = "tv";
const SLICES: readonly SliceKind[] = [
  { id: SLICE_PLATE, pad: 8, e: 10, draw: (g, w, h) => plate(g, w, h, true) },
  { id: SLICE_PLATE_PLAIN, pad: 8, e: 10, draw: (g, w, h) => plate(g, w, h, false) },
  { id: SLICE_BADGE, pad: 0, e: 10, draw: pill(H1.badge, H1.frameA, 10) },
  { id: SLICE_BURN, pad: 0, e: 4, draw: pill("rgba(255,138,40,0.18)", "rgba(255,150,60,0.7)", 2) },
  { id: SLICE_ACID, pad: 0, e: 4, draw: pill("rgba(150,230,60,0.16)", "rgba(170,240,90,0.7)", 2) },
  { id: SLICE_TAG, pad: 0, e: 4, draw: pill(H1.tag, H1.frameA, 2) },
];
/** It stands in a hole between the others (tested), so the atlas and the phone's pieces in it stay as they were. */
const TV_SLICE: SliceKind = { id: SLICE_TV, pad: 8, e: 10, draw: (g, w, h) => plate(g, w, h, true, 3, "rgba(17,19,22,0.86)") };
const TV_AT: readonly [number, number] = [248, 76];

/** Discs (`h1Disc`): radius and pad (CSS px), the ring accent and the glyph baked in. */
export const DISC_SWAP = "disc_swap";
export const DISC_CONS = "disc_cons";
export const DISC_SHOP = "disc_shop";
/** The fixed-size buttons: ☰ (bars baked in), the ping plate (its glyph stays the ping atlas'), Ready (off / on). */
export const FIXED_MENU = "btn_menu";
export const FIXED_PING = "btn_ping";
export const FIXED_READY = "btn_ready";
export const FIXED_READY_ON = "btn_ready_on";
/** Story 9.7b (B1): the hand cluster's discs (Place 76 / ⟳ 60 / ✕ 48 px) and the undo disc (48 px). */
export const DISC_PLACE = "disc_place";
export const DISC_PLACE_BLOCKED = "disc_place_blocked";
export const DISC_ROTATE = "disc_rotate";
export const DISC_CLOSE = "disc_close";
export const DISC_UNDO = "disc_undo";
/** Story 9.7b (B1): the meaning-tinted action icons (28 px boxes) and the panel's Shop / More icons (white). */
export const ICON_BOX_CSS_PX = 28;
export const ICON_MOVE = "ic_move";
export const ICON_UPGRADE = "ic_upgrade";
/** Story 14.6 (I2): on a turret, what the upgrade gives: the dish, with the arrows. */
export const ICON_UPGRADE_SMART = "ic_upgradesmart";
export const ICON_REPAIR = "ic_repair";
export const ICON_SELL = "ic_sell";
export const ICON_CLOSE = "ic_close";
export const ICON_CART = "ic_cart";
export const ICON_MORE = "ic_more";
/** A white 4 × 4 px frame for bars, rules and the separator tick (tinted / sized per use). */
export const FRAME_PX = "px";
/** The stretched glass sheen (upper-left light), laid over a plate's face. */
export const FRAME_SHEEN = "sheen";
const DISC_PAD = 8;
const FIXED_PAD = 8;

interface FixedKind {
  readonly id: string;
  readonly w: number;
  readonly h: number;
  readonly pad: number;
  readonly draw: (g: CanvasRenderingContext2D) => void;
}

function disc(r: number, accent: string | null, glyph: ((g: CanvasRenderingContext2D, cx: number, cy: number) => void) | null): (g: CanvasRenderingContext2D) => void {
  return (g) => {
    const cx = r;
    const cy = r;
    g.save();
    g.shadowColor = "rgba(0,0,0,0.55)";
    g.shadowBlur = 6 * PLATE_BAKE;
    g.shadowOffsetX = 1.5 * PLATE_BAKE;
    g.shadowOffsetY = 2 * PLATE_BAKE;
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fillStyle = H1.face;
    g.fill();
    g.restore();
    const sh = g.createLinearGradient(cx - r, cy - r, cx + r * 0.3, cy + r);
    sh.addColorStop(0, "rgba(255,255,255,0.08)");
    sh.addColorStop(0.6, "rgba(255,255,255,0)");
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fillStyle = sh;
    g.fill();
    const fr = g.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    fr.addColorStop(0, H1.frameA);
    fr.addColorStop(1, H1.frameB);
    g.beginPath();
    g.arc(cx, cy, r - 0.7, 0, Math.PI * 2);
    g.strokeStyle = accent ?? fr;
    g.lineWidth = accent ? 2 : 1.4;
    g.stroke();
    // two notches = the plates' corner ticks on the ring (upper left, lower right)
    g.strokeStyle = H1.tick;
    g.lineWidth = 1.5;
    for (const a of [-2.36, 0.79]) {
      g.beginPath();
      g.arc(cx, cy, r - 0.7, a - 0.18, a + 0.18);
      g.stroke();
    }
    glyph?.(g, cx, cy);
  };
}

/** The page's `swapGlyph` (two arrows), white. */
function swapGlyph(g: CanvasRenderingContext2D, cx: number, cy: number): void {
  g.save();
  g.strokeStyle = H1.white;
  g.fillStyle = H1.white;
  g.lineWidth = 2.6;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(cx - 10, cy - 5);
  g.lineTo(cx + 8, cy - 5);
  g.stroke();
  g.beginPath();
  g.moveTo(cx + 11, cy - 5);
  g.lineTo(cx + 5, cy - 10);
  g.lineTo(cx + 5, cy);
  g.closePath();
  g.fill();
  g.beginPath();
  g.moveTo(cx + 10, cy + 5);
  g.lineTo(cx - 8, cy + 5);
  g.stroke();
  g.beginPath();
  g.moveTo(cx - 11, cy + 5);
  g.lineTo(cx - 5, cy);
  g.lineTo(cx - 5, cy + 10);
  g.closePath();
  g.fill();
  g.restore();
}

/** The page's `cartGlyph`, white. */
function cartGlyph(g: CanvasRenderingContext2D, cx: number, cy: number): void {
  g.save();
  g.strokeStyle = H1.white;
  g.lineWidth = 2;
  g.lineJoin = "round";
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(cx - 11, cy - 8);
  g.lineTo(cx - 7, cy - 8);
  g.lineTo(cx - 4, cy + 4);
  g.lineTo(cx + 8, cy + 4);
  g.lineTo(cx + 10, cy - 4);
  g.lineTo(cx - 5.5, cy - 4);
  g.stroke();
  g.fillStyle = H1.white;
  for (const x of [cx - 3, cx + 7]) {
    g.beginPath();
    g.arc(x, cy + 8, 1.8, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

/**
 * Story 9.7b (B1 Meaning edge, designer 2026-11-29): the build-mode meaning colours — a thin band at a button's foot and
 * its icon's tint. Place green, Move teal, money amber (Upgrade, Sell / Take back), Repair steel-green; ✕ steel (in
 * play red = danger). The page's `MEANING` (`docs/art/9-7-hud/src/build.ts`).
 */
export const MEANING = { place: "#6fbf73", move: "#4fc3b4", upgrade: "#f0a640", repair: "#8fc9a0", sell: "#f0a640", close: "#aeb6bf" } as const;
export const MEANING_HEX = { place: 0x6fbf73, move: 0x4fc3b4, upgrade: 0xf0a640, repair: 0x8fc9a0, sell: 0xf0a640, close: 0xaeb6bf } as const;
type GlyphKind = "move" | "upgrade" | "repair" | "sell" | "close" | "rotate" | "undo" | "check" | "cart" | "more";

/** The page's `glyph` (build.ts): white line icons at ~20 px, one stroke weight, round caps. */
function glyph(g: CanvasRenderingContext2D, kind: GlyphKind, cx: number, cy: number, c: string, s = 1): void {
  if (kind === "cart") {
    cartGlyph(g, cx, cy);
    return;
  }
  g.save();
  g.translate(cx, cy);
  g.scale(s, s);
  g.strokeStyle = c;
  g.fillStyle = c;
  g.lineWidth = 2.2;
  g.lineCap = "round";
  g.lineJoin = "round";
  const arrowHead = (x: number, y: number, a: number): void => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(-5, -3.5);
    g.lineTo(-5, 3.5);
    g.closePath();
    g.fill();
    g.restore();
  };
  switch (kind) {
    case "move":
      for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(Math.cos(a) * 7, Math.sin(a) * 7);
        g.stroke();
        arrowHead(Math.cos(a) * 10, Math.sin(a) * 10, a);
      }
      break;
    case "upgrade":
      for (const dy of [3, -3]) {
        g.beginPath();
        g.moveTo(-7, dy + 3);
        g.lineTo(0, dy - 4);
        g.lineTo(7, dy + 3);
        g.stroke();
      }
      break;
    case "repair":
      // a spanner: thick handle, open jaw facing up-right
      g.lineWidth = 3.2;
      g.beginPath();
      g.moveTo(-7, 7);
      g.lineTo(1.5, -1.5);
      g.stroke();
      g.lineWidth = 2.6;
      g.beginPath();
      g.arc(4.2, -4.2, 4.6, -Math.PI / 4 + 0.75, -Math.PI / 4 - 0.75 + Math.PI * 2);
      g.stroke();
      break;
    case "sell":
      g.beginPath();
      g.arc(1, 1, 6.5, -Math.PI * 0.9, Math.PI * 0.6);
      g.stroke();
      arrowHead(-5.5, -2.5, -Math.PI * 0.55);
      break;
    case "close":
      g.lineWidth = 2.6;
      g.beginPath();
      g.moveTo(-6, -6);
      g.lineTo(6, 6);
      g.moveTo(6, -6);
      g.lineTo(-6, 6);
      g.stroke();
      break;
    case "rotate":
      g.beginPath();
      g.arc(0, 0, 8, -Math.PI * 0.35, Math.PI * 1.35);
      g.stroke();
      arrowHead(4.8, -6.6, Math.PI * 0.12);
      break;
    case "undo":
      g.beginPath();
      g.arc(1, 2, 6.5, -Math.PI * 1.0, Math.PI * 0.55);
      g.stroke();
      arrowHead(-5.5, 0.5, Math.PI * 0.5);
      break;
    case "check":
      g.lineWidth = 2.8;
      g.beginPath();
      g.moveTo(-7, 0);
      g.lineTo(-2, 5);
      g.lineTo(7, -5);
      g.stroke();
      break;
    case "more":
      g.lineWidth = 2.6;
      g.beginPath();
      g.moveTo(-3, -7);
      g.lineTo(4, 0);
      g.lineTo(-3, 7);
      g.stroke();
      break;
  }
  g.restore();
}

/** Ready (168 × 52): the plate, and the one amber accent line (green while I'm ready: the old green "on" meaning). */
function ready(on: boolean): (g: CanvasRenderingContext2D) => void {
  return (g) => {
    plate(g, READY_W, READY_H, true, 4);
    g.fillStyle = on ? "#5fbf63" : H1.amber;
    g.fillRect(16, READY_H - 9, READY_W - 32, 2.5);
  };
}
const READY_W = 168;
const READY_H = 52;
const BTN = 48;

/** The fixed frames; sizes match `ui/sizes.ts` (☰ / ping 48, Ready 168 × 52) and the discs' radii (swap / quick-use 32, Shop 24). */
const FIXED: readonly FixedKind[] = [
  { id: DISC_SWAP, w: 64, h: 64, pad: DISC_PAD, draw: disc(32, null, swapGlyph) },
  { id: DISC_CONS, w: 64, h: 64, pad: DISC_PAD, draw: disc(32, null, null) },
  { id: DISC_SHOP, w: 48, h: 48, pad: DISC_PAD, draw: disc(24, H1.amber, cartGlyph) },
  {
    id: FIXED_MENU,
    w: BTN,
    h: BTN,
    pad: FIXED_PAD,
    draw: (g) => {
      plate(g, BTN, BTN, true);
      g.fillStyle = H1.white;
      for (let i = -1; i <= 1; i++) g.fillRect(14, BTN / 2 - 1.25 + i * 7.5, 20, 2.5);
    },
  },
  { id: FIXED_PING, w: BTN, h: BTN, pad: FIXED_PAD, draw: (g) => plate(g, BTN, BTN, true) },
  { id: FIXED_READY, w: READY_W, h: READY_H, pad: FIXED_PAD, draw: ready(false) },
  { id: FIXED_READY_ON, w: READY_W, h: READY_H, pad: FIXED_PAD, draw: ready(true) },
  // Story 9.7b (B1): Place = the disc with the green ring and a green check ("PLACE" / "MOVE" is a text under it); blocked
  // keeps today's meaning (a red ring: this spot is refused) with a grey check; ⟳ and ✕ white on steel; undo amber.
  { id: DISC_PLACE, w: 76, h: 76, pad: DISC_PAD, draw: disc(38, MEANING.place, (g, cx, cy) => glyph(g, "check", cx, cy - 9, MEANING.place)) },
  { id: DISC_PLACE_BLOCKED, w: 76, h: 76, pad: DISC_PAD, draw: disc(38, "#e53935", (g, cx, cy) => glyph(g, "check", cx, cy - 9, "#8d949b")) },
  { id: DISC_ROTATE, w: 60, h: 60, pad: DISC_PAD, draw: disc(30, null, (g, cx, cy) => glyph(g, "rotate", cx, cy, H1.white, 1.1)) },
  { id: DISC_CLOSE, w: 48, h: 48, pad: DISC_PAD, draw: disc(24, null, (g, cx, cy) => glyph(g, "close", cx, cy, H1.white)) },
  { id: DISC_UNDO, w: 48, h: 48, pad: DISC_PAD, draw: disc(24, null, (g, cx, cy) => glyph(g, "undo", cx, cy, H1.amber)) },
  ...(
    [
      [ICON_MOVE, "move", MEANING.move],
      [ICON_UPGRADE, "upgrade", MEANING.upgrade],
      [ICON_REPAIR, "repair", MEANING.repair],
      [ICON_SELL, "sell", MEANING.sell],
      [ICON_CLOSE, "close", H1.white],
      [ICON_CART, "cart", H1.white],
      [ICON_MORE, "more", H1.white],
    ] as const
  ).map(([id, kind, c]) => ({ id, w: 28, h: 28, pad: 0, draw: (g: CanvasRenderingContext2D) => glyph(g, kind, 14, 14, c) })),
  { id: ICON_UPGRADE_SMART, w: 28, h: 28, pad: 0, draw: (g) => upgradeIcon(g, 28) },
];
/** Display size (CSS px) of a fixed frame's pad round its button rect. */
export const FIXED_FRAME_PAD = FIXED_PAD;

/** The HUD's weapon icons (Story 9.7a, AC 1): every look the shop has, lifted for the dark plate. */
export const WEAPON_LOOKS: readonly string[] = (() => {
  const out: string[] = [];
  for (const w of new Set([...Object.keys(WEAPON_ART), ...Object.keys(WEAPON_ICON_ART)])) {
    out.push(w);
    if (WEAPON_TIER_ICON[w]) out.push(`${w}:tier`);
    if (WEAPON_TOP_TIER_ICON[w]) out.push(`${w}:top`);
  }
  return out;
})();
/** The weapon icon frame name for `weapon` at `level` (null: no art: the plate shows the name only). */
export function hudWeaponFrame(weapon: string, level: number): string | null {
  const key = weaponIconKey(weapon, level);
  return key === null ? null : `wpn_${key}`;
}
/** Icon bake scale (texture px per icon CSS px: the icon shows at ≤ 58 × 32 of its 96 × 44 box). */
const ICON_BAKE = 2;

/** Atlas layout (texture px): one column of rows; frames are recorded for the Phaser texture. */
interface Frame {
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
}
const GAP = 4;
const ATLAS_W = 1024;

interface Layout {
  w: number;
  h: number;
  frames: Frame[];
  slices: { kind: SliceKind; x: number; y: number }[];
  fixed: { kind: FixedKind; x: number; y: number }[];
  icons: { look: string; x: number; y: number }[];
}

let layoutCache: Layout | null = null;
function layout(): Layout {
  if (layoutCache) return layoutCache;
  const frames: Frame[] = [];
  const slices: Layout["slices"] = [];
  const fixed: Layout["fixed"] = [];
  const icons: Layout["icons"] = [];
  let x = 0;
  let y = 0;
  let rowH = 0;
  const place = (w: number, h: number): [number, number] => {
    if (x + w > ATLAS_W) {
      x = 0;
      y += rowH + GAP;
      rowH = 0;
    }
    const at: [number, number] = [x, y];
    x += w + GAP;
    rowH = Math.max(rowH, h);
    return at;
  };
  const B = PLATE_BAKE;
  const slice = (kind: SliceKind, at?: readonly [number, number]): void => {
    const side = (2 * (kind.pad + kind.e) + MID) * B;
    const [sx, sy] = at ?? place(side, side);
    slices.push({ kind, x: sx, y: sy });
    const c = (kind.pad + kind.e) * B;
    const m = MID * B;
    const xs = [0, c, c + m];
    const ws = [c, m, c];
    for (let row = 0; row < 3; row++)
      for (let col = 0; col < 3; col++) frames.push({ name: `${kind.id}_${row * 3 + col}`, x: sx + (xs[col] as number), y: sy + (xs[row] as number), w: ws[col] as number, h: ws[row] as number });
  };
  for (const kind of SLICES) slice(kind);
  slice(TV_SLICE, TV_AT);
  for (const kind of FIXED) {
    const w = (kind.w + 2 * kind.pad) * B;
    const h = (kind.h + 2 * kind.pad) * B;
    const [fx, fy] = place(w, h);
    fixed.push({ kind, x: fx, y: fy });
    frames.push({ name: kind.id, x: fx, y: fy, w, h });
  }
  {
    const [px, py] = place(4, 4);
    frames.push({ name: FRAME_PX, x: px, y: py, w: 4, h: 4 });
    const [shx, shy] = place(32, 32);
    frames.push({ name: FRAME_SHEEN, x: shx, y: shy, w: 32, h: 32 });
  }
  for (const look of WEAPON_LOOKS) {
    const [ix, iy] = place(ICON_W * ICON_BAKE, ICON_H * ICON_BAKE);
    icons.push({ look, x: ix, y: iy });
    frames.push({ name: `wpn_${look}`, x: ix, y: iy, w: ICON_W * ICON_BAKE, h: ICON_H * ICON_BAKE });
  }
  layoutCache = { w: ATLAS_W, h: y + rowH, frames, slices, fixed, icons };
  return layoutCache;
}

/** Lifts a dark silhouette for the dark plate: the page's `brightness(2.4) contrast(1.1)`, per pixel at bake time. */
function lift(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  const img = g.getImageData(x, y, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      const v = (((d[i + c] as number) * 2.4) / 255 - 0.5) * 1.1 + 0.5;
      d[i + c] = Math.max(0, Math.min(255, Math.round(v * 255)));
    }
  }
  g.putImageData(img, x, y);
}

function paint(g: CanvasRenderingContext2D): void {
  const l = layout();
  const B = PLATE_BAKE;
  for (const { kind, x, y } of l.slices) {
    const core = 2 * kind.e + MID;
    g.save();
    g.translate(x, y);
    g.scale(B, B);
    g.translate(kind.pad, kind.pad);
    kind.draw(g, core, core);
    g.restore();
  }
  for (const { kind, x, y } of l.fixed) {
    g.save();
    g.translate(x, y);
    g.scale(B, B);
    g.translate(kind.pad, kind.pad);
    kind.draw(g);
    g.restore();
  }
  const px = l.frames.find((f) => f.name === FRAME_PX) as Frame;
  g.fillStyle = "#ffffff";
  g.fillRect(px.x, px.y, px.w, px.h);
  const sh = l.frames.find((f) => f.name === FRAME_SHEEN) as Frame;
  const grad = g.createLinearGradient(sh.x, sh.y, sh.x + sh.w * 0.6, sh.y + sh.h);
  grad.addColorStop(0, "rgba(255,255,255,0.07)");
  grad.addColorStop(0.5, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(sh.x, sh.y, sh.w, sh.h);
  for (const { look, x, y } of l.icons) {
    const [weapon, tier] = look.split(":") as [string, string | undefined];
    const level = tier === "top" ? 4 : tier === "tier" ? 3 : 1;
    g.save();
    g.translate(x, y);
    g.scale(ICON_BAKE, ICON_BAKE);
    paintWeaponIcon(g, weapon, level);
    g.restore();
    lift(g, x, y, ICON_W * ICON_BAKE, ICON_H * ICON_BAKE);
  }
}

/** The weapon icon frames' size in texture px (the HUD fits them into its icon box). */
export const WEAPON_ICON_FRAME_W = ICON_W * ICON_BAKE;
export const WEAPON_ICON_FRAME_H = ICON_H * ICON_BAKE;

/** Creates the plates atlas once per game (idempotent; repainted after a lost context by `addGeneratedTexture`). */
export function ensureHudPlates(scene: Phaser.Scene): void {
  if (scene.textures.exists(HUD_PLATES) || typeof document === "undefined") return;
  const l = layout();
  const canvas = document.createElement("canvas");
  canvas.width = l.w;
  canvas.height = l.h;
  addGeneratedTexture(scene, HUD_PLATES, canvas, paint, (tex) => {
    for (const f of l.frames) tex.add(f.name, 0, f.x, f.y, f.w, f.h);
  });
}

/** A nine-slice kind's numbers (CSS px), for `PlateView`. */
export function sliceKind(id: string): { pad: number; e: number } {
  const k = id === SLICE_TV ? TV_SLICE : SLICES.find((s) => s.id === id);
  if (!k) throw new Error(`no plate kind ${id}`);
  return { pad: k.pad, e: k.e };
}

/** Every piece's place in the atlas (tests). */
export const hudPlateFrames = (): readonly Readonly<Frame>[] => layout().frames;

/** The atlas size in texture px (tests: ≤ 2048²). */
export function hudPlatesSize(): { w: number; h: number } {
  const l = layout();
  return { w: l.w, h: l.h };
}

/**
 * A rect plate drawn as 9 Images (corners fixed, edges and face stretched) + the stretched sheen: placed on layout or
 * when its size changes only (no per-frame work). Coordinates in canvas px; `k` = canvas px per CSS px.
 */
export class PlateView {
  private readonly parts: Phaser.GameObjects.Image[] = [];
  private readonly sheen: Phaser.GameObjects.Image | null;
  private readonly pad: number;
  private readonly e: number;
  private shown = true;

  constructor(scene: Phaser.Scene, readonly kind: string, depth: number, withSheen = kind === SLICE_PLATE || kind === SLICE_PLATE_PLAIN) {
    const { pad, e } = sliceKind(kind);
    this.pad = pad;
    this.e = e;
    for (let i = 0; i < 9; i++) this.parts.push(scene.add.image(0, 0, HUD_PLATES, `${kind}_${i}`).setOrigin(0, 0).setDepth(depth).setVisible(false));
    this.sheen = withSheen ? scene.add.image(0, 0, HUD_PLATES, FRAME_SHEEN).setOrigin(0, 0).setDepth(depth).setVisible(false) : null;
    this.shown = false;
  }

  /** Places the plate over the rect (canvas px); w / h at least 2 × the edge. */
  place(x: number, y: number, w: number, h: number, k: number): this {
    const c = (this.pad + this.e) * k;
    const p = this.pad * k;
    const mw = Math.max(0, w - 2 * this.e * k);
    const mh = Math.max(0, h - 2 * this.e * k);
    const xs0 = x - p;
    const xs1 = xs0 + c;
    const xs2 = xs1 + mw;
    const ys0 = y - p;
    const ys1 = ys0 + c;
    const ys2 = ys1 + mh;
    const X = [xs0, xs1, xs2];
    const W = [c, mw, c];
    const Y = [ys0, ys1, ys2];
    const H = [c, mh, c];
    for (let row = 0; row < 3; row++)
      for (let col = 0; col < 3; col++) {
        const img = this.parts[row * 3 + col] as Phaser.GameObjects.Image;
        img.setPosition(X[col] as number, Y[row] as number).setDisplaySize(W[col] as number, H[row] as number);
      }
    this.sheen?.setPosition(x + k, y + k).setDisplaySize(Math.max(0, w - 2 * k), Math.max(0, h - 2 * k));
    return this;
  }

  setVisible(v: boolean): this {
    if (v === this.shown) return this;
    this.shown = v;
    for (const img of this.parts) img.setVisible(v);
    this.sheen?.setVisible(v);
    return this;
  }

  get visible(): boolean {
    return this.shown;
  }

  setAlpha(a: number): this {
    for (const img of this.parts) img.setAlpha(a);
    this.sheen?.setAlpha(a);
    return this;
  }

  setDepth(d: number): this {
    for (const img of this.parts) img.setDepth(d);
    this.sheen?.setDepth(d);
    return this;
  }
}
