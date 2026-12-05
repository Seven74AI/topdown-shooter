/**
 * Story 9.2 (Q5, review L3, re-review R1-L1): does rain fall where the helicopter is? The stage's rain (drizzle from
 * stage 1, heavy from 3) unless the Collapse style is CO3's ash, with the player's Rain setting on. The stage/style part
 * is worked out once per stage AND wave: endless mode rotates the Collapse style every wave while the stage stays 5.
 */
export class HeliWet {
  private key = -1;
  private rains = false;

  /**
   * `rainLevel` and `isAsh(ctx)` are asked only when the stage or the wave changed (no closure per frame: pass the world
   * as `ctx`); `rainOn` = the Rain setting.
   */
  get<T>(stage: number, wave: number, ctx: T, rainLevel: (stage: number) => number, isAsh: (ctx: T) => boolean, rainOn: boolean): boolean {
    const key = stage * 100_000 + wave;
    if (key !== this.key) {
      this.key = key;
      this.rains = rainLevel(stage) > 0 && !isAsh(ctx);
    }
    return this.rains && rainOn;
  }

  /** A new run (the scene is reused): work it out again. */
  reset(): void {
    this.key = -1;
  }
}
