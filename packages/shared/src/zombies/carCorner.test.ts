import { describe, expect, it } from "vitest";
import { loadBalance, type Balance } from "../config/balance";
import { BUILD_GRID_M, TICK_DT_S } from "../config/constants";
import { addBuildingAt, type BuildingRotation } from "../buildings/buildings";
import { PUSH_ESCAPED, pushEscapes, pushOutOfBuildings, pushed } from "../buildings/collision";
import { applyZombieDamage } from "../combat/damage";
import { createRng } from "../core/rng";
import { createWorld, step, type World } from "../core/world";
import { worldDigest } from "../core/worldSnapshot";
import { applyDecayStage } from "../decay/applyDecayStage";
import { gameplayDecayMasks } from "../decay/decayState";
import { DOWNTOWN_MAP } from "../map/downtown";
import type { MapBox } from "../map/districtMap";
import { addPlayer } from "../player/player";
import { spawnRing } from "./spawnRing";
import { spawnZombie } from "./zombiePool";
import { insideBox } from "./wideBody.testkit";
import { STILL_TICKS, runCrowd } from "./crowdCorner.testkit";

/**
 * Fix bloater-car-corner (designer bug report 2026-11-25): with the dev cheats, ~200 Bloaters spawned
 * round the player on Downtown, and some stayed wedged in the inside corner where the horizontal car
 * `curb_car_west_n_in_road` meets the end of the vertical `curb_car_west_s_in_road` (decay stage 2+,
 * when both curb cars have moved into the road), partly inside the horizontal car.
 *
 * Root cause: the dev spawn (`spawnRing`, `spawnInView`) places bodies without a solid check, so some
 * centres start inside a car. A centre inside the horizontal car near the join is pushed out across
 * its nearest face, which is the face the vertical car touches. That push lands its centre inside the
 * vertical car, whose nearest face sends it back. The passes never settle, `pushOutOfBuildings`
 * returns PUSH_STUCK and leaves the body at `from` (its start of tick), which is that same spot
 * inside the car. That repeats every tick, so the body never leaves. Before FX-B1 (hit pushback
 * swept), co-op hits stacked in one tick could also drive a centre into a solid in normal play.
 */
const balance = loadBalance();
const map = DOWNTOWN_MAP;
const H_CAR = "curb_car_west_n_in_road";
const V_CAR = "curb_car_west_s_in_road";

/** The real balance with Bloater blasts harmless to zombies: each Bloater must reach the player itself (no chain-blast deaths). */
const noChainBalance: Balance = (() => {
  const b = JSON.parse(JSON.stringify(balance)) as { zombies: { types: { bloater: { explodes: { zombieDamage: number } } } } };
  b.zombies.types.bloater.explodes.zombieDamage = 0;
  return b as unknown as Balance;
})();

/** Downtown at decay stage 2 with both west curb cars in the road (the designer's L). */
function cornerWorld(seed: number, bal: Balance = balance): World {
  for (const mask of gameplayDecayMasks(map)) {
    const world = createWorld({ balance: bal, seed, map, systems: { waves: () => {} } });
    world.decay.variants = mask;
    applyDecayStage(world, 2, mask);
    const names = world.obstacles.solids.map((s) => s.name);
    if (names.includes(H_CAR) && names.includes(V_CAR)) return world;
  }
  throw new Error("no decay variant puts both west curb cars in the road");
}

function solid(world: World, name: string): MapBox {
  const s = world.obstacles.solids.find((b) => b.name === name);
  if (!s) throw new Error(`no solid ${name}`);
  return s;
}

function aliveIds(world: World): number[] {
  const ids: number[] = [];
  for (let k = 0; k < world.zombies.aliveCount; k++) ids.push(world.zombies.aliveIds[k] as number);
  return ids;
}

/**
 * The dev cheat "Spawn N in view" (`apps/client/src/debug/stressScenario.ts › spawnInView`) stands in
 * here as `spawnZombie` at uniform random spots in a view-sized rectangle round the corner (its 1.5 m
 * keep-clear round the player is left out: it only makes the crowd start farther away). Neither
 * checks solids, so centres land in the cars.
 */
