/**
 * Story 9.10 (AC 2, 6): when a walker or a crawler groans. Each zombie slot gets its own next-groan time: the first a
 * random 0–`firstMaxS` after it is first seen, then every `minS`–`maxS` (walkers 4–9 s, crawlers 3–6 s: cosmetic). The
 * recordings' voice limit (walker 6 / crawler 2, nearest first, 80 ms between walker starts) keeps 40 walkers to 6 voices.
 *
 * Pure logic on typed arrays (no Phaser, no allocation per frame); ZombieView feeds it.
 */
import { UNSEEN_HEARING_M, withinHearing } from "../audio/recordedSfx";

/**
 * Designer S2 a: a groan is heard when the zombie is drawn (vis > 0), or, hidden by the fog or a blackout, when it is
 * within `UNSEEN_HEARING_M` of the listener (its volume then follows the same positional curve).
 */
export function groanHeard(vis: number, x: number, y: number): boolean {
  return vis > 0 || withinHearing(x, y, UNSEEN_HEARING_M);
}
export interface GroanTiming {
  readonly firstMaxS: number;
  readonly minS: number;
  readonly maxS: number;
}
export const WALKER_GROAN: GroanTiming = { firstMaxS: 3, minS: 4, maxS: 9 };
export const CRAWLER_GROAN: GroanTiming = { firstMaxS: 2, minS: 3, maxS: 6 };
/** Story 15.5: the breath in his mask. */
export const FIREFIGHTER_BREATH: GroanTiming = { firstMaxS: 3, minS: 3, maxS: 5 };

export class GroanCues {
  private readonly nextAtS: Float64Array;
  private readonly generation: Int32Array;
  private seed = 0x2545f491;

  constructor(capacity: number) {
    this.nextAtS = new Float64Array(capacity);
    this.generation = new Int32Array(capacity).fill(-1);
  }

  private rnd(): number {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  /** Call every frame for each drawn walker / crawler: true when it groans now. */
  check(id: number, generation: number, nowS: number, timing: GroanTiming): boolean {
    if (this.generation[id] !== generation) {
      this.generation[id] = generation; // a new zombie in this slot: its first groan comes soon, at a random moment
      this.nextAtS[id] = nowS + this.rnd() * timing.firstMaxS;
      return false;
    }
    if (nowS < (this.nextAtS[id] as number)) return false;
    this.nextAtS[id] = nowS + timing.minS + this.rnd() * (timing.maxS - timing.minS);
    return true;
  }
}
