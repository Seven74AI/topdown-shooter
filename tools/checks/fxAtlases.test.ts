import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { FIXTURE_DIR, FX_ATLAS_MAX_BYTES, FX_ATLAS_MAX_SIDE, OUT_DIR, ROOT, type FxAtlasJson, frameNameOk, imageSha, isLosslessWebp, pageSources, sourcesHash } from "../art/fx";

/**
 * Story 9.6 (AC 2): every committed FX atlas (`apps/client/src/render/fx/atlas/*.json`, one per family, 9.16–9.22) is
 * the output of `npm run art:fx` for today's drawing code: its image hash, its source list (rebuilt with esbuild, every
 * file the page is built from: 9.14 review M1) and its sources' hash match, it is a lossless WebP within 2048 × 2048
 * and 2 MB, and every frame lies inside the atlas. The check is proven on the test fixture family
 * (`tools/art/fx/fixture/`, not shipped): it passes as committed and fails on each kind of drift.
 */
interface Atlas {
  json: string;
  meta: FxAtlasJson;
  webp: Buffer;
}

function atlasesIn(dir: string): Atlas[] {
  if (!existsSync(join(ROOT, dir))) return [];
  return readdirSync(join(ROOT, dir))
    .filter((n) => n.endsWith(".json"))
    .sort()
    .map((n) => {
      const meta = JSON.parse(readFileSync(join(ROOT, dir, n), "utf8")) as FxAtlasJson;
      return { json: `${dir}/${n}`, meta, webp: readFileSync(join(ROOT, dir, meta.image)) };
    });
}

