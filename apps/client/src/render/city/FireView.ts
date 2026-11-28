import * as Phaser from "phaser";
import type { FireRecord } from "@topdown/shared";
import { ATLAS_FIREFX, FIRE_FLAME_FRAMES, FIRE_SMOKE_FRAMES, FX_FIRE_EMBER, FX_FIRE_LIGHT, ensureFireFxAtlas } from "./fireFxAtlas";
import { CarFire, EDGE_SLOTS_MAX, fireInView, type ZoneLike, FIRE_EMBERS_MAX, FIRE_FLAMES_MAX, FIRE_SMOKE_MAX, edgeFlameDraw, emberDraw, fireFlicker, flameDraw, freeFlameFitR, markHiddenEdges, smokeDraw, type ParticleDraw } from "./fireParticles";
import { fireRingRadiusM } from "./fireRing";
import { flameCoreFracOf, flameReachUpOf } from "./fireSprites";
import { guardTextures } from "./canvasTexture";

/**
 * Depths (4.11 review L3 kept): the ground light with the other animated lights; the smoke above the
 * car but BELOW zombies (4.5–5.5) and survivors (10), so it never hides an approaching zombie; the
 * flames over the smoke (still under the zombies: they avoid fire); sparks above the characters,
 * below the rain.
 */
const LIGHT_DEPTH = 4.32;
const SMOKE_DEPTH = 4.36;
const FLAME_DEPTH = 4.38;
const EMBER_DEPTH = 11.6;
/** Lab panel D's ground light: 2R wide (it ends at the zone edge), additive, flickering. */
const LIGHT_ALPHA = 0.13;
/** Particles fainter than this are hidden instead of drawn (fill rate; review L3: smoke 0.04). */
const MIN_ALPHA = 0.01;
const MIN_SMOKE_ALPHA = 0.04;


interface Slot {
  name: string | null;
  /** Story 5.12: a molotov pool slot's zone id (-1: none / a car fire slot). */
  poolId: number;
  readonly fire: CarFire;
  readonly flames: Phaser.GameObjects.Image[];
  /** Review M1: the fixed edge-ring flames. */
  readonly edge: Phaser.GameObjects.Image[];
  readonly edgeFrame: Int8Array;
  readonly smoke: Phaser.GameObjects.Image[];
  readonly embers: Phaser.GameObjects.Image[];
  readonly light: Phaser.GameObjects.Image;
  readonly flameFrame: Int8Array;
  readonly smokeFrame: Int8Array;
  x: number;
  y: number;
  r: number;
  /** Drawn last frame (false while culled). */
  shown: boolean;
  /** Story 5.12: the ground light's envelope (a molotov fades out) and the zone count its hidden edges were laid for. */
  lightK: number;
  zonesKey: number;
}

/** Story 5.12: the `name` of a slot that shows a molotov pool (its id is `poolId`). */
const POOL_NAME = "molotov";

/**
 * Story 4.12: the burning cars' fire drawn by code (designer pick: fire-lab panel D): per fire a
 * pooled particle fire (`CarFire`: ≤ 130 flames, 44 smoke puffs, 24 sparks; half with `?fx=low`),
 * one pooled image per particle slot, plus a soft flickering ground light. Only image properties
 * change per frame (no allocation). The thin ring line and the scorch stay in `CityView` / the bake.
 */
export class FireView {
  private readonly slots: Slot[] = [];
  private readonly d: ParticleDraw = { x: 0, y: 0, w: 0, h: 0, rot: 0, alpha: 0, tint: 0, frame: 0 };

  private readonly img: (frame: string, depth: number, add: boolean) => Phaser.GameObjects.Image;
  /** Story 5.12: the pool fires' budget (`setPoolBudget`). */
  private poolShare = 1;
  private poolSmokeShare = 1;
  private poolEdgeM = 0.26;
  /** Story 5.12: pool fires draw their ground light (off when many burn: the light is the biggest fill). */
  private poolLights = true;

  /** Story 5.12: the particle share and ring spacing of this view's molotov pool fires (`consumables.json › fx`). */
  setPoolBudget(share: number, smokeShare: number, edgeSpacingM: number, lights = true): void {
    this.poolLights = lights;
    this.poolShare = share;
    this.poolSmokeShare = smokeShare;
    this.poolEdgeM = edgeSpacingM;
  }

