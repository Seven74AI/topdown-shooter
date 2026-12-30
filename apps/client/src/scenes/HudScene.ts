import { AMMO_MARGIN, NOTICE_WRAP_FRAC, noticeWaits, WPN_PLATE_H, WPN_PLATE_W, WPN_RIGHT_CSS, layoutNoticeLane, newNoticePlace } from "./noticeLane";
import { LOOT_ICON_CSS_PX, LOOT_ICON_GAP_CSS_PX, hudBandTop, layoutLootLine } from "./hudTopLayout";
import { HP_GEAR_ROW_CSS_PX, Q1_WAVE_LINE, fitLootText, lootLineWaits, hpGearBelow, hpPlateBesideCss, reportHpGearBelow } from "./hudTopLayout";
import { HP_BAR_W, HP_GEAR_ICON_CSS_PX, HP_GEAR_STEP_CSS_PX, HP_MARGIN, HP_PLATE_PAD_X, LINE_HEIGHT, MONEY_GAP_PX, MONEY_PLATE_H_CSS_PX, MONEY_PLATE_PAD_X, WAVE_PLATE_PAD_X, WAVE_PLATE_PAD_Y, WAVE_SEP_W, WAVE_TEXT_PX, WAVE_TOP_PX, WIDEST_MONEY_TEXT, WIDEST_WAVE_LINE, bannerWrapWidth, fitWaveText, layoutBanner, hudLive, type HudRect, reportHpPlateWidth, reportHudTextWidths, splitWaveLine } from "./hudTopLayout";
import { CardTouch } from "./castCue";
import { NewZombieCard } from "./NewZombieCard";
import { BANNER_SHOW_MS, bannerParts, lootParts, newBannerParts } from "./bannerPlate";
import { LOOT_FOUND_MINE } from "../render/lootBagCue";
import { ICON_CART, ICON_MORE, DISC_UNDO, DISC_CLOSE, DISC_PLACE, DISC_PLACE_BLOCKED, DISC_ROTATE, ICON_BOX_CSS_PX, ICON_CLOSE, ICON_UPGRADE_SMART, ICON_MOVE, ICON_REPAIR, ICON_SELL, ICON_UPGRADE, MEANING_HEX } from "../render/city/hudPlates";
import { DISC_CONS, DISC_SHOP, DISC_SWAP, FIXED_FRAME_PAD, FIXED_MENU, FIXED_READY, FIXED_READY_ON, FRAME_PX, H1, H1_FONT, HUD_PLATES, PlateView, SLICE_ACID, SLICE_BADGE, SLICE_BURN, SLICE_PLATE, SLICE_PLATE_PLAIN, SLICE_TAG, WEAPON_ICON_FRAME_H, WEAPON_ICON_FRAME_W, ensureHudPlates, hudWeaponFrame } from "../render/city/hudPlates";
import { layoutBossBar } from "./bossBar";
import { PingHud } from "./PingHud"; // Story 8.7
import * as Phaser from "phaser";
import { dpr, safeArea } from "../display";
import { HudButtons } from "../input/HudButtons";
import { hudPointerDown, hudPointerMove, hudPointerReset, hudPointerUp } from "../input/hudPointer";
import {
  ACTION_BAR,
  LONG_PRESS_RING_CSS_PX,
  LONG_PRESS_RING_LINE_CSS_PX,
  MENU_BUTTON_CSS_PX,
  MENU_BUTTON_INSET_CSS_PX,
  MIN_TEXT_CSS_PX,
  READY_BUTTON_BOTTOM_CSS_PX,
  READY_BUTTON_H_CSS_PX,
  READY_BUTTON_W_CSS_PX,
  BUILD_COUNT_TEXT_CSS_PX,
  SHOP_CHIP_CSS_PX,
  BUILD_PANEL_PAD_CSS_PX,
  BUILD_TILE_CSS_PX,
  HAND_CHIP_PAD_CSS_PX,
  HAND_HINT_LINE_CSS_PX,
  HAND_CHIP_TEXT_CSS_PX,
  UNDO_CHIP_CSS_PX,
} from "../ui/sizes";
import { layoutUndoChip } from "./undoChip";
import { ACTION_FACE, ACTION_IDS, actionLabel, layoutActionBar, newActionBarLayout, type ActionRect } from "./actionBar";
import { LongPress, longPressArmed, readyYields } from "../input/longPress";
import { unlockAudio } from "../audio/placeholderSfx";
import { TAP_SLOP_CSS_PX, TapDetector } from "../input/tapDetector";
import { ThumbDrag, onChipRect } from "../input/thumbDrag";
import { WheelRotate } from "../input/wheelRotate";

/** Phaser `pointer.button`: the primary (left) and secondary (right) mouse buttons (Story 5.23). */
const LEFT_BUTTON = 0;
const RIGHT_BUTTON = 2;
import { BUTTON_TOLERANCE_PX } from "../input/routePointer";
import { KNOB_RADIUS_CSS_PX, STICK_RADIUS_CSS_PX, type StickTouch, type TouchSticks } from "../input/TouchSticks";
import type { HudModel } from "./hudModel";
import { layoutHandCluster, newHandLayout, type HandRect } from "./handCluster";
import { BUILD_BAR_SLOTS, PANEL_CELLS, PANEL_TAP_CONSUME, PANEL_TAP_KEEP, PANEL_TAP_NONE, buildPanelSlots, SLOT_EMPTY, SLOT_MORE, SLOT_SHOP, TILE_SHORT, layoutBuildCluster, layoutBuildPanel, newBuildClusterLayout, newBuildPanelLayout, onPanelCard, panelAllowed, panelTapOutside, readyClearLeft, readyLeftX, tileState, type BuildTile } from "./buildBar";
import { FRAME_WOOD, buildingFrame, ensureBuildingsAtlas, textureOfFrame } from "../render/city/buildingsAtlas";
import { BUILD_ICON_FRAME_H, BUILD_ICON_FRAME_W, BUILD_ICON_ORIGIN_X, BUILD_ICON_ORIGIN_Y, BUILD_ICON_TEXTURE, buildIconFrame, ensureBuildIcons } from "../render/city/buildIcons";
import { drawPlankIcon } from "../render/BuildingView";
import type { InputRouter } from "../input/InputRouter";
import { mixColor } from "../render/color";
import { edgeArrow } from "../render/edgeArrow";
import { BossHud } from "./BossHud";
import { MAX_PLAYERS, type Balance } from "@topdown/shared";
import { LOW_HP_SHARE, MAX_DOWNED_MARKERS, MAX_RUSH_MARKERS, NAME_LIFT_M, SOLD_POP_QUEUE, hudTierMark, waveLine } from "./hudModel";
import { SLOT_COLORS, SLOT_COLOR_CSS } from "../render/playerColors";
import { clientBalance } from "../debug/clientBalance";
import { TvHud } from "./TvHud";
import { BLOCK, TV, tvUnit } from "./tvHudLayout";
import { REVIVE_RING_OUT_M } from "../render/DownedView";
import { DOWNED_ROW_TOP_M } from "../render/statusIconPlan";
import { SplitOverlay } from "../render/split/splitOverlay";
import { EdgeMarkView } from "../render/split/EdgeMarkView";
import { EdgePlacer } from "../render/split/edgeMarks";
import { MATE_ARROW_CSS_PX, MATE_ARROW_MARGIN_CSS_PX, MATE_ARROW_OUTLINE_CSS_PX, MATE_CROSS_CSS_PX, MATE_CROSS_INSET_CSS_PX, MATE_CROSS_THICK_CSS_PX, MATE_DOWNED_SCALE, MATE_LABEL_INSET_CSS_PX, MATE_LABEL_PAD_CSS_PX, MATE_NAME_TEXT_CSS_PX, createTeammateMarkers, teammateMarkers } from "../render/teammateMarkers";
import { pulseAlpha, pulseScale } from "../render/pulse";
import { PerfOverlay } from "../debug/PerfOverlay";
import { FIRE_POP_POOL, FIRE_POP_RISE_PX, PopPool, fireDamageLabel } from "../render/burnCue";
import { ATLAS_FX, FX_EDGE, ensureAtlases } from "../render/city/spriteAtlas";
import { ensureGearIcons, gearIconFramesFor } from "../render/city/gearIcons";
import { BUILD_PROMPTS, buildPrompt, fightPrompt } from "../input/padPrompts";
import { HudPadFocus } from "./hudPadFocus";
import { RIGHT_BUTTON_CSS_PX, layoutRightButtons, layoutRowAboveCluster, newRightButtonsLayout } from "./consumableButton";
import { CONSUMABLE_ICON_CSS_PX, ensureConsumableIcons } from "../render/city/consumableIcons";
import { HUD_CONS_PHOTO_CSS_PX, fitIcon, hudItemArt, type HudItemArt } from "../render/city/shopItemArt";
import { barPx, cinemaTapPasses, filterHud, voteHidesHud, type CameraFiltered } from "./cinemaHud";
import { guardTextures } from "../render/city/canvasTexture";

export interface HudSceneData {
  sticks: TouchSticks;
  model: HudModel;
  /** Pointer events go through the router: touches drive the sticks, the mouse aims and fires. */
  router: InputRouter;
  /** Stick radius in CSS px (STICK_RADIUS_CSS_PX, or the ?tune=1 value). */
  stickRadiusCss: number;
  /** Story 16.4: this page is the TV: how it splits its screen. */
  tv?: Balance["controls"]["tv"];
}

/** Story 12.3: the cinematic's letterbox and fade, above every HUD object (≤ 1004), the debug overlay above them. */
const CINEMA_BARS_DEPTH = 2000;
const CINEMA_FADE_DEPTH = 2001;
/** Review L1: ☰ between the bars and the fade while the cinematic is on (its own depth otherwise). */
const CINEMA_MENU_DEPTH = 2000.5;
const MENU_DEPTH = 1001;
/** Story 17.1 (B6): a controller prompt's text size and its gap to the button (CSS px). */
const PAD_PROMPT_CSS_PX = 12;
const PAD_PROMPT_GAP_CSS_PX = 2;
/** Story 17.2: the controller's ring on a HUD button (the menus' ring colour; CSS px) and the groups it moves in. */
const PAD_RING_COLOR = 0xffd84a;
const PAD_RING_DARK = 0x080a0e;
const PAD_RING_PX = 3;
const PAD_RING_GAP_PX = 3;
const PAD_RING_RADIUS_PX = 8;
const PAD_RING_DEPTH = 1005;
/** Health bar size and placement in CSS px (× dpr). */
const HP_BG = 0x000000;
const HP_HIGH = 0x4caf50;
const HP_LOW = 0xe53935;
/** Story 5.6: the screen-edge glow while in acid (green, never the fire orange; 9.7a: the HP plate shows an Acid chip). */
const ACID_GLOW_COLOR = 0x7cff28;
/** Story 5.8: the gas slow's edge tint (lighter, yellower than acid: slowed, not hurt). */
const GAS_GLOW_COLOR = 0xd8ec7a;
/**
 * Story 4.11: my "-N" fire-damage pops (small, orange, left of my survivor: the money "+N" pops sit
 * right of it) and the orange screen-edge glow while I burn (four bands, each this fraction of the
 * screen's short side, additive, under every HUD control).
 */
const FIRE_POP_TEXT_PX = 15;
const FIRE_POP_COLOR = "#ff9a3c";
const FIRE_POP_LEFT_M = 0.55;
const FIRE_POP_LIFT_M = 0.35;
const EDGE_GLOW_COLOR = 0xff5a14;
const EDGE_GLOW_BAND = 0.16;
const EDGE_GLOW_DEPTH = -1;
/** Weapon panel (bottom-right), CSS px × dpr. */
/** Story 9.7a (H1): plates under depth-0 HUD objects (above the burning edge glow at -1). */
const PLATE_DEPTH = -0.5;
/** The H1 texts (CSS px; ≥ 14, AC 4): HP label / number, money, weapon name, ammo numerals, other line. */
const HP_LABEL_PX = 14;
const HP_NUM_PX = 19;
const MONEY_H1_PX = 18;
const WPN_NAME_PX = 14;
const AMMO_TEXT_PX = 24;
const OTHER_TEXT_PX = MIN_TEXT_CSS_PX;
const TILE_PRICE_H1_PX = 15;
/** The HP plate (CSS px): its height fills the HP block (`layoutHpBlock`), the number row's centre, the 9 px bar's top. */
const HP_PLATE_H = 40;
const HP_ROW_Y = 13;
const HP_BAR_Y = 26;
const HP_BAR_H1 = 9;
/** HP per bar segment (the pick: "HP bar in 25 HP segments"). */
const HP_SEGMENT = 25;
const WPN_ICON_W = 58;
const WPN_TEXT_X = 72;
const MAG_BAR_COLOR = 0xc9ced4;
const SWAP_BAR_COLOR = 0xf5c542;
const H1_WHITE_TINT = 0xffffff;
/** Story 9.7c (M1 Plate banner): the centre message — kicker 14, title 26, line 15 px (Oswald); its rows and pads (CSS px). */
const BANNER_KICKER_PX = 14;
const BANNER_TITLE_PX = 26;
const BANNER_SUB_PX = 15;
const BANNER_SUB_COLOR = "#d5dade";
const BANNER_PAD_X = 22;
const BANNER_PAD_TOP = 6;
const BANNER_KICKER_ROW = 18;
const BANNER_TITLE_ROW = 30;
const BANNER_PAD_BOTTOM = 8;
const BANNER_PAD_BOTTOM_EVENT = 12;
/** Story 9.7c (M1): a toast on its small plate (Oswald 15 px, 12 / 4 px pads) and the loot line (14 px). */
const TOAST_H1_PX = 15;
const TOAST_PAD_X = 12;
const TOAST_PAD_Y = 4;
const LOOT_H1_PX = 14;
/** The loot plate's room after its text (the page's 34 px = the 22 + 6 icon spot + 6). */
const LOOT_TEXT_PAD_CSS_PX = 6;
/** Story 9.7b (B1): the action buttons' Oswald labels / amounts, the info plate's two line sizes, its pads and glass. */
const ACTION_LABEL_H1_PX = ACTION_FACE.textPx;
const INFO_LINE1_PX = 15;
const INFO_LINE2_PX = 14;
const INFO_PAD_X = 11;
const INFO_PAD_Y = 6;
const INFO_PLATE_ALPHA = 0.78;
/** The action buttons' icon frames and meaning colours, in `ACTION_IDS` order (move, upgrade, repair, sell, close). */
/** Story 9.7b (B1): the placement title plate (Oswald 16 px, 30 px tall, 11 px pads) and the hand cluster's discs (`PLACE_IDS` order). */
const TITLE_PX = 16;
const TITLE_H = 30;
const TITLE_PAD_X = 11;
const TITLE_GAP = 12;
const PLACE_LABEL_PX = 16;
/** Story 9.7b (B1): the undo time ring just outside the disc (CSS px) and its amber. */
const UNDO_RING_OUT_CSS_PX = 1.5;
const UNDO_RING_H1_CSS_PX = 3;
const H1_AMBER_HEX = 0xf0a640;
const PLACE_DISCS = [DISC_ROTATE, DISC_PLACE, DISC_CLOSE] as const;
const PLACE_DISC_CSS = [60, 76, 48] as const;
const ACTION_ICON = [ICON_MOVE, ICON_UPGRADE, ICON_REPAIR, ICON_SELL, ICON_CLOSE] as const;
const ACTION_MEANING = [MEANING_HEX.move, MEANING_HEX.upgrade, MEANING_HEX.repair, MEANING_HEX.sell, MEANING_HEX.close] as const;

/** Story 5.12: the consumable button's count badge (CSS px) and its pending / greyed looks. */
const CONS_COUNT_PX = 14;
const CONS_PENDING_ALPHA = 0.5;
const CONS_GREY_ALPHA = 0.4;
/** Story 5.4: the fuel bar of a flame weapon (orange, under the fuel percent). */
const FUEL_BAR_COLOR = 0xff8a2a;
/** Wave panel (top-center) and banner. */
const BANNER_FADE_MS = 400;
/** Edge arrows for off-screen rushers. */
const ARROW_PX = 14;
const ARROW_MARGIN = 28;
const RUSH_COLOR = 0xff3b30;
/** Story 2.8: downed countdown above each downed survivor, and the local status line. */
const COUNTDOWN_TEXT_PX = 16;
const STATUS_TEXT_PX = 18;
const TEXT_STROKE = "#000000";
const TEXT_STROKE_PX = 4;
/** The same stroke as a number (Graphics outlines). */
const TEXT_STROKE_COLOR = 0x000000;
/** Story 2.9: teammate name tags (CSS px × dpr) and edge arrows. */
const NAME_TEXT_PX = MATE_NAME_TEXT_CSS_PX; // review N6: shared with the ping arrows' keep-off
const NAME_STROKE_PX = 3;
const NAME_STROKE = "#0b0d10";
/** Gap between a downed teammate's countdown and their name, CSS px. */
const NAME_GAP_PX = 2;
/** Wider than the rush arrows' margin, so the two kinds don't overlap at the same edge spot (10.2: in `teammateMarkers.ts`, shared with the ping arrows' keep-off). */
const MATE_ARROW_MARGIN = MATE_ARROW_MARGIN_CSS_PX;
const MATE_ARROW_OUTLINE_PX = MATE_ARROW_OUTLINE_CSS_PX;
const MATE_ARROW_OUTLINE = 0xffffff;
/** The downed "+" icon: arm length and thickness (CSS px), and its distance inside the arrow tip. */
const CROSS_PX = MATE_CROSS_CSS_PX;
const CROSS_THICK_PX = MATE_CROSS_THICK_CSS_PX;
const CROSS_INSET_PX = MATE_CROSS_INSET_CSS_PX;
const CROSS_COLOR = 0xffffff;
// An off-screen DOWNED teammate's arrow is MATE_DOWNED_SCALE bigger (before the pulse), so it can't be missed (`teammateMarkers.ts`).
/** Their "Bo · 14 s" label: centred this far inward from the arrow tip (CSS px), in this colour. */
const MATE_LABEL_INSET_PX = MATE_LABEL_INSET_CSS_PX;
const MATE_DOWNED_COLOR = "#ff6b6b";
/** Story 15.7: an off-screen teammate in a Grabber's arms: "Bo · held 4 s". */
const HELD_WORD = "held ";
const NAME_COLOR = "#ffffff";
/** Story 5.24 (D7): a teammate ghost's label ("Bo · Auto-turret"), CSS px × dpr, in the sender's colour. */
const GHOST_LABEL_PX = 12;
const GHOST_LABEL_STROKE_PX = 3;
/** Story 16.6: on a TV the new zombie's card is this many page units (1/1080 of the height) per CSS px: its smallest text (13) is the TV's smallest. */
const TV_CARD_SCALE = TV.MIN_PX / 13;
/** The toast line's colour (Story 7.12: a loot find takes the finder's slot colour instead). */
const TOAST_COLOR = "#ffffff";
/** Story 3.1: Ready (9.7a: the H1 plate, `hudPlates.ts`; its accent line green with ✓ when Ready); the colours below serve the tiles left in the old look (↻, the long-press ring). */
const READY_TEXT_PX = 22;
const READY_BG = 0x000000;
const READY_BORDER = 0xffffff;
/** Story 3.4 / 5.15: the hand cluster (⟳, Place, ✕: round, bottom right; 9.7b: H1 discs, `PLACE_DISCS`). */
const PLACE_IDS = ["rotate", "confirm", "cancel"] as const;
/** The 🔒 badge on ⟳ (auto-rotate off): a padlock drawn in Graphics, CSS px. */
const LOCK_BODY_W_PX = 12;
const LOCK_BODY_H_PX = 9;
const LOCK_SHACKLE_R_PX = 4;
const LOCK_COLOR = 0xf5c542;
/** The placement title's refusal reason (red-ish, as before 9.7b). */
const HINT_BLOCKED = "#ff8a80";
/** Story 3.7: an action that can't act now dims as a whole; the bar's red reason line. */
const REPAIR_DIM_ALPHA = 0.5;
const REPAIR_REASON = "#ff8a80";
/** Story 5.21 / 5.22: the long-press ring in Move's teal ("pick it up"). */
const MOVE_BORDER = 0x64ffda;
/** The action buttons' HudButtons ids, in `ACTION_IDS` order (Repair / ✕ keep 3.7's ids). */
const ACTION_BUTTON_IDS = ["move", "upgrade", "repair", "sell", "repairClose"] as const;
/** The long-press ring is redrawn when its fill changes by 1/LONG_PRESS_RING_STEPS. */
const LONG_PRESS_RING_STEPS = 30;
const UNDO_RING_TRACK = 0x3a3f46;
/** The ring is redrawn when its drawn share changes by 1/UNDO_RING_STEPS (not every frame). */
const UNDO_RING_STEPS = 120;
const UNDO_ARMED_ALPHA = 0.6;
/** Story 5.20 (ux-spec §10): "+$N" floats up 0.6 m in 600 ms above a sold building. */
const SOLD_POP_MS = 600;
const SOLD_POP_RISE_M = 0.6;
const SOLD_POP_TEXT_PX = 17;
const SOLD_POP_COLOR = "#f2c94c";
/**
 * Story 5.16 (ux-spec §4, prototype): the build bar's tiles (9.7a / 9.7b: H1 plates). The
 * icon centred 22 px from the tile's top in a 42 × 28 px box, the price centred 45 px down; a tile I
 * can't pick (too expensive, or at the cap) at 40 % with a red price when it's the money.
 */
/**
 * Story 10.10 (BU-1 = B): the tile objects — 0–7 the open panel's cells (Story 5.16's 8 slots), 8 the
 * quick tile (BU-3: the 1st short-list tile), 9 BU-3's 2nd short-list tile on Build's spot.
 */
const TILE_IDS = ["ptile0", "ptile1", "ptile2", "ptile3", "ptile4", "ptile5", "ptile6", "ptile7", "quick", "quick2"] as const;
const TILE_COUNT = TILE_IDS.length;
/** Story 17.2: the buttons the controller's ring moves over while the Build tiles have it (the tiles, Build / Close, the Shop chip). */
const PAD_PANEL_IDS: readonly string[] = [...TILE_IDS, "build", "shopchip"];
const NO_IDS: readonly string[] = [];
const T_QUICK = 8;
const T_SHORT2 = 9;
/** Story 10.10: what the build tiles show — hidden, BU-3's short list, the closed cluster, the open panel. */
const BAR_HIDDEN = 0;
const BAR_SHORT = 1;
const BAR_CLOSED = 2;
const BAR_OPEN = 3;
/** Story 10.10: Build / Close's icon box (centred `TILE_ICON_Y_PX` down), label size; the Shop chip's glyph; the ↻ "again" mark. */
const BUILD_ICON_PX = 11;
const BUILD_LABEL_PX = 14;
const AGAIN_R_PX = 10;
const AGAIN_GLYPH_PX = 13;
const BADGE_PAD_X_PX = 6;
const BADGE_H_PX = 20;
const PANEL_TITLE_PX = 15;
const TILE_BORDER_ALPHA = 0.85;
const TILE_BORDER_PX = 1.5;
const TILE_DIM_ALPHA = 0.4;
const TILE_ICON_Y_PX = 22;
const TILE_ICON_W_PX = 42;
const TILE_ICON_H_PX = 28;
const TILE_PRICE_Y_PX = 45;
const TILE_GLYPH_PX = 20;
const TILE_PRICE_SHORT = "#ff8a80";
const COUNT_OK = "#ffffff";
const COUNT_FULL = "#ff8a80";
/** Wave text → status line → toast line, CSS px from the top inset. */
const LINE_GAP_PX = 12;

/** Story 3.2: the wallet line under the HP text, and the "+N" pops above my survivor. */
/** A text line's height as a multiple of its font size. */
const MONEY_COLOR = "#ffd54a";
const MONEY_POPS = 6;
const MONEY_POP_TEXT_PX = 16;
const MONEY_POP_MS = 900;
/**
 * How far a pop rises while it fades (CSS px), and where it starts: right of the survivor, near head
 * height (m), so it stays clear of the wave banner above the survivor (32 % of the screen height).
 */
const MONEY_POP_RISE_PX = 22;
const MONEY_POP_RIGHT_M = 0.6;
const MONEY_POP_LIFT_M = 0.2;

/** One pooled "+N": the tween drives `rise` (canvas px) and `alpha`; `update` places the text. */
interface MoneyPop {
  readonly text: Phaser.GameObjects.Text;
  rise: number;
  alpha: number;
  active: boolean;
}

const STICK_FILL = 0xffffff;
const STICK_FILL_ALPHA = 0.12;
const STICK_RING_ALPHA = 0.35;
const KNOB_ALPHA = 0.45;

/**
 * Unzoomed overlay above the GameScene: touch sticks now; health bar, wave text and buttons later.
 * Coordinates are canvas pixels (device pixels, DPR-capped).
 */
