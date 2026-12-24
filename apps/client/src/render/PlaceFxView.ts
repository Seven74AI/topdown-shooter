import * as Phaser from "phaser";
import { buildingById, buildingStats, footprint, turretStats, type Box, type World } from "@topdown/shared";
import { DustPool, TabPool, ThudPool, DOT_RADIUS_M } from "./placeFxPools";
import { DOT_INSET_M, DOT_OUTLINE_M, DUST_COLOR, DUST_LIFE_S, DUST_PER_PUFF, TAB_ARM_M, TAB_THICK_M, dotCornerX, dotCornerY, ownerColor } from "./placeFeel";
import { fxAtlasReady } from "./fx/fxAtlases";
import { fxLow, halfCap } from "./fx/fxQuality";
import { AMBIENT, ambientImage, cropScale } from "./fx/ambientAtlas";
import { SLOT_COLORS } from "./playerColors";

/** Above the buildings (3) and their cracks (3.05), below zombies (5) and players (10). */
export const DOTS_DEPTH = 4.9; // Story 14.6: over a turret and its camera or dish (4 to 4.8), under the zombies (5)
const TABS_DEPTH = 3.25;
/** Dust is over the buildings it rises from, still below bodies. */
const DUST_DEPTH = 3.3;
const DOT_OUTLINE = 0x111111;
const TAB_OUTLINE = 0x111111;
const TAB_OUTLINE_M = 0.02;
/** Story 9.20 (PD-G): the contact shadow lies on the street under the piece (buildings 3). */
const THUD_DEPTH = 2.98;
const PD_DUST = ["fx_ambient_fall_dust_0", "fx_ambient_fall_dust_1", "fx_ambient_fall_dust_2"] as const;
const PD_CHIP = "fx_ambient_place_chip";
const PD_SHADOW = "fx_ambient_place_shadow";
/** PD-G: peak alpha, chip size (m), the shadow's margin round the piece (m) and its offset down-right (m). */
const PD_ALPHA = 0.6;
const PD_CHIP_M = 0.07;
const PD_SHADOW_PAD_M = 0.4;
const PD_SHADOW_DX = 0.03;
const PD_SHADOW_DY = 0.04;

/**
 * Story 5.23 (BX-9; AC 2, 4, 5): the placement feel in the world — dust puffs, the 3 s owner corner
 * tabs (and the art drops `BuildingView` reads through `dropOf`), and the build phase's owner dots.
 * One Graphics each: dust and tabs are redrawn only while something lives; the dots only when the
 * building list, the phase or the player count changes. Pools sized from `controls.json › fx`
 * (brief line 12); no allocation per frame; no texture (brief 20).
 *
 * Story 9.20 (AC 5, PD-G "Thud: your building is down, exactly on this footprint, and solid"): with the `ambient` atlas
 * (decided ONCE, at creation) the dust is sprites: 3 puffs per long side and 1 per short side leaving from under each
 * edge along its normal, flat and wide along the edge and growing as they thin (peak alpha 0.6, the street's
 * grey-brown); a contact shadow under the piece relaxing in 0.25 s; 2 chips skipping out from the long sides' middles.
 * 11 sprites per placement (5 with `?fx=low`: 4 puffs + the shadow, no chips). `?fx=low` halves the cap. Without the
 * atlas: today's Graphics dust (the per-run fallback).
 */
