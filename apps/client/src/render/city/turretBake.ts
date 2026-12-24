import type * as Phaser from "phaser";
import { addGeneratedTexture } from "./canvasTexture";
import { SheetBake, domCanvas, gameSheet, type Make, type MakeSheet, type SheetWorker } from "./sheetBake";
import { PLAIN_H, PLAIN_KEY, PLAIN_W, TURRET_SHEETS, paintPlain, plainFrames, turretPictureNames, turretPictureSteps, turretSheetSpec, type TurretSheetCode, type TurretSheetSpec } from "./turretFrames";

/** Story 14.6: the turrets' pictures in the game (`sheetBake.ts`), the plain turret shown until they are in, and the small loose parts. */
export const TURRET_BAKE_MS_PER_FRAME = 4;

export class TurretBake extends SheetBake<TurretSheetCode, TurretSheetSpec> {
  constructor(make: Make, makeSheet: MakeSheet<TurretSheetCode, TurretSheetSpec>, newWorker: (() => SheetWorker<TurretSheetCode>) | null) {
    super({ spec: turretSheetSpec, names: turretPictureNames, steps: turretPictureSteps }, make, makeSheet, newWorker);
  }
}

/** The loose parts: a spent case, a wood and a steel chip; and the square bands of an upgrade and a repair. */
export const TURRET_FX_KEY = "turret_fx";
const FX_PX = 96;
export const TURRET_FX_SCALE = 1 / FX_PX;
export const FX_BRASS = "turret_fx_brass";
export const FX_WOOD = "turret_fx_wood";
export const FX_STEEL = "turret_fx_steel";
const FX_FRAMES = [[FX_BRASS, 0], [FX_WOOD, 1], [FX_STEEL, 2]] as const;
const FX_CELL = 16;
/** The bands: `GunfireFx`'s outline pictures are made for a 2 x 0.5 m wall and would cut across a turret. Same colours, a square one. */
export const FX_BAND_UPGRADE = "turret_fx_bandupgrade";
export const FX_BAND_REPAIR = "turret_fx_bandrepair";
const FX_BANDS = [[FX_BAND_UPGRADE, 0, "177,218,251"], [FX_BAND_REPAIR, 1, "163,255,173"]] as const;
const BAND_M = 1.08;
const BAND_CELL = 136;
const BAND_Y = FX_CELL + 2;
const TURRET_FX_W = BAND_CELL * FX_BANDS.length;
const TURRET_FX_H = BAND_Y + BAND_CELL;
function paintTurretFx(g: CanvasRenderingContext2D): void {
  for (const [name, i] of FX_FRAMES) {
    g.save();
    g.translate((i + 0.5) * FX_CELL, FX_CELL / 2);
    g.scale(FX_PX, FX_PX);
    if (name === FX_BRASS) {
      g.fillStyle = "rgba(0,0,0,0.5)";
      g.fillRect(-0.03, -0.005, 0.068, 0.028);
      g.fillStyle = "#c79a3f";
      g.fillRect(-0.034, -0.012, 0.068, 0.024);
      g.fillStyle = "#f0d08a";
      g.fillRect(-0.03, -0.01, 0.05, 0.008);
    } else {
      g.fillStyle = name === FX_WOOD ? "#4d3a28" : "#69737b";
      g.fillRect(-0.045, -0.013, 0.09, 0.026);
    }
    g.restore();
  }
  for (const [, i, rgb] of FX_BANDS) {
    g.save();
    g.translate((i + 0.5) * BAND_CELL, BAND_Y + BAND_CELL / 2);
    g.scale(FX_PX, FX_PX);
    g.lineJoin = "round";
    for (const [w, a] of [[0.24, 0.05], [0.17, 0.11], [0.11, 0.25], [0.07, 0.6], [0.035, 1]] as const) {
      g.strokeStyle = `rgba(${rgb},${a})`;
      g.lineWidth = w;
      g.strokeRect(-BAND_M / 2, -BAND_M / 2, BAND_M, BAND_M);
    }
    g.restore();
  }
}

let bake: TurretBake | null = null;
/** Makes the textures' owner (idempotent; no sheet is baked until it is asked for). `worker` false: the gallery. */
export function ensureTurretArt(scene: Phaser.Scene, opts: { readonly worker?: boolean } = {}): void {
  if (typeof document === "undefined") return; // view tests in node: they set their own
  if (!scene.textures.exists(PLAIN_KEY)) {
    addGeneratedTexture(scene, PLAIN_KEY, domCanvas(PLAIN_W, PLAIN_H), paintPlain, (t) => {
      for (const f of plainFrames()) t.add(f.name, 0, f.x, f.y, f.s, f.s);
    });
  }
  if (!scene.textures.exists(TURRET_FX_KEY)) {
    addGeneratedTexture(scene, TURRET_FX_KEY, domCanvas(TURRET_FX_W, TURRET_FX_H), paintTurretFx, (t) => {
      for (const [name, i] of FX_FRAMES) t.add(name, 0, i * FX_CELL, 0, FX_CELL, FX_CELL);
      for (const [name, i] of FX_BANDS) t.add(name, 0, i * BAND_CELL, BAND_Y, BAND_CELL, BAND_CELL);
    });
  }
  if (bake) return;
  const worker = opts.worker !== false && typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined";
  bake = new TurretBake(domCanvas, (b, spec) => gameSheet(scene, b, spec), worker ? () => new Worker(new URL("./turretBakeWorker.ts", import.meta.url), { type: "module" }) as unknown as SheetWorker<TurretSheetCode> : null);
  (globalThis as { __turretBake?: unknown }).__turretBake = bake.stats;
}
export function requestTurretSheet(code: TurretSheetCode): void {
  bake?.request(code);
}
export const turretSheetReady = (code: TurretSheetCode): boolean => bake?.sheets.get(code)?.ready ?? false;
/** Once a frame. */
export function pumpTurretArt(): void {
  bake?.pump(TURRET_BAKE_MS_PER_FRAME);
}
/** The gallery: every sheet, now. */
export function finishTurretArtNow(): void {
  if (!bake) return;
  bake.dropWorker();
  for (const c of TURRET_SHEETS) bake.request(c);
  while (bake.pump(Number.POSITIVE_INFINITY));
}
export function setTurretBakeForTests(b: TurretBake | null): void {
  bake = b;
}
