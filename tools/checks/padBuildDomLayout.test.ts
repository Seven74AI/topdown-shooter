import { createRequire } from "node:module";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GAMEPAD_STUB } from "./padStub";

/**
 * Story 17.2 (AC 5, 6, 8): building with a controller from end to end, in a REAL browser (Chromium + the Vite dev
 * client), a Practice solo run's first build phase, `navigator.getGamepads` stubbed. Every step is a press on the
 * stubbed controller seen by the game's own 60 Hz loop; the test reads the game's own state.
 *
 * - the press that makes the controller my input places nothing and starts no wave;
 * - ◀ ▶ puts the ring on the build tiles (opening the panel when there is one), A takes it (carried in front of the survivor), X turns it, A places
 *   it, ◀ ▶ changes the tile in hand, B puts it away, Y undoes the last one;
 * - X with empty hands picks up my nearest building, A puts it down; ▼ selects a building (its action bar under the
 *   ring), B closes it;
 * - ▲ opens my shop (also with a building in hand: it is put away first), the ring starts on the first card, a card is
 *   bought with A (the money goes down), B closes the shop and places nothing;
 * - Start opens the in-run menu under the ring, B resumes; the build prompts show in the controller's names;
 * - at the end A with empty hands is Ready: the wave starts, and in the wave the build buttons do nothing.
 *
 * The build phase's countdown is pushed back by the test (its steps take longer than 30 s in a slow browser). CI's
 * Chromium draws about 4 frames a second: every case is a few presses, and `PAD_TEST_SLOW=300` makes every
 * frame wait 300 ms here to try it.
 * NOT checked here: a real controller, an online run (the same client code, the server's answers are not exercised),
 * Safari and Firefox. Skipped (never failed) where Chromium + Playwright are not installed.
 */
const CLIENT = join(__dirname, "..", "..", "apps", "client");
const WAIT = { timeout: 20_000, polling: 50 };

