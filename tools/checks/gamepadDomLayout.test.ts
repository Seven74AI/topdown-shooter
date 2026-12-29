import { createRequire } from "node:module";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * Story 17.1 (AC 1–4): a controller in a fight, in a REAL browser (Chromium + the Vite dev client, like the other DOM
 * checks), a Practice solo run. `navigator.getGamepads` is stubbed by an init script (no real controller can be plugged
 * into CI): the test sets the stub's sticks and buttons and reads the game's own state.
 *
 * - a button press makes the controller my input: the touch sticks hide, the prompts show in the Xbox names;
 * - the left stick walks the survivor, the right stick aims and fires (ammo goes down), RB swaps the weapon;
 * - a PlayStation controller's prompts are R1 / OPTIONS (swap's prompt shows with the swap button, in a wave); moving the mouse takes over (prompts gone), a press takes back;
 * - unplugging it opens the in-run menu and the survivor stands still; plugging it back closes the menu;
 * - a hit on my survivor rumbles for the balance file's 80 ms; not with Vibration off.
 *
 * NOT checked here: a real controller (its layout per browser and OS, Bluetooth, real motors), Safari and Firefox.
 * Skipped (never failed) where Chromium + Playwright are not installed.
 */
const CLIENT = join(__dirname, "..", "..", "apps", "client");
const WAIT = { timeout: 20_000, polling: 50 };

