// The Stalker's new legs, from `src/legsPage.ts`.
//   node docs/art/epic-15-choices-2/game/legs.mjs pages <outDir>      (sheets 432 to 436, strips/)
//   node docs/art/epic-15-choices-2/game/legs.mjs measure
//   node docs/art/epic-15-choices-2/game/legs.mjs look <out.png> <codes, O = now> <look> <from s> <to s> <frames> <px a metre>
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { mkdirSync, writeFileSync } from "node:fs";
const ROOT = fileURLToPath(new URL("../../../../", import.meta.url)), req = createRequire(ROOT + "package.json");
const r = await req("esbuild").build({ entryPoints: [ROOT + "docs/art/epic-15-choices-2/src/legsPage.ts"], bundle: true, write: false, format: "iife", globalName: "S", platform: "browser", target: "es2022", external: ["phaser"], logLevel: "error" });
const b = await req("playwright").chromium.launch(), p = await b.newPage();
p.on("pageerror", (e) => console.log("PAGE ERROR", e.stack));
await p.setContent("<body></body>"); await p.addScriptTag({ content: r.outputFiles[0].text });
const save = async (f, code) => writeFileSync(f, Buffer.from((await p.evaluate(code)).split(",")[1], "base64"));
const [, , what, out, ...a] = process.argv;
if (what === "look") await save(out, `S.contact(${JSON.stringify(a[0])},${a.slice(1).join(",")}).toDataURL("image/png")`);
if (what === "pages") {
  const png = '.toDataURL("image/png")';
  await save(out + "/432-legs-blow-ST-A.png", "S.moments(432,0,false)" + png); await save(out + "/433-legs-blow-ST-B.png", "S.moments(433,1,false)" + png);
  await save(out + "/434-legs-run-ST-A.png", "S.moments(434,0,true)" + png); await save(out + "/435-legs-run-ST-B.png", "S.moments(435,1,true)" + png); await save(out + "/436-legs-game-size.png", "S.small(436)" + png);
  mkdirSync(out + "/strips", { recursive: true }); const list = [];
  for (const code of "OABC") for (const look of [0, 1]) for (const w of ["run", "blow"]) {
    const f = `legs-${code === "O" ? "now" : code}-ST-${"AB"[look]}-${w}.webp`;
    const r = await p.evaluate(`(()=>{const s=S.strip("${code}",${look},"${w}",160);return {...s,c:s.c.toDataURL("image/webp",.92)}})()`);
    writeFileSync(`${out}/strips/${f}`, Buffer.from(r.c.split(",")[1], "base64")); list.push({ file: f, frames: r.n, msPerFrame: r.ms, framePx: r.side, pxPerM: 160 }); if (r.cut) console.log("TOUCHES ITS EDGE", f, r.cut);
  }
  writeFileSync(out + "/strips/strips.json", "[\n" + list.map((l) => "  " + JSON.stringify(l)).join(",\n") + "\n]\n");
}
if (what === "measure") console.log(JSON.stringify(await p.evaluate("S.measure()")));
await b.close();
