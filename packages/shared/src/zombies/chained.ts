import { shotLineClear } from "../combat/cover";
import { moveZombieSwept } from "../combat/damage";
import type { TieStats } from "../config/balanceSchema";
import { isGodFor } from "../core/god";
import { ticksFor } from "../core/time";
import type { World } from "../core/world";
import { viewTickOfInput } from "../net/input";
import { isGrabbed } from "../player/grab";
import { knockPlayerDir } from "../player/knockback";
import type { PlayerState } from "../player/player";
import { DOG, howl } from "./chainedDog";
import { FLOW_UNREACHED, dropPairField, flowCellAt, requestPairField } from "./flowField";
import { sweepTouch, touch } from "./pairLine";
import { isZombieAlive } from "./zombiePool";
import { ZOMBIE_STATE, isRushState, zombieTypeIndex } from "./zombieTypes";

/**
 * Story 15.8 (Epic 15, designer 2026-12-24): the Chained, two zombies tied by a line. One pair at a time (`world.chained`).
 *
 * - **Spread:** they pass the nearest player on both sides (`besideM` left and right of them), walk on for `pastS` and come
 *   back. From `tightM` apart the line is tight. In the wave's last rush, lured or cut off from each other they don't spread.
 * - **Sweep:** a tight line that moves over a standing player knocks them `knockM` the way it moves, once every `againS`. No
 *   damage. A line cut by a wall or a car does nothing (`shotLineClear`: barricades don't cut it).
 * - **Never more than `lengthM` apart:** the one in front waits, and what pushes them further apart is taken back.
 * - **Cut, held back or getting nowhere** for `fileAfterS`: they walk in single file, the one nearer to the player first, until they are
 *   together and see the player. The one behind walks to the other by its own field (`pathing.pair`). When it can't get nearer,
 *   they change roles, so a pair on two sides of a wall walks back round its end.
 * - **Berserk:** one dies → the other rears up for `rearS` (BERSERK_WINDUP), then runs at `berserkMps` and hits for
 *   `berserkDamage` (BERSERK). The line does nothing any more.
 *
 * They go for the players only: a survivor to rescue (6.10) is none of theirs while a player stands, as for a Looter or a Grabber.
 *
 * The link is the two slots with their generations: a slot used again never inherits it.
 *
 * **Who is hit** is decided by what the player saw, as for shots (Story 2.12) and holds (15.7). A phone draws the horde a
 * little late and its own survivor at once. While it goes from the view of one input to the view of the next, it draws the
 * survivor going from where the first of them found them to where it left them. Exactly that move is tested against the line of
 * exactly those ticks (`lines`), without a gap: a view that jumps is swept through, one that stands still is moved on after
 * `lateS`. Offline and for bots it is the tick itself. The server alone decides; the knock goes out as a Brute's.
 *
 * Two people on a rope, or an owner (`chained`) with a dog on a leash (`chained_dog`, `chainedDog.ts`): the same rules, `kind` says which.
 *
 * No randomness, no allocation per tick (a player's record is made once).
 */

const CHAINED = zombieTypeIndex("chained");

/** So far (tests and sims; not read by the sim). `together`: second kills before the other went berserk. */
export const chainedStats = { pairs: 0, tight: 0, sweeps: 0, berserks: 0, together: 0, files: 0, swaps: 0, longestCutTicks: 0 };

/** Rows of `lines`: more than the longest view back (`lateS`, at most 1.5 s). */
const ROWS = 40;
/** Float32 rounding of positions. */
const LENGTH_EPS_M = 1e-3;

interface Seen {
  /** The line is tested up to this tick (a fraction: a phone draws between two ticks). */
  view: number;
  /** Where the last applied input found the player. */
  x: number;
  y: number;
  /** World tick of the last look (a gap: they were away, start over). */
  tick: number;
  /** The line can't knock them again before this tick. */
  safeTick: number;
}

