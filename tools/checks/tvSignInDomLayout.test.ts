/* eslint-disable @typescript-eslint/no-explicit-any -- the page's own globals */
import jsQR from "jsqr";
import { createRequire } from "node:module";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { RunRoom } from "../../apps/server/src/rooms/RunRoom";
import { bootTestServer } from "../../apps/server/src/test/bootTestServer";
import { GAMEPAD_STUB } from "./gamepadStub";

/**
 * Story 17.5b: the TV lobby's sign-in cards in a REAL browser (Chromium + the Vite dev client) on a real game server,
 * controllers stubbed (`gamepadStub.ts`).
 *
 * - 1, 2, 3 and 4 open seats at 1280 × 720, then 4 at 1920 × 1080: every card is whole on the screen, no card covers
 *   another or the players' rows, no text is cut, the smallest text is readable from a sofa;
 * - each card's QR code is drawn in whole screen pixels at the stated size (6 px a module at 1080p, 4 px at 720p, a
 *   4-module quiet zone) and a QR reader (jsQR, on a screenshot of the page) reads this site's `/tv-link/<ticket>` link
 *   from it: each card its own; the link holds nothing but the ticket id;
 * - the 6-digit code, the address to type it at and the time left are on the card; B makes the seat a guest.
 *
 * NOT checked here: a real phone's camera on a real TV across a room (glare, focus, a 4K TV's scaling), Safari and
 * Firefox. Skipped (never failed) where Chromium + Playwright are not installed.
 */
const CLIENT = join(__dirname, "..", "..", "apps", "client");
const WAIT = { timeout: 15_000, polling: 50 };
const HD = { width: 1280, height: 720 };
const FULL_HD = { width: 1920, height: 1080 };
const XBOX = "Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)";
const DUALSENSE = "DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)";
/** Longer than `controls.tvSeats.cardGuardS` (0.4 s). */
const CARD_GUARD_MS = 500;
/** The smallest text of a card at 720p (px): the lobby's own smallest line is 28 units = 18.7 px there. */
const MIN_TEXT_720 = 18;
const MIN_CODE_720 = 36;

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
/** A blank page that turns a screenshot (PNG) into pixels for the QR reader. */
let reader: any = null;
let room: RunRoom | null = null;
const errors: string[] = [];

const tap = async (index: number, b: number): Promise<void> => {
  await page.evaluate(`window.__btn(${index}, ${b}, true); window.__f0 = window.__game.loop.frame;`);
  await page.waitForFunction(`window.__game.loop.frame >= window.__f0 + 3`, undefined, WAIT);
  await page.evaluate(`window.__btn(${index}, ${b}, false); window.__f0 = window.__game.loop.frame;`);
  await page.waitForFunction(`window.__game.loop.frame >= window.__f0 + 3`, undefined, WAIT);
};
/** Opens seat `index`'s card and waits for its code. */
const openCard = async (index: number): Promise<void> => {
  await page.evaluate(`window.__pad(${index}, ${JSON.stringify(index % 2 ? DUALSENSE : XBOX)})`);
  await tap(index, 0);
  await page.waitForFunction(`document.querySelectorAll('[data-testid="tv-card-code"]').length === ${index + 1}`, undefined, WAIT);
};

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface Layout {
  w: number;
  h: number;
  cards: { chair: number; box: Box; qr: Box; modules: number; code: string; addr: string; time: string; foot: string; link: string; minFont: number; codeFont: number; cut: string[] }[];
  players: Box;
  press: Box;
  split: Box;
}
const LAYOUT = `(() => {
  const box = (e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
  const seats = window.__seats.get().seats;
  return {
    w: innerWidth, h: innerHeight,
    cards: [...document.querySelectorAll('[data-testid="tv-card"]')].map((c) => {
      const texts = [...c.querySelectorAll("p, li, span, b")].filter((e) => e.childElementCount === 0 && e.textContent.trim() !== "");
      const qr = c.querySelector('[data-testid="tv-qr"]');
      return {
        chair: Number(c.getAttribute("data-chair")), box: box(c), qr: box(qr), modules: Number(qr.getAttribute("data-modules")),
        code: c.querySelector('[data-testid="tv-card-code"]').textContent.trim(),
        addr: c.querySelector('[data-testid="tv-card-addr"]').textContent.trim(),
        time: c.querySelector('[data-testid="tv-card-time"]').textContent.trim(),
        foot: c.querySelector('[data-testid="tv-card-foot"]').textContent.trim(),
        link: seats.find((s) => String(s.chair) === c.getAttribute("data-chair")).card.link,
        minFont: Math.min(...texts.map((e) => parseFloat(getComputedStyle(e).fontSize))),
        codeFont: parseFloat(getComputedStyle(c.querySelector('[data-testid="tv-card-code"]')).fontSize),
        // cut: a line wider than its box, or anything that sticks out of the card (a line's box is lower than its
        // letters in this font, so heights are compared as boxes: every part's box inside the card's)
        cut: [...c.querySelectorAll("*")].filter((e) => { const r = e.getBoundingClientRect(); const k = c.getBoundingClientRect(); return (e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline") || r.left < k.left - 0.5 || r.top < k.top - 0.5 || r.right > k.right + 0.5 || r.bottom > k.bottom + 0.5; }).map((e) => e.className + ": " + e.textContent.slice(0, 40)),
      };
    }),
    players: box(document.querySelector(".tv__players")),
    press: box(document.querySelector('[data-testid="tv-press"]')),
    split: box(document.querySelector('[data-testid="tv-split"]')),
  };
})()`;
const layout = (): Promise<Layout> => page.evaluate(LAYOUT) as Promise<Layout>;
const inside = (b: Box, w: number, h: number): boolean => b.x >= 0 && b.y >= 0 && b.x + b.w <= w + 0.5 && b.y + b.h <= h + 0.5;
const apart = (a: Box, b: Box): boolean => a.x + a.w <= b.x + 0.5 || b.x + b.w <= a.x + 0.5 || a.y + a.h <= b.y + 0.5 || b.y + b.h <= a.y + 0.5;
const whole = (n: number): boolean => Math.abs(n - Math.round(n)) < 0.01;

