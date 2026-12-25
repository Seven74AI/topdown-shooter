import type { Balance } from "@topdown/shared";
import type Phaser from "phaser";
import { EVENT_ARROW_DISC_FRAC, EVENT_ARROW_TIP_FRAC, EVENT_ARROW_TIP_OFFSET } from "../eventArrow";
import { markShare, type EdgeMark, type EdgeMarks, type EdgePlacer, type MarkPicture } from "./edgeMarks";
import type { LayoutView } from "./screenLayout";
import type { SplitMap } from "./splitMap";

/** Over the lines between the views, under every HUD text and plate. */
const DEPTH = -999;
/** The time ring round a mark's disc (× the disc). */
const ARC_W = 0.1;

/** Story 16.5 (AC 6): draws the TV's marks at the edges of its views, in the HUD scene. Its pictures are made when first needed, then kept. */
export class EdgeMarkView {
  private readonly pool: Phaser.GameObjects.Image[] = [];
  private used = 0;
  private readonly arcs: Phaser.GameObjects.Graphics;
  private readonly at = { x: 0, y: 0, angle: 0 };
  /** Marks drawn this frame (checks). */
  drawn = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly tv: Balance["controls"]["tv"],
  ) {
    this.arcs = scene.add.graphics().setDepth(DEPTH);
  }

  draw(map: SplitMap, marks: EdgeMarks, placer: EdgePlacer): void {
    this.used = this.drawn = 0;
    this.arcs.clear();
    const size = (this.tv.markSizePct * map.screenH) / 100;
    const inset = (this.tv.markGapPct * map.screenH) / 100;
    for (let i = 0; i < map.layout.count; i++) {
      if ((map.layout.views[i] as LayoutView).mask === 0) continue; // it slides shut
      for (let k = 0; k < marks.n; k++) {
        const m = marks.list[k] as EdgeMark;
        const alpha = m.alpha * markShare(map, i, m.x, m.y, this.tv.lineFullM);
        if (alpha <= 0.01 || !placer.place(map, i, m.x, m.y, inset, size / 2, size / 2, this.at)) continue;
        this.mark(m, size, alpha);
      }
    }
    this.hideFrom(this.used);
  }

  hide(): void {
    if (this.drawn === 0) return;
    this.drawn = 0;
    this.arcs.clear();
    this.hideFrom(0);
  }

  private hideFrom(n: number): void {
    for (let i = n; i < this.pool.length; i++) (this.pool[i] as Phaser.GameObjects.Image).setVisible(false);
  }

  private mark(m: EdgeMark, size: number, alpha: number): void {
    const { x, y, angle } = this.at;
    const disc = size * EVENT_ARROW_DISC_FRAC;
    this.drawn++;
    this.picture(m.tip, x + Math.cos(angle) * disc * EVENT_ARROW_TIP_OFFSET, y + Math.sin(angle) * disc * EVENT_ARROW_TIP_OFFSET, disc * EVENT_ARROW_TIP_FRAC, alpha, angle);
    this.picture(m.disc, x, y, disc, alpha, 0);
    if (m.glyph.frame !== "") this.picture(m.glyph, x, y, disc, alpha, 0);
    if (m.arc < 0) return;
    const g = this.arcs.lineStyle(disc * ARC_W, m.arcRgb, 0.95 * alpha).beginPath();
    g.arc(x, y, (disc * (1 + ARC_W)) / 2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * m.arc, false).strokePath();
  }

  private picture(p: MarkPicture, x: number, y: number, size: number, alpha: number, angle: number): void {
    let img = this.pool[this.used];
    if (!img) this.pool.push((img = this.scene.add.image(0, 0, p.key, p.frame).setDepth(DEPTH)));
    this.used++;
    if (img.texture.key !== p.key) img.setTexture(p.key, p.frame);
    else if (img.frame.name !== p.frame) img.setFrame(p.frame);
    img.setPosition(x, y).setDisplaySize(size * p.scale, size * p.scale).setRotation(angle).setAlpha(alpha).setTint(p.tint).setVisible(true);
  }
}