export interface ChainedState {
  /** Pairs so far; 0: this run had none (then nothing here is part of a snapshot). */
  serial: number;
  /** The linked slots and their generations (−1: no link). */
  a: number;
  b: number;
  genA: number;
  genB: number;
  /** What ties them (`PAIR_KIND`). */
  kind: number;
  /** On a phone's mirror world only: the last pair, once its line is torn (−1: none). Its generations and kind are the ones above. */
  tornA: number;
  tornB: number;
  /** Which side of their way A takes (1 or −1), and that way. */
  side: number;
  wayX: number;
  wayY: number;
  /** Ticks they still walk on past the player (0: they come), and round which spot. */
  pastTicks: number;
  pastX: number;
  pastY: number;
  /** Ticks in a row they were cut off or got nowhere, and whether they walk in single file. */
  tiedTicks: number;
  /** Where their middle was when it last got somewhere. */
  restX: number;
  restY: number;
  file: boolean;
  /** Who goes first while cut or in file (the slot), and how long the other hasn't got on. */
  lead: number;
  stillTicks: number;
  stillX: number;
  stillY: number;
  /** The one that rears up, its generation, and the tick it runs. */
  rearId: number;
  rearGen: number;
  rearTick: number;
  /** The line after each tick (row = tick % ROWS): which pair's, tight or not, from A to B. */
  readonly lineTick: Int32Array;
  readonly lineSerial: Int32Array;
  readonly lineTight: Uint8Array;
  readonly line: Float64Array;
  readonly seen: Map<string, Seen>;
}

export function createChainedState(): ChainedState {
  return {
    serial: 0, a: -1, b: -1, genA: 0, genB: 0, kind: 0, tornA: -1, tornB: -1,
    side: 1, wayX: 1, wayY: 0, pastTicks: 0, pastX: 0, pastY: 0,
    tiedTicks: 0, restX: 0, restY: 0, file: false, lead: -1, stillTicks: 0, stillX: 0, stillY: 0,
    rearId: -1, rearGen: 0, rearTick: 0,
    lineTick: new Int32Array(ROWS).fill(-1),
    lineSerial: new Int32Array(ROWS),
    lineTight: new Uint8Array(ROWS),
    line: new Float64Array(ROWS * 4),
    seen: new Map(),
  };
}

/** Plain-data copy for `snapshotWorld`, only in a run that had a pair. */
export function snapshotChained(s: Readonly<ChainedState>) {
  if (s.serial === 0) return {};
  const { lineTick, lineSerial, lineTight, line, seen, ...rest } = s;
  return {
    chained: {
      ...rest,
      tornA: undefined, // (a phone's only)
      tornB: undefined,
      lines: Array.from(lineTick, (t, k) => [t, lineSerial[k], lineTight[k], ...line.subarray(k * 4, k * 4 + 4)]),
      seen: [...seen.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, r]) => [id, { ...r }]),
    },
  };
}

export function tieStatsOf(world: Readonly<World>): Readonly<TieStats> | undefined {
  return world.balance.zombies.types.chained?.tie;
}

function tieOf(world: Readonly<World>, id: number): Readonly<TieStats> | undefined {
  const t = world.zombies.type[id];
  return t === CHAINED || t === DOG ? tieStatsOf(world) : undefined;
}

const lives = (world: Readonly<World>, id: number, gen: number): boolean => isZombieAlive(world.zombies, id) && world.zombies.generation[id] === gen;

/** Both ends of the line live. */
export function pairLinked(world: Readonly<World>): boolean {
  const c = world.chained;
  return c.a >= 0 && lives(world, c.a, c.genA) && lives(world, c.b, c.genB);
}

/** What ties two zombies, on the wire (`CastStateView.pairKind`). Torn: one of the two died; who joins now draws the other as everybody does. */
export const PAIR_KIND = { NONE: 0, ROPE: 1, LEASH: 2, ROPE_TORN: 3, LEASH_TORN: 4 } as const;
export const pairKind = (world: Readonly<World>): number => (pairLinked(world) ? world.chained.kind : PAIR_KIND.NONE);

/** `pairKind` as the room state has it: with what tied the last pair of this wave, until the next one comes. */
export function pairOnWire(world: Readonly<World>): number {
  const { serial, kind } = world.chained;
  if (pairLinked(world) || serial === 0) return pairKind(world);
  return kind === PAIR_KIND.LEASH ? PAIR_KIND.LEASH_TORN : PAIR_KIND.ROPE_TORN;
}

/** A phone's mirror world: the link as the room state has it (the ids' slots and generations). */
export function mirrorPair(world: World, kind: number, a: number, genA: number, b: number, genB: number): void {
  const c = world.chained;
  const tied = kind === PAIR_KIND.ROPE || kind === PAIR_KIND.LEASH;
  const torn = kind === PAIR_KIND.ROPE_TORN || kind === PAIR_KIND.LEASH_TORN;
  c.a = tied ? a : -1;
  c.b = tied ? b : -1;
  c.tornA = torn ? a : -1;
  c.tornB = torn ? b : -1;
  c.genA = genA;
  c.genB = genB;
  c.kind = kind === PAIR_KIND.ROPE_TORN ? PAIR_KIND.ROPE : kind === PAIR_KIND.LEASH_TORN ? PAIR_KIND.LEASH : kind;
}

