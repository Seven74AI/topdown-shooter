// Story 15.4: the characters' texture memory and the frame time at ?stress=150.   node docs/art/15-4-stalker/game/measure.mjs <outDir> mb|fps "<query>" [checkout]
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const ROOT = process.argv[5] ?? fileURLToPath(new URL("../../../../", import.meta.url)).replace(/\/$/, ""), [, , OUT, WHAT, Q] = process.argv;
const req = createRequire(ROOT + "/package.json");
const { createServer } = await import(req.resolve("vite").replace(/index\.cjs$/, "dist/node/index.js"));
const s = await createServer({ root: ROOT + "/apps/client", configFile: ROOT + "/apps/client/vite.config.ts", logLevel: "silent", cacheDir: OUT + "/.vite", server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false, fs: { strict: false } } });
await s.listen();
const b = await req("playwright").chromium.launch(), G = `window.__game.scene.getScene("Game")`;
const p = await (await b.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true })).newPage();
p.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
await p.goto(s.resolvedUrls.local[0] + "?" + Q);
if (!/stress=/.test(Q)) { await p.waitForSelector("#start-name", { timeout: 90000 }); await p.evaluate(`[...document.querySelectorAll("button")].find(b=>/solo/i.test(b.textContent)).click()`); }
await p.waitForFunction(`!!window.__game?.scene.getScene("Game")?.host`, null, { timeout: 60000 });
await p.evaluate(`(()=>{const w=${G}.host.world;w.debug.godMode=true;w.run.buildTicksLeft=1e5})()`);
await p.waitForTimeout(1500);
await p.waitForFunction(`window.__charBake?.doneMs>0`, null, { timeout: 150000 });
if (WHAT === "mb") console.log(Q, JSON.stringify(await p.evaluate(`(()=>{const c=window.__charBake,m=(n)=>+(n/1048576).toFixed(1);return {sheetsMB:m(c.sheetBytes),keptMB:m(c.keptBytes),pictures:c.landed}})()`)));
else {
  await p.waitForTimeout(2000);
  console.log(Q, JSON.stringify(await p.evaluate(`new Promise(r=>{const g=window.__game,cpu=[];let n=0,t,t0=performance.now();const a=()=>{t=performance.now()},z=()=>{cpu.push(performance.now()-t);if(++n>=400||performance.now()-t0>25000){g.events.off("prestep",a);g.events.off("postrender",z);cpu.sort((x,y)=>x-y);r({frames:n,fps:+(n/((performance.now()-t0)/1000)).toFixed(1),cpuMedianMs:+cpu[n>>1].toFixed(2),cpuP95Ms:+cpu[Math.floor(n*.95)].toFixed(2),zombies:${G}.host.world.zombies.aliveCount,bodies:${G}.host.world.bodies?.count??0})}};g.events.on("prestep",a);g.events.on("postrender",z)})`)));
}
await b.close(); await s.close(); process.exit(0);
