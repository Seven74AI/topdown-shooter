// 35 D, the Stalker's new legs and shorter back in the real game, solo.   node docs/art/epic-15-choices-2/game/shoot-legs.mjs <outDir> <844|568> <name> [scenes, a comma between, or all] [checkout] [more of the address, e.g. "&fx=low"]
// Scenes: card, run, loop (its ten pictures), stand (watched from afar, from close by, the fall, dead), blow (eleven moments, I walk away from it), still (the same, I stand), wall, blackout, switch (the pictures wiped as Android does to an app in the background), mb (memory and bake time)
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const [, , OUT, W, NAME, WHAT = "all", AT, Q = ""] = process.argv, w = Number(W), h = w === 844 ? 390 : 320, ROOT = AT && AT !== "-" ? AT : fileURLToPath(new URL("../../../../", import.meta.url)).replace(/\/$/, "");
const req = createRequire(ROOT + "/package.json"), does = (s) => WHAT === "all" || WHAT.split(",").includes(s);
const { createServer } = await import(req.resolve("vite").replace(/index\.cjs$/, "dist/node/index.js"));
const s = await createServer({ root: ROOT + "/apps/client", configFile: ROOT + "/apps/client/vite.config.ts", logLevel: "silent", cacheDir: `${OUT}/.vite-${NAME}-${w}`, server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false, fs: { strict: false } } });
await s.listen();
const b = await req("playwright").chromium.launch(), G = `window.__game.scene.getScene("Game")`;
const p = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true })).newPage();
p.on("pageerror", (e) => console.log("PAGE ERROR", NAME, w, e.message));
p.on("console", (m) => m.type() === "error" && console.log("CONSOLE", NAME, w, m.text().slice(0, 200)));
await p.goto(s.resolvedUrls.local[0] + "?cast=stalker@2&seed=5" + Q);
await p.waitForSelector("#start-name", { timeout: 90000 });
await p.addStyleTag({ content: ".dev-gear,.dev-cheats{display:none!important}" });
await p.evaluate(`[...document.querySelectorAll("button")].find(b=>/solo/i.test(b.textContent)).click()`);
await p.waitForFunction(`(()=>{const g=window.__game?.scene.getScene("Game");return g&&g.host&&g.host.world.cast.drawn&&g.host.world.bodies.placed})()`, null, { timeout: 60000 });
// a slow machine draws few frames: the game's time runs at __k of the clock, at most 1/60 s a frame (as a phone's)
await p.evaluate(`(()=>{const w=${G}.host.world;w.debug.godMode=true;w.twists.byWave.fill(0);w.special.count=0;w.run.buildTicksLeft=1e5;w.waves.number=0;const l=window.__game.loop,cb=l.callback;let t=0;window.__k=1;window.__max=50;l.callback=(a,d)=>{const q=Math.min(window.__max,d*window.__k);t+=q;cb(t,q)}})()`);
await p.waitForFunction(`window.__charBake?.doneMs>0`, null, { timeout: 150000 });
if (does("mb")) console.log("mb", NAME, w, await p.evaluate(`(()=>{const c=window.__charBake,m=(n)=>+(n/1048576).toFixed(2);return JSON.stringify({sheetsMB:m(c.sheetBytes),keptMB:m(c.keptBytes),pictures:c.landed,bakeS:+((c.doneMs-c.startMs)/1000).toFixed(1),maxLandMs:+c.maxLandMs.toFixed(1),maxSheetMs:+c.maxSheetMs.toFixed(1)})})()`));
/** Stops the game on the first drawn frame for which `cond` holds, takes the still and goes on; tells where it is on the still. */
const still = async (name, cond, wake = true) => {
  const r = await p.evaluate(`new Promise((r)=>{const g=window.__game,e=setTimeout(()=>{g.events.off("postrender",f);r("NEVER")},15000);const f=()=>{const S=${G},w=S.host.world,z=w.zombies,id=window.__id,v=S.zombieView;if(${cond}){g.events.off("postrender",f);clearTimeout(e);g.loop.sleep();const c=S.cameras.main,i=v.images[id],u=v.under?.[id];r(JSON.stringify({x:id===undefined?0:(z.x[id]-c.worldView.x)*c.zoom,y:id===undefined?0:(z.y[id]-c.worldView.y)*c.zoom,zoom:c.zoom,rot:i?.rotation,pic:i?.frame.name,legs:u?.visible?u.frame.name:"",state:z.state[id],eyes:Object.values(S).find(o=>o&&/EyesView/.test(o.constructor?.name))?.drawn,t:v.poses.time(id,1)}))}};g.events.on("postrender",f)})`);
  await p.screenshot({ path: `${OUT}/${name}-${NAME}-${w}.png` });
  if (wake) await p.evaluate(`window.__game.loop.wake()`);
  console.log("STILL", `${name}-${NAME}-${w}`, r);
};
if (does("card")) {
  await p.evaluate(`${G}.host.world.waves.number=1`);
  await still("card", `S.hudModel.cardType==="stalker"&&S.hudModel.cardAgeMs>=1300`); await still("card-stops", `S.hudModel.cardType==="stalker"&&S.hudModel.cardAgeMs>=2300`);
}
await p.evaluate(`(async()=>{window.__s=await import("/@fs${ROOT}/packages/shared/src/index.ts");const w=${G}.host.world;w.waves.number=1;w.run.buildTicksLeft=1;const f=()=>{if(w.run.phase==="wave"){w.waves.pending=0;w.waves.paused=true}else setTimeout(f,4)};f()})()`);
await p.waitForFunction(`${G}.host.world.waves.paused`);
await p.evaluate(`setInterval(()=>{const m=${G}.hudModel;if(m.cardType)m.cardTapped=true},100)`);
/** A clean street, then one Stalker of look `v` at (dx, dy) from me. My aim is held at `__aim` (rad). */
const set = (v, dx, dy, aim) => p.evaluate(`(()=>{const S=window.__s,w=${G}.host.world,z=w.zombies,me=[...w.players.values()][0];window.__me=me;window.__aim=${aim};
  if(!window.__held){window.__held=1;window.__at=[me.x,me.y];for(const [k,q] of [["facingX",Math.cos],["facingY",Math.sin]])Object.defineProperty(me,k,{get:()=>q(window.__aim),set:()=>{},configurable:true,enumerable:true})}
  me.x=window.__at[0];me.y=window.__at[1];for(const i of [...z.aliveIds.slice(0,z.aliveCount)])S.killZombie(w,i,null,"cheat");w.run.phase="wave";w.waves.paused=true;
  let id=-1;for(let k=0;k<60;k++){id=S.spawnZombie(w,"stalker",me.x+${dx},me.y+${dy},true);if((id*7+z.generation[id])%2===${v})break;z.x[id]=-50;S.killZombie(w,id,null,"cheat");id=-1}window.__id=id})()`);
