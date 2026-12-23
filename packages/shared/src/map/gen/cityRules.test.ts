import { describe, expect, it } from "vitest";
import { loadBalance } from "../../config/balance";
import { FLOW_CELL_M } from "../../config/constants";
import { districtRules } from "../../config/districtRules";
import { createWorld, type World } from "../../core/world";
import { applyDecayStage } from "../../decay/applyDecayStage";
import { changeDecayStage } from "../../decay/decaySystem";
import { addBuildingAt, buildingStats, placementError } from "../../buildings/buildings";
import { beginExtract, evacPadPoint, updateExtract } from "../../run/extract";
import { addPlayer } from "../../player/player";
import { teamSpawnPoint } from "../../player/spawn";
import { SPAWN_STATE, pickSpawnPoint, spawnPointStates } from "../../waves/spawnPick";
import { DOWNTOWN_MAP } from "../downtown";
import type { DecayMutation, DistrictMap } from "../districtMap";
import { cityCases } from "./checkCity";
import { pickCity } from "./pickCity";

/** Stories 11.3 and 11.5: a random city's own rules (`districts.json`), and decay's "no refund" on it. */
const balance = loadBalance();
const { map } = pickCity(3, balance);
const centre = map.widthM / 2;

function world(m: DistrictMap, stage = 1, mask = 0, players = 4): World {
  const w = createWorld({ balance, seed: 5, map: m, systems: { waves: () => {} } });
  if (stage > 1) applyDecayStage(w, stage, mask);
  const at = { x: 0, y: 0 };
  for (let i = 0; i < players; i++) {
    teamSpawnPoint(w, i, at);
    addPlayer(w, `p${i}`, at.x, at.y).wallet = 10_000;
  }
  return w;
}
const picks = (w: World, n: number): Set<number> => {
  const out = new Set<number>();
  for (let i = 0; i < n; i++) out.add(pickSpawnPoint(w));
  return out;
};

describe("Story 11.5: spawns on 70 × 70 m", () => {
  it("Downtown has no overrides", () => {
    expect(districtRules(world(DOWNTOWN_MAP))).toEqual({});
  });

  it("stage 1: only map-edge spawns, the third nearest the team", () => {
    const w = world(map);
    const used = picks(w, 400);
    const edges = map.spawnPoints.filter((s) => s.minStage === 1);
    expect(used.size).toBe(Math.ceil(edges.length * 0.34));
    const d = (i: number): number => Math.hypot(map.spawnPoints[i]!.x - centre, map.spawnPoints[i]!.y - centre);
    const farthestUsed = Math.max(...[...used].map(d));
    for (const i of used) {
      const s = map.spawnPoints[i]!;
      expect(Math.min(s.x, s.y, 70 - s.x, 70 - s.y)).toBeLessThan(1);
    }
    map.spawnPoints.forEach((s, i) => {
      if (s.minStage === 1 && !used.has(i)) expect(d(i)).toBeGreaterThanOrEqual(farthestUsed - 1e-9);
    });
  });

  it("stage 2+: inside points 15–35 m from the group too, never within 6 m of a player, wherever the group stands", () => {
    const { mask } = cityCases(map).at(-1)!;
    let inside = 0;
    for (const [x, y] of [[centre, centre], [12, centre], [centre, 60]] as const) {
      const w = world(map, 4, mask, 1);
      const p = w.players.get("p0")!;
      p.x = x;
      p.y = y;
      for (const i of picks(w, 300)) {
        const s = map.spawnPoints[i]!;
        const d = Math.hypot(s.x - x, s.y - y);
        expect(d).toBeGreaterThan(6);
        if (s.minStage === 1) continue;
        inside++;
        expect(d).toBeGreaterThanOrEqual(15);
        expect(d).toBeLessThanOrEqual(35);
      }
    }
    expect(inside).toBeGreaterThan(6);
  });

  it("Downtown's spawn states don't depend on the group's distance", () => {
    const w = world(DOWNTOWN_MAP, 3, 0, 1);
    const p = w.players.get("p0")!;
    p.x = 2;
    const s = spawnPointStates(w, new Uint8Array(64));
    DOWNTOWN_MAP.spawnPoints.forEach((sp, i) => {
      if (sp.minStage <= 3 && Math.hypot(sp.x - p.x, sp.y - p.y) > 10) expect(s[i], sp.name).toBe(SPAWN_STATE.OPEN);
    });
  });

  it("a flow-field refresh takes no more ticks than on Downtown", () => {
    const ticks = (m: DistrictMap): number => {
      const w = world(m);
      return Math.ceil((m.widthM * m.heightM) / FLOW_CELL_M ** 2 / (districtRules(w).rebuildCellsPerTick ?? balance.zombies.pathing.rebuildCellsPerTick));
    };
    expect(ticks(map)).toBeLessThanOrEqual(ticks(DOWNTOWN_MAP));
  });
});

