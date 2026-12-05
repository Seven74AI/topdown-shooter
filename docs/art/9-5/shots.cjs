/* global require, process, console, window, __dirname */
/* eslint-disable @typescript-eslint/no-require-imports -- a plain Node script (Playwright is preinstalled) */
// Story 9.5 stills and readability pictures (326–329): the game in headless Chromium, DPR 2, 844 × 390 ("phone") and
// 568 × 320 ("small"). A solo dev build; real kills from the shared sim (`applyZombieDamage`, with the weapon), the loop put to sleep and stepped by hand at 60 Hz so each still
// lands on its time. Every character sheet (the new attack / death pictures included) is baked first.
//
//   BASE=http://127.0.0.1:5395 NODE_PATH=$(npm root -g) node docs/art/9-5/shots.cjs [only]
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://127.0.0.1:5395";
const OUT = process.env.OUT || `${__dirname}/readability`;
const SIZES = (process.env.SIZES || "phone,small").split(",").map((s) => (s === "phone" ? ["phone", 844, 390] : ["small", 568, 320]));
const SHARED = `/@fs${require("path").resolve(__dirname, "../../../packages/shared/src/index.ts")}`;

const SETUP = `(async () => {
  const sh = await import("${SHARED}");
  const s = window.__game.scene.getScene("Game");
  const w = s.host.world;
  const me = w.players.get(s.host.localPlayerId);
  window.__t = performance.now();
  window.__game.loop.sleep();
  const step = (ms) => { const n = Math.max(1, Math.round(ms / (1000 / 60))); for (let i = 0; i < n; i++) { window.__t += 1000 / 60; window.__game.step(window.__t, 1000 / 60); } };
  const zoom = (z, x, y) => { const c = s.cameras.main; c.stopFollow(); c.setZoom(c.zoom * z); c.centerOn(x, y); };
  /** Kills each zombie with a shot from me (its blood thrown downrange). */
  const kill = (ids, weapon = "pistol") => ids.forEach((id) => { const dx = w.zombies.x[id] - me.x, dy = w.zombies.y[id] - me.y, l = Math.hypot(dx, dy); sh.applyZombieDamage(w, id, 9999, dx / l, dy / l, 0, me.id, weapon); });
  /** Holds every zombie still (the AI is not stepped for them): a still shows each pose where it was put. */
  const hold = () => { s.host.world.systems && (s.host.world.systems.zombies = () => {}); };
  window.__k = { sh, s, w, me, fx: s.fxView, zv: s.zombieView, step, zoom, kill, hold };
})()`;

/** Kills each zombie [type, dx, dy, weapon] from me, then steps `ms`. */
const killWith = (list, ms, zoomK = 2.0, cx = 2.2, cy = 0.3) => async (p) => {
  await p.evaluate((a) => {
    const { sh, w, me, step, zoom } = window.__k;
    zoom(a.zoomK, me.x + a.cx, me.y + a.cy);
    const ids = a.list.map(([t, dx, dy]) => sh.spawnZombie(w, t, me.x + dx, me.y + dy));
    step(300); // they walk toward me a little (each faces the survivor, as in play)
    ids.forEach((id, k) => { const dx = w.zombies.x[id] - me.x, dy = w.zombies.y[id] - me.y, l = Math.hypot(dx, dy); sh.applyZombieDamage(w, id, 9999, dx / l, dy / l, 0, me.id, a.list[k][3]); });
    step(a.ms);
  }, { list, ms, zoomK, cx, cy });
};
const HEAVY = [["walker", 1.6, -1.3, "fire_axe"], ["runner", 2.6, -0.4, "shotgun"], ["walker", 1.8, 0.7, "chainsaw"], ["spitter", 3.1, 1.3, "shotgun"], ["brute", 1.6, 2.0, "fire_axe"]];

const SCENES = {
  // 326: heavy kills 0.25 s in: an axed Walker's arm and a shotgunned Runner's head in the air (shadows below them),
  // a Walker cut in half by the Chainsaw, a Spitter's head blown off, a Brute losing an arm
  326: killWith(HEAVY, 250),
  // 327: the same 1.0 s in: every piece down on the street (a smear under each), the cut bodies lying, fading
  327: killWith(HEAVY, 1000),
  // 328: a launcher round's kills (a Walker, a Runner, a Crawler burst apart; a Brute losing both arms) 0.6 s in
  328: killWith([["walker", 2.4, -0.6, "grenade_launcher"], ["runner", 3.0, 0.2, "grenade_launcher"], ["crawler", 2.2, 0.8, "grenade_launcher"], ["brute", 3.4, 1.5, "grenade_launcher"]], 600, 2.0, 2.6, 0.4),
  // 329: "Blood only" (Settings › Gore): the same heavy kills 1.0 s in: plain deaths, blood, no pieces; and a Walker
  // burnt by the Flamethrower (no blood, charred, soot and smoke) at the far right
  329: async (p) => {
    await p.evaluate(async () => { const st = await import("/src/settings/settings.ts"); st.saveSettings({ gore: "bloodOnly" }); });
    await killWith([...HEAVY, ["walker", 3.8, -0.6, "flamethrower"]], 1000)(p);
  },
};

(async () => {
  const only = process.argv[2];
  const b = await chromium.launch();
  for (const [num, run] of Object.entries(SCENES)) {
    if (only && !only.split(",").includes(num)) continue;
    for (const [sz, w, h] of SIZES) {
      const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
      p.on("pageerror", (e) => console.log("ERR", num, e.message));
      p.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") console.log("CONSOLE", num, m.text().slice(0, 200)); });
      await p.goto(`${BASE}/?solo`);
      await p.waitForFunction(() => { const s = window.__game?.scene?.getScene("Game"); return s && s.fxView && s.host && s.cityView && s.cityView.bakeCount > 0; }, null, { timeout: 90000 });
      // every relit picture landed (a sync predicate: an async one returns a Promise, which counts as true at once)
      await p.evaluate(async () => { window.__ca = await import("/src/render/city/charactersAtlas.ts"); });
      await p.waitForFunction(() => { const pr = window.__ca.charBakeProgress(); return pr.total > 0 && pr.landed >= pr.total && window.__ca.charReady("zx_bloater_e_skin"); }, null, { timeout: 300000, polling: 500 });
      await p.waitForTimeout(1500);
      await p.evaluate(SETUP);
      await run(p);
      const file = `${OUT}/${num}-${sz}.png`;
      await p.screenshot({ path: file });
      console.log(file);
      await p.close();
    }
  }
  await b.close();
})();
