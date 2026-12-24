// Story 14.3 / 14.4: stills of the Screamer and the Riot zombie in the REAL game, each beside the approved plan's picture at the
// same moment. The game loop is stepped by hand (60 fps), so a moment is exact.
//   npx tsx docs/art/14-3/game.mts <outDir> [case,case…]      cases: see CASES; default all, 3 pages at a time
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url)).replace(/\/$/, "");
const pw = createRequire(ROOT + "/package.json")("playwright");
const OUT = process.argv[2] ?? ".";
const ONLY = process.argv[3]?.split(",");
mkdirSync(OUT, { recursive: true });
const s = await createServer({ root: ROOT + "/apps/client", configFile: ROOT + "/apps/client/vite.config.ts", logLevel: "silent", server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false, fs: { allow: [ROOT] } } });
await s.listen();
const b = await pw.chromium.launch();
// eslint-disable-next-line
type P = any;

const PAGE = `(async()=>{
  const SRC="/@fs${ROOT}/packages/shared/src/";
  const Sh={...(await import(SRC+"index.ts")),...(await import(SRC+"zombies/zombiePool.ts")),...(await import(SRC+"combat/damage.ts")),...(await import(SRC+"zombies/zombieTypes.ts"))};
  const Plan=await import("/@fs${ROOT}/docs/art/14-3/src/plan.ts");
  const M=await import("/@fs${ROOT}/docs/art/14-3/src/models.ts");
  const L=await import("/src/render/city/charRelight.ts");
  const game=window.__game,g=game.scene.getScene("Game");
  const make=(w,h)=>{const c=document.createElement("canvas");c.width=w;c.height=h;return c;};
  const bakes=new Map();
  const bake=(type,look,key,ppr)=>{const k=[type,look,key].join();let c=bakes.get(k);if(c)return c;const p=Plan.picOf(type,key),n=Math.ceil(2*p.ext*ppr),src=make(n*2,n*2),q=src.getContext("2d",{willReadFrequently:true});
    q.translate(n,n);(type==="screamer"?M.drawScreamer:M.drawRiot)(q,ppr*2,look,p.k,p.ph);const it=L.relightCharSteps(src,n,2,ppr*2,907,make);let r=it.next();while(!r.done)r=it.next();c=r.value.base;bakes.set(k,c);return c;};
  let t=game.loop.time;
  const S=window.S={Sh,g,w:g.host.world,zoom:0,cx:0,cy:0,
    me:()=>[...g.host.world.players.values()][0],
    step(n=1){const D=1000/60;for(let i=0;i<n;i++){t+=D;const e=game.events;e.emit("prestep",t,D);e.emit("step",t,D);game.scene.update(t,D);e.emit("poststep",t,D);}},
    /** draws the moment (the steps before it draw nothing: much faster) */
    draw(){const r=game.renderer;r.preRender();game.events.emit("prerender",r,t,0);game.scene.render(r);r.postRender();game.events.emit("postrender",r,t,0);},
    /** steps until the zombie has been doing it for sec */
    spawn(type,look,x,y,face){const w=S.w,id=Sh.spawnZombie(w,type,x,y);if((id*7+w.zombies.generation[id])%2!==look)w.zombies.generation[id]++;if(face!==undefined&&type==="riot")w.zombies.facing[id]=face;if(type==="screamer")w.zombies.spitTicks[id]=9999;return id;},
    clear(){const w=S.w;while(w.zombies.aliveCount)Sh.removeZombie(w,w.zombies.aliveIds[0]);},
    spot(){const q=S.me();return [q.x,q.y];},
    /** the plan's picture of a moment: heading h, at ppm px per metre, w x h px */
    plan(type,look,action,at,h,ppm,W,H){const st=Plan.planAt(type,look,action,at),R=Plan.REF_R[type],c=make(W,H),q=c.getContext("2d");q.fillStyle="#26292c";q.fillRect(0,0,W,H);q.translate(W/2,H/2);
      if(st.ringA>0){q.strokeStyle="rgba(224,64,46,"+st.ringA+")";q.lineWidth=(0.05+0.03*st.ringA)*ppm;q.beginPath();q.arc(0,0,st.ringR*ppm,0,7);q.stroke();}
      if(st.waveA>0&&st.waveR>0){q.strokeStyle="rgba(224,64,46,"+st.waveA+")";q.lineWidth=0.14*ppm;q.beginPath();q.arc(0,0,st.waveR*ppm,0,7);q.stroke();}
      q.rotate(h);q.translate(st.fwd*ppm,st.side*ppm);q.globalAlpha=st.alpha;q.filter="brightness("+(1-st.dark)+")";
      const put=(key,a)=>{const m=bake(type,look,key,68),p=Plan.picOf(type,key),sd=2*p.ext*R*ppm*st.scale;q.globalAlpha=st.alpha*a;q.drawImage(m,-sd/2,-sd/2,sd,sd);};
      put(st.a,1);if(st.b)put(st.b,st.w);return c.toDataURL();},
  };
  game.events.on("prerender",()=>{if(S.zoom){const c=g.cameras.main;S.z0=c.zoom;S.sx=c.scrollX;S.sy=c.scrollY;c.setZoom(c.zoom*S.zoom);c.centerOn(S.cx,S.cy);}});
  game.events.on("postrender",()=>{if(S.zoom){const c=g.cameras.main;c.setZoom(S.z0);c.setScroll(S.sx,S.sy);}});
  game.loop.sleep();
  S.ppm=g.cameras.main.zoom;
})()`;