type Pw = { chromium: { launch(): Promise<Browser> } };
type Browser = { newPage(o: object): Promise<Page>; close(): Promise<void> };
type Page = {
  goto(u: string, o?: object): Promise<unknown>;
  addInitScript(script: { content: string }): Promise<void>;
  waitForFunction(src: string, arg: undefined, o: object): Promise<unknown>;
  evaluate(src: string): Promise<unknown>;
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
const BTN = { a: 0, b: 1, x: 2, y: 3, start: 9, up: 12, down: 13, left: 14, right: 15 } as const;

interface Seen {
  phase: string;
  source: string;
  holding: boolean;
  type: string;
  rot: number;
  moving: boolean;
  panel: boolean;
  group: string;
  ring: string | null;
  ringShown: boolean;
  selected: number;
  count: number;
  wallet: number;
  shop: boolean;
  shopRing: string;
  menu: string;
  prompts: string;
  mine: Array<{ id: number; x: number; y: number; rot: number }>;
}

/** `g`, `s`, `hud`, `h`, `p`, `m` in scope. */
const SCOPE = `const g = window.__game; const s = g.scene.getScene("Game"); const hud = g.scene.getScene("Hud"); const h = s.host; const w = h.world; const p = w.players.get(h.localPlayerId); const m = s.hudModel;`;
const SEEN = `(async () => {
  ${SCOPE}
  const ui = (await import("/src/ui/uiState.ts")).uiStore.get();
  const r = document.querySelector("[data-pad-ring]");
  return {
    phase: w.run.phase, source: s.router.source,
    holding: s.placement.active, type: s.placement.active ? s.placement.type : "", rot: s.placement.active ? s.placement.rot : -1, moving: s.placement.active && s.placement.moveId !== 0,
    panel: m.buildPanelOpen, group: m.padGroup, ring: hud.padFocus.scope.current, ringShown: hud.padFocus.ringOn,
    selected: s.repairPanel.open ? s.repairPanel.id : 0,
    count: w.buildings.list.length, wallet: s.shownWallet(h),
    shop: !!document.querySelector(".shop"), shopRing: r ? (r.getAttribute("data-testid") || r.className) : "",
    menu: ui.kind === "playing" ? ui.menu : ui.kind,
    prompts: hud.padBuildTexts.filter((t) => t.visible).map((t) => t.text).join(","),
    mine: w.buildings.list.filter((b) => b.ownerId === h.localPlayerId).map((b) => ({ id: b.id, x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2, rot: b.rot })),
  };
})()`;

const READY = `(() => {
  const g = window.__game;
  const s = g && g.scene.isActive("Game") && g.scene.getScene("Game");
  const hud = g && g.scene.isActive("Hud") && g.scene.getScene("Hud");
  return !!(s && hud && hud.padFocus && s.running && s.host && s.host.world.tick > 20 && s.host.world.run.phase === "build" && s.hudModel.buildBar);
})()`;

let server: { listen(): Promise<unknown>; close(): Promise<void>; resolvedUrls: { local: string[] } | null } | null = null;
let browser: Browser | null = null;
let page: Page | null = null;
const errors: string[] = [];

const seen = async (): Promise<Seen> => (await page!.evaluate(SEEN)) as Seen;
const run = (js: string): Promise<unknown> => page!.evaluate(`(() => { ${js} })()`);
const until = (cond: string): Promise<unknown> => page!.waitForFunction(`(() => { ${SCOPE} return ${cond}; })()`, undefined, WAIT);
/** `n` game frames pass (one round trip: the page waits by itself). */
const FRAMES = `const frames = (n) => new Promise((done) => { const g = window.__game; const to = g.loop.frame + n; const step = () => (g.loop.frame >= to ? done() : requestAnimationFrame(step)); step(); });`;
const frames = (n: number): Promise<unknown> => page!.evaluate(`(async () => { ${FRAMES} await frames(${n}); })()`);
/** One press: down for two frames, up for two frames. */
const tap = (b: number): Promise<unknown> => page!.evaluate(`(async () => { ${FRAMES} window.__btn(0, ${b}, true); await frames(2); window.__btn(0, ${b}, false); await frames(2); })()`);
/** The build phase's 30 s countdown is pushed back (the steps here take longer than that in a slow CI browser). */
const holdBuild = (): Promise<unknown> => page!.evaluate(`(() => { ${SCOPE} if (w.run.phase === "build") w.run.buildTicksLeft = 36000; })()`);
/**
 * The undo chip's 10 s start again. They are real seconds: at one frame a second (a starved CI runner, 2026-12-30) the
 * presses between a Place and Y took longer, Y then undid nothing, and the building left standing failed the next
 * case too. The 10 s rule itself is `undoChip.test.ts`'s.
 */
const holdUndo = (): Promise<unknown> => page!.evaluate(`(() => { ${SCOPE} if (s.undo.order !== 0) s.undo.startMs = s.time.now; })()`);
/** The build bar takes presses again (it is quiet for a moment after a hand empties). */
const settled = async (): Promise<void> => {
  await until(`m.buildBar && !s.barQuiet(h)`);
  await frames(1);
};
/** With empty hands: the ring on a tile and A → the building in my hands. */
const take = async (): Promise<void> => {
  await settled();
  await tap(BTN.right);
  await until(`m.padGroup === "panel" && hud.padFocus.ringOn`);
  await tap(BTN.a);
  await until(`s.placement.active`);
};
const putAway = async (): Promise<void> => {
  if (!(await seen()).holding) return;
  await tap(BTN.b);
  await until(`!s.placement.active`);
};

describe.skipIf(!pw)("Story 17.2: building with a controller (Chromium, stubbed navigator.getGamepads)", () => {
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
    const slowMs = Number(process.env.PAD_TEST_SLOW ?? 0);
    if (slowMs > 0) await page.addInitScript({ content: `(() => { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (cb) => setTimeout(() => raf(cb), ${slowMs}); })();` });
  }, 60_000);
  afterAll(async () => {
    await page?.close();
    await browser?.close();
    await server?.close();
  });

  // The page's load and the run's start are cases of their own, not `beforeAll` work: CI allows a file 30 s outside its
  // tests, and a slow runner spends that on the first load alone (docs/ci.md).
  it("the page loads (the dev client's first build)", async (ctx) => {
    if (!page) return ctx.skip();
    await page.goto(`${server!.resolvedUrls!.local[0] as string}?solo&loadout=pistol,smg&wallet=2000&zdmg=0`, { waitUntil: "commit" });
    await page.waitForFunction(`!!document.getElementById("ui")`, undefined, { timeout: 28_000, polling: 100 });
  });

  it("the game boots (its scenes exist)", async (ctx) => {
    if (!page) return ctx.skip();
    await page.waitForFunction(`!!(window.__game && window.__game.scene)`, undefined, { timeout: 28_000, polling: 100 });
  });

  it("the Game scene is created (the art is drawn)", async (ctx) => {
    if (!page) return ctx.skip();
    await page.waitForFunction(`(() => { const g = window.__game; return !!(g && g.scene.isActive("Game") && g.scene.getScene("Game").host); })()`, undefined, { timeout: 28_000, polling: 100 });
  });

  it("the Practice run starts in its build phase", async (ctx) => {
    if (!page) return ctx.skip();
    await page.waitForFunction(READY, undefined, { timeout: 28_000, polling: 100 });
    expect((await seen()).phase).toBe("build");
  });

  it("the press that makes the controller my input places nothing and starts no wave; the build prompts show", async (ctx) => {
    if (!page) return ctx.skip();
    await holdBuild();
    await run(`window.__pad(0, ${JSON.stringify(XBOX)})`);
    await until(`s.router.pads.count === 1`);
    const before = await seen();
    expect(before.source).not.toBe("pad");
    await tap(BTN.a);
    await until(`s.router.source === "pad"`);
    await frames(6);
    const a = await seen();
    expect([a.phase, a.holding, a.count, a.group]).toEqual(["build", false, before.count, ""]);
    expect(a.prompts).toContain("◀ ▶"); // the tiles
    expect(a.prompts).toContain("▲"); // my shop
    await until(`m.padReadyOk`); // Ready's A comes only after the controller's wait (review M1; its absence is checked in the M1 case)
    await frames(2);
    expect((await seen()).prompts).toContain("A"); // Ready
  });

  it("◀ ▶ puts the ring on a tile, A takes it, X turns it, A places it", async (ctx) => {
    if (!page) return ctx.skip();
    await holdBuild();
    const start = await seen();
    await settled();
    await tap(BTN.right);
    await until(`m.padGroup === "panel" && hud.padFocus.ringOn`);
    expect((await seen()).ring).toMatch(/^(ptile|quick)/); // a panel tile, or the short list's tile (one or two buildings: no panel)
    await tap(BTN.a);
    await until(`s.placement.active`);
    const held = await seen();
    expect(held.type).not.toBe("");
    expect(held.prompts).toContain("X"); // rotate
    expect(held.prompts).toContain("B"); // put away
    await tap(BTN.x);
    await until(`s.placement.rot !== ${held.rot}`);
    const turned = await seen();
    await tap(BTN.a);
    await until(`w.buildings.list.length === ${start.count + 1}`);
    const placed = await seen();
    expect(placed.wallet).toBeLessThan(start.wallet);
    expect(placed.mine.at(-1)?.rot).toBe(turned.rot);
    expect(placed.holding).toBe(true); // still carrying the next one (Story 5.23)
  });

  it("with a building in hand ◀ ▶ changes the tile, B puts it away; Y undoes the last one", async (ctx) => {
    if (!page) return ctx.skip();
    await holdBuild();
    await holdUndo();
    const held = await seen();
    expect(held.holding).toBe(true);
    await tap(BTN.right);
    await until(`s.placement.active && s.placement.type !== ${JSON.stringify(held.type)}`);
    expect((await seen()).count).toBe(held.count); // changing the tile placed nothing
    await tap(BTN.left);
    await until(`s.placement.active && s.placement.type === ${JSON.stringify(held.type)}`);
    await holdUndo();
    await tap(BTN.b);
    await until(`!s.placement.active`);
    expect((await seen()).count).toBe(held.count);
    await settled();
    await holdUndo();
    await tap(BTN.y);
    await until(`w.buildings.list.length === ${held.count - 1}`);
    const undone = await seen();
    expect(undone.wallet).toBeGreaterThan(held.wallet); // the money is back
    expect(undone.phase).toBe("build");
  });

  it("X with empty hands picks up my nearest building; A puts it down (moved, not copied)", async (ctx) => {
    if (!page) return ctx.skip();
    await holdBuild();
    const start = await seen();
    await take();
    await tap(BTN.a);
    await until(`w.buildings.list.length === ${start.count + 1}`);
    await putAway();
    await settled();
    const one = await seen();
    const mineId = one.mine.at(-1)!.id;
    await tap(BTN.x);
    await until(`s.placement.active && s.placement.moveId === ${mineId}`);
    expect((await seen()).moving).toBe(true);
    await tap(BTN.a);
    await until(`!s.placement.active || s.placement.moveId === 0`);
    await frames(3);
    expect((await seen()).count).toBe(one.count);
  });

  it("▼ selects the nearest building: its action bar under the ring, ◀ ▶ moves the ring, B closes", async (ctx) => {
    if (!page) return ctx.skip();
    await holdBuild();
    await putAway();
    await settled();
    const one = await seen();
    const mineId = one.mine.at(-1)!.id;
    await tap(BTN.down);
    await until(`s.repairPanel.open && m.padGroup === "action" && hud.padFocus.ringOn`);
    const sel = await seen();
    expect(sel.selected).toBe(mineId);
    await tap(BTN.right);
    await until(`hud.padFocus.scope.current !== ${JSON.stringify(sel.ring)}`);
    expect((await seen()).selected).toBe(mineId); // ◀ ▶ moved the ring, pressed nothing
    await tap(BTN.b);
    await until(`!s.repairPanel.open`);
    const closed = await seen();
    expect([closed.count, closed.holding]).toEqual([one.count, false]);
  });

  it("review M2: after a Sell, ▼ on another building opens its action bar on the first action, never on Sell", async (ctx) => {
    if (!page) return ctx.skip();
    await holdBuild();
    await putAway();
    const start = await seen();
    // a second building two metres further (the survivor is moved there by the test)
    await run(`${SCOPE} p.x += 2;`);
    await frames(3);
    await take();
    await tap(BTN.a);
    await until(`w.buildings.list.length === ${start.count + 1}`);
    await putAway();
    await settled();
    await tap(BTN.down);
    await until(`s.repairPanel.open && m.padGroup === "action" && hud.padFocus.ringOn`);
    const first = await seen();
    expect(first.ring).not.toBe("sell");
    for (let i = 0; i < 5 && (await seen()).ring !== "sell"; i++) await tap(BTN.right);
    expect((await seen()).ring).toBe("sell");
    await tap(BTN.a); // sold
    await until(`w.buildings.list.length === ${start.count} && !s.repairPanel.open`);
    await settled();
    await tap(BTN.down); // the building that is left
    await until(`s.repairPanel.open && m.padGroup === "action" && hud.padFocus.ringOn`);
    const next = await seen();
    expect(next.ring).toBe(first.ring); // the bar's first action
    expect(next.count).toBe(start.count); // and nothing else was sold
    await tap(BTN.b);
    await until(`!s.repairPanel.open`);
  });

  it("review M1: A pressed again and again after the hand emptied starts no wave; the A prompt over Ready is hidden meanwhile", async (ctx) => {
    if (!page) return ctx.skip();
    await holdBuild();
    await take();
    const before = await seen();
    // one round trip: B puts the building away, then twenty A presses two frames apart (the real numbers: every gap is
    // far under `pad.build.readyQuietMs`, also at CI's frame rate)
    const got = (await page.evaluate(`(async () => {
      ${FRAMES} ${SCOPE}
      const press = async (b) => { window.__btn(0, b, true); await frames(1); window.__btn(0, b, false); await frames(1); };
      await press(${BTN.b});
      let ok = false;
      for (let i = 0; i < 20; i++) { await press(${BTN.a}); ok = ok || m.padReadyOk; }
      return { phase: w.run.phase, holding: s.placement.active, count: w.buildings.list.length, readyOk: ok };
    })()`)) as Record<string, unknown>;
    expect(got).toEqual({ phase: "build", holding: false, count: before.count, readyOk: false });
    expect((await seen()).prompts).not.toMatch(/(^|,)A(,|$)/);
  });

  it("▲ with a building in hand puts it away and opens my shop, the ring on the first card", async (ctx) => {
    if (!page) return ctx.skip();
    await holdBuild();
    await take();
    const before = await seen();
    await tap(BTN.up);
    await until(`!!document.querySelector(".shop") && !!document.querySelector(".shop [data-pad-ring]")`);
    const shop = await seen();
    expect(shop.holding).toBe(false);
    expect(shop.count).toBe(before.count);
    const first = (await page.evaluate(`(() => { const r = document.querySelector(".shop [data-pad-ring]"); const cards = [...document.querySelectorAll(".shop-card")]; return { onFirstCard: cards[0] === r || cards[0].contains(r) || r.contains(cards[0]), cards: cards.length }; })()`)) as { onFirstCard: boolean; cards: number };
    expect(first.cards).toBeGreaterThan(0);
    expect(first.onFirstCard).toBe(true);
  });

  it("in the shop A selects a card and A again buys it (the money goes down); B closes the shop and builds nothing", async (ctx) => {
    if (!page) return ctx.skip();
    await holdBuild();
    // A on a card selects it (its price turns into "Buy $…"), A again buys; a weapon then asks which slot it
    // replaces, with the ring on the first slot: A again
    const ringText = `(() => { const r = document.querySelector(".shop [data-pad-ring]"); return r ? (r.textContent || "").trim() : ""; })()`;
    const before = await seen();
    expect(before.shop).toBe(true);
    expect(before.wallet).toBeGreaterThan(0);
    await tap(BTN.a);
    await page.waitForFunction(`/Buy \\$/.test(${ringText})`, undefined, WAIT);
    expect((await seen()).wallet).toBe(before.wallet); // selecting a card buys nothing
    await tap(BTN.a);
    await frames(3);
    if ((await seen()).wallet === before.wallet) {
      await page.waitForFunction(`/^1\\./.test(${ringText})`, undefined, WAIT); // the slot step, the ring on slot 1
      await tap(BTN.a);
    }
    await until(`s.shownWallet(h) < ${before.wallet}`);
    expect((await seen()).shop).toBe(true);
    for (let i = 0; i < 3 && (await seen()).shop; i++) {
      await tap(BTN.b);
      await frames(3);
    }
    expect((await seen()).shop).toBe(false);
    await frames(6);
    const later = await seen();
    expect([later.phase, later.holding, later.count]).toEqual(["build", false, before.count]); // the A and B of the shop built nothing, started nothing
  });

  it("Start opens the in-run menu under the ring, the d-pad moves it, B resumes and builds nothing", async (ctx) => {
    if (!page) return ctx.skip();
    await holdBuild();
    const before = await seen();
    await tap(BTN.start);
    await until(`!!document.querySelector(".in-run-menu [data-pad-ring]")`);
    const ring1 = (await seen()).shopRing;
    expect(ring1).toBe("menu-resume");
    await tap(BTN.down);
    await until(`document.querySelector(".in-run-menu [data-pad-ring]").getAttribute("data-testid") !== "menu-resume"`);
    await tap(BTN.b); // B is Resume
    await until(`!document.querySelector(".in-run-menu")`);
    expect((await seen()).menu).toBe("closed");
    await frames(6);
    const quiet = await seen();
    expect([quiet.phase, quiet.holding, quiet.count]).toEqual(["build", false, before.count]);
  });

  it("Start, then A on Resume: the menu closes and that A is not Ready (nothing built, no wave)", async (ctx) => {
    if (!page) return ctx.skip();
    await holdBuild();
    const before = await seen();
    await tap(BTN.start);
    await until(`!!document.querySelector(".in-run-menu [data-pad-ring]")`);
    expect((await seen()).shopRing).toBe("menu-resume");
    await tap(BTN.a);
    await until(`!document.querySelector(".in-run-menu")`);
    await frames(6);
    const after = await seen();
    expect([after.menu, after.phase, after.holding, after.count]).toEqual(["closed", "build", false, before.count]);
  });

  it("another controller's first press only takes over: its A is not Ready (the 17.1 fight test presses ✕ on a second controller in the build phase)", async (ctx) => {
    if (!page) return ctx.skip();
    await holdBuild();
    await putAway();
    await settled();
    await until(`m.padReadyOk`); // A on the first controller would be Ready now
    await run(`window.__pad(1, "DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)")`);
    await until(`s.router.pads.count === 2`);
    const before = await seen();
    const got = (await page.evaluate(`(async () => {
      ${FRAMES} ${SCOPE}
      window.__btn(1, ${BTN.a}, true); await frames(2); window.__btn(1, ${BTN.a}, false); await frames(4);
      const mid = { phase: w.run.phase, index: s.router.padIndex, count: w.buildings.list.length };
      window.__btn(0, ${BTN.a}, true); await frames(2); window.__btn(0, ${BTN.a}, false); await frames(4); // and back on the first one
      return { mid, phase: w.run.phase, index: s.router.padIndex, count: w.buildings.list.length };
    })()`)) as { mid: Record<string, unknown>; phase: string; index: number; count: number };
    expect(got.mid).toEqual({ phase: "build", index: 1, count: before.count });
    expect([got.phase, got.index, got.count]).toEqual(["build", 0, before.count]);
  });

  it("A with empty hands is Ready: the wave starts; in the wave the build buttons do nothing and a wave's presses confirm nothing in a menu opened later", async (ctx) => {
    if (!page) return ctx.skip();
    await settled();
    await until(`m.padReadyOk`); // the controller's wait after the last build press is over (review M1)
    expect((await seen()).prompts).toMatch(/(^|,)A(,|$)/); // the A prompt over Ready is back
    await tap(BTN.a); // Ready
    await until(`w.run.phase !== "build"`);
    const wave = await seen();
    await tap(BTN.right);
    await tap(BTN.a);
    await tap(BTN.up);
    await tap(BTN.x);
    await frames(4);
    const inWave = await seen();
    expect([inWave.holding, inWave.group, inWave.shop, inWave.count]).toEqual([false, "", false, wave.count]);
    expect(inWave.prompts).toBe(""); // no build prompt in a wave
    // 17.1 review L2: a press nobody took in the wave confirms nothing when a menu opens later
    await tap(BTN.a);
    await tap(BTN.b);
    await tap(BTN.down);
    await tap(BTN.start);
    await until(`!!document.querySelector(".in-run-menu [data-pad-ring]")`);
    await frames(6);
    const menu = await seen();
    expect([menu.menu, menu.shopRing]).toEqual(["open", "menu-resume"]); // still open, the ring where it starts
    expect(errors).toEqual([]);
  });
});
