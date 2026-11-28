import { describe, expect, it } from "vitest";
import {
  PLACEHOLDER_MAP,
  applyDecayStage,
  consumableIndex,
  createWorld,
  igniteMolotov,
  loadBalance,
  molotovConeAt,
  molotovZoneAt,
  sdConeFull,
  sdMolotovZone,
  startBuild,
  startWave,
  type DistrictMap,
} from "@topdown/shared";
import { BOX, BPXM, MO_R, SH_D, SH_R0, SH_R1, sdCone } from "./molotovArt";
import { CONE_FLAME_FRAMES, CONE_LOOK, CONE_SOOT_FRAMES, ConeDraw, ConeLayer, ConeSpots, layoutCone, layoutScorch } from "./molotovConeLook";
import { ConeMarker } from "./molotovConeMarker";
import { MolotovFires, type MolotovZoneDraw } from "./molotovFx";

/**
 * Story 9.18 (AC 10, 13, 15): the cone's look and marker against the sim. "The fire is exactly where it is drawn"
 * (M-A): the art is baked on the sim's teardrop, every bright sprite stays inside the teardrop at its size and before
 * the clip, and the aim marker's cone is the one the sim will light.
 */
const balance = loadBalance();
const MOL = consumableIndex(balance, "molotovs");
const cone = molotovConeAt(balance, MOL)!;

function zone(clipM = 4.5, dirX = 1, dirY = 0): { fires: MolotovFires; z: MolotovZoneDraw } {
  const fires = new MolotovFires(balance);
  fires.handle({ type: "molotov.ignited", zoneId: 7, item: MOL, x: 20, y: 12, playerId: "p0", dirX, dirY, clipM }, 0);
  return { fires, z: fires.live[0]! };
}

describe("Story 9.18: the art is the sim's teardrop (AC 15)", () => {
  it("the baked art's numbers are consumables.json's cone (a balance change fails here until the atlas is re-baked)", () => {
    const c = balance.consumables.items.molotovs!.cone!;
    expect(MO_R).toMatchObject({ reach0: c.reachStartM, reach1: c.reachEndM, growS: c.growS, halfDeg: c.halfAngleDeg, back1: c.backM });
    expect(SH_R0).toBe(cone.r0);
    expect(SH_D).toBeCloseTo(cone.d, 12);
    expect(SH_R1).toBeCloseTo(cone.r1, 12);
    for (let u = -1; u <= 4.7; u += 0.013) for (let v = -2.4; v <= 2.4; v += 0.017) expect(sdCone(u, v)).toBeCloseTo(sdConeFull(cone, u, v), 9);
    // the box textures hold the whole full-size teardrop
    expect(BOX.x0).toBeLessThan(-cone.r0);
    expect(BOX.x1).toBeGreaterThan(cone.reachEndM);
    expect(BOX.y1).toBeGreaterThan(cone.r1);
  });
});

