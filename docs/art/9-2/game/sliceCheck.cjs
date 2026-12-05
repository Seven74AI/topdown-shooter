// Re-review R2-L1: a sliced stage change ends on the same pixels as a one-shot bake of that stage, under WebGL and
// under Phaser's canvas renderer (WebGL hidden). Per change 1→2→3→4→5: the tiles after the sliced change, then after a
// full re-bake (invalidateBake → next frame's showStage), compared byte for byte.
//   BASE=http://127.0.0.1:5392 NODE_PATH=$(npm root -g) node docs/art/9-2/game/sliceCheck.cjs
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://127.0.0.1:5392";
(async () => {
  const b = await chromium.launch();
  for (const renderer of ["webgl", "canvas"]) {
    const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1 });
    if (renderer === "canvas")
      await ctx.addInitScript(() => {
        const get = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (id, ...a) { return /webgl/.test(id) ? null : get.call(this, id, ...a); };
      });
    const p = await ctx.newPage();
    await p.goto(`${BASE}/`);
    await p.waitForTimeout(2500);
    await p.goto(`${BASE}/?solo&startwave=1`);
    await p.waitForFunction(() => { const s = window.__game?.scene?.getScene("Game"); return s && s.cityView && s.cityView.bakeCount > 0; }, null, { timeout: 120000 });
    await p.waitForTimeout(1500);
    for (const stage of [2, 3, 4, 5]) {
      const r = await p.evaluate(async (stage) => {
        const sh = await import("/@fs/home/user/topdown-shooter/packages/shared/src/index.ts");
        const s = window.__game.scene.getScene("Game");
        const w = s.host.world;
        const cv = s.cityView;
        const frame = () => new Promise((res) => requestAnimationFrame(res));
        const pix = () => cv.tiles.map((t) => t.canvas.getContext("2d").getImageData(0, 0, t.canvas.width, t.canvas.height).data);
        let out = 0;
        if (stage === 4) w.decay.fireSlots.forEach((f, i) => (out |= w.decay.fires.includes(f) ? 1 << i : 0));
        const n0 = cv.bakeCount;
        sh.applyDecayStage(w, stage, w.decay.variants, stage >= 4 ? out : 0);
        while (!(cv.bakeCount > n0 + 1 && !cv.slicer.active)) await frame();
        const sliced = pix();
        const n1 = cv.bakeCount;
        cv.invalidateBake();
        while (cv.bakeCount <= n1) await frame();
        const whole = pix();
        let diff = 0, max = 0, bytes = 0;
        for (let k = 0; k < whole.length; k++) for (let i = 0; i < whole[k].length; i++) { const d = Math.abs(whole[k][i] - sliced[k][i]); bytes++; if (d) { diff++; if (d > max) max = d; } }
        return { stage, take: !!cv.materials, renderType: window.__game.config.renderType, bytes, diffBytes: diff, maxDiff: max };
      }, stage);
      console.log(JSON.stringify({ renderer, ...r }));
    }
    await ctx.close();
  }
  await b.close();
})();
