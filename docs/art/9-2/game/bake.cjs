// City bake: is the take on, the run-start bake, and a full re-bake (invalidateBake → next frame) × 3, per build/rate.
const { chromium } = require("playwright");
const { serveTargets, openPage } = require("/home/user/topdown-shooter/tools/perf/fps.cjs");
(async () => {
  const served = { targets: process.argv.slice(2).map((a) => a.split(/=(.*)/s).slice(0, 2)), close: async () => {} };
  const b = await chromium.launch();
  for (const scene of (process.env.SC || "3,5").split(",")) for (const rate of [1, 4]) for (const round of [0, 1]) for (const [label, url] of round ? [...served.targets].reverse() : served.targets) {
    const { page } = await openPage(b, `${url}/?stress=150&stressstage=${scene}`, rate);
    await page.waitForTimeout(2000);
    const r = await page.evaluate(async () => {
      const cv = window.__game.scene.getScene("Game").cityView;
      const out = { take: !!cv.materials, first: Math.round(cv.bakeMs), rebakes: [] };
      for (let i = 0; i < 3; i++) {
        const n = cv.bakeCount; cv.invalidateBake();
        await new Promise((res) => { const f = () => (cv.bakeCount > n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); });
        out.rebakes.push(Math.round(cv.bakeMs));
        await new Promise((res) => setTimeout(res, 300));
      }
      return out;
    });
    console.log(JSON.stringify({ target: label, stage: scene, rate, ...r }));
    await page.close();
  }
  await b.close(); await served.close(); process.exit(0);
})();
