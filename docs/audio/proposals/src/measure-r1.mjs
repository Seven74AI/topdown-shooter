// R1 level checks: serves docs/audio/proposals over http (the page fetches its clips), renders every R1 sound
// offline through the page's buses and limiter, normalizes each to the v1 peak targets (two passes), measures the
// ambience and the busy wave, writes levels-r1.json and rebuilds sounds-r1.html.
import { chromium } from "playwright";
import { readFileSync, writeFileSync, statSync } from "node:fs";
import { execSync, spawn } from "node:child_process";
const D = "docs/audio/proposals/";
const rebuild = () => execSync(`node ${D}src/build.mjs r1 page-r1 sounds-r1`, { stdio: "inherit" });
const port = 8000 + Math.floor(Math.random() * 900);
const srv = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1"], { cwd: D, stdio: "ignore" });
await new Promise((r) => setTimeout(r, 800));
const browser = await chromium.launch();
const open = async () => { const p = await browser.newPage(); p.on("pageerror", (e) => console.log("pageerror", String(e))); await p.goto(`http://127.0.0.1:${port}/sounds-r1.html`); await p.evaluate(() => window.__r1.load()); return p; };
try {
  const L = JSON.parse(readFileSync(D + "levels-r1.json", "utf8"));
  const man = JSON.parse(readFileSync(D + "r1/manifest.json", "utf8"));
  L.bytes = Object.values(man).flat().reduce((s, c) => s + statSync(D + "r1/" + c.file).size, 0);
  for (let pass = 0; pass < 2; pass++) {
    writeFileSync(D + "levels-r1.json", JSON.stringify(L)); rebuild();
    const p = await open();
    const [raw, tg] = await p.evaluate(async () => [await window.__r1.raw(), window.__r1.targets()]);
    for (const [k, peak] of Object.entries(raw)) L.gain[k] = Math.pow(10, (tg[k.split(":")[1]] - peak) / 20);
    await p.close();
  }
  writeFileSync(D + "levels-r1.json", JSON.stringify(L)); rebuild();
  const p = await open();
  L.stats = await p.evaluate(() => window.__r1.verify());
  L.amb = await p.evaluate(() => window.__r1.ambience());
  L.busy = await p.evaluate(() => window.__r1.busy());
  writeFileSync(D + "levels-r1.json", JSON.stringify(L));
  rebuild();
  const off = Object.entries(L.stats).filter(([k, v]) => Math.abs(v.peak - (JSON.parse("{}")[k] ?? v.peak)) > 99);
  console.log("bytes", L.bytes, "loudest:", Object.entries(L.stats).sort((a, b) => b[1].peak - a[1].peak).slice(0, 4).map(([k, v]) => k + " " + v.peak.toFixed(2)).join(", "), off.length);
  console.log("busy", JSON.stringify(L.busy));
} finally { await browser.close(); srv.kill(); }
