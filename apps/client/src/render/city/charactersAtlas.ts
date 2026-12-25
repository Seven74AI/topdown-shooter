import type * as Phaser from "phaser";
import { ZOMBIE_TYPES, type ZombieTypeId } from "@topdown/shared";
import { packAtlas, type PlacedFrame } from "./atlasLayout";
import { addGeneratedTexture, type GeneratedTexture } from "./canvasTexture";
import { RebuildPhase, textureRegistry } from "../gfx/textureRegistry";
import { VEIN_STEPS, type BloaterFxData } from "./charBloaterFx";
import { SHEEN_STEPS, sheenSide } from "./charRelight";
import {
  CHAR_PX_PER_R,
  LOOP_TYPES, LOOP_FRAMES,
  bodyBakeSteps,
  charArt,
  charArts,
  charFrameSteps,
  charSheetSpecs,
  charSheets,
  drawCentred,
  artBox,
  artSide,
  sheenBox,
  glowFrame,
  isLoopType,
  isWaveOneFrame,
  sheenFrame,
  sheetOf,
  veinFrame,
  veinSheetOf,
  walkFrame,
  type ArtBox,
  type CharArt,
  type CharBaked,
  type LoopType,
} from "./charactersFrames";
import { isNewZombie, type NewZombieType } from "./newZombieFrames";
import type { ResolvedLook } from "./survivorLook";
import type { PoseBakeGroup, PoseBaked } from "./survivorPoseBake";

export * from "./charactersFrames";
import { BODY_SHEET } from "./newZombieFrames";
export { BODY_SHEET };

/**
 * Story 9.13 (AC 3, B1, B10): the characters' relit pictures, baked at load in a Web Worker (`charactersBakeWorker.ts`,
 * OffscreenCanvas) like the 9.11 buildings: the sheets start with the plain drawings (copied from `atlas_characters`,
 * so the start costs no drawing), each relit picture lands into its own small sheet (one re-upload), the views switch
 * layers on as pictures land. Without a worker (no Worker/OffscreenCanvas, or one that failed or went silent) the main
 * thread bakes in resumable slices under `BAKE_MS_PER_FRAME`. Kept pictures are CPU-backed with a sentinel pixel: a
 * graphics restore repaints them, and re-bakes only if they were wiped. Survivor bodies (Story 7.9's per-player
 * pictures) go through the same worker, ahead of the atlas frames.
 */

/** Character sheets are packed at most this wide (B13: tighter sheets, smaller re-uploads than 2048-wide rows). */
export const CHAR_SHEET_PX = 512;
/** The widest a sheet may be. Story 15.3: the Looter's walk (its bag makes the pictures wide) lies in long rows: no more pixels than a full 512 × 512. Story 15.4: so does the Stalker's run, five in a row; Story 15.5: and the Firefighter's (the air his tank blows, FF-C's loose hose) and Story 15.6: the Lineman's (his cable). */
export const charSheetPx = (key: string): number => (/^chars_looter_[a-z]$/.test(key) ? 2 * CHAR_SHEET_PX : /^chars_stalker_[a-z]$/.test(key) ? 712 : /^chars_(firefighter|lineman)_[a-z]$/.test(key) ? 1.5 * CHAR_SHEET_PX : CHAR_SHEET_PX);
/** Small additive / sprite pictures the views pool (`CharacterFxView`, the drips and sacs). */
export const TEX_CHAR_FX = "chars_fx";
export const FX_SAC = "fx_sac_a";
export const FX_SAC_HALO = "fx_sachalo_a";
export const FX_BUBBLE = "fx_bubble_a";
export const FX_DRIP = "fx_drip_a";
/** px of the sac picture (a unit circle of radius `FX_SAC_PX / 2 − 1`). */
export const FX_SAC_PX = 48;
export const FX_SAC_HALO_PX = 64;
export const FX_BUBBLE_PX = 12;
export const FX_DRIP_PX = 16;

/** A landed picture, kept as pixels (CPU memory: a lost graphics context or an Android wipe can't empty it, B18). */
interface Kept {
  readonly base: ImageData;
  readonly glow: ImageData | null;
  readonly sheen: ImageData | null;
  readonly veins: ImageData | null;
  readonly sentinel: readonly [number, number] | null;
  readonly plain: boolean;
  /**
   * Review M3 (B26): the sheen and vein pictures are written into their sheets and NOT kept (≈ 10 MB): after a lost
   * graphics context the frames that had them are baked again (`rebakeCharsAfterCacheLoss`).
   */
  readonly layersDropped: boolean;
}
/** What a landed primary frame gives the views. */
export interface CharFx {
  readonly glow: boolean;
  readonly sheen: boolean;
  readonly bloater: BloaterFxData | null;
}
const kept = new Map<string, Kept>();
const FX = new Map<string, CharFx>();
/** Story 9.4: relit pictures whose sheet is uploaded (a strike or a fall plays only once its pictures are in). */
const READY = new Set<string>();
/** Story 9.4: the relit picture `frame` is on the GPU (published with its sheet's upload, like `charFx`). */
export function charReady(frame: string): boolean {
  return READY.has(frame);
}
/** Relit walk pictures landed per look (`sheet`): the loop plays once all `LOOP_FRAMES` are in (B10). */
const loopLanded = new Map<string, Set<number>>();
/** The animation data of a landed (relit) primary frame, or undefined (plain: no layers yet). */
export function charFx(frame: string): CharFx | undefined {
  return FX.get(frame);
}
/** Every relit picture of a loop look is in: the view may crossfade its 10 pictures. */
const LOOP_SHEETS: Readonly<Record<LoopType, readonly string[]>> = {
  walker: [0, 1, 2, 3].map((v) => sheetOf("walker", v)),
  runner: [0, 1].map((v) => sheetOf("runner", v)),
  crawler: [0, 1].map((v) => sheetOf("crawler", v)),
  screamer: [0, 1].map((v) => sheetOf("screamer", v)),
  riot: [0, 1].map((v) => sheetOf("riot", v)),
  sleeper: [0, 1].map((v) => sheetOf("sleeper", v)),
  looter: [0, 1, 2].map((v) => sheetOf("looter", v)),
  stalker: [0, 1].map((v) => sheetOf("stalker", v)),
  firefighter: [0, 1, 2].map((v) => sheetOf("firefighter", v)),
  lineman: [0, 1, 2].map((v) => sheetOf("lineman", v)),
  grabber: [0, 1].map((v) => sheetOf("grabber", v)),
  chained: [0, 1, 2, 3, 4, 5, 6, 7, 8].map((v) => sheetOf("chained", v)),
  chained_dog: [0, 1, 2].map((v) => sheetOf("chained_dog", v)),
};
export function loopReady(type: LoopType, v: number): boolean {
  const sheets = LOOP_SHEETS[type];
  return (loopLanded.get(sheets[v % sheets.length] as string)?.size ?? 0) >= LOOP_FRAMES; // built once: no string per frame
}
/**
 * Story 15.2: the cast zombies (Story 15.1: four of the pool per run) whose pictures are wanted. Baking all of them in every run
 * would cost more texture memory with each new one, so a type is baked once the run has it (`requestCast`), and dropped when a new
 * run starts (`forgetCast`).
 */
const castWanted = new Set<NewZombieType>();
const wanted = (a: Pick<CharArt, "cast">): boolean => a.cast === undefined || castWanted.has(a.cast);
/** Every sheet this run uses, in bake order (`charSheets` without the zombies that aren't in its cast). */
export function wantedSheets(): readonly string[] {
  const no = new Set<string>();
  for (const a of charArts()) if (!wanted(a)) no.add(a.sheet);
  return charSheets().filter((k) => !no.has(k));
}
/** How far the bake is (tests, the perf note). */
export function charBakeProgress(): { readonly landed: number; readonly total: number } {
  let landed = 0;
  for (const k of kept.values()) if (!k.plain) landed++;
  let total = 0;
  for (const a of charArts()) if (wanted(a)) total++;
  return { landed, total };
}

