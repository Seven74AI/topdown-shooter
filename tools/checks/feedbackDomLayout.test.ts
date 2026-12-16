import { createRequire } from "node:module";
import { join } from "node:path";
import { feedbackAssetIdSchema } from "@topdown/shared/feedback";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * Story 10.13: the assets feedback page (`feedback.html`) in a REAL browser at 375 px, with the three server routes
 * stubbed in the page (`page.route`: no database). The page draws every asset with the game's own code (≈ 10 s in dev
 * mode, in `beforeAll`), so the checks read the real catalog: every gallery frame is in an item, every card has a
 * picture or a Play button, an answer is POSTed with its verdict and comment, the "Not answered yet" filter hides it,
 * a guest sees "Sign in", a friend's `?admin` says "Admin only", and the admin view sorts most Rework first and shows a
 * comment's `<script>` as text. Skipped (never failed) without Chromium + Playwright, like the other DOM checks.
 */
const CLIENT = join(__dirname, "..", "..", "apps", "client");

type Route = { request(): { url(): string; postData(): string | null }; fulfill(o: { status: number; contentType: string; body: string }): Promise<void> };
type Page = {
  goto(u: string): Promise<unknown>;
  route(glob: string, fn: (r: Route) => unknown): Promise<void>;
  waitForSelector(s: string, o?: object): Promise<unknown>;
  waitForFunction(fn: string, arg?: unknown, o?: object): Promise<unknown>;
  evaluate(src: string): Promise<unknown>;
  click(sel: string): Promise<void>;
  fill(sel: string, v: string): Promise<void>;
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

let server: { listen(): Promise<unknown>; close(): Promise<void>; resolvedUrls: { local: string[] } | null } | null = null;
let browser: Browser | null = null;
let friend: Page | null = null;
let base = "";
const posts: { path: string; body: Record<string, unknown> }[] = [];
const ROWS = [
  { assetId: "zombies/walker_a", verdict: "rework", comment: "arms too long", name: "Mina", username: "mina", createdAt: "2026-12-16T10:00:00.000Z", updatedAt: "2026-12-16T10:00:00.000Z" },
  { assetId: "zombies/walker_a", verdict: "rework", comment: "<script>window.__pwned=1</script>", name: "Theo", username: "theo", createdAt: "2026-12-16T11:00:00.000Z", updatedAt: "2026-12-16T11:00:00.000Z" },
  { assetId: "behemoth/walk", verdict: "keep", comment: "", name: "Theo", username: "theo", createdAt: "2026-12-16T11:00:00.000Z", updatedAt: "2026-12-16T11:00:00.000Z" },
  { assetId: "sounds/weapon_shotgun_fire", verdict: "rework", comment: "too quiet", name: "Mina", username: "mina", createdAt: "2026-12-16T10:00:00.000Z", updatedAt: "2026-12-16T10:00:00.000Z" },
];

/** A page whose `/api/account/feedback/*` answers as `who` ("guest", "friend" or "admin"). */
async function open(who: "guest" | "friend" | "admin", path: string): Promise<Page> {
  const page = await browser!.newPage({ viewport: { width: 375, height: 812 } });
  await page.route("**/api/account/**", async (route) => {
    const url = route.request().url();
    const body = JSON.parse(route.request().postData() ?? "{}") as Record<string, unknown>;
    const json = (status: number, b: unknown) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(b) });
    if (url.endsWith("/account/session")) return json(503, {});
    if (who === "guest") return json(403, { message: "sign_in_required" });
    if (url.endsWith("/feedback/mine")) return json(200, { name: who === "admin" ? "Designer" : "Mina", admin: who === "admin", answers: [{ assetId: "behemoth/walk", verdict: "keep", comment: "heavy, good", updatedAt: "2026-12-16T09:00:00.000Z" }] });
    if (url.endsWith("/feedback/answer")) {
      posts.push({ path: "answer", body });
      return json(200, { ok: true, updatedAt: new Date().toISOString() });
    }
    if (url.endsWith("/feedback/all")) return who === "admin" ? json(200, { rows: ROWS, truncated: false }) : json(403, { message: "forbidden" });
    return json(404, {});
  });
  await page.goto(`${base}feedback.html${path}`);
  return page;
}

const noHScroll = "document.documentElement.scrollWidth <= innerWidth";

