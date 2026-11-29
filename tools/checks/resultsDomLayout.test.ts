import { createRequire } from "node:module";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { RESULTS_ORDER } from "../../apps/client/src/ui/rewardsModel";

/**
 * Story 7.2 (R9, review L2) → Story 9.7f (RS1 team first, Story 9.7 AC 3: "a layout test like the HUD's"): the Results screen
 * measured in a REAL browser at 568×320, 640×360, 800×360, 844×390 and 1920×1080, with and without the 44/21 insets,
 * for the plainest Results (practice solo, wipe in wave 2), the busiest (4 long names, 7-digit money and totals, the
 * rookie bonus, 2 new items + a find with a long name, the unlock hint, District 2, Save my progress, a city code) and
 * the older Story 7.2 cases. Checked on every frame:
 *  - the plate inside the safe area; every element inside it (the scrolling region only horizontally);
 *  - no two visible texts / buttons / pictures overlap (text boxes from the text itself, clipped to their scroll);
 *  - text ≥ 14 px (F2), every button ≥ 44 × 44;
 *  - the fixed order (outcome → team → Run rewards → items → seed → Report), and an empty group takes no space;
 *  - 7.13 L2: no item name is clamped or cut; the 7-digit TOTAL is not covered (owned bug: the rookie badge);
 *  - F1: names show ≥ 9 characters.
 *
 * Needs Chromium + Playwright (pre-installed in the cloud sessions, reached through NODE_PATH); without them the test
 * is skipped, never failed. The page is the real client served by Vite in-process; the screen is set through its own
 * stores (the same module instances the page uses).
 */
const CLIENT = join(__dirname, "..", "..", "apps", "client");
const SIZES = [
  [568, 320],
  [640, 360],
  [800, 360],
  [844, 390],
  [1920, 1080],
] as const;
const INSET = { left: 44, right: 44, bottom: 21 };

type Pw = { chromium: { launch(): Promise<Browser> } };
type Browser = { newPage(o: object): Promise<Page>; close(): Promise<void> };
type Page = {
  goto(u: string): Promise<unknown>;
  waitForSelector(s: string, o?: object): Promise<unknown>;
  waitForTimeout(ms: number): Promise<void>;
  setViewportSize(s: { width: number; height: number }): Promise<void>;
  evaluate(src: string, arg: undefined): Promise<unknown>;
  keyboard: { press(k: string): Promise<void> };
  close(): Promise<void>;
};

interface Measure {
  out: string[];
  overlaps: string[];
  minFont: number;
  smallButtons: string[];
  rects: { x: number; y: number; right: number; bottom: number }[];
  order: string[];
  you: string;
  note: string;
  nCards: number;
  nudge: boolean;
  trains: number;
  unlock: string;
  items: string[];
  districts: string[];
  clamped: string[];
  totalCovered: string;
  shortNames: string[];
  groups: string[];
  city: string;
  report: string;
  primary: string;
  status: string;
  cues: string[];
}

let pw: Pw | null = null;
try {
  pw = createRequire(__filename)("playwright") as Pw;
} catch {
  pw = null;
}

