// Story 9.23 item 2: 9.2's sliceBake.cjs on a RELEASE build (a production build with __game / __sh exposed by a
// temporary, uncommitted patch). Per CPU rate × round × stage 2..5: upload frame, change frame, longest slice, extra time.
// With TRACE=1, records a Chrome trace (v8.gc + devtools.timeline) around the stage-4 change at 4x.
const { chromium } = require("playwright");
const { createServer } = require("/home/user/topdown-shooter/tools/perf/serveDist.cjs");
const fs = require("fs");
const DIR = process.argv[2];
const ROUNDS = +(process.env.ROUNDS || 2);
(async () => {
  const srv = createServer(DIR); await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const BASE = `http://127.0.0.1:${srv.address().port}`;
  const b = await chromium.launch();
  for (const rate of (process.env.RATES || "1,4").split(",").map(Number)) for (let round = 0; round < ROUNDS; round++) {
    const p = await b.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 });
    await p.goto(`${BASE}/`);
    await p.waitForTimeout(2500);
    await p.goto(`${BASE}/?solo`);
    await p.waitForFunction(() => { const s = window.__game?.scene?.getScene("Game"); return s && s.cityView && s.cityView.bakeCount > 0 && window.__charBake && window.__charBake.doneMs > 0; }, null, { timeout: 180000 });
    const cdp = await p.context().newCDPSession(p);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate });
    await p.waitForTimeout(1500);
    for (const stage of (process.env.ORDER || "2,3,4,5").split(",").map(Number)) {
      const trace = process.env.TRACE && rate === 4 && stage === 4;
      let chunks = [];
      if (trace) { cdp.on("Tracing.dataCollected", (e) => chunks.push(...e.value)); await cdp.send("Tracing.start", { traceConfig: { includedCategories: ["v8.gc", "devtools.timeline", "disabled-by-default-devtools.timeline", "blink.user_timing", "gpu"] } }); }
      const r = await p.evaluate(async (stage) => {
        const sh = window.__sh;
        const s = window.__game.scene.getScene("Game");
        const w = s.host.world;
        const cv = s.cityView;
        const take = !!cv.materials;
        if (!window.__wrapped) { window.__wrapped = true; window.__ref = []; for (const t of cv.tiles) { const r = t.tex.refresh.bind(t.tex); t.tex.refresh = () => { const a = performance.now(); const o = r(); window.__ref.push("R" + Math.round(performance.now() - a) + "@" + Math.round(a - (window.__t0 || 0))); return o; }; }
          const ss = cv.showStage.bind(cv); cv.showStage = (w) => { window.__ref.push("SHOW(fires " + w.decay.fires.length + ")"); return ss(w); };
          const sb = cv.startSlicedBake.bind(cv); cv.startSlicedBake = (w, k) => { const ok = sb(w, k); window.__ref.push("SLICED " + ok); return ok; }; }
        window.__ref.length = 0;
        let out = 0;
        if (stage === 4) { sh.applyDecayStage(w, 3, w.decay.variants, 0); w.decay.fireSlots.forEach((f, i) => (out |= w.decay.fires.includes(f) ? 1 << i : 0)); }
        const pre = [];
        await new Promise((res) => { let l = performance.now(); const f = (now) => { pre.push(now - l); l = now; if (pre.length < 41) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
        pre.shift(); pre.sort((a, b) => a - b);
        const baseFrame = pre[20];
        const bakes0 = cv.bakeCount;
        const frames = []; let extraMs = 0;
        const t0 = performance.now(); window.__t0 = t0;
        performance.mark("stage-change");
        sh.applyDecayStage(w, stage, w.decay.variants, stage >= 4 ? out : 0);
        let shownAt = -1, solidsAt = -1, changeFrameMs = -1, uploadAt = -1, last = t0, uploadFrameWall = -1;
        const heap0 = performance.memory ? performance.memory.usedJSHeapSize : 0;
        let heapMax = heap0;
        await new Promise((res) => {
          const f = (now) => {
            frames.push(now - last);
            if (performance.memory) heapMax = Math.max(heapMax, performance.memory.usedJSHeapSize);
            if (shownAt < 0) extraMs += Math.max(0, now - last - baseFrame);
            if (solidsAt < 0 && cv.bakeCount > bakes0) { solidsAt = now - t0; changeFrameMs = Math.round(cv.bakeMs); }
            if (shownAt < 0 && cv.bakeCount > bakes0 + 1 && !cv.slicer.active) { shownAt = now - t0; uploadFrameWall = Math.round(now - last); }
            last = now;
            if (now - t0 < 2000 || shownAt < 0) requestAnimationFrame(f); else res();
          };
          requestAnimationFrame(f);
        });
        const sl = Array.from(cv.slicer.sliceMs.slice(0, Math.min(cv.slicer.slices, 256))).sort((a, b) => a - b);
        const q = (f) => +(sl[Math.min(sl.length - 1, Math.floor(sl.length * f))] || 0).toFixed(1);
        const refs = window.__ref.slice(); return { stage, seq: refs.join(" "), take, slices: cv.slicer.slices, sliceMedian: q(0.5), maxSliceMs: +cv.slicer.maxSliceMs.toFixed(1), uploadFrameMs: Math.round(cv.bakeMs), uploadFrameWall, changeFrameMs, groundSwitchMs: Math.round(shownAt), maxFrameMs: Math.round(Math.max(...frames)), baseFrameMs: Math.round(baseFrame), extraMs: Math.round(extraMs), heapMB0: +(heap0 / 1e6).toFixed(0), heapMBmax: +(heapMax / 1e6).toFixed(0) };
      }, stage);
      if (trace) { await new Promise((res) => { cdp.once("Tracing.tracingComplete", res); cdp.send("Tracing.end"); }); fs.writeFileSync(`${__dirname}/trace-s4-r${round}.json`, JSON.stringify({ traceEvents: chunks })); }
      console.log(JSON.stringify({ rate, round, ...r, load: require("os").loadavg()[0].toFixed(2) }));
      await p.waitForTimeout(1000);
    }
    await p.close();
  }
  await b.close(); srv.close();
})();
