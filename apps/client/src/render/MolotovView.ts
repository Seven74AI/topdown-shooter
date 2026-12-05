import type * as Phaser from "phaser";
import { clipConeOutline, coneOutline, type Balance, type MolotovConeShape, type SimEvent } from "@topdown/shared";
import { FIRE_RING_ALPHA, FIRE_RING_COLOR } from "./city/fireRing";
import { fxAtlasReady, fxFrame, fxTextureKey } from "./fx/fxAtlases";
import { cropOrigin, SpritePool, type FxFrame } from "./fx/fxKit";
import { fxLow, halfCap } from "./fx/fxQuality";
import { CONE_BOX_FRAMES, CONE_FLAME_FRAMES, CONE_GLOW_FRAME, CONE_HEATLINE_FRAME, CONE_LOOK, CONE_SHARD_FRAME, CONE_SOOT_FRAMES, ConeDraw, ConeLayer, ConeSpots, layoutCone, layoutScorch, type ConeBudget } from "./molotovConeLook";
import { MolotovFires, type MolotovZoneDraw } from "./molotovFx";

/** The `molotov` FX atlas family (Story 9.18). */
export const MOLOTOV_FX_FAMILY = "molotov";

/**
 * Depths, in the card's draw order (`moR().draw`): the marks on the ground, the ground light, the glass, the flames
 * and soot over them (the car fires' FireView light and flames sit at 4.32 / 4.38: the zone's flames share theirs;
 * since Story 9.2 the car-fire smoke rises over the people at 10.65).
 */
const DEPTH: Readonly<Record<ConeLayer, number>> = {
  [ConeLayer.Scorch]: 4.3,
  [ConeLayer.Fuel]: 4.301,
  [ConeLayer.Heat]: 4.31,
  [ConeLayer.Line]: 4.312,
  [ConeLayer.Pool]: 4.32,
  [ConeLayer.Shard]: 4.33,
  [ConeLayer.Glow]: 4.34,
  [ConeLayer.Flame]: 4.38,
  [ConeLayer.Smoke]: 4.39,
  [ConeLayer.HeatLine]: 4.311,
};
const ADD: Readonly<Record<ConeLayer, boolean>> = {
  [ConeLayer.Scorch]: false,
  [ConeLayer.Fuel]: false,
  [ConeLayer.Heat]: true,
  [ConeLayer.Line]: true,
  [ConeLayer.Pool]: true,
  [ConeLayer.Shard]: false,
  [ConeLayer.Glow]: true,
  [ConeLayer.Flame]: true,
  [ConeLayer.Smoke]: false,
  [ConeLayer.HeatLine]: true,
};
/** The fallback look's fill (the heat on the ground) and its outline points. */
const FALLBACK_FILL = 0xff8a3c;
const FALLBACK_FILL_ALPHA = 0.16;
const FALLBACK_POINTS = 48;

/** One layer's images (made up front through `SpritePool`, filled in index order every frame). */
class Layer {
  readonly pool: SpritePool;
  /** Per image: the frame index shown (-1: hidden). */
  private readonly shown: Int16Array;
  used = 0;
  constructor(
    scene: Phaser.Scene,
    readonly cap: number,
    layer: ConeLayer,
    private readonly frames: readonly string[],
    private readonly meta: readonly (FxFrame | null)[],
  ) {
    this.pool = new SpritePool(scene, cap, fxTextureKey(MOLOTOV_FX_FAMILY), DEPTH[layer], ADD[layer] ? "add" : "normal", true);
    this.shown = new Int16Array(cap).fill(-1);
    for (const img of this.pool.all) img.setVisible(false);
  }
  private readonly o = { x: 0.5, y: 0.5 };
  /** The next image showing frame `f` of this layer (null: the layer's cap is reached). */
  next(f: number): Phaser.GameObjects.Image | null {
    if (this.used >= this.cap) return null;
    const i = this.used++;
    const img = this.pool.all[i] as Phaser.GameObjects.Image;
    const was = this.shown[i] as number;
    if (was !== f) {
      const m = this.meta[f];
      img.setFrame(this.frames[f] as string);
      if (m) {
        cropOrigin(m, this.o);
        img.setOrigin(this.o.x, this.o.y);
      }
      if (was < 0) img.setVisible(true);
      this.shown[i] = f;
    }
    return img;
  }
  /** The frame's page size (display sizes are given for the full page canvas). */
  page(f: number): FxFrame | null {
    return this.meta[f] ?? null;
  }
  /** Hides the images not used this frame. */
  end(): void {
    for (let i = this.used; i < this.cap; i++) {
      if ((this.shown[i] as number) < 0) continue;
      (this.pool.all[i] as Phaser.GameObjects.Image).setVisible(false);
      this.shown[i] = -1;
    }
    this.used = 0;
  }
  get visible(): number {
    let n = 0;
    for (let i = 0; i < this.cap; i++) if ((this.shown[i] as number) >= 0) n++;
    return n;
  }
  destroy(): void {
    this.pool.destroy();
  }
}

