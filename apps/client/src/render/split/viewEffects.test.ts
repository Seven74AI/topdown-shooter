import { describe, expect, it, vi } from "vitest";
import { DOWNTOWN_MAP, addPlayer, applyDecayStage, createWorld, gameplayDecayMasks, loadBalance, setForcedBlackout, startBuild, startWave, type World } from "@topdown/shared";

vi.mock("phaser", () => {
  class Camera {
    preRender(): void {}
  }
  class Vector2 {
    x = 0;
    y = 0;
    set(x: number, y: number): this {
      this.x = x;
      this.y = y;
      return this;
    }
  }
  const p = { BlendModes: { ADD: 1, NORMAL: 0, MULTIPLY: 2 }, TintModes: { MULTIPLY: 0 }, Cameras: { Scene2D: { Camera } }, Math: { Vector2 } };
  return { ...p, default: p };
});
vi.mock("../city/spriteAtlas", async (orig) => ({ ...(await orig<typeof import("../city/spriteAtlas")>()), ensureAtlases: () => ({}), fxAtlasReady: () => false }));

import { RainView } from "../city/RainView";
import { DARKNESS_GL_FOG_KEY, DARKNESS_GL_KEY, DarknessView } from "../darkness/DarknessView";
import { DarknessPlan, FlashLights, STAMP_CONE, planDarkness, type DarknessInputs } from "../darkness/darknessPlan";
import { fakeScene, type DtCmd, type FakeObject } from "../darkness/fakeScene.testkit";
import { resetLightStamps } from "../darkness/lightStamps";
import { FogView } from "../fog/FogView";
import { ScreenFog } from "../fog/screenFog";
import { textureRegistry } from "../gfx/textureRegistry";
import { Lookers } from "./lookers";
import { offSplit, toMiddle2, tvViews } from "./offSplit";
import { ScreenLayout, type LayoutView } from "./screenLayout";
import { SplitCameras } from "./splitCameras";
import { SplitMap } from "./splitMap";

/** Story 16.5: the darkness, fog, rain and shake of each view of the TV, without a browser. */
const balance = loadBalance();
const tv = balance.controls.tv;
const B = balance.decay.blackout;
const W = 1280;
const H = 720;
const ERASE = 17;
const FAR = [[4, 5], [44, 5], [5, 28], [43, 27]] as const;

function split(places: readonly (readonly [number, number])[], style: "diagonal" | "straight" = "diagonal"): SplitMap {
  const m = new SplitMap(new ScreenLayout(tv));
  places.forEach(([x, y], i) => {
    m.x[i] = x;
    m.y[i] = y;
    m.here[i] = 1;
  });
  for (let k = 0; k < 200; k++) m.layout.update(0.05, m.x, m.y, m.here, W / H, 48, 32, style);
  m.on = m.layout.count > 1;
  m.screenW = W;
  m.screenH = H;
  m.ppm = W / m.layout.widthM;
  return m;
}
function dark(places: readonly (readonly [number, number])[], stage = 5): World {
  const w = createWorld({ balance, seed: 3, map: DOWNTOWN_MAP, systems: { waves: () => {}, zombies: () => {} } });
  places.forEach(([x, y], i) => addPlayer(w, `p${i}`, x, y));
  startBuild(w);
  startWave(w);
  applyDecayStage(w, stage, gameplayDecayMasks(DOWNTOWN_MAP)[0] as number);
  setForcedBlackout(w, 5);
  return w;
}
const inputs = (over: Partial<DarknessInputs>): DarknessInputs => ({ localId: "", drawnOf: () => undefined, flamingOf: () => "", molotovs: [], flashes: new FlashLights(64), nowS: 0, viewX: 0, viewY: 0, viewW: 48, viewH: 32, ...over });
/** The box of view `v`, as its camera covers it. */
const boxOf = (v: LayoutView) => ({ viewX: v.x + v.poly.minX, viewY: v.y + v.poly.minY, viewW: v.poly.maxX - v.poly.minX, viewH: v.poly.maxY - v.poly.minY });
const list = (p: DarknessPlan) => Array.from({ length: p.count }, (_, i) => [p.kind[i], p.x[i], p.y[i], p.angle[i], p.radius[i], p.strength[i], p.tint[i]].join());

