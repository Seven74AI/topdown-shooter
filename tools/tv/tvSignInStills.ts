/* eslint-disable @typescript-eslint/no-explicit-any -- the page's own globals */
/**
 * Story 17.5b: stills of "sign in on the TV with your phone" on the TV page (Chromium, stubbed controllers, a real
 * server with accounts; the "phone" is this script calling the phone's routes with an account's cookie).
 *
 *   npx tsx tools/tv/tvSignInStills.ts [out=docs/controllers/stills-17-5b]
 */
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { skipWave } from "@topdown/shared";
import { createServer } from "vite";
import { accountsRepo } from "../../apps/server/src/db/accountsRepo";
import { openPglite } from "../../apps/server/src/db/client";
import { hashGuestToken } from "../../apps/server/src/run/lobby";
import { mintGuestToken } from "../../apps/server/src/auth/guestSession";
import type { RunRoom } from "../../apps/server/src/rooms/RunRoom";
import { bootTestServer } from "../../apps/server/src/test/bootTestServer";
import { GAMEPAD_STUB } from "../checks/gamepadStub";

const OUT = resolve(process.argv[2] ?? "docs/controllers/stills-17-5b");
const CLIENT = resolve(import.meta.dirname, "../../apps/client");
const IDS = ["Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)", "DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)"];
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const HD = { width: 1280, height: 720 };
const FULL_HD = { width: 1920, height: 1080 };

