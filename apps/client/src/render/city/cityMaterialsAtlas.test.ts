import { afterEach, describe, expect, it, vi } from "vitest";
import { CITY_MATERIALS_FRAMES, CITY_MATERIALS_HEIGHT, CITY_MATERIALS_MAX_WAIT_MS, CITY_MATERIALS_POLL_MS, CITY_MATERIALS_SETTLE_MS, CITY_MATERIALS_WIDTH, CityMaterials, cityMaterialsState, loadCityMaterials, resetCityMaterialsForTests, scheduleCityMaterials, takeCityMaterials, type CityMaterialsEnv } from "./cityMaterialsAtlas";
import { MATERIAL_KEYS } from "./cityMaterials";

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

  /** A page with manual timers and a fake image (the download lands when the test says so). */
  function fakePage(): { env: CityMaterialsEnv; advance(ms: number): void; img: () => { src: string; onload: (() => void) | null; onerror: (() => void) | null; naturalWidth: number; naturalHeight: number } | null } {
    let t = 0;
    let timers: { at: number; fn: () => void }[] = [];
    let last: ReturnType<ReturnType<typeof fakePage>["img"]> = null;
    const env: CityMaterialsEnv = {
      setTimeout: (fn, ms) => timers.push({ at: t + ms, fn }),
      now: () => t,
      makeImage: () => {
        last = { src: "", onload: null, onerror: null, naturalWidth: 0, naturalHeight: 0 };
        return last as unknown as HTMLImageElement;
      },
    };
    const advance = (ms: number): void => {
      const end = t + ms;
      for (;;) {
        const due = timers.filter((x) => x.at <= end).sort((a, b) => a.at - b.at)[0];
        if (!due) break;
        timers = timers.filter((x) => x !== due);
        t = due.at;
        due.fn();
      }
      t = end;
    };
    return { env, advance, img: () => last };
  }

  it("review M1 (B12): starts once the first batch settles, on a page timer (no scene: a Boot shutdown can't lose it)", () => {
    const page = fakePage();
    resetCityMaterialsForTests(page.env);
    let settled = false;
    scheduleCityMaterials(() => settled);
    scheduleCityMaterials(() => true); // once per page
    expect(cityMaterialsState()).toBe("idle");
    page.advance(5_000);
    expect(cityMaterialsState()).toBe("idle"); // the street props / FX still loading
    expect(takeCityMaterials()).toBeNull(); // a run now draws today's look (B1)
    settled = true;
    page.advance(CITY_MATERIALS_POLL_MS);
    expect(cityMaterialsState()).toBe("loading");
    const img = page.img();
    expect(img?.src).toBe("/cityMaterials.webp");
    if (!img) return;
    img.naturalWidth = CITY_MATERIALS_WIDTH;
    img.naturalHeight = CITY_MATERIALS_HEIGHT;
    img.onload?.();
    expect(cityMaterialsState()).toBe("ready");
  });

  it("starts anyway after the longest wait (a first batch stuck loading)", () => {
    const page = fakePage();
    resetCityMaterialsForTests(page.env);
    scheduleCityMaterials(() => false);
    page.advance(CITY_MATERIALS_MAX_WAIT_MS - 1);
    expect(cityMaterialsState()).toBe("idle");
    page.advance(CITY_MATERIALS_POLL_MS);
    expect(cityMaterialsState()).toBe("loading");
  });

  it("a download that never settles fails after the settle time (one warning), an error fails at once", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const page = fakePage();
    resetCityMaterialsForTests(page.env);
    loadCityMaterials();
    page.advance(CITY_MATERIALS_SETTLE_MS);
    expect(cityMaterialsState()).toBe("failed");
    expect(page.img()?.src).toBe(""); // the hung download is stopped
    expect(takeCityMaterials()).toBeNull();
    const again = fakePage();
    resetCityMaterialsForTests(again.env);
    loadCityMaterials();
    again.img()?.onerror?.();
    expect(cityMaterialsState()).toBe("failed");
    expect(warn).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });
});
