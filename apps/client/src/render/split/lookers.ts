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
 * Someone who comes or goes counts more or less over `fogFadeS`. Phaser-free, no allocation.
 */
export class ViewLookers {
  /** Per slot: how much they are here, where they were last, and what their view looked at. */
  private readonly k = new Float64Array(SLOTS);
  private readonly x = new Float64Array(SLOTS);
  private readonly y = new Float64Array(SLOTS);
  private readonly homeX = new Float64Array(SLOTS);
  private readonly homeY = new Float64Array(SLOTS);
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
        break;
      }
    }
  }

  /** Nobody is shown (the extraction): the next ones are there at once. */
  reset(): void {
    this.k.fill(0);
    this.fresh = true;
  }

  /** The lookers of view `i` (`WHOLE_SCREEN`: everyone) into `out`. */
  forView(map: SplitMap, i: number, out: Lookers): Lookers {
    out.n = 0;
    const v = i === WHOLE_SCREEN ? null : (map.layout.views[i] as LayoutView);
    for (let s = 0; s < SLOTS; s++) {
      let k = this.k[s] as number;
      if (k <= 0) continue;
      if (v && (v.mask & (1 << s)) === 0) {
        const apart = Math.min(1, Math.hypot(v.x - (this.homeX[s] as number), v.y - (this.homeY[s] as number)) / this.tv.fogShareM);
        k *= 1 - apart * apart * (3 - 2 * apart);
      }
      if (k > 0) out.add(this.x[s] as number, this.y[s] as number, k);
    }
    return out;
  }
}
