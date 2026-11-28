import type * as Phaser from "phaser";
import { addGeneratedTexture } from "./canvasTexture";
import { CRATER_DAMAGE, SLAM_DAMAGE, groundDamageSteps, type DamageLook } from "./groundDamageArt";

/**
 * Story 9.21 (GD-R, B1, B2): the Behemoth's two marks as ONE family (designer 2026-11-28: "why slam cracks and craters
 * are so different?"). Both come out of `groundDamageArt.ts › drawGroundDamage` (the slam's approved `SLAM_DAMAGE`
 * untouched, the crater's `CRATER_DAMAGE` with its slab pass), are baked at the same 43 px/m (384 px for the slam's
 * 9 m, 256 px for the crater's 6 m = 2 × each attack's reach) and relit by the same pass from the upper left (the page's
 * `relief(fromLum 1.1, blur 1, depth 5)`). They are drawn unrotated (their light is baked); variety comes from 2 seeds
 * per mark, picked by the attack id.
 *
 * Game code, baked at run time (B1: the page uses the game's own drawing), on the main thread in slices of a few ms
 * (`pumpDecalBake`, about 0.25 s of work on a desktop), into one texture `boss_decals` registered through
 * `addGeneratedTexture` (an Android wipe repaints it: the whole bake again, at once). Until it lands, a slam / throw
 * uses today's frames (`BOSS_FX_FRAMES.crack` / `crater`): each decal picks its picture when it lands, so no texture is
 * swapped under a live decal.
 */
export const BOSS_DECALS = "boss_decals";
/** Both marks' density: 384 px for the slam's 9 m. */
export const DECAL_PX_PER_M = 384 / 9;
/** The slam's mark: 2 × the 4.5 m reach (as today's 9 m decal). */
export const SLAM_DECAL_M = 9;
/** The throw's crater: 2 × the 3 m reach (designer: "Crater 6 m … Yes"). */
export const CRATER_DECAL_M = 6;
const SLAM_PX = Math.round(SLAM_DECAL_M * DECAL_PX_PER_M); // 384
const CRATER_PX = Math.round(CRATER_DECAL_M * DECAL_PX_PER_M); // 256
/** The seeds of each mark (B2): the approved one first. */
export const SLAM_SEEDS: readonly number[] = [SLAM_DAMAGE.seed, 23];
export const CRATER_SEEDS: readonly number[] = [CRATER_DAMAGE.seed, 29];
export const DECAL_FRAMES = {
  slam: SLAM_SEEDS.map((_, i) => `boss_decal_slam_${i}`),
  crater: CRATER_SEEDS.map((_, i) => `boss_decal_crater_${i}`),
} as const;
/** Main-thread budget per frame (ms): below 9.15's 6 ms slices. */
export const DECAL_BAKE_MS_PER_FRAME = 3;
/**
 * Re-review LOW 2: the budget while a Behemoth warns or is on the street, so the bake normally lands before its first
 * slam (0.24 s of work at 1× ≈ 30 frames, 0.7 s at 4× ≈ 90 frames, well inside the 4 s warning), still under a 60 fps
 * frame on a desktop. No bake ever runs without a budget.
 */
export const DECAL_BAKE_MS_PRESENT = 8;

interface DecalSpec {
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly n: number;
  readonly look: DamageLook;
}
/** The texture: the two slam marks side by side (768 × 384), the two craters under them (2 × 256). */
export function decalSpecs(): DecalSpec[] {
  const out: DecalSpec[] = [];
  SLAM_SEEDS.forEach((seed, i) => out.push({ name: DECAL_FRAMES.slam[i] as string, x: i * SLAM_PX, y: 0, n: SLAM_PX, look: { ...SLAM_DAMAGE, seed } }));
  CRATER_SEEDS.forEach((seed, i) => out.push({ name: DECAL_FRAMES.crater[i] as string, x: i * CRATER_PX, y: SLAM_PX, n: CRATER_PX, look: { ...CRATER_DAMAGE, seed } }));
  return out;
}
export const DECAL_TEX_W = SLAM_SEEDS.length * SLAM_PX;
export const DECAL_TEX_H = SLAM_PX + CRATER_PX;

/** The mark of attack `attackId` (B2): its seed by the id, never rotated. */
export function decalFrameFor(kind: "slam" | "crater", attackId: number): string {
  const list = DECAL_FRAMES[kind];
  return list[((attackId % list.length) + list.length) % list.length] as string;
}