/** CPU-backed canvases for the bake and the kept pictures (B17: readbacks don't wait for the GPU; Android doesn't empty them). */
const makeCanvas = (w: number, h: number): HTMLCanvasElement => {
  const c = document.createElement("canvas");
  c.width = Math.max(1, w);
  c.height = Math.max(1, h);
  c.getContext("2d", { willReadFrequently: true });
  return c;
};
/** A picture from the bake: a canvas (main-thread bake) or pixels (the worker's, B17). */
export type Pic = CanvasImageSource | ImageData;
const isPixels = (p: Pic): p is ImageData => typeof ImageData !== "undefined" ? p instanceof ImageData : "data" in p && !("getContext" in p);
/** A CPU-backed canvas copy of a bake picture (tests and SurvivorLookTextures use it too). */
export function cpuCopy(src: Pic, w: number, h: number, make: (w: number, h: number) => HTMLCanvasElement): HTMLCanvasElement {
  const c = make(w, h);
  const g = c.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D;
  if (isPixels(src)) g.putImageData(src, 0, 0);
  else g.drawImage(src, 0, 0, w, h);
  return c;
}
/** A pixel known to be opaque (the restore check, as 9.11's sentinel). */
function sentinelOf(p: ImageData): readonly [number, number] | null {
  const y = Math.floor(p.height / 2);
  for (let x = 0; x < p.width; x++) if ((p.data[(y * p.width + x) * 4 + 3] as number) > 128) return [x, y];
  return null;
}
/** A bake picture as pixels (the worker's already are; others are read back once). */
export function picPixels(p: Pic, w: number, h: number): ImageData {
  return toPixels(p, w, h, makeCanvas);
}
/** A bake picture as pixels of `w × h` (the worker's are already; the main-thread bake's canvases are read back once). */
function toPixels(p: Pic, w: number, h: number, make: (w: number, h: number) => HTMLCanvasElement): ImageData {
  if (isPixels(p) && p.width === w && p.height === h) return p;
  const c = cpuCopy(p, w, h, make);
  const d = (c.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D).getImageData(0, 0, w, h);
  c.width = 0;
  return d;
}


/** A survivor body bake (Story 7.9's per-player picture), its answer back to `SurvivorLookTextures`. */
export interface BodyJob {
  /** Unique per request (a newer request for the same `key` replaces an older one). */
  readonly id: number;
  /** The caller's body (one per player). */
  readonly key: string;
  readonly look: ResolvedLook;
}
export interface BodyDone {
  readonly pack: Pic;
  readonly nopack: Pic;
  readonly sheenPack: Pic | null;
  readonly sheenNopack: Pic | null;
}
type BodyCb = (d: BodyDone) => void;
/** Story 9.3 (BK-A): a pose group bake (a player's base or one family's arms, or the shared kit with `look` null). */
export interface PoseJob {
  readonly id: number;
  /** The caller's group key (one request per key: a newer one replaces the older). */
  readonly key: string;
  readonly group: PoseBakeGroup;
  readonly look: ResolvedLook | null;
}
export type PoseDone = readonly PoseBaked<Pic>[];
type PoseCb = (d: PoseDone) => void;

/** A finished picture (worker or main thread) on its way into its sheet. */
interface Done {
  readonly frame: string;
  readonly base: Pic;
  readonly glow: Pic | null;
  readonly sheen: Pic | null;
  readonly veins: Pic | null;
  readonly bloater: BloaterFxData | null;
  readonly plain: boolean;
}
interface Sheet {
  readonly key: string;
  readonly canvas: HTMLCanvasElement;
  readonly frames: ReadonlyMap<string, PlacedFrame>;
  tex: GeneratedTexture | null;
  dirty: boolean;
  /**
   * Review M1: what the views may use once this sheet's pixels are on the GPU (a look's FX data, a walk picture counted
   * for its loop). Published right after the sheet's upload, never at landing: a view never shows a frame that is
   * still transparent in the texture.
   */
  readonly pending: (() => void)[];
}
type Task = { readonly kind: "frame"; readonly frame: string; readonly plain: boolean } | { readonly kind: "body"; readonly body: BodyJob } | { readonly kind: "pose"; readonly pose: PoseJob };

export interface CharBake {
  queue: Task[];
  job: { readonly task: Task; readonly steps: Generator<number, unknown, void> } | null;
  readonly make: (w: number, h: number) => HTMLCanvasElement;
  lastUnits: number;
  readonly sheets: Map<string, Sheet>;
  worker: Worker | null;
  inFlight: Task[];
  readonly arrived: Done[];
  readonly bodiesArrived: { readonly id: number; readonly d: BodyDone }[];
  readonly bodyCbs: Map<number, BodyCb>;
  /** Story 9.3: pose groups back from the worker, and their callbacks. */
  readonly posesArrived: { readonly id: number; readonly d: PoseDone }[];
  readonly poseCbs: Map<number, PoseCb>;
  gen: number;
  useWorker: boolean;
  workerDeadline: number;
  lastPump: number;
  /** GPU uploads this pump (a sheet made or refreshed): at most one a frame where it can wait (review M3). */
  uploads: number;
  /** The last pump made sheets (setup), not landings. */
  setupFrame: boolean;
  /** Sheets not made yet (−1: not counted yet; 0 once all are made or none are made by the bake). */
  sheetsLeft: number;
  /** Frees what making the sheets needed (the atlas copy), once all are made. */
  releaseSheetSource?: () => void;
  /** Makes a sheet that isn't made yet (the game's; tests pass their sheets in). */
  makeSheet?: (key: string) => Sheet | null;
  /** Nothing in progress after the last pump (the next pump returns at once unless something new came in). */
  idle: boolean;
  /** Stats for the perf note (`window.__charBake`): main-thread max per pump, when the last picture landed. */
  readonly stats: { startMs: number; doneMs: number; maxPumpMs: number; landed: number; worker: boolean; fromWorker: number; onMain: number; waveOneMs: number; maxLandMs: number; maxRefreshMs: number; maxBodyMs: number; maxPoseMs: number; maxKeepMs: number; setupMs: number; keptBytes: number; sheetBytes: number; maxSheetMs: number; sheetsDoneMs: number; setupFrames: number; maxSetupFrameMs: number };
}
let bake: CharBake | null = null;

/** A worker silent this long after a post (or its last picture) is given up on (as `buildingsAtlas.ts`). */
export const WORKER_TIMEOUT_MS = 20_000;
/** The main-thread fallback's budget per frame: the time guard (the work cap only bounds a frozen clock in tests). */
export const BAKE_UNITS_PER_FRAME = 400_000;
export const BAKE_MS_PER_FRAME = 4;
/** Review M3: the sheets' setup runs in chunks of this much main-thread time (instead of one long task at the start). */
export const SHEET_MS_PER_FRAME = 12;

/** Writes step `k` of `steps` side by side in `img` into frame `name` (raw pixels: no drawing, no new canvas). */
function put(sheet: Sheet, name: string, img: ImageData, k = 0, steps = 1): void {
  const f = sheet.frames.get(name);
  if (!f) return;
  const w = img.width / steps;
  (sheet.canvas.getContext("2d") as CanvasRenderingContext2D).putImageData(img, f.x - k * w, f.y, k * w, 0, Math.min(w, f.w), Math.min(img.height, f.h));
  sheet.dirty = true;
}
function paintKept(sheet: Sheet, frame: string, k: Kept, veinSheet?: Sheet): void {
  put(sheet, frame, k.base);
  if (k.glow) put(sheet, glowFrame(frame), k.glow);
  if (k.sheen) for (let s = 0; s < SHEEN_STEPS; s++) put(sheet, sheenFrame(frame, s), k.sheen, s, SHEEN_STEPS);
  if (k.veins && veinSheet) paintVeins(veinSheet, frame, k.veins);
}
function paintVeins(sheet: Sheet, frame: string, veins: ImageData): void {
  for (let s = 0; s < VEIN_STEPS; s++) put(sheet, veinFrame(frame, s), veins, s, VEIN_STEPS);
}

