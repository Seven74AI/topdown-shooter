// Story 15.5: the frame's CPU time while a burning car goes out in the middle of a wave, at 4x CPU slowdown.   node docs/art/15-5-firefighter/game/hitch.mjs <outDir>
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const ROOT = fileURLToPath(new URL("../../../../", import.meta.url)).replace(/\/$/, ""), OUT = process.argv[2];
const req = createRequire(ROOT + "/package.json");
const { createServer } = await import(req.resolve("vite").replace(/index\.cjs$/, "dist/node/index.js"));
const s = await createServer({ root: ROOT + "/apps/client", configFile: ROOT + "/apps/client/vite.config.ts", logLevel: "silent", cacheDir: OUT + "/.vitehitch", server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false, fs: { strict: false } } });
await s.listen();
const b = await req("playwright").chromium.launch(), G = `window.__game.scene.getScene("Game")`;
const p = await (await b.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true })).newPage();
p.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
await p.goto(s.resolvedUrls.local[0] + "?cast=firefighter@2&seed=5");
await p.waitForSelector("#start-name", { timeout: 60000 });
await p.evaluate(`[...document.querySelectorAll("button")].find(b=>/solo/i.test(b.textContent)).click()`);
await p.waitForFunction(`${G}?.host?.world.bodies.placed`, null, { timeout: 60000 });
await p.evaluate(`(async()=>{window.__s=await import("/@fs${ROOT}/packages/shared/src/index.ts");const w=${G}.host.world;w.debug.godMode=true;w.twists.byWave.fill(0);w.special.count=0;w.waves.number=1;w.decay.stage=5;window.__s.applyDecayStage(w,5,65535,0);window.__ev=0;w.events.subscribe(e=>{if(e.type==="fire.doused")window.__ev=performance.now()})})()`);
await p.waitForFunction(`window.__charBake?.doneMs>0`, null, { timeout: 90000 });
await p.waitForTimeout(3000);
await p.evaluate(`${G}.host.world.run.buildTicksLeft=1`);
await p.waitForFunction(`${G}.host.world.run.phase==="wave"&&${G}.host.world.zombies.aliveCount>20`, null, { timeout: 30000 });
const cdp = await p.context().newCDPSession(p);
await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
const n = await p.evaluate(`${G}.host.world.decay.fires.length`);
for (let k = 0; k < n; k++) {
  // I stand by the k-th fire, so that it is on screen; 4 s of frames, the Firefighter comes 1.5 s in
  const r = await p.evaluate(`new Promise((done)=>{const g=window.__game,G=${G},S=window.__s,w=G.host.world,m=[...w.players.values()][0],f=w.decay.fires[0];m.x=m.prevX=f.x-5;m.y=m.prevY=f.y+1.5;window.__ev=0;
    const fr=[];let t=0,put=false;const t0=performance.now()+1500;const a=()=>{t=performance.now()},z=()=>{const now=performance.now();if(now<t0)return;fr.push([now,now-t]);if(!put&&now-t0>2000){put=true;S.spawnZombie(w,"firefighter",f.x+2.5,f.y+2.6,true)}
      if(now-t0>6000){g.events.off("prestep",a);g.events.off("postrender",z);const e=window.__ev,cut=(x,y)=>fr.filter(q=>q[0]>=x&&q[0]<y).map(q=>q[1]).sort((p,q)=>p-q),s=(v)=>({frames:v.length,median:+(v[v.length>>1]??0).toFixed(1),p95:+(v[Math.floor(v.length*.95)]??0).toFixed(1),max:+(v.at(-1)??0).toFixed(1)});done({fires:w.decay.fires.length,zombies:w.zombies.aliveCount,doused:e>0,before:s(cut(t0,e||1e12)),out:s(cut(e-30,e+1200)),after:s(cut(e+1200,1e12))})}};g.events.on("prestep",a);g.events.on("postrender",z)})`);
  console.log(JSON.stringify(r));
  if (r.fires === 0) break;
  await p.evaluate(`(()=>{const S=window.__s,w=${G}.host.world,z=w.zombies;for(const i of [...z.aliveIds.slice(0,z.aliveCount)])if(z.type[i]===10)S.killZombie(w,i,null,"cheat")})()`);
}
await b.close(); await s.close(); process.exit(0);
