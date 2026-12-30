/* eslint-disable @typescript-eslint/no-explicit-any -- the page's own globals */
/**
 * Story 17.4: stills of each seat's own shop, building and menu on the TV, and of Results with the seats' cards
 * (Chromium, stubbed `navigator.getGamepads`, a real server).
 *
 *   npx tsx tools/tv/tvSeatPanelsStills.ts [out=docs/controllers/stills-17-4]
 *
 * shop-<n>-seats (720p, n = 1–4) and shop-4-seats-1080: the shops that open by themselves when a build phase starts;
 * build-mixed: a seat carrying a building, a seat buying, a seat by its building, a seat's menu; build-lines: the seats'
 * lines with every panel closed; results-4-seats; lobby-host: the host seat's ◀ ▶ and Y.
 */
import { downPlayer } from "@topdown/shared";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { createServer } from "vite";
import type { RunRoom } from "../../apps/server/src/rooms/RunRoom";
import { bootTestServer } from "../../apps/server/src/test/bootTestServer";
import { GAMEPAD_STUB } from "../checks/gamepadStub";

const OUT = resolve(process.argv[2] ?? "docs/controllers/stills-17-4");
const CLIENT = resolve(import.meta.dirname, "../../apps/client");
const IDS = ["Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)", "DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)"];
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const A = 0;
const B = 1;
const START = 9;
const UP = 12;
const DOWN = 13;
const RIGHT = 15;

/** Mock for the pick page (cover-b): plate-wide columns, each over its own plate. Not game CSS. */
const COVER_B = `/* cover-b-mock */
.tv-seat-cols { display: block !important; }
.tv-seat-col { position: absolute; bottom: 0; max-height: 100%; width: calc(var(--tvu) * 318); }
.tv-seat-col[data-slot="0"] { left: 0; }
.tv-seat-col[data-slot="1"] { left: calc(var(--tvu) * 329); }
.tv-seat-col[data-slot="2"] { right: calc(var(--tvu) * 329); }
.tv-seat-col[data-slot="3"] { right: 0; }
.tv-seat-panel, .tv-seat-line { max-width: none !important; }`;