/** The slot tied to zombie `id`, or −1. */
export function partnerOf(world: Readonly<World>, id: number): number {
  const c = world.chained;
  if ((id !== c.a && id !== c.b) || id < 0 || !pairLinked(world)) return -1;
  return id === c.a ? c.b : c.a;
}

/** Ties two living zombies together (they must stand no further apart than the line is long). A dog is always `b`. */
export function linkPair(world: World, a: number, b: number): void {
  const c = world.chained;
  const z = world.zombies;
  c.serial++;
  c.a = a;
  c.b = b;
  c.genA = z.generation[a] as number;
  c.genB = z.generation[b] as number;
  c.kind = z.type[b] === DOG ? PAIR_KIND.LEASH : PAIR_KIND.ROPE;
  c.pastTicks = 0;
  c.wayX = 0; // none yet: the first tick's way to the player, however near they are
  c.wayY = 0;
  c.side = 1;
  c.tiedTicks = 0;
  c.file = false;
  c.lead = -1;
  chainedStats.pairs++;
}

function unlink(world: World): void {
  const c = world.chained;
  c.a = -1;
  c.b = -1;
  c.file = false;
  c.lead = -1;
  c.tiedTicks = 0;
  c.pastTicks = 0;
  dropPairField(world);
}

/** As if there had never been a pair (a build phase, the vote, the run's end): a save made there holds nothing of it. */
export function clearPair(world: World): void {
  const c = world.chained;
  if (c.serial === 0) return;
  dropPairField(world);
  if (c.rearId >= 0 && lives(world, c.rearId, c.rearGen)) world.zombies.state[c.rearId] = ZOMBIE_STATE.CHASE;
  world.chained = createChainedState();
}

/** Zombie `id` is gone (its slot is free already). `died`: the other one, if it lives, goes berserk; taken off the map: it walks on alone. */
export function forgetPair(world: World, id: number, died: boolean): void {
  const c = world.chained;
  const z = world.zombies;
  if (c.serial === 0) return;
  if (id === c.rearId && z.generation[id] === c.rearGen) {
    c.rearId = -1;
    if (died) chainedStats.together++;
    return;
  }
  if (id !== c.a && id !== c.b) return;
  const other = id === c.a ? c.b : c.a;
  const otherGen = id === c.a ? c.genB : c.genA;
  unlink(world);
  if (!died || !lives(world, other, otherGen)) return;
  const tie = tieOf(world, other);
  if (!tie) return;
  z.state[other] = ZOMBIE_STATE.BERSERK_WINDUP;
  z.lureTicks[other] = 0;
  c.rearId = other;
  c.rearGen = otherGen;
  c.rearTick = world.tick + ticksFor(tie.rearS);
}

/** A berserk one's numbers, or undefined for every other zombie. */
export function berserkStats(world: Readonly<World>, id: number): Readonly<TieStats> | undefined {
  return world.zombies.state[id] === ZOMBIE_STATE.BERSERK ? tieOf(world, id) : undefined;
}

// ───────────────────────────── The way ─────────────────────────────

/** Where a tied zombie goes this tick; stands in for the player it would chase (`zombieAi.ts`). */
export interface PairGoal {
  x: number;
  y: number;
  /** It stops this close to (x, y), with its own radius added (negative: walks right up to the spot). */
  radiusM: number;
  status: "alive";
  /** Round a wall it goes to its partner, not to the players. */
  toPartner: boolean;
  /** This goal counts (else it walks like a Walker). */
  on: boolean;
}
const newGoal = (): PairGoal => ({ x: 0, y: 0, radiusM: 0, status: "alive", toPartner: false, on: false });
const goalA = newGoal();
const goalB = newGoal();
/** Who waits for the other (single file, not together yet), or -1. */
let waits = -1;

/** The goal of zombie `id` for this tick, or null: it chases like a Walker. Filled by `updateChained`. */
export function pairGoal(world: Readonly<World>, id: number): PairGoal | null {
  const c = world.chained;
  const g = id === c.a ? goalA : id === c.b ? goalB : null;
  return g?.on ? g : null;
}

const goalOf = (c: Readonly<ChainedState>, id: number): PairGoal => (id === c.a ? goalA : goalB);

function setGoal(g: PairGoal, x: number, y: number, radiusM: number, toPartner: boolean): void {
  g.x = x;
  g.y = y;
  g.radiusM = radiusM;
  g.toPartner = toPartner;
  g.on = true;
}

