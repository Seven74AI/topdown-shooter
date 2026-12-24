// Bakes the card's zombie pictures (page/<type>.webp + frames.json) from the game's own art and relight.
//   node docs/art/15-1-card/src/bake.mjs [repo root that has screamerArt.ts and riotArt.ts]
// The Lineman (its text is the longest of the nine) comes from docs/art/new-zombies.
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
const root = process.argv[2] ?? process.cwd(), req = createRequire(process.cwd() + "/package.json");
const { build } = req("esbuild"), pw = req("playwright"), C = root + "/apps/client/src/render/city/";
const src = `import{relightCharSteps as L}from"${C}charRelight";import{drawScreamer as S}from"${C}screamerArt";import{drawRiot as R}from"${C}riotArt";
const mk=(w,h)=>{const c=document.createElement("canvas");c.width=w;c.height=h;return c};const PX=72;
window.bake=(type)=>{const scr=type==="screamer",ext=scr?1.7:1.6,m=scr?.35:.42,ppr=PX*m/.35,n=Math.ceil(2*ext*ppr);
const keys=[...Array.from({length:10},(_,k)=>["walk",k/10]),...(scr?["inhale","warn","scream"]:["pull","shove","brace"]).map(k=>[k,0])];
const out=mk(n*keys.length,n),o=out.getContext("2d");
keys.forEach(([k,ph],i)=>{const c=mk(n*2,n*2),g=c.getContext("2d",{willReadFrequently:true});g.translate(n,n);g.rotate(Math.PI/2);(scr?S:R)(g,ppr*2,0,k,ph);
const it=L(c,n,2,ppr*2,907,mk);let r=it.next();while(!r.done)r=it.next();o.drawImage(r.value.base,i*n,0,n,n)});
return{url:out.toDataURL("image/webp",.92),n,m:2*ext*m}}`;
const js = (await build({ stdin: { contents: src, resolveDir: root, loader: "ts" }, bundle: true, format: "iife", write: false, target: "es2022", logLevel: "error" })).outputFiles[0].text;
const b = await pw.chromium.launch(), frames = {};
const save = (n, r) => { writeFileSync(`docs/art/15-1-card/page/${n}.webp`, Buffer.from(r.url.split(",")[1], "base64")); frames[n] = { n: r.n, m: r.m }; };
await Promise.all(["screamer", "riot"].map(async (t) => {
  const p = await b.newPage(); p.on("pageerror", (e) => console.log("ERR", e.message));
  await p.setContent("<body>"); await p.addScriptTag({ content: js }); save(t, await p.evaluate((x) => window.bake(x), t));
}));
const Z = "docs/art/new-zombies/page/atlas/lineman", M = JSON.parse(readFileSync(Z + ".json")), p = await b.newPage();
await p.setContent("<body>");
save("lineman", await p.evaluate(async ([F, u]) => {
  const im = new Image(); im.src = u; await im.decode();
  const N = F["walk/0/0"][6], c = document.createElement("canvas"); c.width = N * 8; c.height = N; const g = c.getContext("2d");
  let k = 0; for (; k < 8 && F["walk/0/" + k]; k++) for (const s of ["", "/g"]) { const f = F["walk/0/" + k + s]; if (!f) continue; g.save(); g.translate((k + .5) * N, N / 2); g.rotate(Math.PI / 2); g.globalCompositeOperation = s ? "lighter" : "source-over"; g.drawImage(im, f[0], f[1], f[2], f[3], f[4] - N / 2, f[5] - N / 2, f[2], f[3]); g.restore(); }
  return { url: c.toDataURL("image/webp", .92), n: N, m: 2 * F["walk/0/0"][7] * .35 };
}, [M.frames, "data:image/webp;base64," + readFileSync(Z + ".webp").toString("base64")]));
await b.close(); writeFileSync("docs/art/15-1-card/page/frames.json", JSON.stringify(frames)); console.log(frames);
