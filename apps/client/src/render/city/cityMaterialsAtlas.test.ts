import { afterEach, describe, expect, it, vi } from "vitest";
import { CITY_MATERIALS_FRAMES, CITY_MATERIALS_KEY, CityMaterials, cityMaterialsState, loadCityMaterials, resetCityMaterialsForTests, takeCityMaterials } from "./cityMaterialsAtlas";
import { MATERIAL_KEYS } from "./cityMaterials";

vi.mock("phaser", () => ({}));
vi.mock("./cityMaterials.webp?url", () => ({ default: "/cityMaterials.webp" }));

/** Story 9.2 (PL-A, B1): Downtown's materials atlas, loaded in the background; the tiles cut from the image. */
describe("cityMaterialsAtlas", () => {
  afterEach(() => resetCityMaterialsForTests());

  it("has every material tile of the take as a frame (the ground materials and the six roof decks)", () => {
    expect(Object.keys(CITY_MATERIALS_FRAMES).sort()).toEqual([...MATERIAL_KEYS].sort());
  });

  it("cuts one canvas per frame from the image and recuts them all after a lost context", () => {
    const draws: unknown[][] = [];
    const make = (w: number, h: number) => ({ width: w, height: h, getContext: () => ({ clearRect: () => undefined, drawImage: (...a: unknown[]) => draws.push(a) }) }) as unknown as HTMLCanvasElement;
    const img = {} as CanvasImageSource;
    const m = new CityMaterials(img, make);
    const n = Object.keys(CITY_MATERIALS_FRAMES).length;
    expect(draws.length).toBe(n);
    const f = CITY_MATERIALS_FRAMES.asphalt;
    expect(m.tile("asphalt")?.m).toBe(f?.m);
    expect(m.tile("nope")).toBeNull();
    m.recut();
    expect(draws.length).toBe(2 * n);
    expect(m.canvases().length).toBe(n);
  });

  it("a run before the image is in gets null (today's look, B1); the download starts once", () => {
    const queued: string[] = [];
    const scene = {
      textures: { exists: () => false, once: () => undefined },
      load: { image: (k: string) => queued.push(k), on: () => undefined, once: () => undefined, start: () => undefined },
    } as unknown as Phaser.Scene;
    expect(takeCityMaterials(scene)).toBeNull();
    loadCityMaterials(scene);
    loadCityMaterials(scene);
    expect(queued).toEqual([CITY_MATERIALS_KEY]);
    expect(cityMaterialsState()).toBe("loading");
    expect(takeCityMaterials(scene)).toBeNull();
  });
});