/** What a QR reader sees in this part of the SCREEN (a screenshot, as a camera would see it). */
async function readQr(clip: Box): Promise<string | null> {
  const png = (await page.screenshot({ clip: { x: clip.x, y: clip.y, width: clip.w, height: clip.h } })) as Buffer;
  const px = (await reader.evaluate(
    `(async () => { const img = new Image(); img.src = "data:image/png;base64,${png.toString("base64")}"; await img.decode(); const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const g = c.getContext("2d"); g.drawImage(img, 0, 0); return { w: c.width, h: c.height, data: Array.from(g.getImageData(0, 0, c.width, c.height).data) }; })()`,
  )) as { w: number; h: number; data: number[] };
  return jsQR(new Uint8ClampedArray(px.data), px.w, px.h)?.data ?? null;
}

/** The layout rules of `count` open cards on a `view` screen; each QR code is read. */
async function check(count: number, view: { width: number; height: number }, modulePx: number): Promise<void> {
  const l = await layout();
  const scale = view.height / 720;
  expect([l.w, l.h]).toEqual([view.width, view.height]);
  expect(l.cards).toHaveLength(count);
  const links = new Set<string>();
  for (const [i, c] of l.cards.entries()) {
    const what = `card ${i + 1} of ${count} at ${view.width} × ${view.height}`;
    expect(inside(c.box, l.w, l.h), `${what} is whole on the screen`).toBe(true);
    expect(apart(c.box, l.players), `${what} does not cover the players' rows`).toBe(true);
    expect(apart(c.box, l.split), `${what} does not cover the split-screen button`).toBe(true);
    for (const [j, o] of l.cards.entries()) if (j > i) expect(apart(c.box, o.box), `${what} does not cover card ${j + 1}`).toBe(true);
    expect(c.cut, `${what}: no text is cut`).toEqual([]);
    expect(c.minFont, `${what}: its smallest text`).toBeGreaterThanOrEqual(MIN_TEXT_720 * scale);
    expect(c.codeFont, `${what}: its 6-digit code`).toBeGreaterThanOrEqual(MIN_CODE_720 * scale);
    // the QR code: whole pixels, the stated module size, with its quiet zone, inside the card
    expect(c.modules).toBeGreaterThanOrEqual(33 + 8);
    expect(c.qr.w).toBe(c.modules * modulePx);
    expect(c.qr.h).toBe(c.modules * modulePx);
    expect(whole(c.qr.x) && whole(c.qr.y), `${what}: the code starts on a whole pixel (${c.qr.x}, ${c.qr.y})`).toBe(true);
    expect(c.qr.x >= c.box.x && c.qr.y >= c.box.y && c.qr.x + c.qr.w <= c.box.x + c.box.w && c.qr.y + c.qr.h <= c.box.y + c.box.h).toBe(true);
    expect(c.code).toMatch(/^\d{3} \d{3}$/);
    expect(c.addr).toMatch(/^127\.0\.0\.1:\d+\/tv-link$/); // this site's short address (no "http://")
    expect(c.time).toMatch(/^[0-2]:\d\d$/);
    expect(c.foot).toMatch(c.chair % 2 ? /^○: play as guest/ : /^B: play as guest/); // in the controller's own words
    // a reader reads the link off the screen; the link is the ticket's page and nothing else
    const read = await readQr(c.qr);
    expect(read, `${what}: the QR code is read`).toBe(c.link);
    expect(read).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/tv-link\/[A-Za-z0-9_-]{16,64}$/);
    links.add(read as string);
  }
  expect(links.size).toBe(count); // each seat its own code
  expect(inside(l.split, l.w, l.h)).toBe(true);
  expect(inside(l.press, l.w, l.h)).toBe(true); // the next controller still reads how to join
  expect(inside(l.players, l.w, l.h)).toBe(true);
}

