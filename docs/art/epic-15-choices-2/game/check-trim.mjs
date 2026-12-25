// Choice 27 B: the Grabber's cut walk pictures against the same pixels in their whole square, drawn by the game's own renderer: the first picture of each look at 24 angles, the other nine at 4 each, whole and cut by a window as on his card.
//   node docs/art/epic-15-choices-2/game/check-trim.mjs <outDir>
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const OUT = process.argv[2], ROOT = fileURLToPath(new URL("../../../../", import.meta.url)).replace(/\/$/, ""), req = createRequire(ROOT + "/package.json");
const { createServer } = await import(req.resolve("vite").replace(/index\.cjs$/, "dist/node/index.js"));
const s = await createServer({ root: ROOT + "/apps/client", configFile: ROOT + "/apps/client/vite.config.ts", logLevel: "silent", cacheDir: OUT + "/.vite-t", server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false, fs: { strict: false } } });
await s.listen();
const b = await req("playwright").chromium.launch(), p = await b.newPage({ viewport: { width: 844, height: 390 } });
p.on("pageerror", (e) => console.log("PAGE ERROR", e.message));
await p.goto(s.resolvedUrls.local[0] + "?cast=grabber@2&seed=5"); await p.waitForSelector("#start-name", { timeout: 60000 });
await p.evaluate(`[...document.querySelectorAll("button")].find(b=>/solo/i.test(b.textContent)).click()`);
await p.waitForFunction(`window.__game?.scene.getScene("Game")?.host?.world.cast.drawn&&window.__charBake?.doneMs>0`, null, { timeout: 100000 });
const r = await p.evaluate(`(async()=>{const g=window.__game.scene.getScene("Game"),R=window.__game.renderer,T=g.textures;window.__game.loop.sleep();
  const N=300,out={drawn:0,worst:0,shift:0,ink:1e9,trimmed:0,cropped:0};const rt=g.make.renderTexture({width:N,height:N},false);
  const snap=()=>new Promise(r=>{rt.snapshot(i=>{const c=document.createElement("canvas");c.width=c.height=N;const x=c.getContext("2d");x.drawImage(i,0,0);r(x.getImageData(0,0,N,N).data)});});
  const draw=async(key,fr,a,crop)=>{const i=g.make.image({key,frame:fr,add:false}).setPosition(N/2,N/2).setDisplaySize(230,230).setRotation(a);if(crop)i.setCrop(40,60,150,120);rt.clear();rt.draw(i);rt.render?.();const d=await snap();i.destroy();return d};
  for(const l of "ab")for(let k=0;k<10;k++){const key="chars_grabber_"+l,name="zombie_grabber_"+l+"_w"+k,f=T.get(key).get(name);if(f.trimmed)out.trimmed++;
    const c=document.createElement("canvas");c.width=c.height=f.realWidth;c.getContext("2d").drawImage(f.source.image,f.cutX,f.cutY,f.cutWidth,f.cutHeight,f.x,f.y,f.cutWidth,f.cutHeight);T.addCanvas("whole_"+name,c);
    for(let q=(k%2);q<24;q+=k?6:1)for(const crop of [false,true]){const a=q*Math.PI/12+0.02,A=await draw(key,name,a,crop),B=await draw("whole_"+name,undefined,a,crop);
      let bad=0,ink=0,ax=0,ay=0,bx=0,by=0,am=0,bm=0;for(let i=0;i<A.length;i+=4){const u=A[i+3],v=B[i+3],x=(i/4)%N,y=Math.floor(i/4/N);if(v>128)ink++;if(Math.abs(u-v)>40)bad++;ax+=x*u;ay+=y*u;am+=u;bx+=x*v;by+=y*v;bm+=v}
      out.drawn++;if(crop)out.cropped++;else out.ink=Math.min(out.ink,ink);out.worst=Math.max(out.worst,bad);out.shift=Math.max(out.shift,Math.hypot(ax/am-bx/bm,ay/am-by/bm))}}
  return out})()`);
console.log(JSON.stringify(r)); await b.close(); await s.close(); process.exit(0);
