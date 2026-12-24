// Story 15.1: the card in the real game, solo (both zombies, four moments each, two sizes).   node docs/art/15-1-card/game/shoot-solo.mjs <outDir> [cast]
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const ROOT = fileURLToPath(new URL("../../../../", import.meta.url)).replace(/\/$/, ""), OUT = process.argv[2], CAST = process.argv[3] ?? "screamer@2,riot@3";
const req = createRequire(ROOT + "/package.json");
const { createServer } = await import(req.resolve("vite").replace(/index\.cjs$/, "dist/node/index.js"));
const pw = req("playwright");
const s = await createServer({ root: ROOT + "/apps/client", configFile: ROOT + "/apps/client/vite.config.ts", logLevel: "error", cacheDir: OUT + "/.vite", server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false, fs: { strict: false } } });
await s.listen();
const b = await pw.chromium.launch();
const SIZES = [[844, 390], [568, 320]];
const G = `window.__game.scene.getScene("Game")`;
await Promise.all(SIZES.map(async ([w, h]) => {
  const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = await c.newPage();
  p.on("pageerror", (e) => console.log("PAGE ERROR", w, e.message));
  await p.goto(s.resolvedUrls.local[0] + "?cast=" + CAST);
  await p.waitForSelector("#start-name", { timeout: 90000 });
  await p.addStyleTag({ content: ".dev-gear,.dev-cheats{display:none!important}" });
  await p.evaluate(`[...document.querySelectorAll("button")].find(b=>/solo/i.test(b.textContent)).click()`);
  await p.waitForFunction(`(()=>{const g=${G};return g.host&&g.host.world.cast.drawn})()`, null, { timeout: 60000 });
  await p.evaluate(`(()=>{const w=${G}.host.world;w.debug.godMode=true;w.twists.byWave.fill(0);w.special.count=0;})()`);
  await p.waitForFunction(`(()=>{const b=window.__charBake;return b&&b.doneMs>0})()`, null, { timeout: 120000 }).catch(() => console.log("bake", w, "not done"));
  for (const [name, number] of [["screamer", 1], ["riot", 2]]) {
    await p.evaluate(`(()=>{const w=${G}.host.world;w.waves.number=${number};w.run.buildTicksLeft=900})()`);
    await p.waitForFunction(`${G}.hudModel.cardType==="${name}"`, null, { timeout: 60000 });
    for (const at of [900, 1950, 2300, 2900]) {
      await p.evaluate(`new Promise(r=>{const g=${G},f=()=>{if(g.hudModel.cardAgeMs>=${at}){g.game.loop.sleep();r()}};g.game.events.on("postrender",function h(){if(g.hudModel.cardAgeMs>=${at}){g.game.events.off("postrender",h);f()}})})`);
      const age = await p.evaluate(`${G}.hudModel.cardAgeMs`);
      await p.screenshot({ path: `${OUT}/${name}-${w}-${at}.png` });
      console.log(name, w, at, Math.round(age), Math.round(await p.evaluate(`${G}.hudModel.cardAgeMs`))); await p.evaluate(`window.__game.loop.wake()`);
    }
    await p.waitForFunction(`${G}.hudModel.cardType===""`, null, { timeout: 60000 });
  }
  await c.close();
}));
await b.close(); await s.close(); process.exit(0);
