/* eslint-disable @typescript-eslint/no-explicit-any -- the page's own globals */
/**
 * Story 17.3: stills of the TV page with controller seats (Chromium, stubbed `navigator.getGamepads`, a real server).
 *
 *   npx tsx tools/tv/tvSeatsStills.ts [out=docs/controllers/stills-17-3]
 *
 * lobby-empty, lobby-4-seats, run-build (each plate's own prompt), run-menu-lost (one seat's menu, one controller gone).
 */
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { createServer } from "vite";
import type { RunRoom } from "../../apps/server/src/rooms/RunRoom";
import { bootTestServer } from "../../apps/server/src/test/bootTestServer";
import { GAMEPAD_STUB } from "../checks/gamepadStub";

const OUT = resolve(process.argv[2] ?? "docs/controllers/stills-17-3");
const CLIENT = resolve(import.meta.dirname, "../../apps/client");
const IDS = ["Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)", "DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)"];
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

async function main(): Promise<void> {
  mkdirSync(OUT, { recursive: true });
  const { chromium } = createRequire(import.meta.url)("playwright") as { chromium: { launch(o: object): Promise<any> } };
  const game = await bootTestServer();
  const web = await createServer({ root: CLIENT, configFile: join(CLIENT, "vite.config.ts"), logLevel: "error", server: { host: "127.0.0.1", port: 0, hmr: false, proxy: { "/api": { target: `http://127.0.0.1:${game.port}`, ws: true, rewrite: (p: string) => p.replace(/^\/api/, "") } } } });
  await web.listen();
  const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 }); // 1280 × 720 stills (kept small in the repo)
  await page.addInitScript({ content: GAMEPAD_STUB });
  await page.goto(`http://127.0.0.1:${(web.httpServer!.address() as { port: number }).port}/tv`);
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
  await shot("lobby-empty");
  for (let i = 0; i < 4; i++) {
    await page.evaluate(`window.__pad(${i}, ${JSON.stringify(IDS[i % 2])})`);
    await tap(i, 0);
    await sleep(500); // Story 17.5b: the seat's card (who are you?), then B = guest, after the card's guard (0.4 s)
    await tap(i, 1);
    await sleep(600);
  }
  for (const i of [0, 2]) await tap(i, 0); // two are ready
  await shot("lobby-4-seats");
  for (const i of [1, 3]) await tap(i, 0);
  await sleep(300);
  await tap(0, 9);
  while (room.controller?.world.run.phase !== "build") await sleep(100);
  await page.waitForFunction(`(() => { const g = window.__game; const s = g.scene.isActive("Game") && g.scene.getScene("Game"); return s && s.splitCams && s.host.tvSurvivors[3].ready; })()`, undefined, { timeout: 60_000 });
  await sleep(2500);
  await page.evaluate(`window.__axes(0, -1, -0.4, 0, 0); window.__axes(3, 1, 0.5, 0, 0);`); // two walk apart: the screen splits
  await sleep(2500);
  await page.evaluate(`window.__axes(0, 0, 0, 0, 0); window.__axes(3, 0, 0, 0, 0);`);
  await tap(2, 0); // one is ready
  await shot("run-build");
  await tap(3, 9); // seat 4's menu
  await page.evaluate(`window.__pads[1] = null`); // seat 2's controller is gone
  while (room.state.players.get("p1")!.heldUntilTick === 0) await sleep(100);
  await shot("run-menu-lost");
  await browser.close();
  await web.close();
  await game.colyseus.shutdown();
  process.exit(0);
}

void main();
