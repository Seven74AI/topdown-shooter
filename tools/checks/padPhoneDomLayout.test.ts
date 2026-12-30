import { createRequire } from "node:module";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GAMEPAD_STUB } from "./padStub";

/**
 * Story 17.7: a controller paired to a phone, in a REAL browser (Chromium + the Vite dev client, like the other DOM
 * checks): the phones of the safe-area check (`devices["iPhone 13"]`, `devices["Pixel 7"]`, landscape, touch, their
 * safe-area insets forced through CDP) with a stubbed `navigator.getGamepads` and a recorded `navigator.vibrate`.
 *
 * Menus (both phones, the start screen and Settings):
 * - a press takes over; the strip is inside the safe area (no notch, no home bar) and takes no touch;
 * - B3: the ring on a text field shows the "TAP TO TYPE" tag (drawn on the field) and the strip says so; a finger on
 *   the field takes the tag away and the controller stays the input; typing works; the keyboard seen open hides the
 *   tag, the keyboard closing brings it back;
 * - B2: a finger on a menu button presses it and the ring and the strip stay;
 * - B6: with the ring put on EVERY control of the two screens in turn, the strip never covers the ringed control;
 * - B5: upright (the "rotate your phone" screen) the controller moves and presses nothing; turned back it works.
 *
 * A Practice solo run (iPhone 13):
 * - a press makes the controller my input: sticks hidden, the controller's HUD labels inside the safe area;
 * - B1: a finger on the play area hands control back (a stick shows under it, labels and ring gone); a press takes it back;
 * - B2 in a run: a finger on the in-run menu does not hand control back (the run's input and the menus' stay the controller's);
 * - B4: a buzz goes to the controller only; to the phone when touch is my input.
 * Results: the install prompt's button is one of the controls the ring can stand on, and A presses it.
 *
 * NOT checked here (the story's "For the designer's phone test"): a real phone and controller, Bluetooth, iPhone
 * Safari's Gamepad API, the phone's real keyboard, real motors. The menu polls are driven by the test (one per button
 * change, as in `padMenusDomLayout.test.ts`); the run uses the game's own frames.
 * Skipped (never failed) where Chromium + Playwright are not installed.
 */
const CLIENT = join(__dirname, "..", "..", "apps", "client");
const WAIT = { timeout: 20_000, polling: 50 };
const SHARED = join(__dirname, "..", "..", "packages", "shared", "src", "index.ts");

interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}
/** The safe-area check's phones and landscape insets (iPhone 13: notch side 47, home bar 21; Pixel 7: camera cutout side). */
const DEVICES: readonly { name: "iPhone 13" | "Pixel 7"; insets: Insets }[] = [
  { name: "iPhone 13", insets: { top: 0, right: 47, bottom: 21, left: 47 } },
  { name: "Pixel 7", insets: { top: 0, right: 0, bottom: 0, left: 32 } },
];

type Pw = { chromium: { launch(): Promise<Browser> }; devices: Record<string, DeviceDesc> };
type DeviceDesc = { viewport: { width: number; height: number }; deviceScaleFactor: number; isMobile: boolean; hasTouch: boolean; userAgent: string };
type Browser = { newContext(o: object): Promise<Context>; close(): Promise<void> };
type Context = { newPage(): Promise<Page>; newCDPSession(p: Page): Promise<Cdp>; close(): Promise<void> };
type Cdp = { send(method: string, params?: object): Promise<unknown> };
type Page = {
  goto(u: string): Promise<unknown>;
  addInitScript(script: { content: string }): Promise<void>;
  setViewportSize(s: { width: number; height: number }): Promise<void>;
  waitForFunction(src: string, arg: undefined, o: object): Promise<unknown>;
  evaluate(src: string): Promise<unknown>;
  keyboard: { type(text: string): Promise<void>; press(key: string): Promise<void> };
  touchscreen: { tap(x: number, y: number): Promise<void> };
  on(ev: "pageerror", fn: (e: Error) => void): void;
};

let pw: Pw | null = null;
try {
  pw = createRequire(__filename)("playwright") as Pw;
} catch {
  pw = null;
}

const XBOX = "Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)";
/** The phone's own vibration, recorded (Chromium on a desktop has none worth feeling). */
const VIBRATE_STUB = `(() => { window.__buzz = []; Object.defineProperty(navigator, "vibrate", { value: (p) => { window.__buzz.push(p); return true; }, configurable: true, writable: true }); })();`; // writable: Phaser assigns navigator.vibrate to itself at boot

