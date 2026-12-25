import * as Phaser from "phaser";
import { buildingCentreX, buildingCentreY, buildingStats, isBlackout, lightRadiusOf, lightsOf, type Balance, type Building, type LightSource, type World } from "@topdown/shared";
import { ATLAS_FX, FX_FLOOD_POOL } from "./city/spriteAtlas";
import { nightAt } from "./city/palette";
import { pickDrawnLights } from "./floodlightLook";
import type { PowerLook } from "./powerLook";

/** Story 5.10: CityView's dynamic-light layer (above the baked city and its lightmap, under bodies). */
export const FLOOD_LIGHT_DEPTH = 4.32;
/** Warm white (looks.html FL1: "255,238,205"). */
export const FLOOD_LIGHT_COLOR = 0xffeecd;

/**
 * Story 5.10 (AC 11, D4): the floodlights' light pools. One pooled ADD-blended pool image
 * (`FX_FLOOD_POOL`, the FX atlas's glow family: the FL1 card's flat 4 m disc) per floodlight in view
 * (+ `controls.fx.floodLightViewMarginM`), at most `controls.fx.maxFloodLights` drawn (nearest the
 * camera centre; lamps within `floodLightMergeM` of a drawn one share its pool: `pickDrawnLights`),
 * display size 2 × the light radius (Story 6.3: `lightRadiusOf`, the blackout radius in a blackout), strength
 * `NightLight.floodA` of the decay stage. Positions come from the DERIVED `world.lights` (every copy
 * agrees). No re-bake of the city or its lightmap, no render texture, no full-screen layer; per
 * frame only position/size/alpha of ≤ 8 images (no allocation). The lamp itself is the FL1 sprite
 * (`BuildingView`, atlas frame `prop_floodlight_a`).
 */
export class FloodlightView {
  private readonly pool: Phaser.GameObjects.Image[] = [];
  private readonly picked: Int32Array;
  private readonly dist2: Float64Array;
  private readonly marginM: number;
  private readonly mergeM: number;
  private shown = 0;
  /**
   * Story 15.6: a pool stutters as its lamp dies or comes back (`LinemanView`). Only the glow: the rules' list (`lightsOf`) and the
   * darkness of a blackout lose and get the light at once.
   */
  power: PowerLook | null = null;

  constructor(scene: Phaser.Scene, balance: Readonly<Balance>) {
    const max = balance.controls.fx.maxFloodLights;
    this.marginM = balance.controls.fx.floodLightViewMarginM;
    this.mergeM = balance.controls.fx.floodLightMergeM;
    this.picked = new Int32Array(max);
    this.dist2 = new Float64Array(max);
    for (let i = 0; i < max; i++) {
      this.pool.push(scene.add.image(0, 0, ATLAS_FX, FX_FLOOD_POOL).setBlendMode(Phaser.BlendModes.ADD).setTint(FLOOD_LIGHT_COLOR).setDepth(FLOOD_LIGHT_DEPTH).setVisible(false));
    }
  }

  /** Lights drawn this frame (tests and the perf overlay). */
  get drawn(): number {
    return this.shown;
  }

  update(world: World, viewX: number, viewY: number, viewW: number, viewH: number): void {
    const lights = lightsOf(world);
    let n = pickDrawnLights(lights, viewX, viewY, viewW, viewH, this.marginM, this.pool.length, this.picked, this.dist2, this.mergeM);
    const a = nightAt(world.decay.stage).floodA;
    const dark = isBlackout(world);
    for (let i = 0; i < n; i++) {
      const l = lights[this.picked[i] as number];
      const img = this.pool[i] as Phaser.GameObjects.Image;
      if (!l) continue;
      const size = 2 * lightRadiusOf(world, l); // Story 6.3 (F7, AC 10): 6 m in a blackout (12 m across)
      if (img.x !== l.x || img.y !== l.y) img.setPosition(l.x, l.y);
      if (img.displayWidth !== size) img.setDisplaySize(size, size);
      const level = a * (dark ? 1 : this.groupLevel(lights, l));
      if (img.alpha !== level) img.setAlpha(level);
      if (!img.visible) img.setVisible(true);
    }
    n = this.drawDying(world, n, a, viewX - this.marginM, viewY - this.marginM, viewX + viewW + this.marginM, viewY + viewH + this.marginM);
    for (let i = n; i < this.shown; i++) (this.pool[i] as Phaser.GameObjects.Image).setVisible(false);
    this.shown = n;
  }

  /** Story 15.6 (review F4): the lamps that share pool `l` give what the brightest of them gives, so one that comes back beside a lit one doesn't flicker it. */
  private groupLevel(lights: readonly LightSource[], l: LightSource): number {
    const power = this.power;
    if (!power) return 1;
    let best = power.level(l.buildingId);
    for (let i = 0; i < lights.length && best < 1; i++) {
      const o = lights[i] as LightSource;
      if (o.kind === "floodlight" && Math.hypot(o.x - l.x, o.y - l.y) < this.mergeM) best = Math.max(best, power.level(o.buildingId));
    }
    return best;
  }

  /** The lamps in their last stutter: out of the rules' list already. None in a blackout: there light is what you are allowed to see. */
  private drawDying(world: World, n: number, a: number, x0: number, y0: number, x1: number, y1: number): number {
    if (!this.power || isBlackout(world)) return n;
    const list = world.buildings.list;
    for (let i = 0; i < list.length && n < this.pool.length; i++) {
      const b = list[i] as Building;
      if (b.off === null) continue;
      const level = this.power.level(b.id);
      const light = level > 0 ? buildingStats(world.balance, b.type)?.light : undefined;
      if (!light) continue;
      const x = buildingCentreX(b);
      const y = buildingCentreY(b);
      if (x < x0 || x > x1 || y < y0 || y > y1) continue;
      let lit = false;
      for (let k = 0; k < n && !lit; k++) lit = Math.hypot((this.pool[k] as Phaser.GameObjects.Image).x - x, (this.pool[k] as Phaser.GameObjects.Image).y - y) < this.mergeM;
      if (lit) continue;
      (this.pool[n++] as Phaser.GameObjects.Image).setPosition(x, y).setDisplaySize(2 * light.radiusM, 2 * light.radiusM).setAlpha(a * level).setVisible(true);
    }
    return n;
  }

  destroy(): void {
    for (const img of this.pool) img.destroy();
    this.pool.length = 0;
  }
}
