import { describe, expect, it } from "vitest";
import { ACTION_IDS, layoutActionBar, newActionBarLayout } from "./actionBar";
import { PANEL_CELLS, layoutBuildCluster, layoutBuildPanel, newBuildClusterLayout, newBuildPanelLayout, readyClearLeft, readyLeftX } from "./buildBar";
import { CENTRE_CLEAR_CSS_PX, layoutRightButtons, layoutRowAboveCluster, newRightButtonsLayout, rectCentreGap } from "./consumableButton";
import { layoutHandCluster, newHandLayout } from "./handCluster";
import { layoutUndoChip } from "./undoChip";
import { bossBarHidden, layoutBossBanner, layoutBossBar } from "./bossBar";
import { hudFrameCssSize } from "../render/city/hudWarnArt";
import { DANGER_BUTTON_GAP_CSS_PX, MARKER_MARGIN_CSS_PX, PANEL_SCALE, newDangerPlace, placeAttackPlate, placeDangerPanel } from "./dangerPanel";
import { bossMarker } from "../render/bossMarker";
import { AMMO_MARGIN, NOTICE_WRAP_FRAC, noticeWaits, NOTICE_GAP_CSS_PX, NOTICE_MIN_SCALE, NOTICE_TEXT_CSS_PX, WPN_PLATE_H, WPN_PLATE_W, WPN_RIGHT_CSS, layoutNoticeLane, newNoticePlace } from "./noticeLane";
import { BOSS_STATE } from "@topdown/shared";
import { EVENT_ARROW_MAX_BEARING_ERR_RAD, eventArrowDrawnRect, newWaveControlRects, placeEventArrow, waveControlRects } from "../render/eventArrow";
import { LOOT_FOUND_MINE } from "../render/lootBagCue";
import { WIDEST_LOOT_LINE, hudBandTop, layoutLootLine, layoutPingButton } from "./hudTopLayout";
import { HP_GEAR_ROW_CSS_PX, fitLootText, lootLineWaits, hpGearBelow, hpGearRowCss, hpPlateBesideCss, reportHpGearBelow } from "./hudTopLayout";
import { layoutPingWheel, newPingChipRects } from "./pingWheel";
import { BANNER_TEXT_PX, HP_ROW_RESERVE_CSS_PX, LINE_HEIGHT, WAVE_PLATE_PAD_Y, WIDEST_WAVE_LINE, WIDEST_WAVE_LINE_COMPACT, fitWaveText, bannerWrapWidth, hudLive, layoutBanner, layoutHpBar, layoutHpBlock, layoutMoneyLine, layoutWaveLine, placeWaveText, reportHpPlateWidth } from "./hudTopLayout";
import { waveLine } from "./hudModel";
import { EVENT_ARROW_CSS_PX } from "../render/EventView";
import { PAIR_GAP_CSS_PX, createPairHold, placeSecondEventArrow } from "../render/eventArrowPair";
import { layoutEvacVote } from "../ui/voteModel"; // its CSS twin is cross-checked in tools/checks/evacVoteCss.test.ts
import { HELD_CHIPS, leaveRect } from "../ui/connectionModel"; // its CSS twin is cross-checked in tools/checks/heldChipsCss.test.ts
import { BOSS_BAR_GAP_CSS_PX, BOSS_BAR_NAME_CSS_PX, MENU_BUTTON_CSS_PX, MENU_BUTTON_INSET_CSS_PX, READY_BUTTON_BOTTOM_CSS_PX, READY_BUTTON_H_CSS_PX, READY_BUTTON_W_CSS_PX } from "../ui/sizes";

/**
 * EPIC 6 BRIEF line 31 — THE ONE HUD LAYOUT TEST (created by Story 6.3). Every on-screen control, in
 * every HUD mode, at 568 × 320 and 640 × 360 with safe-area insets 44 (sides) / 21 (bottom):
 * no two pressable controls overlap, all inside the safe area, every one keeps 48 px clear of the
 * survivor at the screen centre, and none is centred in the move-stick (left) half — beyond the
 * Epic 5 as-built baseline below.
 *
 * Epic 6 stories ADD their HUD here (6.5 boss bar, 6.8 event banners and markers' edge arrows,
 * 6.11 vote panel, 8.7 pings): add a rect to the mode it shows in. Don't check layout story by story.
 *
 * Baseline (Stories 5.15–5.21 as built and approved, kept by brief 27): on these small screens Ready
 * (centred since Story 9.7a; 40 px left of centre before), the build bar's first tiles, the hand cluster's ⟳ / item chip / ↶ and the
 * action bar's Move / Upgrade come within 48 px of the centre or sit in the left half. 6.3 lists
 * them exactly (`KNOWN_LIST`) and marked them OPEN FOR DESIGNER; no overlap, nothing off the safe area.
 */
interface Box {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

const SIZES: readonly [number, number][] = [
  [568, 320],
  [640, 360],
];
/** The usual insets (sides 44, bottom 21, no top). Story 10.5 (AC 4) swaps in TOP_INSET for its 47 px top cases. */
type Inset = { readonly left: number; readonly right: number; readonly top: number; readonly bottom: number };
const BASE_INSET: Inset = { left: 44, right: 44, top: 0, bottom: 21 };
/**
 * Story 10.5 (AC 4, epic Q4; decision 10.5-B5): a top inset (a top notch, a status bar over an installed app, an iPad)
 * with the usual side and bottom insets: 47 px at 844 × 390, 20 px at 568 × 320 (568-wide iPhones have no top inset in
 * landscape; with 47 px the band left above the survivor's 48 px is 65 px, and the HP block + boss bar need 71).
 */
const TOP_CASES: readonly { w: number; h: number; inset: Inset }[] = [
  { w: 568, h: 320, inset: { left: 44, right: 44, top: 20, bottom: 21 } },
  { w: 844, h: 390, inset: { left: 44, right: 44, top: 47, bottom: 21 } },
];
let INSET: Inset = BASE_INSET;
/** Runs `fn` with `inset` as the test's INSET (every helper reads it), then puts the usual insets back. */
function withInset(inset: Inset, fn: () => void): void {
  INSET = inset;
  try {
    fn();
  } finally {
    INSET = BASE_INSET;
  }
}
const K = 1; // CSS px (the layouts scale every number by dpr alike)

/** ☰ (Story 2.11, HudScene › layoutMenuButton): top right inside the safe area. */
function menu(w: number): Box {
  const s = MENU_BUTTON_CSS_PX * K;
  return { id: "menu", x: w - (MENU_BUTTON_INSET_CSS_PX + INSET.right) * K - s, y: (MENU_BUTTON_INSET_CSS_PX + hudBandTop(INSET.top)) * K, w: s, h: s };
}

/** Story 6.5: the boss bar block (name + HP bar), HudScene › BossHud via `layoutBossBar`. */
function bossBar(w: number): Box {
  const l = layoutBossBar(w, INSET.left, INSET.top, INSET.right, K, { x: 0, y: 0, w: 0, h: 0, barY: 0, barH: 0 });
  return { id: "boss_bar", x: l.x, y: l.y, w: l.w, h: l.h };
}

/**
 * Story 8.1: the held chips' box from `connectionModel.ts › HELD_CHIPS` (review L4: its CSS twin
 * `.held-chips` / `.held-chip` in overlay.css is cross-checked in tools/checks/heldChipsCss.test.ts;
 * ≤ 3 rows: 3 teammates). Top left under the money line: the top right is full of buttons on these
 * small screens; the chips aren't pressable (pointer-events: none).
 */
function heldChipsBox(): Box {
  // Story 9.7d Q1: the CSS adds --hud-gear-row (the gear row's height while it shows under the HP bar)
  return { id: "held_chips", x: INSET.left + HELD_CHIPS.leftPx, y: hudBandTop(INSET.top) + HELD_CHIPS.topPx + hpGearRowCss(), w: HELD_CHIPS.maxWidthPx, h: 3 * HELD_CHIPS.rowPx };
}

/** Story 8.7 (AC 2): the ping button, left of ☰ (HudScene draws it from `layoutPingButton`). */
function pingBtn(w: number): Box {
  return { id: "ping", ...layoutPingButton(w, INSET, K, { x: 0, y: 0, w: 0, h: 0 }) };
}
/** Story 8.7 (AC 3, B5): the open wheel's four chips (HudScene draws and hit-tests them from `layoutPingWheel`). */
function pingChips(w: number, h: number, column = false): Box[] {
  return layoutPingWheel(w, INSET, K, newPingChipRects(), column, h).map((r, i) => ({ id: `ping_chip${i}`, ...r }));
}

/** Every mode's pressable controls. */
function modes(w: number, h: number): Record<string, Box[]> {
  // Story 10.10 (BU-1 = B): the closed Build cluster (quick tile + Build + Shop chip; BU-3's short list uses the same
  // two tile spots) and the open 3 × 3 panel (cells 0–7 + Close on Build's spot).
  const cl = layoutBuildCluster(w, h, INSET.right, INSET.bottom, K, newBuildClusterLayout());
  const pn = layoutBuildPanel(w, h, INSET.right, INSET.bottom, K, newBuildPanelLayout(), INSET.top);
  const cluster: Box[] = [
    { id: "quick", x: cl.quickX, y: cl.quickY, w: cl.tile, h: cl.tile },
    { id: "build", x: cl.buildX, y: cl.buildY, w: cl.tile, h: cl.tile },
    { id: "shopchip", x: cl.chipX, y: cl.chipY, w: cl.chip, h: cl.chip },
  ];
  const cells: Box[] = Array.from({ length: PANEL_CELLS }, (_, s) => ({ id: s === PANEL_CELLS - 1 ? "build" : `ptile${s}`, x: pn.x[s] as number, y: pn.y[s] as number, w: pn.tile, h: pn.tile })); // the 9th cell is Close (the `build` button)
  const wave = layoutRightButtons(w, h, INSET.right, INSET.bottom, K, false, 0, 0, newRightButtonsLayout());
  const row = layoutRowAboveCluster(w, h, INSET.right, INSET.bottom, K, cl.top, cl.right, newRightButtonsLayout(), INSET.top); // Story 10.5: as HudScene passes it
  const rw = READY_BUTTON_W_CSS_PX * K;
  const rh = READY_BUTTON_H_CSS_PX * K;
  const ready: Box = { id: "ready", x: readyLeftX(w, rw, readyClearLeft(pn), K), y: h - (READY_BUTTON_BOTTOM_CSS_PX + INSET.bottom) * K - rh, w: rw, h: rh };
  const undoBar = layoutUndoChip(w, h, INSET.right, INSET.bottom, K, { x: 0, y: 0, size: 0 });
  const undoHand = layoutUndoChip(w, h, INSET.right, INSET.bottom, K, { x: 0, y: 0, size: 0 });
  const hand = layoutHandCluster(w, h, INSET.right, INSET.bottom, K, newHandLayout(), INSET.top);
  const act = layoutActionBar(w, h, INSET.right, INSET.bottom, K, ACTION_IDS.map(() => true), newActionBarLayout());
  const sq = (id: string, x: number, y: number, s: number): Box => ({ id, x, y, w: s, h: s });
  return {
    // Story 6.5: the boss bar (top centre, shown in a wave while the Behemoth walks).
    // Story 8.7: the ping button shows in wave, build and vote (and while downed); never holding, with a building
    // selected (the action bar: decision 8.7 B9) or reconnecting.
    wave: [menu(w), pingBtn(w), sq("swap", wave.swapX, wave.swapY, wave.size), sq("consumable", wave.consX, wave.consY, wave.size), bossBar(w)],
    build: [menu(w), pingBtn(w), ...cluster, ready, sq("consumable", row.consX, row.consY, row.size), sq("swap", row.swapX, row.swapY, row.size), sq("undo", undoBar.x, undoBar.y, undoBar.size)],
    // Story 10.10 (BU-3): 1–2 unlocked types — the tiles on the quick tile's and Build's spots, the Shop chip, no panel.
    build_short: [menu(w), pingBtn(w), { ...(cluster[0] as Box), id: "quick" }, { ...(cluster[1] as Box), id: "quick2" }, cluster[2] as Box, ready, sq("consumable", row.consX, row.consY, row.size), sq("swap", row.swapX, row.swapY, row.size), sq("undo", undoBar.x, undoBar.y, undoBar.size)],
    // Story 10.10 (AC 5): the panel open — the cells and Close; 5.12's row and ↶ hide under its card; Ready stays.
    build_open: [menu(w), pingBtn(w), ...cells, ready],
    // Story 8.7 (B5 amended, designer 2026-11-25): the wheel open — swap and the build bar hide; quick-use STAYS, so
    // the chips stand in one column (wave, build); in the vote (no quick-use) they are the 2 × 2 block.
    ping_wheel_wave: [menu(w), pingBtn(w), ...pingChips(w, h, true), sq("consumable", wave.consX, wave.consY, wave.size), bossBar(w)],
    ping_wheel_build: [menu(w), pingBtn(w), ...pingChips(w, h, true), ready, sq("undo", undoBar.x, undoBar.y, undoBar.size), sq("consumable", row.consX, row.consY, row.size)],
    ping_wheel_vote: (() => {
      const v = layoutEvacVote(w, h, INSET.bottom);
      return [menu(w), pingBtn(w), ...pingChips(w, h), { id: "vote_extract", ...v.extract }, { id: "vote_stay", ...v.stay }];
    })(),
    holding: [
      menu(w),
      sq("place", hand.place.x, hand.place.y, hand.place.size),
      sq("rotate", hand.rotate.x, hand.rotate.y, hand.rotate.size),
      sq("cancel", hand.cancel.x, hand.cancel.y, hand.cancel.size),
      { id: "chip", x: hand.chip.x, y: hand.chip.y, w: hand.chip.w, h: hand.chip.h },
      sq("undo", undoHand.x, undoHand.y, undoHand.size),
    ],
    // Story 8.1 (D2, D4): the reconnecting / seat-kept panel is modal (it covers the HUD): its one control, Leave.
    reconnecting: [{ id: "link_leave", ...leaveRect(w, h, INSET.right, INSET.bottom) }],
    // Story 8.2 (J4): a waiting late joiner has only ☰ (no ping button: Story 8.7 P4).
    waiting: [menu(w)],
    // Story 6.11 (EX1): the evacuation vote — the HUD's ☰ and the two buttons (the chips and ring are not pressable).
    vote: (() => {
      const v = layoutEvacVote(w, h, INSET.bottom);
      return [menu(w), pingBtn(w), { id: "vote_extract", ...v.extract }, { id: "vote_stay", ...v.stay }];
    })(),
    selected: [menu(w), ...act.rects.filter((r) => r.visible).map((r, i) => ({ id: `action_${ACTION_IDS[i]}`, x: r.x, y: r.y, w: r.w, h: r.h }))],
  };
}

const overlaps = (a: Box, b: Box): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/**
 * Every rule break of a layout, keyed by size, mode, control and rule, with its measure: the gap to
 * the centre (px) for "within 48 px of the centre", how far left of the centre line its middle is
 * (px) for "in the move-stick half", 1 for an overlap or leaving the safe area.
 */
function violations(w: number, h: number): Map<string, number> {
  const out = new Map<string, number>();
  for (const [mode, boxes] of Object.entries(modes(w, h))) {
    for (const b of boxes) {
      if (b.x < INSET.left * K - 1e-6 || b.x + b.w > w - INSET.right * K + 1e-6 || b.y < INSET.top * K - 1e-6 || b.y + b.h > h - INSET.bottom * K + 1e-6) out.set(`${w}x${h} ${mode} ${b.id}: outside the safe area`, 1);
      const gap = rectCentreGap(b.x, b.y, b.w, b.h, w / 2, h / 2);
      if (gap < CENTRE_CLEAR_CSS_PX * K - 1e-6) out.set(`${w}x${h} ${mode} ${b.id}: within 48 px of the centre`, gap);
      if (b.x + b.w / 2 < w / 2) out.set(`${w}x${h} ${mode} ${b.id}: in the move-stick half`, w / 2 - (b.x + b.w / 2));
    }
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i] as Box;
        const b = boxes[j] as Box;
        if (overlaps(a, b)) out.set(`${w}x${h} ${mode} ${a.id} overlaps ${b.id}`, 1);
      }
    }
  }
  return out;
}

/** Review M2: a baseline control may not get worse: its centre gap may not shrink, its move-half offset may not grow (px). */
const TOLERANCE_PX = 0.5;

/**
 * The Epic 5 HUD AS BUILT (designer-approved layouts, brief 27: Epic 6 doesn't move them) breaks the
 * brief-31 rules in exactly these places at these sizes (with the as-built gap or offset in px). 6.3 records them as the baseline (OPEN FOR
 * DESIGNER); the test fails on ANY other break, so a new control (boss bar, vote panel, banners,
 * arrows) must come in clean, and fixing one of these means deleting its line.
 */
