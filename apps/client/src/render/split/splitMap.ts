import type { LayoutView, ScreenLayout } from "./screenLayout";

/** Moving a label off one side may push it over the next: a few rounds settle it. */
const KEEP_PASSES = 4;

/** Story 16.4: from the world to the TV's split screen (canvas px), for everything the HUD draws at a place in the world. Phaser-free, no allocation. */
export class SplitMap {
  /** More than one view is shown. Off: the HUD's own camera numbers count. */
  on = false;
  /** Canvas px per metre. */
  ppm = 1;
  screenW = 1;
  screenH = 1;
  /** Survivors who are down (bit = slot). */
  downed = 0;
  /** Whose ping shows (bit = slot): its mark points at them, so their own arrow goes (as on a phone). */
  pinged = 0;
  /** Drawn survivors by slot, and who is shown. */
  readonly x = new Float64Array(4);
  readonly y = new Float64Array(4);
  readonly here = new Uint8Array(4);

  constructor(readonly layout: ScreenLayout) {}

  /** The view whose picture is seen at this world point (their own view first, for a survivor's `slot`), or −1. */
  viewAt(x: number, y: number, slot = -1): number {
    let at = -1;
    for (let i = 0; i < this.layout.count; i++) {
      const v = this.layout.views[i] as LayoutView;
      if (!v.poly.holds(x - v.x, y - v.y)) continue;
      if (slot < 0 || (v.mask & (1 << slot)) !== 0) return i;
      if (at < 0) at = i;
    }
    return at;
  }

  /** Where world point (x, y) is seen on the screen; false: nowhere (`out` = its place in the nearest view's picture). */
  project(x: number, y: number, out: { x: number; y: number }, slot = -1): boolean {
    const at = this.viewAt(x, y, slot);
    const v = this.layout.views[at < 0 ? this.nearest(x, y) : at] as LayoutView;
    out.x = this.screenW / 2 + (x - v.x) * this.ppm;
    out.y = this.screenH / 2 + (y - v.y) * this.ppm;
    return at >= 0;
  }

  /**
   * Story 17.3: the world point under screen point (sx, sy), read through the view the survivor of `slot` at (x, y) is
   * drawn in (the keyboard seat's mouse aim). False: nobody is shown.
   */
  unproject(sx: number, sy: number, x: number, y: number, slot: number, out: { x: number; y: number }): boolean {
    if (this.layout.count === 0 || !(this.ppm > 0)) return false;
    const at = this.viewAt(x, y, slot);
    const v = this.layout.views[at < 0 ? this.nearest(x, y) : at] as LayoutView;
    out.x = v.x + (sx - this.screenW / 2) / this.ppm;
    out.y = v.y + (sy - this.screenH / 2) / this.ppm;
    return true;
  }

  /** How far to move a label, centred at (cx, cy) and `halfW` × `halfH` px, so all of it stands in the view of the survivor at (x, y) (world). */
  keepIn(x: number, y: number, slot: number, cx: number, cy: number, halfW: number, halfH: number, out: { x: number; y: number }): void {
    const at = this.viewAt(x, y, slot);
    const p = (this.layout.views[at < 0 ? this.nearest(x, y) : at] as LayoutView).poly;
    const px = (cx - this.screenW / 2) / this.ppm;
    const py = (cy - this.screenH / 2) / this.ppm;
    const hw = halfW / this.ppm;
    const hh = halfH / this.ppm;
    let mx = px;
    let my = py;
    for (let pass = 0; pass < KEEP_PASSES; pass++) {
      for (let k = 0; k < p.n; k++) {
        const j = k + 1 === p.n ? 0 : k + 1;
        const ex = (p.x[j] as number) - (p.x[k] as number);
        const ey = (p.y[j] as number) - (p.y[k] as number);
        const len = Math.hypot(ex, ey);
        if (len < 1e-6) continue;
        // the inside is towards (nx, ny)
        const nx = -ey / len;
        const ny = ex / len;
        const short = Math.abs(nx) * hw + Math.abs(ny) * hh - (nx * (mx - (p.x[k] as number)) + ny * (my - (p.y[k] as number)));
        if (short <= 0) continue;
        mx += nx * short;
        my += ny * short;
      }
    }
    out.x = (mx - px) * this.ppm;
    out.y = (my - py) * this.ppm;
  }

