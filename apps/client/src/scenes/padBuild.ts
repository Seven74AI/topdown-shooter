import { PAD, type GamepadReader } from "../input/gamepads";
import { NAV_DOWN, NAV_LEFT, NAV_NONE, NAV_RIGHT, NAV_UP } from "../input/focusNav";

/**
 * Story 17.2: building with a controller (Story 5.23's no-pointer path: the building is carried in front of my
 * survivor). Pure: one frame's button presses → the HUD's press flags and a few requests for the Game scene.
 *
 * **How the two button sets switch.** The fight set (17.1) is the sticks, RB / R1, LB / L1, LT / L2 and Start; the
 * build set is A, B, X, Y and the d-pad. They share no button, so nothing switches by hand:
 * - the build set acts only in a build phase, while placing is possible (my survivor standing, no menu, shop or
 *   dialog) — in a wave these eight buttons do nothing, and behind a menu they are dropped (taken every frame, so a
 *   press never acts later);
 * - the fight set keeps working in a build phase as it does on touch, except that while a building is in my hands the
 *   right stick neither aims nor fires (Story 5.15's `holdBuildingInput`, unchanged), and the left stick always walks.
 *
 * What the buttons do (Epic 17's map; `B` = decision of this story):
 * | state | A / ✕ | B / ○ | X / □ | Y / △ | ◀ ▶ | ▲ | ▼ |
 * | a building in my hands | place | put away | rotate | undo | previous / next tile | put away, then my shop | – |
 * | hands empty | Ready (not in the 300 ms after the hand emptied) | – | pick up my nearest building | undo | open the Build panel on its tiles | my shop | select the nearest building |
 * | the Build panel's tiles | take the tile | close | pick up | undo | move the ring (▲ ▼ too) | (ring) | (ring) |
 * | a building selected (action bar) | press the ringed action | close | Move (pick it up) | undo | move the ring | close, then my shop | the next building in reach |
 */
export interface PadBuildButtons {
  a: boolean;
  b: boolean;
  x: boolean;
  y: boolean;
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
}

export const newPadBuildButtons = (): PadBuildButtons => ({ a: false, b: false, x: false, y: false, up: false, down: false, left: false, right: false });

/** Takes the eight build buttons' presses of controller `index` (every frame: none is kept for later). `index` < 0: none. */
export function takePadBuild(reader: GamepadReader, index: number, out: PadBuildButtons): PadBuildButtons {
  const on = index >= 0;
  out.a = on && reader.take(index, PAD.a);
  out.b = on && reader.take(index, PAD.b);
  out.x = on && reader.take(index, PAD.x);
  out.y = on && reader.take(index, PAD.y);
  out.up = on && reader.take(index, PAD.up);
  out.down = on && reader.take(index, PAD.down);
  out.left = on && reader.take(index, PAD.left);
  out.right = on && reader.take(index, PAD.right);
  return out;
}

/** The HUD fields the build buttons press and read (`HudModel` has them all). */
export interface PadBuildHud {
  confirmPressed: boolean;
  cancelPressed: boolean;
  rotatePressed: boolean;
  undoPressed: boolean;
  readyPressed: boolean;
  shopPressed: boolean;
  movePressed: boolean;
  repairClosePressed: boolean;
  /** The HUD's focus (`hudPadFocus.ts`): which group has the ring, a move (−1 none) and A. */
  padGroup: "" | "panel" | "action";
  padNav: number;
  padPress: boolean;
  /** A would be Ready now (the A prompt over Ready shows only then). */
  padReadyOk: boolean;
}

/** What the scene knows this frame. */
export interface PadBuildCtx {
  /** The controller is my input. */
  isPad: boolean;
  /** Placing is possible (a build phase, standing, a run on screen) and no menu, shop or dialog is up. */
  can: boolean;
  /** A building is in my hands. */
  holding: boolean;
  /** A building is selected (the action bar is up). */
  selected: boolean;
  /** The build bar is on screen (hands empty, nothing selected). */
  bar: boolean;
  /** 5.18's quiet window after the hand emptied (a press meant for Place does nothing else). */
  quiet: boolean;
  /** `pad.build.readyQuietMs` has not passed since the hand emptied or the last build press: A is not Ready yet. */
  readyQuiet: boolean;
}

/** The ring is on the Build panel's tiles (kept between frames by the scene). */
export interface PadBuildState {
  tiles: boolean;
}

/** What the scene must do itself (reused; reset every frame). */
export interface PadBuildOut {
  /** ◀ ▶ while holding: the previous (−1) / next (+1) build tile; 0 = none. */
  cycle: number;
  /** X with empty hands: pick up my nearest building. */
  pickUp: boolean;
  /** ▼: select the nearest building (again: the next one in reach). */
  select: boolean;
  /** ▲ while holding or with a building selected: my shop, once the build bar is back. */
  shopLater: boolean;
  /** The Build panel must be open (the ring is on its tiles) / must close. */
  panel: "" | "open" | "close";
}

export const newPadBuildOut = (): PadBuildOut => ({ cycle: 0, pickUp: false, select: false, shopLater: false, panel: "" });