const near = { x: 0, y: 0, best: null as PlayerState | null, bestD2: 0 };
const nearer = (p: PlayerState): void => {
  if (p.status !== "alive") return;
  const d2 = (p.x - near.x) ** 2 + (p.y - near.y) ** 2;
  if (d2 >= near.bestD2) return;
  near.best = p;
  near.bestD2 = d2;
};
/** The nearest player on their feet, or null. */
export function nearestStanding(world: Readonly<World>, x: number, y: number): PlayerState | null {
  near.x = x;
  near.y = y;
  near.best = null;
  near.bestD2 = Infinity;
  world.players.forEach(nearer);
  const p = near.best;
  near.best = null;
  return p;
}

/** Once per tick before the zombies move: who runs now, and where the two go. */
export function updateChained(world: World): void {
  const c = world.chained;
  goalA.on = false;
  goalB.on = false;
  waits = -1;
  if (c.serial === 0) return;
  const z = world.zombies;
  if (c.rearId >= 0 && world.tick >= c.rearTick) {
    if (lives(world, c.rearId, c.rearGen)) {
      z.state[c.rearId] = ZOMBIE_STATE.BERSERK;
      chainedStats.berserks++;
    }
    c.rearId = -1;
  }
  if (c.rearId >= 0 && z.type[c.rearId] === DOG) { // (it lives: `forgetPair`)
    const at = nearestStanding(world, z.x[c.rearId] as number, z.y[c.rearId] as number);
    if (at) howl(world, c.rearId, world.tick - (c.rearTick - ticksFor(tieStatsOf(world)?.rearS ?? 0)), at.x, at.y);
  }
  if (!pairLinked(world)) return;
  const tie = tieOf(world, c.a);
  if (!tie) return;
  const ax = z.x[c.a] as number;
  const ay = z.y[c.a] as number;
  const bx = z.x[c.b] as number;
  const by = z.y[c.b] as number;
  const mx = (ax + bx) / 2;
  const my = (ay + by) / 2;
  const p = nearestStanding(world, mx, my);
  if (!p) return;
  const cut = !shotLineClear(world, ax, ay, bx, by);
  const rests = (mx - c.restX) ** 2 + (my - c.restY) ** 2 <= tie.stillM * tie.stillM;
  if (!rests) {
    c.restX = mx;
    c.restY = my;
  }
  if (cut || rests) {
    c.tiedTicks++;
    chainedStats.longestCutTicks = Math.max(chainedStats.longestCutTicks, c.tiedTicks);
  } else if (!c.file) c.tiedTicks = 0;
  if ((z.lureTicks[c.a] as number) > 0) {
    c.pastTicks = 0;
    c.file = false;
    return; // both walk to the car (`lurePair`)
  }
  if (!c.file && c.tiedTicks >= ticksFor(tie.fileAfterS)) {
    c.file = true;
    chainedStats.files++;
  }
  if (cut || c.file) {
    if (walkTogether(world, c, tie, p, cut, rests)) return;
  } else if (c.lead >= 0) {
    c.lead = -1;
    dropPairField(world);
  }
  if (isRushState(z.state[c.a] as number) || isRushState(z.state[c.b] as number)) {
    setGoal(goalA, p.x, p.y, p.radiusM, false); // the same player for both
    setGoal(goalB, p.x, p.y, p.radiusM, false);
    return;
  }
  spread(world, c, tie, p, mx, my);
}

