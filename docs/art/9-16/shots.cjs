/* global require, process, console, window, __dirname */
/* eslint-disable @typescript-eslint/no-require-imports -- a plain Node script (Playwright is preinstalled) */
// Story 9.16 stills and readability pictures (156–165): the game in headless Chromium, DPR 2, 844 × 390 ("phone") and
// 568 × 320 ("small"). A solo dev build; the effects are driven through the game's own code: real hits, kills and
// building damage from the shared sim (`applyZombieDamage`, `damageBuilding`, `spawnProjectile`), and the events the
// sim has no trigger for in a quiet solo run (shots, swings, repairs, upgrades, a trap snapping) fed to FxView as
// SimEvents. The loop is put to sleep and the game stepped by hand at 60 Hz, so each still lands on its time.
//
//   BASE=http://127.0.0.1:5391 NODE_PATH=$(npm root -g) node docs/art/9-16/shots.cjs [only]
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://127.0.0.1:5391";
const OUT = `${__dirname}/readability`;
const SIZES = [
  ["phone", 844, 390],
  ["small", 568, 320],
];
const SHARED = "/@fs/home/user/topdown-shooter/packages/shared/src/index.ts";

/** In the page: the scene, its World, me, FxView, the shared sim; `step(ms)` advances the frozen game at 60 Hz. */
const SETUP = `(async () => {
  const sh = await import("${SHARED}");
  const s = window.__game.scene.getScene("Game");
  const w = s.host.world;
  const me = w.players.get(s.host.localPlayerId);
  window.__t = performance.now();
  window.__game.loop.sleep();
  const step = (ms) => { const n = Math.max(1, Math.round(ms / (1000 / 60))); for (let i = 0; i < n; i++) { window.__t += 1000 / 60; window.__game.step(window.__t, 1000 / 60); } };
  const zoom = (z, x, y) => { const c = s.cameras.main; c.stopFollow(); c.setZoom(c.zoom * z); c.centerOn(x, y); };
  window.__k = { sh, s, w, me, fx: s.fxView, step, zoom };
})()`;

