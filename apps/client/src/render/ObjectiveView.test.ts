/** Story 14.5: the side objective's view: where its marker is, what the dark, the low effects and the survivors' weapons get. */
import { afterEach, describe, expect, it, vi } from "vitest";

const url = { lowFx: false };
vi.mock("../debug/urlOptions", () => ({ urlOptions: () => url }));

import { StubContainer, StubScene, addFx, nodeCanvas, type StubImage } from "./objectiveView.testkit";
import { ObjectiveView, objectiveTint, type ObjectiveCam, type ObjectiveShown } from "./ObjectiveView";
import { FX_ARROW, FX_DISC, FX_TIP } from "./city/objectiveFx";
import { ObjectiveBake, setObjectiveBakeForTests } from "./city/objectiveBake";
import { objectivePictureNames, objectivePictureSteps } from "./city/objectiveFrames";
import { ABOVE_DARK } from "./darkness/aboveDark";
import { TINT_FIRE, TINT_FLOOD, type DarknessPlan } from "./darkness/darknessPlan";
import { DOWNTOWN_MAP, TICK_DT_S, addPlayer, createWorld, loadBalance, startBuild, step, type World } from "@topdown/shared";
import { mirrorObjective } from "../net/mirrorObjective";
import { ObjectiveCue } from "../scenes/objectiveCue";
import { ObjectiveReader, comingLook } from "./objectiveShown";
import { statusLineRect } from "../scenes/hudTopLayout";
import { newWaveControlRects, waveControlRects } from "./eventArrow";
import { OBJECTIVE_CODES, OBJECTIVE_NUM as N, PIN_Y } from "./objectivePlan";

const HOLD = [20, 30];
const make = (): { scene: StubScene; view: ObjectiveView } => {
  const scene = new StubScene();
  addFx(scene, HOLD, 4);
  return { scene, view: new ObjectiveView(scene as never, HOLD, 4) };
};
const INSETS = { top: 0, right: 24, bottom: 10, left: 24 };
const cam = (x = 0, y = 0): ObjectiveCam => ({ vx: x, vy: y, vw: 844 / 36, vh: 390 / 36, sw: 844, sh: 390, k: 1, insets: INSETS });
const S = (o: Partial<ObjectiveShown> = {}): ObjectiveShown => ({ id: 1, code: "GN-E", x: 11, y: 6, holdS: 20, ageS: 20, progress: 0, held: false, doneS: -1, leaveS: -1, ...o });
const markerOf = (s: StubScene): StubContainer => [...s.top].find((o) => o.depth === ABOVE_DARK.marker) as StubContainer;
const shownIn = (c: StubContainer): string[] => c.list.filter((i) => i.visible).map((i) => i.frame);
/** A whole sheet at once, without lighting anything. */
function fakeArt(scene: StubScene): void {
  const b = new ObjectiveBake(nodeCanvas, (_b, spec) => {
    const canvas = nodeCanvas(spec.w, spec.h);
    scene.tex.set(spec.key, { canvas, frames: spec.frames });
    return { canvas, tex: null };
  }, () => {
    const w = { onmessage: null as ((e: never) => void) | null, onerror: null, terminate() {}, postMessage(j: { code: string; names: readonly string[] }) {
      for (const name of j.names) w.onmessage?.({ data: { code: j.code, name, pic: (nodeCanvas(1, 1).getContext("2d") as CanvasRenderingContext2D).getImageData(0, 0, 1, 1), shade: null } } as never);
    } };
    return w as never;
  });
  for (const c of OBJECTIVE_CODES) b.request(c);
  for (let i = 0; i < 500 && b.pump(1000); i++);
  setObjectiveBakeForTests(b);
}
afterEach(() => { setObjectiveBakeForTests(null); url.lowFx = false; });

