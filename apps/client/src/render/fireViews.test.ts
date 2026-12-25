import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Story 9.17 (FX 8 "test both paths"): every view of the `fire` family with the atlas (EX1-G, EX2-A, GR-R, FI-R,
 * FS-A) and without it (today's look for the whole run), on a fake Phaser scene that records what each image shows.
 */
const atlas = { ready: true, calls: 0 };
const quality = { low: false };
vi.mock("phaser", () => ({ BlendModes: { NORMAL: 0, ADD: 1 } }));
vi.mock("./fx/fxAtlases", async (orig) => {
  const real = await orig<typeof import("./fx/fxAtlases")>();
  return { ...real, fxAtlasReady: () => (atlas.calls++, atlas.ready) };
});
vi.mock("./fx/fxQuality", async (orig) => {
  const real = await orig<typeof import("./fx/fxQuality")>();
  return { ...real, fxLow: () => quality.low, halfCap: (c: number) => (quality.low ? c >> 1 : c) };
});
// today's canvas atlases are not painted here (no canvas in node); the fake scene only records the images
vi.mock("./city/canvasTexture", async (orig) => {
  const real = await orig<typeof import("./city/canvasTexture")>();
  return { ...real, guardTextures: () => true };
});

import { consumableIndex, createWorld, loadBalance, type FireRecord } from "@topdown/shared";
import { ExplosionView } from "./ExplosionView";
import { GrenadeView } from "./GrenadeView";
import { FlameView } from "./FlameView";
import { FireView } from "./city/FireView";
import { ColdAir } from "./coldAir";
import { EX2_RING_GREY, FIRE_FX_FAMILY } from "./fireLook";
import { fxTextureKey } from "./fx/fxAtlases";

interface Fake {
  texture: string;
  frameName: string;
  visible: boolean;
  depth: number;
  blend: number;
  alpha: number;
  x: number;
  y: number;
  dw: number;
  dh: number;
  displayWidth: number;
  displayHeight: number;
  ox: number;
  oy: number;
  strokes: { w: number; color: number; alpha: number }[];
}
function fakeObject(texture = "", frameName = ""): Fake {
  const o: Fake = { texture, frameName, visible: true, depth: 0, blend: 0, alpha: 1, x: 0, y: 0, dw: 0, dh: 0, displayWidth: 0, displayHeight: 0, ox: 0.5, oy: 0.5, strokes: [] };
  let line = { w: 0, color: 0, alpha: 0 };
  const known: Record<string, (...a: never[]) => unknown> = {
    setVisible: (v: boolean) => ((o.visible = v), p),
    setDepth: (d: number) => ((o.depth = d), p),
    setBlendMode: (b: number) => ((o.blend = b), p),
    setAlpha: (a: number) => ((o.alpha = a), p),
    setPosition: (x: number, y: number) => ((o.x = x), (o.y = y), p),
    setDisplaySize: (w: number, h: number) => ((o.dw = o.displayWidth = w), (o.dh = o.displayHeight = h), p),
    setOrigin: (x: number, y?: number) => ((o.ox = x), (o.oy = y ?? x), p),
    setFrame: (f: string) => ((o.frameName = f), p),
    setTexture: (t: string, f: string) => ((o.texture = t), (o.frameName = f), p),
    lineStyle: (w: number, color: number, alpha: number) => ((line = { w, color, alpha }), p),
    strokeCircle: () => (o.strokes.push(line), p),
    clear: () => ((o.strokes.length = 0), p),
  };
  const p: Fake = new Proxy(o, {
    get(t, k: string) {
      if (k in known) return known[k];
      if (k in t) return (t as unknown as Record<string, unknown>)[k];
      return () => p;
    },
  });
  return p;
}
function fakeScene() {
  const images: Fake[] = [];
  const graphics: Fake[] = [];
  const add = {
    image: (_x: number, _y: number, tex: string, frame?: string) => {
      const f = fakeObject(tex, frame ?? "");
      images.push(f);
      return f;
    },
    graphics: () => {
      const g = fakeObject("graphics");
      graphics.push(g);
      return g;
    },
  };
  return { images, graphics, scene: { add, textures: { exists: () => true }, cameras: { main: { zoom: 36 } } } as never };
}
const FIRE = fxTextureKey(FIRE_FX_FAMILY);
const balance = loadBalance();
const shown = (imgs: Fake[], tex = FIRE) => imgs.filter((i) => i.texture === tex && i.visible);

beforeEach(() => {
  atlas.ready = true;
  atlas.calls = 0;
  quality.low = false;
});
afterEach(() => vi.restoreAllMocks());

describe("Story 9.17: ExplosionView both paths", () => {
  function run(v: ExplosionView, from: number, to: number, each: (t: number) => void): void {
    for (let t = from; t <= to + 1e-9; t += 1 / 60) {
      v.update(1 / 60, t);
      each(t);
    }
  }

  it("with the atlas: EX1-G from the fire atlas (front at R, no amber ring), lasting its smoke's 3.2 s; nothing of atlas_blastfx", () => {
    const { scene, images, graphics } = fakeScene();
    const v = new ExplosionView(scene, balance);
    expect(v.atlas).toBe(true);
    expect(atlas.calls).toBe(1);
    v.blast("fireball", 5, 5, 2.5, 0);
    let front = 0;
    let most = 0;
    run(v, 0, 0.12, () => (front = Math.max(front, ...shown(images).filter((i) => i.frameName.startsWith("fx_fire_front_")).map((i) => i.dw))));
    expect(front).toBeGreaterThan(4.5); // the cropped front: the page draws it 2R / 0.96
    run(v, 0.13, 2.5, () => (most = Math.max(most, shown(images).length)));
    expect(most).toBeGreaterThan(5);
    expect(shown(images).some((i) => i.frameName.startsWith("fx_fire_soot"))).toBe(true); // smoke still rising at 2.5 s
    run(v, 2.51, 3.4, () => undefined);
    expect(shown(images).every((i) => i.frameName === "fx_fire_scorch_0")).toBe(true); // only the mark stays
    expect(images.some((i) => i.texture === "atlas_blastfx")).toBe(false);
    expect(graphics.flatMap((g) => g.strokes).some((s) => s.color === 0xffb060)).toBe(false);
    v.destroy();
  });

  it("with the atlas: EX2-A's particles in take A's pictures, chunk shadows, the pale grey shock ring", () => {
    const { scene, images, graphics } = fakeScene();
    const v = new ExplosionView(scene, balance);
    v.blast("shockwave", 5, 5, 2.5, 0);
    let ring = false;
    let shadows = 0;
    run(v, 0, 0.5, () => {
      if (graphics.flatMap((g) => g.strokes).some((s) => s.color === EX2_RING_GREY)) ring = true;
      shadows = Math.max(shadows, shown(images).filter((i) => i.frameName.startsWith("fx_fire_chunkshadow_")).length);
    });
    expect(ring).toBe(true);
    expect(shadows).toBeGreaterThan(0);
    expect(shadows).toBeLessThanOrEqual(18);
    expect(v.liveParticles()).toBeGreaterThan(0);
    v.destroy();
  });

  it("?fx=low halves the particles of both paths", () => {
    const counts: number[] = [];
    for (const low of [false, true]) {
      quality.low = low;
      for (const ready of [true, false]) {
        atlas.ready = ready;
        const v = new ExplosionView(fakeScene().scene, balance);
        v.blast("shockwave", 5, 5, 2.5, 0);
        counts.push(v.liveParticles());
        v.destroy();
      }
    }
    expect(counts[2]).toBe((counts[0] as number) >> 1);
    expect(counts[3]).toBe((counts[1] as number) >> 1);
  });

  it("without the atlas: today's look for the whole run (atlas_blastfx, the amber edge ring)", () => {
    atlas.ready = false;
    const { scene, images, graphics } = fakeScene();
    const v = new ExplosionView(scene, balance);
    expect(v.atlas).toBe(false);
    v.blast("fireball", 5, 5, 2.5, 0);
    let amber = false;
    run(v, 0, 0.3, () => (amber ||= graphics.flatMap((g) => g.strokes).some((s) => s.color === 0xffb060)));
    expect(amber).toBe(true);
    expect(images.some((i) => i.texture === FIRE)).toBe(false);
    expect(shown(images, "atlas_blastfx").length).toBeGreaterThan(0);
    v.destroy();
  });
});

describe("Story 9.17: GrenadeView both paths", () => {
  it("with the atlas: a relit round, two shadow blobs, a short trail; a bottle with an orange rag and its light", () => {
    const { scene, images } = fakeScene();
    const v = new GrenadeView(scene, balance, "me");
    expect(v.atlas).toBe(true);
    v.flights.launched("bot", 7, 0, 0, 7, 0, 8, 0, -1, 0);
    v.update(0.05); // a third of the way up: both blobs show (crisp fading, soft growing)
    const f = shown(images).map((i) => i.frameName);
    expect(f).toContain("fx_fire_round_0");
    expect(f).toContain("fx_fire_roundshadow_crisp");
    expect(f).toContain("fx_fire_roundshadow_soft");
    expect(f.filter((n) => n.startsWith("fx_fire_soot1_")).length).toBeGreaterThan(0);
    expect(v.visibleRounds()).toBe(1);
    expect(images.some((i) => i.texture === "atlas_blastfx" || i.texture === "atlas_throwfx")).toBe(false);
    // a Molotov in the air: the relit bottle, its blobs, the rag's orange flame and its warm pool (additive)
    v.flights.launched("bot", 8, 0, 4, 6, 4, 12, 0.3, -1, consumableIndex(balance, "molotovs") + 1);
    v.update(0.5);
    const g = shown(images).map((i) => i.frameName);
    expect(g.some((n) => n.startsWith("fx_fire_bottle_"))).toBe(true);
    expect(g.some((n) => n.startsWith("fx_fire_bottleshadow"))).toBe(true);
    const rag = shown(images).find((i) => /^fx_fire_flame1_/.test(i.frameName));
    expect(rag?.blend).toBe(1);
    expect(shown(images).some((i) => i.frameName === "fx_fire_pool_0" && i.blend === 1)).toBe(true);
    v.destroy();
  });

  it("without the atlas: today's round and shadow", () => {
    atlas.ready = false;
    const { scene, images } = fakeScene();
    const v = new GrenadeView(scene, balance, "me");
    v.flights.launched("bot", 7, 0, 0, 7, 0, 8, 0, -1, 0);
    v.update(0.2);
    expect(v.visibleRounds()).toBe(1);
    expect(images.some((i) => i.texture === FIRE)).toBe(false);
    v.destroy();
  });
});

describe("Story 9.17: FireView (car fire) both paths", () => {
  const fires: FireRecord[] = [{ name: "fire_a", target: "car_a", x: 10, y: 10, radiusM: 2, stage: 3, index: 0 }];
  const car = (_f: FireRecord, out: { angle: number; len: number; wid: number; cx: number; cy: number }) => Object.assign(out, { angle: Math.PI / 2, len: 4.4, wid: 1.9, cx: 10, cy: 10 });

  it("with the atlas: FI-R (flames, heat glow, heat line), no ring Graphics, the bright flame inside R", () => {
    const { scene, images, graphics } = fakeScene();
    const v = new FireView(scene, 4, false);
    expect(v.atlas).toBe(true);
    expect(graphics.length).toBe(0); // the ring and its glow are gone (B4)
    v.setFires(fires, car);
    for (let t = 0; t < 2; t += 1 / 30) v.update(1 / 30, t, 0, 0, 30, 20, 36, 0);
    const f = shown(images).map((i) => i.frameName);
    expect(f).toContain("fx_fire_heat_0");
    expect(f).toContain("fx_fire_heatline_0");
    expect(f.some((n) => n.startsWith("fx_fire_flame"))).toBe(true);
    expect(v.brightEdgeExcess()).toBeLessThanOrEqual(-0.05 + 1e-6);
    expect(v.particleCount()).toBeGreaterThan(10);
    // out of view: nothing drawn
    v.update(1 / 30, 3, 100, 100, 10, 10, 36, 0);
    expect(shown(images).length).toBe(0);
    v.destroy();
  });

  it("without the atlas: today's particle fire and the ring (moved from CityView)", () => {
    atlas.ready = false;
    const { scene, images, graphics } = fakeScene();
    const v = new FireView(scene, 4, false);
    expect(graphics.length).toBe(2);
    v.setFires(fires, car);
    for (let t = 0; t < 1; t += 1 / 30) v.update(1 / 30, t, 0, 0, 30, 20, 36, 0.5);
    expect(graphics[0]!.strokes.length).toBe(1);
    expect(images.some((i) => i.texture === FIRE)).toBe(false);
    expect(v.particleCount()).toBeGreaterThan(0);
    v.destroy();
  });
});

describe("Story 15.5: a Firefighter puts a car fire out", () => {
  const two: FireRecord[] = [0, 1].map((i) => ({ name: `f${i}`, target: `car${i}`, x: 6 + 12 * i, y: 8, radiusM: 2, stage: 3, index: i + 4 }));
  const car = (f: FireRecord, out: { angle: number; len: number; wid: number; cx: number; cy: number }) => Object.assign(out, { angle: 0, len: 4.5, wid: 2, cx: f.x, cy: f.y });
  const bright = (images: Fake[], x: number): Fake[] => images.filter((i) => i.visible && i.blend === 1 && i.alpha > 0.003 && Math.abs(i.x - x) < 5);
  const sum = (l: Fake[]): number => l.reduce((n, i) => n + i.alpha * i.dw, 0);
  for (const ready of [true, false]) {
    const look = ready ? "with the atlas" : "without it";
    const start = () => {
      atlas.ready = ready;
      const fs = fakeScene();
      const v = new FireView(fs.scene, 4, false);
      v.dieS = 0.5;
      v.setFires(two, car);
      let t = 0;
      const run = (s: number): void => {
        for (const end = t + s; t < end - 1e-9; t += 1 / 60) v.update(1 / 60, t, 0, 0, 30, 20, 36, 0);
      };
      run(1);
      return { ...fs, v, run };
    };
    it(`${look}: its flames and light die in 0.5 s from the event, before and after the World has it out; the other fire burns on in its own slot`, () => {
      const { v, run, images } = start();
      expect(bright(images, 6).length).toBeGreaterThan(5);
      v.doused(4, 0);
      run(0.25);
      expect(bright(images, 6).length).toBeGreaterThan(0);
      expect([v.levelAt(6, 8), v.levelAt(18, 8)].map((x) => Math.round(x * 10) / 10)).toEqual([0.5, 1]);
      const other = sum(bright(images, 18));
      v.putOut([two[1]!]); // the room's state is ahead of the event: it neither ends nor restarts the fade
      run(0.1);
      expect(v.levelAt(6, 8)).toBeCloseTo(0.216, 2); // 0.35 s of 0.5, eased
      const seen: number[] = [];
      v.forEachFading((x, _y, level) => seen.push(x, Math.round(level * 10)));
      expect(seen).toEqual([6, 2]);
      run(0.3);
      expect(bright(images, 6)).toHaveLength(0);
      expect(sum(bright(images, 18))).toBeGreaterThan(other * 0.6);
      v.forEachFading(() => expect.unreachable());
    });
    it(`${look}: the event missed: it fades from when the World has it out; its last smoke is gone after 2.5 s; a redraw while it dies doesn't light it again`, () => {
      const { v, run, images } = start();
      v.putOut([two[1]!]);
      run(0.1);
      expect(bright(images, 6).length).toBeGreaterThan(0);
      v.setFires(two, car);
      run(0.45);
      expect(bright(images, 6)).toHaveLength(0);
      run(2.2);
      expect(images.filter((i) => i.visible && i.alpha > 0.003 && Math.abs(i.x - 6) < 5 && i.depth > 2)).toHaveLength(0);
      v.setFires([two[1]!], car);
      run(0.1);
      expect(v.levelAt(18, 8)).toBe(1);
      expect(bright(images, 18).length).toBeGreaterThan(5);
    });
  }
});

describe("Story 15.5: a jet in the cold air", () => {
  const world = createWorld({ balance, seed: 1, systems: { waves: () => {} } });
  for (const ready of [true, false])
    it(`${ready ? "with the atlas" : "without it"}: fire up to its edge, then grey smoke that is gone 1.1 m in; without a Firefighter the same jet burns on`, () => {
      atlas.ready = ready;
      const reach = (cold: ColdAir | null) => {
        const { scene, images } = fakeScene();
        const v = new FlameView(scene, balance, false);
        v.cold = cold;
        for (let t = 0; t < 0.8; t += 1 / 60) {
          v.begin(1 / 60, t, world);
          v.flamer(balance, "flamethrower", 0, 0, 0.4, 1, 0);
          v.end();
        }
        const flames = images.filter((i) => i.visible && i.blend === 1 && i.depth === 10.25);
        const smoke = images.filter((i) => i.visible && i.blend === 0 && i.depth === 10.25);
        const out = { fire: Math.max(...flames.map((i) => i.x)), n: flames.length, smoke: smoke.map((i) => i.x), hit: cold?.jet[0] };
        v.begin(1 / 60, 1, world);
        for (let k = 0; k < 60; k++) {
          v.begin(1 / 60, 1 + k / 60, world);
          v.end();
        }
        expect(images.filter((i) => i.visible && i.depth === 10.25)).toHaveLength(0);
        v.destroy();
        return out;
      };
      const cold = new ColdAir();
      cold.add(4.2, 0, 1.3); // its far edge (5.5) is within the jet's range: nothing burns on behind it
      const cut = reach(cold);
      const open = reach(null);
      expect(open.fire).toBeGreaterThan(4);
      expect(open.smoke).toHaveLength(0);
      expect(cut.n).toBeGreaterThan(5);
      expect(open.fire).toBeGreaterThan(5.5);
      expect(cut.fire).toBeLessThanOrEqual(3.5);
      expect(cut.smoke.length).toBeGreaterThan(3);
      expect(Math.min(...cut.smoke)).toBeGreaterThanOrEqual(2.9);
      expect(Math.max(...cut.smoke)).toBeLessThan(4.3);
      expect(cut.hit).toBe(1);
      const round = new ColdAir(); // the flamer stands in it, the nozzle already outside
      round.add(-1.1, 0, 1.3);
      expect(reach(round).n).toBe(0);
    });
});

describe("Story 15.5: the light on the floor ends with the jet", () => {
  it.each([true, false])("atlas %s: as long as the free way, from the nozzle to the cold air", (ready) => {
    atlas.ready = ready;
    const world = createWorld({ balance, seed: 1, systems: { waves: () => {} } });
    const pool = (cold: ColdAir | null): number => {
      const { scene, images } = fakeScene();
      const v = new FlameView(scene, balance, false);
      v.cold = cold;
      v.begin(1 / 60, 0, world);
      v.flamer(balance, "flamethrower", 0, 0, 0.4, 1, 0);
      v.end();
      const glow = images.filter((i) => i.visible && i.blend === 1 && i.y === 0 && i.x > 0.55).sort((a, b) => b.x - a.x)[0]!;
      return (glow.x - 0.5) / (ready ? 0.5 : 0.55);
    };
    const cold = new ColdAir();
    cold.add(5.5, 0, 3);
    expect(pool(null)).toBeCloseTo(6, 5);
    expect(pool(cold)).toBeCloseTo(2, 5);
  });
});

describe("Story 9.17: FlameView (streams) both paths", () => {
  const world = createWorld({ balance, seed: 1, systems: { waves: () => {} } });
  it("with the atlas: FS-A flames, a pilot light and a floor pool per flamer, wisps after release", () => {
    const { scene, images } = fakeScene();
    const v = new FlameView(scene, balance, false);
    expect(v.atlas).toBe(true);
    let t = 0;
    for (; t < 1.2; t += 1 / 60) {
      v.begin(1 / 60, t, world);
      v.flamer(balance, "flamethrower", 0, 0, 0.4, 1, 0);
      v.flamer(balance, "gas_torch", 0, 5, 0.4, 1, 0);
      v.end();
    }
    const f = shown(images).map((i) => i.frameName);
    expect(f.filter((n) => n === "fx_fire_flash_0").length).toBe(2);
    expect(f.filter((n) => n === "fx_fire_pool_0").length).toBe(2);
    expect(f.some((n) => n.startsWith("fx_fire_flame"))).toBe(true);
    expect(f.some((n) => n.startsWith("fx_fire_torch_"))).toBe(true);
    for (; t < 1.6; t += 1 / 60) {
      v.begin(1 / 60, t, world);
      v.end();
    }
    expect(shown(images).some((i) => i.frameName.startsWith("fx_fire_soot"))).toBe(true);
    for (; t < 2.2; t += 1 / 60) {
      v.begin(1 / 60, t, world);
      v.end();
    }
    expect(shown(images).length).toBe(0);
    v.destroy();
  });

  it("without the atlas: today's streams", () => {
    atlas.ready = false;
    const { scene, images } = fakeScene();
    const v = new FlameView(scene, balance, false);
    for (let t = 0; t < 0.5; t += 1 / 60) {
      v.begin(1 / 60, t, world);
      v.flamer(balance, "flamethrower", 0, 0, 0.4, 1, 0);
      v.end();
    }
    expect(images.some((i) => i.texture === FIRE)).toBe(false);
    expect(v.particleCount()).toBeGreaterThan(0);
    v.destroy();
  });
});