  constructor(scene: Phaser.Scene, maxFires: number, low: boolean) {
    guardTextures("ensureFireFxAtlas", () => ensureFireFxAtlas(scene));
    const img = (frame: string, depth: number, add: boolean): Phaser.GameObjects.Image => {
      const i = scene.add.image(0, 0, ATLAS_FIREFX, frame).setDepth(depth).setVisible(false);
      if (add) i.setBlendMode(Phaser.BlendModes.ADD);
      return i;
    };
    this.img = img;
    for (let s = 0; s < maxFires; s++) {
      const slot: Slot = {
        name: null,
        poolId: -1,
        fire: new CarFire(0x4f12 + s * 7919, low),
        flames: [],
        edge: [],
        edgeFrame: new Int8Array(EDGE_SLOTS_MAX).fill(-1),
        smoke: [],
        embers: [],
        light: img(FX_FIRE_LIGHT, LIGHT_DEPTH, true),
        flameFrame: new Int8Array(FIRE_FLAMES_MAX).fill(-1),
        smokeFrame: new Int8Array(FIRE_SMOKE_MAX).fill(-1),
        x: 0,
        y: 0,
        r: 0,
        shown: false,
        lightK: 1,
        zonesKey: -1,
      };
      for (let i = 0; i < FIRE_FLAMES_MAX; i++) slot.flames.push(img(FIRE_FLAME_FRAMES[0] as string, FLAME_DEPTH, true));
      for (let i = 0; i < FIRE_SMOKE_MAX; i++) slot.smoke.push(img(FIRE_SMOKE_FRAMES[0] as string, SMOKE_DEPTH, false));
      for (let i = 0; i < FIRE_EMBERS_MAX; i++) slot.embers.push(img(FX_FIRE_EMBER, EMBER_DEPTH, true));
      this.slots.push(slot);
    }
  }

  /**
   * On a bake: the burning fires (at most the pool's slots) and each car's facing (radians). A fire
   * that keeps burning keeps its particles; a new one starts empty; a fire gone out is hidden.
   */
  setFires(fires: readonly FireRecord[], carAngle: (f: FireRecord) => number): void {
    for (let s = 0; s < this.slots.length; s++) {
      const slot = this.slots[s] as Slot;
      const f = fires[s];
      if (!f) {
        if (slot.name !== null) {
          slot.name = null;
          slot.fire.clear();
          this.hide(slot);
        }
        continue;
      }
      if (slot.name !== f.name) {
        slot.name = f.name;
        slot.fire.clear();
        this.hide(slot);
      }
      slot.fire.setCar(carAngle(f));
      // re-review M: edge slots inside another burning zone are hidden (the union's edge burns)
      markHiddenEdges(slot.fire, fires, s);
      // edge images grow with the zone's slots, at a bake only (never per frame)
      while (slot.edge.length < slot.fire.edgeN) slot.edge.push(this.img(FIRE_FLAME_FRAMES[0] as string, FLAME_DEPTH, true));
      slot.x = f.x;
      slot.y = f.y;
      slot.r = fireRingRadiusM(f);
      slot.light.setPosition(f.x, f.y).setDisplaySize(2 * slot.r, 2 * slot.r);
    }
  }

  /** Live particles over every fire (browser checks read it). */
  particleCount(): number {
    let n = 0;
    for (const s of this.slots) if (s.name !== null) n += s.fire.count();
    return n;
  }

  /** Slots (the cap). */
  get capacity(): number {
    return this.slots.length;
  }

  /**
   * Story 5.12: slot `s` shows molotov zone `id` (-1: none) at (x, y) radius `r` with its spread look
   * (`CarFire.setPool`), age and envelope; `zones` = every live zone (edges inside another one are
   * hidden: the union's edge burns; re-laid when `zonesVersion` changes). Call every frame (no allocation); a new id starts empty.
   */
  setPoolSlot(s: number, id: number, x: number, y: number, r: number, spread: number, dir: number, ageS: number, env: number, zones: readonly ZoneLike[], self: number, zonesVersion: number): void {
    const slot = this.slots[s];
    if (!slot) return;
    if (id < 0) {
      if (slot.name !== null) {
        slot.name = null;
        slot.poolId = -1;
        slot.fire.clear();
        this.hide(slot);
      }
      return;
    }
    if (slot.poolId !== id) {
      slot.poolId = id;
      slot.name = POOL_NAME;
      slot.fire.clear();
      this.hide(slot);
    }
    slot.fire.setPool(spread, dir, ageS, env);
    slot.fire.setPoolBudget(this.poolShare, this.poolSmokeShare, this.poolEdgeM);
    slot.lightK = this.poolLights ? env : 0;
    if (slot.x !== x || slot.y !== y || slot.r !== r || slot.zonesKey !== zonesVersion) {
      slot.zonesKey = zonesVersion;
      markHiddenEdges(slot.fire, zones, self);
      while (slot.edge.length < slot.fire.edgeN) slot.edge.push(this.img(FIRE_FLAME_FRAMES[0] as string, FLAME_DEPTH, true));
      slot.x = x;
      slot.y = y;
      slot.r = r;
      slot.light.setPosition(x, y).setDisplaySize(2 * r, 2 * r);
    }
  }

  /**
   * Browser checks: how far the brightest reach of the drawn flames (their alpha > 50 % core at the
   * images' displayed size) passes the zone edge, at most (≤ 0 = the edge rule holds on screen).
   */
  brightEdgeExcess(): number {
    let worst = -Infinity;
    for (const s of this.slots) {
      if (s.name === null) continue;
      for (let i = 0; i < s.flames.length; i++) {
        const img = s.flames[i] as Phaser.GameObjects.Image;
        if (!img.visible) continue;
        const e = Math.hypot(img.x - s.x, img.y - s.y) + (flameCoreFracOf(s.flameFrame[i] as number) * Math.max(img.displayWidth, img.displayHeight)) / 2 - s.r;
        if (e > worst) worst = e;
      }
      for (let i = 0; i < s.edge.length; i++) {
        const img = s.edge[i] as Phaser.GameObjects.Image;
        if (!img.visible) continue;
        const e = Math.hypot(img.x - s.x, img.y - s.y) + (flameReachUpOf(s.edgeFrame[i] as number) * img.displayHeight) / 2 - s.r;
        if (e > worst) worst = e;
      }
    }
    return worst;
  }

