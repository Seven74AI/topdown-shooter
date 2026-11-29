import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Story 9.7e: the `shop` picture atlas (S1 Field plates, `npm run art:fx -- shop`) is within the budget, measured on the
 * committed files: ≤ 2048² and ≤ 2 MB (AC 4). The frame list ↔ atlas check is `render/city/shopArtFrames.test.ts`.
 */
const ATLAS = join(__dirname, "..", "..", "apps", "client", "src", "render", "fx", "atlas");
const meta = JSON.parse(readFileSync(join(ATLAS, "shop.json"), "utf8")) as { width: number; height: number; frames: Record<string, unknown>; page: string };

describe("Story 9.7e: the shop atlas budget", () => {
  it("≤ 2048 × 2048 and ≤ 2 MB, rendered from the S1 atlas page", () => {
    expect(meta.width).toBeLessThanOrEqual(2048);
    expect(meta.height).toBeLessThanOrEqual(2048);
    expect(statSync(join(ATLAS, "shop.webp")).size).toBeLessThanOrEqual(2 * 1024 * 1024);
    expect(meta.page).toBe("docs/art/photoreal-5/src/atlas/shop.atlas.ts");
    expect(Object.keys(meta.frames).length).toBeGreaterThanOrEqual(29);
  });
});
