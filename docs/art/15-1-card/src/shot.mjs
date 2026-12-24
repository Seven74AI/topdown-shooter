// Checks the page in Chromium: node docs/art/15-1-card/src/shot.mjs <outDir>
import { createRequire } from "node:module"; import http from "node:http"; import { readFileSync } from "node:fs";
const pw = createRequire(process.cwd() + "/package.json")("playwright"), out = process.argv[2];
const T = { html: "text/html", js: "text/javascript", json: "application/json", webp: "image/webp", woff2: "font/woff2" };
const s = http.createServer((q, r) => { try { const f = q.url === "/" ? "/index.html" : q.url; const b = readFileSync("docs/art/15-1-card/page" + f); r.writeHead(200, { "content-type": T[f.split(".").pop()] }); r.end(b); } catch { r.writeHead(404); r.end(); } }).listen(0);
const b = await pw.chromium.launch(), u = "http://127.0.0.1:" + s.address().port + "/";
for (const [w, h] of [[1240, 900], [390, 844]]) {
  const p = await b.newPage({ viewport: { width: w, height: h }, reducedMotion: "reduce" }); p.on("pageerror", (e) => console.log("ERR", e.message)); p.on("console", (m) => m.type() === "error" && console.log("console", m.text()));
  await p.goto(u); await p.waitForSelector("body[data-done]"); console.log(w, "overflow", await p.evaluate("document.documentElement.scrollWidth-innerWidth"));
  if (w > 1000) for (const [i, k] of ["a", "b", "c"].entries()) { const el = p.locator("#" + k + " canvas"); for (const [j, n] of ["scr", "riot", "small", "line", "pc"].entries()) { const d = await el.nth(j).evaluate((c) => c.toDataURL("image/png")); (await import("node:fs")).writeFileSync(`${out}/${k}-${n}.png`, Buffer.from(d.split(",")[1], "base64")); } }
  await p.screenshot({ path: `${out}/page-${w}.png`, fullPage: true });
}
const p = await b.newPage({ viewport: { width: 1240, height: 900 } }); await p.goto(u); await p.waitForSelector("body[data-done]"); await p.click("[data-v=C]"); await p.waitForTimeout(700); await p.screenshot({ path: out + "/live.png" });
await b.close(); s.close();
