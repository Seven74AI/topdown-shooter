// How long a turret shows its stand-in (`turret_plain`) in the real game.  npx tsx docs/art/fix-turret/standin-time.mts <cpu 1|4> <early|late>
//   early: the first turret goes down 1 s into the first build phase.   late: once the basic looks are baked ahead.
// A turret is put down with no ghost before it (the worst case: the ghost already asks for both basic looks).
import { createRequire } from "node:module";
import { loadavg, tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
const ROOT = fileURLToPath(new URL("../../../", import.meta.url)).replace(/\/$/, "");
const pw = createRequire(ROOT + "/package.json")("playwright");
const [cpu = "1", when = "early"] = process.argv.slice(2);
const s = await createServer({ root: ROOT + "/apps/client", configFile: ROOT + "/apps/client/vite.config.ts", cacheDir: `${tmpdir()}/.vite-st-${process.pid}`, logLevel: "silent", server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false, fs: { allow: [ROOT] } } });
await s.listen();
const b = await pw.chromium.launch();
const p = await b.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1 });
p.on("pageerror", (e: Error) => console.log("PAGE ERROR", e.message));
await p.goto(s.resolvedUrls!.local[0] + "?seed=7&objective=none");
await p.waitForSelector("#start-name", { timeout: 60000 });
await p.waitForTimeout(800);
const load = loadavg()[0]?.toFixed(2);
await (await p.context().newCDPSession(p)).send("Emulation.setCPUThrottlingRate", { rate: Number(cpu) });
await p.evaluate(`[...document.querySelectorAll("button")].find(b=>/solo/i.test(b.textContent)).click()`);
await p.waitForFunction(`(()=>{const g=window.__game.scene.getScene("Game");return g.host&&g.host.world.run.phase==="build"&&window.__turretBake})()`, null, { timeout: 90000 });
console.log(`cpu ${cpu} ${when} load ${load}`, await p.evaluate(`(async()=>{
  const S=await import("/@fs${ROOT}/packages/shared/src/index.ts"),B=await import("/src/render/city/turretBake.ts");
  const g=window.__game.scene.getScene("Game"),w=g.host.world,q=[...w.players.values()][0],T=performance.now();
  const hash=(id)=>{let h=Math.imul(id^(id>>>7),0x9e3779b1);h=Math.imul(h^(h>>>15),0x85ebca6b);h=(h^(h>>>13))>>>0;return [(h>>>13)&1,(h>>>21)&1];};
  const wait=(ms)=>new Promise(r=>setTimeout(r,ms));let frames=0;const tick=()=>{frames++;w.run.buildTicksLeft=99999;requestAnimationFrame(tick);};tick();
  let id=1000,n=0;
  const put=async(type,look,part)=>{
    while(hash(id)[0]!==look||hash(id)[1]!==part)id++;
    const t=performance.now(),st=S.buildingStats(w.balance,type),my=id++;
    S.addBuildingAt(w,{id:my,type,ownerId:q.id,gx:Math.round((q.x-4+(n%4)*2)*2),gy:Math.round((q.y-3+Math.floor(n/4)*2)*2),rot:0,hp:st.hp});n++;
    let seen=0,parts=null;
    for(;;){await wait(8);const s=g.turretView.slots.find(x=>x.id===my);if(!s)continue;const pl=s.shown.filter(f=>typeof f==="string"&&f.startsWith("turret_plain"));if(!seen){if(!s.shown.some(f=>f))continue;seen=performance.now();parts=pl.length;}
      if(!pl.length)return (parts?Math.round(performance.now()-seen):0)+" ms";if(performance.now()-t>90000)return "over 90 s";}
  };
  if("${when}"==="late")while(!(B.turretSheetReady("a0")&&B.turretSheetReady("b0")))await wait(50);
  const at=Math.round(performance.now()-T);await wait(1000);
  const out={basicsInAtMs:at};
  out.first=await put("auto_turret",0,0);out.secondSame=await put("auto_turret",0,0);out.otherLook=await put("auto_turret",1,0);
  out.smartFirst=await put("smart_turret",0,0);out.smartSame=await put("smart_turret",0,0);out.smartOther=await put("smart_turret",1,1);
  out.frameMs=Math.round((performance.now()-T)/frames);out.longestPumpMs=+window.__turretBake.maxPumpMs.toFixed(1);
  return JSON.stringify(out);
})()`));
await b.close();
await s.close();
process.exit(0);