describe("Story 14.5: the pictures are asked for before the prop stands there", () => {
  const bake = (): ObjectiveBake => {
    const b = new ObjectiveBake(nodeCanvas, (_b, spec) => ({ canvas: nodeCanvas(spec.w, spec.h), tex: null }), () => ({ onmessage: null, onerror: null, terminate() {}, postMessage() {} }) as never);
    setObjectiveBakeForTests(b);
    return b;
  };
  /** What the scene does every frame. */
  const frame = (view: ObjectiveView, w: World): void => {
    const next = comingLook(w);
    if (next !== null) view.prepare(next);
  };
  const run = (): World => createWorld({ balance: loadBalance(), seed: 1, map: DOWNTOWN_MAP });

  it("online: from the kind the server sends in the build phase, with nothing else known and nothing shown", () => {
    const { view } = make();
    const b = bake();
    const w = run();
    const wire = { kind: 255, look: 0, state: 0, stateTick: 0, x: 0, y: 0, progress: 0, solid: 0, openTick: -1, dropPhase: 0, dropPhaseTick: 0, dropX: 0, dropY: 0, dropWeapon: 255, dropClaimSlot: 255, dropClaimTicks: 0 };
    mirrorObjective(w, wire);
    frame(view, w);
    expect([...b.sheets.keys()]).toEqual([]);
    mirrorObjective(w, { ...wire, kind: 1, look: 1 });
    frame(view, w);
    expect([...b.sheets.keys()]).toEqual(["AT-B"]);
    expect(new ObjectiveReader().read(w, 100)).toBeNull();
    expect(new ObjectiveCue().update(w)).toBe("");
    // it has gone: a phone that joins now draws nothing for it
    const late = bake();
    mirrorObjective(w, wire);
    frame(view, w);
    expect([...late.sheets.keys()]).toEqual([]);
  });

  it("solo: in the build phase, still after its wave moved on, and no more once it has gone", () => {
    const { view } = make();
    let b = bake();
    const w = run();
    addPlayer(w, "p0", 24, 16);
    w.debug.objective = { kind: "radio", look: 1, wave: 4 };
    startBuild(w);
    step(w, TICK_DT_S);
    expect(w.run.phase).toBe("build");
    frame(view, w);
    expect([...b.sheets.keys()]).toEqual(["RD-B"]);
    b = bake();
    w.objective.wave = 6; // no place in wave 4
    frame(view, w);
    expect([...b.sheets.keys()]).toEqual(["RD-B"]);
    b = bake();
    w.objective.wave = 0;
    frame(view, w);
    expect([...b.sheets.keys()]).toEqual([]);
  });
});

