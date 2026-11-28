import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, relative, resolve } from "node:path";
import { build, type Metafile, type Plugin } from "esbuild";

/**
 * Story 9.6 (AC 1, B1): renders the photoreal effect pictures offline into one image atlas per family
 * (`npm run art:fx`). Every atlas page `docs/art/photoreal-5/src/atlas/<family>.atlas.ts` is found by glob (a family
 * story adds one file: 9.16 `gunfire`, 9.17 `fire`, 9.18 `molotov`, 9.19 `matter`, 9.20 `ambient`, 9.21 `boss`,
 * 9.22 `status`). Each page is bundled with esbuild (the game's `canvasTexture.ts` swapped for the proposal page's
 * `textureShim.ts`, as in `docs/art/photoreal-5/src/build.mjs`), run in the preinstalled headless Chromium (the page code
 * uses `ctx.filter` blur, which only a browser canvas has: 9.14 B9), its frames cropped to their opaque pixels
 * (`ox, oy`: 9.15 B8), packed, and written as:
 *   apps/client/src/render/fx/atlas/<family>.webp  — lossless WebP, ≤ 2048 × 2048 and ≤ 2 MB (else the tool fails)
 *   apps/client/src/render/fx/atlas/<family>.json  — frames {name: {x, y, w, h, ox, oy, sw, sh}}, sourcesHash, imageSha, Chromium
 *
 * The atlas page contract: an ES module that awaits the picked looks' own `bake()` (top-level await) and exports
 *   export const frames: Record<string, HTMLCanvasElement>
 * with names `fx_<family>_<name>_<variant>` (snake case, lower case). Output is deterministic for a given Chromium:
 * the page code is seeded, and `Math.random` is replaced by a seeded stream before the page runs.
 *
 * `npm run art:fx -- --fixture` renders the test fixture family (`tools/art/fx/fixture/*.atlas.ts`, not shipped) next
 * to its page; `tools/checks/fxAtlases.test.ts` proves the drift check on it.
 */
export const ROOT = join(import.meta.dirname, "..", "..");
export const PAGES_DIR = "docs/art/photoreal-5/src/atlas";
export const OUT_DIR = "apps/client/src/render/fx/atlas";
export const FIXTURE_DIR = "tools/art/fx/fixture";
/** AC 1: the largest atlas side (phones: 4096 is the floor of MAX_TEXTURE_SIZE, 2048 keeps the GPU copy ≤ 16 MB). */
export const FX_ATLAS_MAX_SIDE = 2048;
/** AC 1: the largest atlas download. */
export const FX_ATLAS_MAX_BYTES = 2 * 1024 * 1024;
/** Transparent gap round every frame (no bleeding under linear filtering). */
export const FX_ATLAS_PAD = 2;
/** The seed of the page's `Math.random` (determinism; the page code is seeded itself). */
const PAGE_SEED = 0x9e3779b9;

const PAGE_RE = /^([a-z][a-z0-9]*)\.atlas\.ts$/;

/** The atlas pages in `dir` (repo-relative, sorted). A file ending in `.atlas.ts` whose family name is not lower-case letters/digits fails. */
export function atlasPages(dir: string, root = ROOT): string[] {
  let names: string[];
  try {
    names = readdirSync(join(root, dir));
  } catch {
    return [];
  }
  const out: string[] = [];
  for (const n of names.sort()) {
    if (!n.endsWith(".atlas.ts")) continue;
    if (!PAGE_RE.test(n)) throw new Error(`${dir}/${n}: an atlas page is <family>.atlas.ts with a lower-case family name`);
    out.push(`${dir}/${n}`);
  }
  return out;
}

/** `docs/…/gunfire.atlas.ts` → "gunfire". */
export function familyOf(page: string): string {
  const m = PAGE_RE.exec(page.split("/").pop() ?? "");
  if (!m) throw new Error(`not an atlas page: ${page}`);
  return m[1] as string;
}

/** A frame name follows `fx_<family>_<name>_<variant>` (snake case, lower case, at least a name and a variant). */
export function frameNameOk(family: string, name: string): boolean {
  return new RegExp(`^fx_${family}_[a-z0-9]+(?:_[a-z0-9]+)*_[a-z0-9]+$`).test(name);
}

