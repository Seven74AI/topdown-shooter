import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** Story 9.7a (review L2): the HP plate's live width is module state in hudTopLayout; each run resets it. */
const ROOT = join(__dirname, "..", "..");
const src = readFileSync(join(ROOT, "apps", "client", "src", "scenes", "HudScene.ts"), "utf8");

describe("Story 9.7a: the H1 HUD wiring", () => {
  it("HudScene.create resets the HP plate's live width before the first measure / draw (it outlives a scene restart)", () => {
    const create = src.slice(src.indexOf("  create(): void {"), src.indexOf("this.waitForFont();"));
    expect(create).toMatch(/reportHpPlateWidth\(0\);[^\n]*\n\s*this\.measureHudText\(\);/);
  });
});
