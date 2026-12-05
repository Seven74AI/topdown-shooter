/**
 * Story 9.2 (DT-A, PL-A, Q1, Q2): Downtown in the approved look, baked on a real Canvas 2D in node (`@napi-rs/canvas`),
 * from a World brought to each stage by the shared `applyDecayStage` (the page's `world.ts` way).
 */
import { createCanvas } from "@napi-rs/canvas";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DOWNTOWN_MAP, applyDecayStage, createWorld, loadBalance, type World } from "@topdown/shared";
import { burntCarsOf } from "./cityLook";
import { MATERIAL_KEYS, makeMaterialTile, setMaterialCanvas, type Tile } from "./cityMaterials";
import { downtownBase, downtownBaseKey, downtownOverlay, resetTakeCache, takeApplies } from "./downtownTake";
import { drawLightmap, drawOverlay, hasBurned, mapBounds, type CityScene } from "./drawCity";
import { compositeSteps, overlayPainterOf, paintOverLayer } from "./bakeTiles";
import { DOWNTOWN_DRESSING, MAP_PX_PER_M } from "./dressing";
import type { AtlasCanvas } from "./spriteAtlas";

const make = (w: number, h: number): HTMLCanvasElement => createCanvas(Math.max(1, w), Math.max(1, h)) as unknown as HTMLCanvasElement;
const balance = loadBalance();
let tiles: Map<string, Tile>;
const materials = { tile: (k: string): Tile | null => tiles.get(k) ?? null };
const atlas: AtlasCanvas = { canvas: make(1, 1), frames: new Map() };

beforeAll(() => {
  setMaterialCanvas(make);
  // small tiles are enough for the checks (the game's come from the atlas): the real code at a lower density is slow
  tiles = new Map(MATERIAL_KEYS.map((k) => [k, makeMaterialTile(k)]));
});
afterAll(() => setMaterialCanvas((w, h) => make(w, h)));

/** The World at `stage` (fires lit at 3; the ones that burned are out from 4 like a real run). */
function worldAt(stage: number, seed = 11): World {
  const world = createWorld({ balance, seed, map: DOWNTOWN_MAP, loot: { off: true } });
  const v = world.decay.variants;
  applyDecayStage(world, 3, v, 0);
  // from stage 4 the bits of the fires that burned are set (fire.ts: their end wave came), as in a real run
  let out = 0;
  if (stage >= 4) world.decay.fireSlots.forEach((f, i) => (out |= world.decay.fires.includes(f) ? 1 << i : 0));
  applyDecayStage(world, Math.max(1, stage === 3 ? 2 : 1), v, 0);
  applyDecayStage(world, stage, v, out);
  return world;
}
function sceneOf(world: World, withMaterials = true): CityScene {
  const o = world.obstacles;
  return { map: DOWNTOWN_MAP, dressing: DOWNTOWN_DRESSING, stage: o.stage, cover: o.cover, walls: o.walls, fires: world.decay.fires, atlas, carSoot: true, burnt: burntCarsOf(world.decay), materials: withMaterials ? materials : null };
}
/** A whole-map bake at 8 px/m (base + overlay), as `bakeTiles` lays the painters. */
function bake(cs: CityScene): Uint8ClampedArray {
  const ppm = 8;
  const c = make(DOWNTOWN_MAP.widthM * ppm, DOWNTOWN_MAP.heightM * ppm);
  const g = c.getContext("2d") as CanvasRenderingContext2D;
  const s = ppm / MAP_PX_PER_M;
  g.setTransform(s, 0, 0, s, 0, 0);
  downtownBase(g, s, cs, mapBounds(cs.map));
  downtownOverlay(g, s, cs, mapBounds(cs.map));
  return g.getImageData(0, 0, c.width, c.height).data;
}
const differs = (a: Uint8ClampedArray, b: Uint8ClampedArray): number => {
  let n = 0;
  for (let i = 0; i < a.length; i += 4) if (Math.abs((a[i] as number) - (b[i] as number)) > 8) n++;
  return n / (a.length / 4);
};