/** On both sides of the player, then on past them, then back. */
function spread(world: World, c: ChainedState, tie: Readonly<TieStats>, p: Readonly<PlayerState>, mx: number, my: number): void {
  const z = world.zombies;
  if (c.pastTicks > 0 && --c.pastTicks === 0) c.wayX = c.wayY = 0; // they turn, however near the player still is (a wall or the map's edge held them)
  let ox = c.pastX;
  let oy = c.pastY;
  if (c.pastTicks === 0) {
    ox = p.x;
    oy = p.y;
    const dx = p.x - mx;
    const dy = p.y - my;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d > tie.steadyM || (c.wayX === 0 && c.wayY === 0)) {
      c.wayX = d > 0 ? dx / d : 1;
      c.wayY = d > 0 ? dy / d : 0;
      // Each stays on the side it is on.
      const across = ((z.x[c.a] as number) - mx) * -c.wayY + ((z.y[c.a] as number) - my) * c.wayX;
      c.side = across >= 0 ? 1 : -1;
    } else if (dx * c.wayX + dy * c.wayY <= 0) {
      c.pastTicks = ticksFor(tie.pastS);
      c.pastX = p.x;
      c.pastY = p.y;
    }
  }
  const sx = -c.wayY * c.side * tie.besideM;
  const sy = c.wayX * c.side * tie.besideM;
  // Always a few steps ahead of them, so they walk through at full speed.
  const along = Math.max(0, (mx - ox) * c.wayX + (my - oy) * c.wayY + tie.steadyM);
  const near = (p.x - mx) ** 2 + (p.y - my) ** 2 <= tie.steadyM * tie.steadyM || c.pastTicks > 0;
  const fx = ox + (near ? c.wayX * along : 0);
  const fy = oy + (near ? c.wayY * along : 0);
  const r = world.balance.zombies.types.chained?.radiusM ?? 0;
  const { widthM, heightM } = world.map;
  setGoal(goalA, Math.min(widthM - r, Math.max(r, fx + sx)), Math.min(heightM - r, Math.max(r, fy + sy)), -r, false);
  setGoal(goalB, Math.min(widthM - r, Math.max(r, fx - sx)), Math.min(heightM - r, Math.max(r, fy - sy)), -r, false);
  // Main session's choice 38: in a corner of the map there is no room to spread. They walk straight at the player and bite.
  const heldX = goalA.x !== fx + sx || goalB.x !== fx - sx;
  const heldY = goalA.y !== fy + sy || goalB.y !== fy - sy;
  if (heldX && heldY && (goalA.x - goalB.x) ** 2 + (goalA.y - goalB.y) ** 2 < tie.tightM * tie.tightM) {
    if (c.pastTicks > 0) c.pastTicks = 1; // (past the player the two spots move along with them: they would turn to and fro)
    setGoal(goalA, p.x, p.y, p.radiusM, false);
    setGoal(goalB, p.x, p.y, p.radiusM, false);
    return;
  }
  // Beside an edge: whom the edge holds back has its partner move over as far, so the line is still long enough to be tight.
  // Not where there is no room for one to pass between the edge and the player: it would only stand against them.
  const room = r + p.radiusM;
  const ex = goalA.x - goalB.x - 2 * sx;
  const ey = goalA.y - goalB.y - 2 * sy;
  if (goalA.x !== fx + sx && Math.abs(goalA.x - p.x) >= room) goalB.x += ex;
  else if (goalB.x !== fx - sx && Math.abs(goalB.x - p.x) >= room) goalA.x -= ex;
  if (goalA.y !== fy + sy && Math.abs(goalA.y - p.y) >= room) goalB.y += ey;
  else if (goalB.y !== fy - sy && Math.abs(goalB.y - p.y) >= room) goalA.y -= ey;
}

const away2 = (world: Readonly<World>, id: number, p: Readonly<PlayerState>): number => (p.x - (world.zombies.x[id] as number)) ** 2 + (p.y - (world.zombies.y[id] as number)) ** 2;

/** Cut off from each other, or in single file. False: they are together again and see the player. */
function walkTogether(world: World, c: ChainedState, tie: Readonly<TieStats>, p: Readonly<PlayerState>, cut: boolean, rests: boolean): boolean {
  const z = world.zombies;
  if (c.lead < 0) follow(world, c, away2(world, c.b, p) < away2(world, c.a, p) ? c.b : c.a);
  else if (c.stillTicks >= ticksFor(tie.swapS)) {
    chainedStats.swaps++;
    follow(world, c, c.lead === c.a ? c.b : c.a); // the one behind doesn't get on: the other comes to it instead
  }
  const lead = c.lead;
  const back = lead === c.a ? c.b : c.a;
  const lx = z.x[lead] as number;
  const ly = z.y[lead] as number;
  const x = z.x[back] as number;
  const y = z.y[back] as number;
  const gap = Math.sqrt((lx - x) ** 2 + (ly - y) ** 2);
  const together = !cut && gap <= tie.fileGapM;
  if (together && c.file && shotLineClear(world, lx, ly, p.x, p.y)) {
    c.file = false;
    c.tiedTicks = 0;
    c.lead = -1;
    dropPairField(world);
    return false;
  }
  requestPairField(world, flowCellAt(world.pathing.nav, lx, ly), ticksFor(tie.fieldEveryS));
  if (together || (x - c.stillX) ** 2 + (y - c.stillY) ** 2 > tie.stillM * tie.stillM) {
    c.stillTicks = 0;
    c.stillX = x;
    c.stillY = y;
  } else c.stillTicks++;
  // Side by side and getting nowhere, or barricades all round one of them, no way to the other: both go as Walkers do, who break them.
  if (together && rests) return true;
  const { nav, pair } = world.pathing;
  if (!together && pair.sourceTick >= 0 && (pair.front[flowCellAt(nav, x, y)] as number) >= FLOW_UNREACHED) return true;
  const r = world.balance.zombies.types.chained?.radiusM ?? 0;
  setGoal(goalOf(c, back), lx, ly, Math.max(0, tie.fileNearM - r), true);
  if (c.file && !together) {
    setGoal(goalOf(c, lead), lx, ly, 0, false);
    waits = lead;
  } else setGoal(goalOf(c, lead), p.x, p.y, p.radiusM, false);
  return true;
}

