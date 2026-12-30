import { createRequire } from "node:module";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GAMEPAD_STUB } from "./padStub";

/**
 * Story 17.2 (AC 1–4, 7): EVERY screen walked by controller only, in a REAL browser (Chromium + the Vite dev client, like
 * the other DOM checks) at 1280×720 and 1920×1080. `navigator.getGamepads` is stubbed (no real controller in CI); each
 * screen is set through the page's own stores, as the other DOM checks do (no server here).
 *
 * Per screen (`tour` below, run inside the page):
 * - a first press only takes over: the ring shows, drawn (3 px outline) on a control of the dialog on top;
 * - the d-pad reaches EVERY control of that dialog: the test asks the page's own navigation (`nextFocus` on the real
 *   boxes) for the next step towards a control not seen yet, presses that direction on the stubbed controller through
 *   the menu driver's real `poll`, and reads where the ring really went. A control never reached fails the test;
 * - A / ✕ on each button or switch presses THAT control (the press is caught before the screen's handler: nothing is
 *   bought, deleted or left during the walk); a text field has the keyboard; a slider and a picker move with ◀ ▶ and
 *   are put back;
 * - B / ○ does the screen's Back (its real handler runs), or nothing where a screen has no Back.
 *
 * Then by hand-written steps: the Settings switch and slider change the saved setting, a text field is typed on the
 * keyboard without losing the controller, the focus comes back when a confirm step closes, the mouse takes the menus
 * back, the PlayStation names show, the dawn is skipped with A, the vote is cast with A.
 *
 * The polls here are driven by the test, one per button change, not by the page's 60 Hz loop (the repeat timing is in
 * `focusNav.test.ts`). NOT checked here: a real controller, Safari and Firefox, the lobby and the account forms against
 * a real server (their buttons are reached and pressed; what the server answers is not), the TV link question after a scan (it needs the server's ticket), the in-run menu's actions in a
 * real run (`padBuildDomLayout.test.ts` opens and closes it in one).
 * Skipped (never failed) where Chromium + Playwright are not installed.
 */
const CLIENT = join(__dirname, "..", "..", "apps", "client");
const SHARED = join(__dirname, "..", "..", "packages", "shared", "src", "index.ts");
const SIZES: ReadonlyArray<readonly [number, number]> = [
  [1280, 720],
  [1920, 1080],
];

type Pw = { chromium: { launch(): Promise<Browser> } };
type Browser = { newPage(o: object): Promise<Page>; close(): Promise<void> };
type Page = {
  goto(u: string): Promise<unknown>;
  addInitScript(script: { content: string }): Promise<void>;
  setViewportSize(s: { width: number; height: number }): Promise<void>;
  waitForFunction(src: string, arg: undefined, o: object): Promise<unknown>;
  evaluate(src: string): Promise<unknown>;
  keyboard: { type(text: string): Promise<void> };
  mouse: { move(x: number, y: number, o?: object): Promise<void> };
  on(ev: "pageerror", fn: (e: Error) => void): void;
  close(): Promise<void>;
};

let pw: Pw | null = null;
try {
  pw = createRequire(__filename)("playwright") as Pw;
} catch {
  pw = null;
}

const XBOX = "Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)";
const DUALSENSE = "DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)";

