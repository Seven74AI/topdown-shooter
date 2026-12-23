// Story 11.6: in-game stills of generated cities (the proposal page). Run a dev server on your own port, then:
//   BASE=http://127.0.0.1:5396 OUT=<dir> node docs/art/11-6/shots.cjs <code,code,…> [stages|extract|all]
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://127.0.0.1:5396";
const OUT = process.env.OUT || __dirname;
const codes = (process.argv[2] || "Z7BM3").split(",");
const what = process.argv[3] || "all";
const SH = "/@fs" + require("node:path").join(__dirname, "..", "..", "..", "packages/shared/src/index.ts");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch();
  const open = async (code, wave) => {
    const p = await b.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 });
    p.on("pageerror", (e) => console.log("ERR", code, wave, e.message));
    await p.goto(`${BASE}/`);
    await p.waitForTimeout(2500); // the materials image settles first
    await p.goto(`${BASE}/?solo&city=${code}&startwave=${wave}`);
    await p.waitForFunction(() => { const s = window.__game?.scene?.getScene("Game"); return s && s.cityView && s.cityView.bakeCount > 0; }, null, { timeout: 90000 });
    await p.addStyleTag({ content: ".dev-gear,.dev-cheats{display:none!important}" });
    return p;
  };
  for (const code of codes) {
    if (what !== "extract") for (const [i, wave] of [1, 3, 5, 7, 9].entries()) {
      const p = await open(code, wave);
      // by the lamp nearest to a lit shop: what a player sees on a sidewalk
      const stand = () => p.evaluate(async (sh) => {
        const m = await import(sh);
        const g = window.__game.scene.getScene("Game");
        const w = g.host.world;
        const k = g.cityView.dressing.lamps.map(([x, y]) => [x / 32, y / 32]);
        const mid = (f) => [(f.minX + f.maxX) / 2, (f.minY + f.maxY) / 2];
        const inner = (v, size) => Math.abs(v - size / 2) < size / 2 - 11;
        let best = k[0], d = 1e9;
        for (const f of m.shopfrontsOf(w.map)) for (const l of k) { const c = mid(f); const e = Math.hypot(c[0] - l[0], c[1] - l[1]) + (inner(l[0], w.map.widthM) && inner(l[1], w.map.heightM) ? 0 : 50); if (e < d) { d = e; best = l; } }
        for (const pl of w.players.values()) Object.assign(pl, { x: best[0], y: best[1], prevX: best[0], prevY: best[1] });
      }, SH);
      for (let n = 0; n < 8; n++) { await stand(); await wait(300); }
      await p.screenshot({ path: `${OUT}/${code}-stage${i + 1}.png` });
      const s = await p.evaluate(() => { const g = window.__game.scene.getScene("Game"); return { map: g.host.world.map.name, stage: g.host.world.obstacles.stage, take: !!g.cityView.materials, tiles: g.cityView.tiles.length, px: g.cityView.bakePxPerM, bakeMs: Math.round(g.cityView.bakeMs) }; });
      console.log(code, JSON.stringify(s));
      await p.close();
    }
    if (what !== "stages") {
      const p = await open(code, 10);
      const step = () => p.evaluate(async (sh) => {
        const m = await import(sh);
        const w = window.__game.scene.getScene("Game")?.host?.world;
        if (!w) return { phase: null };
        w.debug.godMode = true;
        const me = [...w.players.keys()][0];
        if (w.run.phase === "build") m.setBuildReady(w, me, true);
        else if (w.run.phase === "wave") m.skipWave(w);
        else if (w.run.phase === "vote") {
          const pad = m.evacPadPoint(w.map, { x: 0, y: 0 });
          const x = pad.x > w.map.widthM / 2 ? pad.x - 16 : pad.x + 16;
          for (const pl of w.players.values()) Object.assign(pl, { x, y: pad.y, prevX: x, prevY: pad.y });
          m.castVote(w, me, "extract");
        }
        return { phase: w.run.phase, tick: w.tick, lifted: w.extract.liftedAtTick, since: w.extract.startedAtTick ?? -1 };
      }, SH);
      let s = await step();
      const t0 = Date.now();
      while (s.phase !== "extract" && Date.now() - t0 < 90000) { await wait(200); s = await step(); }
      if (s.phase !== "extract") { console.log(code, "never extracted", JSON.stringify(s)); await p.close(); continue; }
      await wait(2000);
      await p.screenshot({ path: `${OUT}/${code}-walk.png` });
      while (s.phase === "extract" && !(s.lifted > 0)) { await wait(100); s = await step(); }
      await wait(1600);
      await p.screenshot({ path: `${OUT}/${code}-lift.png` });
      let n = 0;
      while ((s = await step()).phase === "extract" && n < 12) { await wait(250); await p.screenshot({ path: `${OUT}/${code}-white${n++}.png` }); }
      console.log(code, "extracted", JSON.stringify(s), "white frames", n);
      await p.close();
    }
  }
  await b.close();
})();
