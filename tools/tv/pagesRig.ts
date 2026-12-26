/* eslint-disable @typescript-eslint/no-explicit-any -- the page's own globals */
/** The real TV page and real controller pages (`/j/<code>`, touch events only) in Chromium on one real server, in a build phase. */
import type { World } from "@topdown/shared";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { createServer } from "vite";
import type { Database } from "../../apps/server/src/db/client";
import type { RunRoom } from "../../apps/server/src/rooms/RunRoom";
import { bootTestServer } from "../../apps/server/src/test/bootTestServer";
import { SAVE_SECRET } from "../../apps/server/src/test/saveKit";
import { until } from "./tvRig";

export interface Pad {
  page: any;
  /** Fingers that are down, by id. */
  fingers: Map<number, { x: number; y: number }>;
  touch(id: number, at: { x: number; y: number } | null): Promise<void>;
  box(id: string): Promise<{ x: number; y: number }>;
}

export interface Pages {
  tv: any;
  pads: Pad[];
  world: World;
  errors: string[];
  close(): Promise<void>;
}

/** The pages in the lobby (Story 16.8). */
export interface LobbyPages extends Omit<Pages, "world"> {
  code: string;
  /** The city, street and effect pictures each page asked for ("Bo: streetProps.webp"). */
  pictures: string[];
  /** The page goes to that room's join link and joins with the name it knows. */
  rejoin(pad: Pad, code: string): Promise<void>;
  /** The game server itself (scripted phones join there). */
  serverUrl: string;
  /** A room by its code (the one the pages are in now can be another than the first). */
  room(code: string): RunRoom;
  /** Another device's page on that path. */
  open(who: string, path: string, options: object): Promise<any>;
  /** A phone that opened the join link and is in the lobby. */
  phone(name: string, code: string, viewport: { width: number; height: number }): Promise<Pad>;
  /** Stops the game server as a deploy does. */
  stopServer(): Promise<void>;
}

/** `out`: the pictures' folder; `phones`: each phone's size, their names from `names`. `database`: runs are saved in it. `browserArgs`: e.g. an autoplay rule. */
export async function openLobby(out: string, phones: readonly { width: number; height: number }[], names: readonly string[] = ["Ana", "Bo", "Cy", "Di"], database?: Database, browserArgs: readonly string[] = []): Promise<LobbyPages> {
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
  const pictures: string[] = [];
  const open = async (who: string, path: string, options: object): Promise<any> => {
    const page = await (await browser.newContext(options)).newPage(); // a device of its own
    page.on("request", (r: any) => {
      const file = /([^/?]+\.webp)(\?|$)/.exec(r.url());
      if (file && r.resourceType() !== "script") pictures.push(`${who}: ${file[1]}`);
    });
    page.on("pageerror", (e: Error) => errors.push(`${who}: ${e.message}`));
    await page.addInitScript("window.__name = (f) => f");
    await page.goto(url + path);
    return page;
  };
  const phone = async (name: string, code: string, viewport: { width: number; height: number }): Promise<Pad> => {
    const page = await open(name, `/j/${code}`, { viewport, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    await page.waitForSelector("#start-name", { timeout: 60_000 });
    await page.fill("#start-name", name);
    await page.locator('button[type="submit"]').first().tap();
    await page.waitForSelector(".lobby__leave", { timeout: 20_000 });
    const cdp = await page.context().newCDPSession(page);
    const fingers = new Map<number, { x: number; y: number }>();
    return {
      page,
      fingers,
      touch: async (id, at) => {
        const isNew = at !== null && !fingers.has(id);
        if (at) fingers.set(id, at);
        else fingers.delete(id);
        await cdp.send("Input.dispatchTouchEvent", { type: at === null ? "touchEnd" : isNew ? "touchStart" : "touchMove", touchPoints: [...fingers].map(([i, p]) => ({ ...p, id: i })) });
      },
      box: async (id) => {
        const r = await page.locator(`[data-testid="${id}"]`).boundingBox();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      },
    };
  };
  const rejoin = async ({ page }: Pad, code: string): Promise<void> => {
    await page.goto(`${url}/j/${code}`);
    await page.waitForSelector("#start-name", { timeout: 60_000 });
    await page.locator('button[type="submit"]').first().tap();
    await page.waitForSelector(".lobby__leave", { timeout: 20_000 });
  };
  const tv = await open("tv", "/tv", { viewport: { width: 1280, height: 720 } });
  const code = await tvCode(tv);
  const pads: Pad[] = [];
  for (const [i, viewport] of phones.entries()) pads.push(await phone(names[i]!, code, viewport));
  const room = (c: string): RunRoom => colyseus.getRoomById(c) as unknown as RunRoom;
  return { tv, pads, errors, code, pictures, rejoin, serverUrl: `http://127.0.0.1:${port}`, room, open, phone, stopServer: () => colyseus.shutdown(), close: () => browser.close() };
}

/** The code on the TV. */
export async function tvCode(tv: any): Promise<string> {
  const codeEl = tv.locator('[data-testid="tv-code"]');
  await codeEl.waitFor({ timeout: 60_000 });
  return ((await codeEl.textContent()) as string).trim();
}

/** Everyone taps Ready and the host Start: the room's World in its first build phase, every page showing it. */
export async function startRun(tv: any, pads: readonly Pad[], server: RunRoom): Promise<World> {
  for (const p of pads) await p.page.getByRole("button", { name: "Ready", exact: true }).tap();
  await until("everyone ready", () => server.members.size === pads.length && [...server.members.values()].every((m) => server.state.players.get(m.playerId)?.ready === true));
  await pads[0]!.page.getByRole("button", { name: /start/i }).first().tap();
  await until("the run", () => server.controller !== null && ["build", "vote"].includes(server.controller.world.run.phase), 30_000);
  for (const p of pads) await p.page.waitForSelector("[data-testid=ctl-health]", { timeout: 20_000 });
  await tv.waitForFunction(() => (globalThis as any).__game?.scene.getScene("Game")?.splitCams, null, { timeout: 60_000 });
  await tv.waitForTimeout(2500);
  return server.controller!.world;
}

/** The pages in a build phase without waves. */
export async function openPages(out: string, phones: readonly { width: number; height: number }[]): Promise<Pages> {
  process.env.DEV_NO_WAVES = "1";
  const l = await openLobby(out, phones);
  const world = await startRun(l.tv, l.pads, l.room(l.code));
  return { tv: l.tv, pads: l.pads, world, errors: l.errors, close: l.close };
}
