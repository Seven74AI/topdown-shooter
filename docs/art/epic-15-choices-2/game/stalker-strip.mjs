// Choice 19 B: the strip of the Stalker's blow, old and new legs.   node docs/art/epic-15-choices-2/game/stalker-strip.mjs <out.png>
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { readFileSync, writeFileSync } from "node:fs";
const ROOT = fileURLToPath(new URL("../../../../", import.meta.url)), req = createRequire(ROOT + "package.json");
const swap = (t, a, b) => { if (t.split(a).length !== 2) throw new Error("not once: " + a); return t.replace(a, b); };
const plugin = { name: "legs", setup(x) { x.onLoad({ filter: /stalkerArt\.ts$/ }, (f) => {
  let t = readFileSync(f.path, "utf8");
  t = swap(t, "import { TAU, el, frame,", "import { TAU, el as el0, frame,");
  t = swap(t, "const clamp01 =", `export const ONLY = { part: "all", ph: 0 };\nconst el = (c: G, n: string, f: (c: G) => void): void => { if (ONLY.part === "legs" ? n === "legs" : ONLY.part === "all" || n !== "legs") el0(c, n, f); };\nconst clamp01 =`);
  // the run's legs hang from the blow's hips (0.04 m further forward)
  t = swap(t, "  const s = poseOf(id, k);\n", `  const s0 = poseOf(id, k);\n  const s = ONLY.part !== "legs" ? s0 : { ...s0, leg: run(ONLY.ph).leg.map((l) => ({ ...l, kn: [l.kn[0], l.kn[1] + 0.04], ft: [l.ft[0], l.ft[1] + 0.04] })) as [Leg, Leg] };\n`);
  return { contents: t, loader: "ts" };
}); } };
const r = await req("esbuild").build({ entryPoints: [ROOT + "docs/art/epic-15-choices-2/src/stalkerSteps.ts"], bundle: true, write: false, format: "iife", globalName: "S", platform: "browser", target: "es2022", external: ["phaser"], logLevel: "error", plugins: [plugin] });
const b = await req("playwright").chromium.launch(), p = await b.newPage();
p.on("pageerror", (e) => console.log("PAGE ERROR", e.stack));
await p.setContent("<body></body>"); await p.addScriptTag({ content: r.outputFiles[0].text });
writeFileSync(process.argv[2], Buffer.from((await p.evaluate(() => S.sheet().toDataURL("image/png"))).split(",")[1], "base64"));
console.log("solid pixels of the upper part that changed (ST-A, ST-B):", await p.evaluate(() => S.touched()));
await b.close();