/**
 * Story 5.12 → Story 9.18 (AC 10–12, MO-R): the molotov fire zones drawn as the designer's cone — fuel, flames on
 * the fuel, the light pool, the heat on the ground and the heat line in the zone's teardrop, scaled by its growth
 * and cut at its clip; glass and the whoosh at the impact; soot downwind; a teardrop scorch left after (its own
 * pool: `maxLiveMolotovZones` marks, 30 s or the next build). No ring and no edge flames any more. Zones come from
 * `MolotovFires` (events only); the layout is `molotovConeLook.ts` (Phaser-free, tested).
 *
 * The per-run switch (9.6 B2): `fxAtlasReady(scene, "molotov")` is asked ONCE, here. True: the MO-R look from the
 * `fx_molotov` atlas, its frames looked up now. False (the image not landed yet, or failed): the simple look for the
 * whole run — the same teardrop, cut at the same clip, as a warm fill and today's fire-ring line (never blank, never
 * a texture swapped under pooled sprites). FireView's pool mode is no longer used (AC 12).
 *
 * Caps (`consumables.json › fx`, halved under `?fx=low`): the flames and soot over all live zones.
 */
export class MolotovView {
  readonly fires: MolotovFires;
  /** True: the MO-R atlas look this run; false: the simple look (B2). */
  readonly atlas: boolean;
  private readonly draw: ConeDraw | null = null;
  private readonly marks: ConeDraw | null = null;
  private readonly spots: ConeSpots | null = null;
  private readonly layers: Layer[] = [];
  private readonly scorches: Layer | null = null;
  /** The scorch marks left by ended zones (a ring; `markN` used). */
  private readonly markZones: MolotovZoneDraw[] = [];
  private markNext = 0;
  private markClears = 0;
  private readonly ended: MolotovZoneDraw[] = [];
  private readonly budget: ConeBudget = { flames: 0, smoke: 0, full: 0, maxFull: 0 };
  private readonly maxFlames: number;
  private readonly maxSmoke: number;
  private readonly low: boolean;
  private readonly graphics: Phaser.GameObjects.Graphics | null = null;
  private fallbackShape: MolotovConeShape | null = null;
  private readonly unit = new Float64Array(FALLBACK_POINTS * 2);
  private readonly cut = new Float64Array((FALLBACK_POINTS + 2) * 2);

