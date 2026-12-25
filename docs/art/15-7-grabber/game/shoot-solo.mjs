// Story 15.7: the Grabber in the real game, solo, two sizes.   node docs/art/15-7-grabber/game/shoot-solo.mjs <outDir> [844|568] [scene] ["&fx=low"]
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const ROOT = fileURLToPath(new URL("../../../../", import.meta.url)).replace(/\/$/, ""), OUT = process.argv[2], ONLY = Number(process.argv[3] ?? 0), SCENE = process.argv[4] ?? "", MORE = process.argv[5] ?? "";
const req = createRequire(ROOT + "/package.json");
const { createServer } = await import(req.resolve("vite").replace(/index\.cjs$/, "dist/node/index.js"));
const s = await createServer({ root: ROOT + "/apps/client", configFile: ROOT + "/apps/client/vite.config.ts", logLevel: "silent", cacheDir: OUT + "/.vite" + ONLY + SCENE, server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false, fs: { strict: false } } });
await s.listen();
const b = await req("playwright").chromium.launch();
const G = `window.__game.scene.getScene("Game")`;
await Promise.all([[844, 390], [568, 320]].filter(([w]) => !ONLY || w === ONLY).map(async ([w, h]) => {
  const p = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true })).newPage();
  p.on("pageerror", (e) => console.log("PAGE ERROR", w, e.message));
  p.on("console", (m) => m.type() === "error" && console.log("CONSOLE", w, m.text().slice(0, 200)));
  await p.goto(s.resolvedUrls.local[0] + "?cast=grabber@2&seed=5" + MORE);
  await p.waitForSelector("#start-name", { timeout: 60000 });
  await p.addStyleTag({ content: ".dev-gear,.dev-cheats{display:none!important}" });
  await p.evaluate(`[...document.querySelectorAll("button")].find(b=>/solo/i.test(b.textContent)).click()`);
  await p.waitForFunction(`(()=>{const g=window.__game?.scene.getScene("Game");return g&& g.host&&g.host.world.cast.drawn&&g.host.world.bodies.placed})()`, null, { timeout: 60000 });
  // a slow machine draws few frames: the game's time runs at __k of the clock, at most 50 ms a frame
  await p.evaluate(`(()=>{const w=${G}.host.world;w.debug.godMode=true;w.twists.byWave.fill(0);w.special.count=0;w.run.buildTicksLeft=1e5;w.waves.number=0;const l=window.__game.loop,cb=l.callback;let t=0;window.__k=1;l.callback=(a,d)=>{const q=Math.min(50,d*window.__k);t=Math.max(t,0)+q;cb(t,q)};})()`);
  await p.waitForFunction(`window.__charBake?.doneMs>0`, null, { timeout: 120000 });
  /** Stops the game on the first drawn frame for which `cond` holds, takes the still and goes on. */
  const still = async (name, cond, act = "") => {
    const r = await p.evaluate(`new Promise((r)=>{const g=window.__game,e=setTimeout(()=>{g.events.off("postrender",f);r("NEVER")},12000);const f=()=>{const S=window.__s,w=${G}.host.world,z=w.zombies,id=window.__id,v=${G}.grabberView,zv=${G}.zombieView,me=window.__me,fr=zv.images[id]?.frame.name??"",now=${G}.time.now,at=window.__t0??0;if(${cond}){g.events.off("postrender",f);clearTimeout(e);g.loop.sleep();r("ok")}};g.events.on("postrender",f);${act}})`);
    await p.screenshot({ path: `${OUT}/${name}-${w}.png` });
    await p.evaluate(`window.__game.loop.wake()`);
    console.log(name, w, r);
  };
  const only = async (name, f) => { if (SCENE && !SCENE.split(",").includes(name)) return; try { await f(); } catch (e) { console.log(name, w, "FAILED", e.message.slice(0, 200)); } };
  await p.evaluate(`${G}.host.world.waves.number=1`);
  await only("card", () => still("400-card", `${G}.hudModel.cardType==="grabber"&&${G}.hudModel.cardAgeMs>=1500`));
  await p.evaluate(`(async()=>{window.__s=await import("/@fs${ROOT}/packages/shared/src/index.ts");const w=${G}.host.world;w.run.buildTicksLeft=1;const f=()=>{if(w.run.phase==="wave"){w.waves.pending=0;}else setTimeout(f,4)};f()})()`);
  await p.waitForFunction(`${G}.host.world.run.phase==="wave"&&window.__s`);
  await p.evaluate(`${G}.host.world.waves.paused=true`); // an empty wave would end while pictures are baked
  await p.evaluate(`setInterval(()=>{const m=${G}.hudModel;if(m.cardType)m.cardTapped=true},100)`); // the card has its own still
  // a friend stands far off (a hold lasts its 5 s); nobody dies of it
  await p.evaluate(`(()=>{const h=${G}.host,w=h.world,S=window.__s;w.debug.godMode=false;const me=[...w.players.values()][0];window.__me=me;const q=S.addPlayer(w,"bo",me.x+30,me.y);const info=h.playerInfo.bind(h);h.playerInfo=(id)=>id==="bo"?{...info(me.id),slot:1,name:"Bo"}:info(id);setInterval(()=>{me.hp=80;q.hp=100},20)})()`);
  /** A clean street, then a Grabber of look `v` at (dx, dy) from me, and nobody is safe from it. */
  const set = (v, dx, dy) => p.evaluate(`(()=>{const S=window.__s,w=${G}.host.world,z=w.zombies,me=window.__me;S.clearGrabs?.(w);for(const q of w.players.values()){q.grabPhase=0;q.grabSafeTicks=0;q.grabWire=""}
    for(const i of [...z.aliveIds.slice(0,z.aliveCount)]){z.x[i]=z.prevX[i]=-50;S.killZombie(w,i,null,"cheat")}w.waves.paused=true;
    let id=-1;for(let k=0;k<60;k++){id=S.spawnZombie(w,"grabber",me.x+${dx},me.y+${dy},true);if((id*7+z.generation[id])%2===${v})break;z.x[id]=-50;S.killZombie(w,id,null,"cheat");id=-1}
    z.hp[id]=1e6;window.__id=id;return id+" "+z.x[id]+","+z.y[id]+" me "+me.x+","+me.y})()`);
  await p.waitForTimeout(2500); // its pictures are baked
  const L = ["b", "c"];
  await only("walks", async () => { for (const v of [0, 1]) { await p.evaluate(`window.__k=1`); await set(v, 5, 0.6); await still("401-walks-" + L[v], `Math.hypot(z.x[id]-me.x,z.y[id]-me.y)<3`); } });
  await only("hold", async () => {
    for (const v of [0, 1]) {
      await p.evaluate(`window.__k=.3`);
      await set(v, 1.9, 0.5);
      await still("402-warning-" + L[v], `zv.warnTime(id)>0.65`);
      await still("403-snatch-" + L[v], `/snatch[234]/.test(fr)`);
      await still("404-hold-" + L[v], `v.drawn.clocks>0&&w.tick-me.grabTick>34`);
      await still("404-hurts-" + L[v], `v.drawn.clocks>0&&(w.tick-me.grabTick-4)%20===2`);
      await p.evaluate(`window.__s.killZombie(${G}.host.world,window.__id,"bo","pistol");window.__t0=${G}.time.now`);
      await still("406-dead-" + L[v], `now-at>500`);
    }
  });
  await only("slip", async () => {
    await p.evaluate(`${G}.host.world.players.get("bo").status="downed";window.__k=.4`);
    for (const v of [0, 1]) { await set(v, 1.9, 0.5); await still("405-slip-" + L[v], `/slip4/.test(fr)`); }
    await p.evaluate(`${G}.host.world.players.get("bo").status="alive"`);
  });
  await only("miss", async () => {
    await p.evaluate(`window.__k=.3`); await set(0, 1.9, 0.5);
    await still("407-miss-before", `zv.warnTime(id)>0.7`);
    await p.evaluate(`(()=>{const m=window.__me;m.x=m.prevX=m.x-1.6;m.y=m.prevY=m.y+1})()`);
    await still("407-miss", `/snatch[34]/.test(fr)`);
  });
  await only("blackout", async () => {
    await p.evaluate(`(()=>{const w=${G}.host.world;w.decay.stage=5;w.debug.blackoutPct=20;setInterval(()=>{w.lights.blackoutPct=20},8);window.__k=.3})()`);
    for (const v of [0, 1]) {
      await set(v, 3.4, 0.6); await still("408-blackout-walks-" + L[v], `Math.hypot(z.x[id]-me.x,z.y[id]-me.y)<2.4`);
      await still("408-blackout-warning-" + L[v], `zv.warnTime(id)>0.65`);
      await still("408-blackout-hold-" + L[v], `v.drawn.clocks>0&&w.tick-me.grabTick>34`);
    }
  });
}));
await b.close(); await s.close(); process.exit(0);
