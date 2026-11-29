// Builds docs/audio/proposals/sounds.html (self-contained): page.html + page.ts bundled. The "Now" ambience is the
// game's own synthesis (apps/client/src/audio/ambience.ts, read-only); its two game-only imports are stubbed.
//   node docs/audio/proposals/src/build.mjs        (esbuild: NODE_PATH or a local install)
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
const r = await build({ entryPoints: [D + "src/page.ts"], bundle: true, format: "iife", minify: true, platform: "browser", target: "es2022", write: false, legalComments: "none", plugins: [stub] });
const js = r.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
const page = readFileSync(D + "src/page.html", "utf8").replace("/*@JS@*/", () => js);
writeFileSync(D + "sounds.html", page);
console.log("sounds.html", (page.length / 1024).toFixed(0), "KB");
