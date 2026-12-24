// Stills of the 14.6 looks. npx tsx docs/art/14-6/shots.mts <outDir> [close|layers|game|cue|pair|all] [ST-A,…]
// The basic turret (BT-A, BT-B, BT-C): … [bclose|bsmart|blayers|bgame|bsize|bsmartsize|basic] [BT-A,…]
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url)).replace(/\/$/, "");
const pw = createRequire(ROOT + "/package.json")("playwright");
const OUT = process.argv[2] ?? ".";
const what = process.argv[3] ?? "all";
const ALL = ["ST-A", "ST-B", "ST-C"];
const BT = ["BT-A", "BT-B", "BT-C"];
const picked = process.argv[4]?.split(",");
const ids = picked ?? ALL;
const bids = picked ?? BT;
const on = (k: string): boolean => what === "all" || what === k;
const onB = (k: string): boolean => what === "basic" || what === k;
const s = await createServer({ root: ROOT + "/apps/client", configFile: ROOT + "/apps/client/vite.config.ts", logLevel: "silent", server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false, fs: { allow: [ROOT] } } });
await s.listen();
const b = await pw.chromium.launch();
const p = await b.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 });
p.on("pageerror", (e: Error) => console.log("PAGE ERROR", e.message));
p.on("console", (m: { type(): string; text(): string }) => m.type() === "error" && console.log("CONSOLE", m.text().slice(0, 200)));
await p.goto(s.resolvedUrls!.local[0]);
await p.waitForSelector("#start-name", { timeout: 60000 });
await p.waitForTimeout(1200);
await p.evaluate(`(async()=>{const R="/@fs${ROOT}/";window.__T=await import(R+"docs/art/14-6/src/takes.ts");window.__B0=await import(R+"docs/art/14-6/src/basic.ts");window.__S=await import(R+"docs/art/14-6/src/stage.ts");window.__SH=await import(R+"packages/shared/src/index.ts");
  const j=await (await fetch(R+"apps/client/src/render/fx/atlas/gunfire.json?raw",{headers:{accept:"*/*"}})).text();window.__F=(j.trim().startsWith("{")?JSON.parse(j):(await import(R+"apps/client/src/render/fx/atlas/gunfire.json")).default).frames;
  const im=new Image();im.src=R+"apps/client/src/render/fx/atlas/gunfire.webp";await im.decode();window.__FI=im;
  window.__D=Math.PI/180;})()`);
// JPEG under 150 KB: the quality steps down until it fits
const save = async (name: string, png: string): Promise<void> => {
  const url: string = await p.evaluate(`(async()=>{const im=new Image();im.src=${JSON.stringify(png)};await im.decode();const c=document.createElement("canvas");c.width=im.width;c.height=im.height;c.getContext("2d").drawImage(im,0,0);
    let u="";for(let q=0.92;q>0.4;q-=0.05){u=c.toDataURL("image/jpeg",q);if(u.length*0.75<148000)break;}return u;})()`);
  writeFileSync(`${OUT}/${name}.jpg`, Buffer.from(url.split(",")[1] as string, "base64"));
};
const CELLS = `[["Today",null],["Watching",{gun:20,brain:-18,light:0.45}],["It has chosen",{gun:20,brain:-62,light:1}],["Firing",{gun:-62,brain:-62,light:1,fire:1}],["Badly damaged",{gun:20,brain:-10,light:0.3,hurt:1}]]`;
if (on("close"))
  for (const id of ids) {
    const url: string = await p.evaluate(`(()=>{const {__T:T,__S:S,__D:D}=window,t=T.TAKES[${ALL.indexOf(id)}],k=230,cw=440,ch=480,cells=${CELLS};
      const c=document.createElement("canvas");c.width=cw*5;c.height=ch;const g=c.getContext("2d");g.imageSmoothingQuality="high";const st=S.street(cw,ch,k);
      cells.forEach(([name,q],i)=>{g.save();g.beginPath();g.rect(i*cw,0,cw,ch);g.clip();g.drawImage(st,i*cw,0);g.translate(i*cw+cw/2-14,ch/2+14);g.scale(k,k);
        if(!q)S.today(g,20*D,{buildings:{types:{auto_turret:{turret:{}}}}});else{const m=S.bake(t,{gun:q.gun*D,brain:q.brain*D,light:q.light,hurt:!!q.hurt},k),F=S.FRAME;g.drawImage(m.base,-F/2,-F/2,F,F);g.globalCompositeOperation="lighter";
          if(q.fire){g.save();g.rotate(q.gun*D);g.translate(0.7,0);const h=g.createRadialGradient(0.1,0,0,0.1,0,0.9);h.addColorStop(0,"rgba(255,190,110,0.38)");h.addColorStop(1,"rgba(255,170,90,0)");g.fillStyle=h;g.fillRect(-1,-1,2.2,2);const f=window.__F["fx_gunfire_mz_turret_1"],z=1.2/f.sw;g.drawImage(window.__FI,f.x,f.y,f.w,f.h,(f.ox-f.sw/2)*z,(f.oy-f.sh/2)*z,f.w*z,f.h*z);g.restore();}
          g.drawImage(m.glow,-F/2,-F/2,F,F);}
        g.restore();g.fillStyle="rgba(10,12,14,0.62)";g.fillRect(i*cw,ch-34,cw,34);g.fillStyle="#d9dcda";g.font="600 19px Oswald, sans-serif";g.fillText(name.toUpperCase(),i*cw+14,ch-11);if(i){g.fillStyle="#0c0d0f";g.fillRect(i*cw-1,0,2,ch);}});
      return c.toDataURL("image/png");})()`);
    await save(`${id.toLowerCase()}-close`, url);
  }
