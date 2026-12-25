import { DROP_PHASE } from "../objectives/objectiveState";
import { objectiveUsable } from "../objectives/props";
import { EVENT_KINDS, EVENT_PHASE, NPC_STATE } from "../events/eventState";
import { weaponIds } from "../combat/weapons";
import { crateRefusal } from "../economy/shop";
import type { Balance } from "../config/balance";
import type { World } from "../core/world";
import { activeSlot, flameSlotOnly, flameWeapons } from "../combat/loadout";
import type { PlayerInput } from "../net/input";
import type { PlayerState, PlayerStatus } from "../player/player";
import { MAX_PLAYERS } from "../net/messages";
import { MUZZLE_OFFSET_M } from "../config/constants";
import { zombieTypeOf } from "../zombies/zombiePool";
import { isRushing } from "../zombies/screamer";
import { clampGrabAim, grabAim, grabStatsOf, isGrabbed } from "../player/grab";
import { partnerOf } from "../zombies/chained";
import { isFleeingState, isBerserkState, isFrozenState, isGrabState, isLyingState, isRushState, isWindupState } from "../zombies/zombieTypes";
import { wayRoundShield } from "../zombies/shield";
import { bulletLineClear } from "../combat/cover";
import { segmentCircleT } from "../math/sweep";
import { ticksFor } from "../core/time";
import { boxBlocked } from "../player/freeSpot";
import { bossBodyOn } from "../boss/bossState";
import { flowCellAt, flowCellCenterX, flowCellCenterY, flowEdgeClosed } from "../zombies/flowField";
import { consumableIndex, consumableStats, molotovConeAt } from "../economy/consumables";

/**
 * A simple bot (Story 2.10, AC 5) for load tests (2.10), economy runs (3.10, 6.1) and balance
 * sweeps (10.8). Pure and deterministic: the same view gives the same input (no RNG, no clock),
 * and nothing is allocated per call. A view is built from a World (`botViewFromWorld`, headless
 * runs) or from net state (`tools/bots`, a real room).
 *
 * Decision order (the first that applies):
 * 0. (Story 15.7) a Grabber opens its arms within `grabAwayM`: away from it;
 * 1. a downed teammate within `reviveSearchM`: move to them, stop within `reviveStopM` (standing
 *    there revives them, Story 2.8);
 * 2. a zombie closer than `keepDistanceM`: back away from it;
 * 2b. (Story 5.6) the nearest zombie is a Spitter holding its spot just beyond my weapon's range (≤ `closeInExtraM` more): step toward it;
 * 2e. (Story 14.5) the side objective, when nobody is down, my HP is fine and no zombie is near: to its ring, and stay.
 * 2d. (Story 14.4) with a gun, the nearest zombie holds a shield toward me within `flankWithinM`: circle it at `flankDistM`
 *    (before rule 2: backing off never gets past a shield); after
 *    `heldS` of that without getting past it: to open ground first (`heldByShield`), before any event errand;
 * 2f. (Story 14.4) only the wave's last are left, a shield bearer among them, and the nearest is out of my range (or holds its
 *    shield toward me too far off to circle): go round
 *    the walls to it (before rule 3: a team that walks at its centre through a wall never helps the one they hold);
 * 3. farther than `regroupDistM` from the centre of the alive team: move toward it;
 * 4. (Epic 5 balance pass) the nearest zombie is one of the wave's last, marked rushers and out of my
 *    range: walk toward it (players see the marks and hunt them; a rusher wedged in a gap would
 *    otherwise never end the wave);
 * 5. otherwise stand still.
 *
 * 2c. (barricades stop bullets, designer 2026-11-23) the nearest zombie is in range but every zombie
 *    in range is behind cover: strafe sideways (90° left of it) to open a line.
 *
 * Always: aim at the nearest zombie I can hit (`shotZombie`: a clear bullet line, or any for a
 * launcher, whose lob flies over barricades; Story 14.4: none behind a shield held toward me, for a gun; Story 14.3: a warning
 * Screamer in range goes before every other; Story 15.7: before that a Grabber holding somebody, for the free player nearest
 * to it; a held player looks only at what its arms let it aim at) and fire while it is within the weapon's range.
 * A view that doesn't know cover (`knowsCover` false: `tools/bots` over the wire) aims at the nearest. `isMouse` is
 * false, so the bot gets aim assist like a phone player. It never swaps. Ready is tapped by the
 * client (`lobby.set_ready`), not here. Story 3.10: `shoppingList` is bought in each build phase
 * by `bots/botShop.ts` (headless `botBuildPhase`, and `tools/bots` over the wire), not here.
 */

export interface BotSelf {
  x: number;
  y: number;
  status: PlayerStatus;
  /** Range of the active weapon (m). */
  rangeM: number;
  /**
   * Story 5.5: with a launcher in hand, its lob range and shortest lob (m) and the muzzle offset
   * (body radius + muzzle): the aim's length then carries the target's distance (FR-A). 0 = not a launcher.
   */
  lobRangeM: number;
  minLobM: number;
  muzzleM: number;
  /** Story 5.12: HP now and max (the medkit rule). */
  hp: number;
  maxHp: number;
  /** Story 5.12: what my slot holds (null: empty) and a throwable's range (m; 0 = not a throwable). */
  consumableKind: "heal" | "grenade" | "molotov" | null;
  throwRangeM: number;
}

export interface BotMate {
  x: number;
  y: number;
  status: PlayerStatus;
}

export interface BotZombie {
  x: number;
  y: number;
  distM: number;
  /** Story 5.6 review M2: a stand-off zombie holding its spot (a Spitter, not rushing); false otherwise / unknown. */
  holdsSpot?: boolean;
  /** Epic 5 balance pass: one of the wave's last, marked zombies (FR30 rush); false otherwise / unknown. */
  rushing?: boolean;
  /** Story 14.4: I hold a gun and its shield covers it from me: the way round it (±1, `wayRoundShield`); 0 / absent: no shield in my way. */
  flankSide?: number;
  /** Story 14.4: one of the wave's last, and a shield bearer is still among them. */
  withShields?: boolean;
  /** Story 6.5: the target is the Behemoth (measured to its body's edge). */
  boss?: boolean;
}