function follow(world: World, c: ChainedState, lead: number): void {
  const back = lead === c.a ? c.b : c.a;
  c.lead = lead;
  c.stillTicks = 0;
  c.stillX = world.zombies.x[back] as number;
  c.stillY = world.zombies.y[back] as number;
  dropPairField(world);
}

/** The car alarm calls one of the two: it calls both (`carAlarm.ts`). */
export function lurePair(world: World): void {
  if (!pairLinked(world)) return;
  const { a, b } = world.chained;
  const t = world.zombies.lureTicks;
  t[a] = t[b] = Math.max(t[a] as number, t[b] as number);
}

// ───────────────────────────── The length ─────────────────────────────

/** Between wishing to move and moving: the one in front waits when the next step would stretch the line too far. */
export function leashPair(world: World, dtS: number): void {
  const c = world.chained;
  if (!pairLinked(world)) return;
  const tie = tieOf(world, c.a);
  if (!tie) return;
  const z = world.zombies;
  const dx = (z.x[c.a] as number) - (z.x[c.b] as number);
  const dy = (z.y[c.a] as number) - (z.y[c.b] as number);
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d <= 0) return;
  const ux = dx / d;
  const uy = dy / d;
  const outA = (z.vx[c.a] as number) * ux + (z.vy[c.a] as number) * uy;
  const outB = -((z.vx[c.b] as number) * ux + (z.vy[c.b] as number) * uy);
  let over = outA + outB - (tie.lengthM - d) / dtS;
  if (over <= 0) return;
  const p = nearestStanding(world, (z.x[c.a] as number) - dx / 2, (z.y[c.a] as number) - dy / 2);
  const da = p ? (p.x - (z.x[c.a] as number)) ** 2 + (p.y - (z.y[c.a] as number)) ** 2 : 0;
  const db = p ? (p.x - (z.x[c.b] as number)) ** 2 + (p.y - (z.y[c.b] as number)) ** 2 : 0;
  const aFirst = da <= db;
  // Whoever waits for the other comes along on the line: the way round a car can lead away from them first.
  if (waits >= 0 && (z.holdTicks[waits] as number) === 0) {
    const back = waits === c.a ? c.b : c.a;
    const s = waits === c.a ? -1 : 1;
    const mps = Math.sqrt((z.vx[back] as number) ** 2 + (z.vy[back] as number) ** 2); // as fast as that one walks
    z.vx[waits] = ux * s * mps;
    z.vy[waits] = uy * s * mps;
    over -= mps;
    if (over <= 0) return;
  }
  over = hold(world, aFirst ? c.a : c.b, aFirst ? ux : -ux, aFirst ? uy : -uy, aFirst ? outA : outB, over);
  hold(world, aFirst ? c.b : c.a, aFirst ? -ux : ux, aFirst ? -uy : uy, aFirst ? outB : outA, over);
}

/** Takes up to `over` of zombie `id`'s speed away from its partner; returns what is left to take. */
function hold(world: World, id: number, ux: number, uy: number, out: number, over: number): number {
  const take = Math.min(over, Math.max(0, out));
  if (take <= 0) return over;
  const z = world.zombies;
  const vx = z.vx[id] as number;
  const vy = z.vy[id] as number;
  z.vx[id] = vx - ux * take;
  z.vy[id] = vy - uy * take;
  return over - take;
}

const moved2 = (world: Readonly<World>, id: number): number => {
  const z = world.zombies;
  return ((z.x[id] as number) - (z.prevX[id] as number)) ** 2 + ((z.y[id] as number) - (z.prevY[id] as number)) ** 2;
};

/** Further apart than the line is long: back toward the partner, never through anything; whoever a bear trap holds stays. */
function settleLength(world: World, tie: Readonly<TieStats>): void {
  const c = world.chained;
  const z = world.zombies;
  const first = moved2(world, c.b) > moved2(world, c.a) ? c.b : c.a; // whoever was thrown
  for (let k = 0; k < 2; k++) {
    const id = k === 0 ? first : first === c.a ? c.b : c.a;
    const to = id === c.a ? c.b : c.a;
    const dx = (z.x[to] as number) - (z.x[id] as number);
    const dy = (z.y[to] as number) - (z.y[id] as number);
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d <= tie.lengthM + LENGTH_EPS_M) return;
    if ((z.holdTicks[id] as number) > 0) continue; // the anchor
    moveZombieSwept(world, id, dx / d, dy / d, d - tie.lengthM);
  }
}

