import { describe, expect, it } from "vitest";
import { DOWNTOWN_MAP, applyDecayStage, createWorld, loadBalance } from "@topdown/shared";
import { mirrorDecay } from "./mirrorDecay";

const balance = loadBalance();
const ALL = 0xffff;
function phone() {
  const w = createWorld({ balance, seed: 1, map: DOWNTOWN_MAP });
  expect(mirrorDecay(w, 5, ALL, 0)).toBe(true);
  return w;
}
const lit = (w: ReturnType<typeof phone>) => w.decay.fires.map((f) => f.index);

describe("Story 15.5: a car fire that goes out in a wave, on the phone", () => {
  it("only that fire and its light go; the map, its version and its lists stay the same objects", () => {
    const w = phone();
    const before = lit(w);
    expect(before.length).toBeGreaterThan(1);
    const o = w.obstacles;
    const kept = { version: o.version, cover: o.cover, walls: o.walls };
    const lights = w.lights.list.length;
    const [first] = before as [number];
    expect(mirrorDecay(w, 5, ALL, 1 << first)).toBe(true);
    expect(lit(w)).toEqual(before.slice(1));
    expect(w.decay.firesOut).toBe(1 << first);
    expect(o.version).toBe(kept.version);
    expect(o.cover === kept.cover && o.walls === kept.walls).toBe(true);
    expect(w.lights.list.length).toBeLessThan(lights);
    expect(mirrorDecay(w, 5, ALL, 1 << first)).toBe(false); // nothing new: nothing done
  });
  it("one already out stays out when the next goes; a new run on the same map has them all again", () => {
    const w = phone();
    const all = lit(w);
    mirrorDecay(w, 5, ALL, 1 << all[0]!);
    mirrorDecay(w, 5, ALL, (1 << all[0]!) | (1 << all[1]!));
    expect(lit(w)).toEqual(all.slice(2));
    expect(mirrorDecay(w, 5, ALL, 0)).toBe(true);
    expect(lit(w)).toEqual(all);
  });
  it("a new decay stage in the same patch still brings its map", () => {
    const w = createWorld({ balance, seed: 1, map: DOWNTOWN_MAP });
    mirrorDecay(w, 2, ALL, 0);
    const version = w.obstacles.version;
    expect(mirrorDecay(w, 5, ALL, 1)).toBe(true);
    expect(w.obstacles.version).not.toBe(version);
    expect([w.decay.stage, w.obstacles.stage, w.decay.firesOut]).toEqual([5, 5, 1]);
  });
  it("other variants, or another stage, in the patch: the server's map, whatever the fires", () => {
    const [w, server] = [createWorld({ balance, seed: 1, map: DOWNTOWN_MAP }), createWorld({ balance, seed: 1, map: DOWNTOWN_MAP })];
    mirrorDecay(w, 3, 0, 1);
    for (const [stage, variants, out] of [[3, ALL, 1], [4, ALL, 1]] as const) {
      const version = w.obstacles.version;
      applyDecayStage(server, stage, variants, out);
      expect(mirrorDecay(w, stage, variants, out)).toBe(true);
      expect(w.obstacles.version, `${stage}`).toBeGreaterThan(version);
      expect([w.obstacles.stage, w.obstacles.variants, w.obstacles.solids]).toEqual([server.obstacles.stage, server.obstacles.variants, server.obstacles.solids]);
    }
  });
});
