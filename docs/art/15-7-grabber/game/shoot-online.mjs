// Story 15.7 online: a real server, two phones, one that joins late and one that drops and comes back: the same player held, free together.
// node docs/art/15-7-grabber/game/shoot-online.mjs <outDir>
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
const ROOT = fileURLToPath(new URL("../../../../", import.meta.url)).replace(/\/$/, ""), OUT = process.argv[2], PART = "room", PORT = 27157;
const req = createRequire(ROOT + "/package.json"), pw = req("playwright");
const srv = spawn(process.execPath, ["--import", "tsx", "src/index.ts"], { cwd: ROOT + "/apps/server", env: { ...process.env, PORT: String(PORT), HOST: "127.0.0.1", LOG_LEVEL: "warn", PGLITE_DIR: OUT + "/pg-" + PART, DEV_CAST: "grabber@2", DEV_STARTING_WALLET: "9000", DEV_UNLOCKS: "all", DEV_ADMIN_CHEATS: "1", DEV_ZOMBIE_DAMAGE_SCALE: "0.01" }, stdio: "inherit" });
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
const look = (p) => p.evaluate(`(()=>{const g=${G},w=g.host.world,z=w.zombies,v=g.grabberView,me=w.players.get(g.host.localPlayerId);return {tick:w.tick,phase:w.run.phase,held:[...w.players.values()].filter(q=>q.grabPhase===3).map(q=>q.id).join(","),
  grabbers:[...z.aliveIds.slice(0,z.aliveCount)].filter(i=>z.type[i]===12).map(i=>[i,z.state[i],+z.x[i].toFixed(1),+z.y[i].toFixed(1)]),drawn:{...v.drawn},seen:window.__seen,id:g.host.localPlayerId,me:me?[+me.x.toFixed(1),+me.y.toFixed(1)]:null}})()`);