  constructor(scene: Phaser.Scene, balance: Balance) {
    this.fires = new MolotovFires(balance);
    this.low = fxLow();
    this.maxFlames = halfCap(balance.consumables.fx.coneMaxFlames);
    this.maxSmoke = halfCap(balance.consumables.fx.coneMaxSmoke);
    this.budget.maxFull = balance.consumables.fx.coneMaxFull;
    this.atlas = fxAtlasReady(scene, MOLOTOV_FX_FAMILY);
    const cap = this.fires.capacity;
    if (this.atlas) {
      const meta = (names: readonly string[]): (FxFrame | null)[] => names.map((n) => fxFrame(MOLOTOV_FX_FAMILY, n));
      this.spots = new ConeSpots();
      const whoosh = cap * 4;
      const sprites = cap * (CONE_BOX_FRAMES.length + CONE_LOOK.shards + 1) + this.maxFlames + whoosh + this.maxSmoke;
      this.draw = new ConeDraw(sprites);
      this.marks = new ConeDraw(cap);
      CONE_BOX_FRAMES.forEach((name, i) => this.layers.push(new Layer(scene, cap, i as ConeLayer, [name], meta([name]))));
      this.layers.push(new Layer(scene, cap * CONE_LOOK.shards, ConeLayer.Shard, [CONE_SHARD_FRAME], meta([CONE_SHARD_FRAME])));
      this.layers.push(new Layer(scene, cap, ConeLayer.Glow, [CONE_GLOW_FRAME], meta([CONE_GLOW_FRAME])));
      this.layers.push(new Layer(scene, this.maxFlames + whoosh, ConeLayer.Flame, CONE_FLAME_FRAMES, meta(CONE_FLAME_FRAMES)));
      this.layers.push(new Layer(scene, Math.max(1, this.maxSmoke), ConeLayer.Smoke, CONE_SOOT_FRAMES, meta(CONE_SOOT_FRAMES)));
      this.layers.push(new Layer(scene, cap, ConeLayer.HeatLine, [CONE_HEATLINE_FRAME], meta([CONE_HEATLINE_FRAME])));
      this.scorches = new Layer(scene, cap, ConeLayer.Scorch, [CONE_BOX_FRAMES[0]], meta([CONE_BOX_FRAMES[0]]));
      for (let i = 0; i < cap; i++) this.markZones.push({ x: 0, y: 0, id: -1, item: 0, startS: 0, endS: -1e9, dirX: 1, dirY: 0, dir: 0, clipM: 0, cone: null, k: 1, lightX: 0, lightY: 0, lightR: 0 });
    } else {
      this.graphics = scene.add.graphics().setDepth(DEPTH[ConeLayer.Line]);
    }
  }

  handle(e: SimEvent, nowS: number): void {
    this.fires.handle(e, nowS);
  }

  /** One frame: `dtS` 0 while paused; `nowS` the events' clock; the camera view (m). */
  update(_dtS: number, nowS: number, vx: number, vy: number, vw: number, vh: number): void {
    const f = this.fires;
    f.update(nowS);
    if (!this.atlas) {
      this.drawFallback(nowS, vx, vy, vw, vh);
      return;
    }
    const live = f.live;
    // the scorch marks: dropped at a build start, added as zones end
    if (f.clears !== this.markClears) {
      this.markClears = f.clears;
      for (const m of this.markZones) m.cone = null;
    }
    const n = f.takeEnded(this.ended);
    for (let i = 0; i < n; i++) {
      const src = this.ended[i] as MolotovZoneDraw;
      const dst = this.markZones[this.markNext] as MolotovZoneDraw;
      this.markNext = (this.markNext + 1) % this.markZones.length;
      Object.assign(dst, src);
    }
    // the caps over all live zones (more zones, fewer each)
    const zones = Math.max(1, live.length);
    this.budget.flames = Math.min(this.low ? CONE_LOOK.flamesLow : CONE_LOOK.flames, Math.floor(this.maxFlames / zones));
    this.budget.smoke = Math.min(this.low ? CONE_LOOK.smokeLow : CONE_LOOK.smoke, Math.floor(this.maxSmoke / zones));
    this.budget.full = 0;
    const d = this.draw as ConeDraw;
    d.n = 0;
    for (let s = 0; s < live.length; s++) {
      const z = live[s] as MolotovZoneDraw;
      if (!inView(z, vx, vy, vw, vh)) continue;
      layoutCone(z, s, nowS, this.spots as ConeSpots, this.budget, d);
    }
    this.apply(d, false);
    const m = this.marks as ConeDraw;
    m.n = 0;
    for (let i = 0; i < this.markZones.length; i++) {
      const z = this.markZones[i] as MolotovZoneDraw;
      if (z.cone && inView(z, vx, vy, vw, vh)) layoutScorch(z, i, nowS, m);
    }
    this.apply(m, true);
  }

