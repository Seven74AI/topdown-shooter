// Story 15.8 online: a real server, two phones, one that joins late and one that drops and comes back: the same pair, the same line, the same berserk one.
// node docs/art/15-8-the-chained/game/shoot-online.mjs <outDir> [rope|leash]   (the wave draws the kind: when the other one came it ends with 2, start it again)
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
const ROOT = fileURLToPath(new URL("../../../../", import.meta.url)).replace(/\/$/, ""), OUT = process.argv[2], PART = "room", PORT = 27158, KIND = process.argv[3] ?? "";
const req = createRequire(ROOT + "/package.json"), pw = req("playwright");
const srv = spawn(process.execPath, ["--import", "tsx", "src/index.ts"], { cwd: ROOT + "/apps/server", env: { ...process.env, PORT: String(PORT), HOST: "127.0.0.1", LOG_LEVEL: "warn", PGLITE_DIR: OUT + "/pg-" + PART, DEV_CAST: "chained@1", DEV_STARTING_WALLET: "9000", DEV_UNLOCKS: "all", DEV_ADMIN_CHEATS: "1", DEV_ZOMBIE_DAMAGE_SCALE: "0.01" }, stdio: "inherit" });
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
const look = (p) => p.evaluate(`(()=>{const g=${G},w=g.host.world,z=w.zombies,v=g.chainedView,me=w.players.get(g.host.localPlayerId);return {tick:w.tick,phase:w.run.phase,pair:[w.chained.a,w.chained.b],drawn:{...v.drawn},
  chained:[...z.aliveIds.slice(0,z.aliveCount)].filter(i=>(z.type[i]===14||z.type[i]===15)).map(i=>[i,z.state[i],g.zombieView.drawnLook(i),+z.x[i].toFixed(1),+z.y[i].toFixed(1)]),seen:window.__seen,id:g.host.localPlayerId,me:me?[+me.x.toFixed(1),+me.y.toFixed(1)]:null}})()`);