function apart(x: Float32Array, y: Float32Array, c: Readonly<ChainedState>): number {
  const dx = (x[c.a] as number) - (x[c.b] as number);
  const dy = (y[c.a] as number) - (y[c.b] as number);
  return Math.sqrt(dx * dx + dy * dy);
}

/** Before the zombies' tick: a bullet, a blast or a prop may have thrown one of them. */
export function holdPair(world: World): void {
  if (!pairLinked(world)) return;
  const tie = tieOf(world, world.chained.a);
  if (tie) settleLength(world, tie);
}

/** The end of the zombies' tick (and of the Behemoth's, which pushes them): the length holds, and the line is written down. */
export function settlePair(world: World): void {
  const c = world.chained;
  if (c.serial === 0) return;
  const tick = world.tick + 1; // the state every screen gets for this step
  const row = tick % ROWS;
  c.lineTick[row] = tick;
  c.lineSerial[row] = 0;
  c.lineTight[row] = 0;
  if (!pairLinked(world)) return;
  const tie = tieOf(world, c.a);
  if (!tie) return;
  settleLength(world, tie);
  const z = world.zombies;
  if (apart(z.x, z.y, c) > tie.lengthM + LENGTH_EPS_M && apart(z.prevX, z.prevY, c) <= tie.lengthM + LENGTH_EPS_M) {
    // A wall is in the way of the pull: both stay where this tick found them.
    z.x[c.a] = z.prevX[c.a] as number;
    z.y[c.a] = z.prevY[c.a] as number;
    z.x[c.b] = z.prevX[c.b] as number;
    z.y[c.b] = z.prevY[c.b] as number;
  }
  const k = row * 4;
  c.line[k] = z.x[c.a] as number;
  c.line[k + 1] = z.y[c.a] as number;
  c.line[k + 2] = z.x[c.b] as number;
  c.line[k + 3] = z.y[c.b] as number;
  c.lineSerial[row] = c.serial;
  if (lineTight(world, c.line[k] as number, c.line[k + 1] as number, c.line[k + 2] as number, c.line[k + 3] as number)) {
    c.lineTight[row] = 1;
    chainedStats.tight++;
  }
}

// ───────────────────────────── The sweep ─────────────────────────────

/** A line from (ax, ay) to (bx, by) is tight: far enough apart, and no wall or car in between. The screen draws it by the same rule. */
export function lineTight(world: Readonly<World>, ax: number, ay: number, bx: number, by: number): boolean {
  const tie = tieStatsOf(world);
  if (!tie) return false;
  const dx = bx - ax;
  const dy = by - ay;
  return dx * dx + dy * dy >= tie.tightM * tie.tightM && shotLineClear(world, ax, ay, bx, by);
}

let sweepWorld: World | null = null;
const sweepOne = (p: PlayerState): void => sweepPlayer(sweepWorld as World, p);

/** The player is put somewhere else (not walking there): the line looks at them afresh, not at the way between. */
export function forgetWay(world: World, playerId: string): void {
  const s = world.chained.seen.get(playerId);
  if (s) s.tick = -2;
}

/** After `settlePair`: whom the line has swept since the last look, as they saw it. */
export function sweepPlayers(world: World): void {
  if (world.chained.serial === 0) return; // (every way out of a wave ends the pair: `clearPair`)
  sweepWorld = world;
  world.players.forEach(sweepOne);
  sweepWorld = null;
}

