import { describe, expect, it, vi } from "vitest";
import { DOWNTOWN_MAP } from "@topdown/shared";
import { ABOVE_DARK, DARKNESS_DEPTH } from "./darkness/aboveDark";

vi.mock("phaser", () => ({ BlendModes: { ADD: 1, MULTIPLY: 2 } }));

/** A stand-in for a Phaser image / graphics: records its depth and visibility, every other setter chains. */
interface Obj {
  depth: number;
  visible: boolean;
  [k: string]: unknown;
}
function fakeScene(): { scene: Phaser.Scene; made: Obj[] } {
  const made: Obj[] = [];
  const mk = (): Obj => {
    const base: Obj = { depth: 0, visible: true };
    const p: Obj = new Proxy(base, {
      get(t, k: string) {
        if (k in t) return t[k];
        if (k === "setDepth") return (d: number) => ((t.depth = d), p);
        if (k === "setVisible") return (v: boolean) => ((t.visible = v), p);
        return () => p;
      },
    }) as Obj;
    made.push(p);
    return p;
  };
  const scene = { add: { image: mk, graphics: mk }, textures: { exists: () => true } } as unknown as Phaser.Scene;
  return { scene, made };
}

/** Story 9.2 (Q9, review L1, L2, L7): the pad ring and the ground shadows lie under the people, in the dark too. */
describe("helicopter and crew layers (Q9)", () => {
  it("pad ring and heli shadow under every body at street level; in a blackout above the darkness but under eyes, boss and survivors", async () => {
    const { HeliView, PAD_DEPTH, SHADOW_DEPTH } = await import("./HeliView");
    const { scene, made } = fakeScene();
    const v = new HeliView(scene, DOWNTOWN_MAP, 3);
    const [pad, shadow, beam, cone, body] = made as [Obj, Obj, Obj, Obj, Obj];
    expect(pad.depth).toBe(PAD_DEPTH);
    expect(shadow.depth).toBe(SHADOW_DEPTH);
    expect(SHADOW_DEPTH).toBeGreaterThan(PAD_DEPTH); // the shadow falls on the paint
    expect(SHADOW_DEPTH).toBeLessThan(4.5); // under the zombies (4.5+) and survivors (10)
    for (const o of [beam, cone, body]) expect(o.depth).toBe(ABOVE_DARK.marker); // the light and the body over the people
    v.setAboveDark(true);
    expect(pad.depth).toBe(ABOVE_DARK.pad);
    expect(shadow.depth).toBeGreaterThan(ABOVE_DARK.pad);
    for (const o of [pad, shadow]) {
      expect(o.depth).toBeGreaterThan(DARKNESS_DEPTH);
      expect(o.depth).toBeLessThan(Math.min(ABOVE_DARK.sparkle, ABOVE_DARK.hazard, ABOVE_DARK.eyes, ABOVE_DARK.boss, ABOVE_DARK.telegraph, ABOVE_DARK.teammate));
    }
    v.setAboveDark(false);
    expect([pad.depth, shadow.depth]).toEqual([PAD_DEPTH, SHADOW_DEPTH]);
  });

  it("review L1: the crew chief's contact shadow lies under the survivors (street level, and in the dark), its body in the pick-up slot", async () => {
    const { CrewView } = await import("./CrewView");
    const { SHADOW_DEPTH } = await import("./HeliView");
    const { scene, made } = fakeScene();
    const c = new CrewView(scene, 24, 16);
    const [shadow, arm, body] = made as [Obj, Obj, Obj];
    expect(shadow.depth).toBe(SHADOW_DEPTH);
    expect([arm.depth, body.depth]).toEqual([ABOVE_DARK.pickup, ABOVE_DARK.pickup]);
    c.setAboveDark(true);
    expect(shadow.depth).toBeGreaterThan(DARKNESS_DEPTH);
    expect(shadow.depth).toBeLessThan(ABOVE_DARK.teammate);
  });
});
