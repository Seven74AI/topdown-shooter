// Story 9.20 stills (DPR 2): event smoke / dust / flare and the stampede arrow, the Ruins' falls, CO3 ash, place dust,
// RN-G rain under the hazards. Run against a dev server on your own port:
//   BASE=http://127.0.0.1:5420 NODE_PATH=$(pwd)/node_modules node docs/art/9-20/shots.cjs [only]
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://127.0.0.1:5420";
const OUT = __dirname;
const only = process.argv[2];
const SH = "/@fs/home/user/topdown-shooter/packages/shared/src/index.ts";

async function open(b, q, w = 844, h = 390, dpr = 2) {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
  p.on("pageerror", (e) => console.log("ERR", e.message));
  await p.goto(`${BASE}/?${q}`);
  await p.waitForFunction(() => { const s = window.__game?.scene?.getScene("Game"); return s && s.cityView && s.cityView.bakeCount > 0; }, null, { timeout: 90000 });
  const photo = await p.evaluate(() => { const s = window.__game.scene.getScene("Game"); return s.cityView.rainView.photo && s.dustView.photo && s.placeFxView.photo; });
  if (!photo) console.log("WARN: the ambient atlas was not in for this run (fallback look)");
  return p;
}
const tp = (p, x, y) => p.evaluate(([x, y]) => { const s = window.__game.scene.getScene("Game"); for (const pl of s.host.world.players.values()) Object.assign(pl, { x, y, prevX: x, prevY: y }); }, [x, y]);
async function hold(p, x, y, ms) { const t0 = Date.now(); while (Date.now() - t0 < ms) { await tp(p, x, y); await p.waitForTimeout(100); } }
const shot = (p, name, clip) => p.screenshot({ path: `${OUT}/${name}.png`, ...(clip ? { clip } : {}) }).then(() => console.log(name));
/** A CSS-px clip `w` × `h` centred on world point (x, y). */
const clipAt = (p, x, y, w = 280, h = 170) =>
  p.evaluate(([x, y, w, h]) => {
    const cam = window.__game.scene.getScene("Game").cameras.main;
    const v = cam.worldView;
    const k = window.innerWidth / v.width;
    return { x: Math.max(0, (x - v.x) * k - w / 2), y: Math.max(0, (y - v.y) * k - h / 2), width: w, height: h };
  }, [x, y, w, h]);
/** Forces `kind` for the coming wave (the dev cheat's `forceEvent`), starts the wave and waits until it triggers. */
async function realEvent(p, kind, timeoutMs = 60000) {
  await p.evaluate(async ([kind, SH]) => {
    const sh = await import(SH);
    const w = window.__game.scene.getScene("Game").host.world;
    sh.forceEvent(w, kind);
    for (const id of w.players.keys()) sh.setBuildReady(w, id, true);
  }, [kind, SH]);
  await p.waitForFunction(() => window.__game.scene.getScene("Game").host.world.special.active.kind >= 0, null, { timeout: timeoutMs, polling: 50 });
}
/** The stampede's lane (for the stills of each direction: the sim's pick is replaced at the warning's start). */
const setLane = (p, lane) => p.evaluate((lane) => { const w = window.__game.scene.getScene("Game").host.world; w.special.active.lane = lane; w.special.active.phaseTick = w.tick; }, lane);
const godMode = (p) => p.evaluate(() => { const w = window.__game.scene.getScene("Game").host.world; for (const pl of w.players.values()) pl.hp = 1e6; });

