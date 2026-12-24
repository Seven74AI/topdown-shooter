// Builds docs/art/14-5/plan.html (self-contained): lights the parts and runs the checks in Chromium, then bundles page.ts.
//   node docs/art/14-5/src/build.mjs [--sheet <dir>] [--page] [-v]     (from the repo root)
//   --sheet: contact sheets of every prop at many progress values; --page: page only, with the last bake (<tmp>/o145-data.json)
import { build } from "esbuild";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
const D = "docs/art/14-5/src/";
const CACHE = tmpdir() + "/o145-data.json";
const pw = createRequire(process.cwd() + "/package.json")("playwright");
const bundle = async (f) => (await build({ entryPoints: [D + f], bundle: true, format: "iife", minify: true, platform: "browser", target: "es2022", write: false, legalComments: "none" })).outputFiles[0].text;
const CODES = ["GN-E", "AT-A", "AT-B", "RD-A", "RD-B"];
let fail = 0;
let data;
if (process.argv.includes("--page") && existsSync(CACHE)) data = JSON.parse(readFileSync(CACHE, "utf8"));
else {
  const b = await pw.chromium.launch();
  try {
    const p = await b.newPage({ viewport: { width: 1800, height: 1000 } });
    p.on("pageerror", (e) => { fail++; console.log("BAKE ERROR", e.message); });
    await p.setContent("<!doctype html><title>bake</title>");
    await p.addScriptTag({ content: await bundle("bake.ts") });
    data = { parts: {}, checks: [] };
    const si = process.argv.indexOf("--sheet");
    for (const c of CODES) {
      data.parts[c] = await p.evaluate((x) => window.bakeParts(x), c);
      if (si > 0) {
        const list = [0, 0.03, 0.06, 0.1, 0.14, 0.18, 0.25, 0.35, 0.45, 0.55, 0.62, 0.68, 0.72, 0.78, 0.85, 0.92, 0.97, 1].map((u) => [u, 0]).concat([0.15, 0.3, 0.6, 1].map((v) => [1, v]));
        const u = await p.evaluate(([x, l]) => window.sheet(x, l, 66), [c, list]);
        await p.evaluate(([u, l]) => { document.body.innerHTML = `<style>body{margin:0;background:#111;color:#ccc;font:13px sans-serif;display:grid;grid-template-columns:repeat(4,1fr);gap:4px}img{width:100%}</style>` + u.map((s, i) => `<div>${l[i][0]} / ${l[i][1]}<br><img src="${s}"></div>`).join(""); }, [u, list]);
        await p.waitForTimeout(300);
        await p.screenshot({ path: `${process.argv[si + 1]}/sheet-${c}.png`, fullPage: true });
      }
    }
    data.people = await p.evaluate(() => window.bakePeople());
    data.ground = await p.evaluate(() => window.bakeGround());
    for (const c of CODES) data.checks.push(await p.evaluate((x) => window.runChecks(x), c));
    data.cut = await p.evaluate(() => window.cutFrames());
    writeFileSync(CACHE, JSON.stringify(data));
  } finally {
    await b.close();
  }
}
for (const c of data.checks) {
  const dark = c.light.filter((l) => l.shade <= 0);
  const idle = c.px.filter((n) => n < 3).length;
  const never = c.states.flatMap((s) => s.seen).reduce((m, s) => m.set(s.el, Math.max(m.get(s.el) ?? 0, s.seen)), new Map());
  const hidden = [...never].filter(([, v]) => v < 4).map(([k]) => k);
  fail += c.order.length + c.unused.length + c.wrong.length + c.still.length + dark.length + idle + hidden.length + c.same.filter((x) => x > 3).length;
  console.log(c.code, "pictures", c.pics, "| differs from the picks (idle, held, done):", c.same.join(" / "), "% | order faults:", c.order.join() || "none", "| never used:", c.unused.join() || "none", "| moves but should not:", c.wrong.join() || "none", "| should move, does not:", c.still.join() || "none", "| 5 % steps with nothing moving:", idle, "| always hidden:", hidden.join() || "none", "| shadow the wrong way:", dark.map((l) => l.pic).join() || "none");
  if (dark.length) console.log(JSON.stringify(dark));
  console.log("   lit from the wrong side:", c.light.filter((l) => l.ratio < 1).map((l) => `${l.pic} ${l.ratio}`).join(", ") || "none");
  if (process.argv.includes("-v")) for (const s of c.states) console.log("   ", s.key, s.seen.map((x) => `${x.el} ${x.seen}`).join(", "));
}
console.log("frames that cut their drawing:", data.cut.join(", ") || "none", "| parts", CODES.map((c) => `${c} ${(JSON.stringify(data.parts[c]).length / 1024).toFixed(0)} KB`).join(", "));
if (!existsSync(D + "page.ts")) process.exit(fail ? 1 : 0);
const js = await bundle("page.ts");
const html = readFileSync(D + "page.html", "utf8").replace("/*@DATA@*/", () => "window.DATA=" + JSON.stringify(data).replace(/</g, "\\u003c")).replace("/*@JS@*/", () => js.replace(/<\/script/gi, "<\\/script"));
writeFileSync("docs/art/14-5/plan.html", html);
console.log("plan.html", (html.length / 1048576).toFixed(2), "MB", fail ? `, ${fail} FAULTS` : ", every check passes");
process.exit(fail ? 1 : 0);
