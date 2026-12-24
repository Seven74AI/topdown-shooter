import { VIEW_HEIGHT_M, VIEW_WIDTH_M } from "../config/constants";
import type { Balance } from "../config/balance";
import type { World } from "../core/world";
import type { PlayerState } from "../player/player";
import { placeBodies } from "./placement";

/**
 * Story 15.2 (Epic 15, designer 2026-12-24 "Every run, ok"): the still bodies in the streets, in every run. They do
 * nothing: nothing in the simulation collides with one, hits one or counts one. A lying Sleeper (`zombies/sleeper.ts`) is
 * always one of them.
 *
 * The places come from the map and the run's seed alone (`placement.ts`), so every host works them out by itself; `mask`
 * (bit i = a body lies at place i) is the only part that changes, and the only part synced and saved.
 */
export interface BodyState {
  /** The places were worked out (`ensureBodies`); before that `count` and `mask` are 0. */
  placed: boolean;
  /** How many places the map had room for (at most `waves.json › bodies.count`). */
  count: number;
  /** Per place: its middle in metres, the way the head points (radians) and which of the looks lies there. */
  readonly x: Float64Array;
  readonly y: Float64Array;
  readonly rot: Float64Array;
  readonly look: Uint8Array;
  mask: number;
}

/** The mask is a u16 on the wire. */
export const MAX_BODIES = 16;
/** The looks the designer picked (SL-B, SL-C). */
export const BODY_LOOKS = 2;

export function createBodyState(): BodyState {
  return { placed: false, count: 0, x: new Float64Array(MAX_BODIES), y: new Float64Array(MAX_BODIES), rot: new Float64Array(MAX_BODIES), look: new Uint8Array(MAX_BODIES), mask: 0 };
}

/** The mask with a body at every place. */
export const fullMask = (s: Readonly<BodyState>): number => (1 << s.count) - 1;

/** `snapshotWorld`: the mask, only once a place is empty (a run in which nobody got up keeps its older digest). */
export function snapshotBodies(s: Readonly<BodyState>): { bodies?: number } {
  return s.placed && s.mask !== fullMask(s) ? { bodies: s.mask } : {};
}

/** Works the places out, once per World; every one holds a body then. */
export function ensureBodies(world: World): void {
  const s = world.bodies;
  if (s.placed) return;
  s.placed = true;
  s.count = placeBodies(world.map, world.balance, world.seed, s);
  s.mask = fullMask(s);
}

export const hasBody = (s: Readonly<BodyState>, i: number): boolean => ((s.mask >>> i) & 1) === 1;

/** The place at exactly (x, y), or −1: a lying Sleeper is never moved, so it is where its place is
 * (the places are nav cell middles, exact in the pool's Float32). */
export function placeAt(s: Readonly<BodyState>, x: number, y: number): number {
  for (let i = 0; i < s.count; i++) if (s.x[i] === x && s.y[i] === y) return i;
  return -1;
}

export function setBody(s: BodyState, i: number, lies: boolean): void {
  if (i < 0) return;
  s.mask = lies ? s.mask | (1 << i) : s.mask & ~(1 << i);
}

/** `seen` scratch (a module-level callback: no closure per call). */
const spot = { x: 0, y: 0, m: 0, seen: false };
const checkSeen = (p: PlayerState): void => {
  if (Math.abs(p.x - spot.x) <= VIEW_WIDTH_M / 2 + spot.m && Math.abs(p.y - spot.y) <= VIEW_HEIGHT_M / 2 + spot.m) spot.seen = true;
};

/** A build phase starts: an empty place gets a body again when it is out of every player's sight, so none appears on a screen. */
export function refillBodies(world: World): void {
  const s = world.bodies;
  for (let i = 0; i < s.count; i++) {
    if (hasBody(s, i)) continue;
    spot.x = s.x[i] as number;
    spot.y = s.y[i] as number;
    spot.m = world.balance.waves.bodies.refillBeyondViewM;
    spot.seen = false;
    world.players.forEach(checkSeen);
    if (!spot.seen) setBody(s, i, true);
  }
}

export type BodiesBalance = Balance["waves"]["bodies"];
