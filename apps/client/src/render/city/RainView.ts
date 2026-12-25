import type * as Phaser from "phaser";
import type { World } from "@topdown/shared";
import { rainAlphaFor, weatherDropCount } from "./rainLook";
import { rainK } from "../fx/fxQuality";
import { fxAtlasReady } from "../fx/fxAtlases";
import { AMBIENT, ambientImage, cropScale } from "../fx/ambientAtlas";
import { ATLAS_FX, FX_ASH, FX_RAIN, FX_SPLASH } from "./spriteAtlas";
import { hash } from "./spriteArt";

/**
 * The weather of the street (Story 6.1 D11 rain, 6.4 CO3 ash / CO4 flood, 10.1 Rain setting), moved out of `CityView`'s
 * rain block by Story 9.20 (CityView keeps one call).
 *
 * Story 9.20 (AC 4, 6, 7; RN-G "The wet street carries the rain", RD-A's ash): with the `ambient` atlas (decided ONCE,
 * at creation):
 * - a wet, glossy, darker street with the lamp's streak in it: RN-B's two wet patches (192 × 112) laid on a world grid
 *   while the stage rains (from the stage, not per drop), at the street's level (`WET_DEPTH`);
 * - drops shorter and thinner (0.3 m, alpha 0.3; today 0.45 m, 0.28), same slant and speeds;
 * - hits: a dark wet dot + 2–3 beads for 0.3 s of each 0.625 s cycle (today's 16 × level at 1.6 / s), no rings;
 * - CO3 ash: flakes that tumble (face, edge, face) and drift, each with a faint shadow (shadows off with `?fx=low`).
 * B1 (AC 7, Q7 A): every drop and hit is drawn at street level (`RAIN_DEPTH` 1.45: over the baked street, the scorch
 * 0.95 and blood 1, under the car fire's ring 1.5, the acid 1.55 and every body and hazard), both looks; the ash stays
 * where it was (B8, `ASH_DEPTH`).
 * Same counts (≤ 128 drops, ≤ 16 hits), the Rain setting (`rainK()`, live) and the blackout dimming kept;
 * `?fx=low` halves drops and hits (`weatherDropCount`). Without the atlas: today's drops, splash rings and flat ash.
 * Deterministic (`hash`), no allocation per frame.
 */
/** B1: the weather's depth, just above the static street (0), scorch (0.95) and blood (1); under the fire ring (1.5). */
export const RAIN_DEPTH = 1.45;
/** The wet patches lie on the street, under the scorch marks and the blood. */
export const WET_DEPTH = 0.05;
/**
 * B8: the CO3 ash keeps today's depth (11.8: over the darkness, under the vignette); only the rain moves (AC 7). At
 * street level the 3 px flakes vanish under stage 5's dark, and ash is no hazard look-alike.
 */
export const ASH_DEPTH = 11.8;

const RAIN_POOL = 128;
const RAIN_PER_M2 = 0.4;
const RAIN_ALPHA = 0.28;
const RAIN_LEN_M = 0.45;
const RAIN_W_M = 0.035;
/** Fall speed range (m/s) and the slant (x per y). */
const RAIN_SPEED_MPS = 12;
const RAIN_SPEED_VAR_MPS = 6;
const RAIN_SLANT = 0.22;
const RAIN_MARGIN_M = 1.5;
const SPLASH_POOL = 16;
const SPLASH_RATE = 1.6;
const SPLASH_W_M = 0.45;
const SPLASH_ALPHA = 0.5;
/** Story 6.4 CO3 ash: flake size (m), fall speed × the rain's, drift (m/s), alpha. */
const ASH_W_M = 0.07;
const ASH_H_M = 0.045;
const ASH_SPEED_K = 0.08;
const ASH_DRIFT_MPS = 0.6;
const ASH_ALPHA = 0.55;
/** RN-G: the drop (its 4 × 28 picture at 0.032 × 0.3 m), its alpha; the hit (32 × 22 at 0.32 m), its window per cycle. */
const DROP_W_M = 0.032;
const DROP_LEN_M = 0.3;
const DROP_ALPHA = 0.3;
const HIT_W_M = 0.32;
const HIT_H_M = 0.22;
const HIT_ON = 0.48;
const HIT_FRAME1 = 0.19;
/**
 * RN-G: the wet patches' world grid (m), sizes (m) and alphas (RN-B's 3.2 / 2.6 m, 0.9 / 0.85). Review M1: the pool fits
 * the widest view: ≤ 12 patches touch a 24 × 13.5 m view, ≤ 24 the evac's 0.6× camera (40 × 22.5 m); pan sweep test.
 */
