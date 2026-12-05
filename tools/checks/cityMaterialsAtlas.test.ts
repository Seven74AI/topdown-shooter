import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { cityMaterialsSources } from "../art/cityMaterials";
import { sourcesHash } from "../art/streetProps";

/**
 * Story 9.2 (PL-A): the committed materials atlas (`apps/client/src/render/city/cityMaterials.{webp,json}`) is the output
 * of `npm run art:city` for today's drawing code, and stays inside the budgets (≤ 2048², ≤ 2 MB).
 */
const DIR = join(__dirname, "..", "..", "apps", "client", "src", "render", "city");
const webp = readFileSync(join(DIR, "cityMaterials.webp"));
const meta = JSON.parse(readFileSync(join(DIR, "cityMaterials.json"), "utf8")) as { imageSha: string; sourcesHash: string; sources: string[]; chromium: string; width: number; height: number; frames: Record<string, { x: number; y: number; w: number; h: number; m: number }> };

describe("Story 9.2: the committed city materials atlas", () => {
  it("is the image the tool wrote (hash, lossless WebP, size), within ≤ 2048² and the 2 MB download budget", () => {
    expect(createHash("sha256").update(webp).digest("hex").slice(0, 16)).toBe(meta.imageSha);
    expect(webp.subarray(0, 4).toString()).toBe("RIFF");
    expect(webp.subarray(8, 12).toString()).toBe("WEBP");
    const chunks: string[] = [];
    for (let i = 12; i + 8 <= webp.length; ) {
      const n = webp.readUInt32LE(i + 4);
      chunks.push(webp.subarray(i, i + 4).toString());
      i += 8 + n + (n & 1);
    }
    expect(chunks).toContain("VP8L");
    expect(chunks[0]).toBe("VP8X");
    expect([webp.readUIntLE(24, 3) + 1, webp.readUIntLE(27, 3) + 1]).toEqual([meta.width, meta.height]);
    expect(meta.width).toBeLessThanOrEqual(2048);
    expect(meta.height).toBeLessThanOrEqual(2048);
    expect(webp.length).toBeLessThan(2 * 1024 * 1024);
    for (const f of Object.values(meta.frames)) {
      expect(f.x + f.w).toBeLessThanOrEqual(meta.width);
      expect(f.y + f.h).toBeLessThanOrEqual(meta.height);
      expect(f.w).toBe(Math.round(f.m * 64));
    }
  });

  it("was rebuilt after the last change to its drawing code (run `npm run art:city`)", async () => {
    const sources = await cityMaterialsSources();
    expect(sources).toEqual(meta.sources);
    expect(sources).toContain("apps/client/src/render/city/cityMaterials.ts");
    expect(sources.some((f) => f.startsWith("packages/shared/") || f.includes("node_modules"))).toBe(false);
    expect(sourcesHash(sources)).toBe(meta.sourcesHash);
    expect(meta.chromium).toMatch(/^\d+\./);
  });
});
