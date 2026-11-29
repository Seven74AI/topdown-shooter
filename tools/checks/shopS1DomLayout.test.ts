import { createRequire } from "node:module";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * Story 9.7e (designer pick S1 "Field plates" + fixes F1–F4): the card shop in a REAL browser from 568 × 320 to
 * 1920 × 1080, with and without the 44 / 21 px insets, over every card item of the catalogue (three offers):
 *  - F1: the panel is inside the screen and the safe area (never clipped at the top or bottom);
 *  - F2: every card's stat line and name fit their box (no ellipsis, no clipped second line);
 *  - F3: every shop text ≥ 14 px (the tape, the tier numerals, the slot chip included);
 *  - F4: the always-available column shows Grenades and Molotovs, or a visible "▾ N more" cue while rows are hidden
 *    (review N2: a strip right under the column, never over a row); scrolled to the bottom, Molotovs is in view and the
 *    cue is gone;
 *  - every button ≥ 44 × 44 px; every card inside the card grid; the relit pictures (the `shop` atlas) are drawn.
 * Skipped (never failed) where Chromium + Playwright are not installed.
 */
const CLIENT = join(__dirname, "..", "..", "apps", "client");
const SHARED = join(__dirname, "..", "..", "packages", "shared", "src", "index.ts");
const SIZES = [
  [568, 320],
  [640, 360],
  [667, 375],
  [800, 360],
  [844, 390],
  [1280, 720],
  [1920, 1080],
] as const;
const INSET = { left: 44, right: 44, bottom: 21 };
const OFFERS = [
  ["smg", "hunting_rifle", "machete", "shotgun", "assault_rifle", "fire_axe"],
  ["chainsaw", "grenade_launcher", "flamethrower", "gas_torch", "body_armor_1", "body_armor_2"],
  ["running_shoes", "revive_kit", "tactical_flashlight", "smg", "shotgun", "machete"],
];

type Pw = { chromium: { launch(): Promise<Browser> } };
type Browser = { newPage(o: object): Promise<Page>; close(): Promise<void> };
type Page = {
  goto(u: string): Promise<unknown>;
  waitForSelector(s: string, o?: object): Promise<unknown>;
  waitForTimeout(ms: number): Promise<void>;
  setViewportSize(s: { width: number; height: number }): Promise<void>;
  addStyleTag(o: { content: string }): Promise<{ evaluate(fn: string): Promise<unknown> }>;
  evaluate(src: string, arg: undefined): Promise<unknown>;
  close(): Promise<void>;
};

interface Measure {
  out: string[];
  minFont: number;
  cards: number;
  photos: number;
  cue: string;
  stats: string[];
}

let pw: Pw | null = null;
try {
  pw = createRequire(__filename)("playwright") as Pw;
} catch {
  pw = null;
}

let server: { listen(): Promise<unknown>; close(): Promise<void>; resolvedUrls: { local: string[] } | null } | null = null;
let browser: Browser | null = null;
let page: Page | null = null;

