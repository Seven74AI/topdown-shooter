import type { SupplyDropState } from "../events/eventState";
import { MAX_PLAYERS } from "../net/messages";

/**
 * Story 14.5: the run's side objective (`world.objective`). Server and solo draw and run it (`objective.ts`); the
 * client's mirror and Predictor copy the synced fields, so the view reads the same record in solo and online.
 * Preallocated: nothing here allocates after the run's start but the boxes of the one placement.
 */

/** The three props. Append only: the index goes on the wire and in the save. */
export const OBJECTIVE_KINDS = ["generator", "truck", "radio"] as const;
export type ObjectiveKind = (typeof OBJECTIVE_KINDS)[number];

/**
 * What the prop is doing. Append only: on the wire and in the save. `stateTick` is the tick it began.
 *
 * WAITING (fades in for `appearS`, then can be used) → HELD ⇄ PAUSED → FINISHING (`finishS`; the reward came on its
 * first tick) → DONE (lit and solid until its time is over) → LEAVING (`leaveS`) → NONE. Not used, or left in the
 * break after its wave: → LEAVING.
 */
export const OBJECTIVE_STATE = { NONE: 0, WAITING: 1, HELD: 2, PAUSED: 3, FINISHING: 4, DONE: 5, LEAVING: 6 } as const;

/** `ObjectiveState.solid` bits: the prop's body, and what stands beside it once it opens (AT-B's crates, T2). */
export const OBJECTIVE_SOLID = { BODY: 1, OPENS: 2 } as const;

export const DROP_PHASE = { NONE: 0, FLARE: 1, LANDED: 2 } as const;

/** The Radio's supply drop (R1): its own crate, beside the wave's special event, never instead of it. */
export interface ObjectiveDropState extends SupplyDropState {
  /** The wave it lands in (0: none is coming). */
  wave: number;
  /** `DROP_PHASE`, and the tick it began. */
  phase: number;
  phaseTick: number;
  x: number;
  y: number;
}

export interface ObjectiveState {
  /** The run's objective was drawn (once, after its events and twists). */
  drawn: boolean;
  /** `OBJECTIVE_KINDS` index (−1: this run has none). */
  kind: number;
  /** Index into the kind's `looks`. */
  look: number;
  /** The wave it comes in, or came in (0: none, or no wave had a place for it). Secret until it stands there. */
  wave: number;
  /** `OBJECTIVE_STATE`, and the tick it began. */
  state: number;
  stateTick: number;
  /** The prop's middle (m). */
  x: number;
  y: number;
  /** Ticks held so far (never goes back); full at `objectiveHoldTicks`. */
  progress: number;
  /** `OBJECTIVE_SOLID` bits: what blocks bodies now. */
  solid: number;
  /** The tick someone first held it (−1: never): AT-B's doors open then. */
  openTick: number;
  /** G1: the Generator was finished: its wave keeps the streetlights. */
  lights: boolean;
  readonly drop: ObjectiveDropState;
}

export function createObjectiveState(): ObjectiveState {
  return {
    drawn: false,
    kind: -1,
    look: 0,
    wave: 0,
    state: OBJECTIVE_STATE.NONE,
    stateTick: 0,
    x: 0,
    y: 0,
    progress: 0,
    solid: 0,
    openTick: -1,
    lights: false,
    drop: { wave: 0, phase: DROP_PHASE.NONE, phaseTick: 0, x: 0, y: 0, weapon: -1, level: 0, claimSlot: -1, claimTicks: 0, takenBy: null, onSince: new Int32Array(MAX_PLAYERS).fill(-1) },
  };
}

/** Plain-data copy for `snapshotWorld`. */
export function snapshotObjective(s: Readonly<ObjectiveState>) {
  return { ...s, drop: { ...s.drop, onSince: Array.from(s.drop.onSince) } };
}
