// Choice 24 B online: a real server, two phones; the wave ends as the Lineman dies: the machines wait their 2 s in the build phase, on both.
// Run it alone: two pages and a server in one container. Under load a phone draws too few frames and the "2 s" lines can miss their 0.35 s.
// node docs/art/epic-15-choices-2/game/check-power-online.mjs <outDir>
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
const ROOT = fileURLToPath(new URL("../../../../", import.meta.url)).replace(/\/$/, ""), OUT = process.argv[2], PART = "room", PORT = 27424;
const req = createRequire(ROOT + "/package.json"), pw = req("playwright");
const srv = spawn(process.execPath, ["--import", "tsx", "src/index.ts"], { cwd: ROOT + "/apps/server", env: { ...process.env, PORT: String(PORT), HOST: "127.0.0.1", LOG_LEVEL: "warn", PGLITE_DIR: OUT + "/pg-" + PART, DEV_CAST: "lineman@2", DEV_STARTING_WALLET: "9000", DEV_UNLOCKS: "all", DEV_ADMIN_CHEATS: "1", DEV_ZOMBIE_DAMAGE_SCALE: "0.01" }, stdio: "inherit" });
const { createServer } = await import(req.resolve("vite").replace(/index\.cjs$/, "dist/node/index.js"));
const s = await createServer({ root: ROOT + "/apps/client", configFile: ROOT + "/apps/client/vite.config.ts", logLevel: "silent", cacheDir: OUT + "/.vite-" + PART, server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false, fs: { strict: false }, proxy: { "/api": { target: `http://127.0.0.1:${PORT}`, ws: true, rewrite: (p) => p.replace(/^\/api/, "") } } } });
await s.listen();
const base = s.resolvedUrls.local[0], b = await pw.chromium.launch(), G = `window.__game.scene.getScene("Game")`;
const ctx = (w, h) => b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const open = async (c, name, path = "") => {
  const p = await c.newPage();
  p.on("pageerror", (e) => console.log("PAGE ERROR", name, e.message));
  await p.goto(base + path + "?zdmg=0.01&wallet=9000");
  await p.waitForSelector("input", { timeout: 60000 });
  await p.addStyleTag({ content: ".dev-gear,.dev-cheats{display:none!important}" });
  const nm = p.locator('input[placeholder="Name"]').first();
  if (await nm.count()) await nm.fill(name);
  return p;
};
const click = (p, re) => p.evaluate(`(()=>{const b=[...document.querySelectorAll("button")].find(b=>${re}.test(b.textContent.trim())&&!b.disabled);if(b)b.click();return !!b})()`);
const until = async (p, re, n = 80) => { for (let i = 0; i < n; i++) { if (await click(p, re)) return; await p.waitForTimeout(150); } console.log("BUTTONS", await p.evaluate(`[...document.querySelectorAll("button")].map(b=>b.textContent+"|"+b.disabled).join(" ; ")`)); throw new Error("no button " + re); };
const inRun = (p, phase) => p.waitForFunction(`(()=>{const g=window.__game?.scene.getScene("Game");return !!(g&&g.host&&g.host.world.run.phase==="${phase}"&&g.host.world.bodies.placed)})()`, null, { timeout: 90000 });
const look = (p) => p.evaluate(`(()=>{const g=${G},w=g.host.world,z=w.zombies,v=g.linemanView,me=w.players.get(g.host.localPlayerId);return {tick:w.tick,phase:w.run.phase,
  men:[...z.aliveIds.slice(0,z.aliveCount)].filter(i=>z.type[i]===12).map(i=>[i,+z.x[i].toFixed(1),+z.y[i].toFixed(1)]),off:w.buildings.list.filter(b=>b.off).map(b=>b.id).join(","),all:w.buildings.list.map(b=>b.id+b.type).join(","),
  level:w.buildings.list.map(b=>+v.power.level(b.id).toFixed(2)).join(","),rings:v.drawn.rings,seen:window.__seen,me:me?[+me.x.toFixed(1),+me.y.toFixed(1)]:null}})()`);