const clear = async () => { await p.evaluate(`(()=>{window.__k=1;window.__max=50;const w=${G}.host.world,z=w.zombies;for(const i of [...z.aliveIds.slice(0,z.aliveCount)])window.__s.killZombie(w,i,null,"cheat")})()`); await p.waitForTimeout(1600); };
const scene = async (name, f) => { if (!does(name)) return; for (const v of [0, 1]) try { await clear(); await f(v, "-" + "AB"[v]); } catch (e) { console.log(name, NAME, w, "FAILED", e.message.slice(0, 200)); } };
await scene("run", async (v, l) => { await p.evaluate(`window.__k=.3;window.__max=17`); await set(v, 5.5, 0.6, Math.PI); await still("run" + l, `z.state[id]<=2&&Math.hypot(z.x[id]-window.__me.x,z.y[id]-window.__me.y)<4`); });
await scene("stand", async (v, l) => {
  await set(v, 4.2, 0.6, 0.14); await p.waitForTimeout(500); await still("far" + l, `z.state[id]===12`);
  await clear(); await set(v, 2, 0.4, 0.2); await p.waitForTimeout(500); await still("near" + l, `z.state[id]===13`);
  await clear(); await set(v, 3.2, 0.5, 0.15); await p.waitForTimeout(700);
  await p.evaluate(`window.__k=.3;window.__s.applyZombieDamage(${G}.host.world,window.__id,1e6,1,0,0,window.__me.id,"pistol");window.__t0=${G}.time.now`);
  await still("falls" + l, `S.time.now-window.__t0>330`); await still("dead" + l, `S.time.now-window.__t0>790`);
});
// one loop of the run, a picture at a time: it runs on the spot
await scene("loop", async (v, l) => {
  await set(v, 2.6, 0.4, Math.PI);
  for (let k = 0; k < 10; k++) {
    await p.evaluate(`(()=>{const g=${G},z=g.host.world.zombies,id=window.__id,me=window.__me;window.__game.events.off("prestep",window.__pin);window.__pin=()=>{if(window.__id!==id)return;z.x[id]=z.prevX[id]=me.x+2.6;z.y[id]=z.prevY[id]=me.y;z.state[id]=1;g.zombieView.walkPhase[id]=${k / 10}+.0001;g.zombieView.lastAngle[id]=Math.PI};window.__game.events.on("prestep",window.__pin);g.host.world.zombies.state[id]=1})()`);
    await still(`loop${l}-${k}`, `/_w${k}$/.test(v.images[id]?.frame.name)&&z.state[id]>0`);
  }
  await p.evaluate(`window.__game.events.off("prestep",window.__pin)`);
});
const TIMES = [0.03, 0.1, 0.17, 0.23, 0.3, 0.37, 0.43, 0.5, 0.57];
for (const [name, key] of [["blow", "a"], ["still", ""]]) await scene(name, async (v, l) => {
  await p.evaluate(`window.__k=.15;window.__max=17`); await set(v, 2.4, 0, Math.PI); if (key) await p.keyboard.down(key);
  await still(`${name}${l}-before`, `z.state[id]<=2&&Math.hypot(z.x[id]-window.__me.x,z.y[id]-window.__me.y)<1.5`);
  for (const t of TIMES) await still(`${name}${l}-${t}`, `(z.state[id]===3||z.state[id]===4)&&v.poses.time(id,1)>=${t}`);
  await still(`${name}${l}-after`, `z.state[id]<=2`);
  if (key) await p.keyboard.up(key);
});
await scene("blackout", async (v, l) => {
  await p.evaluate(`(()=>{const w=${G}.host.world;w.debug.blackoutPct=20;window.__bl??=setInterval(()=>{w.lights.blackoutPct=20},8)})()`);
  await set(v, 3.6, 0.4, 0.1); await p.waitForTimeout(700); await still("blackout-far" + l, `z.state[id]===12`);
  await p.evaluate(`window.__k=.3;window.__max=17;window.__aim=Math.PI`); await still("blackout-run" + l, `z.state[id]<=2&&Math.hypot(z.x[id]-window.__me.x,z.y[id]-window.__me.y)<2.6`); await still("blackout-blow" + l, `(z.state[id]===3||z.state[id]===4)&&v.poses.time(id,1)>.3`);
});
await p.evaluate(`clearInterval(window.__bl);${G}.host.world.debug.blackoutPct=null;${G}.host.world.lights.blackoutPct=0`);
// the pictures of every sheet are gone, as after an app switch on Android; the game must paint them again
await scene("switch", async (v, l) => {
  await set(v, 2, 0.4, 0.2); await p.waitForTimeout(400);
  await p.evaluate(`(()=>{const g=window.__game,t=g.textures;window.__game.loop.sleep();for(const k of t.getTextureKeys())if(/^chars_stalker/.test(k)){const c=t.get(k).source[0].image;c.getContext("2d").clearRect(0,0,c.width,c.height)}const x=g.renderer.gl.getExtension("WEBGL_lose_context");x.loseContext();setTimeout(()=>x.restoreContext(),300)})()`);
  await p.waitForTimeout(1500); await p.evaluate(`window.__game.loop.wake()`); await p.waitForTimeout(6000); await still("switch-near" + l, `z.state[id]===13`);
  await p.evaluate(`window.__k=.15;window.__max=17;window.__aim=Math.PI`); await still("switch-blow" + l, `(z.state[id]===3||z.state[id]===4)&&v.poses.time(id,1)>.3`);
});
await scene("wall", async (v, l) => {
  await set(v, 2.6, 0, Math.PI);
  console.log("wall", await p.evaluate(`(()=>{const S=window.__s,g=${G},w=g.host.world,z=w.zombies,m=window.__me,id=window.__id;if(!w.buildings.list.length)for(const dx of [1,3])S.addBuildingAt(w,{id:w.buildings.nextId,type:"metal_barricade",ownerId:m.id,gx:Math.round((m.x+dx)*2),gy:Math.round((m.y+1.5)*2),rot:0,hp:1e4});const B=w.buildings.list[0],X=(B.minX+B.maxX)/2+.1,Y=B.minY-.4;z.hp[id]=1e6;
    window.__game.events.off("prestep",window.__pin);window.__pin=()=>{if(window.__id!==id)return;z.x[id]=z.prevX[id]=X;z.y[id]=z.prevY[id]=Y;z.state[id]=3;g.zombieView.lastAngle[id]=Math.PI*.98};window.__game.events.on("prestep",window.__pin);return [X,Y]})()`));
  await p.evaluate(`window.__k=.3;window.__max=17`); await still("wall-blow" + l, `v.under?.[id]?.visible`);
  console.log("wall", NAME, w, await p.evaluate(`JSON.stringify([${G}.wallSilhouettes.shown,${G}.wallSilhouettes.sils.filter(s=>s.visible).map(s=>[s.frame.name,s.displayWidth.toFixed(2)])])`));
  await p.evaluate(`window.__game.events.off("prestep",window.__pin)`);
});
await b.close(); await s.close(); process.exit(0);
