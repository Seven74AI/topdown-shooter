// The icon above a machine a Lineman switched off: three proposals laid over the REAL game (nothing of them is in it).
//   node docs/art/epic-15-choices-2/game/shoot-icons.mjs <outDir> <844|568> [still|go]     (one part at a time: under a minute each)
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const OUT = process.argv[2], w = Number(process.argv[3]), h = w === 844 ? 390 : 320, ROOT = fileURLToPath(new URL("../../../../", import.meta.url)).replace(/\/$/, "");
const req = createRequire(ROOT + "/package.json");
const { createServer } = await import(req.resolve("vite").replace(/index\.cjs$/, "dist/node/index.js"));
const s = await createServer({ root: ROOT + "/apps/client", configFile: ROOT + "/apps/client/vite.config.ts", logLevel: "silent", cacheDir: OUT + "/.vite-i" + w, server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false, fs: { strict: false } } });
await s.listen();
const b = await req("playwright").chromium.launch(), G = `window.__game.scene.getScene("Game")`;
const p = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true })).newPage();
p.on("pageerror", (e) => console.log("PAGE ERROR", w, e.message));
await p.goto(s.resolvedUrls.local[0] + "?cast=lineman@2&seed=5");
await p.waitForSelector("#start-name", { timeout: 60000 });
await p.addStyleTag({ content: ".dev-gear,.dev-cheats{display:none!important}" });
await p.evaluate(`[...document.querySelectorAll("button")].find(b=>/solo/i.test(b.textContent)).click()`);
await p.waitForFunction(`(()=>{const g=window.__game?.scene.getScene("Game");return g&&g.host&&g.host.world.cast.drawn&&g.host.world.bodies.placed})()`, null, { timeout: 60000 });
await p.evaluate(`(()=>{const w=${G}.host.world;w.debug.godMode=true;w.twists.byWave.fill(0);w.special.count=0;w.run.buildTicksLeft=1e5;w.waves.number=1;const l=window.__game.loop,cb=l.callback;let t=0;window.__k=1;l.callback=(a,d)=>{const q=Math.min(50,d*window.__k);t+=q;cb(t,q)}})()`);
await p.waitForFunction(`window.__charBake?.doneMs>0`, null, { timeout: 150000 });
await p.evaluate(`(async()=>{window.__s=await import("/@fs${ROOT}/packages/shared/src/index.ts");const w=${G}.host.world;w.run.buildTicksLeft=1;const f=()=>{if(w.run.phase==="wave"){w.waves.queued=0;w.waves.paused=true}else setTimeout(f,4)};f()})()`);
await p.waitForFunction(`${G}.host.world.run.phase==="wave"&&window.__s`);
await p.evaluate(`setInterval(()=>{const m=${G}.hudModel;if(m.cardType)m.cardTapped=true},100)`);
// the icons: badge under the glyph, above the dark; over a turret's health bar when it shows one. In as the last light is gone, out as it comes back.
await p.evaluate(`(async()=>{const I=await import("/@fs${ROOT}/docs/art/epic-15-choices-2/src/icons.ts"),g=${G},T=g.textures;T.addCanvas("ic_badge",I.badge());for(const k of I.ICONS)T.addCanvas("ic_"+k.code,k.draw());
  window.__code="C";window.__lamps=false;const pool=[];
  g.events.on("postupdate",()=>{const W=g.host.world,P=g.linemanView.power;let n=0;for(const b of W.buildings.list){const e=P.all.get(b.id);if(!e||(!window.__lamps&&!/turret/.test(b.type)))continue;const t=P.clock-e.at,pop=e.off?Math.min(1,Math.max(0,(t-0.28)/0.12)):1,a=e.off?pop:Math.max(0,1-t/0.15);if(a<=0||window.__code==="0")continue;
    const o=pool[n]??=[g.add.image(0,0,"ic_badge").setDepth(11.767),g.add.image(0,0,"ic_C").setDepth(11.7675)];n++;const x=(b.minX+b.maxX)/2,y=(b.minY+b.maxY)/2-(b.hp<b.maxHp&&/turret/.test(b.type)?1.24:0.92),z=0.56*1.12*(0.6+0.4*pop);
    o[0].setPosition(x,y).setDisplaySize(z,z).setAlpha(a).setVisible(true);o[1].setTexture("ic_"+window.__code).setPosition(x,y).setDisplaySize(z,z).setAlpha(a).setVisible(true)}
    for(let i=n;i<pool.length;i++)pool[i].forEach(q=>q.setVisible(false))})})()`);
