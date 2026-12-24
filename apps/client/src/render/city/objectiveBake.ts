import type * as Phaser from "phaser";
import type { ObjectiveCode } from "../objectivePlan";
import { OBJECTIVE_CODES } from "../objectivePlan";
import { objectivePictureNames, objectivePictureSteps, objectiveSheetSpec, type ObjectiveSheetSpec } from "./objectiveFrames";
import { SheetBake, domCanvas, gameSheet, type Make, type MakeSheet, type SheetBakeJob, type SheetBakeResult, type SheetWorker } from "./sheetBake";

/** Story 14.5: the side objectives' pictures in the game: one sheet per look, baked as `sheetBake.ts` says. */
export const OBJECTIVE_BAKE_MS_PER_FRAME = 4;

export type ObjectiveBakeJob = SheetBakeJob<ObjectiveCode>;
export type ObjectiveBakeResult = SheetBakeResult<ObjectiveCode>;
export type ObjectiveWorker = SheetWorker<ObjectiveCode>;

export class ObjectiveBake extends SheetBake<ObjectiveCode, ObjectiveSheetSpec> {
  constructor(make: Make, makeSheet: MakeSheet<ObjectiveCode, ObjectiveSheetSpec>, newWorker: (() => ObjectiveWorker) | null) {
    super({ spec: objectiveSheetSpec, names: objectivePictureNames, steps: objectivePictureSteps }, make, makeSheet, newWorker);
  }
}

/* ---------------- the game's bake (one per page; the sheets outlive scene restarts) ---------------- */

let bake: ObjectiveBake | null = null;
let lastFrame = -1;
/** Makes the game's bake (idempotent; nothing is baked until a look is asked for). `worker` false: the gallery. */
export function ensureObjectiveArt(scene: Phaser.Scene, opts: { readonly worker?: boolean } = {}): void {
  if (bake || typeof document === "undefined") return; // view tests in node: no pictures
  const worker = opts.worker !== false && typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined";
  bake = new ObjectiveBake(domCanvas, (b, spec) => gameSheet(scene, b, spec), worker ? () => new Worker(new URL("./objectiveBakeWorker.ts", import.meta.url), { type: "module" }) as unknown as ObjectiveWorker : null);
  (globalThis as { __objectiveBake?: unknown }).__objectiveBake = bake.stats;
}
/** Asks for a look's pictures (as early as the look is known). */
export function requestObjectiveArt(code: ObjectiveCode): void {
  bake?.request(code);
}
export function objectiveArtReady(code: ObjectiveCode): boolean {
  return bake?.sheets.get(code)?.ready ?? false;
}
/** Pictures are still being made (asking changes nothing). */
export const objectiveBakeBusy = (): boolean => bake?.busy ?? false;
/** Once per game frame. */
export function pumpObjectiveArt(frame: number): boolean {
  if (!bake || frame === lastFrame) return false;
  lastFrame = frame;
  return bake.pump(OBJECTIVE_BAKE_MS_PER_FRAME);
}
/** The gallery: every look, now. */
export function finishObjectiveArtNow(): void {
  if (!bake) return;
  bake.dropWorker();
  for (const c of OBJECTIVE_CODES) bake.request(c);
  while (bake.pump(Number.POSITIVE_INFINITY));
}
export function setObjectiveBakeForTests(b: ObjectiveBake | null): void {
  bake = b;
  lastFrame = -1;
}