describe("Story 16.5 (AC 1, 2): the lights of one view", () => {
  it.each(["diagonal", "straight"] as const)("%s: a light near the line between two views is in both plans at the same place in the world; one far away only in its own view's", (style) => {
    const m = split([FAR[0], FAR[1]], style);
    expect(m.layout.count).toBe(2);
    const w = dark([FAR[0], FAR[1]]);
    const views = m.layout.views.slice(0, 2).sort((a, b) => a.x - b.x) as [LayoutView, LayoutView];
    const [left, right] = views;
    const fl = new FlashLights(8);
    const near = { x: left.x + left.poly.maxX + 1, y: left.y + left.poly.cy }; // a metre past the left view's box
    fl.add(near.x, near.y, 3, 1, 0);
    fl.add(right.x, right.y, 3, 1, 0);
    const has = (v: LayoutView, x: number, y: number): boolean => {
      const p = new DarknessPlan(B.maxStamps);
      planDarkness(p, w, inputs({ ...boxOf(v), flashes: fl, nowS: 0.01 }));
      return Array.from({ length: p.count }, (_, i) => i).some((i) => p.radius[i] === 3 && Math.abs((p.x[i] as number) - x) < 1e-4 && Math.abs((p.y[i] as number) - y) < 1e-4);
    };
    expect(has(left, near.x, near.y)).toBe(true);
    expect(has(right, right.x, right.y)).toBe(true);
    expect(has(left, right.x, right.y)).toBe(false);
  });

  it("a light and a survivor that two views show are lit in both", () => {
    const w = dark([[20, 16], [26, 16]]);
    const fl = new FlashLights(8);
    fl.add(23, 16, 3, 1, 0);
    const plans = [14, 20].map((viewX) => {
      const p = new DarknessPlan(B.maxStamps);
      planDarkness(p, w, inputs({ viewX, viewY: 10, viewW: 14, viewH: 12, flashes: fl, nowS: 0.01 }));
      return list(p);
    });
    const shared = (plans[0] as string[]).filter((s) => plans[1]?.includes(s));
    expect(shared.length).toBeGreaterThanOrEqual(5); // two glows, two beams, the flash
    expect(shared.filter((s) => s.startsWith(`${STAMP_CONE},`)).length).toBe(2);
  });

  it("at the cap each view keeps the light of its own survivors, not another view's", () => {
    const w = dark([[4, 5], [44, 27]]);
    const fl = new FlashLights(64);
    for (let i = 0; i < 60; i++) fl.add(20 + (i % 8), 12 + Math.floor(i / 8), 3, 1, 0);
    for (const own of [0, 1]) {
      const p = new DarknessPlan(B.maxStamps);
      planDarkness(p, w, inputs({ flashes: fl, nowS: 0.01, keeps: (id) => id === `p${own}` }));
      expect(p.candidates).toBeGreaterThan(B.maxStamps);
      const at = (x: number): number => Array.from({ length: p.count }, (_, i) => p.x[i]).filter((v) => v === x).length;
      expect([at(4), at(44)]).toEqual(own === 0 ? [2, 0] : [0, 2]);
    }
  });

  it("one view of a TV plans what a phone at that place plans", () => {
    const w = dark([[20, 16]]);
    const phone = new DarknessPlan(B.maxStamps);
    const one = new DarknessPlan(B.maxStamps);
    planDarkness(phone, w, inputs({ localId: "p0" }));
    planDarkness(one, w, inputs({ keeps: () => true }));
    expect(list(one)).toEqual(list(phone));
    expect(phone.count).toBeGreaterThan(1);
  });
});