interface Case {
  readonly name: string;
  readonly names: readonly string[];
  readonly kills: number;
  readonly earned: number;
  readonly total: number;
  readonly newTotal: number;
  readonly endless: boolean;
  readonly ending: "extracted" | "wiped" | "lost";
  /** Practice solo (no rewards message; Restart). */
  readonly practice?: boolean;
  readonly wave?: number;
  /** Story 7.6 (AC 10): the guest's one-time "Save my progress" row. */
  readonly nudge?: boolean;
  /** Review M5: the 7.11 / 7.12 / 7.7 rows (group 2 items, group 3 unlocks) on top of 7.4's unlock line. */
  readonly meta?: boolean;
  readonly rookie?: boolean;
  readonly city?: string;
  /** Review N1: no weapon-unlock hint either (an online run where the items / unlocks group is empty). */
  readonly noUnlock?: boolean;
}
const LONG = ["Maximilian_Rex12", "WWWWWWWWWWWWWWWW", "Anastasia-Bérénic", "Kowalski_Jr_1990"];
const CASES: readonly Case[] = [
  { name: "plainest (practice solo, wipe in wave 2)", names: ["You"], kills: 14, earned: 120, total: 0, newTotal: 0, endless: false, ending: "wiped", practice: true, wave: 2 },
  { name: "busiest (4 long names, 7-digit money and totals, rookie, items + a long find, unlocks, nudge, city code)", names: LONG, kills: 99999, earned: 9_999_999, total: 1_311_900, newTotal: 1_234_567, endless: false, ending: "extracted", nudge: true, meta: true, rookie: true, city: "K7QX" },
  { name: "online wipe, nothing found or unlocked (review N1)", names: ["Mo", "Ana"], kills: 31, earned: 260, total: 30, newTotal: 290, endless: false, ending: "wiped", wave: 3, noUnlock: true },
  { name: "short names", names: ["Mo", "Ana", "Kit", "Lu"], kills: 212, earned: 1840, total: 500, newTotal: 1240, endless: false, ending: "extracted", rookie: true },
  { name: "worst endless (16 × W names, 7-digit money and totals, lost)", names: ["WWWWWWWWWWWWWWWW", "MMMMMMMMMMMMMMMM", "Anastasia-Bérénic", "QQQQQQQQQQQQQQQQ"], kills: 99999, earned: 9_999_999, total: 1_311_900, newTotal: 1_234_567, endless: true, ending: "lost", rookie: true },
];

let server: { listen(): Promise<unknown>; close(): Promise<void>; resolvedUrls: { local: string[] } | null } | null = null;
let browser: Browser | null = null;
let page: Page | null = null;

/** Sets the Results screen through the page's own stores (browser code as a string: Vitest would rewrite an import()). */
const SHOW = `
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const show = async (k, insets) => {
    const ui = await import("/src/ui/uiState.ts");
    const rs = await import("/src/net/rewardsStore.ts");
    const as = await import("/src/net/accountStore.ts");
    let st = document.getElementById("rw-insets");
    if (!st) { st = document.createElement("style"); st.id = "rw-insets"; document.head.append(st); }
    st.textContent = (insets ? ".results.rw{padding:8px ${INSET.right}px ${INSET.bottom}px ${INSET.left}px !important}" : ".results.rw{padding:8px !important}") + ".dev-gear,.dev-cheats{display:none!important}";
    ui.uiStore.set({ kind: "start" });
    await wait(30);
    as.accountStore.accept(null); // a guest (Story 7.6: the nudge shows only for a guest)
    const T = [{ maxHp: 5, damage: 5, startMoney: 5, reload: 5 }, { maxHp: 5, damage: 5, startMoney: 5, reload: 4 }, { maxHp: 0, damage: 0, startMoney: 0, reload: 0 }, { maxHp: 3, damage: 0, startMoney: 0, reload: 0 }];
    const rows = k.names.map((n, i) => ({ slot: i, name: n.slice(0, 16), kills: k.kills, earned: k.earned, training: T[i] }));
    const runId = k.endless ? "1f1e2d3c-4b5a-4968-8776-655443322111" : "0f1e2d3c-4b5a-4968-8776-655443322110";
    ui.uiStore.set({ kind: "results", wave: k.wave ?? (k.endless ? 47 : 10), rows, online: !k.practice, ending: k.ending, endless: k.endless, seed: 4294967295, dawnEndsAtMs: 0, mySlot: 0, ...(k.city ? { cityCode: k.city } : {}) });
    if (!k.practice) {
      rs.rewardsStore.setRun({ runId });
      rs.rewardsStore.receive({
        runId, seed: 4294967295, status: "saved",
        lines: k.endless ? { waves: 100, boss: 50, extract: 0, endless: 655350, endlessBoss: 350 } : { waves: 100, boss: 50, extract: 100, endless: 0, endlessBoss: 0 },
        waveCount: 10, endlessWaveCount: k.endless ? 32767 : 0, rookie: !!k.rookie, total: k.total, newTotal: k.newTotal,
        ending: k.endless ? "quit" : "extracted", leftWave: k.endless ? 47 : 0,
        ...(k.nudge ? { nudge: true } : {}),
        ...(k.noUnlock ? {} : { lockedUsed: { unlockId: "grenade_launcher", name: "Grenade Launcher", price: 500 } }),
        ...(k.meta ? {
          newItems: [{ key: "head:fire", name: "Firefighter helmet", reason: "survived wave 5" }, { key: "head:laurel", name: "Laurel wreath", reason: "extracted with all four standing" }],
          loot: { wave: 9, key: "pack:cat", name: "Cat in the backpack" },
          newDistricts: [{ id: "district_2", name: "District 2" }],
        } : {}),
      });
    }
    for (let i = 0; i < 40 && !document.querySelector(".rw-btn"); i++) await wait(50);
    await wait(150);
  };
`;