if (what === "layers") {
  const url: string = await p.evaluate(`(()=>{const {__T:T,__S:S,__D:D}=window,k=200,n=400,c=document.createElement("canvas");c.width=n*5;c.height=n*3;const g=c.getContext("2d");
    T.TAKES.forEach((t,j)=>[[45,45,0],[-45,100,0],[180,180,0],[135,-90,1],[90,90,1]].forEach(([u,v,h],i)=>{const m=S.bake(t,{gun:u*D,brain:v*D,light:h?0.3:1,hurt:!!h},k);g.save();g.beginPath();g.rect(i*n,j*n,n,n);g.clip();g.fillStyle="#26282b";g.fillRect(i*n,j*n,n,n);g.translate(i*n+n/2,j*n+n/2);g.scale(k,k);g.drawImage(m.base,-1.3,-1.3,2.6,2.6);g.globalCompositeOperation="lighter";g.drawImage(m.glow,-1.3,-1.3,2.6,2.6);g.restore();}));return c.toDataURL("image/png");})()`);
  await save("layers", url);
}
// ─── the basic turret ───
const row = (id: string, cells: string, cw: number): Promise<string> => p.evaluate(`(()=>{const {__B0:B,__S:S,__D:D}=window,b=B.BASICS[${BT.indexOf(id)}],k=300,cw=${cw},ch=520,cells=${cells};
  const c=document.createElement("canvas");c.width=cw*cells.length;c.height=ch;const g=c.getContext("2d");g.imageSmoothingQuality="high";const st=S.street(cw,ch,k),F=S.FRAME;
  cells.forEach(([name,q],i)=>{g.save();g.beginPath();g.rect(i*cw,0,cw,ch);g.clip();g.drawImage(st,i*cw,0);g.translate(i*cw+cw/2-14,ch/2-6);g.scale(k,k);
    if(!q)S.today(g,20*D,{buildings:{types:{auto_turret:{turret:{}}}}});else{const a=q.gun*D,m=S.bake(B.dress(b,{gun:a,hurt:q.hurt||0,kick:q.fire?0.025:0,add:q.add,brain:(q.brain??q.gun)*D,light:q.light}),{gun:a},k,(q.hurt||0)*0.08);g.drawImage(m.base,-F/2,-F/2,F,F);g.globalCompositeOperation="lighter";
      if(q.fire){g.save();g.rotate(a);g.translate(0.7,0);const h=g.createRadialGradient(0.1,0,0,0.1,0,0.9);h.addColorStop(0,"rgba(255,190,110,0.38)");h.addColorStop(1,"rgba(255,170,90,0)");g.fillStyle=h;g.fillRect(-1.2,-1,2.4,2);const f=window.__F["fx_gunfire_mz_turret_1"],z=1.2/f.sw;g.drawImage(window.__FI,f.x,f.y,f.w,f.h,(f.ox-f.sw/2)*z,(f.oy-f.sh/2)*z,f.w*z,f.h*z);g.restore();}
      g.drawImage(m.glow,-F/2,-F/2,F,F);}
    g.restore();g.fillStyle="rgba(10,12,14,0.62)";g.fillRect(i*cw,ch-34,cw,34);g.fillStyle="#d9dcda";g.font="600 19px Oswald, sans-serif";g.fillText(name.toUpperCase(),i*cw+14,ch-11);if(i){g.fillStyle="#0c0d0f";g.fillRect(i*cw-1,0,2,ch);}});
  return c.toDataURL("image/png");})()`);
