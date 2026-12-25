import { MAX_PATHING_ZOMBIE_RADIUS_M, type Balance } from "../config/balance";
import { MAX_FIXED_PER_WAVE } from "../config/constants";
import { createRng } from "../core/rng";
import { streamSeed } from "../core/seedStreams";
import { ticksFor } from "../core/time";
import type { World } from "../core/world";
import { sprintMix, waveTwist } from "../twists/twists";
import { castAlive, castCount, drawCast, isCastType } from "./cast";
import { difficultyOf } from "../meta/difficulty";
import { hasFreeSlots, spawnZombie } from "../zombies/zombiePool";
import { linkPair } from "../zombies/chained";
import { startRun, stealOf } from "../zombies/looter";
import { announceSpawn } from "../zombies/brute";
import { bossActive } from "../boss/bossState";
import { bossPending } from "../boss/behemoth";
import { stampedeRunnersAlive } from "../events/stampede";
import { allRemainingHoldingSpitters } from "../zombies/spit";
import { haveCome, laidDown } from "./arrivals";
import { layDown, lyingInWave, wakeLastSleepers } from "../zombies/sleeper";
import { createSpawnPickState, pickSpawnPoint, type SpawnPickState } from "./spawnPick";
import { ZOMBIE_STATE, ZOMBIE_TYPES, isBerserkState, isFrozenState, isGrabberBusyState, isLyingState, zombieTypeIndex, type ZombieTypeId } from "../zombies/zombieTypes";

/** Story 6.12: the Brute's type index (endless fixed Brutes and their alive cap). */
const BRUTE_INDEX = zombieTypeIndex("brute");
/** Story 15.2. */
const SLEEPER_INDEX = zombieTypeIndex("sleeper");
/** Story 15.8. */
const CHAINED_INDEX = zombieTypeIndex("chained");
const DOG_INDEX = zombieTypeIndex("chained_dog");

/**
 * Wave director state. Story 3.1: the run's phase (build / wave) lives in `world.run`
 * (`run/runStateMachine.ts`); this is only the current wave's spawning.
 */
export interface WaveState extends SpawnPickState {
  /** Current (or last finished) wave number; 0 before wave 1. */
  number: number;
  /** Size of the current wave. */
  size: number;
  /** Zombies of this wave still waiting to spawn. */
  queued: number;
  /** Zombies of this wave left (alive + queued); 0 between waves. */
  remaining: number;
  /** Ticks until the next spawn batch (during a wave). */
  spawnTimerTicks: number;
  /** The last-5 rush has started for this wave. */
  rushing: boolean;
  /** Fix A (review L5): the tick since which every remaining zombie has been a holding Spitter (−1: not now). */
  spitterStallSinceTick: number;
  /** Dev cheat (Story 1.11, `DEV_NO_WAVES`, `?stress`): the run state machine stands still (no build countdown, no waves). */
  paused: boolean;
  /**
   * Story 3.10: this wave's zombies per type (index = `ZOMBIE_TYPES` index), from `waves.json › mix`,
   * and how many of each have spawned. Preallocated; filled by `beginWave`.
   */
  readonly typeTarget: Uint16Array;
  readonly typeSpawned: Uint16Array;
  /**
   * Story 5.7: this wave's fixed zombies per type (`waves.json › fixed`, part of `typeTarget`) and how
   * many of them have spawned. Story 6.1: the k-th fixed zombie (over all fixed types, `ZOMBIE_TYPES`
   * order) waits until `fixedAtList[k]` wave zombies have spawned, then goes first.
   */
  readonly fixedTarget: Uint16Array;
  readonly fixedSpawned: Uint16Array;
  /** Story 6.1: the spawn point of each fixed zombie of this wave (spawned wave zombies; ascending; filled by `beginWave`). */
  readonly fixedAtList: Uint16Array;
  /** Story 6.1: fixed zombies spawned this wave (index into `fixedAtList`); `fixedTotal` is their count. */
  fixedServed: number;
  fixedTotal: number;
  /** Story 5.7: Brutes spawned this run (the "Brute!" banner shows for the first only). */
  brutesSpawned: number;
  /**
   * Story 6.12 (F2): every zombie spawned during this wave has `stats.hp × hpMult` HP (1 except
   * endless waves past `endless.hpGrowthFromWave`); set by `beginWave`, read once at spawn.
   */
  hpMult: number;
  /**
   * Story 6.12 (F3): an endless wave's fixed Brutes use spawn points by formula (no list that grows,
   * brief 25): the k-th waits for `fixedFromSpawn + round((fixedToSpawn − fixedFromSpawn) × k /
   * (fixedTotal − 1))` spawned wave zombies; at most `endless.brutesMaxAlive` alive (D2).
   */
  fixedFormula: boolean;
  fixedFromSpawn: number;
  fixedToSpawn: number;
  /** Story 6.12: the endless Brute alive cap of this wave (0 = none). */
  brutesMaxAlive: number;
}

