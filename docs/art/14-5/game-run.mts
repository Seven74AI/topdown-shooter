// One side objective played for real, rules and all. npx tsx docs/art/14-5/game-run.mts <outDir> <kind:look> <startwave>
// The survivor is put in the ring, leaves it once, comes back, finishes; the Radio's crate is called in the same wave.
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url)).replace(/\/$/, "");
const pw = createRequire(ROOT + "/package.json")("playwright");
const [OUT = ".", look = "radio:1", wave = "4"] = process.argv.slice(2);
const s = await createServer({ root: ROOT + "/apps/client", configFile: ROOT + "/apps/client/vite.config.ts", cacheDir: `${OUT}/.vite-${process.pid}`, logLevel: "silent", server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false, fs: { allow: [ROOT] } } });
await s.listen();
const b = await pw.chromium.launch();
const p = await b.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 });
p.on("pageerror", (e: Error) => console.log("PAGE ERROR", e.message));
await p.goto(`${s.resolvedUrls!.local[0]}?seed=7&startwave=${wave}&objective=${look}@${wave}`);
await p.waitForSelector("#start-name", { timeout: 60000 });
await p.waitForTimeout(1000);
await p.addStyleTag({ content: ".dev-gear,.dev-cheats{display:none!important}" });
await p.evaluate(`[...document.querySelectorAll("button")].find(b=>/solo/i.test(b.textContent)).click()`);
const G = `const g=window.__game.scene.getScene("Game"),w=g.host.world,o=w.objective,q=[...w.players.values()][0];`;
const state = (): Promise<string> => p.evaluate(`(()=>{${G}return JSON.stringify({state:o.state,progress:o.progress,look:o.look,solid:o.solid,drop:o.drop.phase,tick:w.tick,bake:window.__objectiveBake&&window.__objectiveBake.landed})})()`);
const until = (cond: string): Promise<unknown> => p.waitForFunction(`(()=>{${G}return ${cond}})()`, null, { timeout: 90000 });
const still = async (name: string): Promise<void> => {
  writeFileSync(`${OUT}/run-${look.replace(":", "")}-${name}.png`, await p.screenshot());
  console.log(name, await state());
};
await p.waitForFunction(`(()=>{const g=window.__game.scene.getScene("Game");return g.host&&g.host.world.twists.drawn})()`, null, { timeout: 40000 });
await p.evaluate(`(()=>{${G}w.debug.godMode=true;w.twists.byWave.fill(0);w.special.count=0;if(w.run.phase==="build")w.run.buildTicksLeft=1;window.__at=null;setInterval(()=>{if(window.__at){q.x=q.prevX=o.x+window.__at[0];q.y=q.prevY=o.y+window.__at[1];}},4);})()`);
await until("o.state===1");
await still("1-far");
await p.evaluate("window.__at=[3,4.6]");
await until("w.tick-o.stateTick>40");
await still("2-waiting");
await p.evaluate("window.__at=[1.6,2.3]");
await until("o.progress>=100");
await still("3-held");
await p.evaluate("window.__at=[3,4.6]");
await until("o.state===3");
await p.waitForTimeout(700);
await still("4-paused");
await p.evaluate("window.__at=[1.6,2.3]");
await until("o.state>=4");
await still("5-finishing");
await until("o.state===5&&w.tick-o.stateTick>30");
await still("6-done");
if (look.startsWith("radio")) {
  await p.evaluate(`(()=>{${G}o.drop.wave=w.waves.number;})()`);
  await until("o.drop.phase===1");
  await p.waitForTimeout(1500);
  await still("7-flare");
  await until("o.drop.phase===2");
  await p.evaluate("window.__at=[3,2.6]");
  await p.waitForTimeout(700);
  await still("8-landed");
}
await b.close();
await s.close();
process.exit(0);
