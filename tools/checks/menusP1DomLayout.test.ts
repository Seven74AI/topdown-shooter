import { createRequire } from "node:module";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { layoutEvacVote } from "../../apps/client/src/ui/voteModel";
import { MENU_BUTTON_CSS_PX, MENU_BUTTON_INSET_CSS_PX } from "../../apps/client/src/ui/sizes";
import { readFileSync } from "node:fs";

/**
 * Story 9.7g (designer pick P1 Field plates, MF1 / MF3 / MF4 / MF7; Epic 7 R9): Start, the lobby and the evac vote measured
 * in a REAL browser at 568×320, 640×360, 800×360 and 844×390, all with the 44 / 21 insets forced (review L4: Start through
 * its padding, the lobby through the safe-area probe `lobbyLayout` reads, the vote through its padding and foot). Start
 * with 0–3 saved games: on screen, or (review M1) the "▾ More" cue until the bottom row is scrolled into view. The lobby:
 * every part inside the safe area, no share-link line (MF4). The vote: the head clear of the HUD's top plates and of its
 * chips, the buttons exactly at `layoutEvacVote`. Everywhere: text ≥ 14 px (MF3), buttons ≥ 44 px.
 * Skipped (never failed) where Chromium + Playwright are not installed.
 */
const CLIENT = join(__dirname, "..", "..", "apps", "client");
const SIZES = [
  [568, 320],
  [640, 360],
  [800, 360],
  [844, 390],
] as const;
const INSET = { left: 44, right: 44, bottom: 21 };
/** ☰'s plate shadow pad (`hudPlates.ts › FIXED_FRAME_PAD = FIXED_PAD`), read from the source (that module needs the DOM). */
const FIXED_FRAME_PAD = Number(/const FIXED_PAD = (\d+);/.exec(readFileSync(join(__dirname, "..", "..", "apps", "client", "src", "render", "city", "hudPlates.ts"), "utf8"))?.[1]);

type Pw = { chromium: { launch(): Promise<Browser> } };
type Browser = { newPage(o: object): Promise<Page>; close(): Promise<void> };
type Page = {
  goto(u: string): Promise<unknown>;
  waitForSelector(s: string, o?: object): Promise<unknown>;
  waitForTimeout(ms: number): Promise<void>;
  setViewportSize(s: { width: number; height: number }): Promise<void>;
  addStyleTag(o: { content: string }): Promise<unknown>;
  evaluate(src: string, arg: undefined): Promise<unknown>;
  close(): Promise<void>;
};
interface Box {
  x: number;
  y: number;
  right: number;
  bottom: number;
}
interface Measure {
  rowBelow?: boolean;
  out: string[];
  minFont: number;
  smallButtons: string[];
  texts: number;
  buttons?: { extract: Box; stay: Box };
  link?: number;
}

let pw: Pw | null = null;
try {
  pw = createRequire(__filename)("playwright") as Pw;
} catch {
  pw = null;
}

/** Shared page-side helpers: visibility, the smallest text, the small buttons, out-of-area boxes. */
const MEASURE = `
  const R = (el) => el.getBoundingClientRect();
  const visible = (el) => { const r = R(el); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none"; };
  const textEls = (root) => [...root.querySelectorAll("*")].filter((e) => visible(e) && [...e.childNodes].some((n) => n.nodeType === 3 && (n.textContent || "").trim() !== ""));
  const minFontOf = (els) => Math.min(...els.map((e) => parseFloat(getComputedStyle(e).fontSize)));
  const smallOf = (root) => [...root.querySelectorAll("button")].filter((b) => { const r = R(b); return visible(b) && (r.width < 43.5 || r.height < 43.5); }).map((b) => (b.className + ":" + b.textContent).slice(0, 60));
  const outside = (el, a) => { const r = R(el); return r.left < a.left - 0.5 || r.right > a.right + 0.5 || r.top < a.top - 0.5 || r.bottom > a.bottom + 0.5; };
  const box = (r) => ({ x: r.left, y: r.top, right: r.right, bottom: r.bottom });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const safe = { left: ${INSET.left}, right: innerWidth - ${INSET.right}, top: 0, bottom: innerHeight - ${INSET.bottom} };
`;

let server: { listen(): Promise<unknown>; close(): Promise<void>; resolvedUrls: { local: string[] } | null } | null = null;
let browser: Browser | null = null;
let page: Page | null = null;

