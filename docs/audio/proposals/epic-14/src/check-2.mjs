// Renders every button of sounds-2.html through the page's own code, offline in Chromium → <work_dir>/r/*.f32 for check-2.py.
//   node docs/audio/proposals/epic-14/src/check-2.mjs <work_dir>  &&  python3 docs/audio/proposals/epic-14/src/check-2.py <work_dir>
import { chromium } from "playwright";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
const W = process.argv[2] + "/r"; rmSync(W, { recursive: true, force: true }); mkdirSync(W, { recursive: true });
const b = await chromium.launch();
try {
  const p = await b.newPage(); p.on("pageerror", (e) => { console.log("pageerror", String(e)); process.exitCode = 1; });
  await p.goto("file://" + resolve("docs/audio/proposals/epic-14/sounds-2.html"));
  const keys = await p.evaluate(() => window.__e14.keys), info = {};
  const save = async (name, key, only, o) => { const r = await p.evaluate(([k, w, q]) => window.__e14.render(k, w, q), [key, only, o ?? {}]); writeFileSync(`${W}/${name}.f32`, Buffer.from(r.b64, "base64")); info[name] = { key, lead: r.lead, marks: r.marks }; };
  for (const k of keys) {
    const n = k.replaceAll("/", "_");
    await save(n, k); if (k.endsWith("/fight") || k.endsWith("/right")) await save(n + "@cue", k, "cue");
  }
  // a coil's switch must sound exactly three times, whatever the pauses
  await p.evaluate(() => { const st = AudioBufferSourceNode.prototype.start; window.__one = 0; AudioBufferSourceNode.prototype.start = function (...a) { if (!this.loop) window.__one++; return st.apply(this, a); }; });
  const PAUSES = { none: [], mid: [[8, 11]], early: [[0.24, 2.24]], join: [[6.56, 8.56]], flutter: Array.from({ length: 12 }, (_, i) => [6 + i * 0.4, 6.2 + i * 0.4]) };
  for (const k of ["OG-D", "OG-E"]) for (const [n, pauses] of Object.entries(PAUSES)) {
    await p.evaluate(() => { window.__one = 0; }); await save(`${k}@${n}`, k, "cue", { pauses, at: [0, 0] });
    const shots = await p.evaluate(() => window.__one); console.log(`${k} pauses ${n}: ${shots - 1} coil switches, ${1} done`); if (shots !== 4) process.exitCode = 1;
  }
  writeFileSync(W + "/info.json", JSON.stringify(info));
  console.log(Object.keys(info).length, "renders");
} finally { await b.close(); }
