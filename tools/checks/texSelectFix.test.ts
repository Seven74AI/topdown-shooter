import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { installRoundedTexSelect, roundedAddition, roundedTexSelect } from "../../apps/client/src/render/gfx/texSelectFix";

// Phaser's own sources from the pinned package (its "exports" hides them; importing "phaser" itself needs a DOM)
const PHASER_WEBGL = resolve(import.meta.dirname, "../../node_modules/phaser/src/renderer/webgl");
const phaserSrc = createRequire(import.meta.url);
/** Phaser's own maker of the chain the batched sprite shader uses. */
const MakeGetTexture = phaserSrc(`${PHASER_WEBGL}/shaders/additionMakers/MakeGetTexture.js`) as (n: number) => { name: string; additions: { fragmentHeader: string; fragmentProcess: string }; tags: string[] };

describe("Story 9.23 item 1: sprites pick their texture unit by rounding", () => {
  it("the pinned Phaser still writes the exact test this fix rounds (fails when an upgrade changes the chain)", () => {
    const head = MakeGetTexture(16).additions.fragmentHeader;
    expect(head).toContain("if (outTexDatum == 0.0)");
    expect(head).toContain("else if (outTexDatum == float(INDEX))");
  });

  it("rounds the whole chain: no exact test is left and every unit case is kept", () => {
    const head = roundedTexSelect(MakeGetTexture(16).additions.fragmentHeader);
    expect(head).not.toMatch(/outTexDatum ==/);
    expect(head).toContain("if (outTexDatum < 0.5) return texture2D(uMainSampler[0], texCoord);");
    expect(head).toContain("#define ELSE_TEX_CASE(INDEX) else if (outTexDatum < float(INDEX) + 0.5) return texture2D(uMainSampler[INDEX], texCoord);");
    for (let i = 1; i < 16; i++) expect(head).toContain(`ELSE_TEX_CASE(${i})`);
  });

  it("picks the nearest unit for ids a hair off (the chain read as JS)", () => {
    // the chain's order: the first case whose bound the id is under
    const pick = (id: number, n: number): number => {
      for (let i = 0; i < n; i++) if (id < i + 0.5) return i;
      return -1;
    };
    for (let i = 0; i < 16; i++) {
      expect(pick(i, 16)).toBe(i);
      expect(pick(i - 5e-7, 16)).toBe(i);
      expect(pick(i + 5e-7, 16)).toBe(i);
    }
  });

  it("keeps a single-texture shader's own path, and leaves other additions alone (same object)", () => {
    const one = MakeGetTexture(1);
    const r = roundedAddition(one);
    expect(r).not.toBe(one); // a copy: the original addition is never mutated
    expect(one.additions.fragmentHeader).toContain("outTexDatum == 0.0");
    expect(r.additions.fragmentHeader).toContain("#if TEXTURE_COUNT == 1\n    return texture2D(uMainSampler[0], texCoord);");
    expect(r.additions.fragmentProcess).toBe(one.additions.fragmentProcess);
    const other = { name: "Tint", additions: { fragmentHeader: "uniform float uTint;" } };
    expect(roundedAddition(other)).toBe(other);
  });

  it("wraps addAddition and replaceAddition once, so every program manager gets the rounded chain", () => {
    const seen: string[] = [];
    const proto = {
      addAddition(a: { additions?: { fragmentHeader?: string } }) {
        seen.push(a.additions?.fragmentHeader ?? "");
      },
      replaceAddition(_n: string, a: { additions?: { fragmentHeader?: string } }) {
        seen.push(a.additions?.fragmentHeader ?? "");
      },
    };
    expect(installRoundedTexSelect(proto)).toBe(true);
    expect(installRoundedTexSelect(proto)).toBe(true); // a second install does not wrap twice
    proto.addAddition(MakeGetTexture(8));
    proto.replaceAddition("GetTexture8", MakeGetTexture(4));
    expect(seen).toHaveLength(2);
    for (const h of seen) expect(h).not.toMatch(/outTexDatum ==/);
    expect(installRoundedTexSelect(undefined)).toBe(false);
  });

  it("review L3: rounds the texture-resolution lookup too (TileSprite frames, smoothPixelArt, lighting)", () => {
    const MakeGetTexRes = phaserSrc(`${PHASER_WEBGL}/shaders/additionMakers/MakeGetTexRes.js`) as () => { name: string; additions: { fragmentHeader: string } };
    const res = MakeGetTexRes();
    expect(res.additions.fragmentHeader).toContain("if (texId == float(i))"); // the pinned Phaser's exact test
    const r = roundedAddition(res);
    expect(r).not.toBe(res);
    expect(r.additions.fragmentHeader).not.toMatch(/texId ==/);
    expect(r.additions.fragmentHeader).toContain("if (abs(texId - float(i)) < 0.5)");
    expect(res.additions.fragmentHeader).toContain("if (texId == float(i))"); // the original is not mutated
  });

  it("the pinned Phaser's ProgramManager (Phaser.Renderer.WebGL.ProgramManager) has the two methods main.ts wraps", () => {
    const proto = (phaserSrc(`${PHASER_WEBGL}/ProgramManager.js`) as { prototype: { addAddition?: unknown; replaceAddition?: unknown } }).prototype;
    expect(typeof proto?.addAddition).toBe("function");
    expect(typeof proto?.replaceAddition).toBe("function");
  });
});