const KNOWN_LIST: [string, number][] = [
  // Story 10.10: the 4 × 2 grid's "568x320 build tile0 / tile1" and "640x360 build tile0" lines are gone (the Build
  // cluster and panel keep the survivor's 48 px), and Ready came back toward 40 px left of centre (was 120 / 84; now 46 / 40). Re-review 1: ↶'s one spot (above ⟳, both modes) removed the "568x320 holding undo: in the move-stick half" line too.
  ["568x320 build ready: in the move-stick half", 46],
  ["568x320 build_short ready: in the move-stick half", 46],
  ["568x320 build_open ready: in the move-stick half", 46],
  ["568x320 holding rotate: within 48 px of the centre", 35.23],
  ["568x320 holding chip: within 48 px of the centre", 41.19],
  ["568x320 selected action_move: within 48 px of the centre", 36.06],
  ["568x320 selected action_move: in the move-stick half", 73],
  ["568x320 selected action_upgrade: within 48 px of the centre", 12],
  ["640x360 build ready: in the move-stick half", 40],
  ["640x360 build_short ready: in the move-stick half", 40],
  ["640x360 build_open ready: in the move-stick half", 40],
  ["640x360 holding chip: within 48 px of the centre", 45.18],
  ["640x360 selected action_move: within 48 px of the centre", 19],
  ["640x360 selected action_move: in the move-stick half", 37],
  ["640x360 selected action_upgrade: within 48 px of the centre", 21.47],
  // Story 6.11 (EX1 as picked: EXTRACT left of the ring) — designer decision 6.11 B1 "K: keep EX1". In a vote the
  // sticks are hidden, input is neutral and the server is frozen (D4); an accidental Extract is the
  // silent default and can be changed (D2).
  ["568x320 vote vote_extract: in the move-stick half", 118],
  ["640x360 vote vote_extract: in the move-stick half", 118],
  // Story 8.7: the same baseline lines in the open-wheel modes (the wheel leaves Ready and the vote buttons where they are).
  ["568x320 ping_wheel_build ready: in the move-stick half", 46],
  ["640x360 ping_wheel_build ready: in the move-stick half", 40],
  ["568x320 ping_wheel_vote vote_extract: in the move-stick half", 118],
  ["640x360 ping_wheel_vote vote_extract: in the move-stick half", 118],
];
const KNOWN_AS_BUILT = new Map<string, number>(KNOWN_LIST);

/**
 * Story 10.10 re-review 2: the one layout where the closed cluster cannot fit at all — 568 × 320 with 44/21 side / bottom
 * insets AND a 20 px top inset (no phone has a landscape top inset at that size): between ping (bottom 80; 72 since
 * Story 10.5's B5) and ↶'s one spot (top 129) there are 49 px (57) for the 64 px row, so it would overlap one of them. Only
 * its open panel is checked (review 7's case). Story 10.5 reuses this entry for its 568 × 320 + 20 px case (B5).
 */
const CLOSED_INFEASIBLE = new Set(["568x320 44/21/20"]);
/** Those modes' overlaps of 5.12's row (quick-use, swap) with ↶, the closed-cluster case above. */
const closedRowOverlap = (k: string): boolean => /^\d+x\d+ (build|build_short|ping_wheel_build) (consumable overlaps undo|swap overlaps undo|undo overlaps consumable|undo overlaps swap)$/.test(k);

/** Every mode at one size: controls listed, nothing breaks a rule beyond the as-built baseline (which may not get worse). */
function checkModes(w: number, h: number): void {
  const m = modes(w, h);
  for (const [mode, boxes] of Object.entries(m)) expect(boxes.length, mode).toBeGreaterThanOrEqual(mode === "reconnecting" || mode === "waiting" ? 1 : 3); // liveness (8.1's modal panel has one control; 8.2's waiting joiner only ☰)
  const v = violations(w, h);
  expect([...v.keys()].filter((x) => !KNOWN_AS_BUILT.has(x)), "new HUD layout breaks").toEqual([]);
  for (const [k, now] of v) {
    const was = KNOWN_AS_BUILT.get(k) as number;
    if (k.endsWith("of the centre")) expect(now, `${k}: moved closer to the survivor`).toBeGreaterThanOrEqual(was - TOLERANCE_PX);
    else expect(now, `${k}: moved further into the move-stick half`).toBeLessThanOrEqual(was + TOLERANCE_PX);
  }
  expect([...KNOWN_AS_BUILT.keys()].filter((x) => x.startsWith(`${w}x${h} `) && !v.has(x)), "a baseline line no longer happens: delete it").toEqual([]);
}

/**
 * Story 9.7a (H1): the HP plate grows (status chip, gear icons) and the wave plate keeps a band gap right of it as drawn
 * now: at every plate width from the 204 px minimum to the widest reserve the two never overlap and stay in the safe
 * area. Returns the wave line's fit scale for a `textW` px plate at that width (callers log / check it).
 */
function checkLivePlate(w: number, liveW: number, textW: number): number {
  const before = hudLive.hpPlateW;
  try {
    reportHpPlateWidth(liveW);
    const hp: Box = { ...layoutHpBar(INSET, K, { x: 0, y: 0, w: 0, h: 0 }), id: `hp_plate ${liveW}px` };
    const wave: Box = { ...layoutWaveLine(w, INSET, K, { x: 0, y: 0, w: 0, h: 0 }), id: "wave_line" };
    if (wave.w > 0) expect(overlaps(hp, wave), `${w}: ${hp.id} overlaps the wave plate`).toBe(false);
    expect(wave.x + wave.w, "the wave plate ends before ping").toBeLessThanOrEqual(w - INSET.right * K + 1e-6);
    const at = fitWaveText(w, INSET, K, textW, textW * 0.7, { x: 0, scale: 1, compact: false });
    const drawnW = (at.compact ? textW * 0.7 : textW) * at.scale;
    expect(at.x - drawnW / 2, "the drawn wave plate starts right of the HP plate").toBeGreaterThanOrEqual(hp.x + hp.w - 1e-6);
    return at.scale;
  } finally {
    reportHpPlateWidth(before);
  }
}

/** Story 6.14: the top band (HP plate, money, wave line, boss bar, ☰, banners, the boss arrival banner) at one size. */
function checkTopBand(w: number, h: number, withBoss = true): void {
  const r0 = (): Box => ({ id: "", x: 0, y: 0, w: 0, h: 0 });
  // Story 9.7a (H1): one HP plate (the old bar + HP row: the gear icons now sit at its right end), at its usual width;
  // `checkLivePlate` sweeps its growth.
  const top: Box[] = [
    menu(w),
    { ...layoutHpBar(INSET, K, r0()), id: "hp_plate" },
    { ...layoutMoneyLine(INSET, K, r0()), id: "money_line" },
    { ...layoutWaveLine(w, INSET, K, r0()), id: "wave_line" },
  ];
  for (let live = 0; live <= HP_ROW_RESERVE_CSS_PX + 2; live += 2) for (const textW of [180, 300]) checkLivePlate(w, live, textW);
  const boss = bossBar(w);
  const inSafe = (b: Box): void => {
    expect(b.x, `${b.id} left`).toBeGreaterThanOrEqual(INSET.left * K - 1e-6);
    expect(b.x + b.w, `${b.id} right`).toBeLessThanOrEqual(w - INSET.right * K + 1e-6);
    expect(b.y, `${b.id} top`).toBeGreaterThanOrEqual(INSET.top * K - 1e-6);
    expect(b.y + b.h, `${b.id} bottom`).toBeLessThanOrEqual(h - INSET.bottom * K + 1e-6);
  };
  const apart = (list: Box[]): void => {
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) expect(overlaps(list[i]!, list[j]!), `${w}x${h}: ${list[i]!.id} overlaps ${list[j]!.id}`).toBe(false);
  };
  // Story 9.7d Q1: `withBoss` false = the gear row under the HP bar, which never shows with the Behemoth (HudScene keeps
  // the gear beside while the boss is on: its bar and P1 banner keep their place and size)
  const bossL = withBoss ? [boss] : [];
  for (const b of [...top, ...bossL]) inSafe(b);
  apart([...top, ...bossL]);
  if (withBoss) expect(boss.y + boss.h, "the boss bar stays in the upper third").toBeLessThan(h / 3);
  // The drawn wave text (a 10-wave line, an endless line, the widest one) stays inside its rect.
  // Story 9.7a: widths are the H1 wave PLATE (Oswald text + 24 px pads + the 14 px separator): a usual wave line ~190 px,
  // the widest ("WAVE 999 | ENDLESS · ZOMBIES 9999") 291.5 px measured in Chromium (Oswald 600 / 500, 2026-11-29).
  const wave = top[3]!;
  // Story 8.7 (B3): beside the ping button a line that would drop under 11 px is drawn compact ("Wave 12 · 350 left").
  // Its width here: the full width × the compact/full length ratio of the widest strings (same font, same digits).
  const ratio = WIDEST_WAVE_LINE_COMPACT.length / WIDEST_WAVE_LINE.length;
  for (const textW of [150, 200, 292]) {
    const at = fitWaveText(w, INSET, K, textW, textW * ratio, { x: 0, scale: 1, compact: false });
    const drawnW = at.compact ? textW * ratio : textW;
    expect(at.x - (drawnW * at.scale) / 2, `wave text ${textW} px: left`).toBeGreaterThanOrEqual(wave.x - 1e-6);
    expect(at.x + (drawnW * at.scale) / 2, `wave text ${textW} px: right`).toBeLessThanOrEqual(wave.x + wave.w + 1e-6);
    expect(at.scale, "the wave line never under 11 px (16 px × 11/16)").toBeGreaterThanOrEqual(11 / 16);
    if (w >= 640) expect(at.compact, `${w} px: the full line fits`).toBe(false);
  }
  expect(placeWaveText(w, INSET, K, 150, { x: 0, scale: 1 }).scale, "a usual line needs no compact form").toBeGreaterThan(0.85);
  expect(waveLine({ wave: 10, remaining: 400, buildSecs: -1, endless: false, voting: false }).length).toBeLessThan(WIDEST_WAVE_LINE.length);
  // Banners: short / wide / the wrap width, 1–3 lines, with and without the boss bar.
  const wrap = bannerWrapWidth(w, INSET, K);
  let banners = 0;
  for (const textW of [90, 240, wrap]) {
    for (const lines of [1, 2, 3]) {
      for (const shown of withBoss ? [false, true] : [false]) {
        const r = layoutBanner(w, h, INSET, K, textW, lines * BANNER_TEXT_PX * LINE_HEIGHT * K, shown ? boss : null, r0());
        const b: Box = { ...r, id: `banner ${Math.round(textW)}px × ${lines}${shown ? " + boss" : ""}` };
        inSafe(b);
        apart([...top, ...(shown ? [boss] : []), b]);
        banners++;
      }
    }
  }
  expect(banners).toBe(withBoss ? 18 : 9);
  if (!withBoss) return;
  // The boss arrival banner (P1 "THE BEHEMOTH", BossHud): under the boss bar (or, on a short screen, in its place
  // while the bar is hidden), clear of the whole top band, and ≥ 48 px from the survivor (review M2, brief 31).
  // review R7: also under a 20 px top inset (a notch or status bar on top)
  for (const insetTop of [INSET.top, 20]) {
    const ab = layoutBossBanner(w, h, INSET.left, insetTop, INSET.right, K, hudFrameCssSize("banner"), { x: 0, y: 0, w: 0, h: 0, barY: 0, barH: 0 });
    const arrival: Box = { x: ab.x, y: ab.y, w: ab.w, h: ab.h, id: `boss_arrival_banner (top inset ${insetTop})` };
    expect(arrival.y, "below the top inset").toBeGreaterThanOrEqual(insetTop * K - 1e-6);
    inSafe(arrival);
    if (insetTop === INSET.top) apart([...top, ...(ab.overBar ? [] : [boss]), arrival]);
    expect(rectCentreGap(arrival.x, arrival.y, arrival.w, arrival.h, w / 2, h / 2), `${w}x${h} inset ${insetTop}: the arrival banner keeps the survivor's 48 px`).toBeGreaterThanOrEqual(CENTRE_CLEAR_CSS_PX * K - 1e-6);
    // the plate's words stay readable: it reads "THE BEHEMOTH" in 34 px Oswald 700 at full size, and at the floor
    // (35 % of its art) that's ≥ 11.9 px caps: at least the boss bar's own name (BOSS_BAR_NAME_CSS_PX, 11 px). The
    // tightest case is 568 × 320 under a 20 px top inset (41 %); without the inset every size keeps ≥ 60 %.
    expect(ab.w, "still readable").toBeGreaterThanOrEqual(hudFrameCssSize("banner").w * (insetTop === 0 ? 0.6 : 0.35) * K - 1e-6);
    expect(34 * (ab.w / hudFrameCssSize("banner").w)).toBeGreaterThanOrEqual(BOSS_BAR_NAME_CSS_PX);
  }
  // review R6: the bar hides only while the banner shows in its place
  expect(bossBarHidden(true, true, true)).toBe(true);
  expect(bossBarHidden(true, true, false)).toBe(false);
  expect(bossBarHidden(true, false, true)).toBe(false);
  expect(bossBarHidden(false, false, false)).toBe(true);
}

/** Story 7.12: the loot line keeps off the top band and inside the safe area at one size. */
function checkLootLine(w: number, h: number, withBoss = true): void {
  const r0 = (): Box => ({ id: "", x: 0, y: 0, w: 0, h: 0 });
  const band: Box[] = [
    menu(w),
    { ...layoutHpBlock(INSET, K, r0()), id: "hp_block" },
    { ...layoutMoneyLine(INSET, K, r0()), id: "money_line" },
    { ...layoutWaveLine(w, INSET, K, r0()), id: "wave_line" },
    bossBar(w),
  ];
  // 18 px bold system-ui: ≈ 10 px per ordinary character, 17 px per "W" (Chromium measures less)
  const widths = [{ t: LOOT_FOUND_MINE, px: 95 }, { t: "Ana found a bag!", px: 150 }, { t: WIDEST_LOOT_LINE, px: 16 * 17 + 13 * 10 }];
  for (const [{ t, px }, shown] of widths.flatMap((x) => (withBoss ? ([[x, false], [x, true]] as const) : ([[x, false]] as const)))) {
    const r = layoutLootLine(w, INSET, K, px * K, { x: 0, y: 0, w: 0, h: 0, scale: 1 }, shown ? band[4]! : null, h);
    const b: Box = { id: `loot line "${t}"${shown ? " (boss bar)" : ""}`, x: r.x, y: r.y, w: r.w, h: r.h };
    const others = shown ? band : band.slice(0, 4);
    expect(b.x, `${b.id} left`).toBeGreaterThanOrEqual(INSET.left * K - 1e-6);
    expect(b.x + b.w, `${b.id} right`).toBeLessThanOrEqual(w - INSET.right * K + 1e-6);
    expect(b.y + b.h, `${b.id} bottom`).toBeLessThanOrEqual(h - INSET.bottom * K + 1e-6);
    for (const o of others) expect(overlaps(b, o), `${w}x${h}: ${b.id} overlaps ${o.id}`).toBe(false);
    expect(rectCentreGap(b.x, b.y, b.w, b.h, w / 2, h / 2), `${b.id}: keeps the survivor's 48 px`).toBeGreaterThanOrEqual(CENTRE_CLEAR_CSS_PX * K - 1e-6);
    expect(18 * r.scale, `${b.id}: text ≥ 11 px`).toBeGreaterThanOrEqual(11);
    if (px <= 150 && !shown) expect(r.scale).toBe(1);
  }
}

