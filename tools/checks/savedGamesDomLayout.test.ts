import { createRequire } from "node:module";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * Story 16.8: a TV room's lobby on the host's phone (its saved games, a run that opens or is refused around what is on
 * screen), and the pictures a page with a join link asks for, in a real browser. The room is made up: what the server
 * would send is set on the page's store. Skipped (never failed) where Chromium + Playwright are not installed.
 */
const CLIENT = join(__dirname, "..", "..", "apps", "client");
type Page = {
  goto(u: string): Promise<unknown>;
  on(e: "request", f: (r: { url(): string; resourceType(): string }) => void): void;
  waitForSelector(s: string, o?: object): Promise<unknown>;
  waitForTimeout(ms: number): Promise<void>;
  evaluate(src: string): Promise<unknown>;
  close(): Promise<void>;
};
type Browser = { newPage(o: object): Promise<Page>; close(): Promise<void> };
type Pw = { chromium: { launch(): Promise<Browser> } };
let pw: Pw | null = null;
try {
  pw = createRequire(__filename)("playwright") as Pw;
} catch {
  pw = null;
}

/** `T.lobby(over)`: what the server says now. Ana (p0) hosts; `T.sent`: what this phone asked for. */
const SETUP = `(async () => {
  const { uiStore } = await import("/src/ui/uiState.ts");
  const { lobbyStore } = await import("/src/net/lobbyStore.ts");
  const real = window.fetch;
  const T = (window.T = {
    sent: [], saves: ["r1"], state: null,
    wait: (ms) => new Promise((r) => setTimeout(r, ms)),
    player: (slot, name, who) => ({ playerId: "p" + slot, slot, name, ready: false, look: "", who }),
    async lobby(over) { lobbyStore["set"]((T.state = { ...T.state, ...over })); await T.wait(150); },
    q: (s) => document.querySelector(s),
    async tap(s) { T.q(s).click(); await T.wait(200); },
  });
  window.fetch = (u, o) => (String(u).endsWith("/saved-runs") ? Promise.resolve(new Response(JSON.stringify(T.saves.map((id) => ({ id, district: "downtown", wave: 6, savedAt: new Date().toISOString(), names: [{ name: "Ana", slot: 0 }] }))), { status: 200, headers: { "content-type": "application/json" } })) : real(u, o));
  lobbyStore.joinedInfo = () => ({ playerId: "p0", slot: 0, tickRateHz: 20, controller: true });
  lobbyStore.resumeSaved = (id) => T.sent.push("resume:" + id);
  lobbyStore.remove = (id, who) => T.sent.push("remove:" + id + ":" + who);
  T.state = { ...lobbyStore.get(), code: "KX4P", phase: "lobby", hostSlot: 0, localPlayerId: "p0", players: [T.player(0, "Ana", 1), T.player(1, "Max", 2), T.player(2, "Bo", 3)], districtsOpen: 3 };
  await T.lobby({});
  uiStore.set({ kind: "lobby", code: "KX4P" });
  await T.wait(300);
})()`;

let server: { listen(): Promise<unknown>; close(): Promise<void>; resolvedUrls: { local: string[] } | null } | null = null;
let browser: Browser | null = null;
let base = "";

