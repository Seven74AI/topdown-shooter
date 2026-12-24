import type * as Phaser from "phaser";
import { addGeneratedTexture } from "./canvasTexture";
import { nightAt } from "./palette";
import { roofHash } from "./roofLife";

/**
 * Story 9.24: the pictures of the living rooftops, drawn once in code from the approved page
 * (`docs/art/roofs/src/roofs.ts › drawFan`, `bakePuffs`). A fan is three layers under one light: the dark well (still),
 * the blades (turning, with no highlight of their own) and, back over them, the well's shade, the grille and the hub
 * (still). They are drawn in daylight colours and tinted with the stage's night on a roof (`roofTint`).
 */
type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
export const ROOF_LIFE = "roof_life";
/** Three fan sizes (radius, m), so a grille's wire is as thin on a small fan as on a large one. */
export const FAN_SIZES = [0.14, 0.2, 0.28] as const;
const FAN_LAYERS = ["well", "blades", "top"] as const;
export const PUFF_PX = 96;
const FAN_PX_PER_M = 96;
/** The layer's half-size, in fan radii (the outer grille wire passes the rim a little). */
const FAN_PAD = 1.12;
export const fanFrame = (layer: (typeof FAN_LAYERS)[number], size: number): string => `fan_${layer}_${size}`;
export const PUFF_FRAMES = ["puff_0", "puff_1", "puff_2"] as const;
const fanPx = (size: number): number => 2 * Math.ceil((FAN_SIZES[size] as number) * FAN_PAD * FAN_PX_PER_M);
/** The picture size nearest to a fan's radius, and the sprite scale that makes it exactly that radius. */
export function fanSizeOf(r: number): number {
  let best = 0;
  FAN_SIZES.forEach((s, i) => {
    if (Math.abs(s - r) < Math.abs((FAN_SIZES[best] as number) - r)) best = i;
  });
  return best;
}
export const fanScale = (r: number, size: number): number => r / ((FAN_SIZES[size] as number) * FAN_PX_PER_M);

/** The night on a roof at a stage, times a colour (0–255), as a sprite tint. */
export function roofTint(stage: number, r: number, g: number, b: number): number {
  const l = nightAt(stage).roofLight.split(",").map(Number) as [number, number, number];
  return (Math.round((r * l[0]) / 255) << 16) | (Math.round((g * l[1]) / 255) << 8) | Math.round((b * l[2]) / 255);
}

function fanWell(g: G, r: number): void {
  g.fillStyle = "rgb(22,23,24)";
  g.beginPath();
  g.arc(0, 0, r, 0, TAU);
  g.fill();
}
/** Five swept blades; no baked highlight on them: a highlight that turned with the blade would break the one light. */
function fanBlades(g: G, r: number): void {
  g.fillStyle = "rgb(118,124,128)";
  for (let k = 0; k < 5; k++) {
    g.rotate(TAU / 5);
    g.beginPath();
    g.moveTo(r * 0.16, -r * 0.05);
    g.quadraticCurveTo(r * 0.55, -r * 0.34, r * 0.9, -r * 0.2);
    g.quadraticCurveTo(r * 0.94, r * 0.05, r * 0.82, r * 0.2);
    g.quadraticCurveTo(r * 0.5, r * 0.02, r * 0.16, r * 0.1);
    g.closePath();
    g.fill();
  }
}
function fanTop(g: G, r: number): void {
  // the well's upper-left wall shades the blades (light from the upper left)
  const sh = g.createLinearGradient(-r, -r, r * 0.5, r * 0.5);
  sh.addColorStop(0, "rgba(0,0,0,0.6)");
  sh.addColorStop(0.6, "rgba(0,0,0,0.05)");
  sh.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = sh;
  g.beginPath();
  g.arc(0, 0, r, 0, TAU);
  g.fill();
  // grille (as painted: rings) and the motor hub, both above the blades and still
  g.strokeStyle = "rgba(150,156,160,0.5)";
  g.lineWidth = 0.014;
  for (const k of [0.52, 0.76, 0.98]) {
    g.beginPath();
    g.arc(0, 0, r * k, 0, TAU);
    g.stroke();
  }
  g.fillStyle = "rgb(92,97,100)";
  g.beginPath();
  g.arc(0, 0, r * 0.2, 0, TAU);
  g.fill();
}
const PAINT = { well: fanWell, blades: fanBlades, top: fanTop } as const;

