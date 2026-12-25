import type { Balance } from "../config/balance";
import { createRng } from "../core/rng";
import { streamSeed } from "../core/seedStreams";
import type { World } from "../core/world";
import { isLyingState, zombieTypeIndex, ZOMBIE_TYPES, type ZombieTypeId } from "../zombies/zombieTypes";

/**
 * Story 15.1 (Epic 15, designer 2026-12-24): the run's cast, the special zombies of this run (`waves.json › cast`).
 *
 * Drawn once, after the run's events, twists and objective, from its own generator (`streamSeed(seed, "cast")`): no other
 * stream moves. Slots: one type of each family (Trick, Hunter, Fort breaker), then the surprise, one of the types left. An
 * empty family leaves its slot empty, and so does a pool with nothing left for the surprise. A cast zombie is in the waves
 * from its slot's wave to `lastWave`; endless waves use every cast type (the pool). `applyCastCounts` (`waveDirector.ts`)
 * says how many.
 */
export const CAST_SLOTS = 4;
/** The slot after the families'. */
const SURPRISE_SLOT = CAST_SLOTS - 1;

export interface CastState {
  /** The run's cast was drawn (once, at the run's first build start). */
  drawn: boolean;
  /** Per slot (Trick, Hunter, Fort breaker, surprise): the `ZOMBIE_TYPES` index, or −1. */
  readonly types: Int8Array;
  /**
   * The new zombie whose card is due (`ZOMBIE_TYPES` index + 1, 0 none): in the build phase before its first wave and in
   * that wave. On the wire, with which types they are (`castMask`, for their pictures); the slots and waves are not.
   */
  coming: number;
}

export function createCastState(): CastState {
  return { drawn: false, types: new Int8Array(CAST_SLOTS).fill(-1), coming: 0 };
}

/** Plain-data copy for `snapshotWorld`. */
export function snapshotCast(s: Readonly<CastState>) {
  return { ...s, types: Array.from(s.types) };
}

/** Per balance: the pool's type indexes in family order, and per `ZOMBIE_TYPES` index whether it is one of them. */
interface CastPool {
  readonly families: readonly (readonly number[])[];
  readonly isCast: Uint8Array;
  /** Those, and the Chained's dog (Story 15.8): it comes with its owner only, but it is one more of them. */
  readonly counts: Uint8Array;
}
const CHAINED = zombieTypeIndex("chained");
const DOG = zombieTypeIndex("chained_dog");
const pools = new WeakMap<Balance, CastPool>();
function poolOf(balance: Balance): CastPool {
  let p = pools.get(balance);
  if (!p) {
    const families = balance.waves.cast.families.map((f) => f.map((id) => ZOMBIE_TYPES.indexOf(id as ZombieTypeId)));
    const isCast = new Uint8Array(ZOMBIE_TYPES.length);
    for (const f of families) for (const t of f) isCast[t] = 1;
    const counts = isCast.slice();
    if (isCast[CHAINED] === 1) counts[DOG] = 1;
    p = { families, isCast, counts };
    pools.set(balance, p);
  }
  return p;
}

/** Type index `type` comes through the cast only (it is in one of the families). */
export function isCastType(balance: Balance, type: number): boolean {
  return poolOf(balance).isCast[type] === 1;
}

/** The run's draw (the callers check `drawn`). A dev `debug.cast` is played as given: its types take the slots in order. */
export function drawCast(world: World): void {
  const s = world.cast;
  s.drawn = true;
  s.types.fill(-1);
  const dev = world.debug.cast;
  if (dev) {
    for (let i = 0; i < CAST_SLOTS && i < dev.length; i++) s.types[i] = ZOMBIE_TYPES.indexOf(dev[i]?.type as ZombieTypeId);
    return;
  }
  const rng = createRng(streamSeed(world.seed, "cast"));
  const { families } = poolOf(world.balance);
  families.forEach((f, slot) => {
    if (f.length > 0) s.types[slot] = rng.pick(f);
  });
  const left = families.flat().filter((t) => !s.types.includes(t));
  if (left.length > 0) s.types[SURPRISE_SLOT] = rng.pick(left);
}

/** The first wave of slot `slot`'s zombie. */
function slotWave(world: Readonly<World>, slot: number): number {
  const dev = world.debug.cast;
  if (dev) return dev[slot]?.wave ?? 0;
  const c = world.balance.waves.cast;
  return slot === SURPRISE_SLOT ? c.surpriseWave : (c.arrive[slot] as number);
}

/** Wave `wave` is an endless one (past `runWaves`, after Stay): the whole pool, nobody new. */
function endlessWave(world: Readonly<World>, wave: number): boolean {
  return world.run.endless && wave > world.balance.waves.runWaves;
}

