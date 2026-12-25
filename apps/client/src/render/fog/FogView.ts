import type * as Phaser from "phaser";
import { collapseStyleAt, isBlackout, type World } from "@topdown/shared";
import { RebuildPhase, textureRegistry, type RestorableCanvas } from "../gfx/textureRegistry";
import { STAMP_CONE, type DarknessPlan } from "../darkness/darknessPlan";
import { STAMP_PX, coneStampFor, lightStamps, type LightStampSet } from "../darkness/lightStamps";
import { DARKNESS_DEPTH } from "../darkness/aboveDark";
import type { ScreenFog } from "./screenFog";
import { fogSetting } from "../fx/fxQuality";
import { rgbNumber, type GlLayer } from "../darkness/glLayer";
import { refreshMirror } from "../city/canvasTexture";
import type { Lookers } from "../split/lookers";

/**
 * Story 10.1 (B4, AC 2): the drifting fog texture is drawn at Fog detail "full" (and not with `?fx=low`). This is the
 * ONLY thing the setting changes: the ring, the radius and what the fog hides (`ScreenFog`) never read it.
 */
export function fogNoiseOn(lowFx: boolean, fog: "full" | "plain"): boolean {
  return !lowFx && fog === "full";
}

/**
 * Story 6.4 (AC 6; D7, D8): the Collapse fog's LOOK (the hiding rule is `ScreenFog` / the shared
 * `fogVisibility`; nothing here changes what is visible: F5). The style comes from `collapseStyleAt`
 * (CO1 haze, CO2 fog bank, CO3 ash, CO4 flood; colours from `docs/art/epic-6/src/main2.js › fogLayer`).
 *
 * - While 6.3's darkness is drawn (every stage-5 wave and build phase): the fog is painted INTO the
 *   darkness texture (`DarknessView.fog`, no second full-screen pass): a ring mask round the camera's
 *   survivor (transparent inside `clearM`, opaque from `radiusM`), the style colour, CO2's two drifting
 *   noise layers (`?fx=low`: plain haze), and every survivor's beam cut out of it (beams see through).
 * - Otherwise (a Fog wave with the lights on, Story 14.1; a TV: `alone`): ring geometry covering only the
 *   area beyond `clearM` (concentric bands; never a full-screen quad: the 4.9 review's −40 % FPS).
 *
 * Every canvas it draws from is registered for repaint (brief 20).
 */
export interface FogStyleLook {
  readonly rgb: string;
  /** Opacity at and beyond the fog radius. */
  readonly alpha: number;
  readonly noise: boolean;
}
export const FOG_LOOKS: readonly FogStyleLook[] = [
  { rgb: "30,35,45", alpha: 0.9, noise: false }, // CO1 haze
  { rgb: "44,50,60", alpha: 0.86, noise: true }, // CO2 fog bank
  { rgb: "40,33,28", alpha: 0.9, noise: false }, // CO3 ash (brown smoke)
  { rgb: "70,78,90", alpha: 0.8, noise: false }, // CO4 flood (low white fog)
];
/** Geometry fallback: depth just under the darkness (above zombies, under every above-dark slot). */
export const FOG_DEPTH = DARKNESS_DEPTH - 0.05;
/** Geometry fallback: fade bands between clear and radius, and how far the outer band reaches (m). */
const FOG_BANDS = 8;
const FOG_OUTER_M = 40;
/** Ring mask resolution (px) and the fog-bank noise tile (px) and its size on the ground (m). */
const RING_PX = 256;
const NOISE_PX = 128;
const NOISE_TILE_M = 6;
const NOISE_ALPHA = [0.45, 0.3] as const;
const NOISE_SPEED_MPS = [0.35, 0.55] as const;

/** Tileable value noise (fbm, the lab's `buildFogTex`), alpha only, into `c`. */
function paintNoise(g: CanvasRenderingContext2D, S: number): void {
  const hash = (n: number): number => {
    const s = Math.sin(n) * 43758.5453;
    return s - Math.floor(s);
  };
  const P = 4; // lattice cells per tile (wraps: tileable)
  const vn = (x: number, y: number, o: number): number => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    const per = P << o;
    const h = (a: number, b: number): number => hash((((a % per) + per) % per) * 127.1 + (((b % per) + per) % per) * 311.7 + o * 74.7);
    const a0 = h(xi, yi) + (h(xi + 1, yi) - h(xi, yi)) * u;
    const a1 = h(xi, yi + 1) + (h(xi + 1, yi + 1) - h(xi, yi + 1)) * u;
    return a0 + (a1 - a0) * v;
  };
  const im = g.createImageData(S, S);
  const d = im.data;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      let a = 0;
      let amp = 0.5;
      for (let o = 0; o < 3; o++) {
        a += amp * vn((x / S) * (P << o), (y / S) * (P << o), o);
        amp *= 0.5;
      }
      const i = (y * S + x) * 4;
      d[i] = d[i + 1] = d[i + 2] = 255;
      d[i + 3] = Math.max(0, Math.min(1, (a / 0.875 - 0.25) * 1.9)) * 255;
    }
  }
  g.putImageData(im, 0, 0);
}