const WET_CELL_X = 9;
const WET_CELL_Y = 7;
const WET_POOL = 24;
/** Review M1: a patch takes a sprite when its picture touches the view grown by this margin (m). */
const WET_MARGIN_M = 0.5;
/** The farthest a cell's patch reaches past its cell (its seeded centre sits 0.2–0.8 into the cell, ≤ 1.6 m half-width). */
const WET_REACH_X = 1.6 + 0.2 * WET_CELL_X + WET_MARGIN_M;
const WET_REACH_Y = 1.6 * (112 / 192) + 0.2 * WET_CELL_Y + WET_MARGIN_M;

/** A wet patch: its centre, full picture size (m) and variant. */
export interface WetPatch {
  x: number;
  y: number;
  w: number;
  h: number;
  v: number;
}
/** The patch of grid cell (c, r) (pure, seeded: the same street every frame and every run). Writes `out`. */
export function wetPatchAt(c: number, r: number, out: WetPatch): WetPatch {
  const h1 = hash(c * 73.1 + r * 19.7 + 0.31);
  const h2 = hash(c * 11.3 + r * 57.9 + 0.77);
  out.v = h1 < 0.5 ? 0 : 1;
  out.w = out.v === 0 ? 3.2 : 2.6;
  out.h = out.w * (112 / 192);
  out.x = (c + 0.2 + 0.6 * h2) * WET_CELL_X;
  out.y = (r + 0.2 + 0.6 * h1) * WET_CELL_Y;
  return out;
}
/** Grid sizes and the pool (tests). */
export const WET_GRID = Object.freeze({ cellX: WET_CELL_X, cellY: WET_CELL_Y, pool: WET_POOL, margin: WET_MARGIN_M });
/** RD-A ash: the flake (0.08 m, squashed by its tumble), its shadow (0.07 m, 0.25, down-right). */
const ASH2_M = 0.08;
const ASH2_H_M = 0.06;
const ASH2_ALPHA = 0.75;
const ASH_SHADOW_M = 0.07;
const ASH_SHADOW_A = 0.25;

const F_DROP = "fx_ambient_rain_drop";
const F_HIT = ["fx_ambient_rain_hit_0", "fx_ambient_rain_hit_1"] as const;
const F_WET = ["fx_ambient_wet_patch_0", "fx_ambient_wet_patch_1"] as const;
const F_ASH_FACE = "fx_ambient_ash_face";
const F_ASH_EDGE = "fx_ambient_ash_edge";
const F_ASH_SHADOW = "fx_ambient_ash_shadow";

type K = { x: number; y: number };
/** A rectangle (m). */
interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}
/** Nothing past the view by more than this is drawn (m): longer than a drop. */
const CLIP_M = 1;
const outside = (c: Rect | null, x: number, y: number): boolean => c !== null && (x < c.x - CLIP_M || y < c.y - CLIP_M || x > c.x + c.width + CLIP_M || y > c.y + c.height + CLIP_M);

export class RainView {
  /** Story 9.20: the RN-G / RD-A look this run. */
  readonly photo: boolean;
  private readonly rain: Phaser.GameObjects.Image[] = [];
  private readonly splash: Phaser.GameObjects.Image[] = [];
  private readonly ashImgs: Phaser.GameObjects.Image[] = [];
  private readonly ashShadows: Phaser.GameObjects.Image[] = [];
  private readonly wet: Phaser.GameObjects.Image[] = [];
  private readonly dropSpeed: Float32Array;
  private readonly dropPhaseY: Float32Array;
  private readonly dropPhaseX: Float32Array;
  /** Today's look: the rain pool currently draws ash (CO3). */
  private ashing = false;
  private readonly hitK: K[] = [];
  private readonly wetK: K[] = [];
  private readonly faceK: K = { x: 1, y: 1 };
  private readonly edgeK: K = { x: 1, y: 1 };
  private readonly ashShadowK: K = { x: 1, y: 1 };
  private readonly patch: WetPatch = { x: 0, y: 0, w: 0, h: 0, v: 0 };
  /** Shown this frame (tests / browser checks). */
  dropsShown = 0;
  hitsShown = 0;
  wetShown = 0;

