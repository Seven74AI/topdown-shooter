/* eslint-disable @typescript-eslint/no-explicit-any -- the page's own globals */
import { allGear, cardCatalog, loadBalance, shopConsumables, upgradePriceTable, type ShopOfferView } from "@topdown/shared";
import { createRequire } from "node:module";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { actPanel, menuPanel, shopPanel, type SeatPanelView } from "../../apps/client/src/net/tvSeatPanel";
import { CLOSED_SHOP, shopStep, type ShopInput, type ShopState } from "../../apps/client/src/ui/shopStore";

/**
 * Story 17.4 (AC 8): each seat's part of the TV, laid out by a REAL browser (Chromium + the Vite dev client) at
 * 1280 × 720 and 1920 × 1080 with 1, 2, 3 and 4 seats. The panels are the game's own (`shopPanel` on a full offer: six
 * cards, two weapons' upgrades, every consumable; a building's panel; the menu; the seats' lines), put on the page's own
 * `tvSeats` store, so no run has to start: this checks the layout, the game checks are `tools/tv/tvSeatShop.test.ts`
 * (real server) and `tvSeatsDomLayout.test.ts` (a real run in the browser).
 *
 * Checked: every seat's column is on the screen, between the wave plate and the players' plates, in the seats' order and
 * touching no other column; no text is smaller than the TV's smallest (28 of 1080); the whole shop list fits without
 * scrolling; the ringed row is in sight; nothing is cut off sideways. Results: one card per seat with its spare line,
 * all on one row inside the card.
 *
 * NOT checked here: a real TV at 3 m, Safari and Firefox. Skipped (never failed) where Chromium + Playwright are not installed.
 */
const CLIENT = join(__dirname, "..", "..", "apps", "client");
const SIZES = [
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
] as const;

let pw: { chromium: { launch(o?: object): Promise<any> } } | null = null;
try {
  pw = createRequire(__filename)("playwright") as typeof pw;
} catch {
  pw = null;
}

const balance = loadBalance();
const catalog = cardCatalog(balance);
/** The fullest shop a seat can have. */
function fullShop(wallet: number, pick = -1): SeatPanelView {
  const offer: ShopOfferView = { build: 0, rev: 0, cards: catalog.slice(0, 6).map((c) => c.id), sold: 0, rerollPrice: 20, canReroll: true, borrowed: 0, lender: 255, lenderName: "" };
  const inputs: ShopInput[] = [
    { type: "open", catalog, cardPrices: Object.fromEntries(catalog.map((c) => [c.id, c.basePrice])), cardStats: Object.fromEntries(catalog.map((c) => [c.id, "34 dmg · 2.5/s · 18 m"])), upgradePrices: upgradePriceTable(balance), maxLevel: balance.shop.upgrades.maxLevel, gear: allGear(balance), consumables: shopConsumables(balance) },
    { type: "sync", wallet, slots: ["pistol", "shotgun"], gearMask: 0 },
    { type: "offer", offer, build: 0 },
  ];
  if (pick >= 0) inputs.push({ type: "card", card: pick });
  let s: ShopState = CLOSED_SHOP;
  for (const i of inputs) s = shopStep(s, i).state;
  return shopPanel(s);
}
const ACT = actPanel({ id: 1, title: "Reinforced barricade", buttons: [{ id: "repair", label: "Repair", price: "$20", off: false }, { id: "upgrade", label: "Upgrade", price: "$50", off: true }, { id: "sell", label: "Take back", price: "+$40", off: false }, { id: "move", label: "Move", price: "", off: false }] }, 120);
const MENU = menuPanel(["Back to game", "Leave the game", "Save and quit"], false);
const seat = (slot: number, o: object): object => ({ chair: slot, pad: slot, slot, state: "in", family: slot % 2 ? "playstation" : "xbox", panel: null, ring: "", line: "", hint: "", money: -1, name: `Player ${slot + 1}`, signedIn: false, card: null, claim: null, ...o });
const snapshot = (seats: object[]): object => ({ seats, full: false, kbFree: true, dawnSkips: 0, note: "", savesOpen: false, savesRing: 0 });
/** Every seat in its shop, the ring far down the list (the worst case for the height). */
const shops = (n: number): object => snapshot(Array.from({ length: n }, (_, i) => seat(i, { panel: fullShop([320, 95, 1640, 0][i] as number, i === 1 ? 2 : -1), ring: i === 0 ? "close" : i === 1 ? "card:2" : "item:grenades" })));
/** One of everything: a line while carrying, a building's panel, the menu, a plain line. */
const mixed = (n: number): object =>
  snapshot(
    [
      seat(0, { line: "Reinforced barricade · $90", hint: "A Place · X Turn · B Away", money: 320 }),
      seat(1, { panel: ACT, ring: "sell" }),
      seat(2, { panel: MENU, ring: "Back to game" }),
      seat(3, { line: "Player 2 is standing there", hint: "✕ Place · □ Turn · ○ Away", money: 5 }),
    ].slice(0, n),
  );

