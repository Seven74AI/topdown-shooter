// Story 9.2 in-game screenshots (stills, DPR 2) for the readability sheet items 300–309. Run against a dev server on
// your own port (a temporary Vite config merging apps/client/vite.config.ts):
//   BASE=http://127.0.0.1:5392 NODE_PATH=$(npm root -g) node docs/art/9-2/game/shots.cjs [only]
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://127.0.0.1:5392";
const OUT = __dirname;
// id, name, size, wave, player spot (m) or "fire" / "burnt", extra: heli "landed" | "turn", zoom-out factor
const SHOTS = [
  [300, "stage1-street", [844, 390], 1, [14, 22.5]],
  [301, "stage2-broken-shopfront", [844, 390], 3, [5.5, 12.6]],
  [302, "stage3-car-fire-smoke", [844, 390], 5, "fire"],
  [303, "stage4-burnt-car", [844, 390], 7, "burnt"],
  [304, "stage5-blackout", [844, 390], 9, [24, 21]],
  [305, "heli-landed-pad", [844, 390], 9, [24.6, 18.6], "landed"],
  [306, "heli-flyout-turn", [844, 390], 9, [24.6, 18.6], "turn"],
  [307, "heli-landed-zoomout", [844, 390], 9, [24.6, 18.6], "landed", 0.6],
  [308, "stage3-small-phone", [568, 320], 5, [14, 22.5]],
  [309, "stage4-desktop", [1280, 720], 7, [11, 15]],
];
const only = process.argv[2];
(async () => {
  const b = await chromium.launch();
  for (const [id, name, [w, h], wave, spot, heli, zoomK] of SHOTS) {
    if (only && !name.includes(only) && String(id) !== only) continue;
    const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
    p.on("pageerror", (e) => console.log("ERR", e.message));
    // the materials image settles first (a page that starts at once would draw today's Downtown, B1/B12)
    await p.goto(`${BASE}/`);
    await p.waitForTimeout(2500);
    await p.goto(`${BASE}/?solo&startwave=${wave}`);
    await p.waitForFunction(() => { const s = window.__game?.scene?.getScene("Game"); return s && s.cityView && s.cityView.bakeCount > 0; }, null, { timeout: 90000 });
    if (spot === "burnt") {
      // a real stage 4: the fires that burned at stage 3 are out (their `firesOut` bits), as a run reaches it
      await p.evaluate(async () => {
        const sh = await import("/@fs/home/user/topdown-shooter/packages/shared/src/index.ts");
        const w = window.__game.scene.getScene("Game").host.world;
        sh.applyDecayStage(w, 3, w.decay.variants, 0);
        let out = 0;
        w.decay.fireSlots.forEach((f, i) => (out |= w.decay.fires.includes(f) ? 1 << i : 0));
        sh.applyDecayStage(w, 4, w.decay.variants, out);
      });
      await p.waitForTimeout(800);
    }
    const [x, y] = await p.evaluate((spot) => {
      const w = window.__game.scene.getScene("Game").host.world;
      if (spot === "fire") { const f = w.decay.fires[0]; return [f.x + 1.2, f.y - 0.6]; }
      if (spot === "burnt") { const slot = w.decay.fireSlots.find((f, i) => (w.decay.firesOut & (1 << i)) !== 0) || w.decay.fireSlots[0]; return [slot.x + 2.5, slot.y - 1.5]; }
      return spot;
    }, spot);
    const teleport = () => p.evaluate(([x, y]) => { const s = window.__game.scene.getScene("Game"); for (const pl of s.host.world.players.values()) Object.assign(pl, { x, y, prevX: x, prevY: y }); }, [x, y]);
    await teleport();
    if (heli) {
      await p.evaluate(() => {
        const s = window.__game.scene.getScene("Game");
        s.heliView.reset = () => {};
        const cv = s.crewView; const orig = cv.update.bind(cv); const t0 = s.time.now / 1000 + 2.2;
        cv.update = () => orig(Math.max(-1, s.time.now / 1000 - t0), -1, -1);
        s.heliView.opened(s.time.now / 1000);
      });
      await p.waitForTimeout(4200);
      if (heli === "turn") { await p.evaluate(() => { const s = window.__game.scene.getScene("Game"); s.heliView.left(s.time.now / 1000, true, 8); }); await p.waitForTimeout(800); }
    }
    if (zoomK) await p.evaluate((k) => { const c = window.__game.scene.getScene("Game").cameras.main; c.setZoom(c.zoom * k); }, zoomK);
    const t0 = Date.now();
    while (Date.now() - t0 < (heli ? 300 : 2000)) { await p.waitForTimeout(250); await teleport(); }
    await p.screenshot({ path: `${OUT}/${id}-${name}.png` });
    const take = await p.evaluate(() => !!window.__game.scene.getScene("Game").cityView.materials);
    console.log(id, name, take ? "take" : "TODAY'S LOOK");
    await p.close();
  }
  await b.close();
})();