/**
 * The ring mask: alpha 0 inside `inner` (share of the radius), linear to 1 at the edge, 1 in the corners. Story 10.2
 * (T3 L1): drawn in the style's colour (`rgb`), so the fog canvas needs no colour pass (`source-in`) afterwards.
 */
function paintRing(g: CanvasRenderingContext2D, S: number, inner: number, rgb = "255,255,255"): void {
  g.clearRect(0, 0, S, S);
  const gr = g.createRadialGradient(S / 2, S / 2, (S / 2) * inner, S / 2, S / 2, S / 2);
  gr.addColorStop(0, `rgba(${rgb},0)`);
  gr.addColorStop(1, `rgba(${rgb},1)`);
  g.fillStyle = gr;
  g.fillRect(0, 0, S, S);
}

/** Story 16.5: the hole one survivor makes in the fog: what `paintRing` leaves clear (alpha 1 inside `inner`, 0 at the edge). */
function paintHole(g: CanvasRenderingContext2D, S: number, inner: number): void {
  g.clearRect(0, 0, S, S);
  const gr = g.createRadialGradient(S / 2, S / 2, (S / 2) * inner, S / 2, S / 2, S / 2);
  gr.addColorStop(0, "rgba(255,255,255,1)");
  gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, S, S);
}

export class FogView {
  /** Story 16.5 (a TV): the survivors who clear the fog in the view painted next; null (a phone): the one viewer. */
  lookers: Lookers | null = null;
  /** Story 16.5: a TV's fog with the lights on (a Fog wave): painted by the darkness layer without any darkness, for one ring per survivor. */
  alone = false;
  private hole: HTMLCanvasElement | null = null;
  private holeInner = -1;
  private unregisterHole: (() => void) | null = null;
  private readonly stamps: LightStampSet;
  private readonly noise: HTMLCanvasElement;
  private readonly ring: HTMLCanvasElement;
  private ringInner = -1;
  /** Story 10.2 L1: the style the ring was painted in (−1: none yet). */
  private ringStyle = -1;
  private fogCanvas: HTMLCanvasElement | null = null;
  private noisePattern: CanvasPattern | null = null;
  /**
   * Story 10.2 (T3 L2): the noise tile pre-scaled to its size on the darkness canvas (`NOISE_TILE_M` × k px, made once
   * per k with the wrapping pattern fill, so no seam), so the two noise passes per frame are translate-only pattern
   * fills instead of resampling the 128 px tile over the whole canvas. `tilePx` 0 = remake.
   */
  private readonly tile: HTMLCanvasElement;
  private tilePx = 0;
  private readonly geo: Phaser.GameObjects.Graphics;
  private geoKey = "";
  private readonly unregister: () => void;
  private style = 0;
  private t = 0;
  /** This frame the fog rides in the darkness texture. */
  inDarkness = false;
  /** Counters (tests, the perf overlay): paints into the darkness, geometry redraws. */
  darkPaints = 0;
  geometryDraws = 0;
  private plan: DarknessPlan | null = null;
  private colourFill: string[];
  /** Story 10.2 (B8): the styles' colours as 0xRRGGBB for the GPU path. */
  private readonly colourRgb: number[];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly fog: ScreenFog,
    private readonly lowFx: boolean,
    private readonly makeCanvas: () => HTMLCanvasElement = () => document.createElement("canvas"),
  ) {
    this.stamps = lightStamps(makeCanvas);
    this.noise = makeCanvas();
    this.noise.width = this.noise.height = NOISE_PX;
    this.ring = makeCanvas();
    this.ring.width = this.ring.height = RING_PX;
    this.tile = makeCanvas();
    const repaint = (): void => {
      const g = this.noise.getContext("2d");
      if (g) paintNoise(g, NOISE_PX);
      this.noisePattern = null;
      this.tilePx = 0;
      this.ringInner = -1;
      this.ringStyle = -1;
    };
    repaint();
    this.unregister = textureRegistry.register("fx_fog_noise", RebuildPhase.cache, repaint, [this.noise as unknown as RestorableCanvas, this.ring as unknown as RestorableCanvas, this.tile as unknown as RestorableCanvas]);
    this.colourFill = FOG_LOOKS.map((l) => `rgb(${l.rgb})`);
    this.colourRgb = FOG_LOOKS.map((l) => rgbNumber(l.rgb));
    this.geo = scene.add.graphics().setDepth(FOG_DEPTH).setVisible(false);
  }

  /** Once per frame after `ScreenFog.update` and before the darkness paints (`plan` = this frame's stamps). */
  update(world: World, plan: DarknessPlan, dtS: number): void {
    this.t += dtS;
    this.plan = plan;
    const on = this.fog.on;
    const style = Math.max(0, collapseStyleAt(world));
    this.style = style;
    this.inDarkness = on && isBlackout(world);
    this.alone = on && !this.inDarkness && this.lookers !== null;
    const geo = on && !this.inDarkness && !this.alone;
    if (!geo) {
      if (this.geo.visible) this.geo.setVisible(false);
      return;
    }
    const r = this.fog.radii;
    const key = `${r.clearM}|${r.radiusM}|${style}`;
    if (key !== this.geoKey) {
      this.geoKey = key;
      this.drawGeometry(r.clearM, r.radiusM, FOG_LOOKS[style] as FogStyleLook);
    }
    this.geo.setPosition(this.fog.viewerX, this.fog.viewerY).setAlpha(1 - this.fog.lift); // Story 12.3: the fog lifts
    if (!this.geo.visible) this.geo.setVisible(true);
  }

  /** Bands from `clearM` out: nothing is drawn inside the clear circle (fill rate; F5: look only). */
  private drawGeometry(clearM: number, radiusM: number, look: FogStyleLook): void {
    this.geometryDraws++;
    const g = this.geo;
    g.clear();
    const col = look.rgb.split(",").reduce((a, v) => (a << 8) | Number(v), 0);
    const step = (radiusM - clearM) / FOG_BANDS;
    for (let i = 0; i < FOG_BANDS; i++) {
      g.lineStyle(step, col, (look.alpha * (i + 0.5)) / FOG_BANDS);
      g.strokeCircle(0, 0, clearM + step * (i + 0.5));
    }
    g.lineStyle(FOG_OUTER_M, col, look.alpha);
    g.strokeCircle(0, 0, radiusM + FOG_OUTER_M / 2);
  }

  /**
   * Called by `DarknessView.paint` after the light stamps, before the warm tints: the fog for this
   * frame composited into the darkness canvas `g` (w × h px; k px per m; (vx, vy) the canvas origin).
   */
  paintInto(g: CanvasRenderingContext2D, w: number, h: number, k: number, vx: number, vy: number): void {
    if (!this.inDarkness && !this.alone) return;
    const look = FOG_LOOKS[this.style] as FogStyleLook;
    let fc = this.fogCanvas;
    if (!fc || fc.width !== w || fc.height !== h) {
      fc = this.fogCanvas ?? this.makeCanvas();
      fc.width = w;
      fc.height = h;
      this.fogCanvas = fc;
    }
    const f = fc.getContext("2d");
    if (!f) return;
    this.darkPaints++;
    const r = this.fog.radii;
    const inner = r.clearM / r.radiusM;
    const l = this.lookers;
    if (!l && (inner !== this.ringInner || this.style !== this.ringStyle)) {
      const rg = this.ring.getContext("2d");
      if (rg) paintRing(rg, RING_PX, inner, look.rgb);
      this.ringInner = inner;
      this.ringStyle = this.style;
    }
    f.setTransform(1, 0, 0, 1, 0, 0);
    f.globalAlpha = 1;
    if (l) {
      const hole = this.holeFor(inner);
      f.globalCompositeOperation = "copy";
      f.fillStyle = this.colourFill[this.style] as string;
      f.fillRect(0, 0, w, h);
      f.globalCompositeOperation = "destination-out";
      const R = r.radiusM * k;
      for (let i = 0; i < l.n; i++) {
        f.globalAlpha = l.k[i] as number;
        f.drawImage(hole, ((l.x[i] as number) - vx) * k - R, ((l.y[i] as number) - vy) * k - R, 2 * R, 2 * R);
      }
      f.globalAlpha = 1;
    } else {
    // The mask, already in the style's colour (10.2 L1): the ring stamp at the viewer drawn with "copy" (it replaces
    // the whole canvas: transparent outside its square, so no clearRect pass), then opaque everywhere outside it.
    const cx = (this.fog.viewerX - vx) * k;
    const cy = (this.fog.viewerY - vy) * k;
    const R = r.radiusM * k;
    f.globalCompositeOperation = "copy";
    f.drawImage(this.ring, cx - R, cy - R, 2 * R, 2 * R);
    f.globalCompositeOperation = "source-over";
    f.fillStyle = this.colourFill[this.style] as string;
    f.fillRect(0, 0, w, Math.max(0, cy - R));
    f.fillRect(0, cy + R, w, Math.max(0, h - cy - R));
    f.fillRect(0, cy - R, Math.max(0, cx - R), 2 * R);
    f.fillRect(cx + R, cy - R, Math.max(0, w - cx - R), 2 * R);
    }
    // CO2: two drifting noise layers thin the mask (`?fx=low`: plain haze).
    if (look.noise && !this.alone && fogNoiseOn(this.lowFx, fogSetting())) {
      const tp = Math.max(8, Math.round(NOISE_TILE_M * k));
      if (tp !== this.tilePx) this.makeTile(tp);
      const pat = this.noisePattern;
      if (pat) {
        f.globalCompositeOperation = "destination-out"; // the noise thins the fog into drifting wisps
        f.fillStyle = pat;
        for (let L = 0; L < 2; L++) {
          const ox = (((this.t * (NOISE_SPEED_MPS[L] as number) - vx) * k) % tp) + L * 37;
          const oy = (((this.t * 0.12 - vy) * k) % tp) + L * 53;
          f.setTransform(1, 0, 0, 1, ox, oy);
          f.globalAlpha = NOISE_ALPHA[L] as number;
          f.fillRect(-ox - tp, -oy - tp, w + 2 * tp, h + 2 * tp);
        }
        f.setTransform(1, 0, 0, 1, 0, 0);
        f.globalAlpha = 1;
      }
    }
    // (10.2 L1: no colour pass — the mask is drawn in the colour, and destination-out keeps the colour.)
    // Beams see through the fog (D2): every survivor's cone stamp erased (the plan's cones). With the lights on there are none.
    const plan = this.alone ? null : this.plan;
    if (plan) {
      f.globalCompositeOperation = "destination-out";
      for (let i = 0; i < plan.count; i++) {
        if (plan.kind[i] !== STAMP_CONE) continue;
        const c = coneStampFor(this.stamps.hard, plan.coneDeg[i] as number);
        const sc = ((plan.radius[i] as number) / (STAMP_PX - c.ax)) * k;
        const a = plan.angle[i] as number;
        const cos = Math.cos(a) * sc;
        const sin = Math.sin(a) * sc;
        f.globalAlpha = 1;
        f.setTransform(cos, sin, -sin, cos, ((plan.x[i] as number) - vx) * k, ((plan.y[i] as number) - vy) * k);
        f.drawImage(c.canvas, -c.ax, -c.ay);
      }
      f.setTransform(1, 0, 0, 1, 0, 0);
    }
    f.globalCompositeOperation = "source-over";
    f.globalAlpha = 1;
    // Into the darkness canvas.
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = "source-over";
    g.globalAlpha = look.alpha * (1 - this.fog.lift); // Story 12.3: the fog lifts
    g.drawImage(fc, 0, 0);
    g.globalAlpha = 1;
  }

  /** The hole's picture for today's clear radius (made on a TV only). */
  private holeFor(inner: number): HTMLCanvasElement {
    let c = this.hole;
    if (!c) {
      c = this.hole = this.makeCanvas();
      c.width = c.height = RING_PX;
      this.unregisterHole = textureRegistry.register("fx_fog_hole", RebuildPhase.cache, () => (this.holeInner = -1), [c as unknown as RestorableCanvas]);
    }
    if (inner !== this.holeInner) {
      const g = c.getContext("2d");
      if (g) paintHole(g, RING_PX, inner);
      this.holeInner = inner;
      refreshMirror(this.scene, c);
    }
    return c;
  }

  /** L2: the tile at `tp` px (the 128 px noise through its own wrapping pattern: seamless) and its pattern. */
  private makeTile(tp: number): void {
    this.tilePx = tp;
    this.tile.width = this.tile.height = tp;
    const t = this.tile.getContext("2d");
    const src = t?.createPattern(this.noise, "repeat");
    if (!t || !src) {
      this.noisePattern = null;
      return;
    }
    const sc = tp / NOISE_PX;
    t.setTransform(sc, 0, 0, sc, 0, 0);
    t.fillStyle = src;
    t.fillRect(0, 0, NOISE_PX, NOISE_PX);
    t.setTransform(1, 0, 0, 1, 0, 0);
    this.noisePattern = t.createPattern(this.tile, "repeat");
  }

  /**
   * Story 10.2 (B8): `paintInto` on the GPU — the same mask (the ring stamp in the style's colour, opaque outside its
   * square), CO2's two drifting noise layers cut out, every beam cut out, built in `scratch` and drawn into `target` at
   * the style's alpha. Nothing changes what the fog hides (F5).
   */
  paintGl(target: GlLayer, scratch: () => GlLayer | null, w: number, h: number, k: number, vx: number, vy: number): void {
    if (!this.inDarkness && !this.alone) return;
    const f = scratch();
    if (!f) return;
    // the scratch layer may be smaller than the target (FOG_GL_RES): draw in its pixels
    k *= f.w / w;
    w = f.w;
    h = f.h;
    const look = FOG_LOOKS[this.style] as FogStyleLook;
    this.darkPaints++;
    const r = this.fog.radii;
    const inner = r.clearM / r.radiusM;
    const l = this.lookers;
    if (!l && (inner !== this.ringInner || this.style !== this.ringStyle)) {
      const rg = this.ring.getContext("2d");
      if (rg) paintRing(rg, RING_PX, inner, look.rgb);
      this.ringInner = inner;
      this.ringStyle = this.style;
      refreshMirror(this.scene, this.ring); // the GPU copy of the ring follows
    }
    const rgb = this.colourRgb[this.style] as number;
    const cx = (this.fog.viewerX - vx) * k;
    const cy = (this.fog.viewerY - vy) * k;
    const R = r.radiusM * k;
    f.clear();
    if (l) {
      const hole = this.holeFor(inner);
      f.fill(rgb, 1, 0, 0, w, h);
      for (let i = 0; i < l.n; i++) f.stamp(hole, ((l.x[i] as number) - vx) * k - R, ((l.y[i] as number) - vy) * k - R, (2 * R) / RING_PX, (2 * R) / RING_PX, 0, 0, 0, l.k[i] as number, true);
    } else {
      f.stamp(this.ring, cx - R, cy - R, (2 * R) / RING_PX, (2 * R) / RING_PX, 0, 0, 0, 1, false);
      if (cy - R > 0) f.fill(rgb, 1, 0, 0, w, cy - R);
      if (h - cy - R > 0) f.fill(rgb, 1, 0, cy + R, w, h - cy - R);
      if (cx - R > 0) f.fill(rgb, 1, 0, cy - R, cx - R, 2 * R);
      if (w - cx - R > 0) f.fill(rgb, 1, cx + R, cy - R, w - cx - R, 2 * R);
    }
    if (look.noise && !this.alone && fogNoiseOn(this.lowFx, fogSetting())) {
      const tp = Math.max(8, Math.round(NOISE_TILE_M * k));
      for (let L = 0; L < 2; L++) {
        const ox = (((this.t * (NOISE_SPEED_MPS[L] as number) - vx) * k) % tp) + L * 37;
        const oy = (((this.t * 0.12 - vy) * k) % tp) + L * 53;
        f.tile(this.noise, tp / NOISE_PX, ox, oy, NOISE_ALPHA[L] as number, true);
      }
    }
    const plan = this.alone ? null : this.plan;
    if (plan) {
      for (let i = 0; i < plan.count; i++) {
        if (plan.kind[i] !== STAMP_CONE) continue;
        const c = coneStampFor(this.stamps.hard, plan.coneDeg[i] as number);
        const sc = ((plan.radius[i] as number) / (STAMP_PX - c.ax)) * k;
        f.stamp(c.canvas, ((plan.x[i] as number) - vx) * k, ((plan.y[i] as number) - vy) * k, sc, sc, plan.angle[i] as number, c.ax, c.ay, 1, true);
      }
    }
    target.layer(f, look.alpha * (1 - this.fog.lift)); // Story 12.3: the fog lifts
  }

  destroy(): void {
    this.unregister();
    this.unregisterHole?.();
    if (this.hole) this.hole.width = this.hole.height = 0;
    this.hole = null;
    this.geo.destroy();
    if (this.fogCanvas) {
      this.fogCanvas.width = 0;
      this.fogCanvas.height = 0;
    }
    this.fogCanvas = null;
  }
}
