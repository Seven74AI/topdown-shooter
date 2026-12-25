// The icon over a machine a Lineman switched off (36B, 37A), as the GAME draws it; "picked" is the still the designer picked (422 B) at the same places.
//   node docs/art/epic-15-choices-2/game/shoot-no-power.mjs <outDir> <844|568> <still|go|low|stack>     (one part at a time: about a minute each)
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const OUT = process.argv[2], w = Number(process.argv[3]), h = w === 844 ? 390 : 320, PART = process.argv[4], ROOT = fileURLToPath(new URL("../../../../", import.meta.url)).replace(/\/$/, "");
const req = createRequire(ROOT + "/package.json");
const { createServer } = await import(req.resolve("vite").replace(/index\.cjs$/, "dist/node/index.js"));
const s = await createServer({ root: ROOT + "/apps/client", configFile: ROOT + "/apps/client/vite.config.ts", logLevel: "silent", cacheDir: `${OUT}/.vite-${w}-${PART}`, server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false, fs: { strict: false } } });
await s.listen();
const b = await req("playwright").chromium.launch(), G = `window.__game.scene.getScene("Game")`;
const p = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true })).newPage();
p.on("pageerror", (e) => console.log("PAGE ERROR", w, e.message));
await p.goto(s.resolvedUrls.local[0] + "?cast=lineman@2&seed=5" + (PART === "low" ? "&fx=low" : ""));
await p.waitForSelector("#start-name", { timeout: 60000 });
await p.addStyleTag({ content: ".dev-gear,.dev-cheats{display:none!important}" });
await p.evaluate(`[...document.querySelectorAll("button")].find(b=>/solo/i.test(b.textContent)).click()`);
await p.waitForFunction(`(()=>{const g=window.__game?.scene.getScene("Game");return g&&g.host&&g.host.world.cast.drawn&&g.host.world.bodies.placed})()`, null, { timeout: 60000 });
await p.evaluate(`(()=>{const w=${G}.host.world;w.debug.godMode=true;w.twists.byWave.fill(0);w.special.count=0;w.run.buildTicksLeft=1e5;w.waves.number=1;const l=window.__game.loop,cb=l.callback;let t=0;window.__k=1;l.callback=(a,d)=>{const q=Math.min(50,d*window.__k);t+=q;cb(t,q)}})()`);
await p.waitForFunction(`window.__charBake?.doneMs>0`, null, { timeout: 150000 });
await p.evaluate(`(async()=>{window.__s=await import("/@fs${ROOT}/packages/shared/src/index.ts");const w=${G}.host.world;w.run.buildTicksLeft=1;const f=()=>{if(w.run.phase==="wave"){w.waves.queued=0;w.waves.paused=true}else setTimeout(f,4)};f()})()`);
await p.waitForFunction(`${G}.host.world.run.phase==="wave"&&window.__s`);
await p.evaluate(`setInterval(()=>{const m=${G}.hudModel;if(m.cardType)m.cardTapped=true},100)`);
await p.evaluate(`(async()=>{const I=await import("/@fs${ROOT}/docs/art/epic-15-choices-2/src/icons.ts"),g=${G},c=I.badge();c.getContext("2d").drawImage(I.ICONS[1].draw(),0,0);g.textures.addCanvas("picked_b",c);
  g.events.on("postupdate",()=>{const q=g.linemanView.icons.pool;window.__n=q.live;for(const i of q.images){if(!i.visible)continue;if(window.__old)i.setTexture("picked_b");else if(i.texture.key!=="fx_status")i.setTexture("fx_status","fx_status_nopower_a")}});
  const take=g.linemanView.icons.pool.take.bind(g.linemanView.icons.pool);g.linemanView.icons.pool.take=(f)=>{for(const i of g.linemanView.icons.pool.images)if(i.texture.key!=="fx_status")i.setTexture("fx_status",f);return take(f)}})()`);
