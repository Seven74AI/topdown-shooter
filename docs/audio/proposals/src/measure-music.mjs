// Music page levels: serves docs/audio/proposals over http, renders every take offline (build, wave at 0 and 150 alive,
// boss, extraction), sets each take's level so its full wave (150 alive) sits at TARGET dB RMS, writes music/levels.json
// (+ music/stats.json) and rebuilds music.html.   node docs/audio/proposals/src/measure-music.mjs
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
import { execSync, spawn } from "node:child_process";
const D = "docs/audio/proposals/";
const TARGET = -20;
const rebuild = () => execSync(`node ${D}src/build.mjs music page-music music`, { stdio: "inherit" });
const port = 8000 + Math.floor(Math.random() * 900);
const srv = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1"], { cwd: D, stdio: "ignore" });
await new Promise((r) => setTimeout(r, 800));
const browser = await chromium.launch();
try {
  rebuild();
  const p = await browser.newPage();
  p.on("pageerror", (e) => console.log("pageerror", String(e)));
  await p.goto(`http://127.0.0.1:${port}/music.html`);
  const m = await p.evaluate(() => window.__mu.measure());
  const levels = {};
  for (const [id, s] of Object.entries(m)) levels[id] = Math.pow(10, (TARGET - s.wave150.rms) / 20);
  writeFileSync(D + "music/levels.json", JSON.stringify(levels, null, 1));
  const shifted = Object.fromEntries(Object.entries(m).map(([id, s]) => { const g = 20 * Math.log10(levels[id]); return [id, Object.fromEntries(Object.entries(s).map(([k, v]) => [k, typeof v === "object" ? { rms: +(v.rms + g).toFixed(1), peak: +(v.peak + g).toFixed(1) } : v]))]; }));
  writeFileSync(D + "music/stats.json", JSON.stringify(shifted, null, 1));
  console.log(JSON.stringify(shifted, null, 1));
  rebuild();
} finally { await browser.close(); srv.kill(); }