/** Helpers every page script starts with: the stores, the stubbed controller's presses, a clean start screen. */
const HELPERS = `
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const ui = await import("/src/ui/uiState.ts");
  const ls = await import("/src/net/lobbyStore.ts");
  const as = await import("/src/net/accountStore.ts");
  const sh = await import("/src/ui/shopStore.ts");
  const vm = await import("/src/ui/voteModel.ts");
  const mi = await import("/src/ui/menuItems.ts");
  const st = await import("/src/settings/settings.ts");
  const dom = await import("/src/ui/domFocus.ts");
  const nav = await import("/src/input/focusNav.ts");
  const pm = (await import("/src/ui/padMenu.ts")).padMenu();
  const B = { a: 0, b: 1, up: 12, down: 13, left: 14, right: 15 };
  const DIR = [B.up, B.right, B.down, B.left];
  // every poll of the walk is half a second after the last one: a dialog the controller did not open takes no A / B
  // for 400 ms (review M3), and the walk presses one button per poll. The M3 cases drive the clock themselves.
  window.__padClock = window.__padClock || { t: performance.now() + 5000 };
  const poll = () => pm.poll(navigator.getGamepads(), (window.__padClock.t += 500));
  const press = (b) => { window.__btn(0, b, true); poll(); window.__btn(0, b, false); poll(); };
  const ring = () => document.querySelector("[data-pad-ring]");
  const name = (e) => !e ? "none" : (e.getAttribute("data-testid") || e.getAttribute("aria-label") || (e.textContent || "").trim().slice(0, 30) || e.tagName);
  const takeOver = () => { if (!pm.isActive) press(B.a); else poll(); };
  const requests = [];
  if (!window.__origRequest) window.__origRequest = ui.uiStore.request.bind(ui.uiStore);
  const room = (phase, players) => ls.lobbyStore["set"]({ code: "ABCD", phase, hostSlot: 0, players: players ?? [0, 1, 2].map((i) => ({ playerId: "p" + i, slot: i, name: ["Ana", "Bo", "Max"][i], ready: i > 0, look: "" })), localPlayerId: "p0", district: "downtown", districtsOpen: 7, difficulty: 2, difficultyOpen: 7, cityCode: "", cityError: "", cityErrorSeq: 0, districtReset: "", districtResetSeq: 0, left: [] });
  const openShop = async () => {
    const S = await import("/@fs${SHARED}");
    const cs = await import("/src/ui/cardStats.ts");
    const b = S.loadBalance();
    const catalog = S.cardCatalog(b);
    const cardPrices = {}; for (const x of catalog) cardPrices[x.id] = S.cardPrice(b, x.id, 5) ?? x.basePrice;
    let s = sh.shopStep(sh.shopStore.get(), { type: "close" }).state;
    const step = (i) => { s = sh.shopStep(s, i).state; };
    step({ type: "open", catalog, cardPrices, cardStats: cs.cardStatLines(b), upgradePrices: { smg: 120, shotgun: 150, pistol: 100 }, maxLevel: 4, gear: S.allGear(b), consumables: S.shopConsumables(b) });
    step({ type: "sync", wallet: 4000, slots: ["smg", "shotgun"], levels: [2, 4], gearMask: 0, slotItem: null, slotCount: 0 });
    step({ type: "offer", build: 5, offer: { build: 5, rev: 0, cards: catalog.slice(0, 6).map((c) => c.id), sold: 0, rerollPrice: 20, canReroll: true, borrowed: 0, lender: -1, lenderName: "" } });
    sh.shopStore.set(s);
  };
  const vote = (mine) => vm.voteStore.set(vm.voteView(true, 300, 600, 30, [{ slot: 0, vote: 0, standing: true, mine: true }, { slot: 1, vote: 1, standing: true, mine: false }], mine, false));
  const reset = async () => {
    ui.uiStore.request = window.__origRequest;
    vm.voteStore.set(vm.CLOSED_VOTE);
    sh.shopStore.set(sh.shopStep(sh.shopStore.get(), { type: "close" }).state);
    as.accountStore.accept(null);
    ui.uiStore.set({ kind: "start" });
    await wait(40);
  };
  const results = (dawnMs, online) => ui.uiStore.set({ kind: "results", wave: 10, rows: [0, 1].map((i) => ({ slot: i, name: ["Ana", "Bo"][i], kills: 12, earned: 300, training: { maxHp: 1, damage: 1, startMoney: 0, reload: 0 } })), online, ending: "extracted", endless: false, seed: 77, dawnEndsAtMs: dawnMs > 0 ? performance.now() + dawnMs : 0, mySlot: 0 });
`;

