// Builds docs/art/14-6/plan.html (self-contained): lights the pictures and measures in Chromium, then bundles page.ts and runs
// the page's own checks.   node docs/art/14-6/src/build.mjs [--page] [--sheet <dir>]      (from the repo root)
//   --page: page only, with the last bake (<tmp>/o146-data.json); --sheet: contact sheets only
import { build } from "esbuild";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
const D = "docs/art/14-6/src/";
const CACHE = tmpdir() + "/o146-data.json";
const pw = createRequire(process.cwd() + "/package.json")("playwright");
const stub = { name: "stub", setup(b) { b.onResolve({ filter: /^phaser$/ }, () => ({ path: "phaser", namespace: "stub" })); b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export default {}; export const BlendModes = {};" })); } };
const bundle = async (f) => (await build({ entryPoints: [D + f], bundle: true, format: "iife", minify: true, platform: "browser", target: "es2022", write: false, legalComments: "none", plugins: [stub], loader: { ".webp": "dataurl" } })).outputFiles[0].text;
let fail = 0;
const b = await pw.chromium.launch();
const open = async (js) => {
  const p = await b.newPage({ viewport: { width: 1800, height: 1000 } });
  p.on("pageerror", (e) => { fail++; console.log("BAKE ERROR", e.message); });
  await p.setContent("<!doctype html><title>bake</title>");
  await p.addScriptTag({ content: js });
  return p;
};
try {
  const si = process.argv.indexOf("--sheet");
  if (si > 0) {
    const js = await bundle("bake.ts");
    const eight = [0, 45, 90, 135, 180, 225, 270, 315].map((a) => [a, a - 50, 0]);
    const yaw = [0, 90, 180, 270].map((a) => [20, a, 0]);
    const hurt = [[20, 20, 0], [20, 20, 1], [20, 20, 2], [200, 200, 2]];
    const all = [["angles0", 0, eight], ["angles1", 1, eight], ["yaw0", 0, yaw], ["yaw1", 1, yaw], ["hurt0", 0, hurt], ["hurt1", 1, hurt]];
    let k = 0;
    await Promise.all([0, 1, 2, 3].map(async () => {
      const p = await open(js);
      while (k < all.length) {
        const [n, part, list] = all[k++];
        const u = [];
        for (const look of [0, 1]) u.push(...await p.evaluate(([l, q, x]) => window.sheet(l, q, x, 180), [look, part, list]));
        await p.evaluate((u) => { document.querySelectorAll("div").forEach((d) => d.remove()); const d = document.createElement("div"); d.style.cssText = "display:grid;grid-template-columns:repeat(4,1fr);gap:3px"; d.innerHTML = u.map((s) => `<img style="width:100%" src="${s}">`).join(""); document.body.append(d); }, u);
        await p.waitForTimeout(200);
        await p.screenshot({ path: `${process.argv[si + 1]}/sheet-${n}.png`, fullPage: true });
      }
    }));
    process.exit(fail ? 1 : 0);
  }
  let data;
  if (process.argv.includes("--page") && existsSync(CACHE)) data = JSON.parse(readFileSync(CACHE, "utf8"));
  else {
    const js = await bundle("bake.ts");
    const pages = await Promise.all([0, 1, 2, 3].map(() => open(js)));
    const jobs = await pages[0].evaluate(() => window.jobs());
    data = { sheets: {}, light: {} };
    let next = 0;
    await Promise.all(pages.map(async (p, i) => {
      if (i === 2) data.cover = await p.evaluate(() => window.covered());
      if (i < 2) { const c = await p.evaluate((l) => window.bakeClose(l), i); data.close = { m: c.m, out: { ...data.close?.out, ...c.out } }; }
      if (i === 3) {
        data.glow = await p.evaluate(() => window.bakeGlow());
        data.people = await p.evaluate(() => window.bakePeople());
        data.foes = await p.evaluate(() => window.bakeFoes());
        data.ground = await p.evaluate(() => window.bakeGround());
        const F = "apps/client/src/render/fx/atlas/gunfire";
        const fr = JSON.parse(readFileSync(F + ".json", "utf8")).frames;
        data.flash = await p.evaluate(([u, f]) => window.flash(u, f), ["data:image/webp;base64," + readFileSync(F + ".webp").toString("base64"), [0, 1, 2].map((k) => fr[`fx_gunfire_mz_turret_${k}`])]);
      }
      while (next < jobs.length) { const j = jobs[next++]; data.sheets[j] = await p.evaluate((x) => window.bakeJob(x), j); }
      Object.assign(data.light, await p.evaluate(() => window.lightTable()));
    }));
    delete data.people.walkers;
    if (!fail) writeFileSync(CACHE, JSON.stringify(data));
  }
  for (const [k, c] of Object.entries(data.cover.out)) {
    console.log(`BT-${"AB"[k[0]]} ST-${"AB"[k[1]]} ${k[2] === "1" ? "now  " : "first"} gun covered: worst ${(c.worst * 100).toFixed(1)} %, on average ${(c.mean * 100).toFixed(1)} %, pointing the same way ${(c.front * 100).toFixed(1)} % | whole turning head: worst ${(c.headWorst * 100).toFixed(1)} %, average ${(c.headMean * 100).toFixed(1)} % | reaches ${c.reach} m from the middle`);
    if (k[2] === "1" && (c.worst > 0.1 || c.reach > 0.5)) { fail++; console.log("  FAULT: over 10 % or out of the footprint"); }
  }
  console.log("damaged part, worst:", data.cover.bad, "| health bar over the gun, worst:", data.cover.bar);
  const dark = Object.entries(data.light).map(([k, l]) => [k, Math.min(...l), l.filter((x) => x < 1).length]).filter((x) => x[2]);
  console.log("lit from the wrong side:", dark.map((x) => `${x[0]} ${x[1]} (${x[2]})`).join(", ") || "none");
  console.log("data", Object.entries(data).map(([k, v]) => `${k} ${(JSON.stringify(v).length / 1024).toFixed(0)}`).join(", "), "KB");
  if (existsSync(D + "page.ts")) {
    const js = await bundle("page.ts");
    const html = readFileSync(D + "page.html", "utf8").replace("/*@DATA@*/", () => "window.DATA=" + JSON.stringify(data).replace(/</g, "\\u003c")).replace("/*@JS@*/", () => js.replace(/<\/script/gi, "<\\/script"));
    writeFileSync("docs/art/14-6/plan.html", html);
    const p = await b.newPage({ viewport: { width: 1100, height: 900 } });
    p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR", e.message); });
    p.on("console", (m) => { if (m.type() === "error") { fail++; console.log("CONSOLE", m.text()); } });
    await p.goto("file://" + process.cwd() + "/docs/art/14-6/plan.html");
    await p.waitForSelector("body[data-ready]", { timeout: 60000 });
    const c = await p.evaluate(() => window.__checks());
    fail += c.faults.length;
    console.log(JSON.stringify(c, null, 1));
    console.log("plan.html", (html.length / 1048576).toFixed(2), "MB", fail ? `, ${fail} FAULTS` : ", every check passes");
  }
} finally {
  await b.close();
}
process.exit(fail ? 1 : 0);
