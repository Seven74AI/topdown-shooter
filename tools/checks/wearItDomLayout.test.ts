import { createRequire } from "node:module";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DEFAULT_LOOK, encodeLook } from "@topdown/shared";

/**
 * Story 7.13 (AC 3, 4; 7.11 D8): the Results "Wear it" button in a REAL browser.
 *
 * LAYOUT at 568×320, 640×360, 800×360, 844×390, 1280×720 and 1920×1080, with the 44/21 insets and without, on the worst
 * meta case (two new items with the longest reasons, my find, the worst names), in three states (Wear it, Wearing, the
 * failure line under a row): every Wear it button ≥ 44 × 44, inside the rewards card and the safe area horizontally, no
 * two tap targets overlap, no text under 11 px, no row text cut unless it ends in an ellipsis, both cards inside the safe
 * area. The rewards body scrolls (7.2 R9), so only what is in its view is checked vertically.
 *
 * FLOW (stubbed fetch, no game server): Wear it → one POST /account/look with my look + that part → "Wearing" and the
 * phone's look copy is the stored look; a failed save → "Couldn't save · try in the editor", nothing else changes;
 * practice solo, an unsaved run and a teammate's find show no button.
 * Skipped (never failed) without Chromium + Playwright.
 */
const CLIENT = join(__dirname, "..", "..", "apps", "client");
const SIZES = [
  [568, 320],
  [640, 360],
  [800, 360],
  [844, 390],
  [1280, 720],
  [1920, 1080],
] as const;
const INSET = { left: 44, right: 44, bottom: 21 };
const NAMES = ["WWWWWWWWWWWWWWWW", "MMMMMMMMMMMMMMMM", "Anastasia-Bérénic", "QQQQQQQQQQQQQQQQ"];
const DEFAULT = encodeLook(DEFAULT_LOOK);
const FIRE = encodeLook({ ...DEFAULT_LOOK, head: "fire" });

type Pw = { chromium: { launch(): Promise<Browser> } };
type Browser = { newPage(o: object): Promise<Page>; close(): Promise<void> };
type Page = {
  goto(u: string): Promise<unknown>;
  waitForSelector(s: string, o?: object): Promise<unknown>;
  waitForTimeout(ms: number): Promise<void>;
  setViewportSize(s: { width: number; height: number }): Promise<void>;
  evaluate(src: string, arg: undefined): Promise<unknown>;
  screenshot(o: { path: string }): Promise<unknown>;
  close(): Promise<void>;
};

let pw: Pw | null = null;
try {
  pw = createRequire(__filename)("playwright") as Pw;
} catch {
  pw = null;
}

let server: { listen(): Promise<unknown>; close(): Promise<void>; resolvedUrls: { local: string[] } | null } | null = null;
let browser: Browser | null = null;
let page: Page | null = null;

/**
 * In-page: a fetch stub (calls logged, answers from `window.__answers`) and `show(k)`: a Results screen with the given
 * rewards (`k.online`, `k.status`, `k.meta`, `k.team`), the insets on or off, and `k.look` as this phone's look copy.
 */
