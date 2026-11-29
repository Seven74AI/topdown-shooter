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

  it("review L1: a melee weapon (no ammo, no reload / swap bar) centres its name row in the weapon plate", () => {
    expect(src).toMatch(/const nameY = top \+ \(melee && !swapping && !reloading \? 23 : 14\) \* k;/);
    expect(src).toMatch(/this\.ammoNameText\.setPosition\(x \+ textX, nameY\);/);
    expect(src).toMatch(/this\.tagText\.setPosition\(tx \+ tagW \/ 2, nameY\);/);
  });

  it("Story 9.7b review M1: a re-layout of the action bar (resize, rotation, the button set changing) places every label and amount again", () => {
    const body = src.slice(src.indexOf("  private layoutActionBar(): void {"), src.indexOf("  private placeReasonLine(): void {"));
    expect(body).toMatch(/this\.shownActSrc\[i\] = "";/);
    expect(body).toMatch(/this\.shownActLabel\[i\] = "";/);
  });
});
