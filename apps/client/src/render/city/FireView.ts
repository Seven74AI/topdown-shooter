import * as Phaser from "phaser";
import type { FireRecord } from "@topdown/shared";
import { ATLAS_FIREFX, FIRE_FLAME_FRAMES, FIRE_SMOKE_FRAMES, FX_FIRE_EMBER, FX_FIRE_LIGHT, ensureFireFxAtlas } from "./fireFxAtlas";
import { CarFire, EDGE_SLOTS_MAX, fireInView, FIRE_EMBERS_MAX, FIRE_FLAMES_MAX, FIRE_SMOKE_MAX, edgeFlameDraw, emberDraw, fireFlicker, flameDraw, freeFlameFitR, markHiddenEdges, smokeDraw, type ParticleDraw } from "./fireParticles";
import { FIRE_RING_ALPHA, FIRE_RING_COLOR, FIRE_RING_GLOW_PX, fireRingGlowAlpha, fireRingRadiusM, fireRingWidthM, strokeFireRingGlows, strokeFireRings } from "./fireRing";
import { fxAtlasReady, fxFrame, fxTextureKey } from "../fx/fxAtlases";
import { FrameLayer } from "../fx/frameLayer";
import type { FxSink } from "../fx/fxSink";
import { ramp } from "../animSample";
import type { FxFrame } from "../fx/fxKitCore";
import { CAR_EMBERS, CAR_SMOKE, FIRE_FRAMES, FIRE_FX_FAMILY, carFlameCount, layoutCarFire, type CarFireSpot, type CarSinks } from "../fireLook";
import { flameCoreFracOf, flameReachUpOf } from "./fireSprites";
import { guardTextures } from "./canvasTexture";

/**
 * Depths (4.11 review L3): the ground light with the other animated lights; the flames on the car (under the zombies:
 * they avoid fire); sparks above the characters, below the rain. Story 9.2 (Q9, designer pick): the smoke rises metres
 * high, so it drifts OVER the people near it (zombies 4.5–5.8, survivors 10, the standing police lines and barricades
 * ≤ 10.6), under the embers (11.6) and the night.
 */
const LIGHT_DEPTH = 4.32;
const SMOKE_DEPTH = 10.65;
const FLAME_DEPTH = 4.38;
const EMBER_DEPTH = 11.6;
/** Lab panel D's ground light: 2R wide (it ends at the zone edge), additive, flickering. */
const LIGHT_ALPHA = 0.13;
/** Particles fainter than this are hidden instead of drawn (fill rate; review L3: smoke 0.04). */
const MIN_ALPHA = 0.01;
const MIN_SMOKE_ALPHA = 0.04;
/** Today's ring (Story 4.8 M3 / 4.12), FI-R's heat glow and heat line: on the ground, under every body. */
const FIRE_RING_DEPTH = 1.5;
/** Story 9.17 (FI-R): the soot marks on the asphalt and in the burnt cabin (over the baked car, under blood). */
const MARK_DEPTH = 0.96;
/** FI-R's smoke rises over its flames (page order); Story 9.2 (Q9): over the people near it, like the code smoke. */
const ATLAS_SMOKE_DEPTH = 10.655;

/** The burning car's box (CityView fills it at a bake). */
export interface CarShape {
  angle: number;
  len: number;
  wid: number;
  cx: number;
  cy: number;
}

interface CarLayers extends CarSinks {
  mark: FrameLayer;
  heat: FrameLayer;
  light: FrameLayer;
  flame: FrameLayer;
  ember: FrameLayer;
  smoke: FrameLayer;
}

/** Story 15.5: a fire that is put out thins to its last smoke in this time (s). */
const LAST_SMOKE_S = 2.5;
/** Passes a layout on at `size` and `alpha` of what it asks for. */
class Dimmed implements FxSink {
  size = 1;
  alpha = 1;
  constructor(private readonly to: FxSink) {}
  put(f: number, x: number, y: number, w: number, h: number, rot: number, alpha: number): void {
    if (this.alpha > 0) this.to.put(f, x, y, w * this.size, h < 0 ? h : h * this.size, rot, alpha * this.alpha);
  }
}