describe("ONE HUD LAYOUT TEST (EPIC 6 BRIEF line 31)", () => {
  for (const [w, h] of SIZES) {
    it(`${w} × ${h}: every mode's controls are listed, and nothing breaks a rule beyond the as-built baseline (which may not get worse)`, () => checkModes(w, h));
  }

  it("the baseline holds no overlap and nothing outside the safe area (only the centre gap and the move-stick half)", () => {
    for (const x of KNOWN_AS_BUILT.keys()) expect(x).toMatch(/: (within 48 px of the centre|in the move-stick half)$/);
  });

  it("Story 8.1: the held-teammate chips (CSS .held-chips: top left under the money line, ≤ 3 rows of 20 px, ≤ 170 px wide) overlap no control or HUD text block of any mode and keep 48 px clear of the survivor", () => {
    for (const [w, h] of SIZES) {
      const chips = heldChipsBox();
      for (const [mode, boxes] of Object.entries(modes(w, h))) {
        if (mode === "reconnecting") continue; // modal: covers everything
        for (const b of boxes) expect(overlaps(chips, b), `${w}x${h} ${mode} ${b.id}`).toBe(false);
      }
      const money = layoutMoneyLine(INSET, K, { x: 0, y: 0, w: 0, h: 0 });
      expect(chips.y).toBeGreaterThanOrEqual(money.y + money.h); // under the HP block and the money line
      expect(chips.x + chips.w).toBeLessThanOrEqual(w - INSET.right);
      expect(rectCentreGap(chips.x, chips.y, chips.w, chips.h, w / 2, h / 2)).toBeGreaterThanOrEqual(CENTRE_CLEAR_CSS_PX); // clear of the survivor
    }
  });

  it("the baseline measures are recorded (no NaN)", () => {
    for (const [k, v] of KNOWN_AS_BUILT) expect(Number.isFinite(v), k).toBe(true);
  });

  it("Story 6.11 (T4, review L1): the vote row at 568×320 / 640×360 / 800×360 / 844×390 — ring between the buttons, ≥ 12 px gaps, 56 px tall, inside the safe area, clear of ☰ and the survivor", () => {
    for (const [w, h] of [...SIZES, [800, 360] as [number, number], [844, 390] as [number, number]]) {
      const v = layoutEvacVote(w, h, INSET.bottom);
      const boxes: Box[] = [
        { id: "extract", ...v.extract },
        { id: "ring", ...v.ring },
        { id: "stay", ...v.stay },
      ];
      expect(v.extract.h).toBeGreaterThanOrEqual(56);
      expect(v.stay.h).toBeGreaterThanOrEqual(56);
      // left to right with ≥ 12 px between neighbours (buttons never touch the ring or each other)
      for (let i = 1; i < boxes.length; i++) {
        const a = boxes[i - 1] as Box;
        const b = boxes[i] as Box;
        expect(b.x - (a.x + a.w), `${w}x${h} ${a.id} → ${b.id}`).toBeGreaterThanOrEqual(12);
      }
      for (const b of boxes) {
        expect(b.x).toBeGreaterThanOrEqual(INSET.left);
        expect(b.x + b.w).toBeLessThanOrEqual(w - INSET.right);
        expect(b.y + b.h).toBeLessThanOrEqual(h - INSET.bottom);
        expect(rectCentreGap(b.x, b.y, b.w, b.h, w / 2, h / 2), `${w}x${h} ${b.id}`).toBeGreaterThanOrEqual(CENTRE_CLEAR_CSS_PX);
        expect(overlaps(b, menu(w)), `${w}x${h} ${b.id} vs ☰`).toBe(false);
      }
    }
  });

  // Story 6.14: the top band (not pressable, but read at a glance) — the HP bar, the HP row at its
  // widest, the money line, the wave line, the boss bar, ☰ and the centre banner — never overlap each
  // other and stay inside the safe area (568 × 320 had the HP bar over the wave line's start).
  for (const [w, h] of [...SIZES, [800, 360], [844, 390]] as const) {
    it(`Story 6.14: ${w} × ${h}: the HP bar, HP row, money line, wave line, boss bar, ☰ and the banners (1–3 lines, with and without the boss bar) never overlap; all inside the safe area`, () => checkTopBand(w, h));
  }

  // Story 7.12 (BF2, brief 31 / R11): the "Bag found!" / "<name> found a bag!" line with its bag icon
  // (the toast line), at its shortest, a usual name and the widest (16 × "W"), with and without the
  // boss bar: inside the safe area, off the HP block, money line, wave line, boss bar and ☰, text ≥ 11 px.
  for (const [w, h] of [...SIZES, [800, 360], [844, 390]] as const) {
    it(`Story 7.12: ${w} × ${h}: the loot line (icon + text) keeps off the top band and inside the safe area`, () => checkLootLine(w, h));
  }

  it("the checks bite: a box at the centre is caught (self-check)", () => {
    expect(rectCentreGap(284 - 10, 160 - 10, 20, 20, 284, 160)).toBe(0);
    expect(overlaps({ id: "a", x: 0, y: 0, w: 10, h: 10 }, { id: "b", x: 5, y: 5, w: 10, h: 10 })).toBe(true);
  });
});

describe("Story 6.8 review M2 / re-review R1–R3: the event edge arrow (not pressable) in the one HUD layout test", () => {
  for (const [w, h] of SIZES) {
    it(`${w} × ${h}: at every angle (every 1°) the DRAWN arrow stays inside the safe area, off every wave control, the HP block and the wave line, ≥ 48 px from the survivor`, () => {
      const avoid = waveControlRects(w, h, INSET, K, newWaveControlRects());
      // the controls the wave mode lists (the arrow only shows in a wave; events never share it with the boss bar)
      const wave = modes(w, h).wave!.filter((b) => b.id !== "boss_bar");
      for (const c of avoid.slice(0, 3)) expect(wave.some((b) => Math.abs(b.x - c.x) < 1e-6 && Math.abs(b.y - c.y) < 1e-6 && Math.abs(b.w - c.w) < 1e-6), "the arrow avoids the controls the test lists").toBe(true);
      // keep-off rects (not pressable): the HP block and the wave line (re-review R1)
      const keepOff: Box[] = [
        { id: "hp_block", ...layoutHpBlock(INSET, K, { x: 0, y: 0, w: 0, h: 0 }) },
        { id: "wave_line", ...layoutWaveLine(w, INSET, K, { x: 0, y: 0, w: 0, h: 0 }) },
        { id: "money_line", ...layoutMoneyLine(INSET, K, { x: 0, y: 0, w: 0, h: 0 }) },
      ];
      const size = EVENT_ARROW_CSS_PX * K;
      const at = { x: 0, y: 0, angle: 0 };
      const drawn = { x: 0, y: 0, w: 0, h: 0 };
      let placed = 0;
      for (let deg = 0; deg < 360; deg += 1) {
        const a = (deg * Math.PI) / 180;
        expect(placeEventArrow(w / 2 + Math.cos(a) * 5000, h / 2 + Math.sin(a) * 5000, w, h, INSET, K, size, avoid, at)).toBe(true);
        placed++;
        const r = eventArrowDrawnRect(at, size, drawn); // re-review R3: the drawn disc + tip, not the 34 px box
        const box: Box = { id: `event_arrow@${deg}`, x: r.x, y: r.y, w: r.w, h: r.h };
        expect(box.x, box.id).toBeGreaterThanOrEqual(INSET.left * K - 1e-6);
        expect(box.x + box.w, box.id).toBeLessThanOrEqual(w - INSET.right * K + 1e-6);
        expect(box.y, box.id).toBeGreaterThanOrEqual(INSET.top * K - 1e-6);
        expect(box.y + box.h, box.id).toBeLessThanOrEqual(h - INSET.bottom * K + 1e-6);
        for (const c of [...wave, ...keepOff]) expect(overlaps(box, c), `${box.id} overlaps ${c.id}`).toBe(false);
        expect(rectCentreGap(box.x, box.y, box.w, box.h, w / 2, h / 2), `${box.id}: within 48 px of the survivor`).toBeGreaterThanOrEqual(CENTRE_CLEAR_CSS_PX * K - 1e-6);
      }
      expect(placed).toBe(360);
      // on screen inside the safe rect: no arrow; inside the notch inset or under the HP block: an arrow (re-review R2)
      expect(placeEventArrow(w / 2, h / 2, w, h, INSET, K, size, avoid, at)).toBe(false);
      expect(placeEventArrow(INSET.left * K * 0.5, h / 2, w, h, INSET, K, size, avoid, at)).toBe(true);
      const hp = keepOff[0]!;
      expect(placeEventArrow(hp.x + hp.w / 2, hp.y + hp.h / 2, w, h, INSET, K, size, avoid, at)).toBe(true);
    });
  }
});

describe("Story 6.14 review L3: the event edge arrow keeps off the boss bar while it shows", () => {
  for (const [w, h] of [...SIZES, [800, 360], [844, 390]] as const) {
    it(`${w} × ${h}: every 1°, the drawn arrow is off the boss bar and keeps every 6.8 rule; bearing error logged`, () => {
      const boss = bossBar(w);
      const avoid = waveControlRects(w, h, INSET, K, newWaveControlRects(), boss);
      expect(avoid[6]).toMatchObject({ x: boss.x, y: boss.y, w: boss.w, h: boss.h });
      const wave = modes(w, h).wave!; // with the boss bar
      const keepOff: Box[] = [
        { id: "hp_block", ...layoutHpBlock(INSET, K, { x: 0, y: 0, w: 0, h: 0 }) },
        { id: "wave_line", ...layoutWaveLine(w, INSET, K, { x: 0, y: 0, w: 0, h: 0 }) },
        { id: "money_line", ...layoutMoneyLine(INSET, K, { x: 0, y: 0, w: 0, h: 0 }) },
      ];
      const size = EVENT_ARROW_CSS_PX * K;
      const at = { x: 0, y: 0, angle: 0 };
      const drawn = { x: 0, y: 0, w: 0, h: 0 };
      let worst = 0;
      for (let deg = 0; deg < 360; deg += 1) {
        const a = (deg * Math.PI) / 180;
        expect(placeEventArrow(w / 2 + Math.cos(a) * 5000, h / 2 + Math.sin(a) * 5000, w, h, INSET, K, size, avoid, at)).toBe(true);
        const r = eventArrowDrawnRect(at, size, drawn);
        const box: Box = { id: `event_arrow@${deg}`, x: r.x, y: r.y, w: r.w, h: r.h };
        expect(box.x, box.id).toBeGreaterThanOrEqual(INSET.left * K - 1e-6);
        expect(box.x + box.w, box.id).toBeLessThanOrEqual(w - INSET.right * K + 1e-6);
        expect(box.y, box.id).toBeGreaterThanOrEqual(INSET.top * K - 1e-6);
        expect(box.y + box.h, box.id).toBeLessThanOrEqual(h - INSET.bottom * K + 1e-6);
        for (const c of [...wave, ...keepOff]) expect(overlaps(box, c), `${box.id} overlaps ${c.id}`).toBe(false);
        expect(rectCentreGap(box.x, box.y, box.w, box.h, w / 2, h / 2), `${box.id}: within 48 px of the survivor`).toBeGreaterThanOrEqual(CENTRE_CLEAR_CSS_PX * K - 1e-6);
        const d = Math.atan2(at.y - h / 2, at.x - w / 2) - a;
        worst = Math.max(worst, Math.abs(Math.atan2(Math.sin(d), Math.cos(d))));
      }
      (globalThis as unknown as { console: { info(m: string): void } }).console.info(`[boss keep-off] ${w}×${h}: max bearing error ${((worst * 180) / Math.PI).toFixed(1)}°`);
      // At 568 × 320 the bar (y 60–85, 300 px) leaves no legal spot within 30° of straight up: the arrow takes
      // the nearest clear ray (36.7° measured) — keeping off the bar was preferred to the 30° cap (review L3).
      expect((worst * 180) / Math.PI, "max bearing error (°)").toBeLessThanOrEqual(w === 568 ? 37 : 30 + 1e-6);
    });
  }
});

