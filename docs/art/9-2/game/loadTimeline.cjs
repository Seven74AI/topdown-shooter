const { chromium } = require("playwright");
const { createServer } = require("/home/user/topdown-shooter/tools/perf/serveDist.cjs");
(async () => {
  for (const dir of process.argv.slice(2)) {
    const srv = createServer(dir); await new Promise((r) => srv.listen(0, "127.0.0.1", r));
    const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 }); const p = await ctx.newPage();
    const cdp = await ctx.newCDPSession(p); await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 562.5, downloadThroughput: (1.6e6 * 0.9) / 8, uploadThroughput: (750e3 * 0.9) / 8 });
    await p.goto(`http://127.0.0.1:${srv.address().port}/?solo`);
    await p.waitForFunction(() => window.__charBake && window.__charBake.doneMs > 0, null, { timeout: 120000 });
    await p.waitForTimeout(Number(process.env.EXTRA_MS || 0));
    const r = await p.evaluate(() => ({ done: Math.round(window.__charBake.doneMs), res: performance.getEntriesByType("resource").filter((e) => /webp|Worker|worker/.test(e.name)).map((e) => `${e.name.split("/").pop().slice(0, 28)} ${Math.round(e.startTime)}→${Math.round(e.responseEnd)}`) }));
    console.log(dir.split("/").pop(), JSON.stringify(r, null, 0));
    await b.close(); srv.close();
  }
})();
