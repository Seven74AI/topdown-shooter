/** Story 14.5: the side objectives' bake: a worker, the main thread when there is none, a wiped canvas, a look asked for twice. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { ObjectiveBake, type ObjectiveBakeJob, type ObjectiveBakeResult, type ObjectiveWorker } from "./objectiveBake";
import { objectivePictureNames, type ObjectiveSheetSpec } from "./objectiveFrames";
import { nodeCanvas } from "../objectiveView.testkit";

const refresh = vi.fn();
const sheet = (_b: ObjectiveBake, s: ObjectiveSheetSpec): { canvas: HTMLCanvasElement; tex: never } => ({ canvas: nodeCanvas(s.w, s.h), tex: { refresh } as never });
class FakeWorker implements ObjectiveWorker {
  static all: FakeWorker[] = [];
  onmessage: ((e: MessageEvent<ObjectiveBakeResult>) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  jobs: ObjectiveBakeJob[] = [];
  dead = false;
  constructor() { FakeWorker.all.push(this); }
  postMessage(j: ObjectiveBakeJob): void { this.jobs.push(j); }
  terminate(): void { this.dead = true; }
  /** Answers with one opaque picture per name. */
  answer(n = Infinity): void {
    for (const j of this.jobs) for (const name of j.names.slice(0, n)) this.onmessage?.({ data: { code: j.code, name, pic: solid(), shade: null } } as MessageEvent<ObjectiveBakeResult>);
  }
}
const solid = (): ImageData => {
  const g = nodeCanvas(4, 4).getContext("2d") as CanvasRenderingContext2D;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, 4, 4);
  return g.getImageData(0, 0, 4, 4);
};
afterEach(() => { FakeWorker.all = []; refresh.mockClear(); });
const until = (b: ObjectiveBake): void => { for (let i = 0; i < 1000 && b.pump(1000); i++); };

describe("Story 14.5: the side objectives' bake", () => {
  it("only the looks asked for go to the worker; a sheet is shown and uploaded once, when it is whole", () => {
    const b = new ObjectiveBake(nodeCanvas, sheet, () => new FakeWorker());
    expect(b.pump(4)).toBe(false);
    b.request("RD-A");
    b.request("RD-A");
    b.pump(4);
    const w = FakeWorker.all[0] as FakeWorker;
    const names = objectivePictureNames("RD-A");
    expect(w.jobs).toEqual([{ code: "RD-A", names }]);
    w.answer(names.length - 1);
    b.pump(1000);
    expect(b.sheets.get("RD-A")?.ready).toBe(false);
    expect(refresh).not.toHaveBeenCalled();
    w.onmessage?.({ data: { code: "RD-A", name: names[names.length - 1] as string, pic: solid(), shade: null } } as MessageEvent<ObjectiveBakeResult>);
    until(b);
    expect(b.sheets.get("RD-A")?.ready).toBe(true);
    expect(b.sheets.get("RD-A")?.probe).not.toBeNull();
    expect(refresh).toHaveBeenCalledTimes(1);
    expect([w.dead, b.busy, b.stats.landed, b.sheets.size]).toEqual([true, false, names.length, 1]);
  });

  it("lands one picture a frame in a fast game and more in a slow one's long frames", () => {
    for (const [frameMs, max] of [[16, 2], [300, 40]] as const) {
      FakeWorker.all = [];
      const b = new ObjectiveBake(nodeCanvas, sheet, () => new FakeWorker());
      let t = 1000;
      const clock = (): number => (t += 3); // each look at the clock costs 3 ms, as landing one picture may
      b.request("AT-A");
      b.pump(4, clock);
      (FakeWorker.all[0] as FakeWorker).answer();
      for (let i = 0; i < 3; i++) {
        t += frameMs;
        const before = b.stats.landed;
        b.pump(4, clock);
        const n = b.stats.landed - before;
        expect(n).toBeGreaterThanOrEqual(1);
        expect(n).toBeLessThanOrEqual(max / 2);
        if (frameMs > 100) expect(n).toBeGreaterThan(5);
      }
    }
  });

  it("a wiped canvas is baked again and not shown meanwhile", () => {
    const b = new ObjectiveBake(nodeCanvas, sheet, () => new FakeWorker());
    b.request("RD-A");
    b.pump(4);
    (FakeWorker.all[0] as FakeWorker).answer();
    until(b);
    b.wiped("RD-A");
    b.wiped("AT-A"); // never asked for: nothing to do
    expect(b.sheets.get("RD-A")?.ready).toBe(false);
    b.pump(4);
    (FakeWorker.all[1] as FakeWorker).answer();
    until(b);
    expect(b.sheets.get("RD-A")?.ready).toBe(true);
  });

  it("a worker that fails, or never answers, leaves the rest to the main thread", () => {
    for (const how of ["error", "silent", "refused"]) {
      FakeWorker.all = [];
      const b = new ObjectiveBake(nodeCanvas, sheet, () => {
        if (how === "refused") throw new Error("no worker here");
        return new FakeWorker();
      });
      b.request("RD-A");
      let t = 0;
      b.pump(0, () => t);
      const w = FakeWorker.all[0];
      if (how !== "refused") {
        w?.answer(objectivePictureNames("RD-A").length - 2);
        if (how === "error") w?.onerror?.("x");
        else for (let i = 0; i < 80; i++) b.pump(1, () => (t += 500));
      }
      let steps = 0;
      while (b.pump(0, () => t) && steps < 100_000) steps++;
      expect(steps, `${how}: in many short steps`).toBeGreaterThan(10);
      expect(b.sheets.get("RD-A")?.ready, how).toBe(true);
      expect(b.stats.landed).toBe(objectivePictureNames("RD-A").length);
    }
  });
});