describe.skipIf(pw === null)("Story 10.13: the assets feedback page (real browser, 375 px, stubbed routes)", () => {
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
    friend = await open("friend", "");
    await friend.waitForSelector(".fb-head", { timeout: 60_000 });
    await friend.waitForFunction("!document.getElementById('fb-drawing') && document.querySelectorAll('.fb-well img').length > 0", undefined, { timeout: 150_000 });
  }, 180_000);
  afterAll(async () => {
    await friend?.close();
    await browser?.close();
    await server?.close();
  });

  it("every gallery frame is in exactly one item; every card has a picture or a Play button; no horizontal scroll", async (ctx) => {
    if (!friend) return ctx.skip();
    const s = (await friend.evaluate(`(async () => {
      const items = window.__feedback.items();
      const frames = items.flatMap((i) => (i.art ? i.art.frames : []));
      const cards = [...document.querySelectorAll(".fb-card")];
      return {
        items: items.length, art: items.filter((i) => i.art).length, sounds: items.filter((i) => i.sound).length,
        frames: frames.length, unique: new Set(frames).size, ids: new Set(items.map((i) => i.id)).size,
        other: items.filter((i) => i.section === "other").map((i) => i.id),
        cards: cards.length, bare: cards.filter((c) => !c.querySelector("img") && !c.querySelector(".fb-play")).map((c) => c.dataset.id),
        broken: [...document.querySelectorAll(".fb-well img")].filter((i) => i.complete && i.naturalWidth === 0).length,
        noHScroll: ${noHScroll},
        count: document.querySelector(".fb-count").textContent,
        allIds: items.map((i) => i.id),
        // B9 = c: every menu card shows its screenshot, served (lazy images: fetched here, not waited for)
        menus: await Promise.all([...document.querySelectorAll('.fb-card[data-id^="menus/"] img')].map(async (i) => (await fetch(i.src)).headers.get("content-type"))),
        menuItems: items.filter((i) => i.section === "menus").length,
      };
    })()`)) as Record<string, unknown>;
    expect(s.frames as number).toBeGreaterThan(1500); // the gallery drew (≈ 1,969 frames at the time of writing)
    expect(s.unique).toBe(s.frames);
    expect(s.ids).toBe(s.items);
    expect(s.art as number).toBeGreaterThan(150);
    expect(s.sounds as number).toBeGreaterThan(80);
    expect(s.other).toEqual([]); // a new texture lands in "Other art": give it a rule in catalog.ts
    // review L8: every REAL item id is a valid answer key (else every tap on it would be a 400)
    expect((s.allIds as string[]).filter((id) => !feedbackAssetIdSchema.safeParse(id).success)).toEqual([]);
    expect(s.cards).toBe(s.items);
    expect(s.bare).toEqual([]);
    expect(s.menuItems as number).toBeGreaterThanOrEqual(15);
    expect(s.menus).toEqual(Array.from({ length: s.menuItems as number }, () => "image/webp"));
    expect(s.broken).toBe(0);
    expect(s.noHScroll).toBe(true);
    expect(s.count).toBe(`1 / ${s.items as number} answered`); // the stubbed earlier answer is shown
  });

  it("an answer is sent with its verdict and comment; the earlier answer shows; the filter hides answered cards", async (ctx) => {
    if (!friend) return ctx.skip();
    expect(await friend.evaluate(`document.querySelector('.fb-card[data-id="behemoth/walk"] .fb-keep').classList.contains("on") && document.querySelector('.fb-card[data-id="behemoth/walk"] textarea').value`)).toBe("heavy, good");
    posts.length = 0;
    await friend.fill('.fb-card[data-id="zombies/walker_a"] textarea', "arms swing too far");
    await friend.click('.fb-card[data-id="zombies/walker_a"] .fb-rework');
    await friend.waitForFunction(`document.querySelector('.fb-card[data-id="zombies/walker_a"] .fb-status').textContent === "Saved"`, undefined, { timeout: 10_000 });
    expect(posts).toEqual([{ path: "answer", body: { assetId: "zombies/walker_a", verdict: "rework", comment: "arms swing too far", deviceToken: expect.stringMatching(/^[0-9a-f]{32}$/) } }]);
    expect(await friend.evaluate(`document.querySelector(".fb-count").textContent`)).toMatch(/^2 \/ \d+ answered$/);
    // review M2: a draft (no verdict yet) and its card survive the filter and the art arriving again (no rebuild)
    await friend.fill('.fb-card[data-id="zombies/walker_b"] textarea', "draft, not sent");
    await friend.evaluate(`window.__draftCard = document.querySelector('.fb-card[data-id="zombies/walker_b"]')`);
    await friend.click(".fb-check input");
    const shown = `[...document.querySelectorAll(".fb-card")].filter((c) => !c.hidden && c.offsetParent !== null).map((c) => c.dataset.id)`;
    const visible = (await friend.evaluate(shown)) as string[];
    expect(visible).not.toContain("zombies/walker_a");
    expect(visible).not.toContain("behemoth/walk");
    expect(visible).toContain("zombies/walker_b");
    await friend.click(".fb-check input");
    expect(((await friend.evaluate(shown)) as string[]).includes("zombies/walker_a")).toBe(true);
    // re-review R1-L2: with the filter ticked, a card answered on screen stays there when the art arrives again
    await friend.click(".fb-check input");
    await friend.click('.fb-card[data-id="zombies/walker_c"] .fb-keep');
    await friend.waitForFunction(`document.querySelector('.fb-card[data-id="zombies/walker_c"] .fb-status').textContent === "Saved"`, undefined, { timeout: 10_000 });
    await friend.evaluate(`document.dispatchEvent(new Event("fb-art"))`);
    expect(((await friend.evaluate(shown)) as string[]).includes("zombies/walker_c")).toBe(true);
    await friend.click(".fb-check input");
    await friend.evaluate(`document.dispatchEvent(new Event("fb-art"))`);
    expect(await friend.evaluate(`[document.querySelector('.fb-card[data-id="zombies/walker_b"]') === window.__draftCard, window.__draftCard.querySelector("textarea").value, document.querySelectorAll('.fb-card[data-id="zombies/walker_b"]').length]`)).toEqual([true, "draft, not sent", 1]);
    expect(posts).toHaveLength(2); // walker_a and walker_c; the draft was not sent (no verdict)
  });

  it("review L4: one sound at a time; a second tap while the first loads leaves one button busy; tapping it stops it", async (ctx) => {
    if (!friend) return ctx.skip();
    const a = '.fb-card[data-id="sounds/weapon_shotgun_fire"] .fb-play';
    const b = '.fb-card[data-id="music/wave"] .fb-play';
    const labels = `[...document.querySelectorAll(".fb-play")].map((x) => x.textContent).filter((t) => t !== "▶ Play")`;
    await friend.click(a);
    await friend.click(b); // while a is loading (or playing)
    await friend.waitForFunction(`document.querySelector('${b}').textContent === "■ Stop"`, undefined, { timeout: 20_000 });
    expect(await friend.evaluate(labels)).toEqual(["■ Stop"]);
    await new Promise((r) => setTimeout(r, 1500)); // a stale start must not come back
    expect(await friend.evaluate(labels)).toEqual(["■ Stop"]);
    await friend.click(b);
    expect(await friend.evaluate(labels)).toEqual([]);
  });

  it("a guest is asked to sign in; a friend's ?admin says Admin only", async (ctx) => {
    if (!browser) return ctx.skip();
    const g = await open("guest", "");
    await g.waitForSelector("text=Sign in to give feedback", { timeout: 30_000 });
    await g.close();
    const f = await open("friend", "?admin");
    await f.waitForSelector("text=Admin only", { timeout: 30_000 });
    await f.close();
  });

  it("the admin view: most Rework first, counts per asset, comments as text (a <script> is not run), friend filter", async (ctx) => {
    if (!browser) return ctx.skip();
    const a = await open("admin", "?admin");
    await a.waitForSelector(".fb-row", { timeout: 30_000 });
    const s = (await a.evaluate(`(() => ({
      rows: [...document.querySelectorAll(".fb-row")].map((r) => [r.querySelector(".fb-row__id").textContent, ...[...r.querySelectorAll(".fb-tag")].map((t) => t.textContent)]),
      scriptShown: document.body.innerText.includes("<script>window.__pwned=1</script>"),
      meta: [...document.querySelectorAll(".fb-c__meta")].map((m) => m.textContent),
      friends: [...document.querySelectorAll(".fb-filters select")][0].options.length,
      friendOption: [...document.querySelectorAll(".fb-filters select")][0].options[1].textContent,
      scripts: document.querySelectorAll(".fb-admin script").length,
      pwned: window.__pwned === 1,
      noHScroll: ${noHScroll},
    }))()`)) as Record<string, unknown>;
    expect(s.rows).toEqual([
      ["zombies/walker_a", "Rework 2", "Keep 0"],
      ["sounds/weapon_shotgun_fire", "Rework 1", "Keep 0"],
      ["behemoth/walk", "Rework 0", "Keep 1"],
    ]);
    expect([s.scriptShown, s.scripts, s.pwned, s.noHScroll]).toEqual([true, 0, false, true]);
    expect((s.meta as string[])[0]).toBe("Theo @theo · rework · 2026-12-16"); // review L6: the username beside the name
    expect([s.friends, s.friendOption]).toEqual([3, "Mina @mina (2)"]);
    await a.evaluate(`(() => { const sel = document.querySelector(".fb-filters select"); sel.value = "theo"; sel.dispatchEvent(new Event("change")); })()`);
    expect(await a.evaluate(`[...document.querySelectorAll(".fb-row .fb-row__id")].map((e) => e.textContent)`)).toEqual(["zombies/walker_a", "behemoth/walk"]);
    await a.close();
  });
});
