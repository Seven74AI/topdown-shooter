import * as Phaser from "phaser";
import { collapseStyleAt, isBlackout, isPowerOut, ruinsLookAt, type DistrictMap, type World } from "@topdown/shared";
import { takeCityMaterials, type CityMaterials } from "./cityMaterialsAtlas";
import { burntCarsOf, shopFlickerOn, SHOP_FLICKER } from "./cityLook";
import { downtownBaseKey, downtownBaseSteps, resetTakeCache, takeApplies } from "./downtownTake";
import { SlicedBake } from "./slicedBake";
import { CULL_MARGIN_PX } from "./drawCity";
import { lampOutAt } from "./lampFlicker";
import { RainView } from "./RainView";
import { RoofLifeView } from "./RoofLifeView";
import { fxSettings, glowK } from "../fx/fxQuality";

/**
 * Story 9.2 review M3: a frame's budget for the sliced stage bake (ms of steps + their raster; a slice can overrun it by one step, ≤ ~3 ms at 1× CPU; the
 * old tile stays shown until the last step lands).
 */
const SLICE_BUDGET_MS = 2;

/** Story 10.1 (B5): the Light glow level's part of the static key (a change re-bakes once). */
const GLOW_KEY = { full: 0, low: 1, off: 2 } as const;
import { tileRects } from "./atlasLayout";
import { dressingOf } from "./cityDressing";
import { MAP_PX_PER_M, carStyle, type Dressing } from "./dressing";
import { takeLookOf } from "./takeLook";
import { barrierLampsOf, blinkerSpots, drawGlow, drawLightmap, policePieces, releaseShadowStamps, resetPatternTiles, type CityScene } from "./drawCity";
import { PoliceLineView } from "./PoliceLineView";
import { POLICE_DRUM, type PolicePiece } from "./streetPropsFrames";
import { standDepth } from "../barricadeLook";
import { bakeDensity, bakeTiles, compositeSteps, overlayPainterOf, paintOverLayer } from "./bakeTiles";
import { LAMP, LAMP_GLOW, nightAt } from "./palette";
import { ATLAS_FX, FX_GLOW, FX_LAMP_DARK, FX_VIGNETTE, ensureAtlases, type AtlasCanvas } from "./spriteAtlas";
import { hash } from "./spriteArt";
import { addCanvasTexture, releaseCanvas, type GeneratedTexture } from "./canvasTexture";
import { lookKey, onlyFiresOut, staticKey } from "./stageFilter";
import { coldStatsOf } from "../coldAir";
import { damageTickPulse } from "./fireRing";
import { FireView } from "./FireView";
import { RebuildPhase, textureRegistry } from "../gfx/textureRegistry";

/**
 * Story 4.9: the Dead City look of the district (look B). Static layers (ground, shadows, buildings,
 * cover, hazards, props) are baked once per stage into canvas textures (tiles ≤ 2048 px, D2), with
 * the light already in them: a low-resolution lightmap multiplied and a glow added onto each tile at
 * bake time (D4: no full-screen blend layer per frame; characters are drawn above the light anyway).
 * A few pooled images animate the flickering lamp, the bus blinkers, the barrier lamps, rain and
 * splashes, plus a vignette. No allocation per frame.
 *
 * Stage entry point: `showStage(world)` redraws the static layers and the light for the World's
 * decay stage (walls, cover, fires, stage group, light state). `update` calls it by itself when
 * `world.obstacles` changes stage or version or the fire count changes: Story 4.5's
 * `applyDecayStage` (solo build start, the dev cheat, the online mirror on any patch, including a
 * tab that slept across a build start), so callers need nothing else.
 */

/** Depths (D5): the lit street 0; animated lights above barricades/turrets, below every character. */
const STATIC_DEPTH = 0;
const DYN_LIGHT_DEPTH = 4.32;
const VIGNETTE_DEPTH = 11.9;

/** Lightmap / glow density (px per metre). */
const LIGHT_PX_PER_M = 8;

/** Flickering lamp: changes 12 × per second, on in ~28 % of the steps. */
const FLICKER_HZ = 12;
const FLICKER_ON = 0.72;
const FLICKER_POOL_M = 7.5;
const FLICKER_CORE_M = 1.4;
const BLINK_BUS_HZ = 6 / (2 * Math.PI);
const BLINK_BUS_M = 1.6;
const BLINK_BARRIER_M = 1.1;
const BLINK_COLOR = 0xff9628;
/** Story 9.14: a standing line's blinker sits just over its drum (the drum is lifted 1e-4 over its row). */
const BLINK_OVER_STAND = 2e-4;
/** Burning cars: at most this many drawn (Story 4.12: each a pooled particle fire, `FireView`). */
const FIRE_LIGHTS = 4;
/** Story 6.2: the lamp drop-out disc (lab `lampDark`: R 5.8 m), drawn MULTIPLY over the baked pool. */
const LAMP_DARK_R_M = 5.8;
/** Story 6.4 CO4 flood: heavier rain (× the stage's rain level). */
const FLOOD_RAIN_K = 1.3;
/** `COLLAPSE_STYLES` indexes (shared `decay/collapse.ts`). */
const STYLE_ASH = 2;
const STYLE_FLOOD = 3;

