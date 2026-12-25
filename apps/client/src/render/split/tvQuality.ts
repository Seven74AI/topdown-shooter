import type { Balance } from "@topdown/shared";

type Tv = Pick<Balance["controls"]["tv"], "slowFps" | "fastFps" | "slowWindowS" | "fastHoldS">;
/** A frame that takes longer is a stopped page, not a slow computer (ms). */
const PAUSE_MS = 1000;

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
    this.frames++;
    const s = (nowMs - this.sinceMs) / 1000;
    if (s < this.tv.slowWindowS) return false;
    const fps = this.frames / s;
    if (fps < this.tv.slowFps) {
      this.restart(nowMs);
      return this.down();
    }
    if (fps < this.tv.fastFps) {
      this.restart(nowMs);
      return false;
    }
    if (s < this.holdS) return false;
    this.restart(nowMs);
    if (this.step === 0) return false;
    this.step--;
    this.rose = true;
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
    this.frames = 0;
  }
}
