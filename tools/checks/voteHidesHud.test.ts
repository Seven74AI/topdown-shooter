import { createRequire } from "node:module";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * Story 9.7g (designer G3, 2026-11-29): while the evac vote is up the whole in-play HUD hides (HP, money, wave line,
 * Ready, build tiles, shop disc, swap, quick-use, notices, loot line, DANGER marker…) except ☰ and the teammates' name
 * tags, and every object comes back when the vote ends: Stay (endless waves) or Extract (the extraction). Measured on the
 * REAL HudScene in Chromium: a Practice solo run, the Game scene paused so the test owns the HUD model, the camera filter
 * bit of every HUD object read after a frame. Skipped (never failed) where Chromium + Playwright are not installed.
 */
const CLIENT = join(__dirname, "..", "..", "apps", "client");

type Pw = { chromium: { launch(): Promise<Browser> } };
type Browser = { newPage(o: object): Promise<Page>; close(): Promise<void> };
type Page = {
  goto(u: string): Promise<unknown>;
  waitForFunction(f: string, a?: unknown, o?: object): Promise<unknown>;
  waitForTimeout(ms: number): Promise<void>;
  evaluate(src: string, arg: undefined): Promise<unknown>;
  close(): Promise<void>;
};
interface Step {
  total: number;
  hidden: string[];
  shown: string[];
  menuHidden: boolean;
  namesHidden: number;
  names: number;
  keepSize: number;
  keptExtra: number;
}

let pw: Pw | null = null;
try {
  pw = createRequire(__filename)("playwright") as Pw;
} catch {
  pw = null;
}

let server: { listen(): Promise<unknown>; close(): Promise<void>; resolvedUrls: { local: string[] } | null } | null = null;
let browser: Browser | null = null;
let page: Page | null = null;
/** Set by the second boot step; every later test checks it first, so a failed boot reads as one (re-review 2 N1). */
let booted = false;

const STEP = (state: { voting: boolean; extracting: boolean }) => `(async (st) => {
  const hud = window.__game.scene.getScene("Hud");
  const m = hud.model;
  m.voting = st.voting; m.extracting = st.extracting; m.cinemaOn = false;
  await new Promise((r) => setTimeout(r, 120)); // a few HUD frames
  const cam = hud.cameras.main.id;
  const label = (o) => (o.type || "obj") + ":" + (o.text !== undefined ? String(o.text).slice(0, 16) : o.frame && o.frame.name ? o.frame.name : "");
  const list = hud.children.list;
  const isHidden = (o) => (o.cameraFilter & cam) !== 0;
  // kept: ☰, the name tags, and the cinematic's own letterbox / fade / debug overlay (never touched by this switch)
  const kept = new Set(hud.voteKeep);
  const keptExtra = hud.voteKeep.filter((o) => o !== hud.menuBtn && !hud.names.includes(o) && !hud.cinemaKeep.includes(o)).length;
  return {
    total: list.length,
    hidden: list.filter((o) => !kept.has(o) && isHidden(o)).map(label),
    shown: list.filter((o) => !kept.has(o) && !isHidden(o)).map(label),
    menuHidden: isHidden(hud.menuBtn),
    namesHidden: hud.names.filter(isHidden).length,
    names: hud.names.length,
    keepSize: hud.voteKeep.length,
    keptExtra,
  };
})(${JSON.stringify(state)})`;

describe.skipIf(!pw)("Story 9.7g (G3): the evac vote hides the in-play HUD except ☰ and the name tags", () => {
  beforeAll(async () => {
    const { createServer } = await import("vite");
    server = (await createServer({ root: CLIENT, configFile: join(CLIENT, "vite.config.ts"), logLevel: "silent", server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false } })) as unknown as typeof server;
    await server!.listen();
    try {
      browser = await pw!.chromium.launch();
    } catch {
      browser = null;
      return;
    }
    page = await browser.newPage({ viewport: { width: 800, height: 360 } });
  }, 90_000);
  afterAll(async () => {
    await page?.close();
    await browser?.close();
    await server?.close();
  });

  // The solo boot is two tests of its own, not a hook: inside beforeAll it took 30.0 s on a loaded CI shard, over the
  // 30 s limit on time outside the tests (docs/ci.md: "move that setup into the steps it serves").
  it("boot 1: a solo run opens and its Game scene runs", async (ctx) => {
    if (!page) return ctx.skip();
    await page.goto((server!.resolvedUrls!.local[0] as string) + "?solo");
    await page.waitForFunction(`!!(window.__game && window.__game.scene.isActive("Game"))`, undefined, { timeout: 60_000 });
  }, 90_000);
  it("boot 2: the HUD is built and the game has drawn; Game paused (the test owns the HUD model from here)", async (ctx) => {
    if (!page) return ctx.skip();
    await page.waitForFunction(`window.__game.scene.isActive("Hud")`, undefined, { timeout: 60_000 });
    // Ready signal instead of a fixed 2.5 s wait (shard 1 brushed the 30 s hook limit): the real HUD is built (its keep
    // list and 30+ objects, as the tests' liveness checks need) and the game has drawn some frames.
    await page.waitForFunction(
      `(() => { const h = window.__game.scene.getScene("Hud"); return !!(h && h.model && h.menuBtn && h.voteKeep && h.voteKeep.length > 0 && h.children.list.length > 30) && window.__game.loop.frame > 30; })()`,
      undefined,
      { timeout: 60_000 },
    );
    await page.evaluate(`window.__game.scene.pause("Game")`, undefined);
    booted = true;
  }, 90_000);

  it("vote: every HUD object but ☰ and the name tags is hidden; Stay brings them all back", async (ctx) => {
    if (!page) return ctx.skip();
    expect(booted, "the solo run never booted: see the two boot steps above").toBe(true);
    const before = (await page.evaluate(STEP({ voting: false, extracting: false }), undefined)) as Step;
    expect(before.hidden).toEqual([]);
    const vote = (await page.evaluate(STEP({ voting: true, extracting: false }), undefined)) as Step;
    expect(vote.total).toBeGreaterThan(30); // liveness: the real HUD (HP, money, wave line, Ready, tiles, shop, swap…)
    expect(vote.shown).toEqual([]);
    expect(vote.hidden.length).toBe(vote.total - vote.keepSize); // everything but the keep list
    expect(vote.keptExtra).toBe(0); // the keep list is ☰ + the name tags + the cinematic's own objects, nothing else
    expect(vote.menuHidden).toBe(false);
    expect(vote.namesHidden).toBe(0);
    const stay = (await page.evaluate(STEP({ voting: false, extracting: false }), undefined)) as Step;
    expect(stay.hidden).toEqual([]);
  });

  it("vote → Extract: the extraction brings the HUD back (its own 6.11 / 12.2 rules apply from there)", async (ctx) => {
    if (!page) return ctx.skip();
    expect(booted, "the solo run never booted: see the two boot steps above").toBe(true);
    const vote = (await page.evaluate(STEP({ voting: true, extracting: false }), undefined)) as Step;
    expect(vote.shown).toEqual([]);
    const extract = (await page.evaluate(STEP({ voting: true, extracting: true }), undefined)) as Step;
    expect(extract.hidden).toEqual([]);
    expect(extract.menuHidden).toBe(false);
  });
});
