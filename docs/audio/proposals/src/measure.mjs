// Level checks: opens sounds.html in Chromium, renders every sound in an OfflineAudioContext through the page's own
// buses and limiter, normalizes each take cue to its peak target (two passes), then writes levels.json + rebuilds.
import { chromium } from "playwright";
import { readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
const D = "docs/audio/proposals/";
const rebuild = () => execSync(`node ${D}src/build.mjs`, { stdio: "inherit", env: process.env });
const browser = await chromium.launch();
const open = async () => { const p = await browser.newPage(); await p.goto("file://" + process.cwd() + "/" + D + "sounds.html"); return p; };
let levels = JSON.parse(readFileSync(D + "levels.json", "utf8"));
for (let pass = 0; pass < 2; pass++) {
  rebuild();
  const p = await open();
  const [raw, tg] = await p.evaluate(async () => [await window.__measure.raw(), window.__measure.targets()]);
  for (const [k, peak] of Object.entries(raw)) levels.gain[k] = Math.pow(10, (tg[k.split(":")[1]] - peak) / 20);
  writeFileSync(D + "levels.json", JSON.stringify(levels, null, 0));
  await p.close();
}
rebuild();
let p = await open();
levels.stats = await p.evaluate(() => window.__measure.verify());
levels.amb = await p.evaluate(() => window.__measure.ambience());
levels.busy = await p.evaluate(() => window.__measure.busy());
writeFileSync(D + "levels.json", JSON.stringify(levels, null, 0));
await browser.close();
rebuild();
const worst = Object.entries(levels.stats).sort((a, b) => b[1].peak - a[1].peak).slice(0, 5);
console.log("loudest cue peaks after the limiter:", worst.map(([k, v]) => `${k} ${v.peak.toFixed(2)}`).join(", "));
console.log("busy:", JSON.stringify(levels.busy));
