import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { build } from "esbuild";
import { inputsOf, sourcesHash } from "./streetProps";

/**
 * Story 9.2 (PL-A): renders Downtown's materials atlas offline (`npm run art:city`), the 9.14 way. Bundles
 * `docs/art/9-2/src/atlas.ts` (the game's `cityMaterials.ts`: the approved page's materials), runs it on a blank page
 * in the preinstalled headless Chromium and writes:
 *   apps/client/src/render/city/cityMaterials.webp  — the atlas (lossless WebP)
 *   apps/client/src/render/city/cityMaterials.json  — frame rects (+ metres per tile), the hashes of the image and sources
 * `tools/checks/cityMaterialsAtlas.test.ts` fails when the drawing code changes and the atlas was not rebuilt.
 * Output is deterministic (fixed seeds; no Math.random).
 */
const ROOT = join(import.meta.dirname, "..", "..");
const OUT = join(ROOT, "apps", "client", "src", "render", "city");
const ENTRY = "docs/art/9-2/src/atlas.ts";
const buildPage = () => build({ entryPoints: [join(ROOT, ENTRY)], absWorkingDir: ROOT, bundle: true, format: "iife", platform: "browser", target: "es2022", write: false, legalComments: "none", logLevel: "warning", metafile: true });

export async function cityMaterialsSources(): Promise<string[]> {
  const r = await buildPage();
  return inputsOf(r.metafile);
}

type Result = { width: number; height: number; frames: Record<string, { x: number; y: number; w: number; h: number; m: number }>; webp: string };
type Page = { on(ev: "pageerror", fn: (e: { message?: string }) => void): void; setContent(html: string): Promise<unknown>; addScriptTag(o: { content: string }): Promise<unknown>; waitForFunction(fn: () => boolean, arg: null, opts: { timeout: number }): Promise<unknown>; evaluate<T>(fn: () => T): Promise<T> };
type Browser = { newPage(): Promise<Page>; close(): Promise<void>; version(): string };

async function main(): Promise<void> {
  const r = await buildPage();
  const js = (r.outputFiles[0] as { text: string }).text;
  const sources = inputsOf(r.metafile);
  const { chromium } = createRequire(import.meta.url)("playwright") as { chromium: { launch(): Promise<Browser> } };
  const browser = await chromium.launch();
  const chromiumVersion = browser.version();
  let res: Result;
  try {
    const page = await browser.newPage();
    page.on("pageerror", (e) => console.error("page error:", e.message));
    await page.setContent("<!doctype html><html><body></body></html>");
    const t0 = Date.now();
    await page.addScriptTag({ content: js });
    await page.waitForFunction(() => "__cityMaterials" in globalThis, null, { timeout: 300_000 });
    res = await page.evaluate(() => (globalThis as unknown as { __cityMaterials: Result }).__cityMaterials);
    console.log(`rendered in ${((Date.now() - t0) / 1000).toFixed(1)} s (Chromium ${chromiumVersion})`);
  } finally {
    await browser.close();
  }
  const webp = Buffer.from(res.webp.split(",")[1] as string, "base64");
  if (webp.subarray(0, 4).toString() !== "RIFF" || webp.subarray(8, 12).toString() !== "WEBP") throw new Error("Chromium did not encode WebP");
  console.log(`atlas ${res.width} × ${res.height}: WebP lossless ${(webp.length / 1024).toFixed(0)} KB, ${Object.keys(res.frames).length} tiles`);
  writeFileSync(join(OUT, "cityMaterials.webp"), webp);
  const meta = {
    note: "Story 9.2: written by `npm run art:city` (tools/art/cityMaterials.ts); do not edit.",
    image: "cityMaterials.webp",
    imageSha: createHash("sha256").update(webp).digest("hex").slice(0, 16),
    chromium: chromiumVersion,
    sourcesHash: sourcesHash(sources),
    sources,
    width: res.width,
    height: res.height,
    frames: res.frames,
  };
  writeFileSync(join(OUT, "cityMaterials.json"), `${JSON.stringify(meta, null, 1)}\n`);
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) await main();
