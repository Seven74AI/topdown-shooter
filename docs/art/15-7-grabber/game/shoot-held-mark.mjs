// Story 15.7: the held teammate's mark at the screen edge, two looks beside the downed one.   node docs/art/15-7-grabber/game/shoot-held-mark.mjs <outDir>
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const ROOT = fileURLToPath(new URL("../../../../", import.meta.url)).replace(/\/$/, ""), OUT = process.argv[2];
const req = createRequire(ROOT + "/package.json");
const { createServer } = await import(req.resolve("vite").replace(/index\.cjs$/, "dist/node/index.js"));
const s = await createServer({ root: ROOT + "/apps/client", configFile: ROOT + "/apps/client/vite.config.ts", logLevel: "silent", cacheDir: OUT + "/.vite-mark", server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false, fs: { strict: false } } });
await s.listen();
const b = await req("playwright").chromium.launch();
const G = `window.__game.scene.getScene("Game")`, H = `window.__game.scene.getScene("Hud")`;
const p = await (await b.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true })).newPage();
p.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
await p.goto(s.resolvedUrls.local[0] + "?seed=5");
await p.waitForSelector("#start-name", { timeout: 60000 });
await p.addStyleTag({ content: ".dev-gear,.dev-cheats{display:none!important}" });
await p.evaluate(`[...document.querySelectorAll("button")].find(b=>/solo/i.test(b.textContent)).click()`);
await p.waitForFunction(`(()=>{const g=window.__game?.scene.getScene("Game");return g&&g.host&&g.host.world.bodies.placed})()`, null, { timeout: 60000 });
await p.waitForFunction(`window.__charBake?.doneMs>0`, null, { timeout: 120000 });
// a friend 14 m to the right, up: held (or down)
await p.evaluate(`(async()=>{const S=await import("/@fs${ROOT}/packages/shared/src/index.ts");const h=${G}.host,w=h.world;w.debug.godMode=true;w.run.buildTicksLeft=1e5;const me=[...w.players.values()][0];const q=S.addPlayer(w,"bo",me.x+16,me.y-1.5);window.__q=q;const info=h.playerInfo.bind(h);h.playerInfo=(id)=>id==="bo"?{...info(me.id),slot:1,name:"Bo"}:info(id);
window.__mode=(m)=>{q.status=m==="downed"?"downed":"alive";q.downedTicksLeft=280;clearInterval(window.__i);if(m!=="downed")window.__i=setInterval(()=>{q.grabPhase=3;q.grabDx=127;q.grabTick=w.tick-20;q.grabEndTick=w.tick+75;q.grabSafeTicks=0},5);else{q.grabPhase=0}}})()`);
const shot = async (name, prep) => {
  await p.evaluate(prep);
  await p.waitForTimeout(1200);
  await p.screenshot({ path: `${OUT}/${name}.png` });
  console.log(name, await p.evaluate(`(()=>{const h=${H};return h.names[1].text+" "+h.mateArrows[1].visible})()`));
};
await shot("mark-downed-today", `window.__mode("downed")`);
await shot("mark-held-a", `window.__mode("held")`);
// B: the same arrow and words, the clock ring of the held player round a dot in place of the arms
await shot("mark-held-b", `(()=>{const h=${H};h.drawHands=(g)=>{const k=h.arrowDpr;g.clear();g.fillStyle(0xffffff,1).fillCircle(0,0,2.2*k);g.lineStyle(2*k,0x000000,.45);g.beginPath().arc(0,0,6*k,0,Math.PI*2).strokePath();g.lineStyle(2.4*k,0xffffff,1);g.beginPath().arc(0,0,6*k,-Math.PI/2,-Math.PI/2+Math.PI*2*.75).strokePath()};h.heldCross.fill(false)})()`);
await b.close(); await s.close(); process.exit(0);
