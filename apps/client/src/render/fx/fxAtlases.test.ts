import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Story 9.6 (AC 3, B2): the FX atlas loader. Downloads start in the background; a view decides ONCE per run (at its
 * creation) whether its family's atlas is in; an image that lands mid-run is used from the next run; a failure warns
 * once and keeps today's effects. A fake Phaser loader and texture manager stand in for the game's.
 */
const made: { key: string; canvas: { width: number; height: number }; paint: (g: unknown) => void; frames: unknown[][] }[] = [];
/** Keys whose texture fails to be made: `addGeneratedTexture` gives the 13.10a B2 placeholder for them. */
const failKeys = new Set<string>();
const placeholders = new WeakSet<object>();
/** Keys for which `addGeneratedTexture` leaves the placeholder under the key but returns null (fxAtlases.ts's last line). */
const nullKeys = new Set<string>();
vi.mock("../city/canvasTexture", () => ({
  addGeneratedTexture: (scene: { textures: { keys: Set<string>; made: Map<string, object> } }, key: string, canvas: { width: number; height: number }, paint: (g: unknown) => void, addFrames?: (t: unknown) => void) => {
    if (scene.textures.keys.has(key)) return null;
    const frames: unknown[][] = [];
    paint({ drawImage: () => undefined });
    const tex = { key, add: (...a: unknown[]) => frames.push(a) };
    addFrames?.(tex);
    if (failKeys.has(key)) placeholders.add(tex);
    scene.textures.keys.add(key);
    scene.textures.made.set(key, tex);
    made.push({ key, canvas, paint, frames });
    return nullKeys.has(key) ? null : tex;
  },
  isPlaceholderTexture: (tex: object | null | undefined) => !!tex && placeholders.has(tex),
}));

import { FX_ATLAS_SETTLE_MS, type FxAtlasEntry, catalogueOf, fxAtlasReady, fxAtlasState, fxFamilies, fxFrame, fxSourceKey, loadFxAtlases, setFxCatalogueForTests } from "./fxAtlases";
import type { FxFrame } from "./fxKitCore";

class FakeImage {
  constructor(
    readonly naturalWidth: number,
    readonly naturalHeight: number,
  ) {}
}

const frame = (x: number): FxFrame => ({ x, y: 2, w: 10, h: 8, ox: 1, oy: 2, sw: 12, sh: 12 });
const entry = (family: string, w = 64, h = 32): FxAtlasEntry => ({
  family,
  url: `/assets/${family}-abc.webp`,
  meta: { family, image: `${family}.webp`, imageSha: "x", sourcesHash: "y", sources: [], chromium: "158.0", width: w, height: h, frames: { [`fx_${family}_a_a`]: frame(2), [`fx_${family}_b_a`]: frame(14) } },
});

/** The game-wide texture manager (outlives a scene, like Phaser's). */
class Textures {
  readonly keys = new Set<string>();
  readonly src = new Map<string, unknown>();
  /** Textures made through `addGeneratedTexture` (what `get` returns for their key, like Phaser's list). */
  readonly made = new Map<string, object>();
  private readonly onceL = new Map<string, (() => void)[]>();
  exists = (k: string): boolean => this.keys.has(k);
  remove = (k: string): boolean => this.keys.delete(k);
  get = (k: string): object => this.made.get(k) ?? { getSourceImage: () => this.src.get(k) };
  once = (ev: string, fn: () => void): void => {
    this.onceL.set(ev, [...(this.onceL.get(ev) ?? []), fn]);
  };
  /** The loader decoded an image: the texture appears (Phaser emits `addtexture-<key>`). */
  land(k: string, img: unknown): void {
    this.keys.add(k);
    this.src.set(k, img);
    const l = this.onceL.get(`addtexture-${k}`) ?? [];
    this.onceL.delete(`addtexture-${k}`);
    for (const fn of l) fn();
  }
}

