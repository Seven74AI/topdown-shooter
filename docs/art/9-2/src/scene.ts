/**
 * Story 9.2 proposal: the gameplay stills. The baked street of a stage (Now: the game's bake; A: take A), drawn the way
 * the game shows it (bake at 42 px/m, the camera at 35.2 px/m on an 844 × 390 screen, or 21.1 px/m at 12.3's 0.6×
 * zoom-out), then the layers the game draws over it: the 9.14 standing police lines, a few survivors and zombies for
 * scale (the relit 9.13 characters), the car fire (FI-R pictures from the game's `fire` atlas, placed roughly), rain,
 * the Ruins lamp drop-out, the stage-5 blackout with the fog ring. The layers over the bake are approximations.
 */
import fireUrl from "../../../../apps/client/src/render/fx/atlas/fire.webp";
import fireMeta from "../../../../apps/client/src/render/fx/atlas/fire.json";
import { relitSurvivor, relitZombie } from "../../photoreal-5/src/relit";
import { DOWNTOWN_DRESSING, MAP_PX_PER_M } from "../../../../apps/client/src/render/city/dressing";
import { drawBlackout, drawCollision, drawLampDrop, drawPolice, drawRain, make, renderNow, type DarkSrc, type Region } from "./render";
import { renderTake, type TakeOpts } from "./takeA";
import { stageWorld } from "./world";

export const SCREEN = { w: 844, h: 390 } as const;
/** `pixelsPerMeter(844, 390)` = max(844 / 24, 390 / 13.5) = 35.17 px/m (the game's normal view). */
export const GAME_PPM = 844 / 24;
/** The city bake's density at 844 × 390 DPR 2 (`CityView`: min(64, 2048 / 48, zoom)). */
export const BAKE_PPM = 42;
export const ZOOM_OUT = 0.6;

let fireImg: HTMLImageElement | null = null;
export async function loadFire(): Promise<void> {
  if (fireImg) return;
  const i = new Image();
  i.src = fireUrl;
  await i.decode();
  fireImg = i;
}
type FMeta = { x: number; y: number; w: number; h: number; ox: number; oy: number; sw: number; sh: number };
const FR = (fireMeta as unknown as { frames: Record<string, FMeta> }).frames;
function fireFrame(g: CanvasRenderingContext2D, name: string, x: number, y: number, sizePx: number, rot: number, a: number): void {
  const f = FR[name];
  if (!f || !fireImg) return;
  const k = sizePx / f.sw;
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.globalAlpha = a;
  g.globalCompositeOperation = "lighter";
  g.drawImage(fireImg, f.x, f.y, f.w, f.h, (f.ox - f.sw / 2) * k, (f.oy - f.sh / 2) * k, f.w * k, f.h * k);
  g.restore();
}

export interface Actor {
  kind: "survivor" | "walker" | "runner" | "crawler";
  x: number;
  y: number;
  /** facing (rad) */
  a: number;
  v?: number;
}
const RADIUS = { survivor: 0.4, walker: 0.35, runner: 0.35, crawler: 0.35 } as const;
function drawActor(g: CanvasRenderingContext2D, act: Actor, r: Region, ppm: number): void {
  const pic = act.kind === "survivor" ? relitSurvivor("plain") : relitZombie(act.kind, act.v ?? 0, 3);
  const sizeM = (pic.width / 34) * RADIUS[act.kind];
  g.save();
  g.translate((act.x - r.x0) * ppm, (act.y - r.y0) * ppm);
  // the characters' ground shadow (a soft disc down-right, `headShadowOffset`)
  g.fillStyle = "rgba(0,0,0,0.35)";
  g.beginPath();
  g.ellipse(0.12 * ppm, 0.16 * ppm, RADIUS[act.kind] * ppm, RADIUS[act.kind] * 0.8 * ppm, 0, 0, Math.PI * 2);
  g.fill();
  g.rotate(act.a);
  g.drawImage(pic, (-sizeM / 2) * ppm, (-sizeM / 2) * ppm, sizeM * ppm, sizeM * ppm);
  g.restore();
}

export interface Shot {
  /** camera centre (m) */
  cx: number;
  cy: number;
  actors: Actor[];
  /** Ruins lamps out this moment (indexes into the dressing's lamps) */
  lampsOut?: number[];
  t?: number;
}

