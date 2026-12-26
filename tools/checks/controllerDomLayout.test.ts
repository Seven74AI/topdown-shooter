import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * Story 16.3 (AC 2, 5, 10): the phone's controller in a REAL browser with real touches, at 568 × 320 to 932 × 430 with
 * their notches: every state of AC 5, nothing overlapping or cut, the sticks and buttons work under two fingers, and
 * the run starts no Game scene and downloads nothing. The page is the real client served by Vite in-process; the room
 * is `FakeRoom`, driven through the page's own modules. `SHOTS=<dir>` also writes a picture of every state.
 * Without Chromium + Playwright the test is skipped, never failed.
 */
const CLIENT = join(__dirname, "..", "..", "apps", "client");
const SHOTS = process.env.SHOTS;
const SIZES = [
  { w: 568, h: 320, left: 0, right: 0, bottom: 0 },
  { w: 568, h: 320, left: 44, right: 44, bottom: 21 },
  { w: 667, h: 375, left: 0, right: 0, bottom: 0 },
  { w: 844, h: 390, left: 47, right: 47, bottom: 21 },
  { w: 932, h: 430, left: 59, right: 59, bottom: 21 },
];

type Cdp = { send(m: string, p?: object): Promise<unknown> };
type Page = {
  goto(u: string): Promise<unknown>;
  on(e: string, fn: (x: { url(): string; message?: string }) => void): void;
  waitForSelector(s: string, o?: object): Promise<unknown>;
  waitForFunction(fn: string, arg?: unknown, o?: object): Promise<unknown>;
  waitForTimeout(ms: number): Promise<void>;
  evaluate(src: string): Promise<unknown>;
  screenshot(o: object): Promise<unknown>;
  close(): Promise<void>;
  context(): { newCDPSession(p: Page): Promise<Cdp> };
};
type Browser = { newPage(o: object): Promise<Page>; close(): Promise<void> };
let pw: { chromium: { launch(): Promise<Browser> } } | null = null;
try {
  pw = createRequire(__filename)("playwright") as typeof pw;
} catch {
  pw = null;
}

const downloads = (requests: readonly string[]): number => requests.filter((u) => /\.(webp|png|jpg|mp3|ogg|wav|m4a|bin|avif)/.test(u)).length;

/** Puts a fake TV room in the page and starts the controller on it, as the online flow does. */
const SETUP = `(async () => {
  const { FakeRoom, fakeState, fakePlayer } = await import("/src/net/fakeRoom.ts");
  const { NetSession } = await import("/src/net/session.ts");
  const { controllerRun, controllerUi } = await import("/src/controller/controllerRun.ts");
  const { lobbyStore } = await import("/src/net/lobbyStore.ts");
  const { linkStore } = await import("/src/net/linkMonitor.ts");
  const { uiStore } = await import("/src/ui/uiState.ts");
  const { loadBalance, consumableIndex } = await import("/@fs${join(CLIENT, "..", "..", "packages", "shared", "src", "index.ts")}");
  const b = loadBalance();
  const players = ["Christophe", "Maximilian", "Wilhelmina", "Bartholome"].map((name, i) => fakePlayer(i, { name }));
  const me = players[1];
  const room = new FakeRoom(Object.assign(fakeState(players), { wave: 12, remaining: 128 }));
  const joined = { playerId: "p1", slot: 1, tickRateHz: 20, controller: true };
  lobbyStore.current = () => room;
  lobbyStore.joinedInfo = () => joined;
  const clean = { status: "alive", waiting: false, grab: "", reviveProgress: 0, buildReady: false, hp: 74, maxHp: 125, wallet: 12480, weapon0: "assault_rifle", weapon1: "flamethrower", ammo0: 24, ammo1: b.weapons.flamethrower ? 200 : 0, level0: 3, level1: 2, active: 0, reloadTicks0: 0, swapTicks: 0, consumable: consumableIndex(b, "molotovs"), consumableCount: 2, vote: 0 };
  const st = { phase: "wave", frozen: false, resumeIn: 0, buildTicksLeft: 580, voteTicksLeft: 180, endless: false };
  window.T = {
    room, me, players, controllerRun, uiStore, linkStore,
    set(p = {}, s = {}, held = 0, link = "ok") {
      Object.assign(me, clean, p);
      Object.assign(room.state, st, s);
      players.forEach((q, i) => (q.heldUntilTick = i !== 1 && i <= held && held > 0 ? room.state.tick + 103 * 20 : 0));
      linkStore.set(link, performance.now());
      room.patch();
    },
  };
  document.head.append(Object.assign(document.createElement("style"), { textContent: ".dev-gear { display: none }" })); // a dev build's own button
  // Story 16.7: buildings, and what the player does with them (after a moment: a button that just appeared ignores a tap)
  const later = (ms) => new Promise((r) => setTimeout(r, ms));
  let id = 20;
  const press = async (id) => { await later(380); T.controllerRun.current().press(id); await later(120); };
  Object.assign(T, {
    press,
    empty() { room.state.buildings.clear(); T.set({ x: 24, y: 16 }, { phase: "build" }); },
    async near(type, owner, hp) { T.empty(); room.state.buildings.set(String(++id), { type, owner, gx: 50, gy: 32, rot: 0, hp, trap: 0 }); await later(400); },
    async carry(type) { T.empty(); await press("build"); T.controllerRun.current().pickBuilding(type); await later(700); },
  });
  T.set();
  setInterval(() => { if (!room.state.frozen) room.state.tick++; room.patch(); }, 50);
  controllerUi(uiStore, () => joined.controller).request("startOnline", new NetSession(room, joined, () => room.leave()));
})()`;

