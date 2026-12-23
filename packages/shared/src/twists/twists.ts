import { EVENT_FORBIDDEN_WAVE } from "../config/balance";
import { createRng, type Rng } from "../core/rng";
import { streamSeed } from "../core/seedStreams";
import type { World } from "../core/world";
import { EVENT_KINDS, MAX_SCHEDULE, type EventKind, type ScheduleEntry } from "../events/eventState";
import { eventFits } from "../events/schedule";
import { difficultyOf } from "../meta/difficulty";
import { TWIST_KINDS, TWIST_WAVES, twistOfWave, type TwistKind } from "./twistState";

/**
 * Story 14.1 (Epic 14, designer 2026-12-23): the run's wave twists.
 *
 * Drawn once, right after the run's event schedule, from their own generator (`streamSeed(seed, "twists")`): no other
 * stream moves, so a seed keeps its decay, spawns, shops and scheduled events. `waves.json › twists`: `perRun` different
 * kinds (Story 14.2: + the level's `extraTwists`) on as many different waves of `waves`, every wave of `always` among them. Never on a wave where the kind can't
 * work: Fog not with a scheduled power failure (nothing left to see), Double event not on wave 5 (no events there) or where no
 * short event is left to go first.
 * With more twists than kinds (Nightmare), or when the kinds don't fit the waves (Hard), a kind comes back, never two
 * waves in a row; Double event at most once (the run has too few different events for two).
 *
 * - Fog: `fogRadiiOf` (decay/collapse.ts) gives the wave `fog.clearM` / `fog.radiusM` at any stage.
 * - Sprint: `beginWave` takes `sprint.sizeMult` of the wave and makes `sprint.runnerShare` of it Runners.
 * - Double event: the wave gets a first, short event at `doubleEvent.firstFraction` and a second one at
 *   `secondFraction` (one runs at a time: 6.8 DD1), kinds the run doesn't have yet.
 * - Bounty: one more Brute, the wave's first, is marked; killing it pays every player `bounty.reward` (economy system).
 */
export function drawTwists(world: World): void {
  const s = world.twists;
  s.drawn = true;
  s.byWave.fill(0);
  const cfg = world.balance.waves.twists;
  const count = cfg.perRun <= 0 ? 0 : Math.min(cfg.perRun + difficultyOf(world.balance, world.run.difficulty).extraTwists, cfg.waves.length);
  if (count <= 0) return;
  const rng = createRng(streamSeed(world.seed, "twists"));
  const waves = pickWaves(rng, cfg.waves, cfg.always, count);
  // every way to give these waves kinds that work there, each at most `each` times; one of them, evenly
  const ways: TwistKind[][] = [];
  let each = Math.ceil(count / TWIST_KINDS.length);
  const mayUse = (way: readonly TwistKind[], k: TwistKind): boolean => way[way.length - 1] !== k && way.filter((x) => x === k).length < (k === "double_event" ? 1 : each);
  const build = (at: number, way: TwistKind[]): void => {
    if (at === waves.length) {
      ways.push([...way]);
      return;
    }
    for (const k of TWIST_KINDS) if (mayUse(way, k) && twistFits(world, k, waves[at] as number)) build(at + 1, [...way, k]);
  };
  for (; ways.length === 0 && each <= count; each++) build(0, []);
  if (ways.length === 0) return;
  const way = ways[rng.int(0, ways.length - 1)] as TwistKind[];
  for (let i = 0; i < waves.length; i++) {
    const wave = waves[i] as number;
    const kind = way[i] as TwistKind;
    s.byWave[wave] = TWIST_KINDS.indexOf(kind) + 1;
    if (kind === "double_event") addSecondEvent(world, wave, rng);
  }
}

/** `count` different waves of `from`, ascending, the `always` ones first. */
function pickWaves(rng: Rng, from: readonly number[], always: readonly number[], count: number): number[] {
  const out = always.filter((w) => from.includes(w)).slice(0, count);
  const left = from.filter((w) => !out.includes(w));
  while (out.length < count && left.length > 0) out.push(left.splice(rng.int(0, left.length - 1), 1)[0] as number);
  return out.sort((a, b) => a - b);
}