export class HudScene extends Phaser.Scene {
  private sticks!: TouchSticks;
  private model!: HudModel;
  private router!: InputRouter;
  private stickRadiusCss = STICK_RADIUS_CSS_PX;
  private hpBar!: Phaser.GameObjects.Graphics;
  /** Story 9.7a (H1): the HP plate's "HP", number and "/ max", and its status chip (Burning / Acid). */
  private hpLabel!: Phaser.GameObjects.Text;
  private hpText!: Phaser.GameObjects.Text;
  /** Story 9.7d Q1: the max HP in the number's style (hidden; measures the numbers at full HP), the widest chip (CSS px), the gear row shown. */
  private hpFullText!: Phaser.GameObjects.Text;
  private chipWidestCss = 0;
  private gearBelow = false;
  private shownBossOn = false;
  private hpMaxText!: Phaser.GameObjects.Text;
  private hpChipText!: Phaser.GameObjects.Text;
  private hpPlate!: PlateView;
  private burnChip!: PlateView;
  private acidChip!: PlateView;
  private moneyPlate!: PlateView;
  private wavePlate!: PlateView;
  private waveTail!: Phaser.GameObjects.Text;
  private waveSep!: Phaser.GameObjects.Image;
  private shownWavePlate = "";
  /** Every Oswald text with its CSS size and letter spacing (re-sized on resize, redrawn once the face loads). */
  private readonly h1Texts: { t: Phaser.GameObjects.Text; px: number; ls: number; tv: boolean }[] = [];
  private createGen = 0;
  /** Story 5.11: pooled gear icons beside the HP text (one per gear item; redrawn on a change only). */
  private readonly gearIcons: Phaser.GameObjects.Image[] = [];
  private readonly gearFrames: string[] = [];
  private shownGearMask = -1;
  private shownHp = -1;
  private shownMaxHp = -1;
  private shownBurning = false;
  private shownAcid = false;
  private moveBase!: Phaser.GameObjects.Arc;
  private moveKnob!: Phaser.GameObjects.Arc;
  private aimBase!: Phaser.GameObjects.Arc;
  private aimKnob!: Phaser.GameObjects.Arc;
  private ammoText!: Phaser.GameObjects.Text;
  private otherText!: Phaser.GameObjects.Text;
  /** Story 5.1: "▶ NAME" / "NAME" left of the U1 tier plate; `ammoText` / `otherText` hold the counts. */
  private ammoNameText!: Phaser.GameObjects.Text;
  private otherNameText!: Phaser.GameObjects.Text;
  /** Story 9.7a (H1): the weapon plate (icon, name + roman tag, ammo, magazine bar, RELOAD) and the other weapon's icon. */
  private wpnPlate!: PlateView;
  private wpnIcon!: Phaser.GameObjects.Image;
  private otherIcon!: Phaser.GameObjects.Image;
  private tagPlate!: PlateView;
  private tagText!: Phaser.GameObjects.Text;
  private magText!: Phaser.GameObjects.Text;
  private barTrack!: Phaser.GameObjects.Image;
  private barFill!: Phaser.GameObjects.Image;
  private reloadLabel!: Phaser.GameObjects.Text;
  private shownLevel = -1;
  private shownOtherLevel = -1;
  private swapBtn!: Phaser.GameObjects.Image;
  /** Story 17.1 (B6): the controller's button names on swap, quick-use and ☰ (the ping button's is in `PingHud`). */
  private padSwap!: Phaser.GameObjects.Text;
  private padCons!: Phaser.GameObjects.Text;
  private padMenu!: Phaser.GameObjects.Text;
  private shownPadFamily = "";
  /** Story 17.2: the controller's focus on the HUD (the Build panel's tiles, the action bar), its ring and the build prompts. */
  private padFocus!: HudPadFocus;
  private padRing!: Phaser.GameObjects.Graphics;
  private readonly padRingShown = { x: -1, y: -1, w: -1, h: -1, on: false };
  private readonly padBuildTexts: Phaser.GameObjects.Text[] = [];
  private shownBuildFamily = "";
  /** Story 5.12 (AC 1): the consumable button (pooled circle + CI4 icon + count badge; redrawn on change only). */
  private consBtn!: Phaser.GameObjects.Image;
  private consBadge!: PlateView;
  private consIcon!: Phaser.GameObjects.Image;
  /** Story 9.7e: this run's gear / consumable pictures (the S1 `shop` atlas when it has landed, else GR6 / CI4) and the disc icon's box (canvas px). */
  private itemArt!: HudItemArt;
  private consIconBox = 0;
  private consCount!: Phaser.GameObjects.Text;
  /** Story 5.12 review L7: what the button shows (compared field by field: no string built per frame). */
  private shownConsFrame = "";
  private shownConsCount = -1;
  private shownConsLook = -1;
  /** The build bar was up at the last layout (the button then sits above the grid). */
  private consAboveBar = false;
  private menuBtn!: Phaser.GameObjects.Image;
  /** Story 8.7: the ping button and its wheel. */
  private pingHud!: PingHud;
  private readonly waveFit = { x: 0, scale: 1, compact: false };
  private shownMenuButton: boolean | null = null;
  private shownMenuOpen = false;
  private toastText!: Phaser.GameObjects.Text;
  /** Story 7.12 (BF2): the loot line's bag icon (made on first use) and what the toast line last showed. */
  private readonly lootLineRect = { x: 0, y: 0, w: 0, h: 0, scale: 1 };
  private readonly lootFit = { ts: 1, x: 0, w: 0 }; // review L2
  /** Story 9.7d D1 / D2: the loot line / the notice is waiting for the centre banner to end. */
  private lootWaiting = false;
  private noticeWaiting = false;
  private readonly lootBoss = { x: 0, y: 0, w: 0, h: 0, barY: 0, barH: 0 };
  private shownToastLoot = false;
  private shownToastSlot = -1;
  private shownToastBoss = false;
  private shownToast = "";
  /** Story 3.1: the Ready button (a Graphics redrawn on change only) and its label. */
  private readyBtn!: Phaser.GameObjects.Image;
  private readyLabel!: Phaser.GameObjects.Text;
  private shownReadyVisible: boolean | null = null;
  /** `readyOn`, count and total folded into one key (redraw only when it changes). */
  private shownReadyKey = -1;
  /**
   * Story 5.16 / 10.10: the build tiles (`TILE_IDS`: background, icon image or Graphics, price/label,
   * glyph), Build / Close, the Shop chip, the count (Build's badge, or the panel's header), the panel's
   * card and title and the quick tile's ↻. Slots and looks are redrawn only when the items, the page,
   * the mode, the quick type or the state key change.
   */
  private barTiles: Phaser.GameObjects.Graphics[] = [];
  private barIcons: Phaser.GameObjects.Image[] = [];
  private barIconGfx: Phaser.GameObjects.Graphics[] = [];
  private barPrices: Phaser.GameObjects.Text[] = [];
  private barGlyphs: Phaser.GameObjects.Text[] = [];
  private barCount!: Phaser.GameObjects.Text;
  private barBadge!: PlateView;
  /** Story 9.7a (H1): the closed cluster's plates — the quick / short-list tiles (T_QUICK, T_SHORT2) and Build. */
  private readonly tilePlates: PlateView[] = [];
  private buildPlate!: PlateView;
  private buildBtn!: Phaser.GameObjects.Graphics;
  private buildIcon!: Phaser.GameObjects.Graphics;
  private buildLabel!: Phaser.GameObjects.Text;
  private shopChip!: Phaser.GameObjects.Image;
  private panelCard!: Phaser.GameObjects.Graphics; // kept, never drawn: 9.7b draws `panelPlate`
  /** Story 9.7b (B1): the open panel's card as an H1 plate, and the Shop / More cells' icons. */
  private panelPlate!: PlateView;
  private readonly barGlyphIcons: Phaser.GameObjects.Image[] = [];
  private panelTitle!: Phaser.GameObjects.Text;
  private againMark!: Phaser.GameObjects.Graphics;
  private againGlyph!: Phaser.GameObjects.Text;
  private readonly cluster = newBuildClusterLayout();
  private readonly panel = newBuildPanelLayout();
  private readonly rightBtns = newRightButtonsLayout();
  /** Story 5.16's 8 slots (the panel's first 8 cells). */
  private readonly barSlots = new Int16Array(BUILD_BAR_SLOTS);
  /** Story 10.10: what each tile object shows (an item index or SLOT_*) and where (canvas px). */
  private readonly tileSlot = new Int16Array(TILE_COUNT);
  private readonly tileX = new Float32Array(TILE_COUNT);
  private readonly tileY = new Float32Array(TILE_COUNT);
  private barPage = 0;
  private barSlotsDirty = true;
  private shownBarMode = -1;
  private shownQuick = "";
  private shownBarItems: readonly BuildTile[] | null = null;
  private shownBarKey = -1;
  private shownBuildSecs = -2;
  private shownEndless = false; // Story 6.12
  private shownVoting = false; // Story 6.11
  private shownExtracting = false; // Story 12.2
  private buttons = new HudButtons();
  /** Story 3.4: placement mode's ⟳ ✓ ✕ and the hint line; Story 5.15: the hand cluster, the 🔒 badge. */
  private readonly placeBtns: Phaser.GameObjects.Image[] = [];
  /** Story 9.7b (B1): the placement title plate ("WOOD BARRICADE  $40" / the refusal reason), its price, the chip's plate. */
  private titlePlate!: PlateView;
  private placePrice!: Phaser.GameObjects.Text;
  private chipPlate!: PlateView;
  private readonly placeGlyphs: Phaser.GameObjects.Text[] = [];
  private placeHint!: Phaser.GameObjects.Text;
  private placeLock!: Phaser.GameObjects.Graphics;
  private readonly hand = newHandLayout();
  private shownPlacement: boolean | null = null;
  private shownPlaceValid: boolean | null = null;
  private shownLocked: boolean | null = null;
  /** Story 5.15: the weapon lines are hidden while holding (they sit under the hand cluster). */
  private shownWeaponHidden = false;
  private shownHint = "";
  private shownHintValid: boolean | null = null;
  /**
   * Story 5.15: a right-half touch (or a mouse press) while holding that missed the buttons is
   * claimed; Story 5.19: it drags (pins and nudges) the ghost once it travels past `dragStartPx`.
   */
  private readonly drag = new ThumbDrag();
  /** Story 5.23 (D18): the wheel's rotation steps while holding. */
  private readonly wheelRotate = new WheelRotate();
  private readonly dragOut = { dx: 0, dy: 0, began: false };
  /** Story 5.19: the item chip (panel, text) and what it last showed. */
  private placeChip!: Phaser.GameObjects.Graphics; // kept as the chip's (unused) panel; 9.7b draws `chipPlate`
  private placeChipText!: Phaser.GameObjects.Text;
  private shownChip = "";
  private shownChipPinned: boolean | null = null;
  /** Story 5.22: Place's glyph shows "MOVE" (null = not set yet). */
  private shownMoving: boolean | null = null;
  /**
   * Story 5.21: the action bar (replaces 3.7's repair panel; `RepairPanel` keeps the logic): one
   * button per `ACTION_IDS` (Move · Upgrade · Repair · Sell · ✕) in one row bottom-right, the info
   * line and the red reason line right-aligned above it.
   */
  private readonly actBtns: Phaser.GameObjects.Graphics[] = [];
  private readonly actTexts: Phaser.GameObjects.Text[] = [];
  private readonly actLayout = newActionBarLayout();
  private readonly actOn = [false, false, false, false, false];
  private repairInfo!: Phaser.GameObjects.Text;
  private repairReason!: Phaser.GameObjects.Text;
  /** Story 9.7b (B1 Meaning edge): the action buttons' plates, meaning icons, amount / note lines and foot bands; the info plate and its second line. */
  private readonly actPlates: PlateView[] = [];
  private readonly actIcons: Phaser.GameObjects.Image[] = [];
  private shownUpgradeSmart = false;
  private readonly actSubs: Phaser.GameObjects.Text[] = [];
  private readonly actBands: Phaser.GameObjects.Image[] = [];
  private infoPlate!: PlateView;
  private infoSub!: Phaser.GameObjects.Text;
  private shownRepairOpen: boolean | null = null;
  /** Which optional buttons are on the bar (bits: Move 1, Upgrade 2, Sell 8); −1 = not laid out yet. */
  private shownActKey = -1;
  private readonly shownActLabel = ["", "", "", "", ""];
  /** Review L2: each button's source text (and Repair's full-HP flag) its label was built from: the label is rebuilt only when it changes. */
  private readonly shownActSrc = ["", "", "", "", ""];
  private shownActFull: boolean | null = null;
  /** Per button: −1 = not drawn yet, 0 = dimmed, 1 = valid. */
  private readonly shownActLook = [-1, -1, -1, -1, -1];
  private shownRepairInfo = "";
  private shownRepairReason = "";
  /** Story 5.21 (AC 11): the long-press detector and its ring round the finger (redrawn on quantized change). */
  private readonly longPress = new LongPress();
  private pressRingG!: Phaser.GameObjects.Graphics;
  private shownRingStep = -1;
  /** Story 5.20: the undo chip ↶ (a disc, its glyph, the draining ring); its layout follows the hand / bar state. */
  private undoBg!: Phaser.GameObjects.Image;
  private undoRing!: Phaser.GameObjects.Graphics;
  private undoGlyph!: Phaser.GameObjects.Text;
  private readonly undoRect = { x: 0, y: 0, size: 0 };
  private shownUndoVisible: boolean | null = null;
  private shownUndoHolding: boolean | null = null;
  private shownUndoStep = -1;
  private shownUndoArmed: boolean | null = null;
  /** Story 5.20: sold "+$N" pops (pooled texts at world positions). */
  private readonly soldPops: Phaser.GameObjects.Text[] = [];
  private readonly soldPool = new PopPool(SOLD_POP_QUEUE, SOLD_POP_MS);
  private readonly soldX = new Float32Array(SOLD_POP_QUEUE);
  private readonly soldY = new Float32Array(SOLD_POP_QUEUE);
  private readonly taps = new TapDetector();
  /** Safe-area insets (CSS px), measured on create and resize only (getComputedStyle is costly). */
  private insets = { top: 0, right: 0, bottom: 0, left: 0 };
  /** Story 9.7d R1: the buttons the DANGER panel steps inward past (☰, ping, swap, quick-use), copied each frame (no allocation). */
  private readonly dangerKeep: HudRect[] = [0, 1, 2, 3].map(() => ({ x: 0, y: 0, w: 0, h: 0 }));

  /** Story 9.7d R1: ☰ / ping / swap / quick-use into `dangerKeep` slots 0–3 (hidden: 0 × 0); returns 4. */
  private fillDangerKeep(): number {
    // review L3: one pass over the buttons (no `get` closures); one fixed slot per id (a hidden button: 0 × 0), so a
    // slot always means the same button (R1's hysteresis remembers slots)
    for (let i = 0; i < this.dangerKeep.length; i++) (this.dangerKeep[i] as HudRect).w = 0;
    const b = this.buttons;
    for (let i = 0; i < b.count; i++) {
      const r = b.at(i);
      if (!r.visible) continue;
      const slot = r.id === "menu" ? 0 : r.id === "ping" ? 1 : r.id === "swap" ? 2 : r.id === "consumable" ? 3 : -1;
      if (slot < 0) continue;
      const o = this.dangerKeep[slot] as HudRect;
      o.x = r.x;
      o.y = r.y;
      o.w = r.w;
      o.h = r.h;
    }
    return this.dangerKeep.length;
  }

  /** Story 6.5: the boss bar and edge marker. */
  private bossHud: BossHud | null = null;
  /** Story 15.1: the new zombie's card, and the touch that went down on it. */
  private card: NewZombieCard | null = null;
  private readonly cardTap = new CardTouch();
  private shownSwapVisible: boolean | null = null;
  private shownOther = "";
  private shownOtherAmmo = Number.NaN;
  private shownSwapStep = Number.NaN;
  private reloadBar!: Phaser.GameObjects.Graphics;
  private waveText!: Phaser.GameObjects.Text;
  private bannerText!: Phaser.GameObjects.Text;
  /** Story 9.7c (M1 Plate banner): the centre message's plate, kicker, line of what it means and the events' amber foot line. */
  private bannerPlate!: PlateView;
  private bannerKicker!: Phaser.GameObjects.Text;
  private bannerSub!: Phaser.GameObjects.Text;
  private bannerFoot!: Phaser.GameObjects.Image;
  private readonly bannerLines = newBannerParts();
  private shownBannerKicker = "";
  private shownBannerSub = "";
  private shownBannerAlpha = -1;
  /** Story 9.7c (M1): the toast's small plate, and the loot line's "BAG FOUND" and slot-colour dot. */
  private toastPlate!: PlateView;
  /** Story 9.7d R2: the centre banner showing now (null: none) and what the loot line was laid out under. */
  private lootBanner: Readonly<HudRect> | null = null;
  private shownLootBanner = -2;
  /** Story 9.7d R3: the notice lane — the controls it keeps clear of (grown once per new button), the weapon block's rect, its place. */
  private readonly noticeKeep: HudRect[] = [];
  private readonly wpnRect: HudRect = { x: 0, y: 0, w: 0, h: 0 };
  private readonly notice = newNoticePlace();
  private shownNoticeX = NaN;
  private shownNoticeY = NaN;
  private shownNoticeS = NaN;
  /** R3: the notice's size on one line and wrapped on two (canvas px; w2 = 0: it doesn't wrap), its wrap width, lines shown. */
  private noticeW1 = 0;
  private noticeH1 = 0;
  private noticeW2 = 0;
  private noticeH2 = 0;
  private noticeWrapW = 0;
  private shownNoticeLines = 1;
  private lootHead!: Phaser.GameObjects.Text;
  private lootDot!: Phaser.GameObjects.Graphics;
  private readonly arrows: Phaser.GameObjects.Triangle[] = [];
  private readonly arrowOut = { x: 0, y: 0, angle: 0 };
  /** dpr() when the arrows were built; they are rescaled on resize. */
  private arrowDpr = 1;
  private shownWave = -1;
  private shownRemaining = -1;
  private shownBanner = "";
  private shownBannerColor = "";
  private shownBannerBoss = false;
  /** Story 6.14: layout scratch (no allocation per frame). */
  private readonly bannerAt = { x: 0, y: 0, w: 0, h: 0 };
  private readonly bannerBoss = { x: 0, y: 0, w: 0, h: 0, barY: 0, barH: 0 };
  private shownWeapon = "";
  private shownWeaponId = "";
  private shownOtherId = "";
  private shownAmmo = Number.NaN;
  private shownMag = Number.NaN;
  private shownReloadStep = Number.NaN;
  private shownW = 0;
  private shownH = 0;
  private perfOverlay: PerfOverlay | null = null;
  /** Story 12.3: the extraction cinematic's letterbox (one Graphics, redrawn when its height or the screen changes), fade, and the objects that stay on. */
  private cinemaBars!: Phaser.GameObjects.Graphics;
  private cinemaFade!: Phaser.GameObjects.Rectangle;
  private readonly cinemaKeep: CameraFiltered[] = [];
  /** Story 9.7g (G3): what stays during the evac vote: the cinematic's keep list plus the teammates' name tags. */
  private readonly voteKeep: CameraFiltered[] = [];
  private cinemaHidden = false;
  /** ☰ raised above the cinematic's bars (only under the cinematic, not the vote). */
  private cinemaMenuUp = false;
  private shownBarPx = -1;
  private shownBarW = -1;
  private shownBarH = -1;
  private readonly countdowns: Phaser.GameObjects.Text[] = [];
  /** Seconds each countdown text shows (setText only when it changes). */
  private readonly shownSecs = new Int32Array(MAX_DOWNED_MARKERS).fill(-1);
  private statusText!: Phaser.GameObjects.Text;
  private shownStatus = "";
  /** Story 2.9, all indexed by slot: name tags, edge arrows and downed crosses, created once. */
  private readonly names: Phaser.GameObjects.Text[] = [];
  /** Story 5.24: teammate ghost labels by slot, and the text each shows (setText only on change). */
  private readonly ghostLabels: Phaser.GameObjects.Text[] = [];
  private readonly shownGhostLabels: string[] = new Array<string>(MAX_PLAYERS).fill("");
  private readonly shownNames: string[] = new Array<string>(MAX_PLAYERS).fill("");
  /** Story 15.7: by slot, the sign drawn in `crosses` is the held one. */
  private readonly heldCross: boolean[] = new Array<boolean>(MAX_PLAYERS).fill(false);
  /** Name tags currently in the downed colour (the off-screen "Bo · 14 s" label), by slot. */
  private readonly redNames: boolean[] = new Array<boolean>(MAX_PLAYERS).fill(false);
  private readonly mateArrows: Phaser.GameObjects.Triangle[] = [];
  private readonly crosses: Phaser.GameObjects.Graphics[] = [];
  /** Preallocated `teammateMarkers` output. */
  private readonly markers = createTeammateMarkers();
  private moneyText!: Phaser.GameObjects.Text;
  private shownMoney = -1;
  private readonly moneyPops: MoneyPop[] = [];
  private nextMoneyPop = 0;
  /** Story 4.11: "-N" pops (pooled texts + their clocks) and the edge-glow bands (top, bottom, left, right). */
  private readonly firePops: Phaser.GameObjects.Text[] = [];
  private readonly firePool = new PopPool(FIRE_POP_POOL);
  private readonly edgeGlow: Phaser.GameObjects.Image[] = [];

  constructor() {
    super("Hud");
  }

  init(data: HudSceneData): void {
    this.sticks = data.sticks;
    this.model = data.model;
    this.router = data.router;
    this.stickRadiusCss = data.stickRadiusCss;
    this.tv = data.tv ?? null;
    this.shownHp = -1;
    this.shownMaxHp = -1;
    this.shownBurning = false;
    this.shownAcid = false;
    this.shownWeapon = "";
    this.shownLevel = -1; // Story 5.1
    this.shownOtherLevel = -1;
    this.shownWave = -1;
    this.shownBanner = "";
    this.shownBannerBoss = false;
    this.shownStatus = "";
    this.shownSecs.fill(-1);
    this.shownNames.fill("");
    this.shownMenuButton = null;
    this.shownMenuOpen = false;
    this.shownToast = "";
    this.shownReadyVisible = null;
    this.shownReadyKey = -1;
    this.shownBarMode = -1; // Story 5.16 / 10.10
    this.shownQuick = "";
    this.model.buildPanelOpen = false; // Story 10.10: never remembered open across a restart
    this.shownBarItems = null;
    this.shownBarKey = -1;
    this.barSlotsDirty = true;
    this.barPage = 0;
    this.shownBuildSecs = -2;
    this.shownMoney = -1;
    this.nextMoneyPop = 0;
    this.shownPlacement = null;
    this.shownPlaceValid = null;
    this.shownLocked = null;
    this.shownWeaponHidden = false;
    this.shownHint = "";
    this.shownHintValid = null;
    this.drag.reset();
    this.shownChip = "";
    this.shownChipPinned = null;
    this.shownMoving = null;
    this.shownRepairOpen = null;
    this.shownRepairInfo = "";
    this.shownRepairReason = "";
    this.shownActKey = -1;
    this.shownActLabel.fill("");
    this.shownActSrc.fill("");
    this.shownActFull = null;
    this.shownActLook.fill(-1);
    this.shownRingStep = -1;
    this.longPress.reset();
    this.shownUndoVisible = null;
    this.shownUndoHolding = null;
    this.shownUndoStep = -1;
    this.shownUndoArmed = null;
    this.taps.reset();
  }