type Pw = { chromium: { launch(): Promise<Browser> } };
type Browser = { newPage(o: object): Promise<Page>; close(): Promise<void> };
type Page = {
  goto(u: string): Promise<unknown>;
  addInitScript(script: { content: string }): Promise<void>;
  waitForFunction(src: string, arg: undefined, o: object): Promise<unknown>;
  evaluate(src: string): Promise<unknown>;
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

/** The stub: `window.__pads` is what `navigator.getGamepads()` returns; `__pad(i, id)` plugs one in; rumbles are recorded. */
export const GAMEPAD_STUB = `(() => {
  window.__pads = [null, null, null, null];
  window.__rumbles = [];
  Object.defineProperty(navigator, "getGamepads", { value: () => window.__pads, configurable: true });
  window.__pad = (index, id) => (window.__pads[index] = {
    id, index, connected: true, mapping: "standard", timestamp: 0, axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
    vibrationActuator: { playEffect: (type, p) => { window.__rumbles.push(p.duration); return Promise.resolve("complete"); } },
  });
  window.__btn = (index, b, on) => { window.__pads[index].buttons[b] = { pressed: on, value: on ? 1 : 0 }; };
  window.__axes = (index, lx, ly, rx, ry) => { const a = window.__pads[index].axes; a[0] = lx; a[1] = ly; a[2] = rx; a[3] = ry; };
})();`;

/** What the page reports (the Game scene's own state; its fields are private in TypeScript only). */
interface Seen {
  source: string;
  family: string;
  x: number;
  y: number;
  aimX: number;
  aimY: number;
  active: number;
  ammo: number;
  tick: number;
  menu: string;
  menuDom: boolean;
  sticksShown: boolean;
  prompts: { swap: string | null; cons: string | null; menu: string | null };
  rumbles: number[];
}

const SEEN = `(async () => {
  const g = window.__game;
  const s = g.scene.getScene("Game");
  const hud = g.scene.getScene("Hud");
  const h = s.host;
  const p = h.world.players.get(h.localPlayerId);
  const ui = (await import("/src/ui/uiState.ts")).uiStore.get();
  const txt = (t) => (t.visible ? t.text : null);
  const slot = p.loadout.slots[p.loadout.active];
  return {
    source: s.router.source,
    family: s.hudModel.padFamily,
    x: p.x, y: p.y, aimX: p.lastAimX, aimY: p.lastAimY,
    active: p.loadout.active,
    ammo: slot ? slot.ammo : -1,
    tick: h.world.tick,
    menu: ui.kind === "playing" ? ui.menu : ui.kind,
    menuDom: !!document.querySelector(".in-run-menu"),
    sticksShown: hud.moveBase.visible || hud.aimBase.visible,
    prompts: { swap: txt(hud.padSwap), cons: txt(hud.padCons), menu: txt(hud.padMenu) },
    rumbles: window.__rumbles.slice(),
  };
})()`;

const RUNNING = `(() => {
  const g = window.__game;
  const s = g && g.scene.isActive("Game") && g.scene.getScene("Game");
  const hud = g && g.scene.isActive("Hud") && g.scene.getScene("Hud");
  return !!(s && hud && hud.padSwap && s.running && s.host && s.host.world.tick > 20 && hud.menuBtn.visible);
})()`;

let server: { listen(): Promise<unknown>; close(): Promise<void>; resolvedUrls: { local: string[] } | null } | null = null;
let browser: Browser | null = null;
let page: Page | null = null;
const errors: string[] = [];

const seen = async (): Promise<Seen> => (await page!.evaluate(SEEN)) as Seen;
const run = (js: string): Promise<unknown> => page!.evaluate(`(() => { ${js} })()`);
const until = (cond: string): Promise<unknown> => page!.waitForFunction(`(() => { const g = window.__game; const s = g.scene.getScene("Game"); const hud = g.scene.getScene("Hud"); const h = s.host; const p = h.world.players.get(h.localPlayerId); return ${cond}; })()`, undefined, WAIT);
/** One press: down, seen by a frame, up, seen by a frame. */
const tap = async (index: number, b: number): Promise<void> => {
  await run(`window.__btn(${index}, ${b}, true); window.__f0 = window.__game.loop.frame;`);
  await until(`g.loop.frame >= window.__f0 + 3`);
  await run(`window.__btn(${index}, ${b}, false); window.__f0 = window.__game.loop.frame;`);
  await until(`g.loop.frame >= window.__f0 + 3`);
};

describe.skipIf(!pw)("Story 17.1: a controller in a fight (Chromium, stubbed navigator.getGamepads)", () => {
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
  }, 60_000);
  afterAll(async () => {
    await page?.close();
    await browser?.close();
    await server?.close();
  });

  // The boot is four tests, not part of `beforeAll`: CI fails a file that spends over 30 s outside its tests, and the
  // dev client's first load (every module unbundled) plus the run's start took 32 s there once.
  it("boot 1: the dev client's page loads with the controller stand-in", async (ctx) => {
    if (!page) return ctx.skip();
    const t0 = Date.now();
    await page.goto(`${server!.resolvedUrls!.local[0] as string}?solo&loadout=pistol,smg`, { waitUntil: "commit" });
    await page.waitForFunction(`document.readyState === "complete" && typeof window.__pad === "function"`, undefined, { timeout: 25_000, polling: 100 });
    console.info(`gamepad check boot 1: ${Date.now() - t0} ms`);
    expect(await run(`return Array.isArray(navigator.getGamepads())`)).toBe(true);
  }, 30_000);

  it("boot 2: the game is made and its Game scene is starting", async (ctx) => {
    if (!page) return ctx.skip();
    const t0 = Date.now();
    await page.waitForFunction(`!!(window.__game && window.__game.scene && window.__game.scene.getScene("Game"))`, undefined, { timeout: 25_000, polling: 100 });
    console.info(`gamepad check boot 2: ${Date.now() - t0} ms`);
    expect(errors).toEqual([]);
  }, 30_000);

  it("boot 3: the Game scene is built (its pictures drawn, the practice host made)", async (ctx) => {
    if (!page) return ctx.skip();
    const t0 = Date.now();
    await page.waitForFunction(`(() => { const g = window.__game; const s = g.scene.isActive("Game") && g.scene.getScene("Game"); return !!(s && s.host); })()`, undefined, { timeout: 25_000, polling: 100 });
    console.info(`gamepad check boot 3: ${Date.now() - t0} ms`);
    expect(errors).toEqual([]);
  }, 30_000);

  it("boot 4: the practice run is on screen and ticking", async (ctx) => {
    if (!page) return ctx.skip();
    const t0 = Date.now();
    await page.waitForFunction(RUNNING, undefined, { timeout: 25_000, polling: 250 });
    console.info(`gamepad check boot 4: ${Date.now() - t0} ms`);
    expect((await seen()).tick).toBeGreaterThan(20);
  }, 30_000);

  it("AC 1: a plugged-in controller nobody touched changes nothing; a button press makes it my input and shows the Xbox prompts", async (ctx) => {
    if (!page) return ctx.skip();
    await run(`window.__pad(0, ${JSON.stringify(XBOX)})`);
    await until(`s.router.pads.count === 1`);
    const idle = await seen();
    expect([idle.source, idle.family, idle.prompts.menu]).toEqual(["touch", "", null]);
    await tap(0, 0); // A
    await until(`s.router.source === "pad" && hud.padMenu.visible`);
    const on = await seen();
    expect(on.family).toBe("xbox");
    expect(on.prompts.menu).toBe("MENU");
    expect(on.sticksShown).toBe(false);
    expect(on.menu).toBe("closed"); // A is not a fight button
  }, 30_000);

  it("AC 1: the left stick walks the survivor, the right stick aims and fires, RB swaps the weapon", async (ctx) => {
    if (!page) return ctx.skip();
    const a = await seen();
    await run(`window.__axes(0, 1, 0, 0, 0)`);
    await until(`p.x > ${a.x + 1}`); // walked over a metre to the right
    await run(`window.__axes(0, 0, 0, 0, 0)`);
    const b = await seen();
    expect(Math.abs(b.y - a.y)).toBeLessThan(0.3);
    // aim down without firing (25 % tilt), then fire (full tilt)
    await run(`window.__axes(0, 0, 0, 0, 0.25); window.__t0 = h_tick();`.replace("h_tick()", `window.__game.scene.getScene("Game").host.world.tick`));
    await until(`h.world.tick > window.__t0 + 10 && p.lastAimY > 0.99`);
    const aimed = await seen();
    expect(aimed.ammo).toBe(b.ammo); // under the fire threshold: aimed, no shot
    expect(aimed.aimX).toBeCloseTo(0, 2);
    await run(`window.__axes(0, 0, 0, -1, 0)`);
    await until(`p.loadout.slots[p.loadout.active].ammo < ${b.ammo} && p.lastAimX < -0.99`);
    await run(`window.__axes(0, 0, 0, 0, 0)`);
    const fired = await seen();
    expect(fired.ammo).toBeLessThan(b.ammo);
    await tap(0, 5); // RB
    await until(`p.loadout.active !== ${fired.active}`);
    const swapped = await seen();
    expect(swapped.active).not.toBe(fired.active);
    // held RB is one swap: after the swap settles it stays on the new weapon
    await run(`window.__btn(0, 5, true); window.__t0 = window.__game.scene.getScene("Game").host.world.tick;`);
    await until(`p.loadout.active === ${fired.active}`);
    await until(`h.world.tick > window.__t0 + 60`);
    expect((await seen()).active).toBe(fired.active);
    await run(`window.__btn(0, 5, false)`);
  }, 30_000);

  it("AC 2: a PlayStation controller's prompts; the mouse takes over when moved, the controller again when used", async (ctx) => {
    if (!page) return ctx.skip();
    await run(`window.__pad(1, ${JSON.stringify(DUALSENSE)})`);
    await tap(1, 0); // ✕ on the second controller
    await until(`s.hudModel.padFamily === "playstation" && hud.padMenu.text === "OPTIONS"`);
    const ps = await seen();
    expect(ps.prompts.menu).toBe("OPTIONS");
    await page.mouse.move(300, 300);
    await page.mouse.move(420, 360, { steps: 6 });
    await until(`s.router.source === "mouse" && !hud.padMenu.visible`);
    const mouse = await seen();
    expect([mouse.family, mouse.prompts.menu, mouse.prompts.swap]).toEqual(["", null, null]);
    await tap(0, 0); // back on the Xbox one
    await until(`s.hudModel.padFamily === "xbox" && hud.padMenu.visible && hud.padMenu.text === "MENU"`);
    expect((await seen()).family).toBe("xbox");
  }, 30_000);

  it("Start opens the in-run menu and closes it again", async (ctx) => {
    if (!page) return ctx.skip();
    await tap(0, 9);
    await until(`!!document.querySelector(".in-run-menu")`);
    expect((await seen()).menu).toBe("open");
    expect(await run(`return !!document.querySelector('[data-testid="pad-lost-note"]')`)).toBe(false); // review L1: only while my controller is gone
    // re-review L-e: it dies under the menu I opened myself: the note shows too; back, the note goes and the menu stays
    await run(`window.__keep = window.__pads[0]; window.__pads[0] = null;`);
    await until(`!!document.querySelector('.in-run-menu [data-testid="pad-lost-note"][role="alert"]')`);
    await run(`window.__pads[0] = window.__keep;`);
    await until(`!document.querySelector('[data-testid="pad-lost-note"]')`);
    expect((await seen()).menu).toBe("open");
    await tap(0, 9);
    await until(`!document.querySelector(".in-run-menu")`);
    expect((await seen()).menu).toBe("closed");
  }, 30_000);

  it("AC 3: unplugged mid-run → the in-run menu opens and the survivor stands still; plugged back → the menu closes and it walks", async (ctx) => {
    if (!page) return ctx.skip();
    await run(`window.__axes(0, 0, 1, 0, 0)`); // walking down when it dies
    const a = await seen();
    await until(`p.y > ${a.y + 0.5}`);
    await run(`window.__keep = window.__pads[0]; window.__pads[0] = null;`);
    await until(`!!document.querySelector(".in-run-menu")`);
    const lost = await seen();
    expect([lost.menu, lost.source]).toEqual(["open", "pad"]);
    // review L1: the menu itself says why it opened (an alert line), not only a toast
    await until(`!!document.querySelector('.in-run-menu [data-testid="pad-lost-note"][role="alert"]')`);
    expect(await run(`return document.querySelector('[data-testid="pad-lost-note"]').textContent.trim()`)).toBe("Controller disconnected");
    await run(`window.__f0 = window.__game.loop.frame`);
    await until(`g.loop.frame >= window.__f0 + 30`);
    const still = await seen();
    expect([still.x, still.y]).toEqual([lost.x, lost.y]); // solo: the run is paused under the menu
    await run(`window.__pads[0] = window.__keep;`); // back, the stick still pushed
    await until(`!document.querySelector(".in-run-menu")`);
    await until(`p.y > ${still.y + 0.5}`);
    await run(`window.__axes(0, 0, 0, 0, 0)`);
    expect((await seen()).menu).toBe("closed");
  }, 30_000);

  it("AC 4: a hit on my survivor rumbles for the balance file's 80 ms; not with Vibration off", async (ctx) => {
    if (!page) return ctx.skip();
    const hurt = `h.world.events.emit({ type: "player.damaged", playerId: h.localPlayerId, amount: 1, sourceZombieId: -1, tag: "zombie", sourcePlayerId: null });`;
    const before = (await seen()).rumbles.length;
    await run(`const h = window.__game.scene.getScene("Game").host; ${hurt}`);
    await until(`window.__rumbles.length > ${before}`);
    expect((await seen()).rumbles.slice(before)).toEqual([80]);
    await page.evaluate(`(async () => { (await import("/src/settings/settings.ts")).saveSettings({ haptics: false }); })()`);
    await run(`window.__f0 = window.__game.loop.frame`);
    await until(`g.loop.frame >= window.__f0 + 12`); // past the first rumble's 80 ms
    await run(`const h = window.__game.scene.getScene("Game").host; ${hurt} window.__f0 = window.__game.loop.frame;`);
    await until(`g.loop.frame >= window.__f0 + 10`);
    expect((await seen()).rumbles.length).toBe(before + 1);
  }, 30_000);

  it("AC 2: in a wave the swap button shows with its prompt: RB, and R1 once the PlayStation controller is used", async (ctx) => {
    if (!page) return ctx.skip();
    await run(`window.__game.scene.getScene("Game").hudModel.readyPressed = true`); // Ready: the build bar leaves, swap shows
    await until(`h.world.run.phase === "wave" && hud.swapBtn.visible && hud.padSwap.visible`);
    const xbox = await seen();
    expect([xbox.prompts.swap, xbox.prompts.menu, xbox.sticksShown]).toEqual(["RB", "MENU", false]);
    await tap(1, 0);
    await until(`hud.padSwap.text === "R1"`);
    const ps = await seen();
    expect([ps.prompts.swap, ps.prompts.menu]).toEqual(["R1", "OPTIONS"]);
    expect(errors).toEqual([]);
  }, 30_000);
});