/** The walk of the dialog on top (see the file's comment). */
const TOUR = `
  const tour = async () => {
    const probe = new dom.DomFocusHost(() => document.getElementById("ui"));
    const controls = () => { probe.layer(); const out = []; probe.collect(out); return out; };
    const box = (e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
    const problems = [];
    const seen = new Set();
    const names = [];
    let caught = null;
    const catcher = (e) => { if (e.type === "click") caught = e.target; e.stopImmediatePropagation(); e.preventDefault(); };
    const visit = (el) => {
      seen.add(el);
      names.push(name(el));
      const kind = dom.controlKind(el);
      if (el.getAttribute("data-pad-ring") !== kind) problems.push(name(el) + ": the ring's kind is " + el.getAttribute("data-pad-ring"));
      if (kind === "text") {
        if (document.activeElement !== el) problems.push(name(el) + ": a text field without the keyboard");
        return;
      }
      if (kind === "range" || kind === "select") {
        const before = el.value;
        press(B.right);
        let moved = el.value !== before;
        if (moved) press(B.left);
        else { press(B.left); moved = el.value !== before; press(B.right); } // it was at its top
        if (!moved) problems.push(name(el) + ": ◀ ▶ did not change it");
        if (el.value !== before) problems.push(name(el) + ": not put back (" + before + " → " + el.value + ")");
        if (ring() !== el) problems.push(name(el) + ": ◀ ▶ moved the ring off it");
        return;
      }
      caught = null;
      for (const t of ["click", "pointerdown", "pointerup"]) window.addEventListener(t, catcher, true);
      press(B.a);
      for (const t of ["click", "pointerdown", "pointerup"]) window.removeEventListener(t, catcher, true);
      if (caught !== el && !(caught && el.contains(caught))) problems.push(name(el) + ": A pressed " + name(caught));
    };
    takeOver();
    await wait(30);
    poll();
    const first = ring();
    if (!first) return { count: controls().length, names, problems: ["no ring after the first press"], unreached: [], outline: "", presses: 0 };
    const cs = getComputedStyle(first);
    const outline = cs.outlineStyle + " " + cs.outlineWidth;
    visit(first);
    let presses = 0;
    let unreached = [];
    for (;;) {
      const list = controls();
      const todo = list.filter((e) => !seen.has(e));
      if (todo.length === 0) break;
      const from = list.indexOf(ring());
      if (from < 0) { problems.push("the ring left the dialog"); break; }
      // the page's own navigation, breadth first, to the nearest control not seen yet
      const rects = list.map(box);
      const firstDir = new Array(list.length).fill(-1);
      const done = new Array(list.length).fill(false);
      done[from] = true;
      const queue = [from];
      let step = -1;
      while (queue.length > 0 && step < 0) {
        const i = queue.shift();
        const k = dom.controlKind(list[i]);
        for (let d = 0; d < 4; d++) {
          if ((d === 1 || d === 3) && (k === "range" || k === "select" || k === "switch")) continue; // ◀ ▶ change these
          const j = nav.nextFocus(rects, list.length, i, d);
          if (j < 0 || done[j]) continue;
          done[j] = true;
          firstDir[j] = i === from ? d : firstDir[i];
          if (!seen.has(list[j])) { step = firstDir[j]; break; }
          queue.push(j);
        }
      }
      if (step < 0) { unreached = todo.map(name); break; }
      const was = ring();
      press(DIR[step]);
      presses++;
      const now = ring();
      if (!now) { problems.push("the ring vanished after a press from " + name(was)); break; }
      if (now === was) { problems.push("a press from " + name(was) + " went nowhere (direction " + step + ")"); break; }
      if (!seen.has(now)) visit(now);
      if (presses > list.length * 10 + 60) { unreached = todo.map(name); problems.push("too many presses"); break; }
    }
    return { count: controls().length, names, problems, unreached, outline, presses };
  };
`;

interface Tour {
  count: number;
  names: string[];
  problems: string[];
  unreached: string[];
  outline: string;
  presses: number;
}
interface Walk {
  tour: Tour;
  layer: string;
  back: boolean;
  backSeen: string;
}

interface Kit {
  id: string;
  /** Page code that shows the screen (the helpers are in scope). */
  setup: string;
  /** The dialog on top must be this one (its `data-testid`, or part of its name). */
  layer: string;
  /** At least this many controls (liveness: the screen really drew). */
  min: number;
  /** Page expression, true after B / ○ (`u` = the UI state, `requests` = what the in-run menu asked for). */
  back: string;
  /** The ring as drawn (default: the 3 px outline; the dawn's full-width line turns yellow instead). */
  outline?: string;
}

const menu = (state: string): string => `room("build"); mi.menuRemoveTarget.set({ playerId: "p1", name: "Bo" }); ui.uiStore.set({ kind: "playing", menu: "${state}", online: true });`;
const account = (view: string, extra = ""): string => `${extra} ui.uiStore.set({ kind: "account", view: "${view}", back: { kind: "start" }${view === "code" ? ', code: "ABCD-EFGH-JKLM"' : ""} });`;

