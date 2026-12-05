// Story 9.2 review M3: the sliced stage bake in a dev build. Forces each stage change 1→2→3→4→5 (shared
// applyDecayStage, as a build start does) and records, per change: the slices, the longest slice (steps + raster),
// the whole switch (change → new tile shown), the frames in it, the longest frame (incl. the final overlay + light),
// (re-review: the upload frame alone; the change → on screen time = switchMs), and the longest frame in the 2 s after the change (the stage-4 collapse dust burst plays in it).
//   BASE=http://127.0.0.1:5392 NODE_PATH=$(npm root -g) node docs/art/9-2/game/sliceBake.cjs
const { chromium } = require("playwright");
const BASE = process.env.BASE || "http://127.0.0.1:5392";
(async () => {
  const b = await chromium.launch();
  for (const rate of (process.env.RATES || "1,4").split(",").map(Number)) {
    const p = await b.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 });
    await p.goto(`${BASE}/`);
    await p.waitForTimeout(2500); // the materials image settles (B12)
    await p.goto(`${BASE}/?solo&startwave=1`);
    await p.waitForFunction(() => { const s = window.__game?.scene?.getScene("Game"); return s && s.cityView && s.cityView.bakeCount > 0 && window.__charBake && window.__charBake.doneMs > 0; }, null, { timeout: 120000 });
    const cdp = await p.context().newCDPSession(p);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate });
    await p.waitForTimeout(1500);
    for (const stage of [2, 3, 4, 5]) {
      const r = await p.evaluate(async (stage) => {
        const sh = await import("/@fs/home/user/topdown-shooter/packages/shared/src/index.ts");
        const s = window.__game.scene.getScene("Game");
        const w = s.host.world;
        const cv = s.cityView;
        const take = !!cv.materials;
        let out = 0;
        if (stage === 4) { sh.applyDecayStage(w, 3, w.decay.variants, 0); w.decay.fireSlots.forEach((f, i) => (out |= w.decay.fires.includes(f) ? 1 << i : 0)); }
        // re-review R2-L1: the frame time before the change (median of 40), so the hitch after it is measured as extra time
        const pre = [];
        await new Promise((res) => { let l = performance.now(); const f = (now) => { pre.push(now - l); l = now; if (pre.length < 41) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
        pre.shift();
        pre.sort((a, b) => a - b);
        const baseFrame = pre[20];
        const bakes0 = cv.bakeCount;
        const frames = [];
        let extraMs = 0;
        let over100 = 0;
        const t0 = performance.now();
        sh.applyDecayStage(w, stage, w.decay.variants, stage >= 4 ? out : 0);
        let shownAt = -1;
        let solidsAt = -1;
        let changeFrameMs = -1;
        let last = t0;
        await new Promise((res) => {
          const f = (now) => {
            frames.push(now - last);
            if (shownAt < 0) { extraMs += Math.max(0, now - last - baseFrame); if (now - last > 100) over100++; }
            last = now;
            if (solidsAt < 0 && cv.bakeCount > bakes0) {
              solidsAt = now - t0;
              changeFrameMs = Math.round(cv.bakeMs); // the change frame's work (old base + new overlay + light + upload)
            }
            if (shownAt < 0 && cv.bakeCount > bakes0 + 1 && !cv.slicer.active) shownAt = now - t0;
            if (now - t0 < 2000 || shownAt < 0) requestAnimationFrame(f);
            else res();
          };
          requestAnimationFrame(f);
        });
        const sl = Array.from(cv.slicer.sliceMs.slice(0, Math.min(cv.slicer.slices, 256))).sort((a, b) => a - b);
        const q = (f) => +(sl[Math.min(sl.length - 1, Math.floor(sl.length * f))] || 0).toFixed(1);
        return { stage, take, slices: cv.slicer.slices, sliceMedian: q(0.5), sliceP90: q(0.9), over6: sl.filter((x) => x > 6).length, steps: cv.slicer.stepsRun, maxSliceMs: +cv.slicer.maxSliceMs.toFixed(1), uploadFrameMs: Math.round(cv.bakeMs), changeFrameMs, solidsOnScreenMs: Math.round(solidsAt), groundSwitchMs: Math.round(shownAt), maxFrameMs: Math.round(Math.max(...frames)), frames: frames.length, baseFrameMs: Math.round(baseFrame), extraMs: Math.round(extraMs), framesOver100: over100 };
      }, stage);
      const load = require("os").loadavg()[0].toFixed(2);
      console.log(JSON.stringify({ rate, ...r, load }));
      await p.waitForTimeout(1000);
    }
    await p.close();
  }
  await b.close();
})();