export function createWaveState(): WaveState {
  return {
    number: 0,
    size: 0,
    queued: 0,
    remaining: 0,
    spawnTimerTicks: 0,
    rushing: false,
    spitterStallSinceTick: -1,
    paused: false,
    typeTarget: new Uint16Array(ZOMBIE_TYPES.length),
    typeSpawned: new Uint16Array(ZOMBIE_TYPES.length),
    fixedTarget: new Uint16Array(ZOMBIE_TYPES.length), // Story 5.7
    fixedSpawned: new Uint16Array(ZOMBIE_TYPES.length),
    fixedAtList: new Uint16Array(MAX_FIXED_PER_WAVE), // Story 6.1
    fixedServed: 0,
    fixedTotal: 0,
    brutesSpawned: 0,
    hpMult: 1, // Story 6.12
    fixedFormula: false,
    fixedFromSpawn: 0,
    fixedToSpawn: 0,
    brutesMaxAlive: 0,
    ...createSpawnPickState(), // Story 4.3
  };
}

/**
 * Zombies in wave `number` for `playerCount` players (FR28, FR31): `number × zombiesPerWave` at 4
 * players, × `playerCountScale[players − 1]` (0.4 / 0.6 / 0.8 / 1.0), rounded, at least 1.
 */
export function waveSize(balance: Balance, number: number, playerCount: number, endless = false): number {
  const b = balance.waves;
  const scales = b.playerCountScale;
  const i = Math.min(scales.length, Math.max(1, playerCount)) - 1;
  let base = number * b.zombiesPerWave;
  if (isEndlessNumber(balance, number, endless)) base = Math.min(base, b.endless.maxZombiesPerWave); // Story 6.12 (F1): 600 at 4 players
  return Math.max(1, Math.round(base * (scales[i] as number)));
}

/** Story 6.12: wave `number` is an endless wave (past `runWaves`, after Stay). */
export function isEndlessNumber(balance: Balance, number: number, endless: boolean): boolean {
  return endless && number > balance.waves.runWaves;
}

/**
 * The `waves.json › mix` entry of wave `number` (waves past the list use the last entry). Story 6.12
 * (D5): endless odd waves use wave `endless.oddWaveMix`'s mix (9), even waves `evenWaveMix`'s (10).
 */
export function waveMixOf(balance: Balance, number: number, endless = false): Readonly<Record<string, number>> {
  const mix = balance.waves.mix;
  let n = number;
  if (isEndlessNumber(balance, number, endless)) n = number % 2 === 1 ? balance.waves.endless.oddWaveMix : balance.waves.endless.evenWaveMix;
  return mix[Math.min(mix.length, Math.max(1, n)) - 1] as Readonly<Record<string, number>>;
}

/** Story 6.12 (F2): the HP multiplier of zombies spawned in wave `number`: `1 + hpGrowthPerWave × (N − hpGrowthFromWave)` past it in endless, else 1. */
export function waveHpMult(balance: Balance, number: number, endless = false): number {
  const e = balance.waves.endless;
  if (!isEndlessNumber(balance, number, endless) || number <= e.hpGrowthFromWave) return 1;
  return 1 + e.hpGrowthPerWave * (number - e.hpGrowthFromWave);
}

/** Story 6.12 (F3): endless wave `number`'s Brutes (`brutesAtFirstWave + brutesPerWave × (N − brutesFirstWave)`; not scaled by party size), else 0. */
export function endlessBrutes(balance: Balance, number: number, endless = false): number {
  const e = balance.waves.endless;
  if (!isEndlessNumber(balance, number, endless) || number < e.brutesFirstWave) return 0;
  return e.brutesAtFirstWave + e.brutesPerWave * (number - e.brutesFirstWave);
}

/**
 * Story 3.10 (FR29): exact zombies per type for a wave of `size` with `mix` weights, written into
 * `out` (index = `ZOMBIE_TYPES` index): `floor(size × w / W)` each, then the leftover handed out one
 * by one in `ZOMBIE_TYPES` order among the types with a positive weight, those that got none first.
 */
