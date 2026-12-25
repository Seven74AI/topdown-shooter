// The page's own check in Chromium: every variant × state × number of views × light: what overlaps, who is hidden, the smallest text; pictures.
//   node docs/art/tv-display/src/check.mjs <out folder>
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright");
const out = process.argv[2]; mkdirSync(out, { recursive: true });
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errors = []; p.on("pageerror", (e) => errors.push(e.message)); p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
await p.goto(new URL("../index.html", import.meta.url).href); await p.waitForSelector("html[data-ready]");
const r = await p.evaluate(() => {
  const bad = {}, add = (k, w) => { (bad[k] ??= { n: 0, first: [] }).n++; if (bad[k].first.length < 4) bad[k].first.push(w); };
  let n = 0, min = 99; const counts = {};
  const T = { wave: [1], event: [1, 6], boss: [1, 6], vote: [7], down: [1], lost: [1], build: [5], pause: [1, 6] };
  for (const PL of "ABC") for (const TP of "ABC") for (const BO of "AB") for (const [state, ts] of Object.entries(T)) {
    if (BO === "B" && state !== "boss") continue;
    for (const t of ts) for (const views of [1, 2, 3, 4]) for (const dark of [false, true]) {
      const q = __tv.set({ views, dark, state, t, show: { PL, TP, BO, LN: "B" } }); n++; min = Math.min(min, q.minPx);
      const w = `${PL}${TP}${BO} ${state}@${t} v${views}${dark ? "d" : ""}`; counts[`${state === "lost" ? "lost " : ""}${views}`] = q.count;
      const hud = q.boxes.filter((x) => x.may !== "all");
      const hit = (a, c) => a.x < c.x + c.w && a.x + a.w > c.x && a.y < c.y + c.h && a.y + a.h > c.y;
      for (let i = 0; i < hud.length; i++) { const a = hud[i];
        if (a.x < 0 || a.y < 0 || a.x + a.w > 1920 || a.y + a.h > 1080) add(`off screen: ${a.name}`, w);
        for (let j = i + 1; j < hud.length; j++) { const c = hud[j]; if (c.name.startsWith("tag") && a.name.startsWith("tag") ? hit(a, c) : hit(a, c) && a.name !== "strip" || (a.name === "strip" && hit(a, c) && c.name !== "boss" && c.name !== "attack")) add(`${a.name} × ${c.name}`, w); }
        if (!a.name.startsWith("tag")) q.bodies.forEach((o, s) => { if (o?.seen && hit(a, { x: o.x - 25, y: o.y - 25, w: 50, h: 50 })) add(`survivor ${s} under ${a.name}`, w); }); }
      q.bodies.forEach((o, s) => { if (o && !o.seen) add("survivor in no view", w); });
      if (PL === "B") q.cut.forEach((c) => { if (!c.inside) add("plate cut by a line", w); });
    } }
  return { n, min, counts, bad };
});
console.log(JSON.stringify(r, null, 1)); 
const shots = (process.argv[3] ?? "").split(",").filter(Boolean); // e.g. AAAB-boss-6-3-d
for (const s of shots) { const [v, state, t, views, d] = s.split("-");
  const url = await p.evaluate((o) => { __tv.set(o); return document.querySelector("#tv").toDataURL("image/jpeg", 0.85); }, { views: +views, dark: d === "d", state, t: +t, show: { PL: v[0], TP: v[1], BO: v[2], LN: v[3] } });
  (await import("node:fs")).writeFileSync(`${out}/${s}.jpg`, Buffer.from(url.split(",")[1], "base64")); }
console.log("errors", errors); await b.close();
