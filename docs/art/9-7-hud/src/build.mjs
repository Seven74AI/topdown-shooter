// Builds docs/art/9-7-hud/hud.html (self-contained): page.html + hud.ts bundled with the game's own icon painters
// (weapon, gear, consumable, build-bar icons: read-only use of game code), the real street frames from the game
// (src/bg/*.jpg, HUD hidden / shown) and Oswald (the Lumen LF5 numerals).
//   node docs/art/9-7-hud/src/build.mjs                         page 1, in-play HUD  → hud.html
//   node docs/art/9-7-hud/src/build.mjs build page-build build  page 2, build mode   → build.html
//   node docs/art/9-7-hud/src/build.mjs msg page-msg msg        page 3, messages     → msg.html
//   node docs/art/9-7-hud/src/build.mjs shop page-shop shop     page 4, shop cards and item icons → shop.html
<<<<<<< HEAD
//   node docs/art/9-7-hud/src/build.mjs results page-results results  page 6, Results → results.html
=======
//   node docs/art/9-7-hud/src/build.mjs menus page-menus menus  page 5, menus (Now shots: src/shoot-menus.mjs) → menus.html
>>>>>>> origin/proposal-9-7-p5
import { build } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";
const D = "docs/art/9-7-hud/src/";
const r = await build({
  entryPoints: [D + (process.argv[2] ?? "hud") + ".ts"], bundle: true, format: "iife", minify: true, platform: "browser", target: "es2022", write: false,
  legalComments: "none", loader: { ".jpg": "dataurl", ".woff2": "dataurl", ".css": "text" }, external: ["phaser"],
});
const js = r.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
const page = readFileSync(D + (process.argv[3] ?? "page") + ".html", "utf8").replace("/*@JS@*/", () => js);
const out = process.argv[4] ?? "hud";
writeFileSync(`docs/art/9-7-hud/${out}.html`, page);
console.log(`${out}.html`, (page.length / 1024).toFixed(0), "KB");