/** Visible controller parts that overlap, leave the safe area, are too small, or have cut text. */
const MEASURE = (s: (typeof SIZES)[number]) => `(() => {
  const bad = [];
  const seen = [...document.querySelectorAll(".ctl__plate, .ctl__btn, .ctl__wave span, .ctl__carry, .build__item, .shop .btn, .shop__name--upgrade, .ctl__stick, .held-chip, .evac__head, .evac__bottom, .in-run-menu .btn, .link-panel, .link-paused p")].filter((e) => e.getClientRects().length > 0);
  const name = (e) => e.dataset.testid ?? (e.className || e.parentElement.className);
  const behind = document.querySelector(".link-panel, .in-run-menu, .shop");
  const parts = seen.filter((e) => !behind || behind.contains(e)).map((e) => [name(e), e.getBoundingClientRect(), e]);
  for (const [n, r, e] of parts) {
    if (!n.includes("evac") && !n.includes("panel") && (r.left < ${s.left} - 0.5 || r.right > ${s.w - s.right} + 0.5 || r.top < 0 || r.bottom > ${s.h - s.bottom} + 0.5)) bad.push(n + " outside the safe area " + JSON.stringify(r));
    if (e.tagName === "BUTTON" && (r.width < 44 || r.height < 44)) bad.push(n + " is too small");
    for (const t of [e, ...e.querySelectorAll("*")]) {
      if (t.scrollWidth > t.clientWidth + 1 && t.clientWidth > 0 && getComputedStyle(t).display !== "inline" && !t.classList.contains("ctl__name")) bad.push(n + " cut: " + t.textContent + " " + t.scrollWidth + ">" + t.clientWidth);
      if (t.childElementCount === 0 && t.textContent.trim() && parseFloat(getComputedStyle(t).fontSize) < (n.startsWith("held-chip") ? 12 : 14)) bad.push(n + " small text: " + t.textContent);
    }
  }
  for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
    const [a, ra, ea] = parts[i], [b, rb, eb] = parts[j];
    if (ea.contains(eb) || eb.contains(ea)) continue;
    if (ra.left < rb.right - 0.5 && rb.left < ra.right - 0.5 && ra.top < rb.bottom - 0.5 && rb.top < ra.bottom - 0.5) bad.push(a + " over " + b);
  }
  return { bad, text: document.getElementById("ui").innerText };
})()`;