describe("Story 6.10 review L11 / re-review RR1–RR2: the survivor's two edge arrows (NPC + flag) in the one HUD layout test", () => {
  const bearingErr = (at: { x: number; y: number; angle: number }, w: number, h: number): number => {
    const d = Math.atan2(at.y - h / 2, at.x - w / 2) - at.angle;
    return Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
  };
  const maxErr: number[] = [];
  for (const [w, h] of SIZES) {
    it(`${w} × ${h}: every pair of bearings (5° steps; also 1°, 3°, 10°, 15.78°, 45°, 180° apart): both drawn arrows keep every rule, never overlap, each within 30° of its bearing`, () => {
      const avoid = waveControlRects(w, h, INSET, K, newWaveControlRects());
      const wave = modes(w, h).wave!.filter((b) => b.id !== "boss_bar");
      const keepOff: Box[] = [
        { id: "hp_block", ...layoutHpBlock(INSET, K, { x: 0, y: 0, w: 0, h: 0 }) },
        { id: "wave_line", ...layoutWaveLine(w, INSET, K, { x: 0, y: 0, w: 0, h: 0 }) },
      ];
      const size = EVENT_ARROW_CSS_PX * K;
      const npc = { x: 0, y: 0, angle: 0, side: 0 };
      const flag = { x: 0, y: 0, angle: 0, side: 0 };
      const hold = createPairHold();
      const rn = { x: 0, y: 0, w: 0, h: 0 };
      const rf = { x: 0, y: 0, w: 0, h: 0 };
      let pairs = 0;
      let worst = 0;
      const check = (r: { x: number; y: number; w: number; h: number }, id: string): void => {
        const box: Box = { id, x: r.x, y: r.y, w: r.w, h: r.h };
        expect(box.x, id).toBeGreaterThanOrEqual(INSET.left * K - 1e-6);
        expect(box.x + box.w, id).toBeLessThanOrEqual(w - INSET.right * K + 1e-6);
        expect(box.y, id).toBeGreaterThanOrEqual(INSET.top * K - 1e-6);
        expect(box.y + box.h, id).toBeLessThanOrEqual(h - INSET.bottom * K + 1e-6);
        for (const c of [...wave, ...keepOff]) expect(overlaps(box, c), `${id} overlaps ${c.id}`).toBe(false);
        expect(rectCentreGap(box.x, box.y, box.w, box.h, w / 2, h / 2), `${id}: within 48 px of the survivor`).toBeGreaterThanOrEqual(CENTRE_CLEAR_CSS_PX * K - 1e-6);
      };
      for (let da = 0; da < 360; da += 5) {
        for (const db of [da, da + 1, da + 3, da + 10, da + 15.78, da + 45, da + 180]) {
          const a = (da * Math.PI) / 180;
          const b = (db * Math.PI) / 180;
          npc.side = 0;
          flag.side = 0;
          hold.side = 0;
          expect(placeEventArrow(w / 2 + Math.cos(a) * 5000, h / 2 + Math.sin(a) * 5000, w, h, INSET, K, size, avoid, npc)).toBe(true);
          expect(placeSecondEventArrow(w / 2 + Math.cos(b) * 5000, h / 2 + Math.sin(b) * 5000, w, h, INSET, K, size, avoid, npc, flag, hold)).toBe(true);
          eventArrowDrawnRect(npc, size, rn);
          eventArrowDrawnRect(flag, size, rf);
          check(rn, `npc_arrow@${da}`);
          check(rf, `flag_arrow@${db}`);
          expect(overlaps({ id: "n", ...rn }, { id: "f", ...rf }), `npc@${da} and flag@${db} overlap`).toBe(false);
          const e = bearingErr(flag, w, h);
          worst = Math.max(worst, e);
          expect(e, `flag@${db} (npc@${da}): bearing error`).toBeLessThanOrEqual(EVENT_ARROW_MAX_BEARING_ERR_RAD + 1e-9);
          pairs++;
        }
      }
      expect(pairs).toBe(72 * 7);
      maxErr.push((worst * 180) / Math.PI);
      (globalThis as unknown as { console: { info(m: string): void } }).console.info(`[pair arrows] ${w}×${h}: max flag bearing error ${((worst * 180) / Math.PI).toFixed(1)}°`);
    });

    describe(`${w} × ${h}: story 6.14 (6.9 RR2-1) — NPC every 6°, the flag swept ±40° past it at 0.01° both ways with state kept: never > 30° off its bearing, never overlapping, every rule kept`, () => {
      // E8-A8 (no test over 30 s; was 25 s in CI): one test per quarter of the NPC bearings (each bearing starts its own
      // hold, so the quarters are independent), then the totals over all of them: the same frames and checks.
      const avoid = waveControlRects(w, h, INSET, K, newWaveControlRects());
      const wave = modes(w, h).wave!.filter((b) => b.id !== "boss_bar");
      const keepOff: Box[] = [
        { id: "hp_block", ...layoutHpBlock(INSET, K, { x: 0, y: 0, w: 0, h: 0 }) },
        { id: "wave_line", ...layoutWaveLine(w, INSET, K, { x: 0, y: 0, w: 0, h: 0 }) },
        { id: "money_line", ...layoutMoneyLine(INSET, K, { x: 0, y: 0, w: 0, h: 0 }) },
      ];
      const size = EVENT_ARROW_CSS_PX * K;
      const rn = { x: 0, y: 0, w: 0, h: 0 };
      const rf = { x: 0, y: 0, w: 0, h: 0 };
      let worst = 0;
      let frames = 0;
      let bad = 0;
      let firstBad = "";
      const fail = (m: string): void => {
        bad++;
        if (!firstBad) firstBad = m;
      };
      let quarters = 0;
      it.each([0, 90, 180, 270])("NPC bearings %i° … +84°", (from) => {
        for (let da = from; da < from + 90; da += 6) {
          const npc = { x: 0, y: 0, angle: 0, side: 0 };
          const flag = { x: 0, y: 0, angle: 0, side: 0 };
          const hold = createPairHold();
          const a = (da * Math.PI) / 180;
          placeEventArrow(w / 2 + Math.cos(a) * 5000, h / 2 + Math.sin(a) * 5000, w, h, INSET, K, size, avoid, npc);
          eventArrowDrawnRect(npc, size, rn);
          for (const dir of [1, -1]) {
            for (let i = 0; i <= 8000; i++) {
              const db = da + dir * (-40 + i / 100);
              const b = (db * Math.PI) / 180;
              placeEventArrow(w / 2 + Math.cos(a) * 5000, h / 2 + Math.sin(a) * 5000, w, h, INSET, K, size, avoid, npc);
              placeSecondEventArrow(w / 2 + Math.cos(b) * 5000, h / 2 + Math.sin(b) * 5000, w, h, INSET, K, size, avoid, npc, flag, hold);
              frames++;
              eventArrowDrawnRect(npc, size, rn);
              eventArrowDrawnRect(flag, size, rf);
              const tag = `npc@${da} flag@${db.toFixed(2)}`;
              const e = bearingErr(flag, w, h);
              worst = Math.max(worst, e);
              if (e > EVENT_ARROW_MAX_BEARING_ERR_RAD + 1e-6) fail(`${tag}: ${((e * 180) / Math.PI).toFixed(2)}° off`);
              if (overlaps({ id: "n", ...rn }, { id: "f", ...rf })) fail(`${tag}: overlap`);
              if (rf.x < INSET.left * K - 1e-6 || rf.x + rf.w > w - INSET.right * K + 1e-6 || rf.y < INSET.top * K - 1e-6 || rf.y + rf.h > h - INSET.bottom * K + 1e-6) fail(`${tag}: outside the safe area`);
              for (const c of [...wave, ...keepOff]) if (overlaps({ id: "f", ...rf }, c)) fail(`${tag}: overlaps ${c.id}`);
              if (rectCentreGap(rf.x, rf.y, rf.w, rf.h, w / 2, h / 2) < CENTRE_CLEAR_CSS_PX * K - 1e-6) fail(`${tag}: within 48 px`);
            }
          }
        }
        quarters++;
        expect(bad, firstBad).toBe(0);
      }, 60_000);

      it("the four quarters together: every frame swept", () => {
        expect(quarters, "every quarter above ran and passed").toBe(4);
        (globalThis as unknown as { console: { info(m: string): void } }).console.info(`[pair arrows] ${w}×${h}: stateful 0.01° sweep, ${frames} frames, max flag bearing error ${((worst * 180) / Math.PI).toFixed(2)}°`);
        expect(frames).toBe(60 * 2 * 8001);
        expect(bad, firstBad).toBe(0);
      });
    });

    // Story 6.14 review M1 / L4: the fan fallback, forced. A 2 × 2 px keep-off dot on each of the 8
    // beside spots makes every one illegal, so a flag that clashes with the NPC arrow must use its fan.
    const besideDots = (npc: { x: number; y: number; angle: number }, size: number, base: readonly { x: number; y: number; w: number; h: number }[]) => {
      const rn = eventArrowDrawnRect(npc, size, { x: 0, y: 0, w: 0, h: 0 });
      const gap = PAIR_GAP_CSS_PX * K;
      const out = base.map((r) => ({ ...r }));
      for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as const) {
        for (const mult of [1, 2]) out.push({ x: npc.x + dx * (rn.w + gap) * mult - 1, y: npc.y + dy * (rn.h + gap) * mult - 1, w: 2, h: 2 });
      }
      return { rn, avoid: out };
    };

    it(`${w} × ${h}: story 6.14 review M1 — with every beside spot blocked, the fan skips rays whose spot would touch the NPC arrow (never overlaps; ≤ 30°)`, () => {
      const base = waveControlRects(w, h, INSET, K, newWaveControlRects());
      const size = EVENT_ARROW_CSS_PX * K;
      let fanUsed = 0;
      let nearestWouldTouch = 0;
      for (let da = 0; da < 360; da += 3) {
        const npc = { x: 0, y: 0, angle: 0, side: 0 };
        const a = (da * Math.PI) / 180;
        placeEventArrow(w / 2 + Math.cos(a) * 5000, h / 2 + Math.sin(a) * 5000, w, h, INSET, K, size, base, npc);
        const { rn, avoid } = besideDots(npc, size, base);
        for (const off of [-0.3, 0.2]) {
          const b = ((da + off) * Math.PI) / 180;
          const flag = { x: 0, y: 0, angle: 0, side: 0 };
          const hold = createPairHold();
          placeSecondEventArrow(w / 2 + Math.cos(b) * 5000, h / 2 + Math.sin(b) * 5000, w, h, INSET, K, size, avoid, npc, flag, hold);
          if (hold.side !== 9) continue; // a beside spot two steps out can still be legal elsewhere: only fan cases count
          fanUsed++;
          // the nearest fan ray's spot (6.8's placement half a degree off) touches the NPC arrow: the rule must skip it
          const near = { x: 0, y: 0, angle: 0, side: 0 };
          placeEventArrow(w / 2 + Math.cos(b + (0.5 * Math.PI) / 180) * 5000, h / 2 + Math.sin(b + (0.5 * Math.PI) / 180) * 5000, w, h, INSET, K, size, avoid, near);
          const rNear = eventArrowDrawnRect({ x: near.x, y: near.y, angle: b }, size, { x: 0, y: 0, w: 0, h: 0 });
          if (overlaps({ id: "a", ...rNear }, { id: "n", x: rn.x - 4, y: rn.y - 4, w: rn.w + 8, h: rn.h + 8 })) nearestWouldTouch++;
          const rf = eventArrowDrawnRect(flag, size, { x: 0, y: 0, w: 0, h: 0 });
          const tag = `npc@${da} flag@${(da + off).toFixed(1)}`;
          expect(overlaps({ id: "f", ...rf }, { id: "n", x: rn.x - PAIR_GAP_CSS_PX * K, y: rn.y - PAIR_GAP_CSS_PX * K, w: rn.w + 2 * PAIR_GAP_CSS_PX * K, h: rn.h + 2 * PAIR_GAP_CSS_PX * K }), `${tag}: the flag touches the NPC arrow`).toBe(false);
          expect(bearingErr(flag, w, h), `${tag}: bearing error`).toBeLessThanOrEqual(EVENT_ARROW_MAX_BEARING_ERR_RAD + 1e-6);
        }
      }
      expect(fanUsed, "liveness: the fan was used").toBeGreaterThan(20);
      expect(nearestWouldTouch, "the nearest fan ray would have touched the NPC arrow").toBeGreaterThan(10);
    });

    it(`${w} × ${h}: story 6.14 review L4 — the fan in use, the flag bearing jittering ±0.01° where the fan's side would flip: held, at most one flip`, () => {
      const base = waveControlRects(w, h, INSET, K, newWaveControlRects());
      const size = EVENT_ARROW_CSS_PX * K;
      let flips = 0;
      let frames = 0;
      let cases = 0;
      for (let da = 0; da < 360; da += 6) {
        const npc = { x: 0, y: 0, angle: 0, side: 0 };
        const a = (da * Math.PI) / 180;
        placeEventArrow(w / 2 + Math.cos(a) * 5000, h / 2 + Math.sin(a) * 5000, w, h, INSET, K, size, base, npc);
        const { avoid } = besideDots(npc, size, base);
        const put = (deg: number, flag: { x: number; y: number; angle: number; side: number }, hold: ReturnType<typeof createPairHold>): void => {
          const b = (deg * Math.PI) / 180;
          placeSecondEventArrow(w / 2 + Math.cos(b) * 5000, h / 2 + Math.sin(b) * 5000, w, h, INSET, K, size, avoid, npc, flag, hold);
        };
        // find where a fresh placement's fan side flips (sweep the flag past the NPC bearing, fresh state)
        let flipAt = Number.NaN;
        let lastSign = 0;
        for (let off = -3; off <= 3; off += 0.01) {
          const f = { x: 0, y: 0, angle: 0, side: 0 };
          const hd = createPairHold();
          put(da + off, f, hd);
          const sign = hd.side === 9 ? Math.sign(hd.fanRad) : 0;
          if (sign !== 0 && lastSign !== 0 && sign !== lastSign) {
            flipAt = da + off;
            break;
          }
          if (sign !== 0) lastSign = sign;
        }
        if (Number.isNaN(flipAt)) continue;
        cases++;
        const flips0 = flips;
        const flag = { x: 0, y: 0, angle: 0, side: 0 };
        const hold = createPairHold();
        let lx = Number.NaN;
        let ly = Number.NaN;
        for (let j = 0; j < 12; j++) {
          put(flipAt + (j % 2 === 0 ? -0.01 : 0.01), flag, hold);
          if (j > 0 && Math.hypot(flag.x - lx, flag.y - ly) > 10 * K) flips++;
          lx = flag.x;
          ly = flag.y;
          frames++;
        }
        // at most one flip (6.8 RR3-1's rule): the first frame past the boundary may move once, then it holds
        expect(flips - flips0, `npc@${da}: flips while jittering round ${flipAt.toFixed(2)}°`).toBeLessThanOrEqual(1);
      }
      expect(cases, "liveness: fan side flips found").toBeGreaterThan(5);
      expect(frames).toBe(cases * 12);
    }, 60_000);

    it(`${w} × ${h}: re-review RR2 — the flag bearing jittering ±0.01° round every 0.25° of a sweep past the NPC arrow never flips its spot frame to frame`, () => {
      const avoid = waveControlRects(w, h, INSET, K, newWaveControlRects());
      const size = EVENT_ARROW_CSS_PX * K;
      let flips = 0;
      let frames = 0;
      for (let da = 0; da < 360; da += 15) {
        const npc = { x: 0, y: 0, angle: 0, side: 0 };
        const flag = { x: 0, y: 0, angle: 0, side: 0 };
        const hold = createPairHold();
        const a = (da * Math.PI) / 180;
        for (let off = -20; off <= 20; off += 0.25) {
          let lastX = Number.NaN;
          let lastY = Number.NaN;
          for (let j = 0; j < 8; j++) {
            const b = ((da + off + (j % 2 === 0 ? 0.01 : -0.01)) * Math.PI) / 180;
            placeEventArrow(w / 2 + Math.cos(a) * 5000, h / 2 + Math.sin(a) * 5000, w, h, INSET, K, size, avoid, npc);
            placeSecondEventArrow(w / 2 + Math.cos(b) * 5000, h / 2 + Math.sin(b) * 5000, w, h, INSET, K, size, avoid, npc, flag, hold);
            if (j > 0 && Math.hypot(flag.x - lastX, flag.y - lastY) > 10 * K) flips++;
            lastX = flag.x;
            lastY = flag.y;
            frames++;
          }
        }
      }
      (globalThis as unknown as { console: { info(m: string): void } }).console.info(`[pair arrows] ${w}×${h}: ${flips} flips in ${frames} jittering frames`);
      expect(frames).toBeGreaterThan(1000);
      expect(flips).toBe(0);
    });
  }
});

describe("Story 6.8 re-review 2 RR1: the edge arrow keeps its bearing and moves smoothly", () => {
  const CASES: [number, number, number][] = [];
  for (const k of [1, 3]) for (const [w, h] of [[568, 320], [640, 360], [800, 360], [844, 390]] as const) CASES.push([w, h, k]);
  const angErr = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  for (const [cw, ch, k] of CASES) {
    it(`${cw} × ${ch} at k ${k}: every 0.1° both ways — bearing error ≤ 30°, every keep-off held, jumps > 40 px only where the legal spots part (≤ 3 per turn), none while jittering ±0.1°`, () => {
      const w = cw * k;
      const h = ch * k;
      const avoid = waveControlRects(w, h, INSET, k, newWaveControlRects());
      const size = EVENT_ARROW_CSS_PX * k;
      const drawn = { x: 0, y: 0, w: 0, h: 0 };
      const keepOff = avoid.map((r, i) => ({ id: `avoid${i}`, x: r.x, y: r.y, w: r.w, h: r.h }));
      let maxErr = 0;
      let maxSmoothJump = 0;
      let maxJump = 0;
      const check = (at: { x: number; y: number; angle: number }, tag: string): void => {
        const r = eventArrowDrawnRect(at, size, drawn);
        const box: Box = { id: tag, x: r.x, y: r.y, w: r.w, h: r.h };
        expect(box.x, tag).toBeGreaterThanOrEqual(INSET.left * k - 1e-6);
        expect(box.x + box.w, tag).toBeLessThanOrEqual(w - INSET.right * k + 1e-6);
        expect(box.y, tag).toBeGreaterThanOrEqual(INSET.top * k - 1e-6);
        expect(box.y + box.h, tag).toBeLessThanOrEqual(h - INSET.bottom * k + 1e-6);
        for (const c of keepOff) expect(overlaps(box, c), `${tag} overlaps ${c.id}`).toBe(false);
        expect(rectCentreGap(box.x, box.y, box.w, box.h, w / 2, h / 2), `${tag}: within 48 px`).toBeGreaterThanOrEqual(CENTRE_CLEAR_CSS_PX * k - 1e-6);
      };
      for (const dir of [1, -1]) {
        const at = { x: 0, y: 0, angle: 0, side: 0 };
        let px = NaN;
        let py = NaN;
        let bigJumps = 0;
        for (let i = 0; i <= 3600 * 2; i++) {
          const deg = (dir * i) / 10;
          const a = (deg * Math.PI) / 180;
          expect(placeEventArrow(w / 2 + Math.cos(a) * 5000 * k, h / 2 + Math.sin(a) * 5000 * k, w, h, INSET, k, size, avoid, at)).toBe(true);
          const tag = `arrow@${deg.toFixed(1)}`;
          check(at, tag);
          const err = angErr(Math.atan2(at.y - h / 2, at.x - w / 2), a);
          maxErr = Math.max(maxErr, err);
          if (!Number.isNaN(px)) {
            const jump = Math.hypot(at.x - px, at.y - py) / k;
            if (jump > 40) bigJumps++;
            else maxSmoothJump = Math.max(maxSmoothJump, jump);
            maxJump = Math.max(maxJump, jump);
          }
          px = at.x;
          py = at.y;
        }
        // Jumps > 40 px happen only where the legal spots are cut apart or at a control's corner (the arrow
        // stays on its ray): at 568 × 320 the HP row reserve (RR3) reaches past the centre column and
        // meets the quick-use button, so straight up, up-right and right each need one; wider screens
        // need one at the swap / quick-use pair. One per place per turn — the hysteresis stops a flicker.
        expect(bigJumps, `jumps > 40 px over two turns (${dir > 0 ? "clockwise" : "anticlockwise"})`).toBeLessThanOrEqual(2 * 3);
        // jitter ±0.1° round every degree (+0.37°) after settling: no jump > 40 px (hysteresis)
        for (let deg0 = 0; deg0 < 360; deg0++) {
          const deg = deg0 + 0.37; // fractional angles (re-review 3 nit)
          const j = { x: 0, y: 0, angle: 0, side: 0 };
          let qx = NaN;
          let qy = NaN;
          for (const off of [0, 0.1, -0.1, 0.1, -0.1, 0]) {
            const a = ((deg + off) * Math.PI) / 180;
            placeEventArrow(w / 2 + Math.cos(a) * 5000 * k, h / 2 + Math.sin(a) * 5000 * k, w, h, INSET, k, size, avoid, j);
            if (!Number.isNaN(qx) && off !== 0) expect(Math.hypot(j.x - qx, j.y - qy) / k, `jitter round ${deg}°`).toBeLessThanOrEqual(40);
            qx = j.x;
            qy = j.y;
          }
        }
      }
      expect((maxErr * 180) / Math.PI, "max bearing error (°)").toBeLessThanOrEqual(30 + 1e-6);
      console.info(`RR1 ${cw}×${ch} k${k}: max bearing error ${((maxErr * 180) / Math.PI).toFixed(2)}°, max smooth step ${maxSmoothJump.toFixed(2)} CSS px, max jump ${maxJump.toFixed(1)} CSS px`);
    });
  }
});