function sweepPlayer(world: World, p: PlayerState): void {
  const c = world.chained;
  const tie = tieStatsOf(world);
  if (!tie) return;
  const now = world.tick + 1;
  const input = p.weaponsPaused ? undefined : world.inputs.get(p.id);
  const view = input ? viewTickOfInput(input) : -1;
  let s = c.seen.get(p.id);
  if (!s) {
    s = { view: now, x: p.x, y: p.y, tick: -2, safeTick: 0 };
    c.seen.set(p.id, s);
  }
  const from = s.view;
  const known = s.tick === world.tick - 1 && p.status === "alive";
  s.tick = world.tick;
  const oldest = now - ticksFor(tie.lateS);
  let to: number;
  let x0: number;
  let y0: number;
  let x1: number;
  let y1: number;
  if (view >= 0 && known) {
    // The screen went from the last input's view to this one's, and drew the last input's step meanwhile.
    to = Math.min(world.tick, Math.max(from, oldest, view));
    x0 = s.x;
    y0 = s.y;
    x1 = p.prevX;
    y1 = p.prevY;
    // A view that stands still tests nothing yet: the way walked meanwhile is tested once it moves (or is moved on).
    if (to > from) {
      s.x = p.prevX;
      s.y = p.prevY;
    }
  } else if (p.weaponsPaused && known) {
    // Nothing new from the phone: only time runs, over the way walked since the last look.
    to = Math.max(from, oldest);
    x0 = s.x;
    y0 = s.y;
    x1 = p.x;
    y1 = p.y;
    if (to > from) {
      s.x = p.x;
      s.y = p.y;
    }
  } else {
    // Solo and bots: this very tick. Just back, or just joined: from here on.
    to = view >= 0 ? Math.min(world.tick, Math.max(oldest, view)) : now;
    if (!known) {
      s.x = p.prevX;
      s.y = p.prevY;
    }
    x0 = s.x; // (a phone that stops saying what it draws has all of its way looked at)
    y0 = s.y;
    x1 = p.x;
    y1 = p.y;
    if (view < 0) {
      s.x = p.x;
      s.y = p.y;
    }
  }
  s.view = Math.max(to, known ? from : 0);
  if (!known || to <= from || now < s.safeTick || p.protectTicks > 0 || isGrabbed(p) || isGodFor(world, p)) return;
  if (!sweptBetween(world, c, tie, from, to, x0, y0, x1, y1, p.radiusM)) return;
  knockPlayerDir(p, hit.x, hit.y, tie.knockM, tie.knockS);
  s.safeTick = now + ticksFor(tie.againS);
  chainedStats.sweeps++;
  world.events.emit({ type: "chained.swept", playerId: p.id, x: p.x, y: p.y, dirX: hit.x, dirY: hit.y });
}

/** Which way the line went where it touched (a unit vector across it). */
const hit = { x: 0, y: 0 };

/** The line of the ticks `from` to `to` touches a circle going (x0, y0) → (x1, y1) meanwhile, tight and moving. */
function sweptBetween(world: World, c: Readonly<ChainedState>, tie: Readonly<TieStats>, from: number, to: number, x0: number, y0: number, x1: number, y1: number, r: number): boolean {
  const l = c.line;
  for (let k = Math.floor(from); k < to; k++) {
    const i = k % ROWS;
    const j = (k + 1) % ROWS;
    if (c.lineTick[i] !== k || c.lineTick[j] !== k + 1 || c.lineSerial[i] !== c.lineSerial[j] || c.lineTight[i] === 0 || c.lineTight[j] === 0) continue;
    const f0 = Math.max(from, k) - k;
    const f1 = Math.min(to, k + 1) - k;
    const g0 = (k + f0 - from) / (to - from);
    const g1 = (k + f1 - from) / (to - from);
    const a = i * 4;
    const b = j * 4;
    const mx = x1 - x0;
    const my = y1 - y0;
    const vax = (l[b] as number) - (l[a] as number);
    const vay = (l[b + 1] as number) - (l[a + 1] as number);
    const vbx = (l[b + 2] as number) - (l[a + 2] as number);
    const vby = (l[b + 3] as number) - (l[a + 3] as number);
    const ax = l[a] as number;
    const ay = l[a + 1] as number;
    const bx = l[a + 2] as number;
    const by = l[a + 3] as number;
    if (
      !sweepTouch(
        ax + vax * f0, ay + vay * f0, bx + vbx * f0, by + vby * f0,
        ax + vax * f1, ay + vay * f1, bx + vbx * f1, by + vby * f1,
        x0 + mx * g0, y0 + my * g0, x0 + mx * g1, y0 + my * g1, r,
      )
    )
      continue;
    // How far that point of the line goes in this tick, across the line.
    const t = f0 + (f1 - f0) * touch.t;
    const dx = bx + vbx * t - ax - vax * t;
    const dy = by + vby * t - ay - vay * t;
    const len = Math.sqrt(dx * dx + dy * dy);
    const nx = -dy / len;
    const ny = dx / len;
    const across = (vax + (vbx - vax) * touch.u) * nx + (vay + (vby - vay) * touch.u) * ny;
    if (Math.abs(across) < tie.moveM) continue;
    hit.x = across > 0 ? nx : -nx;
    hit.y = across > 0 ? ny : -ny;
    return true;
  }
  return false;
}