export function waveTypeCounts(mix: Readonly<Record<string, number>>, size: number, out: Uint16Array): void {
  let total = 0;
  for (let t = 0; t < ZOMBIE_TYPES.length; t++) total += mix[ZOMBIE_TYPES[t] as string] ?? 0;
  let given = 0;
  for (let t = 0; t < ZOMBIE_TYPES.length; t++) {
    const w = mix[ZOMBIE_TYPES[t] as string] ?? 0;
    const n = total > 0 ? Math.floor((size * w) / total) : 0;
    out[t] = n;
    given += n;
  }
  if (total === 0) {
    out[0] = size; // unreachable with a valid balance (each mix has a positive weight): Walkers
    return;
  }
  let left = size - given;
  // Story 14.3: first one each for a type whose small share came to none (a small wave keeps one of each of its types).
  for (let t = 0; t < ZOMBIE_TYPES.length && left > 0; t++) {
    if ((mix[ZOMBIE_TYPES[t] as string] ?? 0) > 0 && out[t] === 0) {
      out[t] = 1;
      left--;
    }
  }
  while (left > 0) {
    for (let t = 0; t < ZOMBIE_TYPES.length && left > 0; t++) {
      if ((mix[ZOMBIE_TYPES[t] as string] ?? 0) > 0) {
        out[t] = (out[t] as number) + 1;
        left--;
      }
    }
  }
}

/**
 * Story 5.7 (FR29, D5): wave `number`'s fixed zombies (`waves.json › fixed`, not scaled by player
 * count) into `fixedOut`, and folded into `typeTarget`: each fixed zombie takes a slot of the mix's
 * share, Walkers first, then the type with the largest share (ties: the earlier type). The wave size
 * is unchanged. Waves past the list have none.
 */
export function applyFixedCounts(balance: Balance, number: number, size: number, typeTarget: Uint16Array, fixedOut: Uint16Array, endless = false, extraBrutes = 0): void {
  fixedOut.fill(0);
  let total = 0;
  if (isEndlessNumber(balance, number, endless)) {
    // Story 6.12 (F3): the endless Brutes (computed, never a list entry).
    const c = Math.min(endlessBrutes(balance, number, true), size);
    fixedOut[BRUTE_INDEX] = c;
    total = c;
  } else {
    const fixed = balance.waves.fixed[number - 1];
    if (!fixed && extraBrutes === 0) return;
    for (let t = 0; t < ZOMBIE_TYPES.length; t++) {
      const c = Math.min((fixed?.[ZOMBIE_TYPES[t] as string] ?? 0) + (t === BRUTE_INDEX ? extraBrutes : 0), size - total); // Story 14.1: a Bounty wave's own Brute
      fixedOut[t] = c;
      total += c;
    }
  }
  if (total === 0) return;
  takeSlots(typeTarget, total);
  for (let t = 0; t < ZOMBIE_TYPES.length; t++) typeTarget[t] = (typeTarget[t] as number) + (fixedOut[t] as number);
}

/** Takes `n` slots off the mix's share: Walkers first, then the type with the largest share (ties: the earlier type). */
function takeSlots(typeTarget: Uint16Array, n: number): void {
  for (let left = n; left > 0; left--) {
    let from = (typeTarget[0] as number) > 0 ? 0 : -1;
    if (from < 0) for (let t = 1; t < ZOMBIE_TYPES.length; t++) if ((typeTarget[t] as number) > 0 && (from < 0 || (typeTarget[t] as number) > (typeTarget[from] as number))) from = t;
    if (from < 0) return; // unreachable: the shares add up to the wave size ≥ n
    typeTarget[from] = (typeTarget[from] as number) - 1;
  }
}

/** Scratch of `applyCastCounts`. */
const castCounts = new Uint16Array(ZOMBIE_TYPES.length);

/** Story 15.1: the current wave's cast zombies (`cast.ts › castCount`) folded into `typeTarget`, in the Walkers' slots (`takeSlots`). The wave size is unchanged. */
function applyCastCounts(world: World, players: number): void {
  const w = world.waves;
  let total = 0;
  for (let t = 0; t < ZOMBIE_TYPES.length; t++) {
    const c = Math.min(castCount(world, t, w.number, w.size, players), w.size - total);
    castCounts[t] = c;
    total += c;
  }
  if (total === 0) return;
  takeSlots(w.typeTarget, total);
  for (let t = 0; t < ZOMBIE_TYPES.length; t++) w.typeTarget[t] = (w.typeTarget[t] as number) + (castCounts[t] as number);
}