const KITS: readonly Kit[] = [
  { id: "start screen", setup: ``, layer: "", min: 4, back: `u.kind === "start"` },
  { id: "lobby (host)", setup: `room("lobby"); ui.uiStore.set({ kind: "lobby", code: "ABCD" });`, layer: "", min: 4, back: `u.kind === "lobby"` },
  { id: "lobby: district, difficulty and city sheet", setup: `room("lobby"); ui.uiStore.set({ kind: "lobby", code: "ABCD" }); await wait(120); document.querySelector("button.lobby__district").click();`, layer: "", min: 3, back: `!document.querySelector("[data-testid=district-sheet]") && u.kind === "lobby"` },
  { id: "lobby: remove a player?", setup: `room("lobby"); ui.uiStore.set({ kind: "lobby", code: "ABCD" }); await wait(120); document.querySelector("[data-testid=lobby-remove]").click();`, layer: "", min: 2, back: `u.kind === "lobby" && document.querySelectorAll("[role=alertdialog]").length === 0` },
  { id: "progress (unlocks)", setup: `ui.uiStore.set({ kind: "progress", back: { kind: "start" } });`, layer: "progress-hub", min: 3, back: `u.kind === "start"` },
  { id: "progress: training", setup: `ui.uiStore.set({ kind: "progress", back: { kind: "start" } }); await wait(120); document.querySelector('[data-tab="training"]').click();`, layer: "progress-hub", min: 3, back: `u.kind === "start"` },
  { id: "survivor editor", setup: `ui.uiStore.set({ kind: "survivor", back: { kind: "progress", back: { kind: "start" } } });`, layer: "", min: 6, back: `u.kind === "progress"` },
  { id: "account: save", setup: account("save"), layer: "", min: 3, back: `u.kind === "start"` },
  { id: "account: log in", setup: account("login"), layer: "", min: 3, back: `u.kind === "start"` },
  { id: "account: forgot", setup: account("forgot"), layer: "", min: 3, back: `u.kind === "start"` },
  { id: "account: the code card", setup: account("code"), layer: "", min: 1, back: `u.kind !== "account" || u.view === "code"` },
  { id: "account: log out?", setup: account("logout", `as.accountStore.accept("ana");`), layer: "", min: 2, back: `u.kind === "start"` },
  { id: "account: TV code (guest)", setup: account("tv"), layer: "tv-code", min: 2, back: `u.kind === "start"` },
  { id: "account: TV code (logged in)", setup: account("tv", `as.accountStore.accept("ana");`), layer: "tv-code", min: 2, back: `u.kind === "start"` },
  { id: "account: my TVs", setup: account("tvs", `as.accountStore.accept("ana");`), layer: "tv-list", min: 2, back: `u.kind === "start"` },
  { id: "settings", setup: `ui.uiStore.set({ kind: "settings", view: "main" });`, layer: "", min: 8, back: `u.kind === "start"` },
  { id: "settings: delete my progress?", setup: `ui.uiStore.set({ kind: "settings", view: "delete" });`, layer: "", min: 2, back: `u.kind === "settings" && u.view === "main"` },
  { id: "settings: report a problem", setup: `ui.uiStore.set({ kind: "settings", view: "report" });`, layer: "", min: 3, back: `u.kind === "settings" && u.view === "main"` },
  { id: "in-run menu", setup: menu("open"), layer: "", min: 3, back: `requests.includes("menu:resume")` },
  { id: "in-run menu: leave?", setup: menu("confirmLeave"), layer: "", min: 2, back: `requests.includes("menu:cancel")` },
  { id: "in-run menu: players", setup: menu("players"), layer: "", min: 3, back: `requests.includes("menu:back")` },
  { id: "in-run menu: remove?", setup: menu("confirmRemove"), layer: "", min: 2, back: `requests.includes("menu:cancel")` },
  { id: "in-run menu: save and quit?", setup: menu("confirmSave"), layer: "", min: 2, back: `requests.includes("menu:cancel")` },
  { id: "in-run menu: settings", setup: menu("settings"), layer: "", min: 8, back: `requests.includes("menu:back")` },
  { id: "in-run menu: report a problem", setup: menu("report"), layer: "", min: 3, back: `requests.includes("menu:back") || requests.includes("menu:cancel")` },
  { id: "shop", setup: `room("build"); ui.uiStore.set({ kind: "playing", menu: "closed", online: true }); await openShop();`, layer: "", min: 8, back: `requests.some((r) => r.startsWith("shop:") && r.includes("close"))` },
  { id: "vote", setup: `room("build"); ui.uiStore.set({ kind: "playing", menu: "closed", online: true }); vote(0);`, layer: "evac-vote", min: 2, back: `vm.voteStore.get().open` },
  { id: "results (practice)", setup: `results(0, false);`, layer: "", min: 2, back: `u.kind === "results"` },
  { id: "results (online)", setup: `room("results"); results(0, true);`, layer: "", min: 2, back: `u.kind === "results"` },
  { id: "the dawn", setup: `results(60000, false);`, layer: "dawn", min: 1, back: `u.kind === "results"`, outline: "none 0px" },
];

let server: { listen(): Promise<unknown>; close(): Promise<void>; resolvedUrls: { local: string[] } | null } | null = null;
let browser: Browser | null = null;
let page: Page | null = null;
const errors: string[] = [];

const inPage = (body: string): Promise<unknown> => page!.evaluate(`(async () => { ${HELPERS} ${TOUR} ${body} })()`);