describe("Story 11.5: the fly-out horde (designer D3 B)", () => {
  it("comes from the open spawns within 25 m of the pad, at least the nearest 4; Downtown keeps every open one", () => {
    const from = (m: DistrictMap, stage: number, mask: number): Set<string> => {
      const w = world(m, stage, mask);
      w.run.phase = "extract";
      beginExtract(w);
      w.extract.liftedAtTick = w.tick;
      const seen = new Set<string>();
      const known = new Set<number>();
      for (let t = 0; t < 200; t++) {
        w.tick++;
        updateExtract(w);
        for (let k = 0; k < w.zombies.aliveCount; k++) {
          const id = w.zombies.aliveIds[k]!;
          if (known.has(id)) continue;
          known.add(id);
          const s = m.spawnPoints.find((q) => Math.hypot(q.x - w.zombies.x[id]!, q.y - w.zombies.y[id]!) < 0.8);
          if (s) seen.add(s.name);
        }
      }
      return seen;
    };
    const { mask } = cityCases(map).at(-1)!;
    const pad = evacPadPoint(map, { x: 0, y: 0 });
    const used = [...from(map, 5, mask)].map((n) => map.spawnPoints.find((s) => s.name === n)!);
    expect(used.length).toBeGreaterThanOrEqual(4);
    const far = used.filter((s) => Math.hypot(s.x - pad.x, s.y - pad.y) > 25);
    expect(used.length - far.length >= 4 ? far.length : 0).toBe(0);
    // At stage 1 every spawn is at the edge (≥ 34 m): the nearest 4.
    expect(from(map, 1, 0).size).toBe(4);
    expect(from(DOWNTOWN_MAP, 1, 0).size).toBe(9);
  });
});

describe("Story 11.3: decay on a random city", () => {
  it("a barricade under a falling alley is destroyed with no refund (Story 12.4)", () => {
    const rubble = map.decay.find((d: DecayMutation) => d.name.startsWith("rubble_alley_"))!;
    const w = world(map, 3, (1 << map.decayVariants.length) - 1);
    w.run.phase = "build";
    const events: string[] = [];
    w.events.subscribe((e) => events.push(e.type));
    addBuildingAt(w, { id: 1, type: "wood_barricade", ownerId: "p0", gx: rubble.minX * 2, gy: rubble.minY * 2, rot: 0, hp: buildingStats(balance, "wood_barricade")!.hp });
    const wallet = w.players.get("p0")!.wallet;
    w.decay.variants = 1 << rubble.variant;
    changeDecayStage(w, 4);
    w.events.flush();
    expect(w.buildings.list).toHaveLength(0);
    expect(events).toContain("building.destroyed");
    expect(w.players.get("p0")!.wallet).toBe(wallet);
  });

  it("wave 1 can build in the start area; a wall that would seal a street end is refused (12.1 on a generated map)", () => {
    const w = world(map);
    w.run.phase = "build";
    expect(placementError(w, "p0", { type: "wood_barricade", gx: 66, gy: 64, rot: 0 })).toBeNull();
    const hp = buildingStats(balance, "wood_barricade")!.hp;
    // A street end walled off: whatever the plan, the last wall across is refused.
    for (const m of [map, pickCity(8, balance).map]) {
      const c = world(m);
      c.run.phase = "build";
      const west = m.bossEntries[0]!;
      for (let k = 0; k < 5; k++) addBuildingAt(c, { id: k + 1, type: "wood_barricade", ownerId: "old", gx: 8, gy: (west.y - 6 + k * 2) * 2, rot: 1, hp });
      expect(placementError(c, "p0", { type: "wood_barricade", gx: 8, gy: (west.y + 4) * 2, rot: 1 })).toBe("seals_path");
    }
  });
});