/** A picture of a walk loop: 1 its zombie's name in the atlas, 2 its number. From the types themselves, so a new one can't be forgotten. */
const LOOP_FRAME = new RegExp(`^(zombie_(?:${LOOP_TYPES.join("|")})_[a-z])_w(\\d)$`);

/** Keeps a finished picture (cache + animation data) and draws it into its sheet. */
function keep(b: CharBake, d: Done): void {
  const a = charArt(d.frame);
  if (a && !wanted(a)) return; // Story 15.2: asked for in the last run
  if (a && !b.sheets.has(a.sheet) && b.makeSheet?.(a.sheet)) b.uploads++;
  if (a?.bloater && !b.sheets.has(veinSheetOf(a.bloater.look)) && b.makeSheet?.(veinSheetOf(a.bloater.look))) b.uploads++;
  const sheet = a ? b.sheets.get(a.sheet) : undefined;
  if (!a || !sheet) return;
  if (d.plain && kept.get(d.frame)?.plain === false) return; // a relit picture is already in
  const n = artSide(a);
  const box = artBox(a);
  const sb = sheenBox(a);
  const base = toPixels(d.base, box.w, box.h, b.make);
  const glow = d.glow && a.glows ? toPixels(d.glow, box.w, box.h, b.make) : null; // a glow the frame list doesn't expect is dropped (a test keeps them in step)
  const sheen = d.sheen ? toPixels(d.sheen, sb.w * SHEEN_STEPS, sb.h, b.make) : null;
  const veins = d.veins ? toPixels(d.veins, n * VEIN_STEPS, n, b.make) : null;
  const painted: Kept = { base, glow, sheen, veins, sentinel: sentinelOf(base), plain: d.plain, layersDropped: false };
  paintKept(sheet, d.frame, painted, a.bloater ? b.sheets.get(veinSheetOf(a.bloater.look)) : undefined);
  const k: Kept = { ...painted, sheen: null, veins: null, layersDropped: sheen !== null || veins !== null };
  const was = kept.get(d.frame);
  if (was) b.stats.keptBytes -= keptSize(was);
  kept.set(d.frame, k);
  b.stats.keptBytes += keptSize(k);
  if (d.plain) return;
  const fx: CharFx | null = a.primary ? { glow: glow !== null, sheen: sheen !== null, bloater: d.bloater } : null;
  const m = LOOP_FRAME.exec(d.frame);
  const publish = (): void => {
    READY.add(d.frame);
    if (fx) FX.set(d.frame, fx);
    if (m) {
      const set = loopLanded.get(a.sheet) ?? new Set<number>();
      set.add(Number(m[2]));
      loopLanded.set(a.sheet, set);
    }
  };
  const veinSheet = a.bloater ? b.sheets.get(veinSheetOf(a.bloater.look)) : undefined;
  if (veinSheet && veins) {
    // a Bloater's FX is published once BOTH its sheet and its vein sheet are uploaded (re-review nit: no late veins)
    let left = 2;
    const both = (): void => {
      if (--left === 0) publish();
    };
    sheet.pending.push(both);
    veinSheet.pending.push(both);
  } else sheet.pending.push(publish);
  b.stats.landed++;
  if (b.stats.waveOneMs === 0 && isWaveOneFrame(d.frame) && charArts().every((x) => !isWaveOneFrame(x.frame) || kept.get(x.frame)?.plain === false)) b.stats.waveOneMs = performance.now();
}
const keptSize = (k: Kept): number => k.base.data.length + (k.glow?.data.length ?? 0) + (k.sheen?.data.length ?? 0) + (k.veins?.data.length ?? 0);
/** The sheets a landing needs that aren't made yet (review M3). */
function sheetsMissing(b: CharBake, frame: string): boolean {
  const a = charArt(frame);
  if (!a || !b.makeSheet || !wanted(a)) return false;
  return !b.sheets.has(a.sheet) || (a.bloater !== undefined && !b.sheets.has(veinSheetOf(a.bloater.look)));
}
function closeAll(...s: (Pic | null)[]): void {
  for (const x of s) if (x && "close" in x) (x as ImageBitmap).close();
}

function startSteps(b: CharBake, t: Task): Generator<number, unknown, void> {
  if (t.kind === "body") return bodySteps(t.body.look, b.make);
  if (t.kind === "pose") return poseSteps(t.pose.group, t.pose.look, b.make);
  return charFrameSteps(charArt(t.frame) as CharArt, b.make, t.plain);
}
function* bodySteps(look: ResolvedLook, make: (w: number, h: number) => HTMLCanvasElement): Generator<number, BodyDone, void> {
  const p = yield* bodyBakeSteps(look, true, make);
  const q = yield* bodyBakeSteps(look, false, make);
  return { pack: p.base, nopack: q.base, sheenPack: p.sheen, sheenNopack: q.sheen };
}

/**
 * Advances the bake: takes in the worker's pictures, or (no worker) bakes on the main thread in resumable slices until
 * `budgetUnits` or `budgetMs`; then re-uploads each touched sheet once. Returns true while pictures are still coming.
 */