/** Standing players this tick (the director stops when none is). */
function countAlivePlayers(world: World): number {
  let n = 0;
  for (const p of world.players.values()) if (p.status === "alive") n++;
  return n;
}

function waveZombiesAlive(world: World): number {
  const z = world.zombies;
  let n = 0;
  for (let i = 0; i < z.aliveCount; i++) if (z.waveZombie[z.aliveIds[i] as number] === 1) n++;
  return n;
}

/**
 * Type index of the next wave zombie (Story 3.10): among the types with zombies left to spawn, the
 * one furthest behind its share, i.e. the smallest `(spawned + 1) / target` (compared as integer
 * cross products; ties go to the earlier type). So the types are spread evenly through the wave. No
 * RNG draw. The dev wave mix (Story 3.9, `world.debug.waveMix`) overrides it: cycled by spawn index.
 */
function waveZombieType(world: World, room: number): number {
  const w = world.waves;
  const dev = world.debug.waveMix;
  if (dev && dev.length > 0) {
    const t = ZOMBIE_TYPES.indexOf(dev[(w.size - w.queued) % dev.length] as ZombieTypeId);
    return t === CHAINED_INDEX && !pairFits(world, room) ? 0 : t; // Story 15.8: no place for two: a Walker
  }
  // Story 5.7 / 6.1: a fixed zombie whose point has come goes first (the Brutes at 25 % and 65 %).
  const fixed = nextFixedType(world);
  // Story 6.12 (F3, D2): an endless Brute waits while `brutesMaxAlive` are alive (it stays owed in the queue).
  if (fixed >= 0 && !(fixed === BRUTE_INDEX && w.brutesMaxAlive > 0 && typeAlive(world, BRUTE_INDEX) >= w.brutesMaxAlive)) return fixed;
  let best = -1;
  let held = false; // Stories 14.3 / 14.4 / 15.1: a type at its alive cap, or the cast's, keeps its share in the queue
  for (let t = 0; t < ZOMBIE_TYPES.length; t++) {
    // The mix's share only (fixed zombies are held above).
    const target = (w.typeTarget[t] as number) - (w.fixedTarget[t] as number);
    const done = (w.typeSpawned[t] as number) - (w.fixedSpawned[t] as number);
    if (done >= target) continue;
    if (atTypeCap(world, t) || atCastCap(world, t) || (t === CHAINED_INDEX && !pairFits(world, room))) {
      held = true;
      continue;
    }
    if (best < 0) {
      best = t;
      continue;
    }
    const bt = (w.typeTarget[best] as number) - (w.fixedTarget[best] as number);
    const bd = (w.typeSpawned[best] as number) - (w.fixedSpawned[best] as number);
    if ((done + 1) * bt < (bd + 1) * target) best = t;
  }
  if (best < 0 && (fixed >= 0 || held)) return -1; // Story 6.12: only held Brutes (14.3 / 14.4: or types at their cap) are left: nothing spawns now
  return best < 0 ? 0 : best;
}

/** Zombies of type index `t` alive now (counted only when one is about to spawn: no per-tick scan). */
function typeAlive(world: World, t: number): number {
  const z = world.zombies;
  let n = 0;
  for (let i = 0; i < z.aliveCount; i++) if (z.type[z.aliveIds[i] as number] === t) n++;
  return n;
}

/**
 * Story 15.8: the Chained come as two or not at all, one pair at a time: two are still to come, there is room for two (alive, in
 * the pool, under the cast's cap) and none is alive.
 */
function pairFits(world: World, room: number): boolean {
  const w = world.waves;
  return w.queued >= 2 && room >= 2 && hasFreeSlots(world.zombies, world.tick, 2) && typeAlive(world, CHAINED_INDEX) === 0 && typeAlive(world, DOG_INDEX) === 0 && castAlive(world) + 2 <= world.balance.waves.cast.maxAlive;
}

/** Story 15.8: the pair that is coming is an owner with a dog (`pct` in 100). Each pair of each wave has its own draw: no other stream moves. */
function leashNext(world: World, pct: number): boolean {
  const w = world.waves;
  return createRng(streamSeed(world.seed, `chained:${w.number}:${w.typeSpawned[CHAINED_INDEX] as number}`)).int(1, 100) <= pct;
}