  /** How far the nearest survivor in `mask` (bit = slot) is from (x, y) (m); Infinity: nobody. */
  nearestOf(mask: number, x: number, y: number): number {
    let best = Infinity;
    for (let s = 0; s < this.here.length; s++) {
      if (this.here[s] === 1 && (mask & (1 << s)) !== 0) best = Math.min(best, Math.hypot((this.x[s] as number) - x, (this.y[s] as number) - y));
    }
    return best;
  }

  /** The view that looks at a place nearest to (x, y). */
  nearest(x: number, y: number): number {
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < this.layout.count; i++) {
      const v = this.layout.views[i] as LayoutView;
      const d = Math.hypot(v.x + v.poly.cx - x, v.y + v.poly.cy - y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  /** An arrow at the edge of view `i` towards world point (x, y), `insetPx` inside it; false: the point is seen there. */
  arrow(i: number, x: number, y: number, insetPx: number, out: { x: number; y: number; angle: number }): boolean {
    const v = this.layout.views[i] as LayoutView;
    const p = v.poly;
    const tx = x - v.x;
    const ty = y - v.y;
    if (p.n < 3 || p.holds(tx, ty)) return false;
    const far = Math.hypot(tx - p.cx, ty - p.cy);
    return this.edge(i, (tx - p.cx) / far, (ty - p.cy) / far, insetPx, 0, 0, out, far);
  }

  /** `halfW` × `halfH` px and `insetPx` more round it fit in the middle of view `i` (not in a sliver that slides open or shut). */
  fits(i: number, insetPx: number, halfW: number, halfH: number): boolean {
    const p = (this.layout.views[i] as LayoutView).poly;
    for (let k = 0; k < p.n; k++) {
      const j = k + 1 === p.n ? 0 : k + 1;
      const ex = (p.x[j] as number) - (p.x[k] as number);
      const ey = (p.y[j] as number) - (p.y[k] as number);
      const len = Math.hypot(ex, ey);
      if (len < 1e-6) continue;
      const deep = (ex * (p.cy - (p.y[k] as number)) - ey * (p.cx - (p.x[k] as number))) / len;
      if (deep * this.ppm < insetPx + (Math.abs(ey) * halfW + Math.abs(ex) * halfH) / len) return false;
    }
    return p.n >= 3;
  }

  /**
   * From the middle of view `i` along (dirX, dirY) (length 1), at most `farM` metres: the last place where `halfW` × `halfH` px and
   * `insetPx` more round it still fit in the view.
   */
  edge(i: number, dirX: number, dirY: number, insetPx: number, halfW: number, halfH: number, out: { x: number; y: number; angle: number }, farM = Infinity): boolean {
    const p = (this.layout.views[i] as LayoutView).poly;
    if (p.n < 3) return false;
    let t = farM;
    for (let k = 0; k < p.n; k++) {
      const j = k + 1 === p.n ? 0 : k + 1;
      const ex = (p.x[j] as number) - (p.x[k] as number);
      const ey = (p.y[j] as number) - (p.y[k] as number);
      const len = Math.hypot(ex, ey);
      if (len < 1e-6) continue;
      const deep = (ex * (p.cy - (p.y[k] as number)) - ey * (p.cx - (p.x[k] as number))) / len;
      const sinks = -(ex * dirY - ey * dirX) / len; // how much nearer to this side with each metre
      const room = (insetPx + (Math.abs(ey) * halfW + Math.abs(ex) * halfH) / len) / this.ppm;
      if (sinks > 0) t = Math.min(t, Math.max(0, deep - room) / sinks);
    }
    out.x = this.screenW / 2 + (p.cx + dirX * t) * this.ppm;
    out.y = this.screenH / 2 + (p.cy + dirY * t) * this.ppm;
    out.angle = Math.atan2(dirY, dirX);
    return true;
  }
}
