import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BW_FRAME } from "../../apps/client/src/render/bossWarnFrames";

/** Review L8 (Story 9.21): every frame the view looks up is in the committed `boss` atlas. */
describe("Story 9.21 review L8: the boss atlas has every frame the game draws", () => {
  it("BW_FRAME ⊆ atlas/boss.json frames", () => {
    const meta = JSON.parse(readFileSync(join(__dirname, "..", "..", "apps", "client", "src", "render", "fx", "atlas", "boss.json"), "utf8")) as { frames: Record<string, unknown> };
    const names: string[] = [];
    const walk = (v: unknown): void => {
      if (typeof v === "string") names.push(v);
      else if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === "object") Object.values(v).forEach(walk);
    };
    walk(BW_FRAME);
    expect(names.length).toBe(28);
    for (const n of names) expect(Object.keys(meta.frames)).toContain(n);
  });
});