export interface PackIn {
  readonly name: string;
  readonly w: number;
  readonly h: number;
}
export interface Packed {
  width: number;
  height: number;
  at: Record<string, { x: number; y: number }>;
}

/**
 * Shelf packing (pure, deterministic): tallest first (then widest, then by name), left to right in rows `maxSide`
 * wide, `pad` px round every frame. The atlas is as wide as its widest row and as tall as its rows. Throws when a
 * frame or the atlas is over `maxSide` (AC 1).
 */
export function packFrames(frames: readonly PackIn[], maxSide = FX_ATLAS_MAX_SIDE, pad = FX_ATLAS_PAD): Packed {
  const order = [...frames].sort((a, b) => b.h - a.h || b.w - a.w || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const at: Packed["at"] = {};
  let x = pad;
  let y = pad;
  let rowH = 0;
  let width = 0;
  for (const f of order) {
    if (f.w + 2 * pad > maxSide || f.h + 2 * pad > maxSide) throw new Error(`frame ${f.name} (${f.w} × ${f.h}) is over the ${maxSide} px atlas side`);
    if (x + f.w + pad > maxSide) {
      x = pad;
      y += rowH + pad;
      rowH = 0;
    }
    at[f.name] = { x, y };
    x += f.w + pad;
    rowH = Math.max(rowH, f.h);
    width = Math.max(width, x);
  }
  const height = order.length ? y + rowH + pad : 0;
  if (height > maxSide) throw new Error(`the atlas is ${width} × ${height}: over ${maxSide} × ${maxSide} (split the family's frames or shrink them)`);
  return { width, height, at };
}

/** The page bundle's resolver: the texture shim (build.mjs), `?url` assets stubbed, Phaser stubbed (never run on a page). */
function pagePlugin(): Plugin {
  const shim = resolve(ROOT, "docs/art/photoreal-5/src/textureShim.ts");
  return {
    name: "fx-atlas-page",
    setup(b) {
      b.onResolve({ filter: /(^|\/)canvasTexture$/ }, () => ({ path: shim }));
      b.onResolve({ filter: /\?url$/ }, (a) => ({ path: a.path, namespace: "fx-stub" }));
      b.onResolve({ filter: /^phaser$/ }, () => ({ path: "phaser", namespace: "fx-stub" }));
      b.onLoad({ filter: /.*/, namespace: "fx-stub" }, (a) => ({ contents: a.path === "phaser" ? "export {};" : 'export default "";', loader: "js" }));
    },
  };
}

/** Bundles one atlas page (an ES module: its top-level await is kept) and a wrapper that hands its frames to the tool. */
export function buildPage(page: string, root = ROOT): ReturnType<typeof build<{ write: false; metafile: true }>> {
  const contents = `import { frames } from ${JSON.stringify("./" + page)};\nglobalThis.__fxFrames = frames;\n`;
  return build({
    stdin: { contents, resolveDir: root, sourcefile: "fx-atlas-entry.js", loader: "js" },
    absWorkingDir: root,
    bundle: true,
    format: "esm",
    platform: "browser",
    target: "es2022",
    write: false,
    metafile: true,
    legalComments: "none",
    logLevel: "warning",
    loader: { ".png": "dataurl", ".woff2": "dataurl" }, // 9.21: a page may embed the HUD font (the boss plates)
    plugins: [pagePlugin()],
  });
}

/**
 * Every file the page is built from (esbuild's metafile inputs), repo-relative and sorted, except `node_modules`,
 * `packages/shared` (9.14 B22: gameplay data never reaches the pictures), the stubs and the tool's own entry.
 */
export function inputsOf(metafile: Metafile): string[] {
  return Object.keys(metafile.inputs)
    .filter((f) => !f.includes("node_modules") && !f.startsWith("packages/shared/") && !f.startsWith("fx-stub:") && f !== "fx-atlas-entry.js" && !f.startsWith("<stdin>"))
    .sort();
}
export async function pageSources(page: string, root = ROOT): Promise<string[]> {
  return inputsOf((await buildPage(page, root)).metafile);
}

/** sha256 of the sources (line endings normalised), first 16 hex (as `streetProps.ts`). */
export function sourcesHash(files: readonly string[], root = ROOT): string {
  const h = createHash("sha256");
  for (const f of files) h.update(f).update("\0").update(readFileSync(join(root, f), "utf8").replace(/\r\n/g, "\n")).update("\0");
  return h.digest("hex").slice(0, 16);
}
export const imageSha = (b: Buffer): string => createHash("sha256").update(b).digest("hex").slice(0, 16);

/** Where a family's atlas is written: the client (shipped), or next to the fixture page (tests only). */
export function outDirOf(page: string): string {
  return page.startsWith(FIXTURE_DIR + "/") ? FIXTURE_DIR : OUT_DIR;
}

type Crop = { name: string; sw: number; sh: number; ox: number; oy: number; w: number; h: number };
type Page = {
  on(ev: "pageerror", fn: (e: Error) => void): void;
  setContent(html: string): Promise<unknown>;
  addScriptTag(o: { content: string; type?: string }): Promise<unknown>;
  waitForFunction(fn: string, arg: null, opts: { timeout: number }): Promise<unknown>;
  evaluate<T>(fn: string): Promise<T>;
  close(): Promise<void>;
};
type Browser = { newPage(): Promise<Page>; close(): Promise<void>; version(): string };

/** Seeds `Math.random` (mulberry32) before the page code runs. */
const SEED_SCRIPT = `(() => { let a = ${PAGE_SEED} >>> 0; Math.random = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();`;

/** In the page: every frame's opaque bounds (alpha > 0) inside its canvas; a fully transparent canvas keeps a 1 × 1 crop. */
const CROP_SCRIPT = `(() => {
  const out = [];
  const bad = [];
  const frames = globalThis.__fxFrames;
  if (!frames || typeof frames !== "object") throw new Error("the atlas page exports no frames object");
  for (const name of Object.keys(frames).sort()) {
    const c = frames[name];
    if (!(c instanceof HTMLCanvasElement) || c.width < 1 || c.height < 1) { bad.push(name); continue; }
    const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 0) {
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    if (x1 < 0) { x0 = 0; y0 = 0; x1 = 0; y1 = 0; }
    out.push({ name, sw: c.width, sh: c.height, ox: x0, oy: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 });
  }
  if (bad.length) throw new Error("not canvases: " + bad.join(", "));
  return out;
})()`;

const drawScript = (width: number, height: number, crops: readonly Crop[], at: Packed["at"]): string => `(() => {
  const frames = globalThis.__fxFrames;
  const a = document.createElement("canvas");
  a.width = ${width}; a.height = ${height};
  const g = a.getContext("2d");
  for (const f of ${JSON.stringify(crops.map((c) => ({ ...c, ...at[c.name] })))}) g.drawImage(frames[f.name], f.ox, f.oy, f.w, f.h, f.x, f.y, f.w, f.h);
  return a.toDataURL("image/webp", 1);
})()`;

export interface FxAtlasJson {
  note: string;
  family: string;
  page: string;
  image: string;
  imageSha: string;
  chromium: string;
  sourcesHash: string;
  sources: string[];
  width: number;
  height: number;
  frames: Record<string, { x: number; y: number; w: number; h: number; ox: number; oy: number; sw: number; sh: number }>;
}

/** True when a buffer is a lossless (VP8L) WebP. */
export function isLosslessWebp(b: Buffer): boolean {
  if (b.subarray(0, 4).toString() !== "RIFF" || b.subarray(8, 12).toString() !== "WEBP") return false;
  for (let i = 12; i + 8 <= b.length; ) {
    const n = b.readUInt32LE(i + 4);
    if (b.subarray(i, i + 4).toString() === "VP8L") return true;
    i += 8 + n + (n & 1);
  }
  return false;
}

/** AC 1: the encoded atlas must be a lossless WebP within the 2 MB budget; throws otherwise (the tool fails). */
export function checkAtlasImage(family: string, webp: Buffer, maxBytes = FX_ATLAS_MAX_BYTES): void {
  if (!isLosslessWebp(webp)) throw new Error("Chromium did not encode a lossless WebP");
  if (webp.length > maxBytes) throw new Error(`${family}.webp is ${(webp.length / 1024).toFixed(0)} KB: over the 2 MB budget`);
}

/** Renders one atlas page and writes its two files. */
export async function renderAtlas(browser: Browser, page: string, root = ROOT): Promise<FxAtlasJson> {
  const family = familyOf(page);
  const r = await buildPage(page, root);
  const js = (r.outputFiles[0] as { text: string }).text;
  const sources = inputsOf(r.metafile);
  const p = await browser.newPage();
  try {
    const errors: string[] = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.setContent("<!doctype html><html><body></body></html>");
    await p.addScriptTag({ content: SEED_SCRIPT });
    const t0 = Date.now();
    await p.addScriptTag({ content: js, type: "module" });
    // a page error (a throw in the page code or its bake) fails at once instead of waiting for the timeout
    let done = false;
    const failed = (async () => {
      while (!done) {
        if (errors.length) throw new Error(`${page}: ${errors.join("; ")}`);
        await new Promise((res) => setTimeout(res, 100));
      }
    })();
    try {
      await Promise.race([p.waitForFunction("'__fxFrames' in globalThis", null, { timeout: 300_000 }), failed]);
    } finally {
      done = true;
    }
    await failed;
    const crops = await p.evaluate<Crop[]>(CROP_SCRIPT);
    if (crops.length === 0) throw new Error(`${page}: no frames`);
    const wrong = crops.filter((c) => !frameNameOk(family, c.name)).map((c) => c.name);
    if (wrong.length) throw new Error(`${page}: frame names must be fx_${family}_<name>_<variant>: ${wrong.join(", ")}`);
    const packed = packFrames(crops);
    const webp = Buffer.from((await p.evaluate<string>(drawScript(packed.width, packed.height, crops, packed.at))).split(",")[1] as string, "base64");
    checkAtlasImage(family, webp);
    console.log(`${family}: ${crops.length} frames, ${packed.width} × ${packed.height}, ${(webp.length / 1024).toFixed(0)} KB, rendered in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    const frames: FxAtlasJson["frames"] = {};
    for (const c of crops) frames[c.name] = { x: (packed.at[c.name] as { x: number }).x, y: (packed.at[c.name] as { y: number }).y, w: c.w, h: c.h, ox: c.ox, oy: c.oy, sw: c.sw, sh: c.sh };
    const out = outDirOf(page);
    mkdirSync(join(root, out), { recursive: true });
    writeFileSync(join(root, out, `${family}.webp`), webp);
    const meta: FxAtlasJson = {
      note: "Story 9.6: written by `npm run art:fx` (tools/art/fx.ts); do not edit.",
      family,
      page,
      image: `${family}.webp`,
      imageSha: imageSha(webp),
      chromium: browser.version(),
      sourcesHash: sourcesHash(sources, root),
      sources,
      width: packed.width,
      height: packed.height,
      frames,
    };
    writeFileSync(join(root, out, `${family}.json`), `${JSON.stringify(meta, null, 1)}\n`);
    return meta;
  } finally {
    await p.close();
  }
}

async function main(argv: readonly string[]): Promise<void> {
  const fixture = argv.includes("--fixture");
  const only = argv.filter((a) => !a.startsWith("--"));
  let pages = atlasPages(fixture ? FIXTURE_DIR : PAGES_DIR);
  if (only.length) pages = pages.filter((p) => only.includes(familyOf(p)));
  if (pages.length === 0) {
    console.log(`no atlas pages in ${fixture ? FIXTURE_DIR : PAGES_DIR}${only.length ? ` for ${only.join(", ")}` : ""}: nothing to render`);
    return;
  }
  // Playwright is a pinned devDependency; its Chromium is the one preinstalled in the environment.
  const { chromium } = createRequire(import.meta.url)("playwright") as { chromium: { launch(): Promise<Browser> } };
  const browser = await chromium.launch();
  try {
    console.log(`Chromium ${browser.version()}`);
    for (const page of pages) {
      const m = await renderAtlas(browser, page);
      console.log(`  → ${relative(ROOT, join(ROOT, outDirOf(page), m.image))} + .json`);
    }
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) await main(process.argv.slice(2));
