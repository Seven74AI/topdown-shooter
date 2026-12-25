/**
 * Story 9.2 review M3: a stage change bakes the take's new base over several frames instead of in one long task.
 *
 * The new base is drawn step by step (`downtownTake.ts › downtownBaseSteps`) into a back buffer; the view keeps showing
 * the old tile until the last step has landed, then swaps the buffers and finishes the stage (overlay + light, as on
 * master). Each frame runs steps until `budgetMs` is spent, forcing the canvas to draw after every step (a 1-pixel
 * read: Chrome rasterizes 2D canvases lazily, so without it the whole picture would land in the swap frame).
 * Pure apart from the calls it is given: unit-tested in node.
 */
/** How many slice times a job keeps for checks. */
export const SLICE_LOG = 256;

export interface SliceJob {
  /** What the job bakes (the view's static key): a different key replaces the job. */
  readonly key: number;
  /** The steps, in drawing order. */
  readonly steps: Iterator<void, void, void>;
}

export class SlicedBake {
  private job: SliceJob | null = null;
  /** Steps run in the current job, and the longest frame's work so far (ms; checks and the perf note). */
  stepsRun = 0;
  slices = 0;
  maxSliceMs = 0;
  /** The key of the last job that finished (the caller uploads it). */
  lastKey = -1;
  /** The last job's slice times (ms), the first `SLICE_LOG` of them (checks; no allocation per frame). */
  readonly sliceMs = new Float32Array(SLICE_LOG);

  /** The key being baked, or −1 when idle. */
  get key(): number {
    return this.job ? this.job.key : -1;
  }

  get active(): boolean {
    return this.job !== null;
  }

  /** Starts (or replaces) the job. */
  start(job: SliceJob): void {
    this.job = job;
    this.stepsRun = 0;
    this.slices = 0;
    this.maxSliceMs = 0;
  }

  /** Story 15.5: what the running job bakes goes by another key now (it goes on). */
  rekey(key: number): void {
    if (this.job) this.job = { key, steps: this.job.steps };
  }

  /** Drops the job (a lost context, a new run): nothing is swapped. */
  cancel(): void {
    this.job = null;
  }

  /**
   * Runs steps until `budgetMs` has passed (at least one step per call), calling `flush` after each. Returns true
   * when the job's last step has run: the caller swaps the buffers then, never before.
   */
  pump(budgetMs: number, now: () => number, flush: () => void): boolean {
    const job = this.job;
    if (!job) return false;
    const t0 = now();
    for (;;) {
      const r = job.steps.next();
      flush();
      if (r.done) {
        this.lastKey = job.key;
        this.job = null;
        this.note(now() - t0);
        return true;
      }
      this.stepsRun++;
      if (now() - t0 >= budgetMs) break;
    }
    this.note(now() - t0);
    return false;
  }

  private note(ms: number): void {
    if (this.slices < SLICE_LOG) this.sliceMs[this.slices] = ms;
    this.slices++;
    if (ms > this.maxSliceMs) this.maxSliceMs = ms;
  }
}
