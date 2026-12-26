import { MAX_PLAYERS, type Balance } from "@topdown/shared";
import type Phaser from "phaser";
import { SLOT_COLORS } from "../playerColors";
import { pulseAlpha, pulseScale } from "../pulse";
import { markShare, type EdgePlacer } from "./edgeMarks";
import type { LayoutView } from "./screenLayout";
import type { SplitMap } from "./splitMap";

const LINE_RGB = 0x050607;
/** A side whose view shows nobody any more (it slides shut). */
const NOBODY_RGB = 0x9aa3ad;
/**
 * Story 16.6 (designer pick LN B of `docs/art/tv-display`): beside the dark line, inside each view, its players' colour: a wide faint
 * glow, a narrower one and a solid edge. From, to (1/1080 of the screen's height from the line's middle) and strength.
 */
const GLOW = [0, 23, 0.14, 0, 14, 0.22, 2, 8, 1] as const;
/** Several players in a view: their colours take turns, each this long (1/1080 of the screen's height). */
const TURN_LEN = 170;
const RIM_RGB = 0xffffff;
/** Under every HUD text and plate. */
const DEPTH = -1000;

/** Story 16.4 (AC 3, 6): the lines between the TV's views, and in each view an arrow to every survivor it doesn't show. One Graphics in the HUD scene. */
export class SplitOverlay {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly at = { x: 0, y: 0, angle: 0 };
  /** The colours of the view that is drawn. */
  private readonly who = [0, 0, 0, 0];
  private readonly cut = { a: 0, b: 0 };

  constructor(
    scene: Phaser.Scene,
    private readonly tv: Balance["controls"]["tv"],
  ) {
    this.g = scene.add.graphics().setDepth(DEPTH).setVisible(false);
  }

  draw(map: SplitMap | null, nowMs: number, placer: EdgePlacer): void {
    const g = this.g;
    const on = map?.on === true;
    if (g.visible !== on) g.setVisible(on).clear();
    if (!on) return;
    g.clear();
    const n = map.layout.count;
    for (let i = 0; i < n; i++) this.lines(map, i);
    const pct = map.screenH / 100;
    for (let i = 0; i < n; i++) {
      const v = map.layout.views[i] as LayoutView;
      if (v.mask === 0) continue; // it slides shut
      for (let slot = 0; slot < MAX_PLAYERS; slot++) {
        if (map.here[slot] !== 1 || ((v.mask | map.pinged) & (1 << slot)) !== 0) continue;
        const share = markShare(map, i, map.x[slot] as number, map.y[slot] as number, this.tv.lineFullM); // Story 16.5: no pop at a split
        if (share <= 0.01) continue;
        const down = (map.downed & (1 << slot)) !== 0;
        const size = this.tv.arrowSizePct * pct * (down ? this.tv.arrowDownedScale : 1);
        // beside the plates and the other arrows, whole inside the view; the marks stand beside it
        if (!placer.place(map, i, map.x[slot] as number, map.y[slot] as number, Math.max(0, this.tv.arrowInsetPct * pct - size), size, size, this.at)) continue;
        this.arrow(size * (down ? pulseScale(nowMs) : 1), SLOT_COLORS[slot] ?? RIM_RGB, share * (down ? pulseAlpha(nowMs) : 1));
      }
    }
  }

  /** The sides of view `i` that it shares with another view. */
  private lines(map: SplitMap, i: number): void {
    const v = map.layout.views[i] as LayoutView;
    const p = v.poly;
    const width = (this.tv.lineWidthPct * map.screenH) / 100;
    const u = map.screenH / 1080;
    let n = 0;
    for (let slot = 0; slot < MAX_PLAYERS; slot++) if ((v.mask & (1 << slot)) !== 0) this.who[n++] = SLOT_COLORS[slot] ?? RIM_RGB;
    if (n === 0) this.who[n++] = NOBODY_RGB;
    for (let k = 0; k < p.n; k++) {
      const j = k + 1 === p.n ? 0 : k + 1;
      const xk = p.x[k] as number;
      const yk = p.y[k] as number;
      const ex = (p.x[j] as number) - xk;
      const ey = (p.y[j] as number) - yk;
      const len = Math.hypot(ex, ey);
      if (len < 1e-3) continue;
      // who is on the other side of its middle?
      const mx = xk + ex / 2 + (ey / len) * 0.02;
      const my = yk + ey / 2 - (ex / len) * 0.02;
      let other: LayoutView | null = null;
      for (let o = 0; o < map.layout.count && !other; o++) {
        const w = map.layout.views[o] as LayoutView;
        if (o !== i && w.poly.holds(mx, my)) other = w;
      }
      if (!other) continue; // the screen's own side
      const alpha = Math.min(1, Math.hypot(other.x - v.x, other.y - v.y) / this.tv.lineFullM);
      if (alpha <= 0.01) continue;
      const x0 = map.screenW / 2 + xk * map.ppm;
      const y0 = map.screenH / 2 + yk * map.ppm;
      const x1 = x0 + ex * map.ppm;
      const y1 = y0 + ey * map.ppm;
      for (let q = 0; q < GLOW.length; q += 3) this.strip(map, p, k, len, (GLOW[q]! * u) / map.ppm, (GLOW[q + 1]! * u) / map.ppm, n, (TURN_LEN * u) / map.ppm, alpha * GLOW[q + 2]!);
      this.g.lineStyle(width, LINE_RGB, alpha).lineBetween(x0, y0, x1, y1);
    }
  }