/** Stories 14.3 / 14.4: type index `t` has its `maxAlive` alive (types without a cap: never). */
function atTypeCap(world: World, t: number): boolean {
  const cap = world.balance.zombies.types[ZOMBIE_TYPES[t] as string]?.maxAlive ?? 0;
  return cap > 0 && typeAlive(world, t) >= cap;
}

/** Story 15.1: type index `t` is a cast type and `cast.maxAlive` cast zombies are alive. */
function atCastCap(world: World, t: number): boolean {
  return isCastType(world.balance, t) && castAlive(world) >= world.balance.waves.cast.maxAlive;
}

/** Story 6.1 / 6.12: the spawn point (spawned wave zombies) of the k-th fixed zombie of the wave. */
function fixedAt(w: WaveState, k: number): number {
  if (!w.fixedFormula) return w.fixedAtList[k] as number;
  const span = w.fixedToSpawn - w.fixedFromSpawn;
  const at = w.fixedFromSpawn + (w.fixedTotal > 1 ? Math.round((span * k) / (w.fixedTotal - 1)) : 0);
  return Math.min(at, w.size - w.fixedTotal + k); // every fixed zombie still has a slot
}

/**
 * Story 6.1: the type index of the next fixed zombie when its spawn point has come (`arrivals.ts › haveCome`,
 * `fixedAtList[fixedServed]`), else −1. Types in `ZOMBIE_TYPES` order. No RNG draw.
 */
function nextFixedType(world: Readonly<World>): number {
  const w = world.waves;
  if (w.fixedServed >= w.fixedTotal) return -1;
  // Laid-down Sleepers haven't come (`arrivals.ts`); every fixed zombie still has a slot among those that do.
  if (!haveCome(world, Math.min(fixedAt(w, w.fixedServed), w.size - laidDown(world) - w.fixedTotal + w.fixedServed))) return -1;
  for (let t = 0; t < ZOMBIE_TYPES.length; t++) if ((w.fixedSpawned[t] as number) < (w.fixedTarget[t] as number)) return t;
  return -1; // unreachable: fixedTotal is the sum of fixedTarget
}

/**
 * Story 6.1 (D1): fills `w.fixedAtList` for the wave's `fixedTotal` fixed zombies: the k-th waits for
 * round(size × `fixedAtFractions[k]`) spawned wave zombies (`fixedAtFraction` past the list or with an
 * empty list, D-A), kept ascending and never later than size − fixedTotal + k (so every fixed zombie
 * still has a slot: with one fixed zombie this is Story 5.7's `min(size − 1, round(size × 0.25))`).
 */
export function fillFixedAtList(balance: Balance, size: number, fixedTotal: number, out: Uint16Array): void {
  const b = balance.waves;
  out.fill(0);
  let prev = 0;
  for (let k = 0; k < fixedTotal && k < out.length; k++) {
    const frac = b.fixedAtFractions[k] ?? b.fixedAtFraction;
    const at = Math.max(prev, Math.min(size - fixedTotal + k, Math.round(size * frac)));
    out[k] = at;
    prev = at;
  }
}

/**
 * Story 5.7: the jitter of a zombie of radius r: `spawnJitterM`, less what the body is wider than
 * the pathing limit (0.35 m), so jitter + radius never exceeds a Walker's (1 + 0.35 m): the Downtown
 * spawn areas that are clear for a Walker (the 3 m alley mouths) are clear for a Brute too.
 */
export function spawnJitterFor(balance: Balance, radiusM: number): number {
  return Math.max(0, balance.waves.spawnJitterM - Math.max(0, radiusM - MAX_PATHING_ZOMBIE_RADIUS_M));
}

/**
 * The largest jitter + radius of any zombie type: how far from a spawn point (along its axis, then
 * on every side) a spawned body can reach. The map tests grow each spawn's area by it.
 */
export function spawnReachM(balance: Balance): number {
  let m = 0;
  for (const t of Object.values(balance.zombies.types)) m = Math.max(m, spawnJitterFor(balance, t.radiusM) + t.radiusM);
  return m;
}

/** `jitteredSpawn` result (reused). */
const spawnAt = { x: 0, y: 0 };

/**
 * Where a wave zombie of radius r appears for spawn point sp and jitter j ∈ [−spawnJitterM,
 * spawnJitterM]: moved by j along the point's `jitterAxis` (Story 4.3: a window along its building's
 * face, a manhole along its street; without one, Story 4.1's rule: x on the top/bottom map edges, y
 * otherwise), clamped inside the map. Exported for the Downtown fuzz test (the same rule).
 */