/**
 * Vignette: four edge bands, each this fraction of the view's smaller side (corners get two). Not
 * one full-screen quad: the centre stays untouched (fill rate on phones; headless Chromium showed a
 * full-screen alpha quad costing ~40 % of its frame rate).
 */
const VIGNETTE_BAND = 0.12;

const rgbNum = (s: string): number => {
  const p = s.split(",").map(Number);
  return ((p[0] ?? 0) << 16) | ((p[1] ?? 0) << 8) | (p[2] ?? 0);
};

interface Layer {
  readonly key: string;
  readonly canvas: HTMLCanvasElement;
  /** The stage-independent part of this tile (`drawBase`), cached between stage changes. Story 9.2 (M3): swapped with
   * `back` when a sliced stage bake lands. */
  base: HTMLCanvasElement;
  /** Story 9.2 review M3: the take's back buffer (the next stage's base, baked over several frames), or null. */
  back: HTMLCanvasElement | null;
  /** Re-review R2-L1: the take's overlay layer (the stage's overlay, drawn once per stage), or null. */
  readonly over: HTMLCanvasElement | null;
  readonly tex: GeneratedTexture;
  readonly img: Phaser.GameObjects.Image;
  readonly x: number;
  readonly y: number;
}

let instance = 0;

export class CityView {
  private readonly dressing: Dressing;
  private readonly atlas: AtlasCanvas;
  private readonly bakePxPerM: number;
  private readonly tiles: Layer[] = [];
  /** Lightmap and glow (8 px/m canvases, composited into the tiles at bake time). */
  private readonly light: HTMLCanvasElement;
  private readonly glow: HTMLCanvasElement;
  private readonly flickerPool: Phaser.GameObjects.Image;
  private readonly flickerCore: Phaser.GameObjects.Image;
  private readonly busBlink: Phaser.GameObjects.Image[] = [];
  private readonly barrierBlink: Phaser.GameObjects.Image[] = [];
  /** Story 9.2 (Q3): one flicker glow per breakable shop front, and the stage it breaks at. */
  private readonly shopFlicker: { img: Phaser.GameObjects.Image; stage: number }[] = [];
  /** Story 9.2 (PL-A): Downtown's material tiles (the pre-rendered atlas), or null: today's look this run (B1). */
  private readonly materials: CityMaterials | null;
  /** Story 9.14 (AC 4): the standing sawhorse police lines (pooled images, placed per bake). */
  readonly policeLines: PoliceLineView;
  private readonly policeScratch: PolicePiece[] = [];
  /** Story 4.12: the code-drawn particle fire of every burning car (lab panel D). */
  readonly fireView: FireView;
  /** Story 9.20: the weather (rain, hits, wet street, CO3 ash) at street level (`RainView.RAIN_DEPTH`, B1). */
  readonly rainView: RainView;
  /** Story 9.24: the moving parts of the roofs (fans, steam, chimney smoke), on the approved city look only (else null). */
  readonly roofLife: RoofLifeView | null;
  /** Top, bottom, left, right edge bands. */
  private readonly vignette: Phaser.GameObjects.Image[] = [];
  private shownKey = -1;
  /** Story 15.5: `shownKey` without the fires, how many burned then, and whether fires went out that the ground still shows lit. */
  private shownRest = -1;
  private shownFires = 0;
  private groundStale = false;
  private shownBaseKey: string | null = null;
  /** Story 9.2 review M3: the sliced stage bake, and the base key it is baking. */
  readonly slicer = new SlicedBake();
  private pendingBaseKey: string | null = null;
  /** Re-review: the scene a sliced change bakes, and the key waiting for its upload frame (−1: none). */
  private pendingScene: CityScene | null = null;
  private uploadKey = -1;
  /** A sliced job was cut short: its back buffers' canvas state is unknown (`backSteps` resets it). */
  private backDirty = false;
  /** The tile the sliced job is drawing. */
  private stepTile: Layer | null = null;
  private stage = 1;
  private clockS = 0;
  /** Last bake time (ms) and how many bakes ran (browser checks: a late join bakes once). */
  bakeMs = 0;
  bakeCount = 0;
  /** Story 4.13: drops this view's entry from the texture registry. */
  private readonly unregisterRebuild: () => void;
  /** Story 6.2: one MULTIPLY drop-out disc per streetlight (only the ones out this tick are visible). */
  private readonly lampDark: Phaser.GameObjects.Image[] = [];
  /** Stories 6.2 / 6.4: what the last bake showed (material, weather style, power). */
  private ruinsLook = 0;
  private collapseStyle = -1;
  private powerOut = false;
  /** Story 6.2: lamps out this frame (tests / browser checks). */
  lampsOut = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly map: DistrictMap,
    /** Camera zoom (device px per metre) when the run starts: the bake density (D2). */
    zoomPxPerM: number,
    /** Story 4.12: `?fx=low`, half the fire particles. */
    private readonly lowFx = false,
    /** Story 6.2: the run seed (the server's online), the lamp flicker's key: every phone agrees. */
    private readonly runSeed: () => number = () => 0,
    /** Story 9.24: `controls.json › fx`, the caps of the living rooftops. */
    roofCaps: { readonly maxRoofFans: number; readonly maxRoofPuffs: number } = { maxRoofFans: 0, maxRoofPuffs: 0 },
    /** Story 16.5: a TV's rain (its views are wider); absent on a phone. */
    tvRain?: { readonly rainDrops: number; readonly rainHits: number },
  ) {
    this.dressing = dressingOf(map);
    this.atlas = ensureAtlases(scene, true); // Story 9.14 (B26): the run start, where the photoreal image may replace the code atlas
    // Story 9.2 (B1): the run start decides the Downtown look for the whole run (the materials image is in, or not)
    this.materials = takeCityMaterials();
    if (!this.materials) console.info("city materials: this run draws today's Downtown (the materials image is not loaded yet)");
    // B26: the image wasn't in when this run built its city: this run draws the street props from code (flat police lines)
    if (!this.atlas.frames.has(POLICE_DRUM)) console.info("street props: this run uses the code drawings (the photoreal image is not loaded yet)");
    this.bakePxPerM = bakeDensity(map.widthM, map.heightM, zoomPxPerM);
    const id = instance++;
    const wPx = Math.ceil(map.widthM * this.bakePxPerM);
    const hPx = Math.ceil(map.heightM * this.bakePxPerM);
    for (const [i, r] of tileRects(wPx, hPx).entries()) {
      this.tiles.push(this.layer(`city_static_${id}_${i}`, r.w, r.h, r.x / this.bakePxPerM, r.y / this.bakePxPerM, r.w / this.bakePxPerM, r.h / this.bakePxPerM, STATIC_DEPTH));
    }
    const lw = Math.ceil(map.widthM * LIGHT_PX_PER_M);
    const lh = Math.ceil(map.heightM * LIGHT_PX_PER_M);
    this.light = document.createElement("canvas");
    this.glow = document.createElement("canvas");
    for (const c of [this.light, this.glow]) {
      c.width = lw;
      c.height = lh;
    }

    const glowImg = (sizeM: number, color: number): Phaser.GameObjects.Image =>
      scene.add.image(0, 0, ATLAS_FX, FX_GLOW).setDisplaySize(sizeM, sizeM).setBlendMode(Phaser.BlendModes.ADD).setTint(color).setDepth(DYN_LIGHT_DEPTH).setVisible(false);
    this.flickerPool = glowImg(FLICKER_POOL_M, rgbNum(LAMP));
    this.flickerCore = glowImg(FLICKER_CORE_M, rgbNum(LAMP_GLOW));
    const fl = this.dressing.lamps[this.dressing.flickerLamp];
    if (fl) {
      this.flickerPool.setPosition(fl[0] / MAP_PX_PER_M, fl[1] / MAP_PX_PER_M).setVisible(true);
      this.flickerCore.setPosition(fl[0] / MAP_PX_PER_M, fl[1] / MAP_PX_PER_M).setVisible(true);
    }
    // Story 6.2: the drop-out discs (MULTIPLY: below every character, above the baked street).
    this.dressing.lamps.forEach(([x, y]) => {
      this.lampDark.push(
        scene.add
          .image(x / MAP_PX_PER_M, y / MAP_PX_PER_M, ATLAS_FX, FX_LAMP_DARK)
          .setDisplaySize(2 * LAMP_DARK_R_M, 2 * LAMP_DARK_R_M)
          .setBlendMode(Phaser.BlendModes.MULTIPLY)
          .setDepth(DYN_LIGHT_DEPTH)
          .setVisible(false),
      );
    });
    for (let i = 0; i < 2; i++) this.busBlink.push(glowImg(BLINK_BUS_M, BLINK_COLOR));
    for (let i = 0, n = barrierLampsOf(map); i < n; i++) this.barrierBlink.push(glowImg(BLINK_BARRIER_M, BLINK_COLOR));
    // Story 9.2 (Q3): a broken shop front flickers (still lit) from its break stage until the Ruins light takes over
    const look = takeLookOf(map);
    for (const f of look?.fronts ?? []) {
      const br = look?.glassBreak[f.name];
      if (!br || f.dark) continue;
      const col = this.dressing.shopLight[f.name]?.[0] ?? "255,190,120";
      const { widthM, depthM } = SHOP_FLICKER;
      const img = glowImg(1, rgbNum(col));
      // on the street side of the facade: along x, or (generated cities) along y
      if (f.face === "n" || f.face === "s") img.setPosition(br.x, f.face === "n" ? f.minY + depthM / 2 : f.maxY - depthM / 2).setDisplaySize(widthM, depthM);
      else img.setPosition(f.face === "w" ? f.minX + depthM / 2 : f.maxX - depthM / 2, br.x).setDisplaySize(depthM, widthM);
      this.shopFlicker.push({ img, stage: br.stage });
    }
    this.policeLines = new PoliceLineView(scene);
    this.fireView = new FireView(scene, FIRE_LIGHTS, this.lowFx);
    this.rainView = new RainView(scene, this.lowFx, tvRain?.rainDrops, tvRain?.rainHits);
    this.roofLife = this.materials && look ? new RoofLifeView(scene, look, roofCaps, this.lowFx) : null;
    for (let i = 0; i < 4; i++) {
      // the band's dark edge is its frame's top: rotate it to face each screen edge
      this.vignette.push(scene.add.image(0, 0, ATLAS_FX, FX_VIGNETTE).setDepth(VIGNETTE_DEPTH).setRotation([0, Math.PI, -Math.PI / 2, Math.PI / 2][i] as number));
    }
    // Story 4.13: after a lost graphics context the bake tiles, their base caches and the noise
    // patterns may be empty: bake everything again on the next update (after the atlases, which the
    // registry redraws first). A 2D `contextrestored` on any tile canvas asks for the same.
    this.unregisterRebuild = textureRegistry.register(
      `city_static_${id}`,
      RebuildPhase.bake,
      () => this.invalidateBake(),
      [...this.tiles.flatMap((t) => (t.back && t.over ? [t.canvas, t.base, t.back, t.over] : [t.canvas, t.base])), ...(this.materials?.canvases() ?? [])],
    );
  }

  /** Story 4.13: the next `update` bakes the whole city again (base layer included). */
  invalidateBake(): void {
    resetPatternTiles();
    this.materials?.recut(); // Story 9.2: the material tiles from the kept image
    resetTakeCache(); // review M2: and no pattern made from the lost tiles
    if (this.slicer.active) this.backDirty = true;
    this.slicer.cancel(); // review M3: a half-baked back buffer is dropped; the next update bakes it all at once
    this.uploadKey = -1;
    this.pendingScene = null;
    this.shownBaseKey = null;
    this.shownKey = -1;
  }

  private layer(key: string, wPx: number, hPx: number, xM: number, yM: number, wM: number, hM: number, depth: number): Layer {
    const canvas = document.createElement("canvas");
    canvas.width = wPx;
    canvas.height = hPx;
    const tex = addCanvasTexture(this.scene, key, canvas);
    if (!tex) throw new Error(`texture ${key} exists`);
    const img = this.scene.add.image(xM, yM, key).setOrigin(0, 0).setDisplaySize(wM, hM).setDepth(depth);
    const base = document.createElement("canvas");
    base.width = wPx;
    base.height = hPx;
    let back: HTMLCanvasElement | null = null;
    let over: HTMLCanvasElement | null = null;
    if (this.materials) {
      // Story 9.2 review M3: the sliced stage bake's back buffer; re-review R2-L1: the overlay layer. Their backing
      // stores are made now (run start), not in the first stage change.
      back = document.createElement("canvas");
      over = document.createElement("canvas");
      for (const c of [back, over]) {
        c.width = wPx;
        c.height = hPx;
        c.getContext("2d")?.getImageData(0, 0, 1, 1);
      }
    }
    return { key, canvas, base, back, over, tex, img, x: xM, y: yM };
  }

  /**
   * THE stage entry point: redraws the static layers and the light for the World's decay stage
   * (`world.obstacles` stage, walls and cover, `world.decay.fires`). Costs one bake (tens of ms):
   * on a stage change only, never per frame (`update` does it on its own).
   */
  /** The CityScene one bake of `world` reads (allocates: bake time only). */
  private sceneOf(world: Readonly<World>): CityScene {
    const o = world.obstacles;
    return {
      map: this.map,
      dressing: this.dressing,
      stage: o.stage,
      cover: o.cover,
      walls: o.walls,
      fires: world.decay.fires,
      atlas: this.atlas,
      ruinsLook: ruinsLookAt(world),
      collapseStyle: collapseStyleAt(world),
      powerOut: isPowerOut(world),
      lowFx: this.lowFx,
      carSoot: this.fireView.atlas, // Story 9.17 review H1: car-shaped soot under FI-R's burning cars
      burnt: burntCarsOf(world.decay), // Story 9.2 (Q1, Q2)
      materials: this.materials, // Story 9.2 (PL-A): the approved Downtown when the atlas is in
    };
  }

  /**
   * Story 9.2 review M3: a stage change on the take starts baking the new base into the back buffers over the next
   * frames (`SlicedBake`), the old tile shown meanwhile; false when this change bakes at once instead (the run's
   * first bake, today's look, a lost context, or a change that keeps the base: the glow setting).
   */
  private startSlicedBake(world: Readonly<World>, key: number): boolean {
    if (!this.materials || this.shownKey < 0 || this.shownBaseKey === null) return false;
    const cs = this.sceneOf(world);
    if (!takeApplies(cs)) return false;
    const bk = downtownBaseKey(cs);
    if (bk === this.shownBaseKey) return false;
    this.pendingBaseKey = bk;
    // re-review R1-M1 (A): the new walls and cover are solid now, so they go on screen now: the old base with the new
    // stage's overlay (cars, rubble, cover, police lines), light and dynamic parts, composited and uploaded in this
    // frame (exactly master's stage-change work); only the new ground then bakes over the next frames
    const t0 = performance.now();
    this.drawLights(cs);
    const overlay = overlayPainterOf(cs);
    const gk = glowK();
    for (const t of this.tiles) {
      paintOverLayer(t, cs, this.bakePxPerM, overlay); // R2-L1: the new overlay, drawn once, reused by the composite
      const it = compositeSteps(t, cs, this.bakePxPerM, this.light, this.glow, overlay, gk, true);
      while (!it.next().done);
    }
    this.finishStage(cs, t0);
    this.shownKey = key;
    this.slicer.start({ key, steps: this.stageSteps(cs) });
    this.pendingScene = cs;
    return true;
  }

  /**
   * A sliced stage change as steps: the new base into the back buffers, the swap, the light, then each tile's composite
   * onto its texture canvas (re-review: sliced too; one step under Phaser's canvas renderer, which would draw a half
   * composite). The texture keeps showing the old picture until `finishStage` uploads, in the next frame.
   */
  private *stageSteps(cs: CityScene): Generator<void, void, void> {
    yield* this.backSteps(cs);
    for (const t of this.tiles) {
      const b = t.base;
      t.base = t.back as HTMLCanvasElement;
      t.back = b;
    }
    this.shownBaseKey = this.pendingBaseKey;
    this.drawLights(cs);
    yield;
    const overlay = overlayPainterOf(cs);
    const gk = glowK();
    const whole = this.scene.sys.game.config.renderType === Phaser.CANVAS;
    for (const t of this.tiles) {
      this.stepTile = t;
      const it = compositeSteps(t, cs, this.bakePxPerM, this.light, this.glow, overlay, gk, true); // R2-L1: the layer
      if (whole) while (!it.next().done);
      else yield* it;
      yield;
    }
  }

  /** The new base of every tile, into its back buffer, as steps (the transform and bounds `bakeTiles` uses). */
  private *backSteps(cs: CityScene): Generator<void, void, void> {
    const s = this.bakePxPerM / MAP_PX_PER_M;
    for (const t of this.tiles) {
      this.stepTile = t;
      const back = t.back as HTMLCanvasElement;
      const g = back.getContext("2d") as CanvasRenderingContext2D;
      // a job cut short (a newer stage, a lost context) left its canvas state behind: start from a clean context
      if (this.backDirty) {
        if (typeof g.reset === "function") g.reset();
        else back.width = back.width; // eslint-disable-line no-self-assign -- resets the canvas state where reset() is missing
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, back.width, back.height);
      g.setTransform(s, 0, 0, s, -t.x * this.bakePxPerM, -t.y * this.bakePxPerM);
      const x0 = t.x * MAP_PX_PER_M;
      const y0 = t.y * MAP_PX_PER_M;
      const bd = { x0: x0 - CULL_MARGIN_PX, y0: y0 - CULL_MARGIN_PX, x1: x0 + back.width / s + CULL_MARGIN_PX, y1: y0 + back.height / s + CULL_MARGIN_PX };
      yield* downtownBaseSteps(g, s, cs, bd);
      yield;
    }
    this.backDirty = false;
  }

  private readonly nowMs = (): number => performance.now();

  /** Makes the canvases a sliced change draws on draw what they hold so far (a 1-pixel read), so the slice pays for
   * its own raster. */
  private readonly flushBacks = (): void => {
    const t = this.stepTile; // only the tile being drawn (Story 11.6 review L1: a city has four)
    if (!t) return;
    t.back?.getContext("2d")?.getImageData(0, 0, 1, 1);
    t.base.getContext("2d")?.getImageData(0, 0, 1, 1);
    t.canvas.getContext("2d")?.getImageData(0, 0, 1, 1);
  };

  showStage(world: Readonly<World>): void {
    const t0 = performance.now();
    const cs = this.sceneOf(world);
    this.drawLights(cs);
    this.shownBaseKey = bakeTiles(this.tiles, cs, this.bakePxPerM, this.shownBaseKey, this.light, this.glow, undefined, glowK()).baseKey;
    this.finishStage(cs, t0);
  }

  /** The lightmap and glow of a scene (8 px/m canvases, composited into the tiles). */
  private drawLights(cs: CityScene): void {
    const ls = LIGHT_PX_PER_M / MAP_PX_PER_M;
    for (const [canvas, draw] of [
      [this.light, drawLightmap],
      [this.glow, drawGlow],
    ] as const) {
      const g = canvas.getContext("2d") as CanvasRenderingContext2D;
      g.setTransform(ls, 0, 0, ls, 0, 0);
      draw(g, cs);
    }
  }

  /**
   * The baked tiles are ready: upload them and set the stage's dynamic parts (blinkers, flicker glows, standing police
   * lines, fires) and state. Story 9.2 re-review: the sliced stage change calls it in a frame of its own (the upload).
   */
  private finishStage(cs: CityScene, t0: number): void {
    const stage = cs.stage;
    this.stage = stage;
    // Stories 6.2 / 6.4: the run's material and weather style, the power (all derived from synced state).
    this.ruinsLook = cs.ruinsLook ?? 0;
    this.collapseStyle = cs.collapseStyle ?? -1;
    this.powerOut = !!cs.powerOut;
    const o = { cover: cs.cover };
    for (const t of this.tiles) t.tex.refresh();
    const spots = blinkerSpots(cs);
    this.placeBlinkers(this.busBlink, spots.bus);
    this.placeBlinkers(this.barrierBlink, spots.barrier);
    for (const s of this.shopFlicker) s.img.setVisible(shopFlickerOn(stage, s.stage, this.powerOut, takeApplies(cs)));
    // Story 9.14 (AC 4): a standing line's blinkers glow on its drums' lamps, just over the drum pictures
    for (let i = 0; i < this.barrierBlink.length; i++) {
      const y = spots.barrierStand[i] ?? -1;
      (this.barrierBlink[i] as Phaser.GameObjects.Image).setDepth(y >= 0 ? standDepth(y) + BLINK_OVER_STAND : DYN_LIGHT_DEPTH);
    }
    this.policeLines.show(policePieces(cs, this.policeScratch));
    this.roofLife?.setStage(stage, this.powerOut); // Story 9.24: with the light, before a caved corner's hole lands
    // Story 4.12: the particle fires follow the bake's fires; flames on the car follow its facing.
    // Story 9.17 (B3): and its box (FI-R lays its flames on the car's own cabin, engine, tyres and fuel pool).
    this.fireView.setFires(cs.fires, (f, out) => {
      const car = o.cover.find((c) => c.name === f.target);
      if (!car) return null;
      const w = car.maxX - car.minX;
      const h = car.maxY - car.minY;
      const front = carStyle(this.dressing, car.name, w, h).front;
      out.angle = front === "right" ? 0 : front === "down" ? Math.PI / 2 : front === "left" ? Math.PI : -Math.PI / 2;
      const along = front === "right" || front === "left";
      out.len = along ? w : h;
      out.wid = along ? h : w;
      out.cx = (car.minX + car.maxX) / 2;
      out.cy = (car.minY + car.maxY) / 2;
      return out;
    });
    this.bakeMs = performance.now() - t0;
    this.bakeCount++;
  }

  private placeBlinkers(imgs: Phaser.GameObjects.Image[], spots: [number, number][]): void {
    for (let i = 0; i < imgs.length; i++) {
      const p = spots[i];
      const img = imgs[i] as Phaser.GameObjects.Image;
      if (p) img.setPosition(p[0] / MAP_PX_PER_M, p[1] / MAP_PX_PER_M).setVisible(true);
      else img.setVisible(false);
    }
  }

  /**
   * Once per frame: redraws the static layers if the obstacles changed (one compare), then animates
   * the lights, rain and vignette for the camera view (metres). `dtS` = 0 while the run is paused.
   * `synced` = false until an online World has its first server state (nothing is drawn before).
   */
  /**
   * Story 6.10 (P1): the power failure's flicker this frame (−1: none; 0: lamps on; 1: lamps out),
   * set by the Game scene from `EventView.powerFlicker()` before `update`.
   */
  powerFlicker: -1 | 0 | 1 = -1;

  update(world: Readonly<World>, viewX: number, viewY: number, viewW: number, viewH: number, dtS: number, synced = true): void {
    // Review L (late join): online, wait for the first server state (it carries the decay stage)
    // instead of baking stage 1 and baking again a moment later.
    if (!synced && this.shownKey < 0) return;
    const o = world.obstacles;
    // Story 10.1 (B5): the Light glow setting re-bakes the overlay once on change (the cached tile base is kept).
    const fx = fxSettings(); // Story 9.6: the effects read their settings through fxQuality
    const key = staticKey(o.stage, o.version, world.decay.fires.length, lookKey(ruinsLookAt(world), collapseStyleAt(world))) * 4 + GLOW_KEY[fx.glow];
    // Story 15.5: a Firefighter put a car fire out in the middle of a wave. Its flames go now; nothing else of the picture is
    // worked out again (tens of ms), or, where the ground shows the fire's light, at the next build phase.
    const rest = staticKey(o.stage, o.version, 0, lookKey(ruinsLookAt(world), collapseStyleAt(world))) * 4 + GLOW_KEY[fx.glow];
    const burn = world.decay.fires.length;
    if (this.fireView.dieS === 0) this.fireView.dieS = coldStatsOf(world.balance)?.dieS ?? 0;
    if (onlyFiresOut(key, this.shownKey, rest, this.shownRest, burn, this.shownFires)) {
      this.fireView.putOut(world.decay.fires);
      this.shownKey = key;
      this.slicer.rekey(key); // a ground still baking, or baked and not yet uploaded, goes on
      if (this.uploadKey >= 0) this.uploadKey = key;
      this.shownFires = burn;
      this.groundStale = !this.fireView.atlas || collapseStyleAt(world) === STYLE_FLOOD;
    }
    if (this.groundStale && world.run.phase === "build" && !this.slicer.active) this.shownKey = -1;
    // re-review: a finished sliced change uploads in a frame of its own (no other bake work in it)
    const nowMs = performance.now();
    if (this.uploadKey >= 0 && this.pendingScene) {
      // the new ground is composited: upload it (the stage's dynamic parts are already set since the change frame)
      if (this.uploadKey === this.shownKey) {
        for (const t of this.tiles) t.tex.refresh();
        this.bakeMs = performance.now() - nowMs;
        this.bakeCount++;
      }
      this.uploadKey = -1;
      this.pendingScene = null;
    }
    if (key !== this.shownKey && key !== this.slicer.key) {
      // Story 9.2 review M3: the take's stage change bakes over the next frames; anything else at once (as on master)
      if (this.slicer.active) this.backDirty = true; // replaced (below) or dropped
      if (!this.startSlicedBake(world, key)) {
        this.slicer.cancel();
        this.shownKey = key;
        this.showStage(world);
      }
      this.shownRest = rest;
      this.shownFires = burn;
      this.groundStale = false;
    }
    if (this.slicer.active && this.slicer.pump(SLICE_BUDGET_MS, this.nowMs, this.flushBacks)) {
      this.uploadKey = this.slicer.lastKey; // the last step landed: the upload is next frame's first thing
    }
    this.clockS += dtS;
    const t = this.clockS;
    const on = hash(Math.floor(t * FLICKER_HZ)) > FLICKER_ON;
    // Story 6.4 (F1): the broken lamp is dark too once the power is out.
    const lampsOn = !this.powerOut;
    if (this.flickerPool.visible !== lampsOn && this.dressing.flickerLamp >= 0) {
      this.flickerPool.setVisible(lampsOn);
      this.flickerCore.setVisible(lampsOn);
    }
    const pf = this.powerFlicker;
    const gk = glowK(); // Story 10.1 (B5): the additive lamp and blinker glows
    this.flickerPool.setAlpha(gk * (pf === 1 ? 0.02 : pf === 0 ? 0.18 : on ? 0.18 : 0.02));
    this.flickerCore.setAlpha(gk * (pf === 1 ? 0.04 : pf === 0 ? 0.5 : on ? 0.5 : 0.04));
    this.updateLampFlicker(world);
    const bus = gk * (Math.sin(t * 2 * Math.PI * BLINK_BUS_HZ) > 0 ? 0.55 : 0);
    for (const b of this.busBlink) b.setAlpha(bus);
    for (let i = 0; i < this.shopFlicker.length; i++) {
      const sf = this.shopFlicker[i] as { img: Phaser.GameObjects.Image };
      if (!sf.img.visible) continue;
      const lit = pf === 1 ? false : hash(Math.floor(t * SHOP_FLICKER.hz) * 7 + i * 131) > SHOP_FLICKER.onAbove;
      sf.img.setAlpha(gk * (lit ? SHOP_FLICKER.alphaOn : SHOP_FLICKER.alphaOff));
    }
    const bar = Math.sin(t * 4 + 1) > 0 ? 0.45 : 0.1;
    // Each barrier's two lamps alternate (spots come in pairs per barrier).
    for (let i = 0; i < this.barrierBlink.length; i++) (this.barrierBlink[i] as Phaser.GameObjects.Image).setAlpha(gk * (i % 2 === 0 ? bar : 0.55 - bar));
    // Story 9.17 (B4): the fire ring / FI-R heat line live in FireView; the damage tick stays the clock.
    this.fireView.update(dtS, t, viewX, viewY, viewW, viewH, this.scene.cameras.main.zoom, damageTickPulse(t, world.balance.decay.fire.pulseS));

    // Story 6.4: CO3 ash replaces the rain (`?fx=low` half), CO4 flood rains harder. Other stages and styles: the
    // stage's rain. Story 9.20: drawn by RainView at street level (B1).
    if (!this.weatherPerView) this.weather(world, viewX, viewY, viewW, viewH);
    this.roofLife?.update(this.runSeed(), viewX, viewY, viewW, viewH, dtS); // Story 9.24
    if (!this.weatherPerView) this.placeVignette(viewX, viewY, viewW, viewH);
  }

  /** Story 16.5: a TV calls `weather` and `placeVignette` itself, for each view right before it is drawn. */
  weatherPerView = false;

  /** The rain (or the ash) over this rectangle (m); `clip`: only what falls in there is drawn. */
  weather(world: Readonly<World>, viewX: number, viewY: number, viewW: number, viewH: number, clip: { x: number; y: number; width: number; height: number } | null = null): void {
    const ash = this.stage >= 5 && this.collapseStyle === STYLE_ASH;
    const level = ash ? 0 : nightAt(this.stage).rain * (this.stage >= 5 && this.collapseStyle === STYLE_FLOOD ? FLOOD_RAIN_K : 1);
    this.rainView.update(world, ash, level, world.balance.decay.collapse.maxAshFlakes, this.clockS, viewX, viewY, viewW, viewH, clip);
  }

  /** The dark edges of the screen that shows this rectangle (m). */
  placeVignette(viewX: number, viewY: number, viewW: number, viewH: number): void {
    const band = Math.min(viewW, viewH) * VIGNETTE_BAND;
    const [top, bottom, left, right] = this.vignette as [Phaser.GameObjects.Image, Phaser.GameObjects.Image, Phaser.GameObjects.Image, Phaser.GameObjects.Image];
    top.setPosition(viewX + viewW / 2, viewY + band / 2).setDisplaySize(viewW, band);
    bottom.setPosition(viewX + viewW / 2, viewY + viewH - band / 2).setDisplaySize(viewW, band);
    left.setPosition(viewX + band / 2, viewY + viewH / 2).setDisplaySize(viewH, band);
    right.setPosition(viewX + viewW - band / 2, viewY + viewH / 2).setDisplaySize(viewH, band);
  }

  /**
   * Story 6.2 (F6, D7): at stage 4, while the power is on and no blackout is drawn, each lamp whose
   * `lampOutAt(run seed, lamp, World tick)` is true shows its drop-out disc (the broken lamp keeps its
   * own fast flicker). The World tick is the server's online, so every phone agrees.
   */
  private updateLampFlicker(world: Readonly<World>): void {
    const active = this.stage === 4 && !this.powerOut && !isBlackout(world as World);
    const cfg = world.balance.decay.ruins;
    const seed = this.runSeed();
    // Story 6.10 (P1): the power failure's 2 s flicker drives every lamp together (any stage; keyed off
    // the server's phase tick, so every phone flickers in step), then the blackout takes over.
    const power = this.powerFlicker;
    let out = 0;
    for (let i = 0; i < this.lampDark.length; i++) {
      const img = this.lampDark[i] as Phaser.GameObjects.Image;
      const show = power >= 0 ? power === 1 && !this.powerOut : active && i !== this.dressing.flickerLamp && lampOutAt(seed, i, world.tick, cfg);
      if (show) out++;
      if (img.visible !== show) img.setVisible(show);
    }
    this.lampsOut = out;
  }

  destroy(): void {
    this.unregisterRebuild();
    for (const l of this.tiles) {
      l.img.destroy();
      this.scene.textures.remove(l.key);
      releaseCanvas(l.canvas);
      releaseCanvas(l.base);
      if (l.back) releaseCanvas(l.back);
      if (l.over) releaseCanvas(l.over);
    }
    releaseCanvas(this.light);
    releaseCanvas(this.glow);
    this.tiles.length = 0;
    this.slicer.cancel();
    this.fireView.destroy();
    this.policeLines.destroy();
    releaseShadowStamps(); // review L1
    resetTakeCache(); // Story 9.2 review M2: the take's patterns and last canvas go with the view
    for (const img of [this.flickerPool, this.flickerCore, ...this.lampDark, ...this.busBlink, ...this.barrierBlink, ...this.vignette, ...this.shopFlicker.map((s) => s.img)]) img.destroy();
    this.rainView.destroy();
    this.roofLife?.destroy();
  }
}