  private apply(d: ConeDraw, marks: boolean): void {
    for (let i = 0; i < d.n; i++) {
      const layer = d.layer[i] as ConeLayer;
      const L = (marks ? this.scorches : this.layers[layer]) as Layer;
      const fi = layer === ConeLayer.Flame || layer === ConeLayer.Smoke ? (d.frame[i] as number) : 0;
      const img = L.next(fi);
      if (!img) continue;
      const page = L.page(fi);
      img.setPosition(d.x[i] as number, d.y[i] as number).setRotation(d.rot[i] as number).setAlpha(d.alpha[i] as number);
      if (layer <= ConeLayer.Pool || layer === ConeLayer.HeatLine) {
        // a full-size box texture: page px → m, cut at the clip (page px; frame-local for the crop)
        img.setScale(d.w[i] as number);
        const clip = d.clipPx[i] as number;
        if (page && Number.isFinite(clip)) img.setCrop(0, 0, Math.max(0, Math.min(page.w, clip - page.ox)), page.h);
        else if (img.isCropped) img.setCrop();
      } else if (page) img.setScale((d.w[i] as number) / page.sw, (d.h[i] as number) / page.sh);
    }
    if (marks) (this.scorches as Layer).end();
    else for (const L of this.layers) L.end();
  }

  /** The simple look (no atlas this run): the same teardrop, cut at the clip, as a warm fill and the fire-ring line. */
  private drawFallback(nowS: number, vx: number, vy: number, vw: number, vh: number): void {
    const g = this.graphics as Phaser.GameObjects.Graphics;
    g.clear();
    for (const z of this.fires.live) {
      if (!z.cone || !inView(z, vx, vy, vw, vh)) continue;
      if (z.cone !== this.fallbackShape) {
        this.fallbackShape = z.cone;
        coneOutline(z.cone, FALLBACK_POINTS, this.unit);
      }
      const m = clipConeOutline(this.unit, FALLBACK_POINTS, z.k, z.clipM, this.cut);
      if (m < 3) continue;
      const e = MolotovFires.envelope(z, nowS);
      g.fillStyle(FALLBACK_FILL, FALLBACK_FILL_ALPHA * e);
      g.lineStyle(0.06, FIRE_RING_COLOR, FIRE_RING_ALPHA * e);
      g.beginPath();
      for (let i = 0; i < m; i++) {
        const u = this.cut[2 * i] as number;
        const v = this.cut[2 * i + 1] as number;
        const x = z.x + u * z.dirX - v * z.dirY;
        const y = z.y + u * z.dirY + v * z.dirX;
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.closePath();
      g.fillPath();
      g.strokePath();
    }
  }

  /** Zones drawn (browser checks). */
  liveCount(): number {
    return this.fires.live.length;
  }

  /** Sprites shown this frame (browser checks, perf). */
  particleCount(): number {
    let n = 0;
    for (const L of this.layers) n += L.visible;
    return n + (this.scorches?.visible ?? 0);
  }

  destroy(): void {
    for (const L of this.layers) L.destroy();
    this.layers.length = 0;
    this.scorches?.destroy();
    this.graphics?.destroy();
  }
}

/** The zone's bounding circle (at its size now) meets the camera view (m), with a margin for the soot. */
function inView(z: Readonly<MolotovZoneDraw>, vx: number, vy: number, vw: number, vh: number): boolean {
  const c = z.cone;
  if (!c) return false;
  const r = c.boundR * z.k + 2;
  const cx = z.x + z.dirX * c.boundU * z.k;
  const cy = z.y + z.dirY * c.boundU * z.k;
  return cx + r >= vx && cx - r <= vx + vw && cy + r >= vy && cy - r <= vy + vh;
}
