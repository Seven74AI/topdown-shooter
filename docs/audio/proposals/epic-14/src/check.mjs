// Renders every button of sounds.html through the page's own code, offline in Chromium → <work_dir>/r/*.f32 for check.py.
//   node docs/audio/proposals/epic-14/src/check.mjs <work_dir>  &&  python3 docs/audio/proposals/epic-14/src/check.py <work_dir>
import { chromium } from "playwright";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
const W = process.argv[2] + "/r"; rmSync(W, { recursive: true, force: true }); mkdirSync(W, { recursive: true });
const b = await chromium.launch();
try {
  const p = await b.newPage(); p.on("pageerror", (e) => { console.log("pageerror", String(e)); process.exitCode = 1; });
  await p.goto("file://" + resolve("docs/audio/proposals/epic-14/sounds.html"));
  const keys = await p.evaluate(() => window.__e14.keys), info = {};
  const save = async (name, key, only, o) => { const r = await p.evaluate(([k, w, q]) => window.__e14.render(k, w, q), [key, only, o ?? {}]); writeFileSync(`${W}/${name}.f32`, Buffer.from(r.b64, "base64")); info[name] = { key, lead: r.lead, marks: r.marks }; };
  for (const k of keys) {
    const n = k.replaceAll("/", "_");
    await save(n, k); if (k.endsWith("/fight") || k.endsWith("/right")) await save(n + "@cue", k, "cue");
  }
  for (const k of ["OG-A", "OG-B", "OT-A", "OT-B", "OR-A", "OR-B"]) await save(k + "@pause", k, "cue", { pauses: [[8, 11]] });
  writeFileSync(W + "/info.json", JSON.stringify(info));
  console.log(Object.keys(info).length, "renders");
} finally { await b.close(); }
