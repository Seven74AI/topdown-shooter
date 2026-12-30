/* eslint-disable @typescript-eslint/no-explicit-any -- the page's own globals */
import { isZombieAlive, spawnZombie, type World } from "@topdown/shared";
import { createRequire } from "node:module";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { RunRoom } from "../../apps/server/src/rooms/RunRoom";
import { bootTestServer } from "../../apps/server/src/test/bootTestServer";
import { GAMEPAD_STUB } from "./gamepadStub";

/**
 * Story 17.3: four controllers at the TV, in a REAL browser (Chromium + the Vite dev client) on a real game server.
 * `navigator.getGamepads` is stubbed by an init script (no real controller can be plugged into CI); the test presses the
 * stub's buttons and reads the TV page's own state and the server's World.
 *
 * - the TV lobby shows no QR code and asks for a press; four presses of A / ✕ open four seats in colour order, each row
 *   in its controller's own words; the keyboard, a fifth, is told the game is full;
 * - A readies each seat, the host's Start starts; in the run each survivor follows only its own controller and is drawn
 *   where the server has it; each seat's plate shows its own prompt;
 * - a wave: each seat's right stick fires its own survivor's weapon and kills; rumble goes to the hurt seat's controller;
 * - Start opens that seat's own menu on the TV, the others play on; an unplugged controller's plate says "Reconnect
 *   controller" and the same controller takes the seat back.
 *
 * NOT checked here: real controllers (Bluetooth, four at once, their layouts per browser and OS, real motors), Safari
 * and Firefox, a real TV. Skipped (never failed) where Chromium + Playwright are not installed.
 */
const CLIENT = join(__dirname, "..", "..", "apps", "client");
const WAIT = { timeout: 20_000, polling: 50 };
/** A small page: CI draws in software, and four views at 1280 × 720 took the scene over 25 s to start there. */
const VIEW = { width: 800, height: 450 };
/** The build phase is held open (ticks): a slow machine must not run into the wave before the test readies. */
const LONG_BUILD_TICKS = 20 * 600;
/** Story 17.5b: longer than `controls.tvSeats.cardGuardS` (0.4 s). */
const CARD_GUARD_MS = 500;
const XBOX = "Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)";
const DUALSENSE = "DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)";

let pw: { chromium: { launch(o?: object): Promise<any> } } | null = null;
try {
  pw = createRequire(__filename)("playwright") as typeof pw;
} catch {
  pw = null;
}

let web: { listen(): Promise<unknown>; close(): Promise<void>; httpServer: { address(): unknown } | null } | null = null;
let game: Awaited<ReturnType<typeof bootTestServer>> | null = null;
let browser: any = null;
let page: any = null;
let room: RunRoom | null = null;
const errors: string[] = [];
/** Console errors (a refused request is one): printed with the scene's progress, not asserted. */
const consoleErrors: string[] = [];

const run = (js: string): Promise<unknown> => page.evaluate(`(async () => { ${js} })()`);
const until = (cond: string, timeout = WAIT.timeout): Promise<unknown> =>
  page.waitForFunction(`(() => { const g = window.__game; const s = g && g.scene.isActive("Game") ? g.scene.getScene("Game") : null; const h = s && s.host; const seats = window.__seats.get().seats; return ${cond}; })()`, undefined, { ...WAIT, timeout });