  /**
   * One strip along side `k` of the view, `d0` to `d1` metres inside it, cut at the view's other sides: it never colours a
   * neighbour. The colours take turns from the side's middle outwards, so they stay where they are while the line grows or turns.
   */
  private strip(map: SplitMap, p: LayoutView["poly"], k: number, len: number, d0: number, d1: number, n: number, turn: number, alpha: number): void {
    const j = k + 1 === p.n ? 0 : k + 1;
    const ux = ((p.x[j] as number) - (p.x[k] as number)) / len;
    const uy = ((p.y[j] as number) - (p.y[k] as number)) / len;
    if (!this.inside(p, k, len, ux, uy, d0)) return;
    const a0 = this.cut.a;
    const b0 = this.cut.b;
    if (!this.inside(p, k, len, ux, uy, d1)) return;
    const a1 = this.cut.a;
    const b1 = this.cut.b;
    const step = n === 1 ? len : Math.min(turn, len / n);
    // two colours meet in the middle (an even number of them), or one is centred on it
    const first = len / 2 - (n % 2 === 0 ? 0 : step / 2);
    const from = n === 1 ? 0 : Math.floor((Math.min(a0, a1) - first) / step);
    const to = n === 1 ? 0 : Math.ceil((Math.max(b0, b1) - first) / step) - 1;
    for (let q = from; q <= to; q++) {
      const s0 = n === 1 ? -Infinity : first + q * step;
      const s1 = n === 1 ? Infinity : s0 + step;
      const o0 = Math.min(b0, Math.max(a0, s0));
      const o1 = Math.max(a0, Math.min(b0, s1));
      const i0 = Math.min(b1, Math.max(a1, s0));
      const i1 = Math.max(a1, Math.min(b1, s1));
      if (o1 - o0 < 1e-4 && i1 - i0 < 1e-4) continue;
      this.g.fillStyle(this.who[((q % n) + n) % n] as number, alpha);
      const w = map.screenW / 2 + (p.x[k] as number) * map.ppm;
      const h = map.screenH / 2 + (p.y[k] as number) * map.ppm;
      const x0 = w + (ux * o0 - uy * d0) * map.ppm;
      const y0 = h + (uy * o0 + ux * d0) * map.ppm;
      const x1 = w + (ux * i1 - uy * d1) * map.ppm;
      const y1 = h + (uy * i1 + ux * d1) * map.ppm;
      this.g.fillTriangle(x0, y0, w + (ux * o1 - uy * d0) * map.ppm, h + (uy * o1 + ux * d0) * map.ppm, x1, y1);
      this.g.fillTriangle(x0, y0, x1, y1, w + (ux * i0 - uy * d1) * map.ppm, h + (uy * i0 + ux * d1) * map.ppm);
    }
  }

  /** The part of the line `d` metres inside side `k` that lies in the view → `cut` (metres along the side); false: none. */
  private inside(p: LayoutView["poly"], k: number, len: number, ux: number, uy: number, d: number): boolean {
    let a = -Infinity;
    let b = Infinity;
    const ox = (p.x[k] as number) - uy * d;
    const oy = (p.y[k] as number) + ux * d;
    for (let e = 0; e < p.n; e++) {
      if (e === k) continue;
      const f = e + 1 === p.n ? 0 : e + 1;
      const ex = (p.x[f] as number) - (p.x[e] as number);
      const ey = (p.y[f] as number) - (p.y[e] as number);
      const c = ex * (oy - (p.y[e] as number)) - ey * (ox - (p.x[e] as number)); // ≥ 0: inside this side
      const g = ex * uy - ey * ux;
      if (Math.abs(g) < 1e-9) {
        if (c < -1e-6) return false;
      } else if (g > 0) a = Math.max(a, -c / g);
      else b = Math.min(b, -c / g);
    }
    this.cut.a = Math.max(a, -len);
    this.cut.b = Math.min(b, 2 * len);
    return this.cut.b > this.cut.a;
  }

  private arrow(a: number, rgb: number, alpha: number): void {
    const { x, y } = this.at;
    const c = Math.cos(this.at.angle) * a;
    const s = Math.sin(this.at.angle) * a;
    const x1 = x - 0.6 * c - 0.7 * s;
    const y1 = y - 0.6 * s + 0.7 * c;
    const x2 = x - 0.6 * c + 0.7 * s;
    const y2 = y - 0.6 * s - 0.7 * c;
    this.g.fillStyle(rgb, alpha).fillTriangle(x + c, y + s, x1, y1, x2, y2);
    this.g.lineStyle(Math.max(1, a * 0.12), RIM_RGB, alpha).strokeTriangle(x + c, y + s, x1, y1, x2, y2);
  }
}
