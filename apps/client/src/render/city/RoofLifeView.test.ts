import { describe, expect, it, vi } from "vitest";
vi.mock("phaser", () => ({ BlendModes: { ADD: 1, NORMAL: 0, MULTIPLY: 2 } }));
import { DOWNTOWN_MAP, loadBalance } from "@topdown/shared";
import { fakeScene, type FakeObject } from "../darkness/fakeScene.testkit";
import { DAWN_DEPTH } from "../DawnSweepView";
import { Nearest, ROOF_DEPTH, RoofLifeView } from "./RoofLifeView";
import { ROOF_LIFE } from "./roofLifeArt";
import { SMOKE, SMOKE_SHADOWS, STEAM, fansOf, onCavedCorner, steamVentsOf } from "./roofLife";
import { RAIN_DEPTH, WET_DEPTH } from "./RainView";
import { takeLookOf, type TakeLook } from "./takeLook";

/** Story 9.24: the view on top of `roofLife.ts`: what it draws, when it stops, its caps and its silence about memory. */
const look = takeLookOf(DOWNTOWN_MAP) as TakeLook;
const caps = loadBalance().controls.fx;
const WHOLE = [0, 0, 48, 32] as const;

function make(over: Partial<typeof caps> = {}, low = false) {
  const fs = fakeScene([ROOF_LIFE]);
  const v = new RoofLifeView(fs.scene, look, { ...caps, maxRoofPuffs: 400, ...over }, low);
  const at = (d: number): FakeObject[] => fs.objects.filter((o) => o.depth === d);
  const shown = (d: number): FakeObject[] => at(d).filter((o) => o.visible);
  return { v, fs, at, shown };
}
const run = (v: RoofLifeView, s: number, seed = 7, view: readonly [number, number, number, number] = WHOLE): void => {
  for (let i = 0; i < s * 60; i++) v.update(seed, ...view, 1 / 60);
};
const angles = (l: FakeObject[]): number[] => l.map((o) => o.rotation);