/** Notes what this phone shows from now on: flashes, the lowest and highest light of the machines. */
const RECORD = `(()=>{const g=${G},v=g.linemanView;window.__seen={flash:0,levels:[]};window.__game.events.on("postrender",()=>{const x=g.linemanView;if(!x)return;window.__seen.flash=Math.max(window.__seen.flash,x.drawn.flashes);const l=g.host.world.buildings.list.map(b=>x.power.level(b.id).toFixed(2)).join("/");const L=window.__seen.levels;if(l&&L[L.length-1]!==l&&L.length<40)L.push(l)})})()`;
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
    const a = await p.evaluate(`(()=>{const g=${G},w=g.host.world,z=w.zombies,m=w.players.get(g.host.localPlayerId);let b=0,d=1e9;for(const i of z.aliveIds.slice(0,z.aliveCount)){const e=Math.hypot(z.x[i]-m.x,z.y[i]-m.y)+(z.type[i]===12?0:1e3);if(e<d){d=e;b=Math.atan2(z.y[i]-m.y,z.x[i]-m.x)}}return b})()`);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: pt(Math.cos(a) * 55, Math.sin(a) * 55) });
    await p.waitForTimeout(60);
  }
  return { r, end: () => cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }) };
}
try {
  for (let i = 0; i < 100; i++) { try { await fetch(`http://127.0.0.1:${PORT}/health`); break; } catch { await new Promise((r) => setTimeout(r, 200)); } }
  const A = await open(await ctx(844, 390), "Ana");
  await until(A, "/^create/i");
  await A.waitForSelector(".lobby__leave", { timeout: 30000 }).catch(async (e) => { await A.screenshot({ path: `${OUT}/stuck.png` }); throw e; });
  const code = await A.evaluate(`(()=>{const w=document.createTreeWalker(document.body,4);const out=[];while(w.nextNode()){const t=w.currentNode.textContent.trim();if(/^[A-Z0-9]{4,6}$/.test(t))out.push(t+"@"+w.currentNode.parentElement.className)}return (out.find(x=>/code/.test(x))??out[0]).split("@")[0]})()`);
  const B = await open(await ctx(568, 320), "Ben", "j/" + code);
  await until(B, "/^join/i");
  await B.waitForSelector(".lobby__leave", { timeout: 30000 });
  await until(A, "/^ready/i"); await until(B, "/^ready/i"); await until(A, "/^start/i");
  await Promise.all([inRun(A, "build"), inRun(B, "build")]);
  await cheat(A, { cheat: "god", on: true }); await cheat(B, { cheat: "god", on: true });
  await A.evaluate(RECORD); await B.evaluate(RECORD);
  // Ana's machines, 2 m from her
  await A.evaluate(`(()=>{const g=${G},m=g.host.world.players.get(g.host.localPlayerId),at=(type,dx,dy)=>g.host.placeBuilding({type,gx:Math.round((m.x+dx)*2),gy:Math.round((m.y+dy)*2),rot:0});at("auto_turret",1.5,-2);at("floodlight",2.6,1.2)})()`);
  await A.waitForFunction(`${G}.host.world.buildings.list.length===2`, null, { timeout: 8000 }).catch(async () => console.log("BUILT", JSON.stringify(await look(A))));
  for (const p of [A, B]) await p.evaluate(`${G}.host.session.room.send("build.set_ready",{ready:true})`);
  await Promise.all([inRun(A, "wave"), inRun(B, "wave")]);
  const m0 = (await look(A)).me;
  await cheat(A, { cheat: "spawn", type: "lineman", count: 1, where: "view", view: { x: m0[0] + 3, y: m0[1] - 1.5, w: 2.5, h: 2.5 } });
  const both = (p, n) => p.waitForFunction(`${G}.host.world.buildings.list.filter(b=>b.off).length===${n}`, null, { timeout: 20000, polling: 30 }).then(() => Date.now(), () => 0);
  const o = await Promise.all([both(A, 2), both(B, 2)]);
  ok(o[0] && o[1], `both machines are off on both phones, ${Math.abs(o[0] - o[1])} ms apart`);
  await A.waitForTimeout(500);
  await Promise.all([A.screenshot({ path: `${OUT}/425-online-first-844.png` }), B.screenshot({ path: `${OUT}/425-online-second-568.png` })]);
  const [a1, b1] = await Promise.all([look(A), look(B)]);
  console.log("off", T(), JSON.stringify(a1), JSON.stringify(b1));
  ok(a1.seen.flash >= 1 && b1.seen.flash >= 1, "the flash showed on both");
  ok(a1.level === "0,0" && b1.level === "0,0", "and both look dark");
  // Choice 24 B: he dies, and in that moment the wave ends (a cheat clears the few others: the same `endWave` as after the last zombie)
  await cheat(A, { cheat: "leave_last" }); await A.waitForTimeout(400);
  const last = await look(A);
  ok(last.men.length === 1 && last.off.split(",").length === 2, "he is there, both machines off: " + JSON.stringify(last.men));
  const WATCH = `(()=>{const g=${G},w=g.host.world;window.__w=[];let k0="";window.__game.events.on("postrender",()=>{const z=w.zombies,W=g.host.world,men=[...W.zombies.aliveIds.slice(0,W.zombies.aliveCount)].filter(i=>W.zombies.type[i]===12).length,off=W.buildings.list.filter(b=>b.off).length,k=[men,off,W.run.phase,g.linemanView.drawn.flashes>0,W.buildings.list.map(b=>g.linemanView.power.level(b.id)).join("/")].join(" ");if(k!==k0){k0=k;window.__w.push([Math.round(performance.now()),men,off,W.run.phase,g.linemanView.drawn.flashes>0,W.buildings.list.map(b=>g.linemanView.power.level(b.id)).join("/")])}})})()`;
  await A.evaluate(WATCH); await B.evaluate(WATCH);
  const s1 = await shoot(A, 844, 390, async () => (await look(A)).men.length === 0, 40);
  await cheat(A, { cheat: "skip_wave" });
  await s1.end();
  ok(s1.r, "Ana kills him");
  await Promise.all([inRun(A, "build"), inRun(B, "build")]);
  await A.waitForTimeout(300);
  await Promise.all([A.screenshot({ path: `${OUT}/425-online-build-off-844.png` }), B.screenshot({ path: `${OUT}/425-online-build-off-568.png` })]);
  await Promise.all([both(A, 0), both(B, 0)]); await A.waitForTimeout(800);
  for (const [n, p] of [["Ana", A], ["Ben", B]]) {
    const L = await p.evaluate("window.__w"), dead = L.find((r) => r[1] === 0), build = L.find((r) => r[3] === "build"), on = L.find((r) => r[0] >= dead[0] && r[2] === 0);
    ok(build && build[2] === 2, `${n}: the build phase starts with both machines off, ${build[0] - dead[0]} ms after his death`);
    ok(on && Math.abs(on[0] - dead[0] - 2000) < 350, `${n}: both back ${on[0] - dead[0]} ms after his death`);
    ok(!L.some((r) => r[0] >= dead[0] && r[2] === 1), `${n}: together`);
    ok(L.some((r) => r[0] >= on[0] - 100 && r[4]), `${n}: the flash back shows`);
    ok(L.at(-1)[5] === "1/1", `${n}: and both are lit`);
  }
} catch (e) { fail++; console.log("FAILED", e.message.slice(0, 300)); }
await b.close(); await s.close(); srv.kill(); console.log(fail ? "FAILURES " + fail : "ALL OK"); process.exit(fail ? 1 : 0);
