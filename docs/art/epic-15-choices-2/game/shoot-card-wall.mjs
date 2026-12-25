// Review of choice 27 B, M1 and M2: the Grabber's new-zombie card and his silhouette behind a wall, before (`frame.width`) and after (`frame.realWidth`), in the real game.
//   node docs/art/epic-15-choices-2/game/shoot-card-wall.mjs <outDir> <844|568>
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const OUT = process.argv[2], w = Number(process.argv[3]), h = w === 844 ? 390 : 320, ROOT = fileURLToPath(new URL("../../../../", import.meta.url)).replace(/\/$/, "");
const req = createRequire(ROOT + "/package.json");
const { createServer } = await import(req.resolve("vite").replace(/index\.cjs$/, "dist/node/index.js"));
const s = await createServer({ root: ROOT + "/apps/client", configFile: ROOT + "/apps/client/vite.config.ts", logLevel: "silent", cacheDir: OUT + "/.vite-c" + w, server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false, fs: { strict: false } } });
await s.listen();
const b = await req("playwright").chromium.launch(), G = `window.__game.scene.getScene("Game")`;
const p = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true })).newPage();
p.on("pageerror", (e) => console.log("PAGE ERROR", w, e.message));
await p.goto(s.resolvedUrls.local[0] + "?cast=grabber@2&seed=5"); await p.waitForSelector("#start-name", { timeout: 60000 });
await p.addStyleTag({ content: ".dev-gear,.dev-cheats{display:none!important}" });
await p.evaluate(`[...document.querySelectorAll("button")].find(b=>/solo/i.test(b.textContent)).click()`);
await p.waitForFunction(`(()=>{const g=window.__game?.scene.getScene("Game");return g&&g.host&&g.host.world.cast.drawn&&g.host.world.bodies.placed})()`, null, { timeout: 60000 });
await p.evaluate(`(()=>{const w=${G}.host.world;w.debug.godMode=true;w.twists.byWave.fill(0);w.special.count=0;w.run.buildTicksLeft=1e5;w.waves.number=1})()`);
await p.waitForFunction(`window.__charBake?.doneMs>0`, null, { timeout: 150000 });
// "before": the views are told the cut size where the fixed code asks for the whole one
await p.evaluate(`(async()=>{window.__s=await import("/@fs${ROOT}/packages/shared/src/index.ts")})()`);
// the card, from its own code, at the same moments
await p.evaluate(`(()=>{const hud=window.__game.scene.getScene("Hud");window.__card=Object.values(hud).find(o=>o&&o.constructor&&/NewZombieCard/.test(o.constructor.name))})()`);
console.log("card", await p.evaluate(`!!window.__card`));
await p.evaluate(`(()=>{const m=${G}.hudModel,c=window.__card,cut=Object.getPrototypeOf(c).cut;window.__age=1500;
  c.cut=function(img,sheet,frame,...a){img.setTexture(sheet,frame);const f=img.frame;if(!window.__before||!f.trimmed)return cut.call(this,img,sheet,frame,...a);const sd=img.setDisplaySize,real=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(f),"realWidth");const [side]=a;
    Object.defineProperty(f,"realWidth",{get(){return window.__in?f.data.sourceSize.w:f.width},configurable:true});const w1=(k)=>{const o=img[k];img[k]=(...x)=>{window.__in=true;const r=o.apply(img,x);window.__in=false;return r}};for(const k of ["setDisplaySize","setCrop","setTexture"])w1(k);cut.call(this,img,sheet,frame,...a);for(const k of ["setDisplaySize","setCrop","setTexture"])delete img[k];delete f.realWidth};
  const draw=c.draw.bind(c);c.draw=(model,...a)=>{c.shownPic=-2;return draw({...model,cardType:"grabber",cardWave:2,cardAgeMs:window.__age},...a)}})()`);
for (const before of [true, false]) for (const t of [900, 1500]) {
  await p.evaluate(`window.__before=${before};window.__age=${t}`); await p.waitForTimeout(400);
  await p.evaluate(`window.__game.loop.sleep()`); await p.screenshot({ path: `${OUT}/card-${before ? "before" : "after"}-${t}-${w}.png` });
  console.log(w, before, await p.evaluate(`JSON.stringify([window.__card.zombie.frame.name,window.__card.rect,window.__card.zombie.visible])`)); await p.evaluate(`window.__game.loop.wake()`);
}
await p.evaluate(`delete window.__card.draw;delete window.__card.cut`);
// the wall
await p.evaluate(`(()=>{const w=${G}.host.world;w.run.buildTicksLeft=1;const f=()=>{if(w.run.phase==="wave"){w.waves.queued=0;w.waves.paused=true}else setTimeout(f,4)};f()})()`);
await p.waitForFunction(`${G}.host.world.run.phase==="wave"`); await p.evaluate(`setInterval(()=>{const m=${G}.hudModel;if(m.cardType)m.cardTapped=true},100)`);
const r = await p.evaluate(`(async()=>{const S=window.__s,g=${G},w=g.host.world,z=w.zombies,m=[...w.players.values()][0];
  for(const i of [...z.aliveIds.slice(0,z.aliveCount)])S.killZombie(w,i,null,"cheat");
  const at=(dx)=>S.addBuildingAt(w,{id:w.buildings.nextId,type:"metal_barricade",ownerId:m.id,gx:Math.round((m.x+dx)*2),gy:Math.round((m.y+1.5)*2),rot:0,hp:1e4});const bs=[at(1),at(3)].map(b=>b&&[b.minX,b.minY,b.maxX,b.maxY]);
  const B=w.buildings.list[0];const id=S.spawnZombie(w,"grabber",m.x+2.6,m.y,true);z.hp[id]=1e6;const X=(B?(B.minX+B.maxX)/2:m.x+2)+.1,Y=(B?B.minY:m.y)-0.45;
  const pin=()=>{z.x[id]=z.prevX[id]=X;z.y[id]=z.prevY[id]=Y;g.zombieView.walkPhase[id]=.4001;g.zombieView.lastAngle[id]=Math.PI*0.98};window.__pin=setInterval(pin,2);window.__game.events.on("prestep",pin);await new Promise(r=>setTimeout(r,1200));
  return JSON.stringify([bs,X,Y,g.wallSilhouettes.shown,g.zombieView.images[id].frame.name])})()`);
console.log(r);
for (const before of [true, false]) {
  await p.evaluate(`(()=>{const v=${G}.wallSilhouettes;if(${before}){window.__u=v.update;v.update=function(walls,bodies,n,...a){const list=bodies.map((b)=>b&&b.img.frame.trimmed?{...b,img:new Proxy(b.img,{get:(t,k)=>k==="frame"?{name:t.frame.name,realWidth:t.frame.width,realHeight:t.frame.height}:Reflect.get(t,k,t)})}:b);return window.__u.call(this,walls,list,n,...a)}}else delete v.update})()`);
  await p.waitForTimeout(500); await p.evaluate(`window.__game.loop.sleep()`); await p.screenshot({ path: `${OUT}/wall-${before ? "before" : "after"}-${w}.png` });
  console.log(w, before, await p.evaluate(`JSON.stringify([${G}.wallSilhouettes.shown,${G}.wallSilhouettes.sils.map(s=>[s.visible,s._crop.x,s._crop.y,s._crop.width,s._crop.height])])`)); await p.evaluate(`window.__game.loop.wake()`);
}
await b.close(); await s.close(); process.exit(0);