export class PlaceFxView {
  private readonly dust: DustPool;
  readonly tabs: TabPool;
  private readonly dustG: Phaser.GameObjects.Graphics;
  private readonly tabG: Phaser.GameObjects.Graphics;
  private readonly dotG: Phaser.GameObjects.Graphics;
  private dustDrawn = false;
  private tabsDrawn = false;
  private dotsKey = Number.NaN;
  private readonly box: Box = { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  private tabsVersion = -1;
  private tabWorld: Readonly<World> | null = null;
  private readonly hasBuilding = (id: number): boolean => this.tabWorld !== null && buildingById(this.tabWorld, id) !== undefined;
  /** Story 9.20: the PD-G look this run. */
  readonly photo: boolean;
  private readonly thud: ThudPool | null = null;
  private readonly dustImgs: Phaser.GameObjects.Image[] = [];
  private readonly dustK: { x: number; y: number }[] = [];
  private readonly shadowImgs: Phaser.GameObjects.Image[] = [];
  private readonly chipImgs: Phaser.GameObjects.Image[] = [];
  private readonly shadowK = { x: 1, y: 1 };
  private readonly chipAt = { x: 0, y: 0, alpha: 0 };

  constructor(
    scene: Phaser.Scene,
    maxDust: number,
    maxTabs: number,
    /** The owner's 2.9 slot (−1 = left the run: a grey mark). */
    private readonly slotOf: (ownerId: string) => number,
  ) {
    this.photo = fxAtlasReady(scene, AMBIENT);
    const low = fxLow();
    this.dust = new DustPool(halfCap(maxDust), this.photo, low);
    if (this.photo) {
      for (let i = 0; i < this.dust.cap; i++) {
        const f = PD_DUST[i % 3] as string;
        this.dustImgs.push(ambientImage(scene, f, DUST_DEPTH).setTint(DUST_COLOR));
        this.dustK.push(cropScale(f, { x: 1, y: 1 }));
      }
      const thud = new ThudPool(Math.max(1, Math.floor(this.dust.cap / DUST_PER_PUFF)));
      this.thud = thud;
      cropScale(PD_SHADOW, this.shadowK);
      const ck = cropScale(PD_CHIP, { x: 1, y: 1 });
      for (let i = 0; i < thud.cap; i++) {
        this.shadowImgs.push(ambientImage(scene, PD_SHADOW, THUD_DEPTH));
        if (!low) for (let k = 0; k < 2; k++) this.chipImgs.push(ambientImage(scene, PD_CHIP, DUST_DEPTH).setDisplaySize(PD_CHIP_M * ck.x, PD_CHIP_M * ck.y));
      }
    }
    this.tabs = new TabPool(maxTabs);
    this.dotG = scene.add.graphics().setDepth(DOTS_DEPTH).setVisible(false);
    this.tabG = scene.add.graphics().setDepth(TABS_DEPTH);
    this.dustG = scene.add.graphics().setDepth(DUST_DEPTH);
  }

  /**
   * A `building.placed` (mine or a teammate's): its tab (for what is left of 3 s, `ageMs` old) and,
   * when `fresh` (AC 6), its dust and drop. Returns false for an unknown type.
   */
  placed(world: Readonly<World>, id: number, type: string, ownerId: string, gx: number, gy: number, rot: number, nowMs: number, ageMs: number, fresh: boolean): boolean {
    const stats = buildingStats(world.balance, type);
    if (!stats) return false;
    const b = footprint(stats, gx, gy, (rot & 3) as 0 | 1 | 2 | 3, this.box);
    if (fresh) {
      this.dust.puff(b.minX, b.minY, b.maxX, b.maxY, id);
      this.thud?.add(b.minX, b.minY, b.maxX, b.maxY);
    }
    if (world.run.phase !== "wave") this.tabs.add(id, b.minX, b.minY, ownerColor(this.slotOf(ownerId), SLOT_COLORS), nowMs, ageMs, fresh);
    return true;
  }

  /** The art's drop offset (m) for building `id` now (`BuildingView`). */
  dropOf(id: number, nowMs: number): number {
    return this.tabs.dropOf(id, nowMs);
  }

  dropping(nowMs: number): boolean {
    return this.tabs.dropping(nowMs);
  }

  /** Once per frame: `dtS` (0 while solo is paused), the scene clock, the World as drawn. */
  update(world: Readonly<World>, dtS: number, nowMs: number): void {
    const wave = world.run.phase === "wave";
    if (wave) this.tabs.clear(); // AC 4: hidden during waves (a tab running at the wave start is cleared)
    else if (world.buildings.version !== this.tabsVersion) {
      // review L3: a sold / taken-back / destroyed building drops its tab (checked when the list changes)
      this.tabsVersion = world.buildings.version;
      this.tabWorld = world;
      this.tabs.dropMissing(this.hasBuilding);
    }
    this.drawDust(dtS);
    this.drawTabs(nowMs);
    this.drawDots(world, !wave && world.run.phase === "build");
  }

  private drawDust(dtS: number): void {
    if (this.thud) {
      this.drawPhotoDust(this.thud, dtS);
      return;
    }
    const d = this.dust;
    const live = d.step(dtS);
    if (live === 0) {
      if (this.dustDrawn) {
        this.dustG.clear();
        this.dustDrawn = false;
      }
      return;
    }
    const g = this.dustG.clear();
    for (let i = 0; i < d.cap; i++) {
      const a = d.alpha(i);
      if (a <= 0) continue;
      g.fillStyle(DUST_COLOR, a).fillCircle(d.x[i] as number, d.y[i] as number, d.size(i));
    }
    this.dustDrawn = true;
  }

  /** Story 9.20 (PD-G): the edge puffs, the contact shadow and the chips as pooled sprites (no allocation). */
  private drawPhotoDust(thud: ThudPool, dtS: number): void {
    const d = this.dust;
    d.step(dtS);
    for (let i = 0; i < d.cap; i++) {
      const img = this.dustImgs[i] as Phaser.GameObjects.Image;
      const age = d.age[i] as number;
      if (age >= DUST_LIFE_S) {
        if (img.visible) img.setVisible(false);
        continue;
      }
      const u = age / DUST_LIFE_S;
      const big = d.big[i] as number;
      const nx = d.nx[i] as number;
      const ny = d.ny[i] as number;
      // flat and wide along its edge, growing as it thins; lit dust is stretched, never turned
      const along = (0.45 + 0.5 * u) * big;
      const across = (0.18 + 0.3 * u) * big;
      const w = nx !== 0 ? across : along;
      const h = nx !== 0 ? along : across;
      const k = this.dustK[i] as { x: number; y: number };
      img
        .setPosition((d.x[i] as number) + nx * across * 0.3, (d.y[i] as number) + ny * across * 0.3)
        .setDisplaySize(w * k.x, h * k.y)
        .setAlpha(PD_ALPHA * (1 - u) * Math.min(1, u * 10 + 0.4))
        .setVisible(true);
    }
    thud.step(dtS);
    const c = this.chipAt;
    for (let i = 0; i < thud.cap; i++) {
      const sh = this.shadowImgs[i] as Phaser.GameObjects.Image;
      const a = thud.shadowAlpha(i);
      if (a <= 0) {
        if (sh.visible) sh.setVisible(false);
      } else
        sh.setPosition((thud.cx[i] as number) + PD_SHADOW_DX, (thud.cy[i] as number) + PD_SHADOW_DY)
          .setDisplaySize(((thud.w[i] as number) + PD_SHADOW_PAD_M) * this.shadowK.x, ((thud.h[i] as number) + PD_SHADOW_PAD_M) * this.shadowK.y)
          .setAlpha(a)
          .setVisible(true);
      for (let k = 0; k < 2; k++) {
        const img = this.chipImgs[i * 2 + k];
        if (!img) continue;
        if (!thud.chip(i, k, c) || c.alpha <= 0) {
          if (img.visible) img.setVisible(false);
          continue;
        }
        img.setPosition(c.x, c.y).setAlpha(c.alpha).setVisible(true);
      }
    }
  }

  /** Story 9.20 (tests / browser checks): sprites showing now (dust + shadows + chips). */
  photoSpritesShown(): number {
    let n = 0;
    for (const img of this.dustImgs) if (img.visible) n++;
    for (const img of this.shadowImgs) if (img.visible) n++;
    for (const img of this.chipImgs) if (img.visible) n++;
    return n;
  }

  private drawTabs(nowMs: number): void {
    const t = this.tabs;
    const n = t.prune(nowMs);
    if (n === 0) {
      if (this.tabsDrawn) {
        this.tabG.clear();
        this.tabsDrawn = false;
      }
      return;
    }
    const g = this.tabG.clear();
    for (let i = 0; i < t.cap; i++) {
      const a = t.alphaOf(i, nowMs);
      if (a <= 0) continue;
      const x = t.minX[i] as number;
      const y = t.minY[i] as number;
      // the L on the min corner: one arm along x, one down y, on the footprint's edge
      g.fillStyle(TAB_OUTLINE, a * 0.8);
      g.fillRect(x - TAB_OUTLINE_M, y - TAB_OUTLINE_M, TAB_ARM_M + 2 * TAB_OUTLINE_M, TAB_THICK_M + 2 * TAB_OUTLINE_M);
      g.fillRect(x - TAB_OUTLINE_M, y - TAB_OUTLINE_M, TAB_THICK_M + 2 * TAB_OUTLINE_M, TAB_ARM_M + 2 * TAB_OUTLINE_M);
      g.fillStyle(t.color[i] as number, a);
      g.fillRect(x, y, TAB_ARM_M, TAB_THICK_M);
      g.fillRect(x, y, TAB_THICK_M, TAB_ARM_M);
    }
    this.tabsDrawn = true;
  }

  /** AC 4: every building's owner dot in a build phase; redrawn only when the list, the phase or the players change. */
  private drawDots(world: Readonly<World>, show: boolean): void {
    const key = show ? world.buildings.version * 8 + world.players.size : -1;
    if (key === this.dotsKey) return;
    this.dotsKey = key;
    const g = this.dotG.clear();
    if (!show) {
      g.setVisible(false);
      return;
    }
    g.setVisible(true);
    const list = world.buildings.list;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (!b) continue;
      const slot = world.players.has(b.ownerId) ? this.slotOf(b.ownerId) : -1;
      const inset = Math.min(DOT_INSET_M, (b.maxX - b.minX) / 2, (b.maxY - b.minY) / 2);
      const turret = turretStats(world.balance, b.type) !== undefined;
      const cx = turret && dotCornerX(b.aimX, b.aimY) > 0 ? b.maxX - inset : b.minX + inset;
      const cy = turret && dotCornerY(b.aimX, b.aimY) > 0 ? b.maxY - inset : b.minY + inset;
      g.fillStyle(DOT_OUTLINE, 0.9).fillCircle(cx, cy, DOT_RADIUS_M + DOT_OUTLINE_M);
      g.fillStyle(ownerColor(slot, SLOT_COLORS), 1).fillCircle(cx, cy, DOT_RADIUS_M);
    }
  }

  /** A new run / scene restart. */
  reset(): void {
    this.dust.clear();
    this.thud?.clear();
    this.tabs.clear();
    this.dotsKey = Number.NaN;
  }

  destroy(): void {
    this.dustG.destroy();
    for (const img of [...this.dustImgs, ...this.shadowImgs, ...this.chipImgs]) img.destroy();
    this.tabG.destroy();
    this.dotG.destroy();
  }
}
