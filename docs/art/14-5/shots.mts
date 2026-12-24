// Stills of the 14.5 looks. npx tsx docs/art/14-5/shots.mts <outDir> [close|game|all] [GN-A,AT-B,…]
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url)).replace(/\/$/, "");
const pw = createRequire(ROOT + "/package.json")("playwright");
const OUT = process.argv[2] ?? ".";
const what = process.argv[3] ?? "all";
const ALL = ["GN-A", "GN-B", "AT-A", "AT-B", "RD-A", "RD-B", "GN-C", "GN-D", "GN-E"];
const ids = process.argv[4] ? process.argv[4].split(",") : ALL;
const s = await createServer({ root: ROOT + "/apps/client", configFile: ROOT + "/apps/client/vite.config.ts", logLevel: "silent", server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false, fs: { allow: [ROOT] } } });
await s.listen();
const b = await pw.chromium.launch();
const p = await b.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3 });
p.on("pageerror", (e: Error) => console.log("PAGE ERROR", e.message));
p.on("console", (m: { type(): string; text(): string }) => m.type() === "error" && console.log("CONSOLE", m.text().slice(0, 200)));
await p.goto(s.resolvedUrls!.local[0]);
await p.waitForSelector("#start-name", { timeout: 60000 });
await p.waitForTimeout(1200);
await p.evaluate(`(async()=>{window.__T=await import("/@fs${ROOT}/docs/art/14-5/src/takes.ts");window.__K=await import("/@fs${ROOT}/docs/art/14-5/src/kit.ts");
  window.__baked={};window.__bake=(i,s,px)=>window.__baked[i+"_"+s+"_"+px]??=window.__K.bakeLook(window.__T.TAKES[i],s,px);})()`);
// JPEG under 150 KB: the quality steps down until it fits
const save = async (name: string, png: string): Promise<void> => {
  const url: string = await p.evaluate(`(async()=>{const im=new Image();im.src=${JSON.stringify(png)};await im.decode();const c=document.createElement("canvas");c.width=im.width;c.height=im.height;c.getContext("2d").drawImage(im,0,0);
    let u="";for(let q=0.92;q>0.4;q-=0.05){u=c.toDataURL("image/jpeg",q);if(u.length*0.75<148000)break;}return u;})()`);
  writeFileSync(`${OUT}/${name}.jpg`, Buffer.from(url.split(",")[1] as string, "base64"));
};
if (what !== "game")
  for (const id of ids) {
    const i = ALL.indexOf(id);
    const url: string = await p.evaluate(`(()=>{
      const t=window.__T.TAKES[${i}],px=150,crop=[[4.6,3.6],[4.4,2.9],[7.6,3.5],[7.8,3.5],[4.4,4.9],[4.0,4.0],[7.6,4.4],[5.4,3.6],[4.9,4.0]][${i}],off=[[0.1,0],[0.35,0],[0,0],[0,0],[0.1,0.75],[0,0],[0,0],[0,0.1],[0,0]][${i}];
      const n=640,k=n/crop[0],h=Math.round(crop[1]*k),stack=crop[0]>6;const W=stack?1100:n*3,k2=stack?1100/crop[0]:k,cw=stack?1100:n,ch=Math.round(crop[1]*k2);
      const c=document.createElement("canvas");c.width=stack?W:n*3;c.height=stack?ch*3:ch;const g=c.getContext("2d");g.imageSmoothingQuality="high";g.fillStyle="#3a3d41";g.fillRect(0,0,c.width,c.height);
      for(let s=0;s<3;s++){const m=window.__bake(${i},s,px),w=t.w*k2,hh=t.h*k2;g.save();g.beginPath();g.rect(stack?0:s*cw,stack?s*ch:0,cw,ch);g.clip();g.translate((stack?0:s*cw)+cw/2-off[0]*k2,(stack?s*ch:0)+ch/2-off[1]*k2);
        g.globalCompositeOperation="lighter";g.globalAlpha=0.6;g.drawImage(m.pool,-w/2,-hh/2,w,hh);g.globalCompositeOperation="source-over";g.globalAlpha=1;g.drawImage(m.base,-w/2,-hh/2,w,hh);g.globalCompositeOperation="lighter";g.drawImage(m.glow,-w/2,-hh/2,w,hh);g.restore();}
      g.fillStyle="#24262a";for(let s=1;s<3;s++)stack?g.fillRect(0,s*ch-1,W,2):g.fillRect(s*cw-1,0,2,ch);
      return c.toDataURL("image/png");})()`);
    await save(`${id.toLowerCase()}-close`, url);
  }