/** What a bot can know. Preallocated by `createBotView`; filled in place each tick. */
export interface BotView {
  readonly self: BotSelf;
  /** Teammates `[0, teammateCount)`; the array keeps MAX_PLAYERS − 1 reusable entries. */
  readonly teammates: readonly BotMate[];
  teammateCount: number;
  /** Points at `zombie` when there is one, else null. */
  nearestZombie: BotZombie | null;
  /** Storage for the nearest zombie. */
  readonly zombie: BotZombie;
  /** True when `shotZombie` is filled (a World view); false: aim at `nearestZombie` (net view). */
  knowsCover: boolean;
  /** The nearest zombie within my range with a clear bullet line (any, for a launcher), else null. */
  shotZombie: BotZombie | null;
  /** Storage for `shotZombie`. */
  readonly shot: BotZombie;
  /** Story 15.4: a Stalker I am the one to watch: I turn to it, and walk up to it until I can shoot. Null: none. A World view only. */
  stareZombie: BotZombie | null;
  readonly stare: BotZombie;
  /** Story 15.4: a Stalker stands frozen (at `stare`) and I can shoot nobody: for a moment I turn my back to it, so that it comes. */
  turnAway: boolean;
  /**
   * Story 5.12: in a wave with a throwable in my slot, the zombie (within throw range) with the most
   * zombies within the item's radius, when that is at least `throwClusterMin`; else null.
   */
  throwTarget: BotZombie | null;
  readonly cluster: BotZombie;
  /**
   * Story 6.5: the way to the Behemoth (a World view only): the step toward it along the nav grid
   * (round barriers and cover), or 0, 0 when unknown. Rule 4 walks it instead of the straight line.
   */
  huntStepX: number;
  huntStepY: number;
  /** Story 14.4: a shield has held me up where there is no room to circle: the way to open ground, or 0, 0. A World view only. */
  openX: number;
  openY: number;
  /** Story 14.4: the side a wall turned me to while circling a shield, kept this many more ticks (`sideRound`). */
  keepSide: number;
  keepSideTicks: number;
  /** Story 14.4: the bot's memory (kept from tick to tick): how long a shield has held me up; ticks left of the walk to open ground. */
  heldTicks: number;
  openTicks: number;
  /**
   * Story 6.8 (AC 14): I stand in a stampede's lane while it warns or runs: the way out (sideways, to
   * the nearer edge), or 0, 0. A World view only.
   */
  laneOutX: number;
  laneOutY: number;
  /**
   * Stories 6.9 / 6.10 (sim liveness): an event errand — the landed crate (the nearest standing bot
   * that may take it) or the survivor (the nearest bot walks to it; its leader walks to the flag).
   * The direction to walk, or 0, 0. A World view only.
   */
  errandX: number;
  errandY: number;
  /** The errand says: stand still (on the crate; waiting for the survivor to catch up). */
  errandStop: boolean;
  /** Story 14.5: the side objective is safe enough to do: the way to it (0, 0: not now), and I stand in its ring. */
  objectiveX: number;
  objectiveY: number;
  objectiveStop: boolean;
  /** Story 15.5: I hold a flame weapon and a Firefighter is near (`bots.json › coldM`): swap to my other weapon, or (0, 0: no) the way from it. A World view only. */
  coldSwap: boolean;
  coldAwayX: number;
  coldAwayY: number;
  /** I put my flame weapon away for a Firefighter: I take it back once none is within `coldM` + `coldBackM`. */
  coldStowed: boolean;
  /** Story 15.7: a Grabber opens its arms at me: the way out of its reach, or 0, 0. A World view only. */
  grabAwayX: number;
  grabAwayY: number;
}

export interface BotConfig {
  keepDistanceM: number;
  /** Story 5.6: close in on a nearest zombie up to this far beyond my range (0: never). */
  closeInExtraM?: number;
  regroupDistM: number;
  reviveSearchM: number;
  reviveStopM: number;
  /** Story 3.10: shop item ids bought in this order in each build phase (`bots/botShop.ts`). */
  shoppingList?: readonly string[];
  /** Story 6.8: rule 2c's strafe side flip, in input seqs (absent: 64). */
  strafeFlipSeqs?: number;
  /** Story 5.12 (absent: 0.4 / 5). */
  medkitBelowHpFrac?: number;
  throwClusterMin?: number;
  /** Story 14.4 (absent: 0 = never circles). */
  flankWithinM?: number;
  flankDistM?: number;
}

/** The bot numbers from `config/balance/bots.json`. */
export const botConfigOf = (balance: Balance): BotConfig => balance.bots;

export function createBotView(): BotView {
  const teammates: BotMate[] = [];
  for (let i = 0; i < MAX_PLAYERS - 1; i++) teammates.push({ x: 0, y: 0, status: "alive" });
  return {
    self: { x: 0, y: 0, status: "alive", rangeM: 0, lobRangeM: 0, minLobM: 0, muzzleM: 0, hp: 1, maxHp: 1, consumableKind: null, throwRangeM: 0 },
    teammates,
    teammateCount: 0,
    nearestZombie: null,
    zombie: { x: 0, y: 0, distM: 0, holdsSpot: false, rushing: false },
    knowsCover: false,
    shotZombie: null,
    shot: { x: 0, y: 0, distM: 0, holdsSpot: false },
    stareZombie: null,
    stare: { x: 0, y: 0, distM: 0, holdsSpot: false },
    turnAway: false,
    throwTarget: null,
    cluster: { x: 0, y: 0, distM: 0, holdsSpot: false },
    huntStepX: 0,
    huntStepY: 0,
    openX: 0,
    openY: 0,
    keepSide: 0,
    keepSideTicks: 0,
    heldTicks: 0,
    openTicks: 0,
    laneOutX: 0,
    laneOutY: 0,
    errandX: 0,
    errandY: 0,
    errandStop: false,
    objectiveX: 0,
    objectiveY: 0,
    objectiveStop: false,
    coldSwap: false,
    coldAwayX: 0,
    coldAwayY: 0,
    coldStowed: false,
    grabAwayX: 0,
    grabAwayY: 0,
  };
}

/** Writes the move (a unit vector toward (dx, dy), or still) into `out`. */
function moveToward(out: PlayerInput, dx: number, dy: number): void {
  const d = Math.hypot(dx, dy);
  if (d === 0) {
    out.moveX = 0;
    out.moveY = 0;
    return;
  }
  out.moveX = dx / d;
  out.moveY = dy / d;
}