/** The run's cast as a mask (bit = `ZOMBIE_TYPES` index): what the clients are told, to have the pictures of those and no others. */
export function castMask(world: Readonly<World>): number {
  let m = 0;
  for (let i = 0; i < CAST_SLOTS; i++) if ((world.cast.types[i] as number) >= 0) m |= 1 << (world.cast.types[i] as number);
  return m;
}
/** The client mirror's cast from that mask (in no slot order: only `castPictures` reads it there). */
export function setCastMask(world: World, mask: number): void {
  if (castMask(world) === mask) return;
  const s = world.cast;
  s.types.fill(-1);
  let n = 0;
  for (let t = 0; t < ZOMBIE_TYPES.length && n < CAST_SLOTS; t++) if ((mask >>> t) & 1) s.types[n++] = t;
}
/** The cast zombies whose pictures a screen needs from now on: the run's, and from the vote on the whole pool (endless waves use it). */
export function castPictures(world: Readonly<World>): number {
  let m = castMask(world);
  if (world.run.phase === "vote" || world.run.endless) {
    const { isCast } = poolOf(world.balance);
    for (let t = 0; t < isCast.length; t++) if (isCast[t] === 1) m |= 1 << t;
  }
  if ((m >>> CHAINED) & 1) m |= 1 << DOG; // Story 15.8
  return m;
}

/** The type index whose first wave is `wave`, or −1 (never two: the arrival waves differ). */
export function castTypeArriving(world: Readonly<World>, wave: number): number {
  if (endlessWave(world, wave) || wave > world.balance.waves.cast.lastWave) return -1;
  for (let slot = 0; slot < CAST_SLOTS; slot++) if ((world.cast.types[slot] as number) >= 0 && slotWave(world, slot) === wave) return world.cast.types[slot] as number;
  return -1;
}

/** Type index `type` is one of wave `wave`'s cast zombies. */
export function inCast(world: Readonly<World>, type: number, wave: number): boolean {
  if (endlessWave(world, wave)) return isCastType(world.balance, type);
  if (wave > world.balance.waves.cast.lastWave) return false;
  for (let slot = 0; slot < CAST_SLOTS; slot++) if (world.cast.types[slot] === type) return wave >= slotWave(world, slot);
  return false;
}

/**
 * How many of type index `type` wave `wave` of `size` zombies for `players` holds: its share, rounded down, at least 1, or the
 * fixed number for that many players (Story 15.2: Sleepers; Story 15.4: another one in its first wave); 0 when it isn't in the wave.
 */
export function castCount(world: Readonly<World>, type: number, wave: number, size: number, players: number): number {
  if (!inCast(world, type, wave)) return 0;
  const share = world.balance.waves.cast.share[ZOMBIE_TYPES[type] as string];
  if (!share) return 0;
  if ("count" in share) return share.arriveCount !== undefined && castTypeArriving(world, wave) === type ? share.arriveCount : share.count[Math.min(share.count.length, Math.max(1, players)) - 1] as number;
  return Math.max(1, Math.floor((size * (castTypeArriving(world, wave) === type ? share.arrivePct : share.pct)) / 100));
}

/** Cast zombies alive that count toward `cast.maxAlive`, a Sleeper only once it is up (Story 15.2) (counted only when one is about to spawn: no per-tick scan). */
export function castAlive(world: Readonly<World>): number {
  const z = world.zombies;
  const { counts } = poolOf(world.balance);
  let n = 0;
  for (let i = 0; i < z.aliveCount; i++) {
    const id = z.aliveIds[i] as number;
    if (!isLyingState(z.state[id] as number)) n += counts[z.type[id] as number] as number;
  }
  return n;
}

/** `cast.coming` for the phase (every tick, O(1)): the coming wave's new zombie in a build phase, this wave's in a wave. */
export function refreshCast(world: World): void {
  const phase = world.run.phase;
  const n = world.waves.number;
  world.cast.coming = phase === "build" ? castTypeArriving(world, n + 1) + 1 : phase === "wave" ? castTypeArriving(world, n) + 1 : 0;
}

/**
 * The dev switch (`DEV_CAST=riot@2,screamer@3` on the server, `?cast=` in solo): up to four built cast types with their
 * first waves. Entries that name anything else, or a type or wave already taken, are ignored; nothing left: null (the real draw).
 */
export function parseDevCast(raw: string | null | undefined, balance: Balance): { type: ZombieTypeId; wave: number }[] | null {
  const out: { type: ZombieTypeId; wave: number }[] = [];
  for (const part of (raw ?? "").split(",")) {
    const m = /^([a-z_]+)@(\d{1,3})$/.exec(part.trim());
    const t = m ? ZOMBIE_TYPES.indexOf(m[1] as ZombieTypeId) : -1;
    const wave = Number(m?.[2]);
    if (t < 0 || !isCastType(balance, t) || wave < 1 || wave > balance.waves.cast.lastWave || out.length >= CAST_SLOTS) continue;
    const type = ZOMBIE_TYPES[t] as ZombieTypeId;
    if (!out.some((c) => c.type === type || c.wave === wave)) out.push({ type, wave });
  }
  return out.length > 0 ? out : null;
}
