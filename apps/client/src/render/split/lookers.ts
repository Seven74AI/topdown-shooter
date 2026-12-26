import type { LayoutView } from "./screenLayout";
import type { SplitMap } from "./splitMap";

const SLOTS = 4;
/** `forView`: one view shows everyone. */
export const WHOLE_SCREEN = -1;

/** Whose eyes a picture is seen through: up to four places in the world, each counting for 0 to 1. */
export class Lookers {
  n = 0;
  readonly x = new Float64Array(SLOTS);
  readonly y = new Float64Array(SLOTS);
  readonly k = new Float64Array(SLOTS);

  add(x: number, y: number, k: number): void {
    this.x[this.n] = x;
    this.y[this.n] = y;
    this.k[this.n++] = k;
  }

  /** How much the one who counts most within `radiusM` of (x, y) counts; 0: nobody is that near. */
  near(x: number, y: number, radiusM: number): number {
    let best = 0;
    for (let i = 0; i < this.n; i++) {
      const dx = x - (this.x[i] as number);
      const dy = y - (this.y[i] as number);
      if (dx * dx + dy * dy <= radiusM * radiusM) best = Math.max(best, this.k[i] as number);
    }
    return best;
  }
}

/**
 * Story 16.5 (AC 3, 7): who clears the fog and sees the eyes in the dark in each view of the TV. Those the view belongs to; and,
 * so nothing jumps when a view splits or joins, those of another view as long as both still look at (almost) the same place.
 * All of it, and someone who comes or goes, changes over `fogFadeS` at the fastest. Phaser-free, no allocation.
 */
export class ViewLookers {
  /** Per slot: how much they are here, where they were last, and what their view looked at. */
  private readonly k = new Float64Array(SLOTS);
  private readonly x = new Float64Array(SLOTS);
  private readonly y = new Float64Array(SLOTS);
  private readonly homeX = new Float64Array(SLOTS);
  private readonly homeY = new Float64Array(SLOTS);
  private readonly homeMask = new Int32Array(SLOTS);
  private readonly home: (LayoutView | null)[] = new Array<LayoutView | null>(SLOTS).fill(null);
  /** Per two slots: how much one counts in the other's picture. */
  private readonly share = new Float64Array(SLOTS * SLOTS);
  private fresh = true;

  constructor(private readonly tv: { readonly fogShareM: number; readonly fogFadeS: number }) {}

  /** Once per frame, after the views are laid out. */
  update(map: SplitMap, dtS: number): void {
    const step = this.fresh ? 1 : dtS / this.tv.fogFadeS;
    for (let s = 0; s < SLOTS; s++) {
      const here = map.here[s] === 1;
      this.k[s] = Math.max(0, Math.min(1, (this.k[s] as number) + (here ? step : -step)));
      if (!here) continue;
      this.fresh = false;
      this.x[s] = map.x[s] as number;
      this.y[s] = map.y[s] as number;
      for (let i = 0; i < map.layout.count; i++) {
        const v = map.layout.views[i] as LayoutView;
        if ((v.mask & (1 << s)) === 0) continue;
        this.homeX[s] = v.x;
        this.homeY[s] = v.y;
        this.homeMask[s] = v.mask;
        this.home[s] = v;
        break;
      }
    }
    for (let a = 0; a < SLOTS; a++) {
      for (let b = 0; b < SLOTS; b++) {
        const apart = Math.min(1, Math.hypot((this.homeX[a] as number) - (this.homeX[b] as number), (this.homeY[a] as number) - (this.homeY[b] as number)) / this.tv.fogShareM);
        const to = ((this.homeMask[a] as number) & (1 << b)) !== 0 ? 1 : 1 - apart * apart * (3 - 2 * apart);
        const was = this.share[a * SLOTS + b] as number;
        this.share[a * SLOTS + b] = was + Math.max(-step, Math.min(step, to - was));
      }
    }
  }

  /** Nobody is shown (the extraction): the next ones are there at once. */
  reset(): void {
    this.k.fill(0);
    this.share.fill(0);
    this.homeMask.fill(0);
    this.home.fill(null);
    this.fresh = true;
  }

  /** The lookers of view `i` (`WHOLE_SCREEN`: everyone) into `out`. */
  forView(map: SplitMap, i: number, out: Lookers): Lookers {
    out.n = 0;
    const v = i === WHOLE_SCREEN ? null : (map.layout.views[i] as LayoutView);
    let mask = v ? v.mask : 0;
    // a view that slides shut still belongs to those who left from it: their picture fades, it doesn't end
    if (v && mask === 0) for (let s = 0; s < SLOTS; s++) if ((this.k[s] as number) > 0 && map.here[s] !== 1 && this.home[s] === v) mask |= 1 << s;
    for (let s = 0; s < SLOTS; s++) {
      let k = this.k[s] as number;
      if (k <= 0) continue;
      if (v && (mask & (1 << s)) === 0) {
        let share = 0;
        for (let a = 0; a < SLOTS; a++) if ((mask & (1 << a)) !== 0) share = Math.max(share, this.share[a * SLOTS + s] as number);
        k *= share;
      }
      if (k > 0) out.add(this.x[s] as number, this.y[s] as number, k);
    }
    return out;
  }
}