describe("Story 6.8 re-review 3 RR3-1: no strobe where the arrow must jump", () => {
  const CASES: [number, number, number][] = [];
  for (const k of [1, 3]) for (const [w, h] of [[568, 320], [640, 360], [800, 360], [844, 390], [390, 844]] as const) CASES.push([w, h, k]);
  for (const [cw, ch, k] of CASES) {
    it(`${cw} × ${ch} at k ${k}: every jump > 40 px of a 0.01° sweep, crossed back and forth (±0.01°…±1°, 40 frames) or walked slowly with ±2 px noise, flips at most once`, () => {
      const w = cw * k;
      const h = ch * k;
      const avoid = waveControlRects(w, h, INSET, k, newWaveControlRects());
      const size = EVENT_ARROW_CSS_PX * k;
      const R = Math.hypot(w, h); // the event point just beyond the corner distance: off screen at every bearing
      const put = (deg: number, at: { x: number; y: number; angle: number; side?: number }, nx = 0, ny = 0): void => {
        const a = (deg * Math.PI) / 180;
        expect(placeEventArrow(w / 2 + Math.cos(a) * R + nx * k, h / 2 + Math.sin(a) * R + ny * k, w, h, INSET, k, size, avoid, at)).toBe(true);
      };
      // 1. find every jump of the fresh (stateless) placement
      const jumps: number[] = [];
      let freshErr = 0;
      const fresh = { x: 0, y: 0, angle: 0, side: 0 };
      let px = NaN;
      let py = NaN;
      for (let i = 0; i < 36000; i++) {
        fresh.side = 0;
        put(i / 100, fresh);
        if (!Number.isNaN(px) && Math.hypot(fresh.x - px, fresh.y - py) / k > 40) jumps.push(i / 100);
        const e = Math.atan2(fresh.y - h / 2, fresh.x - w / 2) - (i / 100) * (Math.PI / 180);
        freshErr = Math.max(freshErr, (Math.abs(Math.atan2(Math.sin(e), Math.cos(e))) * 180) / Math.PI);
        px = fresh.x;
        py = fresh.y;
      }
      const flips = (track: (frame: number) => [number, number, number], frames: number): number => {
        const at = { x: 0, y: 0, angle: 0, side: 0 };
        let n = 0;
        let qx = NaN;
        let qy = NaN;
        for (let f = 0; f < frames; f++) {
          const [deg, nx, ny] = track(f);
          put(deg, at, nx, ny);
          if (!Number.isNaN(qx) && Math.hypot(at.x - qx, at.y - qy) / k > 40) n++;
          qx = at.x;
          qy = at.y;
        }
        return n;
      };
      let worst = 0;
      let seed = 7;
      const noise = (): number => {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        return (seed / 2147483648) * 4 - 2; // ±2 px
      };
      for (const j of jumps) {
        for (const amp of [0.01, 0.05, 0.2, 1]) {
          const n = flips((f) => [j + (f % 2 === 0 ? -amp : amp), 0, 0], 40);
          expect(n, `oscillating ±${amp}° across the jump at ${j.toFixed(2)}°`).toBeLessThanOrEqual(1);
          worst = Math.max(worst, n);
        }
        for (const dir of [1, -1]) {
          const n = flips((f) => [j + dir * (-3 + f * 0.05), noise(), noise()], 121);
          expect(n, `walking ${dir > 0 ? "up" : "down"} through the jump at ${j.toFixed(2)}° with ±2 px noise`).toBeLessThanOrEqual(1);
          worst = Math.max(worst, n);
        }
      }
      expect(freshErr).toBeLessThanOrEqual(30 + 1e-6);
      console.info(`RR3-1 ${cw}×${ch} k${k}: fresh max bearing error ${freshErr.toFixed(2)}°, fresh-placement jumps at [${jumps.map((d) => d.toFixed(2)).join(", ")}]°, worst flips ${worst}`);
    });
  }

  // Story 6.14 (6.8 re-review 4): the hold keeps last frame's spot only while it is still legal NOW
  // (`legalAt(prev…)`): a resize / rotation mid-hold must not leave the arrow where the old layout had it.
  for (const k of [1, 3]) {
    it(`a resize mid-hold at k ${k} (844 × 390 → 800 × 360, and a rotation to 390 × 844): every bearing (0.5° steps) — the drawn arrow keeps every rule on the new screen`, () => {
      const size = EVENT_ARROW_CSS_PX * k;
      const drawn = { x: 0, y: 0, w: 0, h: 0 };
      let checked = 0;
      for (const [[w0, h0], [w1, h1]] of [
        [[844, 390], [800, 360]],
        [[844, 390], [390, 844]],
      ] as const) {
        const avoid0 = waveControlRects(w0 * k, h0 * k, INSET, k, newWaveControlRects());
        const avoid1 = waveControlRects(w1 * k, h1 * k, INSET, k, newWaveControlRects());
        const keepOff = avoid1.map((r, i) => ({ id: `avoid${i}`, x: r.x, y: r.y, w: r.w, h: r.h }));
        for (let i = 0; i < 720; i++) {
          const a = ((i / 2) * Math.PI) / 180;
          const at = { x: 0, y: 0, angle: 0, side: 0 };
          const put = (w: number, h: number, avoid: ReturnType<typeof newWaveControlRects>): void => {
            const R = Math.hypot(w, h);
            expect(placeEventArrow(w / 2 + Math.cos(a) * R, h / 2 + Math.sin(a) * R, w, h, INSET, k, size, avoid, at)).toBe(true);
          };
          put(w0 * k, h0 * k, avoid0);
          put(w0 * k, h0 * k, avoid0); // held there (side 1)
          put(w1 * k, h1 * k, avoid1); // the screen changed between two frames
          const W = w1 * k;
          const H = h1 * k;
          const r = eventArrowDrawnRect(at, size, drawn);
          const tag = `${w0}×${h0} → ${w1}×${h1} arrow@${i / 2}`;
          expect(r.x, tag).toBeGreaterThanOrEqual(INSET.left * k - 1e-6);
          expect(r.x + r.w, tag).toBeLessThanOrEqual(W - INSET.right * k + 1e-6);
          expect(r.y, tag).toBeGreaterThanOrEqual(INSET.top * k - 1e-6);
          expect(r.y + r.h, tag).toBeLessThanOrEqual(H - INSET.bottom * k + 1e-6);
          for (const c of keepOff) expect(overlaps({ id: tag, ...r }, c), `${tag} overlaps ${c.id}`).toBe(false);
          expect(rectCentreGap(r.x, r.y, r.w, r.h, W / 2, H / 2), `${tag}: within 48 px`).toBeGreaterThanOrEqual(CENTRE_CLEAR_CSS_PX * k - 1e-6);
          checked++;
        }
      }
      expect(checked).toBe(2 * 720);
    });
  }
});

/**
 * Story 8.7 (P6): the ping button and the open wheel at 568 × 320, 640 × 360, 800 × 360, 844 × 390, 1280 × 720 and
 * 1920 × 1080, and under a 20 px top inset: inside the safe area, off every other control of the modes they show in,
 * clear of the survivor's 48 px, in the right half; the chips ≥ 44 px and apart.
 */
/** Story 8.7: the ping button and wheel at one size (every mode that shows them). */
function checkPing(w: number, h: number): void {
  const m = modes(w, h);
  let checked = 0;
  for (const [mode, boxes] of Object.entries(m)) {
    const mine = boxes.filter((b) => b.id === "ping" || b.id.startsWith("ping_chip"));
    if (mode === "holding" || mode === "reconnecting" || mode === "selected" || mode === "waiting") {
      expect(mine, `${mode}: no ping button`).toEqual([]);
      continue;
    }
    expect(mine.length, mode).toBe(mode.startsWith("ping_wheel") ? 5 : 1);
    for (const b of mine) {
      expect(b.x, `${mode} ${b.id} left`).toBeGreaterThanOrEqual(INSET.left);
      expect(b.x + b.w, `${mode} ${b.id} right`).toBeLessThanOrEqual(w - INSET.right + 1e-6);
      expect(b.y + b.h, `${mode} ${b.id} bottom`).toBeLessThanOrEqual(h - INSET.bottom);
      expect(Math.min(b.w, b.h), `${b.id} ≥ 44 px`).toBeGreaterThanOrEqual(44);
      expect(rectCentreGap(b.x, b.y, b.w, b.h, w / 2, h / 2), `${mode} ${b.id}: survivor`).toBeGreaterThanOrEqual(CENTRE_CLEAR_CSS_PX);
      expect(b.x + b.w / 2, `${mode} ${b.id}: right half`).toBeGreaterThan(w / 2);
      for (const o of boxes) if (o !== b) expect(overlaps(b, o), `${w}x${h} ${mode}: ${b.id} overlaps ${o.id}`).toBe(false);
      checked++;
    }
  }
  expect(checked).toBe(3 + 2 + 3 * 5); // liveness: wave, build, vote, Story 10.10's build_short + build_open, and the three open-wheel modes
  // B5 amended (designer 2026-11-25): wheel open, quick-use visible, no overlap — in a wave and in a build phase
  for (const mode of ["ping_wheel_wave", "ping_wheel_build"]) {
    const boxes = m[mode] as Box[];
    const cons = boxes.find((b) => b.id === "consumable");
    expect(cons, `${mode}: quick-use shown`).toBeDefined();
    for (const c of boxes.filter((b) => b.id.startsWith("ping_chip"))) expect(overlaps(c, cons as Box), `${w}x${h} ${mode}: ${c.id} on quick-use`).toBe(false);
  }
  // the band: the ping button keeps off the wave line and the boss bar keeps its 12 px gap to it
  const r0 = { x: 0, y: 0, w: 0, h: 0 };
  const wl = layoutWaveLine(w, INSET, K, { ...r0 });
  const p = pingBtn(w);
  expect(wl.x + wl.w, "wave line ends a band gap before the ping button").toBeLessThanOrEqual(p.x - 6 + 1e-6);
  const boss = bossBar(w);
  expect(overlaps(boss, p)).toBe(false);
  expect(p.x - (boss.x + boss.w), "review L4: the boss bar keeps its 12 px gap to the ping button").toBeGreaterThanOrEqual(BOSS_BAR_GAP_CSS_PX - 1e-6);
  // under a 20 px top inset (a notch on top) the wheel still fits and keeps off the survivor
  const top = { ...INSET, top: 20 };
  for (const c of [...layoutPingWheel(w, top, K, newPingChipRects()), ...layoutPingWheel(w, top, K, newPingChipRects(), true)]) {
    expect(c.y + c.h).toBeLessThanOrEqual(h - top.bottom);
    expect(rectCentreGap(c.x, c.y, c.w, c.h, w / 2, h / 2)).toBeGreaterThanOrEqual(CENTRE_CLEAR_CSS_PX);
  }
}

describe("Story 8.7: the ping button and wheel at every test size", () => {
  for (const [w, h] of [...SIZES, [800, 360], [844, 390], [1280, 720], [1920, 1080]] as const) {
    it(`${w} × ${h}`, () => checkPing(w, h));
  }
});

describe("Story 10.10 (AC 5, 11): the Build cluster and panel at 568 × 320 … 1920 × 1080, with and without insets", () => {
  const BUILD_SIZES: readonly [number, number][] = [
    [568, 320],
    [640, 360],
    [800, 360],
    [844, 390],
    [1024, 768],
    [1920, 1080],
  ];
  const INSETS = [
    { left: 0, right: 0, top: 0, bottom: 0 },
    { left: 44, right: 44, top: 0, bottom: 21 },
    { left: 44, right: 44, top: 20, bottom: 21 }, // review 7: a top inset too (the card keeps 12 px under ping / ☰)
    { left: 0, right: 0, top: 20, bottom: 0 }, // re-review 2: the row's clamp under ping / ☰ with a top inset
  ] as const;
  const gapOf = (a: Box, b: Box): number => Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w), b.y - (a.y + a.h), a.y - (b.y + b.h));
  /**
   * Re-review 1 (option B): the one layout where 5.12's row can't keep 12 px — 568 × 320 with 44/21 insets: between ping
   * and ↶'s one spot (above ⟳) there are 69 px for a 64 px row. Nothing overlaps; these gaps are exact.
   */
  const TIGHT_GAPS = new Map<string, number>([
    ["568x320 44/21/0 closed: undo / consumable", 5],
    ["568x320 44/21/0 closed: consumable / ping", 0],
    ["568x320 44/21/0 closed: swap / ping", 0],
    ["568x320 44/21/0 closed: swap / menu", 0],
    // re-review 2: a 20 px top inset — the row was clamped under ping / ☰ (0 px), 6 px above ↶. Story 10.5 (B5): ☰ and
    // ping sit 8 px higher, so the row keeps its 12 px above ↶ and is 2 px under ping / ☰.
    ["568x320 0/0/20 closed: consumable / ping", 2],
    ["568x320 0/0/20 closed: swap / ping", 2],
    ["568x320 0/0/20 closed: swap / menu", 2],
  ]);
  for (const [w, h] of BUILD_SIZES) {
    for (const ins of INSETS) {
      it(`${w} × ${h}, insets ${ins.right}/${ins.bottom}/top ${ins.top}: inside the safe area, ≥ 48 px from the survivor, in the right half, no overlap, ≥ 12 px between separate controls (8 px inside a tile group); the open card ≥ 12 px from ping / ☰`, () => {
        const cl = layoutBuildCluster(w, h, ins.right, ins.bottom, 1, newBuildClusterLayout());
        const pn = layoutBuildPanel(w, h, ins.right, ins.bottom, 1, newBuildPanelLayout(), ins.top);
        const row = layoutRowAboveCluster(w, h, ins.right, ins.bottom, 1, cl.top, cl.right, newRightButtonsLayout(), ins.top);
        const undo = layoutUndoChip(w, h, ins.right, ins.bottom, 1, { x: 0, y: 0, size: 0 });
        const ms = MENU_BUTTON_CSS_PX;
        const menuBox: Box = { id: "menu", x: w - (MENU_BUTTON_INSET_CSS_PX + ins.right) - ms, y: MENU_BUTTON_INSET_CSS_PX + hudBandTop(ins.top), w: ms, h: ms };
        const ping: Box = { id: "ping", ...layoutPingButton(w, ins, 1, { x: 0, y: 0, w: 0, h: 0 }) };
        const rw = READY_BUTTON_W_CSS_PX;
        const rh = READY_BUTTON_H_CSS_PX;
        const ready: Box = { id: "ready", x: readyLeftX(w, rw, readyClearLeft(pn), 1), y: h - (READY_BUTTON_BOTTOM_CSS_PX + ins.bottom) - rh, w: rw, h: rh };
        // groups: boxes in one group may sit 8 px apart (the tiles); separate groups keep 12 px.
        const closed: Box[][] = [
          [
            { id: "quick", x: cl.quickX, y: cl.quickY, w: cl.tile, h: cl.tile },
            { id: "build", x: cl.buildX, y: cl.buildY, w: cl.tile, h: cl.tile },
          ],
          [{ id: "shopchip", x: cl.chipX, y: cl.chipY, w: cl.chip, h: cl.chip }],
          [{ id: "undo", x: undo.x, y: undo.y, w: undo.size, h: undo.size }],
          [{ id: "consumable", x: row.consX, y: row.consY, w: row.size, h: row.size }],
          [{ id: "swap", x: row.swapX, y: row.swapY, w: row.size, h: row.size }],
          [ready],
          [ping],
          [menuBox],
        ];
        const cells: Box[] = Array.from({ length: PANEL_CELLS }, (_, s) => ({ id: s === PANEL_CELLS - 1 ? "build" : `ptile${s}`, x: pn.x[s] as number, y: pn.y[s] as number, w: pn.tile, h: pn.tile }));
        const open: Box[][] = [cells, [ready], [ping], [menuBox]];
        const mine = new Set(["quick", "build", "shopchip", "undo", "consumable", "swap", ...cells.map((c) => c.id)]);
        const layoutKey = `${w}x${h} ${ins.right}/${ins.bottom}/${ins.top}`;
        for (const [mode, groups] of (CLOSED_INFEASIBLE.has(layoutKey) ? [["open", open]] : [
          ["closed", closed],
          ["open", open],
        ]) as [string, Box[][]][]) {
          const all = groups.flat();
          for (const b of all) {
            if (!mine.has(b.id)) continue; // Ready, ping and ☰ have their own checks (Ready's move-half line is the 5.15 baseline)
            const tag = `${w}x${h} ${ins.right}/${ins.bottom} ${mode} ${b.id}`;
            expect(b.x, `${tag}: left`).toBeGreaterThanOrEqual(ins.left - 1e-6);
            expect(b.x + b.w, `${tag}: right`).toBeLessThanOrEqual(w - ins.right + 1e-6);
            expect(b.y, `${tag}: top`).toBeGreaterThanOrEqual(ins.top - 1e-6);
            expect(b.y + b.h, `${tag}: bottom`).toBeLessThanOrEqual(h - ins.bottom + 1e-6);
            expect(rectCentreGap(b.x, b.y, b.w, b.h, w / 2, h / 2), `${tag}: survivor`).toBeGreaterThanOrEqual(CENTRE_CLEAR_CSS_PX - 1e-6);
            expect(b.x + b.w / 2, `${tag}: move-stick half`).toBeGreaterThan(w / 2);
            expect(Math.min(b.w, b.h), `${tag}: ≥ 48 px`).toBeGreaterThanOrEqual(48);
          }
          for (let i = 0; i < groups.length; i++) {
            const gi = groups[i] as Box[];
            for (let a = 0; a < gi.length; a++) for (let b = a + 1; b < gi.length; b++) expect(gapOf(gi[a] as Box, gi[b] as Box), `${w}x${h} ${mode}: ${gi[a]!.id} / ${gi[b]!.id}`).toBeGreaterThanOrEqual(8 - 1e-6);
            for (let j = i + 1; j < groups.length; j++) {
              for (const a of gi) {
                for (const b of groups[j] as Box[]) {
                  const tag = `${layoutKey} ${mode}: ${a.id} / ${b.id}`;
                  const tight = TIGHT_GAPS.get(tag);
                  if (tight !== undefined) expect(gapOf(a, b), `${tag} (listed tight gap)`).toBeCloseTo(tight, 3);
                  else expect(gapOf(a, b), tag).toBeGreaterThanOrEqual(12 - 1e-6);
                }
              }
            }
          }
        }
        // The card behind the cells (not pressable): inside the safe area, off the survivor, ≥ 12 px from ping and ☰ and Ready.
        const card: Box = { id: "card", x: pn.cardX, y: pn.cardY, w: pn.cardW, h: pn.cardH };
        expect(card.x + card.w).toBeLessThanOrEqual(w - ins.right + 1e-6);
        expect(card.y + card.h).toBeLessThanOrEqual(h - ins.bottom + 1e-6);
        expect(rectCentreGap(card.x, card.y, card.w, card.h, w / 2, h / 2), "card vs survivor").toBeGreaterThanOrEqual(CENTRE_CLEAR_CSS_PX - 1e-6);
        for (const o of [ping, menuBox, ready]) expect(gapOf(card, o), `card vs ${o.id}`).toBeGreaterThanOrEqual(12 - 1e-6);
        // BU-4: the 9th cell (Close) is on Build's own spot; the same 56 px cells wherever they fit (10.10-B3: shrunk only at 568 × 320 with 44 px insets)
        expect(pn.x[PANEL_CELLS - 1]! + pn.tile).toBeCloseTo(cl.buildX + cl.tile);
        expect(pn.y[PANEL_CELLS - 1]! + pn.tile).toBeCloseTo(cl.buildY + cl.tile);
        if (!(w === 568 && ins.right === 44) && !(h <= 320 && ins.top > 0)) expect(pn.tile).toBe(56);
      });
    }
  }
});

