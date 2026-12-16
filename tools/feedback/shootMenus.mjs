// Story 10.13 B9 = c (designer 2026-12-16): the feedback page's menu screenshots, taken from the game itself.
//   npm run feedback:menus            (all screens)    npm run feedback:menus -- start lobby   (only these)
// The client's own Vite dev server on a free port (never 5173), no game server (every /api call answered here), each
// screen set through the game's own stores as the DOM layout checks do (tools/checks/*DomLayout.test.ts); the in-run
// screens over a real Practice solo run. Chromium, 800 × 360 landscape (the game is landscape-only; 800 × 360 is a
// common Android size the layout checks use) at device scale 2; the rotate overlay at 360 × 800 (portrait). Each shot is
// re-encoded as WebP in the page (quality 0.72) and written to apps/client/src/feedback/menus/<id>.webp. The list of
// screens is `MENU_SCREENS` (apps/client/src/feedback/menus.ts); a listed screen without a recipe here fails the run.
import { createServer } from "vite";
import { createRequire } from "node:module";
import { writeFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const ROOT = resolve(import.meta.dirname, "../..");
const CLIENT = join(ROOT, "apps/client");
const OUT = join(CLIENT, "src/feedback/menus");
const QUALITY = 0.72;
const only = process.argv.slice(2);

// Browser code as strings (each runs inside an async function with `w(ms)`, `ui`, `ls`, `ps`, `vm`, `as`, `rs`, `sh` loaded).
const LOBBY = `ls.lobbyStore["set"]({ code: "KX4P", phase: "lobby", hostSlot: 0, players: [
  { playerId: "p0", slot: 0, name: "Mo", ready: true, look: "" }, { playerId: "p1", slot: 1, name: "Lea", ready: true, look: "" },
  { playerId: "p2", slot: 2, name: "Sam", ready: false, look: "" }], localPlayerId: "p0", district: "downtown", districtsOpen: 3, districtReset: "", districtResetSeq: 0, left: [], resumeWave: 0 });
  ui.uiStore.set({ kind: "lobby", code: "KX4P" });`;
const PROGRESS = `ui.uiStore.set({ kind: "progress", back: { kind: "start" } });
  for (let i = 0; i < 100 && !document.querySelector(".ph-list"); i++) await w(50);
  ps.progressStore.accept({ supplies: 340, lifetimeSupplies: 1340, unlocks: ["spike_trap"], training: { max_hp: 2, damage: 1 } });`;
const PLAYING = (menu) => `vm.voteStore.set(vm.CLOSED_VOTE); ui.uiStore.set({ kind: "playing", menu: "${menu}", online: false });`;
const RECIPES = {
  start: `ui.uiStore.set({ kind: "start" });`,
  lobby: LOBBY,
  progress_unlocks: PROGRESS,
  progress_training: `${PROGRESS} await w(150); document.querySelector('[data-tab="training"]').click();`,
  survivor_editor: `ui.uiStore.set({ kind: "survivor", back: { kind: "progress", back: { kind: "start" } } });
    for (let i = 0; i < 100 && !document.querySelector(".se-tiles"); i++) await w(50);`,
  account_save: `ui.uiStore.set(ui.openAccount("save", { kind: "start" }));`,
  account_login: `ui.uiStore.set(ui.openAccount("login", { kind: "start" }));`,
  account_forgot: `ui.uiStore.set(ui.openAccount("forgot", { kind: "start" }));`,
  account_code: `ui.uiStore.set(ui.openAccount("code", { kind: "start" }, "K7QX-29FM-H3TD-8PWA"));`,
  account_logout: `as.accountStore.accept("Mo"); ui.uiStore.set(ui.openAccount("logout", { kind: "start" }));`,
  settings: `as.accountStore.accept(null); ui.uiStore.set({ kind: "settings", view: "main" });`,
  settings_delete: `ui.uiStore.set({ kind: "settings", view: "delete" });`,
  report: `ui.uiStore.set({ kind: "settings", view: "report" });`,
  // ---- over a Practice solo run (started once, below)
  run_menu: PLAYING("open"),
  run_menu_leave: PLAYING("confirmLeave"),
  run_menu_settings: PLAYING("settings"),
  shop: `${PLAYING("closed")}
    const S = await import("/@id/@topdown/shared");
    const cs = await import("/src/ui/cardStats.ts");
    const b = S.loadBalance();
    const catalog = S.cardCatalog(b);
    const cardPrices = {}; for (const x of catalog) cardPrices[x.id] = S.cardPrice(b, x.id, 5) ?? x.basePrice;
    let s = sh.shopStep(sh.shopStore.get(), { type: "close" }).state;
    const step = (i) => { s = sh.shopStep(s, i).state; };
    step({ type: "open", catalog, cardPrices, cardStats: cs.cardStatLines(b), upgradePrices: { smg: 120, shotgun: 150, pistol: 100 }, maxLevel: 4, gear: S.allGear(b), consumables: S.shopConsumables(b) });
    step({ type: "sync", wallet: 400, slots: ["pistol", "shotgun"], levels: [2, 1], gearMask: 0, slotItem: null, slotCount: 0 });
    step({ type: "offer", build: 3, offer: { build: 3, rev: 0, cards: catalog.slice(0, 6).map((c) => c.id), sold: 0, rerollPrice: 20, canReroll: true } });
    sh.shopStore.set(s);
    for (let t = 0; t < 40 && document.querySelectorAll("img.shop-card__icon[src^='data:image/png']").length < 3; t++) await w(100);`,
  evac_vote: `sh.shopStore.set(sh.shopStep(sh.shopStore.get(), { type: "close" }).state);
    ui.uiStore.set({ kind: "playing", menu: "closed", online: true });
    vm.voteStore.set({ open: true, ringFrac: 0.6, secondsLeft: 9, mine: 1, pending: false, result: "", canVote: true,
      chips: [{ slot: 0, vote: 1, mine: true, dimmed: false }, { slot: 1, vote: 2, mine: false, dimmed: false }, { slot: 2, vote: 0, mine: false, dimmed: false }, { slot: 3, vote: 0, mine: false, dimmed: true }] });`,
  results_extracted: `vm.voteStore.set(vm.CLOSED_VOTE);
    const runId = "0f1e2d3c-4b5a-4968-8776-655443322110";
    const rows = ["Mo", "Lea", "Sam"].map((n, i) => ({ slot: i, name: n, kills: 120 - i * 30, earned: 900 - i * 200, training: { maxHp: 1, damage: 0, startMoney: 0, reload: 0 } }));
    ui.uiStore.set({ kind: "results", wave: 10, rows, online: true, ending: "extracted", endless: false, seed: 4242, dawnEndsAtMs: 0, mySlot: 0 });
    rs.rewardsStore.setRun({ runId });
    rs.rewardsStore.receive({ runId, seed: 4242, status: "saved", lines: { waves: 100, boss: 50, extract: 100, endless: 0, endlessBoss: 0 }, waveCount: 10, endlessWaveCount: 0, rookie: false, total: 250, newTotal: 590, ending: "extracted", leftWave: 0 });`,
  results_wiped: `ui.uiStore.set({ kind: "results", wave: 4, rows: [{ slot: 0, name: "Mo", kills: 57, earned: 340 }], online: false, ending: "wiped", endless: false, seed: 777, dawnEndsAtMs: 0, mySlot: 0 });`,
  rotate: `ui.uiStore.set({ kind: "start" });`,
};
const RUN = new Set(["run_menu", "run_menu_leave", "run_menu_settings", "shop", "evac_vote", "results_extracted", "results_wiped"]);

const server = await createServer({ root: CLIENT, configFile: join(CLIENT, "vite.config.ts"), logLevel: "silent", server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false } });
await server.listen();
const url = server.resolvedUrls.local[0];
const { MENU_SCREENS } = await server.ssrLoadModule("/src/feedback/menus.ts");
const missing = MENU_SCREENS.filter((s) => !(s.id in RECIPES)).map((s) => s.id);
if (missing.length) throw new Error(`no recipe for: ${missing.join(", ")} (add one in tools/feedback/shootMenus.mjs)`);
const wanted = MENU_SCREENS.filter((s) => only.length === 0 || only.includes(s.id));