describe("Story 9.24: RoofLifeView", () => {
  it("draws nothing before the city shows a stage; then all 41 fans, the run's vents and both chimneys", () => {
    const { v, shown, fs } = make();
    run(v, 1);
    expect(fs.objects.some((o) => o.visible)).toBe(false);
    v.setStage(1, false);
    run(v, 1);
    expect(shown(ROOF_DEPTH.blades)).toHaveLength(41);
    expect(shown(ROOF_DEPTH.well)).toHaveLength(41);
    expect(shown(ROOF_DEPTH.top)).toHaveLength(41);
    expect(shown(ROOF_DEPTH.steam)).toHaveLength(steamVentsOf(look.roofs.values(), 7).length * STEAM.n);
    expect(shown(ROOF_DEPTH.smoke)).toHaveLength(2 * SMOKE.n);
    expect(shown(ROOF_DEPTH.shadow).length).toBeGreaterThanOrEqual(2 * (SMOKE_SHADOWS - 1));
    expect(v.state.smoking).toEqual(["long", "short"]);
  });

  it("lies over the baked street and under everything that lives or warns", () => {
    const d = Object.values(ROOF_DEPTH);
    expect(Math.min(...d)).toBeGreaterThan(0);
    for (const k of ["well", "blades", "top"] as const) expect(ROOF_DEPTH[k], k).toBeLessThan(WET_DEPTH); // the wet patches gloss the fans too
    for (const k of ["shadow", "steam", "smoke"] as const) expect(ROOF_DEPTH[k], k).toBeGreaterThan(WET_DEPTH);
    expect(Math.max(...d)).toBeLessThan(0.95); // scorch, blood, acid, warnings, characters, silhouettes, icons, fog are all above
    expect(Math.max(...d)).toBeLessThan(Math.min(RAIN_DEPTH, DAWN_DEPTH));
  });

  it("fans run down without a jump when they lose their power, and nothing electric is left at Collapse", () => {
    const { v, shown } = make();
    v.setStage(1, false);
    run(v, 2);
    v.setStage(5, true);
    let prev = angles(shown(ROOF_DEPTH.blades));
    let moved = 0;
    for (let i = 0; i < 180; i++) {
      v.update(7, ...WHOLE, 1 / 60);
      const now = angles(shown(ROOF_DEPTH.blades));
      if (now.length === prev.length)
        now.forEach((a, k) => {
          const step = (a - (prev[k] as number) + 2 * Math.PI) % (2 * Math.PI);
          expect(step).toBeLessThan((1.2 * 2 * Math.PI) / 60 + 1e-6); // never faster than a fan turns
          if (step > 0) moved++;
        });
      prev = now;
    }
    expect(moved).toBeGreaterThan(40); // it did coast
    const still = angles(shown(ROOF_DEPTH.blades));
    expect(still.length).toBeGreaterThan(30);
    run(v, 2); // the diner's last smoke (4.4 s) is gone too
    expect(angles(shown(ROOF_DEPTH.blades))).toEqual(still);
    expect(shown(ROOF_DEPTH.steam)).toHaveLength(0);
    expect(v.state).toMatchObject({ steaming: [], turning: [], smoking: ["long"] }); // somebody is still alive up there
    expect(shown(ROOF_DEPTH.smoke)).toHaveLength(SMOKE.n);
  });

  it("the power rule alone stops them, whatever the stage", () => {
    const { v, shown } = make();
    v.setStage(2, true);
    run(v, 0.1);
    const a = angles(shown(ROOF_DEPTH.blades));
    run(v, 0.5);
    expect(angles(shown(ROOF_DEPTH.blades))).toEqual(a);
    expect(shown(ROOF_DEPTH.steam)).toHaveLength(0);
    expect(shown(ROOF_DEPTH.smoke)).toHaveLength(2 * SMOKE.n);
  });

  it("the diner's fire goes out at Ruins: its last smoke drifts off, no new puff leaves the pot", () => {
    const { v, shown } = make();
    v.setStage(3, false);
    run(v, 6);
    v.setStage(4, false);
    const seen: number[] = [];
    for (let i = 0; i < 6; i++) {
      seen.push(shown(ROOF_DEPTH.smoke).length);
      run(v, 1);
    }
    expect(seen[0]).toBe(2 * SMOKE.n);
    expect(seen[2] as number).toBeLessThan(2 * SMOKE.n);
    expect(seen[2] as number).toBeGreaterThan(SMOKE.n);
    expect(seen[5]).toBe(SMOKE.n);
  });

  it("a caved corner takes its fans and vents at once", () => {
    const { v, shown } = make();
    const lost = fansOf(look.roofs.values()).filter((f) => onCavedCorner(look.dressing, 5, f.x, f.y, f.r));
    expect(lost.length).toBeGreaterThan(0);
    v.setStage(4, false);
    run(v, 1);
    expect(shown(ROOF_DEPTH.well)).toHaveLength(41);
    v.setStage(5, true);
    run(v, 1 / 60);
    expect(shown(ROOF_DEPTH.well)).toHaveLength(41 - lost.length);
    for (const o of shown(ROOF_DEPTH.well)) expect(lost.some((f) => f.x === o.x && f.y === o.y)).toBe(false);
  });

  it("two clients, a late joiner and a resumed run agree at every stage (AC 7)", () => {
    const early = make().v;
    early.setStage(1, false);
    run(early, 3, 0); // online: the seed isn't in yet
    for (let stage = 2; stage <= 5; stage++) {
      early.setStage(stage, stage >= 5);
      run(early, 1, 991);
      const late = make().v;
      late.setStage(stage, stage >= 5);
      run(late, 0.1, 991);
      expect(late.state).toEqual(early.state);
      const other = make().v;
      other.setStage(stage, stage >= 5);
      run(other, 0.1, 992);
      if (stage === 2) expect(other.state.steaming).not.toEqual(late.state.steaming);
    }
  });

  it("holds perfectly still while paused", () => {
    const { v, fs } = make();
    v.setStage(3, false);
    run(v, 2);
    const snap = (): unknown[] => fs.objects.map((o) => [o.x, o.y, o.rotation, o.alpha, o.visible, o.frame]);
    const a = snap();
    for (let i = 0; i < 30; i++) v.update(7, ...WHOLE, 0);
    expect(snap()).toEqual(a);
    run(v, 0.1);
    expect(snap()).not.toEqual(a);
  });

  it("keeps its caps, nearest first, whole plumes only; ?fx=low halves the puffs and drops the shadows", () => {
    const { v, shown } = make({ maxRoofFans: 5, maxRoofPuffs: 40 });
    v.setStage(1, false);
    run(v, 1, 7, [8, 0, 24, 12]);
    expect(v.fansShown).toBe(5);
    const [cx, cy] = [20, 6];
    const far = Math.max(...shown(ROOF_DEPTH.well).map((o) => Math.hypot(o.x - cx, o.y - cy)));
    const inView = fansOf(look.roofs.values()).filter((f) => f.x > 8 && f.x < 32 && f.y > 0 && f.y < 12);
    expect(inView.filter((f) => Math.hypot(f.x - cx, f.y - cy) < far - 1e-9)).toHaveLength(4);
    expect(v.puffsShown).toBeGreaterThan(0);
    expect(v.puffsShown).toBeLessThanOrEqual(40);

    const low = make({ maxRoofPuffs: 40 }, true);
    low.v.setStage(1, false);
    run(low.v, 1);
    expect(low.at(ROOF_DEPTH.shadow)).toHaveLength(0);
    expect(low.v.puffsShown).toBeLessThanOrEqual(20);
    expect(low.v.puffsShown).toBeGreaterThan(0);
  });

  it("draws only what is in view, and panning away and back leaves no stale sprite", () => {
    const { v, shown, fs } = make();
    v.setStage(1, false);
    run(v, 0.5, 7, [0, 21, 12, 11]);
    const n = v.fansShown;
    expect(n).toBeGreaterThan(3);
    expect(n).toBeLessThan(20);
    run(v, 0.1, 7, [20, 12.5, 8, 7]); // the crossing: no roof in view
    expect(v.fansShown).toBe(0);
    expect(fs.objects.filter((o) => o.visible)).toHaveLength(0);
    run(v, 0.1, 7, [0, 21, 12, 11]);
    expect(shown(ROOF_DEPTH.blades)).toHaveLength(n);
    const made = fs.objects.length;
    run(v, 5);
    expect(fs.objects).toHaveLength(made); // the pools never grow
    v.destroy();
    expect(fs.objects.every((o) => o.destroyed)).toBe(true);
  });

  it("Nearest keeps the nearest, in order", () => {
    const q = new Nearest(3);
    [5, 1, 4, 2, 9, 3].forEach((d, i) => q.offer(i, d));
    expect([...q.ids]).toEqual([1, 3, 5]);
    const none = new Nearest(0);
    none.offer(1, 1);
    expect(none.count).toBe(0);
  });
});