describe.skipIf(!pw)("Story 16.8: saved games in a TV room's lobby, and join links", () => {
  beforeAll(async () => {
    const { createServer } = await import("vite");
    server = (await createServer({ root: CLIENT, configFile: join(CLIENT, "vite.config.ts"), logLevel: "silent", server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false } })) as unknown as typeof server;
    await server!.listen();
    base = server!.resolvedUrls!.local[0] as string;
    try {
      browser = await pw!.chromium.launch();
    } catch {
      browser = null;
      return;
    }
    const warm = await browser.newPage({}); // Vite may reload the first page once after pre-bundling
    await warm.goto(base);
    await warm.waitForSelector("#start-name", { timeout: 60_000 });
    await warm.waitForTimeout(1500);
    await warm.close();
  }, 90_000);
  afterAll(async () => {
    await browser?.close();
    await server?.close();
  });

  async function lobbyPage(): Promise<Page> {
    const page = await browser!.newPage({ viewport: { width: 568, height: 320 } });
    await page.goto(base);
    await page.waitForSelector("#start-name", { timeout: 25_000 });
    await page.waitForTimeout(700); // the title's delayed start screen is past
    await page.evaluate(SETUP);
    await page.waitForSelector("[data-testid=tv-saves-button]", { timeout: 5000 });
    return page;
  }
  const run = async (page: Page, js: string): Promise<unknown> => page.evaluate(`(async () => { const T = window.T; ${js} })()`);

  it("review M1: a page opened by a join link asks for all its pictures before it is in any room, also with a code that can't be one", async (ctx) => {
    if (!browser) return ctx.skip();
    const asked = async (path: string): Promise<string[]> => {
      const page = await browser!.newPage({ viewport: { width: 568, height: 320 } });
      const got = new Set<string>();
      page.on("request", (r) => {
        const file = /([^/?]+\.webp)(\?|$)/.exec(r.url());
        if (file && r.resourceType() !== "script") got.add(file[1]!);
      });
      await page.goto(base.replace(/\/$/, "") + path);
      await page.waitForSelector("#start-name", { timeout: 25_000 });
      await page.waitForTimeout(3000);
      await page.close();
      return [...got].sort();
    };
    const [start, link, dead] = [await asked("/"), await asked("/j/KX4P"), await asked("/j/KKKKK")];
    expect(start.length).toBeGreaterThanOrEqual(10);
    expect(link).toEqual(start);
    expect(dead).toEqual(start);
  });

  it("review M2: the Remove question closes when a saved game puts somebody else in that place, and else names who it means", async (ctx) => {
    if (!browser) return ctx.skip();
    const page = await lobbyPage();
    const got = await run(page, `
      await T.tap("[data-testid=lobby-remove]"); // Max, p1
      const asked = T.q("[data-testid=lobby-remove-confirm]").textContent.includes("Max");
      await T.lobby({ resumeWave: 6, players: [T.player(0, "Ana", 1), T.player(1, "Bo", 3), T.player(2, "Max", 2)] });
      const open = T.q("[data-testid=lobby-remove-confirm]") !== null;
      await T.tap("[data-testid=lobby-remove]");
      const next = T.q("[data-testid=lobby-remove-confirm]").textContent.includes("Bo");
      await T.tap("[data-testid=lobby-remove-confirm] .btn--danger");
      return { asked, open, next, sent: T.sent };
    `);
    expect(got).toEqual({ asked: true, open: false, next: true, sent: ["remove:p1:3"] });
    await page.close();
  });

  it("review M3: the host who opened a saved game leaves: this phone says that it is the host now; opening one never does", async (ctx) => {
    if (!browser) return ctx.skip();
    const page = await lobbyPage();
    const got = await run(page, `
      const toast = () => document.body.textContent.includes("You are now the host");
      const out = {};
      await T.lobby({ hostSlot: 1 }); out.before = toast();
      await T.lobby({ hostSlot: 0, resumeWave: 6, players: [T.player(0, "Max", 2), T.player(1, "Ana", 1)], localPlayerId: "p1" }); out.opened = toast();
      await T.lobby({ hostSlot: 1, resumeWave: 0, players: [T.player(1, "Ana", 1)] }); out.left = toast();
      return out;
    `);
    expect(got).toEqual({ before: false, opened: false, left: true });
    await page.close();
  });

  it("review M4, L6: the district sheet closes when a run opens, and for the saved games' sheet", async (ctx) => {
    if (!browser) return ctx.skip();
    const page = await lobbyPage();
    const got = await run(page, `
      const seen = () => [T.q("[data-testid=district-sheet]") !== null, T.q("[data-testid=tv-saves]") !== null];
      const out = {};
      await T.tap(".lobby__district"); out.open = seen();
      await T.lobby({ resumeWave: 6 }); out.resumed = seen();
      await T.lobby({ resumeWave: 0 }); out.takenBack = seen();
      await T.tap(".lobby__district"); out.again = seen();
      await T.lobby({ resumeRefused: "There's no place for Eve in this saved game", resumeRefusedSeq: 1 }); out.refused = seen();
      out.note = T.q(".tv-saves__note").textContent;
      await T.tap(".lobby__district"); out.back = seen();
      return out;
    `);
    expect(got).toEqual({ open: [true, false], resumed: [false, false], takenBack: [false, false], again: [true, false], refused: [false, true], note: "There's no place for Eve in this saved game", back: [true, false] });
    await page.close();
  });

  it("review L1: a run that was opened, played and is over isn't offered again in the lobby", async (ctx) => {
    if (!browser) return ctx.skip();
    const page = await lobbyPage();
    const got = await run(page, `
      const rows = () => document.querySelectorAll(".tv-saves .saved-games__resume").length;
      const out = {};
      await T.tap("[data-testid=tv-saves-button]"); out.before = rows();
      await T.tap(".saved-games__resume");
      T.saves = []; // the server doesn't list an open run
      await T.lobby({ resumeWave: 6 });
      await T.lobby({ resumeWave: 0 }); await T.wait(1800);
      await T.tap("[data-testid=tv-saves-button]"); out.takenBack = rows(); // still offered
      await T.tap(".saved-games__resume");
      await T.lobby({ resumeWave: 6 });
      await T.lobby({ resumeWave: 0, phase: "build" });
      await T.lobby({ phase: "results" });
      await T.lobby({ phase: "lobby" }); await T.wait(400);
      out.button = T.q("[data-testid=tv-saves-button]") !== null;
      return out;
    `);
    expect(got).toEqual({ before: 1, takenBack: 1, button: false });
    await page.close();
  });

  it("review L3: no answer for 10 s: the phone takes the tap back, so that the run can't open by itself later", async (ctx) => {
    if (!browser) return ctx.skip();
    const page = await lobbyPage();
    const got = await run(page, `
      await T.tap("[data-testid=tv-saves-button]");
      await T.tap(".saved-games__resume");
      await T.wait(8000);
      const early = [...T.sent];
      await T.wait(2600);
      return { early, sent: T.sent };
    `);
    expect(got).toEqual({ early: ["resume:r1"], sent: ["resume:r1", "resume:"] });
    await page.close();
  });
});