function stage(webgl = true) {
  resetLightStamps();
  const fs = fakeScene([], webgl);
  const fog = new ScreenFog();
  const darkness = new DarknessView(fs.scene, fs.makeCanvas);
  const fogView = new FogView(fs.scene, fog, false, fs.makeCanvas);
  darkness.fog = fogView;
  return { fs, fog, darkness, fogView, plan: new DarknessPlan(B.maxStamps) };
}
const cmds = (fs: ReturnType<typeof fakeScene>, key: string): DtCmd[] => fs.dts.get(key)?.cmds ?? [];

describe("Story 16.5 (AC 1, 3, 9): one darkness layer, painted for each view in turn", () => {
  it("the whole screen as a view is the frame a phone paints", () => {
    const w = dark([[20, 16]], 4); // (no fog)
    const paint = (view: boolean) => {
      const s = stage();
      planDarkness(s.plan, w, inputs({ viewX: 8, viewY: 9, viewW: 24, viewH: 13.5 }));
      s.fog.update(w, 20, 16, () => undefined);
      s.fogView.update(w, s.plan, 0);
      if (view) {
        const d = new DarknessView(s.fs.scene, s.fs.makeCanvas);
        d.update(w, s.plan, 8, 9, 24, 13.5, 40, 960, 540);
        const img = s.fs.objects.find((o) => o.texture === DARKNESS_GL_KEY) as FakeObject;
        cmds(s.fs, DARKNESS_GL_KEY).length = 0;
        d.updateView(w, s.plan, img.x, img.y, img.displayWidth, img.displayHeight, 40, 960, 540);
      } else s.darkness.update(w, s.plan, 8, 9, 24, 13.5, 40, 960, 540);
      return cmds(s.fs, DARKNESS_GL_KEY).map((c) => [c.op, c.x?.toFixed(6), c.y?.toFixed(6), c.cfg?.scaleX?.toFixed(6), c.alpha ?? c.cfg?.alpha].join());
    };
    const phone = paint(false);
    expect(phone.length).toBeGreaterThan(3);
    expect(paint(true)).toEqual(phone);
  });

  it("four views, frame after frame: the same two textures of one screen's size, each view its own lights", () => {
    const m = split(FAR);
    expect(m.layout.count).toBe(4);
    const w = dark(FAR);
    const s = stage();
    const all = new Lookers();
    FAR.forEach(([x, y]) => all.add(x, y, 1));
    s.fog.watch(all);
    s.fogView.lookers = all;
    const one = new Lookers();
    let size: number[] = [];
    for (let f = 0; f < 3; f++) {
      s.fog.update(w, 0, 0, () => undefined);
      s.fogView.update(w, s.plan, 1 / 60);
      for (let i = 0; i < 4; i++) {
        const v = m.layout.views[i] as LayoutView;
        const b = boxOf(v);
        planDarkness(s.plan, w, inputs(b));
        one.n = 0;
        FAR.forEach(([x, y], k) => (v.mask & (1 << k)) !== 0 && one.add(x, y, 1));
        s.fogView.lookers = one;
        for (const k of [DARKNESS_GL_KEY, DARKNESS_GL_FOG_KEY]) cmds(s.fs, k).length = 0;
        s.darkness.updateView(w, s.plan, b.viewX, b.viewY, b.viewW, b.viewH, m.ppm, W, H);
        // the part it draws lies exactly over the view
        const img = s.fs.objects.find((o) => o.texture === DARKNESS_GL_KEY) as FakeObject;
        const dt = s.fs.dts.get(DARKNESS_GL_KEY);
        const crop = img.crop as { x: number; y: number; w: number; h: number };
        expect([img.x, img.y, crop.x, crop.y]).toEqual([b.viewX, b.viewY, 0, 0]);
        expect((crop.w * img.displayWidth) / (dt?.width ?? 0)).toBeGreaterThanOrEqual(b.viewW - 1e-9);
        expect((crop.w * img.displayWidth) / (dt?.width ?? 0)).toBeLessThan(b.viewW + 0.1);
        expect((crop.h * img.displayHeight) / (dt?.height ?? 0)).toBeCloseTo(b.viewH, 0);
        const beams = Array.from({ length: s.plan.count }, (_, k) => s.plan.kind[k]).filter((k) => k === STAMP_CONE).length;
        expect(beams).toBeGreaterThanOrEqual(1);
        const fogCmds = cmds(s.fs, DARKNESS_GL_FOG_KEY);
        expect(fogCmds.filter((c) => c.op === "fill").length).toBe(1); // fog everywhere…
        expect(fogCmds.filter((c) => c.op === "stamp" && c.cfg?.blendMode === ERASE).length).toBe(1 + beams); // …but round this view's survivor and in the beams
      }
      const now = [DARKNESS_GL_KEY, DARKNESS_GL_FOG_KEY].flatMap((k) => [s.fs.dts.get(k)?.width ?? 0, s.fs.dts.get(k)?.height ?? 0]);
      if (f === 0) size = now;
      expect(now).toEqual(size);
    }
    expect(s.fs.dts.size).toBe(2);
    // AC 9: at most a quarter of the screen (and its margin) for the darkness, a quarter of that for the fog
    expect((size[0] as number) * (size[1] as number)).toBeLessThanOrEqual(0.36 * W * H);
    expect((size[2] as number) * (size[3] as number)).toBeLessThanOrEqual(0.09 * W * H + 1000);
    expect(textureRegistry.has("fx_fog_hole")).toBe(true);
    s.fogView.destroy();
    s.darkness.destroy();
    expect(textureRegistry.has("fx_fog_hole")).toBe(false);
    expect(textureRegistry.has(DARKNESS_GL_KEY)).toBe(false);
  });

  it.each([true, false])("a Fog wave with the lights on (gpu %s): the layer holds the fog and no darkness, and goes when the wave ends", (webgl) => {
    const w = dark([[20, 16]], 2);
    setForcedBlackout(w, -1);
    w.twists.current = 1;
    const s = stage(webgl);
    const me = new Lookers();
    me.add(20, 16, 1);
    s.fog.watch(me);
    s.fogView.lookers = me;
    const frame = (): void => {
      s.fog.update(w, 20, 16, () => undefined);
      s.fogView.update(w, s.plan, 0);
      planDarkness(s.plan, w, inputs({}));
      s.darkness.updateView(w, s.plan, 8, 9, 24, 13.5, 40, 960, 540);
    };
    frame();
    expect(s.fogView.alone).toBe(true);
    expect(s.darkness.shown).toBe(true);
    if (webgl) {
      const c = cmds(s.fs, DARKNESS_GL_KEY);
      expect(c.some((x) => x.op === "fill")).toBe(false);
      expect(c.filter((x) => x.key === DARKNESS_GL_FOG_KEY).length).toBe(1);
    }
    w.twists.current = 0;
    frame();
    expect([s.fogView.alone, s.darkness.shown]).toEqual([false, false]);
  });
});

