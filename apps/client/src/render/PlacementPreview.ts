import type * as Phaser from "phaser";
import { BUILD_GRID_M, buildingStats, buildingTypeIds, footprint, type Box, type BuildingRotation, type World } from "@topdown/shared";
import { barricadeTransform, type SpriteTransform } from "./barricadeLook";
import { FRAME_WOOD, buildingFrame, standingFrame, textureOfFrame, wallVariant } from "./city/buildingsAtlas";
import { HATCH_MAX_SEGMENTS, HATCH_SPACING_M, crossHalf, hatchSegments } from "./ghostHatch";
import { rangeRings } from "./rangeRings";

/** Story 5.9 (F4): the mine's trigger and blast rings in the placement preview. */
const RING_LINE_M = 0.05;
const RING_TRIGGER = 0xff5a46;
const RING_BLAST = 0xffb74d;
/** The placement preview's ghost of the turned art, under the coloured box. */
const GHOST_ALPHA = 0.7;
/** The preview is drawn over everything in the world. */
const PREVIEW_DEPTH = 13;
const VALID = 0x4caf50;
const BLOCKED = 0xe53935;
const PREVIEW_FILL_ALPHA = 0.45;
const PREVIEW_LINE_M = 0.08;
/** Story 5.17 (AC 6, ux-spec §7.1): a blocked ghost's 45° hatch (white 25 %, 0.25 m apart) and ✕ (0.4 m). */
const HATCH_ALPHA = 0.25;
const HATCH_LINE_M = 0.04;
const CROSS_M = 0.4;
const CROSS_LINE_M = 0.09;
/** Story 5.17 (AC 7): range rings other than the mine's two (turret, and 5.10/5.14 types) and their dimming while blocked. */
const RING_OTHER = 0xffffff;
const RING_OTHER_ALPHA = 0.6;
const RING_BLOCKED_DIM = 0.5;
/** Story 5.23 (AC 7, D10): the resting ghost after a blocked chain: white, faded, no hatch or ✕. */
const RESTING = 0xffffff;
const RESTING_ALPHA = 0.35;
/** A light 0.5 m lattice around the preview, so the snap is visible (± this many cells beyond its box). */
const GRID_CELLS = 4;
const GRID_ALPHA = 0.18;
const GRID_LINE_M = 0.03;
/** Story 16.7: whose it is, round the green or red box (the TV). */
const FRAME_LINE_M = 0.09;
const FRAME_PAD_M = 0.12;

/**
 * Story 3.4: a carried building, green or red, with its art, the 0.5 m lattice and its range rings (`BuildingView` draws
 * mine; Story 16.7: the TV draws every controller's, framed in its player's colour).
 */