describe("Story 14.5: the marker", () => {
  it("stands over the prop, and slides along the view's edge while the prop is only partly in it", () => {
    const { scene, view } = make();
    view.update(S(), 0.016, cam(), 2, false, []);
    const m = markerOf(scene);
    expect([m.x, m.y]).toEqual([11, 6 + PIN_Y["GN-E"]]);
    expect(shownIn(m)).toEqual(expect.arrayContaining([FX_TIP, FX_DISC.lamp[0]]));
    expect(shownIn(m)).not.toContain(FX_ARROW);
    expect(view.edgeArrowAt()).toBeNull();
    for (const [x, y] of [[0.8, 5], [22.6, 5], [11, 0.2], [11, 10.4], [0.8, 0.3]] as const) {
      view.update(S({ x, y }), 0.016, cam(), 2, false, []);
      // its disc (0.4 m over the tip, 0.5 m round) stays whole in the safe view
      expect(m.x).toBeGreaterThanOrEqual(24 / 36 + 0.6);
      expect(m.x).toBeLessThanOrEqual((844 - 24) / 36 - 0.6);
      expect(m.y).toBeGreaterThanOrEqual(1.3);
      expect(m.y).toBeLessThanOrEqual((390 - 10) / 36);
    }
  });

  it("over a prop that is in view it is never under the HUD, and its tip stays within a step of the prop's top", () => {
    const { scene, view } = make();
    const m = markerOf(scene);
    const avoid = waveControlRects(844, 390, INSETS, 1, newWaveControlRects());
    let moved = 0;
    for (let x = 1; x < 23; x += 0.25) for (let y = 0.5; y < 10.5; y += 0.25) {
      view.update(S({ x, y }), 0.016, cam(), 2, false, avoid);
      if (view.edgeArrowAt()) continue; // under a block: the arrow points at it
      const [px, py] = [m.x * 36, m.y * 36];
      for (const r of avoid) expect(px + 16 > r.x && px - 16 < r.x + r.w && py > r.y && py - 42 < r.y + r.h, `prop at ${x}, ${y}: marker at ${px}, ${py}`).toBe(false);
      if (Math.hypot(m.x - x, m.y - y - PIN_Y["GN-E"]) > 0.01) moved++;
    }
    expect(moved).toBeGreaterThan(100);
  });

  it("over the prop it keeps off the status line too, which doesn't make it an edge arrow", () => {
    const { scene, view } = make();
    const m = markerOf(scene);
    const line = statusLineRect(844, INSETS, 1, "Radio: paused, 14 s left".length, { x: 0, y: 0, w: 0, h: 0 });
    expect(line.w).toBeGreaterThan(202); // measured in the game
    view.update(S({ x: 422 / 36, y: 2.4 }), 0.016, cam(), 2, false, waveControlRects(844, 390, INSETS, 1, newWaveControlRects()), line);
    expect(view.edgeArrowAt()).toBeNull();
    const [px, py] = [m.x * 36, m.y * 36];
    expect(px + 16 > line.x && px - 16 < line.x + line.w && py > line.y && py - 42 < line.y + line.h).toBe(false);
  });

  it("off screen it is an arrow at the edge, off the HUD, turning to the prop without jumping", () => {
    const { scene, view } = make();
    const m = markerOf(scene);
    const avoid = waveControlRects(844, 390, INSETS, 1, newWaveControlRects());
    let prev: [number, number] | null = null;
    let jumps = 0;
    for (let i = 0; i < 3600; i++) {
      const a = (i / 3600) * Math.PI * 2;
      view.update(S({ x: 11.7 + 40 * Math.cos(a), y: 5.4 + 40 * Math.sin(a) }), 0.016, cam(), 2, false, avoid);
      const e = view.edgeArrowAt();
      if (!e) throw new Error(`no arrow at ${i / 10}°`);
      expect(e.x > 24 && e.x < 820 && e.y > 0 && e.y < 380).toBe(true);
      expect(avoid.some((r) => e.x > r.x && e.x < r.x + r.w && e.y > r.y && e.y < r.y + r.h), `under the HUD at ${i / 10}°`).toBe(false);
      const arrow = m.list.find((o) => o.frame === FX_ARROW) as StubImage;
      expect(Math.abs(Math.atan2(Math.sin(arrow.rotation - a), Math.cos(arrow.rotation - a)))).toBeLessThan(0.05);
      if (prev && Math.hypot(e.x - prev[0], e.y - prev[1]) > 40) jumps++;
      prev = [e.x, e.y];
    }
    expect(shownIn(m)).toContain(FX_ARROW);
    expect(shownIn(m)).not.toContain(FX_TIP);
    expect(jumps).toBeLessThan(16);
  });

  it("turns white when the job is done, then goes; no marker before the prop is there", () => {
    const { scene, view } = make();
    view.update(S({ ageS: 0 }), 0.016, cam(), 2, false, []);
    expect(markerOf(scene).visible).toBe(false);
    view.update(S({ progress: 0.99, held: true }), 0.016, cam(), 2, false, []);
    view.update(S({ progress: 1, doneS: 0.4 }), 0.016, cam(), 2, false, []);
    expect(shownIn(markerOf(scene))).toContain(FX_DISC.lamp[1]);
    view.update(S({ progress: 1, doneS: 9 }), 0.016, cam(), 2, false, []);
    expect(markerOf(scene).visible).toBe(false);
    view.update(null, 0.016, cam(), 2, false, []);
    expect([...scene.top].every((o) => !o.visible)).toBe(true);
  });
});

