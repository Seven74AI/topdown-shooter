// Stills of plan.html for checking it by eye. node docs/art/14-6/plan-shots.mjs <outDir>
import { createRequire } from "node:module";
const pw = createRequire(process.cwd() + "/package.json")("playwright");
const O = process.argv[2];
const b = await pw.chromium.launch();
const errs = [];
await Promise.all([["desk", 1100, 900], ["phone", 390, 844]].map(async ([n, w, h]) => {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  p.on("pageerror", (e) => errs.push(n + " " + e.message));
  p.on("console", (m) => m.type() === "error" && errs.push(n + " " + m.text()));
  const t = Date.now();
  await p.goto("file://" + process.cwd() + "/docs/art/14-6/plan.html");
  await p.waitForSelector("body[data-ready]", { timeout: 60000 });
  console.log(n, "ready", Date.now() - t, "ms; height", await p.evaluate(() => document.body.scrollHeight), "; sideways", await p.evaluate(() => document.documentElement.scrollWidth - innerWidth));
  const shot = async (sel, file) => { const e = await p.$(sel); await e.scrollIntoViewIfNeeded(); await e.screenshot({ path: `${O}/${n}-${file}.png` }); };
  const plays = [[0, 0, "idle", 1.5], [1, 1, "idle", 2.4], [0, 0, "target", 0.71], [1, 1, "target", 0.81], [0, 1, "fire", 1.21], [1, 0, "fire", 1.21], [0, -1, "place", 0.47], [1, 0, "upgrade", 0.66], [0, 1, "upgrade", 1.1], [0, 0, "damage", 3.5], [1, 1, "damage", 4.72], [0, 1, "destroy", 0.7], [1, 0, "destroy", 1.2]];
  for (const [look, part, action, t0] of n === "desk" ? plays : plays.slice(3, 5)) {
    await p.evaluate((o) => window.__plan.set(o), { look, part, action, t: t0 });
    await shot(n === "desk" ? "#p-stage" : "#play + .card", `play-${action}-${look}${part}`);
  }
  await p.evaluate(() => document.querySelector("nav").style.position = "static");
  await shot("#new", "new"); await shot("#new + .card", "turn"); await shot("#new + .card + .card", "table");
  await shot("#numbers", "ok"); await shot("#b-strip", "bar"); await shot("#icons", "icons"); await shot("#faults", "faults");
  for (const [i, a] of ["idle", "target", "fire", "place", "upgrade", "damage", "destroy"].entries()) if (n === "desk" || i === 1) await shot(`#plan > article:nth-child(${i + 1})`, "plan-" + a);
  await shot("#l-strip", "light");
  for (const k of ["part", "gun", "hurt", "up"]) if (n === "desk" || k === "up") { await p.evaluate((x) => window.__change(x), k); await shot("#c-strip", "change-" + k); }
  for (const [look, part, hurt, el] of [[0, 0, 0, "cable"], [1, 1, 2, "rifle"]]) { await p.evaluate((o) => window.__inspect(o), { look, part, hurt, el }); await shot("#checks + .card", `inspect-${look}${part}`); }
  await p.close();
}));
await b.close();
console.log(errs.length ? "ERRORS " + errs.join(" | ") : "no console errors");