describe.skipIf(!pw)("Story 9.7e: the S1 shop in a real browser (F1–F4, 14 px, 44 px)", () => {
  beforeAll(async () => {
    const { createServer } = await import("vite");
    server = (await createServer({ root: CLIENT, configFile: join(CLIENT, "vite.config.ts"), logLevel: "silent", server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false } })) as unknown as typeof server;
    await server!.listen();
    try {
      browser = await pw!.chromium.launch();
    } catch {
      browser = null;
      return;
    }
    page = await browser.newPage({ viewport: { width: 568, height: 320 } });
    await page.goto(server!.resolvedUrls!.local[0] as string);
    await page.waitForSelector("#start-name", { timeout: 60_000 });
    await page.waitForTimeout(1500);
    await page.addStyleTag({ content: ".dev-cheats,.dev-gear{display:none!important}" });
  }, 90_000);
  afterAll(async () => {
    await page?.close();
    await browser?.close();
    await server?.close();
  });

  for (const [w, h] of SIZES) {
    for (const insets of [false, true]) {
      it(`${w}×${h}${insets ? " with 44/21 insets" : ""}: panel inside, stat lines fit, text ≥ 14 px, buttons ≥ 44 px, column cue`, async (ctx) => {
        if (!page) return ctx.skip();
        await page.setViewportSize({ width: w, height: h });
        // the safe area as the phone gives it (env() is 0 in desktop Chromium): the shop's own padding + the insets, as
        // overlay.css has it (review L2): top / bottom 2 px at ≤ 360 px tall, else 8 px; left / right always 8 px
        const base = h <= 360 ? 2 : 8;
        const side = 8;
        const pad = insets ? INSET : { left: 0, right: 0, bottom: 0 };
        const tag = await page.addStyleTag({ content: `.shop{padding:${base}px ${side + pad.right}px ${base + pad.bottom}px ${side + pad.left}px !important}` });
        const m = (await page.evaluate(
          `(async (k) => {
          const sh = await import("/src/ui/shopStore.ts");
          const S = await import("/@fs${SHARED}");
          const cs = await import("/src/ui/cardStats.ts");
          const b = S.loadBalance();
          const catalog = S.cardCatalog(b);
          const cardPrices = {}; for (const x of catalog) cardPrices[x.id] = S.cardPrice(b, x.id, 5) ?? x.basePrice;
          const out = [];
          const stats = [];
          let minFont = 99, cards = 0, photos = 0, cue = "";
          const near = (a, b2) => a >= b2 - 0.5;
          for (let o = 0; o < k.offers.length; o++) {
            let s = sh.shopStep(sh.shopStore.get(), { type: "close" }).state;
            const step = (i) => { s = sh.shopStep(s, i).state; };
            step({ type: "open", catalog, cardPrices, cardStats: cs.cardStatLines(b), upgradePrices: { smg: 120, shotgun: 150, pistol: 100 }, maxLevel: 4, gear: S.allGear(b), consumables: S.shopConsumables(b) });
            step({ type: "sync", wallet: 400, slots: ["grenade_launcher", "shotgun"], levels: [2, 4], gearMask: 0, slotItem: null, slotCount: 0 });
            step({ type: "offer", build: 5, offer: { build: 5, rev: o, cards: k.offers[o], sold: 1, rerollPrice: 20, canReroll: true, borrowed: 32, lender: 3, lenderName: "Kit" } });
            s = { ...s, selected: 2 };
            sh.shopStore.set(s);
            // the relit pictures land (the atlas image decodes once, then every frame is cut from it)
            for (let t = 0; t < 40 && document.querySelectorAll("img.shop-card__icon[src^='data:image/png']").length < 6; t++) await new Promise((r) => setTimeout(r, 100));
            await new Promise((r) => setTimeout(r, 150));
            const vw = window.innerWidth, vh = window.innerHeight;
            const panel = document.querySelector(".shop__panel").getBoundingClientRect();
            if (panel.top < k.top - 0.5 || panel.bottom > vh - k.bottom + 0.5 || panel.left < k.left - 0.5 || panel.right > vw - k.right + 0.5) out.push("F1 panel outside the safe screen: " + [panel.left, panel.top, panel.right, panel.bottom].map((v) => v.toFixed(1)).join(","));
            const grid = document.querySelector(".shop__cards").getBoundingClientRect();
            for (const c of document.querySelectorAll(".shop-card")) {
              cards++;
              const r = c.getBoundingClientRect();
              const lift = c.classList.contains("shop-card--selected") ? 4 : 0;
              if (r.left < grid.left - 0.5 || r.right > grid.right + 0.5 || r.top < grid.top - lift - 0.5 || r.bottom > grid.bottom + 0.5) out.push("card outside the grid");
              if (r.bottom > panel.bottom + 0.5) out.push("card under the panel's foot");
              if (r.width < 44 || r.height < 44) out.push("card under 44 px");
              for (const el of c.children) {
                const e = el.getBoundingClientRect();
                if (e.width === 0) continue;
                if (e.left < r.left - 0.5 || e.right > r.right + 0.5 || e.top < r.top - 0.5 || e.bottom > r.bottom + 0.5) out.push(c.querySelector(".shop-card__name")?.textContent + ": " + el.className + " outside its card");
              }
              const st = c.querySelector(".shop-card__stat");
              if (st) { stats.push(st.textContent); if (st.scrollWidth > st.clientWidth + 0.5) out.push("F2 stat line clipped: " + st.textContent + " " + st.scrollWidth + "/" + st.clientWidth + " @" + vw + "x" + vh); }
              const nm = c.querySelector(".shop-card__name");
              if (nm) {
                // at most two lines (each laid-out line is one rect of the text's range), and the box shows both
                const rg = document.createRange(); rg.selectNodeContents(nm);
                const tops = new Set([...rg.getClientRects()].map((q) => Math.round(q.top)));
                if (tops.size > 2) out.push("name over two lines: " + nm.textContent + " @" + vw);
                // review L4: no word wider than its box (a one-word name is cut, not wrapped)
                if (nm.scrollWidth > nm.clientWidth + 0.5) out.push("L4 name cut at the side: " + nm.textContent + " " + nm.scrollWidth + "/" + nm.clientWidth + " @" + vw + "x" + vh);
                if (nm.getBoundingClientRect().height < tops.size * 16 - 0.5) out.push("name box too short: " + nm.textContent);
              }
              const from = c.querySelector(".shop-card__from");
              if (from && from.scrollWidth > from.clientWidth + 0.5) out.push("tag clipped: " + from.textContent);
            }
            photos += document.querySelectorAll("img.shop-card__icon[src^='data:image/png']").length;
            for (const btn of document.querySelectorAll(".shop button")) {
              const r = btn.getBoundingClientRect();
              if (r.width > 0 && (r.width < 44 - 0.5 || r.height < 44 - 0.5)) out.push("button under 44 px: " + btn.className + " " + r.width.toFixed(1) + "×" + r.height.toFixed(1));
            }
            // review L1: the REROLL label is amber (the H1 head button rule must not turn it white)
            const rr = document.querySelector(".shop__reroll");
            if (rr && getComputedStyle(rr).color !== "rgb(240, 166, 64)") out.push("L1 REROLL label not amber: " + getComputedStyle(rr).color);
            const texts = [...document.querySelectorAll(".shop *")].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && (n.textContent || "").trim() !== ""));
            minFont = Math.min(minFont, ...texts.map((e) => parseFloat(getComputedStyle(e).fontSize)));
            // F4
            const col = document.querySelector(".shop__always");
            col.scrollTop = 0;
            await new Promise((r) => setTimeout(r, 120));
            const cr = col.getBoundingClientRect();
            const rows = [...col.querySelectorAll(".shop__item")].filter((x) => /Grenades|Molotovs/.test(x.textContent));
            if (rows.length !== 2) out.push("F4 liveness: " + rows.length + " Grenades/Molotovs rows");
            const allIn = rows.every((x) => x.getBoundingClientRect().bottom <= cr.bottom + 0.5);
            const cueEl = document.querySelector("[data-testid=shop-more]");
            if (!allIn) {
              if (!cueEl) out.push("F4 rows hidden below and no cue");
              else {
                const q = cueEl.getBoundingClientRect();
                // review N2: the cue is a strip under the column, never over a row (its top at or below the column's foot)
                if (q.top < cr.bottom - 0.5 || q.top > cr.bottom + 2) out.push("F4 cue not right under the column: " + q.top.toFixed(1) + " vs " + cr.bottom.toFixed(1));
                if (q.bottom > document.querySelector(".shop__panel").getBoundingClientRect().bottom + 0.5) out.push("F4 cue under the panel's foot");
                if (!/\\d+ more/i.test(cueEl.textContent)) out.push("F4 cue text: " + cueEl.textContent);
                cue = cueEl.textContent;
              }
              col.scrollTop = col.scrollHeight;
              await new Promise((r) => setTimeout(r, 150));
              const mol = rows[1].getBoundingClientRect();
              if (mol.bottom > col.getBoundingClientRect().bottom + 0.5) out.push("F4 Molotovs not reachable");
              if (document.querySelector("[data-testid=shop-more]")) out.push("F4 cue still shown at the bottom");
            } else if (cueEl && ![...col.querySelectorAll(".shop__item, .shop__hint")].some((x) => x.getBoundingClientRect().bottom > cr.bottom + 1)) out.push("F4 cue shown with nothing hidden");
          }
          sh.shopStore.set(sh.shopStep(sh.shopStore.get(), { type: "close" }).state);
          return { out, minFont, cards, photos, cue, stats };
})(${JSON.stringify({ offers: OFFERS, top: base, bottom: base + pad.bottom, left: side + pad.left, right: side + pad.right })})`,
          undefined,
        )) as Measure;
        await tag.evaluate("(e) => e.remove()");
        expect(m.out, m.out.join("\n")).toEqual([]);
        expect(m.minFont).toBeGreaterThanOrEqual(14);
        expect(m.cards).toBe(18); // liveness: three offers of six cards drawn
        expect(m.photos).toBe(18); // every card shows its relit object from the shop atlas
        expect(m.stats.filter((s) => s !== "").length).toBeGreaterThan(10);
      }, 30_000);
    }
  }
});
