// The turrets' cost. npx tsx docs/art/14-6/game-bench.mts [bake|frame|early]
//   bake: each sheet in the worker on an empty page, and its memory.   frame: 24 turrets firing in the real game against none.
//   early: a new game left alone in its first build phase: when the city's bakes end, when the two basic looks are in. `OFF=1`: without them.
import { createRequire } from "node:module";
import { loadavg, tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
const ROOT = fileURLToPath(new URL("../../../", import.meta.url)).replace(/\/$/, "");
const pw = createRequire(ROOT + "/package.json")("playwright");
const what = process.argv[2] ?? "bake";
const s = await createServer({ root: ROOT + "/apps/client", configFile: ROOT + "/apps/client/vite.config.ts", cacheDir: `${tmpdir()}/.vite-tb-${process.pid}`, logLevel: "silent", server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false, fs: { allow: [ROOT] } } });
await s.listen();
const url = s.resolvedUrls!.local[0];
const b = await pw.chromium.launch();
const p = await b.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1 });
p.on("pageerror", (e: Error) => console.log("PAGE ERROR", e.message));
console.log("load before", loadavg()[0]?.toFixed(2));
if (what === "bake") {
  await p.route("**/blank.html", (r: any) => r.fulfill({ contentType: "text/html", body: "<body></body>" }));
  await p.goto(url + "blank.html");
  console.log(await p.evaluate(`(async()=>{
    const B=await import("/src/render/city/turretBake.ts"),F=await import("/src/render/city/turretFrames.ts"),S=await import("/src/render/city/sheetBake.ts");
    const mk=()=>new B.TurretBake(S.domCanvas,(_b,sp)=>({canvas:S.domCanvas(sp.w,sp.h),tex:null}),()=>new Worker("/src/render/city/turretBakeWorker.ts",{type:"module"}));
    const run=async(bk,codes)=>{const t=performance.now();let main=0;codes.forEach(c=>bk.request(c));while(!codes.every(c=>bk.sheets.get(c)?.ready)){const a=performance.now();bk.pump(4);main=Math.max(main,performance.now()-a);await new Promise(r=>setTimeout(r,8));}return [Math.round(performance.now()-t),+main.toFixed(1)];};
    const out=[];const bk=mk();await run(bk,["c1"]);
    for(const c of F.TURRET_SHEETS.filter(c=>c!=="c1")){const sp=F.turretSheetSpec(c);const [ms,mx]=await run(bk,[c]);out.push(c+" "+sp.w+"x"+sp.h+" "+(sp.w*sp.h*4/1048576).toFixed(2)+"MB "+ms+"ms main "+mx);}
    const all=await run(mk(),[...F.TURRET_SHEETS]);const mem=F.TURRET_SHEETS.reduce((n,c)=>{const q=F.turretSheetSpec(c);return n+q.w*q.h*4;},0)/1048576;
    return out.join("\\n")+"\\nall 14, new worker: "+all[0]+" ms, longest pump "+all[1]+" ms, "+mem.toFixed(1)+" MB";
  })()`));
} else if (what === "early") {
  await p.goto(url + "?seed=7&objective=none");
  await p.waitForSelector("#start-name", { timeout: 60000 });
  await p.waitForTimeout(800);
  await p.evaluate(`[...document.querySelectorAll("button")].find(b=>/solo/i.test(b.textContent)).click()`);
  await p.waitForFunction(`(()=>{const g=window.__game.scene.getScene("Game");return g.host&&g.host.world.run.phase==="build"&&window.__turretBake})()`, null, { timeout: 40000 });
  console.log(await p.evaluate(`(async()=>{
    const B=await import("/src/render/city/turretBake.ts"),C=await import("/src/render/city/bakesBusy.ts");
    const g=window.__game.scene.getScene("Game"),w=g.host.world,T=performance.now(),at=()=>Math.round(performance.now()-T);
    if(${process.env.OFF ? 1 : 0})g.turretView.basicsAsked=true;
    let city=0,asked=0,a=0,b=0,frames=0;const pump=()=>{frames++;requestAnimationFrame(pump);};pump();
    while(performance.now()-T<100000&&!(b&&city)){w.run.buildTicksLeft=99999;const s=window.__turretBake;if(C.cityBakesBusy())city=0;else if(!city)city=at();if(!asked&&s.startMs>T)asked=at();if(!a&&B.turretSheetReady("a0"))a=at();if(!b&&B.turretSheetReady("b0"))b=at();if(${process.env.OFF ? 1 : 0}&&city&&at()>city+3000)break;await new Promise(r=>setTimeout(r,20));}
    return JSON.stringify({fromBuildStartMs:{cityBakesDone:city,basicsAsked:asked,a0:a,b0:b},frameMs:Math.round(at()/frames),placed:w.buildings.list.length,turret:window.__turretBake});
  })()`));
} else {
  await p.goto(url + "?seed=7&startwave=4&objective=none");
  await p.waitForSelector("#start-name", { timeout: 60000 });
  await p.waitForTimeout(800);
  await p.evaluate(`[...document.querySelectorAll("button")].find(b=>/solo/i.test(b.textContent)).click()`);
  await p.waitForFunction(`(()=>{const g=window.__game.scene.getScene("Game");return g.host&&g.host.world.twists.drawn})()`, null, { timeout: 40000 });
  await p.evaluate(`(()=>{const w=window.__game.scene.getScene("Game").host.world;w.debug.godMode=true;w.twists.byWave.fill(0);w.special.count=0;if(w.run.phase==="build")w.run.buildTicksLeft=1;})()`);
  await p.waitForFunction(`window.__game.scene.getScene("Game").host.world.zombies.aliveCount>=5`, null, { timeout: 60000 });
  await p.waitForTimeout(3500);
  console.log(await p.evaluate(`(async()=>{
    const S=await import("/@fs${ROOT}/packages/shared/src/index.ts");
    const game=window.__game,g=game.scene.getScene("Game"),w=g.host.world,z=w.zombies,q=[...w.players.values()][0],C={x:21,y:15.4};
    w.waves.paused=true;const ids=Array.from(z.aliveIds).slice(0,z.aliveCount);game.loop.sleep();let now=performance.now(),n=0;
    const hold=()=>{w.objective.state=0;w.objective.solid=0;w.objective.wave=0;w.special.count=0;w.waves.paused=true;q.x=q.prevX=C.x-0.4;q.y=q.prevY=C.y+2.6;ids.forEach((id,i)=>{const a=i*2.4;z.hp[id]=1e6;z.x[id]=z.prevX[id]=C.x+Math.cos(a)*6.5;z.y[id]=z.prevY[id]=C.y+Math.sin(a)*4.4;});};
    const v=g.turretView,up=v.update.bind(v);let spent=0;v.update=(a,b,c)=>{const t=performance.now();up(a,b,c);spent+=performance.now()-t;};
    const gl=game.renderer.gl;let calls=0;for(const k of ["drawArrays","drawElements","drawElementsInstanced","drawArraysInstanced"]){const f=gl[k];if(f)gl[k]=function(...a){calls++;return f.apply(gl,a);};}
    const px=new Uint8Array(4);
    const frame=()=>{hold();now+=1000/60;const t=performance.now();game.step(now,1000/60);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);return performance.now()-t;};
    const run=async(k)=>{const a=[];spent=0;calls=0;for(let i=0;i<k;i++){a.push(frame());if(i%20===19)await new Promise(r=>setTimeout(r,0));}a.sort((x,y)=>x-y);return {frameMs:+a[k>>1].toFixed(2),viewUpdateMs:+(spent/k).toFixed(3),drawCalls:Math.round(calls/k)};};
    const place=()=>{for(let i=0;i<24;i++)S.addBuildingAt(w,{id:5000+n++,type:i%4===3?"auto_turret":"smart_turret",ownerId:q.id,gx:Math.round((C.x+(i%8)*1.5-5.5)*2),gy:Math.round((C.y+Math.floor(i/8)*1.7-2)*2),rot:0,hp:300});};
    const clear=()=>{for(const b of [...w.buildings.list])S.removeBuilding(w,b.id);};
    await run(60);place();const T=performance.now();while(performance.now()-T<120000){frame();await new Promise(r=>setTimeout(r,5));const s=window.__turretBake;if(s.landed>0&&s.doneMs>=s.startMs&&performance.now()-T>8000)break;}
    const out=[];for(let r=0;r<3;r++){clear();await run(30);out.push("none "+JSON.stringify(await run(240)));place();await run(120);out.push("24   "+JSON.stringify(await run(240))+" "+JSON.stringify(v.counts()));}
    return out.join("\\n")+"\\nzombies "+ids.length;
  })()`));
}
console.log("load after", loadavg()[0]?.toFixed(2));
await b.close();
await s.close();
process.exit(0);
