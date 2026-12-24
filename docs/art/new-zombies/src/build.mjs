// Builds docs/art/new-zombies/page/ (index.html + app.js + atlas/*), from the repo root:
//   node docs/art/new-zombies/src/build.mjs [id …]     only re-bakes the given zombies ("refs" too); no ids: everything
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import { build } from "esbuild";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { IDS } from "./ids.mjs";
const D = "docs/art/new-zombies/src/", OUT = "docs/art/new-zombies/page/";
mkdirSync(OUT + "atlas", { recursive: true });
const ids = IDS.filter((i) => existsSync(D + "z/" + i + ".ts"));
const only = process.argv.slice(2);
const { chromium } = createRequire(execSync("npm root -g").toString().trim() + "/")("playwright");
const b = await chromium.launch();
for (const id of ["refs", ...ids]) {
  if (only.length && !only.includes(id)) continue;
  const src = id === "refs" ? ids[0] : id;
  const r = await build({ entryPoints: [D + "atlas.ts"], bundle: true, format: "iife", platform: "browser", target: "es2022", write: false, external: ["phaser"], logLevel: "error", plugins: [{ name: "z", setup(x) { x.onResolve({ filter: /^@zombie$/ }, () => ({ path: resolve(D + "z/" + src + ".ts") })); } }] });
  const p = await b.newPage();
  p.on("pageerror", (e) => { console.log("PAGE ERROR", id, e.stack); process.exitCode = 1; });
  await p.goto("about:blank#" + id);
  await p.setContent("<body></body>");
  await p.addScriptTag({ content: r.outputFiles[0].text });
  await p.waitForFunction(() => document.body.dataset.done === "1", null, { timeout: 280000 });
  const o = await p.evaluate(() => window.__out);
  const buf = Buffer.from(o.url.split(",")[1], "base64");
  if (!o.url.startsWith("data:image/webp")) throw new Error("no webp");
  writeFileSync(`${OUT}atlas/${id}.webp`, buf);
  writeFileSync(`${OUT}atlas/${id}.json`, JSON.stringify(o.meta));
  console.log(id, `${o.meta.w}x${o.meta.h}`, (buf.length / 1024).toFixed(0) + " KB", Object.keys(o.meta.frames).length, "pictures");
  await p.close();
}
await b.close();
const have = ids.filter((i) => existsSync(OUT + "atlas/" + i + ".json"));
const entry = have.map((i, n) => `import { zombie as z${n} } from "./z/${i}";import m${n} from "../page/atlas/${i}.json";`).join("\n") + `\nimport refs from "../page/atlas/refs.json";\nexport const REFS_META = refs;\nexport const ALL = [${have.map((_, n) => `{ z: z${n}, m: m${n} }`).join(",")}];`;
const app = await build({ entryPoints: [D + "page.ts"], bundle: true, format: "iife", minifyWhitespace: true, minifySyntax: true, platform: "browser", target: "es2022", outfile: OUT + "app.js", external: ["phaser"], legalComments: "none", plugins: [{ name: "all", setup(x) { x.onResolve({ filter: /^@all$/ }, () => ({ path: "all", namespace: "all" })); x.onLoad({ filter: /.*/, namespace: "all" }, () => ({ contents: entry, loader: "ts", resolveDir: resolve(D) })); } }] });
if (app.errors.length) process.exitCode = 1;
copyFileSync(D + "page.html", OUT + "index.html");
console.log("page", have.length, "zombies,", (readFileSync(OUT + "app.js").length / 1024).toFixed(0), "KB script");
