// Choice 24 B in the real game, solo: the wave's last zombie is a Lineman. When do the machines come back, and what does his body show?
//   node docs/art/epic-15-choices-2/game/check-power.mjs <outDir>
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const OUT = process.argv[2], ROOT = fileURLToPath(new URL("../../../../", import.meta.url)).replace(/\/$/, "");
const req = createRequire(ROOT + "/package.json");
const { createServer } = await import(req.resolve("vite").replace(/index\.cjs$/, "dist/node/index.js"));
const s = await createServer({ root: ROOT + "/apps/client", configFile: ROOT + "/apps/client/vite.config.ts", logLevel: "silent", cacheDir: OUT + "/.vite-p", server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false, fs: { strict: false } } });
await s.listen();
const b = await req("playwright").chromium.launch();
const G = `window.__game.scene.getScene("Game")`;
let fail = 0;
const ok = (c, t) => { console.log(c ? "ok  " : "FAIL", t); if (!c) fail++; };
await Promise.all([[844, 390, "ready"], [568, 320, "restart"]].map(async ([w, h, then]) => {
  const p = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true })).newPage();
  p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR", w, e.message); });
  await p.goto(s.resolvedUrls.local[0] + "?cast=lineman@2&seed=5");
  await p.waitForSelector("#start-name", { timeout: 60000 });
  await p.addStyleTag({ content: ".dev-gear,.dev-cheats{display:none!important}" });
  await p.evaluate(`[...document.querySelectorAll("button")].find(b=>/solo/i.test(b.textContent)).click()`);
  await p.waitForFunction(`(()=>{const g=window.__game?.scene.getScene("Game");return g&&g.host&&g.host.world.cast.drawn&&g.host.world.bodies.placed})()`, null, { timeout: 60000 });
  // at most 50 ms of game time a frame: a slow machine draws every moment
  await p.evaluate(`(()=>{const w=${G}.host.world;w.debug.godMode=true;w.twists.byWave.fill(0);w.special.count=0;w.run.buildTicksLeft=1e5;w.waves.number=1;const l=window.__game.loop,cb=l.callback;let t=0;l.callback=(a,d)=>{const q=Math.min(50,d);t+=q;cb(t,q)}})()`);
  await p.waitForFunction(`window.__charBake?.doneMs>0`, null, { timeout: 150000 });
  await p.evaluate(`(async()=>{window.__s=await import("/@fs${ROOT}/packages/shared/src/index.ts");const w=${G}.host.world;w.run.buildTicksLeft=1;const f=()=>{if(w.run.phase==="wave"){w.waves.queued=0;w.waves.paused=true}else setTimeout(f,4)};f()})()`);
  await p.waitForFunction(`${G}.host.world.run.phase==="wave"&&window.__s`);
  await p.evaluate(`(()=>{setInterval(()=>{const m=${G}.hudModel;if(m.cardType)m.cardTapped=true},100);const S=window.__s,w=${G}.host.world,z=w.zombies,m=[...w.players.values()][0];
    for(const i of [...z.aliveIds.slice(0,z.aliveCount)])S.killZombie(w,i,null,"cheat");for(const x of [...w.buildings.list])S.removeBuilding(w,x.id);
    window.__b=[["auto_turret",1.6,-1.8],["floodlight",2.9,-1.9],["smart_turret",1.6,1.2]].map(([type,dx,dy])=>S.addBuildingAt(w,{id:w.buildings.nextId,type,ownerId:m.id,gx:Math.round((m.x+dx)*2),gy:Math.round((m.y+dy)*2),rot:0,hp:300}));
    window.__id=S.spawnZombie(w,"lineman",m.x+4.2,m.y-0.3,true);z.hp[window.__id]=1e6;const X=z.x[window.__id],Y=z.y[window.__id];window.__pin=setInterval(()=>{z.x[window.__id]=z.prevX[window.__id]=X;z.y[window.__id]=z.prevY[window.__id]=Y},2)})()`);
  await p.waitForFunction(`window.__b.every(b=>b.off)&&${G}.linemanView.power.level(window.__b[0].id)===0`, null, { timeout: 20000 });
  await p.waitForTimeout(700);
  // shot: he was the last one of the wave
  await p.evaluate(`(()=>{const g=${G},w=g.host.world;clearInterval(window.__pin);window.__log=[];const t0=w.tick;let last="";
    const f=()=>{const v=g.linemanView,d=g.children.list.filter(o=>o.visible&&o.frame&&/zx_lineman_._death/.test(o.frame.name)).map(o=>o.frame.name.slice(-1)).sort().join("");
      const r={t:+((w.tick-t0)/20).toFixed(2),phase:w.run.phase,off:w.buildings.list.filter(b=>b.off).length,lit:window.__b.map(b=>v.power.level(b.id)).join("/"),flash:v.drawn.flashes,pic:d};
      const k=JSON.stringify({...r,t:0});if(k!==last){last=k;window.__log.push(r)}};
    window.__game.events.on("postrender",f);w.waves.paused=false;window.__s.killZombie(w,window.__id,[...w.players.values()][0].id,"pistol")})()`);
  await p.waitForFunction(`${G}.host.world.run.phase==="build"`, null, { timeout: 15000 });
  if (then === "restart") {
    await p.waitForTimeout(500);
    const offAt = await p.evaluate(`${G}.host.world.buildings.list.filter(b=>b.off).length`);
    await p.evaluate(`${G}.scene.restart({})`);
    await p.waitForFunction(`(()=>{const w=${G}.host?.world;return w&&w.run.phase==="build"&&w.buildings.list.length===0&&w.bodies.placed})()`, null, { timeout: 30000 });
    ok(offAt === 3, "568: Restart pressed while three are off");
    const r = await p.evaluate(`(async()=>{const S=await import("/@fs${ROOT}/packages/shared/src/index.ts"),w=${G}.host.world,m=[...w.players.values()][0],b=S.addBuildingAt(w,{id:w.buildings.nextId,type:"auto_turret",ownerId:m.id,gx:Math.round((m.x+1.6)*2),gy:Math.round((m.y-1.8)*2),rot:0,hp:300});await new Promise(r=>setTimeout(r,800));return [b.off,${G}.linemanView.power.level(b.id),w.buildings.someOff]})()`);
    ok(r[0] === null && r[1] === 1 && !r[2], "568: a machine of the new run is on: " + JSON.stringify(r));
    return p.close();
  }
  await p.waitForFunction(`${G}.host.world.buildings.list.length===3&&${G}.host.world.tick`, null);
  await p.screenshot({ path: `${OUT}/424-build-phase-off-${w}.png` });
  await p.waitForFunction(`${G}.host.world.buildings.list.every(b=>!b.off)`, null, { timeout: 30000 });
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${OUT}/424-build-phase-on-${w}.png` });
  const L = await p.evaluate(`window.__log`);
  for (const r of L) console.log("   ", JSON.stringify(r));
  const build = L.find((r) => r.phase === "build"), on = L.find((r) => r.off === 0), dark = L.find((r) => /5$/.test(r.pic)) ?? [...L].reverse().find((r) => r.pic);
  ok(build.off === 3 && build.t < 0.5, `the build phase starts ${build.t} s after his death, three machines still off`);
  ok(Math.abs(on.t - 2) < 0.11, `they are back ${on.t} s after his death, together`);
  ok(L.filter((r) => r.off > 0 && r.off < 3).length === 0, "never one before the others");
  ok(on.flash > 0 || L.some((r) => r.t <= on.t + 0.1 && r.t >= on.t && r.flash > 0), "with the flash back");
  console.log("last picture of his body", JSON.stringify(dark));
  await p.close();
}));
await b.close(); await s.close(); console.log(fail ? "FAILURES " + fail : "ALL OK"); process.exit(fail ? 1 : 0);
