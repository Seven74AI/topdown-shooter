/** Story 15.2 T1: the still bodies: where they lie, on every map, and when an empty place gets one again. */
import { describe, expect, it } from "vitest";
import { loadBalance } from "../config/balance";
import { TICK_DT_S, VIEW_HEIGHT_M, VIEW_WIDTH_M } from "../config/constants";
import { createWorld, step, type World } from "../core/world";
import { fireRecordOf, legalDecayMasks } from "../decay/decayState";
import type { DistrictMap } from "../map/districtMap";
import { DOWNTOWN_MAP } from "../map/downtown";
import { generateCity } from "../map/gen/generateCity";
import { createObstacles } from "../map/obstacles";
import { addPlayer } from "../player/player";
import { teamSpawnPoint } from "../player/spawn";
import { skipWave, startBuild, startWave } from "../run/runStateMachine";
import { inMainRegion } from "../buildings/pathOpen";
import { captureRunSave } from "../save/runSave";
import { restoreRunSave } from "../save/restore";
import { snapshotWorld } from "../core/worldSnapshot";
import { ensureBodies, fullMask, hasBody, placeAt, refillBodies, setBody } from "./bodies";

const balance = loadBalance();
const cfg = balance.waves.bodies;
const at = (map: DistrictMap, seed: number): World => {
  const w = createWorld({ balance, seed, map });
  ensureBodies(w);
  return w;
};
const list = (w: World) => Array.from({ length: w.bodies.count }, (_, i) => [w.bodies.x[i], w.bodies.y[i], w.bodies.rot[i], w.bodies.look[i]] as [number, number, number, number]);

/** Everything the placement promises, checked against the real obstacle lists of every stage and the variants given. */
function checkPlaces(w: World, masks: readonly number[]): void {
  const { map } = w;
  const spots = list(w);
  for (const [i, [x, y, rot, look]] of spots.entries()) {
    expect(Math.min(x, y, map.widthM - x, map.heightM - y)).toBeGreaterThanOrEqual(cfg.clearM);
    expect(Math.abs(rot)).toBeLessThanOrEqual(Math.PI);
    expect([0, 1]).toContain(look);
    for (const [a, b] of spots.slice(0, i)) expect(Math.hypot(a - x, b - y)).toBeGreaterThanOrEqual(cfg.apartM);
    for (const p of map.spawnPoints) expect(Math.hypot(p.x - x, p.y - y)).toBeGreaterThanOrEqual(cfg.spawnClearM);
    for (let slot = 0; slot < 4; slot++) {
      const p = teamSpawnPoint(w, slot, { x: 0, y: 0 });
      expect(Math.hypot(p.x - x, p.y - y), `player start ${slot}`).toBeGreaterThanOrEqual(6); // designer 2026-12-24, "A"
    }
    for (const m of map.decay) {
      if (m.action !== "ignite") continue;
      const f = fireRecordOf(m, 0, balance.decay.fire.radiusM);
      expect(Math.hypot(f.x - x, f.y - y)).toBeGreaterThanOrEqual(f.radiusM + cfg.clearM);
    }
  }
  for (const mask of masks) {
    for (let stage = 1; stage <= 5; stage++) {
      const solids = createObstacles(map, stage, mask).solids;
      for (const [x, y] of spots) for (const b of solids) expect(Math.hypot(Math.max(b.minX - x, 0, x - b.maxX), Math.max(b.minY - y, 0, y - b.maxY)), `${b.name}, stage ${stage}`).toBeGreaterThanOrEqual(cfg.clearM);
    }
  }
}