async function main(): Promise<void> {
  mkdirSync(OUT, { recursive: true });
  const { chromium } = createRequire(import.meta.url)("playwright") as { chromium: { launch(o: object): Promise<any> } };
  const game = await bootTestServer();
  const web = await createServer({ root: CLIENT, configFile: join(CLIENT, "vite.config.ts"), logLevel: "error", server: { host: "127.0.0.1", port: 0, hmr: false, proxy: { "/api": { target: `http://127.0.0.1:${game.port}`, ws: true, rewrite: (p: string) => p.replace(/^\/api/, "") } } } });
  await web.listen();
  const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });

  /** A TV page with `n` seats in the first build phase, every shop open. */
  const open = async (n: number, width: number, height: number, lobbyShot = ""): Promise<{ page: any; room: RunRoom; shot(name: string): Promise<void>; tap(i: number, b: number): Promise<void> }> => {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
    await page.addInitScript({ content: GAMEPAD_STUB });
    await page.goto(`http://127.0.0.1:${(web.httpServer!.address() as { port: number }).port}/tv?fx=low`);
    await page.locator('[data-testid="tv-code"]').waitFor({ timeout: 60_000 });
    const code = ((await page.locator('[data-testid="tv-code"]').innerText()) as string).trim();
    const room = game.colyseus.getRoomById(code) as unknown as RunRoom;
    const shot = async (name: string): Promise<void> => {
      await sleep(600);
      await page.screenshot({ path: join(OUT, `${name}.png`) });
      process.stdout.write(`${name}.png\n`);
    };
    const tap = async (i: number, b: number): Promise<void> => {
      await page.evaluate(`window.__btn(${i}, ${b}, true)`);
      await sleep(120);
      await page.evaluate(`window.__btn(${i}, ${b}, false)`);
      await sleep(120);
    };
    for (let i = 0; i < n; i++) {
      await page.evaluate(`window.__pad(${i}, ${JSON.stringify(IDS[i % 2])})`);
      // Story 17.5b: A opens the seat's card (who are you?); B on it = play as a guest
      await tap(i, A);
      await sleep(500);
      if (lobbyShot !== "" && i === n - 1) await shot(`${lobbyShot}-card`);
      await tap(i, B);
      await sleep(500);
    }
    if (lobbyShot !== "") await shot(lobbyShot);
    for (let i = 0; i < n; i++) await tap(i, A);
    await sleep(300);
    await tap(0, START);
    while (room.controller?.world.run.phase !== "build") await sleep(100);
    const w = room.controller!.world;
    w.run.buildTicksLeft = 20 * 600;
    w.debug.godMode = true;
    for (let i = 0; i < n; i++) w.players.get(`p${i}`)!.wallet = [320, 180, 640, 95][i] as number;
    await page.waitForFunction(`(() => { const g = window.__game; const s = g.scene.isActive("Game") && g.scene.getScene("Game"); return s && s.host.tvSurvivors[${n - 1}].ready && document.querySelectorAll('[data-testid="tv-seat-panel"]').length === ${n}; })()`, undefined, { timeout: 90_000 });
    await sleep(1500);
    return { page, room, shot, tap };
  };

  for (const n of [1, 2, 3]) {
    const t = await open(n, 1280, 720);
    if (n === 2) {
      await t.tap(1, DOWN);
      await t.tap(1, A); // a picked card: "Buy for …"
    }
    await t.shot(`shop-${n}-seats`);
    await t.page.close();
  }
  {
    const t = await open(4, 1920, 1080);
    await t.tap(2, DOWN);
    await t.tap(2, DOWN);
    await t.shot("shop-4-seats-1080");
    const w4 = t.room.controller!.world;
    w4.debug.godMode = false;
    for (const p of w4.players.values()) downPlayer(w4, p);
    while (t.room.state.phase !== "results") await sleep(100);
    await t.page.locator('[data-testid="tv-results-seats"]').waitFor({ timeout: 60_000 });
    await t.tap(0, A); // skips the dawn
    await sleep(1500);
    await t.shot("results-4-seats-1080");
    await t.page.close();
  }
  const t = await open(4, 1280, 720, "lobby-host");
  const w = t.room.controller!.world;
  await t.tap(1, DOWN);
  await t.shot("shop-4-seats");
  // the review's worst case (M5): seat 1 closes its shop and takes a tile; the others keep their shops
  await t.tap(0, B);
  await t.tap(0, RIGHT);
  await sleep(500);
  await t.shot("cover-a");
  // mock B (not in the game): every column as wide as its plate and over it
  await t.page.addStyleTag({ content: COVER_B });
  await sleep(300);
  await t.shot("cover-b");
  await t.page.evaluate(`document.querySelectorAll("style").forEach((s) => { if (s.textContent.includes("cover-b-mock")) s.remove(); })`);
  // mock C (not in the game): while seat 1 carries, the others' shops shrink to their line
  await t.page.evaluate(`(async () => {
    const s = (await import("/src/net/tvSeats.ts")).tvSeats;
    const real = s.snapshot;
    window.__realPublish = s.publish;
    s.publish = () => {};
    s.snapshot = { ...real, seats: real.seats.map((x, i) => (i === 0 ? x : { ...x, panel: null, ring: "", money: x.panel ? x.panel.wallet : x.money, line: "Shop", hint: "back when Player 1 has built" })) };
    for (const l of s.listeners) l(s.snapshot);
  })()`);
  await sleep(300);
  await t.shot("cover-c");
  await t.page.evaluate(`(async () => { const s = (await import("/src/net/tvSeats.ts")).tvSeats; s.publish = window.__realPublish; s.dirty = true; })()`);
  await sleep(300);
  await t.tap(0, B);
  await t.tap(0, UP);
  await sleep(700);
  // seat 1 carries a building; seat 2 buys; seat 3 stands by its building; seat 4's menu
  await t.tap(0, B);
  await t.tap(0, RIGHT);
  await t.page.evaluate(`window.__axes(0, -1, 0, 0, 0)`);
  await sleep(500);
  await t.page.evaluate(`window.__axes(0, 0, 0, 0, 0)`);
  await t.tap(1, A);
  await t.tap(1, A);
  await t.tap(2, B);
  await t.tap(2, RIGHT);
  await t.page.evaluate(`window.__axes(2, 0, 1, 0, 0)`);
  await sleep(500);
  await t.page.evaluate(`window.__axes(2, 0, 0, 0, 0)`);
  await sleep(500);
  await t.tap(2, A);
  await sleep(500);
  await t.tap(2, B);
  await t.tap(2, DOWN);
  await t.tap(3, START);
  await t.shot("build-mixed");
  await t.tap(1, B);
  await t.tap(2, B);
  await t.tap(3, START);
  await t.tap(1, RIGHT);
  await t.tap(1, RIGHT);
  await t.shot("build-lines");
  await t.tap(0, B);
  await t.tap(1, B);
  await t.tap(3, UP);
  await sleep(300);
  // the team is wiped: Results, with a card per seat
  w.debug.godMode = false;
  for (const p of w.players.values()) downPlayer(w, p);
  while (t.room.state.phase !== "results") await sleep(100);
  await t.page.locator('[data-testid="tv-results-seats"]').waitFor({ timeout: 60_000 });
  await t.tap(0, A); // skips the dawn
  await sleep(1500);
  await t.shot("results-4-seats");
  await browser.close();
  await web.close();
  await game.colyseus.shutdown();
  process.exit(0);
}

void main();
