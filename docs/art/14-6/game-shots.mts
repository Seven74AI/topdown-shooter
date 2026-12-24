// The 14.6 turrets as the real game draws them.   npx tsx docs/art/14-6/game-shots.mts <outDir> <query> <scene,scene,…> [scale] [WxH]
//   query: added to the game's address, e.g. "startwave=4", "startwave=9&blackout=10", "startwave=4&fx=low"
//   scene: a name of SCENES below, with ":crop" (default), ":near" or ":view". `STAGE=5` in the environment forces the decay stage (fog).
// The game runs for real (its rules, light, HUD); the scene only puts turrets and zombies down, then the frames are stepped by hand,
// 1/60 s each, so a moment is exact.
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { loadavg } from "node:os";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url)).replace(/\/$/, "");
const pw = createRequire(ROOT + "/package.json")("playwright");
const [OUT = ".", query = "startwave=4", list = "idle", scale = "2", size = "844x390"] = process.argv.slice(2);
const [W, H] = size.split("x").map(Number) as [number, number];

/** Each scene: JS run in the page. `T`: helpers. put(look, part or -1, dx, dy[, type]) returns the building; `await T.go(seconds)`. */
const SCENES: Record<string, string> = {
  idle: `T.put(0,-1,-3,0);T.put(1,-1,-1,0);T.put(0,0,1,0);T.put(1,1,3,0);await T.go(2);`,
  parts: `T.put(0,0,-3,0);T.put(0,1,-1,0);T.put(1,0,1,0);T.put(1,1,3,0);await T.go(2.6);`,
  fire: `T.put(0,-1,-3,0);T.put(1,-1,-1,0);T.put(0,0,1,0);T.put(1,1,3,0);T.foe(0,0.4,-4);T.foe(1,-4,2.6);T.foe(2,3.2,3.2);await T.go(2.2);await T.untilShot(0.02);`,
  fired: `T.put(0,-1,-3,0);T.put(1,-1,-1,0);T.put(0,0,1,0);T.put(1,1,3,0);T.foe(0,0.4,-4);T.foe(1,-4,2.6);T.foe(2,3.2,3.2);await T.go(2.2);await T.untilShot(0.12);`,
  target1: `T.put(0,0,0,0);T.foe(0,3.9,1.05);await T.go(1.5);T.foe(1,1.35,-3.7);T.foe(0,30,30);await T.untilTurn(0.04);`,
  target2: `T.put(0,0,0,0);T.foe(0,3.9,1.05);await T.go(1.5);T.foe(1,1.35,-3.7);T.foe(0,30,30);await T.go(0.3);await T.untilShot(0.02);`,
  follow: `T.put(1,0,0,0);T.put(0,1,-3,0);T.foe(0,8.5,-7);await T.go(1);`,
  place1: `T.put(0,-1,-1.5,0);T.put(1,-1,1.5,0);await T.go(0.05);`,
  place2: `T.put(0,-1,-1.5,0);T.put(1,-1,1.5,0);await T.go(0.36);`,
  up1: `const a=T.put(0,-1,-1.5,0,0),b=T.put(1,-1,1.5,0,1);await T.go(1);T.up(a);T.up(b);await T.go(0.1);`,
  up2: `const a=T.put(0,-1,-1.5,0,0),b=T.put(1,-1,1.5,0,1);await T.go(1);T.up(a);T.up(b);await T.go(0.25);`,
  up3: `const a=T.put(0,-1,-1.5,0,0),b=T.put(1,-1,1.5,0,1);await T.go(1);T.up(a);T.up(b);await T.go(0.8);`,
  hurt1: `const q=[T.put(0,-1,-3,0),T.put(1,-1,-1,0),T.put(0,0,1,0),T.put(1,1,3,0)];await T.go(1);T.foe(0,-3.7,0.6);T.foe(1,1.7,0.7);q.forEach(b=>T.hp(b,0.55));await T.go(0.12);`,
  hurt2: `const q=[T.put(0,-1,-3,0),T.put(1,-1,-1,0),T.put(0,0,1,0),T.put(1,1,3,0)];await T.go(1);q.forEach(b=>T.hp(b,0.55));await T.go(1);q.forEach(b=>T.hp(b,0.25));await T.go(0.9);`,
  broke1: `const q=[T.put(0,-1,-3,0),T.put(1,-1,-1,0),T.put(0,0,1,0),T.put(1,1,3,0)];await T.go(1);q.forEach(b=>T.kill(b));await T.go(0.12);`,
  broke2: `const q=[T.put(0,-1,-3,0),T.put(1,-1,-1,0),T.put(0,0,1,0),T.put(1,1,3,0)];await T.go(1);q.forEach(b=>T.kill(b));await T.go(0.9);`,
  walls: `T.put(0,0,-0.5,0);T.put(1,1,1,0);T.put(0,-1,2.5,0);T.wall("wood_barricade",-2.5,-1.25);T.wall("reinforced_barricade",-0.5,-1.25);T.wall("metal_barricade",1.5,-1.25);T.wall("spike_trap",0.5,1.5);T.hp(T.put(1,-1,-2.5,0.5),0.5);T.foe(0,1,-3.6);T.foe(1,2.2,-3.2);T.foe(2,-1,1.4);await T.go(1.2);`,
  many: `for(let i=0;i<24;i++)T.put(i&1,(i&3)===3?-1:(i>>1)&1,(i%8)*1.5-5.5,Math.floor(i/8)*1.7-1.7);T.foe(0,0.4,-3.6);T.foe(1,-4,3.4);T.foe(2,3.2,3.4);await T.go(2);`,
  // the build phase's owner dots, two players' turrets
  owners: `T.break();T.put(0,0,-3,-0.4);T.mate(T.put(0,1,-1,-0.4));T.put(1,0,1,-0.4);T.mate(T.put(1,1,3,-0.4));T.aim(T.put(0,0,-4.5,-0.4),200);T.mate(T.aim(T.put(1,1,4.5,-0.4),-80));T.mate(T.put(0,-1,-2,1.2));T.put(1,-1,2,1.2);T.mate(T.wall("wood_barricade",0,1.5));await T.go(1);`,
  bar: `T.break();await T.go(1);`,
  panel: `T.break();const b=T.put(0,-1,0,0);await T.go(1);T.g.repairPanel.tap(T.w,(b.minX+b.maxX)/2,(b.minY+b.maxY)/2);await T.go(0.3);`,
  panelwall: `T.break();const b=T.wall("wood_barricade",0,0);b.hp=Math.round(b.maxHp*0.4);await T.go(1);T.g.repairPanel.tap(T.w,(b.minX+b.maxX)/2,(b.minY+b.maxY)/2);await T.go(0.3);`,
  boss: `T.put(0,0,-3,0);T.put(1,1,3,1);T.put(1,-1,1,1);T.boss(0,-1.7);await T.go(1.5);T.boss(0,-1.7);await T.go(0.2);`,
};

