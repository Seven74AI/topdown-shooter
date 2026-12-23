/**
 * Story 14.1: the wave twists' state (`world.twists`). Server and solo draw the run's twists once (`twists.ts`); the
 * client's mirror copies `current` and `bountyId` from the room state. Preallocated: nothing here allocates after the
 * run's start.
 */

/** Twist kinds. Append only: index + 1 goes on the wire and in the save (0 = no twist). */
export const TWIST_KINDS = ["fog", "sprint", "double_event", "bounty"] as const;
export type TwistKind = (typeof TWIST_KINDS)[number];

/** Waves the table holds (index = wave number): twists only fall in the run's waves (`waves.json › twists.waves`, ≤ 10). */
export const TWIST_WAVES = 16;

export interface TwistState {
  /** The run's twists were drawn (once, with the event schedule, at the run's first build start). */
  drawn: boolean;
  /** Per wave number: 0 none, else `TWIST_KINDS` index + 1. */
  readonly byWave: Uint8Array;
  /** The coming wave's twist (a build phase) or this wave's (a wave), same numbering; 0 in every other phase. */
  current: number;
  /** The marked Brute's zombie id (−1: not here yet, or dead). */
  bountyId: number;
  /** This wave's marked Brute has spawned (only one per wave). */
  bountySpawned: boolean;
}

export function createTwistState(): TwistState {
  return { drawn: false, byWave: new Uint8Array(TWIST_WAVES), current: 0, bountyId: -1, bountySpawned: false };
}

/** The kind of a wire / table value, or null (0, or a newer server's kind). */
export function twistKindOf(value: number): TwistKind | null {
  return TWIST_KINDS[value - 1] ?? null;
}

/** Wave `wave`'s twist, or null. */
export function twistOfWave(s: Readonly<TwistState>, wave: number): TwistKind | null {
  return twistKindOf(s.byWave[wave] ?? 0);
}

/** Plain-data copy for `snapshotWorld`. */
export function snapshotTwists(s: Readonly<TwistState>) {
  return { ...s, byWave: Array.from(s.byWave) };
}

/** `RunState.bountyZombie` when no Brute is marked. */
export const BOUNTY_NONE_WIRE = 65535;