/** Pages whose case is over, kept for the next one (loading and baking takes most of the time). */
const idle: P[] = [];
async function open(query = ""): Promise<P> {
  if (query === "" && idle.length > 0) return idle.pop();
  const p = await b.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 });
  p.on("pageerror", (e: Error) => console.log("PAGE ERROR", e.message));
  p.on("console", (m: { type(): string; text(): string }) => m.type() === "error" && !/Failed to load resource|WebSocket/.test(m.text()) && console.log("CONSOLE", m.text().slice(0, 200)));
  await p.goto(`${s.resolvedUrls!.local[0]}?solo&seed=7${query}`);
  await p.waitForFunction(`(()=>{const g=window.__game&&window.__game.scene.getScene("Game");return !!(g&&g.host&&g.host.world.twists.drawn)})()`, null, { timeout: 60000 });
  await p.addStyleTag({ content: ".dev-gear,.dev-cheats{display:none!important}" });
  await p.waitForFunction(`window.__charBake&&window.__charBake.doneMs>0`, null, { timeout: 240000 });
  await p.evaluate(PAGE);
  await p.evaluate(`(()=>{const w=S.w;w.debug.godMode=true;w.twists.byWave.fill(0);w.special&&(w.special.count=0);w.run.phase="build";w.run.buildTicksLeft=1;S.step(6);w.waves.paused=true;S.clear();S.step(150);S.home=S.spot();})()`);
  return p;
}
const shot = async (p: P, name: string, clip?: object): Promise<void> => {
  await p.evaluate("S.zoom=0;S.draw()");
  await p.screenshot({ path: `${OUT}/${name}.png`, ...(clip ? { clip } : {}) });
};
/** One row of cells: the game's still (zoomed `z` times round the zombie) over the plan's picture at that moment. */
interface Cell { name: string; game: string; plan: string }
async function cell(p: P, id: string, z: number, type: string, look: number, action: string, at: number, name: string, h: string, w = 170): Promise<Cell> {
  // the last frame is drawn again with the camera on the zombie (a zero-length step: nothing moves)
  await p.evaluate(`(()=>{const z=S.w.zombies;S.zoom=${z};S.cx=S.lock?S.lock[0]:z.x[${id}];S.cy=S.lock?S.lock[1]:z.y[${id}];S.draw();S.zoom=0;})()`);
  const buf = await p.screenshot({ clip: { x: 422 - w / 2, y: 195 - w / 2, width: w, height: w } });
  const plan = (await p.evaluate(`S.plan("${type}",${look},"${action}",${at},${h},S.ppm*${z},${w * 2},${w * 2})`)) as string;
  console.log(name, await p.evaluate(`(()=>{const v=S.g.zombieView,m=v.images[${id}],t=v.top[${id}];return m&&m.visible?m.frame.name+(t&&t.visible?" + "+t.frame.name+" "+t.alpha.toFixed(2):""):"-"})()`));
  return { name, game: "data:image/png;base64," + buf.toString("base64"), plan };
}
async function sheet(name: string, cells: Cell[], w = 340): Promise<void> {
  const p = await b.newPage({ viewport: { width: Math.max(400, cells.length * (w + 6)), height: 2 * w + 40 } });
  await p.setContent(`<style>body{margin:0;background:#111;color:#ddd;font:15px sans-serif;display:flex;gap:6px}img{width:${w}px;display:block}</style>` + cells.map((c) => `<div>${c.name}<img src="${c.game}"><img src="${c.plan}"></div>`).join(""));
  await p.waitForTimeout(150);
  await p.screenshot({ path: `${OUT}/${name}.png` });
  await p.close();
}
const CODE = { screamer: ["SC-A", "SC-C"], riot: ["RZ-A", "RZ-C"] } as const;
const HEAD = (id: string): string => `S.g.zombieView.drawnAngle(${id})`;
const f = (sec: number): number => Math.round(sec * 60);