describe("Story 16.5 (AC 4): the rain of a view", () => {
  it("four views show, each in its own box, the drops the whole screen has there: as thick in each", () => {
    const w = createWorld({ balance, seed: 1, systems: { waves: () => {} } });
    const fs = fakeScene([], true);
    const rain = new RainView(fs.scene, false, tv.rainDrops, tv.rainHits);
    const sw = tv.viewMaxM;
    const sh = (sw * H) / W;
    let whole = 0;
    let parts = 0;
    const each = [0, 0, 0, 0];
    for (let t = 0; t < 8; t += 0.31) {
      rain.update(w, false, 1, 40, t, 0, 0, sw, sh, { x: 0, y: 0, width: sw, height: sh });
      whole += rain.dropsShown;
      for (let i = 0; i < 4; i++) {
        rain.update(w, false, 1, 40, t, 0, 0, sw, sh, { x: ((i % 2) * sw) / 2, y: (i >> 1) * (sh / 2), width: sw / 2, height: sh / 2 });
        parts += rain.dropsShown;
        each[i] = (each[i] as number) + rain.dropsShown;
      }
    }
    expect(whole).toBeGreaterThan(1000);
    expect(parts).toBeGreaterThanOrEqual(whole); // (a drop on a line is in both)
    expect(parts).toBeLessThan(whole * 1.35);
    expect(Math.min(...each) / Math.max(...each)).toBeGreaterThan(0.8);
  });
});