interface Slot {
  name: string | null;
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
}

/**
 * Story 4.12: the burning cars' fire drawn by code (designer pick: fire-lab panel D): per fire a
 * pooled particle fire (`CarFire`: ≤ 130 flames, 44 smoke puffs, 24 sparks; half with `?fx=low`),
 * one pooled image per particle slot, plus a soft flickering ground light. Only image properties
 * change per frame (no allocation). The thin ring line and the scorch stay in `CityView` / the bake.
 */
export class FireView {
  /**
   * Story 9.17 (9.6 B2): true = FI-R from the `fire` atlas this run (flames on the car's own fuel, the circle only
   * from heat: a glow and a soft heat line, which replace the ring and the ring of edge flames); false = today's
   * fire and ring for the whole run. Asked once, here. Burning bodies (BurnView, FlameView) are not this view's.
   */
  readonly atlas: boolean;
  private readonly L: CarLayers | null = null;
  /** The same layers for a fire that is going out (its marks on the ground stay). */
  private readonly dim: { readonly mark: FxSink; readonly heat: Dimmed; readonly light: Dimmed; readonly flame: Dimmed; readonly ember: Dimmed; readonly smoke: Dimmed } | null = null;
  /** Story 15.5: per slot, its fire's name and bit, and how long it has been going out (s; −1: it burns); `gone`: the World has it out. */
  private readonly names: (string | null)[] = [];
  private readonly index: number[] = [];
  private readonly dying: number[] = [];
  private readonly gone: boolean[] = [];
  private readonly fx: number[] = [];
  private readonly fy: number[] = [];
  /** How long a fire takes to go out (s; the balance's, set by `CityView`). */
  dieS = 0;
  private readonly spots: CarFireSpot[] = [];
  private readonly low: boolean;
  /** Today's ring (fallback look, moved from CityView in 9.17 B4). */
  private readonly ring: Phaser.GameObjects.Graphics | null = null;
  private readonly ringGlow: Phaser.GameObjects.Graphics | null = null;
  private ringFires: readonly FireRecord[] = [];
  private ringZoom = -1;
  private readonly shape: CarShape = { angle: 0, len: 4.5, wid: 2, cx: 0, cy: 0 };
  private readonly slots: Slot[] = [];
  private readonly d: ParticleDraw = { x: 0, y: 0, w: 0, h: 0, rot: 0, alpha: 0, tint: 0, frame: 0 };