const build = async (list) => {
  await p.evaluate(`(()=>{const S=window.__s,w=${G}.host.world,m=[...w.players.values()][0];window.__me=m;for(const b of [...w.buildings.list])S.removeBuilding(w,b.id);
    window.__b=${JSON.stringify(list)}.map(([type,dx,dy,hp])=>{const b=S.addBuildingAt(w,{id:w.buildings.nextId,type,ownerId:m.id,gx:Math.round((m.x+dx)*2),gy:Math.round((m.y+dy)*2),rot:0,hp:1e4});if(b)b.hp=Math.round(b.maxHp*(hp??1));return b});if(window.__b.some(b=>!b))throw new Error("not built "+window.__b.map(b=>!!b))})()`);
  await p.waitForFunction(`(()=>{const v=${G}.turretView;return v.n>0&&v.slots.slice(0,v.n).every((s)=>s.imgs[0]?.visible&&s.imgs.every((i)=>!i||!i.visible||i.texture.key!=="turret_plain"))})()`, null, { timeout: 60000 });
};
const lineman = (dx, dy) => p.evaluate(`(()=>{const S=window.__s,w=${G}.host.world,z=w.zombies,m=window.__me;clearInterval(window.__pin);for(const i of [...z.aliveIds.slice(0,z.aliveCount)])S.killZombie(w,i,null,"cheat");const id=S.spawnZombie(w,"lineman",m.x+${dx},m.y+${dy},true);z.hp[id]=1e6;window.__id=id;const X=z.x[id],Y=z.y[id];window.__pin=setInterval(()=>{z.x[id]=z.prevX[id]=X;z.y[id]=z.prevY[id]=Y},2)})()`);
const until = (c) => p.waitForFunction(`(()=>{const v=${G}.linemanView,P=v.power,B=window.__b,e=(i)=>P.all.get(B[i].id),since=(i)=>P.clock-e(i).at;return ${c}})()`, null, { timeout: 20000 });
const shot = async (name) => { await p.evaluate(`window.__game.loop.sleep()`); await p.screenshot({ path: `${OUT}/np-${name}-${w}.png` }); console.log(name, w, "icons", await p.evaluate("window.__n")); await p.evaluate(`window.__game.loop.wake()`); };
const SET = [["auto_turret", 1.5, -1], ["smart_turret", 2.5, -1], ["floodlight", 3.8, -1], ["smart_turret", 1.5, 1.6, 0.55], ["auto_turret", 2.5, 1.6, 0.4], ["floodlight", 3.8, 1.6, 0.5]];
if (PART === "stack") for (const hp of [1, 0.45]) {
  // three stacks 1 m apart: only the lower one off, only the upper, both; then two side by side, the left one off; lamps, the lower off. Set by hand: no Lineman near
  await build([["auto_turret", 1, -1.5, hp], ["auto_turret", 1, -0.5, hp], ["smart_turret", 2.5, -1.5, hp], ["smart_turret", 2.5, -0.5, hp], ["auto_turret", 4, -1.5, hp], ["smart_turret", 4, -0.5, hp], ["smart_turret", 1, 1, hp], ["auto_turret", 2, 1, hp], ["floodlight", 4, 0.8, hp], ["floodlight", 4, 1.8, hp]]);
  await p.evaluate(`(()=>{clearInterval(window.__off);window.__off=setInterval(()=>{for(const i of [1,2,4,5,6,9])window.__b[i].off={ticks:40,by:-1,gen:0,x:0,y:0}},2)})()`);
  await until("[1,2,4,5,6,9].every(i=>e(i)?.off&&since(i)>0.6)"); await p.waitForTimeout(300); await shot("stack-" + (hp < 1 ? "damaged" : "whole"));
} else if (PART !== "go") for (const lit of PART === "low" ? [false] : [true, false]) {
  await build([...SET, ...(lit ? [["floodlight", -1.2, 0.4]] : [])]); await lineman(4.9, 0.3);
  await until(`[0,1,2,3,4,5].every(i=>e(i)?.off&&since(i)>0.6)${lit ? "&&B[6].off===null" : ""}`);
  for (const dark of [false, true]) {
    await p.evaluate(`(()=>{const w=${G}.host.world;w.decay.stage=${dark ? 5 : 1};w.debug.blackoutPct=${dark ? 20 : 0};clearInterval(window.__bl);window.__bl=setInterval(()=>{w.lights.blackoutPct=${dark ? 20 : 0}},8)})()`);
    await p.waitForTimeout(2200);
    for (const old of PART === "low" ? [false] : [false, true]) { await p.evaluate(`window.__old=${old}`); await p.waitForTimeout(150); await shot(`${PART === "low" ? "low-" : ""}${dark ? "blackout" : "wave"}-${lit ? "lit" : "unlit"}-${old ? "picked" : "game"}`); }
    await p.evaluate(`window.__old=false`);
  }
}
else {
  await build([["auto_turret", 1.5, -1], ["floodlight", 2.8, -1]]); await until(`e(0)&&e(1)`); await p.waitForTimeout(500);
  await p.evaluate(`window.__k=.12`); await lineman(4.9, 0.3); await shot("go-0");
  for (const t of [0.1, 0.31, 0.36, 0.6]) { await until(`e(0).off&&since(0)>=${t}`); await shot(`go-${t}`); }
  await p.evaluate(`window.__k=1;clearInterval(window.__pin);window.__s.killZombie(${G}.host.world,window.__id,window.__me.id,"pistol")`); await p.waitForTimeout(1500); await p.evaluate(`window.__k=.12`);
  for (const t of [0.02, 0.09, 0.3]) { await until(`!e(0).off&&since(0)>=${t}`); await shot(`back-${t}`); }
}
await b.close(); await s.close(); process.exit(0);
