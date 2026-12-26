// What the stand-in's picture costs on the main thread, in Chromium.  npx tsx docs/art/fix-turret/paint-cost.mts [<other checkout>]
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
const HERE = fileURLToPath(new URL("../../../", import.meta.url)).replace(/\/$/, "");
const ROOT = process.argv[2] ?? HERE;
const pw = createRequire(HERE + "/package.json")("playwright");
const s = await createServer({ root: ROOT + "/apps/client", configFile: ROOT + "/apps/client/vite.config.ts", cacheDir: `${tmpdir()}/.vite-pc-${process.pid}`, logLevel: "silent", server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false, fs: { allow: [HERE, ROOT] } } });
await s.listen();
const b = await pw.chromium.launch();
for (const rate of [1, 4]) {
  const p = await b.newPage();
  await p.route("**/blank.html", (r: any) => r.fulfill({ contentType: "text/html", body: "<body></body>" }));
  await p.goto(s.resolvedUrls!.local[0] + "blank.html");
  await (await p.context().newCDPSession(p)).send("Emulation.setCPUThrottlingRate", { rate });
  console.log(`cpu ${rate}`, await p.evaluate(`(async()=>{const F=await import("/src/render/city/turretFrames.ts");
    const one=()=>{const c=document.createElement("canvas");c.width=F.PLAIN_W;c.height=F.PLAIN_H;const g=c.getContext("2d");const t=performance.now();F.paintPlain(g);const u=performance.now();g.getImageData(0,0,1,1);return [u-t,performance.now()-t];};
    const first=one();const a=[];for(let i=0;i<40;i++){a.push(one());await new Promise(r=>setTimeout(r,5));}
    const med=(k)=>a.map(x=>x[k]).sort((x,y)=>x-y)[20].toFixed(2);
    return "first: "+first.map(x=>x.toFixed(2)).join(" / ")+" ms, median: "+med(0)+" / "+med(1)+" ms (calls / with its pixels)";})()`));
}
await b.close(); await s.close(); process.exit(0);