function makeScene(textures: Textures) {
  const queued: { key: string; url: string; cfg: { timeout?: number } | undefined }[] = [];
  const errors: ((f: { key?: string }) => void)[] = [];
  const completes: (() => void)[] = [];
  let starts = 0;
  const scene = {
    textures,
    load: {
      image: (key: string, url: string, cfg?: { timeout?: number }) => queued.push({ key, url, cfg }),
      on: (ev: string, fn: (f: { key?: string }) => void) => {
        if (ev === "loaderror") errors.push(fn);
      },
      once: (ev: string, fn: () => void) => {
        if (ev === "complete") completes.push(fn);
      },
      start: () => starts++,
    },
  };
  return {
    scene: scene as never,
    queued,
    starts: () => starts,
    fail: (key: string) => errors.forEach((fn) => fn({ key })),
    complete: () => completes.splice(0).forEach((fn) => fn()),
  };
}

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  made.length = 0;
  failKeys.clear();
  nullKeys.clear();
  vi.stubGlobal("HTMLImageElement", FakeImage);
  vi.stubGlobal("document", { createElement: () => ({ width: 0, height: 0 }) });
  warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
  setFxCatalogueForTests([entry("gunfire"), entry("fire", 128, 64)]);
});
afterEach(() => {
  setFxCatalogueForTests(null);
  vi.unstubAllGlobals();
  warn.mockRestore();
});

