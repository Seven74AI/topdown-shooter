/**
 * Story 9.2 proposal: the shared render path of the page. Every still is made the way `CityView` bakes a stage
 * (`bakeTiles`: base + overlay, then the 8 px/m lightmap MULTIPLIED and the glow ADDED), so "Now" and the takes get
 * the game's own night per stage. On top, the layers the game draws above the bake (standing police lines, car fire,
 * rain, Ruins lamp drop-outs, the stage-5 blackout and fog) are approximated here, and said so on the page.
 */
import streetPropsUrl from "../../../../apps/client/src/render/city/streetProps.webp";
import { imageAtlas, type AtlasCanvas } from "../../../../apps/client/src/render/city/spriteAtlas";
import { drawBase, drawOverlay, drawLightmap, drawGlow, policePieces, type CityScene } from "../../../../apps/client/src/render/city/drawCity";
import { MAP_PX_PER_M } from "../../../../apps/client/src/render/city/dressing";
import { DARK_LOOKS, LAMP, nightAt } from "../../../../apps/client/src/render/city/palette";
import { H_M, MAP, W_M, balanceNow, cityScene, stageWorld, view } from "./world";

export type G = CanvasRenderingContext2D;
/** `render/fog/FogView.ts › FOG_LOOKS` (copied: that module pulls Phaser-side code): CO1 haze, CO2 fog bank, CO3 ash, CO4 flood. */
export const FOG_LOOKS = [
  { rgb: "30,35,45", alpha: 0.9 },
  { rgb: "44,50,60", alpha: 0.86 },
  { rgb: "40,33,28", alpha: 0.9 },
  { rgb: "70,78,90", alpha: 0.8 },
] as const;
export interface Region {
  x0: number;
  y0: number;
  w: number;
  h: number;
}
export const WHOLE: Region = { x0: 0, y0: 0, w: W_M, h: H_M };
export const make = (w: number, h: number): HTMLCanvasElement => {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
};

let atlas: AtlasCanvas | null = null;
/** The approved 9.14 street props (the game's own `streetProps.webp` + its frame JSON, `imageAtlas`). */
export async function loadStreetAtlas(): Promise<AtlasCanvas> {
  if (atlas) return atlas;
  const img = new Image();
  img.src = streetPropsUrl;
  await img.decode();
  atlas = imageAtlas(img);
  return atlas;
}
export const streetAtlas = (): AtlasCanvas => {
  if (!atlas) throw new Error("street atlas not loaded");
  return atlas;
};

/** The game's light for a scene (the 8 px/m lightmap and glow, `drawLightmap` / `drawGlow`). Cached per stage + look. */
const lightCache = new Map<string, { light: HTMLCanvasElement; glow: HTMLCanvasElement }>();
export function lightOf(cs: CityScene, key: string): { light: HTMLCanvasElement; glow: HTMLCanvasElement } {
  let l = lightCache.get(key);
  if (l) return l;
  const L = 8;
  const light = make(W_M * L, H_M * L);
  const glow = make(W_M * L, H_M * L);
  for (const [c, fn] of [
    [light, drawLightmap],
    [glow, drawGlow],
  ] as const) {
    const g = c.getContext("2d")!;
    g.setTransform(L / MAP_PX_PER_M, 0, 0, L / MAP_PX_PER_M, 0, 0);
    fn(g, cs);
  }
  l = { light, glow };
  lightCache.set(key, l);
  return l;
}
export function applyLight(g: G, cs: CityScene, key: string, r: Region, cv: HTMLCanvasElement): void {
  const { light, glow } = lightOf(cs, key);
  const L = 8;
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.imageSmoothingEnabled = true;
  g.globalCompositeOperation = "multiply";
  g.drawImage(light, r.x0 * L, r.y0 * L, r.w * L, r.h * L, 0, 0, cv.width, cv.height);
  g.globalCompositeOperation = "lighter";
  g.drawImage(glow, r.x0 * L, r.y0 * L, r.w * L, r.h * L, 0, 0, cv.width, cv.height);
  g.restore();
}