const STATES: readonly { name: string; js: string; text: readonly (string | RegExp)[]; after?: string }[] = [
  { name: "wave", js: "T.set()", text: ["74 / 125", "$12480", "ASSAULT RIFLE III", "Swap", "Swap II", "FLAMETHROWER", "Molotovs", "×2", "Move", "Aim + fire", /wave 12/i] },
  { name: "downed", js: "T.set({ status: 'downed', downedTicksLeft: 380, hp: 0 })", text: ["Downed · 19 s", "A teammate can revive you"] },
  { name: "out", js: "T.set({ status: 'out', hp: 0 })", text: ["You're out", "Back after this wave"] },
  { name: "waiting", js: "T.set({ waiting: true })", text: ["Wave in progress", "You join at the next build"] },
  { name: "grabber", js: "T.set({ grab: '3,7,120' })", text: ["A Grabber has you", "Teammates: kill it!", "Swap"] },
  { name: "reload", js: "T.set({ reloadTicks0: 20, ammo0: 0 })", text: ["RELOAD"] },
  { name: "build-ready", js: "T.set({ buildReady: true }, { phase: 'build' })", text: ["Waiting for others", /1 \/ 4/] },
  { name: "paused", js: "T.set({}, { frozen: true })", text: ["Paused: waiting for the TV"] },
  { name: "paused-build", js: "T.set({}, { phase: 'build', frozen: true })", text: ["Paused: waiting for the TV", "Ready"] },
  { name: "paused-vote", js: "T.set({}, { phase: 'vote', frozen: true })", text: ["Paused: waiting for the TV"] },
  { name: "paused-downed", js: "T.set({ status: 'downed', downedTicksLeft: 380, hp: 0 }, { frozen: true })", text: ["Paused: waiting for the TV", "Downed · 19 s"] },
  { name: "longest-name", js: "T.set({ weapon1: 'grenade_launcher', ammo1: 6, level1: 3 })", text: ["GRENADE LAUNCHER", "Swap III"] },
  { name: "longest-name-build", js: "T.set({ weapon1: 'grenade_launcher', ammo1: 6, level1: 3 }, { phase: 'build' })", text: ["GRENADE LAUNCHER"] },
  { name: "full-rifle", js: "T.set({ weapon0: 'grenade_launcher', ammo0: 6, weapon1: 'assault_rifle', ammo1: 30, level1: 3 })", text: ["GRENADE LAUNCHER III", "30 / 30"] },
  { name: "low-hp", js: "T.set({ hp: 31 })", text: ["31 / 125"] },
  // before the states without the button (frozen, vote, film): one that isn't drawn takes no press
  { name: "ping", js: "T.set({}, {}, 0); T.controllerRun.current().press('ping')", text: ["Help!", "Over here", "Big one!"], after: "T.controllerRun.current().press('ping')" },
  { name: "get-ready", js: "T.set({}, { frozen: true, resumeIn: 3 })", text: ["Get ready", "3"] },
  { name: "reconnecting", js: "T.set({}, {}, 0, 'reconnecting')", text: [/reconnecting… 1:5\d|reconnecting… 2:00/, "Leave"] },
  { name: "vote", js: "T.set({}, { phase: 'vote' })", text: [/EVAC IS HERE/i, /EXTRACT/i, /STAY/i] },
  // Story 16.8 (AC 4): nothing asks for a tap during the film.
  { name: "extract", js: "T.set({}, { phase: 'extract' })", text: ["You're flying out", "Watch the TV", /^(?![\s\S]*(Swap|Molotovs|FLAMETHROWER|Help!))/i] },
  { name: "menu", js: "T.set(); T.uiStore.request('menu', 'toggle')", text: ["Resume", "Leave game"], after: "T.uiStore.request('menu', 'toggle')" },
  { name: "three-gone", js: "T.set({}, {}, 3)", text: [/Christophe · reconnecting 1:4\d/, /Bartholome · reconnecting/] },
  { name: "revived", js: "T.set({ status: 'downed', downedTicksLeft: 380, reviveProgress: 128, reviveNeed: 60, hp: 0 }, {}, 3)", text: ["Being revived", "Downed · 19 s left"] },
  { name: "build", js: "T.set({}, { phase: 'build' }, 3)", text: ["Ready", /0 \/ 1/, /29 ?s/i, "Swap II", "FLAMETHROWER", "Molotovs"] },
];

