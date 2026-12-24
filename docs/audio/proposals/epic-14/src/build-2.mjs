// Builds docs/audio/proposals/epic-14/sounds-2.html (round 2): one self-contained file, only the clips it plays inside.
//   python3 src/make-2.py · node src/build-2.mjs · node src/check-2.mjs · python3 src/check-2.py · build again (from the repo root, full paths)
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { DONE, SLOTS } from "./sounds-2.mjs";
const D = "docs/audio/proposals/epic-14/", json = (f, or) => (existsSync(D + f) ? JSON.parse(readFileSync(D + f, "utf8")) : or), b64 = (f) => readFileSync(D + f).toString("base64");
const one = json("clips/clips.json"), two = json("clips-2/clips.json"), bed = json("bed/bed.json");
const used = new Set(["OG-A-hum", "OG-A-clunk", "OG-B-hum", "OG-B-arc", DONE + "-generator"]);
for (const s of SLOTS) for (const o of s.options) for (const r of o.rows) for (const b of r.buttons) for (const id of b.ids ?? []) used.add(id);
const CLIPS = Object.fromEntries([...used].map((k) => { const [m, dir] = two[k] ? [two[k], "clips-2"] : [one[k], "clips"]; return [k, { gain: m.gain, dur: m.dur, b64: b64(`${dir}/${k}.mp3`) }]; }));
const CREDITS = json("credits-2.json").map((s) => ({ name: s.name, author: s.author, url: s.url, used: s.used }));
const data = { SLOTS, CLIPS, BED: { s: bed.s, shots: bed.shots, b64: b64("bed/fight.mp3") }, LEVELS: json("levels-2.json", {}), CREDITS };
const js = `(() => {\nconst DATA = ${JSON.stringify(data).replace(/</g, "\\u003c")};\n${readFileSync(D + "src/page-2.js", "utf8")}\n})();`;
const out = readFileSync(D + "src/page-2.html", "utf8").replace("/*@JS@*/", () => js);
writeFileSync(D + "sounds-2.html", out);
console.log("sounds-2.html", (out.length / 1048576).toFixed(2), "MB,", used.size, "clips");