describe("Story 14.5: the view", () => {
  it("in a blackout the ring lies above the dark and the lamps open it: amber, then warm white", () => {
    const { scene, view } = make();
    const discs: number[][] = [];
    const plan = { addDisc: (...a: number[]) => discs.push(a) } as unknown as DarknessPlan;
    view.addLights(plan);
    expect(discs).toEqual([]);
    view.update(S({ held: true, progress: 0.4 }), 1, cam(), 2, true, []);
    expect([...scene.top].some((o) => o.visible && o.depth === ABOVE_DARK.pad)).toBe(true);
    view.addLights(plan);
    expect(discs).toEqual([]); // its pictures aren't there yet: no lamp shines without its prop
    fakeArt(scene);
    view.update(S({ held: true, progress: 0.4 }), 1, cam(), 2, true, []);
    view.addLights(plan);
    expect(discs.length).toBeGreaterThan(0);
    expect(discs.every((d) => d[4] === TINT_FIRE && (d[3] as number) <= 1)).toBe(true);
    discs.length = 0;
    view.update(S({ progress: 1, doneS: 5 }), 1, cam(), 2, true, []);
    view.addLights(plan);
    expect(discs.length).toBeGreaterThan(0);
    expect(discs.every((d) => d[4] === TINT_FLOOD)).toBe(true);
    view.update(S({ held: true, progress: 0.4 }), 1, cam(), 2, false, []);
    expect([...scene.top].some((o) => o.visible && o.depth === ABOVE_DARK.pad)).toBe(false);
  });

  it("the truck's gift flashes on each living survivor's weapon, once", () => {
    const { scene, view } = make();
    const flash = (): StubImage[] => [...scene.top].filter((o) => !(o instanceof StubContainer) && o.visible);
    const give = (s: ObjectiveShown): StubImage[] => {
      view.update(s, 0.016, cam(), 2, false, []);
      view.giftsBegin();
      view.gift({ x: 5, y: 5, facingX: 2, facingY: 0 }, false);
      view.gift({ x: 8, y: 5, facingX: 0, facingY: -1 }, false);
      view.giftsEnd();
      return flash();
    };
    expect(give(S({ code: "AT-A", progress: 0.5, held: true }))).toEqual([]);
    const on = give(S({ code: "AT-A", progress: 1, doneS: 0.4 }));
    expect(on.map((o) => [o.x, o.y])).toEqual([[5.4, 5], [8, 4.6]]);
    expect(give(S({ code: "AT-A", progress: 1, doneS: 3 }))).toEqual([]);
    expect(give(S({ id: 2, code: "RD-A", progress: 1, doneS: 0.4 }))).toEqual([]);
  });

  it("makes no new sprites once a look has played, and never one that isn't on its sheet", () => {
    const { scene, view } = make();
    fakeArt(scene);
    let id = 0;
    const play = (): void => {
      for (const code of OBJECTIVE_CODES) {
        const holdS = code === "AT-A" || code === "AT-B" ? 30 : 20;
        id++;
        for (let i = 0; i <= 200; i++) view.update(S({ id, code, holdS, progress: i / 200, held: i % 50 > 10 }), 0.1, cam(), 2, false, []);
        for (let i = 0; i <= 60; i++) view.update(S({ id, code, holdS, progress: 1, doneS: i / 20 }), 0.05, cam(), 2, false, []);
        for (let i = 0; i <= 40; i++) view.update(S({ id, code, holdS, progress: 1, doneS: 20, leaveS: i / 20 }), 0.05, cam(), 2, false, []);
      }
    };
    play();
    const made = scene.made;
    expect(made).toBeGreaterThan(60);
    expect(made).toBeLessThan(260);
    play();
    expect(scene.made).toBe(made);
  });

  it("a prop far outside the view isn't drawn, its marker is", () => {
    const { scene, view } = make();
    view.update(S({ x: 60 }), 0.016, cam(), 2, false, []);
    expect([...scene.top].filter((o) => o.visible)).toEqual([markerOf(scene)]);
  });

  it("the prop leaves as one picture, not part by part; with low effects without the extra pass", () => {
    for (const q of ["full", "low"] as const) {
      url.lowFx = q === "low";
      const { scene, view } = make();
      fakeArt(scene);
      view.update(S({ progress: 0.4, leaveS: N.fadeFromS + (N.fadeToS - N.fadeFromS) / 2 }), 0.016, cam(), 2, false, []);
      const body = [...scene.top].find((o) => o instanceof StubContainer && o.visible && o.list.some((i) => i.texture.key.startsWith("objective_gne"))) as StubContainer;
      if (q === "full") expect([body.fade.active, body.fade.m[18], body.alpha]).toEqual([true, 0.5, 1]);
      else expect([body.filters, body.alpha]).toEqual([null, 0.5]);
    }
  });

  it("takes the street's light at every decay stage: darker as the city falls, never red", () => {
    let last = 999;
    for (const st of [1, 2, 3, 4, 5]) {
      const t = objectiveTint(st);
      const [r, g, b] = [t >> 16, (t >> 8) & 255, t & 255] as [number, number, number];
      expect(r + g + b).toBeLessThanOrEqual(st === 1 ? 999 : last);
      expect(r).toBeLessThanOrEqual(b);
      last = r + g + b;
    }
  });

  it("every picture has steps to bake it (a look's names are its sheet's)", () => {
    for (const c of OBJECTIVE_CODES) for (const n of objectivePictureNames(c)) expect(typeof objectivePictureSteps(c, n, nodeCanvas).next).toBe("function");
  });
});