describe("Story 15.2 T1: the places", () => {
  it("Downtown: 12 for every one of 200 seeds, clear of every stage, the Ruins included, with every variant", () => {
    const masks = legalDecayMasks(DOWNTOWN_MAP, { gameplayOnly: true });
    expect(masks.length).toBeGreaterThan(100);
    const union = masks.filter((_, i) => i % 9 === 0);
    for (let seed = 1; seed <= 200; seed++) {
      const w = at(DOWNTOWN_MAP, seed);
      expect(w.bodies.count, `seed ${seed}`).toBe(12);
      checkPlaces(w, seed <= 8 ? union : []);
    }
  });

  it.each([0, 50, 100, 150])("random cities %i to +49: 12 places each, clear of every stage and reachable", (from) => {
    let cities = 0;
    for (let s = from; cities < 50; s++) {
      const map = generateCity(1000 + s * 97);
      if (map === null) continue;
      cities++;
      const w = at(map, s);
      expect(w.bodies.count, `city ${s}`).toBe(12);
      checkPlaces(w, [w.decay.variants]);
      for (const [x, y] of list(w)) expect(inMainRegion(w, Math.round(x * 2), Math.round(y * 2)), `city ${s}: ${x}, ${y}`).toBe(true);
    }
  });

  it("the same seed gives the same places, another seed others; both looks and all directions come up", () => {
    expect(list(at(DOWNTOWN_MAP, 7))).toEqual(list(at(DOWNTOWN_MAP, 7)));
    expect(list(at(DOWNTOWN_MAP, 7))).not.toEqual(list(at(DOWNTOWN_MAP, 8)));
    const all = Array.from({ length: 50 }, (_, i) => list(at(DOWNTOWN_MAP, i))).flat();
    const share = all.filter((b) => b[3] === 1).length / all.length;
    expect(share).toBeGreaterThan(0.4);
    expect(share).toBeLessThan(0.6);
    for (const q of [-2, -1, 0, 1]) expect(all.filter((b) => Math.floor(b[2] / (Math.PI / 2)) === q).length).toBeGreaterThan(80);
  });

  it("no room for 12: as many as fit, no error; none on a map all walls", () => {
    const street = { ...DOWNTOWN_MAP, solids: [{ name: "all", minX: 0, minY: 0, maxX: DOWNTOWN_MAP.widthM, maxY: DOWNTOWN_MAP.heightM - 6 }] } as DistrictMap;
    const few = at(street, 3).bodies;
    expect(few.count).toBeGreaterThan(0);
    expect(few.count).toBeLessThan(12);
    expect(few.mask).toBe(fullMask(few));
    const wall = { ...DOWNTOWN_MAP, solids: [{ name: "all", minX: 0, minY: 0, maxX: DOWNTOWN_MAP.widthM, maxY: DOWNTOWN_MAP.heightM }] } as DistrictMap;
    expect([at(wall, 3).bodies.count, at(wall, 3).bodies.mask]).toEqual([0, 0]);
  });

  it("no seeded draw moves: 100 seeds' streams, events, twists, cast, spawns and shops are the same with and without bodies", () => {
    const none = { ...balance, waves: { ...balance.waves, bodies: { ...cfg, count: 0 } } } as typeof balance;
    const play = (seed: number, b: typeof balance) => {
      const w = createWorld({ balance: b, seed, map: DOWNTOWN_MAP, systems: { zombies: () => {} } });
      addPlayer(w, "p", 35, 35);
      startBuild(w);
      startWave(w);
      for (let t = 0; t < 40; t++) step(w, TICK_DT_S);
      expect(w.zombies.aliveCount).toBeGreaterThan(3);
      return snapshotWorld(w);
    };
    for (let seed = 1; seed <= 100; seed++) expect(play(seed, balance), `seed ${seed}`).toEqual(play(seed, none));
  });
});

describe("Story 15.2 T1: empty places", () => {
  const run = (): World => {
    const w = createWorld({ balance, seed: 5, map: DOWNTOWN_MAP, systems: { zombies: () => {} } });
    addPlayer(w, "p", 35, 35);
    startBuild(w);
    return w;
  };
  it("the run starts with a body at every place, from the first build phase", () => {
    const w = run();
    expect([w.bodies.count, w.bodies.mask]).toEqual([12, 0xfff]);
    expect(placeAt(w.bodies, w.bodies.x[3] as number, w.bodies.y[3] as number)).toBe(3);
    expect(placeAt(w.bodies, 1, 1)).toBe(-1);
  });

  it("an empty place stays empty while it is within half the view + 2 m of any player on both axes, and fills just past it on either", () => {
    const w = run();
    const p = w.players.get("p")!;
    const [x, y] = [w.bodies.x[0] as number, w.bodies.y[0] as number];
    const refilled = (px: number, py: number): boolean => {
      setBody(w.bodies, 0, false);
      expect(w.bodies.mask).toBe(0xffe);
      [p.x, p.y] = [px, py];
      refillBodies(w);
      return hasBody(w.bodies, 0);
    };
    const hx = VIEW_WIDTH_M / 2 + 2;
    const hy = VIEW_HEIGHT_M / 2 + 2;
    expect(refilled(x, y)).toBe(false);
    expect(refilled(x + hx - 0.01, y - hy + 0.01)).toBe(false);
    expect(refilled(x + hx + 0.01, y)).toBe(true);
    expect(refilled(x, y - hy - 0.01)).toBe(true);
    addPlayer(w, "q", x, y);
    expect(refilled(x + hx + 0.01, y)).toBe(false); // the other one still sees it
  });

  it("the state machine fills them at a build start only", () => {
    const w = run();
    const p = w.players.get("p")!;
    const far = [...w.bodies.x].findIndex((x, i) => i < 12 && Math.abs(x - p.x) > VIEW_WIDTH_M / 2 + 3);
    setBody(w.bodies, far, false);
    startWave(w);
    for (let t = 0; t < 20; t++) step(w, TICK_DT_S);
    expect(hasBody(w.bodies, far)).toBe(false);
    skipWave(w);
    expect(hasBody(w.bodies, far)).toBe(true);
  });

  it("a save keeps the empty places; the digest is checked with them", () => {
    const w = run();
    setBody(w.bodies, 4, false);
    const save = JSON.parse(JSON.stringify(captureRunSave(w, [{ seatKey: "guest:x", accountId: null, name: "P", slot: 0, playerId: "p", kills: 0 }], { runId: "r", district: "downtown" })));
    expect(save.world.bodies).toEqual({ mask: 0xfef });
    const back = restoreRunSave(save, { balance, map: DOWNTOWN_MAP });
    expect(back.digestChecked).toBe(true);
    expect(back.world.bodies).toEqual(w.bodies);
  });
});
