import { OBJECTIVE_CODES, type ObjectiveCode } from "../objectivePlan";
import { packAtlas, type FrameSpec, type PlacedFrame } from "./atlasLayout";
import { ctx, withLootCanvas } from "./lootObjects";
import { OBJECTIVE_BOXES, OBJ_PX_PER_M, OBJ_SHADE_PX_PER_M, type PicBox } from "./objectiveBoxes";
import { groupShadow, renderGroup, type Group } from "./objectiveKit";
import { picturesOf } from "./objectiveParts";

/**
 * Story 14.5: a side objective's sheet: every picture of one look and its shadow, side by side (one sheet per look; only the looks
 * of the run in play are baked, `objectiveBake.ts`). Pure (no Phaser, no DOM): the worker, the main thread and the tests share it.
 */
export const OBJECTIVE_SHEET_MAX_PX = 1024;
/** One picture on its sheet: its frames' names, and where they lie round the prop's middle (m: x, y, w, h). */
export interface ObjectivePic {
  readonly name: string;
  readonly frame: string;
  readonly shade: string | null;
  readonly at: readonly [number, number, number, number];
  readonly shadeAt: readonly [number, number, number, number];
}
export interface ObjectiveSheetSpec {
  readonly key: string;
  readonly code: ObjectiveCode;
  readonly w: number;
  readonly h: number;
  readonly frames: ReadonlyMap<string, PlacedFrame>;
  readonly pics: ReadonlyMap<string, ObjectivePic>;
}
const inM = (b: PicBox, pxPerM: number): readonly [number, number, number, number] => [b[0] / pxPerM, b[1] / pxPerM, b[2] / pxPerM, b[3] / pxPerM];
const specs = new Map<ObjectiveCode, ObjectiveSheetSpec>();
export function objectiveSheetSpec(code: ObjectiveCode): ObjectiveSheetSpec {
  const had = specs.get(code);
  if (had) return had;
  const key = `objective_${code.replace("-", "").toLowerCase()}`;
  const list: FrameSpec[] = [];
  const pics = new Map<string, ObjectivePic>();
  for (const [name, [pic, shade]] of Object.entries(OBJECTIVE_BOXES[code] ?? {})) {
    const frame = `${key}_${name.toLowerCase()}`;
    list.push({ name: frame, w: pic[2], h: pic[3] });
    if (shade) list.push({ name: `${frame}_shade`, w: shade[2], h: shade[3] });
    pics.set(name, { name, frame, shade: shade ? `${frame}_shade` : null, at: inM(pic, OBJ_PX_PER_M), shadeAt: shade ? inM(shade, OBJ_SHADE_PX_PER_M) : [0, 0, 1, 1] });
  }
  const layout = packAtlas(list, OBJECTIVE_SHEET_MAX_PX);
  const spec: ObjectiveSheetSpec = { key, code, w: layout.width, h: layout.height, frames: new Map(layout.frames.map((f) => [f.name, f])), pics };
  specs.set(code, spec);
  return spec;
}
export const objectiveSheetSpecs = (): readonly ObjectiveSheetSpec[] => OBJECTIVE_CODES.map(objectiveSheetSpec);

/* ------------------------------------------------------------------ one picture */

type Make = (w: number, h: number) => HTMLCanvasElement;
export interface BakedPicture {
  readonly pic: HTMLCanvasElement;
  readonly shade: HTMLCanvasElement | null;
}
const sources = new Map<ObjectiveCode, Record<string, Group>>();
const sourceOf = (code: ObjectiveCode): Record<string, Group> => {
  let s = sources.get(code);
  if (!s) sources.set(code, (s = picturesOf(code)));
  return s;
};
/** The ammo mark alone: what the printed tarp adds to the plain one, as paint with its own see-through. */
function markOnly(printed: HTMLCanvasElement, plain: HTMLCanvasElement, make: Make): HTMLCanvasElement {
  const w = plain.width;
  const h = plain.height;
  const a = ctx(printed).getImageData(0, 0, w, h).data;
  const b = ctx(plain).getImageData(0, 0, w, h).data;
  const lum = (q: Uint8ClampedArray, i: number): number => (q[i] as number) + (q[i + 1] as number) + (q[i + 2] as number);
  const lit: number[] = [];
  for (let i = 0; i < a.length; i += 4) if (lum(a, i) - lum(b, i) > 60) lit.push(lum(a, i));
  lit.sort((p, q) => p - q);
  const top = lit[Math.floor(lit.length * 0.6)] ?? 600;
  const out = make(w, h);
  const img = ctx(out).createImageData(w, h);
  for (let i = 0; i < a.length; i += 4) {
    const k = Math.max(0, Math.min(1, (lum(a, i) - lum(b, i)) / Math.max(40, top - lum(b, i))));
    if (k < 0.06) continue;
    for (let j = 0; j < 3; j++) img.data[i + j] = Math.max(0, Math.min(255, ((a[i + j] as number) - (1 - k) * (b[i + j] as number)) / k));
    img.data[i + 3] = Math.round(k * 255);
  }
  ctx(out).putImageData(img, 0, 0);
  return out;
}
/** Bakes picture `name` of `code` (its lit picture and its shadow, each the size of its frame) in short steps. `done`: gets each scratch canvas back. */
export function* objectivePictureSteps(code: ObjectiveCode, name: string, make: Make, done?: (c: HTMLCanvasElement) => void): Generator<void, BakedPicture, void> {
  const d = sourceOf(code)[name];
  const boxes = OBJECTIVE_BOXES[code]?.[name];
  if (!d || !boxes) throw new Error(`no picture ${code} ${name}`);
  const [b, s] = boxes;
  const px = OBJ_PX_PER_M;
  // a hair less: the renderer rounds its size up, and 38.0000001 px would paint over the next frame
  const hair = 1e-6;
  const box = [b[0] / px, b[1] / px, (b[0] + b[2]) / px - hair, (b[1] + b[3]) / px - hair] as const;
  function* lit(g: Group): Generator<void, HTMLCanvasElement, void> {
    const it = renderGroup({ ...g, box }, px);
    for (;;) {
      const r = withLootCanvas(make, () => it.next(), done); // the renderer's canvas maker is set only while it runs
      if (r.done) return r.value;
      yield;
    }
  }
  let pic = yield* lit(d);
  if (name === "mark") pic = markOnly(pic, yield* lit(sourceOf(code).tarp as Group), make);
  if (!s) return { pic, shade: null };
  yield;
  const shade = make(s[2], s[3]);
  withLootCanvas(make, () => groupShadow(ctx(shade), d, s[2], s[3], -s[0], -s[1], OBJ_SHADE_PX_PER_M), done);
  return { pic, shade };
}
export const objectivePictureNames = (code: ObjectiveCode): string[] => Object.keys(OBJECTIVE_BOXES[code] ?? {});