export function jitteredSpawn(
  world: Readonly<World>,
  sp: { x: number; y: number; jitterAxis?: "x" | "y" },
  j: number,
  r: number,
  out: { x: number; y: number },
): void {
  const { widthM, heightM } = world.map;
  const alongX = sp.jitterAxis !== undefined ? sp.jitterAxis === "x" : sp.y < 1 || sp.y > heightM - 1;
  out.x = Math.min(widthM - r, Math.max(r, alongX ? sp.x + j : sp.x));
  out.y = Math.min(heightM - r, Math.max(r, alongX ? sp.y : sp.y + j));
}

/** How many spawned (`room` more may live): 0 when none did (held by the spawn pick, Story 4.3, or the pool is full): the queue keeps it. Story 15.8: 2 for the Chained. */
function spawnWaveZombie(world: World, room: number): number {
  const typeIndex = waveZombieType(world, room); // no RNG draw, no state change (decided before the spawn pick)
  if (typeIndex < 0) return 0; // Story 6.12: an owed Brute waits for the alive cap
  const sp = world.map.spawnPoints[pickSpawnPoint(world)];
  if (!sp) return 0;
  const type = ZOMBIE_TYPES[typeIndex] as ZombieTypeId;
  const stats = world.balance.zombies.types[type];
  if (!stats) throw new Error(`waves: no balance for ${type}`);
  const jitter = spawnJitterFor(world.balance, stats.radiusM); // Story 5.7: narrower for a wide body
  const j = world.streams.spawns.range(-jitter, jitter);
  jitteredSpawn(world, sp, j, stats.radiusM, spawnAt);
  const id = spawnZombie(world, type, spawnAt.x, spawnAt.y, true);
  if (id < 0) return 0;
  const w = world.waves;
  w.typeSpawned[typeIndex] = (w.typeSpawned[typeIndex] as number) + 1;
  // Story 5.7: a fixed zombie of this type counts first (the mix's share never serves one early).
  if (typeIndex === nextFixedType(world)) {
    w.fixedSpawned[typeIndex] = (w.fixedSpawned[typeIndex] as number) + 1;
    w.fixedServed++; // Story 6.1: the next fixed zombie waits for its own point
  }
  announceSpawn(world, id);
  if (typeIndex === BRUTE_INDEX && !world.twists.bountySpawned && waveTwist(world, w.number) === "bounty") {
    world.twists.bountySpawned = true; // Story 14.1: the wave's first Brute is the marked one
    world.twists.bountyId = id;
  }
  if (stats.tie === undefined) return 1;
  // Story 15.8: the other one beside it, at the same spawn point (`pairFits`: there is a slot).
  jitteredSpawn(world, sp, j > 0 ? j - stats.tie.apartM : j + stats.tie.apartM, stats.radiusM, spawnAt);
  const other = spawnZombie(world, leashNext(world, stats.tie.leashPct) ? "chained_dog" : type, spawnAt.x, spawnAt.y, true); // a dog counts as one of the Chained of the wave
  if (other < 0) return 1; // unreachable
  w.typeSpawned[typeIndex] = (w.typeSpawned[typeIndex] as number) + 1;
  announceSpawn(world, other);
  linkPair(world, id, other);
  return 2;
}

/**
 * Players in the World when the wave starts (Story 3.10 scales the size by it). A build phase always
 * comes first and returns downed/out players standing, and players who left were removed, so this
 * is "the players still in the run".
 */
let playerCount = 0;
const countPlayer = (): void => {
  playerCount++;
};

/**
 * The next wave's numbers (Story 3.1: called only by the run state machine's `startWave`): number + 1,
 * size, queue, no rush, first spawn batch on this tick; emits `wave.started`.
 */