describe.skipIf(!pw)("Story 17.2: every screen by controller only (Chromium, stubbed navigator.getGamepads)", () => {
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
    page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on("pageerror", (e) => errors.push(String(e?.message ?? e)));
    await page.addInitScript({ content: GAMEPAD_STUB });
    await page.goto(server!.resolvedUrls!.local[0] as string);
    await page.waitForFunction(`!!document.querySelector("#ui [role=dialog]")`, undefined, { timeout: 60_000, polling: 250 });
    // a controller is plugged in; the dev build's own buttons are outside every dialog (hidden: not part of the game)
    await page.evaluate(`(() => { window.__pad(0, ${JSON.stringify(XBOX)}); const s = document.createElement("style"); s.textContent = ".dev-gear,.dev-cheats{display:none!important}"; document.head.append(s); })()`);
  }, 90_000);
  afterAll(async () => {
    await page?.close();
    await browser?.close();
    await server?.close();
  });

  for (const [w, h] of SIZES) {
    for (const k of KITS) {
      it(`${w}×${h}, ${k.id}: the ring reaches every control, A presses it, B goes back`, async (ctx) => {
        if (!page) return ctx.skip();
        await page.setViewportSize({ width: w, height: h });
        const got = (await inPage(`
          await reset();
          ${k.setup}
          await wait(180);
          const t = await tour();
          const layerEl = dom.topDialog(document.getElementById("ui"));
          const layer = layerEl ? dom.layerName(layerEl) : "";
          ui.uiStore.request = (...a) => { requests.push(a.map((x) => (typeof x === "object" ? JSON.stringify(x) : String(x))).join(":")); return window.__origRequest(...a); };
          press(B.b);
          await wait(150);
          const u = ui.uiStore.get();
          const back = !!(${k.back});
          const backSeen = JSON.stringify(u).slice(0, 120) + " " + requests.join(",");
          await reset();
          return { tour: t, layer, back, backSeen };
        `)) as Walk;
        const t = got.tour;
        expect(got.layer, "the dialog on top").toContain(k.layer);
        expect(t.problems, t.problems.join("\n")).toEqual([]);
        expect(t.unreached, `never reached: ${t.unreached.join(" | ")} (reached: ${t.names.join(" | ")})`).toEqual([]);
        expect(t.count, t.names.join(" | ")).toBeGreaterThanOrEqual(k.min); // liveness: the screen drew its controls
        expect(t.names.length).toBeGreaterThanOrEqual(t.count);
        expect(t.outline).toBe(k.outline ?? "solid 3px"); // the ring is drawn
        expect(got.back, `B / ○: ${got.backSeen}`).toBe(true);
        expect(errors).toEqual([]);
      });
    }
  }

  it("the first press only takes over; the mouse takes the menus back and a press returns to the same control", async (ctx) => {
    if (!page) return ctx.skip();
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.mouse.move(300, 300);
    await page.mouse.move(340, 340, { steps: 4 });
    const a = (await inPage(`
      await reset();
      const before = { active: pm.isActive, ring: !!ring(), hints: !!document.querySelector("[data-testid=pad-hints]") };
      press(B.a); await wait(60);
      const took = { active: pm.isActive, kind: ui.uiStore.get().kind, ring: name(ring()), hints: !!document.querySelector("[data-testid=pad-hints]") };
      press(B.down); press(B.down);
      return { before, took, moved: name(ring()) };
    `)) as { before: { active: boolean; ring: boolean; hints: boolean }; took: { active: boolean; kind: string; ring: string; hints: boolean }; moved: string };
    expect(a.before).toEqual({ active: false, ring: false, hints: false });
    expect(a.took.active).toBe(true);
    expect(a.took.kind).toBe("start"); // the press that took over pressed nothing
    expect(a.took.ring).not.toBe("none");
    expect(a.took.hints).toBe(true);
    expect(a.moved).not.toBe(a.took.ring);
    await page.mouse.move(600, 500, { steps: 6 });
    const b = (await inPage(`
      await wait(60);
      const off = { active: pm.isActive, ring: !!ring(), hints: !!document.querySelector("[data-testid=pad-hints]") };
      press(B.a); await wait(60);
      return { off, back: name(ring()), kind: ui.uiStore.get().kind };
    `)) as { off: { active: boolean; ring: boolean; hints: boolean }; back: string; kind: string };
    expect(b.off).toEqual({ active: false, ring: false, hints: false });
    expect(b.back).toBe(a.moved);
    expect(b.kind).toBe("start");
  });

  it("Settings: a switch flips with A and with ◀ ▶, a slider moves with ◀ ▶, and both are saved", async (ctx) => {
    if (!page) return ctx.skip();
    const got = (await inPage(`
      await reset();
      ui.uiStore.set({ kind: "settings", view: "main" });
      await wait(150);
      takeOver();
      const dialog = dom.topDialog(document.getElementById("ui"));
      const sw = dialog.querySelector("[role=switch]");
      const range = dialog.querySelector("input[type=range]");
      const saved = () => JSON.stringify(st.settingsStore ? st.settingsStore.get() : st.getSettings());
      const s0 = saved();
      pm.scope.focus(sw); poll();
      const on0 = sw.getAttribute("aria-checked");
      press(B.a); await wait(40); const on1 = sw.getAttribute("aria-checked");
      const sFlip = saved();
      press(on1 === "true" ? B.left : B.right); await wait(40); const on2 = sw.getAttribute("aria-checked");
      press(on2 === "true" ? B.right : B.left); await wait(40); const on3 = sw.getAttribute("aria-checked");
      const s1 = saved();
      const ringOnSwitch = ring() === sw || name(ring()) === name(sw);
      pm.scope.focus(range); poll();
      const v0 = range.value;
      const dir = Number(v0) > Number(range.min) ? B.left : B.right;
      press(dir); await wait(40); const v1 = dialog.querySelector("input[type=range]").value;
      const s2 = saved();
      press(dir === B.left ? B.right : B.left); await wait(40); const v2 = dialog.querySelector("input[type=range]").value;
      return { on0, on1, on2, on3, s0, sFlip, s1, s2, v0, v1, v2, ringOnSwitch, kind: document.querySelector("[data-testid=pad-hints]").textContent };
    `)) as Record<string, string | boolean>;
    expect(got.on1).not.toBe(got.on0); // A flips
    expect(got.on2).not.toBe(got.on1); // ◀ off / ▶ on
    expect(got.on3).toBe(got.on2); // the same side again changes nothing
    expect(got.sFlip).not.toBe(got.s0); // saved
    expect(got.s1).toBe(got.s0); // flipped back with ◀ ▶
    expect(got.ringOnSwitch).toBe(true); // the redraw kept the ring
    expect(got.v1).not.toBe(got.v0);
    expect(got.s2).not.toBe(got.s1);
    expect(got.v2).toBe(got.v0);
    expect(String(got.kind)).toContain("◀ ▶"); // the strip says what ◀ ▶ do on a slider
  });

  it("a text field takes the focus from the controller and is typed on the keyboard; the controller stays the input", async (ctx) => {
    if (!page) return ctx.skip();
    await inPage(`
      await reset();
      takeOver();
      const field = dom.topDialog(document.getElementById("ui")).querySelector("input[type=text], input:not([type])");
      field.value = ""; field.dispatchEvent(new Event("input", { bubbles: true }));
      pm.scope.focus(field); poll();
      window.__field = field;
    `);
    await page.keyboard.type("Pad");
    const got = (await inPage(`
      await wait(40);
      const f = window.__field;
      const typed = f.value, focused = document.activeElement === f, active = pm.isActive, ringOn = ring() === f;
      press(B.down); await wait(30);
      return { typed, focused, active, ringOn, left: ring() !== f && document.activeElement !== f, still: pm.isActive };
    `)) as Record<string, unknown>;
    expect(got).toEqual({ typed: "Pad", focused: true, active: true, ringOn: true, left: true, still: true });
  });

  it("review M4 + L1: a mouse nudge leaves the typing in its field; B never throws typed text away", async (ctx) => {
    if (!page) return ctx.skip();
    await inPage(`
      await reset();
      takeOver();
      ui.uiStore.set({ kind: "account", back: { kind: "start" } });
      await wait(150); poll();
      const field = dom.topDialog(document.getElementById("ui")).querySelector("input[type=text], input[type=email], input:not([type])");
      pm.scope.focus(field); poll();
      window.__field = field;
      window.__was = field.value;
    `);
    await page.keyboard.type("ab");
    await page.mouse.move(300, 300);
    await page.mouse.move(340, 330); // > 4 px: the menus are the mouse's again, the ring hides
    await page.keyboard.type("c");
    const got = (await inPage(`
      await wait(40);
      const f = window.__field;
      const out = { typed: f.value === window.__was + "abc", focused: document.activeElement === f, mouse: !pm.isActive && ring() === null };
      press(B.b); // takes over again (does nothing else)
      press(B.b); await wait(60);
      out.bKeeps = ui.uiStore.get().kind === "account" && f.value === window.__was + "abc";
      out.hint = (document.querySelector("[data-testid=pad-hints]")?.textContent || "").includes("Back");
      f.value = window.__was; f.dispatchEvent(new Event("input", { bubbles: true }));
      await wait(40); poll();
      press(B.b); await wait(60);
      out.hintAfter = (document.querySelector("[data-testid=pad-hints]")?.textContent || "").includes("Back");
      out.bGoesBack = ui.uiStore.get().kind;
      return out;
    `)) as Record<string, unknown>;
    expect(got).toEqual({ typed: true, focused: true, mouse: true, bKeeps: true, hint: false, hintAfter: true, bGoesBack: "start" });
  });

  it("review L2: with the district sheet open the ring stays on the sheet; B closes it and the room is kept", async (ctx) => {
    if (!page) return ctx.skip();
    const got = (await inPage(`
      await reset();
      room("lobby"); ui.uiStore.set({ kind: "lobby", code: "ABCD" });
      await wait(120);
      takeOver();
      document.querySelector("button.lobby__district").click();
      await wait(120); poll();
      const sheet = document.querySelector("[data-testid=district-sheet]");
      const opener = document.querySelector("button.lobby__district");
      let outside = 0, steps = 0, onOpener = 0;
      for (const d of DIR) for (let i = 0; i < 6; i++) { press(d); steps++; if (!ring() || !(sheet.contains(ring()) || ring() === opener)) outside++; if (ring() === opener) onOpener++; }
      // re-review: the sheet's own way out by A (B is held back while its city code field holds typed text)
      for (let i = 0; i < 12 && ring() !== opener; i++) press(B.up);
      const reached = ring() === opener;
      press(B.a); await wait(80); poll();
      const closedByA = !document.querySelector("[data-testid=district-sheet]");
      opener.click(); await wait(120); poll();
      press(B.b); await wait(80); poll();
      return { onOpener: onOpener > 0, reached, closedByA, outside, steps, closed: !document.querySelector("[data-testid=district-sheet]"), kind: ui.uiStore.get().kind, back: name(ring()) };
    `)) as Record<string, unknown>;
    expect([got.reached, got.closedByA]).toEqual([true, true]);
    expect(got.outside).toBe(0);
    expect(got.steps).toBe(24);
    expect(got.closed).toBe(true);
    expect(got.kind).toBe("lobby");
    expect(String(got.back)).toMatch(/district/i); // the ring is back on the line that opened the sheet
  });

  it("review M3: a vote that appears while the stick is held takes neither the held direction nor an A meant for the game", async (ctx) => {
    if (!page) return ctx.skip();
    const got = (await inPage(`
      await reset();
      room("build"); ui.uiStore.set({ kind: "playing", menu: "closed", online: true });
      await wait(60);
      takeOver();
      const stop = pm.start(); stop(); // this case drives every poll itself (its own clock)
      const taps = [];
      vm.voteStore.handle((c) => taps.push(c));
      const t0 = (window.__padClock.t += 20000);
      const at = (ms) => pm.poll(navigator.getGamepads(), t0 + ms);
      const out = {};
      try {
        at(0);
        window.__axes(0, 1, 0, 0, 0); at(16); // walking right
        vote(0);
        await wait(150);
        at(32); // the vote is seen here
        out.opensOn = name(ring());
        window.__btn(0, B.a, true); at(48); window.__btn(0, B.a, false); at(64); // A two frames later: meant for the game
        out.tapsEarly = taps.length;
        // re-review L8: A again and again (every 220 ms) never gets through the guard
        for (let ms = 284; ms <= 3000; ms += 220) { window.__btn(0, B.a, true); at(ms); window.__btn(0, B.a, false); at(ms + 16); }
        out.tapsMashed = taps.length;
        for (let ms = 3016; ms <= 3600; ms += 16) at(ms); // the stick is still held: no step, no repeat
        out.heldMoves = name(ring()) !== out.opensOn;
        window.__axes(0, 0, 0, 0, 0); at(3616);
        window.__btn(0, B.a, true); at(3632); window.__btn(0, B.a, false); at(3648); // 400 ms without a press: the guard is over
        out.tapsLater = taps.length;
        window.__axes(0, 1, 0, 0, 0); at(3664); // let go and pushed again: it moves
        out.movesAfterRelease = name(ring()) !== out.opensOn;
        window.__axes(0, 0, 0, 0, 0); at(3680);
        // the in-run menu the controller did not open (walking down): the ring stays on its first button
        vm.voteStore.set(vm.CLOSED_VOTE);
        await wait(80); at(5000);
        window.__axes(0, 0, 1, 0, 0); at(5016);
        ui.uiStore.set({ kind: "playing", menu: "open", online: true });
        await wait(150);
        at(5032);
        out.menuOpensOn = name(ring());
        for (let ms = 5048; ms <= 6500; ms += 16) at(ms);
        out.menuRan = name(ring()) !== out.menuOpensOn;
        window.__axes(0, 0, 0, 0, 0); at(6516);
        // re-review L9: A on Resume closes the menu (the controller's own act); a vote 200 ms later is not its own
        const before = taps.length;
        window.__btn(0, B.a, true); at(7000); window.__btn(0, B.a, false); at(7016);
        ui.uiStore.set({ kind: "playing", menu: "closed", online: true }); // what Resume does in a run (no run here)
        await wait(120); at(7032);
        out.resumed = !document.querySelector(".in-run-menu");
        vote(0);
        await wait(150);
        at(7200); // the vote is seen 200 ms after the A
        window.__btn(0, B.a, true); at(7300); window.__btn(0, B.a, false); at(7316);
        out.tapsAfterResume = taps.length - before;
        vm.voteStore.set(vm.CLOSED_VOTE);
        await wait(80); at(9000);
        window.__padClock.t = t0 + 12000;
      } finally {
        window.__axes(0, 0, 0, 0, 0);
        vm.voteStore.handle(null);
        pm.start();
      }
      return out;
    `)) as Record<string, unknown>;
    expect(got.tapsEarly).toBe(0);
    expect(got.tapsMashed).toBe(0);
    expect([got.resumed, got.tapsAfterResume]).toEqual([true, 0]);
    expect(got.heldMoves).toBe(false);
    expect(got.tapsLater).toBe(1);
    expect(got.movesAfterRelease).toBe(true);
    expect(got.menuRan).toBe(false);
    expect(String(got.menuOpensOn)).toMatch(/resume/i);
  });

  it("the focus comes back where it was when a confirm step closes (Settings → Delete my progress? → Cancel)", async (ctx) => {
    if (!page) return ctx.skip();
    const got = (await inPage(`
      await reset();
      ui.uiStore.set({ kind: "settings", view: "main" });
      await wait(150);
      takeOver();
      const dialog = dom.topDialog(document.getElementById("ui"));
      const del = [...dialog.querySelectorAll("button")].find((b) => /delete/i.test(b.textContent || ""));
      pm.scope.focus(del); poll();
      const at = name(ring());
      press(B.a); await wait(150); poll();
      const view = ui.uiStore.get().view, inConfirm = name(ring());
      press(B.b); await wait(150); poll();
      return { at, view, inConfirm, viewAfter: ui.uiStore.get().view, after: name(ring()) };
    `)) as Record<string, string>;
    expect(got.view).toBe("delete");
    expect(got.inConfirm).toMatch(/cancel/i); // the confirm step starts on its safe button
    expect(got.viewAfter).toBe("main");
    expect(got.after).toBe(got.at);
  });

  it("the vote is cast with A; the dawn is skipped with A; a PlayStation controller's names show", async (ctx) => {
    if (!page) return ctx.skip();
    const got = (await inPage(`
      await reset();
      room("build"); ui.uiStore.set({ kind: "playing", menu: "closed", online: true });
      const taps = [];
      vm.voteStore.handle((c) => taps.push(c));
      vote(0);
      await wait(150);
      takeOver(); poll();
      const on1 = name(ring());
      press(B.a);
      press(B.right); const on2 = name(ring()); press(B.a);
      press(B.left); const on3 = name(ring());
      vm.voteStore.handle(null);
      await reset();
      results(60000, false);
      await wait(150); poll();
      const dawn = !!document.querySelector("[data-testid=dawn]"), hint = name(ring());
      press(B.a); await wait(200);
      const skipped = !document.querySelector("[data-testid=dawn]");
      poll();
      const onResults = name(ring());
      const xbox = document.querySelector("[data-testid=pad-hints]").textContent;
      window.__pads[0] = null; window.__pad(0, ${JSON.stringify(DUALSENSE)}); poll(); press(B.down); await wait(60);
      const ps = document.querySelector("[data-testid=pad-hints]").textContent;
      window.__pads[0] = null; window.__pad(0, ${JSON.stringify(XBOX)}); poll();
      await reset();
      return { taps, on1, on2, on3, dawn, hint, skipped, onResults, xbox, ps };
    `)) as { taps: string[]; on1: string; on2: string; on3: string; dawn: boolean; hint: string; skipped: boolean; onResults: string; xbox: string; ps: string };
    expect(got.taps).toHaveLength(2);
    expect(new Set(got.taps)).toEqual(new Set(["extract", "stay"]));
    expect(got.on3).toBe(got.on1);
    expect(got.on2).not.toBe(got.on1);
    expect(got.dawn).toBe(true);
    expect(got.skipped).toBe(true);
    expect(got.onResults).not.toBe("none");
    expect(got.xbox).toContain("A");
    expect(got.ps).toContain("✕");
    expect(got.ps).toContain("○");
  });
});