const s = await createServer({ root: ROOT + "/apps/client", configFile: ROOT + "/apps/client/vite.config.ts", cacheDir: `${OUT}/.vite-${process.pid}`, logLevel: "silent", server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false, fs: { allow: [ROOT] } } });
await s.listen();
const b = await pw.chromium.launch();
const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: Number(scale) });
p.on("pageerror", (e: Error) => console.log("PAGE ERROR", e.message, e.stack?.split("\n")[1]));
p.on("console", (m: { type(): string; text(): string }) => m.type() === "error" && console.log("CONSOLE", m.text().slice(0, 200)));
await p.goto(`${s.resolvedUrls!.local[0]}?seed=7&${query}`);
await p.waitForSelector("#start-name", { timeout: 60000 });
await p.waitForTimeout(800);
await p.addStyleTag({ content: ".dev-gear,.dev-cheats{display:none!important}" });
await p.evaluate(`[...document.querySelectorAll("button")].find(b=>/solo/i.test(b.textContent)).click()`);
await p.waitForFunction(`(()=>{const g=window.__game.scene.getScene("Game");return g.host&&g.host.world.twists.drawn})()`, null, { timeout: 40000 });
await p.waitForTimeout(1200);
await p.evaluate(`(()=>{const w=window.__game.scene.getScene("Game").host.world;w.debug.godMode=true;w.twists.byWave.fill(0);w.special.count=0;if(w.run.phase==="build")w.run.buildTicksLeft=1;})()`);
await p.waitForFunction(`window.__game.scene.getScene("Game").host.world.zombies.aliveCount>=5`, null, { timeout: 60000 });
await p.waitForTimeout(3500); // the characters' relit frames land
await p.evaluate(`(async()=>{
  const S=await import("/@fs${ROOT}/packages/shared/src/index.ts");
  const game=window.__game,g=game.scene.getScene("Game"),w=g.host.world,z=w.zombies;
  if(!w.events||!S.buildingStats(w.balance,"smart_turret"))throw new Error("not the game's shared code");
  w.waves.paused=true;const q=[...w.players.values()][0];
  const ids=Array.from(z.aliveIds).slice(0,z.aliveCount),spots=[];
  const C={x:21,y:15.4};const me=[-0.4,2.6];
  const hold=()=>{const st=${Number(process.env.STAGE ?? 0)};if(st)w.decay.stage=st;w.special.count=0;w.waves.paused=true;w.objective.state=0;w.objective.solid=0;w.objective.wave=0;const B=window.__boss;if(B&&w.boss.state)Object.assign(w.boss,{x:C.x+B[0],y:C.y+B[1],prevX:C.x+B[0],prevY:C.y+B[1]});q.x=q.prevX=C.x+me[0];q.y=q.prevY=C.y+me[1];ids.forEach((id,i)=>{const s=spots[i]||[60,60];z.hp[id]=1e6;z.x[id]=z.prevX[id]=C.x+s[0];z.y[id]=z.prevY[id]=C.y+s[1];});};
  const hash=(id)=>{let h=Math.imul(id^(id>>>7),0x9e3779b1);h=Math.imul(h^(h>>>15),0x85ebca6b);h=(h^(h>>>13))>>>0;return [(h>>>13)&1,(h>>>21)&1];};
  let next=1000,now=performance.now();
  const add=(type,dx,dy,rot=0)=>{const st=S.buildingStats(w.balance,type);const r=S.addBuildingAt(w,{id:next++,type,ownerId:q.id,gx:Math.round((C.x+dx-st.widthM/2)*2),gy:Math.round((C.y+dy-st.depthM/2)*2),rot,hp:st.hp});w.events.emit({type:"building.placed",buildingId:r.id,buildingType:type,ownerId:q.id,gx:r.gx,gy:r.gy,rot});return r;};
  game.loop.sleep();
  const frame=()=>{hold();now+=1000/60;game.step(now,1000/60);hold();};
  window.T={
    put(look,part,dx,dy,later){while(hash(next)[0]!==look||(((part>=0)?part:later)!==undefined&&hash(next)[1]!==((part>=0)?part:later)))next++;return add(part>=0?"smart_turret":"auto_turret",dx,dy);},
    aim(b,deg){b.aimX=Math.cos(deg/57.29578);b.aimY=Math.sin(deg/57.29578);w.buildings.version++;return b;},
    mate(b){if(!w.players.has("p9")){S.addPlayer(w,"p9",C.x+0.8,C.y+2.6);const v=g.placeFxView,was=v.slotOf;v.slotOf=(id)=>id==="p9"?1:was(id);}b.ownerId="p9";w.buildings.version++;return b;},
    wall(type,dx,dy){return add(type,dx,dy);},
    foe(i,dx,dy){spots[i]=[dx,dy];},
    hp(b,k){b.hp=Math.round(b.maxHp*k);},
    kill(b){S.damageBuilding(w,b,1e6);},
    up(b){S.setBuildingType(w,b,"smart_turret");w.events.emit({type:"building.upgraded",buildingId:b.id,playerId:q.id,cost:350,toType:"smart_turret",x:(b.minX+b.maxX)/2,y:(b.minY+b.maxY)/2});},
    boss(dx,dy){window.__boss=[dx,dy];},
    break(){w.run.phase="build";w.run.buildTicksLeft=99999;q.wallet=900;},
    async go(s){for(let i=0;i<Math.round(s*60);i++){frame();if(i%20===19)await new Promise(r=>setTimeout(r,0));}},
    shots(){return g.turretView.slots.map(s=>s.shotAt);},
    async untilShot(s){const v=g.turretView,x=v.slots.find(q=>q.id>0);const t=x.shotAt;for(let i=0;i<60&&x.shotAt===t;i++)frame();await this.go(s);},
    async untilTurn(s){const v=g.turretView,x=v.slots.find(q=>q.id>0);const t=x.target;for(let i=0;i<60&&x.target===t;i++)frame();await this.go(s);},
    clear(){for(const b of [...w.buildings.list])S.removeBuilding(w,b.id);spots.length=0;},
    async baked(){g.turretView.constructor;for(let i=0;i<4000;i++){frame();const s=window.__turretBake;await new Promise(r=>setTimeout(r,4));if(s.landed>0&&s.doneMs>=s.startMs&&i>20)return i;}throw new Error("never baked");},
    C,game,g,w,S,frame,
  };
  // warm: every look and part once, so all the sheets are in
  T.put(0,0,-3,0);T.put(1,1,3,0);await T.go(0.5);T.w.buildings.list.forEach(b=>T.hp(b,0.5));await T.baked();T.clear();await T.go(6);
})()`);
for (const item of list.split(",")) {
  const [name, how = "crop"] = item.split(":") as [string, string?];
  await p.evaluate(`(async()=>{T.clear();await T.go(${process.env.FAST ? 0.5 : 5});${SCENES[name]}})()`);
  await p.waitForTimeout(250);
  const at: { x: number; y: number } = await p.evaluate(`(()=>{const v=T.g.cameras.main.worldView,k=${W}/v.width;return {x:(T.C.x-v.x)*k,y:(T.C.y-v.y)*k,k};})()`);
  const [w, h] = how === "near" ? [name === "owners" ? 400 : 300, 130] : [400, 260];
  const clip = how === "view" ? undefined : { x: Math.max(0, Math.min(W - w, at.x - w / 2)), y: Math.max(0, Math.min(H - h, at.y - h / 2)), width: w, height: h };
  writeFileSync(`${OUT}/${query.replace(/[^a-z0-9]+/gi, "-")}${size === "844x390" ? "" : "_" + size}_${name}${how === "crop" ? "" : "_" + how}.png`, await p.screenshot(clip ? { clip } : {}));
}
console.log(query, "bake", await p.evaluate("JSON.stringify(window.__turretBake)"), "load", loadavg()[0]?.toFixed(2));
await b.close();
await s.close();
process.exit(0);