describe.skipIf(!pw)("Story 17.5b: the TV lobby's sign-in cards (Chromium, stubbed controllers, a real server)", () => {
  beforeAll(async () => {
    game = await bootTestServer({ sessionSecret: "tv-sign-in-layout-".padEnd(48, "k") });
    const { createServer } = await import("vite");
    web = (await createServer({
      root: CLIENT,
      configFile: join(CLIENT, "vite.config.ts"),
      logLevel: "silent",
      server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false, proxy: { "/api": { target: `http://127.0.0.1:${game.port}`, ws: true, rewrite: (p: string) => p.replace(/^\/api/, "") } } },
    })) as unknown as typeof web;
    await web!.listen();
    try {
      browser = await pw!.chromium.launch(); // as the other browser checks
    } catch {
      browser = null;
    }
  }, 30_000);
  afterAll(async () => {
    await page?.close();
    await reader?.close();
    await browser?.close();
    await web?.close();
    await game?.colyseus.shutdown();
  });

  it("the TV page opens its room", async (ctx) => {
    if (!browser) return ctx.skip();
    reader = await browser.newPage();
    page = await browser.newPage({ viewport: HD, deviceScaleFactor: 1 });
    page.on("pageerror", (e: Error) => errors.push(String(e?.message ?? e)));
    await page.addInitScript({ content: GAMEPAD_STUB });
    await page.goto(`http://127.0.0.1:${(web!.httpServer!.address() as { port: number }).port}/tv?fx=low`);
    await page.locator('[data-testid="tv-code"]').waitFor({ timeout: 25_000 });
    await page.evaluate(`(async () => { window.__seats = (await import("/src/net/tvSeats.ts")).tvSeats; })()`);
    room = game!.colyseus.getRoomById(((await page.locator('[data-testid="tv-code"]').innerText()) as string).trim()) as unknown as RunRoom;
    expect(await page.locator('[data-testid="tv-qr"]').count()).toBe(0); // nobody sat down: no code on the lobby
  }, 30_000);

  for (const count of [1, 2, 3, 4]) {
    it(`${count} open seat${count > 1 ? "s" : ""} at 1280 × 720: whole on the screen, nothing covered or cut, each QR code read`, async (ctx) => {
      if (!page) return ctx.skip();
      await openCard(count - 1);
      await check(count, HD, 4);
      expect(room!.members.size).toBe(0); // an open card has joined nobody
    }, 15_000);
  }

  it("4 open seats at 1920 × 1080: the QR codes are 6 px a module (270 px), each read", async (ctx) => {
    if (!page) return ctx.skip();
    await page.setViewportSize(FULL_HD);
    await page.waitForFunction(`document.querySelector('[data-testid="tv-qr"]').getBoundingClientRect().width > 200`, undefined, WAIT);
    await check(4, FULL_HD, 6);
    const l = await layout();
    expect(l.cards[0]!.qr.w).toBe(270);
    await page.setViewportSize(HD);
    await page.waitForFunction(`document.querySelector('[data-testid="tv-qr"]').getBoundingClientRect().width < 200`, undefined, WAIT);
  }, 15_000);

  it("B on a card: that seat plays as a guest, its card goes and its row appears; the other cards stay", async (ctx) => {
    if (!page) return ctx.skip();
    await page.waitForTimeout(CARD_GUARD_MS);
    await tap(1, 1);
    await page.waitForFunction(`document.querySelectorAll('[data-testid="tv-card"]').length === 3 && document.querySelectorAll('[data-testid="tv-player"]').length === 1`, undefined, WAIT);
    expect([...room!.members.values()].map((m) => m.name)).toEqual(["Player 2"]);
    expect(((await page.locator('[data-testid="tv-player"]').first().innerText()) as string).replace(/\s+/g, " ")).toMatch(/Player 2.*✕: ready/);
    await check(3, HD, 4);
    expect(errors).toEqual([]);
  }, 15_000);
});
