/* global require, process, console, window, __dirname */
/* eslint-disable @typescript-eslint/no-require-imports -- a plain Node script (Playwright is preinstalled) */
// Story 9.4 stills and readability pictures (320–325): the game in headless Chromium, DPR 2, 844 × 390 ("phone") and
// 568 × 320 ("small"). A solo dev build; real kills from the shared sim (`applyZombieDamage`), real bites as the
// `player.damaged` event the sim sends (fed to FxView), the loop put to sleep and stepped by hand at 60 Hz so each still
// lands on its time. Every character sheet (the new attack / death pictures included) is baked first.
//
//   BASE=http://127.0.0.1:5394 NODE_PATH=$(npm root -g) node docs/art/9-4/shots.cjs [only]
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://127.0.0.1:5394";
const OUT = process.env.OUT || `${__dirname}/readability`;
const SIZES = (process.env.SIZES || "phone,small").split(",").map((s) => (s === "phone" ? ["phone", 844, 390] : ["small", 568, 320]));
const SHARED = "/@fs/home/user/topdown-shooter/packages/shared/src/index.ts";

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

const FIVE = [["walker", 1.8, -1.3], ["runner", 2.8, -0.5], ["crawler", 1.8, 0.4], ["spitter", 3.0, 1.0], ["brute", 2.0, 1.9]];
const killFive = (ms) => async (p) => {
  await p.evaluate((a) => {
    const { sh, w, me, step, zoom, kill } = window.__k;
    zoom(2.0, me.x + 2.2, me.y + 0.3);
    const ids = a.five.map(([t, dx, dy]) => sh.spawnZombie(w, t, me.x + dx, me.y + dy));
    step(34);
    kill(ids);
    step(a.ms);
  }, { five: FIVE, ms });
};

const SCENES = {
  // 320: five types shot dead, 0.3 s later: each falls its own way (Walker folds, Runner pitches, Crawler goes flat,
  // Spitter's glow is out and it curls, Brute on its knees)
  320: killFive(300),
  // 321: the same 0.7 s after: down, darkened, on their pools; a living Walker and Crawler walk in among them
  321: async (p) => {
    await p.evaluate(() => {
      const { sh, w, me } = window.__k;
      sh.spawnZombie(w, "crawler", me.x + 4.6, me.y + 0.2);
      sh.spawnZombie(w, "walker", me.x + 4.4, me.y - 1.4);
    });
    await killFive(700)(p);
  },
  // 322: 1.5 s after: the bodies are gone (ZC-A), the pools stay
  322: killFive(1500),
  // 323: strikes on the bite: a Walker, a Runner and a Crawler biting the survivor (held), a Brute's blow, and a
  // Spitter's release after its own AI's windup and spit (review H1: the real `spitter.spat`, in the game's order)
  323: async (p) => {
    const r = await p.evaluate(() => {
      const { sh, w, me, fx, zv, step, zoom } = window.__k;
      zoom(2.3, me.x + 0.7, me.y + 0.3);
      const sp = sh.spawnZombie(w, "spitter", me.x + 3.4, me.y - 0.6);
      const spats = { n: 0 };
      const orig = fx.handle.bind(fx);
      fx.handle = (e) => { if (e.type === "spitter.spat") spats.n++; orig(e); };
      let t = 0;
      while (t < 6000 && zv.strikes === 0) { step(17); t += 17; }
      const spitterStruck = zv.strikes;
      const spots = [["walker", 0.75, -0.75], ["runner", 0.95, 0.35], ["crawler", -0.2, 0.95], ["brute", 1.9, 1.3]];
      const ids = spots.map(([ty, dx, dy]) => sh.spawnZombie(w, ty, me.x + dx, me.y + dy));
      step(17);
      ids.forEach((id, k) => { if (k < 3) fx.handle({ type: "player.damaged", playerId: me.id, amount: 1, sourceZombieId: id, tag: "zombie", sourcePlayerId: null }); else zv.strike(id); });
      step(100);
      return { spats: spats.n, spitterStruck, strikes: zv.strikes, spitter: sp };
    });
    console.log("323", JSON.stringify(r));
  },
  // 324: a Bloater killed by a shot: its empty skin lying in the bile once the gas has cleared (4.5 s)
  324: async (p) => {
    await p.evaluate(() => {
      const { sh, w, me, step, zoom, kill } = window.__k;
      zoom(2.2, me.x + 2.6, me.y);
      const id = sh.spawnZombie(w, "bloater", me.x + 3.2, me.y);
      step(34);
      kill([id]);
      step(4500);
    });
  },
  // 325: a Spitter dying (its glow out by 0.15 s, folding at 0.2 s) beside a living Spitter winding up (its mouth blazing)
  325: async (p) => {
    await p.evaluate(() => {
      const { sh, w, me, step, zoom, kill } = window.__k;
      zoom(2.8, me.x + 2.2, me.y);
      const a = sh.spawnZombie(w, "spitter", me.x + 1.9, me.y - 0.8);
      const b = sh.spawnZombie(w, "spitter", me.x + 2.5, me.y + 0.8);
      step(34);
      w.zombies.state[b] = sh.ZOMBIE_STATE.WINDUP;
      step(34);
      kill([a]);
      step(200);
    });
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
