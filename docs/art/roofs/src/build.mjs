// Builds docs/art/roofs/compare.html (self-contained): page.html + page.ts bundled with the game's own city code.
//   node docs/art/roofs/src/build.mjs            (from the repo root)
// `canvasTexture.ts` is swapped for photoreal-5's `textureShim.ts` and Phaser is stubbed, like docs/art/9-2. The game's
// `downtownTake.ts` is bundled unchanged except for three recording lines (where each unit, vent and tank was drawn), so
// the moving parts sit exactly on the painted ones.
import { build } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
const D = "docs/art/roofs/src/";
const once = (s, a, b) => {
  if (s.split(a).length !== 2) throw new Error("downtownTake.ts changed, fix the recorder: " + a);
  return s.replace(a, b);
};
const rec = (o) => `(globalThis as any).__roofRec?.(${o});\n  `;
const shim = {
  name: "texture-shim",
  setup(b) {
    b.onResolve({ filter: /(^|\/)canvasTexture$/ }, () => ({ path: resolve("docs/art/photoreal-5/src/textureShim.ts") }));
    b.onResolve({ filter: /\?url$/ }, (a) => ({ path: a.path, namespace: "url-stub" }));
    b.onLoad({ filter: /.*/, namespace: "url-stub" }, () => ({ contents: 'export default "";', loader: "js" }));
    b.onResolve({ filter: /^phaser$/ }, () => ({ path: "phaser", namespace: "phaser-stub" }));
    b.onLoad({ filter: /.*/, namespace: "phaser-stub" }, () => ({ contents: "export const BlendModes = { ADD: 1, MULTIPLY: 2 }; export default {};", loader: "js" }));
    b.onLoad({ filter: /render\/city\/downtownTake\.ts$/ }, (a) => {
      let s = readFileSync(a.path, "utf8");
      const unit = "softBoxShadow(g, x, y, w, h, shadowLenPx(hM) / P, 0.55);\n  const gr";
      s = once(s, unit, rec('{k:"unit",x,y,w,h,fan}') + unit);
      const vent = "function ventPipe(g: G, x: number, y: number): void {\n  ";
      s = once(s, vent, vent + rec('{k:"vent",x,y,w:0,h:0,fan:false}'));
      const tank = "function waterTank(g: G, x: number, y: number, r: number, stage: number): void {\n  ";
      s = once(s, tank, tank + rec('{k:"tank",x,y,w:r,h:r,fan:false}'));
      return { contents: s, loader: "ts" };
    });
  },
};
const r = await build({ entryPoints: [D + "page.ts"], bundle: true, format: "iife", minify: true, platform: "browser", target: "es2022", write: false, legalComments: "none", loader: { ".webp": "dataurl" }, plugins: [shim] });
const js = r.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
const page = readFileSync(D + "page.html", "utf8").replace("/*@JS@*/", () => js);
writeFileSync("docs/art/roofs/compare.html", page);
console.log("compare.html", (page.length / 1048576).toFixed(2), "MB");
