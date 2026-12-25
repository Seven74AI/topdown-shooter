// Story 15.6: the Lineman in the real game, solo, two sizes.   node docs/art/15-6-lineman/game/shoot-solo.mjs <outDir> [844|568] [scene] ["&fx=low"]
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
  await p.goto(s.resolvedUrls.local[0] + "?cast=lineman@2&seed=5" + MORE);
  await p.waitForSelector("#start-name", { timeout: 60000 });
  await p.addStyleTag({ content: ".dev-gear,.dev-cheats{display:none!important}" });
  await p.evaluate(`[...document.querySelectorAll("button")].find(b=>/solo/i.test(b.textContent)).click()`);
  await p.waitForFunction(`(()=>{const g=window.__game?.scene.getScene("Game");return g&& g.host&&g.host.world.cast.drawn&&g.host.world.bodies.placed})()`, null, { timeout: 60000 });
  // a slow machine draws few frames: the game's time runs at __k of the clock, at most 50 ms a frame
  await p.evaluate(`(()=>{const w=${G}.host.world;w.debug.godMode=true;w.twists.byWave.fill(0);w.special.count=0;w.run.buildTicksLeft=1e5;w.waves.number=0;const l=window.__game.loop,cb=l.callback;let t=0;window.__k=1;l.callback=(a,d)=>{const q=Math.min(50,d*window.__k);t=Math.max(t,0)+q;cb(t,q)};})()`);
  await p.waitForFunction(`window.__charBake?.doneMs>0`, null, { timeout: 120000 });
  /** Stops the game on the first drawn frame for which `cond` holds, takes the still and goes on. */
  const still = async (name, cond, act = "") => {
    const r = await p.evaluate(`new Promise((r)=>{const g=window.__game,e=setTimeout(()=>{g.events.off("postrender",f);r("NEVER")},12000);const f=()=>{const S=window.__s,w=${G}.host.world,z=w.zombies,id=window.__id,v=${G}.linemanView,B=window.__b??[],lv=(i)=>B[i]?v.power.level(B[i].id):1,now=${G}.time.now,at=window.__t0??0;if(${cond}){g.events.off("postrender",f);clearTimeout(e);g.loop.sleep();r("ok")}};g.events.on("postrender",f);${act}})`);
    await p.screenshot({ path: `${OUT}/${name}-${w}.png` });
    await p.evaluate(`window.__game.loop.wake()`);
    console.log(name, w, r);
  };
  const only = async (name, f) => { if (SCENE && !SCENE.split(",").includes(name)) return; try { await f(); } catch (e) { console.log(name, w, "FAILED", e.message.slice(0, 200)); } };
  await p.evaluate(`${G}.host.world.waves.number=1`);
  await only("card", () => still("390-card", `${G}.hudModel.cardType==="lineman"&&${G}.hudModel.cardAgeMs>=1500`));
  await p.evaluate(`(async()=>{window.__s=await import("/@fs${ROOT}/packages/shared/src/index.ts");const w=${G}.host.world;w.run.buildTicksLeft=1;const f=()=>{if(w.run.phase==="wave"){w.waves.pending=0;}else setTimeout(f,4)};f()})()`);
  await p.waitForFunction(`${G}.host.world.run.phase==="wave"&&window.__s`);
  await p.evaluate(`${G}.host.world.waves.paused=true`); // an empty wave would end while pictures are baked
  await p.evaluate(`setInterval(()=>{const m=${G}.hudModel;if(m.cardType)m.cardTapped=true},100)`); // the card has its own still
  /** A clean street: no zombie, then a Lineman of look `v` at (dx, dy) from me. `hold`: he stands there. */
  const set = async (v, dx, dy, hold = false) => {
    // his body lies until the machines are back: let the one before go first
    const k = await p.evaluate(`(()=>{clearInterval(window.__pin);const w=${G}.host.world,z=w.zombies,n=z.aliveCount;for(const i of [...z.aliveIds.slice(0,n)])window.__s.killZombie(w,i,null,"cheat");const k=window.__k;window.__k=1;return n>0?k:-k})()`);
    if (k > 0 || v > 0) await p.waitForTimeout(3600);
    await p.evaluate(`window.__k=${Math.abs(k)}`);
    return p.evaluate(`(()=>{const S=window.__s,w=${G}.host.world,z=w.zombies,me=[...w.players.values()][0];window.__me=me;clearInterval(window.__pin);
    for(const i of [...z.aliveIds.slice(0,z.aliveCount)]){z.x[i]=z.prevX[i]=-50;S.killZombie(w,i,null,"cheat")}w.waves.paused=true;
    let id=-1;for(let k=0;k<60;k++){id=S.spawnZombie(w,"lineman",me.x+${dx},me.y+${dy},true);if((id*7+z.generation[id])%3===${v})break;z.x[id]=-50;S.killZombie(w,id,null,"cheat");id=-1}
    z.hp[id]=1e6;window.__id=id;const X=z.x[id],Y=z.y[id];if(${hold})window.__pin=setInterval(()=>{z.x[id]=z.prevX[id]=X;z.y[id]=z.prevY[id]=Y},2);return id})()`);
  };
  /** Machines at offsets from me; the old ones go. */
  const build = async (list) => {
    const r = await p.evaluate(`(()=>{const S=window.__s,w=${G}.host.world,m=[...w.players.values()][0];for(const b of [...w.buildings.list])S.removeBuilding(w,b.id);
    window.__b=${JSON.stringify(list)}.map(([type,dx,dy])=>S.addBuildingAt(w,{id:w.buildings.nextId,type,ownerId:m.id,gx:Math.round((m.x+dx)*2),gy:Math.round((m.y+dy)*2),rot:0,hp:300}));return window.__b.map(b=>!!b).join()})()`);
    // until a turret's shaded pictures are baked (once per page) a plain one stands there: not in a still
    await p.waitForFunction(`(()=>{const v=${G}.turretView;return ${list.filter(([t]) => /turret/.test(t)).length}===0||v.n>0&&v.slots.slice(0,v.n).every((s)=>s.imgs[0]?.visible&&s.imgs.every((i)=>!i||!i.visible||i.texture.key!=="turret_plain"))})()`, null, { timeout: 90000 });
    return r;
  };
  const FORT = [["auto_turret", 1.6, -1.8], ["floodlight", 2.9, -1.9], ["smart_turret", 1.6, 1.2], ["med_station", -2.6, -1.4]];
  await p.waitForTimeout(1500);
  await only("walks", async () => { for (const v of [0, 1, 2]) { await set(v, 4.5, 0.6); await p.waitForTimeout(900); await still("391-walks-" + "abc"[v], `id>=0&&Math.hypot(z.x[id]-window.__me.x,z.y[id]-window.__me.y)<3.6`); } });
  await only("off", async () => {
    console.log("built", w, await build(FORT));
    await set(0, 16, 0, true);
    await p.evaluate(`window.__k=.35;(()=>{const S=window.__s,w=${G}.host.world,m=window.__me;S.spawnZombie(w,"walker",m.x+6,m.y-1.5,true);w.zombies.hp.fill(1e6)})()`);
    await p.waitForTimeout(3000);
    await still("392-before", `lv(0)===1`);
    for (const [v, l] of [[0, "a"], [1, "b"], [2, "c"]]) {
      await p.evaluate(`window.__k=1`); await set(v, 16, 0, true); await p.waitForTimeout(2600);
      await p.evaluate(`window.__k=.25`);
      await set(v, 4.4, -0.4, true);
      if (v === 0) await still("392-flash", `v.drawn.flashes>0&&lv(0)<1&&lv(0)>0`);
      await still("393-off-" + l, `lv(0)===0&&v.power.sunk(B[0].id)===1&&v.drawn.flashes===0`);
    }
  });
  await only("dies", async () => {
    console.log("built", w, await build(FORT));
    for (const v of SCENE.includes("dies") && w === 568 ? [0] : [0, 1, 2]) {
      const l = "abc"[v];
      await p.evaluate(`window.__k=1`); await set(v, 4.2, -0.3, true); await p.waitForTimeout(1200);
      await p.evaluate(`window.__k=.3;clearInterval(window.__pin);window.__s.killZombie(${G}.host.world,window.__id,window.__me.id,"pistol");window.__t0=${G}.time.now`);
      if (await p.evaluate(`window.__b.filter((b)=>b.off).length`) !== 3) throw new Error("the machines are not off");
      await still("394-falls-" + l, `now-at>330`);
      await still("394-lies-" + l, `now-at>1000`);
      await still("394-last-light-" + l, `now-at>1700`);
      await still("394-back-" + l, `B.some((b,i)=>i<3&&!b.off)&&v.drawn.flashes>0`);
      await still("394-on-" + l, `lv(0)===1&&lv(1)===1&&lv(2)===1&&v.drawn.flashes===0`);
    }
  });
  await only("strike", async () => {
    await build([]);
    await p.evaluate(`(()=>{window.__k=.3;const w=${G}.host.world;w.debug.godMode=false;setInterval(()=>{for(const m of w.players.values())m.hp=100},20)})()`);
    for (const v of [0, 1, 2]) { await p.evaluate(`window.__k=1`); await set(v, 2.2, 0.3); await still("395-strike-" + "abc"[v], `(${G}.zombieView.images[id]?.frame.name??"").includes("strike3")&&v.drawn.hits>0`); }
    await p.evaluate(`${G}.host.world.debug.godMode=true`);
  });
  // His yellow hat (look B) beside an event's amber marker.
  await only("amber", async () => {
    await build([]); await set(1, 4, 0.5, true);
    // the cheat arms the next wave's event: ask for this wave's, and all its zombies sent
    if (!(await p.evaluate(`(()=>{const w=${G}.host.world,v=w.waves;v.number--;const ok=window.__s.forceEvent(w,"car_alarm");v.number++;v.queued=0;return ok})()`))) throw new Error("no event");
    await p.waitForTimeout(1500);
    // beside the armed car, on its open side
    console.log("event", await p.evaluate(`(()=>{const g=${G},w=g.host.world,m=window.__me,c=w.special.carAlarm;if(!c.car)return "no car";const x=(c.minX+c.maxX)/2,y=c.maxY+1.2;m.x=m.prevX=x-3;m.y=m.prevY=y;const z=w.zombies,i=window.__id;clearInterval(window.__pin);window.__pin=setInterval(()=>{z.x[i]=z.prevX[i]=x-0.6;z.y[i]=z.prevY[i]=y},2);return c.car+" "+x+","+y})()`));
    await p.waitForTimeout(2500); await still("397-amber", `true`);
  });
  await only("blackout", async () => {
    await build([["floodlight", 2.5, -1.2], ["auto_turret", 1.6, 1.2]]);
    await p.evaluate(`(()=>{const w=${G}.host.world;w.decay.stage=5;w.debug.blackoutPct=20;setInterval(()=>{w.lights.blackoutPct=20},8)})()`);
    await set(0, 16, 0, true); await p.waitForTimeout(1800);
    await still("396-blackout-before", `lv(0)===1`);
    await p.evaluate(`window.__k=.3`);
    for (const v of [0, 1, 2]) { await set(v, 4.2, -0.4, true); await still("396-blackout-off-" + "abc"[v], `lv(0)===0&&v.drawn.flashes===0&&v.drawn.rings>0`); }
    await p.evaluate(`clearInterval(window.__pin);window.__s.killZombie(${G}.host.world,window.__id,window.__me.id,"pistol")`);
    await still("396-blackout-back", `B.every(b=>!b.off)&&lv(0)===1`);
  });
}));
await b.close(); await s.close(); process.exit(0);