if (what !== "close") {
  await p.addStyleTag({ content: ".dev-gear,.dev-cheats{display:none!important}" });
  await p.evaluate(`[...document.querySelectorAll("button")].find(b=>/solo/i.test(b.textContent)).click()`);
  await p.waitForFunction(`(()=>{const g=window.__game.scene.getScene("Game");return g.host&&g.host.world.twists.drawn})()`, null, { timeout: 40000 });
  await p.waitForTimeout(4000);
  if (process.env.DUMP) console.log(await p.evaluate(`(()=>{const g=window.__game.scene.getScene("Game"),w=g.host.world,q=[...w.players.values()][0];return JSON.stringify({q:[q.x,q.y],zoom:g.cameras.main.zoom,keys:Object.keys(w.map),cover:(w.map.cover||[]).slice(0,40),lamps:w.map.lamps||w.map.lights})})()`));
  await p.evaluate(`(()=>{const g=window.__game.scene.getScene("Game"),w=g.host.world;w.debug.godMode=true;w.twists.byWave.fill(0);w.waves.number=4;w.special.count=0;w.run.phase="build";w.run.buildTicksLeft=1;})()`);
  await p.waitForFunction(`(()=>{const w=window.__game.scene.getScene("Game").host.world;return w.zombies.aliveCount>=8})()`, null, { timeout: 60000 });
}
if (what !== "close") {
  // the prop stands on the street between two parked cars (4.5 m); the survivor and the game's own zombies are held in place round it
  await p.evaluate(`(()=>{const g=window.__game.scene.getScene("Game"),w=g.host.world,z=w.zombies;w.waves.paused=true;const q=[...w.players.values()][0];window.__game.scene.getScenes(true).forEach(s=>{if(s!==g)s.scene.setVisible(false)});document.querySelectorAll("body *").forEach(e=>{if(e.tagName!=="CANVAS"&&!e.querySelector("canvas"))e.style.visibility="hidden"});
    window.__C={x:21,y:15.4};window.__me=[0.9,1.85];const ids=Array.from(z.aliveIds).slice(0,z.aliveCount);window.__spots=[[3.7,2.9],[4.5,1.4],[3.5,-2.9],[1.6,3.7],[-3.3,-2.9],[-2.0,3.3],[4.8,-1.4]];
    const C=window.__C;window.__hold=setInterval(()=>{q.x=q.prevX=C.x+window.__me[0];q.y=q.prevY=C.y+window.__me[1];ids.forEach((id,i)=>{const s=window.__spots[i]||[60,60];z.x[id]=z.prevX[id]=C.x+s[0];z.y[id]=z.prevY[id]=C.y+s[1];});},4);})()`);
  await p.waitForTimeout(7000); // the characters' relit frames land a few seconds in: without them the first still shows plain drawings
  for (const id of ids) {
    const i = ALL.indexOf(id);
    const shots: string[] = [];
    for (let st = 0; st < 3; st++) {
      const at: { x: number; y: number } = await p.evaluate(`(()=>{const g=window.__game.scene.getScene("Game"),t=window.__T.TAKES[${i}],C=window.__C,m=window.__bake(${i},${st},100);
        (window.__s||[]).forEach(x=>x.destroy());window.__s=[];
        const add=(k,c,wM,hM,d,blend,tint)=>{const key="o145_${i}_${st}_"+k;if(!g.textures.exists(key))g.textures.addCanvas(key,c);const im=g.add.image(C.x,C.y,key).setDisplaySize(wM,hM).setDepth(d);if(blend)im.setBlendMode(1);if(tint)im.setTint(tint);window.__s.push(im);};
        if(${st}<2){const R=window.__T.HOLD_R,n=Math.ceil((2*R+0.4)*100),c=document.createElement("canvas");c.width=c.height=n;const q=c.getContext("2d");q.translate(n/2,n/2);q.scale(100,100);const sec=${id.startsWith("AT") ? 30 : 20};window.__T.drawHoldArea(q,sec,${st === 1 ? 0.62 : 0},${st === 1});add("ring",c,2*R+0.4,2*R+0.4,0.9,false,0);}
        add("pool",m.pool,t.w,t.h,0.92,true,0);add("base",m.base,t.w,t.h,1.0,false,${process.env.TINT ?? "0xb4bac8"});add("glow",m.glow,t.w,t.h,1.02,true,0);
        const v=g.cameras.main.worldView,k=844/v.width;return {x:(C.x-v.x)*k,y:(C.y-v.y)*k};})()`);
      await p.waitForTimeout(450);
      const w = 392;
      const h = 300;
      const x = Math.max(0, Math.min(844 - w, at.x - w / 2 - 34));
      const y = Math.max(0, Math.min(390 - h, at.y - h / 2 + 6));
      shots.push("data:image/png;base64," + (await p.screenshot({ clip: { x, y, width: w, height: h } })).toString("base64"));
    }
    const url: string = await p.evaluate(`(async()=>{const c=document.createElement("canvas");c.width=2380;c.height=600;const g=c.getContext("2d");g.imageSmoothingQuality="high";g.fillStyle="#0b0c0e";g.fillRect(0,0,2380,600);const S=${JSON.stringify(shots)};
      for(let i=0;i<3;i++){const im=new Image();im.src=S[i];await im.decode();g.drawImage(im,i*798,0,784,600);}return c.toDataURL("image/png");})()`);
    await save(`${id.toLowerCase()}-game`, url);
  }
}
await b.close();
await s.close();
process.exit(0);