describe("Story 9.6: FX atlas loader", () => {
  it("pairs each family's JSON with its image URL by file name (glob: no list), sorted; a JSON without its image is skipped", () => {
    const meta = entry("x").meta;
    const c = catalogueOf({ "./atlas/status.json": meta, "./atlas/gunfire.json": meta, "./atlas/lonely.json": meta }, { "./atlas/gunfire.webp": "/a/g.webp", "./atlas/status.webp": "/a/s.webp" });
    expect(c.map((e) => [e.family, e.url])).toEqual([
      ["gunfire", "/a/g.webp"],
      ["status", "/a/s.webp"],
    ]);
  });

  it("the build ships only the 9.16–9.22 families' atlases and 9.7e's shop pictures (9.6 shipped none; 9.16: gunfire, 9.18: molotov, 9.20: ambient, 9.21: boss, 9.22: status, 9.7e: shop)", () => {
    setFxCatalogueForTests(null);
    for (const f of fxFamilies()) expect(["gunfire", "fire", "molotov", "matter", "ambient", "boss", "status", "shop"]).toContain(f);
    expect(fxFamilies()).toContain("shop"); // Story 9.7e
    expect(fxFamilies()).toContain("boss"); // review L8: not an empty catalogue
    expect(fxFamilies()).toContain("gunfire"); // Story 9.16
    expect(fxFamilies()).toContain("molotov"); // Story 9.18
    expect(fxFamilies()).toContain("ambient"); // Story 9.20
    expect(fxFamilies()).toContain("status"); // Story 9.22
  });

  it("starts every download once, in the background (create: the loader is started; nothing waits)", () => {
    const t = new Textures();
    const f = makeScene(t);
    loadFxAtlases(f.scene);
    expect(f.queued).toEqual([
      { key: "fx_fire_src", url: "/assets/fire-abc.webp", cfg: { responseType: "blob", timeout: 0 } },
      { key: "fx_gunfire_src", url: "/assets/gunfire-abc.webp", cfg: { responseType: "blob", timeout: 0 } },
    ]); // Story 9.23: no fixed XHR timeout (Phaser retried a timed-out download from zero: Slow 4G fetched each twice)
    expect(f.starts()).toBe(1);
    expect(fxAtlasState("gunfire")).toBe("loading");
    loadFxAtlases(f.scene); // a Boot restart: nothing queued again
    expect(f.queued.length).toBe(2);
    expect(f.starts()).toBe(1);
    const g = makeScene(t);
    loadFxAtlases(g.scene, false); // from a preload: the scene manager starts the loader
    expect(g.queued.length + g.starts()).toBe(0);
  });

  it("per-run switch: a run made before the image lands keeps today's look; the next run uses the atlas (B2)", () => {
    const t = new Textures();
    const f = makeScene(t);
    loadFxAtlases(f.scene);
    const run1 = fxAtlasReady(f.scene, "gunfire"); // a view made now, for run 1
    expect(run1).toBe(false);
    t.land(fxSourceKey("gunfire"), new FakeImage(64, 32)); // lands mid-run 1
    expect(fxAtlasState("gunfire")).toBe("ready");
    expect(made).toEqual([]); // nothing made behind run 1's back: its views keep their answer
    const run2 = fxAtlasReady(f.scene, "gunfire"); // run 2's view
    expect(run2).toBe(true);
    expect(made.map((m) => m.key)).toEqual(["fx_gunfire"]);
    expect(made[0]?.canvas).toMatchObject({ width: 64, height: 32 });
    expect(made[0]?.frames).toEqual([
      ["fx_gunfire_a_a", 0, 2, 2, 10, 8],
      ["fx_gunfire_b_a", 0, 14, 2, 10, 8],
    ]);
    expect(t.exists(fxSourceKey("gunfire"))).toBe(false); // the loader's copy is dropped (one GPU copy)
    expect(fxAtlasReady(f.scene, "gunfire")).toBe(true); // run 3: the texture is kept
    expect(made.length).toBe(1);
    expect(fxAtlasReady(f.scene, "fire")).toBe(false); // the other family still downloading
    expect(fxAtlasReady(f.scene, "nope")).toBe(false); // not in this build
  });

  it("the registered repaint draws the kept image again (an Android wipe or a lost context)", () => {
    const t = new Textures();
    const f = makeScene(t);
    loadFxAtlases(f.scene);
    const img = new FakeImage(64, 32);
    t.land(fxSourceKey("gunfire"), img);
    fxAtlasReady(f.scene, "gunfire");
    const drawn: unknown[] = [];
    made[0]?.paint({ drawImage: (i: unknown, x: number, y: number) => drawn.push([i, x, y]) });
    expect(drawn).toEqual([[img, 0, 0]]);
  });

  it("a failed download warns once and keeps today's effects; so does an image of the wrong size", () => {
    const t = new Textures();
    const f = makeScene(t);
    loadFxAtlases(f.scene);
    f.fail(fxSourceKey("gunfire"));
    expect(fxAtlasState("gunfire")).toBe("failed");
    expect(fxAtlasReady(f.scene, "gunfire")).toBe(false);
    t.land(fxSourceKey("fire"), new FakeImage(10, 10)); // decoded, but not the atlas's picture
    expect(fxAtlasReady(f.scene, "fire")).toBe(false);
    expect(fxAtlasState("fire")).toBe("failed");
    expect(t.exists(fxSourceKey("fire"))).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(made).toEqual([]);
  });

  it("a queue that ends without the texture (an image that never decodes) fails", () => {
    const t = new Textures();
    const f = makeScene(t);
    loadFxAtlases(f.scene);
    t.land(fxSourceKey("fire"), new FakeImage(128, 64));
    f.complete();
    expect(fxAtlasState("fire")).toBe("ready");
    expect(fxAtlasState("gunfire")).toBe("failed");
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("review L1: Boot shuts down mid-download (its loader drops every listener), then the download fails: one warning, failed", () => {
    vi.useFakeTimers();
    try {
      const t = new Textures();
      const f = makeScene(t);
      loadFxAtlases(f.scene);
      // a run starts: Boot shuts down; Phaser's LoaderPlugin.shutdown() removes all listeners (no loaderror, no complete)
      vi.advanceTimersByTime(FX_ATLAS_SETTLE_MS - 1);
      expect(fxAtlasState("gunfire")).toBe("loading"); // nothing heard, no progress readable (9.23: the watch's first-byte limit)
      vi.advanceTimersByTime(1);
      expect(fxAtlasState("gunfire")).toBe("failed");
      expect(fxAtlasState("fire")).toBe("failed");
      expect(warn).toHaveBeenCalledTimes(1);
      expect(fxAtlasReady(f.scene, "gunfire")).toBe(false); // today's effects
      // a picture that still lands after that is dropped (no second GPU copy, no switch mid-page)
      t.land(fxSourceKey("gunfire"), new FakeImage(64, 32));
      expect(t.exists(fxSourceKey("gunfire"))).toBe(false);
      expect(fxAtlasState("gunfire")).toBe("failed");
      expect(warn).toHaveBeenCalledTimes(1);
      expect(made).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("review L1: a download that lands after Boot shut down (before the settle timer) is used, and the timer changes nothing", () => {
    vi.useFakeTimers();
    try {
      const t = new Textures();
      const f = makeScene(t);
      loadFxAtlases(f.scene);
      vi.advanceTimersByTime(5_000);
      t.land(fxSourceKey("gunfire"), new FakeImage(64, 32)); // heard on the game's texture manager
      vi.advanceTimersByTime(FX_ATLAS_SETTLE_MS);
      expect(fxAtlasState("gunfire")).toBe("ready");
      expect(fxAtlasReady(f.scene, "gunfire")).toBe(true);
      expect(fxAtlasState("fire")).toBe("failed"); // the other one never came
      expect(warn).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("13.10a L3: an atlas texture that became the 1 × 1 placeholder is not ready: failed, one warning, today's effects", () => {
    const t = new Textures();
    const f = makeScene(t);
    loadFxAtlases(f.scene);
    failKeys.add("fx_gunfire");
    t.land(fxSourceKey("gunfire"), new FakeImage(64, 32));
    expect(fxAtlasReady(f.scene, "gunfire")).toBe(false); // just made a placeholder: BossView / BossHud keep today's look
    expect(made.map((m) => m.key)).toEqual(["fx_gunfire"]);
    expect(fxAtlasState("gunfire")).toBe("failed");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(fxAtlasReady(f.scene, "gunfire")).toBe(false); // the next run: the key already holds the placeholder
    expect(made.length).toBe(1);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("13.10a L3 (review N2): no texture returned, but the key holds a placeholder: not ready, failed, one warning", () => {
    const t = new Textures();
    const f = makeScene(t);
    loadFxAtlases(f.scene);
    failKeys.add("fx_gunfire");
    nullKeys.add("fx_gunfire");
    t.land(fxSourceKey("gunfire"), new FakeImage(64, 32));
    expect(fxAtlasReady(f.scene, "gunfire")).toBe(false);
    expect(t.exists("fx_gunfire")).toBe(true);
    expect(fxAtlasState("gunfire")).toBe("failed");
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("review N2: no texture returned, but a real texture is under the key: ready", () => {
    const t = new Textures();
    const f = makeScene(t);
    loadFxAtlases(f.scene);
    nullKeys.add("fx_gunfire");
    t.land(fxSourceKey("gunfire"), new FakeImage(64, 32));
    expect(fxAtlasReady(f.scene, "gunfire")).toBe(true);
    expect(warn).not.toHaveBeenCalled();
  });

  it("13.10a L3: a placeholder already under the key (made elsewhere, e.g. the gallery) is not ready either", () => {
    const t = new Textures();
    const f = makeScene(t);
    const ph = {};
    placeholders.add(ph);
    t.keys.add("fx_fire");
    t.made.set("fx_fire", ph);
    expect(fxAtlasReady(f.scene, "fire")).toBe(false);
    expect(fxAtlasState("fire")).toBe("failed");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(fxAtlasReady(f.scene, "fire")).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("fxFrame gives a frame's rectangle, crop offset and page size", () => {
    expect(fxFrame("gunfire", "fx_gunfire_b_a")).toEqual(frame(14));
    expect(fxFrame("gunfire", "fx_gunfire_zz_a")).toBeNull();
    expect(fxFrame("nope", "x")).toBeNull();
  });
});
