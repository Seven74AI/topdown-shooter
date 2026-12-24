import type * as Phaser from "phaser";
import { textureRegistry } from "../gfx/textureRegistry";
import type { PlacedFrame } from "./atlasLayout";
import { addGeneratedTexture, type GeneratedTexture } from "./canvasTexture";

/**
 * Story 14.5, shared since 14.6 (side objectives, turrets): sheets of code-drawn pictures baked the way the Behemoth's are
 * (`bossRelit.ts`): only the sheets asked for, in a Web Worker (without one, or when it fails or goes silent, on the main thread in
 * slices). Every picture lands in its own sheet; the sheet is uploaded ONCE, when its last picture is in, and only then is it
 * "ready", so a view never shows half a sheet. A sheet the browser emptied (lost context, an app switch on Android) is not ready
 * any more and is baked again.
 */
export const SHEET_WORKER_TIMEOUT_MS = 20_000;
const MAX_LAND_MS = 30;

export type Make = (w: number, h: number) => HTMLCanvasElement;
export interface SheetPic {
  readonly frame: string;
  readonly shade: string | null;
}
export interface SheetSpec<C extends string> {
  readonly key: string;
  readonly code: C;
  readonly w: number;
  readonly h: number;
  readonly frames: ReadonlyMap<string, PlacedFrame>;
  readonly pics: ReadonlyMap<string, SheetPic>;
}
export interface SheetPicture {
  readonly pic: HTMLCanvasElement;
  readonly shade: HTMLCanvasElement | null;
}
/** What a family of sheets is: each one's layout, its pictures' names, and how to draw one (in short steps). */
export interface SheetArt<C extends string, S extends SheetSpec<C>> {
  readonly spec: (code: C) => S;
  readonly names: (code: C) => readonly string[];
  readonly steps: (code: C, name: string, make: Make, done?: (c: HTMLCanvasElement) => void) => Generator<void, SheetPicture, void>;
}
export interface SheetBakeJob<C extends string> {
  readonly code: C;
  readonly names: readonly string[];
}
export interface SheetBakeResult<C extends string> {
  readonly code: C;
  readonly name: string;
  readonly pic: ImageData;
  readonly shade: ImageData | null;
}
export interface BakedSheet<S> {
  readonly spec: S;
  readonly canvas: HTMLCanvasElement;
  readonly tex: GeneratedTexture | null;
  /** Pictures still to land. */
  readonly missing: Set<string>;
  ready: boolean;
  /** An opaque pixel of the finished sheet: reading transparent later means the browser emptied it. */
  probe: readonly [number, number] | null;
}
export interface SheetWorker<C extends string> {
  onmessage: ((e: MessageEvent<SheetBakeResult<C>>) => void) | null;
  onerror: ((e: ErrorEvent) => void) | null;
  postMessage(job: SheetBakeJob<C>): void;
  terminate(): void;
}
export type MakeSheet<C extends string, S extends SheetSpec<C>> = (bake: SheetBake<C, S>, spec: S) => { canvas: HTMLCanvasElement; tex: GeneratedTexture | null };

function opaquePixel(s: BakedSheet<SheetSpec<string>>): readonly [number, number] | null {
  const f = s.spec.frames.get((s.spec.pics.values().next().value as SheetPic).frame);
  if (!f) return null;
  const d = (s.canvas.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D).getImageData(f.x, f.y, f.w, f.h).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] === 255) return [f.x + ((i >> 2) % f.w), f.y + Math.floor((i >> 2) / f.w)];
  return null;
}

export class SheetBake<C extends string, S extends SheetSpec<C>> {
  readonly sheets = new Map<C, BakedSheet<S>>();
  readonly stats = { startMs: 0, doneMs: 0, landed: 0, fromWorker: 0, maxPumpMs: 0, bakeMs: 0 };
  /** Pictures nobody bakes yet, and those the worker has. */
  private queue: { code: C; name: string }[] = [];
  private inFlight = 0;
  private readonly arrived: SheetBakeResult<C>[] = [];
  private worker: SheetWorker<C> | null = null;
  private deadline = 0;
  private lastPump = 0;
  private job: { code: C; name: string; steps: Generator<void, SheetPicture, void> } | null = null;

  constructor(
    private readonly art: SheetArt<C, S>,
    private readonly make: Make,
    private readonly makeSheet: MakeSheet<C, S>,
    /** Null: no worker, everything on the main thread. */
    private newWorker: (() => SheetWorker<C>) | null,
  ) {}

  get busy(): boolean {
    return this.queue.length > 0 || this.inFlight > 0 || this.arrived.length > 0 || this.job !== null;
  }

  /** Asks for a sheet (as early as it is known that it will be needed). Asked twice: nothing. */
  request(code: C): void {
    if (this.sheets.has(code)) return;
    const spec = this.art.spec(code);
    const s: BakedSheet<S> = { spec, ...this.makeSheet(this, spec), missing: new Set(), ready: false, probe: null };
    this.sheets.set(code, s);
    this.bakeAll(s);
  }

  /** The sheet's pixels are gone: nothing of it is shown until it is baked again. */
  wiped(code: C): void {
    const s = this.sheets.get(code);
    if (!s) return;
    s.ready = false;
    this.bakeAll(s);
  }

  private bakeAll(s: BakedSheet<S>): void {
    if (!this.busy) this.stats.startMs = performance.now();
    for (const name of this.art.names(s.spec.code)) {
      if (s.missing.has(name)) continue; // already on its way
      s.missing.add(name);
      this.queue.push({ code: s.spec.code, name });
    }
  }