for (const id of bids.filter((x) => BT.includes(x))) {
  const n = id.toLowerCase();
  if (onB("bclose")) await save(`${n}-close`, await row(id, `[["Today",null],["Idle",{gun:20}],["Firing",{gun:-48,fire:1}],["Lightly damaged",{gun:20,hurt:1}],["Badly damaged",{gun:20,hurt:2}]]`, 440));
  if (onB("bsmart")) await save(`${n}-smart`, await row(id, `[["Basic",{gun:20}],["+ ST-A camera",{gun:20,add:0,brain:-55,light:1}],["+ ST-B dish",{gun:20,add:1,brain:-55,light:1}],["+ ST-C tablet",{gun:20,add:2,brain:-55,light:1}]]`, 480));
  if (what === "blayers") await save(`${n}-angles`, await row(id, `[["-90",{gun:-90}],["180",{gun:180,hurt:2}],["135",{gun:135}],["90",{gun:90,hurt:1}],["-45",{gun:-45}]]`, 440));
}
if (on("game") || on("cue") || on("pair") || onB("bgame") || onB("bsize") || onB("bsmartsize")) {
  await p.addStyleTag({ content: ".dev-gear,.dev-cheats{display:none!important}" });
  await p.evaluate(`[...document.querySelectorAll("button")].find(b=>/solo/i.test(b.textContent)).click()`);
  await p.waitForFunction(`(()=>{const g=window.__game.scene.getScene("Game");return g.host&&g.host.world.twists.drawn})()`, null, { timeout: 40000 });
  await p.waitForTimeout(4000);
  await p.evaluate(`(()=>{const g=window.__game.scene.getScene("Game"),w=g.host.world;w.debug.godMode=true;w.twists.byWave.fill(0);w.waves.number=4;w.special.count=0;w.run.phase="build";w.run.buildTicksLeft=1;})()`);
  await p.waitForFunction(`(()=>{const w=window.__game.scene.getScene("Game").host.world;return w.zombies.aliveCount>=5})()`, null, { timeout: 60000 });
  // The street of the 14.5 stills. Today's turret is a real one and shoots by itself (the nearest zombie, shield or not).
  // The smart one is drawn over the running game: its shots are the game's own, fired from its muzzle at the Screamer.
  await p.evaluate(`(()=>{const {__SH:H,__T:T,__D:D}=window,g=window.__game.scene.getScene("Game"),w=g.host.world,z=w.zombies;w.waves.paused=true;const q=[...w.players.values()][0];window.__game.scene.getScenes(true).forEach(s=>{if(s!==g)s.scene.setVisible(false)});document.querySelectorAll("body *").forEach(e=>{if(e.tagName!=="CANVAS"&&!e.querySelector("canvas"))e.style.visibility="hidden"});
    const C=window.__C={x:21,y:15.4},A=window.__A={x:C.x-4,y:C.y+0.1},B=window.__B={x:C.x+2.5,y:C.y+0.1};
    const G=0.5;const tb=H.addBuildingAt(w,{id:w.buildings.nextId++,type:"auto_turret",gx:Math.round((A.x-0.5)/G),gy:Math.round((A.y-0.5)/G),rot:0,hp:300,ownerId:q.id});if(tb){w.buildings.version++;A.x=(tb.minX+tb.maxX)/2;A.y=(tb.minY+tb.maxY)/2;}window.__tb=tb;
    const cast=[["riot",A.x-3.4,A.y-1.2,A],["walker",A.x-3.9,A.y+2.6,A],["walker",A.x-5.6,A.y-2.6,A],["screamer",B.x+5.0,B.y-1.95,q],["riot",B.x+3.1,B.y+1.5,B],["walker",B.x+1.9,B.y-2.0,B],["walker",B.x+5.4,B.y+0.9,B],["spitter",B.x+7.0,B.y+2.6,B]].map(([t,x,y,f])=>({t,x,y,f,id:H.spawnZombie(w,t,x,y)}));window.__cast=cast;
    const mine=new Set(cast.map(c=>c.id));window.__hold=setInterval(()=>{q.x=q.prevX=C.x-0.7;q.y=q.prevY=C.y+2.3;for(let i=0;i<z.aliveCount;i++){const id=z.aliveIds[i];if(!mine.has(id)){z.x[id]=z.prevX[id]=60;z.y[id]=z.prevY[id]=60;}}
      for(const c of cast){z.x[c.id]=z.prevX[c.id]=c.x;z.y[c.id]=z.prevY[c.id]=c.y;z.hp[c.id]=500;const dx=c.f.x-c.x,dy=c.f.y-c.y,l=Math.hypot(dx,dy);z.vx[c.id]=dx/l*0.4;z.vy[c.id]=dy/l*0.4;if(c.t==="riot")z.facing[c.id]=Math.atan2(dy,dx);if(c.t==="screamer"){z.state[c.id]=H.ZOMBIE_STATE.WINDUP;z.spitTicks[c.id]=12;}else if(c.t==="spitter"){z.state[c.id]=H.ZOMBIE_STATE.CHASE;z.spitTicks[c.id]=50;}}},4);
    const S=cast[3];window.__aim=Math.atan2(S.y-B.y,S.x-B.x);
    window.__shoot=()=>{const a=window.__aim,dx=Math.cos(a),dy=Math.sin(a);H.spawnProjectile(w.projectiles,{x:B.x+dx*0.6,y:B.y+dy*0.6,dirX:dx,dirY:dy,speedMps:40,rangeM:9,damage:3,pierce:1,weaponIndex:0,owner:q.id,advanceM:0,building:tb.id,pushbackM:0});w.events.emit({type:"turret.fired",buildingId:tb.id,x:B.x+dx*0.7,y:B.y+dy*0.7,dirX:dx,dirY:dy});};
    window.__put=(i,st,cue)=>{(window.__s||[]).forEach(x=>x.destroy());window.__s=[];const K="o146_"+Math.random();const add=(k,c,x,y,m,d,bl)=>{g.textures.addCanvas(K+k,c);const im=g.add.image(x,y,K+k).setDisplaySize(m,m).setDepth(d);if(bl)im.setBlendMode(1);window.__s.push(im);};
      const m=window.__S.bake(i<0?null:T.TAKES[i],st,140);add("b",m.base,B.x,B.y,2.6,4.1,false);add("g",m.glow,B.x,B.y,2.6,4.2,true);
      if(cue){const c=document.createElement("canvas");c.width=c.height=224;const h=c.getContext("2d");h.translate(112,112);h.scale(140,140);T.drawCue(h);add("c",c,S.x,S.y,1.6,4.9,false);}};})()`);
  await p.waitForTimeout(7000); // the characters' relit frames land a few seconds in
  const shot = async (i: number, st: string, fire: boolean, cue = false): Promise<string> => {
    await p.evaluate(`window.__put(${i},${st},${cue})`);
    await p.waitForTimeout(900);
    if (fire) {
      // three shots at the real rate (5 a second); the last flash (50 ms: shorter than a frame here) is put in just before the picture
      for (let n = 0; n < 2; n++) { await p.evaluate("window.__shoot()"); await p.waitForTimeout(200); }
      await p.evaluate(`new Promise(r=>{const G=window.__game,f=Object.values(G.scene.getScene("Game")).find(v=>v&&v.photo&&v.photo.turret).photo;G.events.once("prerender",()=>{const A=window.__A,B=window.__B,t=window.__tb,a=window.__aim;f.turret(B.x+Math.cos(a)*0.7,B.y+Math.sin(a)*0.7,Math.cos(a),Math.sin(a));f.turret(A.x+t.aimX*0.7,A.y+t.aimY*0.7,t.aimX,t.aimY);f.update(20);G.loop.sleep();r()})})`);
    } else await p.evaluate(`window.__game.loop.sleep()`);
    const png = (await p.screenshot()).toString("base64");
    await p.evaluate(`window.__game.loop.wake()`);
    return "data:image/png;base64," + png;
  };
  if (onB("bgame") || onB("bsize") || onB("bsmartsize")) {
    // the same street and staging; the smart turret's place is taken by the basic look, beside a real wood barricade
    await p.evaluate(`(()=>{const {__SH:H,__B0:Q,__S:S}=window,g=window.__game.scene.getScene("Game"),w=g.host.world,q=[...w.players.values()][0],B=window.__B;
      for(const [dx,dy] of [[-1.5,0.25]])H.addBuildingAt(w,{id:w.buildings.nextId++,type:"wood_barricade",gx:Math.round((B.x+dx-1)/0.5),gy:Math.round((B.y+dy-0.25)/0.5),rot:0,hp:200,ownerId:q.id});w.buildings.version++;B.x=Math.round((B.x-0.5)/0.5)*0.5+0.5;B.y=Math.round((B.y-0.5)/0.5)*0.5+0.5;
      const Sc=window.__cast[3];window.__aim=Math.atan2(Sc.y-B.y,Sc.x-B.x);
      const old=window.__put;window.__put=(i,st,cue)=>{if(i<10)return old(i,st,cue);const T=S.bake;const t=Q.dress(Q.BASICS[i-10],st);const keep=S.FRAME;(window.__s||[]).forEach(x=>x.destroy());window.__s=[];const m=T(t,st,140,(st.hurt||0)*0.08),K="b146_"+Math.random();for(const [k,c,d,bl] of [["b",m.base,4.1,0],["g",m.glow,4.2,1]]){g.textures.addCanvas(K+k,c);const im=g.add.image(B.x,B.y,K+k).setDisplaySize(keep,keep).setDepth(d);if(bl)im.setBlendMode(1);window.__s.push(im);}};})()`);
    await p.waitForTimeout(1500);
  }
  const FIRE = `{gun:window.__aim,brain:window.__aim,light:1,hurt:false}`;
  if (process.env.DUMP) console.log(await p.evaluate(`JSON.stringify({z:window.__game.scene.getScene("Game").cameras.main.zoom,v:window.__game.scene.getScene("Game").cameras.main.worldView,A:window.__A,B:window.__B,tb:!!window.__tb})`));
  if (on("game")) for (const id of ids) await save(`${id.toLowerCase()}-game`, await shot(ALL.indexOf(id), FIRE, true));
  // crops round a spot, magnified: the smart turret's looks at game size
  const strip = async (name: string, shots: string[], cx: string, w: number, h: number, z: number, caps: string[]): Promise<void> => {
    const url: string = await p.evaluate(`(async()=>{const g=window.__game.scene.getScene("Game"),v=g.cameras.main.worldView,k=1688/v.width,at=${cx},S=${JSON.stringify(shots)},N=${JSON.stringify(caps)},w=${w},h=${h},z=${z};const c=document.createElement("canvas");c.width=S.length*w*z+(S.length-1)*6;c.height=h*z+30;const q=c.getContext("2d");q.imageSmoothingQuality="high";q.fillStyle="#0b0c0e";q.fillRect(0,0,c.width,c.height);
      for(let i=0;i<S.length;i++){const im=new Image();im.src=S[i];await im.decode();q.drawImage(im,Math.max(0,Math.min(1688-w,(at.x-v.x)*k-w/2)),Math.max(0,Math.min(780-h,(at.y-v.y)*k-h/2)),w,h,i*(w*z+6),0,w*z,h*z);q.fillStyle="#d9dcda";q.font="600 17px Oswald, sans-serif";q.fillText(N[i].toUpperCase(),i*(w*z+6)+8,h*z+22);}return c.toDataURL("image/png");})()`);
    await save(name, url);
  };
  if (on("pair")) {
    const idle = `{gun:-0.2,brain:-1.05,light:1,hurt:false}`;
    const hurt = `{gun:-0.2,brain:-1.05,light:0.3,hurt:true}`;
    const all: string[] = [];
    for (const i of [-1, 0, 1, 2]) all.push(await shot(i, idle, false));
    for (const i of [0, 1, 2]) all.push(await shot(i, hurt, false));
    await strip("game-size", all, "window.__B", 150, 170, 2, ["Today's shape, relit", ...ALL, "ST-A damaged", "ST-B damaged", "ST-C damaged"]);
  }
  if (onB("bgame")) for (const id of bids) await save(`${id.toLowerCase()}-game`, await shot(10 + BT.indexOf(id), "{gun:window.__aim,kick:0.025}", true));
  if (onB("bsize")) {
    const shots: string[] = [];
    for (const st of ["{gun:-0.2}", "{gun:2.3}"]) for (const i of [10, 11, 12]) shots.push(await shot(i, st, false));
    for (const i of [10, 11, 12]) shots.push(await shot(i, "{gun:-0.2,hurt:2}", false));
    await strip("bt-game-size", shots, "window.__B", 116, 150, 2, [...BT, ...BT.map((x) => x + " turned"), ...BT.map((x) => x + " damaged")]);
  }
  if (onB("bsmartsize")) {
    const shots: string[] = [];
    for (const i of [10, 11, 12]) for (const n of [0, 1, 2]) shots.push(await shot(i, `{gun:-0.2,brain:-1.05,light:1,add:${n}}`, false));
    await strip("bt-smart-size", shots, "window.__B", 116, 150, 2, BT.flatMap((x) => ["ST-A", "ST-B", "ST-C"].map((y) => x + " + " + y)));
  }
  if (on("cue")) await strip("cue", [await shot(1, FIRE, true), await shot(1, FIRE, true, true)], "({x:(window.__B.x+window.__cast[3].x)/2+0.2,y:(window.__B.y+window.__cast[3].y)/2+0.3})", 640, 430, 1.3, ["Without the cue", "With the cue"]);
}
await b.close();
await s.close();
process.exit(0);