/** What every menu script starts with: the menu driver, presses through its real `poll` on the test's clock, boxes. */
const PRE = `
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const pm = (await import("/src/ui/padMenu.ts")).padMenu();
  const dom = await import("/src/ui/domFocus.ts");
  const B = { a: 0, b: 1, up: 12, down: 13, left: 14, right: 15 };
  window.__padClock = window.__padClock || { t: performance.now() + 5000 };
  const poll = () => pm.poll(navigator.getGamepads(), (window.__padClock.t += 500));
  const press = async (b) => { window.__btn(0, b, true); poll(); window.__btn(0, b, false); poll(); await wait(40); };
  const ring = () => document.querySelector("[data-pad-ring]");
  const strip = () => document.querySelector("[data-testid=pad-hints]");
  const box = (e) => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
  const name = (e) => !e ? "none" : (e.id || e.getAttribute("data-testid") || e.getAttribute("aria-label") || (e.textContent || "").trim().slice(0, 30) || e.tagName);
  const tag = () => { const e = document.querySelector("[data-pad-tap]"); return e ? name(e) : "none"; };
  const controls = () => { const probe = new dom.DomFocusHost(() => document.getElementById("ui")); probe.layer(); const out = []; probe.collect(out); return out; };
`;

let server: { listen(): Promise<unknown>; close(): Promise<void>; resolvedUrls: { local: string[] } | null } | null = null;
let browser: Browser | null = null;
const errors: string[] = [];

interface Phone {
  ctx: Context;
  page: Page;
  cdp: Cdp;
  w: number;
  h: number;
  insets: Insets;
}
const phones = new Map<string, Phone>();

async function open(device: (typeof DEVICES)[number]): Promise<Phone> {
  const d = pw!.devices[device.name] as DeviceDesc;
  const w = Math.max(d.viewport.width, d.viewport.height);
  const h = Math.min(d.viewport.width, d.viewport.height);
  const ctx = await browser!.newContext({ ...d, viewport: { width: w, height: h } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e?.message ?? e)));
  await page.addInitScript({ content: GAMEPAD_STUB });
  await page.addInitScript({ content: VIBRATE_STUB });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: device.insets });
  const p = { ctx, page, cdp, w, h, insets: device.insets };
  phones.set(device.name, p);
  return p;
}

interface Swept {
  bad: string[];
  /** How many controls sent the strip away from the bottom left. */
  moved: number;
  n: number;
  /** How many times the strip was over something because it fits in no corner of the screen. */
  noRoom: number;
  /** The corners seen, e.g. "bl×3 tr×9". */
  places: string;
}
/**
 * Review M1 / M1b: the ring goes on every control of the screen on top; each time the strip must be inside the safe area,
 * off the ringed control, and over nothing that can be pressed and no line marked `data-pad-clear`.
 */
const sweepJs = (p: Phone): string => `
  const sweep = async () => {
    const bad = []; let moved = 0; let n = 0; let noRoom = 0; const seen = {};
    const SEL = "button,input,select,textarea,a,[role=button],[role=slider],[role=tab],[role=switch],[role=checkbox],[data-pad-clear]";
    for (const el of controls()) {
      pm.scope.focus(el); poll(); await wait(25);
      const s = strip(); const r = ring();
      if (!s || r !== el) { bad.push(name(el) + ": no strip or the ring is elsewhere"); continue; }
      n++;
      const a = box(s); const b = box(el);
      const place = (s.className.match(/--(tr|tl|br)/) || [0, "bl"])[1];
      seen[place] = (seen[place] || 0) + 1;
      if (place !== "bl") moved++;
      if (a.l < b.r + 3 && a.r > b.l - 3 && a.t < b.b + 3 && a.b > b.t - 3) bad.push(name(el) + ": covered by the strip (" + place + ")");
      const hits = (l, t, w, h) => { const under = new Set(); for (let x = l + 1; x < l + w; x += 5) for (let y = t + 1; y < t + h; y += 5) for (const e of document.elementsFromPoint(x, y)) { const c = e.closest(SEL); if (c) under.add(name(c)); } return under; };
      const w = a.r - a.l; const h = a.b - a.t;
      const under = hits(a.l, a.t, w, h);
      if (under.size) {
        // allowed only where the strip fits in NO corner of this screen (then it must still leave the ringed control free, above)
        const xs = [${p.insets.left} + 10, innerWidth - ${p.insets.right} - 10 - w]; const ys = [${p.insets.top} + 8, innerHeight - ${p.insets.bottom} - 8 - h];
        const free = xs.some((x) => ys.some((y) => hits(x, y, w, h).size === 0));
        if (free) bad.push(name(el) + ": the strip (" + place + ") is over " + [...under].join(", ") + " although a corner is free");
        else noRoom++;
      }
      if (a.l < ${p.insets.left} || a.r > innerWidth - ${p.insets.right} || a.t < ${p.insets.top} || a.b > innerHeight - ${p.insets.bottom}) bad.push(name(el) + ": the strip (" + place + ") leaves the safe area");
    }
    return { bad, moved, n, noRoom, places: Object.keys(seen).map((k) => k + "×" + seen[k]).join(" ") };
  };`;