  /** Bakes on this thread from now on, the worker's share included. */
  dropWorker(): void {
    if (this.worker) {
      this.worker.onmessage = this.worker.onerror = null;
      this.worker.terminate();
      this.worker = null;
    }
    this.newWorker = null;
    if (this.inFlight === 0) return;
    this.inFlight = 0;
    this.queue = [];
    for (const s of this.sheets.values()) {
      for (const name of s.missing) if (!this.arrived.some((a) => a.code === s.spec.code && a.name === name)) this.queue.push({ code: s.spec.code, name });
    }
  }

  private toWorker(now: number): boolean {
    if (!this.newWorker) return false;
    try {
      if (!this.worker) {
        const w = this.newWorker();
        w.onmessage = (e) => {
          this.inFlight--;
          this.deadline = performance.now() + SHEET_WORKER_TIMEOUT_MS;
          this.stats.fromWorker++;
          this.arrived.push(e.data);
        };
        w.onerror = () => this.dropWorker();
        this.worker = w;
      }
      while (this.queue.length > 0) {
        const code = (this.queue[0] as { code: C }).code;
        const names = this.queue.filter((q) => q.code === code).map((q) => q.name);
        this.queue = this.queue.filter((q) => q.code !== code);
        this.inFlight += names.length;
        this.worker.postMessage({ code, names });
      }
      this.deadline = now + SHEET_WORKER_TIMEOUT_MS;
      return true;
    } catch {
      this.dropWorker();
      return false;
    }
  }

  private land(code: C, name: string, pic: ImageData | HTMLCanvasElement, shade: ImageData | HTMLCanvasElement | null): void {
    const s = this.sheets.get(code);
    const p = s?.spec.pics.get(name);
    if (!s || !p || !s.missing.delete(name)) return;
    const g = s.canvas.getContext("2d") as CanvasRenderingContext2D;
    for (let i = 0; i < 2; i++) {
      const src = i === 0 ? pic : shade;
      const f = s.spec.frames.get((i === 0 ? p.frame : p.shade) ?? "");
      if (!src || !f) continue;
      if ("getContext" in src) g.drawImage(src, f.x, f.y);
      else g.putImageData(src, f.x, f.y);
    }
    this.stats.landed++;
    if (s.missing.size > 0) return;
    s.tex?.refresh();
    s.ready = true;
    s.probe = opaquePixel(s);
  }

  /** Once a frame. True while there is work left. */
  pump(budgetMs: number, now: () => number = () => performance.now()): boolean {
    if (!this.busy) return false;
    const t0 = now();
    if (this.lastPump > 0 && t0 - this.lastPump > 1000) this.deadline += t0 - this.lastPump; // a frozen tab isn't a silent worker
    // landing a finished picture costs a few ms: a slow game (few, long frames) lands more of them in each, at most a tenth of its time
    const landMs = Math.max(budgetMs / 2, this.lastPump > 0 ? Math.min(MAX_LAND_MS, (t0 - this.lastPump) / 10) : 0);
    this.lastPump = t0;
    if (this.inFlight > 0 && t0 > this.deadline) this.dropWorker();
    if (this.queue.length > 0) this.toWorker(t0);
    for (let first = true; this.arrived.length > 0 && (first || now() - t0 < landMs); first = false) {
      const a = this.arrived.shift() as SheetBakeResult<C>;
      this.land(a.code, a.name, a.pic, a.shade);
    }
    while (!this.newWorker && (this.job || this.queue.length > 0)) {
      if (!this.job) {
        const q = this.queue.shift() as { code: C; name: string };
        this.job = { ...q, steps: this.art.steps(q.code, q.name, this.make) };
      }
      const r = this.job.steps.next();
      if (r.done) {
        this.land(this.job.code, this.job.name, r.value.pic, r.value.shade);
        this.job = null;
      }
      if (now() - t0 >= budgetMs) break;
    }
    if (!this.busy) {
      this.stats.doneMs = now();
      this.stats.bakeMs = this.stats.doneMs - this.stats.startMs;
      this.worker?.terminate();
      this.worker = null;
    }
    this.stats.maxPumpMs = Math.max(this.stats.maxPumpMs, now() - t0);
    return this.busy;
  }
}

/* ---------------- in the game ---------------- */

export const domCanvas: Make = (w, h) => {
  const c = document.createElement("canvas");
  c.width = Math.max(1, w);
  c.height = Math.max(1, h);
  return c;
};
/** One sheet as a texture of the game. */
export function gameSheet<C extends string, S extends SheetSpec<C>>(scene: Phaser.Scene, b: SheetBake<C, S>, spec: S): { canvas: HTMLCanvasElement; tex: GeneratedTexture | null } {
  const canvas = domCanvas(spec.w, spec.h);
  let made = false;
  const tex = addGeneratedTexture(
    scene,
    spec.key,
    canvas,
    () => {
      if (made) b.wiped(spec.code); // a repaint: the canvas was just reset
      made = true;
    },
    (t) => {
      for (const f of spec.frames.values()) t.add(f.name, 0, f.x, f.y, f.w, f.h);
    },
  );
  // the sheet is registered empty, so its wipe check starts when it is ready
  if (tex) {
    textureRegistry.setIntactCheck(spec.key, () => {
      const sheet = b.sheets.get(spec.code);
      if (!sheet?.ready || !sheet.probe) return true;
      const g = canvas.getContext("2d");
      return !!g && canvas.width > 0 && (g.getImageData(sheet.probe[0], sheet.probe[1], 1, 1).data[3] as number) > 0;
    });
  }
  return { canvas, tex };
}
