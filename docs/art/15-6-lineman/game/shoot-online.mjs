// Story 15.6 online: a real server, two phones, one that joins late and one that drops and comes back: the same machines off, the same flash, back together.
// node docs/art/15-6-lineman/game/shoot-online.mjs <outDir>
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
const ROOT = fileURLToPath(new URL("../../../../", import.meta.url)).replace(/\/$/, ""), OUT = process.argv[2], PART = "room", PORT = 27156;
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
  men:[...z.aliveIds.slice(0,z.aliveCount)].filter(i=>z.type[i]===11).map(i=>[i,+z.x[i].toFixed(1),+z.y[i].toFixed(1)]),off:w.buildings.list.filter(b=>b.off).map(b=>b.id).join(","),all:w.buildings.list.map(b=>b.id+b.type).join(","),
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
    const a = await p.evaluate(`(()=>{const g=${G},w=g.host.world,z=w.zombies,m=w.players.get(g.host.localPlayerId);let b=0,d=1e9;for(const i of z.aliveIds.slice(0,z.aliveCount)){const e=Math.hypot(z.x[i]-m.x,z.y[i]-m.y)+(z.type[i]===11?0:1e3);if(e<d){d=e;b=Math.atan2(z.y[i]-m.y,z.x[i]-m.x)}}return b})()`);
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
  const C = await open(await ctx(844, 390), "Cid", "j/" + code);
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
  await Promise.all([A.screenshot({ path: `${OUT}/398-online-first-844.png` }), B.screenshot({ path: `${OUT}/398-online-second-568.png` })]);
  const [a1, b1] = await Promise.all([look(A), look(B)]);
  console.log("off", T(), JSON.stringify(a1), JSON.stringify(b1));
  ok(a1.seen.flash >= 1 && b1.seen.flash >= 1, "the flash showed on both");
  ok(a1.level === "0,0" && b1.level === "0,0", "and both look dark");
  // Cid joins now, Ben's phone drops and comes back
  await until(C, "/^join/i"); await inRun(C, "wave"); await C.evaluate(RECORD); await C.waitForTimeout(1500);
  const c1 = await look(C);
  await C.screenshot({ path: `${OUT}/398-online-late-844.png` });
  console.log("late", T(), JSON.stringify(c1));
  ok(c1.off.split(",").length === 2 && c1.off === (await look(A)).off && c1.seen.levels.length > 0 && c1.seen.levels.every((l) => l === "0.00/0.00") && c1.seen.flash === 0, "who joins late has them dark from the first picture, no flash, no stutter: " + c1.seen.levels.join(" "));
  ok(c1.rings >= 1, "and the ring");
  await B.context().setOffline(true); await B.evaluate(`${G}.host.session.room.connection.close(4000)`).catch(() => {}); await B.waitForTimeout(1200); await B.context().setOffline(false);
  await B.waitForFunction(`${G}.host.world.tick>0`, null, { timeout: 15000 }); await B.waitForTimeout(3500);
  const b2 = await look(B);
  console.log("back", T(), JSON.stringify(b2));
  ok(b2.off.split(",").length === 2 && b2.off === (await look(A)).off, "who drops and comes back has the same: " + b2.off);
  // killed: 2 s later both are on again, for everyone
  await A.evaluate(`window.__seen.flash=0`); await C.evaluate(`window.__seen.flash=0`);
  const s1 = await shoot(A, 844, 390, async () => (await look(A)).men.length === 0, 40);
  await s1.end();
  const t1 = Date.now();
  ok(s1.r, "Ana kills him");
  const on = await Promise.all([both(A, 0), both(B, 0), both(C, 0)]);
  ok(on.every(Boolean), `all on again on three phones, ${on.map((t) => t - t1).join(" / ")} ms after`);
  await A.waitForTimeout(600);
  const end = await Promise.all([look(A), look(B), look(C)]);
  console.log("on", T(), end.map((e) => JSON.stringify([e.level, e.seen.flash, e.men, e.phase])).join(" "));
  ok(end.every((e) => e.level === "1,1"), "and lit on all three"); ok(end[2].seen.flash >= 1, "the late joiner sees the flash back");
} catch (e) { fail++; console.log("FAILED", e.message.slice(0, 300)); }
await b.close(); await s.close(); srv.kill(); console.log(fail ? "FAILURES " + fail : "ALL OK"); process.exit(fail ? 1 : 0);
