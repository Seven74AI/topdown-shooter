/* eslint-disable @typescript-eslint/no-explicit-any -- the page's own globals */
/**
 * Story 16.5 (AC 10): a phone game drawn frame by frame with a clock and random numbers of its own, so two versions of the
 * code can be compared pixel by pixel. Pictures at stages 1, 3 and 5 and in a blackout.
 *   npx tsx tools/tv/phonePixels.ts <out folder> [<client root of another checkout>]
 *   npx tsx tools/tv/phonePixels.ts compare <folder a> <folder b>
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { createServer } from "vite";

const [out = "phone-pixels", a = "", b = ""] = process.argv.slice(2);
if (out === "compare") {
  let same = 0;
  const other: string[] = [];
  const names = readdirSync(a).filter((n) => n.endsWith(".png"));
  for (const n of names) {
    if (readFileSync(resolve(a, n)).equals(readFileSync(resolve(b, n)))) same++;
    else other.push(n);
  }
  console.log(JSON.stringify({ pictures: names.length, same, other }));
  process.exit(names.length > 0 && other.length === 0 ? 0 : 1);
}
const CASES: Record<string, string> = {
  "stage-1": "stress=40&stressstage=1&stressfx=1",
  "stage-3": "stress=40&stressstage=3&stressfx=1",
  "stage-5": "stress=40&stressstage=5&stressfx=1",
  "stage-5-dark": "stress=40&stressstage=5&stressfx=1&blackout=5",
  "stage-3-dark": "stress=40&stressstage=3&stressfx=gun&blackout=20",
};
const FRAMES = 90;
const EVERY = 30;
mkdirSync(out, { recursive: true });
const { chromium } = createRequire(import.meta.url)("playwright") as { chromium: { launch(o: object): Promise<any> } };
const root = a ? resolve(a) : resolve(import.meta.dirname, "../../apps/client");
const web = await createServer({ root, configFile: resolve(root, "vite.config.ts"), logLevel: "error", cacheDir: resolve(out, ".vite"), server: { port: 6000 + Math.floor(Math.random() * 90), hmr: false } });
await web.listen();
const url = `http://127.0.0.1:${(web.httpServer!.address() as { port: number }).port}`;
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const hashes: Record<string, string> = {};
for (const [name, query] of Object.entries(CASES)) {
  const page = await (await browser.newContext({ viewport: { width: 844, height: 390 } })).newPage();
  const errors: string[] = [];
  page.on("pageerror", (e: Error) => errors.push(e.message));
  await page.addInitScript("window.__name = (f) => f");
  await page.addInitScript(() => {
    // the pictures are baked with random grain: the same one every time, whatever else draws numbers meanwhile
    Math.random = () => 0.5;
  });
  await page.goto(`${url}/?solo&seed=7&${query}`);
  await page.waitForFunction(() => (globalThis as any).__game?.scene.getScene("Game")?.zombieView, null, { timeout: 60_000 });
  await page.waitForTimeout(4000); // every picture baked
  const shots: string[] = await page.evaluate(
    async ([frames, every]: [number, number]) => {
      const g = (globalThis as any).__game;
      g.loop.stop();
      await new Promise((r) => setTimeout(r, 300));
      let now = 1e6;
      let seed = 12345;
      performance.now = () => now;
      Date.now = () => 1.7e12 + now;
      Math.random = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      g.scene.getScene("Game").scene.restart({ seed: 7 });
      const shots: string[] = [];
      for (let i = 1; i <= frames; i++) {
        now += 1000 / 60;
        g.step(now, 1000 / 60);
        if (i % every === 0) shots.push(g.canvas.toDataURL("image/png"));
        await new Promise((r) => setTimeout(r, 0));
      }
      return shots;
    },
    [FRAMES, EVERY],
  );
  shots.forEach((s, i) => {
    const png = Buffer.from(s.slice(s.indexOf(",") + 1), "base64");
    writeFileSync(resolve(out, `${name}-${i}.png`), png);
    hashes[`${name}-${i}`] = createHash("sha256").update(png).digest("hex").slice(0, 12);
  });
  if (errors.length > 0) hashes[`${name} errors`] = errors.join(" | ");
  await page.close();
}
console.log(JSON.stringify(hashes, null, 1));
await browser.close();
process.exit(0);