export function beginWave(world: World): void {
  const w = world.waves;
  playerCount = world.heldPlayers.size; // Story 8.1 review H3: the run's seats, held ones too (no wave-size cheese by reloading)
  world.players.forEach(countPlayer);
  w.number += 1;
  const endless = world.run.endless; // Story 6.12: endless rules only past runWaves after Stay
  const twist = waveTwist(world, w.number); // Story 14.1
  const twists = world.balance.waves.twists;
  world.twists.bountyId = -1;
  world.twists.bountySpawned = false;
  w.size = Math.round(waveSize(world.balance, w.number, Math.max(1, playerCount), endless) * difficultyOf(world.balance, world.run.difficulty).sizeMult); // Story 14.2
  let mix = waveMixOf(world.balance, w.number, endless);
  if (twist === "sprint") {
    w.size = Math.max(1, Math.round(w.size * twists.sprint.sizeMult));
    mix = sprintMix(mix, twists.sprint.runnerShare);
  }
  waveTypeCounts(mix, w.size, w.typeTarget);
  if (!world.cast.drawn) drawCast(world); // a wave that starts before the run's draw (tests, tools)
  applyCastCounts(world, Math.max(1, playerCount)); // Story 15.1
  applyFixedCounts(world.balance, w.number, w.size, w.typeTarget, w.fixedTarget, endless, twist === "bounty" ? 1 : 0); // Story 5.7
  if ((w.typeTarget[CHAINED_INDEX] as number) % 2 === 1) {
    w.typeTarget[CHAINED_INDEX] = (w.typeTarget[CHAINED_INDEX] as number) - 1; // Story 15.8: a small wave's last slot is no pair
    w.typeTarget[0] = (w.typeTarget[0] as number) + 1;
  }
  w.fixedSpawned.fill(0);
  let fixedTotal = 0;
  for (let t = 0; t < ZOMBIE_TYPES.length; t++) fixedTotal += w.fixedTarget[t] as number;
  w.fixedTotal = fixedTotal;
  w.fixedServed = 0;
  w.hpMult = waveHpMult(world.balance, w.number, endless); // Story 6.12 (F2)
  w.fixedFormula = isEndlessNumber(world.balance, w.number, endless);
  if (w.fixedFormula) {
    // Story 6.12 (F3): the endless Brutes between 25 % and 90 % of the wave, at most 6 alive.
    const e = world.balance.waves.endless;
    w.fixedFromSpawn = Math.round(w.size * e.bruteFromFraction);
    w.fixedToSpawn = Math.round(w.size * e.bruteToFraction);
    w.brutesMaxAlive = e.brutesMaxAlive;
    w.fixedAtList.fill(0);
  } else {
    w.fixedFromSpawn = 0;
    w.fixedToSpawn = 0;
    w.brutesMaxAlive = 0;
    fillFixedAtList(world.balance, w.size, fixedTotal, w.fixedAtList); // Story 6.1 (D1)
  }
  w.typeSpawned.fill(0);
  w.queued = w.size;
  w.remaining = w.size;
  layDownSleepers(world); // Story 15.2
  w.rushing = false;
  w.spitterStallSinceTick = -1;
  w.spawnTimerTicks = 0; // first batch this tick
  w.spawnHeldSinceTick = -1; // Story 4.3: every wave gets the full wait before the farthest-spawn fallback
  world.events.emit({ type: "wave.started", number: w.number, size: w.size });
}

/** Story 15.2: the wave's Sleepers lie down at once, in place of bodies; those there is no body for come as Walkers. */
function layDownSleepers(world: World): void {
  const w = world.waves;
  const want = w.typeTarget[SLEEPER_INDEX] as number;
  if (want === 0 || world.debug.waveMix?.length) return; // a dev wave mix says itself who comes
  const laid = layDown(world, w.number, want);
  w.typeSpawned[SLEEPER_INDEX] = laid;
  w.typeTarget[SLEEPER_INDEX] = laid;
  w.typeTarget[0] = (w.typeTarget[0] as number) + want - laid;
  w.queued -= laid;
}

/** Clears the finished wave's counters (the run state machine's `endWave` calls it before `wave.ended`). */
export function clearWave(world: World): void {
  const w = world.waves;
  w.queued = 0;
  w.remaining = 0;
  w.rushing = false;
  w.spitterStallSinceTick = -1;
}

/**
 * Wave director (FR28, FR30), one tick of a wave in progress: wave N spawns its `waveSize` zombies
 * (types from `waves.json › mix`, Story 3.10) from the spawn points open at the decay stage, away from
 * the players and spread over the map sides (Story 4.3, `spawnPick.ts`), at most `maxAlive` alive at once, the rest queued. When 5 remain
 * (alive + queued, queue empty) they rush the nearest player. Timers count ticks. Returns true when
 * the wave is cleared (the run state machine then calls `endWave`). With no one standing nothing
 * spawns (the wipe ends the run).
 */
