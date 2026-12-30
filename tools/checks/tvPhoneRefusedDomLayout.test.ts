/* eslint-disable @typescript-eslint/no-explicit-any -- the page's own globals */
import { createRequire } from "node:module";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bootTestServer } from "../../apps/server/src/test/bootTestServer";
import { hex, joinOptions } from "../../apps/server/src/test/saveKit";
import { phone, startTv, tvLobby, type TvRoom } from "../../apps/server/src/test/screenKit";
import { JOIN_ERROR_TEXT } from "../../apps/client/src/net/joinErrors";

/**
 * Story 17.6: a phone at a TV room's door, in a REAL browser at phone size (Chromium + the Vite dev client) on a real
 * game server. The TV room is a real one (a screen connection and one seat of that TV, from this process). The phone
 * - opens the room's join link (`/j/<code>`), types its name and taps Join;
 * - types the room's code on the start screen;
 * - does the same while the TV's run is on;
 * and each time it is told, on a screen of its own, that the TV is played with controllers, with a "Back to start" button
 * that brings the start screen back (no dead end, the link gone from the address). The room has nobody more after.
 *
 * NOT checked here: a real phone (Safari, an installed home-screen app).
 */
const CLIENT = join(__dirname, "..", "..", "apps", "client");
const PHONE = { viewport: { width: 667, height: 375 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };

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
let tv: TvRoom | null = null;
let base = "";
const errors: string[] = [];

/** The notice on screen: its words, its button, and whether it covers the page and fits it. */
const notice = async (): Promise<{ text: string; button: string; covers: boolean; fits: boolean }> => {
  await page.waitForSelector('[role="alertdialog"]', { timeout: 20_000 });
  return (await page.evaluate(`(() => {
    const d = document.querySelector('[role="alertdialog"]');
    const p = document.getElementById("server-notice-text");
    const b = d.querySelector("button");
    const r = d.getBoundingClientRect(), pr = p.getBoundingClientRect(), br = b.getBoundingClientRect();
    const inside = (x) => x.left >= 0 && x.top >= 0 && x.right <= innerWidth + 0.5 && x.bottom <= innerHeight + 0.5;
    return { text: p.textContent, button: b.textContent.trim(), covers: r.width >= innerWidth - 1 && r.height >= innerHeight - 1, fits: inside(pr) && inside(br) && br.height >= 40 && pr.bottom <= br.top + 0.5 };
  })()`)) as { text: string; button: string; covers: boolean; fits: boolean };
};
/** Back to start: the start screen again, no notice, no join link in the address. */
const backToStart = async (): Promise<void> => {
  await page.locator('[role="alertdialog"] button').tap();
  await page.waitForSelector('[role="alertdialog"]', { state: "detached", timeout: 5000 });
  await page.waitForSelector("#start-name", { timeout: 5000 });
  expect(new URL(page.url()).pathname).toBe("/");
  expect(await page.locator(".menu__error").count()).toBe(0);
};

describe.skipIf(!pw)("Story 17.6: a phone at a TV room's door (Chromium at phone size, a real server)", () => {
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
    base = `http://127.0.0.1:${(web!.httpServer!.address() as { port: number }).port}`;
    try {
      browser = await pw!.chromium.launch();
    } catch {
      browser = null;
      return;
    }
    page = await (await browser.newContext(PHONE)).newPage();
    page.on("pageerror", (e: Error) => errors.push(String(e?.message ?? e)));
    tv = await tvLobby(game.colyseus, [phone("Ana")]);
  }, 90_000);
  afterAll(async () => {
    await page?.close();
    await browser?.close();
    await web?.close();
    await game?.colyseus.shutdown();
  });

  // The page's load is a case of its own, not `beforeAll` work: CI counts a file's time outside its tests (docs/ci.md).
  it("the phone opens the TV room's join link (the dev client's first build)", async (ctx) => {
    if (!page || !tv) return ctx.skip();
    await page.goto(`${base}/j/${tv.tv.roomId}`, { waitUntil: "commit" });
    await page.waitForSelector("#start-name", { timeout: 28_000 });
    expect(new URL(page.url()).pathname).toBe(`/j/${tv.tv.roomId}`);
  });

  it("by the link: it is told the TV is played with controllers, on a screen of its own that fits the phone; Back to start is the way out", async (ctx) => {
    if (!page || !tv) return ctx.skip();
    await page.fill("#start-name", "Eve");
    await page.locator('button[type="submit"]').first().tap();
    const n = await notice();
    expect(n.text).toBe(JOIN_ERROR_TEXT.tvControllers);
    expect(n.text).toBe("This game is on a TV. It is played with PlayStation or Xbox controllers: pick one up at the TV and press ✕ or A to join.");
    expect(n).toMatchObject({ button: "Back to start", covers: true, fits: true });
    if (process.env.TV_PHONE_SHOT) await page.screenshot({ path: process.env.TV_PHONE_SHOT }); // a picture for a person to look at
    expect(tv.room.members.size).toBe(1); // only the TV's own seat
    await backToStart();
  });

  it("by the code typed on the start screen: the same screen and the same way out", async (ctx) => {
    if (!page || !tv) return ctx.skip();
    await page.fill("#start-code", tv.tv.roomId);
    await page.locator(".menu__form").nth(1).locator('button[type="submit"]').tap();
    const n = await notice();
    expect(n).toMatchObject({ text: JOIN_ERROR_TEXT.tvControllers, button: "Back to start", covers: true, fits: true });
    await backToStart();
  });

  it("while the TV's run is on: the same screen (no late join, no waiting place)", async (ctx) => {
    if (!page || !tv) return ctx.skip();
    await startTv(tv);
    await page.fill("#start-code", tv.tv.roomId);
    await page.locator(".menu__form").nth(1).locator('button[type="submit"]').tap();
    expect((await notice()).text).toBe(JOIN_ERROR_TEXT.tvControllers);
    expect(tv.room.members.size).toBe(1);
    expect(tv.room.state.players.size).toBe(1);
    await backToStart();
    expect(errors).toEqual([]);
  });

  it("a seat of that TV still gets in beside it (the door is closed to phones only)", async (ctx) => {
    if (!page || !tv || !game) return ctx.skip();
    const other = await tvLobby(game.colyseus, []);
    const seat = await game.colyseus.sdk.joinById(other.tv.roomId, joinOptions("join", phone("Bo"), { seat: other.tvToken }));
    expect(other.room.members.size).toBe(1);
    await expect(game.colyseus.sdk.joinById(other.tv.roomId, joinOptions("join", phone("Cy"), { seat: hex() }))).rejects.toMatchObject({ code: 526, message: "tv_controllers" });
    void seat.leave(true);
  });
});
