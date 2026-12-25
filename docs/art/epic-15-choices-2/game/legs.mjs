// The Stalker's new legs, from `src/legsPage.ts`.
//   node docs/art/epic-15-choices-2/game/legs.mjs pages <outDir>      (sheets 432 to 436, strips/)
//   node docs/art/epic-15-choices-2/game/legs.mjs film <outDir>      (plays it on the street in a page at both phones' game size, at 1x and at a quarter, and takes screenshots as it plays)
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
  for (const code of "OCD") for (const look of [0, 1]) for (const w of ["run", "blow"]) {
    const f = `legs-${code === "O" ? "now" : code}-ST-${"AB"[look]}-${w}.webp`;
    const r = await p.evaluate(`(()=>{const s=S.strip("${code}",${look},"${w}",160);return {...s,c:s.c.toDataURL("image/webp",.92)}})()`);
    writeFileSync(`${out}/strips/${f}`, Buffer.from(r.c.split(",")[1], "base64")); list.push({ file: f, frames: r.n, msPerFrame: r.ms, framePx: r.side, pxPerM: 160 }); if (r.cut) console.log("TOUCHES ITS EDGE", f, r.cut);
  }
  writeFileSync(out + "/strips/strips.json", "[\n" + list.map((l) => "  " + JSON.stringify(l)).join(",\n") + "\n]\n");
}
if (what === "film") {
  mkdirSync(out, { recursive: true });
  for (const [w, ppm] of [[844, 70.3], [568, 47.4]]) for (const look of [0, 1]) {
    await p.setViewportSize({ width: Math.round(9 * ppm), height: Math.round(1.25 * ppm) * 3 });
    await p.evaluate(`(()=>{document.body.style.margin=0;document.body.innerHTML="";window.F=Array.from({length:97},(_,i)=>S.film("OCD",${look},i/60,${ppm}));window.V=document.createElement("canvas");V.width=F[0].width;V.height=F[0].height;document.body.append(V);window.play=(slow)=>{const t0=performance.now();window.seen=new Set();const f=()=>{const t=(performance.now()-t0)/1000*slow;window.now=t;const i=Math.min(96,Math.floor(t*60));seen.add(i);V.getContext("2d").drawImage(F[i],0,0);if(t<1.6)requestAnimationFrame(f)};f()}})()`);
    for (const slow of [1, 0.25]) { await p.evaluate(`play(${slow})`); let n = 0; const at = [];
      while (n < 400) { const t = await p.evaluate("window.now"); if (t >= 1.6) break; await p.screenshot({ path: `${out}/${w}-ST-${"AB"[look]}-${slow}x-${String(n++).padStart(3, "0")}.png` }); at.push(+t.toFixed(3)); }
      console.log(w, look, slow, "x: pictures drawn", await p.evaluate("seen.size"), "of 97; screenshots", at.length); }
  }
}
if (what === "family") await save(out, "S.family(170).toDataURL(\"image/png\")");
if (what === "measure") console.log(JSON.stringify(await p.evaluate("S.measure()")));
await b.close();
