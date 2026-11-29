// Takes the "Now" screenshots of page 5 (menus) from the game itself: the client's own Vite dev server on a free port
// (never 5173), no game server (every /api call answered here), screens set through the game's own stores, the way the
// DOM layout checks do it (tools/checks/*DomLayout.test.ts). Writes src/bg/now-menu-<screen>-<w>.jpg and a JSON of the
// measured boxes (src/bg/menus-geo.json) the takes are drawn on.
//   node docs/art/9-7-hud/src/shoot-menus.mjs
import { createServer } from "vite";
import { createRequire } from "node:module";
import { writeFileSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const ROOT = resolve(import.meta.dirname, "../../../..");
const CLIENT = join(ROOT, "apps/client");
const OUT = join(ROOT, "docs/art/9-7-hud/src/bg/");
const WAVE = (w) => "data:image/jpeg;base64," + readFileSync(join(OUT, `wave-${w}.jpg`)).toString("base64");

const server = await createServer({ root: CLIENT, configFile: join(CLIENT, "vite.config.ts"), logLevel: "silent", server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false } });
await server.listen();
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch();
const SAVED = [{ id: "r1", district: "downtown", wave: 6, players: 2, savedAt: Date.now() - 3 * 3600_000, names: ["Mo", "Lea"] }];
const geo = {};

const SCREENS = {
  start: `ui.uiStore.set({ kind: "start" });`,
  "start-saved": `ui.uiStore.set({ kind: "settings", view: "main" }); await w(50); window.__saved = true; ui.uiStore.set({ kind: "start" });`,
  lobby: `ls.lobbyStore["set"]({ code: "KX4P", phase: "lobby", hostSlot: 0, players: [
      { playerId: "p0", slot: 0, name: "Mo", ready: true, look: "" }, { playerId: "p1", slot: 1, name: "Lea", ready: true, look: "" },
      { playerId: "p2", slot: 2, name: "Sam", ready: false, look: "" }], localPlayerId: "p0", district: "downtown", districtsOpen: 3, districtReset: "", districtResetSeq: 0, left: [], resumeWave: 0 });
    ui.uiStore.set({ kind: "lobby", code: "KX4P" });`,
  "lobby-guest": `ls.lobbyStore["set"]({ code: "KX4P", phase: "lobby", hostSlot: 0, players: [
      { playerId: "p0", slot: 0, name: "Mo", ready: true, look: "" }, { playerId: "p1", slot: 1, name: "Lea", ready: false, look: "" }],
      localPlayerId: "p1", district: "downtown", districtsOpen: 3, districtReset: "", districtResetSeq: 0, left: [], resumeWave: 0 });
    ui.uiStore.set({ kind: "lobby", code: "KX4P" });`,
  vote: `ui.uiStore.set({ kind: "playing", menu: "closed", online: true });
    vm.voteStore.set({ open: true, ringFrac: 0.6, secondsLeft: 9, mine: 1, pending: false, result: "", canVote: true,
      chips: [{ slot: 0, vote: 1, mine: true, dimmed: false }, { slot: 1, vote: 2, mine: false, dimmed: false }, { slot: 2, vote: 0, mine: false, dimmed: false }, { slot: 3, vote: 0, mine: false, dimmed: true }] });`,
  "vote-result": `ui.uiStore.set({ kind: "playing", menu: "closed", online: true });
    vm.voteStore.set({ open: true, ringFrac: 0, secondsLeft: 0, mine: 1, pending: false, result: "EXTRACT · 3 – 1", canVote: true,
      chips: [{ slot: 0, vote: 1, mine: true, dimmed: false }, { slot: 1, vote: 2, mine: false, dimmed: false }, { slot: 2, vote: 1, mine: false, dimmed: false }, { slot: 3, vote: 1, mine: false, dimmed: false }] });`,
  unlocks: `ui.uiStore.set({ kind: "progress", back: { kind: "start" } });
    for (let i = 0; i < 100 && !document.querySelector(".ph-list"); i++) await w(50);
    ps.progressStore.accept({ supplies: 340, lifetimeSupplies: 1340, unlocks: ["spike_trap"], training: {} });`,
  training: `ui.uiStore.set({ kind: "progress", back: { kind: "start" } });
    for (let i = 0; i < 100 && !document.querySelector(".ph-list"); i++) await w(50);
    ps.progressStore.accept({ supplies: 340, lifetimeSupplies: 1340, unlocks: ["spike_trap"], training: { max_hp: 2, damage: 1 } });
    await w(100); document.querySelector('[data-tab="training"]').click();`,
  editor: `ui.uiStore.set({ kind: "survivor", back: { kind: "progress", back: { kind: "start" } } });
    for (let i = 0; i < 100 && !document.querySelector(".se-tiles"); i++) await w(50);
    document.querySelector('[data-tab="top"]')?.click();`,
  "editor-locked": `ui.uiStore.set({ kind: "survivor", back: { kind: "progress", back: { kind: "start" } } });
    for (let i = 0; i < 100 && !document.querySelector(".se-tiles"); i++) await w(50);
    document.querySelector('[data-tab="head"]')?.click(); await w(150);
    const t = document.querySelector(".se-tile--milestone") || document.querySelector(".se-tile--loot"); t?.click();`,
};