describe("Story 16.5 (AC 5): a blast shakes the views with someone near", () => {
  /** `shake` with cameras that write down what they got. */
  function shaken(m: SplitMap, x: number, y: number): Map<number, [number, number]> {
    const got = new Map<number, [number, number]>();
    const cams = [0, 1, 2, 3].map((i) => {
      const p = m.layout.views[i]?.poly;
      return { visible: true, width: p ? (p.maxX - p.minX) * m.ppm : 1, height: p ? (p.maxY - p.minY) * m.ppm : 1, shake: (_ms: number, k: { x: number; y: number }) => got.set(i, [k.x, k.y]) };
    });
    const main = { visible: true, width: W, height: H, shake: (_ms: number, k: { x: number; y: number }) => got.set(9, [k.x, k.y]) };
    const self = { map: m, layout: m.layout, cams, scene: { cameras: { main } }, kick: { set: (kx: number, ky: number) => ({ x: kx, y: ky }) } };
    SplitCameras.prototype.shake.call(self as never, 100, x, y, (d) => (d < 8 ? 0.01 * (1 - d / 8) : 0), (k) => k);
    return got;
  }

  it("only the view of the survivor in range, by the distance to them, as many pixels as on the whole screen", () => {
    const m = split(FAR);
    const got = shaken(m, 6, 5); // 2 m from the first one
    const mine = [0, 1, 2, 3].find((i) => ((m.layout.views[i] as LayoutView).mask & 1) !== 0) as number;
    expect([...got.keys()]).toEqual([mine]);
    const p = (m.layout.views[mine] as LayoutView).poly;
    const k = got.get(mine) as [number, number];
    expect(k[0] * (p.maxX - p.minX) * m.ppm).toBeCloseTo(0.0075 * W, 6);
    expect(k[1] * (p.maxY - p.minY) * m.ppm).toBeCloseTo(0.0075 * H, 6);
  });

  it("one view: the nearest one counts; nobody in range: nothing moves", () => {
    const m = split([[20, 16], [24, 16]]);
    expect(m.layout.count).toBe(1);
    expect((shaken(m, 26, 16).get(9) as [number, number])[0]).toBeCloseTo(0.0075, 9);
    expect(shaken(m, 40, 30).size).toBe(0);
  });
});

describe("Story 16.5: what lies between the views is not on the screen", () => {
  it("offSplit and toMiddle2 go by the views; on a phone and in one view nothing is off", () => {
    expect(offSplit(24, 16, 1)).toBe(false);
    const m = split([[4, 5], [44, 27]]);
    tvViews.map = m;
    try {
      const a = m.layout.views[0] as LayoutView;
      expect(m.layout.count).toBe(2);
      expect(offSplit(a.x + a.poly.cx, a.y + a.poly.cy, 0)).toBe(false);
      expect(toMiddle2(a.x + a.poly.cx, a.y + a.poly.cy, 0, 0)).toBeCloseTo(0, 9);
      expect(offSplit(-50, -50, 1)).toBe(true);
      m.on = false;
      expect(offSplit(-50, -50, 1)).toBe(false);
      expect(toMiddle2(3, 4, 0, 0)).toBe(25);
    } finally {
      tvViews.map = null;
    }
  });
});