/** Whether `kind` works in `wave` of this run (after its events are scheduled). */
export function twistFits(world: Readonly<World>, kind: TwistKind, wave: number): boolean {
  if (wave >= TWIST_WAVES) return false;
  if (kind === "fog") return !scheduled(world, wave, "power_failure");
  if (kind === "double_event") {
    if (wave === EVENT_FORBIDDEN_WAVE || world.debug.events !== null) return false; // a dev list of events is played as given
    return world.balance.waves.twists.doubleEvent.firstKinds.some((k) => scheduled(world, wave, k) || (!scheduled(world, 0, k) && eventFits(world, EVENT_KINDS.indexOf(k), wave)));
  }
  return true;
}

/** `kind` is scheduled in `wave` (0: in any wave). */
function scheduled(world: Readonly<World>, wave: number, kind: EventKind): boolean {
  const s = world.special;
  for (let i = 0; i < s.count; i++) {
    const e = s.schedule[i] as ScheduleEntry;
    if ((wave === 0 || e.wave === wave) && EVENT_KINDS[e.kind] === kind) return true;
  }
  return false;
}

/** Fills wave `wave` up to two events: a short one first (`firstKinds`: it ends in time
 * for the other; `twistFits` made sure there is one), then any other. */
function addSecondEvent(world: World, wave: number, rng: Rng): void {
  const s = world.special;
  const cfg = world.balance.waves.twists.doubleEvent;
  const first = cfg.firstKinds.map((k) => EVENT_KINDS.indexOf(k));
  const here: number[] = [];
  const used = new Set<number>();
  for (let i = 0; i < s.count; i++) {
    const e = s.schedule[i] as ScheduleEntry;
    used.add(e.kind);
    if (e.wave === wave) here.push(i);
  }
  const add = (kinds: readonly number[]): void => {
    const free = kinds.filter((k) => !used.has(k) && eventFits(world, k, wave));
    if (free.length === 0 || s.count >= MAX_SCHEDULE) return;
    const kind = free[rng.int(0, free.length - 1)] as number;
    used.add(kind);
    const slot = s.schedule[s.count] as ScheduleEntry;
    slot.kind = kind;
    slot.wave = wave;
    here.push(s.count++);
  };
  const isFirst = (i: number): boolean => first.includes((s.schedule[i] as ScheduleEntry).kind);
  if (!here.some(isFirst)) add(first);
  if (here.length < 2) add(EVENT_KINDS.map((_, i) => i));
  here.sort((a, b) => Number(isFirst(b)) - Number(isFirst(a)));
  here.forEach((i, k) => ((s.schedule[i] as ScheduleEntry).startFraction = k === 0 && here.length > 1 ? cfg.firstFraction : cfg.secondFraction));
  // the trigger takes a wave's first undone entry: keep the run's list in wave, then start order
  const list = s.schedule.slice(0, s.count).map((e) => ({ ...e }));
  list.sort((a, b) => a.wave - b.wave || a.startFraction - b.startFraction);
  list.forEach((e, i) => Object.assign(s.schedule[i] as ScheduleEntry, e));
}

/** `twists.current` for the phase: the coming wave's in a build phase, this wave's in a wave (every tick, O(1)). */
export function refreshTwist(world: World): void {
  const s = world.twists;
  const phase = world.run.phase;
  const n = world.waves.number;
  s.current = world.run.endless ? 0 : phase === "build" ? (s.byWave[n + 1] ?? 0) : phase === "wave" ? (s.byWave[n] ?? 0) : 0;
}

/** Wave `wave`'s twist in this run (null in endless waves). */
export function waveTwist(world: Readonly<World>, wave: number): TwistKind | null {
  return world.run.endless ? null : twistOfWave(world.twists, wave);
}

/** Sprint's mix: the wave's own weights with `share` of the wave given to Runners. */
export function sprintMix(mix: Readonly<Record<string, number>>, share: number): Record<string, number> {
  let others = 0;
  for (const t in mix) if (t !== "runner") others += mix[t] as number;
  return { ...mix, runner: others > 0 ? (others * share) / (1 - share) : 1 };
}