  constructor(
    scene: Phaser.Scene,
    private readonly lowFx: boolean,
    /** The most drops and the most hits: more on a TV (`controls.json › tv`), whose view is wider (Story 16.5). */
    private readonly maxDrops = RAIN_POOL,
    private readonly maxHits = SPLASH_POOL,
  ) {
    this.dropSpeed = new Float32Array(maxDrops);
    this.dropPhaseY = new Float32Array(maxDrops);
    this.dropPhaseX = new Float32Array(maxDrops);
    for (let i = 0; i < maxDrops; i++) {
      this.dropSpeed[i] = RAIN_SPEED_MPS + hash(i + 0.5) * RAIN_SPEED_VAR_MPS;
      this.dropPhaseY[i] = hash(i * 3.1 + 0.7);
      this.dropPhaseX[i] = hash(i * 7.7 + 0.3);
    }
    this.photo = fxAtlasReady(scene, AMBIENT);
    if (this.photo) {
      const dk = cropScale(F_DROP, { x: 1, y: 1 });
      for (let i = 0; i < this.maxDrops; i++) this.rain.push(ambientImage(scene, F_DROP, RAIN_DEPTH).setDisplaySize(DROP_W_M * dk.x, DROP_LEN_M * dk.y).setRotation(-Math.atan(RAIN_SLANT)));
      for (const f of F_HIT) this.hitK.push(cropScale(f, { x: 1, y: 1 }));
      for (let i = 0; i < this.maxHits; i++) this.splash.push(ambientImage(scene, F_HIT[0], RAIN_DEPTH));
      for (const f of F_WET) this.wetK.push(cropScale(f, { x: 1, y: 1 }));
      for (let i = 0; i < WET_POOL; i++) this.wet.push(ambientImage(scene, F_WET[i % 2] as string, WET_DEPTH));
      cropScale(F_ASH_FACE, this.faceK);
      cropScale(F_ASH_EDGE, this.edgeK);
      cropScale(F_ASH_SHADOW, this.ashShadowK);
      for (let i = 0; i < this.maxDrops; i++) {
        if (!lowFx) this.ashShadows.push(ambientImage(scene, F_ASH_SHADOW, ASH_DEPTH - 0.001).setDisplaySize(ASH_SHADOW_M * this.ashShadowK.x, ASH_SHADOW_M * (16 / 20) * this.ashShadowK.y).setRotation(i));
        this.ashImgs.push(ambientImage(scene, F_ASH_FACE, ASH_DEPTH));
      }
      return;
    }
    for (let i = 0; i < this.maxDrops; i++) this.rain.push(scene.add.image(0, 0, ATLAS_FX, FX_RAIN).setDisplaySize(RAIN_W_M, RAIN_LEN_M).setRotation(-Math.atan(RAIN_SLANT)).setDepth(RAIN_DEPTH).setVisible(false));
    for (let i = 0; i < this.maxHits; i++) this.splash.push(scene.add.image(0, 0, ATLAS_FX, FX_SPLASH).setDepth(RAIN_DEPTH).setVisible(false));
  }