const js = (p: Phone, body: string): Promise<unknown> => p.page.evaluate(`(async () => { ${PRE} ${body} })()`);

describe.skipIf(!pw)("Story 17.7: a controller paired to a phone (Chromium, phone emulation with touch, stubbed controller)", () => {
  beforeAll(async () => {
    const { createServer } = await import("vite");
    server = (await createServer({ root: CLIENT, configFile: join(CLIENT, "vite.config.ts"), logLevel: "silent", server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false } })) as unknown as typeof server;
    await server!.listen();
    try {
      browser = await pw!.chromium.launch();
    } catch {
      browser = null;
    }
  }, 60_000);
  afterAll(async () => {
    for (const p of phones.values()) await p.ctx.close();
    await browser?.close();
    await server?.close();
  });

  for (const device of DEVICES) {
    describe(`${device.name}, landscape: the menus`, () => {
      // the page load is a test of its own (CI fails a file that spends long outside its tests)
      it("the start screen loads on the phone, with the controller stand-in", async (ctx) => {
        if (!browser) return ctx.skip();
        const p = await open(device);
        await p.page.goto(server!.resolvedUrls!.local[0] as string);
        await p.page.waitForFunction(`!!document.querySelector("#start-name") && typeof window.__pad === "function"`, undefined, { timeout: 25_000, polling: 100 });
        const env = (await p.page.evaluate(`({ coarse: matchMedia("(pointer: coarse)").matches, w: innerWidth, h: innerHeight })`)) as { coarse: boolean; w: number; h: number };
        expect(env.coarse).toBe(true); // a touch device, as the game sees it
        p.w = env.w;
        p.h = env.h;
      }, 30_000);

      it("a press takes over; the strip is inside the safe area and takes no touch; the Name field says TAP TO TYPE", async (ctx) => {
        const p = phones.get(device.name);
        if (!p) return ctx.skip();
        const got = (await js(
          p,
          `window.__pad(0, ${JSON.stringify(XBOX)}); poll();
          const idle = { active: pm.isActive, strip: !!strip() };
          await press(B.a);
          const el = ring();
          const s = strip();
          const cs = getComputedStyle(el);
          return { idle, active: pm.isActive, ring: name(el), focused: document.activeElement === el, strip: box(s), stripText: s.textContent, pointer: getComputedStyle(s).pointerEvents,
            tag: tag(), tagPicture: cs.backgroundImage.includes("TAP TO TYPE"), state: pm.get() };`,
        )) as { idle: { active: boolean; strip: boolean }; active: boolean; ring: string; focused: boolean; strip: { l: number; t: number; r: number; b: number }; stripText: string; pointer: string; tag: string; tagPicture: boolean; state: { tapToType: boolean } };
        expect(got.idle).toEqual({ active: false, strip: false });
        expect(got.active).toBe(true);
        expect(got.ring).toBe("start-name");
        expect(got.focused).toBe(true); // the field has the focus, as on a computer (17.2-B6)
        expect(got.strip.l).toBeGreaterThanOrEqual(p.insets.left);
        expect(got.strip.r).toBeLessThanOrEqual(p.w - p.insets.right);
        expect(got.strip.t).toBeGreaterThanOrEqual(p.insets.top);
        expect(got.strip.b).toBeLessThanOrEqual(p.h - p.insets.bottom);
        expect(got.pointer).toBe("none");
        expect(got.tag).toBe("start-name");
        expect(got.tagPicture).toBe(true);
        expect(got.state.tapToType).toBe(true);
        expect(got.stripText).toContain("Tap the field to type");
      }, 20_000);

      it("B3: a finger on the field takes the tag away and the controller stays my input; typing works; the keyboard hides the tag, closing it brings it back", async (ctx) => {
        const p = phones.get(device.name);
        if (!p) return ctx.skip();
        const at = (await js(p, `const b = box(ring()); return [(b.l + b.r) / 2 - 40, (b.t + b.b) / 2];`)) as [number, number];
        await p.page.touchscreen.tap(at[0], at[1]);
        await p.page.keyboard.type("Ana");
        const tapped = (await js(p, `poll(); await wait(40); return { active: pm.isActive, ring: name(ring()), tag: tag(), strip: strip() ? strip().textContent : "", value: document.querySelector("#start-name").value };`)) as { active: boolean; ring: string; tag: string; strip: string; value: string };
        expect(tapped).toMatchObject({ active: true, ring: "start-name", tag: "none", value: "Ana" });
        expect(tapped.strip).toContain("Type on the keyboard");
        const kb = (await js(
          p,
          `const out = {};
          await press(B.down); // the next field: its own tag
          out.next = [name(ring()), tag()];
          pm.viewportSize(innerWidth, innerHeight); pm.viewportSize(innerWidth, innerHeight - 180); poll();
          out.keyboardUp = tag();
          pm.viewportSize(innerWidth, innerHeight); poll();
          out.keyboardDown = tag();
          await press(B.down); // a button: no tag
          out.button = [dom.controlKind(ring()), tag()];
          await press(B.up); await press(B.up); // back on Name: the tag again (the tap counted for that visit only)
          out.back = [name(ring()), tag()];
          document.querySelector("#start-name").value = ""; document.querySelector("#start-name").dispatchEvent(new Event("input", { bubbles: true }));
          return out;`,
        )) as { next: string[]; keyboardUp: string; keyboardDown: string; button: string[]; back: string[] };
        expect(kb.next[1]).toBe(kb.next[0]);
        expect(kb.next[0]).not.toBe("start-name");
        expect(kb.keyboardUp).toBe("none");
        expect(kb.keyboardDown).toBe(kb.next[0]);
        expect(kb.button).toEqual(["button", "none"]);
        expect(kb.back).toEqual(["start-name", "start-name"]);
      }, 20_000);

      it("review L2: keys typed in the ringed field without a tap (a hardware keyboard) take the tag away", async (ctx) => {
        const p = phones.get(device.name);
        if (!p) return ctx.skip();
        const before = (await js(p, `poll(); return [name(ring()), tag()];`)) as string[];
        expect(before).toEqual(["start-name", "start-name"]);
        await p.page.keyboard.press("Shift"); // re-review L8: a key that types nothing says nothing
        await p.page.keyboard.press("ArrowLeft");
        expect(await js(p, `poll(); return tag();`)).toBe("start-name");
        await p.page.keyboard.type("Zed");
        const typed = (await js(p, `poll(); await wait(40); const f = document.querySelector("#start-name"); const out = { active: pm.isActive, ring: name(ring()), tag: tag(), value: f.value }; f.value = ""; f.dispatchEvent(new Event("input", { bubbles: true })); return out;`)) as object;
        expect(typed).toEqual({ active: true, ring: "start-name", tag: "none", value: "Zed" });
      }, 20_000);

      it("B2: a finger on a menu button presses it; the ring and the strip stay", async (ctx) => {
        const p = phones.get(device.name);
        if (!p) return ctx.skip();
        const at = (await js(p, `const b = [...document.querySelectorAll("button")].find((x) => x.textContent.trim() === "Settings"); b.scrollIntoView({ block: "nearest" }); const r = box(b); return [(r.l + r.r) / 2, (r.t + r.b) / 2];`)) as [number, number];
        await p.page.touchscreen.tap(at[0], at[1]);
        await p.page.waitForFunction(`!!document.querySelector(".settings, [data-testid=settings-screen], [aria-label=Settings]") || [...document.querySelectorAll("h1,h2")].some((h) => h.textContent.trim() === "Settings")`, undefined, WAIT);
        const got = (await js(p, `poll(); await wait(40); return { active: pm.isActive, ring: !!ring(), strip: !!strip(), n: controls().length };`)) as { active: boolean; ring: boolean; strip: boolean; n: number };
        expect(got.active).toBe(true);
        expect(got.ring).toBe(true);
        expect(got.strip).toBe(true);
        expect(got.n).toBeGreaterThan(3);
      }, 20_000);

      it("B6 (review M1): with the ring on every control of Settings, the start screen and the in-run menu, the strip stays in the safe area and covers no control at all, in whatever corner it takes", async (ctx) => {
        const p = phones.get(device.name);
        if (!p) return ctx.skip();
        const SWEEP = sweepJs(p);
        const settings = (await js(p, `${SWEEP} return await sweep();`)) as Swept;
        const start = (await js(p, `${SWEEP} (await import("/src/ui/uiState.ts")).uiStore.set({ kind: "start" }); await wait(60); poll(); return await sweep();`)) as Swept;
        const menu = (await js(p, `${SWEEP} const ui = await import("/src/ui/uiState.ts"); ui.uiStore.set({ kind: "playing", menu: "open", online: false }); await wait(80); poll(); const out = await sweep(); ui.uiStore.set({ kind: "start" }); await wait(60); poll(); return out;`)) as Swept;
        expect(settings.bad, settings.bad.join("\n")).toEqual([]);
        expect(start.bad, start.bad.join("\n")).toEqual([]);
        expect(menu.bad, menu.bad.join("\n")).toEqual([]);
        expect(menu.n).toBeGreaterThan(1);
        expect(settings.noRoom + start.noRoom + menu.noRoom).toBe(0);
        expect(settings.moved).toBeGreaterThan(0); // the bottom left and another corner were both seen
        expect(settings.n + start.n + menu.n - settings.moved - start.moved - menu.moved).toBeGreaterThan(0);
        expect(settings.n).toBeGreaterThan(3);
        expect(start.n).toBeGreaterThan(5);
        console.info(`${device.name}: strip corners: Settings ${settings.places}; start ${start.places}; in-run menu ${menu.places}`);
        // the rule did something: a control down in the left corner sent the strip to the top right
        const forced = (await js(
          p,
          `const ui = await import("/src/ui/uiState.ts"); ui.uiStore.set({ kind: "playing", menu: "open", online: false }); await wait(80); poll(); // the in-run menu: nothing in the bottom left corner
          const els = controls(); let low = els[0];
          for (const el of els) { const b = box(el); const c = box(low); if (b.b - b.l > c.b - c.l) low = el; }
          const was = low.style.cssText;
          low.style.cssText += ";position:fixed;left:60px;bottom:24px;z-index:99";
          pm.scope.focus(els.find((e) => e !== low)); poll(); pm.scope.focus(low); poll(); await wait(40);
          const s = strip(); const a = box(s); const b = box(low);
          const out = { top: s.className.includes("--tr"), covered: a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t, y: a.t };
          low.style.cssText = was; pm.scope.focus(els.find((e) => e !== low)); poll(); await wait(40);
          out.backDown = !strip().className.includes("--");
          ui.uiStore.set({ kind: "start" }); await wait(60); poll();
          return out;`,
        )) as { top: boolean; covered: boolean; y: number; backDown: boolean };
        expect(forced).toMatchObject({ top: true, covered: false, backDown: true });
        expect(forced.y).toBeGreaterThanOrEqual(p.insets.top);
      }, 25_000);

      it("re-review M1b: on the shop, Results, the vote and the lobby the strip covers no control either (the lobby on the narrow phone has no free corner: there it leaves the ringed control free)", async (ctx) => {
        const p = phones.get(device.name);
        if (!p) return ctx.skip();
        const got = (await js(
          p,
          `${sweepJs(p)}
          const ui = await import("/src/ui/uiState.ts");
          const ls = await import("/src/net/lobbyStore.ts");
          const sh = await import("/src/ui/shopStore.ts");
          const vm = await import("/src/ui/voteModel.ts");
          const room = (phase) => ls.lobbyStore["set"]({ code: "ABCD", phase, hostSlot: 0, players: [0, 1, 2].map((i) => ({ playerId: "p" + i, slot: i, name: ["Ana", "Bo", "Max"][i], ready: i > 0, look: "" })), localPlayerId: "p0", district: "downtown", districtsOpen: 7, difficulty: 2, difficultyOpen: 7, cityCode: "", cityError: "", cityErrorSeq: 0, districtReset: "", districtResetSeq: 0, left: [] });
          const closeShop = () => sh.shopStore.set(sh.shopStep(sh.shopStore.get(), { type: "close" }).state);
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
          const out = {};
          const show = async (id) => { await wait(150); poll(); poll(); out[id] = await sweep(); };
          room("build"); ui.uiStore.set({ kind: "playing", menu: "closed", online: true }); await openShop(); await show("shop"); closeShop();
          vm.voteStore.set(vm.voteView(true, 300, 600, 30, [{ slot: 0, vote: 0, standing: true, mine: true }, { slot: 1, vote: 1, standing: true, mine: false }], 0, false)); await show("vote"); vm.voteStore.set(vm.CLOSED_VOTE);
          const rows = ["Mo", "Ana"].map((n, i) => ({ slot: i, name: n, kills: 120, earned: 900 }));
          ui.uiStore.set({ kind: "results", wave: 10, rows, online: true, ending: "wiped", endless: false, seed: 1234, dawnEndsAtMs: 0, mySlot: 0 }); await show("results");
          room("lobby"); ui.uiStore.set({ kind: "lobby", code: "ABCD" }); await show("lobby");
          ui.uiStore.set({ kind: "start" }); await wait(60); poll();
          return out;`,
        )) as Record<"shop" | "vote" | "results" | "lobby", Swept>;
        for (const id of ["shop", "vote", "results", "lobby"] as const) expect(got[id].bad, `${id}\n${got[id].bad.join("\n")}`).toEqual([]);
        expect(got.shop.n).toBeGreaterThan(7);
        expect(got.vote.n).toBeGreaterThan(1);
        expect(got.results.n).toBeGreaterThan(0);
        expect(got.lobby.n).toBeGreaterThan(3);
        // only the lobby on the narrow phone has a control in every corner (the strip then leaves the ringed one free)
        expect(got.shop.noRoom + got.vote.noRoom + got.results.noRoom).toBe(0);
        if (device.name !== "iPhone 13") expect(got.lobby.noRoom).toBe(0);
        console.info(`${device.name}: strip corners: shop ${got.shop.places}; vote ${got.vote.places}; Results ${got.results.places}; lobby ${got.lobby.places} (no free corner for ${got.lobby.noRoom} of ${got.lobby.n})`);
        expect(errors).toEqual([]);
      }, 28_000);

      it("B5: upright, under the rotate screen, the controller moves and presses nothing; turned back it works", async (ctx) => {
        const p = phones.get(device.name);
        if (!p) return ctx.skip();
        await p.page.setViewportSize({ width: p.h, height: p.w });
        const up = (await js(
          p,
          `await wait(60); poll();
          pm.scope.focus(controls()[0]); poll(); // the first control: ▼ has somewhere to go
          const before = name(ring());
          let clicks = 0; const count = () => clicks++; document.addEventListener("click", count, true);
          await press(B.down); await press(B.right); await press(B.a); await press(B.b);
          document.removeEventListener("click", count, true);
          return { blocked: pm.blocked, rotate: getComputedStyle(document.querySelector(".rotate-overlay")).display, before, after: name(ring()), clicks, kind: (await import("/src/ui/uiState.ts")).uiStore.get().kind };`,
        )) as { blocked: boolean; rotate: string; before: string; after: string; clicks: number; kind: string };
        expect(up.rotate).not.toBe("none");
        expect(up.blocked).toBe(true);
        expect(up.after).toBe(up.before);
        expect(up.clicks).toBe(0);
        expect(up.kind).toBe("start");
        // review L1: ▼ held under the rotate screen moves nothing after turning back, until it was let go
        expect(await js(p, `window.__btn(0, B.down, true); poll(); poll(); return pm.blocked;`)).toBe(true);
        await p.page.setViewportSize({ width: p.w, height: p.h });
        const back = (await js(
          p,
          `await wait(60);
          const before = name(ring());
          poll(); poll(); poll(); poll(); // 2 s of the test's clock with ▼ still held
          const held = name(ring());
          window.__btn(0, B.down, false); poll();
          await press(B.down);
          return { blocked: pm.blocked, before, held, after: name(ring()) };`,
        )) as { blocked: boolean; before: string; held: string; after: string };
        expect(back.blocked).toBe(false);
        expect(back.held).toBe(back.before);
        expect(back.after).not.toBe(back.before);
        expect(errors).toEqual([]);
      }, 20_000);
    });
  }

  describe("iPhone 13, landscape: Results' install prompt", () => {
    it("the Install button is a control the ring can stand on, and A presses it", async (ctx) => {
      const p = phones.get("iPhone 13");
      if (!p) return ctx.skip();
      const got = (await js(
        p,
        `const ui = await import("/src/ui/uiState.ts");
        const rs = await import("/src/net/rewardsStore.ts");
        const ih = await import("/src/install/installHint.ts");
        localStorage.removeItem(ih.INSTALL_HINT_KEY);
        ih.installHintStore.setDeferred({ prompt: async () => { window.__prompted = (window.__prompted || 0) + 1; } });
        const rows = ["Mo", "Ana"].map((n, i) => ({ slot: i, name: n, kills: 120, earned: 900 }));
        const runId = "0f1e2d3c-4b5a-4968-8776-655443322177";
        ui.uiStore.set({ kind: "results", wave: 10, rows, online: true, ending: "extracted", endless: false, seed: 1234, dawnEndsAtMs: 0, mySlot: 0 });
        rs.rewardsStore.setRun({ runId });
        rs.rewardsStore.receive({ runId, seed: 1234, status: "saved", lines: { waves: 100, boss: 50, extract: 100, endless: 0, endlessBoss: 0 }, waveCount: 10, endlessWaveCount: 0, rookie: false, total: 250, newTotal: 750, ending: "extracted", leftWave: 0 });
        for (let i = 0; i < 60 && !document.querySelector(".rw-install__btn"); i++) await wait(50);
        const btn = document.querySelector(".rw-install__btn");
        if (!btn) return { shown: false };
        poll(); await wait(450); poll(); // Results appeared by itself: its A / B guard (17.2 review M3) runs out on the test's clock
        const reachable = controls().includes(btn);
        pm.scope.focus(btn); poll();
        const ringed = ring() === btn;
        await press(B.a);
        const out = { shown: true, reachable, ringed, prompted: window.__prompted || 0, active: pm.isActive };
        ih.installHintStore.setDeferred(null); localStorage.removeItem(ih.INSTALL_HINT_KEY);
        return out;`,
      )) as { shown: boolean; reachable: boolean; ringed: boolean; prompted: number; active: boolean };
      expect(got).toEqual({ shown: true, reachable: true, ringed: true, prompted: 1, active: true });
    }, 20_000);
  });

  describe("iPhone 13, landscape: a Practice solo run", () => {
    const RUN = `const g = window.__game; const s = g.scene.getScene("Game"); const hud = g.scene.getScene("Hud"); const h = s.host; const me = h.world.players.get(h.localPlayerId);`;
    const until = (p: Phone, cond: string): Promise<unknown> => p.page.waitForFunction(`(() => { ${RUN} return ${cond}; })()`, undefined, WAIT);
    const run = (p: Phone, body: string): Promise<unknown> => p.page.evaluate(`(async () => { ${RUN} const pm = (await import("/src/ui/padMenu.ts")).padMenu(); ${body} })()`);
    /** One press on the game's own frames: down, seen by frames, up, seen by frames. */
    const tap = async (p: Phone, b: number): Promise<void> => {
      await p.page.evaluate(`(() => { window.__btn(0, ${b}, true); window.__f0 = window.__game.loop.frame; })()`);
      await until(p, `g.loop.frame >= window.__f0 + 3`);
      await p.page.evaluate(`(() => { window.__btn(0, ${b}, false); window.__f0 = window.__game.loop.frame; })()`);
      await until(p, `g.loop.frame >= window.__f0 + 3`);
    };
    const touch = (p: Phone, type: "touchStart" | "touchEnd", x: number, y: number): Promise<unknown> => p.cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] });

    it("boot 1: the practice page loads", async (ctx) => {
      const p = phones.get("iPhone 13");
      if (!p) return ctx.skip();
      await p.page.goto(`${server!.resolvedUrls!.local[0] as string}?solo&loadout=pistol,smg`);
      await p.page.waitForFunction(`document.readyState === "complete" && typeof window.__pad === "function"`, undefined, { timeout: 25_000, polling: 100 });
    }, 30_000);

    it("boot 2: the Game scene is built", async (ctx) => {
      const p = phones.get("iPhone 13");
      if (!p) return ctx.skip();
      await p.page.waitForFunction(`(() => { const g = window.__game; const s = g && g.scene && g.scene.isActive("Game") && g.scene.getScene("Game"); return !!(s && s.host); })()`, undefined, { timeout: 28_000, polling: 100 });
    }, 30_000);

    it("boot 3: the run is on screen and ticking", async (ctx) => {
      const p = phones.get("iPhone 13");
      if (!p) return ctx.skip();
      await p.page.waitForFunction(`(() => { const g = window.__game; const s = g.scene.getScene("Game"); const hud = g.scene.isActive("Hud") && g.scene.getScene("Hud"); return !!(hud && hud.padSwap && s.running && s.host.world.tick > 20 && hud.menuBtn.visible); })()`, undefined, { timeout: 28_000, polling: 250 });
      expect(((await run(p, `return h.world.tick;`)) as number) > 20).toBe(true);
    }, 30_000);

    it("AC 1: a press makes the controller my input: no sticks, the controller's labels inside the safe area", async (ctx) => {
      const p = phones.get("iPhone 13");
      if (!p) return ctx.skip();
      await run(p, `window.__pad(0, ${JSON.stringify(XBOX)});`);
      await until(p, `s.router.pads.count === 1`);
      expect(await run(p, `return s.router.source;`)).toBe("touch");
      await tap(p, 0);
      await until(p, `s.router.source === "pad" && hud.padMenu.visible`);
      const got = (await run(
        p,
        `const k = innerWidth / hud.scale.width;
        const labels = [];
        for (const key of Object.keys(hud)) { const t = hud[key]; if (key.startsWith("pad") && t && t.type === "Text" && t.visible) { const b = t.getBounds(); labels.push({ key, text: t.text, l: b.x * k, t: b.y * k, r: b.right * k, b: b.bottom * k }); } }
        return { sticks: hud.moveBase.visible || hud.aimBase.visible, family: s.hudModel.padFamily, labels, menus: pm.isActive };`,
      )) as { sticks: boolean; family: string; labels: { key: string; text: string; l: number; t: number; r: number; b: number }[]; menus: boolean };
      expect(got.sticks).toBe(false);
      expect(got.family).toBe("xbox");
      expect(got.menus).toBe(true);
      expect(got.labels.map((l) => l.text)).toContain("MENU");
      for (const l of got.labels) {
        expect(l.l, l.key).toBeGreaterThanOrEqual(p.insets.left - 0.5);
        expect(l.r, l.key).toBeLessThanOrEqual(p.w - p.insets.right + 0.5);
        expect(l.t, l.key).toBeGreaterThanOrEqual(0);
        expect(l.b, l.key).toBeLessThanOrEqual(p.h - p.insets.bottom + 0.5);
      }
    }, 25_000);

    it("B4: a buzz goes to the controller, not the phone; B1: a finger on the play area hands control back (a stick under it), then the phone buzzes", async (ctx) => {
      const p = phones.get("iPhone 13");
      if (!p) return ctx.skip();
      const pad = (await run(p, `window.__rumbles.length = 0; window.__buzz.length = 0; (await import("/src/audio/haptics.ts")).vibrate(30); return { rumbles: window.__rumbles.slice(), buzz: window.__buzz.slice() };`)) as { rumbles: number[]; buzz: unknown[] };
      expect(pad).toEqual({ rumbles: [30], buzz: [] });
      const x = Math.round(p.w * 0.25);
      const y = Math.round(p.h * 0.6);
      await touch(p, "touchStart", x, y);
      await until(p, `s.router.source === "touch" && hud.moveBase.visible`);
      const down = (await run(p, `return { labels: hud.padMenu.visible, menus: pm.isActive, family: s.hudModel.padFamily };`)) as { labels: boolean; menus: boolean; family: string };
      await touch(p, "touchEnd", x, y);
      await until(p, `!hud.moveBase.visible`);
      expect(down.menus).toBe(false); // the menus are touch's again too
      await until(p, `!hud.padMenu.visible && s.hudModel.padFamily === ""`);
      const phone = (await run(p, `window.__rumbles.length = 0; window.__buzz.length = 0; (await import("/src/audio/haptics.ts")).vibrate(30); return { rumbles: window.__rumbles.slice(), buzz: window.__buzz.slice() };`)) as { rumbles: number[]; buzz: unknown[] };
      expect(phone).toEqual({ rumbles: [], buzz: [30] });
      await tap(p, 0); // a press takes it back
      await until(p, `s.router.source === "pad" && hud.padMenu.visible`);
    }, 25_000);

    it("B2 in a run: Start opens the menu; a finger on the menu does not hand control back", async (ctx) => {
      const p = phones.get("iPhone 13");
      if (!p) return ctx.skip();
      await tap(p, 9); // Start
      await p.page.waitForFunction(`!!document.querySelector("[data-testid=menu-resume][data-pad-ring]")`, undefined, WAIT);
      const at = (await run(p, `const b = [...document.querySelectorAll(".in-run-menu button")].find((x) => x.textContent.trim() === "Settings").getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2];`)) as [number, number];
      await p.page.touchscreen.tap(at[0], at[1]);
      await p.page.waitForFunction(`!document.querySelector("[data-testid=menu-resume]") && !!document.querySelector("[data-pad-ring]")`, undefined, WAIT); // the Settings page of the menu, with the ring
      const got = (await run(p, `return { source: s.router.source, menus: pm.isActive, strip: !!document.querySelector("[data-testid=pad-hints]"), sticks: hud.moveBase.visible || hud.aimBase.visible };`)) as { source: string; menus: boolean; strip: boolean; sticks: boolean };
      expect(got).toEqual({ source: "pad", menus: true, strip: true, sticks: false });
      expect(errors).toEqual([]);
    }, 25_000);
  });
});