export class PlacementPreview {
  private readonly ghost: Phaser.GameObjects.Image;
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly xf: SpriteTransform = { x: 0, y: 0, angle: 0, w: 0, h: 0 };
  private readonly ghostRot = { minX: 0, minY: 0, maxX: 0, maxY: 0, rot: 0 };
  private readonly box: Box = { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  private readonly hatch = new Float64Array(HATCH_MAX_SEGMENTS * 4);
  /** gx, gy, rot, validity and type folded into one number (no string per frame). */
  private shownKey = -1;
  /** Story 5.23 (AC 1): the centre and the ghost's display size as last drawn (the pick pop scales around it). */
  cx = 0;
  cy = 0;
  private ghostX = 0;
  private ghostY = 0;
  private ghostW = 0;
  private ghostH = 0;
  private shownScale = 1;

  /** `frameColor` < 0: no frame. */
  constructor(
    scene: Phaser.Scene,
    private readonly frameColor = -1,
  ) {
    this.ghost = scene.add.image(0, 0, textureOfFrame(FRAME_WOOD), FRAME_WOOD).setDepth(PREVIEW_DEPTH).setAlpha(GHOST_ALPHA).setVisible(false);
    this.g = scene.add.graphics().setDepth(PREVIEW_DEPTH).setVisible(false);
  }

  hide(): void {
    if (this.g.visible) this.g.setVisible(false);
    if (this.ghost.visible) this.ghost.setVisible(false);
    this.shownKey = -1;
  }

  /** Redrawn only when something changes. `rests` (Story 5.23, AC 7, D10): faded, not red, on the box just built. */
  draw(world: Readonly<World>, type: string, gx: number, gy: number, rot: BuildingRotation, valid: boolean, rests: boolean): void {
    const stats = buildingStats(world.balance, type);
    if (!stats) {
      this.hide();
      return;
    }
    const resting = !valid && rests;
    // Story 5.15 (review L4): an off-map ghost has negative indices; offset them so the key stays unique.
    const key = gx + 512 + (gy + 512) * 2048 + rot * 4194304 + (valid ? 16777216 : 0) + buildingTypeIds(world.balance).indexOf(type) * 33554432 + (resting ? 0.5 : 0);
    if (key === this.shownKey) return;
    this.shownKey = key;
    const b = footprint(stats, gx, gy, rot, this.box);
    const color = resting ? RESTING : valid ? VALID : BLOCKED;
    const art = buildingFrame(type);
    const st = standingFrame(type, rot, wallVariant(b.minX, b.minY));
    if (st) {
      // Photoreal group 3: the standing picture this spot and rotation will show
      if (this.ghost.texture.key !== st.texture || this.ghost.frame.name !== st.frame) this.ghost.setTexture(st.texture, st.frame);
      this.ghostW = st.wM;
      this.ghostH = st.hM;
      const sc = this.shownScale;
      this.ghost.setOrigin(st.originX, st.originY).setPosition((b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2).setRotation(0).setDisplaySize(st.wM * sc, st.hM * sc).setAlpha(resting ? RESTING_ALPHA : GHOST_ALPHA).setVisible(true);
    } else if (art) {
      // Story 4.11: the turned art under the coloured box, so the struts' side shows before confirming.
      const r = this.ghostRot;
      r.minX = b.minX;
      r.minY = b.minY;
      r.maxX = b.maxX;
      r.maxY = b.maxY;
      r.rot = rot;
      const t = barricadeTransform(r, this.xf);
      if (this.ghost.texture.key !== art.texture || this.ghost.frame.name !== art.frame) this.ghost.setTexture(art.texture, art.frame);
      this.ghostW = t.w;
      this.ghostH = t.h;
      const sc = this.shownScale;
      this.ghost.setOrigin(0.5, 0.5).setPosition(t.x, t.y).setRotation(t.angle).setDisplaySize(t.w * sc, t.h * sc).setAlpha(resting ? RESTING_ALPHA : GHOST_ALPHA).setVisible(true);
    } else if (this.ghost.visible) this.ghost.setVisible(false);
    const g = this.g;
    g.clear().setVisible(true);
    g.lineStyle(GRID_LINE_M, 0xffffff, GRID_ALPHA);
    const m = GRID_CELLS * BUILD_GRID_M;
    const x0 = b.minX - m;
    const x1 = b.maxX + m;
    const y0 = b.minY - m;
    const y1 = b.maxY + m;
    for (let y = y0; y <= y1 + 1e-6; y += BUILD_GRID_M) g.lineBetween(x0, y, x1, y);
    for (let x = x0; x <= x1 + 1e-6; x += BUILD_GRID_M) g.lineBetween(x, y0, x, y1);
    const fade = resting ? RESTING_ALPHA : 1;
    g.fillStyle(color, (art ? PREVIEW_FILL_ALPHA / 2 : PREVIEW_FILL_ALPHA) * fade).fillRect(b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY);
    g.lineStyle(PREVIEW_LINE_M, color, fade).strokeRect(b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY);
    if (this.frameColor >= 0) g.lineStyle(FRAME_LINE_M, this.frameColor, 1).strokeRect(b.minX - FRAME_PAD_M, b.minY - FRAME_PAD_M, b.maxX - b.minX + 2 * FRAME_PAD_M, b.maxY - b.minY + 2 * FRAME_PAD_M);
    const cx = (b.minX + b.maxX) / 2;
    const cy = (b.minY + b.maxY) / 2;
    this.cx = cx;
    this.cy = cy;
    this.g.setPosition(cx * (1 - this.shownScale), cy * (1 - this.shownScale)); // the pop keeps its centre
    this.ghostX = this.ghost.x;
    this.ghostY = this.ghost.y;
    if (!valid && !resting) {
      // Story 5.17 (AC 6): colour-blind safe — a 45° hatch and a ✕ on top of the red.
      const n = hatchSegments(b.minX, b.minY, b.maxX, b.maxY, HATCH_SPACING_M, this.hatch);
      const hs = this.hatch;
      g.lineStyle(HATCH_LINE_M, 0xffffff, HATCH_ALPHA);
      for (let i = 0; i < n; i++) g.lineBetween(hs[i * 4] as number, hs[i * 4 + 1] as number, hs[i * 4 + 2] as number, hs[i * 4 + 3] as number);
      const c = crossHalf(b.maxX - b.minX, b.maxY - b.minY, CROSS_M);
      g.lineStyle(CROSS_LINE_M, 0xffffff, 0.95);
      g.lineBetween(cx - c, cy - c, cx + c, cy + c);
      g.lineBetween(cx - c, cy + c, cx + c, cy - c);
    }
    // Story 5.9 (F4, 7.4): a mine previews its trigger and blast circles at exactly the sim's radii.
    // Story 5.17 (AC 7): every range ring the type's balance declares (turret 8 m; later the med
    // station, floodlight, bear trap), read generically; dimmed while blocked.
    const rings = rangeRings(stats);
    const dim = valid ? 1 : RING_BLOCKED_DIM;
    for (let i = 0; i < rings.length; i++) {
      const ring = rings[i] as (typeof rings)[number];
      const color = ring.key === "mine.triggerRadiusM" ? RING_TRIGGER : ring.key === "mine.blastRadiusM" ? RING_BLAST : RING_OTHER;
      const alpha = ring.key === "mine.triggerRadiusM" ? 0.9 : ring.key === "mine.blastRadiusM" ? 0.7 : RING_OTHER_ALPHA;
      g.lineStyle(RING_LINE_M, color, alpha * dim).strokeCircle(cx, cy, ring.radiusM);
    }
  }

  /** Story 5.23 (AC 1): scales it round its centre (no redraw). */
  pop(s: number): void {
    if (s === this.shownScale) return;
    this.shownScale = s;
    this.g.setScale(s).setPosition(this.cx * (1 - s), this.cy * (1 - s));
    if (this.ghost.visible) this.ghost.setDisplaySize(this.ghostW * s, this.ghostH * s);
  }

  /** Story 16.7: shows it (dx, dy) metres off its cell, on the way there (no redraw). */
  shift(dx: number, dy: number): void {
    this.g.setPosition(dx, dy);
    this.ghost.setPosition(this.ghostX + dx, this.ghostY + dy);
  }

  destroy(): void {
    this.ghost.destroy();
    this.g.destroy();
  }
}
