// Story 15.5 online: a real server, two phones and one that joins late: the same cold air, the same cut jet, the same fires gone.
// node docs/art/15-5-firefighter/game/shoot-online.mjs <outDir>
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { RECORD, TAKE } from "./mist-peak.mjs";
const ROOT = fileURLToPath(new URL("../../../../", import.meta.url)).replace(/\/$/, ""), OUT = process.argv[2], PART = "room", PORT = 27155;
const req = createRequire(ROOT + "/package.json"), pw = req("playwright");
const srv = spawn(process.execPath, ["--import", "tsx", "src/index.ts"], { cwd: ROOT + "/apps/server", env: { ...process.env, PORT: String(PORT), HOST: "127.0.0.1", LOG_LEVEL: "warn", PGLITE_DIR: OUT + "/pg-" + PART, DEV_CAST: "firefighter@2", DEV_START_WAVE: "2", DEV_DECAY_STAGES: "3", DEV_ADMIN_CHEATS: "1", DEV_ZOMBIE_DAMAGE_SCALE: "0.01" }, stdio: "inherit" });
const { createServer } = await import(req.resolve("vite").replace(/index\.cjs$/, "dist/node/index.js"));
const s = await createServer({ root: ROOT + "/apps/client", configFile: ROOT + "/apps/client/vite.config.ts", logLevel: "silent", cacheDir: OUT + "/.vite-" + PART, server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false, fs: { strict: false }, proxy: { "/api": { target: `http://127.0.0.1:${PORT}`, ws: true, rewrite: (p) => p.replace(/^\/api/, "") } } } });
await s.listen();
const base = s.resolvedUrls.local[0], b = await pw.chromium.launch(), G = `window.__game.scene.getScene("Game")`;
const ctx = (w, h) => b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const open = async (c, name, path = "") => {
  const p = await c.newPage();
  p.on("pageerror", (e) => console.log("PAGE ERROR", name, e.message));
  await p.goto(base + path + "?zdmg=0.01");
  await p.waitForSelector("input", { timeout: 60000 });
  await p.addStyleTag({ content: ".dev-gear,.dev-cheats{display:none!important}" });
  const nm = p.locator('input[placeholder="Name"]').first();
  if (await nm.count()) await nm.fill(name);
  return p;
};
const click = (p, re) => p.evaluate(`(()=>{const b=[...document.querySelectorAll("button")].find(b=>${re}.test(b.textContent.trim())&&!b.disabled);if(b)b.click();return !!b})()`);
const until = async (p, re, n = 80) => { for (let i = 0; i < n; i++) { if (await click(p, re)) return; await p.waitForTimeout(150); } console.log("BUTTONS", await p.evaluate(`[...document.querySelectorAll("button")].map(b=>b.textContent+"|"+b.disabled).join(" ; ")`)); throw new Error("no button " + re); };
const inRun = (p, phase) => p.waitForFunction(`(()=>{const g=window.__game?.scene.getScene("Game");return !!(g&&g.host&&g.host.world.run.phase==="${phase}"&&g.host.world.bodies.placed)})()`, null, { timeout: 90000 });
const look = (p) => p.evaluate(`(()=>{const g=${G},w=g.host.world,z=w.zombies,v=g.firefighterView,me=w.players.get(g.host.localPlayerId);return {
  ff:[...z.aliveIds.slice(0,z.aliveCount)].filter(i=>z.type[i]===10).map(i=>[i,+z.x[i].toFixed(1),+z.y[i].toFixed(1)]),mist:v.slots.filter(m=>m.id>=0).map(m=>+m.t.toFixed(1)),cut:v.cold.n>0&&v.cold.jet.slice(0,v.cold.n).includes(1),
  fires:w.decay.fires.map(f=>f.index).join(","),lit:w.decay.fires.map(f=>+g.cityView.fireView.levelAt(f.x,f.y).toFixed(1)),me:me?[+me.x.toFixed(1),+me.y.toFixed(1)]:null,burning:[...z.aliveIds.slice(0,z.aliveCount)].filter(i=>z.igniteTicks[i]>0).length}})()`);