let web: { listen(): Promise<unknown>; close(): Promise<void>; httpServer: { address(): unknown } | null } | null = null;
let browser: any = null;
let page: any = null;
const errors: string[] = [];
afterAll(async () => {
  await page?.close();
  await browser?.close();
  await web?.close();
});

/** The page's measurements of the seats' columns. */
const MEASURE = `(() => {
  const u = Math.min(innerHeight / 1080, innerWidth / 1440);
  const box = (el) => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
  const cols = [...document.querySelectorAll(".tv-seat-col")].map((col) => {
    const inner = col.firstElementChild;
    const texts = [];
    const walk = document.createTreeWalker(col, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) if (n.textContent.trim() !== "") texts.push(parseFloat(getComputedStyle(n.parentElement).fontSize));
    const rows = col.querySelector(".tv-seat-panel__rows");
    const ring = col.querySelector("[data-pad-ring]");
    const cut = [...col.querySelectorAll(".tv-seat-row__label, .tv-seat-panel__title, .tv-seat-line__text, .tv-seat-line__hint, .tv-seat-panel__keys")].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent);
    return { slot: Number(col.dataset.slot), box: box(inner), minFont: Math.min(...texts), rows: rows ? { scroll: rows.scrollHeight, client: rows.clientHeight, box: box(rows) } : null, ring: ring ? box(ring) : null, rings: col.querySelectorAll("[data-pad-ring]").length, cut, kind: inner.dataset.kind || "line" };
  });
  return { u, w: innerWidth, h: innerHeight, cols };
})()`;
interface Box {
  l: number;
  t: number;
  r: number;
  b: number;
}
interface Measured {
  u: number;
  w: number;
  h: number;
  cols: { slot: number; box: Box; minFont: number; rows: { scroll: number; client: number; box: Box } | null; ring: Box | null; rings: number; cut: string[]; kind: string }[];
}

async function show(snap: object, n: number): Promise<Measured> {
  await page.evaluate(`(() => { const s = window.__seats; s.snapshot = ${JSON.stringify(snap)}; for (const l of s.listeners) l(s.snapshot); })()`);
  await page.waitForFunction(`document.querySelectorAll(".tv-seat-col").length === ${n}`, undefined, { timeout: 10_000 });
  await page.evaluate(`new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))`);
  return (await page.evaluate(MEASURE)) as Measured;
}

function checkColumns(m: Measured, n: number): void {
  const { u } = m;
  expect(m.cols.map((c) => c.slot)).toEqual(Array.from({ length: n }, (_, i) => i));
  for (const c of m.cols) {
    // on the screen, under the wave plate, over the players' plates (26 + 76 + 12)
    expect(c.box.l).toBeGreaterThanOrEqual(26 * u - 1);
    expect(c.box.r).toBeLessThanOrEqual(m.w - 26 * u + 1);
    expect(c.box.t).toBeGreaterThanOrEqual(128 * u - 1);
    expect(c.box.b).toBeLessThanOrEqual(m.h - 114 * u + 1);
    expect(c.box.r - c.box.l).toBeGreaterThan(300 * u);
    expect(c.minFont).toBeGreaterThanOrEqual(28 * u - 0.05); // the TV's smallest text
    expect(c.cut).toEqual([]);
    if (c.rows) {
      expect(c.rows.scroll).toBeLessThanOrEqual(c.rows.client + 1); // the whole list, no scrolling
      expect(c.rings).toBe(1);
      expect(c.ring!.t).toBeGreaterThanOrEqual(c.rows.box.t - 1);
      expect(c.ring!.b).toBeLessThanOrEqual(c.rows.box.b + 1);
    }
  }
  // in the seats' order, left to right, touching no other
  for (let i = 1; i < m.cols.length; i++) expect(m.cols[i]!.box.l).toBeGreaterThanOrEqual(m.cols[i - 1]!.box.r + 4 * u);
}