  /**
   * One frame. `level`: the stage's rain level (× the CO4 flood), 0 under ash; `ash`: CO3 ash falls; `ashCap`: the most
   * flakes (`decay.json › collapse.maxAshFlakes`); `t` the view's clock (s); the camera's view in metres. Story 16.5: only what
   * falls inside `clip` is drawn (one view of a TV shows its part of the rain over the whole screen).
   */
  update(world: Readonly<World>, ash: boolean, level: number, ashCap: number, t: number, viewX: number, viewY: number, viewW: number, viewH: number, clip: Rect | null = null): void {
    const rk = rainK(); // Story 10.1 (B3): rain, splashes and ash flakes × 1 / 0.5 / 0
    const spanY = viewH + 2 * RAIN_MARGIN_M;
    const spanX = viewW + 2 * RAIN_MARGIN_M;
    const cap = Math.min(this.maxDrops, (ashCap * this.maxDrops) / RAIN_POOL);
    const n = weatherDropCount(ash, level, rk, viewW, viewH, RAIN_PER_M2, this.maxDrops, cap, this.lowFx); // positional: no allocation per frame
    if (!this.photo && ash !== this.ashing) this.setAsh(ash);
    const dim = rainAlphaFor(world as World, 1); // Story 6.3 (D7): × 0.35 in a blackout
    const rainA = ash ? ASH_ALPHA : (this.photo ? DROP_ALPHA : RAIN_ALPHA) * dim;
    const speedK = ash ? ASH_SPEED_K : 1;
    const drops = this.photo && ash ? 0 : n;
    let shown = 0;
    for (let i = 0; i < this.maxDrops; i++) {
      const img = this.rain[i] as Phaser.GameObjects.Image;
      if (i >= drops) {
        if (img.visible) img.setVisible(false);
        continue;
      }
      const yOff = ((this.dropPhaseY[i] as number) * spanY + t * (this.dropSpeed[i] as number) * speedK) % spanY;
      const drift = ash ? Math.sin(t * 0.8 + i) * 0.4 + t * ASH_DRIFT_MPS : yOff * RAIN_SLANT;
      const xOff = ((((this.dropPhaseX[i] as number) * spanX + drift) % spanX) + spanX) % spanX;
      const x = viewX - RAIN_MARGIN_M + xOff;
      const y = viewY - RAIN_MARGIN_M + yOff;
      if (outside(clip, x, y)) {
        if (img.visible) img.setVisible(false);
        continue;
      }
      img.setPosition(x, y).setAlpha(rainA);
      if (!img.visible) img.setVisible(true);
      shown++;
    }
    this.dropsShown = shown;
    if (this.photo) this.updateAsh(ash ? n : 0, t, spanX, spanY, viewX, viewY, clip);
    const splashes = ash ? 0 : Math.round(this.maxHits * Math.min(1, level * rk) * (this.lowFx ? 0.5 : 1));
    let hits = 0;
    for (let i = 0; i < this.maxHits; i++) {
      const img = this.splash[i] as Phaser.GameObjects.Image;
      if (i >= splashes) {
        if (img.visible) img.setVisible(false);
        continue;
      }
      const phase = t * SPLASH_RATE + i * 0.37;
      const ph = phase - Math.floor(phase);
      const cyc = Math.floor(phase);
      const x = viewX + hash(i * 13 + cyc) * viewW;
      const y = viewY + hash(i * 29 + cyc) * viewH;
      if (outside(clip, x, y)) {
        if (img.visible) img.setVisible(false);
        continue;
      }
      if (!this.photo) {
        const w = Math.max(0.01, ph * SPLASH_W_M);
        img.setPosition(x, y).setDisplaySize(w, w / 2).setAlpha((1 - ph) * SPLASH_ALPHA);
        if (!img.visible) img.setVisible(true);
        hits++;
        continue;
      }
      // RN-G: a dark wet dot + beads thrown up (frame 0), the beads falling back (frame 1); off the rest of the cycle
      if (ph > HIT_ON) {
        if (img.visible) img.setVisible(false);
        continue;
      }
      const fr = ph < HIT_FRAME1 ? 0 : 1;
      const k = this.hitK[fr] as K;
      img
        .setFrame(F_HIT[fr] as string)
        .setPosition(x, y)
        .setDisplaySize(HIT_W_M * k.x, HIT_H_M * k.y)
        .setAlpha(dim * (fr ? 0.7 * (1 - (ph - HIT_FRAME1) / (HIT_ON - HIT_FRAME1)) : 0.8));
      if (!img.visible) img.setVisible(true);
      hits++;
    }
    this.hitsShown = hits;
    if (!this.photo) return;
    const wet = !ash && level > 0 && rk > 0;
    if (clip) this.updateWet(wet, clip.x, clip.y, clip.width, clip.height);
    else this.updateWet(wet, viewX, viewY, viewW, viewH);
  }

