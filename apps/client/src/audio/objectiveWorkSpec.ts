import type { ObjectiveKind } from "@topdown/shared";

/**
 * Epic 14 (designer picks 2026-12-24: OG-E, OT-A, OR-A, and OD-D after each prop's own ending): the side objectives' recordings and
 * levels. Data only: what plays when is in `objectiveWork.ts`. Gains are the proposal pages' (measured at the output) over the SFX
 * bus's 0.25.
 */
const BUS = 0.25;
export interface WorkClip {
  readonly clip: string;
  readonly gain: number;
}
const at = (clip: string, pageGain: number): WorkClip => ({ clip, gain: pageGain / BUS });

export const OBJECTIVE_WORK = {
  /** OG-E: three coils in front, a hum behind that spins up with them. The mix is the page's (`page-2.js › OG-E`). */
  generator: {
    hum: at("o_gen_spin", 0.15364 * 0.7),
    /** Each coil: its pitch against the shared speed. */
    coils: [
      { ...at("o_gen_hum", 0.17808 * 1.5), ratio: 0.8 },
      { ...at("o_gen_hum", 0.17808 * 0.85), ratio: 1.2 },
      { ...at("o_gen_hum", 0.17808 * 0.65), ratio: 1.6 },
    ],
    /** The switch of a coil coming on (at 0, a third and two thirds of the job). */
    clunk: at("o_gen_coil", 0.31667 * 1.1),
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
  generator: [OBJECTIVE_WORK.generator.hum, ...OBJECTIVE_WORK.generator.coils, OBJECTIVE_WORK.generator.clunk].map((c) => c.clip),
  truck: [OBJECTIVE_WORK.truck.rustle, ...OBJECTIVE_WORK.truck.tarps, ...OBJECTIVE_WORK.truck.crates].map((c) => c.clip),
  radio: [OBJECTIVE_WORK.radio.static.clip],
};

/** The prop's own ending, from where it stands (OD-A's recordings at the level they have in the picked OD-D mix). */
export const DONE_ENDING: Readonly<Record<ObjectiveKind, WorkClip>> = {
  generator: at("o_done_generator", 0.35531 * 0.815),
  truck: at("o_done_truck", 0.35531 * 0.716),
  radio: at("o_done_radio", 0.35531 * 0.74),
};
/** OD-D, "done" for every prop: a truck horn, one short, one long, `atS` after the ending starts. Heard everywhere, as the reward's line is read. */
export const DONE_SIGNAL = { ...at("o_done_horn", 0.27683), atS: 0.3 } as const;