const SETUP = `
  if (!window.__stubbed) {
    window.__stubbed = true;
    window.__calls = [];
    window.__answers = {};
    window.fetch = async (url, init) => {
      const path = new URL(String(url), location.href).pathname;
      window.__calls.push({ path, body: init && init.body ? JSON.parse(init.body) : null });
      const key = Object.keys(window.__answers).find((k) => path.endsWith(k));
      if (!key) return new Response("{}", { status: 503, headers: { "content-type": "application/json" } });
      const a = window.__answers[key];
      if (a.offline) throw new TypeError("Failed to fetch");
      return new Response(JSON.stringify(a.body), { status: a.status, headers: { "content-type": "application/json" } });
    };
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const show = async (k) => {
    const ui = await import("/src/ui/uiState.ts");
    const rs = await import("/src/net/rewardsStore.ts");
    const as = await import("/src/net/accountStore.ts");
    const dl = await import("/src/net/deviceLook.ts");
    let st = document.getElementById("wear-insets");
    if (k.insets && !st) { st = document.createElement("style"); st.id = "wear-insets"; st.textContent = ".results.rw{padding:8px ${INSET.right}px ${INSET.bottom}px ${INSET.left}px !important}.dev-gear,.dev-cheats{display:none!important}"; document.head.append(st); }
    if (!k.insets && st) st.remove();
    if (!document.getElementById("wear-nogear")) { const g = document.createElement("style"); g.id = "wear-nogear"; g.textContent = ".dev-gear,.dev-cheats{display:none!important}"; document.head.append(g); }
    ui.uiStore.set({ kind: "start" });
    await wait(30);
    as.accountStore.accept(null);
    dl.deviceLook.markSynced(k.look ?? null);
    const rows = k.names.map((n, i) => ({ slot: i, name: n.slice(0, 16), kills: 99999, earned: 9999999 }));
    const runId = "0f1e2d3c-4b5a-4968-8776-6554433221" + String(10 + (k.n % 90));
    ui.uiStore.set({ kind: "results", wave: 10, rows, online: k.online, ending: "extracted", endless: false, seed: 1000 + k.n, dawnEndsAtMs: 0, mySlot: 0 });
    rs.rewardsStore.setRun({ runId });
    rs.rewardsStore.receive({
      runId, seed: 1000 + k.n, status: k.status,
      lines: { waves: 100, boss: 50, extract: 100, endless: 0, endlessBoss: 0 }, waveCount: 10, endlessWaveCount: 0, rookie: true,
      total: 1311900, newTotal: 1234567, ending: "extracted",
      lockedUsed: { unlockId: "grenade_launcher", name: "Grenade Launcher", price: 500 },
      newItems: [{ key: "head:fire", name: "Firefighter helmet", reason: "survived wave 5" }, { key: "head:laurel", name: "Laurel wreath", reason: "extracted with all four standing" }],
      loot: { wave: 9, key: "pack:cat", name: "Cat in the backpack" },
      ...(k.team ? { teamLoot: { playerId: "p1", wave: 7, key: "pack:teddy", name: "Teddy bear" } } : {}),
      newDistricts: [{ id: "district_2", name: "District 2" }],
    });
    for (let i = 0; i < 40 && !document.querySelector(".rw-btn"); i++) await wait(50);
    await wait(120);
  };
`;