describe("Story 9.18: the cone's layout (AC 10)", () => {
  const spots = new ConeSpots();
  const budget = { flames: CONE_LOOK.flames, smoke: CONE_LOOK.smoke, full: 0, maxFull: 1000 };

  it("the card's flame spots: on the fuel inside the full-size teardrop, weighted", () => {
    expect(spots.n).toBeGreaterThan(200);
    for (let i = 0; i < spots.n; i++) expect(sdConeFull(cone, spots.x[i] as number, spots.y[i] as number)).toBeLessThan(-0.1);
    expect(spots.pick.length).toBeGreaterThan(spots.n);
  });

  /** Every flame's bright part (0.45 × its size from its centre) stays inside the zone at its size and before the clip. */
  function checkFlames(d: ConeDraw, z: MolotovZoneDraw, k: number, t: number): number {
    let n = 0;
    for (let i = 0; i < d.n; i++) {
      if (d.layer[i] !== ConeLayer.Flame) continue;
      const dx = (d.x[i] as number) - z.x;
      const dy = (d.y[i] as number) - z.y;
      const u = dx * z.dirX + dy * z.dirY;
      const v = dy * z.dirX - dx * z.dirY;
      const size = (d.w[i] as number) / 0.75;
      const sd = sdMolotovZone(cone, k, z.clipM, u, v);
      if (t < CONE_LOOK.whooshS && Math.abs((d.w[i] as number) - 0.6) < 1e-6) continue; // the whoosh's four flames at the impact
      expect(sd, `flame ${i} at u ${u.toFixed(3)} v ${v.toFixed(3)}`).toBeLessThanOrEqual(-(0.45 * size) + 1e-4);
      n++;
    }
    return n;
  }

  it("at every 0.05 s of the life, in 12 directions, open or clipped: flames inside the edge and before the clip; boxes scaled by k and cut at the clip; shards before the clip", () => {
    let flames = 0;
    let crops = 0;
    for (const clip of [4.5, 3, 1.2, 0.02]) {
      for (let a = 0; a < 12; a++) {
        const { z } = zone(clip, Math.cos(a * 0.52), Math.sin(a * 0.52));
        for (let t = 0; t < 4; t += 0.05) {
          const d = new ConeDraw(400);
          budget.full = 0;
          layoutCone(z, 0, t, spots, budget, d);
          const k = MolotovFires.scaleAt(z, t);
          flames += checkFlames(d, z, k, t);
          for (let i = 0; i < d.n; i++) {
            const L = d.layer[i] as ConeLayer;
            if (L <= ConeLayer.Pool || L === ConeLayer.HeatLine) {
              expect(d.w[i]).toBeCloseTo(k / BPXM, 6);
              if (clip < 4.5) {
                expect(d.clipPx[i]).toBeCloseTo((clip / k - BOX.x0) * BPXM, 2);
                crops++;
              } else expect(d.clipPx[i]).toBe(Infinity);
            }
            if (L === ConeLayer.Shard) {
              const u = ((d.x[i] as number) - z.x) * z.dirX + ((d.y[i] as number) - z.y) * z.dirY;
              expect(u).toBeLessThanOrEqual(clip);
            }
          }
          expect(d.count(ConeLayer.Flame)).toBeLessThanOrEqual(budget.flames + 4);
          expect(d.count(ConeLayer.Smoke)).toBeLessThanOrEqual(budget.smoke);
        }
      }
    }
    expect(flames).toBeGreaterThan(5000); // liveness: flames were really drawn and checked
    expect(crops).toBeGreaterThan(1000);
  });

  it("the full look (light pool, scorch under the fuel, heat and heat line apart) on the first `coneMaxFull` zones; the others: fuel, the pre-blended heat + line, flames", () => {
    const fires = new MolotovFires(balance);
    for (let i = 0; i < 4; i++) fires.handle({ type: "molotov.ignited", zoneId: i + 1, item: MOL, x: 10 + i * 8, y: 12, playerId: null, dirX: 1, dirY: 0, clipM: 4.5 }, 0);
    const b = { flames: 20, smoke: 4, full: 0, maxFull: balance.consumables.fx.coneMaxFull };
    const d = new ConeDraw(600);
    fires.live.forEach((z, s) => layoutCone(z, s, 2, spots, b, d));
    expect(balance.consumables.fx.coneMaxFull).toBe(2);
    expect(d.count(ConeLayer.Pool)).toBe(2);
    expect(d.count(ConeLayer.Scorch)).toBe(2);
    expect(d.count(ConeLayer.Fuel)).toBe(4);
    expect(d.count(ConeLayer.Heat)).toBe(2);
    expect(d.count(ConeLayer.Line)).toBe(2);
    expect(d.count(ConeLayer.HeatLine)).toBe(2); // the cheap tier: heat + line pre-blended
    expect(d.count(ConeLayer.Flame)).toBeGreaterThan(40);
  });

  it("the card's timeline: the whoosh only in the first 0.12 s, the scorch darkens, the fade thins the flames; nothing after the zone", () => {
    const { z } = zone();
    const at = (t: number): ConeDraw => {
      const d = new ConeDraw(400);
      budget.full = 0;
      layoutCone(z, 0, t, spots, budget, d);
      return d;
    };
    expect(at(0.05).count(ConeLayer.Glow)).toBe(1);
    expect(at(0.2).count(ConeLayer.Glow)).toBe(0);
    const full = at(2).count(ConeLayer.Flame);
    const fading = at(3.85).count(ConeLayer.Flame);
    expect(full).toBeGreaterThan(30);
    expect(fading).toBeLessThan(full);
    expect(at(2).count(ConeLayer.Smoke)).toBeGreaterThan(0);
    // no ring and no edge flames (AC 10): only the nine layers exist
    expect(CONE_FLAME_FRAMES).toHaveLength(24);
    expect(CONE_SOOT_FRAMES).toHaveLength(9);
  });

  it("the scorch mark stays 30 s after the zone ends (the last 5 s fading), cut at the zone's clip", () => {
    const { fires } = zone(2.5);
    fires.update(4);
    const out: MolotovZoneDraw[] = [];
    expect(fires.takeEnded(out)).toBe(1);
    const m = out[0]!;
    const a = (t: number): number => {
      const d = new ConeDraw(2);
      layoutScorch(m, 0, t, d);
      return d.n ? (d.alpha[0] as number) : 0;
    };
    expect(a(5)).toBeGreaterThan(0.6);
    expect(a(29)).toBeCloseTo(a(5), 6); // held until 25 s after the end (4 s)
    expect(a(31.5)).toBeCloseTo(a(5) / 2, 6);
    expect(a(34.01)).toBe(0);
    const d = new ConeDraw(2);
    layoutScorch(m, 0, 10, d);
    expect(d.clipPx[0]).toBeCloseTo((2.5 - BOX.x0) * BPXM, 3);
  });
});