/** The measures (browser code). */
const MEASURE = `
  const measure = () => {
    const cards = [...document.querySelectorAll(".rw-card")];
    const out = [];
    for (const card of cards) {
      const c = card.getBoundingClientRect();
      if (card.scrollWidth > card.clientWidth + 0.5) out.push(card.className + ": scrollWidth " + card.scrollWidth + " > " + card.clientWidth);
      for (const el of card.querySelectorAll("*")) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) continue;
        const inScroll = el.closest(".rw-scroll");
        if (r.left < c.left - 0.5 || r.right > c.right + 0.5) out.push((el.className || el.tagName) + " x " + r.left.toFixed(1) + "–" + r.right.toFixed(1) + " outside " + c.left + "–" + c.right);
        if (!inScroll && (r.top < c.top - 0.5 || r.bottom > c.bottom + 0.5)) out.push((el.className || el.tagName) + " y outside the plate");
      }
    }
    // leaves: each text node's own box, and the boxes that draw something (buttons, pictures, chips, bars)
    // what is visible of a box: cut by every ancestor that clips (the scrolls, an ellipsized name or number cell)
    const root = document.querySelector(".results.rw");
    const clipOf = (el) => {
      let k = null;
      for (let e = el; e && e !== root; e = e.parentElement) {
        const cs = getComputedStyle(e);
        if (cs.overflowX === "visible" && cs.overflowY === "visible") continue;
        const r = e.getBoundingClientRect();
        k = k ? { left: Math.max(k.left, r.left), top: Math.max(k.top, r.top), right: Math.min(k.right, r.right), bottom: Math.min(k.bottom, r.bottom) } : { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
      }
      return k;
    };
    const clip = (r, k) => { if (!k) return r; const x = Math.max(r.left, k.left), y = Math.max(r.top, k.top), R = Math.min(r.right, k.right), B = Math.min(r.bottom, k.bottom); return R > x && B > y ? { left: x, top: y, right: R, bottom: B } : null; };
    const leaves = [];
    const walker = document.createTreeWalker(document.querySelector(".results.rw"), NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!(n.textContent || "").trim()) continue;
      const rg = document.createRange(); rg.selectNodeContents(n);
      // the em box (font size tall, centred in the line's font box): Oswald's font box is ~1.5 em, so stacked lines' boxes always touch
      const fs = parseFloat(getComputedStyle(n.parentElement).fontSize);
      for (const r of rg.getClientRects()) {
        if (r.width < 0.5 || r.height < 0.5) continue;
        const pad = Math.max(0, (r.height - fs) / 2), em = { left: r.left, right: r.right, top: r.top + pad, bottom: r.bottom - pad };
        const v = clip(em, clipOf(n.parentElement)); if (v) leaves.push({ r: v, el: n.parentElement, what: n.textContent.trim().slice(0, 24) });
      }
    }
    for (const el of document.querySelectorAll(".results.rw button, .results.rw img, .rw-item__pic, .rw-slot, .rw-crate, .rw-line__bar, .rw-rookie__x, .rw-train__bars, .rw-city, .rw-cue")) {
      const r = el.getBoundingClientRect(); if (r.width < 0.5 || r.height < 0.5) continue;
      const v = clip(r, clipOf(el.parentElement)); if (v) leaves.push({ r: v, el, what: (el.className || el.tagName) + "" });
    }
    const overlaps = [];
    for (let i = 0; i < leaves.length; i++) for (let j = i + 1; j < leaves.length; j++) {
      const a = leaves[i], b = leaves[j];
      if (a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (w > 1 && h > 1) overlaps.push('"' + a.what + '" × "' + b.what + '"');
    }
    const texts = [...document.querySelectorAll(".results.rw *")].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && (n.textContent || "").trim() !== "") && e.getClientRects().length > 0);
    const minFont = Math.min(...texts.map((e) => parseFloat(getComputedStyle(e).fontSize)));
    const smallButtons = [...document.querySelectorAll(".results.rw button")].map((b) => [b, b.getBoundingClientRect()]).filter(([, r]) => r.width > 0 && (r.width < 43.5 || r.height < 43.5)).map(([b, r]) => b.className + " " + r.width.toFixed(1) + "×" + r.height.toFixed(1));
    // the fixed order: (plate, reading position) for each [data-order] — inside the scroll, its y in the content; a
    // pinned part under the scroll (the foot) comes after the whole content
    const order = [...document.querySelectorAll(".results.rw [data-order]")].map((el) => {
      const card = el.closest(".rw-card"), sc = card.querySelector(".rw-scroll"), r = el.getBoundingClientRect();
      const inScroll = el.closest(".rw-scroll");
      const below = !inScroll && sc && r.top >= sc.getBoundingClientRect().bottom - 0.5;
      const y = r.top + (inScroll ? inScroll.scrollTop : 0) + (below ? sc.scrollHeight - sc.clientHeight : 0);
      return { key: el.dataset.order, col: cards.indexOf(card), y };
    }).sort((a, b) => a.col - b.col || a.y - b.y).map((o) => o.key).filter((k, i, a) => a.indexOf(k) === i);
    // 7.13 L2: no item name clamped or cut
    const clamped = [...document.querySelectorAll(".rw-item__name, .rw-item__kicker, .rw-unlock, .rw-item__sub")].filter((e) => {
      // cut = an ellipsis, a line clamp, or a box (or a box around it in the row) that clips and is too small
      for (let x = e; x && !x.classList.contains("rw-scroll"); x = x.parentElement) {
        const cs = getComputedStyle(x);
        if (cs.textOverflow === "ellipsis" || (cs.webkitLineClamp && cs.webkitLineClamp !== "none")) return true;
        if ((cs.overflowX !== "visible" || cs.overflowY !== "visible") && (x.scrollHeight > x.clientHeight + 1 || x.scrollWidth > x.clientWidth + 1)) return true;
      }
      return false;
    }).map((e) => e.textContent);
    // the 7-digit TOTAL is not covered: scrolled into view, the point at its middle is the total itself
    let totalCovered = "";
    const tn = document.querySelector(".rw-total__n");
    if (tn) {
      tn.scrollIntoView({ block: "nearest" });
      const r = tn.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (hit !== tn && !tn.contains(hit)) totalCovered = hit ? hit.className || hit.tagName : "nothing";
      const b = document.querySelector(".rw-body"); if (b) b.scrollTop = 0;
    }
    // F1: a cut name still shows ≥ 9 characters
    const shortNames = [];
    const cv = document.createElement("canvas").getContext("2d");
    for (const e of document.querySelectorAll(".rw-name__text")) {
      if (/^(W+|M+|Q+)$/.test(e.textContent) || e.scrollWidth <= e.clientWidth + 0.5) continue; // the all-W stress names are not F1's names
      const cs = getComputedStyle(e); cv.font = cs.fontWeight + " " + cs.fontSize + " " + cs.fontFamily;
      if (cv.measureText(e.textContent.slice(0, 9) + "…").width > e.clientWidth + 0.5) shortNames.push(e.textContent + " (" + e.clientWidth.toFixed(0) + " px)");
    }
    return {
      out, overlaps, minFont, smallButtons, order, clamped, totalCovered, shortNames,
      rects: cards.map((e) => e.getBoundingClientRect()).map((r) => ({ x: r.left, y: r.top, right: r.right, bottom: r.bottom })),
      nCards: cards.length,
      you: document.querySelector(".rw-row--me .rw-you")?.textContent || "",
      note: document.querySelector("[data-testid=rewards-note]")?.textContent || "",
      trains: document.querySelectorAll("[data-testid=train-cell]").length,
      unlock: document.querySelector("[data-testid=unlock-line]")?.textContent || "",
      nudge: !!document.querySelector("[data-testid=rewards-nudge]"),
      items: [...document.querySelectorAll("[data-testid=rewards-items] .rw-item__line")].map((e) => e.textContent),
      districts: [...document.querySelectorAll(".rw-unlock--district")].map((e) => e.textContent),
      groups: [...document.querySelectorAll(".rw-body [data-group]")].map((e) => e.dataset.group),
      city: document.querySelector("[data-testid=city-code]")?.textContent || "",
      report: document.querySelector("[data-testid=results-report]")?.getAttribute("aria-label") || "",
      primary: document.querySelector(".rw-btn")?.textContent || "",
      status: document.querySelector(".rw-status")?.textContent || "",
      cues: [...document.querySelectorAll("[data-testid=scroll-cue]")].map((e) => e.dataset.cue),
    };
  };
`;