describe.skipIf(!pw)("Story 7.13: Wear it on Results in a real browser", () => {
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
    await page.waitForSelector("#start-name", { timeout: 60_000 });
  }, 90_000);
  afterAll(async () => {
    await page?.close();
    await browser?.close();
    await server?.close();
  });

  let n = 0;
  for (const state of ["wear", "wearing", "failed"] as const) {
    for (const insets of [true, false]) {
      for (const [w, h] of SIZES) {
        it(`${w}×${h}, ${insets ? "44/21 insets" : "no insets"}, ${state}: buttons ≥ 44 × 44, inside the card and the safe area, no overlap, text ≥ 11 px`, async (ctx) => {
          if (!page) return ctx.skip();
          await page.setViewportSize({ width: w, height: h });
          const k = { n: n++, names: NAMES, online: true, status: "saved", insets, look: state === "wearing" ? FIRE : DEFAULT, team: true };
          const m = (await page.evaluate(
            `(async (k, state) => {
              ${SETUP}
              window.__answers = { "/account/look": { offline: true } };
              await show(k);
              if (state === "failed") {
                document.querySelector("[data-testid=wear-it][data-key='head:fire']").click();
                for (let i = 0; i < 60 && !document.querySelector("[data-testid=wear-failed]"); i++) await wait(50);
              }
              const card = document.querySelector(".rw-card--rewards");
              const body = card.querySelector(".rw-body");
              const c = card.getBoundingClientRect();
              const b = body.getBoundingClientRect();
              const L = k.insets ? ${INSET.left} : 0, R = innerWidth - (k.insets ? ${INSET.right} : 0), B = innerHeight - (k.insets ? ${INSET.bottom} : 0);
              const out = [];
              const btns = [...document.querySelectorAll("[data-testid=wear-it]")];
              const sizes = btns.map((e) => { const r = e.getBoundingClientRect(); return { key: e.dataset.key, w: r.width, h: r.height, label: e.textContent }; });
              for (const e of btns) {
                const r = e.getBoundingClientRect();
                if (r.left < c.left - 0.5 || r.right > c.right + 0.5) out.push(e.dataset.key + " outside the card x");
                if (r.left < L - 0.5 || r.right > R + 0.5) out.push(e.dataset.key + " outside the safe area x");
              }
              // every tap target in view of the rewards body: no two overlap
              const taps = [...card.querySelectorAll("button")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.bottom > b.top && r.top < b.bottom; });
              for (let i = 0; i < taps.length; i++) for (let j = i + 1; j < taps.length; j++) {
                const a = taps[i].getBoundingClientRect(), d = taps[j].getBoundingClientRect();
                const ox = Math.min(a.right, d.right) - Math.max(a.left, d.left), oy = Math.min(a.bottom, d.bottom) - Math.max(a.top, d.top);
                if (ox > 0.5 && oy > 0.5) out.push((taps[i].dataset.key || taps[i].className) + " overlaps " + (taps[j].dataset.key || taps[j].className));
              }
              for (const el of card.querySelectorAll(".rw-item *")) {
                const r = el.getBoundingClientRect();
                if (r.width > 0 && (r.left < c.left - 0.5 || r.right > c.right + 0.5)) out.push((el.className || el.tagName) + " x outside the card");
              }
              const cut = [...document.querySelectorAll(".rw-item *")].filter((e) => e.scrollWidth > e.clientWidth + 0.5 && getComputedStyle(e).textOverflow !== "ellipsis").map((e) => e.className + ": " + e.textContent);
              const texts = [...document.querySelectorAll(".results.rw *")].filter((e) => [...e.childNodes].some((x) => x.nodeType === 3 && (x.textContent || "").trim() !== ""));
              const minFont = Math.min(...texts.map((e) => parseFloat(getComputedStyle(e).fontSize)));
              const cards = [...document.querySelectorAll(".rw-card")].map((e) => e.getBoundingClientRect()).map((r) => ({ x: r.left, right: r.right, y: r.top, bottom: r.bottom }));
              for (const r of cards) if (r.x < L - 0.5 || r.right > R + 0.5 || r.y < -0.5 || r.bottom > B + 0.5) out.push("card outside the safe area " + JSON.stringify(r));
              const failed = document.querySelector("[data-testid=wear-failed]")?.textContent ?? null;
              const lines = [...document.querySelectorAll("[data-testid=rewards-items] .rw-item__line")].map((e) => e.textContent);
              return { out, cut, minFont, sizes, failed, lines };
            })(${JSON.stringify(k)}, ${JSON.stringify(state)})`,
            undefined,
          )) as { out: string[]; cut: string[]; minFont: number; sizes: { key: string; w: number; h: number; label: string }[]; failed: string | null; lines: string[] };
          if (process.env.WEAR_SHOTS) await page.screenshot({ path: `${process.env.WEAR_SHOTS}/wear-${state}-${insets ? "insets" : "plain"}-${w}x${h}.png` });
          expect(m.lines).toEqual(["New item: Firefighter helmet", "New item: Laurel wreath", "Found in wave 9: Cat in the backpack", "MMMMMMMMMMMMMMMM found: Teddy bear"]); // liveness
          // W1: my two new items and my find get the button; the teammate's find doesn't
          expect(m.sizes.map((s) => s.key)).toEqual(["head:fire", "head:laurel", "pack:cat"]);
          for (const s of m.sizes) {
            expect(s.w, s.key).toBeGreaterThanOrEqual(44);
            expect(s.h, s.key).toBeGreaterThanOrEqual(44);
          }
          if (state === "wearing") expect(m.sizes.map((s) => s.label)).toEqual(["Wearing", "Wear it", "Wear it"]);
          else expect(m.sizes.map((s) => s.label)).toEqual(["Wear it", "Wear it", "Wear it"]);
          expect(m.failed).toBe(state === "failed" ? "Couldn't save · try in the editor" : null);
          expect(m.out, m.out.join("\n")).toEqual([]);
          expect(m.cut, m.cut.join("\n")).toEqual([]);
          expect(m.minFont).toBeGreaterThanOrEqual(11);
        }, 30_000);
      }
    }
  }

  it("flow: Wear it → one look save with my look + the part → Wearing; the phone's look copy is the stored look; the other head item frees", async (ctx) => {
    if (!page) return ctx.skip();
    await page.setViewportSize({ width: 844, height: 390 });
    const camo = encodeLook({ ...DEFAULT_LOOK, top: "camo" });
    const stored = encodeLook({ ...DEFAULT_LOOK, top: "camo", head: "fire" });
    const r = (await page.evaluate(
      `(async (k) => {
        ${SETUP}
        window.__calls.length = 0;
        window.__answers = { "/account/look": { status: 200, body: { ok: true, look: k.stored } } };
        await show(k);
        const dl = await import("/src/net/deviceLook.ts");
        const btn = () => document.querySelector("[data-testid=wear-it][data-key='head:fire']");
        btn().click();
        for (let i = 0; i < 60 && btn().textContent !== "Wearing"; i++) await wait(50);
        const labels = [...document.querySelectorAll("[data-testid=wear-it]")].map((e) => e.dataset.key + "=" + e.textContent + (e.disabled ? "(off)" : ""));
        return { calls: window.__calls.filter((c) => c.path.endsWith("/account/look")), labels, copy: dl.deviceLook.get(), failed: !!document.querySelector("[data-testid=wear-failed]") };
      })(${JSON.stringify({ n: 900, names: ["Mo", "Ana"], online: true, status: "saved", insets: true, look: camo, stored })})`,
      undefined,
    )) as { calls: { body: { look: string } }[]; labels: string[]; copy: string; failed: boolean };
    expect(r.calls).toHaveLength(1);
    expect(r.calls[0]!.body).toEqual({ look: stored }); // my look (camo top kept) + the helmet, no base (like an editor Done)
    expect(r.labels).toEqual(["head:fire=Wearing(off)", "head:laurel=Wear it", "pack:cat=Wear it"]);
    expect(r.copy).toBe(stored);
    expect(r.failed).toBe(false);
  });

  it("flow: a refused save (403) → the failure line, the button stays Wear it, the phone's look is unchanged", async (ctx) => {
    if (!page) return ctx.skip();
    const r = (await page.evaluate(
      `(async (k) => {
        ${SETUP}
        window.__calls.length = 0;
        window.__answers = { "/account/look": { status: 403, body: { message: "forbidden" } } };
        await show(k);
        const dl = await import("/src/net/deviceLook.ts");
        document.querySelector("[data-testid=wear-it][data-key='pack:cat']").click();
        for (let i = 0; i < 60 && !document.querySelector("[data-testid=wear-failed]"); i++) await wait(50);
        const row = document.querySelector("[data-testid=wear-failed]").closest(".rw-item").querySelector(".rw-item__line").textContent;
        return { calls: window.__calls.filter((c) => c.path.endsWith("/account/look")).length, row, label: document.querySelector("[data-testid=wear-it][data-key='pack:cat']").textContent, copy: dl.deviceLook.get() ?? null, pending: dl.deviceLook.pending() };
      })(${JSON.stringify({ n: 901, names: ["Mo", "Ana"], online: true, status: "saved", insets: true, look: DEFAULT })})`,
      undefined,
    )) as { calls: number; row: string; label: string; copy: string | null; pending: unknown };
    expect(r.calls).toBe(1);
    expect(r.row).toBe("Found in wave 9: Cat in the backpack"); // the line is on the row that was tapped
    expect(r.label).toBe("Wear it");
    expect(r.copy).toBe(DEFAULT);
    expect(r.pending).toBeNull(); // nothing kept for later (unlike the editor's Done)
  });

  for (const c of [
    { id: "practice solo", online: false, status: "saved" },
    { id: "an unsaved run (a guest without a bank)", online: true, status: "not_saved" },
    { id: "a failed bank", online: true, status: "failed" },
  ] as const) {
    it(`no Wear it button on ${c.id}`, async (ctx) => {
      if (!page) return ctx.skip();
      const r = (await page.evaluate(
        `(async (k) => {
          ${SETUP}
          await show(k);
          return { buttons: document.querySelectorAll("[data-testid=wear-it]").length, card: !!document.querySelector("[data-testid=run-rewards]") };
        })(${JSON.stringify({ n: 950 + c.id.length, names: ["Mo"], online: c.online, status: c.status, insets: true, look: DEFAULT })})`,
        undefined,
      )) as { buttons: number; card: boolean };
      expect(r.card).toBe(true); // liveness: the rewards card is drawn
      expect(r.buttons).toBe(0);
    });
  }
});
