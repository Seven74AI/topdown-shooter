import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FeedbackPages, noHScroll, pw, type Page } from "./feedbackPage";

/**
 * Story 10.13: the assets feedback page (`feedback.html`) in a REAL browser at 375 px, with the three server routes
 * stubbed in the page (`page.route`: no database) AND the drawing stubbed: `gallery/collect.ts` is served as a tiny
 * module whose `collectPicked` returns a few frames of the real frame names (the real catalog code folds them into
 * Walker A/B/C and the Behemoth's walk), so these checks don't pay the ≈ 8 s bake (`feedbackArtDomLayout.test.ts`
 * draws the real art). Checked here: an answer is POSTed with its verdict and comment, the earlier answer shows, the
 * "Not answered yet" filter hides answered cards (a draft survives the art arriving again), one sound at a time, a
 * guest sees "Sign in", a friend's `?admin` says "Admin only", and the admin view sorts most Rework first and shows a
 * comment's `<script>` as text.
 */
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
const FRAMES: [string, string][] = [
  ["chars_walker_a", "zombie_walker_a_w0"],
  ["chars_walker_a", "zombie_walker_a_w1"],
  ["chars_walker_b", "zombie_walker_b_w0"],
  ["chars_walker_c", "zombie_walker_c_w0"],
  ["bossr_s0", "bossr_walk_a_e"],
];
const STUB = `
const FRAMES = ${JSON.stringify(FRAMES)}.map(([group, name]) => ({ id: group + "/" + name, group, name, w: 8, h: 8 }));
export async function collectPicked(pick, progress) {
  progress?.(1, 1);
  const picked = pick(FRAMES);
  return { frames: FRAMES, urls: new Map([...picked].map((id) => [id, ${JSON.stringify(PNG)}])) };
}
export async function collectAssets() { return []; }
`;
const pages = new FeedbackPages({ stubDrawing: STUB });
let friend: Page | null = null;

describe.skipIf(pw === null)("Story 10.13: the assets feedback page (real browser, 375 px, stubbed routes and drawing)", () => {
  beforeAll(async () => {
    await pages.start();
  }, 60_000);
  afterAll(async () => {
    await friend?.close();
    await pages.stop();
  });

  it("the page opens for a friend; the stubbed art arrives as cards (with pictures) next to the menus and sounds", async (ctx) => {
    if (!pages.browser) return ctx.skip();
    friend = await pages.open("friend", "");
    await friend.waitForSelector(".fb-head", { timeout: 55_000 });
    await friend.waitForFunction("!document.getElementById('fb-drawing') && document.querySelectorAll('.fb-well img').length > 0", undefined, { timeout: 55_000 });
    const s = (await friend.evaluate(`(() => ({
      art: window.__feedback.items().filter((i) => i.art).map((i) => i.id).sort(),
      sounds: window.__feedback.items().filter((i) => i.sound).length,
      pictures: document.querySelectorAll('.fb-card[data-id^="zombies/"] img, .fb-card[data-id^="behemoth/"] img').length,
      noHScroll: ${noHScroll},
    }))()`)) as Record<string, unknown>;
    expect(s.art).toEqual(["behemoth/walk", "zombies/walker_a", "zombies/walker_b", "zombies/walker_c"]); // the stub was served, folded by the real catalog
    expect(s.sounds as number).toBeGreaterThan(80);
    expect(s.pictures).toBe(5);
    expect(s.noHScroll).toBe(true);
  }, 60_000);

  it("an answer is sent with its verdict and comment; the earlier answer shows; the filter hides answered cards", async (ctx) => {
    if (!friend) return ctx.skip();
    expect(await friend.evaluate(`document.querySelector('.fb-card[data-id="behemoth/walk"] .fb-keep').classList.contains("on") && document.querySelector('.fb-card[data-id="behemoth/walk"] textarea').value`)).toBe("heavy, good");
    pages.posts.length = 0;
    await friend.fill('.fb-card[data-id="zombies/walker_a"] textarea', "arms swing too far");
    await friend.click('.fb-card[data-id="zombies/walker_a"] .fb-rework');
    await friend.waitForFunction(`document.querySelector('.fb-card[data-id="zombies/walker_a"] .fb-status').textContent === "Saved"`, undefined, { timeout: 10_000 });
    expect(pages.posts).toEqual([{ path: "answer", body: { assetId: "zombies/walker_a", verdict: "rework", comment: "arms swing too far", deviceToken: expect.stringMatching(/^[0-9a-f]{32}$/) } }]);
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
    expect(pages.posts).toHaveLength(2); // walker_a and walker_c; the draft was not sent (no verdict)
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
    if (!pages.browser) return ctx.skip();
    const g = await pages.open("guest", "");
    await g.waitForSelector("text=Sign in to give feedback", { timeout: 30_000 });
    await g.close();
    const f = await pages.open("friend", "?admin");
    await f.waitForSelector("text=Admin only", { timeout: 30_000 });
    await f.close();
  });

  it("the admin view: most Rework first, counts per asset, comments as text (a <script> is not run), friend filter", async (ctx) => {
    if (!pages.browser) return ctx.skip();
    const a = await pages.open("admin", "?admin");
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
