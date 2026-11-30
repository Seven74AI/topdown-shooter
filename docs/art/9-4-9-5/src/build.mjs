// Builds docs/art/9-4-9-5/compare.html (self-contained): page.html + main.ts bundled with the game's art code.
//   node docs/art/9-4-9-5/src/build.mjs            (from the repo root)
// Same method as docs/art/photoreal-5/src/build.mjs: the game's `canvasTexture.ts` is swapped for photoreal-5's
// `textureShim.ts`, so the game's `ensure…()` builders and the 9.13 character bake paint onto plain canvases.
import { build } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
const D = "docs/art/9-4-9-5/src/";
const shim = {
  name: "texture-shim",
  setup(b) {
    b.onResolve({ filter: /(^|\/)canvasTexture$/ }, () => ({ path: resolve("docs/art/photoreal-5/src/textureShim.ts") }));
    b.onResolve({ filter: /\?url$/ }, (a) => ({ path: a.path, namespace: "url-stub" }));
    b.onLoad({ filter: /.*/, namespace: "url-stub" }, () => ({ contents: 'export default "";', loader: "js" }));
  },
};
const r = await build({ entryPoints: [D + (process.argv[2] ?? "main") + ".ts"], bundle: true, format: "iife", minify: true, platform: "browser", target: "es2022", write: false, legalComments: "none", loader: { ".png": "dataurl", ".webp": "dataurl" }, plugins: [shim], external: ["phaser"] });
const js = r.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
const page = readFileSync(D + (process.argv[4] ?? "page.html"), "utf8").replace("/*@JS@*/", () => js);
const out = process.argv[3] ?? "compare";
writeFileSync(`docs/art/9-4-9-5/${out}.html`, page);
console.log(out + ".html", (page.length / 1024).toFixed(0), "KB");
