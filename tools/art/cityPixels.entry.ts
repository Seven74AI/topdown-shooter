import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { DOWNTOWN_MAP, applyDecayStage, collapseStyleAt, createWorld, generateCity, isPowerOut, loadBalance, parseCityCode, ruinsLookAt, type DistrictMap, type World } from "@topdown/shared";
import { bakeTiles, type BakeTile } from "../../apps/client/src/render/city/bakeTiles";
import { burntCarsOf } from "../../apps/client/src/render/city/cityLook";
import type { Tile } from "../../apps/client/src/render/city/cityMaterials";
import { drawGlow, drawLightmap, type CityScene } from "../../apps/client/src/render/city/drawCity";
import { dressingOf } from "../../apps/client/src/render/city/cityDressing";
import { MAP_PX_PER_M } from "../../apps/client/src/render/city/dressing";

/**
 * Story 11.6: the baked city as pictures, in node, with the shipped atlases (street props, city materials).
 *   npx tsx tools/art/cityPixels.ts hash [out.json]          Downtown's pixel hashes: 5 stages × 3 run seeds
 *   npx tsx tools/art/cityPixels.ts png <code|downtown> <outDir> [px per m]   one PNG per stage
 * The hashes prove "Downtown is pixel-identical" before and after a painter change (same machine, same canvas library).
 */
const DIR = join(process.cwd(), "apps", "client", "src", "render", "city");
type Frames = { frames: Record<string, { x: number; y: number; w: number; h: number; m?: number }> };
const make = (w: number, h: number): HTMLCanvasElement => createCanvas(Math.max(1, w), Math.max(1, h)) as unknown as HTMLCanvasElement;
const ctx = (c: HTMLCanvasElement): CanvasRenderingContext2D => c.getContext("2d") as CanvasRenderingContext2D;
const json = (f: string): Frames => JSON.parse(readFileSync(join(DIR, f), "utf8")) as Frames;
const balance = loadBalance();

async function load() {
  const props = (await loadImage(join(DIR, "streetProps.webp"))) as unknown as HTMLImageElement;
  const pc = make(props.width, props.height);
  ctx(pc).drawImage(props, 0, 0);
  const atlas = { canvas: pc, frames: new Map(Object.entries(json("streetProps.json").frames)) } as unknown as CityScene["atlas"];
  const mats = (await loadImage(join(DIR, "cityMaterials.webp"))) as unknown as HTMLImageElement;
  const tiles = new Map<string, Tile>();
  for (const [k, f] of Object.entries(json("cityMaterials.json").frames)) {
    const c = make(f.w, f.h);
    ctx(c).drawImage(mats, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h);
    tiles.set(k, { canvas: c, m: f.m ?? 4, ms: 0 });
  }
  return { atlas, materials: { tile: (k: string) => tiles.get(k) ?? null } };
}
/** The World at `stage` as a run reaches it (the fires of stage 3 are out from stage 4). */
export function worldAt(map: DistrictMap, stage: number, seed: number): World {
  const world = createWorld({ balance, seed, map, loot: { off: true } });
  const v = world.decay.variants;
  let out = 0;
  if (stage >= 4) {
    applyDecayStage(world, 3, v, 0);
    world.decay.fireSlots.forEach((f, i) => (out |= world.decay.fires.includes(f) ? 1 << i : 0));
  }
  applyDecayStage(world, stage, v, out);
  return world;
}
export function bakeCity(map: DistrictMap, stage: number, seed: number, ppm: number, art: Awaited<ReturnType<typeof load>>): HTMLCanvasElement {
  const world = worldAt(map, stage, seed);
  const o = world.obstacles;
  const cs: CityScene = { map, dressing: dressingOf(map), stage, cover: o.cover, walls: o.walls, fires: world.decay.fires, ruinsLook: ruinsLookAt(world), collapseStyle: collapseStyleAt(world), powerOut: isPowerOut(world), carSoot: true, burnt: burntCarsOf(world.decay), ...art };
  const layers = [drawLightmap, drawGlow].map((draw) => {
    const c = make(map.widthM * 8, map.heightM * 8);
    ctx(c).setTransform(8 / MAP_PX_PER_M, 0, 0, 8 / MAP_PX_PER_M, 0, 0);
    draw(ctx(c), cs);
    return c;
  }) as [HTMLCanvasElement, HTMLCanvasElement];
  const canvas = make(map.widthM * ppm, map.heightM * ppm);
  bakeTiles([{ canvas, base: make(canvas.width, canvas.height), x: 0, y: 0 } as BakeTile], cs, ppm, null, layers[0], layers[1]);
  return canvas;
}

const [mode, a, b, c] = process.argv.slice(2);
const art = await load();
if (mode === "hash") {
  const out: Record<string, string> = {};
  for (const seed of [11, 42, 777])
    for (let stage = 1; stage <= 5; stage++) {
      const cv = bakeCity(DOWNTOWN_MAP, stage, seed, 24, art);
      out[`seed ${seed} stage ${stage}`] = createHash("sha256").update(ctx(cv).getImageData(0, 0, cv.width, cv.height).data).digest("hex").slice(0, 16);
    }
  console.log(JSON.stringify(out, null, 1));
  if (a) writeFileSync(a, `${JSON.stringify(out, null, 1)}\n`);
} else if (mode === "png" && a && b) {
  const p = parseCityCode(a);
  const map = a === "downtown" ? DOWNTOWN_MAP : p.ok ? generateCity(p.citySeed) : generateCity(Number(a));
  if (!map) throw new Error(`no city ${a}`);
  for (let stage = 1; stage <= 5; stage++) writeFileSync(join(b, `${a}-${stage}.png`), (bakeCity(map, stage, 11, Number(c ?? 14), art) as unknown as { toBuffer(t: string): Buffer }).toBuffer("image/png"));
} else throw new Error("hash [out.json] | png <code|downtown> <outDir> [px per m]");
