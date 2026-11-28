// Story 9.19 browser stills (DPR 2, 844 × 390 phone landscape). Run against a dev server:
//   BASE=http://127.0.0.1:5391 node docs/art/9-19/shots.cjs [only]
// Each scene feeds the views the same events the game drains (`spitter.spat`, `acid.splashed`, `bloater.burst`) at
// the scene's clock and freezes the game loop at exact ages to take stills: game size (36 px/m) and zoomed (× 3).
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://127.0.0.1:5391";
const OUT = __dirname;
const only = process.argv[2];
const errors = [];

async function open(b, q, block) {
  const p = await b.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 });
  p.on("pageerror", (e) => errors.push(`${q}: ${e.message}`));
  p.on("console", (m) => m.type() === "error" && errors.push(`${q}: ${m.text()}`));
  if (block) await p.route((u) => /matter(-[\w-]+)?\.webp$/.test(u.pathname) && u.search === "", (r) => r.abort());
  await p.goto(`${BASE}/?${q}`);
  await p.waitForFunction(() => { const s = window.__game?.scene?.getScene("Game"); return s && s.cityView && s.cityView.bakeCount > 0 && s.acidView && s.bloaterView; }, null, { timeout: 90000 });
  await p.waitForTimeout(1200);
  return p;
}
const place = (p, x, y) => p.evaluate(([x, y]) => { const s = window.__game.scene.getScene("Game"); for (const pl of s.host.world.players.values()) Object.assign(pl, { x, y, prevX: x, prevY: y }); }, [x, y]);
const zoom = (p, z) => p.evaluate((z) => { const cam = window.__game.scene.getScene("Game").cameras.main; window.__z0 = window.__z0 || cam.zoom; cam.setZoom(window.__z0 * z); return cam.zoom; }, z);

/** Waits until `nowS − t0 ≥ age`, freezes the loop, shoots, wakes. */
async function still(p, name, t0, age) {
  const got = await p.evaluate(async ([t0, age]) => {
    const s = window.__game.scene.getScene("Game");
    while (s.acidClockS - t0 < age) await new Promise((r) => requestAnimationFrame(r));
    window.__game.loop.sleep();
    return { age: s.acidClockS - t0, acid: s.acidView.photo ? s.acidView.photoVisible() : -1, gas: s.bloaterView.photo ? s.bloaterView.photoVisible() : -1 };
  }, [t0, age]);
  await p.screenshot({ path: `${OUT}/${name}.png` });
  await p.evaluate(() => window.__game.loop.wake());
  console.log(name, `age ${got.age.toFixed(3)} s, acid ${got.acid} / gas ${got.gas} sprites`);
}
/** A spit from (x0, y0) to (x1, y1) now; the splash when the glob gets there. Returns the splash's clock. */
const spit = (p, id, x0, y0, x1, y1) => p.evaluate(async ([id, x0, y0, x1, y1]) => {
  const s = window.__game.scene.getScene("Game");
  const t0 = s.acidClockS;
  s.acidFx.handle({ type: "spitter.spat", spitId: id, zombieId: 0, x: x0, y: y0, toX: x1, toY: y1 }, t0);
  const dur = Math.hypot(x1 - x0, y1 - y0) / 9;
  setTimeout(() => {}, 0);
  window.__splash = window.__splash || [];
  window.__splash.push({ id, x1, y1, at: t0 + dur });
  if (!window.__splashHook) {
    window.__splashHook = true;
    s.events.on("preupdate", () => {
      for (const q of window.__splash) if (!q.done && s.acidClockS >= q.at) {
        q.done = true;
        s.acidFx.handle({ type: "acid.splashed", puddleId: q.id, x: q.x1, y: q.y1, hitPlayerId: null }, q.at);
      }
    });
  }
  return { t0, splash: t0 + dur, photo: s.acidView.photo };
}, [id, x0, y0, x1, y1]);
const burst = (p, x, y) => p.evaluate(([x, y]) => {
  const s = window.__game.scene.getScene("Game");
  const t0 = s.acidClockS;
  s.bloaterFx.burst(x, y, t0);
  return { t0, photo: s.bloaterView.photo };
}, [x, y]);