const cheat = (p, c) => p.evaluate(`${G}.host.session.room.send("admin.cheat",${JSON.stringify(c)})`);
let fail = 0;
const ok = (c, t) => { console.log(c ? "ok  " : "FAIL", t); if (!c) fail++; };
const t0 = Date.now(), T = () => ((Date.now() - t0) / 1000).toFixed(0) + " s";
/** A thumb on the right stick, at the nearest Firefighter (else the nearest zombie) until done(). */
async function shoot(p, w, h, done, maxS) {
  const cdp = await p.context().newCDPSession(p), q = { x: w * 0.8, y: h * 0.62 }, end = Date.now() + maxS * 1000;
  const pt = (x, y) => [{ x: q.x + x, y: q.y + y, id: 7 }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pt(0, 0) });
  let r = false;
  while (Date.now() < end && !(r = await done())) {
    const a = await p.evaluate(`(()=>{const g=${G},w=g.host.world,z=w.zombies,m=w.players.get(g.host.localPlayerId);let b=0,d=1e9;for(const i of z.aliveIds.slice(0,z.aliveCount)){const e=Math.hypot(z.x[i]-m.x,z.y[i]-m.y)+(z.type[i]===10?0:1e3);if(e<d){d=e;b=Math.atan2(z.y[i]-m.y,z.x[i]-m.x)}}return b})()`);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: pt(Math.cos(a) * 55, Math.sin(a) * 55) });
    await p.waitForTimeout(60);
  }
  return { r, end: () => cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }) };
}
try {
  for (let i = 0; i < 100; i++) { try { await fetch(`http://127.0.0.1:${PORT}/health`); break; } catch { await new Promise((r) => setTimeout(r, 200)); } }
  const A = await open(await ctx(844, 390), "Ana");
  await until(A, "/^create/i");
  await A.waitForSelector(".lobby__leave", { timeout: 12000 });
  const code = await A.evaluate(`(()=>{const w=document.createTreeWalker(document.body,4);const out=[];while(w.nextNode()){const t=w.currentNode.textContent.trim();if(/^[A-Z0-9]{4,6}$/.test(t))out.push(t+"@"+w.currentNode.parentElement.className)}return (out.find(x=>/code/.test(x))??out[0]).split("@")[0]})()`);
  const B = await open(await ctx(568, 320), "Ben", "j/" + code);
  await until(B, "/^join/i");
  await B.waitForSelector(".lobby__leave", { timeout: 12000 });
  await until(A, "/^ready/i"); await until(B, "/^ready/i"); await until(A, "/^start/i");
  await Promise.all([inRun(A, "wave"), inRun(B, "wave")]);
  await cheat(A, { cheat: "god", on: true }); await cheat(B, { cheat: "god", on: true });
  await cheat(A, { cheat: "loadout", w0: "flamethrower", w1: "pistol" });
  const C = await open(await ctx(844, 390), "Cid", "j/" + code);
  const before = await look(A);
  console.log("wave", T(), JSON.stringify(before));
  // a Firefighter beside the first car fire
  const f = await A.evaluate(`(()=>{const f=${G}.host.world.decay.fires[0];return f?{i:f.index,x:f.x,y:f.y}:null})()`);
  ok(!!f, "cars burn at the start");
  await cheat(A, { cheat: "spawn", type: "firefighter", count: 1, where: "view", view: { x: f.x - 4, y: f.y - 4, w: 8, h: 8 } });
  const gone = (p) => p.waitForFunction(`!${G}.host.world.decay.fires.some(q=>q.index===${f.i})&&${G}.cityView.fireView.levelAt(${f.x},${f.y})===0`, null, { timeout: 15000 }).then(() => true, () => false);
  const g = await Promise.all([gone(A), gone(B)]);
  const [a1, b1] = await Promise.all([look(A), look(B)]);
  console.log("car", T(), JSON.stringify(a1), JSON.stringify(b1));
  ok(g[0] && g[1] && a1.fires === b1.fires, `the car fire ${f.i} is out on both phones, the others burn: ${a1.fires}`);
  // the jet
  const s1 = await shoot(A, 844, 390, async () => (await look(A)).cut, 60);
  ok(s1.r, "Ana's jet is cut at the cold air on Ana's phone");
  const s2 = await shoot(A, 844, 390, async () => { const [x, y] = await Promise.all([look(A), look(B)]); return x.cut && y.cut && x.mist.length > 0 && y.mist.length > 0; }, 20);
  ok(s2.r, "and on Ben's; both see the mist");
  const [a, b2] = await Promise.all([look(A), look(B)]);
  await Promise.all([A.screenshot({ path: `${OUT}/389-online-844.png` }), B.screenshot({ path: `${OUT}/389-online-568.png` })]);
  console.log("jet", T(), JSON.stringify(a), JSON.stringify(b2));
  await until(C, "/^join/i"); await inRun(C, "wave"); await C.evaluate(RECORD);
  await shoot(A, 844, 390, async () => (await look(C)).mist.length > 0, 20);
  await C.waitForTimeout(600);
  const [a3, c3] = await Promise.all([look(A), look(C)]);
  await C.screenshot({ path: `${OUT}/389-online-late-844.png` });
  console.log("late", T(), JSON.stringify(a3), JSON.stringify(c3));
  const thick = await C.evaluate(TAKE);
  console.log("its mist", JSON.stringify(thick));
  ok(thick.early > 0 && thick.rollingOut <= 0.3, "its mist rolls out thin");
  ok(c3.fires === a3.fires && !c3.fires.split(",").includes(String(f.i)), "who joins later has the same fires: " + c3.fires);
  ok(c3.ff.length === a3.ff.length && c3.mist.length > 0, "and the Firefighters with their mist");
} catch (e) { fail++; console.log("FAILED", e.message.slice(0, 300)); }
await b.close(); await s.close(); srv.kill(); console.log(fail ? "FAILURES " + fail : "ALL OK"); process.exit(fail ? 1 : 0);