/** The key light the marks are relit with (the page's `relief`: upper left, with some height), normalised. */
const LIGHT = ((): readonly [number, number, number] => {
  const n = Math.hypot(-0.6, -0.8, 0.9);
  return [-0.6 / n, -0.8 / n, 0.9 / n] as const;
})();
/** `relief(fromLum 1.1, blur 1, depth 5)`: the relight both marks share. */
const RELIGHT = { fromLum: 1.1, blur: 1, depth: 5 } as const;

/**
 * The page's `relief()` on an `n` × `n` region at (x0, y0): height from the luminance (dark = deep, light = raised),
 * a 1-px box blur, a diffuse term from the upper-left light, the street's cool tint; the alpha is kept. Yields every
 * few rows.
 */
export function* relightSteps(g: CanvasRenderingContext2D, x0: number, y0: number, n: number): Generator<void, void, void> {
  const img = g.getImageData(x0, y0, n, n);
  const d = img.data;
  const H = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) {
    const a = (d[i * 4 + 3] as number) / 255;
    const lum = ((d[i * 4] as number) * 0.3 + (d[i * 4 + 1] as number) * 0.59 + (d[i * 4 + 2] as number) * 0.11) / 255;
    H[i] = RELIGHT.fromLum * (lum - 0.35) * a;
    if (i % (n * 32) === n * 32 - 1) yield;
  }
  yield;
  const tmp = new Float32Array(n * n);
  blurRows(H, tmp, n);
  yield;
  const Hb = new Float32Array(n * n);
  blurCols(tmp, Hb, n);
  yield;
  const flat = LIGHT[2];
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      if ((d[i * 4 + 3] as number) === 0) continue;
      const dx = ((Hb[y * n + Math.min(n - 1, x + 1)] as number) - (Hb[y * n + Math.max(0, x - 1)] as number)) * RELIGHT.depth;
      const dy = ((Hb[Math.min(n - 1, y + 1) * n + x] as number) - (Hb[Math.max(0, y - 1) * n + x] as number)) * RELIGHT.depth;
      const len = Math.hypot(dx, dy, 1);
      const dif = Math.max(0, (-dx * LIGHT[0] - dy * LIGHT[1] + LIGHT[2]) / len);
      const f = 0.32 + 0.68 * (dif / flat);
      d[i * 4] = Math.min(255, (d[i * 4] as number) * f * 0.93);
      d[i * 4 + 1] = Math.min(255, (d[i * 4 + 1] as number) * f * 0.98);
      d[i * 4 + 2] = Math.min(255, (d[i * 4 + 2] as number) * f * 1.06);
    }
    if ((y + 1) % 8 === 0) yield;
  }
  g.putImageData(img, x0, y0);
}

/** The page's `boxBlur` with r = 1 (clamped edges), its horizontal pass. */
function blurRows(src: Float32Array, tmp: Float32Array, n: number): void {
  for (let y = 0; y < n; y++) {
    let s = (src[y * n] as number) * 2 + (src[y * n + Math.min(n - 1, 1)] as number);
    for (let x = 0; x < n; x++) {
      tmp[y * n + x] = s / 3;
      s += (src[y * n + Math.min(n - 1, x + 2)] as number) - (src[y * n + Math.max(0, x - 1)] as number);
    }
  }
}
/** Its vertical pass. */
function blurCols(tmp: Float32Array, out: Float32Array, n: number): void {
  for (let x = 0; x < n; x++) {
    let s = (tmp[x] as number) * 2 + (tmp[Math.min(n - 1, 1) * n + x] as number);
    for (let y = 0; y < n; y++) {
      out[y * n + x] = s / 3;
      s += (tmp[Math.min(n - 1, y + 2) * n + x] as number) - (tmp[Math.max(0, y - 1) * n + x] as number);
    }
  }
}

/**
 * Re-review LOW 1: a 1-px sentinel in the texture's free corner (under the slams, right of the craters), drawn first and
 * touched by no other step: a wipe at any step of the sliced bake clears it, and nothing paints it back.
 */
export const DECAL_SENTINEL = { x: DECAL_TEX_W - 1, y: DECAL_TEX_H - 1 } as const;

/** Every step of the whole texture: the sentinel, then each mark drawn (clipped to its square), then relit. */
export function* decalBakeSteps(g: CanvasRenderingContext2D, make: () => HTMLCanvasElement = () => document.createElement("canvas")): Generator<void, void, void> {
  g.fillStyle = "#fff";
  g.fillRect(DECAL_SENTINEL.x, DECAL_SENTINEL.y, 1, 1);
  yield;
  for (const s of decalSpecs()) {
    g.save();
    g.beginPath();
    g.rect(s.x, s.y, s.n, s.n);
    g.clip();
    // a 1-px read after each step makes the canvas raster what was drawn now (a deferred flush would land the whole
    // fracture pass in the relight's first read: one long slice)
    const it = groundDamageSteps(g, s.x, s.y, s.n, s.look, make);
    while (!it.next().done) {
      g.getImageData(s.x, s.y, 1, 1);
      yield;
    }
    g.restore();
    yield;
    yield* relightSteps(g, s.x, s.y, s.n);
    yield;
  }
}