const browser = await chromium.launch();
let total = 0;
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 360 }, deviceScaleFactor: 2 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/api/**", (r) => {
    const u = r.request().url();
    if (u.endsWith("/saved-runs")) return r.fulfill({ status: 200, contentType: "application/json", body: "[]" });
    return r.fulfill({ status: 503, contentType: "application/json", body: "{}" }); // unsaved play, as with the server down
  });
  await page.goto(url);
  await page.waitForSelector("#start-name", { timeout: 60_000 });
  await page.waitForTimeout(2000);
  await page.addStyleTag({ content: ".dev-cheats,.dev-gear,.tune,.net-meter{display:none!important}" });
  await page.fill("#start-name", "Mo");
  const encoder = await browser.newPage();
  const shoot = async (id) => {
    const png = await page.screenshot({ type: "png" });
    // browser code as a string (it runs in the page, not in Node)
    const webp = await encoder.evaluate(`(async () => {
      const img = new Image();
      img.src = "data:image/png;base64,${png.toString("base64")}";
      await img.decode();
      const c = document.createElement("canvas");
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      c.getContext("2d").drawImage(img, 0, 0);
      return c.toDataURL("image/webp", ${QUALITY}).split(",")[1];
    })()`);
    const file = join(OUT, `${id}.webp`);
    writeFileSync(file, Buffer.from(webp, "base64"));
    const kb = statSync(file).size / 1024;
    total += kb;
    console.log(`${id}.webp ${kb.toFixed(0)} KB`);
  };
  const set = (js) =>
    page.evaluate(`(async () => {
      const w = (ms) => new Promise((r) => setTimeout(r, ms));
      const [ui, ls, ps, vm, as, rs, sh] = await Promise.all(["/src/ui/uiState.ts", "/src/net/lobbyStore.ts", "/src/net/progressStore.ts", "/src/ui/voteModel.ts", "/src/net/accountStore.ts", "/src/net/rewardsStore.ts", "/src/ui/shopStore.ts"].map((m) => import(m)));
      ${js}
      await w(700);
    })()`);
  let running = false;
  for (const s of wanted) {
    if (RUN.has(s.id) && !running) {
      await set(`ui.uiStore.request("startSolo");`);
      await page.waitForTimeout(6000); // the run starts: the city, the HUD
      running = true;
    }
    if (s.id === "rotate") await page.setViewportSize({ width: 360, height: 800 });
    await set(RECIPES[s.id]);
    await page.waitForTimeout(400);
    await shoot(s.id);
    if (s.id === "rotate") await page.setViewportSize({ width: 800, height: 360 });
  }
  if (errors.length) console.warn("page errors:", errors);
} finally {
  await browser.close();
  await server.close();
}
console.log(`total ${(total / 1024).toFixed(2)} MB for ${wanted.length} screens`);