/** One press: down, seen by frames, up, seen by frames. */
const tap = async (index: number, b: number): Promise<void> => {
  await run(`window.__btn(${index}, ${b}, true); window.__f0 = window.__game.loop.frame;`);
  await page.waitForFunction(`window.__game.loop.frame >= window.__f0 + 3`, undefined, WAIT);
  await run(`window.__btn(${index}, ${b}, false); window.__f0 = window.__game.loop.frame;`);
  await page.waitForFunction(`window.__game.loop.frame >= window.__f0 + 3`, undefined, WAIT);
};
const waitFor = async (what: string, ok: () => boolean, ms = 15_000): Promise<void> => {
  const end = Date.now() + ms;
  while (!ok()) {
    if (Date.now() > end) throw new Error(`waited ${ms} ms for: ${what}`);
    await new Promise((r) => setTimeout(r, 25));
  }
};
/** The scene's progress, read in the page. */
const DIAG = `(() => { const g = window.__game; const a = g.scene.isActive("Game"); const s = a ? g.scene.getScene("Game") : null; const tv = s && s.host && s.host.tvSurvivors; const ready = tv ? [0, 1, 2, 3].map((i) => [tv[i].ready, tv[i].local, !!s.playerViews.get("p" + i)]) : null; return { frame: g.loop.frame, fps: Math.round(g.loop.actualFps), type: g.config.renderType, gl: g.renderer.gl ? String(g.renderer.gl.getParameter(g.renderer.gl.RENDERER)) : "", scenes: g.scene.getScenes(true).map((x) => x.scene.key), active: a, split: !!(s && s.splitCams), ready, seats: window.__seats.get().seats.map((x) => x.state + ":" + x.slot), up: !!(s && s.splitCams && ready && ready.every((r) => r[0] && r[1] && r[2])) }; })()`;
const world = (): World => room!.controller!.world;
const truth = (slot: number) => world().players.get(`p${slot}`)!;
/** Where the TV draws each survivor, and what its plate says. */
const drawn = async (): Promise<{ x: number; y: number; prompt: string; state: number; local: boolean }[]> =>
  (await page.evaluate(`(() => { const s = window.__game.scene.getScene("Game"); return [0, 1, 2, 3].map((i) => { const v = s.playerViews.get("p" + i); const t = s.hudModel.tv.seats[i]; return { x: v ? v.x : NaN, y: v ? v.y : NaN, prompt: t.prompt, state: t.state, local: t.local }; }); })()`)) as never;
const text = (testId: string): Promise<string> => page.locator(`[data-testid="${testId}"]`).first().innerText();