/** Story 16.7: between waves, its own cases so that none runs over 30 s. */
const BUILD_STATES: typeof STATES = [
  { name: "build-empty", js: "T.empty()", text: ["Shop", "Build", "Ready"] },
  { name: "near-mine", js: "T.near('smart_turret', 'p1', 20)", text: ["Repair", "Sell", "Move", "Swap II"] },
  { name: "near-mine-upgrade", js: "T.near('wood_barricade', 'p1', 20)", text: ["Repair", "Upgrade", "Move"] },
  { name: "near-teammates", js: "T.near('reinforced_barricade', 'p3', 20)", text: ["Repair"] },
  { name: "build-list", js: "T.empty(); T.press('build')", text: ["Build", "Wood barricade", "Auto-turret", "Close"], after: "T.controllerRun.current().closeBuildList()" },
  { name: "refused", js: "T.empty(); T.room.deliver('building.upgrade_refused', { id: 7, reason: 'not_unlocked' })", text: ["Shop", "Build", /not unlocked|unlock/i] },
  { name: "shop", js: "T.empty(); T.room.deliver('shop.offered', { build: 12, rev: 1, cards: ['assault_rifle', 'grenade_launcher', 'shotgun', 'flamethrower', 'smg', 'medkit'], sold: 0, rerollPrice: 40, canReroll: true }); T.press('shop')", text: ["$12480", "Reroll $40", "Grenade launcher", "Flamethrower", "Repair: stand by a building", "Upgrade a barricade: stand by one of yours"], after: "T.controllerRun.current().build.shopAction({ type: 'close' })" },
];
/** … and with a building in hand. */
const CARRY_STATES: typeof STATES = [
  { name: "carry", js: "T.carry('wood_barricade')", text: ["Rotate", "Place", "Cancel", "Wood barricade", "Ready"], after: "T.press('cancel')" },
  { name: "carry-blocked", js: "T.carry('auto_turret').then(() => { T.room.state.buildings.set('9', { type: 'auto_turret', owner: 'p3', gx: 0, gy: 0, rot: 0, hp: 9, trap: 0 }); const c = T.controllerRun.current().build.cell; Object.assign(T.room.state.buildings.get('9'), { gx: c.gx, gy: c.gy }); return new Promise((r) => setTimeout(r, 900)); })", text: ["Auto-turret", "Overlaps a building"], after: "T.press('cancel')" },
  { name: "carry-longest", js: "T.near('reinforced_barricade', 'p1', 20).then(() => T.press('move')).then(() => new Promise((r) => setTimeout(r, 700)))", text: ["Move Reinforced barricade · free", "Place"], after: "T.press('cancel')" },
  // the reason's longest texts: a spawn point, a teammate with the longest name, the money
  { name: "carry-reason-spawn", js: "T.empty(); (() => { const w = T.controllerRun.host.world; const s = w.map.spawnPoints.find((p) => p.minStage === 1 && p.x > 3 && p.x < 40 && p.y < 3); T.set({ x: s.x, y: s.y + 2 }, { phase: 'build' }); })(); T.press('build').then(() => T.controllerRun.current().pickBuilding('wood_barricade')).then(() => new Promise((r) => setTimeout(r, 700)))", text: ["Wood barricade", "Too close to a zombie spawn"], after: "T.press('cancel')" },
  { name: "carry-reason-name", js: "T.players[2].name = 'WWWWWWWWWWWWWWWW'; T.carry('auto_turret').then(() => { const c = T.controllerRun.current().build.cell; Object.assign(T.players[2], { x: c.gx / 2 + 0.5, y: c.gy / 2 + 0.5 }); return new Promise((r) => setTimeout(r, 900)); })", text: ["WWWWWWWW", "is standing there"], after: "Object.assign(T.players[2], { x: 0, y: 0, name: 'Wilhelmina' }); T.press('cancel')" },
  { name: "carry-reason-money", js: "T.carry('auto_turret').then(() => { T.me.wallet = 99; return new Promise((r) => setTimeout(r, 500)); })", text: ["Auto-turret", "(you have $99)"], after: "T.press('cancel')" },
];