const SCENES = {
  async acid(b) {
    for (const z of [1, 3]) {
      const p = await open(b, "solo&startwave=1&wavemix=walker");
      await place(p, 12, 22.5);
      await p.waitForTimeout(400);
      await zoom(p, z);
      const sfx = z === 1 ? "" : "-zoom";
      const a = await spit(p, 1, 9.5, 22.5, 14.5, 22.2);
      console.log("acid", a);
      await still(p, `acid-1-flight${sfx}`, a.t0, (a.splash - a.t0) * 0.5);
      await still(p, `acid-2-landing${sfx}`, a.t0, (a.splash - a.t0) * 0.92);
      await still(p, `acid-3-run${sfx}`, a.splash, 0.04);
      await still(p, `acid-4-lying${sfx}`, a.splash, 1.5);
      await still(p, `acid-5-last${sfx}`, a.splash, 2.95);
      await still(p, `acid-6-over${sfx}`, a.splash, 3.15);
      await p.close();
    }
  },
  async gas(b) {
    for (const z of [1, 2]) {
      const p = await open(b, "solo&startwave=1&wavemix=walker");
      await place(p, 10, 22.5);
      await p.waitForTimeout(400);
      await zoom(p, z);
      const sfx = z === 1 ? "" : "-zoom";
      const g = await burst(p, 14, 22.5);
      console.log("gas", g);
      await still(p, `gas-1-pop${sfx}`, g.t0, 0.03);
      await still(p, `gas-2-reach${sfx}`, g.t0, 0.1);
      await still(p, `gas-3-fly${sfx}`, g.t0, 0.3);
      await still(p, `gas-4-land${sfx}`, g.t0, 0.8);
      await still(p, `gas-5-hold${sfx}`, g.t0, 2.5);
      await still(p, `gas-6-last${sfx}`, g.t0, 3.9);
      await still(p, `gas-7-over${sfx}`, g.t0, 4.1);
      await p.close();
    }
  },
  async blackout(b) {
    const p = await open(b, "stress=10&blackout=5&wavemix=walker");
    await p.waitForTimeout(1500);
    const me = await p.evaluate(() => { const s = window.__game.scene.getScene("Game"); const pl = [...s.host.world.players.values()][0]; return { x: pl.x, y: pl.y }; });
    await burst(p, me.x + 5, me.y);
    const a = await spit(p, 2, me.x - 4, me.y - 1.5, me.x - 3, me.y + 2);
    await still(p, "blackout-acid-gas", a.splash, 1.2);
    await p.close();
  },
  // review: the B13 tiers for the designer: 5 clouds near + 1 far (game size), the same cloud full vs cheap at × 2
  async tiers(b) {
    const p = await open(b, "solo&startwave=1&wavemix=walker");
    await place(p, 12, 22.5);
    await p.waitForTimeout(400);
    const at = [[13, 21], [16.5, 23.5], [10, 25], [7.5, 20.5], [14, 26.5], [21.5, 20.5]];
    let g = null;
    for (const [x, y] of at) g = await burst(p, x, y);
    await still(p, "tiers-5-near-1-far", g.t0, 1.5);
    const tier = () => p.evaluate(() => {
      const v = window.__game.scene.getScene("Game").bloaterView;
      return v.cl.map((L) => (L.inner1.visible ? "full" : L.body.visible ? "cheap" : "-")).filter((x) => x !== "-").join(",");
    });
    console.log("tiers", await tier());
    await p.close();
    for (const mode of ["full", "cheap"]) {
      const q = await open(b, "solo&startwave=1&wavemix=walker");
      await place(q, 12, 22.5);
      await q.waitForTimeout(400);
      await zoom(q, 2);
      if (mode === "cheap") await q.evaluate(() => (window.__game.scene.getScene("Game").bloaterView.maxFull = 0));
      const c = await burst(q, 15, 22.5);
      await still(q, `tier-${mode}-zoom`, c.t0, 1.5);
      await q.close();
    }
  },
  async low(b) {
    const p = await open(b, "solo&startwave=1&wavemix=walker&fx=low");
    await place(p, 12, 22.5);
    await p.waitForTimeout(400);
    const g = await burst(p, 16, 22.5);
    const a = await spit(p, 3, 9.5, 22.5, 12, 24.5);
    await still(p, "low-acid-gas", a.splash, 1.0);
    void g;
    await p.close();
  },
  async fallback(b) {
    const p = await open(b, "solo&startwave=1&wavemix=walker", true);
    await place(p, 12, 22.5);
    await p.waitForTimeout(400);
    const g = await burst(p, 16, 22.5);
    const a = await spit(p, 4, 9.5, 22.5, 12, 24.5);
    console.log("fallback", g.photo, a.photo);
    await still(p, "fallback-acid-gas", a.splash, 1.0);
    await p.close();
  },
};

(async () => {
  const b = await chromium.launch();
  for (const [k, f] of Object.entries(SCENES)) if (!only || only === k) await f(b);
  await b.close();
  console.log(errors.length ? `ERRORS:\n${errors.join("\n")}` : "no console errors");
})();
