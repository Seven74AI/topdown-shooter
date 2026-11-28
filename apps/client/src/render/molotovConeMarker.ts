import { clipConeOutline, coneClipCm, coneDirX, coneDirY, coneHeading, coneOutline, shotBlockT, type MolotovConeShape, type World } from "@topdown/shared";

/** Outline points of the full-size teardrop (the marker's resolution). */
export const CONE_MARKER_POINTS = 64;

/**
 * Story 9.18 (AC 13, proposal Q4 A): the Molotov aim marker's teardrop — the zone's FULL size, pointing from the
 * throw's start to its landing point, cut where the sim would cut it. The direction and the clip are the sim's own
 * (`igniteMolotov`): the u8-quantised heading of landing − start, and the first shot blocker ahead within the reach
 * (`shotBlockT` on the client's World mirror) floored to whole centimetres. Pure, allocation-free after construction.
 */
export class ConeMarker {
  private shape: MolotovConeShape | null = null;
  private readonly unit = new Float64Array(CONE_MARKER_POINTS * 2);
  private readonly cut = new Float64Array((CONE_MARKER_POINTS + 2) * 2);
  /** The last outline in world metres (x0, y0, x1, y1, …) and its point count. */
  readonly points = new Float64Array((CONE_MARKER_POINTS + 2) * 2);
  n = 0;
  /** The last direction and clip (tests). */
  dirX = 1;
  dirY = 0;
  clipM = 0;

  /** Sets `points` / `n` for a throw from (sx, sy) landing at (lx, ly); returns the point count. */
  update(world: Readonly<World>, cone: MolotovConeShape, sx: number, sy: number, lx: number, ly: number): number {
    if (cone !== this.shape) {
      this.shape = cone;
      coneOutline(cone, CONE_MARKER_POINTS, this.unit);
    }
    const h = coneHeading(lx - sx, ly - sy);
    const ux = coneDirX(h);
    const uy = coneDirY(h);
    const reach = cone.reachEndM;
    const t = shotBlockT(world, lx, ly, lx + ux * reach, ly + uy * reach);
    const clip = coneClipCm(t < 0 ? reach : t * reach) / 100;
    this.dirX = ux;
    this.dirY = uy;
    this.clipM = clip;
    const m = clipConeOutline(this.unit, CONE_MARKER_POINTS, 1, clip, this.cut);
    for (let i = 0; i < m; i++) {
      const u = this.cut[2 * i] as number;
      const v = this.cut[2 * i + 1] as number;
      this.points[2 * i] = lx + u * ux - v * uy;
      this.points[2 * i + 1] = ly + u * uy + v * ux;
    }
    this.n = m;
    return m;
  }
}
