/* eslint-disable @typescript-eslint/no-explicit-any -- the page's own globals */
/**
 * Stories 16.4 + 16.5: the real TV page in Chromium with four scripted seats on a real server, a run just started. Used by
 * `tvBrowser.ts`, `tvEffects.ts` and `tvDisplay.ts`. Story 17.6: a TV room takes only the TV's own seats, so each scripted
 * player joins as one (`seat` = the TV page's guest token); the page draws them from the server's states, like teammates.
 * `openTvLobby`: the page alone in its lobby (`tvSound.ts`, `tvSurvivors.ts`).
 */
import { Client, type Room } from "@colyseus/sdk";
import { C2S, BYTES, DOWNTOWN_MAP, INPUT_BYTES, NET_PROTOCOL_VERSION, NEUTRAL_INPUT, VIEW_TICK_SCALE, changeDecayStage, encodeInput, setForcedBlackout, type RunStateView, type World } from "@topdown/shared";
import { randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { createRequire } from "node:module";
import { createServer } from "vite";
import { serverBalance, type RunRoom } from "../../apps/server/src/rooms/RunRoom";
import { bootTestServer } from "../../apps/server/src/test/bootTestServer";
import type { Database } from "../../apps/server/src/db/client";
import { SAVE_SECRET } from "../../apps/server/src/test/saveKit";
import { until } from "./tvSeatsRig";

/** The places of the four, by how many views they make. */
export const SCENES = {
  "1 view": [[22, 16], [25, 16], [23, 18], [26, 14]],
  "1 wide view": [[9, 10], [38, 12], [24, 21], [22, 9]],
  "2 views": [[5, 7], [7, 6], [42, 25], [43, 23]],
  "3 views": [[5, 6], [43, 7], [24, 28], [26, 28]],
  "4 views": [[4, 5], [44, 5], [5, 28], [43, 27]],
} satisfies Record<string, [number, number][]>;

export interface StageOpts {
  size?: { width: number; height: number };
  /** Who plays (4 at most). */
  names?: readonly string[];
  /** The page with everyone in the lobby and ready, before the start. */
  lobby?: (page: any) => Promise<void>;
}

/** `dark`: a blackout from the start. `out`: where the pictures go. */
export async function openTvStage(out: string, stage: number, style: string, dark: boolean, opts: StageOpts = {}) {
  const names = opts.names ?? ["Ana", "Bo", "Cy", "Di"];
  process.env.DEV_NO_WAVES = "1";
  mkdirSync(out, { recursive: true });
  const { chromium } = createRequire(import.meta.url)("playwright") as { chromium: { launch(o: object): Promise<any> } }; // the preinstalled one
  const { colyseus, port } = await bootTestServer();
  const root = resolve(import.meta.dirname, "../../apps/client");
  const web = await createServer({
    root,
    configFile: resolve(root, "vite.config.ts"),
    logLevel: "error",
    cacheDir: resolve(out, `.vite-${stage}-${style}-${dark}-${opts.size?.height ?? 720}-${names.length}`),
    server: { port: 5300 + Math.floor(Math.random() * 500), hmr: false, proxy: { "/api": { target: `http://127.0.0.1:${port}`, ws: true, rewrite: (p: string) => p.replace(/^\/api/, "") } } },
  });
  await web.listen();
  const url = `http://127.0.0.1:${(web.httpServer!.address() as { port: number }).port}`;
  const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await browser.newPage({ viewport: opts.size ?? { width: 1280, height: 720 } });
  const errors: string[] = [];
  page.on("pageerror", (e: Error) => errors.push(e.message));
  await page.addInitScript("window.__name = (f) => f"); // the transpiler's helper, in the functions passed to the page
  await page.goto(`${url}/tv`);
  const code = page.locator('[data-testid="tv-code"]');
  await code.waitFor({ timeout: 60_000 });
  const roomId = ((await code.textContent()) as string).trim();
  if (style === "straight") await page.click('[data-testid="tv-split"]');
  const kept = await page.evaluate(() => (globalThis as any).localStorage.getItem("topdown.tv.split"));
  if (stage === 1) await page.screenshot({ path: `${out}/lobby-${style}.png` });

  const phones: Room<unknown, RunStateView>[] = [];
  for (let i = 0; i < names.length; i++) {
    const room = await new Client(`http://127.0.0.1:${port}`).joinById<RunStateView>(roomId, {
      intent: "join", name: names[i], balanceVersion: serverBalance.version, mapVersion: DOWNTOWN_MAP.version, netProtocolVersion: NET_PROTOCOL_VERSION, guestToken: randomBytes(16).toString("hex"), seat: await tvSeatToken(page),
    });
    room.onMessage("*", () => {});
    room.send(C2S.LOBBY_SET_READY, { ready: true });
    phones.push(room);
  }
  const server = colyseus.getRoomById(roomId) as unknown as RunRoom;
  await until("everyone ready", () => [...server.members.values()].every((m) => server.state.players.get(m.playerId)?.ready === true));
  await opts.lobby?.(page);
  phones[0]!.send(C2S.RUN_START, {});
  await until("the run", () => server.controller?.world.run.phase === "build", 20_000);
  const world: World = server.controller!.world;
  world.debug.godMode = true;
  if (stage > 1) changeDecayStage(world, stage);
  if (dark) setForcedBlackout(world, 10); // the darkest: every light stamped
  const sticks = phones.map(() => ({ ...NEUTRAL_INPUT }));
  phones.forEach((room, i) => {
    const bytes = new Uint8Array(INPUT_BYTES);
    setInterval(() => {
      const s = sticks[i]!;
      s.seq++;
      s.viewTick = room.state.tick * VIEW_TICK_SCALE;
      encodeInput(s, bytes);
      room.sendBytes(BYTES.INPUT, bytes);
    }, 50);
  });
  await page.waitForFunction(() => (globalThis as any).__game?.scene.getScene("Game")?.splitCams, null, { timeout: 60_000 });
  await page.waitForTimeout(3000);


  const put = (at: readonly (readonly [number, number])[]): void =>
    at.forEach(([x, y], i) => {
      const p = world.players.get(`p${i}`);
      if (!p) return;
      p.x = p.prevX = x;
      p.y = p.prevY = y;
    });
  // this container is slow: the pictures and the costs are those of the full quality
  await page.evaluate(() => ((globalThis as any).__game.scene.getScene("Game").tvQuality.frame = () => false));
  return { page, browser, server, phones, world, sticks, put, errors, kept };
}

/** Story 17.6: what a scripted seat sends as `seat`: the TV page's own guest token. */
export async function tvSeatToken(tv: any): Promise<string> {
  return (await tv.evaluate(() => (globalThis as any).localStorage.getItem("topdown.guestToken"))) as string;
}

/** The code on the TV. */
export async function tvCode(tv: any): Promise<string> {
  const codeEl = tv.locator('[data-testid="tv-code"]');
  await codeEl.waitFor({ timeout: 60_000 });
  return ((await codeEl.textContent()) as string).trim();
}

/** The real `/tv` page alone in its lobby on a real server. `database`: runs are saved in it. `browserArgs`: e.g. an autoplay rule. */
export async function openTvLobby(out: string, database?: Database, browserArgs: readonly string[] = []) {
  mkdirSync(out, { recursive: true });
  const { chromium } = createRequire(import.meta.url)("playwright") as { chromium: { launch(o: object): Promise<any> } };
  const { colyseus, port } = await bootTestServer(database ? { database, sessionSecret: SAVE_SECRET, checkTicketRows: false } : {});
  const root = resolve(import.meta.dirname, "../../apps/client");
  const web = await createServer({
    root,
    configFile: resolve(root, "vite.config.ts"),
    logLevel: "error",
    cacheDir: resolve(out, ".vite"),
    server: { port: 5900 + Math.floor(Math.random() * 90), hmr: false, proxy: { "/api": { target: `http://127.0.0.1:${port}`, ws: true, rewrite: (p: string) => p.replace(/^\/api/, "") } } },
  });
  await web.listen();
  const url = `http://127.0.0.1:${(web.httpServer!.address() as { port: number }).port}`;
  const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", ...browserArgs] });
  const errors: string[] = [];
  const tv = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  tv.on("pageerror", (e: Error) => errors.push(`tv: ${e.message}`));
  await tv.addInitScript("window.__name = (f) => f");
  await tv.goto(`${url}/tv`);
  const code = await tvCode(tv);
  const room = (c: string): RunRoom => colyseus.getRoomById(c) as unknown as RunRoom;
  return { tv, errors, code, serverUrl: `http://127.0.0.1:${port}`, room, seatToken: await tvSeatToken(tv), stopServer: () => colyseus.shutdown(), close: () => browser.close() as Promise<void> };
}
