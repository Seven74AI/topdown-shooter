// Builds docs/art/tv-display/index.html (one self-contained file): page.html + tv.ts, bundled with the game's own split-screen
// layout (render/split), the pictures taken from the game (img/, made by capture.ts and the gallery export) and Oswald.
//   node docs/art/tv-display/src/build.mjs
import { build } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";
const D = "docs/art/tv-display/src/";
const r = await build({
  entryPoints: [D + "tv.ts"], bundle: true, format: "iife", minify: true, platform: "browser", target: "es2022", write: false,
  legalComments: "none", loader: { ".webp": "dataurl", ".woff2": "dataurl" }, external: ["phaser"],
});
const js = r.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
const page = readFileSync(D + "page.html", "utf8").replace("/*@JS@*/", () => js);
writeFileSync("docs/art/tv-display/index.html", page);
console.log("index.html", (page.length / 1024).toFixed(0), "KB");