/**
 * Story 10.10 review 1, 2: the hand cluster's Place and ✕ (holding) against every pressable rect of the
 * closed Build cluster (hands empty) — a Place / ✕ tap that ends the hold must not land on a control
 * that acts at once. ↶, Ready, ping and ☰ never intersect Place or ✕ at any size and inset. The tiles
 * (quick, Build, Shop chip) do, as the 5.16 grid did: 5.18's quiet window drops their presses (Q2,
 * `stepBuildBar`, `dropQuietPresses`). 5.12's row keeps clear of both wherever the survivor's 48 px
 * allows; on the narrow screens listed it sits under ✕'s spot and is quiet-gated too.
 */
describe("Story 10.10 review 1, 2 + re-review 1: holding-mode Place / ⟳ / ✕ vs the closed cluster (cross-mode)", () => {
  const ROW_UNDER_CANCEL = new Set(["568x320 0/0", "568x320 44/21", "640x360 44/21"]);
  const QUIET_GATED = new Set(["quick", "build", "shopchip"]);
  /** Re-review 1: Ready (slid right by this story) sits under ⟳ only here; its press is quiet-gated (`dropQuietPresses`). */
  const READY_UNDER_ROTATE = new Set(["568x320 44/21"]);
  for (const [w, h] of [
    [568, 320],
    [640, 360],
    [800, 360],
    [844, 390],
    [1024, 768],
    [1920, 1080],
  ] as const) {
    for (const ins of [
      { left: 0, right: 0, top: 0, bottom: 0 },
      { left: 44, right: 44, top: 0, bottom: 21 },
    ]) {
      const key = `${w}x${h} ${ins.right}/${ins.bottom}${ins.top ? `/${ins.top}` : ""}`;
      it(key, () => {
        const hand = layoutHandCluster(w, h, ins.right, ins.bottom, 1, newHandLayout(), ins.top);
        const cl = layoutBuildCluster(w, h, ins.right, ins.bottom, 1, newBuildClusterLayout());
        const pn = layoutBuildPanel(w, h, ins.right, ins.bottom, 1, newBuildPanelLayout(), ins.top);
        const row = layoutRowAboveCluster(w, h, ins.right, ins.bottom, 1, cl.top, cl.right, newRightButtonsLayout());
        const undo = layoutUndoChip(w, h, ins.right, ins.bottom, 1, { x: 0, y: 0, size: 0 });
        const rw = READY_BUTTON_W_CSS_PX;
        const rh = READY_BUTTON_H_CSS_PX;
        const closed: Box[] = [
          { id: "quick", x: cl.quickX, y: cl.quickY, w: cl.tile, h: cl.tile },
          { id: "build", x: cl.buildX, y: cl.buildY, w: cl.tile, h: cl.tile },
          { id: "shopchip", x: cl.chipX, y: cl.chipY, w: cl.chip, h: cl.chip },
          { id: "undo", x: undo.x, y: undo.y, w: undo.size, h: undo.size },
          { id: "consumable", x: row.consX, y: row.consY, w: row.size, h: row.size },
          { id: "swap", x: row.swapX, y: row.swapY, w: row.size, h: row.size },
          { id: "ready", x: readyLeftX(w, rw, readyClearLeft(pn), 1), y: h - (READY_BUTTON_BOTTOM_CSS_PX + ins.bottom) - rh, w: rw, h: rh },
          { id: "ping", ...layoutPingButton(w, ins, 1, { x: 0, y: 0, w: 0, h: 0 }) },
          { id: "menu", x: w - (MENU_BUTTON_INSET_CSS_PX + ins.right) - MENU_BUTTON_CSS_PX, y: MENU_BUTTON_INSET_CSS_PX + hudBandTop(ins.top), w: MENU_BUTTON_CSS_PX, h: MENU_BUTTON_CSS_PX }, // re-review 2: ☰ too
        ];
        // re-review 2 (M): ↶'s one spot vs the open panel's cells. Only type cells (0–5 and the quick type's 7, B13) may lie
        // over it: a pick there starts the hold, and ↶'s press is dropped within barQuietMs of it (`dropUndoAfterPick`).
        const undoBox: Box = { id: "undo", x: undo.x, y: undo.y, w: undo.size, h: undo.size };
        for (let c = 0; c < PANEL_CELLS - 1; c++) {
          const cell: Box = { id: `ptile${c}`, x: pn.x[c] as number, y: pn.y[c] as number, w: pn.tile, h: pn.tile };
          if (overlaps(cell, undoBox)) expect([0, 1, 2, 3, 4, 5, 7], `${key}: ptile${c} over ↶ must be a pick cell`).toContain(c);
        }
        expect(overlaps({ id: "close", x: pn.x[PANEL_CELLS - 1] as number, y: pn.y[PANEL_CELLS - 1] as number, w: pn.tile, h: pn.tile }, undoBox), `${key}: Close clear of ↶`).toBe(false);
        const sqb = (id: string, r: { x: number; y: number; size: number }): Box => ({ id, x: r.x, y: r.y, w: r.size, h: r.size });
        const hits: string[] = [];
        for (const hb of [sqb("place", hand.place), sqb("rotate", hand.rotate), sqb("cancel", hand.cancel)]) { // re-review 1: ⟳ too
          for (const b of closed) if (overlaps(hb, b)) hits.push(`${hb.id}/${b.id}`);
        }
        const allowed = hits.filter((x) => {
          const id = x.split("/")[1] as string;
          if (QUIET_GATED.has(id)) return true;
          if (x === "rotate/ready" && READY_UNDER_ROTATE.has(key)) return true;
          return (id === "consumable" || id === "swap") && x.startsWith("cancel/") && ROW_UNDER_CANCEL.has(key);
        });
        expect(hits.filter((x) => !allowed.includes(x)), `${key}: Place / ✕ on a control that acts at once`).toEqual([]);
        // the listed narrow screens really are the fallback (and the others really are clear)
        const rowHit = hits.some((x) => x === "cancel/consumable" || x === "cancel/swap");
        expect(rowHit, `${key}: row under ✕`).toBe(ROW_UNDER_CANCEL.has(key));
        expect(hits.includes("rotate/ready"), `${key}: Ready under ⟳`).toBe(READY_UNDER_ROTATE.has(key));
        expect(hits.some((x) => x.endsWith("/undo")), `${key}: ↶ clear of Place / ⟳ / ✕`).toBe(false);
      });
    }
  }
});

/**
 * Story 10.5 (AC 4, epic Q4 "ok" 2026-11-26; decision 10.5-B5): a TOP inset with the usual 44 / 21 side and bottom
 * insets, across every HUD mode: the same checks as the usual insets — no control breaks a rule the same size doesn't
 * already break with the usual insets (568 × 320: exactly the as-built baseline list, which is NOT widened; 844 × 390
 * shows the same Ready / vote / action-bar lines there), nothing overlaps, all inside the safe rect, text ≥ 11 px.
 */
describe("Story 10.5 (AC 4): a top inset — 20 px at 568 × 320, 47 px at 844 × 390", () => {
  for (const { w, h, inset } of TOP_CASES) {
    const tag = `${w} × ${h} + ${inset.top} px top`;
    it(`${tag}: every mode — no rule break beyond the same size with the usual insets (none worse); every control below the top inset`, () => {
      const base = violations(w, h);
      if (SIZES.some(([sw, sh]) => sw === w && sh === h)) expect([...base.keys()].sort()).toEqual([...KNOWN_AS_BUILT.keys()].filter((x) => x.startsWith(`${w}x${h} `)).sort());
      withInset(inset, () => {
        const m = modes(w, h);
        for (const [mode, boxes] of Object.entries(m)) expect(boxes.length, mode).toBeGreaterThanOrEqual(mode === "reconnecting" || mode === "waiting" ? 1 : 3);
        const v = violations(w, h);
        // B5: only 10.10's CLOSED_INFEASIBLE case (568 × 320 + 20 px: the closed cluster's row vs ↶) is let through
        const infeasible = CLOSED_INFEASIBLE.has(`${w}x${h} ${inset.right}/${inset.bottom}/${inset.top}`);
        const fresh = [...v.keys()].filter((x) => !base.has(x));
        expect(fresh.filter((x) => !(infeasible && closedRowOverlap(x))), "new HUD layout breaks under the top inset").toEqual([]);
        if (infeasible) expect(fresh.filter(closedRowOverlap).length, "liveness: the known case still happens (else delete the exception)").toBeGreaterThan(0);
        for (const [k, now] of v) {
          if (!base.has(k)) continue; // the CLOSED_INFEASIBLE lines above
          const was = base.get(k) as number;
          if (k.endsWith("of the centre")) expect(now, `${k}: moved closer to the survivor`).toBeGreaterThanOrEqual(was - TOLERANCE_PX);
          else expect(now, `${k}: moved further into the move-stick half`).toBeLessThanOrEqual(was + TOLERANCE_PX);
        }
        for (const [mode, boxes] of Object.entries(m)) for (const b of boxes) expect(b.y, `${w}x${h} ${mode} ${b.id}: below the top inset`).toBeGreaterThanOrEqual(inset.top - 1e-6);
      });
    });
    it(`${tag}: the top band, banners and boss arrival banner`, () => withInset(inset, () => checkTopBand(w, h)));
    it(`${tag}: the loot line`, () => withInset(inset, () => checkLootLine(w, h)));
    it(`${tag}: the ping button and wheel`, () => withInset(inset, () => checkPing(w, h)));
    it(`${tag}: the held-teammate chips stay under the money line, clear of every control and the survivor`, () =>
      withInset(inset, () => {
        const chips = heldChipsBox();
        const money = layoutMoneyLine(INSET, K, { x: 0, y: 0, w: 0, h: 0 });
        expect(chips.y).toBeGreaterThanOrEqual(money.y + money.h);
        expect(rectCentreGap(chips.x, chips.y, chips.w, chips.h, w / 2, h / 2)).toBeGreaterThanOrEqual(CENTRE_CLEAR_CSS_PX);
        for (const [mode, boxes] of Object.entries(modes(w, h))) if (mode !== "reconnecting") for (const b of boxes) expect(overlaps(chips, b), `${w}x${h} ${mode} ${b.id}`).toBe(false);
      }));
  }

  it("B5: the top band overlaps the inset — the first row (☰, wave line) sits max(12, inset + 4) px down; no inset: unchanged", () => {
    for (const t of [0, 4, 8, 20, 47]) {
      const ins = { left: 0, right: 0, top: t, bottom: 0 };
      expect(layoutWaveLine(844, ins, K, { x: 0, y: 0, w: 0, h: 0 }).y + WAVE_PLATE_PAD_Y).toBe(Math.max(12, t + 4)); // Story 9.7a: its plate reaches 3 px above the line
      expect(layoutPingButton(844, ins, K, { x: 0, y: 0, w: 0, h: 0 }).y).toBe(Math.max(12, t + 4));
      expect(layoutHpBar(ins, K, { x: 0, y: 0, w: 0, h: 0 }).y).toBeGreaterThanOrEqual(t); // the HP bar's backing stays out of the inset
    }
  });

  it("the usual insets are back after each case (no leak into the other tests)", () => {
    expect(INSET).toBe(BASE_INSET);
  });
});

/**
 * Story 9.7d R1 (designer 2026-11-29): the Behemoth's DANGER edge panel steps inward past ☰, ping, swap and quick-use at
 * its height — at every bearing (1° steps) the panel and its chevrons keep `DANGER_BUTTON_GAP_CSS_PX` off those buttons,
 * stay inside the safe area, and the marker still points at the boss (its angle is the bearing's). Covers deferred-work's
 * "DANGER touches ☰'s bottom edge".
 */
describe("Story 9.7d R1: the DANGER edge panel keeps off the HUD buttons", () => {
  const sizes: readonly [number, number][] = [[568, 320], [640, 360], [800, 360], [844, 390], [1280, 720], [1920, 1080]];
  const insets: readonly Inset[] = [BASE_INSET, { left: 0, right: 0, top: 0, bottom: 0 }, ...TOP_CASES.map((c) => c.inset)];
  for (const [w, h] of sizes)
    for (const ins of insets)
      it(`${w} × ${h}, insets ${ins.left}/${ins.right}/${ins.top}/${ins.bottom}: every bearing, the panel and its chevrons are off ☰ / ping / swap / quick-use and inside the safe area`, () =>
        withInset(ins, () => {
          const keep = (modes(w, h).wave ?? []).filter((b) => b.id === "menu" || b.id === "ping" || b.id === "swap" || b.id === "consumable");
          expect(keep.length).toBe(4);
          const ps = hudFrameCssSize("danger");
          const pw = ps.w * PANEL_SCALE * K;
          const ph = ps.h * PANEL_SCALE * K;
          const mk = { visible: false, x: 0, y: 0, angle: 0, pulse: false, icon: 0 };
          const out = newDangerPlace();
          const gap = DANGER_BUTTON_GAP_CSS_PX * K - 1e-6;
          let shown = 0;
          for (let deg = 0; deg < 360; deg++) {
            const a = (deg * Math.PI) / 180;
            bossMarker(BOSS_STATE.WARNING, 0, w / 2 + Math.cos(a) * w * 3, h / 2 + Math.sin(a) * h * 3, w, h, MARKER_MARGIN_CSS_PX * K, mk);
            if (!mk.visible) continue;
            shown++;
            const p = placeDangerPanel(mk.x, mk.y, mk.angle, w, h, INSET, K, pw, ph, keep, keep.length, out);
            for (const b of keep) {
              const apart = p.fx + p.fw <= b.x - gap || b.x + b.w + gap <= p.fx || p.fy + p.fh <= b.y - gap || b.y + b.h + gap <= p.fy;
              expect(apart, `${deg}°: the DANGER panel touches ${b.id}`).toBe(true);
            }
            expect(p.x - pw / 2, `${deg}°: left`).toBeGreaterThanOrEqual(INSET.left * K - 1e-6);
            expect(p.x + pw / 2, `${deg}°: right`).toBeLessThanOrEqual(w - INSET.right * K + 1e-6);
            expect(p.y - ph / 2, `${deg}°: top`).toBeGreaterThanOrEqual(INSET.top * K - 1e-6);
            expect(p.y + ph / 2, `${deg}°: bottom`).toBeLessThanOrEqual(h - INSET.bottom * K + 1e-6);
            // it still points the boss's way: the panel is on the boss's half of the screen (or the middle third)
            if (Math.abs(Math.cos(a)) > 0.9) expect(Math.sign(p.x - w / 2) === Math.sign(Math.cos(a)) || Math.abs(p.x - w / 2) < w / 6, `${deg}°: points away`).toBe(true);
          }
          expect(shown).toBe(360);
        }));
  /**
   * Review M1: at a threshold bearing the all-or-nothing step flipped the panel 175–208 px every frame. With the hold
   * (DANGER_HOLD_CSS_PX) a stateful 0.01° sweep jumps at most once per threshold and direction, and a bearing
   * jittering ±0.005° round each threshold for 40 frames jumps at most once.
   */
  for (const [w, h] of sizes)
    for (const ins of insets)
      it(`${w} × ${h}, insets ${ins.left}/${ins.right}/${ins.top}/${ins.bottom}: review M1 — no flip-flop at a threshold bearing (0.01° sweeps both ways, ±0.005° jitter)`, () =>
        withInset(ins, () => {
          const keep = (modes(w, h).wave ?? []).filter((b) => b.id === "menu" || b.id === "ping" || b.id === "swap" || b.id === "consumable");
          const ps = hudFrameCssSize("danger");
          const pw = ps.w * PANEL_SCALE * K;
          const ph = ps.h * PANEL_SCALE * K;
          const mk = { visible: false, x: 0, y: 0, angle: 0, pulse: false, icon: 0 };
          const JUMP = 40 * K; // a step past a button moves it ≥ 64 px; the marker's own glide is < 1 px per 0.01°
          const at = (deg: number, out: ReturnType<typeof newDangerPlace>): number => {
            const a = (deg * Math.PI) / 180;
            bossMarker(BOSS_STATE.WARNING, 0, w / 2 + Math.cos(a) * w * 3, h / 2 + Math.sin(a) * h * 3, w, h, MARKER_MARGIN_CSS_PX * K, mk);
            return placeDangerPanel(mk.x, mk.y, mk.angle, w, h, INSET, K, pw, ph, keep, keep.length, out).x;
          };
          // the thresholds: where a fresh (stateless) placement jumps between neighbouring 0.01° bearings
          const thresholds: number[] = [];
          let prev = at(0, newDangerPlace());
          for (let c = 1; c <= 36000; c++) {
            const x = at(c / 100, newDangerPlace());
            if (Math.abs(x - prev) > JUMP) thresholds.push(c / 100);
            prev = x;
          }
          expect(thresholds.length, "the sweep finds the step thresholds (the check bites)").toBeGreaterThan(0);
          let worst = 0;
          for (const t of thresholds) {
            for (const dir of [1, -1]) {
              const out = newDangerPlace();
              let last = at(t - dir * 0.5, out);
              let jumps = 0;
              for (let c = -50; c <= 50; c++) {
                const x = at(t + (dir * c) / 100, out);
                if (Math.abs(x - last) > JUMP) jumps++;
                last = x;
              }
              expect(jumps, `${t}° swept ${dir > 0 ? "up" : "down"}: one jump at most`).toBeLessThanOrEqual(1);
            }
            const out = newDangerPlace();
            let last = at(t, out);
            let jumps = 0;
            for (let f = 0; f < 40; f++) {
              const x = at(t + (f % 2 ? 0.005 : -0.005), out);
              if (Math.abs(x - last) > JUMP) jumps++;
              last = x;
            }
            worst = Math.max(worst, jumps);
            expect(jumps, `${t}° ±0.005° for 40 frames: one jump at most`).toBeLessThanOrEqual(1);
          }
          expect(worst).toBeLessThanOrEqual(1);
        }));
});

