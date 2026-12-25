import type { Balance } from "@topdown/shared";

type Tv = Pick<Balance["controls"]["tv"], "slowFps" | "fastFps" | "slowWindowS" | "fastHoldS">;
/** A frame that takes longer is a stopped page, not a slow computer (ms). */
const PAUSE_MS = 1000;
/**
 * A display of 24 or 25 pictures a second is no slow computer: its frames come evenly. On a 60 Hz one a computer that slow waits
 * now two, now three pictures. From this rate on, frames that differ by less than this from the one before (ms, the mean) are even.
 */
const EVEN_FPS = 23;
const EVEN_MS = 3;

/**
 * Story 16.5 (AC 8): the TV's own quality, for as long as a run lasts. Too slow over `slowWindowS`: one step down (0 as chosen, up
 * to `steps` lower ones). Quick over `fastHoldS`: one step back up; when that proves too much, the next try waits twice as long. Too
 * slow with every step used: `straight` for the rest of the run. Never stored, never the player's choice. Phaser-free.
 */
export class TvQuality {
  step = 0;
  straight = false;
  private lastMs = -1;
  private sinceMs = 0;
  private frames = 0;
  private lastGap = 0;
  /** The sum of the steps from one frame's time to the next one's (ms). */
  private uneven = 0;
  /** How long it has been quick without a break (s). */
  private quickS = 0;
  private holdS: number;
  private rose = false;

  constructor(
    readonly tv: Tv,
    private readonly steps: number,
  ) {
    this.holdS = tv.fastHoldS;
  }

  /** One drawn frame; `counts`: the game is on, and nothing but the drawing can be slow. True: the step or `straight` changed. */
  frame(nowMs: number, counts: boolean): boolean {
    const gap = nowMs - this.lastMs;
    const go = counts && this.lastMs >= 0 && gap <= PAUSE_MS;
    this.lastMs = nowMs;
    if (!go) {
      this.restart(nowMs);
      return false;
    }
    if (this.frames++ > 0) this.uneven += Math.abs(gap - this.lastGap);
    this.lastGap = gap;
    const s = (nowMs - this.sinceMs) / 1000;
    if (s < this.tv.slowWindowS) return false;
    const fps = this.frames / s;
    // window by window: quick frames of long ago hide no slow ones
    const even = fps >= EVEN_FPS && this.uneven / this.frames < EVEN_MS;
    this.sinceMs = nowMs;
    this.frames = this.uneven = 0;
    this.quickS = fps < this.tv.fastFps ? 0 : this.quickS + s;
    if (fps < this.tv.slowFps) return !even && this.down();
    if (this.quickS < this.holdS) return false;
    this.quickS = 0;
    this.rose = this.step > 0; // (quick for as long after a step up: that one is kept)
    if (this.step === 0) return false;
    this.step--;
    return true;
  }

  private down(): boolean {
    if (this.rose) this.holdS *= 2;
    this.rose = false;
    if (this.step < this.steps) this.step++;
    else if (!this.straight) this.straight = true;
    else return false;
    return true;
  }

  private restart(nowMs: number): void {
    this.sinceMs = nowMs;
    this.frames = this.uneven = 0;
    this.quickS = 0;
  }
}