describe.skipIf(!pw)("Story 17.3: four controllers at the TV (Chromium, stubbed navigator.getGamepads, a real server)", () => {
  beforeAll(async () => {
    game = await bootTestServer();
    const { createServer } = await import("vite");
    web = (await createServer({
      root: CLIENT,
      configFile: join(CLIENT, "vite.config.ts"),
      logLevel: "silent",
      server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false, proxy: { "/api": { target: `http://127.0.0.1:${game.port}`, ws: true, rewrite: (p: string) => p.replace(/^\/api/, "") } } },
    })) as unknown as typeof web;
    await web!.listen();
    try {
      browser = await pw!.chromium.launch(); // as the other browser checks (CI has no graphics card either way)
    } catch {
      browser = null;
      return;
    }
    page = await browser.newPage({ viewport: VIEW });
    // E8-A1: `PAD_TEST_SLOW=250` makes every frame wait 250 ms, as a loaded CI shard does (docs/ci.md)
    const slowMs = Number(process.env.PAD_TEST_SLOW ?? 0);
    if (slowMs > 0) await page.addInitScript({ content: `(() => { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (cb) => setTimeout(() => raf(cb), ${slowMs}); })();` });
    page.on("pageerror", (e: Error) => errors.push(String(e?.message ?? e)));
    page.on("crash", () => errors.push("the page crashed"));
    page.on("console", (m: any) => m.type() === "error" && consoleErrors.push(String(m.text()).slice(0, 300)));
    await page.addInitScript({ content: GAMEPAD_STUB });
  }, 90_000);
  afterAll(async () => {
    await page?.close();
    await browser?.close();
    await web?.close();
    await game?.colyseus.shutdown();
  });

  // The page's load is a case of its own, not `beforeAll` work: CI counts a file's time outside its tests (docs/ci.md).
  it("the TV page loads (the dev client's first build) and opens its room", async (ctx) => {
    if (!page || !game) return ctx.skip();
    await page.goto(`http://127.0.0.1:${(web!.httpServer!.address() as { port: number }).port}/tv?fx=low`, { waitUntil: "commit" });
    await page.locator('[data-testid="tv-code"]').waitFor({ timeout: 28_000 });
    await run(`window.__seats = (await import("/src/net/tvSeats.ts")).tvSeats;`);
    const code = (await text("tv-code")).trim();
    room = game.colyseus.getRoomById(code) as unknown as RunRoom;
  });

  it("the lobby asks for a press and shows no QR code; four presses open four seats in colour order; a fifth is told the game is full", async (ctx) => {
    if (!page) return ctx.skip();
    expect(await page.locator('[data-testid="tv-qr"], .tv__qr, canvas.qr, img[alt*="QR"]').count()).toBe(0);
    expect(await text("tv-press")).toMatch(/Press/);
    expect(await page.locator('[data-testid="tv-kb-join"]').count()).toBe(1);
    const ids = [XBOX, DUALSENSE, XBOX, DUALSENSE];
    for (let i = 0; i < 4; i++) {
      await run(`window.__pad(${i}, ${JSON.stringify(ids[i])})`);
      await tap(i, 0);
      // Story 17.5b: the seat's card asks who it is (a code to scan, here a server without accounts' secret); B = guest,
      // once the card's guard is over (a press this soon after the card appeared is not read)
      await until(`seats.length === ${i + 1} && seats[${i}].state === "card"`);
      expect(room!.members.size).toBe(i); // the card has joined nobody yet
      await page.waitForTimeout(CARD_GUARD_MS);
      await tap(i, 1);
      await until(`seats.length === ${i + 1} && seats[${i}].slot === ${i} && seats[${i}].state === "in"`);
      await page.waitForTimeout(CARD_GUARD_MS); // (the seat's first lobby press is guarded too)
    }
    await waitFor("four members", () => room!.members.size === 4);
    expect([...room!.members.values()].map((m) => [m.playerId, m.name])).toEqual([["p0", "Player 1"], ["p1", "Player 2"], ["p2", "Player 3"], ["p3", "Player 4"]]);
    await page.waitForFunction(`document.querySelectorAll('[data-testid="tv-player"]').length === 4`, undefined, WAIT);
    const rows = (await page.locator('[data-testid="tv-player"]').allInnerTexts()) as string[];
    expect(rows[0]).toMatch(/Player 1/);
    expect(rows[0]).toMatch(/A: ready/);
    expect(rows[1]).toMatch(/✕: ready/);
    expect(await page.locator('[data-testid="tv-kb-join"]').count()).toBe(1);
    // the keyboard is a fifth
    await page.keyboard.press("Enter");
    await page.waitForFunction(`document.querySelector('[data-testid="tv-start"]').innerText.includes("The game is full")`, undefined, WAIT);
    expect(room!.members.size).toBe(4);
  }, 30_000);

  it("A readies each seat, and only the host's Start starts the run", async (ctx) => {
    if (!page) return ctx.skip();
    for (let i = 0; i < 4; i++) await tap(i, 0);
    await waitFor("everyone ready", () => [...room!.state.players.values()].every((p) => p.ready));
    await page.waitForFunction(`document.querySelector('[data-testid="tv-start"]').innerText.includes("MENU: start")`, undefined, WAIT);
    await tap(2, 9); // Start on a seat that is not the host: nothing
    expect(room!.state.phase).toBe("lobby");
    // Story 17.2's single-player menu focus stays off the TV page: no ring, no hint strip after all those presses
    expect(await run(`return document.querySelectorAll('[data-testid="pad-hints"], [data-pad-ring]').length;`)).toBe(0);
    await tap(0, 9);
    await waitFor("the run", () => room!.controller?.world.run.phase === "build", 20_000);
    world().debug.godMode = true;
    world().debug.bossWaves = [];
    world().run.buildTicksLeft = LONG_BUILD_TICKS;
  }, 30_000);

  // one step per test (docs/ci.md: no test over 30 s): the TV's scene starting is the slow part on CI
  it("the TV's scene comes up with the four seats' survivors played here", async (ctx) => {
    if (!page) return ctx.skip();
    // what the page is doing while the scene starts goes to the log: a slow CI machine shows where the time went
    const t0 = Date.now();
    let up = false;
    while (!up && Date.now() - t0 < 27_000) {
      const d = (await Promise.race([page.evaluate(DIAG), new Promise((r) => setTimeout(() => r({ stuck: "the page did not answer in 5 s" }), 5000))])) as { up?: boolean };
      console.log(`[tv seats scene ${Date.now() - t0} ms]`, JSON.stringify(d), JSON.stringify(errors), JSON.stringify(consoleErrors.slice(-5)));
      up = d.up === true;
      if (!up) await new Promise((r) => setTimeout(r, 1000));
    }
    expect(up).toBe(true);
  }, 30_000);

  it("Story 17.4: every seat's shop opened by itself, each in its own column in the seats' order; a seat buys with its own controller from its own wallet; B closes each seat's own", async (ctx) => {
    if (!page) return ctx.skip();
    await page.waitForFunction(`document.querySelectorAll('[data-testid="tv-seat-panel"][data-kind="shop"]').length === 4`, undefined, WAIT);
    for (let i = 0; i < 4; i++) truth(i).wallet = 500 + i;
    await page.waitForFunction(`[...document.querySelectorAll('[data-testid="tv-seat-money"]')].map((e) => e.innerText).join() === "$500,$501,$502,$503"`, undefined, WAIT);
    const cols = (await page.evaluate(`[...document.querySelectorAll(".tv-seat-col")].map((c) => { const r = c.firstElementChild.getBoundingClientRect(); return { slot: Number(c.dataset.slot), l: r.left, r: r.right, t: r.top, b: r.bottom, rings: c.querySelectorAll("[data-pad-ring]").length }; })`)) as { slot: number; l: number; r: number; t: number; b: number; rings: number }[];
    expect(cols.map((c) => c.slot)).toEqual([0, 1, 2, 3]);
    for (let i = 0; i < 4; i++) {
      expect(cols[i]!.rings).toBe(1); // each seat has its own ring
      expect(cols[i]!.l).toBeGreaterThanOrEqual(i === 0 ? 0 : cols[i - 1]!.r);
      expect(cols[i]!.r).toBeLessThanOrEqual(VIEW.width);
      expect(cols[i]!.t).toBeGreaterThanOrEqual(0);
      expect(cols[i]!.b).toBeLessThanOrEqual(VIEW.height);
    }
    expect(await run(`return document.querySelectorAll('[data-testid="pad-hints"]').length;`)).toBe(0); // 17.2's single-player strip stays off
    // (the open guard, A mashed from the first moment, is timed on the real server: tools/tv/tvSeatShop.test.ts)
    // seat 3 buys its first card: ▼ ▲ move its ring only, A picks, A again buys from its own wallet
    // (a press held over slow frames repeats after `repeatFirstMs`: CI's browser shard, 5 frames a second, once moved
    // ▼ twice and ▲ once. So: ▼ moves seat 3's ring only, then ▲ until it is back; the list does not wrap)
    const ringsNow = async (): Promise<string[]> => (await page.evaluate(`[0, 1, 2, 3].map((s) => document.querySelector('.tv-seat-col[data-slot="' + s + '"] [data-pad-ring]').dataset.key)`)) as string[];
    await tap(2, 13);
    const moved = await ringsNow();
    expect([moved[0], moved[1], moved[3]]).toEqual(["card:0", "card:0", "card:0"]);
    expect(moved[2]).toMatch(/^card:[1-9]$/);
    for (let i = 0; i < 6 && (await ringsNow())[2] !== "card:0"; i++) await tap(2, 12);
    expect(await ringsNow()).toEqual(["card:0", "card:0", "card:0", "card:0"]);
    await tap(2, 0);
    await page.waitForFunction(`document.querySelectorAll('.tv-seat-col[data-slot="2"] .tv-seat-row--sel').length === 1`, undefined, WAIT);
    expect(truth(2).wallet).toBe(502);
    await tap(2, 0);
    await waitFor("seat 3 paid", () => truth(2).wallet < 502);
    expect([0, 1, 3].map((i) => truth(i).wallet)).toEqual([500, 501, 503]);
    await page.waitForFunction(`document.querySelector('.tv-seat-col[data-slot="2"] [data-testid="tv-seat-status"]').innerText.startsWith("Bought")`, undefined, WAIT);
    for (let i = 0; i < 4; i++) await tap(i, 1);
    await page.waitForFunction(`document.querySelectorAll('[data-testid="tv-seat-panel"]').length === 0 && document.querySelectorAll('[data-testid="tv-seat-line"]').length === 4`, undefined, WAIT);
  }, 30_000);

  it("each survivor follows only its own controller and is drawn where the server has it; each plate prompts in its controller's words", async (ctx) => {
    if (!page) return ctx.skip();
    await until(`[0, 1, 2, 3].every((i) => s.hudModel.tv.seats[i].prompt !== "")`);
    const before = await drawn();
    expect(before.map((d) => d.prompt)).toEqual(["A Ready", "✕ Ready", "A Ready", "✕ Ready"]);
    expect(before.every((d) => d.local)).toBe(true);
    const from = [0, 1, 2, 3].map((s) => ({ x: truth(s).x, y: truth(s).y }));
    // only controller 3 pushes its stick
    await run(`window.__axes(2, 1, 0, 0, 0)`);
    await waitFor("survivor 3 walked 2 m", () => truth(2).x - from[2]!.x > 2);
    await run(`window.__axes(2, 0, 0, 0, 0)`);
    await until(`Math.abs(s.playerViews.get("p2").x - ${"__X__"}) < 10`.replace("__X__", "s.host.world.players.get('p2').x"));
    await new Promise((r) => setTimeout(r, 500));
    for (const s of [0, 1, 3]) expect(Math.hypot(truth(s).x - from[s]!.x, truth(s).y - from[s]!.y)).toBeLessThan(0.01);
    const after = await drawn();
    for (const s of [0, 1, 3]) expect(Math.hypot(after[s]!.x - before[s]!.x, after[s]!.y - before[s]!.y)).toBeLessThan(0.05);
    expect(after[2]!.x - before[2]!.x).toBeGreaterThan(2);
    expect(Math.hypot(after[2]!.x - truth(2).x, after[2]!.y - truth(2).y)).toBeLessThan(0.1); // drawn where the server has it
  }, 30_000);

  it("a wave: each seat's right stick fires its own survivor's weapon and kills", async (ctx) => {
    if (!page) return ctx.skip();
    await new Promise((r) => setTimeout(r, world().balance.controls.pad.build.readyQuietMs + 100)); // 17.4: Ready after the seat's buttons were quiet
    for (let i = 0; i < 4; i++) await tap(i, 0);
    await waitFor("the wave", () => room!.state.phase === "wave");
    const w = world();
    w.waves.paused = true;
    const targets = [0, 1, 2, 3].map((s) => spawnZombie(w, "walker", truth(s).x + 3, truth(s).y, true));
    const ammo = [0, 1, 2, 3].map((s) => truth(s).loadout.slots[0].ammo);
    // seats 1 and 4 fire first: only their weapons fire (the survivors stand in a row: a bullet may reach a neighbour's zombie)
    for (const i of [0, 3]) await run(`window.__axes(${i}, 0, 0, 1, 0)`);
    await waitFor("the first two kills", () => !isZombieAlive(w.zombies, targets[0]!) && !isZombieAlive(w.zombies, targets[3]!));
    expect([1, 2].map((s) => truth(s).loadout.slots[0].ammo)).toEqual([ammo[1], ammo[2]]);
    for (const i of [1, 2]) await run(`window.__axes(${i}, 0, 0, 1, 0)`);
    await waitFor("the other two kills", () => !isZombieAlive(w.zombies, targets[1]!) && !isZombieAlive(w.zombies, targets[2]!));
    for (let i = 0; i < 4; i++) await run(`window.__axes(${i}, 0, 0, 0, 0)`);
  }, 30_000);

  it("a hit rumbles that seat's controller only", async (ctx) => {
    if (!page) return ctx.skip();
    const w = world();
    await run(`window.__rumbled = [0, 0, 0, 0]; window.__pads.forEach((p, i) => (p.vibrationActuator = { playEffect: () => { window.__rumbled[i]++; return Promise.resolve("complete"); } }));`);
    w.debug.godMode = false;
    const z = spawnZombie(w, "walker", truth(1).x + 0.5, truth(1).y, true);
    await page.waitForFunction(`window.__rumbled[1] > 0`, undefined, WAIT);
    w.debug.godMode = true;
    w.zombies.hp[z] = 0.01;
    expect(await page.evaluate(`window.__rumbled`)).toMatchObject([0, expect.any(Number), 0, 0]);
    await run(`window.__axes(1, 0, 0, 1, 0)`);
    await waitFor("that one too", () => !isZombieAlive(w.zombies, z));
    await run(`window.__axes(1, 0, 0, 0, 0)`);
  }, 30_000);

  it("Start opens that seat's own menu on the TV and the others play on", async (ctx) => {
    if (!page) return ctx.skip();
    await tap(3, 9);
    await page.locator('[data-testid="tv-seat-panel"][data-kind="menu"][data-slot="3"]').waitFor({ timeout: 10_000 });
    expect(await page.locator('[data-testid="tv-seat-panel"]').count()).toBe(1);
    expect(await text("tv-seat-panel")).toMatch(/Back to game[\s\S]*Leave the game/);
    // 17.2's single-player strip stays off in the run too; the one ring is this seat's, on its menu's first line (17.4)
    expect(await run(`return document.querySelectorAll('[data-testid="pad-hints"]').length;`)).toBe(0);
    expect(await run(`return [...document.querySelectorAll("[data-pad-ring]")].map((e) => e.dataset.key);`)).toEqual(["Back to game"]);
    const x = [truth(0).x, truth(3).x];
    await run(`window.__axes(0, 1, 0, 0, 0); window.__axes(3, 1, 0, 0, 0);`);
    await waitFor("seat 1 walks on", () => truth(0).x - x[0]! > 1);
    expect(Math.abs(truth(3).x - x[1]!)).toBeLessThan(0.01); // the menu's seat stands still
    await run(`window.__axes(0, 0, 0, 0, 0); window.__axes(3, 0, 0, 0, 0);`);
    await tap(3, 1); // B closes
    await page.waitForFunction(`document.querySelectorAll('[data-testid="tv-seat-panel"]').length === 0`, undefined, WAIT);
  }, 30_000);

  it("an unplugged controller's plate says so and the controller takes its seat back", async (ctx) => {
    if (!page) return ctx.skip();
    // the second controller's battery dies
    await run(`window.__kept = window.__pads[1]; window.__pads[1] = null;`);
    await waitFor("the server holds the seat", () => room!.state.players.get("p1")!.heldUntilTick > 0);
    await until(`s.hudModel.tv.seats[1].state === 5 || s.hudModel.tv.seats[1].local`);
    await page.waitForFunction(`(() => { const hud = window.__game.scene.getScene("Hud"); const texts = []; hud.children.list.forEach((c) => c.text && c.visible && texts.push(c.text)); return texts.some((t) => t.startsWith("Reconnect controller")); })()`, undefined, WAIT);
    expect(room!.members.size).toBe(4);
    await run(`window.__pads[1] = window.__kept;`);
    await waitFor("the seat is back", () => room!.state.players.get("p1")!.heldUntilTick === 0);
    await until(`seats[1].state === "in" && seats[1].slot === 1 && h.tvSurvivors[1].ready && h.tvSurvivors[1].local`);
    const x1 = truth(1).x;
    await run(`window.__axes(1, -1, 0, 0, 0)`);
    await waitFor("it walks again", () => x1 - truth(1).x > 1);
    await run(`window.__axes(1, 0, 0, 0, 0)`);
    expect(errors).toEqual([]);
  }, 30_000);

  describe("the keyboard and mouse hold one seat", () => {
    let kb: any = null;
    let r: RunRoom | null = null;
    const kbErrors: string[] = [];
    afterAll(async () => {
      await kb?.close();
    });

    it("Enter joins and readies, Space starts", async (ctx) => {
      if (!browser) return ctx.skip();
      await page?.close(); // one game drawn at a time (software drawing)
      page = null;
      kb = await browser.newPage({ viewport: VIEW });
      kb.on("pageerror", (e: Error) => kbErrors.push(String(e?.message ?? e)));
      await kb.addInitScript({ content: GAMEPAD_STUB });
      await kb.goto(`http://127.0.0.1:${(web!.httpServer!.address() as { port: number }).port}/tv?fx=low`);
      await kb.locator('[data-testid="tv-code"]').waitFor({ timeout: 25_000 });
      r = game!.colyseus.getRoomById(((await kb.locator('[data-testid="tv-code"]').first().innerText()) as string).trim()) as unknown as RunRoom;
      await kb.keyboard.press("Enter");
      await kb.locator('[data-testid="tv-card"]').waitFor({ timeout: 10_000 }); // Story 17.5b: the seat's card; Backspace (its B) = guest
      await kb.waitForTimeout(CARD_GUARD_MS);
      await kb.keyboard.press("Backspace");
      await waitFor("the keyboard's seat", () => r!.members.size === 1);
      await kb.waitForTimeout(CARD_GUARD_MS);
      expect([...r!.members.values()][0]!.name).toBe("Keyboard");
      await kb.waitForFunction(`document.querySelector('[data-testid="tv-player"]')?.innerText.includes("Enter: ready")`, undefined, WAIT);
      expect(await kb.locator('[data-testid="tv-kb-join"]').count()).toBe(0);
      await kb.keyboard.press("Enter");
      await waitFor("ready", () => r!.state.players.get("p0")?.ready === true);
      await kb.waitForFunction(`document.querySelector('[data-testid="tv-start"]').innerText.includes("Space: start")`, undefined, WAIT);
      await kb.keyboard.press("Space");
      await waitFor("the run", () => r!.controller?.world.run.phase === "build", 20_000);
      r!.controller!.world.debug.godMode = true;
      r!.controller!.world.run.buildTicksLeft = LONG_BUILD_TICKS;
    }, 30_000);

    it("the TV's scene comes up with the keyboard's survivor played here", async (ctx) => {
      if (!kb) return ctx.skip();
      await kb.waitForFunction(`(() => { const g = window.__game; const s = g.scene.isActive("Game") && g.scene.getScene("Game"); return s && s.host.tvSurvivors[0].ready && s.host.tvSurvivors[0].local && s.playerViews.get("p0") && document.querySelectorAll('[data-testid="tv-seat-panel"][data-kind="shop"]').length === 1; })()`, undefined, { ...WAIT, timeout: 28_000 });
    }, 30_000);

    it("Story 17.4: the keyboard seat's shop: the arrows move its ring, the mouse presses its rows", async (ctx) => {
      if (!kb) return ctx.skip();
      const me = r!.controller!.world.players.get("p0")!;
      me.wallet = 700;
      await kb.waitForFunction(`document.querySelector('[data-testid="tv-seat-money"]')?.innerText === "$700"`, undefined, WAIT);
      await new Promise((res) => setTimeout(res, r!.controller!.world.balance.controls.pad.menu.openGuardMs + 100));
      await kb.keyboard.press("ArrowDown");
      await kb.waitForFunction(`document.querySelector("[data-pad-ring]")?.dataset.key === "card:1"`, undefined, WAIT);
      await kb.keyboard.press("ArrowUp");
      await kb.waitForFunction(`document.querySelector("[data-pad-ring]")?.dataset.key === "card:0"`, undefined, WAIT);
      // the mouse is this seat's: a click picks a card, a second one buys it
      await kb.locator('.tv-seat-row[data-key="card:0"]').click();
      await kb.waitForFunction(`document.querySelectorAll(".tv-seat-row--sel").length === 1`, undefined, WAIT);
      expect(me.wallet).toBe(700);
      await kb.locator('.tv-seat-row[data-key="card:0"]').click();
      await waitFor("the keyboard seat paid", () => me.wallet < 700);
      // (re-review RL1: the shop's answer starts the open guard again, for the mouse too)
      await new Promise((res) => setTimeout(res, r!.controller!.world.balance.controls.pad.menu.openGuardMs + 150));
      await kb.locator('.tv-seat-row[data-key="close"]').click();
      await kb.waitForFunction(`document.querySelectorAll('[data-testid="tv-seat-panel"]').length === 0`, undefined, WAIT);
      await kb.waitForFunction(`window.__game.scene.getScene("Game").hudModel.tv.seats[0].prompt === "Enter: Ready"`, undefined, WAIT);
    }, 30_000);

    it("the keys walk, the mouse aims and fires through its own view, Esc opens its menu, Enter readies", async (ctx) => {
      if (!kb) return ctx.skip();
      const me = r!.controller!.world.players.get("p0")!;
      // the keys walk
      const x = me.x;
      await kb.keyboard.down("KeyD");
      await waitFor("walked 2 m right", () => me.x - x > 2);
      await kb.keyboard.up("KeyD");
      // the mouse aims: at a point up and left of where the survivor is drawn on the screen, and fires there
      const at = (await kb.evaluate(`(() => { const s = window.__game.scene.getScene("Game"); const v = s.playerViews.get("p0"); const c = s.cameras.main; const k = window.__game.canvas.getBoundingClientRect().width / window.__game.canvas.width; return { x: (v.x - c.worldView.x) * c.zoom * k, y: (v.y - c.worldView.y) * c.zoom * k }; })()`)) as { x: number; y: number };
      const ammo = me.loadout.slots[0].ammo;
      await kb.mouse.move(at.x - 120, at.y - 120, { steps: 4 });
      await kb.mouse.down();
      await waitFor("fired", () => me.loadout.slots[0].ammo < ammo);
      await kb.mouse.up();
      expect(me.lastAimX).toBeLessThan(-0.5);
      expect(me.lastAimY).toBeLessThan(-0.5);
      // Esc is its menu; Enter readies between waves
      await kb.keyboard.press("Escape");
      await kb.locator('[data-testid="tv-seat-panel"][data-kind="menu"][data-slot="0"]').waitFor({ timeout: 10_000 });
      expect(await kb.locator(".in-run-menu").count()).toBe(0); // the seat's menu, not the page's
      await kb.keyboard.press("Escape");
      await kb.waitForFunction(`document.querySelectorAll('[data-testid="tv-seat-panel"]').length === 0`, undefined, WAIT);
      await new Promise((res) => setTimeout(res, r!.controller!.world.balance.controls.pad.build.readyQuietMs + 100)); // 17.4: Ready after a quiet moment
      await kb.keyboard.press("Enter");
      await waitFor("the wave", () => r!.state.phase === "wave");
      expect(kbErrors).toEqual([]);
    }, 30_000);
  });
});