describe.skipIf(!pw)("Story 9.7g (P1, R9): Start, lobby and vote in a real browser", () => {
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
    await page.waitForSelector("#start-name", { timeout: 60_000 }); // Vite may reload once after pre-bundling
    const { left: L, right: Rt, bottom: B } = INSET;
    await page.addStyleTag({
      content: [
        `.menu.start-screen{padding:8px ${Rt}px ${B}px ${L}px !important}`,
        `.start-more__chip{bottom:${B}px !important}`,
        // the lobby reads the safe area from a probe styled with env(): an author !important beats its inline padding
        `body > div[style*="safe-area-inset"]{padding:0 ${Rt}px ${B}px ${L}px !important}`,
        `.evac{padding:22px ${Rt}px ${B}px ${L}px !important}.evac__bottom{bottom:${B}px !important}`,
        `.dev-cheats,.dev-gear{display:none!important}`,
      ].join(""),
    });
  }, 90_000);
  afterAll(async () => {
    await page?.close();
    await browser?.close();
    await server?.close();
  });

  for (const saved of [0, 1, 2, 3])
    for (const [w, h] of SIZES)
      it(`${w}×${h}, Start with ${saved} saved game(s): on screen in the safe area, or the "▾ More" cue until scrolled (MF1), text ≥ 14, buttons ≥ 44`, async (ctx) => {
        if (!page) return ctx.skip();
        await page.setViewportSize({ width: w, height: h });
        const m = (await page.evaluate(
          `(async (k) => {
          ${MEASURE}
          const ui = await import("/src/ui/uiState.ts");
          const real = window.__realFetch || (window.__realFetch = window.fetch);
          const rows = Array.from({ length: k.saved }, (_, i) => ({ id: "r" + i, district: "downtown", wave: 6 + i, players: 2, savedAt: Date.now() - (3 + i) * 3600000, names: ["Mo", "Lea"] }));
          window.fetch = (u, o) => (String(u).endsWith("/saved-runs") ? Promise.resolve(new Response(JSON.stringify(rows), { status: 200, headers: { "content-type": "application/json" } })) : real(u, o));
          ui.uiStore.set({ kind: "settings", view: "main" });
          await wait(50);
          ui.uiStore.set({ kind: "start" });
          for (let i = 0; i < 60 && k.saved && !document.querySelector("[data-testid=saved-games]"); i++) await wait(50);
          await wait(350);
          const root = document.querySelector(".start-screen");
          root.scrollTop = 0;
          root.dispatchEvent(new Event("scroll"));
          await wait(120);
          const out = [];
          const overflow = root.scrollHeight > root.clientHeight + 1;
          const cue = () => document.querySelector("[data-testid=start-more]");
          if (k.saved && root.querySelectorAll(".saved-games__row").length !== k.saved) out.push("saved rows: " + root.querySelectorAll(".saved-games__row").length);
          if (k.saved <= 1 && overflow) out.push("MF1: with " + k.saved + " saved game(s) the screen must fit");
          // re-review RR1-L1: the cue follows the bottom row, not the overflow: shown while the row's middle is below the
          // visible bottom (the safe area's edge), hidden once the row is (mostly) on screen
          const row = root.querySelector(".start-tv"); // Story 16.8 review L7: the last line on the page
          const rowBelow = (R(row).top + R(row).bottom) / 2 > safe.bottom + 0.5; // 16.8 re-review R2: its middle
          if (rowBelow) {
            if (!cue()) out.push("bottom row below the fold but no ▾ More cue");
            else {
              if (outside(cue(), safe)) out.push("the cue is outside the safe area " + JSON.stringify(box(R(cue()))));
              // never over a button label
              for (const b of root.querySelectorAll("button")) {
                if (!visible(b)) continue;
                const rg = document.createRange(); rg.selectNodeContents(b); const tr = rg.getBoundingClientRect(); const c = R(cue());
                if (tr.width > 0 && tr.left < c.right && c.left < tr.right && tr.top < c.bottom && c.top < tr.bottom) out.push("the cue covers the label of " + b.textContent.trim());
              }
            }
          } else if (cue()) out.push("a ▾ More cue while most of the bottom row is on screen " + JSON.stringify(box(R(row))));
          if (overflow) {
            root.scrollTop = root.scrollHeight;
            root.dispatchEvent(new Event("scroll"));
            await wait(150);
            if (cue()) out.push("the cue stays after scrolling to the end");
            for (const el of root.querySelectorAll(".start-tv button, .start-tv a")) if (visible(el) && outside(el, safe)) out.push("bottom row not reachable " + JSON.stringify(box(R(el))));
          } else {
            for (const el of root.querySelectorAll("button, input, #start-title, .start-field, .saved-games")) if (visible(el) && outside(el, safe)) out.push((el.id || el.className || el.tagName) + " off screen " + JSON.stringify(box(R(el))));
          }
          const t = textEls(root);
          const res = { out, minFont: minFontOf(t), smallButtons: smallOf(root), texts: t.length, rowBelow };
          root.scrollTop = 0;
          return res;
        })(${JSON.stringify({ saved })})`,
          undefined,
        )) as Measure;
        expect(m.out, m.out.join("\n")).toEqual([]);
        expect(m.texts).toBeGreaterThan(6); // liveness
        // re-review RR1-L1's cases: a mostly visible bottom row gets no cue; a row below the fold gets it (both paths run)
        if (w === 568 && saved === 2) expect(m.rowBelow).toBe(true); // Story 16.8 review L7: the TV line is under the fold
        if (w === 844 && saved === 2) expect(m.rowBelow).toBe(false);
        if (w === 640 && saved === 2) expect(m.rowBelow).toBe(true); // 12 of its 44 px are on screen
        if (w === 568 && saved === 3) expect(m.rowBelow).toBe(true);
        expect(m.minFont).toBeGreaterThanOrEqual(14);
        expect(m.smallButtons).toEqual([]);
      });

  for (const guest of [false, true])
    for (const [w, h] of SIZES)
      it(`${w}×${h}, lobby (${guest ? "guest, 2 players" : "host, 3 players"}): parts inside the safe area, no link line (MF4), text ≥ 14, buttons ≥ 44`, async (ctx) => {
        if (!page) return ctx.skip();
        await page.setViewportSize({ width: w, height: h });
        const m = (await page.evaluate(
          `(async (k) => {
          ${MEASURE}
          const ui = await import("/src/ui/uiState.ts");
          const ls = await import("/src/net/lobbyStore.ts");
          const names = ["Mo", "Anastasia-Bérénic", "WWWWWWWWWWWWWWWW"];
          const players = (k.guest ? names.slice(0, 2) : names).map((n, i) => ({ playerId: "p" + i, slot: i, name: n, ready: i !== 1, look: "" }));
          ls.lobbyStore["set"]({ code: "KX4P", phase: "lobby", hostSlot: 0, players, localPlayerId: k.guest ? "p1" : "p0", district: "downtown", districtsOpen: 3, districtReset: "", districtResetSeq: 0, left: [], resumeWave: 0 });
          ui.uiStore.set({ kind: "start" });
          await wait(50);
          ui.uiStore.set({ kind: "lobby", code: "KX4P" }); // mounted fresh: it reads the (forced) safe area
          await wait(250);
          const root = document.querySelector(".lobby");
          const out = [];
          for (const el of root.querySelectorAll(":scope > *, .lobby-card__ring")) if (visible(el) && !el.classList.contains("lobby__notice") && outside(el, safe)) out.push(el.className + " outside the safe area " + JSON.stringify(box(R(el))));
          for (const card of root.querySelectorAll(".lobby-card")) for (const el of card.querySelectorAll(".lobby-card__name *, .lobby-card__tags *")) if (visible(el) && outside(el, R(card))) out.push(el.className + " past its card");
          const t = textEls(root).filter((e) => !e.classList.contains("lobby__notice"));
          return { out, minFont: minFontOf(t), smallButtons: smallOf(root), texts: t.length, link: root.querySelectorAll(".lobby__link").length };
        })(${JSON.stringify({ guest })})`,
          undefined,
        )) as Measure;
        expect(m.out, m.out.join("\n")).toEqual([]);
        expect(m.texts).toBeGreaterThan(8);
        expect(m.minFont).toBeGreaterThanOrEqual(14);
        expect(m.smallButtons).toEqual([]);
        expect(m.link).toBe(0);
      });

  it("designer G1: exactly one amber lobby action per state (READY while not ready, then the host's Start)", async (ctx) => {
    if (!page) return ctx.skip();
    await page.setViewportSize({ width: 568, height: 320 });
    const got = (await page.evaluate(
      `(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const ui = await import("/src/ui/uiState.ts");
      const ls = await import("/src/net/lobbyStore.ts");
      const amber = () => [...document.querySelectorAll(".lobby__btn--primary")].filter((b) => !b.disabled).map((b) => b.textContent.trim().split(" ")[0].toLowerCase());
      const states = { hostNotReady: [false, true, true], allReady: [true, true, true], guestNotReady: [true, false, true] };
      const out = {};
      for (const [name, ready] of Object.entries(states)) {
        const players = ready.map((r, i) => ({ playerId: "p" + i, slot: i, name: "P" + i, ready: r, look: "" }));
        ls.lobbyStore["set"]({ code: "KX4P", phase: "lobby", hostSlot: 0, players, localPlayerId: "p0", district: "downtown", districtsOpen: 3, districtReset: "", districtResetSeq: 0, left: [], resumeWave: 0 });
        ui.uiStore.set({ kind: "lobby", code: "KX4P" });
        await wait(150);
        out[name] = amber();
      }
      return out;
    })()`,
      undefined,
    )) as Record<string, string[]>;
    expect(got.hostNotReady).toEqual(["ready"]);
    expect(got.allReady).toEqual(["start"]);
    expect(got.guestNotReady).toEqual([]);
  });

  for (const result of [false, true])
    for (const [w, h] of [...SIZES, [600, 340] as const])
      it(`${w}×${h}, evac vote (${result ? "result beat" : "voting"}): head at the page's top and clear of the chips, buttons at layoutEvacVote (inset 21), text ≥ 14`, async (ctx) => {
        if (!page) return ctx.skip();
        await page.setViewportSize({ width: w, height: h });
        const m = (await page.evaluate(
          `(async (k) => {
          ${MEASURE}
          const ui = await import("/src/ui/uiState.ts");
          const vm = await import("/src/ui/voteModel.ts");
          ui.uiStore.set({ kind: "playing", menu: "closed", online: true });
          vm.voteStore.set({ open: true, ringFrac: k.result ? 0 : 0.6, secondsLeft: k.result ? 0 : 9, mine: 1, pending: false, result: k.result ? "EXTRACT · 3 – 1" : "", canVote: true,
            chips: [{ slot: 0, vote: 1, mine: true, dimmed: false }, { slot: 1, vote: 2, mine: false, dimmed: false }, { slot: 2, vote: k.result ? 1 : 0, mine: false, dimmed: false }, { slot: 3, vote: k.result ? 1 : 0, mine: false, dimmed: !k.result }] });
          await wait(200);
          const root = document.querySelector("[data-testid=evac-vote]");
          const out = [];
          for (const el of root.querySelectorAll("*")) if (visible(el) && outside(el, safe)) out.push((el.className.baseVal ?? el.className) + " outside the safe area");
          const head = R(root.querySelector(".evac__head"));
          const chips = R(root.querySelector(".evac__chips"));
          if (head.bottom > chips.top - 2) out.push("head runs into the chips");
          // review RR2-L1: ☰ stays during the vote (designer G3): the head ends left of its plate (HudScene.layoutMenuButton)
          if (head.right > k.menuLeft + 0.5) out.push("head over ☰: right " + head.right + " > " + k.menuLeft);
          if (Math.abs(head.top - 22) > 1) out.push("head not at the page's top (22 px, designer G3): " + head.top);
          const t = textEls(root);
          const btn = (sel) => box(R(root.querySelector(sel)));
          const res = { out, minFont: minFontOf(t), smallButtons: smallOf(root), texts: t.length, buttons: { extract: btn(".evac__btn--extract"), stay: btn(".evac__btn--stay") } };
          vm.voteStore.set(vm.CLOSED_VOTE);
          return res;
        })(${JSON.stringify({ result, menuLeft: w - INSET.right - MENU_BUTTON_INSET_CSS_PX - MENU_BUTTON_CSS_PX - FIXED_FRAME_PAD })})`,
          undefined,
        )) as Measure;
        expect(m.out, m.out.join("\n")).toEqual([]);
        expect(m.texts).toBeGreaterThan(6);
        expect(m.minFont).toBeGreaterThanOrEqual(14);
        expect(m.smallButtons).toEqual([]);
        expect(FIXED_FRAME_PAD).toBeGreaterThan(0); // the pad was read (a NaN would let the ☰ check pass silently)
        const L = layoutEvacVote(w, h, INSET.bottom);
        for (const [k, b] of [
          ["extract", m.buttons!.extract],
          ["stay", m.buttons!.stay],
        ] as const) {
          const want = L[k];
          expect(b.x, k).toBeCloseTo(want.x, 0);
          expect(b.y, k).toBeCloseTo(want.y, 0);
          expect(b.right - b.x, k).toBeCloseTo(want.w, 0);
          expect(b.bottom - b.y, k).toBeCloseTo(want.h, 0);
        }
      });
});
