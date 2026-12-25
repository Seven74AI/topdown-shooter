// Story 15.8: the Chained in the real game, solo, two sizes.   node docs/art/15-8-the-chained/game/shoot-solo.mjs <outDir> [844|568] [scene] ["&fx=low"]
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
  await p.goto(s.resolvedUrls.local[0] + "?cast=chained@2&seed=5" + MORE);
  await p.waitForSelector("#start-name", { timeout: 60000 });
  await p.addStyleTag({ content: ".dev-gear,.dev-cheats{display:none!important}" });
  await p.evaluate(`[...document.querySelectorAll("button")].find(b=>/solo/i.test(b.textContent)).click()`);
  await p.waitForFunction(`(()=>{const g=window.__game?.scene.getScene("Game");return g&& g.host&&g.host.world.cast.drawn&&g.host.world.bodies.placed})()`, null, { timeout: 60000 });
  // a slow machine draws few frames: the game's time runs at __k of the clock, at most 50 ms a frame
  await p.evaluate(`(()=>{const w=${G}.host.world;w.debug.godMode=true;w.twists.byWave.fill(0);w.special.count=0;w.run.buildTicksLeft=1e5;w.waves.number=0;const l=window.__game.loop,cb=l.callback;let t=0;window.__k=1;l.callback=(a,d)=>{const q=Math.min(50,d*window.__k);t=Math.max(t,0)+q;cb(t,q)};})()`);
  await p.waitForFunction(`window.__charBake?.doneMs>0`, null, { timeout: 120000 });
  /** Stops the game on the first drawn frame for which `cond` holds, takes the still and goes on. */
  const still = async (name, cond, act = "") => {
    const r = await p.evaluate(`new Promise((r)=>{const g=window.__game,e=setTimeout(()=>{g.events.off("postrender",f);r("NEVER")},7000);const f=()=>{const S=window.__s,w=${G}.host.world,z=w.zombies,id=window.__id,v=${G}.chainedView,zv=${G}.zombieView,me=window.__me,fr=zv.images[id]?.frame.name??"",now=${G}.time.now,at=window.__t0??0;if(${cond}){g.events.off("postrender",f);clearTimeout(e);g.loop.sleep();r("ok")}};g.events.on("postrender",f);${act}})`);
    await p.screenshot({ path: `${OUT}/${name}-${w}.png` });
    await p.evaluate(`window.__game.loop.wake()`);
    console.log(name, w, r);
  };
  const only = async (name, f) => { if (SCENE && !SCENE.split(",").includes(name)) return; try { await f(); } catch (e) { console.log(name, w, "FAILED", e.message.slice(0, 200)); } };
  await p.evaluate(`${G}.host.world.waves.number=1`);
  await only("card", () => still("410-card", `${G}.hudModel.cardType==="chained"&&${G}.hudModel.cardAgeMs>=1500`));
  await p.evaluate(`(async()=>{window.__s=await import("/@fs${ROOT}/packages/shared/src/index.ts");const w=${G}.host.world;w.run.buildTicksLeft=1;const f=()=>{if(w.run.phase==="wave"){w.waves.pending=0;}else setTimeout(f,4)};f()})()`);
  await p.waitForFunction(`${G}.host.world.run.phase==="wave"&&window.__s`);
  await p.evaluate(`${G}.host.world.waves.paused=true`); // an empty wave would end while pictures are baked
  await p.evaluate(`setInterval(()=>{const m=${G}.hudModel;if(m.cardType)m.cardTapped=true},100)`); // the card has its own still
  await p.evaluate(`(()=>{const w=${G}.host.world,me=[...w.players.values()][0];window.__me=me;w.debug.godMode=false;setInterval(()=>{me.hp=80;w.waves.queued=50;w.waves.rushing=false},4)})()`);
  /** A clean street, then the pair of look `v` (0 to 2) at these two places from me (`dog`: an owner and a dog). It walks by the rules from there. */
  const set = (v, ax, ay, bx, by, dog = false) => p.evaluate(`(()=>{const S=window.__s,w=${G}.host.world,z=w.zombies,me=window.__me;
    for(const i of [...z.aliveIds.slice(0,z.aliveCount)]){z.x[i]=z.prevX[i]=-50;S.killZombie(w,i,null,"cheat")}w.waves.paused=true;
    let a=-1,b=-1;for(let k=0;k<90;k++){a=S.spawnZombie(w,"chained",me.x+${ax},me.y+${ay},true);if((a*7+z.generation[a])%3===${v})break;z.x[a]=-50;S.killZombie(w,a,null,"cheat");a=-1}
    b=S.spawnZombie(w,"${dog ? "chained_dog" : "chained"}",me.x+${bx},me.y+${by},true);S.linkPair(w,a,b);z.hp[a]=z.hp[b]=1e6;window.__id=a;window.__b=b;window.__bend=0;return a+" "+b+" "+w.chained.a+" "+w.chained.b})()`);
  await p.waitForTimeout(3000); // its pictures are baked
  const L = ["a", "b", "c"], line = `v.lines.find(l=>l.on)`;
  const pair = async (tag, v) => {
    await p.evaluate(`window.__k=.5`);
    await set(v, 4, -0.9, 4.4, 0.9);
    await still(tag + "loose-" + L[v], `v.drawn.lines===1&&v.drawn.tight===0&&Math.hypot(z.x[id]-me.x,z.y[id]-me.y)<3.2`);
    await set(v, 2.6, -1.95, 2.6, 1.95);
    await still(tag + "tight-" + L[v], `v.drawn.tight===1&&z.x[id]-me.x<1.6`);
    await still(tag + "hit-" + L[v], `${line}?.bend>0.12`);
  };
  await only("pair", async () => { for (const v of [0, 1, 2]) await pair("411-", v); });
  await only("berserk", async () => {
    for (const v of [0, 1, 2]) {
      await p.evaluate(`window.__k=.35`);
      await set(v, 3.6, -1.8, 3.6, 1.8);
      await p.waitForTimeout(500);
      await p.evaluate(`window.__s.killZombie(${G}.host.world,window.__b,window.__me.id,"pistol")`);
      await still("412-rears-" + L[v], `${line}?.broken>0.3`);
      await still("412-torn-" + L[v], `${line}?.torn&&/run/.test(fr)`);
      await still("412-runs-" + L[v], `${line}?.broken>1`);
    }
  });
  await only("both", async () => {
    await p.evaluate(`window.__k=.35`); await set(0, 3, -1.8, 3, 1.8); await p.waitForTimeout(500);
    await p.evaluate(`(()=>{const w=${G}.host.world;window.__s.killZombie(w,window.__id,window.__me.id,"pistol");window.__s.killZombie(w,window.__b,window.__me.id,"pistol")})()`);
    await still("413-both-dead", `(${line}?.broken??0)>0.6`);
  });
  await only("blackout", async () => {
    await p.evaluate(`(()=>{const w=${G}.host.world;w.decay.stage=5;w.debug.blackoutPct=20;setInterval(()=>{w.lights.blackoutPct=20},8)})()`);
    for (const v of [0, 1, 2]) await pair("414-blackout-", v);
  });
  // the dog's howl, with its hop back of 0.3 m, without, and with one of 0.6 m: lit, then in a blackout; where it stood (px of the page) goes to howl-<w>.json
  await only("howl", async () => {
    const at = {};
    for (const dark of [false, true]) {
      if (dark) await p.evaluate(`(()=>{const w=${G}.host.world;w.decay.stage=5;w.debug.blackoutPct=20;setInterval(()=>{w.lights.blackoutPct=20},8)})()`);
      for (const hop of [0.3, 0, 0.6]) {
        await p.evaluate(`(()=>{const w=${G}.host.world;window.__bal??=w.balance;const b=structuredClone(window.__bal);b.zombies.types.chained_dog.dog.hopM=${hop};w.balance=b})()`);
        for (const v of [0, 1, 2]) {
          // the last ones' bodies and leash are gone first
          await p.evaluate(`(()=>{const w=${G}.host.world,z=w.zombies;window.__k=3;for(const i of [...z.aliveIds.slice(0,z.aliveCount)]){z.x[i]=z.prevX[i]=-50;window.__s.killZombie(w,i,null,"cheat")}})()`);
          await p.waitForTimeout(2500);
          await p.waitForFunction(`${G}.chainedView.drawn.lines===0`);
          await p.evaluate(`window.__k=.35`);
          await set(v, 2.2, -1.7, 2.6, 0.5, true);
          await p.waitForFunction(`${G}.chainedView.drawn.lines===1`);
          await p.waitForTimeout(700);
          const n = `howl-${dark ? "dark" : "lit"}-${hop * 10}-${L[v]}`;
          at[n] = await p.evaluate(`(()=>{const w=${G}.host.world,z=w.zombies,c=${G}.cameras.main,k=c.zoom,o=c.worldView,b=window.__b;window.__d=[z.x[b],z.y[b]];window.__s.killZombie(w,window.__id,window.__me.id,"pistol");return [(z.x[b]-o.x)*k,(z.y[b]-o.y)*k,k]})()`);
          for (const t of [0.05, 0.2, 0.3, 0.45, 0.65]) await still(`${n}-${t * 100}`, `(${line}?.broken??0)>=${t}`);
          console.log(n, await p.evaluate(`(()=>{const z=${G}.host.world.zombies,b=window.__b;return Math.hypot(z.x[b]-window.__d[0],z.y[b]-window.__d[1]).toFixed(3)+" "+z.facing[b].toFixed(2)})()`));
        }
      }
    }
    req("node:fs").writeFileSync(`${OUT}/howl-${w}.json`, JSON.stringify({ ...at, dpr: await p.evaluate("devicePixelRatio"), cssK: await p.evaluate(`document.querySelector("canvas").width/document.querySelector("canvas").clientWidth`) }));
  });
  // the alternative that was not built: the line lies under the dark like the two that hold it
  await only("under", async () => {
    await p.evaluate(`(()=>{const w=${G}.host.world,v=${G}.chainedView,d=v.draw.bind(v);v.draw=(a,b,c,e,f)=>d(a,b,c,e,f,false);w.decay.stage=5;w.debug.blackoutPct=20;setInterval(()=>{w.lights.blackoutPct=20},8)})()`);
    for (const v of [0, 1, 2]) await pair("419-under-", v);
  });
}));
await b.close(); await s.close(); process.exit(0);
