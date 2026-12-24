import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Story 9.20 (FX 8 "test both paths"): every view of the `ambient` family with the atlas (the new look) and without it
 * (today's effect for the whole run), on a fake scene. The decision is read ONCE, at creation (`fxAtlasReady`).
 */
const atlas = { ready: true, calls: 0 };
const quality = { low: false };
const sfx: { name: string; pan: number | undefined }[] = [];

vi.mock("phaser", () => ({ BlendModes: { NORMAL: 0, ADD: 1 } }));
vi.mock("./fx/fxAtlases", async (orig) => {
  const real = await orig<typeof import("./fx/fxAtlases")>();
  return { ...real, fxAtlasReady: () => (atlas.calls++, atlas.ready) };
});
vi.mock("./fx/fxQuality", async (orig) => {
  const real = await orig<typeof import("./fx/fxQuality")>();
  return { ...real, fxLow: () => quality.low, halfCap: (c: number) => (quality.low ? c >> 1 : c) };
});
vi.mock("../audio/placeholderSfx", () => ({
  playSfx: (name: string, pan?: number) => sfx.push({ name, pan }),
  carAlarmLoopPlaying: () => false,
  startCarAlarmLoop: () => {},
  stopCarAlarmLoop: () => {},
  setCarAlarmAt: () => {},
}));

import { createWorld, loadBalance, type World } from "@topdown/shared";
import { DustView } from "./city/DustView";
import { ASH_DEPTH, RainView, RAIN_DEPTH, WET_DEPTH, WET_GRID, wetPatchAt } from "./city/RainView";
import { PlaceFxView } from "./PlaceFxView";
import { EventPickupsView } from "./EventPickupsView";
import { createEventMarkerLook } from "./eventMarkers";
import { EventView } from "./EventView";
import { fxFrame } from "./fx/fxAtlases";

/** A Phaser-ish game object recording what the view did to it (every unknown setter returns itself). */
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
  ox: number;
  oy: number;
  tint: number;
  crop: number[] | null;
  frame: { width: number; height: number };
}
function fakeObject(texture = "", frameName = ""): Fake {
  const o: Fake = { texture, frameName, visible: true, depth: 0, blend: 0, alpha: 1, x: 0, y: 0, dw: 0, dh: 0, ox: 0.5, oy: 0.5, tint: -1, crop: null, frame: { width: 142, height: 20 } };
  const known: Record<string, (...a: never[]) => unknown> = {
    setVisible: (v: boolean) => ((o.visible = v), p),
    setDepth: (d: number) => ((o.depth = d), p),
    setBlendMode: (b: number) => ((o.blend = b), p),
    setAlpha: (a: number) => ((o.alpha = a), p),
    setPosition: (x: number, y: number) => ((o.x = x), (o.y = y), p),
    setDisplaySize: (w: number, h: number) => ((o.dw = w), (o.dh = h), p),
    setOrigin: (x: number, y?: number) => ((o.ox = x), (o.oy = y ?? x), p),
    setTint: (t: number) => ((o.tint = t), p),
    setFrame: (f: string) => ((o.frameName = f), p),
    setCrop: (...c: number[]) => ((o.crop = c), p),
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
  const add = {
    image: (_x: number, _y: number, tex: string, frame?: string) => {
      const f = fakeObject(tex, frame ?? "");
      images.push(f);
      return f;
    },
    graphics: () => fakeObject("graphics"),
    text: () => fakeObject("text"),
  };
  return { images, scene: { add, textures: { exists: () => true } } as never };
}
const world = (): World => createWorld({ balance: loadBalance(), seed: 1, systems: { waves: () => {} } });
const ambient = (imgs: Fake[]) => imgs.filter((i) => i.texture === "fx_ambient");

beforeEach(() => {
  atlas.ready = true;
  atlas.calls = 0;
  quality.low = false;
  sfx.length = 0;
});
afterEach(() => vi.restoreAllMocks());

describe("Story 9.20: DustView (RD-G) both paths", () => {
  function ruins(v: DustView, w: World, frames: number, onFrame?: (i: number) => void) {
    w.decay.stage = 4;
    w.obstacles.walls.push({ minX: 4, minY: 4, maxX: 6, maxY: 6, name: "rubble_test" } as never);
    w.obstacles.version++;
    for (let i = 0; i < frames; i++) {
      v.update(w, 0, 0, 0, 20, 12, 1 / 60);
      onFrame?.(i);
    }
  }

  it("with the atlas: falls of ambient chips + shadows + puffs; debris_fall on the landing, not the spawn", () => {
    const { scene, images } = fakeScene();
    const v = new DustView(scene, 40, 60, false);
    expect(v.photo).toBe(true);
    expect(atlas.calls).toBe(1);
    expect(ambient(images).length).toBe(40 + 60 + 60); // puffs, chips, chip shadows
    expect(images.some((i) => i.texture !== "fx_ambient")).toBe(false);
    const w = world();
    let spawnFrame = -1;
    let soundFrame = -1;
    ruins(v, w, 200, (i) => {
      if (spawnFrame < 0 && v.puffs > 0) spawnFrame = i;
      if (soundFrame < 0 && sfx.some((s) => s.name === "debris_fall")) soundFrame = i;
    });
    expect(v.puffs).toBeGreaterThan(0);
    expect(soundFrame).toBeGreaterThan(spawnFrame + 10); // ≈ 0.3–0.45 s after the spawn (the first big landing)
    expect(v.fallsCore?.sounds).toBeGreaterThan(0);
    // something really drew: visible chips or puffs at some point, tinted the material's grey
    const chips = images.filter((i) => i.frameName.startsWith("fx_ambient_fall_chip"));
    expect(chips.every((c) => c.tint !== -1)).toBe(true);
    expect(images.some((i) => i.frameName === "fx_ambient_chip_shadow" && i.depth < 4.34)).toBe(true);
    v.destroy();
  });

  it("with ?fx=low: halved pools and no chip shadows", () => {
    quality.low = true;
    const { scene, images } = fakeScene();
    const v = new DustView(scene, 40, 60, true);
    expect(ambient(images).length).toBe(20 + 30);
    expect(images.some((i) => i.frameName === "fx_ambient_chip_shadow")).toBe(false);
    v.destroy();
  });

  it("without the atlas: today's puffs (atlas_fx), the sound on the spawn", () => {
    atlas.ready = false;
    const { scene, images } = fakeScene();
    const v = new DustView(scene, 40, 60, false);
    expect(v.photo).toBe(false);
    expect(ambient(images).length).toBe(0);
    expect(images.length).toBe(100);
    let spawnFrame = -1;
    let soundFrame = -1;
    ruins(v, world(), 120, (i) => {
      if (spawnFrame < 0 && v.puffs > 0) spawnFrame = i;
      if (soundFrame < 0 && sfx.length > 0) soundFrame = i;
    });
    expect(v.puffs).toBeGreaterThan(0);
    expect(soundFrame).toBe(spawnFrame);
    expect(v.live).toBeGreaterThan(0);
  });
});

describe("Story 9.20: RainView (RN-G, RD-A ash) both paths", () => {
  it("with the atlas: short drops + hit frames at street level, the wet patches under them, no rings", () => {
    const { scene, images } = fakeScene();
    const v = new RainView(scene, false);
    expect(v.photo).toBe(true);
    const w = world();
    for (let i = 0; i < 30; i++) v.update(w, false, 1, 40, i / 30, 0, 0, 16, 9);
    expect(v.dropsShown).toBe(58);
    expect(v.wetShown).toBeGreaterThan(0);
    const drops = images.filter((i) => i.frameName === "fx_ambient_rain_drop");
    expect(drops.length).toBe(128);
    expect(drops.every((d) => d.depth === RAIN_DEPTH)).toBe(true);
    expect(images.filter((i) => i.frameName.startsWith("fx_ambient_wet_patch")).every((d) => d.depth === WET_DEPTH)).toBe(true);
    expect(images.some((i) => i.texture !== "fx_ambient")).toBe(false); // no FX_SPLASH ellipse
    const shown = drops.find((d) => d.visible);
    expect(shown?.alpha).toBeCloseTo(0.3);
    expect(v.hitsShown).toBeGreaterThan(0);
    // CO3 ash: the drops go, tumbling flakes with shadows come
    for (let i = 0; i < 5; i++) v.update(w, true, 0, 40, 1 + i / 30, 0, 0, 16, 9);
    expect(v.dropsShown).toBe(0);
    expect(images.filter((i) => i.frameName.startsWith("fx_ambient_ash_") && i.frameName !== "fx_ambient_ash_shadow" && i.visible).length).toBe(29);
    expect(images.filter((i) => i.frameName === "fx_ambient_ash_shadow" && i.visible).length).toBe(29);
    expect(images.filter((i) => i.frameName.startsWith("fx_ambient_ash_")).every((i) => i.depth >= ASH_DEPTH - 0.001)).toBe(true); // B8
    expect(v.wetShown).toBe(0);
  });

  it.each([
    ["phone 24 × 11.1", 24, 11.1],
    ["16:9 24 × 13.5", 24, 13.5],
    ["the evac's zoomed-out camera (0.6×) 40 × 22.5", 40, 22.5],
  ])("review M1: panning (%s) never drops a wet patch that is on screen", (_name, vw, vh) => {
    const { scene, images } = fakeScene();
    const v = new RainView(scene, false);
    const w = world();
    const wet = images.filter((i) => i.frameName.startsWith("fx_ambient_wet_patch"));
    expect(wet.length).toBe(WET_GRID.pool);
    const p = { x: 0, y: 0, w: 0, h: 0, v: 0 };
    let checked = 0;
    let most = 0;
    // a stateful sweep: 40 × 30 m in 0.37 / 0.29 m steps (the review's probe), the view moving every frame
    for (let vx = -4; vx < 40; vx += 0.37)
      for (let vy = -4; vy < 30; vy += 0.29) {
        v.update(w, false, 1, 40, 0, vx, vy, vw, vh);
        let onScreen = 0;
        for (let c = -2; c < 12; c++)
          for (let r = -2; r < 12; r++) {
            wetPatchAt(c, r, p);
            if (p.x + p.w / 2 < vx || p.x - p.w / 2 > vx + vw || p.y + p.h / 2 < vy || p.y - p.h / 2 > vy + vh) continue;
            onScreen++;
            checked++;
            const drawn = wet.some((i) => i.visible && Math.abs(i.x - p.x) < 1e-6 && Math.abs(i.y - p.y) < 1e-6);
            if (!drawn) throw new Error(`patch (${c}, ${r}) on screen at view (${vx.toFixed(2)}, ${vy.toFixed(2)}) not drawn`);
          }
        most = Math.max(most, v.wetShown);
        expect(v.wetShown).toBeGreaterThanOrEqual(onScreen);
      }
    expect(checked).toBeGreaterThan(1000); // the sweep really saw patches
    expect(most).toBeLessThanOrEqual(WET_GRID.pool);
  });

  it("?fx=low halves the drops and the hits; no ash shadows", () => {
    quality.low = true;
    const { scene, images } = fakeScene();
    const v = new RainView(scene, true);
    const w = world();
    let maxHits = 0;
    for (let i = 0; i < 60; i++) {
      v.update(w, false, 1, 40, i / 30, 0, 0, 16, 9);
      maxHits = Math.max(maxHits, v.hitsShown);
    }
    expect(v.dropsShown).toBe(29);
    expect(maxHits).toBeLessThanOrEqual(8);
    expect(maxHits).toBeGreaterThan(0);
    expect(images.some((i) => i.frameName === "fx_ambient_ash_shadow")).toBe(false);
  });

  it("without the atlas: today's drops and splash rings, at the new street-level depth", () => {
    atlas.ready = false;
    const { scene, images } = fakeScene();
    const v = new RainView(scene, false);
    v.update(world(), false, 1, 40, 0.5, 0, 0, 16, 9);
    expect(ambient(images).length).toBe(0);
    expect(images.length).toBe(128 + 16);
    expect(images.every((i) => i.depth === RAIN_DEPTH)).toBe(true);
    expect(v.dropsShown).toBe(58);
    expect(v.hitsShown).toBe(16);
  });
});

describe("Story 9.20: PlaceFxView (PD-G) both paths", () => {
  const place = (v: PlaceFxView, w: World) => v.placed(w, 1, "wood_barricade", "p1", 10, 10, 0, 0, 0, true);

  it("with the atlas: 11 sprites per placement (8 edge puffs, the contact shadow, 2 chips), all gone after 0.5 s", () => {
    const { scene } = fakeScene();
    const v = new PlaceFxView(scene, 64, 16, () => 0);
    expect(v.photo).toBe(true);
    const w = world();
    expect(place(v, w)).toBe(true);
    v.update(w, 1 / 60, 0);
    expect(v.photoSpritesShown()).toBe(11);
    for (let i = 0; i < 40; i++) v.update(w, 1 / 60, 0);
    expect(v.photoSpritesShown()).toBe(0);
  });

  it("?fx=low: 5 sprites per placement (4 puffs, the shadow, no chips), the cap halved", () => {
    quality.low = true;
    const { scene } = fakeScene();
    const v = new PlaceFxView(scene, 64, 16, () => 0);
    const w = world();
    place(v, w);
    v.update(w, 1 / 60, 0);
    expect(v.photoSpritesShown()).toBe(5);
  });

  it("without the atlas: today's Graphics dust, no sprites", () => {
    atlas.ready = false;
    const { scene, images } = fakeScene();
    const v = new PlaceFxView(scene, 64, 16, () => 0);
    expect(v.photo).toBe(false);
    place(v, world());
    v.update(world(), 1 / 60, 0);
    expect(images.length).toBe(0);
    expect(v.photoSpritesShown()).toBe(0);
  });
});

describe("Story 14.6: PlaceFxView, the owner dots", () => {
  it("a barricade's dot lies by its min corner; a turret's on the corner its barrel and part leave free", async () => {
    const { addBuildingAt } = await import("@topdown/shared");
    const { scene } = fakeScene();
    const v = new PlaceFxView(scene, 64, 16, () => 0);
    const w = world();
    w.run.phase = "build";
    const dots: number[][] = [];
    const g = (v as unknown as { dotG: { fillCircle(x: number, y: number, r: number): unknown } }).dotG;
    g.fillCircle = (x, y) => (dots.push([x, y]), g);
    const put = (id: number, type: string, gx: number, aim: [number, number]): void => {
      const b = addBuildingAt(w, { id, type, ownerId: "p1", gx, gy: 20, rot: 0, hp: 100 });
      if (b) [b.aimX, b.aimY] = aim;
    };
    put(1, "wood_barricade", 20, [1, 0]);
    put(2, "auto_turret", 30, [1, 0]);
    put(3, "smart_turret", 40, [-1, 0]);
    v.update(w, 1 / 60, 0);
    expect(dots.filter((_, i) => i % 2 === 1).map((d) => d.map((n) => Math.round(n * 100) / 100))).toEqual([[10.2, 10.2], [15.2, 10.8], [20.8, 10.2]]);
  });
});

describe("Story 9.20: EventPickupsView (EV-A) both paths", () => {
  function gasLeak(w: World) {
    const a = w.special.active as { kind: number; phase: number; x: number; y: number };
    a.kind = 2; // overwritten below with the real index
    return a;
  }
  it("with the atlas: vapour and smoke from the ambient puffs, the flare a stick + 2 ADD glows; ?fx=low halves the caps", async () => {
    const { EVENT_KINDS, EVENT_PHASE } = await import("@topdown/shared");
    const { scene, images } = fakeScene();
    const w = world();
    const v = new EventPickupsView(scene, w);
    expect(v.photo).toBe(true);
    const fx = w.balance.events.fx;
    expect(images.filter((i) => i.frameName.startsWith("fx_ambient_vapour")).length).toBe(fx.maxGasParticles);
    expect(images.filter((i) => i.frameName.startsWith("fx_ambient_smoke")).length).toBe(fx.maxFlareParticles);
    const glows = images.filter((i) => i.frameName === "fx_ambient_flare_light");
    expect(glows.length).toBe(2);
    expect(glows.every((g) => g.blend === 1)).toBe(true);
    const a = gasLeak(w);
    a.kind = EVENT_KINDS.indexOf("supply_drop");
    a.phase = EVENT_PHASE.FLARE;
    a.x = 10;
    a.y = 10;
    const look = createEventMarkerLook();
    for (let i = 0; i < 60; i++) v.update(1 / 60, look, i / 60);
    expect(v.liveParticles().smoke).toBeGreaterThan(10);
    expect(images.find((i) => i.frameName === "fx_ambient_flare_stick")?.visible).toBe(true);
    // the smoke rises off the flare (above its start) while it drifts right
    const puffs = images.filter((i) => i.frameName.startsWith("fx_ambient_smoke") && i.visible);
    expect(puffs.some((p) => p.y < 10.4 - 0.2 && p.x > 10.55)).toBe(true);
    quality.low = true;
    const low = fakeScene();
    new EventPickupsView(low.scene, world());
    expect(low.images.filter((i) => i.frameName.startsWith("fx_ambient_vapour")).length).toBe(fx.maxGasParticles >> 1);
    expect(low.images.filter((i) => i.frameName.startsWith("fx_ambient_smoke")).length).toBe(fx.maxFlareParticles >> 1);
  });

  it("without the atlas: today's event_atlas puffs and flare", () => {
    atlas.ready = false;
    const { scene, images } = fakeScene();
    const v = new EventPickupsView(scene, world());
    expect(v.photo).toBe(false);
    expect(ambient(images).length).toBe(0);
  });
});

describe("Story 9.20: EventView stampede (EV-R) both paths", () => {
  const laneWorld = (): World => {
    const base = world();
    return createWorld({ balance: loadBalance(), seed: 1, systems: { waves: () => {} }, map: { ...base.map, stampedeLanes: [{ name: "lane_e", minX: 0, maxX: 40, minY: 10, maxY: 18, dir: "e", minStage: 1, maxStage: 5 }] } as never });
  };
  async function stampede(w: World, phaseTick: number) {
    const { EVENT_KINDS, EVENT_PHASE } = await import("@topdown/shared");
    const a = w.special.active as { kind: number; phase: number; lane: number; phaseTick: number; startTick: number; x: number; y: number };
    Object.assign(a, { kind: EVENT_KINDS.indexOf("stampede"), phase: EVENT_PHASE.WARNING, lane: 0, phaseTick, startTick: phaseTick, x: 1, y: 14 });
    return { a, RUNNING: EVENT_PHASE.RUNNING };
  }
  const insets = { top: 0, right: 0, bottom: 0, left: 0 };

  it("with the atlas: the arrow (5 ADD sprites above the darkness) replaces the chevrons, over the dust; lit grit; release then gone", async () => {
    const { scene, images } = fakeScene();
    const w = laneWorld();
    const v = new EventView(scene, w);
    expect(v.photo).toBe(true);
    expect(images.filter((i) => i.frameName === "event_chevron_a").length).toBe(0);
    const parts = images.filter((i) => i.frameName.startsWith("fx_ambient_arrow"));
    expect(parts.length).toBe(5);
    expect(parts.every((p) => p.blend === 1 && p.depth === 11.76)).toBe(true);
    const dust = images.filter((i) => i.frameName.startsWith("fx_ambient_dust"));
    expect(images.indexOf(parts[0] as Fake)).toBeGreaterThan(images.indexOf(dust[dust.length - 1] as Fake)); // made after: drawn over the dust
    const { a, RUNNING } = await stampede(w, 0);
    for (let i = 0; i <= 30; i++) v.update(1 / 20, i, 0, 0, 30, 20, 1000, 700, 1, insets); // 1.5 s at 20 ticks/s
    const look = v.arrowShown();
    expect(look.visible).toBe(true);
    expect(look.clock).toBeCloseTo(0.5);
    expect(parts.filter((p) => p.visible).length).toBe(5);
    const lit = parts[2] as Fake;
    expect(lit.crop?.[2]).toBe(Math.round(142 * 0.5)); // the lit stem cropped to the clock
    expect(images.filter((i) => i.frameName === "fx_ambient_grit_kick" && i.visible).length).toBeGreaterThan(0);
    expect(dust.filter((d) => d.visible).length).toBeGreaterThan(0);
    Object.assign(a, { phase: RUNNING, phaseTick: 60 });
    v.update(1 / 20, 61, 0, 0, 30, 20, 1000, 700, 1, insets);
    expect(v.arrowShown().visible).toBe(true); // the release
    v.update(1 / 20, 67, 0, 0, 30, 20, 1000, 700, 1, insets);
    expect(v.arrowShown().visible).toBe(false);
    expect(parts.every((p) => !p.visible)).toBe(true);
  });

  it("review N1: the stem picture is untrimmed (its left-end origin and the clock crop rely on it)", () => {
    const f = fxFrame("ambient", "fx_ambient_arrow_stem");
    expect(f).not.toBeNull();
    expect(f && [f.ox, f.oy, f.w - f.sw, f.h - f.sh]).toEqual([0, 0, 0, 0]);
  });

  it("?fx=low halves the dust and the grit; the arrow stays whole (a marker)", async () => {
    quality.low = true;
    const { scene, images } = fakeScene();
    const w = laneWorld();
    new EventView(scene, w);
    expect(images.filter((i) => i.frameName.startsWith("fx_ambient_dust")).length).toBe(w.balance.events.fx.maxDustParticles >> 1);
    expect(images.filter((i) => i.frameName === "fx_ambient_grit_kick").length).toBe(12);
    expect(images.filter((i) => i.frameName.startsWith("fx_ambient_arrow")).length).toBe(5);
  });

  it("without the atlas: today's chevron rows and dust", async () => {
    atlas.ready = false;
    const { scene, images } = fakeScene();
    const w = laneWorld();
    const v = new EventView(scene, w);
    expect(v.photo).toBe(false);
    expect(ambient(images).length).toBe(0);
    const chevrons = images.filter((i) => i.frameName === "event_chevron_a");
    expect(chevrons.length).toBe(w.balance.events.fx.maxChevrons);
    await stampede(w, 0);
    for (let i = 0; i <= 10; i++) v.update(1 / 20, i, 0, 0, 30, 20, 1000, 700, 1, insets);
    expect(chevrons.some((c) => c.visible)).toBe(true);
  });
});
