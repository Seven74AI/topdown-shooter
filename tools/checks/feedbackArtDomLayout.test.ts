import { feedbackAssetIdSchema } from "@topdown/shared/feedback";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FeedbackPages, noHScroll, pw, type Page } from "./feedbackPage";

/**
 * Story 10.13: the assets feedback page (`feedback.html`) in a REAL browser at 375 px, drawing EVERY asset with the
 * game's own code (no stub), so the checks read the real catalog: every gallery frame is in exactly one item, every
 * card has a picture or a Play button, the menu screenshots are served, no picture is broken.
 *
 * The drawing is ≈ 8 s of CPU on an idle 4-core box (≈ 3× that on a loaded CI shard), so it is waited for step by step
 * (`gallery/collect.ts` bakeSteps; the page reports `__feedback.drawn()`): one test per group of steps, each a few
 * seconds, all inside CI's 30 s per test (E8-A8). The tests run in order on one page.
 */
const pages = new FeedbackPages();
let friend: Page | null = null;
const drawn = async (): Promise<{ done: number; of: number }> => (await friend!.evaluate("window.__feedback.drawn()")) as { done: number; of: number };
/** Waits until the page's drawing has done at least `step` bake steps (of `of`, 17). */
const reach = (step: number): Promise<unknown> => friend!.waitForFunction(`window.__feedback.drawn().done >= ${step}`, undefined, { timeout: 55_000, polling: 50 });

describe.skipIf(pw === null)("Story 10.13: the assets feedback page draws the real art (real browser, 375 px)", () => {
  beforeAll(async () => {
    await pages.start();
  }, 60_000);
  afterAll(async () => {
    await friend?.close();
    await pages.stop();
  });

  it("the page opens for a signed-in friend and starts drawing", async (ctx) => {
    if (!pages.browser) return ctx.skip();
    friend = await pages.open("friend", "");
    await friend.waitForSelector(".fb-head", { timeout: 55_000 });
    await friend.waitForFunction("window.__feedback.drawn().of > 0", undefined, { timeout: 55_000, polling: 50 });
    expect(await friend.evaluate("document.getElementById('fb-drawing') !== null || document.querySelectorAll('.fb-well img').length > 0")).toBe(true);
  }, 60_000);

  // the bake in groups of a few seconds each (steps 1–3: atlases, buildings, the characters' sheets; 4–9: the characters, a
  // sixth each; 10: survivor poses; 11–12: icons, Behemoth; 13–16: icons and HUD, city extras, objectives, turrets)
  it.for([3, 5, 7, 9, 10, 12, 14, 15, 16])("the drawing reaches bake step %i", { timeout: 60_000 }, async (step, ctx) => {
    if (!friend) return ctx.skip();
    await reach(step);
    const d = await drawn();
    expect(d.done).toBeGreaterThanOrEqual(step);
    expect(d.of).toBeGreaterThan(step);
  });

  it("the drawing finishes: the note goes and the pictures appear", async (ctx) => {
    if (!friend) return ctx.skip();
    await friend.waitForFunction("!document.getElementById('fb-drawing') && document.querySelectorAll('.fb-well img').length > 0", undefined, { timeout: 55_000 });
    const d = await drawn();
    expect(d.done).toBe(d.of);
    // one picture really loads (lazy images: the first card's is scrolled to and decoded)
    expect(
      await friend.evaluate(`(async () => {
        const img = document.querySelector(".fb-well img");
        img.scrollIntoView();
        await img.decode();
        return img.naturalWidth > 0;
      })()`),
    ).toBe(true);
  }, 60_000);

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
});
