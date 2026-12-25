// Story 15.8: the frame time at ?stress=150 with a tight pair beside me, or without.   node docs/art/15-8-the-chained/game/measure-fps.mjs <outDir> pair|none "stress=150" [checkout]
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
if (false) console.log(Q, JSON.stringify(await p.evaluate(`(()=>{const c=window.__charBake,m=(n)=>+(n/1048576).toFixed(1);return {sheetsMB:m(c.sheetBytes),keptMB:m(c.keptBytes),pictures:c.landed}})()`)));
else {
  await p.evaluate(`(()=>{const w=${G}.host.world;w.run.phase="wave";w.waves.queued=99})()`); // (a line is tight in a wave only; ?stress holds the waves)
  // the pair is held 3.7 m apart, one on each side of me, and swings to and fro: tight, moving, its shadow and dust with it
  if (WHAT === "pair") console.log(await p.evaluate(`(async()=>{const S=await import("/@fs${ROOT}/packages/shared/src/index.ts"),g=${G},w=g.host.world,z=w.zombies,me=w.players.get(g.host.localPlayerId);
    while(z.aliveCount>148)S.killZombie(w,z.aliveIds[0],null,"pistol");
    const a=S.spawnZombie(w,"chained",me.x+1,me.y-1.85,true),b=S.spawnZombie(w,"chained",me.x+1,me.y+1.85,true);S.linkPair(w,a,b);z.hp[a]=z.hp[b]=1e9;let k=0;window.__lines=0;
    window.__game.events.on("prestep",()=>{const x=me.x+1+Math.sin(k++/30);for(const [i,s] of [[a,-1],[b,1]]){z.prevX[i]=z.x[i]=x;z.prevY[i]=z.y[i]=me.y+s*1.85}});window.__game.events.on("postrender",()=>{window.__lines+=g.chainedView.drawn.tight});return a+" "+b})()`));
  await p.waitForTimeout(2000);
  console.log(Q, JSON.stringify(await p.evaluate(`new Promise(r=>{const g=window.__game,cpu=[];let n=0,t,t0=performance.now();const a=()=>{t=performance.now()},z=()=>{cpu.push(performance.now()-t);if(++n>=400||performance.now()-t0>25000){g.events.off("prestep",a);g.events.off("postrender",z);cpu.sort((x,y)=>x-y);r({frames:n,fps:+(n/((performance.now()-t0)/1000)).toFixed(1),cpuMedianMs:+cpu[n>>1].toFixed(2),cpuP95Ms:+cpu[Math.floor(n*.95)].toFixed(2),zombies:${G}.host.world.zombies.aliveCount,bodies:${G}.host.world.bodies?.count??0,tightFrames:window.__lines??0})}};g.events.on("prestep",a);g.events.on("postrender",z)})`)));
}
await b.close(); await s.close(); process.exit(0);