describe.skipIf(!pw)("the controller in a real browser", () => {
  let browser: Browser | null = null;
  let server: { listen(): Promise<unknown>; close(): Promise<void>; resolvedUrls: { local: string[] } | null };
  let base = "";
  beforeAll(async () => {
    const { createServer } = await import("vite");
    server = (await createServer({ root: CLIENT, configFile: join(CLIENT, "vite.config.ts"), logLevel: "silent", server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false } })) as unknown as typeof server;
    await server.listen();
    base = server.resolvedUrls!.local[0] as string;
    try {
      browser = await pw!.chromium.launch();
    } catch {
      browser = null;
    }
    if (SHOTS) mkdirSync(SHOTS, { recursive: true });
  }, 60_000);
  afterAll(async () => {
    await browser?.close();
    await server?.close();
  });

  async function open(s: (typeof SIZES)[number]) {
    const page = await browser!.newPage({ viewport: { width: s.w, height: s.h }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true });
    const requests: string[] = [];
    const workers: string[] = [];
    const errors: string[] = [];
    page.on("request", (r) => requests.push(r.url()));
    page.on("worker", (r) => workers.push(r.url()));
    page.on("pageerror", (e) => errors.push(String(e.message)));
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 0, left: s.left, right: s.right, bottom: s.bottom } });
    await page.goto(base);
    await page.waitForSelector(".start, [data-testid=start-screen], input", { timeout: 25_000 });
    await page.waitForTimeout(700); // the title's delayed start screen is past
    // the start page's own background downloads are over: what comes after is the run's
    for (let n = -1; n !== requests.length; ) {
      n = requests.length;
      await page.waitForTimeout(1000);
    }
    const before = downloads(requests);
    await page.evaluate(SETUP);
    await page.waitForSelector("[data-testid=ctl-health]", { timeout: 5000 });
    return { page, cdp, requests, workers, errors, before };
  }

  for (const [what, states] of [["every state", STATES], ["shop and building", BUILD_STATES], ["carrying", CARRY_STATES]] as const)
    it.for(SIZES)(`${what} at $w × $h, notch $left`, async (s, ctx) => {
      if (!browser) return ctx.skip();
      const { page, errors, workers } = await open(s);
      const bad: string[] = [];
      for (const st of states) {
        await page.evaluate(st.js);
        await page.waitForTimeout(300);
        const m = (await page.evaluate(MEASURE(s))) as { bad: string[]; text: string };
        bad.push(...m.bad.map((b) => `${st.name}: ${b}`));
        for (const t of st.text) if (!(typeof t === "string" ? m.text.toLowerCase().includes(t.toLowerCase()) : t.test(m.text))) bad.push(`${st.name}: no "${t}" in ${JSON.stringify(m.text)}`);
        if (SHOTS) await page.screenshot({ path: join(SHOTS, `${s.w}-${s.left}-${st.name}.png`) });
        if (st.after) await page.evaluate(st.after);
      }
      expect(bad).toEqual([]);
      expect(errors).toEqual([]);
      expect(workers).toEqual([]);
      await page.close();
    });

  it("two thumbs and a tap with real touches; no Game scene, no worker, nothing downloaded for the run", async (ctx) => {
    if (!browser) return ctx.skip();
    const s = SIZES[3]!;
    const { page, cdp, requests, workers, errors, before } = await open(s);
    expect(before).toBeGreaterThan(0);
    const box = async (id: string) => (await page.evaluate(`(() => { const r = document.querySelector("[data-testid=${id}]").getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`)) as { x: number; y: number };
    const touch = (type: string, ...pts: { x: number; y: number; id: number }[]) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts });
    const last = () => page.evaluate("T.room.inputsSent().at(-1)") as Promise<{ moveX: number; moveY: number; aimX: number; aimY: number; fire: boolean }>;
    const move = await box("ctl-move");
    const aim = await box("ctl-aim");
    const swap = await box("ctl-swap");
    const m0 = { ...move, id: 0 };
    const a0 = { ...aim, id: 1 };
    await touch("touchStart", m0);
    await touch("touchStart", m0, a0);
    const m1 = { x: move.x, y: move.y - 60, id: 0 };
    const a1 = { x: aim.x + 60, y: aim.y, id: 1 };
    await touch("touchMove", m1, a1);
    await page.waitForTimeout(200);
    const held = await last();
    expect(held.moveY).toBeCloseTo(-1, 1);
    expect(held.aimX).toBeCloseTo(1, 1);
    expect(held.fire).toBe(true);
    if (SHOTS) await page.screenshot({ path: join(SHOTS, "touch-two-thumbs.png") });
    await touch("touchStart", m1, a1, { ...swap, id: 2 });
    await page.waitForTimeout(300);
    expect(await page.evaluate("T.room.inputsSent().filter((i) => i.swap).length")).toBe(1);
    expect((await last()).fire).toBe(true);
    await touch("touchEnd");
    await page.waitForTimeout(200);
    expect(await last()).toMatchObject({ moveX: 0, moveY: 0, fire: false });
    // Ready, by a finger, then a screen reader's click
    await page.evaluate("T.set({}, { phase: 'build' })");
    await page.waitForSelector("[data-testid=ctl-ready]");
    await touch("touchStart", { ...(await box("ctl-ready")), id: 3 });
    await touch("touchEnd");
    await page.waitForTimeout(300);
    expect(await page.evaluate("T.room.sentOf('build.set_ready')")).toEqual([{ ready: true }]);
    await page.evaluate("document.querySelector('[data-testid=ctl-ready]').click()");
    await page.waitForTimeout(200);
    expect(await page.evaluate("T.room.sentOf('build.set_ready').length")).toBe(2);
    // the vote, by a finger on its panel
    await page.evaluate("T.set({}, { phase: 'vote' })");
    await page.waitForSelector(".evac__btn--stay, [data-testid=evac-stay]");
    const stay = (await page.evaluate("(() => { const r = [...document.querySelectorAll('.evac button')].find((b) => /stay/i.test(b.innerText)).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()")) as { x: number; y: number };
    await touch("touchStart", { ...stay, id: 5 });
    await touch("touchEnd");
    await page.waitForTimeout(300);
    expect(await page.evaluate("T.room.sentOf('evac.vote')")).toEqual([{ choice: "stay" }]);
    await page.evaluate("T.set()");
    await page.waitForSelector("[data-testid=ctl-menu]");
    // ☰ by a finger
    await touch("touchStart", { ...(await box("ctl-menu")), id: 4 });
    await touch("touchEnd");
    await page.waitForSelector(".in-run-menu");
    expect(await page.evaluate("T.uiStore.get().menu")).toBe("open");
    expect(await page.evaluate("[window.__game.scene.isActive('Game'), window.__game.scene.isActive('Hud'), window.__game.loop.running]")).toEqual([false, false, false]);
    expect(downloads(requests)).toBe(before);
    expect(workers).toEqual([]);
    expect(errors).toEqual([]);
    await page.close();
  });

  it("portrait shows the rotate overlay over it, and turning back brings the controller", async (ctx) => {
    if (!browser) return ctx.skip();
    const { page, cdp } = await open(SIZES[3]!);
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await page.waitForTimeout(200);
    expect(await page.evaluate("document.elementFromPoint(195, 420).closest('.rotate-overlay') !== null")).toBe(true);
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: 844, height: 390, deviceScaleFactor: 1, mobile: true });
    await page.waitForTimeout(400);
    expect(((await page.evaluate(MEASURE(SIZES[3]!))) as { bad: string[] }).bad).toEqual([]);
    // Results: my card over a plain backdrop, with Back to lobby (the page's own title text must not show through)
    await page.evaluate("T.uiStore.set({ kind: 'results', wave: 3, rows: [{ slot: 1, name: 'Bo', kills: 4, earned: 90, training: { maxHp: 0, damage: 0, startMoney: 0, reload: 0 } }], online: true, ending: 'wiped', endless: false, seed: 1, dawnEndsAtMs: 0, mySlot: 1 })");
    await page.waitForTimeout(300);
    expect(await page.evaluate("[document.querySelectorAll('.ctl').length, document.querySelectorAll('.ctl *').length]")).toEqual([1, 0]);
    expect(((await page.evaluate("document.getElementById('ui').innerText")) as string).toLowerCase()).toContain("wave reached 3");
    await page.close();
  });
});
