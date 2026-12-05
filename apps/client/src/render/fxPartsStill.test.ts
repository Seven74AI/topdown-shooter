import { describe, expect, it, vi } from "vitest";

vi.mock("phaser", () => ({ BlendModes: { ADD: 1, NORMAL: 0 } }));

import { FxPartsView } from "./FxPartsView";
import { PartSpec } from "./fxParts";
import { fakeScene, type FakeObject } from "./darkness/fakeScene.testkit";

/**
 * Story 9.5 (DC-300 perf): a part with nothing left to move, grow, fade in or dry is drawn once in that still phase and
 * then skipped every frame until it fades out (the kill blood that now stays until the wave ends); a fade brings it back.
 */
describe("Story 9.5: FxPartsView skips still parts", () => {
  it("draws a settled pool once, skips it while still, draws it again when it fades out", () => {
    const fs = fakeScene();
    const set = { names: ["a"], ox: new Float32Array([0.5]), oy: new Float32Array([0.5]), sw: new Float32Array([1]), sh: new Float32Array([1]) };
    const v = new FxPartsView(fs.scene as never, 4, "tex", 1, false, [set]);
    const s = new PartSpec();
    s.lifeMs = 1e9;
    s.outFrom = 1e9;
    s.outTo = 1e9;
    s.moveMs = 100;
    s.dx = 1;
    s.out2From = 200;
    s.out2To = 400; // dries until 400 ms
    s.out2Floor = 0.5;
    v.spawn(s, 0);
    const img = fs.objects[0] as FakeObject;
    v.update(300);
    img.x = 99; // a draw would put it back at 1
    v.update(350);
    expect(img.x).toBe(1); // still drying: drawn
    v.update(450); // settled: drawn once in the still phase
    img.x = 99;
    v.update(500);
    v.update(10_000);
    expect(img.x).toBe(99); // skipped
    v.fadeOutAll(20_000, 1000);
    v.update(20_100);
    expect(img.x).toBe(1);
    expect(img.alpha).toBeLessThan(0.5);
    v.update(21_100);
    expect(v.live).toBe(0);
  });

  it("a flip-book part is never still", () => {
    const fs = fakeScene();
    const set = { names: ["a", "b"], ox: new Float32Array([0.5, 0.5]), oy: new Float32Array([0.5, 0.5]), sw: new Float32Array([1, 1]), sh: new Float32Array([1, 1]) };
    const v = new FxPartsView(fs.scene as never, 2, "tex", 1, false, [set]);
    const s = new PartSpec();
    s.lifeMs = 1e6;
    s.outTo = 1e6;
    s.stepMs = 50;
    v.spawn(s, 0);
    v.update(500);
    const img = fs.objects[0] as FakeObject;
    img.x = 99;
    v.update(600);
    expect(img.x).toBe(0);
  });
});
