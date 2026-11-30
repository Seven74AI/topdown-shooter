// Builds docs/art/9-2/compare.html (self-contained): page.html + page.ts bundled with the game's city, street-props,
// character and helicopter art code.
//   node docs/art/9-2/src/build.mjs            (from the repo root)
// The game's `canvasTexture.ts` is swapped for photoreal-5's `textureShim.ts`, so the game's own paint code (the "Now"
// column: drawCity's base + overlay + light, heliArt, the relit characters) paints onto plain canvases the page can
// show. Phaser is never loaded. The 9.14 street-props image and the 9.17 fire image are inlined as data URLs.
import { build } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
const D = "docs/art/9-2/src/";
const shim = {
  name: "texture-shim",
  setup(b) {
    b.onResolve({ filter: /(^|\/)canvasTexture$/ }, () => ({ path: resolve("docs/art/photoreal-5/src/textureShim.ts") }));
    b.onResolve({ filter: /\?url$/ }, (a) => ({ path: a.path, namespace: "url-stub" }));
    b.onLoad({ filter: /.*/, namespace: "url-stub" }, () => ({ contents: 'export default "";', loader: "js" }));
    b.onResolve({ filter: /^phaser$/ }, () => ({ path: "phaser", namespace: "phaser-stub" }));
    b.onLoad({ filter: /.*/, namespace: "phaser-stub" }, () => ({ contents: "export const BlendModes = { ADD: 1, MULTIPLY: 2 }; export default {};", loader: "js" }));
  },
};
const t0 = Date.now();
const r = await build({
  entryPoints: [D + "page.ts"],
  bundle: true,
  format: "iife",
  minify: true,
  platform: "browser",
  target: "es2022",
  write: false,
  legalComments: "none",
  loader: { ".webp": "dataurl" },
  plugins: [shim],
});
const js = r.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
const page = readFileSync(D + "page.html", "utf8").replace("/*@JS@*/", () => js);
writeFileSync("docs/art/9-2/compare.html", page);
console.log("compare.html", (page.length / 1024 / 1024).toFixed(2), "MB in", Date.now() - t0, "ms");
