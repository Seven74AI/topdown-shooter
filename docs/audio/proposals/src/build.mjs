// Builds docs/audio/proposals/sounds.html (self-contained): page.html + page.ts bundled. The "Now" ambience is the
// game's own synthesis (apps/client/src/audio/ambience.ts, read-only); its two game-only imports are stubbed.
//   node docs/audio/proposals/src/build.mjs                      v1 page  → sounds.html
//   node docs/audio/proposals/src/build.mjs r1 page-r1 sounds-r1  R1 page  → sounds-r1.html (clips beside it in r1/clips)
//   node docs/audio/proposals/src/measure.mjs      (renders every sound offline in Chromium → levels.json, then rebuild)
import { build } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";
const D = "docs/audio/proposals/";
const stub = {
  name: "game-stubs",
  setup(b) {
    b.onResolve({ filter: /^(\.\/placeholderSfx|\.\.\/settings\/settings)$/ }, (a) => (a.importer.includes("apps/client/src/audio") ? { path: a.path, namespace: "stub" } : undefined));
    b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export const audioContextIfRunning=()=>null;export const getSettings=()=>({ambienceVolume:100});export const subscribeSettings=()=>()=>{};", loader: "js" }));
  },
};
const [entry = "page", tpl = "page", out = "sounds"] = process.argv.slice(2);
const r = await build({ entryPoints: [D + `src/${entry}.ts`], bundle: true, format: "iife", minify: true, platform: "browser", target: "es2022", write: false, legalComments: "none", plugins: [stub] });
const js = r.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
const page = readFileSync(D + `src/${tpl}.html`, "utf8").replace("/*@JS@*/", () => js);
writeFileSync(D + `${out}.html`, page);
console.log(`${out}.html`, (page.length / 1024).toFixed(0), "KB");