/** "Now": the game's own bake of the stage (base + overlay + light), the region at `ppm` device px per metre. */
export function renderNow(stage: number, r: Region, ppm: number): HTMLCanvasElement {
  const cs = cityScene(stage, streetAtlas());
  const cv = make(r.w * ppm, r.h * ppm);
  const g = cv.getContext("2d")!;
  const s = ppm / MAP_PX_PER_M;
  const P = MAP_PX_PER_M;
  const bd = { x0: r.x0 * P - 96, y0: r.y0 * P - 96, x1: (r.x0 + r.w) * P + 96, y1: (r.y0 + r.h) * P + 96 };
  g.setTransform(s, 0, 0, s, -r.x0 * ppm, -r.y0 * ppm);
  drawBase(g, s, cs, bd);
  drawOverlay(g, s, cs, bd);
  applyLight(g, cs, `now${stage}/${view.ruinsLook}/${view.collapseStyle}`, r, cv);
  return cv;
}

/** Standing sawhorse police lines (9.14 `PoliceLineView`: sprites over the bake, untinted, sorted by y). */
export function drawPolice(g: G, stage: number, r: Region, ppm: number): void {
  const cs = cityScene(stage, streetAtlas());
  const pieces = policePieces(cs).slice().sort((a, b) => a.sortY + (a.drum ? 1e-4 : 0) + a.order * 1e-6 - (b.sortY + (b.drum ? 1e-4 : 0) + b.order * 1e-6));
  const at = streetAtlas();
  for (const p of pieces) {
    const f = at.frames.get(p.frame);
    if (!f) continue;
    const x = (p.x - p.originX * p.wM - r.x0) * ppm;
    const y = (p.y - p.originY * p.hM - r.y0) * ppm;
    g.drawImage(at.canvas, f.x, f.y, f.w, f.h, x, y, p.wM * ppm, p.hM * ppm);
  }
}

/* ------------------------------------------------------------------------------------------------------------------
 * Layers above the bake (approximations of the game's views, drawn on the page's 2D canvas)
 * ------------------------------------------------------------------------------------------------------------------ */