  /**
   * One frame: `dtS` = 0 while paused (everything holds still), `tS` the view's clock, the camera
   * view (m). A fire out of view holds still and draws nothing.
   */
  update(dtS: number, tS: number, vx: number, vy: number, vw: number, vh: number): void {
    const d = this.d;
    for (let s = 0; s < this.slots.length; s++) {
      const slot = this.slots[s] as Slot;
      if (slot.name === null) continue;
      if (!fireInView(slot.x, slot.y, slot.r, vx, vy, vw, vh)) {
        if (slot.shown) this.hide(slot);
        continue;
      }
      if (!slot.shown) {
        slot.shown = true;
        slot.light.setVisible(slot.lightK > 0);
      }
      const fire = slot.fire;
      fire.update(dtS, tS, slot.r);
      if (slot.lightK > 0) slot.light.setVisible(true).setAlpha(LIGHT_ALPHA * slot.lightK * fireFlicker(tS, 0.7 + s));
      else if (slot.light.visible) slot.light.setVisible(false);
      const fp = fire.flames;
      for (let i = 0; i < fp.cap; i++) {
        const img = slot.flames[i] as Phaser.GameObjects.Image;
        if (!flameDraw(fp, i, freeFlameFitR(slot.r), d) || d.alpha < MIN_ALPHA) {
          if (img.visible) img.setVisible(false);
          continue;
        }
        if (slot.flameFrame[i] !== d.frame) {
          slot.flameFrame[i] = d.frame;
          img.setFrame(FIRE_FLAME_FRAMES[d.frame] as string);
        }
        img.setPosition(slot.x + d.x, slot.y + d.y).setDisplaySize(d.w, d.h).setRotation(d.rot).setAlpha(d.alpha).setTint(d.tint);
        if (!img.visible) img.setVisible(true);
      }
      for (let i = 0; i < slot.edge.length; i++) {
        const img = slot.edge[i] as Phaser.GameObjects.Image;
        if (!edgeFlameDraw(fire, i, tS, slot.r, d)) {
          if (img.visible) img.setVisible(false);
          continue;
        }
        if (slot.edgeFrame[i] !== d.frame) {
          slot.edgeFrame[i] = d.frame;
          img.setFrame(FIRE_FLAME_FRAMES[d.frame] as string);
        }
        img.setPosition(slot.x + d.x, slot.y + d.y).setDisplaySize(d.w, d.h).setRotation(d.rot).setAlpha(d.alpha).setTint(d.tint);
        if (!img.visible) img.setVisible(true);
      }
      const sp = fire.smoke;
      for (let i = 0; i < sp.cap; i++) {
        const img = slot.smoke[i] as Phaser.GameObjects.Image;
        if (!smokeDraw(sp, i, "black", 0, 0, d) || d.alpha < MIN_SMOKE_ALPHA) {
          if (img.visible) img.setVisible(false);
          continue;
        }
        if (slot.smokeFrame[i] !== d.frame) {
          slot.smokeFrame[i] = d.frame;
          img.setFrame(FIRE_SMOKE_FRAMES[d.frame] as string);
        }
        img.setPosition(slot.x + d.x, slot.y + d.y).setDisplaySize(d.w, d.h).setRotation(d.rot).setAlpha(d.alpha).setTint(d.tint);
        if (!img.visible) img.setVisible(true);
      }
      const ep = fire.embers;
      for (let i = 0; i < ep.cap; i++) {
        const img = slot.embers[i] as Phaser.GameObjects.Image;
        if (!emberDraw(ep, i, slot.r, d) || d.alpha < MIN_ALPHA) {
          if (img.visible) img.setVisible(false);
          continue;
        }
        img.setPosition(slot.x + d.x, slot.y + d.y).setDisplaySize(d.w, d.h).setRotation(d.rot).setAlpha(d.alpha);
        if (!img.visible) img.setVisible(true);
      }
    }
  }

  private hide(slot: Slot): void {
    slot.shown = false;
    slot.light.setVisible(false);
    for (const img of slot.flames) img.setVisible(false);
    for (const img of slot.edge) img.setVisible(false);
    for (const img of slot.smoke) img.setVisible(false);
    for (const img of slot.embers) img.setVisible(false);
  }

  destroy(): void {
    for (const s of this.slots) {
      s.light.destroy();
      for (const img of s.flames) img.destroy();
      for (const img of s.edge) img.destroy();
      for (const img of s.smoke) img.destroy();
      for (const img of s.embers) img.destroy();
    }
    this.slots.length = 0;
  }
}
