import { createRequire } from "node:module";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * Story 13.10a (AC 1–3; the 13.1 spike's F10): a code-drawn texture that can't be made never blacks out the game.
 * In a REAL browser (Chromium + the Vite dev client, like the other DOM checks), a Practice solo `?stress=150` run:
 *
 * - no fault: no code-drawn texture is made with a full-canvas `getImageData` (B1: only the 4.13 probe's 1-px reads
 *   come from `canvasTexture.ts`, none from Phaser's `CanvasTexture`), and no texture keeps a pixel copy;
 * - the first 5 texture uploads made by `canvasTexture.ts` throw `InvalidStateError` (the spike's error) AND one
 *   generator (`ensureConsumableIcons`, the spike's chunk) throws: the run still starts (Game `create` finished,
 *   zombies alive, frames drawn, the HUD up), with one `texture_failed` note per failure and the report counts equal;
 * - EVERY texture upload made there throws: the game still starts (sprites invisible), no uncaught page error.
 *
 * The fault is injected by an init script (texImage2D of a canvas bigger than 1 × 1 throws while `makeTexture` is on
 * the stack: the creation, not later re-uploads) and, for the generator, by rewriting the module Vite serves. iOS is
 * NOT checked here (Story 13.10 steps 2–3). Skipped (never failed) where Chromium + Playwright are not installed.
 */
const CLIENT = join(__dirname, "..", "..", "apps", "client");
const WAIT_MS = 25_000;

type Pw = { chromium: { launch(): Promise<Browser> } };
type Browser = { newPage(o: object): Promise<Page>; close(): Promise<void> };
type Route = { fetch(): Promise<{ text(): Promise<string> }>; fulfill(o: object): Promise<void> };
type Page = {
  goto(u: string): Promise<unknown>;
  addInitScript(script: { content: string }): Promise<void>;
  route(url: string, fn: (r: Route) => Promise<void>): Promise<void>;
  waitForFunction(src: string, arg: undefined, o: object): Promise<unknown>;
  evaluate(src: string): Promise<unknown>;
  on(ev: "pageerror", fn: (e: Error) => void): void;
  close(): Promise<void>;
};

let pw: Pw | null = null;
try {
  pw = createRequire(__filename)("playwright") as Pw;
} catch {
  pw = null;
}

/** The init script: `failFirst` texture creations throw (Infinity = all), and every getImageData call is sized. */
const inject = (failFirst: number): string => `(() => {
  Error.stackTraceLimit = 60; // texImage2D sits ~12 calls under makeTexture
  const s = (window.__tex13 = { failFirst: ${failFirst === Infinity ? "Infinity" : failFirst}, thrown: 0, sizes: [], bigReads: [], probeReads: 0 });
  for (const C of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
    if (!C) continue;
    const orig = C.prototype.texImage2D;
    C.prototype.texImage2D = function (...a) {
      const src = a[a.length - 1];
      if (src instanceof HTMLCanvasElement && src.width * src.height > 1 && s.thrown < s.failFirst && (new Error().stack || "").includes("makeTexture")) {
        s.thrown++;
        s.sizes.push(src.width + "x" + src.height); // which failure, in order (its note names w and h)
        throw new DOMException("injected: the 13.1 spike's texture fault", "InvalidStateError");
      }
      return orig.apply(this, a);
    };
  }
  const gi = CanvasRenderingContext2D.prototype.getImageData;
  CanvasRenderingContext2D.prototype.getImageData = function (x, y, w, h, ...rest) {
    const st = new Error().stack || "";
    // the texture-making path only (a generator's own reads inside its paint are not a texture copy)
    const copy = /\\bCanvasTexture\\b/.test(st) || /\\b(makeTexture|addCanvasTexture)\\b/.test(st);
    if (/\\bprobeFor\\b/.test(st)) s.probeReads++;
    else if (copy && w * h > 1) s.bigReads.push(w + "x" + h + (/\\bCanvasTexture\\b/.test(st) ? " CanvasTexture" : " canvasTexture.ts"));
    return gi.call(this, x, y, w, h, ...rest);
  };
})();`;

/** What the page reports once the run is up (or the wait gave up). */
interface Seen {
  gameRunning: boolean;
  hudActive: boolean;
  alive: number;
  fps: number;
  thrown: number;
  sizes: string[];
  bigReads: string[];
  probeReads: number;
  withCopy: string[];
  notes: string[];
  otherLines: number;
  genNotes: string[];
  quality: Record<string, unknown>;
  placeholders: number;
}

const READY = `(() => {
  const g = window.__game;
  const s = g && g.scene.getScene("Game");
  return !!(s && s.sys.settings.status === 5 && g.scene.isActive("Hud") && typeof window.__stress === "function" && window.__stress(1000).alive > 0 && window.__stress(1000).fps > 0);
})()`;

const SEEN = `(async () => {
  const g = window.__game;
  const s = g.scene.getScene("Game");
  const p = typeof window.__stress === "function" ? window.__stress(2000) : { alive: 0, fps: 0 };
  const log = await import("/src/debug/clientLog.ts");
  const rep = await import("/src/net/report.ts");
  const lines = log.clientLog.lines();
  const tex = g.textures.list;
  const keys = window.__gfx().keys.filter((k) => tex[k]); // the code-drawn textures (Phaser's own Text canvases are not)
  return {
    gameRunning: !!s && s.sys.settings.status === 5,
    hudActive: g.scene.isActive("Hud"),
    alive: p.alive,
    fps: p.fps,
    thrown: window.__tex13.thrown,
    sizes: window.__tex13.sizes,
    bigReads: window.__tex13.bigReads,
    probeReads: window.__tex13.probeReads,
    withCopy: keys.filter((k) => "imageData" in tex[k] && tex[k].source[0] && tex[k].source[0].isCanvas),
    notes: lines.filter((l) => l.includes(" note texture_failed ")),
    genNotes: lines.filter((l) => l.includes(" note texture_gen_failed ")),
    otherLines: lines.filter((l) => !l.includes(" note texture_failed ")).length,
    quality: rep.collectDevice().quality,
    placeholders: keys.filter((k) => tex[k].source[0] && tex[k].source[0].image.width === 1 && tex[k].source[0].image.height === 1 && tex[k].get("__BASE").cutWidth > 1).length,
  };
})()`;

let server: { listen(): Promise<unknown>; close(): Promise<void>; resolvedUrls: { local: string[] } | null } | null = null;
let browser: Browser | null = null;

async function run(failFirst: number, breakGenerator: boolean): Promise<{ seen: Seen; errors: string[]; ready: boolean }> {
  const page = await browser!.newPage({ viewport: { width: 844, height: 390 } });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e?.message ?? e)));
  try {
    await page.addInitScript({ content: inject(failFirst) });
    if (breakGenerator) {
      await page.route("**/src/render/city/consumableIcons.ts*", async (r) => {
        const body = await (await r.fetch()).text();
        const patched = body.replace(/export function ensureConsumableIcons\(([^)]*)\)\s*\{/, (m) => `${m}\n  throw new Error("injected: a generator fault");`);
        if (patched === body) throw new Error("ensureConsumableIcons not found in the served module");
        await r.fulfill({ body: patched, contentType: "text/javascript" });
      });
    }
    await page.goto(`${server!.resolvedUrls!.local[0] as string}?stress=150`);
    let ready = true;
    try {
      await page.waitForFunction(READY, undefined, { timeout: WAIT_MS, polling: 250 });
    } catch {
      ready = false;
    }
    const seen = (await page.evaluate(SEEN)) as Seen;
    return { seen, errors, ready };
  } finally {
    await page.close();
  }
}