  /** RD-A: `n` tumbling flakes on the rain pool's paths (same phases, speeds and drift as today), each with its shadow. */
  private updateAsh(n: number, t: number, spanX: number, spanY: number, viewX: number, viewY: number, clip: Rect | null): void {
    for (let i = 0; i < this.maxDrops; i++) {
      const img = this.ashImgs[i] as Phaser.GameObjects.Image;
      const sh = this.ashShadows[i];
      if (i >= n) {
        if (img.visible) img.setVisible(false);
        if (sh?.visible) sh.setVisible(false);
        continue;
      }
      const yOff = ((this.dropPhaseY[i] as number) * spanY + t * (this.dropSpeed[i] as number) * ASH_SPEED_K) % spanY;
      const drift = Math.sin(t * 0.8 + i) * 0.4 + t * ASH_DRIFT_MPS;
      const xOff = ((((this.dropPhaseX[i] as number) * spanX + drift) % spanX) + spanX) % spanX;
      const x = viewX - RAIN_MARGIN_M + xOff;
      const y = viewY - RAIN_MARGIN_M + yOff;
      if (outside(clip, x, y)) {
        if (img.visible) img.setVisible(false);
        if (sh?.visible) sh.setVisible(false);
        continue;
      }
      // the tumble: face-on, edge-on, face-on (squashed by its turn)
      const tumble = Math.cos(t * (1.5 + (this.dropPhaseX[i] as number)) + i);
      const edge = Math.abs(tumble) < 0.35;
      const k = edge ? this.edgeK : this.faceK;
      img
        .setFrame(edge ? F_ASH_EDGE : F_ASH_FACE)
        .setPosition(x, y)
        .setRotation(i + t * 0.4)
        .setDisplaySize(ASH2_M * k.x, ASH2_H_M * Math.max(0.35, Math.abs(tumble)) * k.y)
        .setAlpha(ASH2_ALPHA);
      if (!img.visible) img.setVisible(true);
      if (sh) {
        sh.setPosition(x + 0.05, y + 0.08).setAlpha(ASH_SHADOW_A);
        if (!sh.visible) sh.setVisible(true);
      }
    }
  }

  /**
   * RN-G: the wet street, RN-B's patches on a world grid (one per 9 × 7 m cell, seeded place, size and variant). Review
   * M1: only the patches that touch the view (+ `WET_MARGIN_M`) take a sprite, so a patch on screen is never dropped
   * for want of one while panning (the pool fits the widest view: `ambientViews.test.ts` pan sweep).
   */
  private updateWet(on: boolean, viewX: number, viewY: number, viewW: number, viewH: number): void {
    let used = 0;
    if (on) {
      const p = this.patch;
      const c0 = Math.floor((viewX - WET_REACH_X) / WET_CELL_X);
      const c1 = Math.floor((viewX + viewW + WET_REACH_X) / WET_CELL_X);
      const r0 = Math.floor((viewY - WET_REACH_Y) / WET_CELL_Y);
      const r1 = Math.floor((viewY + viewH + WET_REACH_Y) / WET_CELL_Y);
      for (let r = r0; r <= r1 && used < WET_POOL; r++)
        for (let c = c0; c <= c1 && used < WET_POOL; c++) {
          wetPatchAt(c, r, p);
          if (p.x + p.w / 2 < viewX - WET_MARGIN_M || p.x - p.w / 2 > viewX + viewW + WET_MARGIN_M || p.y + p.h / 2 < viewY - WET_MARGIN_M || p.y - p.h / 2 > viewY + viewH + WET_MARGIN_M) continue;
          const k = this.wetK[p.v] as K;
          const img = this.wet[used++] as Phaser.GameObjects.Image;
          img
            .setFrame(F_WET[p.v] as string)
            .setPosition(p.x, p.y)
            .setDisplaySize(p.w * k.x, p.h * k.y)
            .setAlpha(p.v === 0 ? 0.9 : 0.85);
          if (!img.visible) img.setVisible(true);
        }
    }
    for (let i = used; i < WET_POOL; i++) {
      const img = this.wet[i] as Phaser.GameObjects.Image;
      if (img.visible) img.setVisible(false);
    }
    this.wetShown = used;
  }

  /** Today's look (Story 6.4): switch the rain pool between rain drops and CO3 ash flakes. */
  private setAsh(ash: boolean): void {
    this.ashing = ash;
    for (const img of this.rain) {
      if (ash) img.setFrame(FX_ASH).setDisplaySize(ASH_W_M, ASH_H_M).setRotation(0).setTint(0xb8b2a8).setDepth(ASH_DEPTH);
      else img.setFrame(FX_RAIN).setDisplaySize(RAIN_W_M, RAIN_LEN_M).setRotation(-Math.atan(RAIN_SLANT)).clearTint().setDepth(RAIN_DEPTH);
    }
  }

  destroy(): void {
    for (const img of [...this.rain, ...this.splash, ...this.ashImgs, ...this.ashShadows, ...this.wet]) img.destroy();
  }
}
