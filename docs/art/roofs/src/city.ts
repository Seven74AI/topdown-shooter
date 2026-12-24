/**
 * The game's own Downtown (since Story 9.2: `downtownTake.ts`), baked on the page like `CityView` bakes it: base, overlay,
 * then the 8 px/m night lightmap and glow. `extra` draws on the roofs before the light, so new roof props get the same
 * night. World, police line, rain and blackout come from the 9.2 page's kit.
 */
import materialsUrl from "../../../../apps/client/src/render/city/cityMaterials.webp";
import { CityMaterials } from "../../../../apps/client/src/render/city/cityMaterialsAtlas";
import { downtownBase, downtownOverlay } from "../../../../apps/client/src/render/city/downtownTake";
import { MAP_PX_PER_M } from "../../../../apps/client/src/render/city/dressing";
import type { CityScene } from "../../../../apps/client/src/render/city/drawCity";
import { applyLight, loadStreetAtlas, make, streetAtlas, type G, type Region } from "../../9-2/src/render";
import { cityScene, stageWorld } from "../../9-2/src/world";

export interface RoofPart {
  k: "unit" | "vent" | "tank";
  x: number;
  y: number;
  w: number;
  h: number;
  fan: boolean;
}
let materials: CityMaterials;
export async function loadCity(): Promise<void> {
  await loadStreetAtlas();
  const img = new Image();
  img.src = materialsUrl;
  await img.decode();
  materials = new CityMaterials(img);
}
function scene(stage: number): CityScene {
  const burnt = stageWorld(stage).burnt.map((target) => ({ target })) as unknown as CityScene["burnt"];
  return { ...cityScene(stage, streetAtlas()), materials, burnt };
}
export function bake(stage: number, r: Region, ppm: number, extra?: (g: G) => void): HTMLCanvasElement {
  const cs = scene(stage);
  const cv = make(r.w * ppm, r.h * ppm);
  const g = cv.getContext("2d")!;
  const P = MAP_PX_PER_M;
  const s = ppm / P;
  const bd = { x0: r.x0 * P - 96, y0: r.y0 * P - 96, x1: (r.x0 + r.w) * P + 96, y1: (r.y0 + r.h) * P + 96 };
  g.setTransform(s, 0, 0, s, -r.x0 * ppm, -r.y0 * ppm);
  downtownBase(g, s, cs, bd);
  if (extra) {
    g.save();
    g.setTransform(ppm, 0, 0, ppm, -r.x0 * ppm, -r.y0 * ppm);
    extra(g);
    g.restore();
  }
  g.setTransform(s, 0, 0, s, -r.x0 * ppm, -r.y0 * ppm);
  downtownOverlay(g, s, cs, bd);
  applyLight(g, cs, `roofs${stage}`, r, cv);
  return cv;
}
/** Where the game paints every roof unit, vent and tank (recorded while it draws; see build.mjs). */
export function roofParts(): RoofPart[] {
  const out: RoofPart[] = [];
  const w = globalThis as unknown as { __roofRec: ((p: RoofPart) => void) | undefined };
  w.__roofRec = (p) => void out.push(p);
  bake(1, { x0: 0, y0: 0, w: 48, h: 32 }, 4);
  w.__roofRec = undefined;
  return out;
}
