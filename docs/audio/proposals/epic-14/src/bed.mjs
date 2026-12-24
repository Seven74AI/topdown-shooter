// Renders the fight loop with the game's own audio code in Chromium → bed/fight.mp3 (stereo) + bed/bed.json.
//   node docs/audio/proposals/epic-14/src/bed.mjs [work_dir]      (work_dir also gets the 32-bit fight.f32)
import { build } from "esbuild";
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
const D = "docs/audio/proposals/epic-14/", CLIPS = "apps/client/src/audio/clips/", W = process.argv[2] ?? "/tmp/epic14-work";
mkdirSync(W, { recursive: true });
const names = Object.keys(JSON.parse(readFileSync(CLIPS + "clips.json", "utf8")));
const stub = {
  name: "game-stubs",
  setup(b) {
    b.onResolve({ filter: /\/(clipUrls|placeholderSfx|settings)$/ }, (a) => ({ path: a.path, namespace: "stub" }));
    b.onLoad({ filter: /.*/, namespace: "stub" }, (a) => ({
      loader: "js",
      contents: a.path.endsWith("clipUrls") ? "export const CLIP_URLS={get:(id)=>'/clips/'+id+'.mp3'};" : "export const audioContextIfRunning=()=>null;export const getSettings=()=>({});export const subscribeSettings=()=>()=>{};",
    }));
  },
};
const r = await build({ entryPoints: [D + "src/bed.ts"], bundle: true, format: "iife", platform: "browser", target: "es2022", write: false, plugins: [stub], alias: { "@topdown/shared": "./packages/shared/src/index.ts" } });
const js = r.outputFiles[0].text;
const srv = createServer((q, s) => {
  if (q.url === "/bed.js") return void s.setHeader("content-type", "text/javascript").end(js);
  const f = q.url.startsWith("/clips/") ? CLIPS + q.url.slice(7).replace(/[^\w.]/g, "") : "";
  if (f && existsSync(f)) return void s.end(readFileSync(f));
  if (q.url === "/") return void s.setHeader("content-type", "text/html").end("<script src=/bed.js></script>");
  s.statusCode = 404; s.end();
}).listen(0, "127.0.0.1");
await new Promise((ok) => srv.once("listening", ok));
const browser = await chromium.launch();
try {
  const p = await browser.newPage();
  p.on("pageerror", (e) => { console.log("pageerror", String(e)); process.exitCode = 1; });
  await p.goto(`http://127.0.0.1:${srv.address().port}/`);
  const info = await p.evaluate(() => ({ s: window.__bed.s, shots: window.__bed.shots }));
  writeFileSync(W + "/fight.f32", Buffer.from(await p.evaluate(() => window.__bed.run()), "base64"));
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "f32le", "-ar", "44100", "-ac", "2", "-i", W + "/fight.f32", "-c:a", "libmp3lame", "-b:a", "128k", D + "bed/fight.mp3"]);
  writeFileSync(D + "bed/bed.json", JSON.stringify({ ...info, clips: names.length }) + "\n");
  console.log("fight", info.s.toFixed(3), "s");
} finally { await browser.close(); srv.close(); }