export function pumpCharBake(b: CharBake, budgetUnits: number, budgetMs: number, now: () => number = () => performance.now()): boolean {
  // finished and nothing new asked for: nothing to do (no sheet walk per frame once the bake is over)
  if (b.idle && (b.makeSheet === undefined || b.sheetsLeft === 0) && b.queue.length === 0 && b.arrived.length === 0 && b.bodiesArrived.length === 0 && b.posesArrived.length === 0 && b.inFlight.length === 0 && b.job === null && b.worker === null) {
    b.lastPump = 0; // review M2: an idle gap is not a frozen tab (a later request must not push the worker deadline out by it)
    return false;
  }
  b.idle = false;
  b.uploads = 0;
  b.setupFrame = false;
  // review M3: the sheets are paged in first, one a frame and nothing else that frame (the worker's pictures wait in
  // `arrived`), so a frame never pays for a sheet and a landing together; views make a sheet they need on demand
  if (b.makeSheet && b.sheetsLeft !== 0) {
    const all = wantedSheets();
    const tS = now();
    let key: string | undefined;
    // the setup in chunks: sheets until SHEET_MS_PER_FRAME is used (at least one), the pictures wait meanwhile
    while ((key = all.find((k) => !b.sheets.has(k))) !== undefined) {
      b.makeSheet(key);
      if (now() - tS >= SHEET_MS_PER_FRAME) break;
    }
    b.stats.setupFrames++;
    b.stats.maxSetupFrameMs = Math.max(b.stats.maxSetupFrameMs, now() - tS);
    b.sheetsLeft = all.filter((k) => !b.sheets.has(k)).length;
    if (b.sheetsLeft === 0) {
      b.stats.sheetsDoneMs = now();
      b.releaseSheetSource?.(); // the atlas copy is done with (a restore draws plain pictures from the code)
    }
    b.setupFrame = true; // this pump made sheets (setup): reported apart from the bake's per-frame landings
    if (b.useWorker && b.queue.length > 0) sendToWorker(b);
    return true;
  }
  // pictures that arrived land within the frame's budget (at least one per frame): a burst from the worker is spread
  const tLand = now();
  let landedNow = 0;
  const landMs = budgetMs / 2;
  while (b.bodiesArrived.length > 0 && (landedNow === 0 || now() - tLand < landMs)) {
    const r = b.bodiesArrived.shift() as { readonly id: number; readonly d: BodyDone };
    b.inFlight = b.inFlight.filter((t) => t.kind !== "body" || t.body.id !== r.id);
    const cb = b.bodyCbs.get(r.id);
    b.bodyCbs.delete(r.id);
    const t0 = now();
    cb?.(r.d);
    b.stats.maxBodyMs = Math.max(b.stats.maxBodyMs, now() - t0);
    closeAll(r.d.pack, r.d.nopack, r.d.sheenPack, r.d.sheenNopack);
    landedNow++;
  }
  // Story 9.3: a pose group lands whole (its pictures + one upload of its own texture), at most one a frame; review L7:
  // groups cancelled meanwhile are dropped without using the frame's landing
  while (b.posesArrived.length > 0 && !b.poseCbs.has((b.posesArrived[0] as { readonly id: number }).id)) {
    const r = b.posesArrived.shift() as { readonly id: number };
    b.inFlight = b.inFlight.filter((t) => t.kind !== "pose" || t.pose.id !== r.id);
  }
  if (b.posesArrived.length > 0 && landedNow === 0) {
    const r = b.posesArrived.shift() as { readonly id: number; readonly d: PoseDone };
    b.inFlight = b.inFlight.filter((t) => t.kind !== "pose" || t.pose.id !== r.id);
    const cb = b.poseCbs.get(r.id);
    b.poseCbs.delete(r.id);
    const t0 = now();
    cb?.(r.d);
    b.stats.maxPoseMs = Math.max(b.stats.maxPoseMs, now() - t0);
    landedNow++;
  }
  while (b.arrived.length > 0 && (landedNow === 0 || now() - tLand < landMs)) {
    // review M3: one GPU upload a frame — a picture whose sheet isn't made yet waits if this frame's upload is spent
    if (b.uploads > 0 && sheetsMissing(b, (b.arrived[0] as Done).frame)) break;
    const d = b.arrived.shift() as Done;
    const t0 = now();
    keep(b, d);
    b.stats.maxKeepMs = Math.max(b.stats.maxKeepMs, now() - t0);
    b.inFlight = b.inFlight.filter((t) => t.kind !== "frame" || t.frame !== d.frame || t.plain !== d.plain);
    closeAll(d.base, d.glow, d.sheen, d.veins);
    landedNow++;
  }
  b.stats.maxLandMs = Math.max(b.stats.maxLandMs, now() - tLand);
  const tPump = now();
  if (b.lastPump > 0 && tPump - b.lastPump > 1000) b.workerDeadline += tPump - b.lastPump; // a frozen tab isn't a silent worker
  b.lastPump = tPump;
  if (b.worker) {
    if (b.inFlight.length > 0 && tPump > b.workerDeadline) workerFailed(b);
    else if (b.inFlight.length === 0 && b.queue.length === 0) {
      b.worker.terminate();
      b.worker = null;
    } else if (b.queue.length > 0) sendToWorker(b);
  } else if (b.useWorker && b.queue.length > 0) sendToWorker(b);
  let units = 0;
  if (!b.worker && !(b.useWorker && b.inFlight.length > 0)) {
    const t0 = now();
    while (b.job || b.queue.length > 0) {
      if (!b.job) {
        const task = b.queue.shift() as Task;
        b.job = { task, steps: startSteps(b, task) };
      }
      const st = b.job.steps.next();
      if (st.done) {
        const t = b.job.task;
        b.job = null;
        b.stats.onMain++;
        if (t.kind === "body") {
          const r = st.value as BodyDone;
          const cb = b.bodyCbs.get(t.body.id);
          b.bodyCbs.delete(t.body.id);
          cb?.(r);
          for (const c of [r.pack, r.nopack, r.sheenPack, r.sheenNopack]) if (c) (c as HTMLCanvasElement).width = 0;
        } else if (t.kind === "pose") {
          const r = st.value as PoseBaked<HTMLCanvasElement>[];
          const cb = b.poseCbs.get(t.pose.id);
          b.poseCbs.delete(t.pose.id);
          cb?.(r);
          for (const p of r) for (const c of [p.base, p.glow, p.sheen]) if (c) c.width = 0;
        } else {
          const r = st.value as CharBaked;
          keep(b, { frame: t.frame, base: r.base, glow: r.glow, sheen: r.sheen, veins: r.veins, bloater: r.bloater, plain: r.plain });
          for (const c of [r.base, r.glow, r.sheen, r.veins]) if (c) c.width = 0;
        }
      } else units += st.value;
      if (units >= budgetUnits || now() - t0 >= budgetMs) break;
    }
  }
  b.lastUnits = units;
  const tRef = now();
  // one sheet upload per frame (the others stay dirty for the next frames): a burst never stacks uploads. A sheet with
  // readiness waiting goes first; its readiness is published once its pixels are uploaded (review M1)
  let up: Sheet | null = null;
  if (b.uploads === 0) for (const sh of b.sheets.values()) {
    if (!sh.dirty) continue;
    if (sh.pending.length > 0) {
      up = sh;
      break;
    }
    up ??= sh;
  }
  if (up) {
    b.uploads++;
    up.dirty = false;
    up.tex?.refresh();
    for (const f of up.pending.splice(0)) f();
  }
  b.stats.maxRefreshMs = Math.max(b.stats.maxRefreshMs, now() - tRef);
  let anyDirty = false;
  for (const sh of b.sheets.values()) if (sh.dirty) anyDirty = true;
  const busy = (b.makeSheet !== undefined && b.sheetsLeft !== 0) || anyDirty || b.job !== null || b.queue.length > 0 || b.worker !== null || b.inFlight.length > 0 || b.arrived.length > 0 || b.bodiesArrived.length > 0 || b.posesArrived.length > 0;
  if (!busy && b.stats.doneMs === 0 && b.stats.landed > 0) b.stats.doneMs = now();
  b.idle = !busy;
  return busy;
}

/** The views' per-frame call (`ZombieView.update`, `SurvivorLookTextures.beginFrame`): once per frame at most. */
let lastPumpFrame = -1;
export function pumpCharacters(budgetUnits = BAKE_UNITS_PER_FRAME, budgetMs = BAKE_MS_PER_FRAME, frame = -2): boolean {
  if (!bake) return false;
  if (frame >= 0) {
    if (frame === lastPumpFrame) return true;
    lastPumpFrame = frame;
  }
  const t0 = performance.now();
  const busy = pumpCharBake(bake, budgetUnits, budgetMs);
  const dt = performance.now() - t0;
  if (!bake.setupFrame && dt > bake.stats.maxPumpMs) bake.stats.maxPumpMs = dt; // the setup chunks are measured apart (maxSetupFrameMs)
  return busy;
}

function workerBakeAvailable(): boolean {
  return typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined" && typeof OffscreenCanvas.prototype.transferToImageBitmap === "function";
}

/** What the worker posts back. */
export type CharWorkerResult =
  | { readonly gen: number; readonly kind: "frame"; readonly frame: string; readonly plain: boolean; readonly base: ImageData; readonly glow: ImageData | null; readonly sheen: ImageData | null; readonly veins: ImageData | null; readonly bloater: BloaterFxData | null }
  | { readonly gen: number; readonly kind: "body"; readonly id: number; readonly pack: ImageData; readonly nopack: ImageData; readonly sheenPack: ImageData | null; readonly sheenNopack: ImageData | null }
  | { readonly gen: number; readonly kind: "pose"; readonly id: number; readonly pics: readonly PoseBaked<ImageData>[] };
/** What the main thread posts: frames to bake (in order), bodies first. */
export interface CharWorkerJob {
  readonly gen: number;
  readonly frames: readonly { readonly frame: string; readonly plain: boolean }[];
  readonly bodies: readonly BodyJob[];
  /** Story 9.3: pose groups (after the bodies, before the frames). */
  readonly poses: readonly PoseJob[];
  /** Story 9.3 review L7: pose group keys no longer wanted (the worker drops them if not baked yet). */
  readonly cancelPoses?: readonly string[];
  /** Story 15.2: these frames next, in this order (whether they come with this message or were sent before). */
  readonly first?: readonly string[];
}