const build = async (list) => {
  await p.evaluate(`(()=>{const S=window.__s,w=${G}.host.world,m=[...w.players.values()][0];window.__me=m;for(const b of [...w.buildings.list])S.removeBuilding(w,b.id);
    window.__b=${JSON.stringify(list)}.map(([type,dx,dy,hp])=>{const b=S.addBuildingAt(w,{id:w.buildings.nextId,type,ownerId:m.id,gx:Math.round((m.x+dx)*2),gy:Math.round((m.y+dy)*2),rot:0,hp:1e4});if(b)b.hp=Math.round(b.maxHp*(hp??1));return b});if(window.__b.some(b=>!b))throw new Error("not built "+window.__b.map(b=>!!b))})()`);
  await p.waitForFunction(`(()=>{const v=${G}.turretView;return v.n>0&&v.slots.slice(0,v.n).every((s)=>s.imgs[0]?.visible&&s.imgs.every((i)=>!i||!i.visible||i.texture.key!=="turret_plain"))})()`, null, { timeout: 60000 });
};
const lineman = (dx, dy) => p.evaluate(`(()=>{const S=window.__s,w=${G}.host.world,z=w.zombies,m=window.__me;clearInterval(window.__pin);for(const i of [...z.aliveIds.slice(0,z.aliveCount)])S.killZombie(w,i,null,"cheat");const id=S.spawnZombie(w,"lineman",m.x+${dx},m.y+${dy},true);z.hp[id]=1e6;window.__id=id;const X=z.x[id],Y=z.y[id];window.__pin=setInterval(()=>{z.x[id]=z.prevX[id]=X;z.y[id]=z.prevY[id]=Y},2)})()`);
const until = (c) => p.waitForFunction(`(()=>{const v=${G}.linemanView,P=v.power,B=window.__b,e=(i)=>P.all.get(B[i].id),since=(i)=>P.clock-e(i).at;return ${c}})()`, null, { timeout: 20000 });
const shot = async (name) => { await p.evaluate(`window.__game.loop.sleep()`); await p.screenshot({ path: `${OUT}/${name}-${w}.png` }); await p.evaluate(`window.__game.loop.wake()`); };
const PAIR = [["auto_turret", 1.5, -1], ["smart_turret", 2.5, -1], ["smart_turret", 1.5, 1.6, 0.55], ["auto_turret", 2.5, 1.6, 0.4]];
const LAMP = [["floodlight", -1.2, 0.4]];
const PART = process.argv[4] ?? "";
if (PART !== "go") for (const lit of [true, false]) {
  await build([...PAIR, ...(lit ? LAMP : [])]); await lineman(4.9, 0.3);
  await until(`[0,1,2,3].every(i=>e(i)?.off&&since(i)>0.6)${lit ? "&&B[4].off===null" : ""}`);
  for (const dark of [false, true]) {
    await p.evaluate(`(()=>{const w=${G}.host.world;w.decay.stage=${dark ? 5 : 1};w.debug.blackoutPct=${dark ? 20 : 0};clearInterval(window.__bl);window.__bl=setInterval(()=>{w.lights.blackoutPct=${dark ? 20 : 0}},8)})()`);
    await p.waitForTimeout(2200);
    for (const code of ["A", "B", "C", "0"]) { await p.evaluate(`window.__code="${code}"`); await p.waitForTimeout(130); await shot(`icon-${dark ? "blackout" : "day"}-${lit ? "lit" : "unlit"}-${code}`); }
  }
}
// every machine he switches off, the lamp too
if (PART !== "go") {
await p.evaluate(`(()=>{const w=${G}.host.world;clearInterval(window.__bl);w.decay.stage=3;w.debug.blackoutPct=0;w.lights.blackoutPct=0;window.__lamps=true})()`);
await build([["auto_turret", 1.5, -1], ["floodlight", 2.8, -1], ["smart_turret", 1.5, 1.6], ["floodlight", 2.8, 1.6, 0.5]]); await until(`[0,1,2,3].every(i=>e(i)?.off&&since(i)>0.6)`); await p.waitForTimeout(1500);
for (const code of ["A", "B", "C"]) { await p.evaluate(`window.__code="${code}"`); await p.waitForTimeout(130); await shot(`icon-lamps-${code}`); }
}
// how it comes and goes: in slow motion, each still at its own moment
if (PART !== "still") {
await p.evaluate(`window.__lamps=false`);
await build([["auto_turret", 1.5, -1], ["smart_turret", 2.5, -1]]); await p.evaluate(`clearInterval(window.__pin);window.__s.killZombie(${G}.host.world,window.__id,null,"cheat")`); await p.waitForTimeout(2600);
for (const code of ["C"]) { // the same for all three
  await p.evaluate(`window.__k=1;window.__code="${code}"`); await until(`[0,1].every(i=>!e(i)?.off&&since(i)>0.8)`);
  await p.evaluate(`window.__k=.12`); await lineman(4.9, 0.3);
  await shot(`icon-go-${code}-0`);
  for (const t of [0.1, 0.31, 0.36, 0.6]) { await until(`e(0).off&&since(0)>=${t}`); await shot(`icon-go-${code}-${t}`); }
  await p.evaluate(`window.__k=1;clearInterval(window.__pin);window.__s.killZombie(${G}.host.world,window.__id,window.__me.id,"pistol")`); await p.waitForTimeout(1500); await p.evaluate(`window.__k=.12`);
  for (const t of [0.02, 0.09, 0.3]) { await until(`!e(0).off&&since(0)>=${t}`); await shot(`icon-back-${code}-${t}`); }
}
}
console.log(w, "done", await p.evaluate(`${G}.cameras.main.zoom`));
await b.close(); await s.close(); process.exit(0);
