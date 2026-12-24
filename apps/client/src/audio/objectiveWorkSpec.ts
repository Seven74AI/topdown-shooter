import type { ObjectiveKind } from "@topdown/shared";

/**
 * Epic 14 (designer picks 2026-12-24: OG-A, OT-A, OR-A, OD-A): the side objectives' recordings and levels. Data only: what plays
 * when is in `objectiveWork.ts`. Gains are the proposal page's (measured at the output) over the SFX bus's 0.25.
 *
 * A second round of picks is coming, and both of its answers belong here:
 * - the Generator's working sound: `generator.hum` (a new loop) and `generator.spin` (the hum's playback rate from the start of
 *   the job to its end; 1 → 1 = no spin-up);
 * - the "done" signal after the prop's own ending: `DONE_SIGNAL`.
 */
const BUS = 0.25;
export interface WorkClip {
  readonly clip: string;
  readonly gain: number;
}
const at = (clip: string, pageGain: number): WorkClip => ({ clip, gain: pageGain / BUS });

export const OBJECTIVE_WORK = {
  generator: {
    hum: at("o_gen_hum", 0.17808),
    /** The switch of a coil coming on (at 0, a third and two thirds of the job). */
    coil: at("o_gen_coil", 0.31667),
    spin: { from: 1, to: 1 },
  },
  truck: {
    rustle: at("o_truck_rustle", 0.15871),
    tarps: [1, 2, 3, 4].map((i) => at(`o_truck_tarp${i}`, 0.35531)),
    crates: [1, 2, 3].map((i) => at(`o_truck_crate${i}`, 0.50189)),
  },
  radio: {
    static: at("o_radio_static", 0.17808),
    /** The Morse tone: its level at the start of the job and what the whole job adds. */
    morse: { hz: 880, from: 0.012 / BUS, add: 0.14 / BUS },
  },
} as const;

/** What must be loaded before a prop's working sound starts. */
export const WORK_CLIPS: Readonly<Record<ObjectiveKind, readonly string[]>> = {
  generator: [OBJECTIVE_WORK.generator.hum.clip, OBJECTIVE_WORK.generator.coil.clip],
  truck: [OBJECTIVE_WORK.truck.rustle, ...OBJECTIVE_WORK.truck.tarps, ...OBJECTIVE_WORK.truck.crates].map((c) => c.clip),
  radio: [OBJECTIVE_WORK.radio.static.clip],
};

/**
 * The signal that means "done" for every prop, `atS` after the prop's own ending starts (`gain`: against the ending's level).
 * Not picked yet: null, only the ending plays.
 */
export interface DoneSignal {
  readonly clip: string;
  readonly gain: number;
  readonly atS: number;
}
export const DONE_SIGNAL: DoneSignal | null = null;
