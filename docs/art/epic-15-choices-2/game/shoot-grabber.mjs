// Choice 27 B: the Grabber's walk in the real game, solo, two sizes, always in the same pictures; and what his bake costs.
//   node docs/art/epic-15-choices-2/game/shoot-grabber.mjs <outDir> <name> [checkout]     (name: before | after)
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const [, , OUT, NAME, AT] = process.argv, ROOT = AT ?? fileURLToPath(new URL("../../../../", import.meta.url)).replace(/\/$/, "");
const req = createRequire(ROOT + "/package.json");
const { createServer } = await import(req.resolve("vite").replace(/index\.cjs$/, "dist/node/index.js"));
const s = await createServer({ root: ROOT + "/apps/client", configFile: ROOT + "/apps/client/vite.config.ts", logLevel: "silent", cacheDir: OUT + "/.vite-g", server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false, fs: { strict: false } } });
await s.listen();
const b = await req("playwright").chromium.launch();
const G = `window.__game.scene.getScene("Game")`;
for (const [w, h] of [[844, 390], [568, 320]]) {
  const p = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true })).newPage();
  p.on("pageerror", (e) => console.log("PAGE ERROR", w, e.message));
  await p.goto(s.resolvedUrls.local[0] + "?cast=grabber@2&seed=5");
  await p.waitForSelector("#start-name", { timeout: 90000 });
  await p.addStyleTag({ content: ".dev-gear,.dev-cheats{display:none!important}" });
  await p.evaluate(`[...document.querySelectorAll("button")].find(b=>/solo/i.test(b.textContent)).click()`);
  await p.waitForFunction(`(()=>{const g=window.__game?.scene.getScene("Game");return g&&g.host&&g.host.world.cast.drawn})()`, null, { timeout: 60000 });
  await p.evaluate(`(()=>{const w=${G}.host.world;w.debug.godMode=true;w.twists.byWave.fill(0);w.special.count=0;w.run.buildTicksLeft=1e5;w.waves.number=1})()`);
  await p.waitForFunction(`window.__charBake?.doneMs>0`, null, { timeout: 150000 });
  console.log(NAME, w, await p.evaluate(`(()=>{const c=window.__charBake,m=(n)=>+(n/1048576).toFixed(2);return JSON.stringify({sheetsMB:m(c.sheetBytes),keptMB:m(c.keptBytes),pictures:c.landed,bakeS:+((c.doneMs-c.startMs)/1000).toFixed(1),maxLandMs:+c.maxLandMs.toFixed(1),maxSheetMs:+c.maxSheetMs.toFixed(1)})})()`));
  await p.evaluate(`(async()=>{window.__s=await import("/@fs${ROOT}/packages/shared/src/index.ts");const w=${G}.host.world;w.run.buildTicksLeft=1;const f=()=>{if(w.run.phase==="wave"){w.waves.pending=0;w.waves.paused=true}else setTimeout(f,4)};f()})()`);
  await p.waitForFunction(`${G}.host.world.run.phase==="wave"&&window.__s`);
  await p.evaluate(`setInterval(()=>{const m=${G}.hudModel;if(m.cardType)m.cardTapped=true},100)`);
  for (const v of [0, 1]) for (const k of [0, 4]) {
    const r = await p.evaluate(`(async()=>{const S=window.__s,g=${G},w=g.host.world,z=w.zombies,me=[...w.players.values()][0];clearInterval(window.__pin);
      for(const i of [...z.aliveIds.slice(0,z.aliveCount)]){z.x[i]=z.prevX[i]=-50;S.killZombie(w,i,null,"cheat")}
      let id=-1;for(let n=0;n<80;n++){id=S.spawnZombie(w,"grabber",me.x+3.4,me.y+0.7,true);if((id*7+z.generation[id])%2===${v})break;z.x[id]=-50;S.killZombie(w,id,null,"cheat");id=-1}
      if(id<0)return "none";z.hp[id]=1e6;const X=z.x[id],Y=z.y[id];
      const pin=()=>{z.x[id]=z.prevX[id]=X;z.y[id]=z.prevY[id]=Y;const zv=g.zombieView;zv.walkPhase[id]=${k}/10+0.0001;zv.lastAngle[id]=Math.atan2(me.y-Y,me.x-X)};
      window.__pin=setInterval(pin,2);const l=window.__game.events;if(window.__f)l.off("prestep",window.__f);window.__f=pin;l.on("prestep",pin);
      await new Promise(r=>setTimeout(r,900));window.__game.loop.sleep();
      const i=g.zombieView.images[id];return i.texture.key+" "+i.frame.name+" "+i.frame.realWidth+" "+i.frame.cutWidth+"x"+i.frame.cutHeight+" zoom "+g.cameras.main.zoom.toFixed(1)+" at "+((i.x-g.cameras.main.worldView.x)*g.cameras.main.zoom/2).toFixed(0)+","+((i.y-g.cameras.main.worldView.y)*g.cameras.main.zoom/2).toFixed(0)})()`);
    await p.screenshot({ path: `${OUT}/420-walk-${"bc"[v]}${k}-${NAME}-${w}.png` });
    await p.evaluate(`window.__game.loop.wake()`);
    console.log(NAME, w, v, k, r);
  }
  await p.close();
}
await b.close(); await s.close(); process.exit(0);
