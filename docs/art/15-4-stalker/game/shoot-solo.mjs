// Story 15.4: the Stalker in the real game, solo, two sizes.   node docs/art/15-4-stalker/game/shoot-solo.mjs <outDir> [844|568] [one scene, e.g. frozen; "away": the blow's filmstrip]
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
  await p.goto(s.resolvedUrls.local[0] + "?cast=stalker@2&seed=5");
  await p.waitForSelector("#start-name", { timeout: 90000 });
  await p.addStyleTag({ content: ".dev-gear,.dev-cheats{display:none!important}" });
  await p.evaluate(`[...document.querySelectorAll("button")].find(b=>/solo/i.test(b.textContent)).click()`);
  await p.waitForFunction(`(()=>{const g=${G};return g.host&&g.host.world.cast.drawn&&g.host.world.bodies.placed})()`, null, { timeout: 60000 });
  // a slow machine draws few frames: the game's time runs at __k of the clock, at most 50 ms a frame
  await p.evaluate(`(()=>{const w=${G}.host.world;w.debug.godMode=true;w.twists.byWave.fill(0);w.special.count=0;w.run.buildTicksLeft=1e5;w.waves.number=0;const l=window.__game.loop,cb=l.callback;let t=0;window.__k=1;l.callback=(a,d)=>{const q=Math.min(50,d*window.__k);t+=q;cb(t,q)}})()`);
  await p.waitForFunction(`window.__charBake?.doneMs>0`, null, { timeout: 120000 });
  /** Stops the game on the first drawn frame for which `cond` holds, takes the still and goes on. */
  const still = async (name, cond) => {
    const r = await p.evaluate(`new Promise((r)=>{const g=window.__game,e=setTimeout(()=>{g.events.off("postrender",f);r("NEVER")},12000);const f=()=>{const w=${G}.host.world,z=w.zombies,id=window.__id,v=${G}.zombieView;if(${cond}){g.events.off("postrender",f);clearTimeout(e);g.loop.sleep();r(id===undefined?"ok":"state "+z.state[id]+" "+(v.images[id]?.frame?.name??""))}};g.events.on("postrender",f)})`);
    await p.screenshot({ path: `${OUT}/${name}-${w}.png` });
    await p.evaluate(`window.__game.loop.wake()`);
    console.log(name, w, r);
  };
  await p.evaluate(`${G}.host.world.waves.number=1`);
  await still("370-card", `${G}.hudModel.cardType==="stalker"&&${G}.hudModel.cardAgeMs>=1300`);
  await still("370-card-stops", `${G}.hudModel.cardType==="stalker"&&${G}.hudModel.cardAgeMs>=2300`);
  await p.evaluate(`(async()=>{window.__s=await import("/@fs${ROOT}/packages/shared/src/index.ts");const w=${G}.host.world;w.run.buildTicksLeft=1;const f=()=>{if(w.run.phase==="wave")w.waves.paused=true;else setTimeout(f,4)};f()})()`);
  await p.waitForFunction(`${G}.host.world.waves.paused`);
  /** A clean street, then one Stalker of look \`v\` at (dx, dy) from me and \`n\` Walkers. My aim is held at \`__aim\` (rad). */
  const set = (v, dx, dy, aim, n = 0) => p.evaluate(`(()=>{const S=window.__s,w=${G}.host.world,z=w.zombies,me=[...w.players.values()][0];window.__me=me;window.__aim=${aim};
    if(!window.__held){window.__held=1;for(const [k,q] of [["facingX",Math.cos],["facingY",Math.sin]])Object.defineProperty(me,k,{get:()=>q(window.__aim),set:()=>{},configurable:true,enumerable:true})}
    for(const i of [...z.aliveIds.slice(0,z.aliveCount)])S.killZombie(w,i,null,"cheat");w.run.phase="wave";w.waves.paused=true;
    let id=-1;for(let k=0;k<60;k++){id=S.spawnZombie(w,"stalker",me.x+${dx},me.y+${dy},true);if((id*7+z.generation[id])%2===${v})break;z.x[id]=-50;S.killZombie(w,id,null,"cheat");id=-1}
    window.__id=id;for(let i=0;i<${n};i++)S.spawnZombie(w,"walker",me.x+3+i*.8,me.y-2.2-i*.3,true);return id})()`);
  /** The last scene's body has faded. */
  const clear = async () => { await p.evaluate(`(()=>{window.__k=1;const w=${G}.host.world,z=w.zombies;for(const i of [...z.aliveIds.slice(0,z.aliveCount)])window.__s.killZombie(w,i,null,"cheat")})()`); await p.waitForTimeout(1600); };
  const aim = (a) => p.evaluate(`window.__aim=${a}`);
  const near = `Math.hypot(z.x[id]-window.__me.x,z.y[id]-window.__me.y)`;
  const only = async (name, f) => { if (SCENE && name !== SCENE) return; try { await clear(); await f(); } catch (e) { console.log(name, w, "FAILED", e.message.slice(0, 200)); } };
  await p.waitForTimeout(1500);
  for (const [v, l] of [[0, ""], [1, "-b"]]) {
    await only("runs", async () => { await p.evaluate(`window.__k=.5`); await set(v, 5.5, 0.6, Math.PI, 2); await still("371-runs" + l, `(z.state[id]===1||z.state[id]===2)&&${near}<4`); });
    await only("frozen", async () => { await p.evaluate(`window.__k=1`); await set(v, 4.2, 0.6, 0.14, 2); await p.waitForTimeout(500); await still("372-frozen" + l, `z.state[id]===12`); });
    await only("near", async () => { await p.evaluate(`window.__k=1`); await set(v, 2.0, 0.4, 0.2); await p.waitForTimeout(500); await still("373-near" + l, `z.state[id]===13`); });
    await only("strike", async () => {
      await p.evaluate(`window.__k=.4`);
      await set(v, 3, 0.3, Math.PI);
      const t = `(v.poses.time(id,1))`;
      await still("374-arms-open" + l, `(z.state[id]===3||z.state[id]===4)&&${t}>.26`);
      await still("374-hands-close" + l, `(z.state[id]===3||z.state[id]===4)&&${t}>.5`);
    });
    // I run straight away from it: it runs on while its arms open, frame after frame of one blow
    if (SCENE === "away") await only("away", async () => {
      await p.evaluate(`window.__k=.2`); await set(v, 2.2, 0.2, Math.PI); await p.keyboard.down("a");
      const cam = `(()=>{const c=${G}.cameras.main,z=${G}.host.world.zombies,i=window.__id,m=c.matrix;return [(z.x[i]-c.worldView.x)*c.zoom,(z.y[i]-c.worldView.y)*c.zoom]})()`;
      for (const at of [0.12, 0.22, 0.32, 0.42, 0.52]) { await still(`strip${l}-${at}`, `(z.state[id]===3||z.state[id]===4)&&v.poses.time(id,1)>=${at}`); console.log(JSON.stringify(await p.evaluate(cam)), "moved", await p.evaluate(`${G}.host.world.zombies.x[window.__id]`)); }
      await still(`strip${l}-after`, `z.state[id]===1`);
      await p.keyboard.up("a");
    });
    await only("dies", async () => {
      await p.evaluate(`window.__k=1`); await set(v, 3.2, 0.5, 0.15); await p.waitForTimeout(700);
      await p.evaluate(`window.__k=.3;window.__s.applyZombieDamage(${G}.host.world,window.__id,1e6,1,0,0,window.__me.id,"pistol");window.__t0=${G}.time.now`);
      await still("375-falls" + l, `${G}.time.now-window.__t0>330`);
      await still("375-dead" + l, `${G}.time.now-window.__t0>790`);
      await p.evaluate(`window.__k=1`); await p.waitForTimeout(900);
    });
  }
  // the freeze, frame by frame: what is drawn of it in the frames round the look, and that nothing of it moves for 5 s
  await only("rule", async () => {
    await p.evaluate(`window.__k=1`); await set(0, 7, 0.4, Math.PI);
    const r = await p.evaluate(`new Promise((r)=>{const g=window.__game,S=${G},w=S.host.world,z=w.zombies,id=window.__id,v=S.zombieView,seen=[];let n=0,at=0;
      const f=()=>{const i=v.images[id];if(!i)return;const d=Math.hypot(z.x[id]-window.__me.x,z.y[id]-window.__me.y);if(d<4.5)window.__aim=.06;
        const o=[z.state[id],i.frame.name,!!v.top[id]?.visible,+i.x.toFixed(4),+i.y.toFixed(4),+i.rotation.toFixed(4),+i.displayWidth.toFixed(4),+i.alpha.toFixed(3)];
        if(z.state[id]>=12){if(!at)at=n;}seen.push(o);n++;if(at&&n-at>150){g.events.off("postrender",f);const fr=seen.slice(at);r({before:seen.slice(at-3,at),first:fr[0],same:fr.every(x=>JSON.stringify(x)===JSON.stringify(fr[0])),frames:fr.length})}};g.events.on("postrender",f)})`);
    console.log("rule", w, JSON.stringify(r));
  });
  for (const [name, stage] of [["376-stage-5", 5], ["377-blackout", 5]]) await only(name, async () => {
    await p.evaluate(`(()=>{const w=${G}.host.world;w.decay.stage=${stage};${name.includes("blackout") ? "w.debug.blackoutPct=20;window.__bl=setInterval(()=>{w.lights.blackoutPct=20},8);" : ""}})()`);
    await set(0, 3.6, 0.4, 0.1, 1); await p.waitForTimeout(700);
    await still(name, `z.state[id]===12`);
    if (name.includes("blackout")) { await aim(Math.PI); await p.evaluate(`window.__k=.4`); await still(name + "-runs", `(z.state[id]===1||z.state[id]===2)&&${near}<3`); }
  });
  // the page's own pictures (top) and the game's textures (below), both looks
  if (w === 844) await only("beside", async () => {
    const url = await p.evaluate(`(async()=>{const L=await import("/@fs${ROOT}/docs/art/new-zombies/src/lib.ts"),P=(await import("/@fs${ROOT}/docs/art/new-zombies/src/z/stalker.ts")).zombie,g=window.__game,c=document.createElement("canvas"),N=8,S=200;c.width=N*S;c.height=4*S;const x=c.getContext("2d");x.fillStyle="#3a4047";x.fillRect(0,0,c.width,c.height);
      const list=[["run",0,"w0"],["run",.3,"w3"],["still",0,"still"],["near",0,"near"],["strike",.4,"strike2"],["strike",.8,"strike4"],["death",.6,"death3"],["death",1,"death5"]];
      for(const v of [0,1])for(let i=0;i<N;i++){const [pose,k,key]=list[i],l="ab"[v],b=L.bakeZombie(P,v,pose,k,97).base,put=(im,sx,sy,sw,sh,m,row)=>{const d=m*S/1.7;x.drawImage(im,sx,sy,sw,sh,i*S+S/2-d/2,row*S+S/2-d/2,d,d)};
        put(b,0,0,b.width,b.height,P.extentM*2,v*2);const walk=/^w/.test(key),name=walk?"zombie_stalker_"+l+"_"+key:"zx_stalker_"+l+"_"+key,t=g.textures.get("chars_stalker_"+l+(walk?"":"_x")).get(name);
        const ext=walk?2.4:{still:1.65,near:1.9,strike2:1.9,strike4:2,death3:1.95,death5:2.4}[key];put(t.source.image,t.cutX,t.cutY,t.cutWidth,t.cutHeight,ext*.7,v*2+1)}
      return c.toDataURL("image/png")})()`);
    (await import("node:fs")).writeFileSync(`${OUT}/379-beside-page.png`, Buffer.from(url.split(",")[1], "base64")); console.log("379-beside-page");
  });
}));
await b.close(); await s.close(); process.exit(0);