/**
 * Story 9.7d R2 (designer 2026-11-29): while a centre banner shows — the M1 plate (1–3 lines, as `layoutBanner` places
 * it) or the boss's P1 arrival banner — the loot line goes just under it: never on the banner, off the top band, inside
 * the safe area, text ≥ 11 px. Without a banner it keeps its place. The survivor gap it keeps is logged (where the banner
 * leaves no room under it, R2 wins over the 48 px: the designer's rule).
 */
describe("Story 9.7d R2: the loot line goes under a centre banner", () => {
  const sizes: readonly [number, number][] = [[568, 320], [640, 360], [800, 360], [844, 390], [1280, 720], [1920, 1080]];
  const insets: readonly Inset[] = [BASE_INSET, { left: 0, right: 0, top: 0, bottom: 0 }, ...TOP_CASES.map((c) => c.inset)];
  const gaps: string[] = [];
  for (const [w, h] of sizes)
    for (const ins of insets)
      it(`${w} × ${h}, insets ${ins.left}/${ins.right}/${ins.top}/${ins.bottom}`, () =>
        withInset(ins, () => {
          const r0 = (): Box => ({ id: "", x: 0, y: 0, w: 0, h: 0 });
          const band: Box[] = [menu(w), { ...layoutHpBlock(INSET, K, r0()), id: "hp_block" }, { ...layoutMoneyLine(INSET, K, r0()), id: "money_line" }, { ...layoutWaveLine(w, INSET, K, r0()), id: "wave_line" }];
          const banners: Box[] = [];
          // the M1 plate: 62 / 82 / 102 px tall (title; + kicker; + a wrapped line), 240 px … the wrap width wide
          for (const ph of [62, 82, 102]) for (const pw of [240, bannerWrapWidth(w, INSET, K)]) banners.push({ ...layoutBanner(w, h, INSET, K, pw, ph, null, r0()), id: `M1 ${Math.round(pw)}×${ph}` });
          const p1 = layoutBossBanner(w, h, INSET.left, INSET.top, INSET.right, K, hudFrameCssSize("banner"), { x: 0, y: 0, w: 0, h: 0, barY: 0, barH: 0 });
          banners.push({ id: "P1 arrival banner", x: p1.x, y: p1.y, w: p1.w, h: p1.h });
          const free = layoutLootLine(w, INSET, K, 150 * K, { x: 0, y: 0, w: 0, h: 0, scale: 1 }, null, h, null);
          for (const b of banners)
            for (const px of [95, 150, 16 * 17 + 13 * 10]) {
              const r = layoutLootLine(w, INSET, K, px * K, { x: 0, y: 0, w: 0, h: 0, scale: 1 }, null, h, b);
              const line: Box = { id: `loot line ${px}px under ${b.id}`, x: r.x, y: r.y, w: r.w, h: r.h };
              expect(overlaps(line, b), `${w}x${h}: ${line.id} overlaps it`).toBe(false);
              for (const o of band) expect(overlaps(line, o), `${w}x${h}: ${line.id} overlaps ${o.id}`).toBe(false);
              expect(line.x, "left").toBeGreaterThanOrEqual(INSET.left * K - 1e-6);
              expect(line.x + line.w, "right").toBeLessThanOrEqual(w - INSET.right * K + 1e-6);
              expect(line.y + line.h, "bottom").toBeLessThanOrEqual(h - INSET.bottom * K + 1e-6);
              expect(18 * r.scale, `${line.id}: text ≥ 11 px`).toBeGreaterThanOrEqual(11 - 1e-9);
              if (px === 150) gaps.push(`${w}x${h} ${ins.top}/${ins.bottom} ${b.id}: survivor gap ${rectCentreGap(r.x, r.y, r.w, r.h, w / 2, h / 2).toFixed(0)} px`);
            }
          // no banner: the line keeps its place (unchanged from Story 7.12)
          expect(layoutLootLine(w, INSET, K, 150 * K, { x: 0, y: 0, w: 0, h: 0, scale: 1 }, null, h).y).toBe(free.y);
        }));
  it("the survivor gaps under a banner are logged", () => {
    expect(gaps.length).toBe(sizes.length * insets.length * 7);
    console.log(`[R2] ${gaps.filter((g) => / gap (\d+) px/.exec(g) && Number(/ gap (\d+) px/.exec(g)?.[1]) < 48).join("\n[R2] ")}`);
  });
});

/**
 * Story 9.7d R3 (designer 2026-11-29): a notice / toast (the queue, a crate's line, the auto-quality notice) goes in ONE
 * lane at the bottom centre: in every mode, at every size, with and without insets, it overlaps no control shown then
 * (Ready, centred; the Build cluster and panel; swap, quick-use, ↶; the vote; the wheel …) nor the weapon block (a long
 * name's plate + the other weapon's line above it), keeps the gap, stays in the safe area, never reaches the banner zone
 * (the M1 plate's and the P1 banner's places) and keeps text ≥ 11 px. The survivor gaps under 48 px are logged.
 */
describe("Story 9.7d R3: notices use one bottom-centre lane", () => {
  const sizes: readonly [number, number][] = [[568, 320], [640, 360], [800, 360], [844, 390], [1280, 720], [1920, 1080]];
  // the usual insets, none, and each size's top inset case (Story 10.5: 20 px at 568 × 320; 47 px from 640 × 360 up)
  const insetsFor = (w: number): Inset[] => [BASE_INSET, { left: 0, right: 0, top: 0, bottom: 0 }, ((w === 568 ? TOP_CASES[0] : TOP_CASES[1]) as { inset: Inset }).inset];
  // plate widths (CSS px): a short toast, the quality notice (≈ 46 chars of 15 px Oswald + pads, measured ≈ 335), a long
  // refusal line (at 800 px wide and up)
  const plates = [140, 370, 470];
  const ph = NOTICE_TEXT_CSS_PX * LINE_HEIGHT + 8;
  const ph2 = 2 * NOTICE_TEXT_CSS_PX * LINE_HEIGHT + 8;
  const near: string[] = [];
  const tall: string[] = [];
  for (const [w, h] of sizes)
    for (const ins of insetsFor(w))
      it(`${w} × ${h}, insets ${ins.left}/${ins.right}/${ins.top}/${ins.bottom}`, () =>
        withInset(ins, () => {
          const right = w - (WPN_RIGHT_CSS + INSET.right) * K;
          const bottom = h - (AMMO_MARGIN + INSET.bottom) * K;
          // the plate (206 px; 240 for a long name + tag) and the other weapon's line above it (icon + name + count)
          const wpnW = (w >= 800 ? 240 : WPN_PLATE_W) * K;
          const weapon: Box = { id: "weapon_block", x: right - wpnW, y: bottom - WPN_PLATE_H * K - 24 * K, w: wpnW, h: WPN_PLATE_H * K + 24 * K };
          const r0 = (): Box => ({ id: "", x: 0, y: 0, w: 0, h: 0 });
          const ww = bannerWrapWidth(w, INSET, K);
          const bannerZone: Box[] = [
            { ...layoutBanner(w, h, INSET, K, ww, 62, null, r0()), id: "M1 banner 1 line" },
            { ...layoutBanner(w, h, INSET, K, ww, 82, null, r0()), id: "M1 banner 2 lines" },
            { ...layoutBanner(w, h, INSET, K, ww, 102, null, r0()), id: "M1 banner 3 lines" },
          ];
          const p1 = layoutBossBanner(w, h, INSET.left, INSET.top, INSET.right, K, hudFrameCssSize("banner"), { x: 0, y: 0, w: 0, h: 0, barY: 0, barH: 0 });
          bannerZone.push({ id: "P1 banner", x: p1.x, y: p1.y, w: p1.w, h: p1.h });
          const gap = NOTICE_GAP_CSS_PX * K - 1e-6;
          for (const [mode, controls] of Object.entries(modes(w, h))) {
            // the weapon block shows in a wave only (HudScene › drawWeapon hides it under the build bar, the hand cluster,
            // the action bar and the vote; a waiting joiner has none)
            const keep = mode === "wave" || mode === "ping_wheel_wave" ? [...controls, weapon] : controls;
            for (const pw of plates.filter((p) => p <= 400 || w >= 800)) {
              // wrapped on two lines: NOTICE_WRAP_FRAC of the text's width (+ the pads), two text lines tall
              const pw2 = ((pw - 24) * NOTICE_WRAP_FRAC + 24) * K;
              const r = layoutNoticeLane(w, h, INSET, K, pw * K, ph * K, pw2, ph2 * K, keep, keep.length, newNoticePlace());
              const at = `${w}x${h} ${mode} ${pw}px notice`;
              for (const o of keep) {
                const apart = r.x + r.w <= o.x - gap || o.x + o.w <= r.x - gap || r.y + r.h <= o.y - gap || o.y + o.h <= r.y - gap;
                expect(apart, `${at} on/near ${o.id}`).toBe(true);
              }
              for (const z of bannerZone) if (overlaps({ id: "n", ...r }, z)) {
                  // a tall M1 plate (2–3 lines, 82–102 px, at the wrap width) reaches down to the lane at 568 × 320 and under a
                  // 47 px top inset (its bottom at 53–64 % of the height): logged (open question), not a fail
                  expect(z.id === "M1 banner 2 lines" || z.id === "M1 banner 3 lines", `${at} in the banner zone (${z.id})`).toBe(true);
                  // Story 9.7d D2: such a notice waits for the banner to end (never drawn over it)
                  expect(noticeWaits(r, z, K), `${at}: waits for ${z.id}`).toBe(true);
                  tall.push(`${w}x${h} ${ins.top}/${ins.bottom} ${mode} ${pw}px: notice y ${r.y.toFixed(1)}–${(r.y + r.h).toFixed(1)} (${r.lines} line${r.lines === 2 ? "s" : ""}), ${z.id} ${z.y.toFixed(1)}–${(z.y + z.h).toFixed(1)}`);
                }
              expect(r.x, `${at} left`).toBeGreaterThanOrEqual(INSET.left * K - 1e-6);
              expect(r.x + r.w, `${at} right`).toBeLessThanOrEqual(w - INSET.right * K + 1e-6);
              expect(r.y + r.h, `${at} bottom`).toBeLessThanOrEqual(h - INSET.bottom * K + 1e-6);
              expect(r.scale, `${at} text ≥ 11 px`).toBeGreaterThanOrEqual(NOTICE_MIN_SCALE - 1e-9);
              const g = rectCentreGap(r.x, r.y, r.w, r.h, w / 2, h / 2);
              if (pw === 370 && g < CENTRE_CLEAR_CSS_PX * K) near.push(`${w}x${h} ${ins.top}/${ins.bottom} ${mode}: survivor gap ${g.toFixed(0)} px (y ${r.y.toFixed(0)}, scale ${r.scale.toFixed(2)})`);
            }
          }
        }));
  it("the lane sits at the bottom centre where nothing is in the way (wave mode at 1280 × 720: under the survivor, centred)", () => {
    const r = layoutNoticeLane(1280, 720, BASE_INSET, 1, 370, ph, 0, 0, [], 0, newNoticePlace());
    expect(r.x + r.w / 2).toBeCloseTo(640, 6);
    expect(r.y + r.h).toBeCloseTo(720 - BASE_INSET.bottom - 24, 6);
  });
  it("the survivor gaps under 48 px are logged", () => {
    console.log(`[R3] ${near.length} cases under 48 px\n[R3] ${near.join("\n[R3] ")}`);
    console.log(`[R3] ${tall.length} cases overlapping a 2–3-line M1 banner\n[R3] ${tall.join("\n[R3] ")}`);
    expect(near.length).toBeGreaterThanOrEqual(0);
  });
});

/**
 * Story 9.7d Q1 (designer pick A, 2026-11-29): when the status chip and the gear don't fit beside the HP numbers without
 * squeezing the wave line, the gear goes to a row under the HP bar (the plate 24 px taller, the money plate and the held
 * chips 24 px lower). The switch (`hpGearBelow`) and, with the row shown, the top band, the loot line, the held chips and
 * the banners at every size, with and without insets.
 */
describe("Story 9.7d Q1: the gear row under the HP bar", () => {
  // the HP numbers at full HP ("HP 125 / 125", Oswald) and the BURNING chip (+ pads), CSS px, as HudScene measures them
  const NUM = 92;
  const CHIP = 70;
  it("the switch: the designer's case (568 × 320, 4 gear) goes under; no gear never does; wide screens keep it beside; never while the Behemoth is on", () => {
    expect(hpGearBelow(568, { left: 0, right: 0 }, 1, hpPlateBesideCss(NUM, CHIP, 4), 4, undefined, true), "boss on").toBe(false);
    const none = { left: 0, right: 0 };
    expect(hpGearBelow(568, none, 1, hpPlateBesideCss(NUM, CHIP, 4), 4)).toBe(true);
    expect(hpGearBelow(568, BASE_INSET, 1, hpPlateBesideCss(NUM, CHIP, 5), 5)).toBe(true);
    expect(hpGearBelow(568, BASE_INSET, 1, hpPlateBesideCss(NUM, CHIP, 0), 0)).toBe(false);
    for (const n of [1, 2, 3, 4, 5]) {
      expect(hpGearBelow(844, BASE_INSET, 1, hpPlateBesideCss(NUM, CHIP, n), n), `844 × 390, ${n} gear`).toBe(false);
      expect(hpGearBelow(1280, BASE_INSET, 1, hpPlateBesideCss(NUM, CHIP, n), n), `1280 × 720, ${n} gear`).toBe(false);
    }
    // the same at any dpr (k only scales)
    expect(hpGearBelow(568 * 3, none, 3, hpPlateBesideCss(NUM, CHIP, 4), 4)).toBe(true);
  });
  it("never flickers: the choice takes the widest chip whether a chip shows or not, so Burning / Acid / none and every HP give one answer", () => {
    // hpPlateBesideCss has no "chip shown" input: the HP value and the chip state can't change it
    for (const [w, ins] of [[568, BASE_INSET], [640, BASE_INSET], [800, BASE_INSET], [568, { left: 0, right: 0 }]] as const)
      for (let n = 0; n <= 5; n++) {
        const a = hpGearBelow(w, ins, 1, hpPlateBesideCss(NUM, CHIP, n), n);
        expect(hpGearBelow(w, ins, 1, hpPlateBesideCss(NUM, CHIP, n), n)).toBe(a);
      }
    // more gear never moves it back beside (monotone in n)
    for (const w of [568, 640, 800, 844]) {
      let was = false;
      for (let n = 0; n <= 5; n++) {
        const now = hpGearBelow(w, BASE_INSET, 1, hpPlateBesideCss(NUM, CHIP, n), n);
        if (was) expect(now, `${w}: ${n} gear`).toBe(true);
        was = now;
      }
    }
  });
  it("the plate with the gear beside: pads + numbers + 8 + the widest chip + 8 + the icons (20 px, 24 apart); ≥ 204 px", () => {
    expect(hpPlateBesideCss(NUM, CHIP, 4)).toBe(20 + NUM + 8 + CHIP + 8 + 4 * 24 - 4);
    expect(hpPlateBesideCss(NUM, CHIP, 0)).toBe(Math.max(204, 20 + NUM + 8 + CHIP));
    expect(hpPlateBesideCss(10, 10, 0)).toBe(204);
  });
  const sizes: readonly [number, number][] = [[568, 320], [640, 360], [800, 360], [844, 390]];
  for (const [w, h] of sizes)
    for (const ins of [BASE_INSET, { left: 0, right: 0, top: 0, bottom: 0 }] as Inset[])
      it(`${w} × ${h}, insets ${ins.left}/${ins.right}/${ins.top}/${ins.bottom}, gear row shown: the top band, banners and loot line keep every rule; the held chips sit under the money plate`, () =>
        withInset(ins, () => {
          try {
            reportHpGearBelow(true);
            expect(layoutHpBar(INSET, K, { x: 0, y: 0, w: 0, h: 0 }).h).toBeCloseTo((2 + 16 + 4 + 14 * LINE_HEIGHT + HP_GEAR_ROW_CSS_PX) * K, 6);
            checkTopBand(w, h, false);
            checkLootLine(w, h, false);
            const chips = heldChipsBox();
            const money = layoutMoneyLine(INSET, K, { x: 0, y: 0, w: 0, h: 0 });
            expect(chips.y, "the held chips under the money plate").toBeGreaterThanOrEqual(money.y + money.h);
            for (const [mode, boxes] of Object.entries(modes(w, h))) {
              if (mode === "reconnecting") continue;
              for (const b of boxes) expect(overlaps(chips, b), `${w}x${h} ${mode} ${b.id} vs the held chips`).toBe(false);
            }
            // R2 still holds under the taller plate: a loot line under an M1 banner (1–3 lines) stays off the HP plate and money
            for (const ph of [62, 82, 102]) {
              const m1 = layoutBanner(w, h, INSET, K, 240 * K, ph * K, null, { x: 0, y: 0, w: 0, h: 0 });
              const r = layoutLootLine(w, INSET, K, 150 * K, { x: 0, y: 0, w: 0, h: 0, scale: 1 }, null, h, m1);
              for (const o of [{ ...layoutHpBlock(INSET, K, { x: 0, y: 0, w: 0, h: 0 }), id: "hp" }, { ...layoutMoneyLine(INSET, K, { x: 0, y: 0, w: 0, h: 0 }), id: "money" }, { ...m1, id: "M1 banner" }])
                expect(overlaps({ id: "loot", x: r.x, y: r.y, w: r.w, h: r.h }, o as Box), `loot line vs ${o.id} (M1 ${ph} px)`).toBe(false);
            }
          } finally {
            reportHpGearBelow(false);
          }
        }));
});