function spawnInRect(world: World, type: "bloater" | "walker" | "brute", count: number, seed: number, x0: number, y0: number, x1: number, y1: number): void {
  const rng = createRng(seed * 131 + 7);
  for (let i = 0; i < count; i++) expect(spawnZombie(world, type, rng.range(x0, x1), rng.range(y0, y1))).toBeGreaterThanOrEqual(0);
}

describe("Bloaters in the Downtown car corner (fix bloater-car-corner)", () => {
  it("the L is there: the vertical car's end touches the horizontal car's long face", () => {
    const world = cornerWorld(1);
    const h = solid(world, H_CAR);
    const v = solid(world, V_CAR);
    expect(h.maxX - h.minX).toBeGreaterThan(h.maxY - h.minY);
    expect(v.maxY - v.minY).toBeGreaterThan(v.maxX - v.minX);
    expect(v.minY).toBe(h.maxY);
    expect(v.minX).toBeGreaterThan(h.minX);
    expect(v.maxX).toBeLessThan(h.maxX);
  });

  it("a centre anywhere inside either car leaves both cars in one escaping push-out (players, Walkers, Bloaters, Brutes)", () => {
    const world = cornerWorld(1);
    const h = solid(world, H_CAR);
    const v = solid(world, V_CAR);
    const radii = [balance.player.radiusM, ...["walker", "bloater", "brute"].map((t) => balance.zombies.types[t]?.radiusM ?? 0)];
    let tried = 0;
    let escaped = 0;
    const bad: string[] = [];
    for (const r of radii) {
      for (let x = h.minX + 0.05; x < h.maxX; x += 0.1) {
        for (let y = h.minY + 0.05; y < v.maxY; y += 0.1) {
          const inH = y < h.maxY;
          if (!inH && (x <= v.minX || x >= v.maxX)) continue;
          tried++;
          // The dev-spawn case: the start of tick is that spot too.
          if (pushOutOfBuildings(world, x, y, r, x, y, true, true) === PUSH_ESCAPED) escaped++;
          const at = insideBox(world, pushed.x, pushed.y, r);
          if (at && bad.length < 10) bad.push(`r ${r} (${x.toFixed(2)}, ${y.toFixed(2)}) -> (${pushed.x.toFixed(2)}, ${pushed.y.toFixed(2)}) in ${at}`);
        }
      }
    }
    expect(tried).toBeGreaterThan(4000);
    expect(escaped, "liveness: the bounce really happened (1,196 of 7,200 before the fix stayed inside)").toBeGreaterThan(1000);
    expect(bad).toEqual([]);
  });

  /**
   * Seeds and spots of the 200 Bloaters. Wide-body steering: 1 and 2 alone until then, each under 0.9 of its body-ticks held. That
   * share moves by 0.01 with any change to a crowd's path, so now the mean over these must stay under the same 0.9 and each one under
   * 0.92, which the steering before it meets too (0.8948, 0.8904, 0.8888, 0.8991, 0.9124, 0.9062, mean 0.8986). All else holds per seed.
   */
  type BloaterCrowd = readonly [seed: number, px: number, py: number];
  const BLOATER_CROWDS: readonly BloaterCrowd[] = [
    [1, 15, 17.5], // the west pocket: under the horizontal car, left of the vertical one
    [11, 15, 17.5],
    [21, 15, 17.5],
    [2, 18.25, 17.5], // the east pocket
    [22, 18.25, 17.5],
    [32, 18.25, 17.5],
  ];
  const heldShares = new Map<number, number>();
  function bloaterCrowd([seed, px, py]: BloaterCrowd): number {
    const known = heldShares.get(seed);
    if (known !== undefined) return known;
    const world = cornerWorld(seed, noChainBalance);
    world.debug.godMode = true;
    addPlayer(world, "p0", px, py);
    const before = world.zombies.aliveCount;
    spawnRing(world, "bloater", 100, px, py, 8); // the dev cheat "Spawn N around me" (8 m ring)
    spawnInRect(world, "bloater", 100, seed, 12, 13, 20.5, 22);
    const ids = aliveIds(world);
    expect(ids.length - before).toBe(200);
    const startedInside = ids.filter((id) => insideBox(world, world.zombies.x[id] as number, world.zombies.y[id] as number, 0.5) !== null).length;
    expect(startedInside, "liveness: the dev spawn really put centres in solids").toBeGreaterThan(20);
    const res = runCrowd(world, ids, 180 * 20, { untilGone: true });
    expect(res.inside, `seed ${seed}`).toEqual([]);
    expect(res.notReached, `seed ${seed}: Bloaters that never touched the player or swelled on it`).toBe(0);
    expect(res.neverMoved, `seed ${seed}: never moved (review L1)`).toEqual([]);
    expect(res.left, `seed ${seed}: Bloaters left after 180 s`).toBe(0);
    expect(res.ticks, "liveness: the crowd lasted longer than the still bound").toBeGreaterThan(STILL_TICKS);
    expect(res.longestStill, `seed ${seed}: body ${res.longestStillId} stood still`).toBeLessThanOrEqual(STILL_TICKS);
    heldShares.set(seed, res.heldTicks / res.bodyTicks);
    return res.heldTicks / res.bodyTicks;
  }

  it.each(BLOATER_CROWDS)("200 dev-spawned Bloaters (ring and in view, centres inside the cars included) round a player in the corner, seed %i: none ends a tick in a solid, each reaches the player itself (blasts spare zombies here), none stands still unless held", (...crowd) => {
    expect(bloaterCrowd(crowd), "liveness: the still rule checked a real share of free body-ticks").toBeLessThan(0.92);
  });

  it("those crowds together: the still rule checked a real share of free body-ticks", () => {
    const sum = BLOATER_CROWDS.reduce((a, crowd) => a + bloaterCrowd(crowd), 0);
    expect(sum / BLOATER_CROWDS.length).toBeLessThan(0.9);
  });

  it("a crowd that doesn't burst (120 Walkers + 40 Brutes, dev-spawned, centres inside the cars included) round a player in the corner for 30 s: none in a solid, every body gets on (within 8 m, or 1 m nearer than it started), none stands still unless held", () => {
    for (const [seed, px, py] of [
      [4, 15, 17.5],
      [5, 18.25, 17.5],
    ] as const) {
      const world = cornerWorld(seed);
      world.debug.godMode = true;
      addPlayer(world, "p0", px, py);
      const rng = createRng(seed * 977 + 1);
      for (let i = 0; i < 160; i++) {
        const inCar = i % 4 === 0; // a quarter in the cars' junction
        const x = inCar ? rng.range(15, 18) : px + rng.range(-8, 8);
        const y = inCar ? rng.range(15, 17.5) : py + rng.range(-8, 8);
        expect(spawnZombie(world, i < 120 ? "walker" : "brute", Math.min(47, Math.max(1, x)), Math.min(31, Math.max(1, y)))).toBeGreaterThanOrEqual(0);
      }
      const ids = aliveIds(world);
      const res = runCrowd(world, ids, 30 * 20, { approachOk: (s, c) => c < 8 || c <= s - 1 });
      expect(res.inside, `seed ${seed}`).toEqual([]);
      expect(res.farFrom, `seed ${seed}: bodies that got nowhere (start→closest m)`).toEqual([]);
      expect(res.neverMoved, `seed ${seed}: bodies that never moved (review L1)`).toEqual([]);
      expect(res.longestStill, `seed ${seed}: body ${res.longestStillId} stood still`).toBeLessThanOrEqual(STILL_TICKS);
      expect(res.heldTicks / res.bodyTicks, "liveness: the still rule checked a real share of free body-ticks").toBeLessThan(0.95);
    }
  });

  it("FX-B1: co-op hits stacked in one tick (4 machete pushbacks, 1 m) stop a Walker at the dumpster's face; a centre the dev cheats drop into it leaves on the next tick", () => {
    // Stage 2 puts `dumpster_alley_3` [38, 39.5] × [26, 27.5] flush against the `se_offices` east wall (x = 38): a junction.
    const world = cornerWorld(1);
    const dump = solid(world, "dumpster_alley_3");
    expect(dump.minX).toBe(solid(world, "se_offices").maxX);
    world.debug.godMode = true;
    addPlayer(world, "p0", 38.45, 20);
    const id = spawnZombie(world, "walker", 38.45, dump.minY - 0.36); // legal: just north of the dumpster
    world.zombies.hp[id] = 1e9; // the hits push, they don't kill
    const e0 = pushEscapes.count;
    for (let k = 0; k < 4; k++) applyZombieDamage(world, id, 1, 0, 1, 0.25, "p0", "machete");
    expect(insideBox(world, world.zombies.x[id] as number, world.zombies.y[id] as number, 0.35), "swept: stopped at the face").toBeNull();
    expect(world.zombies.y[id] as number).toBeGreaterThan(dump.minY - 0.36);
    // Before FX-B1 the same hits put its centre at y 26.64, inside; that is the dev-spawn case, which the escape takes out.
    const dev = spawnZombie(world, "walker", 38.45, 26.64);
    step(world, TICK_DT_S);
    expect(insideBox(world, world.zombies.x[dev] as number, world.zombies.y[dev] as number, 0.35)).toBeNull();
    expect(insideBox(world, world.zombies.x[id] as number, world.zombies.y[id] as number, 0.35)).toBeNull();
    expect(pushEscapes.count, "only the dropped-in Walker escaped").toBe(e0 + 1);
  });

  it("a sealed barricade fort with a 0.5 m murder hole: outside Walkers hit towards it by stacked co-op hits every tick never end up inside the fort or a wall", () => {
    const world = createWorld({ balance, seed: 7, map, systems: { waves: () => {} } });
    world.debug.godMode = true;
    // An open lot on Downtown (stage 1). Inside: [19.5, 24] × [9, 12]. Holes narrower than a Walker (0.7 m): the
    // 0.5 m murder hole at x [21.5, 22] in the north wall, and 0.5 m at the south-east corner.
    const walls: [number, number, BuildingRotation][] = [
      [19.5, 8.5, 0], [22, 8.5, 0], // north [19.5, 21.5] + [22, 24]
      [19, 8.5, 1], [19, 10.5, 1], // west [19, 19.5] × [8.5, 12.5]
      [24, 8.5, 1], [24, 10.5, 1], // east [24, 24.5] × [8.5, 12.5]
      [19.5, 12, 0], [21.5, 12, 0], // south [19.5, 23.5]
    ];
    for (const s of world.obstacles.solids) expect(s.maxX <= 18.5 || s.minX >= 25 || s.maxY <= 7.5 || s.minY >= 13, `the lot is clear of ${s.name}`).toBe(true);
    let id = 1;
    for (const [x, y, rot] of walls) expect(addBuildingAt(world, { id: id++, type: "metal_barricade", ownerId: "p0", gx: x / BUILD_GRID_M, gy: y / BUILD_GRID_M, rot, hp: 1e9 })).not.toBeNull();
    const fort = { minX: 19.5, minY: 9, maxX: 24, maxY: 12 };
    addPlayer(world, "p0", 21.75, 10.5);
    const zs: number[] = [];
    for (let x = 19.6; x <= 24.4; x += 0.6) {
      const zid = spawnZombie(world, "walker", x, 8.5 - 0.36);
      if (zid >= 0 && insideBox(world, x, 8.5 - 0.36, 0.35) === null) {
        world.zombies.hp[zid] = 1e9;
        zs.push(zid);
      }
    }
    expect(zs.length, "liveness: Walkers lined up against the north wall").toBeGreaterThan(5);
    const holes: string[] = [];
    for (let t = 0; t < 200; t++) {
      for (const zid of zs) for (let k = 0; k < 4; k++) applyZombieDamage(world, zid, 1, 0, 1, 0.25, "p0", "machete"); // 1 m south per tick
      step(world, TICK_DT_S);
      for (const zid of zs) {
        const x = world.zombies.x[zid] as number;
        const y = world.zombies.y[zid] as number;
        const inFort = x > fort.minX && x < fort.maxX && y > fort.minY && y < fort.maxY;
        const at = insideBox(world, x, y, 0.35);
        if ((inFort || at) && holes.length < 5) holes.push(`${zid}@${t} (${x.toFixed(2)}, ${y.toFixed(2)}) ${inFort ? "in the fort" : `in ${at}`}`);
      }
    }
    expect(holes).toEqual([]);
  });

  it("determinism: the same seed and spawns give the same worldDigest, pinned; the escape really ran", () => {
    const digest = (): { d: number; escapes: number } => {
      const world = cornerWorld(3);
      world.debug.godMode = true;
      addPlayer(world, "p0", 15, 17.5);
      spawnRing(world, "bloater", 60, 15, 17.5, 8);
      for (let y = 14.75; y < 21; y += 0.5) spawnZombie(world, "bloater", 16, y);
      const e0 = pushEscapes.count;
      runCrowd(world, aliveIds(world), 200);
      return { d: worldDigest(world), escapes: pushEscapes.count - e0 };
    };
    const a = digest();
    const b = digest();
    expect(a.escapes, "liveness: centres in the cars escaped").toBeGreaterThan(0);
    expect(b).toEqual(a);
    expect(a.d).toBe(GOLDEN_DIGEST);
  });
});