function sendToWorker(b: CharBake): void {
  if (b.queue.length === 0) return;
  if (!b.worker) {
    try {
      b.worker = new Worker(new URL("./charactersBakeWorker.ts", import.meta.url), { type: "module" });
    } catch {
      b.worker = null;
      b.useWorker = false;
      b.stats.worker = false;
      return;
    }
    b.worker.onmessage = (e: MessageEvent<CharWorkerResult>) => receiveCharWorkerResult(b, e.data);
    b.worker.onerror = () => workerFailed(b);
  }
  const tasks = b.queue;
  b.queue = [];
  b.inFlight.push(...tasks);
  b.workerDeadline = performance.now() + WORKER_TIMEOUT_MS;
  const job: CharWorkerJob = {
    gen: b.gen,
    frames: tasks.flatMap((t) => (t.kind === "frame" ? [{ frame: t.frame, plain: t.plain }] : [])),
    bodies: tasks.flatMap((t) => (t.kind === "body" ? [t.body] : [])),
    poses: tasks.flatMap((t) => (t.kind === "pose" ? [t.pose] : [])),
  };
  b.worker.postMessage(job);
}

/** A picture from the worker: kept for the next pump, or (an older generation's) dropped and freed. */
export function receiveCharWorkerResult(b: CharBake, r: CharWorkerResult, now = performance.now()): void {
  b.workerDeadline = now + WORKER_TIMEOUT_MS; // any answer shows the worker is alive
  b.stats.fromWorker++;
  if (r.gen !== b.gen) {
    if (r.kind === "frame") closeAll(r.base, r.glow, r.sheen, r.veins);
    else if (r.kind === "body") closeAll(r.pack, r.nopack, r.sheenPack, r.sheenNopack);
    return;
  }
  if (r.kind === "frame") b.arrived.push({ frame: r.frame, base: r.base, glow: r.glow, sheen: r.sheen, veins: r.veins, bloater: r.bloater, plain: r.plain });
  else if (r.kind === "pose") b.posesArrived.push({ id: r.id, d: r.pics });
  else b.bodiesArrived.push({ id: r.id, d: { pack: r.pack, nopack: r.nopack, sheenPack: r.sheenPack, sheenNopack: r.sheenNopack } });
}

/** The worker failed or went silent: closed; the main thread bakes what it didn't send back (and the rest). */
export function workerFailed(b: CharBake): void {
  if (b.worker) {
    b.worker.onmessage = null;
    b.worker.onerror = null;
    b.worker.terminate();
  }
  b.worker = null;
  b.useWorker = false;
  b.stats.worker = false;
  // bodies first, as the worker would have; plain pictures already landed, and answers already received (review L2), are
  // not baked again
  const answered = (t: Task): boolean =>
    t.kind === "body" ? b.bodiesArrived.some((r) => r.id === t.body.id) : t.kind === "pose" ? b.posesArrived.some((r) => r.id === t.pose.id) : b.arrived.some((d) => d.frame === t.frame && d.plain === t.plain);
  const back = b.inFlight.filter((t) => !(t.kind === "frame" && t.plain && kept.has(t.frame)) && !answered(t));
  b.queue = [...back.filter((t) => t.kind === "body"), ...back.filter((t) => t.kind === "pose"), ...back.filter((t) => t.kind === "frame"), ...b.queue];
  b.inFlight = [];
}

/** The tasks of a full bake: B10's plain first pictures of the new designs, bodies, then every relit frame. */
export function allTasks(): Task[] {
  const plain: Task[] = charArts().filter((a) => a.plainFirst && wanted(a) && !kept.has(a.frame)).map((a) => ({ kind: "frame", frame: a.frame, plain: true }));
  const relit: Task[] = charArts().filter((a) => wanted(a) && kept.get(a.frame)?.plain !== false).map((a) => ({ kind: "frame", frame: a.frame, plain: false }));
  return [...plain, ...relit];
}

/**
 * On a graphics restore (cache phase), as 9.11 does. The kept base and glow pictures are pixels in the JS heap (B18):
 * a lost context or an Android canvas wipe cannot empty them, so the sheets' repaint writes them back. The sheen and
 * vein pictures are not kept (B26): the frames that had them are baked again (a few seconds in the worker; until then
 * those layers are blank, the bodies are not). The sentinel check stays as a safety net (tests exercise it): if
 * pixels were ever gone, the cache is dropped and everything is baked again, bodies first (an interrupted body job is
 * queued again). Returns how many tasks were queued.
 */
export function rebakeCharsAfterCacheLoss(b: CharBake | null = bake): number {
  if (kept.size === 0) return 0;
  let intact = true;
  for (const k of kept.values()) {
    if (!k.sentinel) continue;
    if ((k.base.data[(k.sentinel[1] * k.base.width + k.sentinel[0]) * 4 + 3] as number) === 0) intact = false;
  }
  if (intact) {
    if (!b) return 0;
    const again: Task[] = [];
    for (const [frame, k] of kept) if (k.layersDropped && !b.queue.some((t) => t.kind === "frame" && t.frame === frame && !t.plain)) again.push({ kind: "frame", frame, plain: false });
    if (again.length === 0) return 0;
    b.queue.push(...again);
    b.idle = false;
    if (b.useWorker) sendToWorker(b);
    return again.length;
  }
  kept.clear();
  FX.clear();
  READY.clear();
  loopLanded.clear();
  if (!b) return 0;
  const interrupted = b.job && b.job.task.kind !== "frame" ? [b.job.task] : [];
  b.job?.steps.return(undefined);
  b.job = null;
  b.gen++;
  const bodies = [...interrupted, ...b.inFlight, ...b.queue].filter((t) => t.kind !== "frame"); // bodies and pose groups
  b.inFlight = [];
  b.arrived.length = 0;
  b.bodiesArrived.length = 0;
  b.posesArrived.length = 0;
  for (const sh of b.sheets.values()) sh.pending.length = 0; // re-review NEW-1: no readiness of a wiped picture comes back
  b.stats.doneMs = 0;
  b.queue = [...bodies, ...allTasks()];
  if (b.worker) {
    b.worker.onmessage = null;
    b.worker.onerror = null;
    b.worker.terminate();
    b.worker = null;
  }
  if (b.useWorker) sendToWorker(b);
  return b.queue.length + b.inFlight.length;
}

/** A bake over `sheets` (tests make them with a node canvas); main-thread until `useWorker`. */
export function newCharBake(sheets: Map<string, Sheet>, make: (w: number, h: number) => HTMLCanvasElement, queue: Task[] = allTasks()): CharBake {
  return { queue, job: null, make, lastUnits: 0, sheets, worker: null, inFlight: [], arrived: [], bodiesArrived: [], bodyCbs: new Map(), posesArrived: [], poseCbs: new Map(), gen: 0, useWorker: false, workerDeadline: 0, lastPump: 0, uploads: 0, setupFrame: false, sheetsLeft: -1, idle: false, stats: { startMs: 0, doneMs: 0, maxPumpMs: 0, landed: 0, worker: false, fromWorker: 0, onMain: 0, waveOneMs: 0, maxLandMs: 0, maxRefreshMs: 0, maxBodyMs: 0, maxPoseMs: 0, maxKeepMs: 0, setupMs: 0, keptBytes: 0, sheetBytes: 0, maxSheetMs: 0, sheetsDoneMs: 0, setupFrames: 0, maxSetupFrameMs: 0 } };
}
/** A sheet over a canvas (tests). */
export function newSheet(key: string, canvas: HTMLCanvasElement): Sheet {
  const layout = packAtlas(charSheetSpecs(key), charSheetPx(key));
  canvas.width = layout.width;
  canvas.height = layout.height;
  return { key, canvas, frames: new Map(layout.frames.map((f) => [f.name, f])), tex: null, dirty: false, pending: [] };
}
export function clearCharCacheForTests(): void {
  kept.clear();
  FX.clear();
  READY.clear();
  loopLanded.clear();
  bake = null;
  castWanted.clear();
  castMask = 0;
  castShown = 0;
  castFirst = 0;
  lastPumpFrame = -1;
  bodyIdOf.clear();
  poseIdOf.clear();
}
/** Tests (views without a bake): a frame's animation data as if its relit picture had landed; a loop look as fully landed. */
export function setCharFxForTests(frame: string, fx: CharFx): void {
  FX.set(frame, fx);
}
/** Tests: relit picture `frame` as landed and uploaded. */
export function setCharReadyForTests(frame: string): void {
  READY.add(frame);
}
export function setLoopReadyForTests(type: LoopType, v: number): void {
  loopLanded.set(sheetOf(type, v), new Set(Array.from({ length: LOOP_FRAMES }, (_, k) => k)));
}
/** Tests: empties every kept picture's pixels (what a wipe would do to a canvas). */
export function wipeKeptForTests(): void {
  for (const k of kept.values()) k.base.data.fill(0);
}
/** Tests: the bake made by `ensureCharacterSheets` (or set by `setCharBakeForTests`). */
export function charBakeForTests(): CharBake | null {
  return bake;
}
export function setCharBakeForTests(b: CharBake | null): void {
  bake = b;
}

