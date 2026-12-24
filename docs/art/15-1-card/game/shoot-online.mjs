// Story 15.1: the card in one online room: two players, a tap on one's card, a late joiner.   node docs/art/15-1-card/game/shoot-online.mjs <outDir> [late]   ("late": the late joiner, without the wait in the menu)
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
const ROOT = fileURLToPath(new URL("../../../../", import.meta.url)).replace(/\/$/, ""), OUT = process.argv[2], PORT = 27117, LATE = process.argv[3] === "late";
const req = createRequire(ROOT + "/package.json"), pw = req("playwright");
const srv = spawn(process.execPath, ["--import", "tsx", "src/index.ts"], { cwd: ROOT + "/apps/server", env: { ...process.env, PORT: String(PORT), HOST: "127.0.0.1", LOG_LEVEL: "warn", PGLITE_DIR: OUT + "/pg", DEV_CAST: "screamer@4,riot@6", DEV_START_WAVE: "4", DEV_ZOMBIE_DAMAGE_SCALE: "0.01" }, stdio: "inherit" });
const { createServer } = await import(req.resolve("vite").replace(/index\.cjs$/, "dist/node/index.js"));
const s = await createServer({ root: ROOT + "/apps/client", configFile: ROOT + "/apps/client/vite.config.ts", logLevel: "silent", cacheDir: OUT + "/.vite", server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false, fs: { strict: false }, proxy: { "/api": { target: `http://127.0.0.1:${PORT}`, ws: true, rewrite: (p) => p.replace(/^\/api/, "") } } } });
await s.listen();
const base = s.resolvedUrls.local[0];
const b = await pw.chromium.launch();
const G = `window.__game.scene.getScene("Game")`, M = `${G}.hudModel`;
const open = async (name, w, h, path = "") => {
  const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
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
const until = async (p, re) => { for (let i = 0; i < 80; i++) { if (await click(p, re)) return; await p.waitForTimeout(150); } console.log("BUTTONS", await p.evaluate(`[...document.querySelectorAll("button,input")].map(b=>b.textContent+"|"+(b.value??"")+"|"+b.disabled).join(" ; ")`)); throw new Error("no button " + re); };
const info = (p) => p.evaluate(`(()=>{const g=${G},m=g.hudModel,w=g.host?.world;return JSON.stringify({phase:w?.run.phase,wave:w?.waves.number,coming:w?.cast.coming,types:w&&[...w.cast.types],card:m.cardType,cardWave:m.cardWave,age:Math.round(m.cardAgeMs),banner:m.bannerText})})()`);
let fail = 0;
const ok = (c, t) => { console.log(c ? "ok  " : "FAIL", t); if (!c) fail++; };
try {
  for (let i = 0; i < 100; i++) { try { await fetch(`http://127.0.0.1:${PORT}/health`); break; } catch { await new Promise((r) => setTimeout(r, 200)); } }
  const A = await open("Ana", 844, 390);
  await until(A, "/^create/i");
  await A.waitForSelector(".lobby__leave", { timeout: 12000 });
  const code = await A.evaluate(`(()=>{const w=document.createTreeWalker(document.body,4);const out=[];while(w.nextNode()){const t=w.currentNode.textContent.trim();if(/^[A-Z0-9]{4,6}$/.test(t))out.push(t+"@"+w.currentNode.parentElement.className)}return out})()`).then((l) => { console.log(l); return (l.find((x) => /code/.test(x)) ?? l[0]).split("@")[0]; });
  console.log("room made");
  const B = await open("Ben", 568, 320, "j/" + code);
  await until(B, "/^join/i");
  await B.waitForSelector(".lobby__leave", { timeout: 12000 });
  await until(A, "/^ready/i"); await until(B, "/^ready/i"); await until(A, "/^start/i");
  const up = (p) => p.waitForFunction(`(()=>{const g=window.__game?.scene.getScene("Game");return g&&g.host&&/build|wave/.test(g.host.world.run.phase)&&${M}.cardType!==""})()`, null, { timeout: 60000 });
  // The dev start at wave 4 leaves no time to bake the zombie: both hold the menu open (the card waits for it) until it is baked.
  const menu = async (p, w) => {
    await p.waitForFunction(`(()=>{const g=window.__game?.scene.getScene("Game");return g&&g.host&&g.host.world.cast.coming>0})()`, null, { timeout: 60000 });
    await p.touchscreen.tap(w - 30, 35);
    await p.waitForTimeout(1500);
    const t0 = Date.now(), before = JSON.parse(await info(p));
    await p.waitForFunction(`window.__charBake?.doneMs>0`, null, { timeout: 70000 });
    const after = JSON.parse(await info(p));
    ok(before.card === "" && after.card === "" && after.age === before.age, `card waits for the open menu (${Date.now() - t0} ms, ${before.phase} to ${after.phase})`);
  };
  if (!LATE) {
  await Promise.all([menu(A, 844), menu(B, 568)]);
  await Promise.all([until(A, "/^(resume|close|back)/i"), until(B, "/^(resume|close|back)/i")]);
  }
  await Promise.all([up(A), up(B)]);
  const ia = JSON.parse(await info(A)), ib = JSON.parse(await info(B));
  console.log("A", JSON.stringify(ia), "\nB", JSON.stringify(ib));
  ok(ia.card === "screamer" && ib.card === "screamer" && ia.cardWave === 4 && ib.cardWave === 4, "both see SCREAMER, wave 4");
  await A.screenshot({ path: `${OUT}/online-844.png` });
  await B.screenshot({ path: `${OUT}/online-568.png` });
  await B.waitForFunction(`window.__game.scene.getScenes(true).some((s) => s.card?.rect)`, null, { timeout: 60000 }); // not under a banner
  const at = await B.evaluate(`(()=>{const h=window.__game.scene.getScene("Hud")||window.__game.scene.getScenes(true).find(s=>s.card);const r=h.card.rect;const k=window.__game.scale.width/innerWidth;return r&&[ (r.x+r.w/2)/k,(r.y+r.h/2)/k ]})()`);
  const seen = (p) => p.evaluate(`(()=>{const g=${G},c=g.castCue,h=window.__game.scene.getScenes(true).find(s=>s.card);return {type:c.type,age:Math.round(c.ageMs),visible:c.visible,drawn:!!h.card.rect,phase:g.host.world.run.phase,banner:g.hudModel.bannerText,now:Math.round(g.time.now)}})()`);
  const b1 = await seen(B);
  if (at) await B.touchscreen.tap(at[0], at[1]);
  const b2 = await seen(B);
  await B.waitForTimeout(900);
  const b3 = await seen(B);
  console.log("B's tap", at !== null, JSON.stringify([b1, b2, b3]));
  ok(at && (b3.type === null || b3.age > 6250), "a tap on B's card closes it");
  // A's card may wait under a banner just then, or be over by itself: `close` would have jumped its time past 6 s
  const cue = (p) => p.evaluate(`(()=>{const g=${G},c=g.castCue;return {type:c.type,age:Math.round(c.ageMs),visible:c.visible,phase:g.host.world.run.phase,banner:g.hudModel.bannerText}})()`);
  const c1 = await cue(A);
  await A.waitForTimeout(700);
  const c2 = await cue(A);
  console.log("A's cue", JSON.stringify([c1, c2]));
  ok(c1.type === "screamer" && c1.age < 6250, "A's card is not closed by B's tap");
  if (LATE) {
  const C = await open("Cid", 844, 390, "j/" + code);
  await until(C, "/^join/i");
  for (let i = 0; i < 6; i++) { await C.waitForTimeout(700); console.log(" C", await info(C).catch(() => "no run yet")); if (/"card":"s/.test(await info(C).catch(() => ""))) break; }
  const got = await C.waitForFunction(`(()=>{const g=window.__game?.scene.getScene("Game");return g&&g.host&&${M}.cardType!==""})()`, null, { timeout: 40000 }).then(() => true, () => false);
  console.log("C", await info(C).catch(() => "no run"));
  ok(got, "a late joiner sees it");
  await C.screenshot({ path: `${OUT}/online-late-844.png` });
  }
  await A.waitForFunction(`${G}.castCue.type===null`, null, { timeout: 60000 });
  await B.waitForTimeout(1500);
  ok(JSON.parse(await info(A)).card === "" && JSON.parse(await info(B)).card === "", "neither comes back");
} catch (e) { console.log("STOPPED", e.message.split("\n")[0]); for (const c of b.contexts()) console.log((await c.pages()[0].evaluate("document.body.innerText")).slice(0,300)); fail++; }
await b.close(); await s.close(); srv.kill("SIGTERM"); setTimeout(() => process.exit(fail ? 1 : 0), 500);