/** Notes what this phone shows from now on, a line per change: the horde's tick, the pair's looks and states, its line; the hits it hears of; and how far my own survivor jumps in a frame. */
const RECORD = `(()=>{const g=${G};window.__seen={acts:[],hits:0,jump:0,odd:0};let px=NaN,py=NaN,was=0;const h0=g.chainedView.handle.bind(g.chainedView);g.chainedView.handle=(e)=>{if(e.type==="chained.swept")window.__seen.hits++;h0(e)};window.__game.events.on("postrender",()=>{const h=g.host,w=h.world,z=w.zombies,d=g.chainedView.drawn;let k="";for(const i of z.aliveIds.slice(0,z.aliveCount))if((z.type[i]===14||z.type[i]===15))k+=g.zombieView.drawnLook(i)+":"+z.state[i]+" ";k+="|"+(d.dragged?"dragged":d.tight?"tight":d.lines?"loose":"none");const L=window.__seen.acts;if(L[L.length-1]?.[1]!==k&&L.length<400)L.push([+h.renderTick.toFixed(1),k]);const m=w.players.get(h.localPlayerId);if(m){if(px===px)window.__seen.jump=Math.max(window.__seen.jump,Math.hypot(m.x-px,m.y-py));px=m.x;py=m.y}})})()`;
const cheat = (p, c) => p.evaluate(`${G}.host.session.room.send("admin.cheat",${JSON.stringify(c)})`);
let fail = 0;
const ok = (c, t) => { console.log(c ? "ok  " : "FAIL", t); if (!c) fail++; };
const t0 = Date.now(), T = () => ((Date.now() - t0) / 1000).toFixed(0) + " s";
/** A thumb on the right stick, at the nearest of the Chained (else the nearest zombie) until done(). */
async function shoot(p, w, h, done, maxS) {
  const cdp = await p.context().newCDPSession(p), q = { x: w * 0.8, y: h * 0.62 }, end = Date.now() + maxS * 1000;
  const pt = (x, y) => [{ x: q.x + x, y: q.y + y, id: 7 }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pt(0, 0) });
  let r = false;
  while (Date.now() < end && !(r = await done())) {
    const a = await p.evaluate(`(()=>{const g=${G},w=g.host.world,z=w.zombies,m=w.players.get(g.host.localPlayerId);let b=0,d=1e9;for(const i of z.aliveIds.slice(0,z.aliveCount)){const e=Math.hypot(z.x[i]-m.x,z.y[i]-m.y)+((z.type[i]===14||z.type[i]===15)?0:1e3);if(e<d){d=e;b=Math.atan2(z.y[i]-m.y,z.x[i]-m.x)}}return b})()`);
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

  await A.evaluate(RECORD); await B.evaluate(RECORD);
  const C = await open(await ctx(844, 390), "Cid", "j/" + code);
  for (const p of [A, B]) await p.evaluate(`${G}.host.session.room.send("build.set_ready",{ready:true})`);
  await Promise.all([inRun(A, "wave"), inRun(B, "wave")]);
  await A.waitForFunction(`window.__charBake?.doneMs>0`, null, { timeout: 120000 }); await B.waitForFunction(`window.__charBake?.doneMs>0`, null, { timeout: 120000 });
  // the two come by the wave's own rule (chained@1); nobody is in god mode: the line hits
  const has = (p, js, ms = 60000) => p.waitForFunction(`(()=>{const g=${G},w=g.host.world,z=w.zombies,d=g.chainedView.drawn,n=[...z.aliveIds.slice(0,z.aliveCount)].filter(i=>(z.type[i]===14||z.type[i]===15));return ${js}})()`, null, { timeout: ms, polling: 20 }).then(() => Date.now(), () => 0);
  const looksOf = (l) => l.chained.map((c) => c[2]).sort().join("+");
  const o = await Promise.all([has(A, "d.lines===1&&n.length===2"), has(B, "d.lines===1&&n.length===2")]);
  ok(o[0] && o[1], "both phones draw the pair with one line");
  const kind = (await A.evaluate(`(()=>{const z=${G}.host.world.zombies;return [...z.aliveIds.slice(0,z.aliveCount)].some(i=>z.type[i]===15)})()`)) ? "leash" : "rope", TAG = kind === "leash" ? "418-online-leash" : "418-online";
  console.log("KIND", kind);
  if (KIND && KIND !== kind) { await b.close(); await s.close(); srv.kill(); process.exit(2); }
  const t = await Promise.all([has(A, "d.tight===1"), has(B, "d.tight===1")]);
  await Promise.all([A.screenshot({ path: `${OUT}/${TAG}-tight-844.png` }), B.screenshot({ path: `${OUT}/${TAG}-tight-568.png` })]);
  const [a1, b1] = await Promise.all([look(A), look(B)]);
  console.log("tight", T(), JSON.stringify({ ...a1, seen: 0 }), JSON.stringify({ ...b1, seen: 0 }));
  ok(t[0] && t[1], `tight on both, ${t[0] - t[1]} ms apart`);
  ok(looksOf(a1) === looksOf(b1) && a1.pair.join() === b1.pair.join(), "the same two bodies and the same two slots on both phones");
  // Cid joins while the pair lives
  await until(C, "/^join/i"); await inRun(C, "wave"); await C.evaluate(RECORD);
  ok(await has(C, "d.lines===1&&n.length===2", 30000), "who joins late sees the pair and its line");
  const [a2, c2] = await Promise.all([look(A), look(C)]);
  console.log("late", T(), JSON.stringify({ ...a2, seen: 0 }), JSON.stringify(c2));
  ok(looksOf(a2) === looksOf(c2), "in the same two bodies");
  // Ben's phone really drops with the pair there and comes back
  await B.context().setOffline(true); await B.evaluate(`${G}.host.session.room.connection.close(4000)`).catch(() => {}); await B.waitForTimeout(900); await B.context().setOffline(false);
  await B.waitForTimeout(6000);
  ok(await has(B, "d.lines===1&&n.length===2", 30000), "back after a drop: the pair and its line again");
  const [a3, b3] = await Promise.all([look(A), look(B)]);
  ok(looksOf(a3) === looksOf(b3) && a3.pair.join() === b3.pair.join(), "still the same two bodies");
  // Ana shoots one: the other runs, on all three phones
  const s1 = await shoot(A, 844, 390, async () => (await look(A)).chained.some((c) => c[1] === 17 || c[1] === 18), 60);
  const r = await Promise.all([A, B, C].map((p) => has(p, `d.dragged===1&&n.length===1`, 8000)));
  await s1.end();
  await Promise.all([A.screenshot({ path: `${OUT}/${TAG}-berserk-844.png` }), B.screenshot({ path: `${OUT}/${TAG}-berserk-568.png` }), C.screenshot({ path: `${OUT}/${TAG}-late-844.png` })]);
  ok(s1.r && r.every(Boolean), "one dies: the other runs and drags the torn line on three phones");
  const s2 = await shoot(A, 844, 390, async () => (await look(A)).chained.length === 0, 60); await s2.end();
  ok(s2.r && (await Promise.all([A, B, C].map((p) => has(p, "n.length===0&&d.tight===0&&d.dragged===0", 8000)))).every(Boolean), "both dead: nothing runs any more on three phones");
  for (const [n, p] of [["Ana", A], ["Ben", B], ["Cid", C]]) { const q = (await look(p)).seen; console.log("SEEN", n, "hits", q.hits, "own largest step in a frame", q.jump.toFixed(3), JSON.stringify(q.acts)); }
} catch (e) { fail++; console.log("FAILED", e.message.slice(0, 300)); }
await b.close(); await s.close(); srv.kill(); console.log(fail ? "FAILURES " + fail : "ALL OK"); process.exit(fail ? 1 : 0);