let castMask = 0;
let castFirst = 0;
/** The frames of cast type `type` that aren't relit yet: each look's plain first picture, then what stands still (a watched Stalker: a phone that joins would see it stand in a running picture), then the first look (the card's), then the rest. */
function castFrames(type: NewZombieType): { readonly frame: string; readonly plain: boolean }[] {
  const mine = charArts().filter((a) => a.cast === type && kept.get(a.frame)?.plain !== false);
  const card = `_${type}_a_`;
  const first = (a: CharArt): number => (type === "stalker" && /_(still|near)$/.test(a.frame) ? 0 : a.frame.includes(card) ? 1 : 2);
  const relit = [0, 1, 2].flatMap((k) => mine.filter((a) => first(a) === k));
  return [...mine.filter((a) => a.plainFirst && !kept.has(a.frame)).map((a) => ({ frame: a.frame, plain: true })), ...relit.map((a) => ({ frame: a.frame, plain: false }))];
}
/**
 * Story 15.2: this run has the cast zombies of `mask` (bit = `ZOMBIE_TYPES` index); `coming`: the one whose card is due
 * (index + 1, 0 none), baked before everything else that waits. Cheap when nothing changed (called every frame). A type once
 * asked for stays for the run.
 */
export function requestCast(mask: number, coming = 0): void {
  const b = bake;
  if (!b || ((mask & ~castMask) === 0 && (coming === castFirst || coming === 0))) return;
  const added: Task[] = [];
  const add = (ix: number): void => {
    const type = ZOMBIE_TYPES[ix];
    if (type === undefined || !isNewZombie(type) || castWanted.has(type)) return;
    castWanted.add(type);
    for (const f of castFrames(type)) added.push({ kind: "frame", ...f });
  };
  if (coming > 0) add(coming - 1);
  for (let ix = 0; ix < ZOMBIE_TYPES.length; ix++) if ((mask >>> ix) & 1) add(ix);
  castMask |= mask | (coming > 0 ? 1 << (coming - 1) : 0);
  if (coming > 0) castFirst = coming;
  const type = coming > 0 ? ZOMBIE_TYPES[coming - 1] : undefined;
  const first = type !== undefined && isNewZombie(type) ? castFrames(type) : [];
  if (added.length === 0 && first.length === 0) return;
  b.queue.push(...added);
  if (first.length > 0) {
    const names = new Set(first.map((f) => f.frame));
    const early = (t: Task): boolean => t.kind === "frame" && names.has(t.frame);
    const other = b.queue.filter((t) => t.kind !== "frame");
    b.queue = [...other, ...b.queue.filter(early), ...b.queue.filter((t) => t.kind === "frame" && !early(t))];
  }
  if (added.length > 0) b.sheetsLeft = -1;
  b.idle = false;
  b.stats.doneMs = 0;
  if (!b.useWorker) return;
  sendToWorker(b);
  if (first.length > 0) b.worker?.postMessage({ gen: b.gen, frames: [], bodies: [], poses: [], first: first.map((f) => f.frame) } satisfies CharWorkerJob);
}
/** The cast types that have been on the screen in this run (bits as `castMask`). */
let castShown = 0;
/**
 * Story 15.2: a zombie of type index `ix` is on the screen: its pictures are needed whatever the cast says (dev switches).
 * Story 15.7: the first time, before everything else that waits: who joins late saw a Grabber hold in its walk picture for as
 * long as every other zombie took (it is the last type of the list).
 */
export function castSeen(ix: number): void {
  if (!bake || ((castShown >>> ix) & 1) === 1) return;
  castShown |= 1 << ix;
  requestCast(castMask | (1 << ix), ix + 1);
}

/** Story 15.2: a new run starts (its views aren't made yet): the last run's cast zombies leave the texture memory. */
export function forgetCast(scene: Phaser.Scene): void {
  castShown = 0;
  const b = bake;
  if (!b || castWanted.size === 0) return;
  const mine = (frame: string): boolean => charArt(frame)?.cast !== undefined;
  const isMine = (t: Task): boolean => t.kind === "frame" && mine(t.frame);
  if (b.job && isMine(b.job.task)) {
    b.job.steps.return(undefined);
    b.job = null;
  }
  b.queue = b.queue.filter((t) => !isMine(t));
  b.inFlight = b.inFlight.filter((t) => !isMine(t));
  for (let i = b.arrived.length - 1; i >= 0; i--) if (mine((b.arrived[i] as Done).frame)) b.arrived.splice(i, 1);
  const sheets = new Set<string>();
  for (const a of charArts()) {
    if (a.cast === undefined) continue;
    sheets.add(a.sheet);
    const k = kept.get(a.frame);
    if (k) b.stats.keptBytes -= keptSize(k);
    kept.delete(a.frame);
    FX.delete(a.frame);
    READY.delete(a.frame);
    loopLanded.delete(a.sheet);
  }
  for (const key of sheets) {
    const sh = b.sheets.get(key);
    if (!sh) continue;
    b.stats.sheetBytes -= sh.canvas.width * sh.canvas.height * 4;
    textureRegistry.unregister(key);
    if (scene.textures.exists(key)) scene.textures.remove(key);
    sh.canvas.width = 0;
    b.sheets.delete(key);
  }
  castWanted.clear();
  castMask = 0;
  castFirst = 0;
}

let nextBodyId = 1;
const bodyIdOf = new Map<string, number>();
/**
 * Story 7.9 bodies: asks for `look` relit for body `key` (one per player; a newer request replaces the older one,
 * whose answer is then dropped). `cb` runs from a pump with the pictures (valid only during the call). Returns false
 * when there is no bake (the caller keeps its plain body).
 */
export function requestBodyRelight(key: string, look: ResolvedLook, cb: BodyCb): boolean {
  const b = bake;
  if (!b) return false;
  cancelBodyRelight(key);
  const id = nextBodyId++;
  bodyIdOf.set(key, id);
  b.bodyCbs.set(id, cb);
  b.queue.unshift({ kind: "body", body: { id, key, look } });
  if (b.useWorker) sendToWorker(b);
  return true;
}
/** A body request is no longer wanted (the player left or changed look): its answer is dropped. */
export function cancelBodyRelight(key: string): void {
  const b = bake;
  const id = bodyIdOf.get(key);
  if (!b || id === undefined) return;
  bodyIdOf.delete(key);
  b.bodyCbs.delete(id);
  const mine = (t: Task): boolean => t.kind === "body" && t.body.id === id;
  b.queue = b.queue.filter((t) => !mine(t));
  b.inFlight = b.inFlight.filter((t) => !mine(t)); // the worker drops it too (same key), or its late answer is ignored
  if (b.job && mine(b.job.task)) {
    b.job.steps.return(undefined);
    b.job = null;
  }
}

const poseIdOf = new Map<string, number>();
/**
 * Story 9.3: the main-thread fallback's pose bake, handed in by `SurvivorPoseTextures` (`setPoseBakeSteps`): kept out
 * of this module's imports so the pages built from it (the FX atlases) don't pull the pose drawing in.
 */