for (const [w, h] of [[800, 360], [568, 320]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  page.on("pageerror", (e) => console.log("pageerror", e.message));
  await page.route("**/api/**", (r) => {
    const u = r.request().url();
    if (u.endsWith("/saved-runs")) return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify([]) });
    return r.fulfill({ status: 404, body: "" });
  });
  await page.goto(url);
  await page.waitForSelector("#start-name", { timeout: 60_000 });
  await page.waitForTimeout(2500);
  await page.addStyleTag({ content: `.dev-cheats,.dev-gear{display:none!important}` });
  await page.fill("#start-name", "Mo");
  for (const [name, js] of Object.entries(SCREENS)) {
    if (name === "start-saved") {
      await page.unroute("**/api/**");
      await page.route("**/api/**", (r) => r.request().url().endsWith("/saved-runs") ? r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(SAVED) }) : r.fulfill({ status: 404, body: "" }));
    }
    const isVote = name.startsWith("vote");
    await page.evaluate(`(async () => {
      const w = (ms) => new Promise((r) => setTimeout(r, ms));
      const ui = await import("/src/ui/uiState.ts");
      const ls = await import("/src/net/lobbyStore.ts");
      const ps = await import("/src/net/progressStore.ts");
      const vm = await import("/src/ui/voteModel.ts");
      vm.voteStore.set(vm.CLOSED_VOTE);
      document.getElementById("__wave")?.remove(); document.getElementById("game").style.visibility = "";
      ${isVote ? `const bg = document.createElement("img"); bg.id = "__wave"; bg.src = ${JSON.stringify(WAVE(w))}; bg.style.cssText = "position:fixed;inset:0;width:100vw;height:100vh;z-index:0;pointer-events:none"; document.body.prepend(bg); document.getElementById("game").style.visibility = "hidden";` : ""}
      ${js}
      await w(700);
    })()`);
    await page.waitForTimeout(400);
    const file = `now-menu-${name}-${w}.jpg`;
    await page.screenshot({ path: OUT + file, type: "jpeg", quality: 88 });
    // measured boxes (CSS px) of the screen's main parts, and the text under 14 px
    geo[`${name}-${w}`] = await page.evaluate(`(() => {
      const out = { boxes: [], small: [], buttons: [] };
      const vis = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none"; };
      for (const e of document.querySelectorAll("#ui *")) {
        if (!vis(e)) continue;
        const r = e.getBoundingClientRect();
        const own = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(" ").trim();
        const cls = typeof e.className === "string" ? e.className : "";
        if (cls) out.boxes.push({ c: cls, t: own.slice(0, 40), x: Math.round(r.left * 10) / 10, y: Math.round(r.top * 10) / 10, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, fs: parseFloat(getComputedStyle(e).fontSize) });
        if (own && parseFloat(getComputedStyle(e).fontSize) < 14) out.small.push(own.slice(0, 40) + " @" + getComputedStyle(e).fontSize);
        if (e.tagName === "BUTTON" && (r.width < 44 || r.height < 44)) out.buttons.push((e.textContent || e.getAttribute("aria-label") || cls).trim().slice(0, 30) + " " + Math.round(r.width) + "×" + Math.round(r.height));
        if (own && (e.scrollWidth > e.clientWidth + 1) && getComputedStyle(e).textOverflow !== "ellipsis" && getComputedStyle(e).overflow !== "visible") out.small.push("CLIPPED " + own.slice(0, 40));
        if (r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5 || r.left < -0.5 || r.top < -0.5) out.small.push("OFFSCREEN " + cls + " " + own.slice(0, 30));
      }
      return out;
    })()`);
    console.log(file, "small:", geo[`${name}-${w}`].small.length, "btn<44:", geo[`${name}-${w}`].buttons.join(" | "));
  }
  await page.close();
}
writeFileSync(OUT + "menus-geo.json", JSON.stringify(geo));
await browser.close();
await server.close();
