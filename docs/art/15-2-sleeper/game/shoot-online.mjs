// Story 15.2 online: two players and a late joiner see the same bodies; a run saved before the Sleeper's first wave and resumed shows its picture on the card.
// node docs/art/15-2-sleeper/game/shoot-online.mjs <outDir> [room|resume]
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
const ROOT = fileURLToPath(new URL("../../../../", import.meta.url)).replace(/\/$/, ""), OUT = process.argv[2], PART = process.argv[3] ?? "room", PORT = PART === "room" ? 27152 : 27153;
const req = createRequire(ROOT + "/package.json"), pw = req("playwright");
const srv = spawn(process.execPath, ["--import", "tsx", "src/index.ts"], { cwd: ROOT + "/apps/server", env: { ...process.env, PORT: String(PORT), HOST: "127.0.0.1", LOG_LEVEL: "warn", PGLITE_DIR: OUT + "/pg-" + PART, DEV_CAST: "sleeper@2", DEV_START_WAVE: "2", DEV_ZOMBIE_DAMAGE_SCALE: "0.01" }, stdio: "inherit" });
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
const seen = (p) => p.evaluate(`(()=>{const g=${G},w=g.host.world,b=w.bodies,z=w.zombies;const near=(id)=>{for(let i=0;i<b.count;i++)if(Math.hypot(b.x[i]-z.x[id],b.y[i]-z.y[id])<.1)return i;return -1};const sl=[...z.aliveIds.slice(0,z.aliveCount)].filter(i=>z.type[i]===8);return {at:[...b.x].map((x,i)=>[x,b.y[i],b.rot[i],b.look[i]]).slice(0,b.count),drawn:Array.from({length:b.count},(_,i)=>!!g.bodiesView.bodyAt(i)?.visible),lying:sl.filter(i=>z.state[i]===8).map(near).sort(),up:sl.filter(i=>z.state[i]!==8).length,types:[...w.cast.types]}})()`);
let fail = 0;
const ok = (c, t) => { console.log(c ? "ok  " : "FAIL", t); if (!c) fail++; };
const same = (a, c) => JSON.stringify(a) === JSON.stringify(c);
try {
  for (let i = 0; i < 100; i++) { try { await fetch(`http://127.0.0.1:${PORT}/health`); break; } catch { await new Promise((r) => setTimeout(r, 200)); } }
  const ca = await ctx(844, 390), A = await open(ca, "Ana");
  await until(A, "/^create/i");
  await A.waitForSelector(".lobby__leave", { timeout: 12000 });
  const code = await A.evaluate(`(()=>{const w=document.createTreeWalker(document.body,4);const out=[];while(w.nextNode()){const t=w.currentNode.textContent.trim();if(/^[A-Z0-9]{4,6}$/.test(t))out.push(t+"@"+w.currentNode.parentElement.className)}return (out.find(x=>/code/.test(x))??out[0]).split("@")[0]})()`);
  if (PART === "room") {
    const B = await open(await ctx(568, 320), "Ben", "j/" + code);
    await until(B, "/^join/i");
    await B.waitForSelector(".lobby__leave", { timeout: 12000 });
    await until(A, "/^ready/i"); await until(B, "/^ready/i"); await until(A, "/^start/i");
    await Promise.all([inRun(A, "wave"), inRun(B, "wave")]);
    await A.waitForTimeout(1200);
    const [a, bb] = [await seen(A), await seen(B)];
    console.log("A", JSON.stringify({ lying: a.lying, up: a.up, drawn: a.drawn.filter(Boolean).length, types: a.types }));
    ok(a.at.length > 8 && same(a.at, bb.at), `both phones have the same ${a.at.length} places`);
    ok(a.lying.length > 0 && a.drawn.every(Boolean), `${a.lying.length} lying Sleepers: every place still shows its body`);
    await A.screenshot({ path: `${OUT}/online-844.png` });
    await B.screenshot({ path: `${OUT}/online-568.png` });
    const C = await open(await ctx(844, 390), "Cid", "j/" + code);
    await until(C, "/^join/i");
    await inRun(C, "wave");
    await C.waitForTimeout(1500);
    const [a2, c2] = [await seen(A), await seen(C)];
    console.log("late", JSON.stringify({ lying: c2.lying, up: c2.up }), JSON.stringify({ lying: a2.lying, up: a2.up }));
    ok(same(c2.at, a2.at) && same(c2.types, a2.types), "who joins in the middle of the wave has the same places and the same cast");
    // Ana walks up to one that lies (teleport on the server isn't possible: she walks)
    const goal = await A.evaluate(`(()=>{const w=${G}.host.world,b=w.bodies,me=[...w.players.values()].find(p=>p.id===${G}.host.localPlayerId)??[...w.players.values()][0];let m=1e9,r=-1;for(const i of ${JSON.stringify(a2.lying)}){const d=Math.hypot(b.x[i]-me.x,b.y[i]-me.y);if(d<m){m=d;r=i}}return [r,m,me.x,me.y]})()`);
    console.log("nearest", JSON.stringify(goal));
    await C.screenshot({ path: `${OUT}/online-late-844.png` });
  } else {
    await until(A, "/^ready/i"); await until(A, "/^start/i");
    await inRun(A, "build");
    const before = await seen(A);
    await A.touchscreen.tap(844 - 30, 35);
    await until(A, "/save/i"); await A.waitForTimeout(500);
    await click(A, "/^(save|yes)/i");
    await A.waitForSelector(".saved-games__resume", { timeout: 20000 }).catch(async () => { console.log((await A.evaluate("document.body.innerText")).slice(0, 400)); });
    await A.close();
    const R = await open(ca, "Ana"); // a fresh page: nothing is baked
    await R.waitForSelector(".saved-games__resume:not([disabled])", { timeout: 20000 });
    await R.evaluate(`document.querySelector(".saved-games__resume").click()`);
    await R.waitForSelector(".lobby__leave", { timeout: 15000 });
    await until(R, "/^ready/i"); await until(R, "/^start/i");
    await inRun(R, "build");
    await R.evaluate(`(()=>{window.__c=[];window.__b=null;window.__b0=performance.now();window.__game.events.on("postrender",()=>{const g=${G},m=g.hudModel;if(window.__b===null&&g.bodiesView.bodyAt(0)?.visible)window.__b=Math.round(performance.now()-window.__b0);const h=window.__game.scene.getScenes(true).find(s=>s.card),t=window.__game.textures;if(m.cardType==="sleeper")window.__c.push([Math.round(m.cardAgeMs),!!h?.card?.zombie?.visible,Math.round(performance.now())])})})()`);
    await R.waitForFunction(`window.__c.length&&window.__c.at(-1)[0]>2300`, null, { timeout: 60000 });
    await R.screenshot({ path: `${OUT}/resumed-844.png` });
    const c = await R.evaluate("window.__c");
    console.log("card frames", c.length, "first", JSON.stringify(c[0]), "first with a picture", JSON.stringify(c.find((x) => x[1]) ?? null));
    const got = await R.waitForFunction(`window.__c.some(x=>x[1])||window.__c.at(-1)[0]>6000`, null, { timeout: 60000 }).then(() => R.evaluate("window.__c.find(x=>x[1])??null"));
    console.log("picture in the window at", JSON.stringify(got), await R.evaluate("JSON.stringify([window.__charBake.startMs,window.__charBake.landed,window.__charBake.fromWorker])"));
    ok(got && got[0] < 6000, "the picture shows while the card stands");
    const after = await seen(R);
    console.log("bodies drawn", after.drawn.filter(Boolean).length, "first after", await R.evaluate("window.__b"), "ms");
    ok(same(before.at, after.at) && after.at.length > 8, "resumed: the same bodies in the same places");
  }
} catch (e) { console.log("STOPPED", e.message.split("\n")[0]); for (const c of b.contexts()) for (const p of c.pages()) console.log((await p.evaluate("document.body.innerText")).slice(0, 300)); fail++; }
await b.close(); await s.close(); srv.kill("SIGTERM"); setTimeout(() => process.exit(fail ? 1 : 0), 500);
