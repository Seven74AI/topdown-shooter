// Story 15.3: the Looter in the real game, solo, two sizes.   node docs/art/15-3-looter/game/shoot-solo.mjs <outDir> [844|568] [scene, e.g. empty]
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const ROOT = fileURLToPath(new URL("../../../../", import.meta.url)).replace(/\/$/, ""), OUT = process.argv[2], ONLY = Number(process.argv[3] ?? 0), SCENE = process.argv[4] ?? "";
const req = createRequire(ROOT + "/package.json");
const { createServer } = await import(req.resolve("vite").replace(/index\.cjs$/, "dist/node/index.js"));
const s = await createServer({ root: ROOT + "/apps/client", configFile: ROOT + "/apps/client/vite.config.ts", logLevel: "silent", cacheDir: OUT + "/.vite" + ONLY, server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false, fs: { strict: false } } });
await s.listen();
const b = await req("playwright").chromium.launch();
const G = `window.__game.scene.getScene("Game")`;
await Promise.all([[844, 390], [568, 320]].filter(([w]) => !ONLY || w === ONLY).map(async ([w, h]) => {
  const p = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true })).newPage();
  p.on("pageerror", (e) => console.log("PAGE ERROR", w, e.message));
  p.on("console", (m) => m.type() === "error" && console.log("CONSOLE", w, m.text().slice(0, 200)));
  await p.goto(s.resolvedUrls.local[0] + "?cast=looter@2&seed=5");
  await p.waitForSelector("#start-name", { timeout: 90000 });
  await p.addStyleTag({ content: ".dev-gear,.dev-cheats{display:none!important}" });
  await p.evaluate(`[...document.querySelectorAll("button")].find(b=>/solo/i.test(b.textContent)).click()`);
  await p.waitForFunction(`(()=>{const g=${G};return g.host&&g.host.world.cast.drawn&&g.host.world.bodies.placed})()`, null, { timeout: 60000 });
  // a slow machine draws few frames: the game's time runs at __k of the clock, at most 50 ms a frame
  await p.evaluate(`(()=>{const w=${G}.host.world;w.debug.godMode=true;w.twists.byWave.fill(0);w.special.count=0;w.run.buildTicksLeft=1e5;w.waves.number=0;const l=window.__game.loop,cb=l.callback;let t=0;window.__k=1;l.callback=(a,d)=>{const q=Math.min(50,d*window.__k);t=Math.max(t,0)+q;cb(t,q)};})()`);
  await p.waitForFunction(`window.__charBake?.doneMs>0`, null, { timeout: 120000 });
  /** Stops the game on the first drawn frame for which `cond` holds, takes the still and goes on. */
  const still = async (name, cond) => {
    const r = await p.evaluate(`new Promise((r)=>{const g=window.__game,e=setTimeout(()=>{g.events.off("postrender",f);r("NEVER")},25000);const f=()=>{const w=${G}.host.world,z=w.zombies,id=window.__id,v=${G}.looterView;if(${cond}){g.events.off("postrender",f);clearTimeout(e);g.loop.sleep();r("ok")}};g.events.on("postrender",f)})`);
    await p.screenshot({ path: `${OUT}/${name}-${w}.png` });
    await p.evaluate(`window.__game.loop.wake()`);
    console.log(name, w, r);
  };
  await p.evaluate(`${G}.host.world.waves.number=1`);
  await still("360-card", `${G}.hudModel.cardType==="looter"&&${G}.hudModel.cardAgeMs>=1500`);
  await p.evaluate(`(async()=>{window.__s=await import("/@fs${ROOT}/packages/shared/src/index.ts");const w=${G}.host.world;w.run.buildTicksLeft=1;const f=()=>{if(w.run.phase==="wave")w.waves.paused=true;else setTimeout(f,4)};f()})()`);
  await p.waitForFunction(`${G}.host.world.waves.paused`);
  /** A clean street: my survivor on open ground, no zombie, then one Looter of look \`v\` at (dx, dy) from me and \`n\` Walkers that stand round. */
  const set = (v, dx, dy, n = 0) => p.evaluate(`(()=>{const S=window.__s,w=${G}.host.world,z=w.zombies,me=[...w.players.values()][0];window.__me=me;
    S.skipWave&&0;for(const i of [...z.aliveIds.slice(0,z.aliveCount)])S.killZombie(w,i,null,"cheat");w.run.phase="wave";w.waves.paused=true;w.looter.left=0;w.looter.bag=0;
    let id=-1;for(let k=0;k<60;k++){id=S.spawnZombie(w,"looter",me.x+${dx},me.y+${dy},true);if((id*7+z.generation[id])%3===${v})break;z.x[id]=-50;S.killZombie(w,id,null,"cheat");id=-1}
    window.__id=id;window.__walk=[];for(let i=0;i<${n};i++)window.__walk.push(S.spawnZombie(w,"walker",me.x+3+i*.8,me.y-2.2-i*.3,true));return id})()`);
  const kill = (dx, dy, type = "walker") => p.evaluate(`(()=>{const S=window.__s,w=${G}.host.world,m=window.__me,k=S.spawnZombie(w,"${type}",m.x+${dx},m.y+${dy});S.applyZombieDamage(w,k,1e6,1,0,0,m.id,"pistol")})()`);
  const start = () => p.evaluate(`window.__s.startRun(${G}.host.world,window.__id)`);
  const near = `Math.hypot(z.x[id]-window.__me.x,z.y[id]-window.__me.y)`;
  const only = async (name, f) => { if (SCENE && name !== SCENE) return; try { await f(); } catch (e) { console.log(name, w, "FAILED", e.message.slice(0, 200)); } };
  await p.waitForTimeout(1500);
  await only("sneak", async () => { await set(0, 6.5, 1.2, 3); await still("361-sneaks", `id>=0&&z.state[id]===1&&${near}<5`); });
  await only("theft", async () => {
    await p.evaluate(`window.__k=.4`);
    await still("361-stands", `${near}<3.7`);
    await kill(2.2, -0.6, "brute");
    await still("362-notes-fly", `v.flightT.some(t=>t>.2&&t<.4)`);
    await still("362-amount", `v.taken.some(a=>a.t>.95&&a.t<1.4)`);
  });
  await only("run", async () => {
    await p.evaluate(`window.__k=1`);
    await start();
    await still("363-runs", `z.state[id]===10&&v.leftS<9.6&&v.leftS>4`);
    await still("363-last-seconds", `z.state[id]===10&&v.leftS<2.2`);
    await p.evaluate(`window.__k=.3`);
    await still("364-fades", `z.state[id]===10&&v.leftS<.25`);
    await still("364-lost", `v.lost.t>.3&&v.lost.t<1.4`);
  });
  await only("killed", async () => {
    await p.evaluate(`window.__k=1`);
    await set(1, 3.4, 0.4); await kill(2.5, -0.4, "brute"); await p.waitForTimeout(900); await start();
    await p.waitForTimeout(500);
    await p.evaluate(`window.__k=.3`);
    await p.evaluate(`window.__s.applyZombieDamage(${G}.host.world,window.__id,1e6,1,0,0,window.__me.id,"pistol")`);
    await still("365-bursts", `v.burstT>.75&&v.burstT<1.1`);
    await still("365-comes-back", `v.burstT>1.35&&v.burstT<1.6`);
  });
  await only("looks", async () => {
    await p.evaluate(`window.__k=1`);
    await set(2, 3.4, 0.4); await kill(2.5, -0.4, "brute"); await p.waitForTimeout(900); await start();
    await still("366-look-c", `z.state[id]===10&&v.leftS<11.2`);
  });
  await only("empty", async () => {
    await p.evaluate(`window.__k=1`);
    await set(0, 3.4, 0.4); await start();
    await still("363-empty-bag-runs", `z.state[id]===10&&v.leftS<10.6`);
    await p.evaluate(`window.__k=.3`);
    for (const [name, look, paid] of [["365-dies-empty", 0, false], ["365-dies-full", 0, true], ["365-dies-empty-c", 2, false], ["365-dies-full-c", 2, true]]) {
      await p.evaluate(`window.__k=1`);
      await set(look, 2.6, 1.6); if (paid) { await kill(-3, 1.2, "brute"); await kill(1.5, 3.4, "brute"); } await p.waitForTimeout(1100);
      await p.evaluate(`window.__k=.3;window.__s.applyZombieDamage(${G}.host.world,window.__id,1e6,1,0,0,window.__me.id,"pistol");window.__t0=${G}.time.now`);
      await still(name, `${G}.time.now-window.__t0>620&&${G}.time.now-window.__t0<800`);
      await p.evaluate(`window.__k=1`); await p.waitForTimeout(900);
    }
  });
  for (const [name, stage] of [["367-stage-5", 5], ["368-blackout", 5]]) await only(name, async () => {
    await p.evaluate(`(()=>{const w=${G}.host.world;w.decay.stage=${stage};${name.includes("blackout") ? "w.debug.blackoutPct=20;window.__bl=setInterval(()=>{w.lights.blackoutPct=20},8);" : ""}})()`);
    await set(0, 3.4, 0.4); await kill(2.5, -0.4, "brute"); await p.waitForTimeout(900); await start();
    await still(name, `z.state[id]===10&&v.leftS<11&&v.leftS>8`);
  });
}));
await b.close(); await s.close(); process.exit(0);