describe("Story 9.2: Downtown in five decay states (DT-A)", () => {
  it("the take draws Downtown only when its material tiles are in (B1: else today's look)", () => {
    const w = worldAt(1);
    expect(takeApplies(sceneOf(w))).toBe(true);
    expect(takeApplies(sceneOf(w, false))).toBe(false);
    expect(takeApplies({ ...sceneOf(w), map: { ...DOWNTOWN_MAP, name: "elsewhere" } })).toBe(false);
  });

  it("bakes every stage, the same picture twice (deterministic), and each stage looks different from the last", () => {
    let prev: Uint8ClampedArray | null = null;
    for (let st = 1; st <= 5; st++) {
      const cs = sceneOf(worldAt(st));
      const a = bake(cs);
      expect(differs(a, bake(cs)), `stage ${st} twice`).toBe(0);
      let lit = 0;
      for (let i = 3; i < a.length; i += 4) if ((a[i] as number) > 0) lit++;
      expect(lit / (a.length / 4), `stage ${st} covered`).toBeGreaterThan(0.99);
      if (prev) expect(differs(a, prev), `stage ${st} vs ${st - 1}`).toBeGreaterThan(0.005);
      prev = a;
    }
  });

  it("review M2: after a lost context the recut tiles make fresh patterns (no pattern kept from the lost tiles)", () => {
    const cs = sceneOf(worldAt(1));
    const c = make(DOWNTOWN_MAP.widthM * 4, DOWNTOWN_MAP.heightM * 4);
    const g = c.getContext("2d") as CanvasRenderingContext2D;
    const s = 4 / MAP_PX_PER_M;
    const bakeOnce = (): number => {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, c.width, c.height);
      g.setTransform(s, 0, 0, s, 0, 0);
      downtownBase(g, s, cs, mapBounds(cs.map));
      // the open asphalt mid-crossing (24, 16 m)
      return g.getImageData(24 * 4, 16 * 4 + 2, 1, 1).data[0] as number;
    };
    const before = bakeOnce();
    // the tiles come back from the image changed (a recut after the browser emptied them): here, all red
    const asphalt = tiles.get("asphalt")?.canvas;
    const old = asphalt?.getContext("2d")?.getImageData(0, 0, asphalt.width, asphalt.height);
    if (!asphalt || !old) throw new Error("no asphalt tile");
    const ag = asphalt.getContext("2d") as CanvasRenderingContext2D;
    ag.fillStyle = "#ff0000";
    ag.fillRect(0, 0, asphalt.width, asphalt.height);
    try {
      expect(bakeOnce()).toBeGreaterThan(before + 60); // the same context, new patterns: the red shows
    } finally {
      ag.putImageData(old, 0, 0);
      resetTakeCache();
    }
  });

  it("re-review R1-M1: the change-frame picture (the old base + the new stage's overlay) draws every new collider", () => {
    // what CityView composites and uploads in the frame the stage changes, before the new ground has baked
    const ppm = 8;
    const s = ppm / MAP_PX_PER_M;
    const W = DOWNTOWN_MAP.widthM * ppm;
    const H = DOWNTOWN_MAP.heightM * ppm;
    const blank = make(W, H); // no light: the lightmap multiplied as white, no glow
    const lg = blank.getContext("2d") as CanvasRenderingContext2D;
    lg.fillStyle = "#fff";
    lg.fillRect(0, 0, W, H);
    const black = make(W, H);
    for (const [from, to] of [
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
    ] as const) {
      const oldCs = sceneOf(worldAt(from));
      const newCs = sceneOf(worldAt(to));
      const base = make(W, H);
      const bg = base.getContext("2d") as CanvasRenderingContext2D;
      bg.setTransform(s, 0, 0, s, 0, 0);
      downtownBase(bg, s, oldCs, mapBounds(oldCs.map)); // the old stage's ground, still shown
      const shot = (cs: CityScene): Uint8ClampedArray => {
        const tile = { canvas: make(W, H), base, x: 0, y: 0 };
        const it = compositeSteps(tile, cs, ppm, blank, black, overlayPainterOf(cs), 0);
        while (!it.next().done);
        return (tile.canvas.getContext("2d") as CanvasRenderingContext2D).getImageData(0, 0, W, H).data;
      };
      const before = shot(oldCs);
      const after = shot(newCs);
      const had = new Set([...oldCs.walls, ...oldCs.cover].map((b) => `${b.name}@${b.minX},${b.minY}`));
      const fresh = [...newCs.walls, ...newCs.cover].filter((b) => !had.has(`${b.name}@${b.minX},${b.minY}`));
      for (const b of fresh) {
        // the box's pixels changed: something new is drawn where the new collider is
        let changed = 0;
        let n = 0;
        for (let y = Math.floor(b.minY * ppm); y < Math.ceil(b.maxY * ppm); y++)
          for (let x = Math.floor(b.minX * ppm); x < Math.ceil(b.maxX * ppm); x++) {
            const i = (y * W + x) * 4;
            n++;
            if (Math.abs((after[i] as number) - (before[i] as number)) + Math.abs((after[i + 1] as number) - (before[i + 1] as number)) > 12) changed++;
          }
        expect(changed / Math.max(1, n), `${from}→${to}: ${b.name} drawn in the change frame`).toBeGreaterThan(0.25);
      }
      if (to === 2 || to === 4) expect(fresh.length, `${from}→${to}: new colliders exist`).toBeGreaterThan(0);
    }
  });

  it("re-review R2-L1: the overlay laid from its layer matches the overlay drawn on the tile (stages 2-5)", () => {
    const ppm = 8;
    const s = ppm / MAP_PX_PER_M;
    const W = DOWNTOWN_MAP.widthM * ppm;
    const H = DOWNTOWN_MAP.heightM * ppm;
    const light = make(W, H);
    const lg = light.getContext("2d") as CanvasRenderingContext2D;
    lg.fillStyle = "#c8c0b0"; // a lightmap that darkens, so a missing map transform after the layer would show
    lg.fillRect(0, 0, W, H);
    const glow = make(W, H);
    const gg = glow.getContext("2d") as CanvasRenderingContext2D;
    gg.fillStyle = "rgba(60,40,10,1)";
    gg.fillRect(W / 4, H / 4, W / 2, H / 2);
    for (const st of [2, 3, 4, 5]) {
      const cs = sceneOf(worldAt(st));
      const base = make(W, H);
      const bg = base.getContext("2d") as CanvasRenderingContext2D;
      bg.setTransform(s, 0, 0, s, 0, 0);
      downtownBase(bg, s, cs, mapBounds(cs.map));
      const shot = (layer: boolean): Uint8ClampedArray => {
        const tile = { canvas: make(W, H), base, over: layer ? make(W, H) : null, x: 0, y: 0 };
        if (layer) paintOverLayer(tile, cs, ppm, overlayPainterOf(cs));
        const it = compositeSteps(tile, cs, ppm, light, glow, overlayPainterOf(cs), 1, layer);
        while (!it.next().done);
        return (tile.canvas.getContext("2d") as CanvasRenderingContext2D).getImageData(0, 0, W, H).data;
      };
      const a = shot(false);
      const b = shot(true);
      let sum = 0;
      let big = 0;
      for (let i = 0; i < a.length; i++) {
        const d = Math.abs((a[i] as number) - (b[i] as number));
        sum += d;
        if (d > 3) big++;
      }
      // the same picture: only 8-bit rounding of the semi-transparent marks differs
      expect(sum / a.length, `stage ${st}: mean difference`).toBeLessThan(0.1);
      expect(big / a.length, `stage ${st}: pixels off by more than 3`).toBeLessThan(0.001);
    }
  });

  it("the base key changes with the stage and the burnt cars (the bake's cache)", () => {
    const k3 = downtownBaseKey(sceneOf(worldAt(3)));
    const k4 = downtownBaseKey(sceneOf(worldAt(4)));
    expect(k3).not.toBe(k4);
    expect(downtownBaseKey({ ...sceneOf(worldAt(4)), burnt: [] })).not.toBe(k4);
    expect(downtownBaseKey({ ...sceneOf(worldAt(4)), powerOut: true })).not.toBe(k4); // review L5
  });
});

