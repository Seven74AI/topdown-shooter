// Contact sheet of one zombie, to look at while drawing (from the repo root):
//   node docs/art/new-zombies/src/shot.mjs <id> <looks|poses|actions|layers> <out.png> [look index]
// Prints page errors and any frame cut off at its edge.
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import { build } from "esbuild";
import { resolve } from "node:path";
const [id, mode, out, look] = process.argv.slice(2);
const D = "docs/art/new-zombies/src/";
const alias = { name: "zombie", setup(b) { b.onResolve({ filter: /^@zombie$/ }, () => ({ path: resolve(D + "z/" + id + ".ts") })); } };
const r = await build({ entryPoints: [D + "sheet.ts"], bundle: true, format: "iife", platform: "browser", target: "es2022", write: false, plugins: [alias], external: ["phaser"], logLevel: "error" });
const { chromium } = createRequire(execSync("npm root -g").toString().trim() + "/")("playwright");
const b = await chromium.launch();
try {
  const p = await b.newPage({ viewport: { width: 1500, height: 900 } });
  p.on("pageerror", (e) => console.log("PAGE ERROR", e.stack ?? e.message));
  p.on("console", (m) => { if (m.type() === "error") console.log("console:", m.text()); });
  await p.goto("about:blank#mode=" + mode + (look ? "&look=" + look : ""));
  await p.setContent("<!doctype html><body style='margin:0;background:#14181c'></body>");
  await p.addScriptTag({ content: r.outputFiles[0].text });
  await p.waitForFunction(() => document.body.dataset.done === "1", null, { timeout: 110000 });
  const cut = await p.evaluate(() => document.body.dataset.cut);
  if (cut) console.log("CUT OFF at the frame edge (raise extentM or draw smaller):", cut);
  await p.screenshot({ path: out, fullPage: true });
  console.log("ok", out);
} finally { await b.close(); }