/** Car fire (stage 3): FI-R's flame pictures laid on the car's body, a heat glow to its 2 m reach (approximate). */
function drawFires(g: CanvasRenderingContext2D, stage: number, r: Region, ppm: number, t: number): void {
  const { world } = stageWorld(stage);
  for (const f of world.decay.fires) {
    const car = world.obstacles.cover.find((c) => c.name === f.target);
    if (!car) continue;
    const cx = ((car.minX + car.maxX) / 2 - r.x0) * ppm;
    const cy = ((car.minY + car.maxY) / 2 - r.y0) * ppm;
    const along = car.maxX - car.minX >= car.maxY - car.minY;
    const L = (along ? car.maxX - car.minX : car.maxY - car.minY) * ppm;
    const W = (along ? car.maxY - car.minY : car.maxX - car.minX) * ppm;
    // heat glow to the damage reach (half strength in the game since 9.17: 0.12)
    const R = f.radiusM * ppm;
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, R);
    gr.addColorStop(0, "rgba(255,140,60,0.28)");
    gr.addColorStop(0.75, "rgba(255,120,40,0.12)");
    gr.addColorStop(1, "rgba(255,120,40,0)");
    g.save();
    g.globalCompositeOperation = "lighter";
    g.fillStyle = gr;
    g.fillRect(cx - R, cy - R, 2 * R, 2 * R);
    g.restore();
    for (let i = 0; i < 9; i++) {
      const u = ((i * 0.37 + 0.13) % 1) - 0.5;
      const v = ((i * 0.61 + 0.27) % 1) - 0.5;
      const x = cx + (along ? u * L * 0.85 : v * W * 0.7);
      const y = cy + (along ? v * W * 0.7 : u * L * 0.85);
      fireFrame(g, `fx_fire_flame${i % 6}_${(i + Math.floor(t * 12)) % 4}`, x, y, (0.8 + (i % 3) * 0.25) * ppm, -Math.PI / 2 + 0.3, 0.9);
    }
  }
}

/** One still: the stage's street (Now or take A) at the camera, with the layers over it. */
export function shot(stage: number, which: "now" | "A", s: Shot, opts: TakeOpts, ppm = GAME_PPM, layers = true, collision = false): HTMLCanvasElement {
  const wM = SCREEN.w / ppm;
  const hM = SCREEN.h / ppm;
  // the game camera stays inside the map (its bounds are the map's)
  const cx = Math.min(48 - wM / 2, Math.max(wM / 2, s.cx));
  const cy = Math.min(32 - hM / 2, Math.max(hM / 2, s.cy));
  const r: Region = { x0: cx - wM / 2, y0: cy - hM / 2, w: wM, h: hM };
  // the game bakes at 42 px/m and the camera scales it (≥ 1 m of margin so the scale has edges)
  const bakeR: Region = { x0: Math.floor(r.x0) - 1, y0: Math.floor(r.y0) - 1, w: Math.ceil(wM) + 3, h: Math.ceil(hM) + 3 };
  const bppm = Math.min(BAKE_PPM, Math.max(ppm, 21));
  const street = which === "now" ? renderNow(stage, bakeR, bppm) : renderTake(stage, bakeR, bppm, opts);
  const cv = make(SCREEN.w, SCREEN.h);
  const g = cv.getContext("2d")!;
  g.fillStyle = "#000";
  g.fillRect(0, 0, cv.width, cv.height);
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = "high";
  g.drawImage(street, (bakeR.x0 - r.x0) * ppm, (bakeR.y0 - r.y0) * ppm, bakeR.w * ppm, bakeR.h * ppm);
  if (layers) {
    const t = s.t ?? 0.4;
    if (stage === 4 && s.lampsOut) drawLampDrop(g, r, ppm, s.lampsOut.map((i) => DOWNTOWN_DRESSING.lamps[i]!));
    drawPolice(g, stage, r, ppm);
    if (stage === 3) drawFires(g, stage, r, ppm, t);
    for (const a of s.actors) drawActor(g, a, r, ppm);
    drawRain(g, stage, r, ppm, t);
    if (stage === 5) {
      const srcs: DarkSrc[] = [];
      for (const a of s.actors) if (a.kind === "survivor") srcs.push({ x: a.x, y: a.y, r: 1.6 }, { x: a.x, y: a.y, r: 12, cone: { a: a.a, deg: 80 }, warm: true });
      const viewer = s.actors.find((a) => a.kind === "survivor") ?? null;
      drawBlackout(g, r, ppm, srcs, viewer, 0.9);
      // zombie eyes read in the dark within 14 m (6.3): two small warm dots
      for (const a of s.actors) {
        if (a.kind === "survivor") continue;
        const x = (a.x - r.x0) * ppm;
        const y = (a.y - r.y0) * ppm;
        g.fillStyle = "rgba(255,90,60,0.85)";
        for (const sd of [-1, 1]) {
          g.beginPath();
          g.arc(x + Math.cos(a.a) * 0.12 * ppm - Math.sin(a.a) * sd * 0.07 * ppm, y + Math.sin(a.a) * 0.12 * ppm + Math.cos(a.a) * sd * 0.07 * ppm, Math.max(1, 0.035 * ppm), 0, Math.PI * 2);
          g.fill();
        }
      }
    }
    // the game's edge vignette (four bands, 12 % of the short side)
    const band = Math.min(cv.width, cv.height) * 0.12;
    for (const [x, y, w, h, x1, y1] of [
      [0, 0, cv.width, band, 0, band],
      [0, cv.height - band, cv.width, band, 0, cv.height - band],
    ] as const) {
      const gr = g.createLinearGradient(0, y === 0 ? 0 : cv.height, 0, y1);
      gr.addColorStop(0, "rgba(0,0,0,0.45)");
      gr.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = gr;
      g.fillRect(x, y, w, h);
      void x1;
    }
  }
  if (collision) drawCollision(g, stage, r, ppm);
  return cv;
}

export const PX_PER_M = MAP_PX_PER_M;
