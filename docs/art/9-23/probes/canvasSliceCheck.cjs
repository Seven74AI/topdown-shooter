// Item 3: first sliced stage change (1->2) vs a forced one-shot, canvas renderer (WebGL hidden). N runs.
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://127.0.0.1:5394";
const N = +(process.env.N || 5);
const RENDER = process.env.R || "canvas";
(async () => {
  const b = await chromium.launch({ args: (process.env.ARGS || "").split(" ").filter(Boolean) });
  for (let run = 0; run < N; run++) {
    const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: +(process.env.DPR || 1) });
    if (RENDER === "canvas") await ctx.addInitScript(() => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (id, ...a) { return /webgl/.test(id) ? null : get.call(this, id, ...a); }; });
    const p = await ctx.newPage();
    if (!process.env.COLD) { await p.goto(`${BASE}/`); await p.waitForTimeout(2500); }
    await p.goto(`${BASE}/?solo&startwave=1`);
    await p.waitForFunction(() => { const s = window.__game?.scene?.getScene("Game"); return s && s.cityView && s.cityView.bakeCount > 0; }, null, { timeout: 120000 });
    await p.waitForTimeout(+(process.env.WAIT || 1500));
    const r = await p.evaluate(async (mode) => {
      const sh = await import("/@fs/home/user/topdown-shooter/packages/shared/src/index.ts");
      const s = window.__game.scene.getScene("Game"); const w = s.host.world; const cv = s.cityView;
      const frame = () => new Promise((res) => requestAnimationFrame(res));
      const pix = () => cv.tiles.map((t) => t.canvas.getContext("2d").getImageData(0, 0, t.canvas.width, t.canvas.height).data);
      const settle = async () => { while (cv.slicer.active || cv.uploadKey >= 0) await frame(); await frame(); };
      const n0 = cv.bakeCount; const f0 = performance.now(); let frames = 0;
      const seq = (mode || "A").split("");
      for (const step of seq) {
        if (step === "A") { sh.applyDecayStage(w, 2, w.decay.variants, 0); await settle(); }
        if (step === "I") { cv.invalidateBake(); await frame(); await frame(); await settle(); }
        if (step === "S") { window.__game.loop.sleep(); await new Promise((r) => setTimeout(r, 300)); window.__game.loop.wake(); await frame(); await settle(); }
        if (step === "R") { sh.applyDecayStage(w, 5, w.decay.variants, 0); for (let k = 0; k < 4; k++) await frame(); sh.applyDecayStage(w, 4, w.decay.variants, 0); for (let k = 0; k < 4; k++) await frame(); sh.applyDecayStage(w, 5, w.decay.variants, 0); await settle(); }
        if (step === "F") { sh.applyDecayStage(w, 3, w.decay.variants, 0); await settle(); sh.applyDecayStage(w, 4, w.decay.variants, 0); await settle(); }
        if (step === "5") { sh.applyDecayStage(w, 5, w.decay.variants, 0); await settle(); }
      }
      const sliced = pix(); const slicedMs = performance.now() - f0;
      const n1 = cv.bakeCount;
      cv.invalidateBake();
      while (cv.bakeCount <= n1) await frame();
      const whole = pix();
      const t = cv.tiles[0]; const W = t.canvas.width; const ppm = cv.bakePxPerM;
      let diff = 0, max = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
      for (let i = 0; i < whole[0].length; i++) { const d = Math.abs(whole[0][i] - sliced[0][i]); if (d) { diff++; if (d > max) max = d; const px = (i >> 2) % W, py = Math.floor((i >> 2) / W); if (px < x0) x0 = px; if (py < y0) y0 = py; if (px > x1) x1 = px; if (py > y1) y1 = py; } }
      return { props: (await import('/src/render/city/streetPropsAtlas.ts')).streetPropsState(), renderType: window.__game.config.renderType, take: !!cv.materials, tiles: cv.tiles.length, frames, slicedMs: Math.round(slicedMs), diffBytes: diff, maxDiff: max, boxM: diff ? [x0 / ppm, y0 / ppm, x1 / ppm, y1 / ppm].map((v) => +(v + t.x).toFixed(1)) : null };
    }, process.env.SEQ || "A");
    console.log(JSON.stringify({ run, seq: process.env.SEQ, ...r }));
    await ctx.close();
  }
  await b.close();
})();