/** Notes what this phone shows from now on, a line per change: the horde's tick, who is held, the Grabber's picture; and how far my own survivor jumps in a frame. */
const RECORD = `(()=>{const g=${G};window.__seen={acts:[],jump:0};let px=NaN,py=NaN;window.__game.events.on("postrender",()=>{const h=g.host,w=h.world,z=w.zombies;if(!g.grabberView)return;const held=[...w.players.values()].filter(q=>q.grabPhase===3).map(q=>q.id).join("+");let pic="";for(const i of z.aliveIds.slice(0,z.aliveCount))if(z.type[i]===12)pic+=(/_(reach|snatch|hold|slip|death)/.exec(g.zombieView.images[i]?.frame.name??"")?.[1]??"walk")+" ";const k=held+"|"+pic.trim()+"|"+g.grabberView.drawn.clocks,L=window.__seen.acts;if(L[L.length-1]?.[1]!==k&&L.length<400)L.push([+h.renderTick.toFixed(1),k]);const m=w.players.get(h.localPlayerId);if(m){if(held.includes(m.id)&&px===px)window.__seen.jump=Math.max(window.__seen.jump,Math.hypot(m.x-px,m.y-py));px=held.includes(m.id)?m.x:NaN;py=m.y}})})()`;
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
  const C = await open(await ctx(844, 390), "Cid", "j/" + code);
  for (const p of [A, B]) await p.evaluate(`${G}.host.session.room.send("build.set_ready",{ready:true})`);
  await Promise.all([inRun(A, "wave"), inRun(B, "wave")]);
  await A.waitForFunction(`window.__charBake?.doneMs>0`, null, { timeout: 120000 }); await B.waitForFunction(`window.__charBake?.doneMs>0`, null, { timeout: 120000 });
  const ben = (await look(B)).id, held = (p, id, yes) => p.waitForFunction(`(()=>{const q=${G}.host.world.players.get("${ben}");return !!q&&(q.grabPhase===3)===${yes}})()`, null, { timeout: 25000, polling: 20 }).then(() => Date.now(), () => 0);
  /** A Grabber by Ben: it walks up and warns by itself. */
  const send = async () => { const m = (await look(B)).me; await cheat(B, { cheat: "spawn", type: "grabber", count: 1, where: "view", view: { x: m[0] + 0.8, y: m[1] - 0.6, w: 1.2, h: 1.2 } }); };
  await send();
  const o = await Promise.all([held(A, ben, true), held(B, ben, true)]);
  ok(o[0] && o[1], `Ben is held on both phones, ${o[0] - o[1]} ms after his own`);
  await A.waitForTimeout(900);
  await Promise.all([A.screenshot({ path: `${OUT}/409-online-first-844.png` }), B.screenshot({ path: `${OUT}/409-online-held-568.png` })]);
  const [a1, b1] = await Promise.all([look(A), look(B)]);
  console.log("held", T(), JSON.stringify({ ...a1, seen: 0 }), JSON.stringify({ ...b1, seen: 0 }));
  ok(a1.drawn.clocks === 1 && b1.drawn.clocks === 1 && a1.drawn.over >= 1 && b1.drawn.over >= 1, "clock and arm on both");
  const f = await Promise.all([held(A, ben, false), held(B, ben, false)]);
  ok(f[0] && f[1], `free on both, ${f[0] - f[1]} ms after his own; he was held ${((f[1] - o[1]) / 1000).toFixed(1)} s`);
  // Cid joins in a hold (the same Grabber takes Ben again after his 3 s)
  await C.waitForTimeout(3000);
  if (!(await look(A)).grabbers.length) await send();
  await held(A, ben, true);
  await until(C, "/^join/i"); await inRun(C, "wave"); await C.evaluate(RECORD);
  const c1 = await look(C);
  await C.screenshot({ path: `${OUT}/409-online-late-844.png` });
  console.log("late", T(), JSON.stringify(c1), JSON.stringify((await look(A)).held));
  if (!c1.held) { await held(C, ben, true); await C.waitForTimeout(400); await C.screenshot({ path: `${OUT}/409-online-late-844.png` }); }
  const first = (await look(C)).seen.acts[0][1];
  ok(/^p1\|.*\|1$/.test(first) || (await look(C)).held === ben, /^p1/.test(first) ? "who joins in the middle of it sees him held at once" : "the late joiner sees the next hold (this one was over when they were in)");
  // Ben's phone really drops in a hold and comes back
  if (!(await look(A)).held) await held(A, ben, true);
  await B.context().setOffline(true); await B.evaluate(`${G}.host.session.room.connection.close(4000)`).catch(() => {}); await B.waitForTimeout(900); await B.context().setOffline(false);
  await B.waitForFunction(`${G}.host.world.tick>0`, null, { timeout: 15000 }); await B.waitForTimeout(6000);
  const [a2, b2] = await Promise.all([look(A), look(B)]);
  console.log("back", T(), JSON.stringify({ ...a2, seen: 0 }), JSON.stringify({ ...b2, seen: 0 }));
  if (!(await look(A)).grabbers.length) await send();
  ok(await held(B, ben, true), "back, he can be held again");
  // Ana shoots it off him
  // the late joiner's still: their pictures are there by now
  await C.waitForFunction(`/^p1\\|hold\\|1/.test(window.__seen.acts.at(-1)?.[1]??"")`, null, { timeout: 60000, polling: 30 }).then(() => C.screenshot({ path: `${OUT}/409-online-late-844.png` }), () => ok(false, "the late joiner sees the hold's pictures"));
  const s1 = await shoot(A, 844, 390, async () => (await look(A)).grabbers.length === 0, 40);
  await s1.end();
  ok(s1.r, "Ana kills it");
  const on = await Promise.all([held(A, ben, false), held(B, ben, false), held(C, ben, false)]);
  ok(on.every(Boolean), "he is free on three phones");
  for (const [n, p] of [["Ana", A], ["Ben", B], ["Cid", C]]) { const q = (await look(p)).seen; console.log("SEEN", n, "own jump in a hold", q.jump.toFixed(3), JSON.stringify(q.acts)); if (n === "Ben") ok(q.jump < 0.05, "his own survivor never jumped in a hold"); }
} catch (e) { fail++; console.log("FAILED", e.message.slice(0, 300)); }
await b.close(); await s.close(); srv.kill(); console.log(fail ? "FAILURES " + fail : "ALL OK"); process.exit(fail ? 1 : 0);