/**
 * `worldDigest` of the determinism scenario above (Node / V8; a change here is a behaviour change: say why).
 * Story 9.13: re-pinned (was 1728716985) only because the digest includes `balance.version`, which the four new
 * client-only `controls.fx` caps change (B28); the simulation is unchanged.
 * Story 12.4: re-pinned (was 3587910981) only because removing `decay.buildingRefundShare` changes
 * `balance.version`; this scenario has no buildings and no decay change (it passed unchanged on 12.1's commit).
 * Story 12.2: re-pinned (was 2551157819) only because the new `waves.evac` extraction keys (descendS, walkTimeoutS,
 * liftBeatS, flyOutS, flyOutHorde) change `balance.version`; this scenario never reaches a vote.
 * Story 10.7: re-pinned (was 2415701599) only because the snapshot holds the new `PlayerState.weaponsBought` (an empty
 * list here: nobody buys); the simulation is unchanged.
 * Story 9.16: re-pinned (was 4002033413) only because the new client effect caps in `controls.json › fx` (maxGunSmoke …
 * maxSplinters) change `balance.version`; the simulation is unchanged.
 * Story 9.18: re-pinned (9.18 alone: 666669115) only because the molotov's `cone` (replacing its `radiusM`) and the new
 * `consumables.fx` caps (coneMaxFlames, coneMaxSmoke, coneMaxFull replacing the FireView pool-mode shares) change
 * `balance.version`; this scenario throws no molotov (no zone in the snapshot).
 * Story 9.22 (B4): re-pinned again only because `controls.json › fx.maxZombieStatusIcons` changes `balance.version`
 * (checked: without the key 9.18's digest 259652790 comes back); the simulation is unchanged.
 * Story 9.19 (B4, B13): re-pinned (was 3587660913, which master passes) only because `controls.json › fx.maxAcidFroth`
 * and `fx.maxGasFull` change `balance.version`; the simulation is unchanged.
 * Story 9.4 (CAP-A): re-pinned (was 591920093, which master passes) only because `controls.json › fx.maxDeathAnims`
 * and `fx.maxGorePieces` change `balance.version`; the simulation is unchanged.
 * Epic 11 (11.2, 11.5): re-pinned (was 3740404631) only because `balance.version` (new `districts.json`, `boss.json` without
 * `entryPoints`) changed (checked: with the old version string 3740404631 comes back); the simulation is unchanged.
 * Story 14.1: re-pinned (was 2135654657) only because `waves.json › twists` changes `balance.version` and the snapshot holds
 * `world.twists` (checked: without both 2135654657 comes back); no twist happens here (no run phase).
 * Story 14.2: re-pinned (was 653881215) only because `waves.json › difficulty` changes `balance.version` and the snapshot holds
 * `world.run.difficulty` (checked: without both 653881215 comes back).
 * Fog pick FG-B (2026-12-24): re-pinned (was 851272442) only because `waves.json › twists.fog` changes `balance.version`.
 * Stories 14.3 / 14.4: re-pinned (was 1922521737) only because the balance files (two zombie types, mix, bots) change
 * `balance.version` and the snapshot's four per-type wave counts have 8 places instead of 6 (checked: with the old
 * version string and 6 places 1922521737 comes back); the simulation is unchanged.
 * Story 14.4, bots walk to open ground: re-pinned (was 4267842997) only because `bots.json › heldS, openM, openWalkS`
 * change `balance.version`.
 * Story 14.5: re-pinned (was 4267842997) only because of the new `objectives.json` and two bot numbers (`balance.version`) and the
 * snapshot's new `objective` record (checked: without them 4267842997 comes back); the simulation is unchanged.
 * Story 14.4 on top of 14.5: re-pinned (was 332981114) only because `bots.json` (above) and the Riot zombie's `radiusM` 0.42 and
 * `wideBody` change `balance.version` (checked: with the old version string 332981114 comes back).
 * Story 14.6: re-pinned (was 3968162250) only because `buildings.json` and `bots.json` (the Smart turret) change
 * `balance.version` (checked: with the old version string 3968162250 comes back); the simulation is unchanged.
 * Stories 14.4 and 14.6 together: re-pinned (was 765060882) only because the Riot zombie's numbers above and `bots.json` (`heldS`,
 * `openM`, `openWalkS`, `flankKeepS`) change `balance.version` (checked: with the old version string 765060882 comes back).
 * With Story 9.24's `controls.json › fx.maxRoofFans` and `fx.maxRoofPuffs`: re-pinned (was 2086141452) only because they change
 * `balance.version` (checked: with the old version string 2086141452 comes back).
 * Story 15.1: re-pinned (was 94560369) only because the snapshot holds the new `World.cast` and `debug.cast` and `waves.json › cast`
 * and `mix` change `balance.version` (checked: without the two keys and with the old version string 94560369 comes back); this
 * scenario starts no wave.
 * Story 15.2: re-pinned (was 4284278842) only because the Sleeper and the bodies' numbers change `balance.version` and the four
 * per-type wave counts have 9 places instead of 8 (checked: with the old version string and 8 places 4284278842 comes back).
 * Its `bodies.startClearM`: re-pinned (was 4211913423) only because it changes `balance.version` (checked: with the old version
 * string 4211913423 comes back).
 * Story 15.3: re-pinned (was 1696709354) only because the Looter's numbers change `balance.version` and the four per-type wave
 * counts have 10 places instead of 9 (checked: with the old version string and 9 places 1696709354 comes back).
 * Its review: re-pinned (was 1409613179) only because three of its numbers moved into the balance JSON, which changes
 * `balance.version` (checked: with the old version string 1409613179 comes back).
 * Story 15.4: re-pinned (was 1977449720) only because the Stalker's numbers change `balance.version` and the four per-type wave
 * counts have 11 places instead of 10 (checked: with the old version string and 10 places 1977449720 comes back).
 * Its review: re-pinned (was 4084306514) only because its windup of 0.6 s instead of 0.55 s changes `balance.version` (checked the same way:
 * 1977449720 comes back).
 * Story 15.5: re-pinned (was 582302106) only because the Firefighter's numbers and `bots.json` (`coldM`, `coldBackM`) change
 * `balance.version` and the four per-type wave counts have 12 places instead of 11 (checked on the merge with 15.4: with master's
 * version string and 11 places 582302106 comes back).
 * Story 15.6: re-pinned (was 1179533882) only because the Lineman's numbers and `bots.json › linemanM` change `balance.version` and the
 * four per-type wave counts have 13 places instead of 12 (checked on the merge with 15.4 and 15.5: with master's version string and
 * 12 places 1179533882 comes back).
 * Story 15.7: re-pinned (was 1396523729) only because the Grabber's numbers change `balance.version` and the four per-type wave
 * counts have 14 places instead of 13 (checked on the merge with 15.4 to 15.6: with master's version string and 13 places
 * 1396523729 comes back).
 * Its review: re-pinned (was 481590980) only because `grab.viewSlackS` and `viewDrift` change `balance.version` (checked: without the two
 * in the version 481590980 comes back). Its re-review: `grab.viewLateS` too (was 1183062659; checked the same way).
 * Story 15.8: re-pinned (was 2295395964) only because the Chained's numbers change `balance.version` and the four per-type wave
 * counts have 15 places instead of 14 (checked: with master's version string and 14 places 2295395964 comes back). Its review:
 * re-pinned (was 1473131908) only for `tie.fileNearM` in that version (checked: with the version before 1473131908 comes back).
 * Its part B: re-pinned (was 314969581) only for the dog's numbers in that version and a 16th place (checked: without them 314969581 comes back).
 * Story 16.4: re-pinned (was 2187501549) only because the TV's numbers (`controls.json › tv`) change `balance.version` (checked: without
 * them in the version 2187501549 comes back). Its review: re-pinned (was 321197478) only for more of those numbers (checked the same way).
 * Story 16.5: re-pinned (was 3155549059) only for ten more numbers there (checked: with the files before them 3155549059 comes back).
 * Its review: re-pinned (was 3186720969) only for `slowFps` and `fastFps` there (checked the same way).
 * Its re-review: re-pinned (was 4275957006) only for `evenFps` and `evenMs` there (checked the same way).
 * Story 16.7: re-pinned (was 2808503807) only because `controls.json › build.nearReachM`, `nearKeepM`, `tv.handGlideS`,
 * `handShowMs` and `handTvLagMaxMs` change `balance.version` (checked: without them 2808503807 comes back).
 * Wide-body steering: re-pinned (was 4034404209) only because `zombies.json › pathing.wideWedgeS`, `wideBackS`, `wideGiveWayM`
 * and `wideBackTries` change `balance.version` and the wedge records join `progressHash` (checked: without both 4034404209 comes back, with the rule on).
 * Story 17.1: re-pinned (was 406767955) only because `controls.json › pad` (the controller's dead zones, fire threshold and
 * rumble; read by the client only) changes `balance.version` (checked: without it 406767955 comes back).
 * Story 17.1 follow-up: re-pinned (was 3507199046) only because `controls.json › pad.triggerRelease` (client only) changes
 * `balance.version` (checked: without it 3507199046 comes back).
 * Story 17.2: re-pinned (was 4280750095) only because `controls.json › pad.menu` and `pad.build` (the menus' repeat, stick and
 * guard numbers, the controller's building reach and waits; read by the client only) change `balance.version` (checked: with
 * the two blocks removed from the file AND from the schema, whose defaults would fill them in, 4280750095 comes back).
 * Story 17.3: re-pinned (was 1362768179 after 17.2; 4280750095 → 1379698881 → 2588844286 on its own branch) only because
 * `controls.json › tvSeats` (the TV's seat waits and the Results guard; read by the client only) changes `balance.version`
 * (the schema's defaults carry the block, so the JSON block alone does not move it).
 * Story 17.7: re-pinned (was 1869452903 after 17.3; 3374639452 on its own branch) only because `controls.json › pad.touch`
 * (the phone keyboard's height threshold; read by the client only) changes `balance.version`.
 * Story 17.5b: re-pinned again (was 1412423319) only because `controls.json › tvSeats` gained `cardGuardS`,
 * `linkRenewals` and `claimRenewals` (the TV seat card's guard and how often a sign-in code renews; client only).
 * Story 17.6: re-pinned (was 303585870 after 17.5b) only because nine `controls.json` numbers left with the phone
 * controllers (`tv.playOutS`, `playOutRate`, `playOutMaxS`, `playOutMarginInputs`, `playOutMarginFullS`, `handShowMs`,
 * `handTvLagMaxMs`, and `build.nearReachM`, `nearKeepM`; read by the client only), which changes `balance.version`
 * (checked: with the two files as they were, 303585870 comes back).
 */
const GOLDEN_DIGEST = 558306779;
