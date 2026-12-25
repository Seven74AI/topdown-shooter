// Story 15.5: the shop asks which weapon a second flame weapon replaces.   node docs/art/15-5-firefighter/game/shoot-shop.mjs <outDir>
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const ROOT = fileURLToPath(new URL("../../../../", import.meta.url)).replace(/\/$/, ""), OUT = process.argv[2];
const req = createRequire(ROOT + "/package.json");
const { createServer } = await import(req.resolve("vite").replace(/index\.cjs$/, "dist/node/index.js"));
const s = await createServer({ root: ROOT + "/apps/client", configFile: ROOT + "/apps/client/vite.config.ts", logLevel: "silent", cacheDir: OUT + "/.viteshop", server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false, fs: { strict: false } } });
await s.listen();
const b = await req("playwright").chromium.launch();
await Promise.all([[844, 390], [568, 320]].map(async ([w, h]) => {
  const p = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true })).newPage();
  p.on("pageerror", (e) => console.log("PAGE ERROR", w, e.message));
  await p.goto(s.resolvedUrls.local[0] + "?loadout=smg,flamethrower&shopcards=gas_torch,shotgun&shopall=1&seed=5");
  await p.addStyleTag({ content: ".dev-gear,.dev-cheats{display:none!important}" });
  await p.waitForFunction(`window.__game?.scene.getScene("Game")?.host?.world.run.phase==="build"`, null, { timeout: 60000 });
  await p.evaluate(`(()=>{const w=window.__game.scene.getScene("Game").host.world;w.run.buildTicksLeft=1e5;for(const q of w.players.values())q.wallet=9999})()`);
  for (const [item, name] of [["Gas torch", "flame"], ["Shotgun", "other"]]) {
await p.evaluate(`window.__game.scene.getScene("Game").hudModel.shopPressed=true`);
    await p.waitForSelector(".shop__body", { timeout: 8000 }).catch(() => console.log("no shop", w));
    for (let k = 0; k < 2; k++) { await p.evaluate(`[...document.querySelectorAll(".shop__body button")].find(b=>b.textContent.includes(${JSON.stringify(item)}))?.click()`); await p.waitForTimeout(250); }
    await p.waitForTimeout(300);
    await p.screenshot({ path: `${OUT}/389-shop-${name}-${w}.png` });
    console.log(name, w, await p.evaluate(`[...document.querySelectorAll(".shop__choose button")].map(b=>b.textContent).join(" | ")`));
    await p.evaluate(`[...document.querySelectorAll(".shop__choose button")].pop()?.click()`);
    await p.waitForTimeout(200);
  }
}));
await b.close();
await s.close();
process.exit(0);