function vnoise(x: number, y: number, s: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const u = x - xi;
  const v = y - yi;
  const f = (a: number): number => a * a * (3 - 2 * a);
  const h = (a: number, b: number): number => roofHash(a * 13.7 + b * 57.3 + s * 91.1);
  const top = h(xi, yi) + (h(xi + 1, yi) - h(xi, yi)) * f(u);
  const bot = h(xi, yi + 1) + (h(xi + 1, yi + 1) - h(xi, yi + 1)) * f(u);
  return top + (bot - top) * f(v);
}
/** A soft, lumpy puff (lit a little from the upper left). */
function paintPuff(g: G, x0: number, y0: number, s: number): void {
  const N = PUFF_PX;
  const im = g.createImageData(N, N);
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const x = (i + 0.5) / N - 0.5;
      const y = (j + 0.5) / N - 0.5;
      const n = 0.55 * vnoise(i / 17, j / 17, s) + 0.3 * vnoise(i / 8, j / 8, s + 5) + 0.15 * vnoise(i / 4, j / 4, s + 9);
      const d = Math.hypot(x, y) * 2;
      const e = Math.max(0, 1 - d / (0.62 + 0.42 * n));
      const a = e * e * (3 - 2 * e) * (0.55 + 0.75 * n);
      const shade = 0.86 - 0.32 * (x + y) + 0.24 * (n - 0.5);
      const o = (j * N + i) * 4;
      im.data[o] = im.data[o + 1] = im.data[o + 2] = Math.max(0, Math.min(255, 255 * shade));
      im.data[o + 3] = Math.max(0, Math.min(255, 255 * a));
    }
  g.putImageData(im, x0, y0);
}

/** Frame places: the puffs in the first row, the fans' layers in the second (2 px apart). */
function places(): { name: string; x: number; y: number; px: number; paint: (g: G) => void }[] {
  const out: ReturnType<typeof places> = PUFF_FRAMES.map((name, s) => ({ name, x: s * (PUFF_PX + 2), y: 0, px: PUFF_PX, paint: (g) => paintPuff(g, s * (PUFF_PX + 2), 0, s) }));
  let x = 0;
  FAN_SIZES.forEach((r, size) => {
    const px = fanPx(size);
    for (const layer of FAN_LAYERS) {
      const x0 = x;
      out.push({
        name: fanFrame(layer, size),
        x: x0,
        y: PUFF_PX + 2,
        px,
        paint: (g) => {
          g.save();
          g.setTransform(FAN_PX_PER_M, 0, 0, FAN_PX_PER_M, x0 + px / 2, PUFF_PX + 2 + px / 2);
          PAINT[layer](g, r);
          g.restore();
        },
      });
      x += px + 2;
    }
  });
  return out;
}

/** The review pages only (`gallery/collect.ts`): each fan size put together as the game shows it, not as loose layers. */
export const ROOF_FANS_WHOLE = "roof_fans_whole";
export function ensureRoofFansWhole(scene: Phaser.Scene): void {
  if (scene.textures.exists(ROOF_FANS_WHOLE)) return;
  const at = FAN_SIZES.map((_, i) => FAN_SIZES.slice(0, i).reduce<number>((x, _r, k) => x + fanPx(k) + 2, 0));
  const canvas = document.createElement("canvas");
  canvas.width = (at[2] as number) + fanPx(2);
  canvas.height = fanPx(2);
  addGeneratedTexture(
    scene,
    ROOF_FANS_WHOLE,
    canvas,
    (g) => {
      FAN_SIZES.forEach((r, i) => {
        for (const layer of FAN_LAYERS) {
          g.save();
          g.setTransform(FAN_PX_PER_M, 0, 0, FAN_PX_PER_M, (at[i] as number) + fanPx(i) / 2, fanPx(i) / 2);
          PAINT[layer](g, r);
          g.restore();
        }
      });
    },
    (tex) => {
      FAN_SIZES.forEach((_, i) => tex.add(`fan_whole_${i}`, 0, at[i] as number, 0, fanPx(i), fanPx(i)));
    },
  );
}

/** Makes the one small texture of the moving roof parts (once per page). */
export function ensureRoofLifeArt(scene: Phaser.Scene): void {
  if (scene.textures.exists(ROOF_LIFE)) return;
  const all = places();
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(...all.map((p) => p.x + p.px));
  canvas.height = Math.max(...all.map((p) => p.y + p.px));
  addGeneratedTexture(
    scene,
    ROOF_LIFE,
    canvas,
    (g) => {
      for (const p of all) p.paint(g);
    },
    (tex) => {
      for (const p of all) tex.add(p.name, 0, p.x, p.y, p.px, p.px);
    },
  );
}
