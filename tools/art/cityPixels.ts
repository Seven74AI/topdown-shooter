import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

/** Runs `cityPixels.entry.ts` (see there): the client's art modules import image files, so it is bundled first. */
const dir = join(process.cwd(), "node_modules", ".cache", "city-pixels");
mkdirSync(dir, { recursive: true });
const outfile = join(dir, `run-${process.pid}.mjs`);
await build({ entryPoints: [join(import.meta.dirname, "cityPixels.entry.ts")], bundle: true, format: "esm", platform: "node", target: "node22", outfile, external: ["@napi-rs/canvas", "phaser"], loader: { ".webp": "dataurl" }, logLevel: "warning", banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' } });
try {
  await import(pathToFileURL(outfile).href);
} finally {
  rmSync(outfile, { force: true });
}