describe.skipIf(!pw)("Story 9.7f (RS1 team first, Story 9.7 AC 3): the Results layout test in a real browser", () => {
  beforeAll(async () => {
    const { createServer } = await import("vite");
    server = (await createServer({ root: CLIENT, configFile: join(CLIENT, "vite.config.ts"), logLevel: "silent", server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false } })) as unknown as typeof server;
    await server!.listen();
    try {
      browser = await pw!.chromium.launch();
    } catch {
      browser = null; // no Chromium on this machine: the tests skip
      return;
    }
    page = await browser.newPage({ viewport: { width: 568, height: 320 } });
    await page.goto(server!.resolvedUrls!.local[0] as string);
    await page.waitForSelector("#start-name", { timeout: 60_000 }); // the app is up (Vite may reload once after pre-bundling)
    await page.waitForTimeout(1500);
    await page.waitForSelector("#start-name", { timeout: 60_000 });
    await page.evaluate(`document.fonts.ready`, undefined);
  }, 90_000);
  afterAll(async () => {
    await page?.close();
    await browser?.close();
    await server?.close();
  });

  for (const c of CASES) {
    for (const insets of [true, false]) {
      for (const [w, h] of SIZES) {
        it(`${w}×${h}, ${insets ? "44/21 insets" : "no insets"}, ${c.name}: order, no overlap, inside, text ≥ 14 px, buttons ≥ 44`, async (ctx) => {
          if (!page) return ctx.skip();
          await page.setViewportSize({ width: w, height: h });
          const m = (await page.evaluate(`(async (k, insets) => { ${SHOW} ${MEASURE} await show(k, insets); return measure(); })(${JSON.stringify(c)}, ${insets})`, undefined)) as Measure;
          const L = insets ? INSET.left : 8, R = insets ? INSET.right : 8, B = insets ? INSET.bottom : 8;
          expect(m.nCards).toBe(1); // one plate (RS1)
          expect(m.out, m.out.join("\n")).toEqual([]);
          expect(m.overlaps, m.overlaps.join("\n")).toEqual([]);
          expect(m.minFont).toBeGreaterThanOrEqual(14); // F2
          expect(m.smallButtons, m.smallButtons.join("\n")).toEqual([]);
          for (const r of m.rects) {
            expect(r.x).toBeGreaterThanOrEqual(L - 0.5);
            expect(r.right).toBeLessThanOrEqual(w - R + 0.5);
            expect(r.bottom).toBeLessThanOrEqual(h - B + 0.5);
            expect(r.y).toBeGreaterThanOrEqual(0);
          }
          // the fixed order (only the sections this Results has; an empty group takes no space)
          const want = RESULTS_ORDER.filter((s) => s !== "items" || c.meta || !(c.practice || c.noUnlock));
          expect(m.order).toEqual(want);
          expect(m.clamped, m.clamped.join("\n")).toEqual([]); // 7.13 L2
          expect(m.shortNames, m.shortNames.join("\n")).toEqual([]); // F1
          expect(m.report).toBe("Report a problem"); // F5
          // re-review RR1-L1: a Results whose content fits shows no scroll cue at all (no stray "END")
          if ((c.practice || c.noUnlock) && ((w === 1920 && h === 1080) || (w === 844 && h === 390))) expect(m.cues).toEqual([]);
          expect(m.you.toUpperCase()).toBe("YOU"); // N1: my own row is marked
          expect(m.trains).toBe(c.names.length); // Story 7.5 liveness: the Train column on every row
          if (c.practice) {
            expect(m.status).toBe("Practice runs don't earn rewards");
            expect(m.groups).toEqual(["supplies"]); // nothing else takes space
            expect(m.primary).toBe("Restart");
            expect(m.totalCovered).toBe("");
            return;
          }
          expect(m.primary).toBe("Back to lobby");
          expect(m.totalCovered).toBe(""); // the owned bug: nothing on the 7-digit TOTAL
          if (c.noUnlock) {
            expect(m.groups).toEqual(["supplies"]); // review N1: the empty items / unlocks group takes no space
            expect(m.unlock).toBe("");
          } else expect(m.unlock).toBe("You used the Grenade Launcher: unlock it for 500"); // Story 7.4 K7
          if (c.meta) {
            expect(m.items).toEqual(["New item: Firefighter helmet", "New item: Laurel wreath", "Found in wave 9: Cat in the backpack"]);
            expect(m.districts).toEqual(["Unlocked: District 2coming soon"]);
          }
          if (c.endless) expect(m.note).toBe("Banked when you left (wave 47)"); // L4
          expect(m.nudge).toBe(!!c.nudge); // Story 7.6 (AC 10): drawn exactly when asked
          expect(m.city).toBe(c.city ? `City ${c.city}` : ""); // F5: only with a city code
        }, 30_000);
      }
    }
  }

  it("F5 / review L4: Report a problem opens 10.6's card over Results and holds the keyboard; Esc brings Results back with focus on Report", async (ctx) => {
    if (!page) return ctx.skip();
    await page.setViewportSize({ width: 800, height: 360 });
    const open = (await page.evaluate(
      `(async (k) => { ${SHOW} await show(k, false); document.querySelector("[data-testid=results-report]").click(); await wait(150);
        const card = document.querySelector("[data-testid=results-report-card]"), a = document.activeElement;
        return { card: !!card?.querySelector("[data-testid=report-card]"), results: !!document.querySelector(".results.rw"), inert: document.querySelector(".results.rw").inert === true, focusInCard: !!card && card.contains(a), focus: a?.tagName }; })(${JSON.stringify(CASES[1])})`,
      undefined,
    )) as { card: boolean; results: boolean; inert: boolean; focusInCard: boolean; focus: string };
    expect(open).toEqual({ card: true, results: true, inert: true, focusInCard: true, focus: "TEXTAREA" });
    // Tab never leaves the card while it is open (Results behind it is inert)
    const tabs: boolean[] = [];
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press("Tab");
      tabs.push((await page.evaluate(`!document.querySelector(".results.rw").contains(document.activeElement)`, undefined)) as boolean);
    }
    expect(tabs).toEqual([true, true, true, true, true, true]);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(150);
    const after = (await page.evaluate(`({ card: !!document.querySelector("[data-testid=results-report-card]"), results: !!document.querySelector(".results.rw"), inert: document.querySelector(".results.rw").inert === true, focus: document.activeElement?.dataset?.testid ?? "" })`, undefined)) as { card: boolean; results: boolean; inert: boolean; focus: string };
    expect(after).toEqual({ card: false, results: true, inert: false, focus: "results-report" });
  }, 30_000);
});
