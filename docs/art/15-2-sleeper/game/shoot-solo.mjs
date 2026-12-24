// Story 15.2: bodies and Sleepers in the real game, solo, two sizes.   node docs/art/15-2-sleeper/game/shoot-solo.mjs <outDir> [844|568]
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const ROOT = fileURLToPath(new URL("../../../../", import.meta.url)).replace(/\/$/, ""), OUT = process.argv[2], ONLY = Number(process.argv[3] ?? 0);
const req = createRequire(ROOT + "/package.json");
const { createServer } = await import(req.resolve("vite").replace(/index\.cjs$/, "dist/node/index.js"));
const pw = req("playwright");
const s = await createServer({ root: ROOT + "/apps/client", configFile: ROOT + "/apps/client/vite.config.ts", logLevel: "error", cacheDir: OUT + "/.vite" + ONLY, server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false, fs: { strict: false } } });
await s.listen();
const b = await pw.chromium.launch();
const G = `window.__game.scene.getScene("Game")`;
await Promise.all([[844, 390], [568, 320]].filter(([w]) => !ONLY || w === ONLY).map(async ([w, h]) => {
  const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = await c.newPage();
  p.on("pageerror", (e) => console.log("PAGE ERROR", w, e.message));
  p.on("console", (m) => m.type() === "error" && console.log("CONSOLE", w, m.text().slice(0, 200)));
  await p.goto(s.resolvedUrls.local[0] + "?cast=sleeper@2&seed=5");
  await p.waitForSelector("#start-name", { timeout: 90000 });
  await p.addStyleTag({ content: ".dev-gear,.dev-cheats{display:none!important}" });
  await p.evaluate(`[...document.querySelectorAll("button")].find(b=>/solo/i.test(b.textContent)).click()`);
  await p.waitForFunction(`(()=>{const g=${G};return g.host&&g.host.world.cast.drawn&&g.host.world.bodies.placed})()`, null, { timeout: 60000 });
  await p.evaluate(`(()=>{const w=${G}.host.world;w.debug.godMode=true;w.twists.byWave.fill(0);w.special.count=0;w.run.buildTicksLeft=1e5;w.waves.number=0;const l=window.__game.loop,cb=l.callback;let t=0;window.__k=1;l.callback=(a,d)=>{t=Math.max(t,0)+d*window.__k;cb(t,d*window.__k)};})()`);
  const snap = async (name) => { await p.evaluate(`window.__game.loop.sleep()`); await p.screenshot({ path: `${OUT}/${name}-${w}.png` }); await p.evaluate(`window.__game.loop.wake()`); console.log(name, w); };
  const T0 = Date.now();
  await p.waitForFunction(`(()=>{const b=window.__charBake;return b&&b.doneMs>0})()`, null, { timeout: 120000 }).catch(() => console.log("bake", w, "not done"));
  console.log("bake", w, Date.now() - T0, "ms", await p.evaluate(`JSON.stringify(window.__charBake)`));
  await p.evaluate(`${G}.host.world.waves.number=1`);
  await p.evaluate(`new Promise(r=>{const g=window.__game,f=()=>{if(${G}.hudModel.cardType==="sleeper"&&${G}.hudModel.cardAgeMs>=2300){g.events.off("postrender",f);g.loop.sleep();r()}};g.events.on("postrender",f)})`);
  await p.screenshot({ path: `${OUT}/card-${w}.png` });
  await p.evaluate(`window.__game.loop.wake()`);
  // The wave lays its Sleepers and holds (nothing else comes). The player stands by the Sleeper and the body nearest to each other.
  await p.evaluate(`(()=>{const w=${G}.host.world;w.run.buildTicksLeft=1;const f=()=>{if(w.run.phase==="wave")w.waves.paused=true;else setTimeout(f,4)};f()})()`);
  await p.waitForFunction(`${G}.host.world.run.phase==="wave"`);
  console.log("pair", await p.evaluate(`(()=>{const w=${G}.host.world,z=w.zombies,b=w.bodies,me=[...w.players.values()][0];
    const place=(id)=>{for(let i=0;i<b.count;i++)if(Math.hypot(b.x[i]-z.x[id],b.y[i]-z.y[id])<.1)return i;return -1};
    const ids=[...z.aliveIds.slice(0,z.aliveCount)].filter(i=>z.state[i]===8),at=ids.map(place);let m=1e9;
    for(let k=0;k<ids.length;k++)for(let i=0;i<b.count;i++){if(at.includes(i))continue;const d=Math.hypot(b.x[i]-b.x[at[k]],b.y[i]-b.y[at[k]]);if(d<m){m=d;window.__pair=[i,at[k]];window.__id=ids[k]}}
    const [a,s]=window.__pair;window.__me=me;window.__stand=(x,y)=>{me.x=me.prevX=x;me.y=me.prevY=y};
    const dx=b.x[s]-b.x[a],dy=b.y[s]-b.y[a],d=Math.hypot(dx,dy),u=Math.sqrt(Math.max(0,3.2*3.2-d*d/4)),spot=()=>window.__stand((b.x[s]+b.x[a])/2-dy/d*u,(b.y[s]+b.y[a])/2+dx/d*u);
    spot();window.__hold=setInterval(()=>{if(!window.__free)spot()},16);return m.toFixed(1)+" m, "+ids.length+" lying"})()`));
  await p.waitForTimeout(1500);
  const frame = `(${G}.bodiesView.bodyAt(window.__pair[1])?.frame.name ?? "")`;
  const until = (cond) => p.evaluate(`new Promise((r,j)=>{const g=window.__game,t=setTimeout(()=>{g.events.off("postrender",f);r("never: "+${frame})},9000);const f=()=>{if(${cond}){g.events.off("postrender",f);clearTimeout(t);g.loop.sleep();r("ok")}};g.events.on("postrender",f)})`);
  const still = async (name, cond) => { console.log(name, await until(cond)); await p.screenshot({ path: `${OUT}/${name}-${w}.png` }); await p.evaluate(`window.__game.loop.wake()`); };
  await still("lying", `/_body$/.test(${frame})`);
  await still("twitch", `/_lie[2-6]$/.test(${frame})`);
  // a real shot over the body and over the Sleeper: the same puff
  const cdp = await c.newCDPSession(p);
  await p.evaluate(`(()=>{const g=${G},f=g.bodyPuff;window.__puffs=0;g.bodyPuff=(...a)=>{window.__puffs++;f(...a)};window.__k=.25})()`);
  for (const [name, i] of [["shot-body", 0], ["shot-sleeper", 1]]) {
    const a = await p.evaluate(`(()=>{const b=${G}.host.world.bodies,i=window.__pair[${i}];window.__puffs=0;return Math.atan2(b.y[i]-window.__me.y,b.x[i]-window.__me.x)})()`);
    const q = { x: w * 0.75, y: h * 0.6 }, t = (dx, dy) => [{ x: q.x + dx, y: q.y + dy, id: 1 }];
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: t(0, 0) });
    const hit = p.evaluate(`new Promise((r)=>{const g=window.__game;let n=-1;const e=setTimeout(()=>{g.events.off("postrender",f);r("no puff")},9000);const f=()=>{if(window.__puffs>0&&n<0)n=3;if(n>0&&--n===0){g.events.off("postrender",f);clearTimeout(e);g.loop.sleep();r("puff")}};g.events.on("postrender",f)})`);
    for (let k = 1; k <= 5; k++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: t(Math.cos(a) * 12 * k, Math.sin(a) * 12 * k) });
    console.log(name, await hit);
    await p.screenshot({ path: `${OUT}/${name}-${w}.png` });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await p.evaluate(`window.__game.loop.wake()`);
    await p.waitForTimeout(900);
  }
  await p.evaluate(`window.__k=1`);
  // stage 5, then its blackout
  await p.evaluate(`import("/@fs${ROOT}/packages/shared/src/index.ts").then(m=>{window.__sh=m;m.changeDecayStage(${G}.host.world,5)})`);
  await p.waitForTimeout(2500);
  await still("stage5", `/_body$/.test(${frame})`);
  await p.evaluate(`(()=>{const w=${G}.host.world;w.debug.blackoutPct=20;w.lights.blackoutPct=20;window.__bl=setInterval(()=>{w.lights.blackoutPct=20},8)})()`);
  await p.waitForTimeout(700);
  await still("blackout", `true`);
  await p.evaluate(`(()=>{clearInterval(window.__bl);${G}.host.world.lights.blackoutPct=0})()`);
  // it gets up
  await p.evaluate(`window.__k=.12`);
  await p.evaluate(`(()=>{const w=${G}.host.world,b=w.bodies,[a,s]=window.__pair;window.__free=true;const x=b.x[s],y=b.y[s];const d=Math.hypot(window.__me.x-x,window.__me.y-y);window.__stand(x+(window.__me.x-x)/d*2.3,y+(window.__me.y-y)/d*2.3)})()`);
  for (const k of [2, 4, 6]) {
    await p.evaluate(`new Promise((r)=>{const g=window.__game,t=setTimeout(()=>{g.events.off("postrender",f);r()},12000);const f=()=>{const v=${G}.zombieView.drawnImage(window.__id);if(v&&/_rise${k}$/.test(v.frame.name)){g.events.off("postrender",f);clearTimeout(t);g.loop.sleep();r()}};g.events.on("postrender",f)})`);
    console.log("rise", k, await p.evaluate(`(()=>{const w=${G}.host.world,z=w.zombies,i=window.__id,b=w.bodies,s=window.__pair[1],v=${G}.zombieView.drawnImage(i);return JSON.stringify({f:v?.frame.name,z:[z.x[i],z.y[i]],drawn:[v?.x,v?.y],place:[b.x[s],b.y[s]],me:[window.__me.x,window.__me.y],stage:w.decay.stage,gen:z.generation[i],ev:w.special.active.kind,state:z.state[i]})})()`));
    await p.screenshot({ path: `${OUT}/rise${k}-${w}.png` });
    await p.evaluate(`window.__game.loop.wake()`);
  }
  await p.evaluate(`window.__k=1`);
  await p.waitForTimeout(700);
  await snap("walks");
  await c.close();
}));
await b.close(); await s.close(); process.exit(0);
