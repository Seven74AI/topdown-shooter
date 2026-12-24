// The 14.5 side objectives as the real game draws them. npx tsx docs/art/14-5/game-shots.mts <outDir> <query> <shot,shot,…> [scale]
//   query: added to the game's address, e.g. "startwave=4" (decay stage 2), "startwave=9&blackout=10", "startwave=4&fx=low"
//   shot:  LOOK:moment[:crop|view|edge] with moment = wait0.4 | u0.52 (held) | p0.35 (paused) | d1.2 (seconds since done) | l0.9 (leaving)
// The game runs for real (its own zombies, light, HUD); only the objective's state is given, so every moment can be looked at.
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { loadavg } from "node:os";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url)).replace(/\/$/, "");
const pw = createRequire(ROOT + "/package.json")("playwright");
const [OUT = ".", query = "startwave=4", list = "GN-E:u0.7", scale = "2"] = process.argv.slice(2);
const s = await createServer({ root: ROOT + "/apps/client", configFile: ROOT + "/apps/client/vite.config.ts", cacheDir: `${OUT}/.vite-${process.pid}`, logLevel: "silent", server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false, fs: { allow: [ROOT] } } });
await s.listen();
const b = await pw.chromium.launch();
const p = await b.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: Number(scale) });
p.on("pageerror", (e: Error) => console.log("PAGE ERROR", e.message));
p.on("console", (m: { type(): string; text(): string }) => m.type() === "error" && console.log("CONSOLE", m.text().slice(0, 200)));
await p.goto(`${s.resolvedUrls!.local[0]}?seed=7&${query}`);
await p.waitForSelector("#start-name", { timeout: 60000 });
await p.waitForTimeout(1000);
await p.addStyleTag({ content: ".dev-gear,.dev-cheats{display:none!important}" });
await p.evaluate(`[...document.querySelectorAll("button")].find(b=>/solo/i.test(b.textContent)).click()`);
await p.waitForFunction(`(()=>{const g=window.__game.scene.getScene("Game");return g.host&&g.host.world.twists.drawn})()`, null, { timeout: 40000 });
await p.waitForTimeout(1500);
await p.evaluate(`(()=>{const w=window.__game.scene.getScene("Game").host.world;w.debug.godMode=true;w.twists.byWave.fill(0);w.special.count=0;if(w.run.phase==="build")w.run.buildTicksLeft=1;})()`);
await p.waitForFunction(`window.__game.scene.getScene("Game").host.world.zombies.aliveCount>=8`, null, { timeout: 60000 });
await p.evaluate(`(()=>{const g=window.__game.scene.getScene("Game"),w=g.host.world,z=w.zombies;w.waves.paused=true;const q=[...w.players.values()][0];
  window.__C={x:21,y:15.4};window.__me=[0.9,1.85];const ids=Array.from(z.aliveIds).slice(0,z.aliveCount);const spots=[[3.7,2.9],[4.5,1.4],[3.5,-2.9],[1.6,3.7],[-3.3,-2.9],[-2.0,3.3],[4.8,-1.4]];
  window.__hold=setInterval(()=>{const C=window.__C;const st=${Number(process.env.STAGE ?? 0)};if(st)w.decay.stage=st;q.x=q.prevX=C.x+window.__me[0];q.y=q.prevY=C.y+window.__me[1];ids.forEach((id,i)=>{const s=spots[i]||[60,60];z.x[id]=z.prevX[id]=C.x+s[0];z.y[id]=z.prevY[id]=C.y+s[1];});},4);
  window.__show=null;let id=100;window.__set=(x)=>{window.__show={id:++id,x:window.__C.x,y:window.__C.y,ageS:1e4,progress:0,held:false,doneS:-1,leaveS:-1,...x};};
  g.objectiveReader.read=()=>window.__show;})()`);
await p.waitForTimeout(5000); // the characters' relit frames land a few seconds in
// `STAGE=5` in the environment forces the decay stage: the fog without the blackout of waves 9 and 10
const LOOK: Record<string, number> = { "AT-A": 30, "AT-B": 30 };
for (const item of list.split(",")) {
  const [code, moment, how = "crop"] = item.split(":") as [string, string, string?];
  const v = Number(moment.replace(/^[a-z]+/, ""));
  const k = moment[0] as string;
  const base = `code:"${code}",holdS:${LOOK[code] ?? 20}`;
  const edge = how === "edge" ? "window.__C.x+30,window.__C.y+8" : "window.__C.x,window.__C.y";
  const set = async (x: string): Promise<void> => { await p.evaluate(`(()=>{const xy=[${edge}];window.__set({${base},${x}});window.__show.x=xy[0];window.__show.y=xy[1];})()`); };
  const more = (x: string): Promise<void> => p.evaluate(`Object.assign(window.__show,{${x}})`);
  await set("ageS:0.02");
  await p.waitForFunction(`window.__objectiveBake.landed>0&&window.__objectiveBake.doneMs>window.__objectiveBake.startMs`, null, { timeout: 90000 });
  if (k === "w") await more(`ageS:${v}`);
  else if (k === "u") await more(`ageS:1e4,held:true,progress:${v}`);
  else if (k === "p") { await more(`ageS:1e4,held:true,progress:${v}`); await p.waitForTimeout(300); await more("held:false"); }
  else if (k === "d") { await more("ageS:1e4,held:true,progress:0.99"); await p.waitForTimeout(400); await more(`held:false,progress:1,doneS:${v}`); }
  else await more(`ageS:1e4,progress:0.45,leaveS:${v}`);
  await p.waitForTimeout(k === "p" ? 750 : 450);
  const at: { x: number; y: number } = await p.evaluate(`(()=>{const g=window.__game.scene.getScene("Game"),v=g.cameras.main.worldView,C=window.__C,k=844/v.width;return {x:(C.x-v.x)*k,y:(C.y-v.y)*k};})()`);
  const w = 392;
  const h = 330;
  const clip = how === "crop" ? { x: Math.max(0, Math.min(844 - w, at.x - w / 2)), y: Math.max(0, Math.min(390 - h, at.y - h / 2 + 10)), width: w, height: h } : undefined;
  writeFileSync(`${OUT}/${query.replace(/[^a-z0-9]+/gi, "-")}_${item.replace(/:/g, "-")}.png`, await p.screenshot(clip ? { clip } : {}));
}
console.log(query, "bake", await p.evaluate("JSON.stringify(window.__objectiveBake)"), "load", loadavg()[0]?.toFixed(2));
await b.close();
await s.close();
process.exit(0);
