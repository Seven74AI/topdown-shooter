// Story 9.23 item 6: Slow 4G ?solo on a release build: each background image's requests, bytes, landing; characters baked.
const { chromium } = require("playwright");
const { createServer } = require("/home/user/topdown-shooter/tools/perf/serveDist.cjs");
const RUNS = +(process.env.RUNS || 3);
(async () => {
  for (const dir of process.argv.slice(2)) {
    for (let run = 0; run < RUNS; run++) {
      const srv = createServer(dir); await new Promise((r) => srv.listen(0, "127.0.0.1", r));
      const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 }); const p = await ctx.newPage();
      const cdp = await ctx.newCDPSession(p); await cdp.send("Network.enable");
      await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 562.5, downloadThroughput: (1.6e6 * 0.9) / 8, uploadThroughput: (750e3 * 0.9) / 8 });
      const reqs = new Map(); const imgs = {}; let t0 = 0; let total = 0;
      cdp.on("Network.requestWillBeSent", (e) => { if (!t0) t0 = e.timestamp; const n = e.request.url.split("/").pop().split("?")[0]; if (!/\.webp$/.test(n)) return; const k = n.replace(/-[\w-]{8}\.webp$/, ".webp"); reqs.set(e.requestId, k); (imgs[k] ||= { req: 0, done: 0, failed: 0, bytes: 0, endS: 0 }).req++; });
      cdp.on("Network.loadingFinished", (e) => { total += e.encodedDataLength; const k = reqs.get(e.requestId); if (!k) return; imgs[k].done++; imgs[k].bytes += e.encodedDataLength; imgs[k].endS = +(e.timestamp - t0).toFixed(1); });
      cdp.on("Network.loadingFailed", (e) => { const k = reqs.get(e.requestId); if (k) imgs[k].failed++; });
      const tStart = Date.now();
      await p.goto(`http://127.0.0.1:${srv.address().port}/?solo`);
      let bake = null;
      try { await p.waitForFunction(() => window.__charBake && window.__charBake.doneMs > 0, null, { timeout: 180000, polling: 250 }); bake = await p.evaluate(() => Math.round(window.__charBake.doneMs)); } catch { bake = "timeout"; }
      // then wait until every image request ended (or 240 s from the start)
      while (Date.now() - tStart < 240000) { const open = Object.values(imgs).some((i) => i.done + i.failed < i.req); if (!open && Object.keys(imgs).length >= 9) break; await p.waitForTimeout(1000); }
      const warns = [];
      const sum = { dir: dir.split("/").pop(), run, charsBakedMs: bake, totalMB: +(total / 1e6).toFixed(2), webpRequests: Object.values(imgs).reduce((a, i) => a + i.req, 0), webpMB: +(Object.values(imgs).reduce((a, i) => a + i.bytes, 0) / 1e6).toFixed(2), lastWebpS: Math.max(...Object.values(imgs).map((i) => i.endS)), imgs: Object.fromEntries(Object.entries(imgs).map(([k, i]) => [k, `${i.req}req ${i.done}ok ${i.failed}x ${(i.bytes / 1e3).toFixed(0)}KB @${i.endS}s`])) };
      console.log(JSON.stringify(sum));
      await b.close(); srv.close();
    }
  }
})();
