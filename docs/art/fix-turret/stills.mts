// The stand-in in the real game: all six turrets, first with their real pictures, then with the stand-in.
//   npx tsx docs/art/fix-turret/stills.mts <outDir> <name> <WxH> <day|dark> [<checkout to run>]   -> <name>-<W>-<light>-{real,plain}.png
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
const HERE = fileURLToPath(new URL("../../../", import.meta.url)).replace(/\/$/, "");
const [OUT = ".", name = "after", size = "844x390", light = "day", ROOT = HERE] = process.argv.slice(2);
const [W, H] = size.split("x").map(Number) as [number, number];
const pw = createRequire(HERE + "/package.json")("playwright");
const s = await createServer({ root: ROOT + "/apps/client", configFile: ROOT + "/apps/client/vite.config.ts", cacheDir: `${tmpdir()}/.vite-sl-${process.pid}`, logLevel: "silent", server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false, fs: { allow: [HERE, ROOT] } } });
await s.listen();
const b = await pw.chromium.launch();
const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
p.on("pageerror", (e: Error) => console.log("PAGE ERROR", e.message));
await p.goto(`${s.resolvedUrls!.local[0]}?seed=7&objective=none&${light === "dark" ? "startwave=9&blackout=10" : "startwave=4"}`);
await p.waitForSelector("#start-name", { timeout: 60000 });
await p.waitForTimeout(800);
await p.addStyleTag({ content: ".dev-gear,.dev-cheats{display:none!important}" });
await p.evaluate(`[...document.querySelectorAll("button")].find(b=>/solo/i.test(b.textContent)).click()`);
await p.waitForFunction(`(()=>{const g=window.__game.scene.getScene("Game");return g.host&&g.host.world.twists.drawn})()`, null, { timeout: 60000 });
await p.waitForTimeout(1000);
await p.evaluate(`(()=>{const w=window.__game.scene.getScene("Game").host.world;w.debug.godMode=true;w.twists.byWave.fill(0);w.special.count=0;if(w.run.phase==="build")w.run.buildTicksLeft=1;})()`);
await p.waitForFunction(`window.__game.scene.getScene("Game").host.world.zombies.aliveCount>=5`, null, { timeout: 60000 });
await p.waitForTimeout(3000);
const at = await p.evaluate(`(async()=>{
  const S=await import("/@fs${ROOT}/packages/shared/src/index.ts"),B=await import("/src/render/city/turretBake.ts");
  const game=window.__game,g=game.scene.getScene("Game"),w=g.host.world,z=w.zombies,q=[...w.players.values()][0],C={x:21,y:15.4};
  w.waves.paused=true;const ids=Array.from(z.aliveIds).slice(0,z.aliveCount);
  const hold=()=>{${light === "dark" ? "w.decay.stage=5;" : ""}w.waves.paused=true;w.special.count=0;w.objective.state=0;w.objective.solid=0;w.objective.wave=0;q.x=q.prevX=C.x-0.4;q.y=q.prevY=C.y+2;ids.forEach(id=>{z.hp[id]=1e6;z.x[id]=z.prevX[id]=C.x+60;z.y[id]=z.prevY[id]=C.y+60;});};
  const hash=(id)=>{let h=Math.imul(id^(id>>>7),0x9e3779b1);h=Math.imul(h^(h>>>15),0x85ebca6b);h=(h^(h>>>13))>>>0;return [(h>>>13)&1,(h>>>21)&1];};
  let id=1000,now=performance.now();
  [[0,-1],[1,-1],[0,0],[0,1],[1,0],[1,1]].forEach(([look,part],i)=>{
    while(hash(id)[0]!==look||(part>=0&&hash(id)[1]!==part))id++;
    const type=part<0?"auto_turret":"smart_turret",st=S.buildingStats(w.balance,type),a=[0,1.2,2.6,4,5.2,0.6][i];
    const r=S.addBuildingAt(w,{id:id++,type,ownerId:q.id,gx:Math.round((C.x-4+i*1.5-st.widthM/2)*2),gy:Math.round((C.y-st.depthM/2)*2),rot:0,hp:st.hp});r.aimX=Math.cos(a);r.aimY=Math.sin(a);
  });
  game.loop.sleep();
  const go=async(n)=>{for(let i=0;i<n;i++){hold();now+=1000/60;game.step(now,1000/60);hold();if(i%20===19)await new Promise(r=>setTimeout(r,0));}};
  window.go=go;window.B=B;
  for(let i=0;i<4000&&!["a0","b0","as","bs","c0","d0"].every(B.turretSheetReady);i++){await go(1);await new Promise(r=>setTimeout(r,5));}
  await go(300);
  const v=g.cameras.main.worldView,k=${W}/v.width;return {x:(C.x-v.x)*k,y:(C.y-v.y)*k,k};
})()`);
const cw = Math.min(W, 10 * at.k), ch = 2.6 * at.k;
const clip = { x: Math.max(0, Math.min(W - cw, at.x - 0.25 * at.k - cw / 2)), y: at.y - ch / 2, width: cw, height: ch };
const shot = async (what: string) => {
  await p.waitForTimeout(200);
  writeFileSync(`${OUT}/${name}-${W}-${light}-${what}.png`, await p.screenshot({ clip }));
  if (process.env.FULL) writeFileSync(`${OUT}/${name}-${W}-${light}-${what}-full.png`, await p.screenshot());
};
await shot("real");
await p.evaluate(`(async()=>{B.setTurretBakeForTests(null);await go(3);})()`); // no sheet is "in": the view shows the stand-in
await shot("plain");
console.log(name, size, light, await p.evaluate(`JSON.stringify(window.__game.scene.getScene("Game").turretView.slots.map(s=>s.shown.filter(f=>typeof f==="string"&&f.startsWith("turret_plain")).length))`));
await b.close(); await s.close(); process.exit(0);
