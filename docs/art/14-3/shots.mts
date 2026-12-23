// Close-up stills of the 14.3 / 14.4 looks (the game's relight), and in-game stills. npx tsx docs/art/14-3/shots.mts <outDir> [close|game|all]
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url)).replace(/\/$/, "");
const pw = createRequire(ROOT + "/package.json")("playwright");
const OUT = process.argv[2] ?? ".";
const what = process.argv[3] ?? "all";
const s = await createServer({ root: ROOT + "/apps/client", configFile: ROOT + "/apps/client/vite.config.ts", logLevel: "silent", server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false, fs: { allow: [ROOT] } } });
await s.listen();
const b = await pw.chromium.launch();
const p = await b.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3 });
p.on("pageerror", (e: Error) => console.log("PAGE ERROR", e.message));
p.on("console", (m: { type(): string; text(): string }) => m.type() === "error" && console.log("CONSOLE", m.text().slice(0, 200)));
await p.goto(s.resolvedUrls!.local[0]);
await p.waitForSelector("#start-name", { timeout: 60000 });
await p.waitForTimeout(1200);
// bakes one picture with the characters' relight, `px` per body radius
await p.evaluate(`(async()=>{
  const T=await import("/@fs${ROOT}/docs/art/14-3/src/takes.ts");
  const L=await import("/src/render/city/charRelight.ts");
  const S=await import("/src/render/city/spriteArt.ts");
  const make=(w,h)=>{const c=document.createElement("canvas");c.width=w;c.height=h;return c;};
  window.__T=T;
  window.__bake=(draw,ext,px)=>{const n=Math.ceil(2*ext*px),src=make(n*2,n*2),g=src.getContext("2d",{willReadFrequently:true});g.translate(n,n);draw(g,px*2);
    const it=L.relightCharSteps(src,n,2,px*2,907,make);let r=it.next();while(!r.done)r=it.next();return r.value.base;};
  window.__walker=(g,r)=>S.drawZombie(g,"walker",r,0,false);
})()`);
if (what !== "game") {
  const url: string = await p.evaluate(`(()=>{
    const cell=330,T=window.__T.TAKES,c=document.createElement("canvas");c.width=cell*6;c.height=cell*2;const g=c.getContext("2d");g.fillStyle="#24272b";g.fillRect(0,0,c.width,c.height);
    T.forEach((t,i)=>[false,true].forEach((k,j)=>{const m=window.__bake((q,r)=>t.draw(q,r,t.v,k),t.ext,96*(t.refR/0.35));g.save();g.translate(cell*(i+0.5),cell*(j+0.5));g.rotate(Math.PI/2);g.drawImage(m,-m.width/2,-m.height/2);g.restore();}));
    return c.toDataURL("image/png");})()`);
  const { writeFileSync } = await import("node:fs");
  writeFileSync(`${OUT}/close.png`, Buffer.from(url.split(",")[1] as string, "base64"));
}
if (what !== "close") {
  await p.addStyleTag({ content: ".dev-gear,.dev-cheats{display:none!important}" });
  await p.evaluate(`[...document.querySelectorAll("button")].find(b=>/solo/i.test(b.textContent)).click()`);
  await p.waitForFunction(`(()=>{const g=window.__game.scene.getScene("Game");return g.host&&g.host.world.twists.drawn})()`, null, { timeout: 40000 });
  await p.waitForTimeout(4000);
  // The look among real zombies: the game's own Walkers and a Brute are held in place, the take is a sprite at their depth
  await p.evaluate(`(()=>{const g=window.__game.scene.getScene("Game"),w=g.host.world;w.debug.godMode=true;w.twists.byWave.fill(0);w.waves.number=6;w.special.count=0;w.run.phase="build";w.run.buildTicksLeft=1;})()`);
  await p.waitForFunction(`(()=>{const w=window.__game.scene.getScene("Game").host.world;return w.zombies.aliveCount>=9})()`, null, { timeout: 60000 });
  await p.evaluate(`(()=>{const g=window.__game.scene.getScene("Game"),w=g.host.world,z=w.zombies;w.waves.paused=true;const q=[...w.players.values()][0];
    const ids=Array.from(z.aliveIds).slice(0,z.aliveCount);const spots=[[4.2,-2.6],[5.6,-1.4],[5.4,1.9],[4.4,3.0],[6.6,0.4],[3.4,-3.6]];
    window.__hold=setInterval(()=>{ids.forEach((id,i)=>{const s=spots[i]||[60,60];z.x[id]=z.prevX[id]=q.x+s[0];z.y[id]=z.prevY[id]=q.y+s[1];});},4);window.__q=q;})()`);
  await p.waitForTimeout(700);
  for (const [i, id] of ["SC-A", "SC-B", "SC-C", "RZ-A", "RZ-B", "RZ-C"].entries()) {
    await p.evaluate(`(()=>{const g=window.__game.scene.getScene("Game"),t=window.__T.TAKES[${i}],q=window.__q;
      (window.__s||[]).forEach(x=>x.destroy());window.__s=[];
      const poses=t.id[0]==="S"?[[3.0,-0.9,false],[3.3,1.1,true]]:[[3.0,-0.9,false],[3.3,1.1,true]];
      let depth=null;for(const o of g.children.list){if(o.texture&&/chars_walker|chars_brute/.test(o.texture.key)&&o.visible)depth=Math.max(depth??-1e9,o.depth);}
      window.__depth=depth;
      for(const [dx,dy,k] of poses){const m=window.__bake((c,r)=>t.draw(c,r,t.v,k),t.ext,68*(t.refR/0.35));const key="take_"+t.id+"_"+k;if(!g.textures.exists(key))g.textures.addCanvas(key,m);
        const im=g.add.image(q.x+dx,q.y+dy,key).setDepth(depth??5).setRotation(Math.atan2(-dy,-dx));im.setDisplaySize(2*t.ext*t.refR,2*t.ext*t.refR);window.__s.push(im);
        if(t.id[0]==="S"&&k){const gr=g.add.graphics().setDepth((depth??5)-0.001);gr.lineStyle(0.07,0xe0402e,0.9).strokeCircle(q.x+dx,q.y+dy,0.95);gr.lineStyle(0.05,0xe0402e,0.45).strokeCircle(q.x+dx,q.y+dy,1.35);gr.lineStyle(0.04,0xe0402e,0.2).strokeCircle(q.x+dx,q.y+dy,1.75);window.__s.push(gr);}}
      return depth;})()`);
    await p.waitForTimeout(500);
    if (i === 0) console.log("depth", await p.evaluate("window.__depth"));
    await p.screenshot({ path: `${OUT}/game-${id}.png`, clip: { x: 390, y: 50, width: 260, height: 260 } });
  }
}
await b.close();
await s.close();
process.exit(0);