function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Rain (RainView, RN-G): slanted thin drops, the stage's level (0.5 / 1), 0.4 drops per m² at level 1, a few hits. */
export function drawRain(g: G, stage: number, r: Region, ppm: number, t = 0): void {
  const level = stage >= 5 && view.collapseStyle === 2 ? 0 : nightAt(stage).rain * (stage >= 5 && view.collapseStyle === 3 ? 1.3 : 1);
  if (level <= 0) {
    if (stage >= 5 && view.collapseStyle === 2) drawAsh(g, r, ppm, t);
    return;
  }
  const n = Math.min(128 * 6, Math.round(r.w * r.h * 0.4 * level));
  g.save();
  g.lineCap = "round";
  for (let i = 0; i < n; i++) {
    const x = hash(i * 3.1) * r.w;
    const y = (hash(i * 7.7) * r.h + t * (12 + 6 * hash(i))) % r.h;
    const len = 0.3 * ppm;
    g.strokeStyle = `rgba(190,205,225,${0.22 + 0.12 * hash(i * 1.3)})`;
    g.lineWidth = Math.max(0.8, 0.032 * ppm);
    g.beginPath();
    g.moveTo(x * ppm, y * ppm);
    g.lineTo(x * ppm - 0.22 * len, y * ppm - len);
    g.stroke();
  }
  const hits = Math.round(r.w * r.h * 0.05 * level);
  for (let i = 0; i < hits; i++) {
    const x = hash(i * 5.3 + 9) * r.w * ppm;
    const y = hash(i * 2.9 + 4) * r.h * ppm;
    g.fillStyle = "rgba(10,14,20,0.35)";
    g.beginPath();
    g.ellipse(x, y, 0.07 * ppm, 0.045 * ppm, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "rgba(200,215,235,0.35)";
    for (let k = 0; k < 3; k++) g.fillRect(x + (hash(i + k) - 0.5) * 0.2 * ppm, y + (hash(i * 3 + k) - 0.5) * 0.12 * ppm, Math.max(1, 0.025 * ppm), Math.max(1, 0.025 * ppm));
  }
  g.restore();
}
function drawAsh(g: G, r: Region, ppm: number, t: number): void {
  for (let i = 0; i < 128; i++) {
    const x = ((hash(i * 4.1) * r.w + t * 0.6) % r.w) * ppm;
    const y = ((hash(i * 8.3) * r.h + t * 1.0) % r.h) * ppm;
    g.fillStyle = `rgba(150,140,130,${0.4 + 0.2 * hash(i)})`;
    g.fillRect(x, y, 0.07 * ppm, 0.045 * ppm);
  }
}

/** The light sources a stage-5 still cuts out of the darkness (survivors' glow + beam, fires, floodlights). */
export interface DarkSrc {
  x: number;
  y: number;
  /** disc radius (m) or cone range */
  r: number;
  /** cone: facing (rad) and full angle (deg) */
  cone?: { a: number; deg: number };
  warm?: boolean;
}

/**
 * The stage-5 blackout (6.3 `DarknessView`, BL1 at 10 % light in wave 9: darkness alpha 0.9) with the Collapse fog
 * painted into it (6.4: clear 9 m, opaque at 10 m round the camera's survivor, the style colour). Light sources cut
 * soft holes (survivor glow 1.6 m, flashlight 80° × 12 m, fire 4 m). An approximation of the GL layer.
 */
export function drawBlackout(g: G, r: Region, ppm: number, srcs: readonly DarkSrc[], viewer: { x: number; y: number } | null, alpha = 0.9): void {
  const cv = make(r.w * ppm, r.h * ppm);
  const d = cv.getContext("2d")!;
  const look = DARK_LOOKS[1]!;
  d.fillStyle = look.fill;
  d.globalAlpha = alpha;
  d.fillRect(0, 0, cv.width, cv.height);
  d.globalAlpha = 1;
  if (viewer && view.collapseStyle >= 0) {
    const fl = FOG_LOOKS[view.collapseStyle]!;
    const f = balanceNow.decay.collapse.fog;
    const x = (viewer.x - r.x0) * ppm;
    const y = (viewer.y - r.y0) * ppm;
    const gr = d.createRadialGradient(x, y, f.waveClearM * ppm, x, y, f.waveRadiusM * ppm);
    gr.addColorStop(0, `rgba(${fl.rgb},0)`);
    gr.addColorStop(1, `rgba(${fl.rgb},${fl.alpha})`);
    d.fillStyle = gr;
    d.fillRect(0, 0, cv.width, cv.height);
  }
  d.globalCompositeOperation = "destination-out";
  for (const s of srcs) {
    const x = (s.x - r.x0) * ppm;
    const y = (s.y - r.y0) * ppm;
    const R = s.r * ppm;
    if (s.cone) {
      const half = (s.cone.deg / 2) * (Math.PI / 180);
      const gr = d.createRadialGradient(x, y, 0, x, y, R);
      gr.addColorStop(0, "rgba(0,0,0,0.95)");
      gr.addColorStop(0.7, "rgba(0,0,0,0.75)");
      gr.addColorStop(1, "rgba(0,0,0,0)");
      d.fillStyle = gr;
      d.beginPath();
      d.moveTo(x, y);
      d.arc(x, y, R, s.cone.a - half, s.cone.a + half);
      d.closePath();
      d.fill();
    } else {
      const gr = d.createRadialGradient(x, y, 0, x, y, R);
      gr.addColorStop(0, "rgba(0,0,0,1)");
      gr.addColorStop(0.55, "rgba(0,0,0,0.85)");
      gr.addColorStop(1, "rgba(0,0,0,0)");
      d.fillStyle = gr;
      d.fillRect(x - R, y - R, 2 * R, 2 * R);
    }
  }
  d.globalCompositeOperation = "source-over";
  g.drawImage(cv, 0, 0);
  // warm tints on top of the cut-outs (≤ 0.1, palette FIRE_TINT / BEAM_TINT)
  g.save();
  g.globalCompositeOperation = "lighter";
  for (const s of srcs) {
    if (!s.warm) continue;
    const x = (s.x - r.x0) * ppm;
    const y = (s.y - r.y0) * ppm;
    const R = s.r * ppm;
    const gr = g.createRadialGradient(x, y, 0, x, y, R);
    // palette BEAM_TINT (a beam, 0.06–0.08) or FIRE_TINT (a fire, 0.1)
    const col = s.cone ? "255,240,210" : "255,120,45";
    gr.addColorStop(0, `rgba(${col},${s.cone ? 0.07 : 0.1})`);
    gr.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = gr;
    g.fillRect(x - R, y - R, 2 * R, 2 * R);
  }
  g.restore();
}

/** Ruins (stage 4): one or two streetlights dropped out this moment (6.2's MULTIPLY disc, R 5.8 m). */
export function drawLampDrop(g: G, r: Region, ppm: number, lamps: readonly (readonly [number, number])[]): void {
  for (const [lx, ly] of lamps) {
    const x = (lx / MAP_PX_PER_M - r.x0) * ppm;
    const y = (ly / MAP_PX_PER_M - r.y0) * ppm;
    const R = 5.8 * ppm;
    const gr = g.createRadialGradient(x, y, 0, x, y, R);
    gr.addColorStop(0, "rgba(0,0,0,0.55)");
    gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr;
    g.fillRect(x - R, y - R, 2 * R, 2 * R);
  }
}

/** The collision (red), cover (amber) and spawn (cyan) layers of the stage, drawn over a still. */
export function drawCollision(g: G, stage: number, r: Region, ppm: number): void {
  const { world } = stageWorld(stage);
  const o = world.obstacles;
  g.save();
  g.lineWidth = Math.max(1, ppm / 24);
  const box = (b: { minX: number; minY: number; maxX: number; maxY: number }, col: string, fill: string): void => {
    const x = (b.minX - r.x0) * ppm;
    const y = (b.minY - r.y0) * ppm;
    g.fillStyle = fill;
    g.fillRect(x, y, (b.maxX - b.minX) * ppm, (b.maxY - b.minY) * ppm);
    g.strokeStyle = col;
    g.strokeRect(x + 0.5, y + 0.5, (b.maxX - b.minX) * ppm - 1, (b.maxY - b.minY) * ppm - 1);
  };
  for (const w of o.walls) box(w, "#ff4d4d", "rgba(255,60,60,0.16)");
  for (const c of o.cover) box(c, "#ffb648", "rgba(255,182,72,0.18)");
  for (const sp of MAP.spawnPoints) {
    if (sp.minStage > stage) continue;
    const x = (sp.x - r.x0) * ppm;
    const y = (sp.y - r.y0) * ppm;
    g.strokeStyle = "#4fd8ff";
    g.beginPath();
    g.arc(x, y, 0.45 * ppm, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.moveTo(x - 0.3 * ppm, y);
    g.lineTo(x + 0.3 * ppm, y);
    g.moveTo(x, y - 0.3 * ppm);
    g.lineTo(x, y + 0.3 * ppm);
    g.stroke();
  }
  for (const f of world.decay.fires) {
    g.strokeStyle = "rgba(255,120,40,0.9)";
    g.setLineDash([4, 4]);
    g.beginPath();
    g.arc((f.x - r.x0) * ppm, (f.y - r.y0) * ppm, f.radiusM * ppm, 0, Math.PI * 2);
    g.stroke();
    g.setLineDash([]);
  }
  g.restore();
}

export const LAMP_RGB = LAMP;
