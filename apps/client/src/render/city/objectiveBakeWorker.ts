/**
 * Story 14.5: the side objectives' pictures, baked off the main thread (as `bossBakeWorker.ts`). `objectiveBake.ts` posts
 * `{ code, names }`; one picture per macrotask comes back as pixels (buffers transferred). No Phaser, no DOM.
 */
import type { ObjectiveBakeJob, ObjectiveBakeResult } from "./objectiveBake";
import { objectivePictureSteps } from "./objectiveFrames";

interface WorkerScope {
  onmessage: ((e: MessageEvent<ObjectiveBakeJob>) => void) | null;
  postMessage(message: ObjectiveBakeResult, transfer: Transferable[]): void;
}
const scope = self as unknown as WorkerScope;
const make = (w: number, h: number): HTMLCanvasElement => new OffscreenCanvas(Math.max(1, w), Math.max(1, h)) as unknown as HTMLCanvasElement;
const pixels = (c: HTMLCanvasElement | null, tr: Transferable[]): ImageData | null => {
  if (!c) return null;
  const d = (c.getContext("2d", { willReadFrequently: true }) as CanvasRenderingContext2D).getImageData(0, 0, c.width, c.height);
  tr.push(d.data.buffer);
  return d;
};
const tasks: { code: ObjectiveBakeJob["code"]; name: string }[] = [];
let running = false;
function next(): void {
  const t = tasks.shift();
  if (!t) {
    running = false;
    return;
  }
  const it = objectivePictureSteps(t.code, t.name, make);
  let r = it.next();
  while (!r.done) r = it.next();
  const tr: Transferable[] = [];
  scope.postMessage({ code: t.code, name: t.name, pic: pixels(r.value.pic, tr) as ImageData, shade: pixels(r.value.shade, tr) }, tr);
  setTimeout(next, 0);
}
scope.onmessage = (e) => {
  for (const name of e.data.names) tasks.push({ code: e.data.code, name });
  if (running) return;
  running = true;
  setTimeout(next, 0);
};