/** Width and height of a WebP (extended VP8X header, or a simple lossless VP8L one). */
export function webpSize(b: Buffer): [number, number] | null {
  const chunk = b.subarray(12, 16).toString();
  if (chunk === "VP8X") return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
  if (chunk === "VP8L" && b[20] === 0x2f) {
    const bits = b.readUInt32LE(21);
    return [(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1];
  }
  return null;
}

/** Everything wrong with one atlas against its image and the sources' current state (empty = in date). */
export function atlasProblems(a: Atlas, sources: readonly string[], root = ROOT): string[] {
  const p: string[] = [];
  const m = a.meta;
  const family = a.json.split("/").pop()?.replace(/\.json$/, "") ?? "";
  if (m.family !== family || m.image !== `${family}.webp`) p.push(`family/image names: ${m.family} / ${m.image}`);
  if (imageSha(a.webp) !== m.imageSha) p.push("imageSha: the image is not the one the tool wrote");
  if (!isLosslessWebp(a.webp)) p.push("not a lossless WebP");
  const size = webpSize(a.webp);
  if (!size || size[0] !== m.width || size[1] !== m.height) p.push(`image size ${size?.join(" × ")} ≠ ${m.width} × ${m.height}`);
  if (m.width > FX_ATLAS_MAX_SIDE || m.height > FX_ATLAS_MAX_SIDE) p.push(`over ${FX_ATLAS_MAX_SIDE} px`);
  if (a.webp.length > FX_ATLAS_MAX_BYTES) p.push("over 2 MB");
  if (JSON.stringify(sources) !== JSON.stringify(m.sources)) p.push("sources: the page is built from other files now (run `npm run art:fx`)");
  else if (sourcesHash(sources, root) !== m.sourcesHash) p.push("sourcesHash: the drawing code changed (run `npm run art:fx`)");
  if (!/^\d+\./.test(m.chromium)) p.push("no Chromium version");
  const names = Object.keys(m.frames);
  if (names.length === 0) p.push("no frames");
  for (const n of names) {
    const f = m.frames[n] as FxAtlasJson["frames"][string];
    if (!frameNameOk(family, n)) p.push(`frame name ${n}`);
    if (!(f.x >= 0 && f.y >= 0 && f.w >= 1 && f.h >= 1 && f.x + f.w <= m.width && f.y + f.h <= m.height)) p.push(`frame ${n} is over the atlas bounds`);
    if (!(f.ox >= 0 && f.oy >= 0 && f.ox + f.w <= f.sw && f.oy + f.h <= f.sh)) p.push(`frame ${n}'s crop is outside its page canvas`);
  }
  return p;
}

const shipped = atlasesIn(OUT_DIR);
const fixture = atlasesIn(FIXTURE_DIR);
const temps: string[] = [];
afterAll(() => {
  for (const t of temps) rmSync(t, { recursive: true, force: true });
});

describe("Story 9.6: the committed FX atlases are in date (AC 2)", () => {
  it.each(shipped.map((a) => [a.json, a] as const))("%s matches its image and its drawing code", async (_name, a) => {
    expect(existsSync(join(ROOT, a.meta.page)), `${a.meta.page} (the atlas page)`).toBe(true);
    expect(a.meta.page.startsWith("docs/art/photoreal-5/src/atlas/")).toBe(true);
    expect(atlasProblems(a, await pageSources(a.meta.page))).toEqual([]);
  });

  it("finds every shipped atlas by glob, each with its image (none ships in 9.6 itself)", () => {
    const dir = join(ROOT, OUT_DIR);
    const files = existsSync(dir) ? readdirSync(dir) : [];
    const json = files.filter((f) => f.endsWith(".json")).map((f) => f.replace(/\.json$/, ""));
    const webp = files.filter((f) => f.endsWith(".webp")).map((f) => f.replace(/\.webp$/, ""));
    expect(webp.sort()).toEqual(json.sort());
    expect(shipped.map((a) => a.meta.family)).toEqual(json.sort());
  });
});

describe("Story 9.6: the drift check, proven on the fixture family", () => {
  const a = fixture[0] as Atlas;

  it("the fixture is committed, in date, and built from the proposal page's kit", async () => {
    expect(fixture.map((f) => f.meta.family)).toEqual(["fixture"]);
    const sources = await pageSources(a.meta.page);
    expect(sources).toEqual(["docs/art/photoreal-5/src/kit.ts", "tools/art/fx/fixture/fixture.atlas.ts"]);
    expect(atlasProblems(a, sources)).toEqual([]);
    expect(Object.keys(a.meta.frames).length).toBeGreaterThanOrEqual(4);
    // the crop ran (9.15 B8): the dot sits at (25, 5) of a 40 × 30 canvas
    expect(a.meta.frames["fx_fixture_dot_a"]).toMatchObject({ w: 6, h: 4, ox: 25, oy: 5, sw: 40, sh: 30 });
  });

  it("fails when a source file changes and the atlas was not rebuilt", async () => {
    const root = mkdtempSync(join(tmpdir(), "fxatlas-"));
    temps.push(root);
    const sources = await pageSources(a.meta.page);
    for (const f of sources) {
      const to = join(root, f);
      cpSync(join(ROOT, f), to, { recursive: true });
      expect(existsSync(dirname(to))).toBe(true);
    }
    expect(atlasProblems(a, sources, root)).toEqual([]); // a faithful copy is in date
    writeFileSync(join(root, "docs/art/photoreal-5/src/kit.ts"), `${readFileSync(join(root, "docs/art/photoreal-5/src/kit.ts"), "utf8")}\n// changed\n`);
    expect(atlasProblems(a, sources, root)).toEqual(["sourcesHash: the drawing code changed (run `npm run art:fx`)"]);
  });

  it("fails when the page is built from other files", () => {
    expect(atlasProblems(a, [...a.meta.sources, "docs/art/photoreal-5/src/fx5.ts"])).toEqual(["sources: the page is built from other files now (run `npm run art:fx`)"]);
  });

  it("fails when the image is not the one the tool wrote", () => {
    const webp = Buffer.from(a.webp);
    webp[webp.length - 1] = (webp[webp.length - 1] as number) ^ 0xff;
    expect(atlasProblems({ ...a, webp }, a.meta.sources)).toContain("imageSha: the image is not the one the tool wrote");
  });

  it("review L2: fails an atlas over 2048 px or over 2 MB", () => {
    // over the side: the JSON says so (the image must say the same, so both are reported)
    const wide = atlasProblems({ ...a, meta: { ...a.meta, width: FX_ATLAS_MAX_SIDE + 1 } }, a.meta.sources);
    expect(wide).toContain(`over ${FX_ATLAS_MAX_SIDE} px`);
    // over the bytes: the committed image padded past 2 MB
    const big = Buffer.concat([a.webp, Buffer.alloc(FX_ATLAS_MAX_BYTES)]);
    expect(atlasProblems({ ...a, webp: big }, a.meta.sources)).toContain("over 2 MB");
  });

  it("fails when a frame is over the atlas bounds, or misnamed", () => {
    const frames = { ...a.meta.frames, fx_fixture_dot_a: { ...(a.meta.frames["fx_fixture_dot_a"] as FxAtlasJson["frames"][string]), x: a.meta.width - 2 }, FxBad: { x: 0, y: 0, w: 1, h: 1, ox: 0, oy: 0, sw: 1, sh: 1 } };
    const p = atlasProblems({ ...a, meta: { ...a.meta, frames } }, a.meta.sources);
    expect(p).toContain("frame fx_fixture_dot_a is over the atlas bounds");
    expect(p).toContain("frame name FxBad");
  });
});
