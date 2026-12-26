/* eslint-disable @typescript-eslint/no-explicit-any -- the page's own globals */
/**
 * Story 16.8: pictures of the start screen (0, 1 and 3 saved games, an error line) on small phones with a notch.
 * `npx tsx tools/tv/tvMenus.ts <out>`. No game server: the saved games are made up.
 */
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { createServer } from "vite";

const out = resolve(process.argv[2] ?? "/tmp/tv-menus");
mkdirSync(out, { recursive: true });
const { chromium } = createRequire(import.meta.url)("playwright") as { chromium: { launch(o?: object): Promise<any> } };
const root = resolve(import.meta.dirname, "../../apps/client");
const web = await createServer({ root, configFile: resolve(root, "vite.config.ts"), logLevel: "error", cacheDir: resolve(out, ".vite"), server: { port: 5700 + Math.floor(Math.random() * 90), hmr: false } });
await web.listen();
const url = `http://127.0.0.1:${(web.httpServer!.address() as { port: number }).port}`;
const long = "Maximilian-Alex.";
const save = (i: number) => ({ id: `run-${i}`, district: ["suburbs", "downtown", "random"][i], wave: 12 + i, names: [0, 1, 2, 3].map((slot) => ({ name: long, slot })), savedAt: new Date(Date.now() - (i + 1) * 86_400_000).toISOString(), expiresAt: "" });
const browser = await chromium.launch();
const SIZES = [[568, 320], [844, 390], [1280, 720]] as const;
await Promise.all(
  SIZES.map(async ([width, height]) => {
    for (const [name, saves, path] of [["0", 0, "/"], ["1", 1, "/"], ["3", 3, "/"], ["error", 0, "/j/ABCDE"]] as const) {
      const page = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: width > 1000 ? 1 : 2, hasTouch: width < 1000 })).newPage();
      page.on("pageerror", (e: Error) => console.log("ERROR", e.message));
      await page.route("**/api/**", (r: any) => (r.request().url().endsWith("/saved-runs") ? r.fulfill({ json: Array.from({ length: saves }, (_, i) => save(i)) }) : r.fulfill({ status: 503, body: "" })));
      await page.goto(url + path);
      await page.waitForSelector("#start-name", { timeout: 60_000 });
      if (width < 1000) await page.addStyleTag({ content: ".menu.start-screen { padding-left: 44px !important; padding-right: 44px !important; padding-bottom: 21px !important; }" }); // a notch
      await page.waitForTimeout(700);
      await page.screenshot({ path: join(out, `start-${width}-${name}.png`) });
    }
  }),
);
await browser.close();
await web.close();
console.log("done", out);
process.exit(0);