export function updateWaves(world: World): boolean {
  const w = world.waves;
  const b = world.balance.waves;
  if (countAlivePlayers(world) === 0) {
    w.spawnHeldSinceTick = -1; // Story 4.3 review L2: an interrupted hold starts over
    return false; // no one standing stops the director
  }

  w.spawnTimerTicks--;
  if (w.spawnTimerTicks <= 0 && w.queued > 0) {
    w.spawnTimerTicks = ticksFor(b.spawnIntervalS);
    // Story 6.5 (D6): 110 while the Behemoth warns or lives. Story 6.8 (AC 10): none while stampede Runners run.
    const room = stampedeRunnersAlive(world) > 0 ? 0 : maxAliveNow(world) - world.zombies.aliveCount;
    const batch = Math.min(b.spawnPerInterval, w.queued, Math.max(0, room));
    if (batch === 0) w.spawnHeldSinceTick = -1; // review L2: no pick this interval (pool full): the hold starts over
    for (let i = 0; i < batch; ) {
      const came = spawnWaveZombie(world, room - i);
      if (came === 0) break;
      w.queued -= came;
      i += came;
    }
  }

  w.remaining = waveZombiesAlive(world) + w.queued;
  // Spitter deadlock fix A (designer 2026-11-25; review L5): also when every one left has been a Spitter holding its
  // spot for `spitterStall.holdS` (a real stand-off, never a brief moment of an open fight); sampled every few ticks.
  if (!w.rushing && w.queued === 0 && w.remaining > b.lastRushCount && world.tick % b.spitterStall.checkEveryTicks === 0) {
    if (!allRemainingHoldingSpitters(world)) w.spitterStallSinceTick = -1;
    else if (w.spitterStallSinceTick < 0) w.spitterStallSinceTick = world.tick;
  }
  const stalled = w.spitterStallSinceTick >= 0 && world.tick - w.spitterStallSinceTick >= ticksFor(b.spitterStall.holdS);
  // Story 15.2: only lying Sleepers left: they all get up and rush, so the wave ends (on the same few ticks as the Spitters' check).
  const lastUp = w.queued === 0 && w.remaining > 0 && world.tick % b.spitterStall.checkEveryTicks === 0 && wakeLastSleepers(world);
  // Those that lie don't count: the last 5 others rush, however many lie.
  const others = !w.rushing && w.queued === 0 ? w.remaining - lyingInWave(world) : 0;
  if (others > 0 && (others <= b.lastRushCount || stalled || lastUp)) {
    w.rushing = true;
    const z = world.zombies;
    for (let i = 0; i < z.aliveCount; i++) {
      const id = z.aliveIds[i] as number;
      if (isLyingState(z.state[id] as number) || z.state[id] === ZOMBIE_STATE.RISING) continue; // Story 15.2: not marked; up, it rushes by itself
      if (stealOf(world, id)) {
        startRun(world, id); // Story 15.3: not marked: it runs away
        continue;
      }
      if (isFrozenState(z.state[id] as number)) continue; // Story 15.4: it stays frozen; marked (`isRushing`), it rushes once nobody watches
      // Story 15.7: a Grabber's hold goes on; it rushes afterwards (`isRushing`).
      // Story 5.6: a winding-up Spitter keeps its windup; Story 5.8: a swelling Bloater keeps its swell (FR-A).
      if (z.waveZombie[id] === 1 && z.state[id] !== ZOMBIE_STATE.SWELL && z.state[id] !== ZOMBIE_STATE.SCREAM && !isGrabberBusyState(z.state[id] as number) && !isBerserkState(z.state[id] as number)) z.state[id] = z.state[id] === ZOMBIE_STATE.WINDUP ? ZOMBIE_STATE.RUSH_WINDUP : ZOMBIE_STATE.RUSH;
    }
    world.events.emit({ type: "wave.rush_started", count: others });
  }
  // Story 6.5 (F11): a boss wave never ends while its Behemoth warns or lives, nor before it came.
  return w.remaining === 0 && w.queued === 0 && !bossActive(world.boss) && !bossPending(world);
}

/**
 * Story 6.5 (D6, D11, brief line 22): the base alive cap — `boss.aliveCap` (110) while the Behemoth
 * warns or lives (WARNING…ROAR), else `waves.maxAlive` (150), back the tick it dies. The boss is not
 * in the zombie pool and never counts. THE single place the base cap is decided: 6.8's stampede
 * reads it as the base of its +30 allowance (never included here).
 */
export function maxAliveNow(world: Readonly<World>): number {
  return bossActive(world.boss) ? world.balance.boss.aliveCap : world.balance.waves.maxAlive;
}