  create(): void {
    this.shownToastLoot = false;
    this.shownLootBanner = -2; // Story 9.7d R2
    this.lootWaiting = false; // D1 / D2
    this.noticeWaiting = false;
    this.shownNoticeX = NaN; // Story 9.7d R3
    this.wpnRect.w = 0;
    this.shownToastSlot = -1;
    const r = this.stickRadiusCss * dpr();
    this.sticks.setRadius(r);
    this.moveBase = this.add
      .circle(0, 0, r, STICK_FILL, STICK_FILL_ALPHA)
      .setStrokeStyle(2 * dpr(), STICK_FILL, STICK_RING_ALPHA)
      .setVisible(false);
    this.moveKnob = this.add.circle(0, 0, KNOB_RADIUS_CSS_PX * dpr(), STICK_FILL, KNOB_ALPHA).setVisible(false);
    this.aimBase = this.add
      .circle(0, 0, r, STICK_FILL, STICK_FILL_ALPHA)
      .setStrokeStyle(2 * dpr(), STICK_FILL, STICK_RING_ALPHA)
      .setVisible(false);
    this.aimKnob = this.add.circle(0, 0, KNOB_RADIUS_CSS_PX * dpr(), STICK_FILL, KNOB_ALPHA).setVisible(false);
    // Story 9.7a (H1 Lumen field plates): the plates atlas and the HUD's Oswald texts (re-registered per create).
    guardTextures("ensureHudPlates", () => ensureHudPlates(this));
    this.h1Texts.length = 0;
    this.tilePlates.length = 0;
    // The weapon block: one plate (icon, name + roman tag, ammo, magazine bar / RELOAD), the other weapon one dim line above.
    this.wpnPlate = new PlateView(this, SLICE_PLATE, PLATE_DEPTH);
    this.wpnIcon = this.add.image(0, 0, HUD_PLATES, FRAME_PX).setOrigin(0, 0.5).setVisible(false);
    this.otherIcon = this.add.image(0, 0, HUD_PLATES, FRAME_PX).setOrigin(1, 0.5).setAlpha(0.7).setVisible(false);
    this.tagPlate = new PlateView(this, SLICE_TAG, 0);
    this.ammoNameText = this.h1Text(WPN_NAME_PX, "600", H1.white, 1).setOrigin(0, 0.5);
    this.tagText = this.h1Text(WPN_NAME_PX, "600", H1.white, 0).setOrigin(0.5);
    this.ammoText = this.h1Text(AMMO_TEXT_PX, "600", H1.white, 0).setOrigin(1, 0.5);
    this.magText = this.h1Text(MIN_TEXT_CSS_PX, "500", H1.label, 0).setOrigin(1, 0.5);
    this.otherText = this.h1Text(OTHER_TEXT_PX, "500", H1.label, 0).setOrigin(1, 0.5);
    this.otherNameText = this.h1Text(OTHER_TEXT_PX, "500", H1.label, 1).setOrigin(1, 0.5);
    this.barTrack = this.add.image(0, 0, HUD_PLATES, FRAME_PX).setOrigin(0, 0).setTint(0x000000).setAlpha(0.6).setVisible(false);
    this.barFill = this.add.image(0, 0, HUD_PLATES, FRAME_PX).setOrigin(0, 0).setVisible(false);
    this.reloadLabel = this.h1Text(MIN_TEXT_CSS_PX, "500", H1.white, 1).setOrigin(1, 0.5);
    this.shownWeaponHidden = false;
    this.swapBtn = this.add.image(0, 0, HUD_PLATES, DISC_SWAP).setVisible(false);
    this.buttons = new HudButtons();
    this.insets = { ...safeArea() };
    this.shownSwapVisible = null;
    this.buttons.set({ id: "swap", x: 0, y: 0, w: 0, h: 0, visible: false }, () => {
      this.model.swapPressed = true;
    });
    // Story 5.12 (AC 1, D5): the consumable button, 16 px left of swap at the same height.
    guardTextures("ensureConsumableIcons", () => ensureConsumableIcons(this));
    this.consBtn = this.add.image(0, 0, HUD_PLATES, DISC_CONS).setVisible(false);
    this.itemArt = hudItemArt(this); // Story 9.7e: once per run (9.6 B2)
    this.consIcon = this.add.image(0, 0, this.itemArt.consTexture, this.itemArt.consFrames.medkit).setVisible(false);
    this.consIconBox = CONSUMABLE_ICON_CSS_PX * dpr();
    this.consBadge = new PlateView(this, SLICE_BADGE, 0);
    this.consCount = this.h1Text(CONS_COUNT_PX, "600", H1.white, 0).setOrigin(0.5).setVisible(false);
    this.shownConsFrame = "";
    this.shownConsCount = -1;
    this.shownConsLook = -1;
    this.consAboveBar = false;
    this.buttons.set({ id: "consumable", x: 0, y: 0, w: 0, h: 0, visible: false }, () => {
      this.model.consumablePressed = true;
    });
    // Story 2.11: ☰ top-right, away from both thumbs (the sticks live in the lower halves).
    this.menuBtn = this.add.image(0, 0, HUD_PLATES, FIXED_MENU).setOrigin(0, 0).setDepth(MENU_DEPTH).setVisible(false);
    this.buttons.set({ id: "menu", x: 0, y: 0, w: 0, h: 0, visible: false }, () => {
      this.model.menuPressed = true;
    });
    this.pingHud = new PingHud(this, this.buttons, this.model); // Story 8.7: left of ☰
    // Story 17.1 (B6): the controller's button names, shown only while a controller is my input
    this.padSwap = this.add.text(0, 0, "", this.outlinedStyle(PAD_PROMPT_CSS_PX)).setOrigin(0.5, 1).setDepth(1003).setVisible(false);
    this.padCons = this.add.text(0, 0, "", this.outlinedStyle(PAD_PROMPT_CSS_PX)).setOrigin(0.5, 1).setDepth(1003).setVisible(false);
    this.padMenu = this.add.text(0, 0, "", this.outlinedStyle(PAD_PROMPT_CSS_PX)).setOrigin(1, 0).setDepth(MENU_DEPTH + 1).setVisible(false);
    this.shownPadFamily = "";
    // Story 17.2: the ring and the build buttons' prompts (the tiles + Build / Close + the Shop chip; the action bar)
    this.padFocus = new HudPadFocus(this.buttons);
    this.padRing = this.add.graphics().setDepth(PAD_RING_DEPTH).setVisible(false);
    this.padRingShown.on = false;
    this.padRingShown.w = -1;
    this.padBuildTexts.length = 0;
    for (let i = 0; i < BUILD_PROMPTS.length; i++) this.padBuildTexts.push(this.add.text(0, 0, "", this.outlinedStyle(PAD_PROMPT_CSS_PX)).setOrigin(0.5, 1).setDepth(1004).setVisible(false));
    this.shownBuildFamily = "";
    this.padBuildFontPx = 0;
    // Story 3.1: Ready, bottom centre (a touch on it never starts a stick). Story 5.16: Shop is a build-bar tile.
    this.readyBtn = this.add.image(0, 0, HUD_PLATES, FIXED_READY).setOrigin(0, 0).setDepth(1001).setVisible(false);
    this.readyLabel = this.h1Text(READY_TEXT_PX, "600", H1.white, 3).setOrigin(0.5).setDepth(1002).setVisible(false);
    this.buttons.set({ id: "ready", x: 0, y: 0, w: 0, h: 0, visible: false }, () => {
      this.model.readyPressed = true;
    });
    // Story 3.4: placement mode's buttons and its hint line; Story 5.15: the hand cluster at the bottom right.
    this.placeBtns.length = 0;
    this.placeGlyphs.length = 0;
    // Story 9.7b (B1): ⟳ and ✕ are steel discs with their glyph baked in; Place the green-ringed disc with a check and an
    // Oswald "PLACE" / "MOVE" under it (blocked: the red ring, as today).
    PLACE_IDS.forEach((id, i) => {
      this.placeBtns.push(this.add.image(0, 0, HUD_PLATES, PLACE_DISCS[i] as string).setDepth(1001).setVisible(false));
      this.placeGlyphs.push((i === 1 ? this.h1Text(PLACE_LABEL_PX, "600", H1.white, 1.5).setText("PLACE") : this.add.text(0, 0, "")).setOrigin(0.5).setDepth(1002).setVisible(false));
      this.buttons.set({ id, x: 0, y: 0, w: 0, h: 0, visible: false }, () => {
        if (id === "rotate") this.model.rotatePressed = true;
        else if (id === "confirm") this.model.confirmPressed = true;
        else this.model.cancelPressed = true;
      });
    });
    this.titlePlate = new PlateView(this, SLICE_PLATE, 1000.5);
    this.placeHint = this.h1Text(TITLE_PX, "600", H1.white, 1).setOrigin(0, 0.5).setDepth(1002).setVisible(false);
    this.placePrice = this.h1Text(TITLE_PX, "600", H1.amber, 0).setOrigin(1, 0.5).setDepth(1002).setVisible(false);
    this.placeLock = this.add.graphics().setDepth(1003).setVisible(false);
    // Story 5.19: the item chip (tap = carry a pinned ghost again).
    this.placeChip = this.add.graphics().setDepth(1001).setVisible(false);
    this.chipPlate = new PlateView(this, SLICE_PLATE_PLAIN, 1000.5);
    this.placeChipText = this.h1Text(HAND_CHIP_TEXT_CSS_PX, "500", H1.white, 0).setOrigin(0.5).setDepth(1002).setVisible(false);
    // Story 5.16: the build bar (bottom right, hands empty in a build phase; a touch on a tile never
    // starts a stick). Story 5.26: the icons come from the build icon atlas; a type without one falls
    // back to the buildings atlas (world art). Both are registered through addGeneratedTexture.
    guardTextures("ensureBuildingsAtlas", () => ensureBuildingsAtlas(this));
    guardTextures("ensureBuildIcons", () => ensureBuildIcons(this));
    this.barTiles.length = 0;
    this.barIcons.length = 0;
    this.barIconGfx.length = 0;
    this.barPrices.length = 0;
    this.barGlyphs.length = 0;
    // Story 10.10: the panel's card under its cells.
    this.panelCard = this.add.graphics().setDepth(1000).setVisible(false);
    this.panelPlate = new PlateView(this, SLICE_PLATE, 1000);
    this.panelTitle = this.h1Text(PANEL_TITLE_PX, "600", H1.label, 1).setText("BUILD").setOrigin(0, 0.5).setDepth(1002).setVisible(false);
    this.barGlyphIcons.length = 0;
    for (let s = 0; s < TILE_COUNT; s++) {
      this.barTiles.push(this.add.graphics().setDepth(1001).setVisible(false));
      this.barIcons.push(this.add.image(0, 0, textureOfFrame(FRAME_WOOD), FRAME_WOOD).setDepth(1002).setVisible(false));
      this.barIconGfx.push(this.add.graphics().setDepth(1002).setVisible(false));
      this.barGlyphs.push(this.add.text(0, 0, "", this.outlinedStyle(TILE_GLYPH_PX)).setOrigin(0.5).setDepth(1002).setVisible(false));
      // Story 9.7a / 9.7b (H1, B1): every tile — the closed cluster's two and the open panel's cells — is a plate with an
      // amber Oswald price; Shop / More show an icon over "SHOP" (amber) / "MORE".
      this.barPrices.push(this.h1Text(TILE_PRICE_H1_PX, "600", H1.amber, 0).setOrigin(0.5).setDepth(1002).setVisible(false));
      this.tilePlates[s] = new PlateView(this, SLICE_PLATE, 1000.5);
      this.barGlyphIcons.push(this.add.image(0, 0, HUD_PLATES, ICON_CART).setDepth(1002).setVisible(false));
      this.buttons.set({ id: TILE_IDS[s] as string, x: 0, y: 0, w: 0, h: 0, visible: false }, () => this.pressTile(s));
    }
    // Story 10.10: Build (Close while the panel is open), the Shop chip above it, the quick tile's ↻ and the count badge.
    this.buildBtn = this.add.graphics().setDepth(1001).setVisible(false);
    this.buildIcon = this.add.graphics().setDepth(1002).setVisible(false);
    this.buildPlate = new PlateView(this, SLICE_PLATE, 1000.5);
    this.buildLabel = this.h1Text(BUILD_LABEL_PX, "600", H1.white, 1).setText("BUILD").setOrigin(0.5).setDepth(1002).setVisible(false);
    this.buttons.set({ id: "build", x: 0, y: 0, w: 0, h: 0, visible: false }, () => {
      this.model.buildPanelPressed = true; // the GameScene toggles the panel (review 1: not in 5.18's quiet window)
    });
    this.shopChip = this.add.image(0, 0, HUD_PLATES, DISC_SHOP).setDepth(1001).setVisible(false);
    this.buttons.set({ id: "shopchip", x: 0, y: 0, w: 0, h: 0, visible: false }, () => {
      if (this.model.buildPick === "") this.model.shopPressed = true; // review L3 (5.16): a building picked this frame wins
    });
    this.againMark = this.add.graphics().setDepth(1003).setVisible(false);
    this.againGlyph = this.add.text(0, 0, "↻", { ...this.outlinedStyle(AGAIN_GLYPH_PX), fontStyle: "bold" }).setOrigin(0.5).setDepth(1004).setVisible(false);
    this.barBadge = new PlateView(this, SLICE_BADGE, 1003);
    this.barCount = this.h1Text(BUILD_COUNT_TEXT_CSS_PX, "600", H1.white, 0).setOrigin(1, 0).setDepth(1004).setVisible(false);
    // Story 5.21: the action bar (Move · Upgrade · Repair · Sell · ✕; a touch on its buttons never starts a stick).
    // Story 9.7b (B1 Meaning edge): each button a neutral H1 plate (✕ without ticks), its meaning-tinted icon over an Oswald
    // label, the amount (amber) or note (grey) under it, and the meaning colour as a thin band at its foot.
    this.actBtns.length = 0;
    this.actTexts.length = 0;
    this.actPlates.length = 0;
    this.actIcons.length = 0;
    this.shownUpgradeSmart = false;
    this.actSubs.length = 0;
    this.actBands.length = 0;
    for (let i = 0; i < ACTION_IDS.length; i++) {
      const close = ACTION_IDS[i] === "close";
      this.actBtns.push(this.add.graphics().setDepth(1001).setVisible(false)); // kept for the hit / layout bookkeeping; never drawn (9.7b)
      this.actPlates.push(new PlateView(this, close ? SLICE_PLATE_PLAIN : SLICE_PLATE, 1000.5));
      this.actIcons.push(this.add.image(0, 0, HUD_PLATES, ACTION_ICON[i] as string).setDepth(1002).setVisible(false));
      this.actTexts.push(this.h1Text(ACTION_LABEL_H1_PX, "600", H1.white, 0.8).setOrigin(0.5).setDepth(1002).setVisible(false));
      this.actSubs.push(this.h1Text(ACTION_LABEL_H1_PX, "500", H1.label, 0).setOrigin(0.5).setDepth(1002).setVisible(false));
      this.actBands.push(this.add.image(0, 0, HUD_PLATES, FRAME_PX).setOrigin(0, 0).setTint(ACTION_MEANING[i] as number).setDepth(1002).setVisible(false));
      const id = ACTION_BUTTON_IDS[i] as string;
      this.buttons.set({ id, x: 0, y: 0, w: 0, h: 0, visible: false }, () => this.pressAction(i));
    }
    // B1: the info lines on one H1 plate (glass ~0.78: the selected building shows through), right-aligned above the bar.
    this.infoPlate = new PlateView(this, SLICE_PLATE, 1000.5).setAlpha(INFO_PLATE_ALPHA);
    this.repairInfo = this.h1Text(INFO_LINE1_PX, "600", H1.white, 0).setAlign("right").setOrigin(1, 1).setDepth(1002).setVisible(false);
    this.infoSub = this.h1Text(INFO_LINE2_PX, "500", H1.label, 0).setAlign("right").setOrigin(1, 1).setDepth(1002).setVisible(false);
    this.repairReason = this.h1Text(INFO_LINE2_PX, "600", REPAIR_REASON, 0).setAlign("right").setOrigin(1, 1).setDepth(1002).setVisible(false);
    this.pressRingG = this.add.graphics().setDepth(1003).setVisible(false);
    // Story 5.20: the undo chip ↶.
    // Story 9.7b (B1): the steel H1 disc with the amber take-back arrow baked in; the amber time ring round it.
    this.undoBg = this.add.image(0, 0, HUD_PLATES, DISC_UNDO).setDepth(1001).setVisible(false);
    this.undoRing = this.add.graphics().setDepth(1002).setVisible(false);
    this.undoGlyph = this.add.text(0, 0, "").setOrigin(0.5).setDepth(1003).setVisible(false); // the glyph is in the disc
    this.buttons.set({ id: "undo", x: 0, y: 0, w: 0, h: 0, visible: false }, () => {
      this.model.undoPressed = true;
    });
    this.layoutButtons();
    this.wavePlate = new PlateView(this, SLICE_PLATE, PLATE_DEPTH);
    this.waveText = this.h1Text(WAVE_TEXT_PX, "600", H1.white, 1.5).setOrigin(0, 0.5);
    this.waveTail = this.h1Text(WAVE_TEXT_PX, "500", H1.label, 1).setOrigin(0, 0.5);
    this.waveSep = this.add.image(0, 0, HUD_PLATES, FRAME_PX).setOrigin(0, 0.5).setTint(0xa7aeb6).setVisible(false);
    this.shownWavePlate = "";
    // Story 9.7c (M1 Plate banner): the centre message on one H1 plate — kicker (steel caps), title (Oswald 26 px), one
    // line of what it means, and an amber foot line for events.
    this.bannerPlate = new PlateView(this, SLICE_PLATE, PLATE_DEPTH);
    this.bannerKicker = this.h1Text(BANNER_KICKER_PX, "500", H1.label, 2).setOrigin(0.5, 0.5).setVisible(false);
    this.bannerText = this.h1Text(BANNER_TITLE_PX, "600", H1.white, 3).setOrigin(0.5, 0.5).setVisible(false);
    this.bannerSub = this.h1Text(BANNER_SUB_PX, "400", BANNER_SUB_COLOR, 0).setAlign("center").setOrigin(0.5, 0).setVisible(false);
    this.bannerFoot = this.add.image(0, 0, HUD_PLATES, FRAME_PX).setOrigin(0, 0).setVisible(false);
    this.shownBannerAlpha = -1;
    this.bossHud = new BossHud(this); // Story 6.5 (objects made once per create)
    this.card = new NewZombieCard(this, (px, weight, color, ls) => this.h1Text(px, weight, color, ls, this.tv !== null)); // Story 15.1
    this.cardTap.reset();
    this.arrows.length = 0;
    this.arrowDpr = dpr();
    for (let i = 0; i < MAX_RUSH_MARKERS; i++) {
      const a = ARROW_PX * this.arrowDpr;
      // Triangle pointing +x; rotated toward the target.
      // Display origin (0, 0): the points are relative to the position, so the arrow is centred on
      // it and rotates about it (the default origin is half the bounding box, which shifted it).
      this.arrows.push(this.add.triangle(0, 0, a, 0, -a * 0.6, -a * 0.7, -a * 0.6, a * 0.7, RUSH_COLOR).setDisplayOrigin(0, 0).setVisible(false));
    }
    this.countdowns.length = 0;
    for (let i = 0; i < MAX_DOWNED_MARKERS; i++) {
      this.countdowns.push(
        this.add
          .text(0, 0, "", this.outlinedStyle(COUNTDOWN_TEXT_PX))
          .setOrigin(0.5, 1)
          .setVisible(false),
      );
    }
    this.bodyRadiusM = clientBalance().player.radiusM;
    this.splitOverlay = this.tv ? new SplitOverlay(this, this.tv) : null; // Story 16.4
    this.markView = this.tv ? new EdgeMarkView(this, this.tv) : null; // Story 16.5
    this.tvHud = this.tv ? new TvHud(this) : null; // Story 16.6
    this.statusText = this.add.text(0, 0, "", this.outlinedStyle(STATUS_TEXT_PX)).setOrigin(0.5, 0).setVisible(false);
    // Story 9.7c (M1): toasts and the loot line on small H1 plates (Oswald 15 / 14 px).
    this.toastPlate = new PlateView(this, SLICE_PLATE_PLAIN, PLATE_DEPTH);
    this.toastText = this.h1Text(TOAST_H1_PX, "500", TOAST_COLOR, 0).setAlign("center").setOrigin(0.5, 0).setVisible(false); // 9.7d R3: a wrapped notice centred
    this.lootHead = this.h1Text(LOOT_H1_PX, "600", H1.white, 1.5).setOrigin(0, 0.5).setText("BAG FOUND").setVisible(false);
    this.lootDot = this.add.graphics().setVisible(false);
    this.names.length = 0;
    this.ghostLabels.length = 0;
    this.shownGhostLabels.fill("");
    this.mateArrows.length = 0;
    this.crosses.length = 0;
    this.heldCross.fill(false);
    for (let slot = 0; slot < MAX_PLAYERS; slot++) {
      this.names.push(this.add.text(0, 0, "", this.nameStyle()).setOrigin(0.5).setVisible(false));
      this.ghostLabels.push(this.add.text(0, 0, "", this.ghostLabelStyle(slot)).setOrigin(0.5, 1).setVisible(false)); // Story 5.24
      const a = MATE_ARROW_CSS_PX * this.arrowDpr;
      this.mateArrows.push(
        this.add
          .triangle(0, 0, a, 0, -a * 0.6, -a * 0.7, -a * 0.6, a * 0.7, SLOT_COLORS[slot] ?? SLOT_COLORS[0])
          .setStrokeStyle(MATE_ARROW_OUTLINE_PX * this.arrowDpr, MATE_ARROW_OUTLINE, 1)
          .setDisplayOrigin(0, 0)
          .setVisible(false),
      );
      this.crosses.push(this.drawCross(this.add.graphics().setVisible(false)));
    }
    this.hpPlate = new PlateView(this, SLICE_PLATE, PLATE_DEPTH);
    this.burnChip = new PlateView(this, SLICE_BURN, 0);
    this.acidChip = new PlateView(this, SLICE_ACID, 0);
    this.moneyPlate = new PlateView(this, SLICE_PLATE_PLAIN, PLATE_DEPTH);
    this.hpBar = this.add.graphics();
    this.perfOverlay = new PerfOverlay(this); // Story 1.11 (top-right, toggled by ?debug=1 / three-finger tap)
    // Story 12.3: the letterbox and fade above every HUD object; the debug overlay raised above them (AC 12's measure).
    this.cinemaBars = this.add.graphics().setDepth(CINEMA_BARS_DEPTH).setVisible(false);
    this.cinemaFade = this.add.rectangle(0, 0, 1, 1, 0x000000, 1).setOrigin(0, 0).setDepth(CINEMA_FADE_DEPTH).setVisible(false);
    this.perfOverlay.gameObject.setDepth(CINEMA_FADE_DEPTH + 1);
    this.cinemaKeep.length = 0;
    this.cinemaKeep.push(this.cinemaBars, this.cinemaFade, this.perfOverlay.gameObject, this.menuBtn); // review L1: ☰ stays (9.7a: its plate is the one Image)
    this.voteKeep.length = 0;
    this.voteKeep.push(...this.cinemaKeep, ...this.names); // Story 9.7g (G3): ☰ and the name tags stay during the vote
    this.cinemaHidden = false;
    this.cinemaMenuUp = false;
    this.shownBarPx = this.shownBarW = this.shownBarH = -1;
    this.hpLabel = this.h1Text(HP_LABEL_PX, "500", H1.label, 1).setOrigin(0, 0.5).setText("HP");
    this.hpText = this.h1Text(HP_NUM_PX, "600", H1.white, 0).setOrigin(0, 0.5);
    this.hpFullText = this.h1Text(HP_NUM_PX, "600", H1.white, 0).setVisible(false); // Q1
    this.gearBelow = false;
    reportHpGearBelow(false); // a restarted run starts with the gear beside (module state)
    document.documentElement.style.setProperty("--hud-gear-row", "0px");
    this.hpMaxText = this.h1Text(HP_LABEL_PX, "500", H1.label, 0).setOrigin(0, 0.5);
    this.hpChipText = this.h1Text(HP_LABEL_PX, "600", H1.burn, 1).setOrigin(0.5).setVisible(false);
    // Story 3.2: wallet and "+N" pops (Phaser reuses this scene: the old objects died at shutdown).
    this.moneyText = this.h1Text(MONEY_H1_PX, "600", H1.amber, 0).setOrigin(0, 0.5).setVisible(false);
    // Story 6.8 re-review 3 RR3-3: measure the widest wave line / HP text / money line with these very
    // styles (now, and again once Oswald has loaded: Story 9.7a), so the event arrow's keep-off rects match.
    reportHpPlateWidth(0); // review L2: a restarted run doesn't start with the last run's HP plate width (module state)
    this.measureHudText();
    this.waitForFont();
    this.moneyPops.length = 0;
    for (let i = 0; i < MONEY_POPS; i++) {
      const text = this.add.text(0, 0, "", this.moneyStyle(MONEY_POP_TEXT_PX)).setOrigin(0, 1).setVisible(false);
      this.moneyPops.push({ text, rise: 0, alpha: 0, active: false });
    }
    this.model.moneyGain = 0;
    // Story 4.11: fire pops and the burning edge glow (Phaser reuses this scene: rebuilt here).
    this.firePops.length = 0;
    this.firePool.clear();
    for (let i = 0; i < FIRE_POP_POOL; i++) this.firePops.push(this.add.text(0, 0, "", this.firePopStyle()).setOrigin(1, 1).setVisible(false));
    this.model.fireHitCount = 0;
    // Story 5.20: sold "+$N" pops (rebuilt with the scene).
    this.soldPops.length = 0;
    this.soldPool.clear();
    for (let i = 0; i < SOLD_POP_QUEUE; i++) this.soldPops.push(this.add.text(0, 0, "", this.soldPopStyle()).setOrigin(0.5, 1).setDepth(1003).setVisible(false));
    this.model.soldPopCount = 0;
    guardTextures("ensureAtlases", () => ensureAtlases(this));
    // Story 5.11: gear icons (Phaser reuses this scene: rebuilt here, shown on the next HP redraw).
    guardTextures("ensureGearIcons", () => ensureGearIcons(this));
    this.gearIcons.length = 0;
    for (let i = 0; i < 8; i++) this.gearIcons.push(this.add.image(0, 0, this.itemArt.gearTexture).setVisible(false));
    this.shownGearMask = -1;
    this.edgeGlow.length = 0;
    for (let i = 0; i < 4; i++) {
      this.edgeGlow.push(
        this.add
          .image(0, 0, ATLAS_FX, FX_EDGE)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setTint(EDGE_GLOW_COLOR)
          .setRotation([0, Math.PI, -Math.PI / 2, Math.PI / 2][i] as number)
          .setDepth(EDGE_GLOW_DEPTH)
          .setVisible(false),
      );
    }

    // Story 16.6: nothing of the phone's stands on the TV (its own parts, made above and hidden, show themselves)
    if (this.tv) for (const o of this.children.list) if (!(o instanceof Phaser.GameObjects.Graphics)) (o as Phaser.GameObjects.Image).setVisible(false);

    // Buttons first (readiness fix U1): a touch that starts on a HUD button never spawns a stick.
    // Story 5.15: while I hold a building, a left-half touch is the move stick as usual (I keep
    // walking); a right-half touch or a mouse press that misses the HUD buttons is claimed and does
    // nothing (no aim stick, no fire: the right half belongs to the build cluster; BX-5 drags with it).
    const down = (p: Phaser.Input.Pointer) => {
      unlockAudio(); // iOS: audio starts only after a user gesture
      // Story 12.3: the HUD is hidden under the extraction's cinematic (no hidden button answers); review L1: ☰ stays (menu, Leave).
      // Story 9.7g (G3): the same while the evac vote is up (its own buttons are DOM).
      if (this.model.cinemaOn || voteHidesHud(this.model)) {
        if (cinemaTapPasses(true, this.buttons.hit(p.x, p.y, this.scale.width))) this.buttons.pointerDown(p.id, p.x, p.y, this.scale.width);
        return;
      }
      // Story 15.1: a tap on the new zombie's card closes it; the touch itself goes on to the stick, the ghost or the fire
      const onCard = this.card?.has(p.x, p.y) === true;
      this.cardTap.down(p.id, p.x, p.y, this.time.now, { card: onCard, primary: p.button === LEFT_BUTTON, button: this.buttons.hit(p.x, p.y, this.scale.width), panelOpen: this.model.buildPanelOpen || this.shownBarMode === BAR_OPEN });
      this.pingHud.pointerDown(this.buttons.hit(p.x, p.y, this.scale.width)); // Story 8.7: a tap off the wheel closes it
      // Story 10.10 (AC 6): a touch outside the open Build panel closes it; off every button it is consumed
      // (no stick, no fire, no building selected), on another button (Ready, ping, ☰) that button still gets it.
      // Review 4, 5: a touch on the card itself keeps it open (consumed); a move-stick-half touch closes it and still walks.
      const open = this.shownBarMode === BAR_OPEN;
      const outside = panelTapOutside(open, this.buttons.hit(p.x, p.y, this.scale.width), open && onPanelCard(this.panel, p.x, p.y), p.wasTouch && p.x < this.scale.width / 2);
      if (outside !== PANEL_TAP_NONE) {
        if (outside !== PANEL_TAP_KEEP) this.model.buildPanelOpen = false;
        if (outside === PANEL_TAP_CONSUME || outside === PANEL_TAP_KEEP) {
          this.buttons.claim(p.id);
          this.router.pointerDown(p.id, p.x, p.y, p.wasTouch, p.button, true, this.scale.width);
          return;
        }
      }
      if (this.model.placementActive) {
        // Story 5.23 (AC 10, D13): a mouse while holding: right button puts away; a left press that
        // misses the HUD buttons places (on press, like the buttons); no mouse drag (the ghost follows the cursor).
        if (!p.wasTouch) {
          if (p.button === RIGHT_BUTTON) {
            this.model.cancelPressed = true;
            return;
          }
          if (this.buttons.pointerDown(p.id, p.x, p.y, this.scale.width).kind === "button") return;
          if (onChipRect(p.x, p.y, this.hand.chip, BUTTON_TOLERANCE_PX)) this.model.chipPressed = true;
          else if (p.button === LEFT_BUTTON && !onCard) this.model.confirmPressed = true; // Story 15.1: no building under the card
          return;
        }
        // Story 5.19 review M1: the chip is hit-tested first and is no HudButton (those press on
        // touch-down): a chip touch is claimed by the drag, a tap only if it lifts within dragStartPx.
        if (onChipRect(p.x, p.y, this.hand.chip, BUTTON_TOLERANCE_PX)) this.drag.down(p.id, p.x, p.y, true);
        else if (p.wasTouch && p.x < this.scale.width / 2) hudPointerDown(this.buttons, this.router, p, this.scale.width);
        else if (this.buttons.pointerDown(p.id, p.x, p.y, this.scale.width).kind !== "button") this.drag.down(p.id, p.x, p.y); // Story 5.19
        return;
      }
      // Story 5.21 (AC 7, D8): a touch on Ready over a building's tap area goes to the building (tap / long-press), not Ready.
      const m = this.model;
      if (readyYields(this.buttons.hit(p.x, p.y, this.scale.width), m.tapsEnabled, m.buildingAt?.(p.x, p.y) === true)) {
        this.buttons.claim(p.id);
        this.router.pointerDown(p.id, p.x, p.y, p.wasTouch, p.button, true, this.scale.width);
        this.taps.down(p.id, p.x, p.y, this.time.now, true);
        this.longPress.down(p.id, p.x, p.y, this.time.now, true);
        return;
      }
      hudPointerDown(this.buttons, this.router, p, this.scale.width);
      // Story 3.7: the tap detector only watches (the stick or the mouse fire already started as usual).
      const eligible = !this.buttons.owns(p.id);
      this.taps.down(p.id, p.x, p.y, this.time.now, eligible);
      this.longPress.down(p.id, p.x, p.y, this.time.now, eligible && m.tapsEnabled && longPressArmed(p.wasTouch, p.x, this.scale.width)); // Story 5.21 (review M1: not the move stick's half)
    };
    const move = (p: Phaser.Input.Pointer) => {
      if (p.id === this.drag.pointerId) this.dragMove(p.id, p.x, p.y); // Story 5.19
      this.cardTap.move(p.id, p.x, p.y, TAP_SLOP_CSS_PX * dpr());
      this.taps.move(p.id, p.x, p.y, TAP_SLOP_CSS_PX * dpr());
      this.longPress.move(p.id, p.x, p.y, TAP_SLOP_CSS_PX * dpr()); // Story 5.21
      hudPointerMove(this.buttons, this.router, p);
    };
    const up = (p: Phaser.Input.Pointer) => {
      unlockAudio(); // touchend is the activation event on iOS/Chrome; touchstart alone may not unlock
      if (p.id === this.drag.pointerId) {
        this.dragMove(p.id, p.x, p.y); // the last bit of movement before the lift
        if (this.drag.up(p.id)) this.model.chipPressed = true; // review M1: a chip tap = lifted within dragStartPx
        this.model.dragHeld = false;
      }
      const closed = this.cardTap.up(p.id, p.x, p.y, this.time.now, TAP_SLOP_CSS_PX * dpr());
      if (closed) this.model.cardTapped = true;
      if (this.taps.up(p.id, p.x, p.y, this.time.now, TAP_SLOP_CSS_PX * dpr()) && this.model.tapsEnabled && !closed) {
        const m = this.model;
        m.worldTap = true;
        m.worldTapX = this.taps.tapX;
        m.worldTapY = this.taps.tapY;
      }
      this.longPress.up(p.id); // Story 5.21
      hudPointerUp(this.buttons, this.router, p);
    };
    const reset = () => {
      hudPointerReset(this.buttons, this.router);
      this.taps.reset();
      this.cardTap.reset(); // Story 15.1
      this.longPress.reset(); // Story 5.21
      this.drag.reset();
      this.model.dragHeld = false;
    };
    // Story 5.23 (AC 10, D18): the wheel turns a held ghost (down clockwise, up counter-clockwise).
    const wheel = (p: Phaser.Input.Pointer, _over: unknown, _dx: number, dy: number) => {
      if (!this.model.placementActive) {
        this.wheelRotate.reset();
        return;
      }
      const mode = (p.event as WheelEvent | undefined)?.deltaMode ?? 0;
      const step = this.wheelRotate.wheel(dy, mode, this.time.now);
      if (step > 0) this.model.rotatePressed = true;
      else if (step < 0) this.model.rotateCcwPressed = true;
    };
    this.input.on(Phaser.Input.Events.POINTER_WHEEL, wheel);
    this.input.on(Phaser.Input.Events.POINTER_DOWN, down);
    this.input.on(Phaser.Input.Events.POINTER_MOVE, move);
    this.input.on(Phaser.Input.Events.POINTER_UP, up);
    this.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, up);
    this.game.events.on(Phaser.Core.Events.BLUR, reset);
    this.scale.on(Phaser.Scale.Events.RESIZE, this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.off(Phaser.Input.Events.POINTER_WHEEL, wheel);
      this.input.off(Phaser.Input.Events.POINTER_DOWN, down);
      this.input.off(Phaser.Input.Events.POINTER_MOVE, move);
      this.input.off(Phaser.Input.Events.POINTER_UP, up);
      this.input.off(Phaser.Input.Events.POINTER_UP_OUTSIDE, up);
      this.game.events.off(Phaser.Core.Events.BLUR, reset);
      this.scale.off(Phaser.Scale.Events.RESIZE, this.onResize, this);
      this.sticks.reset();
      this.buttons.reset();
    });
  }

  /** Story 5.19: the claimed pointer moved: past `dragStartPx` it is a drag; the movement goes to the GameScene (canvas px). */
  private dragMove(id: number, x: number, y: number): void {
    const m = this.model;
    this.drag.move(id, x, y, m.dragStartPx * dpr());
    m.dragHeld = this.drag.dragging; // re-review: only a real drag (crossed dragStartPx) holds off the view unpin
    if (!this.drag.take(this.dragOut)) return;
    m.dragDxPx += this.dragOut.dx;
    m.dragDyPx += this.dragOut.dy;
    m.dragged = true;
    if (this.dragOut.began) m.dragBegan = true; // review M2: a new gesture
  }

  /** Story 9.7a (H1): an Oswald text (`weight` 500 / 600), registered for resize and the font-load redraw. */
  private h1Text(px: number, weight: string, color: string, ls: number, tv = false): Phaser.GameObjects.Text {
    const k = tv ? this.tvCardK() : dpr();
    const t = this.add.text(0, 0, "", { fontFamily: H1_FONT, fontSize: `${Math.round(px * k)}px`, fontStyle: weight, color, letterSpacing: ls * k });
    this.h1Texts.push({ t, px, ls, tv });
    return t;
  }

  /** Story 16.6: canvas px per CSS px of the new zombie's card on a TV. */
  private readonly tvCardK = (): number => TV_CARD_SCALE * tvUnit(this.scale.width, this.scale.height);

  /**
   * Story 6.8 RR3-3 / 9.7a: measures the widest wave plate, HP row content and money text with the HUD's own texts and
   * reports them (the keep-off reserves), then forces the top band's redraw. Called at create and once Oswald loaded.
   */
  private measureHudText(): void {
    const k = dpr();
    const wave = this.wavePlateW(WIDEST_WAVE_LINE);
    this.hpText.setText("9999");
    this.hpMaxText.setText(" / 9999");
    this.hpChipText.setText("BURNING");
    const hp = this.hpLabel.width + 6 * k + this.hpText.width + this.hpMaxText.width + 8 * k + this.hpChipText.width + 12 * k;
    this.chipWidestCss = this.hpChipText.width / k + 12; // Q1: "BURNING" is the wider chip
    const q1Wave = this.wavePlateW(Q1_WAVE_LINE);
    const money = this.moneyText.setText(WIDEST_MONEY_TEXT).width;
    this.waveText.setText("");
    this.waveTail.setText("");
    this.hpText.setText("");
    this.hpMaxText.setText("");
    this.hpChipText.setText("");
    this.moneyText.setText("");
    reportHudTextWidths(wave / k, hp / k, money / k, q1Wave / k);
    this.shownHp = -1;
    this.shownMoney = -1;
    this.shownWave = -1;
    this.card?.relayout();
  }

  /**
   * AC 5: the HUD texts wait for Oswald — kick its load; when it is in, every H1 text is redrawn in it and the reserves
   * re-measured (the first measure may be the fallback face). A restarted scene's older promise does nothing.
   */
  private waitForFont(): void {
    const fonts = typeof document !== "undefined" ? document.fonts : undefined;
    if (!fonts) return;
    const gen = ++this.createGen;
    void Promise.all([fonts.load(`600 16px Oswald`), fonts.load(`500 16px Oswald`)])
      .catch(() => undefined)
      .then(() => {
        if (gen !== this.createGen || !this.sys.isActive()) return;
        for (const { t } of this.h1Texts) t.updateText();
        this.measureHudText();
        this.onResize();
      });
  }

  /** The wave plate's width (canvas px, unscaled) for `line`, with its head / tail set on the wave texts. */
  private wavePlateW(line: string): number {
    const [head, tail] = splitWaveLine(line);
    const k = dpr();
    const hw = this.waveText.setText(head).width;
    const tw = tail === "" ? 0 : this.waveTail.setText(tail).width;
    if (tail === "") this.waveTail.setText("");
    return 2 * WAVE_PLATE_PAD_X * k + hw + (tail === "" ? 0 : WAVE_SEP_W * k + tw);
  }

  /** White text with a dark outline, readable over the street at any zoom (Story 2.8). */
  private outlinedStyle(cssPx: number): Phaser.Types.GameObjects.Text.TextStyle {
    const k = dpr();
    return {
      fontFamily: "system-ui, sans-serif",
      fontSize: `${Math.round(cssPx * k)}px`,
      color: "#ffffff",
      fontStyle: "bold",
      stroke: TEXT_STROKE,
      strokeThickness: Math.round(TEXT_STROKE_PX * k),
    };
  }

  /** Story 3.2: bold gold text with a dark stroke (wallet line and "+N"). */
  private moneyStyle(cssPx: number): Phaser.Types.GameObjects.Text.TextStyle {
    const k = dpr();
    return {
      fontFamily: "system-ui, sans-serif",
      fontSize: `${Math.round(cssPx * k)}px`,
      color: MONEY_COLOR,
      fontStyle: "bold",
      stroke: TEXT_STROKE,
      strokeThickness: Math.round(TEXT_STROKE_PX * k * 0.75),
    };
  }

  /** Story 4.11: the small orange "-N" (bold, dark stroke). */
  private firePopStyle(): Phaser.Types.GameObjects.Text.TextStyle {
    const k = dpr();
    return {
      fontFamily: "system-ui, sans-serif",
      fontSize: `${Math.round(FIRE_POP_TEXT_PX * k)}px`,
      color: FIRE_POP_COLOR,
      fontStyle: "bold",
      stroke: TEXT_STROKE,
      strokeThickness: Math.round(TEXT_STROKE_PX * k * 0.75),
    };
  }

  /**
   * Story 4.11: my burning cues on the HUD — a "-N" per fire hit the GameScene queued (server events
   * only), rising and fading beside my survivor, and the pulsing orange screen-edge glow.
   */
  private drawBurn(): void {
    const m = this.model;
    const now = this.time.now;
    for (let i = 0; i < m.fireHitCount; i++) {
      const slot = this.firePool.spawn(now, m.fireHitAmounts[i] as number);
      // Story 5.4: a teammate's flame shows its "-N" in their ring colour (who hurt you).
      const src = m.fireHitSource[i] as number;
      (this.firePops[slot] as Phaser.GameObjects.Text).setText(fireDamageLabel(m.fireHitAmounts[i] as number)).setColor(src >= 0 ? (SLOT_COLOR_CSS[src] ?? FIRE_POP_COLOR) : FIRE_POP_COLOR);
    }
    m.fireHitCount = 0;
    const k = dpr();
    const sx = (m.localX - FIRE_POP_LEFT_M - m.camX) * m.camZoom;
    const sy = (m.localY - FIRE_POP_LIFT_M - m.camY) * m.camZoom;
    for (let i = 0; i < this.firePops.length; i++) {
      const t = this.firePops[i] as Phaser.GameObjects.Text;
      if (!this.firePool.alive(i, now)) {
        if (t.visible) t.setVisible(false);
        continue;
      }
      const p = this.firePool.progress(i, now);
      t.setPosition(sx, sy - p * FIRE_POP_RISE_PX * k).setAlpha(1 - p * p).setVisible(true);
    }
    const acid = m.acidGlow > m.burnGlow; // Story 5.6: green for acid, orange for fire
    const hurt = acid ? m.acidGlow : m.burnGlow;
    const gas = m.gasGlow > hurt; // Story 5.8: a light yellow-green while the gas slows me (hurt cues win)
    const a = gas ? m.gasGlow : hurt;
    // review fix L2: indexed access (no array destructuring / iterator per frame)
    const glow = this.edgeGlow;
    const top = glow[0] as Phaser.GameObjects.Image;
    const bottom = glow[1] as Phaser.GameObjects.Image;
    const left = glow[2] as Phaser.GameObjects.Image;
    const right = glow[3] as Phaser.GameObjects.Image;
    if (a <= 0) {
      if (top.visible) for (let i = 0; i < glow.length; i++) (glow[i] as Phaser.GameObjects.Image).setVisible(false);
      return;
    }
    const w = this.scale.width;
    const h = this.scale.height;
    const band = Math.min(w, h) * EDGE_GLOW_BAND;
    top.setPosition(w / 2, band / 2).setDisplaySize(w, band);
    bottom.setPosition(w / 2, h - band / 2).setDisplaySize(w, band);
    left.setPosition(band / 2, h / 2).setDisplaySize(h, band);
    right.setPosition(w - band / 2, h / 2).setDisplaySize(h, band);
    const tint = gas ? GAS_GLOW_COLOR : acid ? ACID_GLOW_COLOR : EDGE_GLOW_COLOR;
    for (let i = 0; i < glow.length; i++) (glow[i] as Phaser.GameObjects.Image).setAlpha(a).setTint(tint).setVisible(true);
  }

  /** Story 2.9: bold white name tag with a dark stroke. */
  /** Story 5.24: a teammate ghost label (bold, slot colour, dark stroke). */
  private ghostLabelStyle(slot: number): Phaser.Types.GameObjects.Text.TextStyle {
    const k = this.ghostLabelK();
    return {
      fontFamily: this.tv ? H1_FONT : "system-ui, sans-serif",
      fontSize: `${Math.round(GHOST_LABEL_PX * k)}px`,
      color: SLOT_COLOR_CSS[slot] ?? SLOT_COLOR_CSS[0],
      fontStyle: this.tv ? "600" : "bold",
      stroke: NAME_STROKE,
      strokeThickness: Math.round(GHOST_LABEL_STROKE_PX * k),
    };
  }

  /** Story 16.6: on a TV the label has the display's smallest text. */
  private ghostLabelK(): number {
    return this.tv ? (TV.MIN_PX * tvUnit(this.scale.width, this.scale.height)) / GHOST_LABEL_PX : dpr();
  }

  /**
   * Story 5.24 (AC 5): each live teammate ghost's label above its outline (the Game scene's
   * `TeammateGhostView` fills the model; world → screen like the name tags). Under the hand cluster.
   */
  private drawGhostLabels(): void {
    const m = this.model;
    for (let slot = 0; slot < MAX_PLAYERS; slot++) {
      const t = this.ghostLabels[slot];
      if (!t) continue;
      if (m.ghostLabelShown[slot] !== 1) {
        if (t.visible) t.setVisible(false);
        continue;
      }
      const text = m.ghostLabelText[slot] ?? "";
      if (text !== this.shownGhostLabels[slot]) {
        this.shownGhostLabels[slot] = text;
        t.setText(text);
      }
      const seen = this.toScreen(m.ghostLabelAt[slot * 2] as number, m.ghostLabelAt[slot * 2 + 1] as number);
      if (this.tvHud && seen) {
        // Story 16.6: off the TV's plates
        this.placeOut.y -= t.height / 2;
        this.tvHud.layout.clear(this.placeOut, t.width / 2, t.height / 2);
        this.placeOut.y += t.height / 2;
      }
      t.setPosition(this.placeOut.x, this.placeOut.y).setVisible(seen);
    }
  }

  /** World → canvas px into `placeOut`, in the view that shows it on a split TV (Story 16.4); false: no view does. */
  private toScreen(x: number, y: number): boolean {
    const m = this.model;
    if (m.split?.on === true) return m.split.project(x, y, this.placeOut);
    this.placeOut.x = (x - m.camX) * m.camZoom;
    this.placeOut.y = (y - m.camY) * m.camZoom;
    return true;
  }
  private readonly placeOut = { x: 0, y: 0 };

  /**
   * Story 16.6: a downed survivor's name, clear of the heart badge and the revive ring: over the badge's row, or under the ring
   * where there is no room above (the map's top edge). `by` = the body's middle on the screen; returns the name's middle.
   */
  private downedNameY(by: number, ppm: number, nameH: number, above: boolean): number {
    const gap = NAME_GAP_PX * dpr() + nameH / 2;
    return above ? by - (this.bodyRadiusM + DOWNED_ROW_TOP_M) * ppm - gap : by + (this.bodyRadiusM + REVIVE_RING_OUT_M) * ppm + gap;
  }
  private bodyRadiusM = 0;

  private tv: Balance["controls"]["tv"] | null = null;
  private splitOverlay: SplitOverlay | null = null;
  /** Story 16.5: what the TV points at, at the edge of each view; `bossTv`: the boss's panels among them. */
  private markView: EdgeMarkView | null = null;
  private readonly placer = new EdgePlacer();
  /** Story 16.6: the TV's own display, in place of all of the phone's. */
  private tvHud: TvHud | null = null;

  /** Story 16.6: one frame of the TV: its plates first (they say where the survivors' names and the marks have no room). */
  private updateTv(tv: Balance["controls"]["tv"], hud: TvHud): void {
    const m = this.model;
    const now = this.time.now;
    hud.card = this.card?.rect ?? null;
    hud.draw(m, now, this.bodyRadiusM, this.bossHud);
    this.card?.draw(m, TV_CARD_SCALE * hud.u, this.scale.width, this.insets, hud.layout.signY, hud.cardSee);
    this.placer.begin((tv.markGapPct * this.scale.height) / 100);
    hud.block(this.placer);
    this.splitOverlay?.draw(m.split, now, this.placer);
    this.drawRushArrows();
    const rects = hud.layout.rects;
    this.bossHud?.drawTv(m, hud.u, now, rects[BLOCK.ARRIVAL] as HudRect, rects[BLOCK.ATTACK] as HudRect, hud.arrivalSee, hud.attackSee, this.placer, tv.lineFullM);
    if (m.marks && m.split) this.markView?.draw(m.split, m.marks, this.placer); // Story 16.5
    else this.markView?.hide();
    this.drawGhostLabels();
    this.drawCinema();
    this.perfOverlay?.update();
  }

  private nameStyle(): Phaser.Types.GameObjects.Text.TextStyle {
    const k = dpr();
    return {
      fontFamily: "system-ui, sans-serif",
      fontSize: `${Math.round(NAME_TEXT_PX * k)}px`,
      color: "#ffffff",
      fontStyle: "bold",
      stroke: NAME_STROKE,
      strokeThickness: Math.round(NAME_STROKE_PX * k),
    };
  }

  /** The downed "+" icon around the Graphics' own origin, at the arrows' build scale (moved, never redrawn per frame). */
  private drawCross(g: Phaser.GameObjects.Graphics): Phaser.GameObjects.Graphics {
    const k = this.arrowDpr;
    const arm = CROSS_PX * k;
    const t = CROSS_THICK_PX * k;
    g.clear();
    g.fillStyle(CROSS_COLOR, 1).fillRect(-arm, -t / 2, arm * 2, t).fillRect(-t / 2, -arm, t, arm * 2);
    return g;
  }

  /** Story 15.7: the held sign, as large as the "+": two arms closing round somebody. */
  private drawHands(g: Phaser.GameObjects.Graphics): void {
    const k = this.arrowDpr;
    const r = CROSS_PX * k;
    g.clear();
    g.fillStyle(CROSS_COLOR, 1).fillCircle(0, 0, r * 0.36);
    g.lineStyle(CROSS_THICK_PX * 0.8 * k, CROSS_COLOR, 1);
    for (const side of [0, Math.PI]) g.beginPath().arc(0, 0, r * 0.84, side - 1.15, side + 1.15).strokePath();
  }

  /** Story 5.12 / 10.10 (AC 8): swap + consumable — above the Build cluster while it is up, else bottom right. */
  private rightRow(k: number): ReturnType<typeof layoutRightButtons> {
    const safe = this.insets;
    const w = this.scale.width;
    const h = this.scale.height;
    if (!this.consAboveBar) return layoutRightButtons(w, h, safe.right, safe.bottom, k, false, 0, 0, this.rightBtns);
    const c = layoutBuildCluster(w, h, safe.right, safe.bottom, k, this.cluster);
    return layoutRowAboveCluster(w, h, safe.right, safe.bottom, k, c.top, c.right, this.rightBtns, safe.top); // re-review 2: under a top inset too
  }

  /** Places HUD buttons inside the safe area (canvas px) and registers their hit rects. */
  private layoutButtons(): void {
    const k = dpr();
    const l = this.rightRow(k);
    const size = l.size;
    const x = l.swapX;
    const y = l.swapY;
    const rect = this.buttons.get("swap");
    if (rect) Object.assign(rect, { x, y, w: size, h: size });
    const disc = size * (1 + (2 * FIXED_FRAME_PAD) / RIGHT_BUTTON_CSS_PX); // the baked disc + its shadow pad
    this.swapBtn.setPosition(x + size / 2, y + size / 2).setDisplaySize(disc, disc);
    this.padSwap.setFontSize(Math.round(PAD_PROMPT_CSS_PX * k)).setPosition(x + size / 2, y - PAD_PROMPT_GAP_CSS_PX * k); // Story 17.1
    this.layoutConsumableButton();
    this.layoutMenuButton();
    this.pingHud.layout(this.scale.width, this.insets, k, this.scale.height); // Story 8.7 (10.5: the height fits the column)
    this.layoutBuildBar(); // Story 5.16: before Ready (Ready keeps clear of the grid)
    this.layoutReadyButton();
    this.layoutPlacementButtons();
    this.layoutActionBar();
    this.layoutUndo(); // Story 5.20: after the build bar and the hand cluster (it sits by both)
  }

  /** Story 5.20 (D4) / 10.10 (re-review 1): ↶ on its one spot (`layoutUndoChip`), hands empty or full. */
  private layoutUndo(): void {
    const k = dpr();
    const l = layoutUndoChip(this.scale.width, this.scale.height, this.insets.right, this.insets.bottom, k, this.undoRect);
    const rect = this.buttons.get("undo");
    if (rect) Object.assign(rect, { x: l.x, y: l.y, w: l.size, h: l.size });
    const d = l.size * (1 + (2 * FIXED_FRAME_PAD) / UNDO_CHIP_CSS_PX);
    this.undoBg.setPosition(l.x + l.size / 2, l.y + l.size / 2).setDisplaySize(d, d);
    this.undoRing.setPosition(l.x + l.size / 2, l.y + l.size / 2);
    this.shownUndoHolding = this.model.undoHolding;
    this.shownUndoStep = -1; // redraw the ring at the new size
  }

  /** Story 5.20: shows ↶ with its draining ring (redrawn only when the drawn share changes). */
  private drawUndo(): void {
    const m = this.model;
    const shown = m.undoVisible && this.barMode() !== BAR_OPEN; // Story 10.10: under the open Build panel
    if (shown !== this.shownUndoVisible) {
      this.shownUndoVisible = shown;
      this.buttons.setVisible("undo", shown);
      this.undoBg.setVisible(shown);
      this.undoRing.setVisible(shown);
      this.undoGlyph.setVisible(shown);
    }
    if (!shown) return;
    if (m.undoHolding !== this.shownUndoHolding) this.layoutUndo();
    if (m.undoArmed !== this.shownUndoArmed) {
      this.shownUndoArmed = m.undoArmed;
      const a = m.undoArmed ? UNDO_ARMED_ALPHA : 1;
      this.undoGlyph.setAlpha(a);
      this.undoBg.setAlpha(a);
    }
    const step = Math.ceil(Math.max(0, Math.min(1, m.undoProgress)) * UNDO_RING_STEPS);
    if (step === this.shownUndoStep) return;
    this.shownUndoStep = step;
    const k = dpr();
    // Story 9.7b (B1): the ring sits just outside the disc's rim (the page: r + 1.5 px, 3 px), amber on a dark track.
    const r = this.undoRect.size / 2 + UNDO_RING_OUT_CSS_PX * k;
    const g = this.undoRing;
    g.clear();
    g.lineStyle(UNDO_RING_H1_CSS_PX * k, UNDO_RING_TRACK, 0.9).strokeCircle(0, 0, r);
    if (step > 0) {
      const top = -Math.PI / 2;
      g.lineStyle(UNDO_RING_H1_CSS_PX * k, H1_AMBER_HEX, 1).beginPath().arc(0, 0, r, top, top + (step / UNDO_RING_STEPS) * Math.PI * 2, false).strokePath();
    }
  }

  /** Story 5.20: the sold "+$N" text (bold gold, dark stroke). */
  private soldPopStyle(): Phaser.Types.GameObjects.Text.TextStyle {
    const k = dpr();
    return {
      fontFamily: "system-ui, sans-serif",
      fontSize: `${Math.round(SOLD_POP_TEXT_PX * k)}px`,
      color: SOLD_POP_COLOR,
      fontStyle: "bold",
      stroke: TEXT_STROKE,
      strokeThickness: Math.round(TEXT_STROKE_PX * k * 0.75),
    };
  }

  /** Story 5.20 (ux-spec §10): "+$N" rises 0.6 m in 600 ms at each sold building (world → screen each frame). */
  private drawSoldPops(): void {
    const m = this.model;
    const now = this.time.now;
    for (let i = 0; i < m.soldPopCount; i++) {
      const amount = m.soldPopAmount[i] as number;
      const slot = this.soldPool.spawn(now, amount);
      this.soldX[slot] = m.soldPopX[i] as number;
      this.soldY[slot] = m.soldPopY[i] as number;
      (this.soldPops[slot] as Phaser.GameObjects.Text).setText(`+$${amount}`); // once per sell, not per frame
    }
    m.soldPopCount = 0;
    for (let i = 0; i < this.soldPops.length; i++) {
      const t = this.soldPops[i] as Phaser.GameObjects.Text;
      if (!this.soldPool.alive(i, now)) {
        if (t.visible) t.setVisible(false);
        continue;
      }
      const p = this.soldPool.progress(i, now);
      const seen = this.toScreen(this.soldX[i] as number, (this.soldY[i] as number) - p * SOLD_POP_RISE_M);
      t.setPosition(this.placeOut.x, this.placeOut.y).setAlpha(1 - p * p).setVisible(seen);
    }
  }

  /**
   * Story 5.12 (D5): the consumable button 16 px left of swap at the same height; while the build bar
   * is up (5.16: the swap is hidden under it) above the grid's left edge, so the medkit stays usable.
   */
  private layoutConsumableButton(): void {
    const k = dpr();
    const l = this.rightRow(k);
    const size = l.size;
    const x = l.consX;
    const y = l.consY;
    const rect = this.buttons.get("consumable");
    if (rect) Object.assign(rect, { x, y, w: size, h: size });
    const disc = size * (1 + (2 * FIXED_FRAME_PAD) / RIGHT_BUTTON_CSS_PX);
    this.consBtn.setPosition(x + size / 2, y + size / 2).setDisplaySize(disc, disc);
    this.padCons.setFontSize(Math.round(PAD_PROMPT_CSS_PX * k)).setPosition(x + size / 2, y - PAD_PROMPT_GAP_CSS_PX * k); // Story 17.1
    this.consIconBox = (this.itemArt.photo ? HUD_CONS_PHOTO_CSS_PX : CONSUMABLE_ICON_CSS_PX) * k;
    fitIcon(this.consIcon, this.consIconBox).setPosition(x + size / 2, y + size / 2);
    this.shownConsCount = -1; // the count badge is re-placed on the next draw
  }

  /** Story 5.12 (AC 1, 7): the button's visibility, icon, count and greyed / pending look (touched on change only). */
  private drawConsumable(): void {
    const m = this.model;
    if (m.buildBar !== this.consAboveBar) {
      this.consAboveBar = m.buildBar;
      this.layoutButtons(); // swap and the consumable move above / below the build bar together
    }
    const frame = m.consumableItem !== null ? this.itemArt.consFrames[m.consumableItem] : undefined;
    const show = m.consumableVisible && frame !== undefined && !m.voting && !m.watching && this.barMode() !== BAR_OPEN; // Story 10.10: under the open Build panel // Story 6.11: hidden in the vote; 8.2: and while waiting (8.7 B5 amended: it stays while the ping wheel is open)
    const look = !show ? 0 : m.consumablePending ? 2 : m.consumableUsable ? 1 : 3;
    const f = show ? (frame as string) : "";
    const count = show ? m.consumableCount : -1;
    if (f === this.shownConsFrame && count === this.shownConsCount && look === this.shownConsLook) return;
    this.shownConsFrame = f;
    this.shownConsCount = count;
    this.shownConsLook = look;
    this.buttons.setVisible("consumable", show);
    this.consBtn.setVisible(show);
    this.consIcon.setVisible(show);
    this.consCount.setVisible(show);
    this.consBadge.setVisible(show);
    if (!show) return;
    fitIcon(this.consIcon.setFrame(frame as string), this.consIconBox);
    // Story 9.7a (H1): the count on a dark pill at the disc's lower right (the page's badge).
    const k = dpr();
    const r = this.consBtn.displayWidth / (2 * (1 + (2 * FIXED_FRAME_PAD) / RIGHT_BUTTON_CSS_PX));
    const bw = Math.max(22 * k, this.consCount.setText(`${m.consumableCount}`).width + 12 * k);
    const bx = this.consBtn.x + r * 0.69;
    const by = this.consBtn.y + r * 0.62;
    this.consBadge.place(bx - bw / 2, by - 10 * k, bw, 20 * k, k);
    this.consCount.setPosition(bx, by);
    // usable: full; pending: dimmed (AC 7); not usable now (full HP, a throwable in a build phase): greyed.
    const a = look === 1 ? 1 : look === 2 ? CONS_PENDING_ALPHA : CONS_GREY_ALPHA;
    this.consIcon.setAlpha(a);
    this.consCount.setAlpha(a);
    this.consBadge.setAlpha(a);
    this.consBtn.setAlpha(look === 1 ? 1 : 0.6);
    if (look === 3) this.consIcon.setTint(0x9a9a9a);
    else this.consIcon.clearTint();
  }

  /** Story 5.21: a tap on action button `i` (`ACTION_IDS` order) → the model's press flag. */
  private pressAction(i: number): void {
    const m = this.model;
    const id = ACTION_IDS[i];
    if (id === "move") m.movePressed = true;
    else if (id === "upgrade") m.upgradePressed = true;
    else if (id === "repair") m.repairPressed = true;
    else if (id === "sell") m.sellPressed = true;
    else m.repairClosePressed = true;
  }

  /**
   * Story 5.21 (AC 1, 5): the action bar's row (`layoutActionBar`: right-aligned at 16, centre bottom
   * 112, absent buttons closed up to the right) and the info / reason lines right-aligned above it.
   */
  private layoutActionBar(): void {
    const k = dpr();
    const m = this.model;
    const on = this.actOn;
    on[0] = m.moveShown;
    on[1] = m.upgradeShown;
    on[3] = m.sellShown;
    const l = layoutActionBar(this.scale.width, this.scale.height, this.insets.right, this.insets.bottom, k, on, this.actLayout);
    const open = this.shownRepairOpen === true;
    for (let i = 0; i < ACTION_IDS.length; i++) {
      const r = l.rects[i] as ActionRect;
      const id = ACTION_BUTTON_IDS[i] as string;
      const rect = this.buttons.get(id);
      if (rect) Object.assign(rect, { x: r.x, y: r.y, w: r.w, h: r.h });
      const shown = open && r.visible;
      this.buttons.setVisible(id, shown);
      (this.actBtns[i] as Phaser.GameObjects.Graphics).setPosition(r.x, r.y).setVisible(false);
      // Story 9.7b (B1): the plate, the icon at the top, the band at the foot (the labels are placed with their text).
      const f = r.h / (ACTION_BAR.hCss * k);
      const close = ACTION_IDS[i] === "close";
      (this.actPlates[i] as PlateView).place(r.x, r.y, r.w, r.h, k).setVisible(shown);
      const icon = (close ? ICON_BOX_CSS_PX : ACTION_FACE.iconBox) * k * f;
      (this.actIcons[i] as Phaser.GameObjects.Image).setPosition(r.x + r.w / 2, r.y + (close ? r.h / 2 : ACTION_FACE.iconY * k * f)).setDisplaySize(icon, icon).setVisible(shown);
      (this.actBands[i] as Phaser.GameObjects.Image).setPosition(r.x + 10 * k, r.y + r.h - ACTION_FACE.bandUp * k * f).setDisplaySize(Math.max(0, r.w - 20 * k), ACTION_FACE.bandH * k).setVisible(shown && !close);
      (this.actTexts[i] as Phaser.GameObjects.Text).setVisible(shown && !close);
      (this.actSubs[i] as Phaser.GameObjects.Text).setVisible(shown && !close);
      this.shownActSrc[i] = ""; // re-place the labels at the new size
      this.shownActLabel[i] = ""; // review M1: an unchanged label is placed again too (its text and amount follow their plate)
    }
    // The info lines wrap clear of the survivor at the screen centre, inside their plate (Story 9.7b: 11 px pads).
    const wrap = Math.max(0, l.infoMaxW - 2 * INFO_PAD_X * k);
    this.repairInfo.setWordWrapWidth(wrap, true);
    this.infoSub.setWordWrapWidth(wrap, true);
    this.repairReason.setWordWrapWidth(wrap, true);
    this.placeReasonLine();
    this.shownActLook.fill(-1); // redraw at the new size
  }

  /**
   * Story 9.7b (B1): the info plate and its lines, bottom up — the info's second line (grey), its first line (white), the
   * red reason line on top — right-aligned 11 px inside the plate, whose right / bottom edges are the layout's info anchor.
   */
  private placeReasonLine(): void {
    const k = dpr();
    const l = this.actLayout;
    const right = l.infoRight - INFO_PAD_X * k;
    let y = l.infoBottom - INFO_PAD_Y * k;
    let w = 0;
    for (const t of [this.infoSub, this.repairInfo, this.repairReason]) {
      if (t.text === "") continue;
      t.setPosition(right, y);
      y -= t.height;
      w = Math.max(w, t.width);
    }
    const open = this.shownRepairOpen === true;
    const top = y - INFO_PAD_Y * k;
    this.infoPlate.setVisible(open && w > 0);
    if (w > 0) this.infoPlate.place(l.infoRight - w - 2 * INFO_PAD_X * k, top, w + 2 * INFO_PAD_X * k, l.infoBottom - top, k);
  }

  /** Story 5.21: shows, hides and updates the action bar (only when what it shows changes). */
  private drawActionBar(): void {
    const m = this.model;
    const open = m.repairOpen;
    if (open !== this.shownRepairOpen) {
      this.shownRepairOpen = open;
      this.repairInfo.setVisible(open);
      this.infoSub.setVisible(open);
      this.repairReason.setVisible(open);
      this.shownActKey = -1; // lay out (and show / hide every button) below
      if (!open) {
        this.infoPlate.setVisible(false);
        for (let i = 0; i < ACTION_IDS.length; i++) {
          this.buttons.setVisible(ACTION_BUTTON_IDS[i] as string, false);
          (this.actBtns[i] as Phaser.GameObjects.Graphics).setVisible(false);
          (this.actTexts[i] as Phaser.GameObjects.Text).setVisible(false);
          (this.actPlates[i] as PlateView).setVisible(false);
          (this.actIcons[i] as Phaser.GameObjects.Image).setVisible(false);
          (this.actSubs[i] as Phaser.GameObjects.Text).setVisible(false);
          (this.actBands[i] as Phaser.GameObjects.Image).setVisible(false);
        }
      }
    }
    if (!open) return;
    const key = (m.moveShown ? 1 : 0) | (m.upgradeShown ? 2 : 0) | (m.sellShown ? 8 : 0);
    if (key !== this.shownActKey) {
      this.shownActKey = key;
      this.layoutActionBar();
    }
    if (m.upgradeSmart !== this.shownUpgradeSmart) { // Story 14.6: a turret's upgrade shows the dish it gets
      this.shownUpgradeSmart = m.upgradeSmart;
      (this.actIcons[1] as Phaser.GameObjects.Image).setFrame(m.upgradeSmart ? ICON_UPGRADE_SMART : ICON_UPGRADE);
    }
    if (m.repairInfo !== this.shownRepairInfo) {
      this.shownRepairInfo = m.repairInfo;
      // Story 9.7b (B1): the first line white, the rest (the upgrade's "→ …" line) grey (split on change only)
      const nl = m.repairInfo.indexOf("\n");
      this.repairInfo.setText(nl < 0 ? m.repairInfo : m.repairInfo.slice(0, nl));
      this.infoSub.setText(nl < 0 ? "" : m.repairInfo.slice(nl + 1));
      this.placeReasonLine();
    }
    if (m.barReason !== this.shownRepairReason) {
      this.shownRepairReason = m.barReason;
      this.repairReason.setText(m.barReason);
      this.placeReasonLine();
    }
    const k = dpr();
    for (let i = 0; i < ACTION_IDS.length; i++) {
      const r = this.actLayout.rects[i] as ActionRect;
      if (!r.visible) continue;
      const id = ACTION_IDS[i];
      // Review L2: the two-line label is rebuilt only when its source text changes (no string per frame).
      const src = id === "move" ? m.moveLabel : id === "upgrade" ? m.upgradeLabel : id === "repair" ? m.repairLabel : id === "sell" ? m.sellLabel : "✕";
      const text = this.actTexts[i] as Phaser.GameObjects.Text;
      if (src !== this.shownActSrc[i] || (id === "repair" && m.repairFull !== this.shownActFull)) {
        this.shownActSrc[i] = src;
        if (id === "repair") this.shownActFull = m.repairFull;
        // Story 9.7b (B1): the label upper case, its amount (amber) or "full HP" (grey) on a line of its own
        const label = id === "repair" && m.repairFull ? "Repair\nfull HP" : id === "close" ? "" : actionLabel(src);
        if (label !== this.shownActLabel[i]) {
          this.shownActLabel[i] = label;
          const nl = label.indexOf("\n");
          const head = nl < 0 ? label : label.slice(0, nl);
          const tail = nl < 0 ? "" : label.slice(nl + 1);
          const f = r.h / (ACTION_BAR.hCss * k);
          text.setText(head.toUpperCase()).setScale(1);
          // review L1: never under the 14 px base (≥ 14 px text). The widest labels, "UPGRADE…" (69 px) and "TAKE BACK"
          // (68.5 px) in Oswald 14 px 600, fit the 78 px plate; a wider one would run past it (re-review L1-a: was "Upgrading…", 84 px)
          text.setPosition(r.x + r.w / 2, r.y + (tail ? ACTION_FACE.labelY : ACTION_FACE.labelAloneY) * k * f);
          (this.actSubs[i] as Phaser.GameObjects.Text)
            .setText(tail)
            .setColor(tail.includes("$") ? H1.amber : H1.label)
            .setPosition(r.x + r.w / 2, r.y + ACTION_FACE.amountY * k * f);
        }
      }
      const valid = id === "move" ? m.moveValid : id === "upgrade" ? m.upgradeReason === "" : id === "repair" ? m.repairReason === "" : id === "sell" ? m.sellReason === "" : true;
      const look = valid ? 1 : 0;
      if (look === this.shownActLook[i]) continue;
      this.shownActLook[i] = look;
      // Story 9.7b (B1): a button that can't act now (Repair at full HP, short of money) dims as a whole, as today.
      const a = valid ? 1 : REPAIR_DIM_ALPHA;
      (this.actPlates[i] as PlateView).setAlpha(a);
      (this.actIcons[i] as Phaser.GameObjects.Image).setAlpha(a);
      (this.actSubs[i] as Phaser.GameObjects.Text).setAlpha(a);
      (this.actBands[i] as Phaser.GameObjects.Image).setAlpha(a);
      text.setAlpha(a);
    }
  }

  /**
   * Story 5.21 (AC 11): the long-press — the detector's state into the model (the scene answers
   * whether the press is on my building, `pressRing`), and the ring round the finger.
   */
  private drawLongPress(): void {
    const m = this.model;
    const now = this.time.now;
    if (!m.tapsEnabled) this.longPress.reset();
    m.pressHeldMs = this.longPress.heldMs(now);
    m.pressX = this.longPress.pressX;
    m.pressY = this.longPress.pressY;
    if (this.longPress.update(now, m.longPressMs)) {
      m.longPressFired = true;
      m.longPressX = this.longPress.pressX;
      m.longPressY = this.longPress.pressY;
    }
    const step = m.pressRing < 0 || m.pressHeldMs < 0 ? -1 : Math.round(m.pressRing * LONG_PRESS_RING_STEPS);
    if (step === this.shownRingStep) return;
    this.shownRingStep = step;
    const g = this.pressRingG;
    if (step < 0) {
      g.setVisible(false);
      return;
    }
    const k = dpr();
    const r = LONG_PRESS_RING_CSS_PX * k;
    g.clear();
    g.lineStyle(LONG_PRESS_RING_LINE_CSS_PX * k, 0x000000, 0.45).strokeCircle(0, 0, r);
    if (step > 0) {
      g.lineStyle(LONG_PRESS_RING_LINE_CSS_PX * k, MOVE_BORDER, 1);
      g.beginPath();
      g.arc(0, 0, r, -Math.PI / 2, -Math.PI / 2 + (2 * Math.PI * step) / LONG_PRESS_RING_STEPS, false);
      g.strokePath();
    }
    g.setPosition(m.pressX, m.pressY).setVisible(true);
  }

  /**
   * Story 5.15: the hand cluster where the right thumb rests (`layoutHandCluster`, ux-spec §4):
   * round Place, ⟳ and ✕, the 🔒 badge on ⟳ and the hint line right-aligned above them.
   */
  private layoutPlacementButtons(): void {
    const k = dpr();
    const l = layoutHandCluster(this.scale.width, this.scale.height, this.insets.right, this.insets.bottom, k, this.hand, this.insets.top);
    const rects = [l.rotate, l.place, l.cancel];
    for (let i = 0; i < PLACE_IDS.length; i++) {
      const r = rects[i] as HandRect;
      const rect = this.buttons.get(PLACE_IDS[i] as string);
      if (rect) Object.assign(rect, { x: r.x, y: r.y, w: r.size, h: r.size });
      const d = r.size * (1 + (2 * FIXED_FRAME_PAD) / (PLACE_DISC_CSS[i] as number)); // the baked disc + its shadow pad
      (this.placeBtns[i] as Phaser.GameObjects.Image).setPosition(r.x + r.size / 2, r.y + r.size / 2).setDisplaySize(d, d);
      (this.placeGlyphs[i] as Phaser.GameObjects.Text).setPosition(r.x + r.size / 2, r.y + r.size / 2 + (i === 1 ? 12 * k * (r.size / (76 * k)) : 0));
    }
    this.shownPlaceValid = null; // redraw the circles at the new size
    this.drawHandButtons(this.model.placementValid);
    const rot = l.rotate;
    const g = this.placeLock.clear();
    const bw = LOCK_BODY_W_PX * k;
    const bh = LOCK_BODY_H_PX * k;
    const sr = LOCK_SHACKLE_R_PX * k;
    g.lineStyle(2 * k, LOCK_COLOR, 1).beginPath().arc(0, 0, sr, Math.PI, 0).strokePath();
    g.fillStyle(LOCK_COLOR, 1).fillRect(-bw / 2, 0, bw, bh);
    g.lineStyle(1.5 * k, TEXT_STROKE_COLOR, 1).strokeRect(-bw / 2, 0, bw, bh);
    g.setPosition(rot.x + rot.size - bw / 2, rot.y + sr + k);
    this.shownHint = "\u0000"; // re-place the title plate at the new size
    // Story 5.19: the item chip (hit-tested in `down`, review M1); the short-screen chip's text (main-session decision)
    const c = l.chip;
    this.model.placementChipShort = l.chipRow;
    // review L4: the cluster's rects (canvas px) the dragged ghost keeps out from under
    const av = this.model.handAvoid;
    const sq = [l.place, l.rotate, l.cancel];
    for (let i = 0; i < 3; i++) {
      const r = sq[i] as HandRect;
      av[i * 4] = r.x;
      av[i * 4 + 1] = r.y;
      av[i * 4 + 2] = r.x + r.size;
      av[i * 4 + 3] = r.y + r.size;
    }
    av[12] = c.x;
    av[13] = c.y;
    av[14] = c.x + c.w;
    av[15] = c.y + c.h;
    this.placeChipText.setPosition(c.x + c.w / 2, c.y + c.h / 2);
    this.chipPlate.place(c.x, c.y, c.w, c.h, k); // Story 9.7b: the chip is its hit rect, as an H1 plate
    this.shownChipPinned = null; // redraw the panel at the new size
    this.shownChip = ""; // refit the text
    this.drawChip();
  }

  /** Story 5.19: the chip's panel (on a pin change) and its text, shrunk to fit (on a text change). */
  private drawChip(): void {
    const m = this.model;
    const k = dpr();
    const c = this.hand.chip;
    if (m.placementPinned !== this.shownChipPinned) {
      this.shownChipPinned = m.placementPinned;
      this.placeChipText.setColor(m.placementPinned ? H1.amber : H1.white); // Story 9.7b: a pinned ghost ("↩ CARRY") reads amber, as its ring did
    }
    if (m.placementChip !== this.shownChip) {
      this.shownChip = m.placementChip;
      const t = this.placeChipText.setScale(1).setText(m.placementChip.toUpperCase());
      const inner = c.w - 2 * HAND_CHIP_PAD_CSS_PX * k;
      t.setScale(t.width > inner ? inner / t.width : 1);
    }
  }

  /** Story 5.15: the three round buttons; Place green when the shared check passes, grey with a red ring when not. */
  private drawHandButtons(valid: boolean): void {
    if (valid === this.shownPlaceValid) return;
    this.shownPlaceValid = valid;
    // Story 9.7b (B1): Place's green ring + check, or the red ring + grey check where the shared check says no.
    (this.placeBtns[1] as Phaser.GameObjects.Image).setFrame(valid ? DISC_PLACE : DISC_PLACE_BLOCKED);
    (this.placeGlyphs[1] as Phaser.GameObjects.Text).setAlpha(valid ? 1 : 0.7);
  }

  /**
   * Story 9.7b (B1): the placement title on one H1 plate, right-aligned on the hint's anchor — "WOOD BARRICADE" white and
   * its price amber ("{name} · ${price}"); any other line (a moving building, the refusal reason in red-ish) whole.
   */
  private drawTitlePlate(hint: string, valid: boolean): void {
    const k = dpr();
    const l = this.hand;
    const dot = hint.lastIndexOf(" · $");
    const priced = valid && dot > 0;
    const name = priced ? hint.slice(0, dot) : hint;
    this.placeHint.setText(name.toUpperCase()).setColor(valid ? H1.white : HINT_BLOCKED);
    this.placePrice.setText(priced ? hint.slice(dot + 3) : "");
    const pw = this.placePrice.text === "" ? 0 : this.placePrice.width + TITLE_GAP * k;
    const w = this.placeHint.width + pw + 2 * TITLE_PAD_X * k;
    const h = TITLE_H * k;
    const right = l.hintX; // the plate ends where the old hint line ended (the page: 16 px inside the safe area)
    const cy = l.hintY - (HAND_HINT_LINE_CSS_PX / 2) * k;
    this.titlePlate.place(right - w, cy - h / 2, w, h, k).setVisible(hint !== "");
    this.placeHint.setPosition(right - w + TITLE_PAD_X * k, cy).setVisible(hint !== "");
    this.placePrice.setPosition(right - TITLE_PAD_X * k, cy).setVisible(pw > 0);
  }

  /** Story 3.4: shows or hides placement mode's buttons and hint (on change only); Story 5.15: Place's colour and the 🔒 badge. */
  private drawPlacement(): void {
    const m = this.model;
    const placing = m.placementActive;
    if (placing !== this.shownPlacement) {
      this.shownPlacement = placing;
      if (placing) this.router.releaseAim(); // Story 5.15: the move thumb keeps steering; only the aim stick lets go
      this.drag.reset(); // Story 5.19
      this.model.dragHeld = false;
      this.placeChip.setVisible(false);
      this.chipPlate.setVisible(placing);
      this.placeChipText.setVisible(placing);
      this.titlePlate.setVisible(placing);
      this.placePrice.setVisible(placing);
      for (let i = 0; i < PLACE_IDS.length; i++) {
        this.buttons.setVisible(PLACE_IDS[i] as string, placing);
        (this.placeBtns[i] as Phaser.GameObjects.Image).setVisible(placing);
        (this.placeGlyphs[i] as Phaser.GameObjects.Text).setVisible(placing && i === 1);
      }
      this.placeHint.setVisible(placing);
      this.shownLocked = null;
    }
    const locked = placing && m.placementLocked;
    if (locked !== this.shownLocked) {
      this.shownLocked = locked;
      this.placeLock.setVisible(locked);
    }
    if (!placing) {
      this.wheelRotate.reset(); // Story 5.23 (review L6): a partial notch never carries into the next hold
      return;
    }
    if (m.placementMoving !== this.shownMoving) {
      // Story 5.22 (AC 12): Place reads "MOVE" while I hold one of my buildings.
      this.shownMoving = m.placementMoving;
      (this.placeGlyphs[PLACE_IDS.indexOf("confirm")] as Phaser.GameObjects.Text).setText(m.placementMoving ? "MOVE" : "PLACE");
    }
    this.drawHandButtons(m.placementValid || m.placementResting); // Story 5.23 (AC 7): no red ring while resting
    this.drawChip();
    const hintValid = m.placementValid || m.placementResting; // Story 5.23: the resting ghost's line is the label
    if (m.placementHint !== this.shownHint || hintValid !== this.shownHintValid) {
      this.shownHint = m.placementHint;
      this.shownHintValid = hintValid;
      this.drawTitlePlate(m.placementHint, hintValid);
    }
  }

  /**
   * Story 3.1: the Ready button's hit rect and position (bottom, inside the safe area). Story 5.15:
   * centred (designer 2026-11-29, Story 9.7a; it was 40 px left of centre); Ready slides left only where it would come
   * within 12 px of the open build panel's card (`readyLeftX`).
   */
  private layoutReadyButton(): void {
    const k = dpr();
    const w = READY_BUTTON_W_CSS_PX * k;
    const h = READY_BUTTON_H_CSS_PX * k;
    const x = readyLeftX(this.scale.width, w, readyClearLeft(this.panel), k); // Story 10.10 (B4): clear of the open card (it never jumps; ↶ sits above Ready's row)
    const y = this.scale.height - (READY_BUTTON_BOTTOM_CSS_PX + this.insets.bottom) * k - h;
    const rect = this.buttons.get("ready");
    if (rect) Object.assign(rect, { x, y, w, h });
    const pad = FIXED_FRAME_PAD * k; // Story 9.7a: the baked H1 plate (+ its shadow pad)
    this.readyBtn.setPosition(x - pad, y - pad).setDisplaySize(w + 2 * pad, h + 2 * pad);
    this.readyLabel.setPosition(x + w / 2, y + h / 2 - 2 * k);
    this.shownReadyKey = -1; // redraw at the new size
  }

  /**
   * Story 10.10: the Build cluster (`layoutBuildCluster`) and the open panel (`layoutBuildPanel`), from
   * the bottom-right safe-area corner. Fixed parts (Build / Close, the Shop chip, the card, the ↻) are
   * drawn here; the tiles go where the mode puts them (`placeBarSlots`).
   */
  private layoutBuildBar(): void {
    const k = dpr();
    const w = this.scale.width;
    const h = this.scale.height;
    const c = layoutBuildCluster(w, h, this.insets.right, this.insets.bottom, k, this.cluster);
    const p = layoutBuildPanel(w, h, this.insets.right, this.insets.bottom, k, this.panel, this.insets.top);
    const chipRect = this.buttons.get("shopchip");
    if (chipRect) Object.assign(chipRect, { x: c.chipX, y: c.chipY, w: c.chip, h: c.chip });
    const r = c.chip / 2;
    const disc = c.chip * (1 + (2 * FIXED_FRAME_PAD) / SHOP_CHIP_CSS_PX); // Story 9.7a: the amber-ringed H1 disc with the cart
    this.shopChip.setPosition(c.chipX + r, c.chipY + r).setDisplaySize(disc, disc);
    const ar = AGAIN_R_PX * k;
    this.againMark
      .clear()
      .fillStyle(READY_BG, 0.85)
      .fillCircle(0, 0, ar)
      .lineStyle(TILE_BORDER_PX * k, READY_BORDER, TILE_BORDER_ALPHA)
      .strokeCircle(0, 0, ar)
      .setPosition(c.quickX + ar / 2, c.quickY + ar / 2);
    this.againGlyph.setFontSize(Math.round(AGAIN_GLYPH_PX * k)).setStroke(TEXT_STROKE, Math.round(TEXT_STROKE_PX * k * 0.5)).setPosition(c.quickX + ar / 2, c.quickY + ar / 2);
    this.panelPlate.place(p.cardX, p.cardY, p.cardW, p.cardH, k); // Story 9.7b: the card is one H1 plate
    this.panelTitle.setPosition(p.cardX + (BUILD_PANEL_PAD_CSS_PX + 2) * k, p.headerY);
    this.barSlotsDirty = true; // tiles re-placed and icons re-fitted at the new size
    this.shownBarKey = -1;
  }

  /** Story 5.16: a tile tap (HudButtons handler): a building → `buildPick`, Shop → `shopPressed`, More ▸ → the next page. */
  private pressTile(s: number): void {
    const slot = this.tileSlot[s] as number;
    if (slot >= 0) {
      const item = this.model.buildItems[slot];
      if (item && this.model.buildPick === "") this.model.buildPick = item.id; // review L3: two taps in one frame: the first wins
    } else if (slot === SLOT_SHOP) {
      if (this.model.buildPick === "") this.model.shopPressed = true; // review L3: a building picked this frame wins
    }
    else if (slot === SLOT_MORE) {
      this.barPage++;
      this.barSlotsDirty = true;
    }
  }

  /** Story 10.10: the mode the build tiles are in now (hidden under the open ping wheel, Story 8.7). */
  private barMode(): number {
    const m = this.model;
    const v = m.buildBar && !this.pingHud.wheelOpen; // Story 8.7: hidden under the open ping wheel (≤ 3 s)
    if (!v) return BAR_HIDDEN;
    if (!panelAllowed(m.buildItems.length)) return BAR_SHORT;
    return m.buildPanelOpen ? BAR_OPEN : BAR_CLOSED;
  }

  /**
   * Story 5.16 / 10.10: shows, hides and redraws the build tiles, only when something they show changes:
   * the mode, the slots (items, page, quick type, layout) re-place the tiles, icons and labels; the state
   * key (each tile's short/cap bits, my count, the cap) redraws the tiles' looks and the count. No allocation otherwise.
   */
  private drawBuildBar(): void {
    const m = this.model;
    const mode = this.barMode();
    if (m.buildItems !== this.shownBarItems) {
      this.shownBarItems = m.buildItems;
      this.barPage = 0;
      this.barSlotsDirty = true;
    }
    if (m.buildQuick !== this.shownQuick) {
      this.shownQuick = m.buildQuick;
      this.barSlotsDirty = true;
    }
    if (mode !== this.shownBarMode || this.barSlotsDirty) {
      if (mode !== BAR_OPEN && this.barPage !== 0) this.barPage = 0; // review L4 (5.16): the panel reopens on its first page
      this.shownBarMode = mode;
      this.placeBarSlots(mode);
      for (let s = 0; s < TILE_COUNT; s++) {
        const slot = this.tileSlot[s] as number;
        const on = slot !== SLOT_EMPTY;
        this.buttons.setVisible(TILE_IDS[s] as string, on);
        (this.barTiles[s] as Phaser.GameObjects.Graphics).setVisible(false); // Story 9.7a / 9.7b: every tile is an H1 plate
        (this.tilePlates[s] as PlateView).setVisible(on);
        (this.barPrices[s] as Phaser.GameObjects.Text).setVisible(on);
        (this.barGlyphs[s] as Phaser.GameObjects.Text).setVisible(false);
        (this.barGlyphIcons[s] as Phaser.GameObjects.Image).setVisible(on && slot < 0);
        const framed = slot >= 0 && hasBarImage((m.buildItems[slot] as BuildTile).id);
        (this.barIcons[s] as Phaser.GameObjects.Image).setVisible(on && framed);
        (this.barIconGfx[s] as Phaser.GameObjects.Graphics).setVisible(on && slot >= 0 && !framed);
      }
      const build = mode === BAR_CLOSED || mode === BAR_OPEN;
      const chip = mode === BAR_SHORT || mode === BAR_CLOSED;
      this.buttons.setVisible("build", build);
      this.buildBtn.setVisible(build);
      this.buildIcon.setVisible(build);
      this.buildLabel.setVisible(build);
      this.buttons.setVisible("shopchip", chip);
      this.shopChip.setVisible(chip);
      if (!build) this.buildPlate.setVisible(false);
      const again = mode === BAR_CLOSED && (this.tileSlot[T_QUICK] as number) >= 0;
      this.againMark.setVisible(again);
      this.againGlyph.setVisible(again);
      this.panelCard.setVisible(false);
      this.panelPlate.setVisible(mode === BAR_OPEN);
      this.panelTitle.setVisible(mode === BAR_OPEN);
      this.barCount.setVisible(mode !== BAR_HIDDEN);
      this.barBadge.setVisible(mode === BAR_SHORT || mode === BAR_CLOSED);
      if (build) this.drawBuildButton(mode === BAR_OPEN);
      else this.buttons.setVisible("build", false);
      this.shownBarKey = -1;
    }
    if (mode === BAR_HIDDEN) return;
    let bits = 0;
    for (let s = 0; s < TILE_COUNT; s++) {
      const slot = this.tileSlot[s] as number;
      if (slot >= 0) bits += tileState(m.buildOwned, m.buildCap, m.money, (m.buildItems[slot] as BuildTile).price) * 4 ** s;
    }
    const key = bits + m.buildOwned * 4 ** TILE_COUNT + m.buildCap * 4 ** TILE_COUNT * 256;
    if (key === this.shownBarKey) return;
    this.shownBarKey = key;
    const k = dpr();
    for (let s = 0; s < TILE_COUNT; s++) {
      const slot = this.tileSlot[s] as number;
      if (slot === SLOT_EMPTY) continue;
      const st = slot >= 0 ? tileState(m.buildOwned, m.buildCap, m.money, (m.buildItems[slot] as BuildTile).price) : 0;
      const a = st !== 0 ? TILE_DIM_ALPHA : 1;
      // Story 9.7a / 9.7b (H1): the plate dims like the old tile, its price too (review L1); the price is amber (red-ish when I can't pay it).
      (this.tilePlates[s] as PlateView).setAlpha(a);
      (this.barPrices[s] as Phaser.GameObjects.Text).setAlpha(a);
      (this.barIcons[s] as Phaser.GameObjects.Image).setAlpha(a);
      (this.barIconGfx[s] as Phaser.GameObjects.Graphics).setAlpha(a);
      if (slot >= 0) (this.barPrices[s] as Phaser.GameObjects.Text).setColor(st & TILE_SHORT ? TILE_PRICE_SHORT : H1.amber);
    }
    const count = this.barCount.setText(`${m.buildOwned}/${m.buildCap}`).setColor(m.buildOwned >= m.buildCap ? COUNT_FULL : COUNT_OK);
    if (this.shownBarMode === BAR_OPEN) {
      count.setOrigin(1, 0.5).setPosition(this.panel.cardX + this.panel.cardW - (BUILD_PANEL_PAD_CSS_PX + 2) * k, this.panel.headerY);
      return;
    }
    // The badge on Build's top-right corner (BU-3: on the corner tile): a dark pill behind the count.
    const c = this.cluster;
    const bh = BADGE_H_PX * k;
    const bw = Math.max(bh, count.width + 2 * BADGE_PAD_X_PX * k);
    this.barBadge.place(c.badgeX - bw, c.badgeY, bw, bh, k); // Story 9.7a: the H1 count pill
    count.setOrigin(1, 0.5).setPosition(c.badgeX - BADGE_PAD_X_PX * k, c.badgeY + bh / 2);
  }

  /**
   * Story 10.10: Build (hammer + "Build") on its corner spot or, while the panel is open, Close (✕ +
   * "Close") as the panel's 9th cell (the same spot; 10.10-B3: a shrunk cell on the tightest screen).
   */
  private drawBuildButton(close: boolean): void {
    const k = dpr();
    const c = this.cluster;
    const p = this.panel;
    const t = close ? p.tile : c.tile;
    const x = close ? (p.x[PANEL_CELLS - 1] as number) : c.buildX;
    const y = close ? (p.y[PANEL_CELLS - 1] as number) : c.buildY;
    const rect = this.buttons.get("build");
    if (rect) Object.assign(rect, { x, y, w: t, h: t });
    this.buildBtn.setPosition(x, y);
    const f = t / (BUILD_TILE_CSS_PX * k); // review 6: a shrunk cell (10.10-B3)
    this.buildIcon.setPosition(x + t / 2, y + TILE_ICON_Y_PX * k * f);
    this.buildLabel.setPosition(x + t / 2, y + TILE_PRICE_Y_PX * k * f);
    this.buildBtn.clear();
    // Story 9.7a / 9.7b (H1, B1): Build (the closed cluster) and Close (the open panel's 9th cell) are the same plate.
    this.buildPlate.place(x, y, t, t, k).setVisible(true);
    const s = BUILD_ICON_PX * k;
    const ic = this.buildIcon.clear().lineStyle(3 * k, 0xf4f4f2, 1);
    if (close) {
      ic.lineBetween(-s * 0.7, -s * 0.7, s * 0.7, s * 0.7).lineBetween(s * 0.7, -s * 0.7, -s * 0.7, s * 0.7);
    } else {
      // A hammer: the handle down-left, the head across its top end.
      ic.lineBetween(-s * 0.8, s * 0.85, s * 0.25, -s * 0.2);
      const hx = s * 0.35;
      const hy = -s * 0.3;
      const u = Math.SQRT1_2;
      const L = s * 0.75;
      const W = s * 0.32;
      const ax = hx - u * L + u * W;
      const ay = hy - u * L - u * W;
      const bx = hx + u * L + u * W;
      const by = hy + u * L - u * W;
      const cx = hx + u * L - u * W;
      const cy = hy + u * L + u * W;
      const dx = hx - u * L - u * W;
      const dy = hy - u * L + u * W;
      ic.fillStyle(0xf4f4f2, 1).fillTriangle(ax, ay, bx, by, cx, cy).fillTriangle(ax, ay, cx, cy, dx, dy);
    }
    this.buildLabel.setText(close ? "CLOSE" : "BUILD");
  }

  /**
   * Story 5.16 / 10.10: what each tile object shows and where, by mode (on change only) — open: the 8
   * slots (page, Shop last) in the panel's cells; closed: the quick type on the quick tile; BU-3: the 1–2
   * types on the quick tile's and Build's spots. Then their icons and labels.
   */
  private placeBarSlots(mode: number): void {
    this.barSlotsDirty = false;
    const items = this.model.buildItems;
    const c = this.cluster;
    const p = this.panel;
    this.tileSlot.fill(SLOT_EMPTY);
    let quick = -1;
    for (let i = 0; i < items.length; i++) if ((items[i] as BuildTile).id === this.model.buildQuick) quick = i;
    if (mode === BAR_OPEN) {
      buildPanelSlots(items.length, quick, this.barPage, this.barSlots); // review 9 (B13): the quick type on the quick tile's own spot
      for (let s = 0; s < BUILD_BAR_SLOTS; s++) {
        this.tileSlot[s] = this.barSlots[s] as number;
        this.tileX[s] = p.x[s] as number;
        this.tileY[s] = p.y[s] as number;
      }
    } else if (mode === BAR_CLOSED) {
      this.tileSlot[T_QUICK] = quick;
    } else if (mode === BAR_SHORT) {
      if (items.length === 2) this.tileSlot[T_QUICK] = 0;
      if (items.length >= 1) this.tileSlot[T_SHORT2] = items.length - 1;
    }
    this.tileX[T_QUICK] = c.quickX;
    this.tileY[T_QUICK] = c.quickY;
    this.tileX[T_SHORT2] = c.buildX;
    this.tileY[T_SHORT2] = c.buildY;
    const k = dpr();
    const t = mode === BAR_OPEN ? p.tile : c.tile;
    const f = t / (BUILD_TILE_CSS_PX * k); // review 6: a shrunk cell (10.10-B3) scales its icon and label spots
    const boxW = TILE_ICON_W_PX * k * f;
    const boxH = TILE_ICON_H_PX * k * f;
    for (let s = 0; s < TILE_COUNT; s++) {
      const slot = this.tileSlot[s] as number;
      const x = this.tileX[s] as number;
      const y = this.tileY[s] as number;
      const rect = this.buttons.get(TILE_IDS[s] as string);
      if (rect) Object.assign(rect, { x, y, w: t, h: t });
      (this.barTiles[s] as Phaser.GameObjects.Graphics).setPosition(x, y);
      (this.tilePlates[s] as PlateView).place(x, y, t, t, k);
      const cx = x + t / 2;
      const cy = y + TILE_ICON_Y_PX * k * f;
      const price = (this.barPrices[s] as Phaser.GameObjects.Text).setPosition(cx, y + TILE_PRICE_Y_PX * k * f);
      const glyph = this.barGlyphIcons[s] as Phaser.GameObjects.Image;
      glyph.setPosition(cx, cy).setDisplaySize(ICON_BOX_CSS_PX * k * f, ICON_BOX_CSS_PX * k * f);
      const gfx = (this.barIconGfx[s] as Phaser.GameObjects.Graphics).clear();
      if (slot === SLOT_SHOP || slot === SLOT_MORE) {
        glyph.setFrame(slot === SLOT_SHOP ? ICON_CART : ICON_MORE);
        price.setText(slot === SLOT_SHOP ? "SHOP" : "MORE").setColor(slot === SLOT_SHOP ? H1.amber : H1.label);
        continue;
      }
      if (slot < 0) continue;
      const item = items[slot] as BuildTile;
      price.setText(`$${item.price}`);
      const icon = buildIconFrame(item.id);
      const art = icon === null ? buildingFrame(item.id) : null;
      if (icon !== null) {
        // Story 5.26: the type's own build-bar icon (I1 / T1 / M1), at the mockup's size (48 × 36 CSS px
        // frame, its 44 × 30 box centred on the icon anchor).
        (this.barIcons[s] as Phaser.GameObjects.Image)
          .setTexture(BUILD_ICON_TEXTURE, icon)
          .setOrigin(BUILD_ICON_ORIGIN_X, BUILD_ICON_ORIGIN_Y)
          .setPosition(cx, cy)
          .setDisplaySize(BUILD_ICON_FRAME_W * k * f, BUILD_ICON_FRAME_H * k * f);
      } else if (art) {
        // No icon yet (e.g. 5.10's types): the same code-drawn frame as in the world (rot 0), fitted into the icon box.
        const img = (this.barIcons[s] as Phaser.GameObjects.Image).setTexture(art.texture, art.frame).setOrigin(0.5);
        const aspect = img.frame.width / Math.max(1, img.frame.height);
        const w = aspect >= boxW / boxH ? boxW : boxH * aspect;
        img.setPosition(cx, cy).setDisplaySize(w, w / aspect);
      } else {
        const aspect = item.widthM / Math.max(0.01, item.depthM);
        const w = aspect >= boxW / boxH ? boxW : boxH * aspect;
        const h = w / aspect;
        drawPlankIcon(gfx, cx - w / 2, cy - h / 2, w, h, w / Math.max(0.01, item.widthM));
      }
    }
  }

  /** Story 3.1: shows, hides and redraws the Ready button (only when what it shows changes). */
  private drawReady(): void {
    const m = this.model;
    if (m.readyButton !== this.shownReadyVisible) {
      this.shownReadyVisible = m.readyButton;
      this.buttons.setVisible("ready", m.readyButton);
      this.readyBtn.setVisible(m.readyButton);
      this.readyLabel.setVisible(m.readyButton);
    }
    if (!m.readyButton) return;
    const key = (m.readyOn ? 1 : 0) + m.readyCount * 2 + m.readyTotal * 64;
    if (key === this.shownReadyKey) return;
    this.shownReadyKey = key;
    // Story 9.7a (H1): the plate with its amber accent line (green while I'm ready: the old green "on").
    this.readyBtn.setFrame(m.readyOn ? FIXED_READY_ON : FIXED_READY);
    const count = m.readyTotal > 1 ? `  ${m.readyCount}/${m.readyTotal}` : "";
    this.readyLabel.setText(`${m.readyOn ? "READY ✓" : "READY"}${count}`);
  }

  /** ☰: 48 × 48 CSS px, 12 px inside the safe area at the top-right; redrawn on layout only. */
  private layoutMenuButton(): void {
    const k = dpr();
    const safe = this.insets;
    const size = MENU_BUTTON_CSS_PX * k;
    const x = this.scale.width - (MENU_BUTTON_INSET_CSS_PX + safe.right) * k - size;
    const y = (MENU_BUTTON_INSET_CSS_PX + hudBandTop(safe.top)) * k;
    const rect = this.buttons.get("menu");
    if (rect) Object.assign(rect, { x, y, w: size, h: size });
    // Story 9.7a (H1): the baked plate with its three bars (+ the shadow pad round the 48 px rect).
    const pad = FIXED_FRAME_PAD * k;
    this.menuBtn.setPosition(x - pad, y - pad).setDisplaySize(size + 2 * pad, size + 2 * pad);
    this.padMenu.setFontSize(Math.round(PAD_PROMPT_CSS_PX * k)).setPosition(x + size, y + size + PAD_PROMPT_GAP_CSS_PX * k); // Story 17.1: under ☰, right-aligned
  }

  /**
   * Story 17.1 (AC 2, decision B6): while a controller is my input, each fight button shows the controller's name for
   * it (RB / R1 on swap, LB / L1 on quick-use, MENU / OPTIONS under ☰), in the controller's family. The words change
   * only when the family does; each label shows with its button.
   */
  private drawPadPrompts(): void {
    const fam = this.model.padFamily;
    if (fam !== this.shownPadFamily) {
      this.shownPadFamily = fam;
      if (fam !== "") {
        this.padSwap.setText(fightPrompt(fam, "swap"));
        this.padCons.setText(fightPrompt(fam, "consumable"));
        this.padMenu.setText(fightPrompt(fam, "menu"));
      }
    }
    const on = fam !== "";
    const swap = on && this.swapBtn.visible;
    if (this.padSwap.visible !== swap) this.padSwap.setVisible(swap);
    const cons = on && this.consBtn.visible;
    if (this.padCons.visible !== cons) this.padCons.setVisible(cons);
    const chipsOpen = this.pingHud.wheelOpen; // the open chips stand under ☰
    const menu = on && this.menuBtn.visible && !chipsOpen;
    if (this.padMenu.visible !== menu) this.padMenu.setVisible(menu);
  }

  /**
   * Story 17.2: the controller in a build phase. The ring: the GameScene says which group has it, a move and A
   * (`padGroup`, `padNav`, `padPress`); `HudPadFocus` (the menus' focus system over the HUD's buttons) keeps it on a
   * shown button and presses it. The prompts: each build button shows the controller's name for it while the
   * controller is my input (A on Place, B on ✕, X on ⟳, Y on ↶, A on Ready, ◀ ▶ on Build, ▲ on the Shop chip, X on
   * Move, B on the action bar's ✕). Redrawn only when something changed.
   */
  private padBuildFontPx = 0;

  private drawPadBuild(): void {
    const m = this.model;
    const group = m.padFamily === "" ? "" : m.padGroup;
    this.padFocus.frame(group, group === "panel" ? PAD_PANEL_IDS : group === "action" ? ACTION_BUTTON_IDS : NO_IDS, group === "panel" ? "ptile0" : "", m.padNav, m.padPress, group === "action", m.padActionId);
    m.padNav = -1;
    m.padPress = false;
    const f = this.padFocus;
    const sh = this.padRingShown;
    const r = f.ring;
    if (f.ringOn !== sh.on || (f.ringOn && (r.x !== sh.x || r.y !== sh.y || r.w !== sh.w || r.h !== sh.h))) {
      sh.on = f.ringOn;
      sh.x = r.x;
      sh.y = r.y;
      sh.w = r.w;
      sh.h = r.h;
      const g = this.padRing;
      g.clear();
      g.setVisible(f.ringOn);
      if (f.ringOn) {
        const k = dpr();
        const gap = PAD_RING_GAP_PX * k;
        const rad = PAD_RING_RADIUS_PX * k;
        g.lineStyle((PAD_RING_PX + 2) * k, PAD_RING_DARK, 0.9);
        g.strokeRoundedRect(r.x - gap, r.y - gap, r.w + 2 * gap, r.h + 2 * gap, rad);
        g.lineStyle(PAD_RING_PX * k, PAD_RING_COLOR, 1);
        g.strokeRoundedRect(r.x - gap, r.y - gap, r.w + 2 * gap, r.h + 2 * gap, rad);
      }
    }
    const fam = m.padFamily;
    if (fam !== this.shownBuildFamily) {
      this.shownBuildFamily = fam;
      if (fam !== "") for (let i = 0; i < BUILD_PROMPTS.length; i++) (this.padBuildTexts[i] as Phaser.GameObjects.Text).setText(buildPrompt(fam, i));
    }
    const k = dpr();
    const size = Math.round(PAD_PROMPT_CSS_PX * k);
    const resize = size !== this.padBuildFontPx; // a number compared: no string is made per frame
    this.padBuildFontPx = size;
    for (let i = 0; i < BUILD_PROMPTS.length; i++) {
      const p = BUILD_PROMPTS[i] as (typeof BUILD_PROMPTS)[number];
      const t = this.padBuildTexts[i] as Phaser.GameObjects.Text;
      let b = fam === "" ? undefined : this.buttons.get(p.id);
      // with one or two buildings there is no Build button (BU-3): ◀ ▶ shows over the first tile
      if (p.id === "build" && b !== undefined && !(b.visible && b.w > 0)) b = this.buttons.get("quick");
      // Ready answers A, and ◀ ▶ goes to the tiles, only while the ring is on no group (there A presses the ringed button and ◀ ▶ moves the ring)
      const on = b !== undefined && b.visible && b.w > 0 && ((p.id !== "ready" && p.id !== "build") || group === "") && (p.id !== "ready" || m.padReadyOk) && !(this.model.cinemaOn === true);
      if (t.visible !== on) t.setVisible(on);
      if (!on || !b) continue;
      const x = b.x + b.w / 2;
      const y = b.y - PAD_PROMPT_GAP_CSS_PX * k;
      if (t.x !== x || t.y !== y) t.setPosition(x, y);
      if (resize) t.setFontSize(size);
    }
  }

  private onResize(): void {
    this.insets = { ...safeArea() };
    const r = this.stickRadiusCss * dpr();
    this.sticks.setRadius(r);
    this.moveBase.setRadius(r);
    this.moveKnob.setRadius(KNOB_RADIUS_CSS_PX * dpr());
    this.aimBase.setRadius(r);
    this.aimKnob.setRadius(KNOB_RADIUS_CSS_PX * dpr());
    // Story 9.7a: every H1 text at the new scale (size and letter spacing).
    {
      for (const { t, px, ls, tv } of this.h1Texts) {
        const k = tv ? this.tvCardK() : dpr();
        t.setFontSize(Math.round(px * k)).setLetterSpacing(ls * k);
      }
      this.tvHud?.relayout();
    }
    this.layoutButtons();
    this.shownOther = "";
    this.shownWave = -1;
    this.shownBanner = ""; // re-center the banner
    this.card?.relayout();
    for (const a of this.arrows) a.setScale(this.rushScale());
    // Teammate arrows and crosses: their scale is set every frame from dpr() / arrowDpr (× the pulse).
    for (const t of this.names) t.setFontSize(Math.round(NAME_TEXT_PX * dpr())).setStroke(NAME_STROKE, Math.round(NAME_STROKE_PX * dpr()));
    for (const t of this.ghostLabels) t.setFontSize(Math.round(GHOST_LABEL_PX * this.ghostLabelK())).setStroke(NAME_STROKE, Math.round(GHOST_LABEL_STROKE_PX * this.ghostLabelK())); // Story 5.24
    this.shownWeapon = "";
    this.shownHp = -1; // force a redraw at the new scale
    this.shownGearMask = -1;
    this.shownMoney = -1;
    for (const pop of this.moneyPops) {
      pop.text.setFontSize(Math.round(MONEY_POP_TEXT_PX * dpr())).setStroke(TEXT_STROKE, Math.round(TEXT_STROKE_PX * dpr() * 0.75));
    }
    for (const t of this.firePops) t.setFontSize(Math.round(FIRE_POP_TEXT_PX * dpr())).setStroke(TEXT_STROKE, Math.round(TEXT_STROKE_PX * dpr() * 0.75));
    for (const t of this.countdowns) t.setFontSize(Math.round(COUNTDOWN_TEXT_PX * dpr())).setStroke(TEXT_STROKE, Math.round(TEXT_STROKE_PX * dpr()));
    this.statusText.setFontSize(Math.round(STATUS_TEXT_PX * dpr())).setStroke(TEXT_STROKE, Math.round(TEXT_STROKE_PX * dpr()));
    this.shownStatus = "\u0000"; // re-place the status line
    this.shownToast = "\u0000";
  }

  /**
   * Story 9.7a (H1): the HP plate, redrawn only when what it shows changes — "HP", the number (red-ish under 25 %),
   * "/ max", the status chip (Burning / Acid), the gear icons at its right end and the bar in 25 HP segments (the HP
   * colour rule unchanged). The plate grows to fit (min the old bar's 204 px); its width goes to the wave line's fit.
   */
  private drawHealth(): void {
    const { hp, maxHp, burning, inAcid, gearMask } = this.model;
    // Story 8.2 (AC 4, B11): a waiting late joiner has no survivor yet: no HP row (it would read "0 / 0").
    const watching = this.model.watching;
    if (this.hpBar.visible === watching) {
      this.hpBar.setVisible(!watching);
      this.hpText.setVisible(!watching);
      this.hpLabel.setVisible(!watching);
      this.hpMaxText.setVisible(!watching);
      this.hpPlate.setVisible(!watching);
      this.shownHp = -1; // the chip and the gear follow on the redraw
    }
    // Q1: the gear stays beside while the Behemoth is on: its bar (incl. the fade after a kill) or its arrival banner (review L4)
    const bossOn = this.model.bossVisible || this.bossHud?.arrivalBanner != null;
    if (hp === this.shownHp && maxHp === this.shownMaxHp && burning === this.shownBurning && inAcid === this.shownAcid && gearMask === this.shownGearMask && bossOn === this.shownBossOn) return;
    this.shownBossOn = bossOn;
    this.shownGearMask = gearMask;
    this.shownHp = hp;
    this.shownMaxHp = maxHp;
    this.shownBurning = burning;
    this.shownAcid = inAcid;
    const k = dpr();
    const safe = this.insets;
    const x = (HP_MARGIN + safe.left - 2) * k;
    const y = (HP_MARGIN + hudBandTop(safe.top) - 2) * k;
    const pad = HP_PLATE_PAD_X * k;
    const rowY = y + HP_ROW_Y * k;
    const frac = maxHp > 0 ? Math.max(0, Math.min(1, hp / maxHp)) : 0;
    this.hpLabel.setPosition(x + pad, rowY);
    let cx = x + pad + this.hpLabel.width + 6 * k;
    this.hpText.setText(`${Math.ceil(hp)}`).setColor(frac < LOW_HP_SHARE ? H1.lowHp : H1.white).setPosition(cx, rowY);
    cx += this.hpText.width;
    this.hpMaxText.setText(` / ${maxHp}`).setPosition(cx, rowY + 0.5 * k);
    cx += this.hpMaxText.width;
    // Story 4.8: "Burning" while the server's fire damage keeps arriving; "Acid" in a puddle (HP stays the server's, ceil).
    const chip = burning ? this.burnChip : this.acidChip;
    const showChip = (burning || inAcid) && !watching;
    (burning ? this.acidChip : this.burnChip).setVisible(false);
    chip.setVisible(showChip);
    this.hpChipText.setVisible(showChip);
    if (showChip) {
      const cw = this.hpChipText.setText(burning ? "BURNING" : "ACID").setColor(burning ? H1.burn : H1.acid).width + 12 * k;
      chip.place(cx + 8 * k, y + 4 * k, cw, 18 * k, k);
      this.hpChipText.setPosition(cx + 8 * k + cw / 2, rowY);
      cx += 8 * k + cw;
    }
    const frames = gearIconFramesFor(this.model.gearIds, this.model.gearMask, this.gearFrames, this.itemArt.gearFrames);
    let n = 0;
    while (!watching && n < this.gearIcons.length && frames[n] !== undefined) n++;
    // Story 9.7d Q1 (pick A): the gear row goes under the bar when, beside the numbers (at full HP, with the widest
    // chip), it would leave the wave line too little room (`hpGearBelow`); decided by the gear count and max HP only
    const numbersCss = (this.hpLabel.width + 6 * k + this.hpFullText.setText(`${maxHp}`).width + this.hpMaxText.width) / k;
    const below = hpGearBelow(this.scale.width, safe, k, hpPlateBesideCss(numbersCss, this.chipWidestCss, n), n, undefined, bossOn);
    if (below !== this.gearBelow) {
      this.gearBelow = below;
      reportHpGearBelow(below);
      document.documentElement.style.setProperty("--hud-gear-row", below ? `${HP_GEAR_ROW_CSS_PX}px` : "0px"); // the held chips (overlay.css) move down too
      this.shownMoney = -1; // the money plate moves under the taller plate
      this.shownWave = -1;
    }
    const step = HP_GEAR_STEP_CSS_PX * k;
    const gearW = n > 0 ? 8 * k + n * step - (step - HP_GEAR_ICON_CSS_PX * k) : 0;
    const w = Math.max((HP_BAR_W + 4) * k, cx + (below ? 0 : gearW) + pad - x, below ? 2 * pad + gearW - 8 * k : 0);
    const h = (HP_PLATE_H + (below ? HP_GEAR_ROW_CSS_PX : 0)) * k;
    this.hpPlate.place(x, y, w, h, k).setVisible(!watching);
    if (below) this.drawGear(x + pad + gearW - 8 * k, y + (HP_BAR_Y + HP_BAR_H1 + 4) * k + (HP_GEAR_ICON_CSS_PX * k) / 2, n); // the row under the bar, from its left
    else this.drawGear(x + w - pad, rowY, n);
    // the bar: dark track, the fill (the HP rule's colour, a shade down its height), a sheen, 25 HP segments
    const bx = x + pad;
    const by = y + HP_BAR_Y * k;
    const bw = w - 2 * pad;
    const bh = HP_BAR_H1 * k;
    const col = mixColor(HP_LOW, HP_HIGH, frac);
    const top = muteColor(col, 0.1);
    const bot = muteColor(col, 0.35);
    const g = this.hpBar.clear();
    g.fillStyle(HP_BG, 0.55).fillRect(bx, by, bw, bh);
    if (frac > 0) {
      g.fillGradientStyle(top, top, bot, bot, 1).fillRect(bx, by, bw * frac, bh);
      g.fillStyle(0xffffff, 0.22).fillRect(bx, by, bw * frac, 2 * k);
    }
    if (maxHp > HP_SEGMENT && (bw * HP_SEGMENT) / maxHp >= 4 * k) {
      g.fillStyle(0x111316, 0.9);
      for (let s = HP_SEGMENT; s < maxHp; s += HP_SEGMENT) g.fillRect(bx + (bw * s) / maxHp - k, by, 2 * k, bh);
    }
    g.lineStyle(k, 0xffffff, 0.12).strokeRect(bx, by, bw, bh);
    if (Math.abs(w / k - hudLive.hpPlateW) > 0.01) {
      reportHpPlateWidth(w / k);
      this.shownWave = -1; // the wave line keeps a band gap right of the plate (`layoutHpBar`)
    }
  }

  /** Story 5.11 (AC 3, D7) / 9.7a: one icon per owned gear item, fixed order, at the HP plate's right end (`right` = the last icon's right edge). */
  private drawGear(right: number, cy: number, n: number): void {
    const k = dpr();
    const size = HP_GEAR_ICON_CSS_PX * k;
    const step = HP_GEAR_STEP_CSS_PX * k;
    for (let i = 0; i < this.gearIcons.length; i++) {
      const icon = this.gearIcons[i] as Phaser.GameObjects.Image;
      const frame = this.gearFrames[i];
      if (i >= n || frame === undefined) {
        icon.setVisible(false);
        continue;
      }
      fitIcon(icon.setFrame(frame), size).setPosition(right - size / 2 - (n - 1 - i) * step, cy).setVisible(true); // 9.7e: centred in its square
    }
  }

  /**
   * Story 3.2: "$120" under the HP text (setText only when it changes), and a "+N" beside the
   * survivor for each frame's gain, rising and fading on a HUD tween (the solo pause freezes it).
   */
  private drawMoney(): void {
    const m = this.model;
    const k = dpr();
    if (this.moneyText.text !== "" && this.moneyText.visible === m.watching) {
      this.moneyText.setVisible(!m.watching); // Story 8.2: no "$0" while waiting
      this.moneyPlate.setVisible(!m.watching);
    }
    if (m.money !== this.shownMoney) {
      this.shownMoney = m.money;
      // Story 9.7a (H1): amber on its own plate, 4 px under the HP plate (`layoutMoneyLine`).
      const safe = this.insets;
      const x = (HP_MARGIN + safe.left - 2) * k;
      const y = (HP_MARGIN + hudBandTop(safe.top) - 2 + HP_PLATE_H + (this.gearBelow ? HP_GEAR_ROW_CSS_PX : 0) + MONEY_GAP_PX) * k; // Q1: under the gear row
      const h = MONEY_PLATE_H_CSS_PX * k;
      this.moneyText.setText(`$${m.money}`).setPosition(x + MONEY_PLATE_PAD_X * k, y + h / 2).setVisible(!m.watching);
      this.moneyPlate.place(x, y, this.moneyText.width + 2 * MONEY_PLATE_PAD_X * k, h, k).setVisible(!m.watching);
    }
    if (m.moneyGain > 0) {
      const pop = this.moneyPops[this.nextMoneyPop] as MoneyPop;
      this.nextMoneyPop = (this.nextMoneyPop + 1) % this.moneyPops.length;
      this.tweens.killTweensOf(pop);
      pop.text.setText(`+${m.moneyGain}`);
      pop.rise = 0;
      pop.alpha = 1;
      pop.active = true;
      this.tweens.add({
        targets: pop,
        rise: MONEY_POP_RISE_PX * k,
        alpha: 0,
        duration: MONEY_POP_MS,
        ease: "Quad.easeIn",
        onComplete: () => {
          pop.active = false;
          pop.text.setVisible(false);
        },
      });
      m.moneyGain = 0;
    }
    const sx = (m.localX + MONEY_POP_RIGHT_M - m.camX) * m.camZoom;
    const sy = (m.localY - MONEY_POP_LIFT_M - m.camY) * m.camZoom;
    for (let i = 0; i < this.moneyPops.length; i++) {
      const pop = this.moneyPops[i] as MoneyPop;
      if (pop.active) pop.text.setPosition(sx, sy - pop.rise).setAlpha(pop.alpha).setVisible(true);
    }
  }

  override update(): void {
    if (this.tv && this.tvHud) return this.updateTv(this.tv, this.tvHud); // Story 16.6
    const touch = this.router.source === "touch" && !this.model.voting && !this.model.watching; // mouse mode hides the sticks (Story 17.1: so does a controller); Story 6.11: so does the vote; 8.2: and waiting
    this.drawStick(touch ? this.sticks.move : null, this.moveBase, this.moveKnob);
    this.drawStick(touch ? this.sticks.aim : null, this.aimBase, this.aimKnob);
    this.drawHealth();
    this.drawMoney();
    this.drawBurn();
    this.drawWeapon();
    this.drawConsumable(); // Story 5.12
    this.drawWave();
    this.card?.draw(this.model, dpr(), this.scale.width, this.insets); // Story 15.1
    this.drawRushArrows();
    this.bossHud?.draw(this.model, dpr(), this.insets, this.time.now, this.dangerKeep, this.fillDangerKeep()); // Story 6.5; 9.7d R1: the DANGER panel keeps off these buttons
    this.drawDowned();
    this.drawTeammates();
    this.drawGhostLabels(); // Story 5.24
    this.drawMenu();
    this.pingHud.draw(this.time.now, this.model.pingSlot); // Story 8.7: before the buttons the open wheel hides
    this.drawReady();
    this.drawPlacement();
    this.drawBuildBar(); // Story 5.16
    this.drawActionBar(); // Story 5.21 (3.7's panel, 5.9's Upgrade, 5.20's Sell, 5.22's Move)
    this.drawLongPress(); // Story 5.21
    this.drawUndo(); // Story 5.20
    this.drawSoldPops(); // Story 5.20
    this.drawPadPrompts(); // Story 17.1: after the buttons' own visibility
    this.drawPadBuild(); // Story 17.2: the ring and the build prompts, after the buttons were placed and shown
    this.drawCinema(); // Story 12.3: after every draw (they may set objects visible: the camera filter hides them)
    this.perfOverlay?.update();
  }

  /**
   * Story 12.3 (AC 2–4, 7, 11): the letterbox and the fade from the camera director; every other HUD object hidden.
   * Story 9.7g (G3): the same camera filter hides the HUD during the evac vote, keeping ☰ and the name tags.
   */
  private drawCinema(): void {
    const m = this.model;
    const on = m.cinemaOn;
    const vote = !on && !this.tv && voteHidesHud(m); // Story 16.6: a TV's plates show who voted what
    const hide = on || vote;
    const cam = this.cameras.main.id;
    if (hide || this.cinemaHidden) filterHud(this.children.list, vote ? this.voteKeep : this.cinemaKeep, cam, hide);
    if (vote) for (let i = 0; i < this.names.length; i++) (this.names[i] as CameraFiltered).cameraFilter &= ~cam; // kept: never left hidden by a cinematic before
    if (on !== this.cinemaMenuUp) this.menuBtn.setDepth(on ? CINEMA_MENU_DEPTH : MENU_DEPTH); // review L1: ☰ above the bars, under the fades
    this.cinemaMenuUp = on;
    this.cinemaHidden = hide;
    const w = this.scale.width;
    const h = this.scale.height;
    const bar = on ? barPx(m.cinemaBars, h) : 0;
    if (bar !== this.shownBarPx || w !== this.shownBarW || h !== this.shownBarH) {
      this.shownBarPx = bar;
      this.shownBarW = w;
      this.shownBarH = h;
      this.cinemaBars.clear();
      if (bar > 0) this.cinemaBars.fillStyle(0x000000, 1).fillRect(0, 0, w, bar).fillRect(0, h - bar, w, bar);
      this.cinemaBars.setVisible(bar > 0);
    }
    const fade = on ? m.cinemaFadeAlpha : 0;
    if (fade > 0) {
      if (this.cinemaFade.width !== w || this.cinemaFade.height !== h) this.cinemaFade.setSize(w, h);
      if (this.cinemaFade.fillColor !== m.cinemaFadeRgb) this.cinemaFade.setFillStyle(m.cinemaFadeRgb, 1);
      this.cinemaFade.setAlpha(fade);
    }
    if (this.cinemaFade.visible !== fade > 0) this.cinemaFade.setVisible(fade > 0);
  }

  /**
   * Story 2.11: ☰ while a run is on screen, and the toast line. When the menu opens, every held
   * stick and button lets go (the finger that tapped ☰ lifts over the menu, not the canvas).
   */
  private drawMenu(): void {
    const m = this.model;
    if (m.menuButton !== this.shownMenuButton) {
      this.shownMenuButton = m.menuButton;
      this.buttons.setVisible("menu", m.menuButton);
      this.menuBtn.setVisible(m.menuButton);
    }
    if (m.menuOpen !== this.shownMenuOpen) {
      this.shownMenuOpen = m.menuOpen;
      if (m.menuOpen) {
        hudPointerReset(this.buttons, this.router);
        this.taps.reset();
      }
    }
    // Story 9.7d R2: the centre banner the loot line goes under while it shows (the boss's P1 arrival banner, else the M1 plate)
    const p1 = this.bossHud?.arrivalBanner ?? null;
    this.lootBanner = p1 ?? (this.bannerPlate.visible ? this.bannerAt : (this.card?.rect ?? null)); // Story 15.1: under the card too
    const bannerKey = this.lootBanner ? this.lootBanner.y + this.lootBanner.h + (p1 ? 1e6 : 0) : -1;
    if (m.toastText !== this.shownToast || m.toastLoot !== this.shownToastLoot || m.toastSlot !== this.shownToastSlot || (m.toastLoot && (m.bossVisible !== this.shownToastBoss || bannerKey !== this.shownLootBanner))) {
      this.shownLootBanner = bannerKey;
      this.shownToastBoss = m.bossVisible;
      this.shownToast = m.toastText;
      this.shownToastLoot = m.toastLoot;
      this.shownToastSlot = m.toastSlot;
      const k = dpr();
      const y = (WAVE_TOP_PX + hudBandTop(this.insets.top) + WAVE_TEXT_PX + LINE_GAP_PX + STATUS_TEXT_PX + LINE_GAP_PX) * k;
      // Story 7.12 (BF2): a loot find in the finder's slot colour. Story 9.7c (M1): "BAG FOUND · Ana" on a small plate with
      // a dot in the finder's colour; any other toast on its own small plate.
      const loot = m.toastLoot && m.toastText !== "";
      const colour = m.toastLoot && m.toastSlot >= 0 ? (SLOT_COLOR_CSS[m.toastSlot] ?? TOAST_COLOR) : TOAST_COLOR;
      const [, tail] = loot ? lootParts(m.toastText, LOOT_FOUND_MINE) : ["", ""];
      this.toastText
        .setText(loot ? tail : m.toastText)
        .setFontSize(Math.round((loot ? LOOT_H1_PX : TOAST_H1_PX) * k))
        .setColor(colour)
        .setScale(1)
        .setOrigin(loot ? 0 : 0.5, loot ? 0.5 : 0)
        .setPosition(this.scale.width / 2, y)
        .setVisible(m.toastText !== "");
      const show = m.toastText !== "";
      this.toastPlate.setVisible(show);
      this.shownNoticeX = NaN; // R3: a new notice is placed below
      this.measureNotice(show && !loot);
      this.drawLootIcon(loot);
    }
    if (m.toastText !== "" && !m.toastLoot) this.placeNotice(); // R3 (the loot line keeps its top place: R2)
    m.toastWaiting = m.toastText !== "" && (m.toastLoot ? this.lootWaiting : this.noticeWaiting); // D1 / D2 → GameScene
  }

  /**
   * Story 9.7d R3: a notice / toast (not the loot line) in the one bottom-centre lane (`layoutNoticeLane`), clear of the
   * controls shown now and the weapon block. Laid out each frame it shows (pure, no allocation: Ready, the Build panel
   * or the weapon block can change under it), re-placed only when its spot changes.
   */
  private placeNotice(): void {
    const k = dpr();
    const n = this.fillNoticeKeep();
    const px = 2 * TOAST_PAD_X * k;
    const py = 2 * TOAST_PAD_Y * k;
    const two = this.noticeW2 > 0;
    const r = layoutNoticeLane(this.scale.width, this.scale.height, this.insets, k, this.noticeW1 + px, this.noticeH1 + py, two ? this.noticeW2 + px : 0, two ? this.noticeH2 + py : 0, this.noticeKeep, n, this.notice);
    // D2: a notice that would touch the centre banner waits (hidden; GameScene holds its timer) until the banner ends
    this.noticeWaiting = noticeWaits(r, this.lootBanner, k);
    if (this.toastPlate.visible === this.noticeWaiting) {
      this.toastPlate.setVisible(!this.noticeWaiting);
      this.toastText.setVisible(!this.noticeWaiting);
    }
    if (r.x === this.shownNoticeX && r.y === this.shownNoticeY && r.scale === this.shownNoticeS && r.lines === this.shownNoticeLines) return;
    this.shownNoticeX = r.x;
    this.shownNoticeY = r.y;
    this.shownNoticeS = r.scale;
    if (r.lines !== this.shownNoticeLines) this.toastText.setWordWrapWidth(r.lines === 2 ? this.noticeWrapW : null);
    this.shownNoticeLines = r.lines;
    this.toastPlate.place(r.x, r.y, r.w, r.h, k);
    this.toastText.setScale(r.scale).setPosition(r.x + r.w / 2, r.y + TOAST_PAD_Y * k * r.scale);
  }

  /**
   * Story 9.7d R3: a new notice's size on one line and wrapped on two lines (at 62 % of its width; a wrap that needs
   * three lines is not offered). Measured once per notice, the text left on one line.
   */
  private measureNotice(notice: boolean): void {
    this.toastText.setWordWrapWidth(null);
    this.shownNoticeLines = 1;
    if (!notice) return;
    this.noticeW1 = this.toastText.width;
    this.noticeH1 = this.toastText.height;
    this.noticeWrapW = Math.ceil(this.noticeW1 * NOTICE_WRAP_FRAC);
    this.toastText.setWordWrapWidth(this.noticeWrapW);
    const twoLines = this.toastText.height < this.noticeH1 * 2.5;
    this.noticeW2 = twoLines && this.toastText.height > this.noticeH1 * 1.5 ? this.toastText.width : 0;
    this.noticeH2 = this.toastText.height;
    this.toastText.setWordWrapWidth(null);
  }

  /** Story 9.7d R3: the visible buttons' rects and the weapon block into `noticeKeep`; returns how many. */
  private fillNoticeKeep(): number {
    let n = 0;
    const b = this.buttons;
    for (let i = 0; i < b.count; i++) {
      const r = b.at(i);
      if (!r.visible || r.w <= 0) continue;
      if (n >= this.noticeKeep.length) this.noticeKeep.push({ x: 0, y: 0, w: 0, h: 0 }); // a new button: grows once
      const o = this.noticeKeep[n++] as HudRect;
      o.x = r.x;
      o.y = r.y;
      o.w = r.w;
      o.h = r.h;
    }
    if (!this.shownWeaponHidden && this.wpnRect.w > 0) { // (hidden by alpha under the build bar, the hand, the action bar, the vote)
      if (n >= this.noticeKeep.length) this.noticeKeep.push({ x: 0, y: 0, w: 0, h: 0 });
      Object.assign(this.noticeKeep[n++] as HudRect, this.wpnRect);
    }
    return n;
  }

  /** Story 7.12 (BF2): the bag icon left of the loot line (`layoutLootLine`), made on first use. */
  private drawLootIcon(show: boolean): void {
    const k0 = dpr();
    // D1: with no room under the centre banner the line waits (hidden; GameScene holds its timer) until the banner ends
    const boss0 = show && this.model.bossVisible ? layoutBossBar(this.scale.width, this.insets.left, this.insets.top, this.insets.right, k0, this.lootBoss) : null;
    this.lootWaiting = show && lootLineWaits(this.scale.width, this.insets, k0, this.lootHead.width + this.toastText.width + LOOT_TEXT_PAD_CSS_PX * k0, boss0, this.scale.height, this.lootBanner);
    if (this.lootWaiting) {
      this.toastPlate.setVisible(false);
      this.toastText.setVisible(false);
    }
    show = show && !this.lootWaiting;
    this.lootHead.setVisible(show);
    this.lootDot.setVisible(show);
    if (!show) return;
    // Story 9.7c (M1): the loot line's rect (`layoutLootLine`: icon spot + gap + text) is the plate — the slot-colour dot
    // in the icon spot, "BAG FOUND" white and " · Ana" in the finder's colour (both shrink together with the rect).
    const k = dpr();
    const boss = this.model.bossVisible ? layoutBossBar(this.scale.width, this.insets.left, this.insets.top, this.insets.right, k, this.lootBoss) : null;
    const textW = this.lootHead.width + this.toastText.width + LOOT_TEXT_PAD_CSS_PX * k;
    const r = layoutLootLine(this.scale.width, this.insets, k, textW, this.lootLineRect, boss, this.scale.height, this.lootBanner);
    const cy = r.y + r.h / 2;
    // review L2: the text at the layout's scale (≥ its 11 px floor); a plate widened by the floor shifts left, never
    // past the safe right edge (`fitLootText`)
    const lead = (LOOT_ICON_CSS_PX + LOOT_ICON_GAP_CSS_PX - 4) * k * r.scale;
    const f = fitLootText(r, lead, this.lootHead.width + this.toastText.width, LOOT_TEXT_PAD_CSS_PX * k, 11 / LOOT_H1_PX, this.scale.width - this.insets.right * k, this.lootFit);
    const px = f.x;
    this.toastPlate.place(px, r.y, f.w, r.h, k).setVisible(true);
    const dotX = px + 13 * k * r.scale;
    const rad = 4.5 * k * r.scale;
    const slot = this.model.toastSlot;
    this.lootDot
      .clear()
      .fillStyle(slot >= 0 ? (SLOT_COLORS[slot] ?? 0xffffff) : 0xffffff, 1)
      .fillCircle(dotX, cy, rad)
      .lineStyle(k, 0x111111, 1)
      .strokeCircle(dotX, cy, rad);
    const tx = px + lead;
    const ts = f.ts;
    this.lootHead.setScale(ts).setPosition(tx, cy);
    this.toastText.setScale(ts).setPosition(tx + this.lootHead.width * ts, cy);
  }

  /**
   * Story 2.8: a countdown above each downed survivor (world → screen like the rush arrows, so the
   * text stays crisp at any camera zoom) and the local status line under the wave text.
   */
  private drawDowned(): void {
    const m = this.model;
    const n = Math.min(m.downedCount, this.countdowns.length);
    for (let i = 0; i < this.countdowns.length; i++) {
      const t = this.countdowns[i] as Phaser.GameObjects.Text;
      if (i >= n) {
        if (t.visible) t.setVisible(false);
        continue;
      }
      const secs = m.downed[i * 3 + 2] as number;
      if (secs !== this.shownSecs[i]) {
        this.shownSecs[i] = secs;
        t.setText(`${secs} s`);
      }
      const seen = this.toScreen(m.downed[i * 3] as number, m.downed[i * 3 + 1] as number);
      t.setPosition(this.placeOut.x, this.placeOut.y).setVisible(seen);
    }
    if (m.statusText !== this.shownStatus) {
      this.shownStatus = m.statusText;
      this.statusText
        .setText(m.statusText)
        .setPosition(this.scale.width / 2, (WAVE_TOP_PX + hudBandTop(this.insets.top) + WAVE_TEXT_PX + LINE_GAP_PX) * dpr())
        .setVisible(m.statusText !== "");
    }
  }

  /**
   * Story 2.9: a name tag over each on-screen teammate, and an edge arrow in their slot colour for
   * each off-screen one (with a "+" when downed). Downed markers pulse. Out teammates: nothing.
   * An off-screen downed teammate's arrow is 1.5× bigger and carries a red "Bo · 14 s" label.
   */
  private drawTeammates(): void {
    const m = this.model;
    const k = dpr();
    const base = k / this.arrowDpr;
    const n = teammateMarkers(m, this.scale.width, this.scale.height, MATE_ARROW_MARGIN * k, this.markers);
    const now = this.time.now;
    let drawn = 0;
    for (let i = 0; i < n; i++) {
      const mk = this.markers[i];
      if (!mk) continue;
      const slot = mk.slot;
      drawn |= 1 << slot;
      const name = this.names[slot] as Phaser.GameObjects.Text;
      const arrow = this.mateArrows[slot] as Phaser.GameObjects.Triangle;
      const cross = this.crosses[slot] as Phaser.GameObjects.Graphics;
      const label = m.teammateNames[slot] ?? "";
      const alarm = mk.downed || mk.held; // Story 15.7: both need help now
      const offDowned = mk.visible && alarm;
      // Off screen and down: who, and how long they have ("Bo · 14 s"), in red beside the arrow.
      const text = offDowned ? `${label || "Teammate"} · ${mk.held ? HELD_WORD : ""}${mk.secs} s` : label;
      if (text !== this.shownNames[slot]) {
        this.shownNames[slot] = text;
        name.setText(text);
      }
      // Story 10.2 review L3: the label's measured size for the ping arrows' keep-off (GameScene, next frame)
      m.mateLabelSecs[slot] = offDowned ? mk.secs : -1;
      m.mateLabelW[slot] = name.width;
      m.mateLabelH[slot] = name.height;
      if (offDowned !== this.redNames[slot]) {
        this.redNames[slot] = offDowned;
        name.setColor(offDowned ? MATE_DOWNED_COLOR : NAME_COLOR);
      }
      if (!mk.visible) {
        if (arrow.visible) arrow.setVisible(false);
        if (cross.visible) cross.setVisible(false);
        let ny = mk.sy - NAME_LIFT_M * m.camZoom;
        if (mk.downed) {
          ny = this.downedNameY(mk.sy, m.camZoom, name.height, true); // Story 16.6: off the badge and the ring
          if (ny < name.height / 2) ny = this.downedNameY(mk.sy, m.camZoom, name.height, false);
        }
        name.setPosition(mk.sx, ny).setVisible(label !== "");
        continue;
      }
      const pulse = alarm ? pulseScale(now) * MATE_DOWNED_SCALE : 1;
      if (offDowned) {
        // Inward from the arrow, kept fully on screen.
        const inset = MATE_LABEL_INSET_PX * k * MATE_DOWNED_SCALE;
        const hw = name.width / 2 + MATE_LABEL_PAD_CSS_PX * k;
        const hh = name.height / 2 + MATE_LABEL_PAD_CSS_PX * k;
        const lx = Math.min(this.scale.width - hw, Math.max(hw, mk.x - Math.cos(mk.angle) * inset));
        const ly = Math.min(this.scale.height - hh, Math.max(hh, mk.y - Math.sin(mk.angle) * inset));
        name.setPosition(lx, ly).setVisible(true);
      } else if (name.visible) name.setVisible(false);
      // Story 8.7 review M2: while this teammate's ping shows as an edge arrow on the same bearing, it stands in for
      // their arrow (a downed teammate keeps the red "Bo · 14 s" label).
      if ((m.pingArrowSlots & (1 << slot)) !== 0) {
        if (arrow.visible) arrow.setVisible(false);
        if (cross.visible) cross.setVisible(false);
        continue;
      }
      arrow
        .setPosition(mk.x, mk.y)
        .setRotation(mk.angle)
        .setScale(base * pulse)
        .setAlpha(alarm ? pulseAlpha(now) : 1)
        .setVisible(true);
      if (alarm) {
        if (this.heldCross[slot] !== mk.held) {
          this.heldCross[slot] = mk.held;
          if (mk.held) this.drawHands(cross);
          else this.drawCross(cross);
        }
        const inset = CROSS_INSET_PX * k * pulse; // scales with the arrow, so the "+" never touches it
        cross
          .setPosition(mk.x - Math.cos(mk.angle) * inset, mk.y - Math.sin(mk.angle) * inset)
          .setScale(base * pulse)
          .setVisible(true);
      } else if (cross.visible) {
        cross.setVisible(false);
      }
    }
    for (let slot = 0; slot < MAX_PLAYERS; slot++) {
      if (drawn & (1 << slot)) continue;
      const name = this.names[slot] as Phaser.GameObjects.Text;
      const arrow = this.mateArrows[slot] as Phaser.GameObjects.Triangle;
      const cross = this.crosses[slot] as Phaser.GameObjects.Graphics;
      if (name.visible) name.setVisible(false);
      if (arrow.visible) arrow.setVisible(false);
      if (cross.visible) cross.setVisible(false);
    }
  }

  /** "Wave 3 · Zombies 47" top-center, and the centered banner fading out. */
  private drawWave(): void {
    const m = this.model;
    if (m.wave !== this.shownWave || m.remaining !== this.shownRemaining || m.buildSecs !== this.shownBuildSecs || m.endless !== this.shownEndless || m.voting !== this.shownVoting || m.extracting !== this.shownExtracting) {
      this.shownWave = m.wave;
      this.shownRemaining = m.remaining;
      this.shownBuildSecs = m.buildSecs;
      this.shownEndless = m.endless; // Story 6.12
      this.shownVoting = m.voting; // Story 6.11
      this.shownExtracting = m.extracting; // Story 12.2
      // Story 3.1: during a build the top line counts down to the next wave.
      // Story 6.14: off the HP bar on small screens (shifted right, shrunk only if it can't fit). Story 8.7 (B3): beside
      // the ping button a line that would drop under 11 px is drawn compact ("Wave 12 · 350 left").
      // Story 9.7a (H1): the line on its plate in two parts, "WAVE 1 | ZOMBIES 14" (the build countdown's part amber);
      // the plate is what `fitWaveText` shifts and shrinks.
      const k = dpr();
      const compact = waveLine(m, true);
      const full = waveLine(m);
      const compactW = this.wavePlateW(compact);
      const fullW = this.wavePlateW(full);
      const at = fitWaveText(this.scale.width, this.insets, k, fullW, compactW, this.waveFit);
      const pw = (at.compact ? this.wavePlateW(compact) : fullW) * at.scale;
      const sc = at.scale;
      const left = at.x - pw / 2;
      const top = (WAVE_TOP_PX - WAVE_PLATE_PAD_Y + hudBandTop(this.insets.top)) * k;
      const cy = (WAVE_TOP_PX + hudBandTop(this.insets.top) + (WAVE_TEXT_PX * LINE_HEIGHT) / 2) * k;
      const hx = left + WAVE_PLATE_PAD_X * k * sc;
      this.wavePlate.place(left, top, pw, (WAVE_TEXT_PX * LINE_HEIGHT + 2 * WAVE_PLATE_PAD_Y) * k, k).setVisible(true);
      this.waveText.setScale(sc).setPosition(hx, cy);
      const tail = this.waveTail.text !== "";
      const sepX = hx + this.waveText.width * sc + 6 * k * sc;
      this.waveSep.setPosition(sepX, cy).setDisplaySize(1.5 * k, 14 * k * sc).setVisible(tail);
      this.waveTail
        .setScale(sc)
        .setColor(m.buildSecs >= 0 && !m.voting ? H1.amber : H1.label)
        .setPosition(sepX + 8 * k * sc, cy)
        .setVisible(tail);
    }
    if (m.bannerText !== this.shownBanner || m.bannerColor !== this.shownBannerColor || m.bossVisible !== this.shownBannerBoss || m.bannerKicker !== this.shownBannerKicker || m.bannerSub !== this.shownBannerSub) {
      this.shownBanner = m.bannerText;
      this.shownBannerColor = m.bannerColor; // Stories 6.6 / 6.7: CRASH! / EVAC INBOUND amber, ENRAGED red
      this.shownBannerBoss = m.bossVisible;
      this.shownBannerKicker = m.bannerKicker;
      this.shownBannerSub = m.bannerSub;
      this.layoutBannerPlate();
    }
    const age = this.time.now - m.bannerAtMs;
    const showMs = m.bannerShowMs > 0 ? m.bannerShowMs : BANNER_SHOW_MS;
    const fadeStart = showMs - Math.min(BANNER_FADE_MS, showMs / 2);
    // the whole plate fades together; its objects are touched only when the shown alpha changes (no work while it holds)
    const a = !m.bannerText || age > showMs ? 0 : age < fadeStart ? 1 : 1 - (age - fadeStart) / (showMs - fadeStart);
    if (a === this.shownBannerAlpha) return;
    this.shownBannerAlpha = a;
    const on = a > 0;
    const L = this.bannerLines;
    this.bannerPlate.setVisible(on).setAlpha(a);
    this.bannerText.setVisible(on).setAlpha(a);
    this.bannerKicker.setVisible(on && L.kicker !== "").setAlpha(a);
    this.bannerSub.setVisible(on && L.sub !== "").setAlpha(a);
    this.bannerFoot.setVisible(on && L.event).setAlpha(a);
  }

  /**
   * Story 9.7c (M1 Plate banner): lays the centre message out on its plate (on a change only). The title stays on one line
   * (it shrinks to the plate, never under 14 px); the line under it wraps inside the plate. The plate is at most the
   * banner's wrap width (inside the safe area, Story 6.14) and goes where `layoutBanner` puts it (below the top band and
   * the boss bar, 6.14).
   */
  private layoutBannerPlate(): void {
    const m = this.model;
    const k = dpr();
    const w = this.scale.width;
    const L = bannerParts(m.bannerText, m.bannerKicker, m.bannerSub, this.bannerLines);
    const maxW = bannerWrapWidth(w, this.insets, k);
    const inner = Math.max(0, maxW - 2 * BANNER_PAD_X * k);
    this.bannerKicker.setText(L.kicker);
    this.bannerText.setScale(1).setText(L.title).setColor(m.bannerColor || H1.white);
    if (this.bannerText.width > inner && this.bannerText.width > 0) this.bannerText.setScale(Math.max(MIN_TEXT_CSS_PX / BANNER_TITLE_PX, inner / this.bannerText.width));
    this.bannerSub.setWordWrapWidth(inner, true).setText(L.sub);
    const contentW = Math.max(L.kicker ? this.bannerKicker.width : 0, this.bannerText.displayWidth, L.sub ? this.bannerSub.width : 0);
    const pw = Math.min(maxW, contentW + 2 * BANNER_PAD_X * k);
    const kickH = L.kicker ? BANNER_KICKER_ROW * k : 0;
    const titleH = BANNER_TITLE_ROW * k;
    const subH = L.sub ? this.bannerSub.height + 2 * k : 0;
    const ph = BANNER_PAD_TOP * k + kickH + titleH + subH + (L.event ? BANNER_PAD_BOTTOM_EVENT : BANNER_PAD_BOTTOM) * k;
    const boss = m.bossVisible ? layoutBossBar(w, this.insets.left, this.insets.top, this.insets.right, k, this.bannerBoss) : null;
    const r = layoutBanner(w, this.scale.height, this.insets, k, pw, ph, boss, this.bannerAt);
    this.bannerPlate.place(r.x, r.y, pw, ph, k);
    let y = r.y + BANNER_PAD_TOP * k;
    if (L.kicker) this.bannerKicker.setPosition(w / 2, y + kickH / 2);
    y += kickH;
    this.bannerText.setPosition(w / 2, y + titleH / 2);
    y += titleH;
    this.bannerSub.setPosition(w / 2, y);
    this.bannerFoot.setTint(Phaser.Display.Color.HexStringToColor(m.bannerColor || H1.amber).color).setPosition(r.x + 14 * k, r.y + ph - 7 * k).setDisplaySize(Math.max(0, pw - 28 * k), 2.5 * k);
    this.shownBannerAlpha = -1; // re-apply the visibility with the new lines
  }

  /** A TV's (Story 16.6) are as large as the arrows to the survivors. */
  private rushScale(): number {
    return this.tv ? (this.tv.arrowSizePct * this.scale.height) / 100 / (ARROW_PX * this.arrowDpr) : dpr() / this.arrowDpr;
  }

  /** Red arrows on the screen edge pointing at rushing zombies that are off screen (FR30). */
  private drawRushArrows(): void {
    const m = this.model;
    const w = this.scale.width;
    const h = this.scale.height;
    const margin = ARROW_MARGIN * dpr();
    let used = 0;
    const size = this.tv ? (this.tv.arrowSizePct * h) / 100 : 0;
    for (let i = 0; i < m.rusherCount && used < this.arrows.length; i++) {
      const sx = ((m.rushers[i * 2] as number) - m.camX) * m.camZoom;
      const sy = ((m.rushers[i * 2 + 1] as number) - m.camY) * m.camZoom;
      const split = m.split?.on === true ? m.split : null; // Story 16.4: on the edge of the nearest view, when no view shows it
      if (split) {
        const x = m.rushers[i * 2] as number;
        const y = m.rushers[i * 2 + 1] as number;
        if (split.viewAt(x, y) >= 0 || !this.placer.place(split, split.nearest(x, y), x, y, size, size, size, this.arrowOut)) continue; // Story 16.6: beside the plates
      } else if (!edgeArrow(sx, sy, w, h, margin, this.arrowOut)) continue;
      (this.arrows[used++] as Phaser.GameObjects.Triangle)
        .setPosition(this.arrowOut.x, this.arrowOut.y)
        .setRotation(this.arrowOut.angle)
        .setScale(this.rushScale())
        .setVisible(true);
    }
    for (let i = used; i < this.arrows.length; i++) {
      const a = this.arrows[i] as Phaser.GameObjects.Triangle;
      if (a.visible) a.setVisible(false);
    }
  }

  /** Magazine count bottom-right and a reload bar under it (redrawn only on change). */
  private drawWeapon(): void {
    const m = this.model;
    // Story 5.15: under the hand cluster while holding (and nothing fires); Story 5.16: under the build bar (D3); Story 5.21: under the action bar.
    const hidden = m.placementActive || m.buildBar || m.repairOpen || m.voting || m.watching; // Story 6.11: under the vote's buttons too; 8.2: a waiting joiner has no weapon yet
    if (hidden !== this.shownWeaponHidden) {
      this.shownWeaponHidden = hidden;
      const a = hidden ? 0 : 1;
      this.ammoText.setAlpha(a);
      this.ammoNameText.setAlpha(a);
      this.magText.setAlpha(a);
      this.tagText.setAlpha(a);
      this.tagPlate.setAlpha(a);
      this.wpnPlate.setAlpha(a);
      this.wpnIcon.setAlpha(a);
      this.otherIcon.setAlpha(a * 0.7);
      this.otherText.setAlpha(a);
      this.otherNameText.setAlpha(a);
      this.barTrack.setAlpha(a * 0.6);
      this.barFill.setAlpha(a);
      this.reloadLabel.setAlpha(a);
    }
    // Story 5.12 (main-session decision 2026-11-23): in a build phase the swap sits above the build bar; hidden only while holding.
    const hasOther = m.otherWeaponName !== "" && !m.placementActive && !m.repairOpen && !m.voting && !m.watching && !this.pingHud.wheelOpen && this.barMode() !== BAR_OPEN; // Story 10.10: under the open Build panel; Story 8.2: nor while waiting; Story 8.7: not under the open ping wheel; Story 5.21 (D3): not under the action bar either; Story 6.11: nor in the vote
    if (hasOther !== this.shownSwapVisible) {
      this.shownSwapVisible = hasOther; // only touch the registry and objects when it changes
      this.buttons.setVisible("swap", hasOther);
      this.swapBtn.setVisible(hasOther);
    }
    const reloading = m.reloadFrac >= 0;
    const swapping = m.swapFrac >= 0;
    const progress = swapping ? m.swapFrac : m.reloadFrac;
    const reloadStep = reloading || swapping ? Math.round(progress * 50) : -1;
    const swapStep = swapping ? 1 : 0;
    if (
      m.otherWeaponName === this.shownOther &&
      m.otherAmmo === this.shownOtherAmmo &&
      swapStep === this.shownSwapStep &&
      m.weaponName === this.shownWeapon &&
      m.weaponId === this.shownWeaponId &&
      m.otherWeaponId === this.shownOtherId &&
      m.weaponLevel === this.shownLevel &&
      m.otherWeaponLevel === this.shownOtherLevel &&
      m.ammo === this.shownAmmo &&
      m.magazine === this.shownMag &&
      reloadStep === this.shownReloadStep &&
      this.scale.width === this.shownW &&
      this.scale.height === this.shownH
    ) {
      return; // nothing changed: no string building, no redraw
    }
    this.shownWeapon = m.weaponName;
    this.shownWeaponId = m.weaponId;
    this.shownOtherId = m.otherWeaponId;
    this.shownLevel = m.weaponLevel;
    this.shownOtherLevel = m.otherWeaponLevel;
    this.shownOther = m.otherWeaponName;
    this.shownOtherAmmo = m.otherAmmo;
    this.shownSwapStep = swapStep;
    this.shownAmmo = m.ammo;
    this.shownMag = m.magazine;
    this.shownReloadStep = reloadStep;
    this.shownW = this.scale.width;
    this.shownH = this.scale.height;
    this.drawWeaponPlate(hasOther, reloading, swapping, progress);
  }

  /**
   * Story 9.7a (H1): the weapon block, laid out on change only — one plate at the bottom right (≥ 206 × 46 px, wider for
   * a long name): the lightened icon, the name and its roman upgrade tag, the ammo numerals (amber under 25 %) over
   * "/ magazine", and a magazine bar that refills white with RELOAD (amber with SWAP; a flame weapon's fuel in orange).
   * The other weapon is one dim line above it: icon, name (+ tag), count.
   */
  private drawWeaponPlate(hasOther: boolean, reloading: boolean, swapping: boolean, progress: number): void {
    const m = this.model;
    const k = dpr();
    const safe = this.insets;
    const right = this.scale.width - (WPN_RIGHT_CSS + safe.right) * k;
    const bottom = this.scale.height - (AMMO_MARGIN + safe.bottom) * k;
    const H = WPN_PLATE_H * k;
    const top = bottom - H;
    const frame = hudWeaponFrame(m.weaponId, m.weaponLevel);
    const textX = (frame ? WPN_TEXT_X : HP_PLATE_PAD_X) * k;
    const nameW = this.ammoNameText.setText(m.weaponName).width;
    const tier = hudTierMark(m.weaponLevel);
    const tagW = tier === "" ? 0 : this.tagText.setText(tier).width + 8 * k;
    const melee = m.ammo < 0;
    this.ammoText.setText(melee ? "" : `${m.ammo}`);
    this.magText.setText(melee ? "" : m.fuel ? "% FUEL" : `/ ${m.magazine}`);
    const ammoW = melee ? 0 : this.ammoText.width + 4 * k + this.magText.width;
    const W = Math.max(WPN_PLATE_W * k, textX + nameW + (tagW > 0 ? 6 * k + tagW : 0) + 12 * k + ammoW + 10 * k);
    const x = right - W;
    this.wpnPlate.place(x, top, W, H, k).setVisible(true);
    if (frame) this.wpnIcon.setFrame(frame).setPosition(x + 8 * k, top + 23 * k).setDisplaySize(WPN_ICON_W * k, (WPN_ICON_W * k * WEAPON_ICON_FRAME_H) / WEAPON_ICON_FRAME_W);
    this.wpnIcon.setVisible(frame !== null);
    // review L1: a melee weapon (no ammo, no bar) centres its name row in the plate
    const nameY = top + (melee && !swapping && !reloading ? 23 : 14) * k;
    this.ammoNameText.setPosition(x + textX, nameY);
    this.tagPlate.setVisible(tagW > 0);
    this.tagText.setVisible(tagW > 0);
    if (tagW > 0) {
      const tx = x + textX + nameW + 6 * k;
      this.tagPlate.place(tx, nameY - 8 * k, tagW, 16 * k, k);
      this.tagText.setPosition(tx + tagW / 2, nameY);
    }
    const low = !melee && (m.fuel ? m.ammo < 25 : m.magazine > 0 && m.ammo / m.magazine < 0.25);
    this.magText.setPosition(x + W - 10 * k, top + 16 * k);
    this.ammoText.setColor(low ? H1.amber : H1.white).setPosition(x + W - 14 * k - this.magText.width, top + 15 * k);
    // the bar under the name: the magazine (or fuel), or the reload / swap progress with its word at the right
    const status = swapping ? "SWAP" : reloading ? "RELOAD" : "";
    this.reloadLabel.setText(status).setPosition(x + W - 10 * k, top + 35 * k).setVisible(status !== "");
    const bx = x + textX;
    const by = top + 33 * k;
    const bw = Math.max(0, W - textX - (status !== "" ? this.reloadLabel.width + 16 * k : 10 * k));
    const bh = 4 * k;
    const bar = status !== "" || !melee;
    this.barTrack.setVisible(bar);
    this.barFill.setVisible(bar);
    if (bar) {
      const fill = swapping || reloading ? progress : m.fuel ? m.ammo / 100 : m.magazine > 0 ? m.ammo / m.magazine : 0;
      const colour = swapping ? SWAP_BAR_COLOR : reloading ? H1_WHITE_TINT : m.fuel ? FUEL_BAR_COLOR : MAG_BAR_COLOR;
      this.barTrack.setPosition(bx, by).setDisplaySize(bw, bh);
      this.barFill
        .setTint(colour)
        .setPosition(bx, by)
        .setDisplaySize(Math.max(0, Math.min(1, fill)) * bw, bh);
    }
    // the other weapon: one dim line above the plate (right-aligned: count, name + tag, icon)
    const otherCount = m.otherAmmo < 0 ? "" : m.otherFuel ? `${m.otherAmmo}%` : `${m.otherAmmo} / ${m.otherMag}`;
    const oy = top - 12 * k;
    this.otherText.setText(hasOther ? otherCount : "").setPosition(right - 6 * k, oy);
    const otier = hudTierMark(m.otherWeaponLevel);
    const nameRight = right - 6 * k - (this.otherText.width > 0 ? this.otherText.width + 8 * k : 0);
    this.otherNameText.setText(hasOther ? (otier === "" ? m.otherWeaponName : `${m.otherWeaponName} ${otier}`) : "").setPosition(nameRight, oy);
    const oframe = hasOther ? hudWeaponFrame(m.otherWeaponId, m.otherWeaponLevel) : null;
    if (oframe) this.otherIcon.setFrame(oframe).setPosition(nameRight - this.otherNameText.width - 8 * k, oy).setDisplaySize(36 * k, (36 * k * WEAPON_ICON_FRAME_H) / WEAPON_ICON_FRAME_W);
    this.otherIcon.setVisible(oframe !== null);
    // Story 9.7d R3: the block (plate + the other weapon's line above it) the notice lane keeps clear of
    const lineL = hasOther ? nameRight - this.otherNameText.width - 8 * k - (oframe ? 36 * k : 0) : x;
    const lineT = hasOther ? oy - 12 * k : top;
    this.wpnRect.x = Math.min(x, lineL);
    this.wpnRect.y = lineT;
    this.wpnRect.w = right - this.wpnRect.x;
    this.wpnRect.h = bottom - lineT;
  }

  private drawStick(touch: StickTouch | null, base: Phaser.GameObjects.Arc, knob: Phaser.GameObjects.Arc): void {
    if (!touch) {
      base.setVisible(false);
      knob.setVisible(false);
      return;
    }
    const r = this.sticks.radius;
    let dx = touch.x - touch.originX;
    let dy = touch.y - touch.originY;
    const d = Math.hypot(dx, dy);
    if (d > r) {
      dx = (dx / d) * r; // knob drawn clamped on the ring
      dy = (dy / d) * r;
    }
    base.setPosition(touch.originX, touch.originY).setVisible(true);
    knob.setPosition(touch.originX + dx, touch.originY + dy).setVisible(true);
  }
}

/** Story 9.7a: `c` moved `m` of the way to its own grey (the page's `hpColor(frac, mute)`). */
function muteColor(c: number, m: number): number {
  const r = (c >> 16) & 0xff;
  const g = (c >> 8) & 0xff;
  const b = c & 0xff;
  const grey = (r + g + b) / 3;
  const f = (v: number): number => Math.round(v + (grey - v) * m);
  return (f(r) << 16) | (f(g) << 8) | f(b);
}

/** Story 5.26: a building tile shows an Image (its build icon, else its world-art frame), not the turret/plank Graphics. */
function hasBarImage(type: string): boolean {
  return buildIconFrame(type) !== null || buildingFrame(type) !== null;
}
