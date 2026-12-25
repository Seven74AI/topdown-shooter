import { ZOMBIE_TYPES, type Balance, type ColdStats } from "@topdown/shared";

/** The cold air of whichever zombie type has it (the Firefighter), or undefined. */
export function coldStatsOf(balance: Readonly<Balance>): Readonly<ColdStats> | undefined {
  for (const t of ZOMBIE_TYPES) {
    const c = balance.zombies.types[t]?.cold;
    if (c) return c;
  }
  return undefined;
}

/** More than live at once. */
const CAP = 8;

/**
 * Story 15.5: the circles of cold air on my screen, where the Firefighters are drawn: a jet is cut at the first one on its way. The
 * rule is the simulation's (`inColdAir`); this is only its picture. Filled by `FirefighterView` each frame. No allocation.
 */
export class ColdAir {
  n = 0;
  readonly x = new Float32Array(CAP);
  readonly y = new Float32Array(CAP);
  readonly r = new Float32Array(CAP);
  /** A jet's fire died in circle `k` since it was put here. */
  readonly jet = new Uint8Array(CAP);

  /** The circle the last `reach` ended at (−1: none). */
  private hit = -1;

  clear(): void {
    this.n = 0;
  }
  add(x: number, y: number, r: number): void {
    if (this.n >= CAP) return;
    const k = this.n++;
    this.x[k] = x;
    this.y[k] = y;
    this.r[k] = r;
    this.jet[k] = 0;
  }

  /** How far (m) a jet's flame at (x, y), come straight from (ox, oy), is past the first cold air on its way; 0: none. That circle is marked. */
  jetDepth(ox: number, oy: number, x: number, y: number): number {
    const len = Math.hypot(x - ox, y - oy);
    const dx = len > 0 ? (x - ox) / len : 1;
    const dy = len > 0 ? (y - oy) / len : 0;
    const far = this.reach(ox, oy, dx, dy, len);
    if (this.hit < 0) return 0;
    this.jet[this.hit] = 1;
    return len - far;
  }
  /** (x, y) is in the cold air. */
  has(x: number, y: number): boolean {
    for (let k = 0; k < this.n; k++) if (Math.hypot(x - (this.x[k] as number), y - (this.y[k] as number)) < (this.r[k] as number)) return true;
    return false;
  }

  /** How far a ray from (ox, oy) along the unit (dx, dy) goes before the cold air, at most `len` (m); 0 from inside. */
  reach(ox: number, oy: number, dx: number, dy: number, len: number): number {
    let far = len;
    this.hit = -1;
    for (let k = 0; k < this.n; k++) {
      const cx = (this.x[k] as number) - ox;
      const cy = (this.y[k] as number) - oy;
      const r = this.r[k] as number;
      const along = cx * dx + cy * dy;
      const c = cx * cx + cy * cy - r * r;
      if (c <= 0) {
        this.hit = k;
        return 0;
      }
      const h = along * along - c;
      if (along <= 0 || h <= 0) continue;
      const at = along - Math.sqrt(h);
      if (at >= far) continue;
      far = at;
      this.hit = k;
    }
    return far;
  }
}