describe("Story 9.2 game-side fixes", () => {
  it("Q1: the cars that burned at stage 3 are still burnt at stages 4 and 5 (fires out)", () => {
    const w3 = worldAt(3);
    const burning = w3.decay.fires.map((f) => f.target);
    expect(burning.length).toBeGreaterThan(0);
    for (const st of [4, 5]) {
      const w = worldAt(st);
      expect(w.decay.fires.length, `stage ${st}: fires out`).toBe(0);
      const cs = sceneOf(w);
      expect(burntCarsOf(w.decay).map((f) => f.target).sort()).toEqual([...burning].sort());
      for (const n of burning) expect(hasBurned(cs, n)).toBe(true);
    }
    expect(burntCarsOf(worldAt(2).decay)).toEqual([]);
  });

  it("review L4: a burnt-out car keeps the soot shape it had while burning (round scorch without the FI-R look)", () => {
    const w = worldAt(4);
    const f = burntCarsOf(w.decay)[0];
    expect(f).toBeDefined();
    if (!f) return;
    const dark = (sc: CityScene): number => {
      const c = make(DOWNTOWN_MAP.widthM * 8, DOWNTOWN_MAP.heightM * 8);
      const g = c.getContext("2d") as CanvasRenderingContext2D;
      g.fillStyle = "#808080";
      g.fillRect(0, 0, c.width, c.height);
      g.setTransform(8 / MAP_PX_PER_M, 0, 0, 8 / MAP_PX_PER_M, 0, 0);
      drawOverlay(g, 8 / MAP_PX_PER_M, sc, mapBounds(sc.map));
      // 1.6 m from the car's centre across its long side: inside the 2 m scorch, outside the car-shaped soot
      const car = sc.cover.find((x) => x.name === f.target);
      const along = car ? car.maxX - car.minX >= car.maxY - car.minY : true;
      const x = Math.round((f.x + (along ? 0 : 1.6)) * 8);
      const y = Math.round((f.y + (along ? 1.6 : 0)) * 8);
      return g.getImageData(x, y, 1, 1).data[0] as number;
    };
    const plain = { ...sceneOf(w), carSoot: false };
    expect(dark(plain)).toBeLessThan(dark({ ...plain, burnt: [] }) - 5); // the round scorch
    expect(dark({ ...plain, carSoot: true })).toBeGreaterThan(dark(plain)); // the FI-R look: car-shaped, not round
  });

  it("Q2: the running car's headlights are off once it burned", () => {
    // find a seed where the running car burns
    let w: World | null = null;
    for (let seed = 1; seed < 60 && !w; seed++) {
      const c = worldAt(4, seed);
      if (burntCarsOf(c.decay).some((f) => f.target === DOWNTOWN_DRESSING.runningCar)) w = c;
    }
    expect(w).not.toBeNull();
    const cs = sceneOf(w as World);
    const car = cs.cover.find((c) => c.name === DOWNTOWN_DRESSING.runningCar);
    expect(car).toBeDefined();
    const lum = (sc: CityScene): number => {
      const c = make(DOWNTOWN_MAP.widthM * 8, DOWNTOWN_MAP.heightM * 8);
      const g = c.getContext("2d") as CanvasRenderingContext2D;
      g.setTransform(8 / MAP_PX_PER_M, 0, 0, 8 / MAP_PX_PER_M, 0, 0);
      drawLightmap(g, sc);
      // 3 m ahead of its nose (it faces east)
      const x = Math.round(((car?.maxX ?? 0) + 3) * 8);
      const y = Math.round((((car?.minY ?? 0) + (car?.maxY ?? 0)) / 2) * 8);
      return g.getImageData(x, y, 1, 1).data[0] as number;
    };
    expect(lum({ ...cs, burnt: [] })).toBeGreaterThan(lum(cs) + 10);
  });
});