type PoseSteps = (group: PoseBakeGroup, look: ResolvedLook | null, make: (w: number, h: number) => HTMLCanvasElement) => Generator<number, PoseBaked<HTMLCanvasElement>[], void>;
let poseSteps: PoseSteps = function* () {
  yield 0;
  return [];
};
export function setPoseBakeSteps(f: PoseSteps): void {
  poseSteps = f;
}
/**
 * Story 9.3 (BK-A): asks for pose group `group` (of `look`; the kit: null) under the caller's `key` (a newer request for
 * the same key replaces the older). Queued after the bodies, before the frames; `cb` runs from a pump with the
 * pictures (valid only during the call). Returns false when there is no bake (the caller keeps today's body + gun).
 */
export function requestPoseGroup(key: string, group: PoseBakeGroup, look: ResolvedLook | null, cb: PoseCb): boolean {
  const b = bake;
  if (!b) return false;
  cancelPoseGroup(key);
  const id = nextBodyId++;
  poseIdOf.set(key, id);
  b.poseCbs.set(id, cb);
  let at = 0;
  while (at < b.queue.length && (b.queue[at] as Task).kind !== "frame") at++;
  b.queue.splice(at, 0, { kind: "pose", pose: { id, key, group, look } });
  b.idle = false;
  if (b.useWorker) sendToWorker(b);
  return true;
}
export function cancelPoseGroup(key: string): void {
  const b = bake;
  const id = poseIdOf.get(key);
  if (!b || id === undefined) return;
  poseIdOf.delete(key);
  b.poseCbs.delete(id);
  const mine = (t: Task): boolean => t.kind === "pose" && t.pose.id === id;
  b.queue = b.queue.filter((t) => !mine(t));
  // review L7: one already sent is dropped by the worker too, if it hasn't baked it yet
  if (b.worker && b.inFlight.some(mine)) b.worker.postMessage({ gen: b.gen, frames: [], bodies: [], poses: [], cancelPoses: [key] } satisfies CharWorkerJob);
  b.inFlight = b.inFlight.filter((t) => !mine(t));
  if (b.job && mine(b.job.task)) {
    b.job.steps.return(undefined);
    b.job = null;
  }
}

/** Plain picture of an atlas frame: copied from `atlas_characters` at the start (B10: no drawing on the main thread). */
export const atlasNameOfLoop = (frame: string): string | null => {
  const m = LOOP_FRAME.exec(frame);
  return m && m[2] === "0" ? (m[1] as string) : null;
};

/**
 * Creates every character sheet and the small FX pictures (idempotent), then starts the bake: in a worker when the
 * browser can, unless `opts.worker` is false (the asset gallery bakes on the spot: `pumpCharacters(Infinity, Infinity)`).
 * `atlas` is `atlas_characters` (already made by `ensureAtlases`): the sheets start as copies of its plain frames.
 */
export function ensureCharacterSheets(scene: Phaser.Scene, opts: { readonly worker?: boolean } = {}): void {
  if (typeof document === "undefined" || scene.textures.exists(TEX_CHAR_FX)) return; // no DOM (view tests): the views keep their frame names
  const t0 = performance.now();
  const atlasTex = scene.textures.exists("atlas_characters") ? scene.textures.get("atlas_characters") : null;
  const atlasSrc = atlasTex ? (atlasTex.getSourceImage() as HTMLCanvasElement) : null;
  // review M3: one CPU copy of atlas_characters (one readback now) for the sheets' first pictures: a copy straight
  // from the GPU-backed atlas canvas made each sheet wait for the busy GPU process (5–8 ms a sheet, headless)
  let atlasImg: HTMLCanvasElement | null = null;
  if (atlasSrc) {
    atlasImg = makeCanvas(atlasSrc.width, atlasSrc.height);
    (atlasImg.getContext("2d") as CanvasRenderingContext2D).drawImage(atlasSrc, 0, 0);
  }
  ensureCharFxTexture(scene);
  bake = newCharBake(new Map(), makeCanvas);
  const b = bake;
  b.makeSheet = (key) => makeSheet(scene, key, atlasTex, atlasImg, b);
  b.releaseSheetSource = () => {
    if (atlasImg) atlasImg.width = 0;
    atlasImg = null;
  };
  // review M3: the sheets are made on demand (a view about to use one, a picture landing in one) and paged in one per
  // frame by the pump, so the start pays for no sheet; the gallery (no worker) makes them all now
  if (opts.worker === false) {
    requestCast(ZOMBIE_TYPES.reduce((m, t, i) => (isNewZombie(t) ? m | (1 << i) : m), 0));
    for (const key of charSheets()) needSheet(key);
  }
  b.stats.startMs = t0;
  b.stats.setupMs = performance.now() - t0;
  (globalThis as { __charBake?: unknown }).__charBake = b.stats;
  if (opts.worker !== false && workerBakeAvailable()) {
    b.useWorker = true;
    b.stats.worker = true;
    sendToWorker(b);
  }
  textureRegistry.register("chars_relit", RebuildPhase.cache, () => {
    rebakeCharsAfterCacheLoss();
  });
}

/** Makes sheet `key` now if it isn't yet (cheap when it is: views call it before using a sheet). */
export function needSheet(key: string): void {
  const b = bake;
  if (b && !b.sheets.has(key)) b.makeSheet?.(key);
}

/**
 * Choice 27 B: a cropped picture shows as the whole square it was cut from. `displayWidth`, `setDisplaySize`, the origin, the
 * rotation and `setCrop` count in that square; so a view that needs its size in px reads `frame.realWidth`, never
 * `frame.width` (the part in the sheet).
 */
export function trimFrames(t: Pick<Phaser.Textures.Texture, "get">, a: CharArt): void {
  const trim = (name: string, n: number, b: ArtBox): unknown => t.get(name).setTrim(n, n, b.x, b.y, b.w, b.h);
  const n = artSide(a);
  trim(a.frame, n, artBox(a));
  if (!a.primary) return;
  if (a.glows) trim(glowFrame(a.frame), n, artBox(a));
  for (let k = 0; k < SHEEN_STEPS; k++) trim(sheenFrame(a.frame, k), sheenSide(n), sheenBox(a));
}

/** One character sheet: its texture (`addGeneratedTexture`: repainted from the kept pictures after a lost context). */
function makeSheet(scene: Phaser.Scene, key: string, atlasTex: Phaser.Textures.Texture | null, atlasImg: HTMLCanvasElement | null, b: CharBake): Sheet | null {
  const t0 = performance.now();
  const layout = packAtlas(charSheetSpecs(key), charSheetPx(key));
  const canvas = makeCanvas(layout.width, layout.height); // CPU-backed (B17)
  const frames = new Map(layout.frames.map((f) => [f.name, f]));
  // Story 15.2: a cast zombie's sheet is made later than the others, when the copy is gone: then from the atlas itself
  const plainSrc = atlasImg ?? (atlasTex ? (atlasTex.getSourceImage() as HTMLCanvasElement) : null);
  let first = true;
  const sheet: Sheet = { key, canvas, frames, tex: null, dirty: false, pending: [] };
  b.sheets.set(key, sheet);
  sheet.tex = addGeneratedTexture(
    scene,
    key,
    canvas,
    (g) => {
      for (const a of charArts()) {
        if (a.bloater && veinSheetOf(a.bloater.look) === key) {
          const kv = kept.get(a.frame);
          if (kv?.veins) paintVeins(sheet, a.frame, kv.veins);
        }
        if (a.sheet !== key) continue;
        const k = kept.get(a.frame);
        if (k) {
          paintKept(sheet, a.frame, k);
          continue;
        }
        const f = frames.get(a.frame) as PlacedFrame;
        const atlasName = atlasNameOfLoop(a.frame) ?? (/_w\d$/.test(a.frame) ? null : a.frame);
        if (first && plainSrc && atlasTex && atlasName && atlasTex.has(atlasName)) {
          // the start: the plain frame copied from atlas_characters (the walk loop's first picture: today's design until B10's plain new design lands)
          const af = atlasTex.get(atlasName);
          const box = artBox(a);
          const q = af.cutWidth / artSide(a);
          g.drawImage(plainSrc, af.cutX + box.x * q, af.cutY + box.y * q, box.w * q, box.h * q, f.x, f.y, f.w, f.h);
        } else if ((!first && (a.primary || a.plainFirst)) || key === BODY_SHEET) {
          // a graphics restore before the picture landed: drawn plain (rare). Story 15.2: the two bodies lie in view from the
          // first frame on and aren't in the atlas: drawn plain at once
          const box = artBox(a);
          const c = drawCentred(makeCanvas, artSide(a), a.pxPerR ?? CHAR_PX_PER_R, a.draw);
          g.drawImage(c, box.x, box.y, box.w, box.h, f.x, f.y, box.w, box.h);
          c.width = 0;
        }
      }
      first = false;
    },
    (t) => {
      for (const f of layout.frames) t.add(f.name, 0, f.x, f.y, f.w, f.h);
      for (const a of charArts()) if (a.crop && a.sheet === key) trimFrames(t, a);
    },
  );
  b.stats.sheetBytes += canvas.width * canvas.height * 4;
  b.stats.maxSheetMs = Math.max(b.stats.maxSheetMs, performance.now() - t0);
  return sheet;
}