const SCENES = {
  // 156: four guns firing (pistol, SMG, rifle, turret): flash shapes, light pools, rounds' heads and tails, smoke
  156: async (p) => {
    await p.evaluate(() => {
      const { sh, w, me, fx, step, zoom } = window.__k;
      zoom(2.4, me.x + 1.6, me.y);
      const ids = sh.weaponIds(w.balance);
      const guns = [["pistol", -0.9], ["smg", -0.3], ["assault_rifle", 0.3], ["turret", 0.9]];
      for (let k = 0; k < 3; k++) {
        for (const [g, dy] of guns) {
          const x = me.x + 0.4, y = me.y + dy;
          if (g === "turret") fx.handle({ type: "turret.fired", buildingId: 99, x, y, dirX: 1, dirY: 0 });
          else fx.handle({ type: "weapon.fired", playerId: "x", weapon: g, x, y, dirX: 1, dirY: 0 });
          sh.spawnProjectile(w.projectiles, { x, y, dirX: 1, dirY: 0, speedMps: g === "turret" ? 40 : 60, rangeM: 9, damage: 0, pierce: 9, weaponIndex: Math.max(0, ids.indexOf(g === "turret" ? "pistol" : g)), owner: null, advanceM: 0, building: g === "turret" ? 99 : 0 });
        }
        step(k < 2 ? 100 : 17);
      }
    });
  },
  // 157: the shotgun: bloom at the gun, 8 pellets over 30° to 5 m, dust where they stop (0.2 s)
  157: async (p) => {
    await p.evaluate(() => {
      const { sh, w, me, fx, step, zoom } = window.__k;
      zoom(1.6, me.x + 2.6, me.y);
      const ix = sh.weaponIds(w.balance).indexOf("shotgun");
      fx.handle({ type: "weapon.fired", playerId: "x", weapon: "shotgun", x: me.x + 0.4, y: me.y, dirX: 1, dirY: 0 });
      for (let k = 0; k < 8; k++) {
        const a = ((k - 3.5) / 3.5) * (15 * Math.PI) / 180;
        sh.spawnProjectile(w.projectiles, { x: me.x + 0.4, y: me.y, dirX: Math.cos(a), dirY: Math.sin(a), speedMps: 60, rangeM: 5, damage: 0, pierce: 9, weaponIndex: ix, owner: null, advanceM: 0 });
      }
      step(200);
    });
  },
  // 158: four zombies hit from the survivor's side (lit flash, exit jet, drops on the line), 17 ms after
  158: async (p) => {
    await p.evaluate(() => {
      const { sh, w, me, step, zoom } = window.__k;
      zoom(2.6, me.x + 1.4, me.y);
      // review L1: no Brute here (its attack poses bake on demand, band by band, and showed cut); the Brute's lit
      // flash is the real-time picture ../brute-flash-none-fill-lit.png. The character sheets are baked before any
      // scene starts (the wait in the page loop below).
      const spots = [["walker", 2.0, -0.9], ["runner", 2.4, 0.2], ["crawler", 1.8, 1.0], ["walker", 3.2, -0.2]];
      const ids = spots.map(([t, dx, dy]) => sh.spawnZombie(w, t, me.x + dx, me.y + dy));
      step(17);
      ids.forEach((id) => { const dx = w.zombies.x[id] - me.x, dy = w.zombies.y[id] - me.y, l = Math.hypot(dx, dy); sh.applyZombieDamage(w, id, 1, dx / l, dy / l, 0, me.id, "pistol"); });
      step(34);
    });
  },

  // 159 / 160: three kills (Walker, Runner, Brute) thrown downrange: 0.4 s, then the same 5 s later (gloss dried)
  159: async (p) => {
    await p.evaluate(() => {
      const { sh, w, me, step, zoom } = window.__k;
      zoom(2.2, me.x + 1.6, me.y);
      const spots = [["walker", 2.0, -1.1], ["runner", 2.6, 0.3], ["brute", 1.8, 1.4]];
      const ids = spots.map(([t, dx, dy]) => sh.spawnZombie(w, t, me.x + dx, me.y + dy));
      step(17);
      ids.forEach((id) => { const dx = w.zombies.x[id] - me.x, dy = w.zombies.y[id] - me.y, l = Math.hypot(dx, dy); sh.applyZombieDamage(w, id, 9999, dx / l, dy / l, 0, me.id, "pistol"); });
      step(400);
    });
  },
  160: async (p) => {
    await SCENES[159](p);
    await p.evaluate(() => window.__k.step(5000));
  },
  // 161: a Crawler dragging itself toward the survivor: torso smear, hand prints left / right, gloss on the fresh end
  161: async (p) => {
    await p.evaluate(() => {
      const { sh, w, me, step, zoom } = window.__k;
      zoom(2.6, me.x - 1.6, me.y);
      sh.spawnZombie(w, "crawler", me.x - 4.2, me.y + 0.3);
      step(4500);
    });
  },
  // 162: a machete and a fire axe swung up (half swept, 45 ms)
  162: async (p) => {
    await p.evaluate(() => {
      const { me, fx, step, zoom } = window.__k;
      zoom(2.0, me.x, me.y - 0.6);
      fx.handle({ type: "melee.swung", playerId: "x", weapon: "machete", x: me.x - 2.2, y: me.y + 0.8, dirX: 0, dirY: -1, arcDeg: 110, rangeM: 1.8 });
      fx.handle({ type: "melee.swung", playerId: "x", weapon: "fire_axe", x: me.x + 2.2, y: me.y + 0.8, dirX: 0, dirY: -1, arcDeg: 140, rangeM: 2.2 });
      step(50);
    });
  },
  // 163: the Chainsaw cutting a Walker for 0.9 s (sparks, blade light, drops that stay, the smear under the cut)
  163: async (p) => {
    await p.evaluate(() => {
      const { sh, w, me, fx, step, zoom } = window.__k;
      zoom(2.6, me.x + 1.2, me.y);
      sh.spawnZombie(w, "walker", me.x + 1.4, me.y);
      for (let k = 0; k < 10; k++) {
        fx.handle({ type: "melee.swung", playerId: "x", weapon: "chainsaw", x: me.x + 0.3, y: me.y, dirX: 1, dirY: 0, arcDeg: 60, rangeM: 1.5, hits: 1 });
        step(k < 9 ? 100 : 34);
      }
    });
  },
  // 164: repaired (green outline spreading), upgraded (steel blue clamping + glint), a bear trap snapping (150 ms)
  164: async (p) => {
    await p.evaluate(async () => {
      const { sh, w, me, fx, step, zoom } = window.__k;
      const st = await import("/@fs/home/user/topdown-shooter/apps/client/src/debug/stressScenario.ts");
      st.placeStressFort(w, me.id, me.x, me.y);
      step(34);
      zoom(1.8, me.x, me.y - 0.8);
      const L = w.buildings.list;
      const cx = (b) => (b.minX + b.maxX) / 2, cy = (b) => (b.minY + b.maxY) / 2;
      const wood = L.find((b) => b.type === "wood_barricade");
      const rf = L.find((b) => b.type === "reinforced_barricade");
      fx.handle({ type: "building.repaired", buildingId: wood.id, playerId: "x", cost: 1, x: cx(wood), y: cy(wood) });
      fx.handle({ type: "building.upgraded", buildingId: rf.id, playerId: "x", cost: 1, toType: "metal_barricade", x: cx(rf), y: cy(rf) });
      fx.handle({ type: "bear_trap.snapped", buildingId: -1, x: me.x + 0.9, y: me.y - 0.6 });
      void sh;
      step(150);
    });
  },
  // 165: a wood and a metal barricade destroyed (0.8 s: the halves at the ends, splinters landed, metal pieces)
  165: async (p) => {
    await p.evaluate(async () => {
      const { sh, w, me, step, zoom } = window.__k;
      const st = await import("/@fs/home/user/topdown-shooter/apps/client/src/debug/stressScenario.ts");
      st.placeStressFort(w, me.id, me.x, me.y);
      step(34);
      zoom(1.8, me.x, me.y - 0.4);
      const L = w.buildings.list;
      const wood = L.filter((b) => b.type === "wood_barricade")[1];
      const metal = L.filter((b) => b.type === "metal_barricade")[0];
      for (const b of [wood, metal]) sh.damageBuilding(w, b, 99999);
      step(800);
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
      await p.goto(`${BASE}/?solo`);
      await p.waitForFunction(() => { const s = window.__game?.scene?.getScene("Game"); return s && s.fxView && s.host && s.cityView && s.cityView.bakeCount > 0; }, null, { timeout: 90000 });
      // review L1: every character sheet baked first (9.13 bakes them band by band; a half-baked one shows cut)
      await p.waitForFunction(async () => { const ca = await import("/src/render/city/charactersAtlas.ts"); const pr = ca.charBakeProgress(); return pr.total > 0 && pr.landed >= pr.total; }, null, { timeout: 180000, polling: 500 });
      await p.waitForTimeout(1000);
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