const SCENES = {
  async rain(b) {
    // Q7 / AC 7: stage-3 rain over acid, gas, a glob and zombies (the fx bots burst Bloaters; Spitters spit)
    const p = await open(b, "stress=40&stressstage=3&stressfx=1&wavemix=walker,spitter,bloater,spitter");
    await hold(p, 24, 16, 9000);
    await shot(p, "01-stage3-rain-hazards");
    await hold(p, 24, 16, 2500);
    await shot(p, "02-stage3-rain-hazards-b");
    const d = await p.evaluate(() => { const r = window.__game.scene.getScene("Game").cityView.rainView; return { drops: r.dropsShown, hits: r.hitsShown, wet: r.wetShown }; });
    console.log("rain", JSON.stringify(d));
    await p.close();
  },
  async blackout(b) {
    const p = await open(b, "stress=40&stressstage=3&blackout=10&wavemix=walker,spitter");
    await hold(p, 24, 16, 6000);
    await shot(p, "03-blackout-rain");
    await p.close();
  },
  async falls(b) {
    // stage 4: wait out the collapse burst, then a fall at the rubble pile nearest the view's centre (the view's own
    // DustFalls.spawn, as puffInView calls it), shot as it falls, lands and drifts (zoomed clip, DPR 2)
    const p = await open(b, "solo&startwave=7");
    await p.waitForFunction(() => window.__game.scene.getScene("Game").dustView.live === 0, null, { timeout: 30000 });
    const at = await p.evaluate(async () => {
      const sh = await import("/@fs/home/user/topdown-shooter/packages/shared/src/index.ts");
      const s = window.__game.scene.getScene("Game");
      const v = s.cameras.main.worldView;
      const cx = v.x + v.width / 2, cy = v.y + v.height / 2;
      let best = null, bd = Infinity;
      for (const w of s.host.world.obstacles.walls) {
        if (!sh.isRubble(w)) continue;
        const x = (w.minX + w.maxX) / 2, y = (w.minY + w.maxY) / 2, d = Math.hypot(x - cx, y - cy);
        if (d < bd) { bd = d; best = [x, y]; }
      }
      // the nearest pile is often under the HUD: then the fall is shown 2.5 m beside the survivor (same code, same look)
      const pl = [...s.host.world.players.values()][0];
      const [x, y] = best && bd < 5 ? best : [pl.x + 2.5, pl.y - 1.2];
      s.dustView.fallsCore.spawn(x, y, 0);
      return [x, y];
    });
    for (const [ms, name] of [[150, "04-ruins-fall-chips"], [300, "05-ruins-fall-landing"], [600, "06-ruins-fall-drift"]]) {
      await p.waitForTimeout(ms);
      await shot(p, name, await clipAt(p, at[0], at[1], 160, 96));
    }
    await p.close();
  },
  async ash(b) {
    // CO3 ash (stage 5): the stress scene at stage 5 with the ash weather pinned
    const p = await open(b, "stress=20&stressstage=5");
    await p.evaluate(async () => {
      const st = await import("/src/debug/stressScenario.ts");
      const w = window.__game.scene.getScene("Game").host.world;
      st.pinStressCollapseStyle(w, "ash");
      w.obstacles.version++;
    });
    await hold(p, 24, 16, 2500);
    await shot(p, "07-co3-ash");
    await shot(p, "07-co3-ash-zoom", await clipAt(p, 24, 16, 200, 120));
    await p.close();
  },
  async events(b) {
    // stampede, each lane direction: the arrow at the warning's start, half-way, and the clock at the head (3 s)
    const lanes = [[0, "e", 5, 16], [1, "w", 43, 16], [2, "s", 24, 4.5], [3, "n", 24, 27.5]];
    for (const [lane, dir, x, y] of lanes) {
      const p = await open(b, "solo&startwave=3");
      await godMode(p);
      await tp(p, x, y);
      await realEvent(p, "stampede");
      await setLane(p, lane);
      await tp(p, x, y);
      const ok = await p.evaluate(() => window.__game.scene.getScene("Game").eventView.arrowShown().visible);
      if (!ok) console.log("WARN: no arrow", dir);
      const t0 = Date.now();
      for (const [ms, tag] of [[300, "start"], [1500, "half"], [2950, "clock-at-head"]]) {
        while (Date.now() - t0 < ms) { await tp(p, x, y); await p.waitForTimeout(30); }
        await shot(p, `08-stampede-${dir}-${tag}`);
      }
      await p.close();
    }
    // gas leak (HISS) and the supply drop's flare and smoke
    for (const [kind, name, wait] of [["gas_leak", "09-gas-leak-vapour", 2500], ["supply_drop", "10-supply-flare-smoke", 3000]]) {
      const p = await open(b, "solo&startwave=3");
      await godMode(p);
      await realEvent(p, kind);
      const [ex, ey] = await p.evaluate(() => { const a = window.__game.scene.getScene("Game").host.world.special.active; return [a.x, a.y]; });
      console.log(kind, ex, ey);
      await hold(p, ex, ey + 2.5, wait);
      await shot(p, name);
      await p.close();
    }
  },
  async place(b) {
    // a real placement (the sim's placeBuilding: the building.placed event drives the view), a 2 × 0.5 m wood barricade
    // 2 m north of the survivor
    const p = await open(b, "solo&startwave=1");
    await p.waitForTimeout(3500); // the "Build phase" banner gone
    const at = await p.evaluate(async (SH) => {
      const sh = await import(SH);
      const s = window.__game.scene.getScene("Game");
      const w = s.host.world;
      const pl = [...w.players.values()][0];
      const gx = Math.round((pl.x - 1) / sh.BUILD_GRID_M);
      const gy = Math.round((pl.y - 2.5) / sh.BUILD_GRID_M);
      const r = sh.placeBuilding(w, pl.id, { type: "wood_barricade", gx, gy, rot: 0 });
      return { ok: r.ok, err: r.ok ? null : r.error, x: gx * sh.BUILD_GRID_M + 1, y: gy * sh.BUILD_GRID_M + 0.25 };
    }, SH);
    console.log("place", JSON.stringify(at));
    await p.waitForTimeout(40);
    await shot(p, "11-place-dust-hit", await clipAt(p, at.x, at.y, 200, 120));
    await p.waitForTimeout(110);
    await shot(p, "12-place-dust-mid", await clipAt(p, at.x, at.y, 200, 120));
    await p.close();
  },
};
(async () => {
  const b = await chromium.launch();
  for (const [name, f] of Object.entries(SCENES)) if (!only || name.includes(only)) await f(b);
  await b.close();
})();
