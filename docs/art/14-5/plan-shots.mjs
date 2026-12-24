// Stills of plan.html for checking it by eye. node docs/art/14-5/plan-shots.mjs <outDir>
import { createRequire } from "node:module";
const pw = createRequire(process.cwd() + "/package.json")("playwright");
const O = process.argv[2];
const b = await pw.chromium.launch();
const errs = [];
for (const [n, w, h, d] of [["desk", 1100, 900, 2], ["phone", 390, 844, 2]]) {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: d });
  p.on("pageerror", (e) => errs.push(n + " " + e.message));
  p.on("console", (m) => m.type() === "error" && errs.push(n + " " + m.text()));
  const t = Date.now();
  await p.goto("file://" + process.cwd() + "/docs/art/14-5/plan.html");
  await p.waitForSelector("body[data-ready]", { timeout: 60000 });
  console.log(n, "ready", Date.now() - t, "ms; height", await p.evaluate(() => document.body.scrollHeight), "; sideways", await p.evaluate(() => document.documentElement.scrollWidth - innerWidth));
  const sec = async (id, file) => { const e = await p.$(id); await e.scrollIntoViewIfNeeded(); await e.screenshot({ path: `${O}/${n}-${file}.png` }); };
  for (const [prop, look, action, t0] of [["generator", 0, "hold", 12], ["truck", 0, "hold", 9], ["truck", 1, "hold", 25], ["radio", 0, "hold", 16], ["radio", 1, "finish", 1.2], ["radio", 1, "pause", 3], ["truck", 0, "finish", 1.4], ["generator", 0, "leave", 1]]) {
    if (n === "phone" && prop === "radio" && action === "finish") continue;
    await p.evaluate((o) => { scrollTo(0, 0); window.__plan.set(o); }, { prop, look, action, t: t0, solid: action === "pause" });
    await sec("#play + .card", `play-${prop}${look}-${action}`);
  }
  for (const id of ["ok", "generator", "truck", "radio", "ring", "checks", "fixed"]) {
    await p.evaluate((x) => document.getElementById(x).scrollIntoView(), id);
    await p.waitForTimeout(150);
    await p.screenshot({ path: `${O}/${n}-${id}.png` });
  }
  if (n === "desk") for (const [q, f] of [["#numbers", "numbers"], ["#street", "street"], ["#plan-generator", "gen"], ["#plan-truck", "truckplan"], ["#plan-radio", "radioplan"], ["#versus", "versus"], ["#r-strip", "rstrip"], ["#phone", "phone"], ["#m-strip", "mstrip"], ["#w-strip", "wstrip"]]) await sec(q, "x-" + f);
  await p.close();
}
await b.close();
console.log(errs.length ? "ERRORS " + errs.join(" | ") : "no console errors");