  private readonly img: (frame: string, depth: number, add: boolean) => Phaser.GameObjects.Image;
  constructor(scene: Phaser.Scene, maxFires: number, low: boolean) {
    this.low = low;
    this.atlas = fxAtlasReady(scene, FIRE_FX_FAMILY);
    for (let s = 0; s < maxFires; s++) {
      this.names.push(null);
      this.index.push(-1);
      this.dying.push(-1);
      this.gone.push(false);
      this.fx.push(0);
      this.fy.push(0);
    }
    this.img = (): Phaser.GameObjects.Image => {
      throw new Error("FireView: atlas look has no particle images");
    };
    if (this.atlas) {
      const meta: (FxFrame | null)[] = FIRE_FRAMES.map((n) => fxFrame(FIRE_FX_FAMILY, n));
      const key = fxTextureKey(FIRE_FX_FAMILY);
      const layer = (depth: number, add: boolean, cap: number): FrameLayer => new FrameLayer(scene, key, FIRE_FRAMES, meta, depth, add, cap);
      let flames = 0;
      for (let p = 0; p < 4; p++) flames += carFlameCount(p, low);
      this.L = {
        mark: layer(MARK_DEPTH, false, 2 * maxFires),
        heat: layer(FIRE_RING_DEPTH, true, 2 * maxFires),
        light: layer(LIGHT_DEPTH, true, maxFires),
        flame: layer(FLAME_DEPTH, true, flames * maxFires),
        ember: layer(EMBER_DEPTH, true, CAR_EMBERS * maxFires),
        smoke: layer(ATLAS_SMOKE_DEPTH, false, CAR_SMOKE * maxFires),
      };
      const L = this.L;
      this.dim = { mark: L.mark, heat: new Dimmed(L.heat), light: new Dimmed(L.light), flame: new Dimmed(L.flame), ember: new Dimmed(L.ember), smoke: new Dimmed(L.smoke) };
      for (let s = 0; s < maxFires; s++) this.spots.push({ zx: 0, zy: 0, R: 0, cx: 0, cy: 0, angle: 0, len: 4.5, wid: 2, seed: s });
      return;
    }
    this.ring = scene.add.graphics().setDepth(FIRE_RING_DEPTH);
    this.ringGlow = scene.add.graphics().setDepth(FIRE_RING_DEPTH).setBlendMode(Phaser.BlendModes.ADD);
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
      };
      for (let i = 0; i < FIRE_FLAMES_MAX; i++) slot.flames.push(img(FIRE_FLAME_FRAMES[0] as string, FLAME_DEPTH, true));
      for (let i = 0; i < FIRE_SMOKE_MAX; i++) slot.smoke.push(img(FIRE_SMOKE_FRAMES[0] as string, SMOKE_DEPTH, false));
      for (let i = 0; i < FIRE_EMBERS_MAX; i++) slot.embers.push(img(FX_FIRE_EMBER, EMBER_DEPTH, true));
      this.slots.push(slot);
    }
  }

  /**
   * On a bake: the burning fires (at most the pool's slots) and each car's box (`carOf` fills `out`; null: no car,
   * facing 0 and the page's 4.5 × 2 m car at the zone). A fire that keeps burning keeps its particles; a new one
   * starts empty; a fire gone out is hidden.
   */
  setFires(fires: readonly FireRecord[], carOf: (f: FireRecord, out: CarShape) => CarShape | null): void {
    const was = this.names.slice();
    const wasDying = this.dying.slice();
    for (let s = 0; s < this.names.length; s++) {
      const f = fires[s];
      const old = f ? was.indexOf(f.name) : -1;
      this.names[s] = f ? f.name : null;
      this.index[s] = f ? f.index : -1;
      this.dying[s] = old >= 0 ? (wasDying[old] as number) : -1;
      this.gone[s] = false;
      this.fx[s] = f ? f.x : 0;
      this.fy[s] = f ? f.y : 0;
    }
    if (this.L) {
      for (let s = 0; s < this.spots.length; s++) {
        const sp = this.spots[s] as CarFireSpot;
        const f = fires[s];
        if (!f) {
          sp.R = 0;
          continue;
        }
        const c = carOf(f, this.shape);
        sp.zx = f.x;
        sp.zy = f.y;
        sp.R = fireRingRadiusM(f);
        sp.angle = c ? c.angle : 0;
        sp.len = c ? c.len : 4.5;
        sp.wid = c ? c.wid : 2;
        sp.cx = c ? c.cx : f.x;
        sp.cy = c ? c.cy : f.y;
      }
      return;
    }
    this.ringFires = fires;
    this.ringZoom = -1; // redraw the ring
    const carAngle = (f: FireRecord): number => carOf(f, this.shape)?.angle ?? 0;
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

  /** Story 15.5 (`fire.doused`): the fire with this bit began to go out `ageS` ago. */
  doused(index: number, ageS: number): void {
    for (let s = 0; s < this.index.length; s++) {
      if (this.index[s] !== index || (this.dying[s] as number) >= 0) continue;
      this.dying[s] = ageS;
      this.ringFires = this.ringFires.filter((f) => f.index !== index);
      this.ringZoom = -1;
    }
  }
  /** Story 15.5: only `fires` still burn. Each other one goes out from now if it hasn't begun to; every slot keeps its own. */
  putOut(fires: readonly FireRecord[]): void {
    for (let s = 0; s < this.names.length; s++) {
      const name = this.names[s] as string | null;
      if (name === null || fires.some((f) => f.name === name)) continue;
      this.doused(this.index[s] as number, 0);
      this.gone[s] = true;
    }
    // today's look: an edge that lay in the fire that went out burns now
    for (let s = 0; s < this.slots.length; s++) {
      const k = fires.findIndex((f) => f.name === (this.slots[s] as Slot).name);
      if (k >= 0) markHiddenEdges((this.slots[s] as Slot).fire, fires, k);
    }
  }
  /** How much of slot `s`'s fire still burns (0 to 1). */
  private level(s: number): number {
    const t = this.dying[s] as number;
    return t < 0 ? 1 : 1 - ramp(t, 0, this.dieS);
  }
  /** Story 15.5 (the darkness): how much the car fire at (x, y) still lights. */
  levelAt(x: number, y: number): number {
    for (let s = 0; s < this.names.length; s++) if (this.names[s] !== null && this.fx[s] === x && this.fy[s] === y) return this.level(s);
    return 1;
  }
  /** And the fires the World has out already that still show their last light. */
  forEachFading(fn: (x: number, y: number, level: number) => void): void {
    for (let s = 0; s < this.names.length; s++) {
      if (this.gone[s] !== true) continue;
      const lv = this.level(s);
      if (lv > 0) fn(this.fx[s] as number, this.fy[s] as number, lv);
    }
  }

  /** Live particles over every fire (browser checks read it). */
  particleCount(): number {
    if (this.L) return this.L.flame.visible + this.L.ember.visible + this.L.smoke.visible;
    let n = 0;
    for (const s of this.slots) if (s.name !== null) n += s.fire.count();
    return n;
  }

  /** Slots (the cap). */
  get capacity(): number {
    return this.L ? this.spots.length : this.slots.length;
  }

  /** Atlas look: images drawn last frame (total, additive) for the perf notes and browser checks. */
  atlasSprites(): { total: number; add: number } {
    const L = this.L;
    if (!L) return { total: 0, add: 0 };
    const add = L.heat.visible + L.light.visible + L.flame.visible + L.ember.visible;
    return { total: add + L.mark.visible + L.smoke.visible, add };
  }

  /**
   * Browser checks: how far the brightest reach of the drawn flames (their alpha > 50 % core at the
   * images' displayed size) passes the zone edge, at most (≤ 0 = the edge rule holds on screen).
   */
  brightEdgeExcess(): number {
    let worst = -Infinity;
    if (this.L) {
      // FI-R: a flame's bright part reaches 0.45 × its size from its centre, size = its page height / 1.25 (the layout's rule)
      const imgs = this.L.flame.images;
      for (let i = 0; i < imgs.length; i++) {
        const img = imgs[i] as Phaser.GameObjects.Image;
        if (!img.visible) continue;
        let best = Infinity;
        let r = 0;
        for (const sp of this.spots) {
          if (sp.R <= 0) continue;
          const d = Math.hypot(img.x - sp.zx, img.y - sp.zy) - sp.R;
          if (d < best) {
            best = d;
            r = sp.R;
          }
        }
        if (r <= 0) continue;
        // ≤ −0.05: held 5 cm inside R
        const e = best + (0.45 * this.L.flame.pageHeight(i)) / 1.25;
        if (e > worst) worst = e;
      }
      return worst;
    }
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
  update(dtS: number, tS: number, vx: number, vy: number, vw: number, vh: number, zoom = 1, pulse = 0): void {
    for (let s = 0; s < this.dying.length; s++) if ((this.dying[s] as number) >= 0) this.dying[s] = (this.dying[s] as number) + dtS;
    if (this.L) {
      const L = this.L;
      for (let s = 0; s < this.spots.length; s++) {
        const sp = this.spots[s] as CarFireSpot;
        if (sp.R <= 0 || !fireInView(sp.zx, sp.zy, sp.R, vx, vy, vw, vh)) continue;
        const D = this.dim;
        if ((this.dying[s] as number) < 0 || !D) {
          layoutCarFire(tS, sp, pulse, this.low, L);
          continue;
        }
        const lv = this.level(s);
        D.heat.alpha = D.light.alpha = D.flame.alpha = D.ember.alpha = lv;
        D.flame.size = 0.4 + 0.6 * lv; // the picked page's: they shrink as they die
        D.smoke.alpha = 1 - ramp(this.dying[s] as number, 0, LAST_SMOKE_S);
        layoutCarFire(tS, sp, pulse, this.low, D);
      }
      L.mark.end();
      L.heat.end();
      L.light.end();
      L.flame.end();
      L.ember.end();
      L.smoke.end();
      return;
    }
    this.updateRing(zoom, pulse);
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
        slot.light.setVisible(true);
      }
      const lv = this.level(s);
      const smoky = (this.dying[s] as number) < 0 ? 1 : 1 - ramp(this.dying[s] as number, 0, LAST_SMOKE_S);
      if (smoky <= 0) {
        this.hide(slot);
        slot.name = null;
        continue;
      }
      const fire = slot.fire;
      fire.update(dtS, tS, slot.r);
      slot.light.setAlpha(lv * LIGHT_ALPHA * fireFlicker(tS, 0.7 + s));
      const fp = fire.flames;
      for (let i = 0; i < fp.cap; i++) {
        const img = slot.flames[i] as Phaser.GameObjects.Image;
        if (!flameDraw(fp, i, freeFlameFitR(slot.r), d) || (d.alpha *= lv) < MIN_ALPHA) {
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
        if (!edgeFlameDraw(fire, i, tS, slot.r, d) || (d.alpha *= lv) < MIN_ALPHA) {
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
        if (!smokeDraw(sp, i, "black", 0, 0, d) || (d.alpha *= smoky) < MIN_SMOKE_ALPHA) {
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
        if (!emberDraw(ep, i, slot.r, d) || (d.alpha *= lv) < MIN_ALPHA) {
          if (img.visible) img.setVisible(false);
          continue;
        }
        img.setPosition(slot.x + d.x, slot.y + d.y).setDisplaySize(d.w, d.h).setRotation(d.rot).setAlpha(d.alpha);
        if (!img.visible) img.setVisible(true);
      }
    }
  }

  /**
   * Today's look (fallback): the thin ring at each burning zone's damage edge (Story 4.8 M3; `fireRingRadiusM`: a
   * body touching it burns), ~2 px whatever the zoom (redrawn when the zoom or the fires change), and its soft
   * additive band just inside it pulsing with the damage tick (4.12). Moved here from CityView (9.17 B4).
   */
  private updateRing(zoom: number, pulse: number): void {
    const g = this.ring;
    const glow = this.ringGlow;
    if (!g || !glow) return;
    if (zoom !== this.ringZoom) {
      this.ringZoom = zoom;
      g.clear();
      g.lineStyle(fireRingWidthM(zoom), FIRE_RING_COLOR, FIRE_RING_ALPHA);
      strokeFireRings(g, this.ringFires, this.slots.length);
      glow.clear();
      glow.lineStyle(FIRE_RING_GLOW_PX / Math.max(1e-6, zoom), FIRE_RING_COLOR, 1);
      strokeFireRingGlows(glow, this.ringFires, this.slots.length, zoom);
    }
    glow.setAlpha(fireRingGlowAlpha(pulse));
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
    if (this.L) for (const l of Object.values(this.L) as FrameLayer[]) l.destroy();
    this.ring?.destroy();
    this.ringGlow?.destroy();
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
