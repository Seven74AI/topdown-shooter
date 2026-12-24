// Builds docs/audio/proposals/epic-14/sounds.html: one self-contained file (clips inside as MP3).
//   python3 src/fetch.py · node src/bed.mjs · python3 src/make.py · node src/build.mjs · node src/check.mjs (from the repo root, full paths)
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { SLOTS } from "./sounds.mjs";
const D = "docs/audio/proposals/epic-14/", json = (f, or) => (existsSync(D + f) ? JSON.parse(readFileSync(D + f, "utf8")) : or), b64 = (f) => readFileSync(D + f).toString("base64");
const meta = json("clips/clips.json"), src = json("sources/manifest.json"), bed = json("bed/bed.json");
const CLIPS = Object.fromEntries(Object.entries(meta).map(([k, v]) => [k, { gain: v.gain, dur: v.dur, b64: b64(`clips/${k}.mp3`) }]));
const CREDITS = Object.values(src).map((s) => ({ name: s.name, author: s.author, url: s.url, used: s.used }));
const data = { SLOTS, CLIPS, BED: { s: bed.s, shots: bed.shots, b64: b64("bed/fight.mp3") }, LEVELS: json("levels.json", {}), CREDITS };
const js = `(() => {\nconst DATA = ${JSON.stringify(data).replace(/</g, "\\u003c")};\n${readFileSync(D + "src/page.js", "utf8")}\n})();`;
const out = readFileSync(D + "src/page.html", "utf8").replace("/*@JS@*/", () => js);
writeFileSync(D + "sounds.html", out);
console.log("sounds.html", (out.length / 1048576).toFixed(2), "MB");
