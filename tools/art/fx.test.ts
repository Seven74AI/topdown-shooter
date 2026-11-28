import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FIXTURE_DIR, FX_ATLAS_MAX_BYTES, OUT_DIR, PAGES_DIR, atlasPages, checkAtlasImage, familyOf, frameNameOk, inputsOf, outDirOf, packFrames } from "./fx";

/** Story 9.6 (AC 1): the FX atlas tool's pure parts (page discovery, names, frame packing). */
describe("Story 9.6: tools/art/fx.ts", () => {
  it("finds atlas pages by glob (no list), sorted; a badly named page fails", () => {
    const root = mkdtempSync(join(tmpdir(), "fxpages-"));
    try {
      mkdirSync(join(root, "p"));
      for (const f of ["status.atlas.ts", "gunfire.atlas.ts", "helper.ts", "fire.atlas.ts"]) writeFileSync(join(root, "p", f), "");
      expect(atlasPages("p", root)).toEqual(["p/fire.atlas.ts", "p/gunfire.atlas.ts", "p/status.atlas.ts"]);
      expect(atlasPages("missing", root)).toEqual([]);
      writeFileSync(join(root, "p", "Bad-Name.atlas.ts"), "");
      expect(() => atlasPages("p", root)).toThrow(/lower-case family/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
    expect(atlasPages(FIXTURE_DIR)).toEqual(["tools/art/fx/fixture/fixture.atlas.ts"]);
  });

  it("names: family from the file, frames fx_<family>_<name>_<variant>", () => {
    expect(familyOf("docs/art/photoreal-5/src/atlas/gunfire.atlas.ts")).toBe("gunfire");
    expect(frameNameOk("gunfire", "fx_gunfire_muzzle_a")).toBe(true);
    expect(frameNameOk("gunfire", "fx_gunfire_blood_pool_2")).toBe(true);
    expect(frameNameOk("gunfire", "fx_gunfire_muzzle")).toBe(false); // no variant
    expect(frameNameOk("gunfire", "fx_fire_muzzle_a")).toBe(false); // another family's
    expect(frameNameOk("gunfire", "fx_gunfire_Muzzle_a")).toBe(false);
    expect(frameNameOk("gunfire", "fx_gunfire_muzzle-a_b")).toBe(false);
  });

  it("writes shipped families into the client, the fixture next to its page", () => {
    expect(outDirOf(`${PAGES_DIR}/gunfire.atlas.ts`)).toBe(OUT_DIR);
    expect(outDirOf(`${FIXTURE_DIR}/fixture.atlas.ts`)).toBe(FIXTURE_DIR);
  });

  it("packs frames without overlap, padded, inside the atlas, deterministically", () => {
    const frames = Array.from({ length: 60 }, (_, i) => ({ name: `f${String(i).padStart(2, "0")}`, w: 20 + ((i * 37) % 180), h: 16 + ((i * 53) % 140) }));
    const a = packFrames(frames, 1024, 2);
    expect(packFrames([...frames].reverse(), 1024, 2)).toEqual(a); // input order does not matter
    const rects = frames.map((f) => ({ ...f, ...(a.at[f.name] as { x: number; y: number }) }));
    for (const r of rects) {
      expect(r.x).toBeGreaterThanOrEqual(2);
      expect(r.y).toBeGreaterThanOrEqual(2);
      expect(r.x + r.w + 2).toBeLessThanOrEqual(a.width);
      expect(r.y + r.h + 2).toBeLessThanOrEqual(a.height);
    }
    for (let i = 0; i < rects.length; i++)
      for (let j = i + 1; j < rects.length; j++) {
        const p = rects[i] as (typeof rects)[number];
        const q = rects[j] as (typeof rects)[number];
        const apart = p.x + p.w + 2 <= q.x || q.x + q.w + 2 <= p.x || p.y + p.h + 2 <= q.y || q.y + q.h + 2 <= p.y;
        expect(apart, `${p.name} / ${q.name}`).toBe(true);
      }
    expect(a.width).toBeLessThanOrEqual(1024);
  });

  it("fails a frame or an atlas over the side limit (AC 1)", () => {
    expect(() => packFrames([{ name: "big", w: 2048, h: 10 }])).toThrow(/over the 2048 px/);
    expect(() => packFrames(Array.from({ length: 40 }, (_, i) => ({ name: `t${i}`, w: 1000, h: 200 })))).toThrow(/over 2048 × 2048/);
    expect(packFrames([])).toEqual({ width: 0, height: 0, at: {} });
  });

  it("review L2: fails an atlas image over 2 MB, or one that is not a lossless WebP (AC 1)", () => {
    const webp = readFileSync(join(import.meta.dirname, "fx", "fixture", "fixture.webp"));
    expect(() => checkAtlasImage("fixture", webp)).not.toThrow();
    // the same lossless image, padded past the budget inside its RIFF container (an extra chunk)
    const pad = Buffer.alloc(FX_ATLAS_MAX_BYTES + 8 - webp.length + 1);
    pad.write("JUNK", 0);
    pad.writeUInt32LE(pad.length - 8, 4);
    const big = Buffer.concat([webp, pad]);
    expect(big.length).toBeGreaterThan(FX_ATLAS_MAX_BYTES);
    expect(() => checkAtlasImage("fixture", big)).toThrow(/fixture\.webp is \d+ KB: over the 2 MB budget/);
    expect(() => checkAtlasImage("fixture", Buffer.from("RIFF\0\0\0\0WEBPVP8 \0\0\0\0"))).toThrow(/lossless/);
  });

  it("hashes only the page's own drawing code (no node_modules, packages/shared, stubs or entry)", () => {
    const inputs = Object.fromEntries(["fx-atlas-entry.js", "fx-stub:phaser", "node_modules/x/y.js", "packages/shared/src/a.ts", "docs/art/photoreal-5/src/kit.ts", "apps/client/src/render/city/palette.ts"].map((k) => [k, { bytes: 1, imports: [] }]));
    expect(inputsOf({ inputs, outputs: {} })).toEqual(["apps/client/src/render/city/palette.ts", "docs/art/photoreal-5/src/kit.ts"]);
  });
});
