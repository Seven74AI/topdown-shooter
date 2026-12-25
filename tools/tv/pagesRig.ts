/* eslint-disable @typescript-eslint/no-explicit-any -- the page's own globals */
/** The real TV page and real controller pages (`/j/<code>`, touch events only) in Chromium on one real server, in a build phase. */
import type { World } from "@topdown/shared";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { createServer } from "vite";
import type { RunRoom } from "../../apps/server/src/rooms/RunRoom";
import { bootTestServer } from "../../apps/server/src/test/bootTestServer";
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

/** `out`: the pictures' folder; `phones`: each phone's size. */
export async function openPages(out: string, phones: readonly { width: number; height: number }[]): Promise<Pages> {
  process.env.DEV_NO_WAVES = "1";
  mkdirSync(out, { recursive: true });
  const { chromium } = createRequire(import.meta.url)("playwright") as { chromium: { launch(o: object): Promise<any> } };
  const { colyseus, port } = await bootTestServer();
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
  const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const errors: string[] = [];
  const open = async (who: string, path: string, options: object): Promise<any> => {
    const page = await (await browser.newContext(options)).newPage(); // a device of its own
    page.on("pageerror", (e: Error) => errors.push(`${who}: ${e.message}`));
    await page.addInitScript("window.__name = (f) => f");
    await page.goto(url + path);
    return page;
  };
  const tv = await open("tv", "/tv", { viewport: { width: 1280, height: 720 } });
  const codeEl = tv.locator('[data-testid="tv-code"]');
  await codeEl.waitFor({ timeout: 60_000 });
  const code = ((await codeEl.textContent()) as string).trim();

  const pads: Pad[] = [];
  for (const [i, viewport] of phones.entries()) {
    const name = ["Ana", "Bo", "Cy", "Di"][i]!;
    const page = await open(name, `/j/${code}`, { viewport, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    await page.waitForSelector("#start-name", { timeout: 60_000 });
    await page.fill("#start-name", name);
    await page.locator('button[type="submit"]').first().tap();
    await page.waitForSelector(".lobby__leave", { timeout: 20_000 });
    const cdp = await page.context().newCDPSession(page);
    const fingers = new Map<number, { x: number; y: number }>();
    pads.push({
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
    });
  }
  const server = colyseus.getRoomById(code) as unknown as RunRoom;
  for (const p of pads) await p.page.getByRole("button", { name: /ready/i }).first().tap();
  await until("both ready", () => server.members.size === phones.length && [...server.members.values()].every((m) => server.state.players.get(m.playerId)?.ready === true));
  await pads[0]!.page.getByRole("button", { name: /start/i }).first().tap();
  await until("the run", () => server.controller?.world.run.phase === "build", 30_000);
  const world: World = server.controller!.world;
  for (const p of pads) await p.page.waitForSelector("[data-testid=ctl-health]", { timeout: 20_000 });
  await tv.waitForFunction(() => (globalThis as any).__game?.scene.getScene("Game")?.splitCams, null, { timeout: 60_000 });
  await tv.waitForTimeout(2500);
  return { tv, pads, world, errors, close: () => browser.close() };
}
