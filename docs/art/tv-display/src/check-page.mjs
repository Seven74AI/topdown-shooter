// The page itself in Chromium at 390 px and 1440 px: every button by a real tap, sideways scrolling, the copied text, the blocked clipboard.
//   node docs/art/tv-display/src/check-page.mjs <out folder>
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright");
const out = process.argv[2]; mkdirSync(out, { recursive: true });
const b = await chromium.launch();
const one = async (w, h, phone) => {
  const log = [], c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: phone, isMobile: phone });
  const p = await c.newPage(); p.on("pageerror", (e) => log.push("ERROR " + e.message)); p.on("console", (m) => m.type() === "error" && log.push("ERROR " + m.text()));
  await p.goto(new URL("../index.html", import.meta.url).href); await p.waitForSelector("html[data-ready]");
  const wide = async (at) => { const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (o > 0) log.push(`${at}: page ${o} px too wide`); };
  await p.waitForTimeout(500); await wide("start"); await p.screenshot({ path: `${out}/${w}-top.png` });
  log.push("before any tap: " + (await p.inputValue("#out")).replaceAll("\n", " | "));
  for (const sel of ["#sets button", "#picks button"]) for (const el of await p.$$(sel)) {
    const before = await p.evaluate(() => document.querySelector("#tv").toDataURL("image/jpeg", 0.3).length);
    await (phone ? el.tap() : el.click()); await p.waitForTimeout(120);
    const s = await el.evaluate((e) => ({ t: e.innerText.slice(0, 22).replace("\n", " "), on: e.getAttribute("aria-pressed"), h: e.offsetHeight, cut: e.scrollWidth > e.clientWidth + 1 }));
    if (s.on !== "true" || s.h < 44 || s.cut || !before) log.push("BAD button " + JSON.stringify(s)); await wide(s.t);
    if (s.t.startsWith("Seen from")) { await p.evaluate(() => document.querySelector("#box").scrollIntoView()); await p.waitForTimeout(200); log.push("sofa " + JSON.stringify(await p.evaluate(() => ({ px: document.querySelector("#tv").clientWidth, say: document.querySelector("#say").textContent })))); await p.screenshot({ path: `${out}/${w}-sofa.png` }); await p.click('#sets button[data-s="3"][data-v="0"]'); }
  }
  const pick = await p.$('#picks button[data-q="BO"][data-o="A"]'); await pick.scrollIntoViewIfNeeded(); await p.waitForTimeout(200); await p.screenshot({ path: `${out}/${w}-picks.png` });
  await p.click("#reco"); await p.fill("#notes", "Text a bit bigger"); await c.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => 0);
  await p.click("#copy"); await p.waitForTimeout(150); log.push("copied: " + (await p.evaluate(() => navigator.clipboard.readText()).catch((e) => "? " + e.message)).replaceAll("\n", " | ")); log.push(await p.textContent("#msg"));
  await p.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error("no")); }); await p.click("#copy"); await p.waitForTimeout(100);
  log.push(`blocked: ${await p.textContent("#msg")} selected ${await p.evaluate(() => { const t = document.querySelector("#out"); return t.selectionEnd - t.selectionStart === t.value.length; })}`);
  await p.screenshot({ path: `${out}/${w}-end.png`, fullPage: true });
  const fps = await p.evaluate(async () => { scrollTo(0, 0); const f = CanvasRenderingContext2D.prototype.setTransform; let n = 0, o = CanvasRenderingContext2D.prototype.roundRect; void f; void o; const t = performance.now(); while (performance.now() - t < 1000) { await new Promise((r) => requestAnimationFrame(r)); n++; } return n; }); log.push(`${fps} browser frames in 1 s`);
  await c.close(); return `--- ${w}\n${log.join("\n")}`;
};
console.log((await Promise.all([one(390, 844, true), one(1440, 900, false)])).join("\n")); await b.close();
