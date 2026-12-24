// Builds docs/art/14-3/plan.html (self-contained): bakes the pictures and runs the checks in Chromium, then bundles page.ts.
//   node docs/art/14-3/src/build.mjs [--sheet <dir>]     (from the repo root; --sheet also writes contact sheets there)
import { build } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const D = "docs/art/14-3/src/";
const pw = createRequire(process.cwd() + "/package.json")("playwright");
const bundle = async (f) => (await build({ entryPoints: [D + f], bundle: true, format: "iife", minify: true, platform: "browser", target: "es2022", write: false, legalComments: "none" })).outputFiles[0].text;
const b = await pw.chromium.launch();
let fail = 0;
try {
  const p = await b.newPage();
  p.on("pageerror", (e) => { fail++; console.log("BAKE ERROR", e.message); });
  await p.setContent("<!doctype html><title>bake</title>");
  await p.addScriptTag({ content: await bundle("bake.ts") });
  const data = { pics: {}, glows: [] };
  for (const [type, codes] of [["screamer", ["SC-A", "SC-C"]], ["riot", ["RZ-A", "RZ-C"]]]) for (const look of [0, 1]) {
    const r = await p.evaluate(([t, l]) => window.bakePics(t, l), [type, look]);
    data.pics[codes[look]] = r.out;
    data.glows.push(...r.glows.map((k) => codes[look] + " " + k));
  }
  data.picked = await p.evaluate(() => window.bakePicked());
  data.walkers = await p.evaluate(() => window.bakeWalkers());
  data.ground = await p.evaluate(() => window.bakeGround());
  data.checks = await p.evaluate(() => window.runChecks());
  for (const c of data.checks) {
    const bad = c.poses.filter((x) => !x.orderOk || x.cut).map((x) => `${x.key}${x.orderOk ? "" : " order " + x.order}${x.cut ? " cut " + x.cut : ""}`);
    const still = c.steps.filter((s) => s.px === 0).length;
    const wrong = [...new Set(c.steps.flatMap((s) => s.bad))];
    const never = Object.entries(c.seen).filter(([, v]) => Math.max(...Object.values(v)) < 12).map(([k]) => k);
    fail += bad.length + still + wrong.length + never.length;
    console.log(c.code, "poses", c.poses.length, "| order/frame faults:", bad.join("; ") || "none", "| identical walk steps:", still, "| moved but should not:", wrong.join() || "none", "| always hidden:", never.join() || "none");
    if (process.argv.includes("-v")) for (const [k, v] of Object.entries(c.seen)) console.log("   ", k, JSON.stringify(v));
  }
  if (data.glows.length) { fail++; console.log("GLOWING PIXELS (nothing on these models may glow):", data.glows.join()); }
  const i = process.argv.indexOf("--sheet");
  if (i > 0) {
    for (const [code, pics] of Object.entries(data.pics)) {
      const keys = ["w0", "w2", "w7", ...Object.keys(pics).filter((k) => !/^w\d$/.test(k))];
      await p.setViewportSize({ width: 1500, height: 900 });
      await p.evaluate(([k, u, a, z]) => { document.body.innerHTML = `<style>body{margin:0;background:#24272b;color:#ccc;font:14px sans-serif;display:flex;flex-wrap:wrap}div{width:300px}</style>` + [["picked", a], ["picked active", z], ...k.map((x) => [x, u[x]])].map(([n, s]) => `<div>${n}<br><img src="${s}"></div>`).join(""); }, [keys, pics, data.picked[code], data.picked[code + "x"]]);
      await p.waitForTimeout(300);
      await p.screenshot({ path: `${process.argv[i + 1]}/sheet-${code}.png`, fullPage: true });
    }
  }
  let js;
  try { js = await bundle("page.ts"); } catch (e) { if (i > 0) { console.log("no page yet"); process.exit(0); } throw e; }
  const html = readFileSync(D + "page.html", "utf8").replace("/*@DATA@*/", () => "window.DATA=" + JSON.stringify(data).replace(/</g, "\\u003c")).replace("/*@JS@*/", () => js.replace(/<\/script/gi, "<\\/script"));
  writeFileSync("docs/art/14-3/plan.html", html);
  console.log("plan.html", (html.length / 1048576).toFixed(2), "MB", fail ? `, ${fail} FAULTS` : ", every check passes");
} finally {
  await b.close();
}
process.exit(fail ? 1 : 0);