interface ProfNode {
  callFrame: { url: string; functionName: string; lineNumber: number };
  selfSize: number;
  children: ProfNode[];
}
describe("Story 9.24: nothing allocated per frame (AGENTS §5)", () => {
  it("V8 heap sampling over 4000 frames of a panning view at stage 3", async () => {
    type Insp = { Session: new () => { connect(): void; disconnect(): void; post(m: string, p?: object): Promise<unknown> } };
    const { Session } = (await import(/* @vite-ignore */ `node:${"inspector/promises"}`)) as Insp;
    const { v, fs } = make();
    fs.objects.length = 0;
    v.setStage(3, false);
    let puffs = 0;
    const frame = (i: number): void => {
      v.update(7, 12 + 12 * Math.sin(i / 200), 10 + 10 * Math.cos(i / 170), 24, 12, 1 / 60);
      puffs += v.puffsShown;
    };
    for (let i = 0; i < 20_000; i++) frame(i);
    const s = new Session();
    s.connect();
    await s.post("HeapProfiler.enable");
    await s.post("HeapProfiler.startSampling", { samplingInterval: 64, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
    puffs = 0;
    for (let i = 20_000; i < 24_000; i++) frame(i);
    const { profile } = (await s.post("HeapProfiler.stopSampling")) as { profile: { head: ProfNode } };
    s.disconnect();
    const hits: string[] = [];
    let drawing = 0; // drawPlume: the numbers it hands to the sprites are boxed by V8 (16 B each), like in every view
    let rest = 0;
    const walk = (n: ProfNode): void => {
      if (n.selfSize > 0 && /RoofLifeView\.ts|roofLife\.ts/.test(n.callFrame.url)) {
        if (n.callFrame.functionName === "drawPlume") drawing += n.selfSize;
        else rest += n.selfSize;
        hits.push(`${n.callFrame.functionName}:${n.callFrame.lineNumber + 1} ${n.selfSize} B`);
      }
      n.children.forEach(walk);
    };
    walk(profile.head);
    expect(puffs / 4000).toBeGreaterThan(5);
    expect(drawing / puffs, hits.join("\n")).toBeLessThan(140); // measured 83; one object per puff adds 80 or more
    expect(rest / 4000, hits.join("\n")).toBeLessThan(64); // measured 3; choosing, culling and the fans make nothing
  });
});