/** Review L2: in a build phase the bake waits for the relit boss look at most this long (s of build phase). */
export const DECAL_RELIT_WAIT_S = 25;
/**
 * Review L2: whether the decals bake (a slice) this frame: at once when a Behemoth is warning or on the street; else in a
 * build phase (no fight), after the relit boss look is baked or after `DECAL_RELIT_WAIT_S` of build phase (a relit bake
 * that never completes doesn't block it); never mid-wave without one.
 */
export function decalBakeGate(present: boolean, buildPhase: boolean, relitDone: boolean, buildS: number): boolean {
  if (present) return true;
  if (!buildPhase) return false;
  return relitDone || buildS >= DECAL_RELIT_WAIT_S;
}

/** One run of the bake (the canvas, its steps, whether it landed as the texture). */
export interface DecalBake {
  readonly canvas: HTMLCanvasElement;
  steps: Generator<void, void, void> | null;
  done: boolean;
  /** Longest single pump (ms; the perf block). */
  maxPumpMs: number;
  totalMs: number;
}

export function newDecalBake(make: () => HTMLCanvasElement = () => document.createElement("canvas")): DecalBake {
  const canvas = make();
  canvas.width = DECAL_TEX_W;
  canvas.height = DECAL_TEX_H;
  const g = canvas.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D;
  return { canvas, steps: decalBakeSteps(g, make), done: false, maxPumpMs: 0, totalMs: 0 };
}

/** Runs steps until `budgetMs` is spent (at least one). True once every step has run. Pure of Phaser (tests). */
export function runDecalBake(b: DecalBake, budgetMs: number, now: () => number = () => performance.now()): boolean {
  if (!b.steps) return true;
  const t0 = now();
  for (;;) {
    if (b.steps.next().done) {
      b.steps = null;
      break;
    }
    if (now() - t0 >= budgetMs) break;
  }
  const dt = now() - t0;
  b.maxPumpMs = Math.max(b.maxPumpMs, dt);
  b.totalMs += dt;
  return b.steps === null;
}

/** Review L9 / re-review LOW 1: the sentinel and every mark's centre are opaque once baked; one read transparent = the canvas was wiped. */
export function decalsIntact(c: HTMLCanvasElement): boolean {
  const g = c.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D | null;
  if (!g) return false;
  if ((g.getImageData(DECAL_SENTINEL.x, DECAL_SENTINEL.y, 1, 1).data[3] ?? 0) === 0) return false; // re-review LOW 1
  for (const s of decalSpecs()) if ((g.getImageData(s.x + (s.n >> 1), s.y + (s.n >> 1), 1, 1).data[3] ?? 0) === 0) return false;
  return true;
}

/**
 * Review L9: a canvas the browser emptied while the slices ran (Android, in the background) is caught before the texture
 * is made: the whole bake again, at once (true when it had to). After registration the texture registry's probe watches
 * the same four centres.
 */
export function repairIfWiped(b: DecalBake, make: () => HTMLCanvasElement = () => document.createElement("canvas")): boolean {
  if (decalsIntact(b.canvas)) return false;
  b.canvas.width = DECAL_TEX_W;
  b.canvas.height = DECAL_TEX_H;
  const it = decalBakeSteps(b.canvas.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D, make);
  while (!it.next().done);
  return true;
}

/**
 * Once per frame until it lands: bakes a slice; at the end makes the texture `boss_decals` (its frames; the repaint after a
 * wipe runs the whole bake at once). True when the texture exists.
 */
export function pumpDecalBake(scene: Phaser.Scene, b: DecalBake, budgetMs = DECAL_BAKE_MS_PER_FRAME): boolean {
  if (b.done || scene.textures.exists(BOSS_DECALS)) {
    b.done = true;
    return true;
  }
  if (!runDecalBake(b, budgetMs)) return false;
  repairIfWiped(b);
  let first = true;
  addGeneratedTexture(
    scene,
    BOSS_DECALS,
    b.canvas,
    (g) => {
      if (first) {
        first = false; // the canvas already holds the sliced bake
        return;
      }
      const it = decalBakeSteps(g);
      while (!it.next().done);
    },
    (tex) => {
      for (const s of decalSpecs()) tex.add(s.name, 0, s.x, s.y, s.n, s.n);
    },
  );
  b.done = true;
  return true;
}
