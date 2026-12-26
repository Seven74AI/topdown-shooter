import { MAX_PLAYERS, type Balance } from "@topdown/shared";
import type Phaser from "phaser";
import { SLOT_COLORS } from "../playerColors";
import { pulseAlpha, pulseScale } from "../pulse";
import { markShare, type EdgePlacer } from "./edgeMarks";
import type { LayoutView } from "./screenLayout";
import type { SplitMap } from "./splitMap";

const LINE_RGB = 0x050607;
/** A thin light core, so the line is seen in the dark too. */
const CORE_RGB = 0x9aa3ad;
const CORE_WIDTH = 0.28;
const CORE_ALPHA = 0.75;
const RIM_RGB = 0xffffff;
/** Under every HUD text and plate. */
const DEPTH = -1000;

/** Story 16.4 (AC 3, 6): the lines between the TV's views, and in each view an arrow to every survivor it doesn't show. One Graphics in the HUD scene. */
export class SplitOverlay {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly at = { x: 0, y: 0, angle: 0 };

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
        if (!map.arrow(i, map.x[slot] as number, map.y[slot] as number, this.tv.arrowInsetPct * pct, this.at)) continue;
        const share = markShare(map, i, map.x[slot] as number, map.y[slot] as number, this.tv.lineFullM); // Story 16.5: no pop at a split
        if (share <= 0.01) continue;
        const down = (map.downed & (1 << slot)) !== 0;
        const size = this.tv.arrowSizePct * pct * (down ? this.tv.arrowDownedScale : 1);
        placer.keep(this.at.x, this.at.y, size, size); // the marks stand beside it
        this.arrow(size * (down ? pulseScale(nowMs) : 1), SLOT_COLORS[slot] ?? RIM_RGB, share * (down ? pulseAlpha(nowMs) : 1));
      }
    }
  }

  /** The sides of view `i` that it shares with another view. */
  private lines(map: SplitMap, i: number): void {
    const v = map.layout.views[i] as LayoutView;
    const p = v.poly;
    const width = (this.tv.lineWidthPct * map.screenH) / 100;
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
      this.g.lineStyle(width, LINE_RGB, alpha).lineBetween(x0, y0, x1, y1);
      this.g.lineStyle(width * CORE_WIDTH, CORE_RGB, alpha * CORE_ALPHA).lineBetween(x0, y0, x1, y1);
    }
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