async function main(): Promise<void> {
  mkdirSync(OUT, { recursive: true });
  const { chromium } = createRequire(import.meta.url)("playwright") as { chromium: { launch(o: object): Promise<any> } };
  const database = openPglite();
  const game = await bootTestServer({ database, sessionSecret: "stills-secret-".padEnd(48, "s") });
  const web = await createServer({ root: CLIENT, configFile: join(CLIENT, "vite.config.ts"), logLevel: "error", server: { host: "127.0.0.1", port: 0, hmr: false, proxy: { "/api": { target: `http://127.0.0.1:${game.port}`, ws: true, rewrite: (p: string) => p.replace(/^\/api/, "") } } } });
  await web.listen();
  const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await browser.newPage({ viewport: HD, deviceScaleFactor: 1 });
  await page.addInitScript({ content: GAMEPAD_STUB });
  await page.goto(`http://127.0.0.1:${(web.httpServer!.address() as { port: number }).port}/tv`);
  await page.locator('[data-testid="tv-code"]').waitFor({ timeout: 60_000 });
  const code = ((await page.locator('[data-testid="tv-code"]').innerText()) as string).trim();
  const room = game.colyseus.getRoomById(code) as unknown as RunRoom;

  /** A phone that is signed in as `username`. */
  const phone = async (username: string): Promise<string> => {
    const token = mintGuestToken();
    const a = await accountsRepo(database).createGuest(hashGuestToken(token), "");
    await accountsRepo(database).setCredentials(a.id, { username, passwordHash: "p", recoveryCodeHash: "r" });
    return token;
  };
  const call = async (cookie: string, path: string, body: unknown): Promise<any> => {
    const res = await fetch(`http://127.0.0.1:${game.port}${path}`, { method: "POST", headers: { "content-type": "application/json", cookie: `__Host-tdg=${cookie}` }, body: JSON.stringify(body) });
    return res.json();
  };
  /** The phone types the code a card (or a claim line) shows, and says yes. */
  const typeCode = async (cookie: string, shown: string, remember: boolean): Promise<void> => {
    const found = await call(cookie, "/account/tv/find", { code: shown.replace(/\D/g, "") });
    const said = await call(cookie, found.kind === "claim" ? "/account/tv/accept" : "/account/tv/approve", found.kind === "claim" ? { ticketId: found.ticketId } : { ticketId: found.ticketId, remember });
    if (said?.ok !== true) throw new Error(`the phone was refused: ${JSON.stringify(found)} ${JSON.stringify(said)}`);
  };
  const cardCode = (chair: number): Promise<string> => page.locator(`[data-testid="tv-card"][data-chair="${chair}"] [data-testid="tv-card-code"]`).innerText();
  const shot = async (name: string): Promise<void> => {
    await sleep(700);
    await page.screenshot({ path: join(OUT, `${name}.png`) });
    process.stdout.write(`${name}.png\n`);
  };
  const tap = async (i: number, b: number): Promise<void> => {
    await sleep(500); // (longer than a card's guard: 0.4 s)
    await page.evaluate(`window.__btn(${i}, ${b}, true)`);
    await sleep(120);
    await page.evaluate(`window.__btn(${i}, ${b}, false)`);
    await sleep(120);
  };
  const seats = (n: number): Promise<unknown> => page.waitForFunction(`document.querySelectorAll('[data-testid="tv-player"]').length === ${n}`, undefined, { timeout: 20_000 });

  for (let i = 0; i < 4; i++) await page.evaluate(`window.__pad(${i}, ${JSON.stringify(IDS[i % 2])})`);
  await tap(0, 0);
  await page.locator('[data-testid="tv-card-code"]').waitFor({ timeout: 20_000 });
  await shot("01-one-card-720p");
  for (const i of [1, 2, 3]) await tap(i, 0);
  await page.waitForFunction(`document.querySelectorAll('[data-testid="tv-card-code"]').length === 4`, undefined, { timeout: 20_000 });
  await shot("02-four-cards-720p");
  await page.setViewportSize(FULL_HD);
  await shot("03-four-cards-1080p");
  await page.setViewportSize(HD);

  // two phones sign in (and tick "remember me on this TV"), two play as guests
  const mia = await phone("mia");
  const leo = await phone("leo_the_tank");
  await typeCode(mia, await cardCode(0), true);
  await seats(1);
  await typeCode(leo, await cardCode(1), true);
  await seats(2);
  await shot("04-two-signed-in-two-cards-720p");
  await tap(2, 1); // B: guest
  await seats(3);
  await tap(3, 1);
  await seats(4);
  await shot("05-all-seated-720p");

  // next time: the TV remembers mia and leo
  await tap(0, 1); // seat 1 leaves the lobby
  await seats(3);
  await tap(0, 0);
  await page.locator('[data-testid="tv-card-list"]').waitFor({ timeout: 20_000 });
  await shot("06-remembered-names-720p");
  await tap(0, 12); // ▲ twice: from "Guest" to "mia"
  await tap(0, 12);
  await tap(0, 2); // X: forget me?
  await shot("07-forget-confirm-720p");
  await tap(0, 1); // keep
  await tap(0, 12); // (the list opens on "Guest" again)
  await tap(0, 12);
  await tap(0, 0); // A on the name: play as mia
  await seats(4);

  // a run, then Results: each guest seat shows its code once
  for (let i = 0; i < 4; i++) await tap(i, 0);
  await tap(1, 9); // the host's Start (leo: the longest in the room)
  for (let i = 0; i < 4 && !room.controller; i++) await tap(i, 9);
  for (let t = 0; room.controller?.world.run.phase !== "build"; t++) {
    if (t > 300) throw new Error(`the run did not start: ${JSON.stringify(await page.evaluate(`(async () => (await import("/src/net/tvSeats.ts")).tvSeats.get())()`))} ${JSON.stringify([...room.state.players.values()].map((p) => [p.name, p.ready]))}`);
    await sleep(100);
  }
  await page.waitForFunction(`(() => { const g = window.__game; const s = g.scene.isActive("Game") && g.scene.getScene("Game"); return s && s.host && s.host.tvSurvivors[3] && s.host.tvSurvivors[3].ready; })()`, undefined, { timeout: 60_000 });
  const world = room.controller!.world;
  world.debug.godMode = true;
  for (let i = 0; i < 4; i++) await tap(i, 0); // ready: wave 1
  const phase = (): string => world.run.phase;
  while (phase() !== "wave") await sleep(100);
  skipWave(world); // a cleared wave: the run pays
  while (phase() !== "build") await sleep(100);
  world.players.forEach((p) => Object.assign(p, { earned: 1840 }));
  await sleep(1500);
  (room as unknown as { endRun(c: unknown, wave: number): void }).endRun(room.controller, 6);
  await page.locator('[data-testid="tv-claim-code"]').first().waitFor({ timeout: 30_000 });
  await sleep(5000);
  await shot("08-results-guest-codes-720p");
  await page.setViewportSize(FULL_HD);
  await shot("09-results-guest-codes-1080p");
  await page.setViewportSize(HD);
  await typeCode(await phone("nora"), await page.locator('[data-testid="tv-claim-code"]').first().innerText(), false);
  await page.locator('[data-testid="tv-claim"][data-state="saved"]').waitFor({ timeout: 20_000 });
  await shot("10-results-saved-720p");

  await browser.close();
  await web.close();
  await game.colyseus.shutdown();
  process.exit(0);
}

main().catch((e: unknown) => {
  process.stderr.write(`${String(e)}\n`);
  process.exit(1);
});