describe.skipIf(!pw)("Story 13.10a: a failed texture never blacks out the game (Chromium failure injection)", () => {
  beforeAll(async () => {
    const { createServer } = await import("vite");
    server = (await createServer({ root: CLIENT, configFile: join(CLIENT, "vite.config.ts"), logLevel: "silent", server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false } })) as unknown as typeof server;
    await server!.listen();
    try {
      browser = await pw!.chromium.launch();
    } catch {
      browser = null;
    }
  }, 30_000);
  afterAll(async () => {
    await browser?.close();
    await server?.close();
  });

  it("AC 1, AC 4: no fault: the run starts, no full-canvas pixel copy when a texture is made, nothing logged", async (ctx) => {
    if (!browser) return ctx.skip();
    const { seen, errors, ready } = await run(0, false);
    expect(ready, JSON.stringify(seen)).toBe(true);
    expect(seen.bigReads).toEqual([]);
    expect(seen.probeReads).toBeGreaterThan(0); // liveness: the spy saw the 4.13 probe's 1-px reads in canvasTexture.ts
    expect(seen.withCopy).toEqual([]); // no Phaser CanvasTexture (with its imageData) for a code-drawn canvas
    expect(seen.notes).toEqual([]);
    expect(seen.genNotes).toEqual([]);
    expect(seen.quality.textureFailures).toBe(0);
    expect(seen.placeholders).toBe(0);
    expect(errors).toEqual([]);
  }, 30_000);

  it("AC 2, AC 3: the first 5 textures fail and one generator throws: the run still starts, every failure is logged", async (ctx) => {
    if (!browser) return ctx.skip();
    const { seen, errors, ready } = await run(5, true);
    expect(ready, JSON.stringify(seen)).toBe(true);
    expect(seen.gameRunning).toBe(true);
    expect(seen.hudActive).toBe(true);
    expect(seen.alive).toBeGreaterThan(0);
    expect(seen.fps).toBeGreaterThan(0);
    expect(seen.thrown).toBe(5);
    // one note per failure: textures 1 and 2 fail both tries (placeholders), texture 3 fails once and its retry works
    expect(seen.notes).toHaveLength(5);
    const attempts = seen.notes.map((l) => [/attempt=(\d)/.exec(l)?.[1], /fallback=(\w+)/.exec(l)?.[1]].join(":"));
    expect(attempts).toEqual(["1:false", "2:true", "1:false", "2:true", "1:false"]);
    for (const l of seen.notes) expect(l).toMatch(/key=\S+ w=\d+ h=\d+ attempt=\d fallback=(true|false) error=InvalidStateError/);
    expect(seen.placeholders).toBe(2);
    expect(seen.genNotes.length).toBe(1);
    expect(seen.genNotes[0]).toMatch(/gen=ensureConsumableIcons error=Error: injected: a generator fault/);
    for (const l of [...seen.notes, ...seen.genNotes]) expect(l, "no URL in a note (10.6-B7)").not.toMatch(/https?:\/\/|127\.0\.0\.1/);
    expect(seen.quality.textureFailures).toBe(5);
    expect(seen.quality.textureGenFailures).toBe(1);
    expect(errors).toEqual([]);
  }, 30_000);

  it("AC 2: EVERY texture fails: the game still starts (sprites invisible), no uncaught error", async (ctx) => {
    if (!browser) return ctx.skip();
    const { seen, errors, ready } = await run(Infinity, false);
    expect(ready, JSON.stringify(seen)).toBe(true);
    expect(seen.gameRunning).toBe(true);
    expect(seen.hudActive).toBe(true);
    expect(seen.alive).toBeGreaterThan(0);
    expect(seen.thrown).toBeGreaterThan(40); // liveness: the code-drawn textures really failed (two tries each)
    // the client log keeps its last 200 lines (Story 10.6): with more failures than that, the oldest notes roll out
    // (Story 9.5's gore sheets took the count past 200); the quality counter below still counts every one. The notes
    // kept are the newest failures, one each, in order: their sizes are the last thrown ones (review L2: a missing or
    // an extra note shifts them; the count alone held whenever the log was full)
    const noteSizes = seen.notes.map((l) => /w=(\d+) h=(\d+)/.exec(l)?.slice(1, 3).join("x") ?? "?");
    expect(noteSizes).toEqual(seen.sizes.slice(seen.sizes.length - noteSizes.length));
    expect(new Set(seen.sizes).size, "liveness: the sizes tell the failures apart").toBeGreaterThan(5);
    expect(seen.notes.length).toBe(Math.min(seen.thrown, 200 - seen.otherLines));
    expect(seen.quality.textureFailures).toBe(seen.thrown);
    expect(seen.placeholders).toBeGreaterThan(20);
    expect(seen.notes.every((l) => !/fallback=true/.test(l) || /attempt=2/.test(l))).toBe(true);
    expect(errors).toEqual([]);
  }, 30_000);
});