/** The sheet (texture key) of a zombie look. */
const ZOMBIE_SHEETS = new Map<string, string>();
export function zombieSheet(type: ZombieTypeId, v: number): string {
  const k = type + v;
  let s = ZOMBIE_SHEETS.get(k);
  if (s === undefined) {
    s = sheetOf(type, v);
    ZOMBIE_SHEETS.set(k, s);
  }
  return s;
}
/** The walk picture `k` of a loop look (built once). */
const WALK: Readonly<Record<LoopType, readonly (readonly string[])[]>> = {
  walker: Array.from({ length: 4 }, (_, v) => Array.from({ length: LOOP_FRAMES }, (_, k) => walkFrame("walker", v, k))),
  runner: Array.from({ length: 2 }, (_, v) => Array.from({ length: LOOP_FRAMES }, (_, k) => walkFrame("runner", v, k))),
  crawler: Array.from({ length: 2 }, (_, v) => Array.from({ length: LOOP_FRAMES }, (_, k) => walkFrame("crawler", v, k))),
  screamer: Array.from({ length: 2 }, (_, v) => Array.from({ length: LOOP_FRAMES }, (_, k) => walkFrame("screamer", v, k))),
  riot: Array.from({ length: 2 }, (_, v) => Array.from({ length: LOOP_FRAMES }, (_, k) => walkFrame("riot", v, k))),
  sleeper: Array.from({ length: 2 }, (_, v) => Array.from({ length: LOOP_FRAMES }, (_, k) => walkFrame("sleeper", v, k))),
  looter: Array.from({ length: 3 }, (_, v) => Array.from({ length: LOOP_FRAMES }, (_, k) => walkFrame("looter", v, k))),
  stalker: Array.from({ length: 2 }, (_, v) => Array.from({ length: LOOP_FRAMES }, (_, k) => walkFrame("stalker", v, k))),
  firefighter: Array.from({ length: 3 }, (_, v) => Array.from({ length: LOOP_FRAMES }, (_, k) => walkFrame("firefighter", v, k))),
  lineman: Array.from({ length: 3 }, (_, v) => Array.from({ length: LOOP_FRAMES }, (_, k) => walkFrame("lineman", v, k))),
  grabber: Array.from({ length: 2 }, (_, v) => Array.from({ length: LOOP_FRAMES }, (_, k) => walkFrame("grabber", v, k))),
  chained: Array.from({ length: 9 }, (_, v) => Array.from({ length: LOOP_FRAMES }, (_, k) => walkFrame("chained", v, k))),
  chained_dog: Array.from({ length: 3 }, (_, v) => Array.from({ length: LOOP_FRAMES }, (_, k) => walkFrame("chained_dog", v, k))),
};
export function walkFrames(type: ZombieTypeId, v: number): readonly string[] | null {
  return isLoopType(type) ? ((WALK[type][v % WALK[type].length] as readonly string[]) ?? null) : null;
}

/** A primary frame's layer frame names (built once: views never build strings per frame). */
export interface LayerNames {
  readonly glow: string;
  readonly sheen: readonly string[];
  /** A Bloater's vein steps (empty for the others). */
  readonly veins: readonly string[];
}
const LAYER_NAMES = new Map<string, LayerNames>();
export function layerNames(frame: string): LayerNames {
  let l = LAYER_NAMES.get(frame);
  if (!l) {
    const veins = charArt(frame)?.bloater ? Array.from({ length: VEIN_STEPS }, (_, k) => veinFrame(frame, k)) : [];
    l = { glow: glowFrame(frame), sheen: Array.from({ length: SHEEN_STEPS }, (_, k) => sheenFrame(frame, k)), veins };
    LAYER_NAMES.set(frame, l);
  }
  return l;
}
for (const a of charArts()) if (a.primary) layerNames(a.frame);

/** The pooled FX pictures: the acid sac (body, rim, wet highlight), its halo, a bubble, a drip. */
function ensureCharFxTexture(scene: Phaser.Scene): void {
  const specs = [
    { name: FX_SAC, w: FX_SAC_PX, h: FX_SAC_PX },
    { name: FX_SAC_HALO, w: FX_SAC_HALO_PX, h: FX_SAC_HALO_PX },
    { name: FX_BUBBLE, w: FX_BUBBLE_PX, h: FX_BUBBLE_PX },
    { name: FX_DRIP, w: FX_DRIP_PX, h: FX_DRIP_PX },
  ];
  const layout = packAtlas(specs);
  const canvas = document.createElement("canvas");
  canvas.width = layout.width;
  canvas.height = layout.height;
  addGeneratedTexture(
    scene,
    TEX_CHAR_FX,
    canvas,
    (g) => {
      for (const f of layout.frames) {
        g.save();
        g.translate(f.x + f.w / 2, f.y + f.h / 2);
        drawCharFxPicture(g, f.name, f.w / 2 - 1);
        g.restore();
      }
    },
    (t) => {
      for (const f of layout.frames) t.add(f.name, 0, f.x, f.y, f.w, f.h);
    },
  );
}

/** take 4 › drawBloaterFx / the drips, one picture each, radius `r` around the origin. */
export function drawCharFxPicture(g: CanvasRenderingContext2D, name: string, r: number): void {
  if (name === FX_SAC) {
    // a translucent glossy blister: glowing core, dark rim, wet highlight (the light turns with the body, B2)
    const body = g.createRadialGradient(-r * 0.25, -r * 0.3, r * 0.1, 0, 0, r);
    body.addColorStop(0, "rgba(230,255,150,0.95)");
    body.addColorStop(0.45, "rgba(150,220,50,0.9)");
    body.addColorStop(0.85, "rgba(60,110,20,0.92)");
    body.addColorStop(1, "rgba(30,50,10,0.9)");
    g.fillStyle = body;
    g.beginPath();
    g.arc(0, 0, r - 1, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "rgba(20,40,10,0.7)";
    g.lineWidth = Math.max(1, r / 12);
    g.stroke();
    g.fillStyle = "rgba(255,255,255,0.75)";
    g.beginPath();
    g.ellipse(-r * 0.35, -r * 0.4, r * 0.28, r * 0.16, -0.6, 0, Math.PI * 2);
    g.fill();
  } else if (name === FX_SAC_HALO) {
    // white: tinted acid green and faded by the view (its glow on the skin, 0.6 r → 1.8 r of the sac)
    const halo = g.createRadialGradient(0, 0, (r * 0.6) / 1.8, 0, 0, r);
    halo.addColorStop(0, "rgba(150,255,60,1)");
    halo.addColorStop(1, "rgba(150,255,60,0)");
    g.fillStyle = halo;
    g.fillRect(-r, -r, 2 * r, 2 * r);
  } else if (name === FX_BUBBLE) {
    g.fillStyle = "rgba(240,255,200,1)";
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.fill();
  } else if (name === FX_DRIP) {
    g.fillStyle = "rgba(160,240,60,1)";
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.fill();
  }
}
