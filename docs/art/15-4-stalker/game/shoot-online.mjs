// Story 15.4 online: a real server, two phones and one that joins while the Stalker stands frozen: it stops in one frame at one place on every phone.
// node docs/art/15-4-stalker/game/shoot-online.mjs <outDir> ["&lag=150&loss=1"]
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
const ROOT = fileURLToPath(new URL("../../../../", import.meta.url)).replace(/\/$/, ""), OUT = process.argv[2], PART = process.argv[3] ? "lag" : "room", LAG = process.argv[3] ?? "", PORT = LAG ? 27164 : 27154;
const req = createRequire(ROOT + "/package.json"), pw = req("playwright");
const srv = spawn(process.execPath, ["--import", "tsx", "src/index.ts"], { cwd: ROOT + "/apps/server", env: { ...process.env, PORT: String(PORT), HOST: "127.0.0.1", LOG_LEVEL: "warn", PGLITE_DIR: OUT + "/pg-" + PART, DEV_CAST: "stalker@2", DEV_START_WAVE: "2", DEV_ZOMBIE_DAMAGE_SCALE: "0.01" }, stdio: "inherit" });
const { createServer } = await import(req.resolve("vite").replace(/index\.cjs$/, "dist/node/index.js"));
const s = await createServer({ root: ROOT + "/apps/client", configFile: ROOT + "/apps/client/vite.config.ts", logLevel: "silent", cacheDir: OUT + "/.vite-" + PART, server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false, fs: { strict: false }, proxy: { "/api": { target: `http://127.0.0.1:${PORT}`, ws: true, rewrite: (p) => p.replace(/^\/api/, "") } } } });
await s.listen();
const base = s.resolvedUrls.local[0], b = await pw.chromium.launch(), G = `window.__game.scene.getScene("Game")`;
const ctx = (w, h) => b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const open = async (c, name, path = "") => {
  const p = await c.newPage();
  p.on("pageerror", (e) => console.log("PAGE ERROR", name, e.message));
  await p.goto(base + path + "?zdmg=0.01" + LAG);
  await p.waitForSelector("input", { timeout: 60000 });
  await p.addStyleTag({ content: ".dev-gear,.dev-cheats{display:none!important}" });
  const nm = p.locator('input[placeholder="Name"]').first();
  if (await nm.count()) await nm.fill(name);
  return p;
};
const click = (p, re) => p.evaluate(`(()=>{const b=[...document.querySelectorAll("button")].find(b=>${re}.test(b.textContent.trim())&&!b.disabled);if(b)b.click();return !!b})()`);
const until = async (p, re, n = 80) => { for (let i = 0; i < n; i++) { if (await click(p, re)) return; await p.waitForTimeout(150); } console.log("BUTTONS", await p.evaluate(`[...document.querySelectorAll("button")].map(b=>b.textContent+"|"+b.disabled).join(" ; ")`)); throw new Error("no button " + re); };
const inRun = (p, phase) => p.waitForFunction(`(()=>{const g=window.__game?.scene.getScene("Game");return !!(g&&g.host&&g.host.world.run.phase==="${phase}"&&g.host.world.bodies.placed)})()`, null, { timeout: 90000 });
/** The Stalker as this phone draws it now. */
const look = (p) => p.evaluate(`(()=>{const g=${G},w=g.host.world,z=w.zombies,v=g.zombieView,me=w.players.get(g.host.localPlayerId),id=[...z.aliveIds.slice(0,z.aliveCount)].find(i=>z.type[i]===10)??-1;const i=id<0?null:v.images[id];return {id,state:id<0?-1:z.state[id],x:id<0?null:+z.x[id].toFixed(2),y:id<0?null:+z.y[id].toFixed(2),pic:i?.visible?i.frame.name:"",d:id<0||!me?99:+Math.hypot(z.x[id]-me.x,z.y[id]-me.y).toFixed(1),hp:me?.hp}})()`);
/** Writes down every drawn frame of it from now on. */
const film = (p) => p.evaluate(`(()=>{const f=window.__film=[];if(window.__filming)return;window.__filming=1;window.__game.events.on("postrender",()=>{const g=${G},z=g.host?.world.zombies;if(!z)return;const id=[...z.aliveIds.slice(0,z.aliveCount)].find(i=>z.type[i]===10);if(id===undefined)return;const i=g.zombieView.images[id];if(i?.visible)window.__film.push([performance.now(),z.state[id],i.frame.name,i.x,i.y,i.rotation,g.zombieView.top[id]?.visible===true])})})()`);
/** A thumb resting on the right stick, too short a way to shoot: \`at\`: "watch" it, or look the other "away". */
async function thumb(p, w, h) {
  const cdp = await p.context().newCDPSession(p), q = { x: w * 0.8, y: h * 0.62 }, T = { mode: "away", since: 0, stop: false };
  const pt = (x, y) => [{ x: q.x + x, y: q.y + y, id: 7 }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pt(0, 0) });
  T.done = (async () => { while (!T.stop) {
    const a = await p.evaluate(`(()=>{const g=${G},w=g.host.world,z=w.zombies,m=w.players.get(g.host.localPlayerId);if(!m)return null;const i=[...z.aliveIds.slice(0,z.aliveCount)].find(i=>z.type[i]===10);return i===undefined?null:Math.atan2(z.y[i]-m.y,z.x[i]-m.x)})()`).catch(() => null);
    if (a !== null) { const d = T.mode === "watch" ? a : a + Math.PI; await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: pt(Math.cos(d) * R, Math.sin(d) * R) }); }
    await p.waitForTimeout(40);
  } await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); })();
  return T;
}
const R = 12;
let fail = 0;
const ok = (c, t) => { console.log(c ? "ok  " : "FAIL", t); if (!c) fail++; };
const t0 = Date.now(), T = () => ((Date.now() - t0) / 1000).toFixed(0) + " s";
/** What the film says about the last freeze on it. */
const freeze = (f) => { let n = f.length - 1; while (n > 0 && f[n][1] >= 12) n--; const a = f[n], z = f.slice(n + 1); return { frames: z.length, pic: [...new Set(z.map((q) => q[2]))], before: a?.[2], ran: a ? +Math.hypot(z[0][3] - a[3], z[0][4] - a[4]).toFixed(3) : 0, inMs: a ? Math.round(z[0][0] - a[0]) : 0, slid: +Math.max(...z.map((q) => Math.hypot(q[3] - z[0][3], q[4] - z[0][4]))).toFixed(4), turned: +Math.max(...z.map((q) => Math.abs(q[5] - z[0][5]))).toFixed(4), fade: z.some((q) => q[6]), at: [z[0][3], z[0][4]], t: z[0][0] }; };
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
  console.log("wave", T());
  const C = await open(await ctx(844, 390), "Cid", "j/" + code); // waits at the join screen until it stands frozen
  const ta = await thumb(A, 844, 390), tb = await thumb(B, 568, 320);
  await film(A); await film(B);
  await A.waitForFunction(`(()=>{const g=${G},w=g.host.world,z=w.zombies,m=w.players.get(g.host.localPlayerId),i=[...z.aliveIds.slice(0,z.aliveCount)].find(i=>z.type[i]===10);return i!==undefined&&Math.hypot(z.x[i]-m.x,z.y[i]-m.y)<6})()`, null, { timeout: 60000, polling: 30 });
  await A.screenshot({ path: `${OUT}/378-online-runs-844.png` });
  const t1 = await A.evaluate("performance.now()"); ta.mode = "watch";
  await A.waitForFunction(`window.__film.length&&window.__film[window.__film.length-1][1]>=12`, null, { timeout: 8000, polling: 20 });
  await A.waitForTimeout(2500);
  const [fa, fb] = await Promise.all([A, B].map(async (p) => freeze(await p.evaluate("window.__film"))));
  console.log("A", T(), JSON.stringify(fa), "\nB", JSON.stringify(fb), "\nafter the thumb turned: ms", Math.round(fa.t - t1));
  for (const [n, f] of [["Ana", fa], ["Ben", fb]]) ok(f.pic.length === 1 && /_(still|near)$/.test(f.pic[0]) && f.slid < 0.001 && f.turned < 1e-6 && !f.fade && f.frames > 10, `${n}: one picture (${f.pic}), it slides ${f.slid} m over ${f.frames} frames`);
  ok(Math.hypot(fa.at[0] - fb.at[0], fa.at[1] - fb.at[1]) < 0.05, "at the same place on both");
  await Promise.all([A.screenshot({ path: `${OUT}/378-online-844.png` }), B.screenshot({ path: `${OUT}/378-online-568.png` })]);
  await until(C, "/^join/i"); await inRun(C, "wave");
  await C.waitForFunction(`(()=>{const z=${G}.host.world.zombies;return [...z.aliveIds.slice(0,z.aliveCount)].some(i=>z.type[i]===10)})()`, null, { timeout: 6000 }).catch(() => {});
  await C.waitForTimeout(500);
  const [a2, c2] = await Promise.all([look(A), look(C)]);
  await C.screenshot({ path: `${OUT}/378-online-late-844.png` });
  console.log("late", T(), JSON.stringify(a2), JSON.stringify(c2));
  ok(a2.state === c2.state && a2.state >= 12 && Math.hypot(a2.x - c2.x, a2.y - c2.y) < 0.03, "who joins while it stands sees it stand there");
  const drawn = await C.waitForFunction(`(()=>{const v=${G}.zombieView,z=${G}.host.world.zombies,i=[...z.aliveIds.slice(0,z.aliveCount)].find(i=>z.type[i]===10);return /_(still|near)$/.test(v.images[i]?.frame.name??"")})()`, null, { timeout: 30000 }).then(() => true, () => false);
  console.log("late", T(), JSON.stringify(await look(C)));
  ok(drawn, "and once its pictures are ready, in the frozen one");
  // Walkers stand round Ana and hit too, so her health proves nothing: the film must show the Stalker itself let go.
  const n0 = await A.evaluate("window.__film.length"); ta.mode = "away";
  const went = await A.waitForFunction(`window.__film.slice(${n0}).some(q=>q[1]>0&&q[1]<12)`, null, { timeout: 15000, polling: 30 }).then(() => true, () => false);
  await A.waitForTimeout(1500);
  const after = await A.evaluate(`window.__film.slice(${n0})`);
  await A.screenshot({ path: `${OUT}/378-online-away-844.png` });
  console.log("unwatched", T(), "states", [...new Set(after.map((q) => q[1]))].join(), "moved m", Math.max(...after.map((q) => Math.hypot(q[3] - after[0][3], q[4] - after[0][4]))).toFixed(2));
  ok(went, "nobody looks: it goes on");
  ta.stop = tb.stop = true; await Promise.all([ta.done, tb.done]);
} catch (e) { fail++; console.log("FAILED", e.message.slice(0, 300)); }
await b.close(); await s.close(); srv.kill(); console.log(fail ? "FAILURES " + fail : "ALL OK"); process.exit(fail ? 1 : 0);
