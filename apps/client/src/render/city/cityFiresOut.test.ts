import { DOWNTOWN_MAP, COLLAPSE_STYLE_GROUP, applyDecayStage, collapseStyleAt, createWorld, loadBalance, putOutFires, startBuild } from "@topdown/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("phaser", () => ({ BlendModes: { NORMAL: 0, ADD: 1 } }));

import { CityView } from "./CityView";
import { SlicedBake } from "./slicedBake";

/**
 * Story 15.5 (review L6): a car fire that goes out in a wave never makes `CityView` work the street out again, also while a stage
 * change still bakes or waits for its upload. The real `update` with the real `SlicedBake`; the canvases are stubs.
 */
let clock = 0;
beforeEach(() => {
  clock = 0;
  vi.spyOn(performance, "now").mockImplementation(() => (clock += 10)); // one step per frame: the budget is spent at once
});

/** Every variant, but of the Collapse styles only number `style` (3: the flood, whose water shows the fires' light). */
function variantsOf(style: number): number {
  const world = createWorld({ balance: loadBalance(), seed: 5, map: DOWNTOWN_MAP, systems: {} });
  const group = DOWNTOWN_MAP.decayVariants.map((v, i) => [v.group, 1 << i] as const).filter(([g]) => g === COLLAPSE_STYLE_GROUP);
  const none = group.reduce((m, [, bit]) => m & ~bit, 0xffffffff);
  for (const [, bit] of group) {
    applyDecayStage(world, 5, none | bit, 0);
    if (collapseStyleAt(world) === style) return none | bit;
  }
  throw new Error("no such style");
}

function city(atlas: boolean, stage = 3, variants = 0xffff) {
  const world = createWorld({ balance: loadBalance(), seed: 5, map: DOWNTOWN_MAP, systems: {} });
  startBuild(world);
  applyDecayStage(world, stage, variants, 0);
  world.run.phase = "wave";
  const log: string[] = [];
  const set = { setVisible: () => set, setAlpha: () => set, setPosition: () => set, setDisplaySize: () => set, visible: false };
  const v = Object.create(CityView.prototype) as { shownKey: number; uploadKey: number; slicer: SlicedBake; update: CityView["update"] };
  Object.assign(v, {
    shownKey: -1, shownRest: -1, shownFires: 0, groundStale: false, uploadKey: -1, pendingScene: null, clockS: 0, stage: 3, collapseStyle: -1, powerOut: false, powerFlicker: -1,
    slicer: new SlicedBake(), nowMs: () => performance.now(), flushBacks: () => {}, dressing: { flickerLamp: -1 }, flickerPool: set, flickerCore: set, vignette: [set, set, set, set],
    lampDark: [], busBlink: [], barrierBlink: [], shopFlicker: [], tiles: [{ tex: { refresh: () => log.push("upload") } }], scene: { cameras: { main: { zoom: 1 } } }, rainView: { update: () => {} }, roofLife: null,
    runSeed: () => 1,
    fireView: { atlas, dieS: 0, update: () => {}, putOut: (f: unknown[]) => log.push(`out, ${f.length} burn`) },
    showStage: () => log.push("whole bake"),
    // what the real one does to the state, with a ground of five steps
    startSlicedBake(this: Record<string, unknown> & { slicer: SlicedBake }, _: unknown, key: number) {
      if ((this.shownKey as number) < 0) return false;
      log.push("sliced bake");
      this.shownKey = key;
      this.pendingScene = {};
      this.slicer.start({ key, steps: [1, 2, 3, 4, 5].map(() => undefined).values() as unknown as Iterator<void, void, void> });
      return true;
    },
  });
  const frames = (n: number): void => {
    for (let i = 0; i < n; i++) v.update(world, 0, 0, 20, 20, 0.016);
  };
  const take = (): string[] => log.splice(0);
  const douse = (): void => void putOutFires(world, world.decay.firesOut | (1 << world.decay.fires[0]!.index));
  frames(3);
  expect(take()).toEqual(["whole bake"]);
  return { v, world, frames, take, douse };
}

describe("Story 15.5: a car fire goes out", () => {
  it("nothing bakes: its flames are told, once", () => {
    const c = city(true);
    const n = c.world.decay.fires.length;
    expect(n).toBeGreaterThan(1);
    c.douse();
    c.frames(5);
    expect(c.take()).toEqual([`out, ${n - 1} burn`]);
  });
  it("in the middle of a sliced bake, and between its last step and its upload: the bake goes on and uploads once", () => {
    for (const when of ["baking", "uploading"] as const) {
      const c = city(true);
      applyDecayStage(c.world, 4, 0xffff, 0);
      const n = c.world.decay.fires.length;
      expect(n).toBeGreaterThan(1);
      c.frames(2);
      expect(c.v.slicer.active).toBe(true);
      const steps = c.v.slicer.stepsRun;
      if (when === "uploading") while (c.v.uploadKey < 0) c.frames(1);
      c.douse();
      c.frames(1);
      if (when === "baking") expect(c.v.slicer.stepsRun).toBe(steps + 1);
      c.frames(12);
      expect(c.take(), when).toEqual(["sliced bake", `out, ${n - 1} burn`, "upload"]);
      expect([c.v.slicer.active, c.v.uploadKey]).toEqual([false, -1]);
    }
  });
  it("where the ground shows the fire's light it is made again, once, in the next build phase: today's look, and the flood; else never", () => {
    for (const [atlas, stage, variants, again] of [[false, 3, 0xffff, true], [true, 3, 0xffff, false], [true, 5, variantsOf(3), true], [true, 5, variantsOf(1), false]] as const) {
      const c = city(atlas, stage, variants);
      c.douse();
      c.frames(5);
      expect(c.take()).toHaveLength(1);
      c.world.run.phase = "build";
      c.frames(5);
      expect(c.take(), `${atlas} ${stage}`).toEqual(again ? ["whole bake"] : []);
    }
  });
});