export function routePadBuild(btn: Readonly<PadBuildButtons>, m: PadBuildHud, ctx: Readonly<PadBuildCtx>, st: PadBuildState, out: PadBuildOut): PadBuildOut {
  out.cycle = 0;
  out.pickUp = out.select = out.shopLater = false;
  out.panel = "";
  m.padNav = NAV_NONE;
  m.padPress = false;
  m.padReadyOk = false;
  if (!ctx.isPad || !ctx.can) {
    // the mouse or touch took over, a wave, a menu: no ring on the HUD, nothing pressed (the panel itself stays as it is)
    st.tiles = false;
    m.padGroup = "";
    return out;
  }
  if (ctx.holding) {
    st.tiles = false;
    m.padGroup = "";
    if (btn.a) m.confirmPressed = true;
    if (btn.x) m.rotatePressed = true;
    if (btn.y) m.undoPressed = true;
    if (btn.b) m.cancelPressed = true;
    else if (btn.up) {
      m.cancelPressed = true;
      out.shopLater = true;
    } else if (btn.left !== btn.right) out.cycle = btn.right ? 1 : -1;
    return out;
  }
  if (btn.y) m.undoPressed = true;
  if (ctx.selected) {
    st.tiles = false;
    m.padGroup = "action";
    if (btn.b) m.repairClosePressed = true;
    else if (btn.up) {
      m.repairClosePressed = true;
      out.shopLater = true;
    } else if (btn.x) m.movePressed = true;
    else if (btn.down) out.select = true;
    else if (btn.a) m.padPress = true;
    else if (btn.left !== btn.right) m.padNav = btn.right ? NAV_RIGHT : NAV_LEFT;
    return out;
  }
  if (!ctx.bar) {
    // nothing to press this frame (the bar is hidden: I'm waiting, or the ping chips are open)
    st.tiles = false;
    m.padGroup = "";
    return out;
  }
  if (st.tiles) {
    m.padGroup = "panel";
    out.panel = "open";
    if (btn.b) {
      st.tiles = false;
      m.padGroup = "";
      out.panel = "close";
    } else if (btn.x) out.pickUp = true;
    else if (btn.a) m.padPress = true;
    else if (btn.left !== btn.right) m.padNav = btn.right ? NAV_RIGHT : NAV_LEFT;
    else if (btn.up !== btn.down) m.padNav = btn.down ? NAV_DOWN : NAV_UP;
    return out;
  }
  m.padGroup = "";
  m.padReadyOk = !ctx.quiet && !ctx.readyQuiet;
  if (btn.left || btn.right) {
    st.tiles = true;
    m.padGroup = "panel";
    out.panel = "open";
  } else if (btn.x) out.pickUp = true;
  else if (btn.down) out.select = true;
  else if (btn.up) m.shopPressed = true;
  else if (btn.a && !ctx.quiet && !ctx.readyQuiet) m.readyPressed = true;
  return out;
}

/** What `nearBuilding` reads of a building. */
export interface NearBox {
  readonly id: number;
  readonly ownerId: string;
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

/**
 * The building nearest to (x, y) whose edge is within `reachM` (0 = inside it): its id, or 0. `owner` = only that
 * player's ("" = anybody's). `after` = the id selected now: the answer is then the next one farther away (ties by
 * id), wrapping to the nearest, so pressing again walks through every building in reach.
 */
export function nearBuilding(list: readonly NearBox[], x: number, y: number, reachM: number, owner: string, after = 0): number {
  let bestId = 0;
  let bestD = Number.POSITIVE_INFINITY;
  let nextId = 0;
  let nextD = Number.POSITIVE_INFINITY;
  let afterD = -1;
  if (after !== 0) {
    for (let i = 0; i < list.length; i++) {
      const b = list[i] as NearBox;
      if (b.id === after) afterD = edgeDistance(b, x, y);
    }
  }
  for (let i = 0; i < list.length; i++) {
    const b = list[i] as NearBox;
    if (owner !== "" && b.ownerId !== owner) continue;
    const d = edgeDistance(b, x, y);
    if (d > reachM) continue;
    if (d < bestD || (d === bestD && b.id < bestId)) {
      bestD = d;
      bestId = b.id;
    }
    if (afterD >= 0 && b.id !== after && (d > afterD || (d === afterD && b.id > after)) && (d < nextD || (d === nextD && b.id < nextId))) {
      nextD = d;
      nextId = b.id;
    }
  }
  return nextId !== 0 ? nextId : bestId;
}

function edgeDistance(b: NearBox, x: number, y: number): number {
  const dx = x < b.minX ? b.minX - x : x > b.maxX ? x - b.maxX : 0;
  const dy = y < b.minY ? b.minY - y : y > b.maxY ? y - b.maxY : 0;
  return Math.sqrt(dx * dx + dy * dy);
}

/** ◀ ▶ while holding: the index of the next tile I can take from `from` going `dir` (cap and money as the bar judges them), or −1. */
export function cycleTile(count: number, from: number, dir: number, canTake: (i: number) => boolean): number {
  if (count <= 0) return -1;
  let i = from;
  for (let n = 0; n < count; n++) {
    i = (((i + dir) % count) + count) % count;
    if (i === from) return -1;
    if (canTake(i)) return i;
  }
  return -1;
}