describe.skipIf(!pw)("Story 17.4: each seat's part of the TV, 1–4 seats at 1280 × 720 and 1920 × 1080 (Chromium)", () => {
  it("the TV page loads", async (ctx) => {
    const { createServer } = await import("vite");
    web = (await createServer({ root: CLIENT, configFile: join(CLIENT, "vite.config.ts"), logLevel: "silent", server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false } })) as unknown as typeof web;
    await web!.listen();
    try {
      browser = await pw!.chromium.launch(); // as the other browser checks
    } catch {
      browser = null;
      return ctx.skip();
    }
    page = await browser.newPage({ viewport: SIZES[0] });
    page.on("pageerror", (e: Error) => errors.push(String(e?.message ?? e)));
    await page.goto(`http://127.0.0.1:${(web!.httpServer!.address() as { port: number }).port}/tv?fx=low`);
    await page.waitForFunction(`!!window.__game && !!document.querySelector(".tv")`, undefined, { timeout: 25_000 });
    // the page's own stores; "playing" shows the run's overlay (no run is started: the layout is the DOM's). The store's
    // own publishing and the page's own screen changes are switched off: the page has no server here and keeps trying
    // for a room, which empties the seats and shows the TV's lobby again.
    await page.evaluate(`(async () => { window.__seats = (await import("/src/net/tvSeats.ts")).tvSeats; window.__seats.publish = () => {}; const ui = await import("/src/ui/uiState.ts"); window.__playing = ui.playingScreen(true); window.__uiSet = ui.uiStore.set.bind(ui.uiStore); ui.uiStore.set = () => {}; window.__uiSet(window.__playing); })()`);
  }, 30_000);

  for (const size of SIZES) {
    for (const n of [1, 2, 3, 4]) {
      it(`${size.width} × ${size.height}, ${n} seat${n > 1 ? "s" : ""}: every shop open, then one of every panel`, async (ctx) => {
        if (!page) return ctx.skip();
        await page.setViewportSize(size);
        const all = await show(shops(n), n);
        expect(all.cols.map((c) => c.kind)).toEqual(Array.from({ length: n }, () => "shop"));
        checkColumns(all, n);
        const mix = await show(mixed(n), n);
        expect(mix.cols.map((c) => c.kind)).toEqual(["line", "act", "menu", "line"].slice(0, n));
        checkColumns(mix, n);
        // a seat's column stays where it is whoever else has something open (seat 3 alone is where it was among four)
        if (n === 4) {
          const alone = await show(snapshot([seat(2, { panel: MENU, ring: "Back to game" })]), 1);
          expect(Math.abs(alone.cols[0]!.box.l - mix.cols[2]!.box.l)).toBeLessThan(1);
        }
      }, 15_000);
    }
  }

  it("only the keyboard seat's rows take the mouse", async (ctx) => {
    if (!page) return ctx.skip();
    await page.setViewportSize(SIZES[0]);
    await show(snapshot([seat(0, { panel: MENU, ring: "Back to game" }), seat(1, { pad: -1, family: "kb", panel: MENU, ring: "Back to game" })]), 2);
    const pe = (await page.evaluate(`[0, 1].map((s) => getComputedStyle(document.querySelector('.tv-seat-col[data-slot="' + s + '"] .tv-seat-row')).pointerEvents)`)) as string[];
    expect(pe).toEqual(["none", "auto"]);
    expect(await page.locator('.tv-seat-col[data-slot="1"] .tv-seat-panel__keys').innerText()).toMatch(/Enter: choose · Backspace: close/);
  }, 15_000);

  for (const size of SIZES) {
    it(`${size.width} × ${size.height}: Results has one card per seat on one row, each with its spare line`, async (ctx) => {
      if (!page) return ctx.skip();
      await page.setViewportSize(size);
      await show(snapshot([0, 1, 2, 3].map((i) => seat(i, {}))), 0);
      const rows = [0, 1, 2, 3].map((slot) => ({ slot, name: `Player ${slot + 1}`, kills: 12, earned: 340 }));
      await page.evaluate(`window.__uiSet(${JSON.stringify({ kind: "results", wave: 4, rows, online: true, ending: "wiped", endless: false, seed: 1234, dawnEndsAtMs: 0, tv: true })})`);
      await page.locator('[data-testid="tv-results-seats"]').waitFor({ timeout: 10_000 });
      const m = (await page.evaluate(`(() => { const u = Math.min(innerHeight / 1080, innerWidth / 1440); const b = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; }; const card = document.querySelector('[data-testid="tv-results-seats"]').closest(".rw-card, .results, [role=dialog]") || document.body; return { u, h: innerHeight, card: b(card), seats: [...document.querySelectorAll('[data-testid="tv-results-seat"]')].map(b), extra: [...document.querySelectorAll('[data-testid="tv-results-extra"]')].map((e) => ({ ...b(e), font: parseFloat(getComputedStyle(e).fontSize), chair: e.dataset.chair })), hint: b(document.querySelector('[data-testid="tv-results-hint"]')), font: Math.min(...[...document.querySelectorAll(".tv-results-seat__who, .tv-results-hint")].map((e) => parseFloat(getComputedStyle(e).fontSize))) }; })()`)) as { u: number; h: number; card: Box; seats: Box[]; extra: (Box & { font: number; chair: string })[]; hint: Box; font: number };
      expect(m.seats).toHaveLength(4);
      expect(m.extra.map((e) => e.chair)).toEqual(["0", "1", "2", "3"]);
      for (let i = 0; i < 4; i++) {
        expect(Math.abs(m.seats[i]!.t - m.seats[0]!.t)).toBeLessThan(1); // one row
        if (i > 0) expect(m.seats[i]!.l).toBeGreaterThanOrEqual(m.seats[i - 1]!.r);
        expect(m.seats[i]!.l).toBeGreaterThanOrEqual(m.card.l - 1);
        expect(m.seats[i]!.r).toBeLessThanOrEqual(m.card.r + 1);
        // the spare line has its room before anything is written on it (Story 17.5b's claim code)
        expect(m.extra[i]!.b - m.extra[i]!.t).toBeGreaterThanOrEqual(28 * m.u);
        expect(m.extra[i]!.font).toBeGreaterThanOrEqual(28 * m.u - 0.05);
      }
      expect(m.font).toBeGreaterThanOrEqual(28 * m.u - 0.05);
      expect(m.hint.b).toBeLessThanOrEqual(m.h);
      await page.evaluate(`window.__uiSet(window.__playing)`);
    }, 15_000);
  }

  for (const size of SIZES) {
    it(`${size.width} × ${size.height}: Results with four guests' claim codes (Story 17.5b) take the seat cards' place: the title, the scores, the codes and the hint are all on the screen`, async (ctx) => {
      if (!page) return ctx.skip();
      await page.setViewportSize(size);
      const claim = { state: "show", link: "https://hordes.example/tv-link?c=123456", code: "123 456", expiresAtMs: Date.now() + 120_000, name: "", total: 340 };
      await show(snapshot([0, 1, 2, 3].map((i) => seat(i, { claim }))), 0);
      const rows = [0, 1, 2, 3].map((slot) => ({ slot, name: `Player ${slot + 1}`, kills: 12, earned: 340 }));
      await page.evaluate(`window.__uiSet(${JSON.stringify({ kind: "results", wave: 4, rows, online: true, ending: "wiped", endless: false, seed: 1234, dawnEndsAtMs: 0, tv: true })})`);
      await page.locator('[data-testid="tv-claims"]').waitFor({ timeout: 10_000 });
      await page.locator('[data-testid="tv-results-hint"]').waitFor({ timeout: 10_000 });
      if (process.env.TV_SHOTS) await page.screenshot({ path: `${process.env.TV_SHOTS}/results-claims-${size.height}.png` });
      const m = (await page.evaluate(`(() => { const b = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; }; return { w: innerWidth, h: innerHeight, claims: b(document.querySelector('[data-testid="tv-claims"]')), cells: [...document.querySelectorAll('[data-testid="tv-claim"]')].map(b), seatCards: document.querySelectorAll('[data-testid="tv-results-seats"]').length, hint: b(document.querySelector('[data-testid="tv-results-hint"]')), title: b(document.querySelector("#results-title, #rw-title")), rows: [...document.querySelectorAll(".rw-row, .results__row, [data-testid=results-row]")].map(b) }; })()`)) as { w: number; h: number; claims: Box; cells: Box[]; seatCards: number; hint: Box; title: Box; rows: Box[] };
      expect(m.cells).toHaveLength(4);
      for (const c of m.cells) {
        expect(c.l).toBeGreaterThanOrEqual(0);
        expect(c.r).toBeLessThanOrEqual(m.w);
      }
      expect(m.claims.t).toBeGreaterThanOrEqual(0);
      expect(m.seatCards).toBe(0); // (both rows do not fit at 720p: the claim cells are the seats' cards)
      expect(m.title.t).toBeGreaterThanOrEqual(0);
      expect(m.claims.b).toBeLessThanOrEqual(m.hint.t + 1);
      expect(m.hint.b).toBeLessThanOrEqual(m.h);
      for (const r of m.rows) expect(r.b).toBeLessThanOrEqual(m.claims.t + 1);
      await page.evaluate(`window.__uiSet(window.__playing)`);
    }, 15_000);
  }

  it("no page error", (ctx) => {
    if (!page) return ctx.skip();
    expect(errors).toEqual([]);
  });
});
