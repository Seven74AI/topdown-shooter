// Story 14.6: measures the turrets' pictures again after a change of the drawings and rewrites apps/client/src/render/city/turretBoxes.ts.
//   node docs/art/14-6/measure-boxes.mts          (from the repo root; under a minute)
import { build } from "esbuild";
import { createCanvas } from "@napi-rs/canvas";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
const SRC = "apps/client/src/render/city/";
const out = tmpdir() + "/turret-frames.mjs";
const stub = { name: "stub", setup(b: any) { b.onResolve({ filter: /^phaser$/ }, () => ({ path: "phaser", namespace: "stub" })); b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export default {}; export const BlendModes = {};" })); } };
await build({ entryPoints: [SRC + "turretFrames.ts"], bundle: true, format: "esm", platform: "node", outfile: out, plugins: [stub], logLevel: "error" });
const { TURRET_SHEETS, turretPictureNames, turretPictureSteps } = await import(out);
const PX = 72, R = 76, LIM = 6;
const lines: string[] = [];
for (const code of TURRET_SHEETS) {
  const by = new Map<string, string[]>();
  for (const name of turretPictureNames(code)) {
    const it = turretPictureSteps(code, name, (w: number, h: number) => createCanvas(Math.max(1, w), Math.max(1, h)), undefined, [-R, -R, 2 * R, 2 * R]);
    let r = it.next();
    while (!r.done) r = it.next();
    const d = r.value.pic.getContext("2d").getImageData(0, 0, 2 * R, 2 * R).data;
    let [x0, y0, x1, y1] = [2 * R, 2 * R, -1, -1];
    for (let y = 0; y < 2 * R; y++) for (let x = 0; x < 2 * R; x++) if (d[(y * 2 * R + x) * 4 + 3] > LIM) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const layer = name.replace(/\d+$/, "");
    by.set(layer, [...(by.get(layer) ?? []), `[${x0 - R - 2}, ${y0 - R - 2}, ${x1 - x0 + 5}, ${y1 - y0 + 5}]`]);
  }
  lines.push(`  ${code}: {`, ...[...by].map(([l, b]) => `    ${l}: [${b.join(", ")}],`), "  },");
}
writeFileSync(SRC + "turretBoxes.ts", `/**
 * Story 14.6: where each picture of the turrets lies round its middle: \`[x, y, w, h]\` in px at \`TURRET_PX_PER_M\`, one per angle.
 * Measured once from the drawings (\`node docs/art/14-6/measure-boxes.mts\`; \`turretArt.raster.test.ts\` checks it), so a sheet's size is
 * known before anything is baked.
 */
export const TURRET_PX_PER_M = ${PX};
export type PicBox = readonly [x: number, y: number, w: number, h: number];
export const TURRET_BOXES: Readonly<Record<string, Readonly<Record<string, readonly PicBox[]>>>> = {
${lines.join("\n")}
};
`);
