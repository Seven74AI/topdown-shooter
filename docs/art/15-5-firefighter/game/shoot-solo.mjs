// Story 15.5: the Firefighter in the real game, solo, two sizes.   node docs/art/15-5-firefighter/game/shoot-solo.mjs <outDir> [844|568] [scene] ["&fx=low"]
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { RECORD, TAKE } from "./mist-peak.mjs";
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
  await p.goto(s.resolvedUrls.local[0] + "?cast=firefighter@2&seed=5" + (["jet", "boss", "peak"].includes(SCENE) ? "&loadout=flamethrower" : "") + MORE);
  if (!["jet", "boss", "peak"].includes(SCENE)) await p.waitForSelector("#start-name", { timeout: 60000 }); // `loadout` starts at once
  await p.addStyleTag({ content: ".dev-gear,.dev-cheats{display:none!important}" });
  if (!["jet", "boss", "peak"].includes(SCENE)) await p.evaluate(`[...document.querySelectorAll("button")].find(b=>/solo/i.test(b.textContent)).click()`);
  await p.waitForFunction(`(()=>{const g=window.__game?.scene.getScene("Game");return g&& g.host&&g.host.world.cast.drawn&&g.host.world.bodies.placed})()`, null, { timeout: 60000 });
  // a slow machine draws few frames: the game's time runs at __k of the clock, at most 50 ms a frame
  await p.evaluate(`(()=>{const w=${G}.host.world;w.debug.godMode=true;w.twists.byWave.fill(0);w.special.count=0;w.run.buildTicksLeft=1e5;w.waves.number=0;const l=window.__game.loop,cb=l.callback;let t=0;window.__k=1;l.callback=(a,d)=>{const q=Math.min(50,d*window.__k);t=Math.max(t,0)+q;cb(t,q)};})()`);
  await p.waitForFunction(`window.__charBake?.doneMs>0`, null, { timeout: 120000 });
  /** Stops the game on the first drawn frame for which `cond` holds, takes the still and goes on; `act` runs once it is watched. */
  const still = async (name, cond, act = "") => {
    const r = await p.evaluate(`new Promise((r)=>{const g=window.__game,e=setTimeout(()=>{g.events.off("postrender",f);r("NEVER")},12000);const f=()=>{const w=${G}.host.world,z=w.zombies,id=window.__id,v=${G}.firefighterView;if(${cond}){g.events.off("postrender",f);clearTimeout(e);g.loop.sleep();r("ok")}};g.events.on("postrender",f);${act}})`);
    await p.screenshot({ path: `${OUT}/${name}-${w}.png` });
    await p.evaluate(`window.__game.loop.wake()`);
    console.log(name, w, r);
  };
  const only = async (name, f) => { if (SCENE ? name !== SCENE : ["jet", "boss", "peak"].includes(name)) return; /* those start with a flamethrower: on their own */ try { await f(); } catch (e) { console.log(name, w, "FAILED", e.message.slice(0, 200)); } };
  await p.evaluate(`${G}.host.world.waves.number=1`);
  await only("card", () => still("380-card", `${G}.hudModel.cardType==="firefighter"&&${G}.hudModel.cardAgeMs>=1500`));
  await p.evaluate(`(async()=>{window.__s=await import("/@fs${ROOT}/packages/shared/src/index.ts");const w=${G}.host.world;w.run.buildTicksLeft=1;const f=()=>{if(w.run.phase==="wave"){w.waves.pending=0;}else setTimeout(f,4)};f()})()`);
  await p.waitForFunction(`${G}.host.world.run.phase==="wave"&&window.__s`);
  /** A clean street: no zombie, then a Firefighter of look \`v\` at (dx, dy) from me; \`w.waves.paused\` stops the spawns (and the decay's fires). */
  const set = (v, dx, dy, paused = true) => p.evaluate(`(()=>{const S=window.__s,w=${G}.host.world,z=w.zombies,me=[...w.players.values()][0];window.__me=me;
    for(const i of [...z.aliveIds.slice(0,z.aliveCount)])S.killZombie(w,i,null,"cheat");w.waves.paused=${paused};
    let id=-1;for(let k=0;k<60;k++){id=S.spawnZombie(w,"firefighter",me.x+${dx},me.y+${dy},true);if((id*7+z.generation[id])%3===${v})break;z.x[id]=-50;S.killZombie(w,id,null,"cheat");id=-1}
    window.__id=id;return id})()`);
  /** Burning Walkers at offsets from the Firefighter. */
  const burnNow = (list) => `(()=>{const S=window.__s,w=${G}.host.world,z=w.zombies,f=window.__id;for(const [x,y] of ${JSON.stringify(list)}){const o=S.spawnZombie(w,"walker",z.x[f]+x,z.y[f]+y,true);S.igniteZombie?S.igniteZombie(w,o):0;z.igniteTicks[o]=200}})()`;
  const burn = (list) => p.evaluate(burnNow(list));
  await p.waitForTimeout(1500);
  await only("walks", async () => { for (const v of [0, 1, 2]) { await set(v, 4.5, 0.6); await p.waitForTimeout(900); await still("381-walks-" + "abc"[v], `id>=0&&Math.hypot(z.x[id]-window.__me.x,z.y[id]-window.__me.y)<3.9`); } });
  await only("mist", async () => {
    await p.evaluate(`window.__k=.5`);
    await set(0, 4, 0.4); await burn([[-1.6, -1.2], [-2, 1], [1.5, 1.8], [3.9, -1.5]]);
    await still("382-goes-out", `v.fireNear(id)`);
    await still("382-rolls-out", `v.slots.some(m=>m.id===id&&m.t>.15)`);
    await still("382-mist", `v.slots.some(m=>m.id===id&&m.t>1)`);
  });
  await only("jet", async () => {
    await p.evaluate(`window.__k=.35`);
    await set(1, 6, 0);
    const cdp = await p.context().newCDPSession(p), q = { x: w * 0.8, y: h * 0.62, id: 7 };
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [q] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ ...q, x: q.x + 55 }] });
    await still("383-jet-cut", `v.cold.jet[0]===1&&(window.__j=(window.__j??0)+1)>12`);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  });
  // The Behemoth stands behind the cold air: no flame reaches it, and it loses nothing.
  await only("boss", async () => {
    await p.evaluate(`window.__k=.35`);
    await set(1, 4.3, 1.6);
await p.waitForFunction(`${G}.hudModel.cardType!==""`, null, { timeout: 9000 }).catch(() => {});
    await p.evaluate(`${G}.hudModel.cardTapped=true`);
    await p.evaluate(`(()=>{const w=${G}.host.world,B=w.boss,m=window.__me,f=window.__id,z=w.zombies,X=m.x,Y=m.y;B.state=2;B.hp=B.maxHp=1e4;B.facing=Math.PI;window.__hp=B.hp;window.__pin=()=>{B.state=2;B.gapTicks=99;B.attack.live=false;m.x=m.prevX=X;m.y=m.prevY=Y;B.x=X+6.2;B.y=Y+.2;z.x[f]=z.prevX[f]=X+4.3;z.y[f]=z.prevY[f]=Y+1.6};setInterval(window.__pin,3)})()`);
    const cdp = await p.context().newCDPSession(p), q = { x: w * 0.8, y: h * 0.62, id: 7 };
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [q] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ ...q, x: q.x + 55 }] });
    await still("383-jet-boss", `v.cold.jet[0]===1&&(window.__j=(window.__j??0)+1)>40`);
    console.log("boss lost", await p.evaluate(`window.__hp-${G}.host.world.boss.hp`));
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  });
  await only("molotov", async () => {
    await p.evaluate(`window.__k=.5`);
    await set(2, 7.6, 0.3, false);
    const throwIt = `(()=>{const S=window.__s,w=${G}.host.world,m=window.__me;w.waves.spawnTimerTicks=1e6;S.igniteMolotov(w,S.consumableIndex(w.balance,"molotovs"),m.x+1.6,m.y+.3,m.id,1,0)})()`;
    await still("384-molotov-burns", `${G}.molotovView.fires.live.some(q=>q.k>.9)`, throwIt);
    await still("384-molotov-dies", `${G}.molotovView.fires.live.some(q=>q.fadeS===0.5)`);
    await still("384-molotov-out", `${G}.molotovView.fires.live.length===0`);
  });
  await only("car", async () => {
    await p.evaluate(`(()=>{const S=window.__s,w=${G}.host.world,m=[...w.players.values()][0];w.waves.paused=false;w.decay.stage=3;S.applyDecayStage(w,3,65535,0);const f=w.decay.fires[0];window.__f=f;m.x=f.x-5.5;m.y=f.y+1.5;w.waves.spawnTimerTicks=1e6;})()`);
    await p.waitForTimeout(1500);
    await still("385-car-burns", `w.decay.fires.length>0`);
    await p.evaluate(`window.__k=.5`);
    await set(0, -6, 0, false);
    await still("385-car-dies", `${G}.cityView.fireView.levelAt(window.__f.x,window.__f.y)<.7`, `(()=>{const w=${G}.host.world,z=w.zombies,f=window.__f,i=window.__id;z.x[i]=z.prevX[i]=f.x-2.9;z.y[i]=z.prevY[i]=f.y+2.6})()`);
    await still("385-car-out", `(()=>{let n=0;${G}.cityView.fireView.forEachFading(()=>n++);return n===0&&v.slots.some(m=>m.t>2)})()`);
  });
  // The mist's thickness at every moment, for everything that brings it out (numbers, and a still of two that overlap).
  await only("peak", async () => {
    await p.evaluate(RECORD);
    const said = async (what) => { await p.waitForTimeout(400); console.log(what, w, JSON.stringify(await p.evaluate(TAKE))); };
    const old = () => p.waitForFunction(`${G}.firefighterView.slots.some(m=>m.alive&&m.t>1.6)`, null, { timeout: 15000 }).catch(() => console.log("NO MIST"));
    const clear = async () => { await p.evaluate(`(()=>{const w=${G}.host.world;for(const i of [...w.zombies.aliveIds.slice(0,w.zombies.aliveCount)])window.__s.killZombie(w,i,null,"cheat")})()`); await p.waitForTimeout(1500); await p.evaluate(TAKE); };
    await p.evaluate(`window.__k=.6`);
    await clear(); await set(0, 5, 0.4); await burn([[1, 1]]); await old(); await said("burning zombie");
    // what who joins later has: a new view that knows nothing of him, while fire is near
    await p.evaluate(`(()=>{const v=${G}.firefighterView;v.rolled.fill(-1);for(const m of v.slots)m.id=-1;${TAKE};${burnNow([[1, 1]])}})()`); await old(); await said("who joins later");
    await clear(); await set(1, 6, 0);
    const cdp = await p.context().newCDPSession(p), q = { x: w * 0.8, y: h * 0.62, id: 7 };
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [q] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ ...q, x: q.x + 55 }] });
    await old(); await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await said("jet");
    await clear(); await set(2, 7.6, 0.3, false);
    await p.evaluate(`(()=>{const S=window.__s,w=${G}.host.world,m=window.__me;w.waves.spawnTimerTicks=1e6;S.igniteMolotov(w,S.consumableIndex(w.balance,"molotovs"),m.x+2.6,m.y+.3,m.id,1,0)})()`);
    await old(); await said("molotov");
    await clear(); await set(0, 5, 0.4);
    await p.evaluate(`(()=>{const w=${G}.host.world,z=w.zombies,i=window.__id;window.__s.spawnZombie(w,"firefighter",z.x[i]+1,z.y[i]+.2,true)})()`);
    await still("382-two-roll-out", `v.slots.filter(m=>m.alive&&m.t>.3).length===2`, burnNow([[0.5, 1]]));
    await still("382-two-mist", `v.slots.filter(m=>m.alive&&m.t>1.2).length===2`); await old(); await said("two, 1 m apart, together");
    await clear();
    await p.evaluate(`(()=>{const S=window.__s,w=${G}.host.world,m=[...w.players.values()][0];w.waves.paused=false;w.decay.stage=3;S.applyDecayStage(w,3,65535,0);const f=w.decay.fires[0];window.__f=f;m.x=f.x-5.5;m.y=f.y+1.5;w.waves.spawnTimerTicks=1e6})()`);
    await set(0, 5.5 - 2.9, 1.1, false); await old(); await said("burning car");
  });
  await only("strike", async () => {
    await p.evaluate(`(()=>{window.__k=.3;const w=${G}.host.world;w.debug.godMode=false;setInterval(()=>{for(const m of w.players.values())m.hp=100},20)})()`);
    for (const v of [0, 1, 2]) { await set(v, 0.62, 0.1); await still("386-backhand-out-" + "abc"[v], `[${G}.zombieView.top[id],${G}.zombieView.images[id]].some((q,k)=>q?.visible&&(k||q.alpha>.5)&&q.frame.name.includes("strike2"))`); await still("386-backhand-" + "abc"[v], `(${G}.zombieView.images[id]?.frame.name??"").includes("strike3")`); }
  });
  await only("dies", async () => {
    for (const v of [0, 1, 2]) {
      await p.evaluate(`window.__k=1`);
      await set(v, 3, 0.3); await burn([[1, 1]]); await p.waitForTimeout(1300);
      await p.evaluate(`window.__k=.3;window.__s.applyZombieDamage(${G}.host.world,window.__id,1e6,1,0,0,window.__me.id,"pistol");window.__t0=${G}.time.now`);
      await still("387-dies-" + "abc"[v], `${G}.time.now-window.__t0>330`);
      await still("387-lies-" + "abc"[v], `${G}.time.now-window.__t0>700`);
    }
  });
  await only("blackout", async () => {
    await p.evaluate(`(()=>{const w=${G}.host.world;w.decay.stage=5;w.debug.blackoutPct=20;setInterval(()=>{w.lights.blackoutPct=20},8)})()`);
    for (const v of [0, 1, 2]) {
      await set(v, 4.6, 0.4);
      await still("388-blackout-" + "abc"[v], `Math.hypot(z.x[id]-window.__me.x,z.y[id]-window.__me.y)<2.7`, burnNow([[3.05, 0.2]]));
    }
  });
}));
await b.close(); await s.close(); process.exit(0);