/**
 * Story 9.7d review L2: the M1 loot text as drawn (`fitLootText`). The reviewer's probe: 568 × 320, 44 px side insets, the
 * longest name (tail ≈ 300 px at 14 px), the layout narrowed to 0.95 — the plate used to end at 537 px, past the safe edge
 * (524). At every size and inset, every name length, with and without a banner: the drawn plate stays inside the safe
 * area, holds the drawn text and keeps it ≥ 11 px.
 */
describe("Story 9.7d review L2: the loot plate never passes the safe right edge", () => {
  const LEAD = 22 + 6 - 4; // the dot spot before the text (HudScene: icon + gap − 4, × the layout's scale)
  const PAD = 6;
  const MIN_TS = 11 / 14;
  for (const [w, h] of [[568, 320], [640, 360], [800, 360], [844, 390], [1280, 720]] as const)
    for (const ins of [BASE_INSET, { left: 0, right: 0, top: 0, bottom: 0 }] as Inset[])
      it(`${w} × ${h}, insets ${ins.left}/${ins.right}`, () =>
        withInset(ins, () => {
          const r0 = { x: 0, y: 0, w: 0, h: 0 };
          const m1 = layoutBanner(w, h, INSET, K, 240 * K, 82 * K, null, { ...r0 });
          for (const tail of [60, 150, 240, 300, 340])
            for (const banner of [null, m1]) {
              const textW = (80 + tail) * K; // "BAG FOUND" ≈ 80 px + the tail, 14 px Oswald
              const r = layoutLootLine(w, INSET, K, textW + PAD * K, { ...r0, scale: 1 }, null, h, banner);
              const f = fitLootText(r, LEAD * K * r.scale, textW, PAD * K, MIN_TS, w - INSET.right * K, { ts: 1, x: 0, w: 0 });
              const at = `${w}x${h} tail ${tail}${banner ? " (banner)" : ""}`;
              expect(f.x + f.w, `${at}: right`).toBeLessThanOrEqual(w - INSET.right * K + 1e-6);
              expect(f.x, `${at}: left`).toBeGreaterThanOrEqual(INSET.left * K - 1e-6);
              expect(f.w, `${at}: holds the text`).toBeGreaterThanOrEqual(LEAD * K * r.scale + textW * f.ts + PAD * K - 1e-6);
              expect(14 * f.ts, `${at}: ≥ 11 px`).toBeGreaterThanOrEqual(11 - 1e-9);
              expect(f.ts, `${at}: never wider than the layout's text unless at the floor`).toBeLessThanOrEqual(Math.max(r.scale, MIN_TS) + 1e-9);
            }
        }));
  it("the reviewer's probe (568 × 320, 44 px insets, layout scale 0.95, a 300 px tail): ends at 524 px or before", () => {
    // the layout's rect for it: icon spot + (text + pad) × 0.95, right-aligned at the safe edge
    const rw = 28 * 0.95 + (80 + 300 + PAD) * 0.95;
    const r = { x: 524 - rw, y: 70, w: rw, h: 22, scale: 0.95 };
    const f = fitLootText(r, LEAD * 0.95, 80 + 300, PAD, MIN_TS, 568 - 44, { ts: 1, x: 0, w: 0 });
    expect(f.ts).toBeCloseTo(0.95, 9);
    expect(f.x + f.w).toBeLessThanOrEqual(524 + 1e-6);
    // the old rule (text at min(1, scale × 18 / 14) = 1, the plate widened to the right) ended past the edge
    expect(r.x + LEAD * 0.95 + (80 + 300) * 1 + PAD).toBeGreaterThan(524);
  });
});

/**
 * Story 9.7d D1 (designer 2026-11-29, "b"): with no room under a centre banner (the line would reach into the survivor's
 * 48 px) the loot line waits for the banner to end; with room it goes under the banner and keeps the 48 px. Every size,
 * inset and banner (M1 1–3 lines at two widths, the P1 banner): a line that doesn't wait keeps the survivor clear and
 * stays off the banner; the tall decay banner at 568 × 320 makes it wait (the check bites); no banner never does.
 */
describe("Story 9.7d D1: the loot line waits when there is no room under a banner", () => {
  const sizes: readonly [number, number][] = [[568, 320], [640, 360], [800, 360], [844, 390], [1280, 720], [1920, 1080]];
  const insetsFor = (w: number): Inset[] => [BASE_INSET, { left: 0, right: 0, top: 0, bottom: 0 }, ((w === 568 ? TOP_CASES[0] : TOP_CASES[1]) as { inset: Inset }).inset];
  let waited = 0;
  for (const [w, h] of sizes)
    for (const ins of insetsFor(w))
      it(`${w} × ${h}, insets ${ins.left}/${ins.right}/${ins.top}/${ins.bottom}`, () =>
        withInset(ins, () => {
          const r0 = { x: 0, y: 0, w: 0, h: 0 };
          const banners: Box[] = [];
          for (const ph of [62, 82, 102]) for (const pw of [240, bannerWrapWidth(w, INSET, K)]) banners.push({ ...layoutBanner(w, h, INSET, K, pw, ph * K, null, { ...r0 }), id: `M1 ${Math.round(pw)}×${ph}` });
          const p1 = layoutBossBanner(w, h, INSET.left, INSET.top, INSET.right, K, hudFrameCssSize("banner"), { x: 0, y: 0, w: 0, h: 0, barY: 0, barH: 0 });
          banners.push({ id: "P1", x: p1.x, y: p1.y, w: p1.w, h: p1.h });
          for (const px of [95, 150, 16 * 17 + 13 * 10]) {
            expect(lootLineWaits(w, INSET, K, px * K, null, h, null), "no banner: never waits").toBe(false);
            for (const b of banners) {
              if (lootLineWaits(w, INSET, K, px * K, null, h, b)) {
                waited++;
                continue;
              }
              const r = layoutLootLine(w, INSET, K, px * K, { ...r0, scale: 1 }, null, h, b);
              expect(rectCentreGap(r.x, r.y, r.w, r.h, w / 2, h / 2), `${w}x${h} ${b.id} ${px}px: shown, so it keeps the survivor's 48 px`).toBeGreaterThanOrEqual(CENTRE_CLEAR_CSS_PX * K - 1e-6);
              expect(overlaps({ id: "loot", ...r }, b), `${w}x${h} ${b.id}: off the banner`).toBe(false);
            }
          }
        }));
  it("the tall decay banner at 568 × 320 makes it wait; 1280 × 720 never does (the check bites)", () => {
    const b = layoutBanner(568, 320, BASE_INSET, 1, 464, 102, null, { x: 0, y: 0, w: 0, h: 0 });
    expect(lootLineWaits(568, BASE_INSET, 1, 150, null, 320, b)).toBe(true);
    const b2 = layoutBanner(1280, 720, BASE_INSET, 1, 600, 102, null, { x: 0, y: 0, w: 0, h: 0 });
    expect(lootLineWaits(1280, BASE_INSET, 1, 150, null, 720, b2)).toBe(false);
    expect(waited).toBeGreaterThan(0);
  });
});

/**
 * Story 9.7d D4 (designer 2026-11-29, "a"; reviewer L1): the boss's SLAM / CHARGE / THROW plate and its time bar step
 * past ☰ / ping / swap / quick-use with the DANGER panel. Every 0.1° bearing (state kept, as BossHud), every plate, the
 * R1 sizes × insets: neither the panel nor the plate (+ bar) touches a button; and the threshold sweep (0.01° both ways,
 * ±0.005° jitter) jumps at most once, as for M1.
 */
describe("Story 9.7d D4: the attack plate steps past the buttons with the DANGER panel", () => {
  const sizes: readonly [number, number][] = [[568, 320], [640, 360], [800, 360], [844, 390], [1280, 720], [1920, 1080]];
  const insets: readonly Inset[] = [BASE_INSET, { left: 0, right: 0, top: 0, bottom: 0 }, ...TOP_CASES.map((c) => c.inset)];
  const BELOW = 5; // the time bar under the plate: P1_BAR gap 2 + 3 px
  for (const [w, h] of sizes)
    for (const ins of insets)
      it(`${w} × ${h}, insets ${ins.left}/${ins.right}/${ins.top}/${ins.bottom}`, () =>
        withInset(ins, () => {
          const keep = (modes(w, h).wave ?? []).filter((b) => b.id === "menu" || b.id === "ping" || b.id === "swap" || b.id === "consumable");
          const ps = hudFrameCssSize("danger");
          const pw = ps.w * PANEL_SCALE * K;
          const ph = ps.h * PANEL_SCALE * K;
          const mk = { visible: false, x: 0, y: 0, angle: 0, pulse: false, icon: 0 };
          const gap = DANGER_BUTTON_GAP_CSS_PX * K - 1e-6;
          const apart = (a: { x: number; y: number; w: number; h: number }, b: Box): boolean => a.x + a.w <= b.x - gap || b.x + b.w + gap <= a.x || a.y + a.h <= b.y - gap || b.y + b.h + gap <= a.y;
          const place = (deg: number, out: ReturnType<typeof newDangerPlace>, lw: number, lh: number): ReturnType<typeof newDangerPlace> => {
            const a = (deg * Math.PI) / 180;
            bossMarker(BOSS_STATE.WARNING, 0, w / 2 + Math.cos(a) * w * 3, h / 2 + Math.sin(a) * h * 3, w, h, MARKER_MARGIN_CSS_PX * K, mk);
            return placeDangerPanel(mk.x, mk.y, mk.angle, w, h, INSET, K, pw, ph, keep, keep.length, out, lw, lh, BELOW * K);
          };
          for (const kind of ["slam", "charge", "throw"] as const) {
            const ls = hudFrameCssSize(kind);
            const lw = ls.w * PANEL_SCALE * K;
            const lh = ls.h * PANEL_SCALE * K;
            const out = newDangerPlace();
            for (let c = 0; c < 3600; c++) {
              const p = place(c / 10, out, lw, lh);
              expect(p.plate.w, "the plate is laid out").toBeGreaterThan(0);
              for (const b of keep) {
                expect(apart({ x: p.fx, y: p.fy, w: p.fw, h: p.fh }, b), `${kind} ${c / 10}°: the panel touches ${b.id}`).toBe(true);
                expect(apart(p.plate, b), `${kind} ${c / 10}°: the ${kind} plate touches ${b.id}`).toBe(true);
              }
            }
          }
          // no flip-flop with the plate (the M1 sweep; re-review RR1-M1: every plate, and a stateful ±0.005° jitter at
          // every jump a stateless or a stateful 0.01° sweep finds — a jump back is a flip-flop, at most one jump allowed)
          // 12 px: a step past a button moves it ≥ 64 px, a plate side flip (RR1-L1) ~24 px; the marker glides < 1 px per 0.01°
          const JUMP = 12 * K;
          const reversals = (xs: number[]): number => {
            let sign = 0;
            let n = 0;
            for (let i = 1; i < xs.length; i++) {
              const dx = (xs[i] as number) - (xs[i - 1] as number);
              if (Math.abs(dx) <= JUMP) continue;
              const sg = Math.sign(dx);
              if (sign !== 0 && sg !== sign) n++;
              sign = sg;
            }
            return n;
          };
          let jitters = 0;
          for (const kind of ["slam", "charge", "throw"] as const) {
            const ls = hudFrameCssSize(kind);
            const lw = ls.w * PANEL_SCALE * K;
            const lh = ls.h * PANEL_SCALE * K;
            type DP = ReturnType<typeof newDangerPlace>;
            const clone = (o: DP): DP => ({ ...o, plate: { ...o.plate } });
            const jitter = (t: number, o: DP, how: string): void => {
              const xs: number[] = [];
              for (let f = 0; f < 40; f++) xs.push(place(t + (f % 2 ? 0.005 : -0.005), o, lw, lh).x);
              let n = 0;
              for (let f = 1; f < xs.length; f++) if (Math.abs((xs[f] as number) - (xs[f - 1] as number)) > JUMP) n++;
              expect(n, `${kind} ${t}° ±0.005° for 40 frames (${how}): one jump at most`).toBeLessThanOrEqual(1);
              jitters++;
            };
            // stateful sweeps up and down (as a player circling the boss): at every jump, jitter from that exact state
            for (const dir of [1, -1]) {
              const st = newDangerPlace();
              let prevS = place(dir > 0 ? 0 : 360, st, lw, lh).x;
              for (let c = 1; c <= 36000; c++) {
                const t = dir > 0 ? c / 100 : 360 - c / 100;
                const before = clone(st);
                const xs = place(t, st, lw, lh).x;
                if (Math.abs(xs - prevS) > JUMP) jitter(t, before, dir > 0 ? "swept up" : "swept down");
                prevS = xs;
              }
            }
            // the stateless thresholds: a sweep across each never jumps back
            const jumps: number[] = [];
            let prev = place(0, newDangerPlace(), lw, lh).x;
            for (let c = 1; c <= 36000; c++) {
              const x = place(c / 100, newDangerPlace(), lw, lh).x;
              if (Math.abs(x - prev) > JUMP) jumps.push(c);
              prev = x;
            }
            for (const c of jumps) {
              const t = c / 100;
              for (const dir of [1, -1]) {
                const out = newDangerPlace();
                const xs: number[] = [place(t - dir * 0.5, out, lw, lh).x];
                for (let q = -50; q <= 50; q++) xs.push(place(t + (dir * q) / 100, out, lw, lh).x);
                expect(reversals(xs), `${kind} ${t}° swept ${dir > 0 ? "up" : "down"}: never jumps back`).toBe(0);
              }
            }
          }
          expect(jitters, "the sweeps find the jumps (the check bites)").toBeGreaterThan(0);
        }));
  it("re-review RR1-M1 repro: 640 × 360, insets 44/44/0/21, 336.61° ±0.005°, every plate + its 5 px bar: never alternates", () =>
    withInset(BASE_INSET, () => {
      for (const [w, h, deg] of [[640, 360, 336.61], [800, 360, 337.53], [800, 360, 344.57], [844, 390, 343.92], [844, 390, 350.78]] as const) {
        const keep = (modes(w, h).wave ?? []).filter((b) => b.id === "menu" || b.id === "ping" || b.id === "swap" || b.id === "consumable");
        const ps = hudFrameCssSize("danger");
        const mk = { visible: false, x: 0, y: 0, angle: 0, pulse: false, icon: 0 };
        for (const kind of ["slam", "charge", "throw"] as const) {
          const ls = hudFrameCssSize(kind);
          const at = (d: number, out: ReturnType<typeof newDangerPlace>): number => {
            const a = (d * Math.PI) / 180;
            bossMarker(BOSS_STATE.WARNING, 0, w / 2 + Math.cos(a) * w * 3, h / 2 + Math.sin(a) * h * 3, w, h, MARKER_MARGIN_CSS_PX * K, mk);
            return placeDangerPanel(mk.x, mk.y, mk.angle, w, h, INSET, K, ps.w * PANEL_SCALE * K, ps.h * PANEL_SCALE * K, keep, keep.length, out, ls.w * PANEL_SCALE * K, ls.h * PANEL_SCALE * K, 5 * K).x;
          };
          // reached by a 0.01° sweep from 3.4° below and from 3.4° above (the reviewer's flip came from above), then jitter
          for (const side of [-1, 1]) {
            const out = newDangerPlace();
            for (let q = 340; q >= 1; q--) at(deg + side * q * 0.01, out);
            const xs: number[] = [];
            for (let f = 0; f < 60; f++) xs.push(at(deg + (f % 2 ? 0.005 : -0.005), out));
            let n = 0;
            for (let f = 1; f < xs.length; f++) if (Math.abs((xs[f] as number) - (xs[f - 1] as number)) > 40 * K) n++;
            expect(n, `${w}x${h} ${deg}° ${kind} (from ${side > 0 ? "above" : "below"}): jumps`).toBeLessThanOrEqual(1);
          }
        }
      }
    }));
  it("the plate rule matches BossHud's: beside the panel toward the centre, above / below when the centre is more that way", () => {
    const o = newDangerPlace().plate;
    // a panel at the right edge, mid-height: the plate to its left
    placeAttackPlate(500, 160, 100, 30, 80, 24, 5, 568, 320, 1, o);
    expect(o.qx).toBeCloseTo(500 - (100 + 80) / 2 - 4, 9);
    expect(o.qy).toBe(160);
    // a panel at the top centre: the plate under it
    placeAttackPlate(284, 30, 100, 30, 80, 24, 5, 568, 320, 1, o);
    expect(o.qx).toBe(284);
    expect(o.qy).toBeCloseTo(30 + (30 + 24) / 2 - 8, 9);
    expect(o.h).toBe(24 + 5); // the time bar under it counts
  });
});