describe("Story 9.18: the aim marker's teardrop is the cone the sim will light (AC 13, Q4 A)", () => {
  const map: DistrictMap = { ...PLACEHOLDER_MAP, name: "c-marker", cover: [{ name: "test_car", kind: "car", minStage: 1, minX: 27, minY: 10, maxX: 29, maxY: 14 }] };

  it("same direction and clip as igniteMolotov for 200 throws round a car; every outline point inside the full-size teardrop and before the clip", () => {
    const world = createWorld({ balance, seed: 1, map, systems: { waves: () => {}, zombies: () => {} } });
    applyDecayStage(world, 1, 0);
    startBuild(world);
    startWave(world);
    const marker = new ConeMarker();
    let clipped = 0;
    for (let i = 0; i < 200; i++) {
      const a = i * 0.0314;
      const lx = 24 + Math.cos(i * 1.7) * 1.5;
      const ly = 12 + Math.sin(i * 1.3) * 1.5;
      const sx = lx - Math.cos(a) * 6;
      const sy = ly - Math.sin(a) * 6;
      const n = marker.update(world, cone, sx, sy, lx, ly);
      const slot = igniteMolotov(world, MOL, lx, ly, null, lx - sx, ly - sy);
      expect(marker.dirX).toBe(world.molotovs.dirX[slot]);
      expect(marker.dirY).toBe(world.molotovs.dirY[slot]);
      expect(marker.clipM).toBe(world.molotovs.clipM[slot]);
      if (marker.clipM < cone.reachEndM) clipped++;
      expect(n).toBeGreaterThan(3);
      for (let p = 0; p < n; p++) {
        const dx = (marker.points[2 * p] as number) - lx;
        const dy = (marker.points[2 * p + 1] as number) - ly;
        const u = dx * marker.dirX + dy * marker.dirY;
        const v = dy * marker.dirX - dx * marker.dirY;
        expect(u).toBeLessThanOrEqual(marker.clipM + 1e-9);
        expect(sdConeFull(cone, u, v)).toBeLessThan(1e-6);
        if (Math.abs(u - marker.clipM) > 1e-9) expect(sdConeFull(cone, u, v)).toBeGreaterThan(-0.06); // on the edge, else along the cut
      }
    }
    expect(clipped).toBeGreaterThan(20);
    expect(clipped).toBeLessThan(200);
    // a body at the marker's far tip burns once the zone is full size (a sanity check of the frame)
    world.tick += 25;
    const open = new ConeMarker();
    open.update(world, cone, 10, 26, 16, 26);
    expect(molotovZoneAt(world, 16 + 4.4, 26, 0)).toBe(-1); // nothing lit there yet
    expect(igniteMolotov(world, MOL, 16, 26, null, 1, 0)).toBeGreaterThanOrEqual(0);
    world.tick += 25;
    expect(molotovZoneAt(world, 16 + 4.4, 26, 0)).toBeGreaterThanOrEqual(0);
  });
});