/** `case` or `case@N`: only look N (each page bakes on its own, so looks run side by side). */
const CASES: Record<string, (looks: readonly number[]) => Promise<void>> = {
  async walk(looks) {
    const p = await open();
    for (const type of ["screamer", "riot"] as const) for (const look of looks) {
      const id = `(window.__id)`;
      await p.evaluate(`(()=>{S.clear();S.step(3);const [x,y]=S.spot();window.__id=S.spawn("${type}",${look},x+6,y-1.2,Math.PI);S.step(30);})()`);
      const cells: Cell[] = [];
      for (let k = 0; k < 4; k++) {
        await p.evaluate(`S.step(${f(type === "screamer" ? 0.375 : 0.425)})`);
        const ph = (await p.evaluate(`S.g.zombieView.walkPhase[${id}]`)) as number;
        cells.push(await cell(p, id, 3, type, look, "walk", ph * (type === "screamer" ? 1.5 : 1.7), `${CODE[type][look]} walk ${ph.toFixed(2)}`, HEAD(id)));
      }
      await sheet(`walk-${CODE[type][look]}`, cells);
      await p.evaluate("S.step(1)");
      await shot(p, `view-walk-${CODE[type][look]}`);
    }
    idle.push(p);
  },
  async strike(looks) {
    const p = await open();
    for (const look of looks) {
      await p.evaluate(`(()=>{S.clear();S.step(3);const [x,y]=S.spot();window.__id=S.spawn("screamer",${look},x+0.75,y-1.1);S.w.debug.godMode=false;S.me().hp=9000;const zv=S.g.zombieView,n=zv.strikes;for(let i=0;i<200&&zv.strikes===n;i++)S.step(1);S.t=0;})()`);
      const cells: Cell[] = [];
      let at = 0;
      for (const t of [0.03, 0.1, 0.22, 0.29, 0.38]) {
        await p.evaluate(`S.step(${f(t) - f(at)})`);
        at = t;
        cells.push(await cell(p, "window.__id", 3, "screamer", look, "strike", t, `${CODE.screamer[look]} strike ${t}`, HEAD("window.__id")));
      }
      await sheet(`strike-${CODE.screamer[look]}`, cells);
      await p.evaluate(`(()=>{const zv=S.g.zombieView,n=zv.strikes;for(let i=0;i<200&&zv.strikes===n;i++)S.step(1);S.step(6);S.w.debug.godMode=true;S.me().hp=100;})()`);
      await shot(p, `view-strike-${CODE.screamer[look]}`);
    }
    idle.push(p);
  },
  async scream(looks) {
    const p = await open();
    for (const look of looks) {
      await p.evaluate(`(()=>{S.clear();S.step(3);const [x,y]=S.spot();window.__id=S.spawn("screamer",${look},x+4.5,y-1);for(let k=0;k<5;k++)S.spawn("walker",0,x+5.5+k%2,y-2.6+k*1.2);S.step(40);S.w.zombies.spitTicks[window.__id]=0;for(let i=0;i<300&&!(S.g.zombieView.poses.time(window.__id,1)>=0);i++)S.step(1);S.dbg=[S.w.zombies.state[window.__id],S.w.zombies.spitTicks[window.__id]];})()`);
      const cells: Cell[] = [];
      const secs = `(()=>{const a=S.g.zombieView.poses.time(window.__id,1),u=S.g.zombieView.poses.time(window.__id,2);return a>=0?a:u>=0?1.5+u:-1})()`;
      for (const t of [0.12, 0.3, 0.42, 0.9, 1.45, 1.53, 1.6, 1.9, 2.4, 2.6]) {
        const now = (await p.evaluate(`(()=>{for(let i=0;i<200;i++){const n=${secs};if(n<0||n>=${t}-0.009)return n;S.step(1);}})()`)) as number;
        cells.push(await cell(p, "window.__id", t > 1.5 && t < 1.8 ? 2 : 3, "screamer", look, "scream", now, `${CODE.screamer[look]} ${now.toFixed(2)} s`, HEAD("window.__id")));
        if ([0.9, 1.45, 1.6, 1.9].includes(t)) {
          await p.evaluate("S.step(0);0");
          await shot(p, `view-scream-${CODE.screamer[look]}-${t}`);
        }
      }
      await sheet(`scream-${CODE.screamer[look]}`, cells);
      await p.evaluate("S.step(40)");
      await shot(p, `view-after-${CODE.screamer[look]}`);
    }
    idle.push(p);
  },
  async cancel(looks) {
    const p = await open();
    for (const look of looks) {
      await p.evaluate(`(()=>{S.clear();S.step(3);const [x,y]=S.spot();window.__id=S.spawn("screamer",${look},x+4.5,y-1);S.step(40);S.w.zombies.spitTicks[window.__id]=0;for(let i=0;i<400&&!(S.g.zombieView.poses.time(window.__id,1)>=0.98);i++)S.step(1);S.h=S.g.zombieView.drawnAngle(window.__id);S.lock=[S.w.zombies.x[window.__id],S.w.zombies.y[window.__id]];
        const c=Math.cos(S.h),n=Math.sin(S.h);S.Sh.applyZombieDamage(S.w,window.__id,999,-c,-n,0,S.me().id,"pistol");S.step(2);S.at=0;})()`);
      const cells: Cell[] = [];
      let at = 0.02;
      for (const t of [0.05, 0.12, 0.2, 0.3, 0.6, 1]) {
        await p.evaluate(`S.step(${f(t) - f(at)})`);
        at = t;
        cells.push(await cell(p, "window.__id", 3, "screamer", look, "cancel", 1 + t, `${CODE.screamer[look]} killed +${t}`, "S.h"));
      }
      await sheet(`cancel-${CODE.screamer[look]}`, cells);
      await p.evaluate("S.lock=null");
    }
    idle.push(p);
  },
  async shove(looks) {
    const p = await open();
    for (const look of looks) {
      await p.evaluate(`(()=>{S.clear();S.step(3);const [x,y]=S.spot();window.__id=S.spawn("riot",${look},x+1.6,y-0.3,Math.PI);S.w.debug.godMode=false;S.me().hp=9000;const zv=S.g.zombieView,z=S.w.zombies;for(let i=0;i<300&&!S.Sh.isWindupState(z.state[window.__id]);i++)S.step(1);})()`);
      const cells: Cell[] = [];
      let at = 0;
      for (const t of [0.1, 0.3, 0.38, 0.48, 0.72, 0.85]) {
        await p.evaluate(`S.step(${f(t) - f(at)})`);
        at = t;
        cells.push(await cell(p, "window.__id", 3, "riot", look, "shove", t, `${CODE.riot[look]} shove ${t}`, HEAD("window.__id")));
        if (t === 0.48) await shot(p, `view-shove-${CODE.riot[look]}`);
      }
      await p.evaluate("S.w.debug.godMode=true;S.me().hp=100;const o=S.me();o.x=S.home[0];o.y=S.home[1];0");
      await sheet(`shove-${CODE.riot[look]}`, cells);
    }
    idle.push(p);
  },
  async block(looks) {
    const p = await open();
    for (const look of looks) {
      await p.evaluate(`(()=>{S.clear();S.step(3);const [x,y]=S.spot();window.__id=S.spawn("riot",${look},x+4,y,Math.PI);S.step(20);})()`);
      const at = (await p.evaluate(`(()=>{const q=S.me(),z=S.w.zombies;return [422+(z.x[window.__id]-q.x)*S.ppm/2,195+(z.y[window.__id]-q.y)*S.ppm/2]})()`)) as [number, number];
      await p.mouse.move(at[0], at[1]);
      await p.evaluate("S.step(3)");
      await p.mouse.down();
      const n = (await p.evaluate(`(()=>{const h=S.w.zombies.hp[window.__id];const zv=S.g.zombieView,P=zv.poses;for(let i=0;i<120&&!(S.g.newZombieFx.sparks>0);i++)S.step(1);return {sparks:S.g.newZombieFx.sparks,hp:[h,S.w.zombies.hp[window.__id]],tint:zv.drawnImage(window.__id).tintTopLeft}})()`)) as unknown;
      console.log(CODE.riot[look], "blocked", JSON.stringify(n));
      const cells: Cell[] = [];
      cells.push(await cell(p, "window.__id", 3, "riot", look, "block", 0.31, `${CODE.riot[look]} first bullet`, HEAD("window.__id")));
      await p.evaluate("S.step(3)");
      cells.push(await cell(p, "window.__id", 3, "riot", look, "block", 0.36, "+0.05", HEAD("window.__id")));
      await p.evaluate("for(let i=0;i<60&&!(S.g.newZombieFx.sparks>0&&S.step(1)===undefined);i++)S.step(1)");
      cells.push(await cell(p, "window.__id", 3, "riot", look, "block", 0.6, "a later bullet", HEAD("window.__id")));
      await shot(p, `view-block-${CODE.riot[look]}`);
      await p.mouse.up();
      await p.evaluate("S.step(26)");
      cells.push(await cell(p, "window.__id", 3, "riot", look, "block", 1.2, "up again", HEAD("window.__id")));
      await sheet(`block-${CODE.riot[look]}`, cells);
    }
    idle.push(p);
  },
  async hurt(looks) {
    const p = await open();
    for (const look of looks) {
      await p.evaluate(`(()=>{S.clear();S.step(3);const [x,y]=S.spot();window.__id=S.spawn("riot",${look},x+4,y,Math.PI);S.step(20);const h=S.g.zombieView.drawnAngle(window.__id);S.Sh.applyZombieDamage(S.w,window.__id,20,Math.cos(h),Math.sin(h),0,S.me().id,"pistol");S.step(3);})()`);
      const cells: Cell[] = [];
      let at = 0.03;
      for (const t of [0.05, 0.12, 0.3, 0.45]) {
        await p.evaluate(`S.step(${f(t) - f(at)})`);
        at = t;
        cells.push(await cell(p, "window.__id", 3, "riot", look, "flinch", 0.2 + t, `${CODE.riot[look]} hurt +${t}`, HEAD("window.__id")));
      }
      await sheet(`hurt-${CODE.riot[look]}`, cells);
    }
    idle.push(p);
  },
  async death(looks) {
    const p = await open();
    for (const type of ["screamer", "riot"] as const) for (const look of looks) {
      await p.evaluate(`(()=>{S.clear();S.step(80);const [x,y]=S.spot();window.__id=S.spawn("${type}",${look},x+4,y-0.6,Math.PI);S.step(20);const h=S.h=S.g.zombieView.drawnAngle(window.__id);S.lock=[S.w.zombies.x[window.__id]+Math.cos(h)*0.4,S.w.zombies.y[window.__id]+Math.sin(h)*0.4];S.Sh.applyZombieDamage(S.w,window.__id,999,-Math.cos(h),-Math.sin(h),0,S.me().id,"pistol");S.step(2);})()`);
      const cells: Cell[] = [];
      let at = 0.02;
      for (const t of type === "screamer" ? [0.08, 0.2, 0.3, 0.7, 1] : [0.14, 0.3, 0.42, 0.55, 0.65, 0.78, 1]) {
        await p.evaluate(`S.step(${f(t) - f(at)})`);
        at = t;
        cells.push(await cell(p, "window.__id", 2.5, type, look, "death", t, `${CODE[type][look]} death ${t}`, "S.h"));
      }
      await sheet(`death-${CODE[type][look]}`, cells);
      await p.evaluate("S.lock=null;S.step(1)");
    }
    idle.push(p);
  },
  async kills(looks) {
    const p = await open();
    // fire, axe, saw, shotgun, blast: both types, at 0.35 s and 0.8 s
    for (const type of ["screamer", "riot"] as const) {
      const cells: Cell[] = [];
      for (const [i, weapon] of ["flamethrower", "fire_axe", "chainsaw", "shotgun", "grenades"].entries()) {
        await p.evaluate(`(()=>{S.clear();S.step(110);const [x,y]=S.spot();window.__id=S.spawn("${type}",${i % 2},x+4,y+0.5,Math.PI);S.step(20);const z=S.w.zombies;const h=S.h=S.g.zombieView.drawnAngle(window.__id);S.lock=[z.x[window.__id]+Math.cos(h)*0.3,z.y[window.__id]+Math.sin(h)*0.3];if(${i === 0})z.burnTicks&&(z.burnTicks[window.__id]=60);S.step(2);S.Sh.applyZombieDamage(S.w,window.__id,999,-Math.cos(h),-Math.sin(h),0,S.me().id,"${weapon}");S.step(24);})()`);
        if (i === 0) console.log(type, "smoke wisps", await p.evaluate(`S.g.zombieView.deaths.smoke.imgs.filter((i)=>i.visible&&i.alpha>0).map((i)=>i.alpha.toFixed(2)).join(" ")`));
        cells.push(await cell(p, "window.__id", 2.5, type, i % 2, "death", 0.37, `${CODE[type][i % 2]} ${weapon} 0.37`, "S.h"));
        await p.evaluate("S.step(24)");
        cells.push(await cell(p, "window.__id", 2.5, type, i % 2, "death", 0.77, "0.77", "S.h"));
      }
      await sheet(`kills-${type}`, cells, 260);
      await p.evaluate("S.lock=null");
    }
    idle.push(p);
  },
};
CASES.crowd = async () => {
  const p = await open();
  await scene(p);
  await shot(p, "crowd-night");
  await p.close();
};
CASES.fog = async () => {
  const p = await open();
  await p.evaluate(`(()=>{const w=S.w;w.twists.byWave.fill(1);S.step(3);})()`);
  await scene(p, 40);
  await shot(p, "fog-wave");
  await p.close();
};
CASES.low = async () => {
  const p = await open("&fx=low");
  await scene(p);
  await shot(p, "crowd-lowfx");
  await p.close();
};
CASES.blackout = async () => {
  const p = await open("&blackout=10");
  await scene(p);
  await shot(p, "crowd-blackout");
  await p.close();
};
CASES.stages = async (looks) => {
  const p = await open("&stress=1");
  for (const st of looks.length > 1 ? [2, 3, 4, 5] : looks[0] === 0 ? [2, 3] : [4, 5]) {
    await p.evaluate(`(async()=>{const m=await import("/src/debug/stressScenario.ts");S.clear();m.applyStressStage(S.w,${st});S.step(240);})()`);
    await scene(p, 24);
    await shot(p, `stage-${st}`);
  }
  await p.close();
};
/** Wave 9 as it is played: the late decay and the blackout together. */
CASES.wave9 = async () => {
  const p = await open("&stress=1&blackout=10");
  await p.evaluate(`(async()=>{const m=await import("/src/debug/stressScenario.ts");S.clear();m.applyStressStage(S.w,5);S.step(240);})()`);
  await scene(p);
  await shot(p, "wave9");
  await p.close();
};
/** Close-ups in the blackout: the eyes sit on the heads in every pose (walk, 0.9 s into the warning, scream; walk, shove). */
CASES.eyes = async () => {
  const p = await open("&blackout=10");
  const cells: Cell[] = [];
  for (const look of [0, 1]) {
    await p.evaluate(`(()=>{S.clear();S.step(3);const [x,y]=S.spot();window.__id=S.spawn("screamer",${look},x+4,y-0.4);S.step(20);})()`);
    cells.push(await cell(p, "window.__id", 3, "screamer", look, "walk", 0, `${CODE.screamer[look]} walk`, HEAD("window.__id"), 120));
    await p.evaluate(`(()=>{S.w.zombies.spitTicks[window.__id]=0;for(let i=0;i<300&&!(S.g.zombieView.poses.time(window.__id,1)>=0.9);i++)S.step(1);})()`);
    cells.push(await cell(p, "window.__id", 3, "screamer", look, "scream", 0.9, `${CODE.screamer[look]} warning`, HEAD("window.__id"), 120));
    await p.evaluate("S.step(48)");
    cells.push(await cell(p, "window.__id", 3, "screamer", look, "scream", 1.8, `${CODE.screamer[look]} scream`, HEAD("window.__id"), 120));
  }
  for (const look of [0, 1]) {
    await p.evaluate(`(()=>{S.clear();S.step(3);const [x,y]=S.spot();window.__id=S.spawn("riot",${look},x+4,y-0.4,Math.PI);S.step(20);})()`);
    cells.push(await cell(p, "window.__id", 3, "riot", look, "walk", 0, `${CODE.riot[look]} walk`, HEAD("window.__id"), 120));
    await p.evaluate("S.g.zombieView.blocked(window.__id);S.step(10)");
    cells.push(await cell(p, "window.__id", 3, "riot", look, "block", 0.45, `${CODE.riot[look]} behind the shield`, HEAD("window.__id"), 120));
  }
  await sheet("eyes", cells, 240);
  await p.close();
};
/** A crowd of `n` with every look of both types near the player; one Screamer is 0.9 s into its warning. */
async function scene(p: P, n = 100): Promise<void> {
  await p.evaluate(`(()=>{S.clear();S.step(3);const [x,y]=S.spot();const rnd=((a)=>()=>{a=(a*1103515245+12345)&0x7fffffff;return a/0x7fffffff})(5);
    const sc=S.spawn("screamer",0,x+5,y-2),sd=S.spawn("screamer",1,x-5,y+2.4);S.spawn("riot",0,x+3,y+1.4,Math.PI);S.spawn("riot",1,x-3.4,y-1.6,0);S.spawn("riot",1,x+7,y+1,Math.PI);S.spawn("riot",0,x-7,y,0);
    const T=["walker","walker","walker","runner","crawler","spitter","brute","bloater"];
    for(let i=S.w.zombies.aliveCount;i<${n};i++){const a=rnd()*6.283,d=4.5+rnd()*7;S.spawn(T[Math.floor(rnd()*T.length)],i%2,x+Math.cos(a)*d*1.2,y+Math.sin(a)*d*0.62);}
    S.step(20);S.w.zombies.spitTicks[sc]=0;S.sc=sc;for(let i=0;i<120&&!(S.g.zombieView.poses.time(sc,1)>=0.9);i++)S.step(1);window.__id=sc;})()`);
  console.log("scene", n, "alive", await p.evaluate("S.w.zombies.aliveCount"), "warning at", await p.evaluate("S.g.zombieView.poses.time(S.sc,1)"));
}

const names = (ONLY ?? Object.keys(CASES)).flatMap((n) => (/^(walk|strike|scream|cancel|shove|block|hurt|death|stages)$/.test(n) ? [n + "@0", n + "@1"] : [n]));
const lane = async (): Promise<void> => {
  for (let n = names.shift(); n; n = names.shift()) {
    const t0 = Date.now();
    try {
      const [c, l] = n.split("@") as [string, string?];
      await CASES[c]!(l === undefined ? [0, 1] : [Number(l)]);
      console.log(n, "done in", ((Date.now() - t0) / 1000).toFixed(0), "s");
    } catch (e) {
      console.log(n, "FAILED", String((e as Error).stack).slice(0, 700));
    }
  }
};
await Promise.all([lane(), lane(), lane()]);
await b.close();
await s.close();
process.exit(0);
