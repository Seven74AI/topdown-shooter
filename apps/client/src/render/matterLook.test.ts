import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * Story 9.19 (AC 1–9): the `matter` family's looks — AC-N (acid), BX-G (Bloater burst) and GA-M (its gas) — pure
 * clocks first, then both views with the atlas (the new look) and without it (today's, the per-run fallback), on a fake
 * scene. Gameplay reads (`inCloud`, the live puddles Story 9.22 reads) are tested on the sim's clock.
 */
const quality = { low: false };
vi.mock("phaser", () => ({ BlendModes: { ADD: 1, NORMAL: 0 }, TintModes: { MULTIPLY: 0 } }));
vi.mock("./city/spriteAtlas", async (orig) => ({ ...(await orig<typeof import("./city/spriteAtlas")>()), ensureAtlases: () => ({}) }));
vi.mock("./fx/fxQuality", async (orig) => {
  const real = await orig<typeof import("./fx/fxQuality")>();
  return { ...real, fxLow: () => quality.low, halfCap: (c: number) => (quality.low ? c >> 1 : c), glowK: () => 1 };
});

import { createWorld, loadBalance } from "@topdown/shared";
import { fakeScene, type FakeObject } from "./darkness/fakeScene.testkit";
import { ABOVE_DARK } from "./darkness/aboveDark";
import { AcidFx } from "./acidFx";
import { AcidView } from "./AcidView";
import { BloaterFx, BURST_DROP, BURST_SCRAP, BURST_SPLAT } from "./bloaterFx";
import { BloaterView } from "./BloaterView";
import { ACID_FROTH_SPOTS, ACID_LOOK_TAIL_S, acidHash, frothAt, frothPhase, markAlpha, skidAt, skidHeading, vapourAlpha, zoneAt, type FrothLook } from "./acidLook";
import { BURST_FRONT_S, GA_FOG, GAS_LOOK_TAIL_S, flashAlpha, fogAlpha, frontAlpha, puffAt, wispU } from "./gasLook";

const balance = loadBalance();
const spit = balance.zombies.types.spitter?.spit as NonNullable<NonNullable<typeof balance.zombies.types.spitter>["spit"]>;
const blEx = balance.zombies.types.bloater?.explodes as NonNullable<NonNullable<typeof balance.zombies.types.bloater>["explodes"]>;
const R = spit.puddleRadiusM;
const RUN_S = R / spit.speedMps;
const END = spit.puddleS;
const GAS_R = blEx.gasRadiusM;
const GAS_S = blEx.gasS;

afterEach(() => {
  quality.low = false;
});

describe("Story 9.19: no sim number changed (AC preamble)", () => {
  it("spit 15 at 9 m/s up to 6 m; puddle r 1 m, 3 s, 2 HP per 0.4 s; blast 2.5 m, 30; gas 2.5 m, 4 s, slow 30 % + 0.25 s", () => {
    expect([spit.damage, spit.speedMps, spit.rangeM, spit.puddleRadiusM, spit.puddleS, spit.puddlePulseS]).toEqual([15, 9, 6, 1, 3, 0.4]);
    expect(Math.round(spit.puddleDamagePerS * spit.puddlePulseS)).toBe(2);
    expect([blEx.blastRadiusM, blEx.gasRadiusM, blEx.gasS]).toEqual([2.5, 2.5, 4]);
    expect(balance.controls.fx.maxAcidFroth).toBe(8);
  });
});

describe("Story 9.19 AC-N clock (acidLook)", () => {
  const z = { a: 0, s: 1 };
  it("the acid runs out to exactly R in R / speed (0.11 s), then the cracks glow steadily until 3.00 s and are out by 3.08 s", () => {
    expect(RUN_S).toBeCloseTo(0.111, 3);
    zoneAt(0.001, END, RUN_S, z);
    expect(z.s).toBeLessThan(0.4);
    zoneAt(RUN_S / 2, END, RUN_S, z);
    expect(z.s).toBeGreaterThan(0.6);
    expect(z.s).toBeLessThan(1);
    // stateful sweep, 0.005 s steps: full size and full light from the run's end to 3.00 s, never past R
    for (let t = 0; t < END + 0.2; t += 0.005) {
      zoneAt(t, END, RUN_S, z);
      expect(z.s).toBeLessThanOrEqual(1);
      if (t >= RUN_S && t < END) {
        expect(z.s).toBe(1);
        expect(z.a).toBe(1);
      }
      if (t >= END + 0.08) expect(z.a).toBe(0);
    }
  });
  it("the charred mark chars while live, then fades to 0 over 0.6 s (no pop: today's last frame was still 0.35)", () => {
    expect(markAlpha(2.9, END)).toBeGreaterThan(0.9);
    expect(markAlpha(END + 0.3, END)).toBeCloseTo(0.5, 6);
    expect(markAlpha(END + ACID_LOOK_TAIL_S, END)).toBe(0);
    let prev = 1;
    for (let t = END; t <= END + ACID_LOOK_TAIL_S; t += 0.01) {
      const a = markAlpha(t, END);
      expect(a).toBeLessThanOrEqual(prev + 1e-12);
      prev = a;
    }
    expect(prev).toBeLessThan(0.02);
  });
  it("the skid flares 0.15 s, drains, and is gone 0.25 s after the end; the vapour dies over 0.4 s", () => {
    const sk = { fresh: 0, soaked: 0, spread: 0, glow: 0, glowK: 0 };
    skidAt(0.01, END, sk);
    expect(sk.glowK).toBeGreaterThan(1.4);
    skidAt(1.5, END, sk);
    expect(sk.glowK).toBe(1);
    expect(sk.fresh + sk.soaked).toBeGreaterThan(0.5);
    skidAt(END + 0.25, END, sk);
    expect(sk.fresh + sk.soaked + sk.glow).toBe(0);
    expect(vapourAlpha(2, END)).toBe(1);
    expect(vapourAlpha(END + 0.2, END)).toBeCloseTo(0.5, 6);
    expect(vapourAlpha(END + 0.4, END)).toBeCloseTo(0, 9);
  });
  it("B1: the skid's heading is the nearest of 8 baked ones", () => {
    expect(skidHeading(0)).toBe(0);
    expect(skidHeading(Math.PI / 4)).toBe(1);
    expect(skidHeading(Math.PI / 8 - 0.01)).toBe(0);
    expect(skidHeading(Math.PI / 8 + 0.01)).toBe(1);
    expect(skidHeading(Math.PI)).toBe(4);
    expect(skidHeading(-Math.PI)).toBe(4);
    expect(skidHeading(-Math.PI / 2)).toBe(6);
    expect(skidHeading(-0.01)).toBe(0);
  });
  it("Q2 / B2: each froth bead on its own 0.4 s cycle (distinct phases; never a puddle-wide pulse)", () => {
    for (const id of [0, 1, 7, 123]) {
      const ph = [0, 1, 2, 3, 4, 5].map((k) => frothPhase(id, k));
      expect(new Set(ph.map((p) => p.toFixed(3))).size).toBe(6);
      // at any moment, the beads are not all in the same frame
      const fr: FrothLook = { frame: 0, a: 0, s: 1 };
      for (let t = 0.3; t < END; t += 0.05) {
        const frames = new Set([0, 1, 2, 3, 4, 5].map((k) => frothAt(id, k, t, END, fr).frame));
        expect(frames.size).toBeGreaterThan(1);
      }
    }
    // the cycle: bead k shows the same frame 0.4 s later
    const fr: FrothLook = { frame: 0, a: 0, s: 1 };
    const a = frothAt(3, 2, 1.23, END, fr).frame;
    expect(frothAt(3, 2, 1.23 + spit.puddlePulseS, END, fr).frame).toBe(a);
    expect(frothAt(3, 2, END + 0.05, END, fr).frame).toBe(2); // collapsed
    expect(frothAt(3, 2, END + 0.12, END, fr).a).toBe(0);
    expect(acidHash(1, 2)).not.toBe(acidHash(2, 1));
  });
  it("the froth beads sit inside 0.82 R", () => {
    for (const v of ACID_FROTH_SPOTS) for (const [x, y] of v) expect(Math.hypot(x, y)).toBeLessThanOrEqual(0.82);
  });
});

describe("Story 9.19 acidFx: the skid's heading and the look's tail (the gameplay copy unchanged)", () => {
  it("keeps the spit's direction for the splash, outlives the hazard by the scar's 0.6 s, never in puddleId", () => {
    const fx = new AcidFx(4, 4, 9, 3);
    fx.lookTailS = ACID_LOOK_TAIL_S;
    fx.handle({ type: "spitter.spat", spitId: 5, zombieId: 1, x: 0, y: 0, toX: 0, toY: 4 } as never, 0);
    fx.handle({ type: "acid.splashed", puddleId: 5, x: 0, y: 4, hitPlayerId: null }, 0.44);
    const l = Array.from(fx.lookId).indexOf(5);
    expect(l).toBeGreaterThanOrEqual(0);
    expect(fx.lookDir[l]).toBeCloseTo(Math.PI / 2, 9);
    fx.update(0.44 + 3 - 0.001);
    expect(Array.from(fx.puddleId)).toContain(5);
    fx.update(0.44 + 3);
    expect(Array.from(fx.puddleId)).not.toContain(5); // Story 9.22's AcidPuddles: the hazard is over
    expect(fx.lookId[l]).toBe(5); // the scar still fades
    fx.update(0.44 + 3 + ACID_LOOK_TAIL_S);
    expect(fx.lookId[l]).toBe(-1);
  });
  it("a puddle the pool replaced starts its end at once; a lost spat skids along +x; build.started clears every look", () => {
    const fx = new AcidFx(2, 2, 9, 3);
    fx.lookTailS = ACID_LOOK_TAIL_S;
    fx.handle({ type: "acid.splashed", puddleId: 1, x: 0, y: 0, hitPlayerId: null }, 0);
    fx.handle({ type: "acid.splashed", puddleId: 2, x: 5, y: 0, hitPlayerId: null }, 0.1);
    fx.handle({ type: "acid.splashed", puddleId: 3, x: 9, y: 0, hitPlayerId: null }, 0.2);
    const l1 = Array.from(fx.lookId).indexOf(1);
    expect(fx.lookEndS[l1]).toBeCloseTo(0.2, 9);
    expect(Number.isNaN(fx.lookDir[l1] as number)).toBe(true);
    fx.handle({ type: "build.started" } as never, 0.3);
    expect(Array.from(fx.lookId).every((v) => v === -1)).toBe(true);
  });
  it("today's look (no tail): the look slots end with the puddles", () => {
    const fx = new AcidFx(2, 2, 9, 3);
    fx.handle({ type: "acid.splashed", puddleId: 1, x: 0, y: 0, hitPlayerId: null }, 0);
    fx.update(3);
    expect(Array.from(fx.lookId).every((v) => v === -1)).toBe(true);
  });
});

describe("Story 9.19 GA-M / BX-G clocks (gasLook)", () => {
  it("B3: inCloud (the HUD glow) is exactly the sim's [0, 4 s), whatever the look's fade or tail", () => {
    for (const tail of [0, GAS_LOOK_TAIL_S]) {
      const fx = new BloaterFx(2, 64, GAS_R, GAS_S);
      fx.look = { ...fx.look, tailS: tail };
      fx.burst(10, 10, 1);
      for (let t = 0.98; t < 1 + GAS_S + 0.3; t += 0.005) {
        fx.update(t);
        const live = t - 1 >= 0 && t - 1 < GAS_S;
        expect(fx.inCloud(10 + GAS_R + 0.2, 10, 0.3, t), `t=${t}`).toBe(live);
      }
    }
  });
  it("the cloud slot (and its look) lives to 4.2 s with the tail; the front breaks at exactly 4.0 s", () => {
    const fx = new BloaterFx(2, 64, GAS_R, GAS_S);
    fx.look = { ...fx.look, tailS: GAS_LOOK_TAIL_S };
    fx.burst(0, 0, 0);
    fx.update(GAS_S + 0.1);
    expect(fx.cloudOn[0]).toBe(1);
    fx.update(GAS_S + GAS_LOOK_TAIL_S);
    expect(fx.cloudOn[0]).toBe(0);
    expect(frontAlpha(GAS_S - 0.001, GAS_S)).toBe(1);
    expect(frontAlpha(GAS_S + 0.1, GAS_S)).toBeCloseTo(0.5, 6);
    expect(frontAlpha(GAS_S + GAS_LOOK_TAIL_S, GAS_S)).toBe(0);
    expect(wispU(GAS_S - 0.001, GAS_S)).toBe(-1);
    expect(wispU(GAS_S, GAS_S)).toBe(0);
    expect(frontAlpha(0.05, GAS_S)).toBeCloseTo(0.5, 6);
  });
  it("GA-A's fog: inside 0.96 R, in over 0.4 s, thin over 3.6–4.0 s, gone at 4 s", () => {
    expect(GA_FOG.aK).toBeLessThanOrEqual(0.96);
    expect(GA_FOG.bK).toBeLessThanOrEqual(0.96);
    expect(fogAlpha(0.4, GAS_S)).toBe(1);
    expect(fogAlpha(3.5, GAS_S)).toBe(1);
    expect(fogAlpha(3.8, GAS_S)).toBeCloseTo(0.5, 6);
    expect(fogAlpha(GAS_S, GAS_S)).toBe(0);
  });
  it("BX-G: the front reaches R at 0.1 s, never past it; the flash is the only light, 0.1 s", () => {
    const o = { x: 0, y: 0, s: 0, a: 0 };
    for (let t = 0; t < 0.4; t += 0.005) {
      for (let k = 0; k < 16; k++) {
        puffAt(k, 16, t, GAS_R, 3, o);
        expect(Math.hypot(o.x, o.y) + 0.45 * o.s).toBeLessThanOrEqual(GAS_R + 1e-9);
      }
    }
    puffAt(0, 16, BURST_FRONT_S, GAS_R, 3, o);
    expect(Math.hypot(o.x, o.y) + 0.45 * o.s).toBeCloseTo(GAS_R, 6);
    puffAt(0, 16, 0.4, GAS_R, 3, o);
    expect(o.a).toBe(0);
    expect(flashAlpha(0)).toBe(1);
    expect(flashAlpha(0.1)).toBe(0);
  });
  it("BX-G drops all land inside R (12; 6 with ?fx=low) and become splats; scraps flutter down inside R", () => {
    const fx = new BloaterFx(4, 128, GAS_R, GAS_S);
    fx.look = { drops: 12, scraps: 3, puffs: 0, tailS: GAS_LOOK_TAIL_S, inside: true };
    fx.burst(0, 0, 0);
    expect(fx.particleCount).toBe(15);
    for (let t = 0; t <= 3; t += 1 / 60) fx.update(t);
    let splats = 0;
    for (let i = 0; i < fx.maxParticles; i++) {
      if (fx.on[i] !== 1) continue;
      expect(Math.hypot(fx.x[i] as number, fx.y[i] as number)).toBeLessThan(GAS_R);
      expect(fx.z[i]).toBe(0);
      if (fx.kind[i] === BURST_SPLAT) splats++;
      expect([BURST_SPLAT, BURST_SCRAP]).toContain(fx.kind[i]);
    }
    expect(splats).toBe(12);
    expect(BURST_DROP).not.toBe(BURST_SPLAT);
  });
});

/* ---------------- the views on a fake scene ---------------- */

const visible = (fs: { objects: FakeObject[] }) => fs.objects.filter((o) => o.visible && o.texture === "fx_matter" && o.depth !== ABOVE_DARK.hazard);

describe("Story 9.19 AcidView: AC-N with the atlas, today's without (the per-run switch)", () => {
  function acidScene(low = false, atlas = true) {
    quality.low = low;
    const fs = fakeScene(atlas ? ["fx_matter"] : []);
    const fx = new AcidFx(balance.zombies.spitCaps.maxLiveSpits, balance.zombies.spitCaps.maxLivePuddles, spit.speedMps, spit.puddleS);
    const v = new AcidView(fs.scene, fx, R, balance.controls.fx.maxAcidFroth, spit.speedMps);
    return { fs, fx, v };
  }
  it("without the atlas: today's look (no AC-N image), no tail", () => {
    const { fs, fx, v } = acidScene(false, false);
    expect(v.photo).toBe(false);
    expect(fx.lookTailS).toBe(0);
    fx.handle({ type: "acid.splashed", puddleId: 1, x: 3, y: 3, hitPlayerId: null }, 0);
    v.update(1);
    expect(fs.objects.some((o) => o.texture === "fx_matter")).toBe(false);
  });
  it("in flight: 3 images per glob (lump, bloom, light), the lump wobbling through 4 frames in 0.2 s; fog hides all three", () => {
    const { fs, fx, v } = acidScene();
    fx.handle({ type: "spitter.spat", spitId: 1, zombieId: 1, x: 0, y: 0, toX: 5, toY: 0 } as never, 0);
    const frames = new Set<string>();
    for (let t = 0.01; t < 0.2; t += 0.05) {
      v.update(t);
      const vis = visible(fs);
      expect(vis).toHaveLength(3);
      expect(vis.filter((o) => o.blend === 1)).toHaveLength(2);
      frames.add((vis.find((o) => o.frame.startsWith("fx_matter_glob_")) as FakeObject).frame);
    }
    expect(frames.size).toBe(4);
    v.fog = { visibility: () => 0 };
    v.update(0.25);
    expect(visible(fs)).toHaveLength(0);
  });
  it("a puddle: ≤ 14 images (10 with ?fx=low), only the skid glow added; the zone never turns and is exactly 2 R wide", () => {
    for (const low of [false, true]) {
      const { fs, fx, v } = acidScene(low);
      fx.handle({ type: "spitter.spat", spitId: 1, zombieId: 1, x: 0, y: 0, toX: 0, toY: 3 } as never, 0);
      fx.handle({ type: "acid.splashed", puddleId: 1, x: 0, y: 3, hitPlayerId: null }, 0.33);
      let peak = 0;
      for (let t = 0.33; t < 0.33 + END + 0.7; t += 0.01) {
        v.update(t, 0, 3);
        const vis = visible(fs);
        peak = Math.max(peak, vis.length);
        for (const o of vis) if (o.blend === 1) expect(o.frame).toBe("fx_matter_skidglow_0");
        const zone = vis.find((o) => o.frame.startsWith("fx_matter_zone_"));
        if (zone) {
          expect(zone.rotation).toBe(0);
          expect(zone.displayWidth).toBeLessThanOrEqual(2 * R + 1e-9);
          if (t - 0.33 > RUN_S && t - 0.33 < END) expect(zone.displayWidth).toBeCloseTo(2 * R, 9);
        }
        if (t - 0.33 > END + 0.1) expect(zone).toBeUndefined();
        // the skid uses the baked heading of the throw (+y = heading 2)
        if (t - 0.33 > 0.1 && t - 0.33 < 0.3) expect(vis.some((o) => o.frame === "fx_matter_skidfresh_2")).toBe(true);
      }
      expect(peak).toBeLessThanOrEqual(low ? 10 : 14);
      expect(peak).toBeGreaterThanOrEqual(low ? 8 : 11);
      v.update(0.33 + END + ACID_LOOK_TAIL_S + 0.01, 0, 3);
      expect(visible(fs)).toHaveLength(0);
    }
  });
  it("AC 4: froth and vapour only on the 8 nearest puddles (5 images on the others)", () => {
    const { fs, fx, v } = acidScene();
    for (let i = 0; i < 12; i++) fx.handle({ type: "acid.splashed", puddleId: i, x: i * 3, y: 0, hitPlayerId: null }, 0);
    v.update(1, 0, 0);
    const froth = visible(fs).filter((o) => o.frame.startsWith("fx_matter_froth_"));
    const xs = new Set(froth.map((o) => Math.round(o.x / 3)));
    expect([...xs].every((p) => p <= 8)).toBe(true);
    expect(xs.size).toBeLessThanOrEqual(8);
    expect(v.photoVisible()).toBeLessThanOrEqual(12 * 5 + 8 * 9);
  });
  it("review L2: a fading scar gives up its froth group to a live puddle", () => {
    const { fs, fx, v } = acidScene();
    for (let i = 0; i < 8; i++) fx.handle({ type: "acid.splashed", puddleId: i, x: i * 0.5, y: 0, hitPlayerId: null }, 0);
    fx.handle({ type: "acid.splashed", puddleId: 99, x: 30, y: 0, hitPlayerId: null }, 1);
    v.update(1.5, 0, 0);
    expect(visible(fs).some((o) => o.frame.startsWith("fx_matter_froth_") && o.x > 25)).toBe(false); // 8 nearer live ones
    v.update(END + 0.45, 0, 0); // the 8 near ones ended 0.45 s ago (vapour over, scars still fading)
    expect(visible(fs).some((o) => o.frame.startsWith("fx_matter_mark_") && o.x < 5)).toBe(true);
    expect(visible(fs).some((o) => o.frame.startsWith("fx_matter_froth_") && o.x > 25)).toBe(true);
  });
  it("AC 5: in a blackout the ghost is the zone picture at the ghost strength; the charred mark has none", () => {
    const { fs, fx, v } = acidScene();
    fx.handle({ type: "acid.splashed", puddleId: 2, x: 4, y: 4, hitPlayerId: null }, 0);
    v.darkGhost = 0.1;
    v.update(1);
    const ghosts = fs.objects.filter((o) => o.visible && o.depth === ABOVE_DARK.hazard);
    expect(ghosts).toHaveLength(1);
    const zone = visible(fs).find((o) => o.frame.startsWith("fx_matter_zone_")) as FakeObject;
    expect(ghosts[0]?.frame).toBe(zone.frame);
    expect(ghosts[0]?.alpha).toBeCloseTo(zone.alpha * 0.1, 9);
    v.update(END + 0.3); // only the mark is left: no ghost
    expect(fs.objects.filter((o) => o.visible && o.depth === ABOVE_DARK.hazard)).toHaveLength(0);
    v.darkGhost = 0;
  });
});

describe("Story 9.19 BloaterView: BX-G + GA-M with the atlas, today's without", () => {
  const world = createWorld({ seed: 1, balance });
  const noSwell = { forEachSwell: () => {} } as never;
  function gasScene(low = false, atlas = true) {
    quality.low = low;
    const fs = fakeScene(atlas ? ["fx_matter"] : []);
    const fx = new BloaterFx(balance.zombies.blasts.maxGasClouds, (low ? 0.5 : 1) * balance.controls.fx.maxBloaterParticles, GAS_R, GAS_S);
    const v = new BloaterView(fs.scene, fx, noSwell, blEx.blastRadiusM, balance.controls.fx.maxFuseRings);
    return { fs, fx, v };
  }
  it("without the atlas: today's look (rings, no matter frames)", () => {
    const { fs, fx, v } = gasScene(false, false);
    expect(v.photo).toBe(false);
    expect(fx.look.inside).toBe(false);
    fx.burst(3, 3, 0);
    v.update(world, 0.05);
    expect(fs.objects.some((o) => o.texture === "fx_matter")).toBe(false);
  });
  it("AC 6: peak ≈ 46 burst sprites (≈ 26 with ?fx=low) + the cloud's 6, one ADD (the flash); no ring is drawn", () => {
    for (const low of [false, true]) {
      const { fs, fx, v } = gasScene(low);
      fx.burst(0, 0, 0);
      let peak = 0;
      for (let t = 0; t < 1; t += 1 / 60) {
        v.update(world, t);
        const vis = visible(fs);
        peak = Math.max(peak, vis.length);
        expect(vis.filter((o) => o.blend === 1).length).toBeLessThanOrEqual(1);
      }
      const want = low ? 1 + 8 + 6 * 2 + 2 * 2 + 6 : 1 + 16 + 12 * 2 + 3 * 2 + 6;
      expect(peak).toBeLessThanOrEqual(want);
      expect(peak).toBeGreaterThan(want - 12);
      expect(fs.objects.filter((o) => o.visible && ((o as unknown as { strokes?: number }).strokes ?? 0) > 0)).toHaveLength(0);
    }
  });
  it("AC 7: 6 sprites per cloud while it slows, nothing of the gas past R; the break-up after 4 s only (8 wisps, 4 low)", () => {
    const { fs, fx, v } = gasScene();
    fx.burst(0, 0, 0);
    for (let t = 0; t < 4.25; t += 0.01) {
      v.update(world, t);
      const gas = visible(fs).filter((o) => /gasinner|fog_|gasfront|gaswisp/.test(o.frame));
      for (const o of gas) {
        if (/gasinner|gasfront/.test(o.frame)) expect(o.displayWidth).toBeCloseTo(2 * GAS_R, 9);
        if (o.frame.startsWith("fx_matter_fog_")) expect(o.displayWidth).toBeLessThanOrEqual(2 * GAS_R * 0.96 + 1e-9);
      }
      const wisps = gas.filter((o) => o.frame === "fx_matter_gaswisp_0");
      if (t < GAS_S) expect(wisps).toHaveLength(0);
      if (t > 0.5 && t < GAS_S - 0.5) expect(gas).toHaveLength(6);
      if (t >= GAS_S + 0.01 && t < GAS_S + 0.19) expect(wisps).toHaveLength(8);
    }
    v.update(world, GAS_S + GAS_LOOK_TAIL_S + 0.01);
    expect(visible(fs)).toHaveLength(0);
  });
  it("B13: the maxGasFull nearest clouds get GA-M's 6 layers, the others 2 pre-blended quads on the same clock; off-screen clouds draw none", () => {
    for (const low of [false, true]) {
      const { fs, fx, v } = gasScene(low);
      for (let i = 0; i < 6; i++) fx.burst(i * 6, 0, 0);
      v.update(world, 1.5, 0, 0, 40, 20);
      const gas = visible(fs).filter((o) => /gasinner|fog_|gasfront|gasbody|gasrim/.test(o.frame));
      const full = low ? 2 : balance.controls.fx.maxGasFull;
      expect(gas.filter((o) => o.frame === "fx_matter_gasbody_0")).toHaveLength(6 - full);
      expect(gas.filter((o) => o.frame === "fx_matter_gasrim_0")).toHaveLength(6 - full);
      expect(gas).toHaveLength(full * 6 + (6 - full) * 2);
      // the full ones are the nearest the camera centre (x = 0, 6, …)
      const fullXs = new Set(gas.filter((o) => o.frame === "fx_matter_gasinner_0").map((o) => o.x));
      expect([...fullXs].sort((a, b) => a - b)).toEqual(Array.from({ length: full }, (_, i) => i * 6));
      // the cheap tier keeps the clocks: the body thins with the inside, the rim breaks at gasS
      v.update(world, GAS_S - 0.2, 0, 0, 40, 20);
      const body = visible(fs).find((o) => o.frame === "fx_matter_gasbody_0") as FakeObject;
      expect(body.alpha).toBeCloseTo(fogAlpha(GAS_S - 0.2, GAS_S), 9);
      // off screen (the camera 100 m away): nothing of the clouds
      v.update(world, 1.6, 100, 100, 10, 5);
      expect(visible(fs).filter((o) => /gasinner|fog_|gasfront|gasbody|gasrim/.test(o.frame))).toHaveLength(0);
    }
  });
  it("review L1: no tier flip-flop at a tie (6 clouds, the camera nudged ±2 cm a frame)", () => {
    const { fs, fx, v } = gasScene();
    const at: [number, number][] = [[0, 0], [-3.5, 2], [3.5, -2], [-7, 0], [7, 0], [0, -9.5]];
    for (const [x, y] of at) fx.burst(x, y, 0);
    let prev = "";
    let flips = 0;
    for (let f = 0; f < 60; f++) {
      const t = 1 + f / 60;
      v.update(world, t, f % 2 ? 0.02 : -0.02, 0, 40, 20);
      const key = visible(fs)
        .filter((o) => o.frame === "fx_matter_gasinner_0")
        .map((o) => `${o.x},${o.y}`)
        .sort()
        .join(";");
      if (prev && key !== prev) flips++;
      prev = key;
    }
    expect(flips).toBe(0);
    // a challenger more than 1 m closer still takes the slot
    v.update(world, 2.1, 6, 0, 40, 20);
    const xs = visible(fs).filter((o) => o.frame === "fx_matter_gasinner_0").map((o) => o.x);
    expect(xs).toContain(7);
  });
  it("re-review L: a slot refilled by a new burst does not inherit the old cloud's full-slot bonus", () => {
    const { fs, fx, v } = gasScene(true); // low: 2 full
    fx.burst(0, 0, 0); // slot 0, full
    for (let i = 0; i < fx.maxClouds - 1; i++) {
      const a = (i / (fx.maxClouds - 1)) * Math.PI * 2;
      const r = 4 + 0.4 * (i / (fx.maxClouds - 1));
      fx.burst(Math.cos(a) * r, Math.sin(a) * r, 0.001 * (i + 1));
    }
    v.update(world, 1, 0, 0, 40, 20);
    fx.burst(4.9, 0, 1); // at the cap: replaces the oldest, slot 0
    v.update(world, 1.01, 0, 0, 40, 20);
    const fullXs = visible(fs).filter((o) => o.frame === "fx_matter_gasinner_0").map((o) => o.x);
    expect(fullXs).not.toContain(4.9);
  });
  it("review L3: a cloud just off screen still shows its break-up wisps (the cull's margin covers them)", () => {
    const { fs, fx, v } = gasScene();
    fx.burst(10 + GAS_R + 1.2, 0, 0);
    v.update(world, GAS_S + 0.1, 0, 0, 10, 5);
    expect(visible(fs).filter((o) => o.frame === "fx_matter_gaswisp_0").length).toBeGreaterThan(0);
  });
  it("AC 8 (Q5): the blackout copy is G's rim at the ghost strength, no ring", () => {
    const { fs, fx, v } = gasScene();
    fx.burst(0, 0, 0);
    v.darkGhost = 0.1;
    v.update(world, 1);
    const ghosts = fs.objects.filter((o) => o.visible && o.depth === ABOVE_DARK.hazard && o.texture === "fx_matter");
    expect(ghosts).toHaveLength(1);
    expect(fs.objects.filter((o) => o.depth === ABOVE_DARK.hazard && ((o as unknown as { strokes?: number }).strokes ?? 0) > 0)).toHaveLength(0);
    expect(ghosts[0]?.frame).toBe("fx_matter_gasfront_0");
    expect(ghosts[0]?.alpha).toBeCloseTo(0.85 * 0.1, 9);
  });
  it("AC 6: splats under the cloud, drops and scraps over it; splats leave with the cloud", () => {
    const { fs, fx, v } = gasScene();
    fx.burst(0, 0, 0);
    for (let t = 0; t < 0.2; t += 1 / 60) v.update(world, t);
    const drop = visible(fs).find((o) => o.frame === "fx_matter_bile_2" && o.depth > 11);
    expect(drop).toBeDefined();
    for (let t = 0.2; t < 2; t += 1 / 60) v.update(world, t);
    const splats = visible(fs).filter((o) => o.frame.startsWith("fx_matter_bile_"));
    expect(splats.length).toBe(12);
    for (const s of splats) expect(s.depth).toBeLessThan(6.6);
    for (let t = 2; t < GAS_S + 0.01; t += 1 / 60) v.update(world, t);
    expect(visible(fs).filter((o) => o.frame.startsWith("fx_matter_bile_"))).toHaveLength(0);
  });
});