/** One tick's input for a bot. `seq` is the input's sequence number (one higher per tick). */
export function botInput(view: BotView, cfg: BotConfig, seq: number, out: PlayerInput): void {
  out.seq = seq;
  out.moveX = 0;
  out.moveY = 0;
  out.aimX = 0;
  out.aimY = 0;
  out.fire = false;
  out.swap = false;
  out.consumable = false;
  out.isMouse = false;
  const me = view.self;
  if (me.status !== "alive") return; // downed or out: nothing to do

  const z = view.nearestZombie;
  // Aim at one I can hit; with none, keep facing the nearest (no fire: it's out of range or behind cover).
  const target = view.knowsCover ? (view.stareZombie ?? view.shotZombie ?? z) : z;
  if (target) {
    const dx = target.x - me.x;
    const dy = target.y - me.y;
    const d = Math.hypot(dx, dy);
    if (d > 0) {
      // Story 5.5: a launcher lobs to the target's distance (from the muzzle, clamped to its lob range).
      const len = me.lobRangeM > 0 ? Math.min(1, Math.max(me.minLobM / me.lobRangeM, (d - me.muzzleM) / me.lobRangeM)) : 1;
      out.aimX = (dx / d) * len;
      out.aimY = (dy / d) * len;
      out.fire = target.distM <= me.rangeM && (!view.knowsCover || target === view.shotZombie);
      if (view.turnAway) {
        // Story 15.4: away from the Stalker, not from whatever else is nearest
        out.aimX = (me.x - view.stare.x) / view.stare.distM;
        out.aimY = (me.y - view.stare.y) / view.stare.distM;
        out.fire = false;
      }
    }
  }

  // Story 5.12: the quick-use slot (deterministic: no randomness). A medkit below the HP share; a
  // throwable at the densest cluster (the aim length carries the distance as a fraction of the throw's range).
  if (me.consumableKind === "heal" && me.hp < me.maxHp * (cfg.medkitBelowHpFrac ?? 0.4)) out.consumable = true;
  else if (me.consumableKind !== null && me.consumableKind !== "heal" && view.throwTarget) {
    const t = view.throwTarget;
    const dx = t.x - me.x;
    const dy = t.y - me.y;
    const d = Math.hypot(dx, dy);
    const range = me.throwRangeM; // review L5: the flagged input always carries the throw's own range
    if (d > 0 && range > 0) {
      const len = Math.min(1, Math.max(1e-3, (d - me.muzzleM) / range));
      out.aimX = (dx / d) * len;
      out.aimY = (dy / d) * len;
      out.fire = false; // this tick throws (the launcher would read the same aim)
      out.consumable = true;
    }
  }

  if (view.coldSwap) out.swap = true; // Story 15.5

  // 0. Story 15.7: a Grabber opens its arms: out of its reach before anything else.
  if (view.grabAwayX !== 0 || view.grabAwayY !== 0) {
    moveToward(out, view.grabAwayX, view.grabAwayY);
    return;
  }

  // 1. Revive the nearest downed teammate in reach.
  let best = -1;
  let bestD2 = cfg.reviveSearchM * cfg.reviveSearchM;
  let cx = me.x;
  let cy = me.y;
  let alive = 1;
  for (let i = 0; i < view.teammateCount; i++) {
    const m = view.teammates[i] as BotMate;
    if (m.status === "alive") {
      cx += m.x;
      cy += m.y;
      alive++;
      continue;
    }
    if (m.status !== "downed") continue;
    const dx = m.x - me.x;
    const dy = m.y - me.y;
    const d2 = dx * dx + dy * dy;
    if (d2 <= bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  if (best >= 0) {
    const m = view.teammates[best] as BotMate;
    if (bestD2 > cfg.reviveStopM * cfg.reviveStopM) moveToward(out, m.x - me.x, m.y - me.y);
    return;
  }

  // 1b. Story 6.8: out of a stampede's lane (bots don't shoot the armed car: the timer sets it off).
  // Story 6.9: out of a hissing gas leak's ring too (same field).
  if (view.laneOutX !== 0 || view.laneOutY !== 0) {
    moveToward(out, view.laneOutX, view.laneOutY);
    return;
  }
  // 1b'. Story 14.4: held up by a shield: to open ground first (an errand's straight line may lead into the wall I stand at).
  if (view.openX !== 0 || view.openY !== 0) {
    moveToward(out, view.openX, view.openY);
    return;
  }
  // 1c. Stories 6.9 / 6.10: an event errand (the crate, the survivor and its flag).
  if (view.errandStop || view.errandX !== 0 || view.errandY !== 0) {
    moveToward(out, view.errandStop ? 0 : view.errandX, view.errandStop ? 0 : view.errandY);
    return;
  }

  // 1d. Story 15.5: only fire in my hands and a Firefighter near: away from it.
  if (view.coldAwayX !== 0 || view.coldAwayY !== 0) {
    moveToward(out, view.coldAwayX, view.coldAwayY);
    return;
  }

  // 2d. Story 14.4: a shield toward me: circle it (tangent, plus a pull to `flankDistM`), firing at whatever else is in the open.
  if (z && z.flankSide !== undefined && z.flankSide !== 0 && z.distM <= (cfg.flankWithinM ?? 0) && z.distM > 0) {
    const rx = (me.x - z.x) / z.distM;
    const ry = (me.y - z.y) / z.distM;
    const pull = Math.max(-1, Math.min(1, (cfg.flankDistM ?? 0) - z.distM));
    moveToward(out, -ry * z.flankSide + rx * pull, rx * z.flankSide + ry * pull);
    return;
  }

  // 2. Back away from a zombie that is too close (Story 6.5: not from the Behemoth's body edge: its slam,
  // not its touch, is the danger, and backing off a boss behind cover would stall the fight).
  // Story 15.4: nor from the Stalker I hold with my eyes and walk up to (with a short weapon I'd stand between both rules for ever).
  if (z && z.distM < cfg.keepDistanceM && z.boss !== true && !(view.stareZombie && view.stareZombie.distM <= z.distM)) {
    moveToward(out, me.x - z.x, me.y - z.y);
    return;
  }

  // 2g. Story 15.4: a Stalker only my eyes hold, out of my range: toward it round the walls (a car's corner lets the look by, not me), watching it.
  if (view.stareZombie) {
    if (view.huntStepX !== 0 || view.huntStepY !== 0) moveToward(out, view.huntStepX, view.huntStepY);
    else moveToward(out, view.stareZombie.x - me.x, view.stareZombie.y - me.y);
    return;
  }

  // 2b. Story 5.6 (review M2): the nearest zombie is a Spitter holding its spot just out of my range
  // (6 m vs the 5 m Shotgun): step toward it so I can shoot back. Never for walking zombies.
  const extra = cfg.closeInExtraM ?? 0;
  if (z && z.holdsSpot === true && extra > 0 && z.distM > me.rangeM && z.distM <= me.rangeM + extra) {
    moveToward(out, z.x - me.x, z.y - me.y);
    return;
  }

  // 2e. Story 14.5: the side objective, when it is safe enough: walk to its ring and stand in it (rule 2 still backs off).
  if (view.objectiveStop) return;
  if (view.objectiveX !== 0 || view.objectiveY !== 0) {
    moveToward(out, view.objectiveX, view.objectiveY);
    return;
  }

  // 2c. Every zombie in range is behind cover (a barricade stops my bullets): strafe 90° left of the
  // nearest to open a line. (Not at a shield whose way round 2f knows: strafing never opens that line.)
  const wayRound = z !== null && z.withShields === true && (view.huntStepX !== 0 || view.huntStepY !== 0);
  if (z && view.knowsCover && view.shotZombie === null && z.distM <= me.rangeM && !wayRound) {
    // Story 6.8 (found by the 10-wave sim): the side flips every `bots.json › strafeFlipSeqs` inputs, so a bot
    // pinned against the bus by its strafe (always left) gets out of the pocket and opens a line.
    const side = ((seq / (cfg.strafeFlipSeqs ?? 64)) | 0) % 2 === 0 ? 1 : -1;
    moveToward(out, -(z.y - me.y) * side, (z.x - me.x) * side);
    return;
  }

  // 2f. Story 14.4: the last ones, shield bearers among them, hold someone else out of my range: go to them round the walls.
  if (wayRound) {
    moveToward(out, view.huntStepX, view.huntStepY);
    return;
  }

  // 3. Regroup toward the centre of the alive team (me included).
  cx /= alive;
  cy /= alive;
  const gx = cx - me.x;
  const gy = cy - me.y;
  if (gx * gx + gy * gy > cfg.regroupDistM * cfg.regroupDistM) {
    moveToward(out, gx, gy);
    return;
  }
  // 4. Hunt a marked rusher (Story 6.5: or the Behemoth, along its nav-grid way) out of my range.
  if (z && z.rushing === true && z.distM > me.rangeM) {
    if (view.huntStepX !== 0 || view.huntStepY !== 0) moveToward(out, view.huntStepX, view.huntStepY);
    else moveToward(out, z.x - me.x, z.y - me.y);
  }
  // 5. Otherwise stand still.
}

/**
 * Story 6.5 (the sims' bots only): steps from every free nav-grid cell to the Behemoth (Story 14.4: or a shield
 * bearer), a breadth-first search from its cell over the cells not walled by the map or a building, once per World
 * tick and target cell (shared by every bot that goes there). Bot code, not the simulation: it allocates once per grid size.
 */
const newWay = () => ({ world: null as World | null, key: -1, dist: new Int32Array(0), queue: new Int32Array(0), stepX: 0, stepY: 0 });
type Way = ReturnType<typeof newWay>;
const hunt = newWay();
/** Story 14.5: the same to the side objective, searched again only when the walls change. */
const toObjective = newWay();

/**
 * Fix bloater-car-corner (review round 2, the six-wave sim's timeout): a survivor (0.8 m) centred on a
 * 0.5 m cell reaches into all 8 neighbours, so the hunt's cell must be free with them, as its comment
 * always said. The code checked the cell alone, so the way led through slots one cell wide that no
 * survivor fits (two bots pressed for 32 minutes into a 0.5 m slot between a car and their own
 * barricade, while the Behemoth, which can't reach them, stood and threw).
 */
function huntCellClear(nav: World["pathing"]["nav"], cx: number, cy: number): boolean {
  const { cols, rows } = nav;
  for (let dy = -1; dy <= 1; dy++) {
    const y = cy + dy;
    if (y < 0 || y >= rows) return false;
    for (let dx = -1; dx <= 1; dx++) {
      const x = cx + dx;
      if (x < 0 || x >= cols) return false;
      const n = y * cols + x;
      if (nav.wallAt[n] !== 0 || nav.buildingAt[n] !== 0) return false;
    }
  }
  return true;
}

/** The cell nearest the way's target within two cells of `c`, or −1. */
function reachedCellRound(hunt: Way, nav: World["pathing"]["nav"], c: number): number {
  const cx = c % nav.cols;
  const cy = (c - cx) / nav.cols;
  let best = -1;
  for (let y = Math.max(0, cy - 2); y <= Math.min(nav.rows - 1, cy + 2); y++) {
    for (let x = Math.max(0, cx - 2); x <= Math.min(nav.cols - 1, cx + 2); x++) {
      const n = y * nav.cols + x;
      const d = hunt.dist[n] as number;
      if (d >= 0 && (best < 0 || d < (hunt.dist[best] as number))) best = n;
    }
  }
  return best;
}

/** The step from (x, y) toward the Behemoth or a shield bearer into `out.huntStepX/Y`: one search per World tick and target cell, shared by every bot. */
function huntStep(world: World, x: number, y: number, targetX: number, targetY: number, out: BotView): void {
  const nav = world.pathing.nav;
  wayStep(world, hunt, world.tick * nav.cells + flowCellAt(nav, targetX, targetY), targetX, targetY, x, y);
  out.huntStepX = hunt.stepX;
  out.huntStepY = hunt.stepY;
}

/** The step from (x, y) toward (toX, toY) into `hunt.stepX/Y`; the search is kept while `key` stays the same. */
function wayStep(world: World, hunt: Way, key: number, toX: number, toY: number, x: number, y: number): void {
  hunt.stepX = 0;
  hunt.stepY = 0;
  const nav = world.pathing.nav;
  if (nav.cells <= 1) return;
  if (hunt.world !== world || hunt.key !== key) {
    hunt.world = world;
    hunt.key = key;
    if (hunt.dist.length !== nav.cells) {
      hunt.dist = new Int32Array(nav.cells);
      hunt.queue = new Int32Array(nav.cells);
    }
    const { cols, rows } = nav;
    const dist = hunt.dist;
    dist.fill(-1);
    const start = flowCellAt(nav, toX, toY);
    let head = 0;
    let tail = 0;
    hunt.queue[tail++] = start;
    dist[start] = 0;
    while (head < tail) {
      const c = hunt.queue[head++] as number;
      const cx = c % cols;
      const cy = (c - cx) / cols;
      for (let k = 0; k < 4; k++) {
        const nx = cx + (k === 0 ? 1 : k === 1 ? -1 : 0);
        const ny = cy + (k === 2 ? 1 : k === 3 ? -1 : 0);
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        const n = ny * cols + nx;
        if (dist[n] !== -1) continue;
        // The target's own body cells are open (the search starts inside it); elsewhere a cell must keep a
        // survivor's body clear of walls and buildings (it and its 8 neighbours free).
        if ((dist[c] as number) > 8 && (!huntCellClear(nav, nx, ny) || flowEdgeClosed(nav, c, n))) continue;
        dist[n] = (dist[c] as number) + 1;
        hunt.queue[tail++] = n;
      }
    }
  }
  // Steer at a point a few cells down the way (a carrot): along a corridor, not into its wall.
  const cols = nav.cols;
  let c = flowCellAt(nav, x, y);
  // Story 14.4 found: a bot resting against a wall stands in a cell the search leaves out: start from the best one round it.
  if ((hunt.dist[c] as number) < 0) c = reachedCellRound(hunt, nav, c);
  if (c < 0 || (hunt.dist[c] as number) <= 0) return;
  for (let step = 0; step < HUNT_LOOKAHEAD_CELLS; step++) {
    const cx = c % cols;
    const cy = (c - cx) / cols;
    let best = -1;
    let bestD = hunt.dist[c] as number;
    for (let k = 0; k < 4; k++) {
      const nx = cx + (k === 0 ? 1 : k === 1 ? -1 : 0);
      const ny = cy + (k === 2 ? 1 : k === 3 ? -1 : 0);
      if (nx < 0 || ny < 0 || nx >= cols || ny >= nav.rows) continue;
      const d = hunt.dist[ny * cols + nx] as number;
      if (d >= 0 && d < bestD) {
        bestD = d;
        best = ny * cols + nx;
      }
    }
    if (best < 0) break;
    // Only as far as my body can walk straight: the point may lie behind a wall's end (Story 14.4 review M2).
    if (step > 0 && !walkClear(world, x, y, world.balance.player.radiusM, flowCellCenterX(nav, best), flowCellCenterY(nav, best))) break;
    c = best;
  }
  hunt.stepX = flowCellCenterX(nav, c) - x;
  hunt.stepY = flowCellCenterY(nav, c) - y;
}


/** Story 6.9: bots keep this far beyond the gas ring while it hisses. */
const GAS_MARGIN_M = 1.5;

/** Story 6.8 (AC 14): the way out of the active stampede's lane for a bot at (x, y), into `out.laneOut*`. */
function laneOut(world: World, x: number, y: number, out: BotView): void {
  const a = world.special.active;
  if (a.kind === GAS_KIND && a.phase === EVENT_PHASE.HISS) {
    // Story 6.9 (AC 8): out of the 6 m ring (so the sims don't wipe to it).
    const dx = x - a.x;
    const dy = y - a.y;
    const r = world.balance.events.gasLeak.radiusM + GAS_MARGIN_M;
    if (dx * dx + dy * dy < r * r) {
      out.laneOutX = dx === 0 && dy === 0 ? 1 : dx;
      out.laneOutY = dy;
    }
    return;
  }
  if (a.kind !== STAMPEDE_KIND || a.lane < 0) return;
  const l = world.map.stampedeLanes[a.lane];
  if (!l) return;
  const m = world.balance.bots.laneMarginM;
  if (x < l.minX - m || x > l.maxX + m || y < l.minY - m || y > l.maxY + m) return;
  if (l.dir === "e" || l.dir === "w") out.laneOutY = y - l.minY < l.maxY - y ? -1 : 1;
  else out.laneOutX = x - l.minX < l.maxX - x ? -1 : 1;
}
const STAMPEDE_KIND = EVENT_KINDS.indexOf("stampede");
const GAS_KIND = EVENT_KINDS.indexOf("gas_leak");
const CRATE_KIND = EVENT_KINDS.indexOf("supply_drop");
const SURVIVOR_KIND = EVENT_KINDS.indexOf("survivor");

/** True when `p` is the nearest standing player to (x, y) that passes `ok` (ties: insertion order). */
function nearestStanding(world: World, p: PlayerState, x: number, y: number, ok: (q: PlayerState) => boolean): boolean {
  let best: PlayerState | null = null;
  let bestD2 = Infinity;
  for (const q of world.players.values()) {
    if (q.status !== "alive" || !ok(q)) continue;
    const d2 = (q.x - x) ** 2 + (q.y - y) ** 2;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = q;
    }
  }
  return best === p;
}

const anyone = (): boolean => true;
let crateWorld: World | null = null;
let crateOf: Readonly<World["special"]["supplyDrop"]> | null = null;
const mayTakeCrate = (q: PlayerState): boolean => {
  const w = crateWorld as World;
  const d = crateOf ?? w.special.supplyDrop;
  const weapon = weaponIds(w.balance)[d.weapon];
  if (weapon === undefined || crateRefusal(q.loadout, weapon, d.level) !== null) return false;
  // Story 15.5: it would replace the weapon in hand; a bot never leaves itself with fire only (`flameSlotOnly`)
  const only = flameSlotOnly(flameWeapons(w.balance), q.loadout.slots[0].weapon, q.loadout.slots[1]?.weapon ?? null, weapon);
  return only === null || (only === q.loadout.active && q.loadout.swapTicks === 0); // (a swap that has begun counts: there is time to step off)
};
/**
 * PR #94 review M1: a bot on crate `d` at (x, y) that may take it but shouldn't (it swapped weapons during the claim, or stands there
 * for something else) steps off: a claim doesn't ask.
 */
function stepOffCrate(world: World, d: Readonly<World["special"]["supplyDrop"]>, p: PlayerState, x: number, y: number, out: BotView): void {
  const weapon = weaponIds(world.balance)[d.weapon];
  if (weapon === undefined || crateRefusal(p.loadout, weapon, d.level) !== null || mayTakeCrate(p)) return;
  const dx = p.x - x;
  const dy = p.y - y;
  const r = world.balance.events.supplyDrop.takeRadiusM + p.radiusM;
  if (dx * dx + dy * dy > r * r) return;
  out.errandX = dx === 0 && dy === 0 ? 1 : dx;
  out.errandY = dy;
}

/** Stories 6.9 / 6.10 (sim liveness): the bot's errand for the active event, into `out.errand*`. */
function errand(world: World, p: PlayerState, out: BotView): void {
  out.errandX = 0;
  out.errandY = 0;
  out.errandStop = false;
  if (p.status !== "alive") return;
  const a = world.special.active;
  const o = world.objective.drop; // Story 14.5: the Radio's crate, when the event has none on the ground
  if (o.phase === DROP_PHASE.LANDED && a.kind !== SURVIVOR_KIND && !(a.kind === CRATE_KIND && a.phase === EVENT_PHASE.LANDED)) {
    crateWorld = world;
    crateOf = o;
    if (nearestStanding(world, p, o.x, o.y, mayTakeCrate)) {
      out.errandX = o.x - p.x;
      out.errandY = o.y - p.y;
      out.errandStop = out.errandX * out.errandX + out.errandY * out.errandY < 0.09;
    } else stepOffCrate(world, o, p, o.x, o.y, out);
    crateWorld = null;
    crateOf = null;
  } else if (a.kind === CRATE_KIND && a.phase === EVENT_PHASE.LANDED) {
    crateWorld = world;
    crateOf = world.special.supplyDrop;
    if (nearestStanding(world, p, a.x, a.y, mayTakeCrate)) {
      out.errandX = a.x - p.x;
      out.errandY = a.y - p.y;
      out.errandStop = out.errandX * out.errandX + out.errandY * out.errandY < 0.09; // on it: stand still
    } else stepOffCrate(world, world.special.supplyDrop, p, a.x, a.y, out);
    crateWorld = null;
  } else if (a.kind === SURVIVOR_KIND) {
    const n = world.special.survivor;
    if (n.state === NPC_STATE.FOLLOWING && world.flameSlots[n.leaderSlot] === p.id) {
      // lead: to the flag, but never more than ~3 m ahead (it follows at 4.0 m/s; bots run 4.5)
      const gap = Math.hypot(p.x - n.x, p.y - n.y);
      if (gap < 3) {
        out.errandX = n.safeX - p.x;
        out.errandY = n.safeY - p.y;
      } else out.errandStop = true; // wait for it
    } else if (n.state === NPC_STATE.WAITING && nearestStanding(world, p, n.x, n.y, anyone)) {
      out.errandX = n.x - p.x;
      out.errandY = n.y - p.y;
    }
  }
}

/** How far inside the ring a bot stands (m). */
const RING_IN_M = 0.5;
let someoneDown = false;
const checkDown = (q: PlayerState): void => {
  if (q.status === "downed") someoneDown = true;
};
/** Story 14.5: the side objective, when it can be held and it is safe enough (`bots.json › objective…`), into `out.objective*`. */
function objectiveErrand(world: World, p: PlayerState, nearestM: number, out: BotView): void {
  const cfg = world.balance.bots;
  if (p.status !== "alive" || p.hp < p.maxHp * cfg.objectiveHpFrac || nearestM < cfg.objectiveSafeM || !objectiveUsable(world)) return;
  someoneDown = false;
  world.players.forEach(checkDown);
  if (someoneDown) return;
  const o = world.objective;
  const r = world.balance.objectives.ringM - RING_IN_M;
  if ((p.x - o.x) ** 2 + (p.y - o.y) ** 2 <= r * r) {
    out.objectiveStop = true;
    return;
  }
  wayStep(world, toObjective, world.obstacles.version * 4096 + world.buildings.wallVersion, o.x, o.y, p.x, p.y);
  out.objectiveX = toObjective.stepX;
  out.objectiveY = toObjective.stepY;
}

/** Story 6.5: cells the hunt looks ahead along its way. */
const HUNT_LOOKAHEAD_CELLS = 4;

/** The fill in progress (synchronous, so one shared record is enough: no closure per call). */
const fill: { view: BotView | null; selfId: string } = { view: null, selfId: "" };

function visitMate(p: PlayerState): void {
  const v = fill.view;
  if (!v || p.id === fill.selfId || v.teammateCount >= v.teammates.length) return;
  const m = v.teammates[v.teammateCount++] as BotMate;
  m.x = p.x;
  m.y = p.y;
  m.status = p.status;
}

/** Story 14.4: cover or a building stands one body width along the circle round (zx, zy), the way `side`. */
function wayBlocked(world: World, p: Readonly<PlayerState>, zx: number, zy: number, side: number): boolean {
  const d = Math.hypot(p.x - zx, p.y - zy);
  if (d === 0) return false;
  const step = (side * p.radiusM) / d;
  return boxBlocked(world, p.x - (p.y - zy) * step, p.y + (p.x - zx) * step, p.radiusM);
}

/**
 * Story 14.4: the side to circle: the short one, or the other when a wall stands in it. That one is kept for `flankKeepS` (about
 * one whole circle): choosing afresh every tick, a bot went back and forth in front of the wall for ever.
 */
function sideRound(world: World, p: Readonly<PlayerState>, zx: number, zy: number, short: number, out: BotView): number {
  if (out.keepSideTicks > 0) out.keepSideTicks--;
  const want = out.keepSideTicks > 0 ? out.keepSide : short;
  if (!wayBlocked(world, p, zx, zy, want) || wayBlocked(world, p, zx, zy, -want)) return want;
  out.keepSide = -want;
  out.keepSideTicks = ticksFor(world.balance.bots.flankKeepS);
  return -want;
}

/**
 * Story 14.4: circling a shield works in the open; between cars, in a corner or among barricades it can run from wall to wall
 * for ever (an immortal bot stood there for half an hour). After `bots.json › heldS` of it the bot walks to open ground
 * (`openStep`) for at most `openWalkS`, whatever stands in between: a walking player pushes zombies along (`updateZombies`
 * pass 4). The Riot zombie follows, and is circled there.
 */
function heldByShield(world: World, p: Readonly<PlayerState>, out: BotView): void {
  const bots = world.balance.bots;
  const z = out.zombie;
  const held = z.flankSide !== undefined && z.flankSide !== 0 && z.distM <= bots.flankWithinM;
  out.heldTicks = Math.max(0, out.heldTicks + (held ? 1 : -1));
  if (out.openTicks > 0) out.openTicks--;
  else if (out.heldTicks >= ticksFor(bots.heldS)) {
    out.heldTicks = 0;
    out.openTicks = ticksFor(bots.openWalkS);
  }
  if (out.openTicks === 0) return;
  if (!openStep(world, p, false, out) && !openStep(world, p, true, out)) out.openTicks = 0; // there (or no such place)
}

/** Story 14.4: `openStep`'s search (bot code, not the simulation: it allocates once per grid size). */
const open = { from: new Int32Array(0), queue: new Int32Array(0) };

/**
 * Story 14.4: the way to the nearest place with `bots.json › openM` clear of walls and buildings all round: a breadth-first search
 * over the nav grid's cells whose centre my body fits on, or (`tight`: a 1 m lane has none) every free cell, as the zombies walk.
 * False: I am there, or there is no way.
 */
function openStep(world: World, p: Readonly<PlayerState>, tight: boolean, out: BotView): boolean {
  const nav = world.pathing.nav;
  const openM = world.balance.bots.openM;
  if (nav.cells <= 1 || !boxBlocked(world, p.x, p.y, openM)) return false;
  if (open.from.length !== nav.cells) {
    open.from = new Int32Array(nav.cells);
    open.queue = new Int32Array(nav.cells);
  }
  const { cols, rows } = nav;
  const { from, queue } = open;
  from.fill(-1);
  const start = flowCellAt(nav, p.x, p.y);
  let head = 0;
  let tail = 0;
  let goal = -1;
  queue[tail++] = start;
  from[start] = start;
  while (head < tail && goal < 0) {
    const c = queue[head++] as number;
    const cx = c % cols;
    const cy = (c - cx) / cols;
    for (let k = 0; k < 4 && goal < 0; k++) {
      const nx = cx + (k === 0 ? 1 : k === 1 ? -1 : 0);
      const ny = cy + (k === 2 ? 1 : k === 3 ? -1 : 0);
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const n = ny * cols + nx;
      if (from[n] !== -1 || (tight ? nav.wallAt[n] !== 0 || nav.buildingAt[n] !== 0 || flowEdgeClosed(nav, c, n) : boxBlocked(world, flowCellCenterX(nav, n), flowCellCenterY(nav, n), p.radiusM))) continue;
      from[n] = c;
      queue[tail++] = n;
      if (!boxBlocked(world, flowCellCenterX(nav, n), flowCellCenterY(nav, n), openM)) goal = n;
    }
  }
  if (goal < 0) return false;
  // Walk at the farthest cell of the way with a clear straight line, else at the second one.
  let far = goal;
  let near = goal;
  let steps = 0;
  for (let n = goal; n !== start; n = from[n] as number) steps++;
  for (let k = steps; k > 2; k--) near = from[near] as number;
  while (far !== near && !walkClear(world, p.x, p.y, p.radiusM, flowCellCenterX(nav, far), flowCellCenterY(nav, far))) far = from[far] as number;
  out.openX = flowCellCenterX(nav, far) - p.x;
  out.openY = flowCellCenterY(nav, far) - p.y;
  return true;
}

/** Samples of `walkClear` (m): fine enough not to step over a corner that catches my body. */
const WALK_STEP_M = 0.05;

/** Story 14.4: a body fits all along the straight line from (fromX, fromY) to (x, y). */
function walkClear(world: World, fromX: number, fromY: number, radiusM: number, x: number, y: number): boolean {
  const n = Math.ceil(Math.hypot(x - fromX, y - fromY) / WALK_STEP_M);
  for (let k = 1; k <= n; k++) if (boxBlocked(world, fromX + ((x - fromX) * k) / n, fromY + ((y - fromY) * k) / n, radiusM)) return false;
  return true;
}

/** Story 14.4: this tick's shield bearers held toward me (scratch: `botViewFromWorld` fills it, at most `SHIELDS_SEEN`). */
const SHIELDS_SEEN = 16;
/** … a bot doesn't shoot this near past the arc's edge either (deg): its spread and the shield's turn send half of that into it. */
const SHOT_MARGIN_DEG = 5;
const shieldIds = new Int32Array(SHIELDS_SEEN);
let shieldCount = 0;

function collectShields(world: World, p: Readonly<PlayerState>, rangeM: number): void {
  const zs = world.zombies;
  const types = world.balance.zombies.types;
  shieldCount = 0;
  for (let i = 0; i < zs.aliveCount && shieldCount < SHIELDS_SEEN; i++) {
    const id = zs.aliveIds[i] as number;
    if (isLyingState(zs.state[id] as number)) continue; // Story 15.2: a bot takes it for a body
    const shield = types[zombieTypeOf(zs, id)]?.shield;
    if (!shield) continue;
    const x = zs.x[id] as number;
    const y = zs.y[id] as number;
    if ((x - p.x) ** 2 + (y - p.y) ** 2 <= rangeM * rangeM && wayRoundShield(shield.arcDeg, zs.facing[id] as number, x, y, p.x, p.y, SHOT_MARGIN_DEG) !== 0) shieldIds[shieldCount++] = id;
  }
}

/** A shield held toward me stands in my line to (x, y): the bullet would stop at it. */
function shieldInWay(world: World, p: Readonly<PlayerState>, x: number, y: number): boolean {
  const zs = world.zombies;
  for (let i = 0; i < shieldCount; i++) {
    const id = shieldIds[i] as number;
    if (segmentCircleT(p.x, p.y, x, y, zs.x[id] as number, zs.y[id] as number, world.balance.zombies.types[zombieTypeOf(zs, id)]?.radiusM ?? 0) >= 0) return true;
  }
  return false;
}

/** Story 15.5: fire can't hurt a Firefighter: within `bots.json › coldM` of one a bot takes its other weapon (and its flame weapon back once they are all gone), or keeps away when that is fire too. */
function coldNear(world: World, p: Readonly<PlayerState>, out: BotView): void {
  out.coldSwap = false;
  out.coldAwayX = 0;
  out.coldAwayY = 0;
  const z = world.zombies;
  const other = p.loadout.slots[p.loadout.active === 0 ? 1 : 0];
  const inHand = isFlame(world, activeSlot(p.loadout).weapon);
  if (inHand || !other || !isFlame(world, other.weapon)) out.coldStowed &&= inHand && p.loadout.swapTicks > 0; // in hand again, or sold
  if (p.loadout.swapTicks > 0 || (!inHand && !out.coldStowed)) return;
  const { coldM, coldBackM } = world.balance.bots;
  let best = (coldM + (inHand ? 0 : coldBackM)) ** 2;
  let near = -1;
  for (let k = 0; k < z.coldCount; k++) {
    const id = z.coldIds[k] as number;
    const d2 = ((z.x[id] as number) - p.x) ** 2 + ((z.y[id] as number) - p.y) ** 2;
    if (d2 < best) {
      best = d2;
      near = id;
    }
  }
  if (!inHand) out.coldSwap = near < 0;
  if (near < 0 || !inHand) return;
  if (other && !isFlame(world, other.weapon)) {
    out.coldSwap = out.coldStowed = true;
    return;
  }
  out.coldAwayX = p.x - (z.x[near] as number);
  out.coldAwayY = p.y - (z.y[near] as number);
}
const free = (q: PlayerState): boolean => !isGrabbed(q);
const isFlame = (world: World, weapon: string): boolean => world.balance.weapons[weapon]?.kind === "flame";

/** Fills `out` from a World (headless bots). A missing player reads as "out" with no zombie. */
export function botViewFromWorld(world: World, playerId: string, out: BotView): void {
  out.teammateCount = 0;
  out.objectiveX = 0;
  out.objectiveY = 0;
  out.objectiveStop = false;
  out.huntStepX = 0;
  out.huntStepY = 0;
  out.openX = 0;
  out.openY = 0;
  out.laneOutX = 0;
  out.laneOutY = 0;
  out.grabAwayX = 0;
  out.grabAwayY = 0;
  out.nearestZombie = null;
  out.knowsCover = true;
  out.shotZombie = null;
  out.stareZombie = null;
  out.turnAway = false;
  out.throwTarget = null;
  const p = world.players.get(playerId);
  const self = out.self;
  if (!p) {
    self.status = "out";
    return;
  }
  self.x = p.x;
  self.y = p.y;
  self.status = p.status;
  laneOut(world, p.x, p.y, out); // Story 6.8
  errand(world, p, out); // Stories 6.9 / 6.10
  coldNear(world, p, out); // Story 15.5
  const stats = world.balance.weapons[activeSlot(p.loadout).weapon];
  self.rangeM = stats?.rangeM ?? 0;
  self.lobRangeM = stats?.kind === "launcher" ? stats.lobRangeM : 0; // Story 5.5
  self.minLobM = stats?.kind === "launcher" ? stats.minLobM : 0;
  self.muzzleM = p.radiusM + MUZZLE_OFFSET_M;
  // Story 5.12: the slot and HP.
  self.hp = p.hp;
  self.maxHp = p.maxHp;
  const cs = p.consumableCount > 0 ? consumableStats(world.balance, p.consumable) : undefined;
  self.consumableKind = cs?.kind ?? null;
  self.throwRangeM = cs && cs.kind !== "heal" ? (cs.throwRangeM ?? 0) : 0;
  fill.view = out;
  fill.selfId = playerId;
  world.players.forEach(visitMate);
  fill.view = null;
  const zs = world.zombies;
  let bestD2 = Infinity;
  let bx = 0;
  let by = 0;
  let bid = -1;
  const lobs = self.lobRangeM > 0; // a lob flies over barricades: every target is clear
  const range2 = self.rangeM * self.rangeM;
  const types = world.balance.zombies.types;
  const gun = stats?.kind === "gun"; // Story 14.4: only bullets stop at a shield
  let shotD2 = Infinity;
  let shotId = -1;
  let anyShield = false;
  const grab = grabStatsOf(world.balance); // Story 15.7
  const held = grab !== undefined && isGrabbed(p);
  let awayD2 = world.balance.bots.grabAwayM ** 2;
  const linemanD2 = world.balance.bots.linemanM ** 2; // Story 15.6
  let frozen = false;
  if (gun) collectShields(world, p, self.rangeM);
  else shieldCount = 0;
  for (let i = 0; i < zs.aliveCount; i++) {
    const id = zs.aliveIds[i] as number;
    if (isLyingState(zs.state[id] as number)) continue; // Story 15.2: a bot takes it for a body
    const zx = zs.x[id] as number;
    const zy = zs.y[id] as number;
    const dx = zx - p.x;
    const dy = zy - p.y;
    const d2 = dx * dx + dy * dy;
    if (held) {
      clampGrabAim(p, dx, dy, grab);
      if (grabAim.x !== dx || grabAim.y !== dy) continue; // Story 15.7: behind me: I can't turn to it (the one that holds me, first of all)
    }
    if (d2 < bestD2) {
      bestD2 = d2;
      bx = zx;
      by = zy;
      bid = id;
    }
    const zt = types[zombieTypeOf(zs, id)];
    if (zt?.shield) anyShield = true;
    if (zt?.grab !== undefined && isWindupState(zs.state[id] as number) && d2 < awayD2) {
      awayD2 = d2;
      out.grabAwayX = d2 > 0 ? -dx : 1;
      out.grabAwayY = -dy;
    }
    // Story 15.7: whoever holds a friend comes first of all, for the free player nearest to it.
    const holder = isGrabState(zs.state[id] as number) && nearestStanding(world, p, zx, zy, free);
    // Story 14.3: a warning Screamer in range counts as the nearest (the scream must be stopped).
    // Story 15.6: a Lineman near comes right after it, for the player nearest to it: the turrets that would do it are off.
    // Story 15.3: so does a Looter that runs, for the player nearest to it (it has their money); nobody goes after it.
    const rank = holder ? -2 : zt?.scream !== undefined && isWindupState(zs.state[id] as number) ? -1 : zt?.drain !== undefined && d2 <= linemanD2 && nearestStanding(world, p, zx, zy, anyone) ? -0.75 : isFleeingState(zs.state[id] as number) && nearestStanding(world, p, zx, zy, anyone) ? -0.5 : d2;
    const open = rank < shotD2 && d2 <= range2 && !(shieldCount > 0 && shieldInWay(world, p, zx, zy));
    if (zt?.stalk !== undefined && isFrozenState(zs.state[id] as number)) {
      frozen = true;
      out.stare.x = zx;
      out.stare.y = zy;
      out.stare.distM = Math.sqrt(d2);
    }
    // Story 15.4: a Stalker is shot by its distance, as any other. The player nearest to it watches it from as far as looks hold it, while they can shoot nobody.
    const mine = zt?.stalk !== undefined && d2 <= zt.stalk.watchM * zt.stalk.watchM && nearestStanding(world, p, zx, zy, anyone);
    if (mine && bulletLineClear(world, p.x, p.y, zx, zy)) {
      out.stare.x = zx;
      out.stare.y = zy;
      out.stare.distM = Math.sqrt(d2);
      out.stareZombie = out.stare;
    }
    if (open && (lobs || bulletLineClear(world, p.x, p.y, zx, zy))) {
      shotD2 = rank;
      shotId = id;
      out.shot.x = zx;
      out.shot.y = zy;
      out.shot.distM = Math.sqrt(d2);
      out.shotZombie = out.shot;
    }
  }
  // Story 15.8: one of the Chained is next: of the two the one with more health, so that they die together (nobody else is passed over for it).
  const other = shotId < 0 || (held && grab) ? -1 : partnerOf(world, shotId);
  if (other >= 0 && (zs.hp[other] as number) > (zs.hp[shotId] as number)) {
    const zx = zs.x[other] as number;
    const zy = zs.y[other] as number;
    const d2 = (zx - p.x) ** 2 + (zy - p.y) ** 2;
    if (d2 <= range2 && !(shieldCount > 0 && shieldInWay(world, p, zx, zy)) && (lobs || bulletLineClear(world, p.x, p.y, zx, zy))) {
      out.shot.x = zx;
      out.shot.y = zy;
      out.shot.distM = Math.sqrt(d2);
    }
  }
  // Story 6.5: the Behemoth is a target like a zombie (measured to its body's edge, aimed at its centre),
  // so the bots fight it and a boss wave can end (F11) in the sims.
  const boss = world.boss;
  if (held) clampGrabAim(p, boss.x - p.x, boss.y - p.y, grab);
  if (bossBodyOn(boss) && !(held && (grabAim.x !== boss.x - p.x || grabAim.y !== boss.y - p.y))) {
    const dx = boss.x - p.x;
    const dy = boss.y - p.y;
    const edge = Math.max(0, Math.sqrt(dx * dx + dy * dy) - world.balance.boss.radiusM);
    const d2 = edge * edge;
    if (d2 < bestD2) {
      bestD2 = d2;
      bx = boss.x;
      by = boss.y;
      bid = -1;
    }
    huntStep(world, p.x, p.y, boss.x, boss.y, out);
    if (d2 < shotD2 && d2 <= range2 && (lobs || bulletLineClear(world, p.x, p.y, boss.x, boss.y))) {
      out.shot.x = boss.x;
      out.shot.y = boss.y;
      out.shot.distM = edge;
      out.shotZombie = out.shot;
    }
  }
  if (bestD2 < Infinity) {
    out.zombie.x = bx;
    out.zombie.y = by;
    out.zombie.distM = Math.sqrt(bestD2);
    // Review M2: a Spitter holds its spot unless it rushes (FR30: then it walks in between spits).
    out.zombie.holdsSpot = bid >= 0 && world.balance.zombies.types[zombieTypeOf(zs, bid)]?.spit !== undefined && !isRushState(zs.state[bid] as number);
    const shield = bid >= 0 && gun ? types[zombieTypeOf(zs, bid)]?.shield : undefined;
    out.zombie.flankSide = shield ? wayRoundShield(shield.arcDeg, zs.facing[bid] as number, bx, by, p.x, p.y, world.balance.bots.flankMarginDeg) : 0; // Story 14.4
    if (out.zombie.flankSide !== 0) out.zombie.flankSide = sideRound(world, p, bx, by, out.zombie.flankSide, out);
    out.zombie.boss = bid < 0;
    const state = bid < 0 ? 0 : (zs.state[bid] as number);
    // Story 6.5: the bots hunt the Behemoth like the last rushers (out of range: walk to it). Story 15.4: and a frozen Stalker of the last ones (a screaming Screamer, as before, not).
    out.zombie.rushing = bid < 0 || isRushState(state) || ((isFrozenState(state) || isBerserkState(state)) && isRushing(world, bid));
    heldByShield(world, p, out);
    out.zombie.withShields = anyShield && bid >= 0 && out.zombie.rushing;
    if (out.zombie.withShields && (out.zombie.distM > self.rangeM || (out.zombie.flankSide !== 0 && out.zombie.distM > world.balance.bots.flankWithinM))) huntStep(world, p.x, p.y, bx, by, out);
    out.nearestZombie = out.zombie;
  }
  // Story 15.4: bots that can't get to a frozen Stalker (shut in by their own buildings, in each other's way) would hold it with their eyes for
  // ever: all of them look away for a moment now and then, at the same time; it comes nearer, and is shot.
  const bots = world.balance.bots;
  if (frozen && out.shotZombie === null && world.tick % ticksFor(bots.lookAwayEveryS) < ticksFor(bots.lookAwayS)) {
    out.stareZombie = null;
    out.turnAway = true;
  }
  if (out.shotZombie !== null) out.stareZombie = null; // who bites is shot first (review M1)
  if (out.stareZombie) huntStep(world, p.x, p.y, out.stare.x, out.stare.y, out); // round the walls (rule 2g)
  objectiveErrand(world, p, Math.sqrt(bestD2), out); // Story 14.5
  // Story 5.12: the densest cluster within throw range (waves only; at most CLUSTER_CANDIDATES tried).
  if (self.throwRangeM > 0 && world.run.phase === "wave" && cs && p.consumableCooldownTicks === 0) {
    const cone = cs.kind === "molotov" ? molotovConeAt(world.balance, consumableIndex(world.balance, p.consumable ?? "")) : null;
    if (!cone) {
      findCluster(world, p, self.muzzleM + self.throwRangeM, cs.radiusM ?? 0, cs.radiusM ?? 0, world.balance.bots.throwClusterMin, out);
      return;
    }
    // Story 9.18 (AC 9): a molotov's teardrop runs forward from the impact. Count the pack in its front
    // circle's radius, never pick one whose cone's back would reach me, then land short of the pack's
    // centre by half the front circle's distance so the cone covers it.
    const back = cone.d / 2;
    findCluster(world, p, self.muzzleM + self.throwRangeM, cone.r1, back + cone.r0, world.balance.bots.throwClusterMin, out);
    const t = out.throwTarget as BotZombie | null; // set by findCluster (TS narrowed it to null above)
    if (t && t.distM > 0) {
      const dx = (t.x - p.x) / t.distM;
      const dy = (t.y - p.y) / t.distM;
      const minD = Math.max(self.muzzleM + (cs.minThrowM ?? 0), cone.r0 + p.radiusM);
      const d = Math.min(self.muzzleM + self.throwRangeM, Math.max(minD, t.distM - back));
      t.x = p.x + dx * d;
      t.y = p.y + dy * d;
      t.distM = d;
    }
  }
}

/** Story 5.12: zombies tried as a cluster centre (nearest-first is not needed: the first ones in range). */
const CLUSTER_CANDIDATES = 48;

/** `clearM`: a centre nearer me than `clearM + my radius` is never picked (the blast or the fire would reach me). */
function findCluster(world: World, p: PlayerState, reachM: number, radiusM: number, clearM: number, min: number, out: BotView): void {
  const zs = world.zombies;
  const reach2 = reachM * reachM;
  const r2 = radiusM * radiusM;
  let best = min - 1;
  let tried = 0;
  for (let i = 0; i < zs.aliveCount && tried < CLUSTER_CANDIDATES; i++) {
    const id = zs.aliveIds[i] as number;
    if (isLyingState(zs.state[id] as number)) continue; // Story 15.2: a bot takes it for a body
    const cx = zs.x[id] as number;
    const cy = zs.y[id] as number;
    const dx = cx - p.x;
    const dy = cy - p.y;
    const d2 = dx * dx + dy * dy;
    // never at my own feet (the throw's minimum plus the blast must clear me)
    if (d2 > reach2 || d2 < (clearM + p.radiusM) * (clearM + p.radiusM)) continue;
    tried++;
    let n = 0;
    for (let k = 0; k < zs.aliveCount; k++) {
      const o = zs.aliveIds[k] as number;
      if (isLyingState(zs.state[o] as number)) continue;
      const ex = (zs.x[o] as number) - cx;
      const ey = (zs.y[o] as number) - cy;
      if (ex * ex + ey * ey < r2) n++;
    }
    if (n > best) {
      best = n;
      out.cluster.x = cx;
      out.cluster.y = cy;
      out.cluster.distM = Math.sqrt(d2);
      out.throwTarget = out.cluster;
    }
  }
}
