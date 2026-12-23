import { describe, expect, it } from "vitest";
import { loadBalance } from "../../config/balance";
import { createWorld } from "../../core/world";
import { applyDecayStage } from "../../decay/applyDecayStage";
import { addPlayer } from "../../player/player";
import { EVENT_KINDS, EVENT_PHASE } from "../../events/eventState";
import { ZOMBIE_STATE } from "../../zombies/zombieTypes";
import { tickN } from "../../events/testEvents";
import { spawnJitterFor, jitteredSpawn } from "../../waves/waveDirector";
import { isSpawnBuried } from "../../waves/spawnPick";
import type { DistrictMap } from "../districtMap";
import { cityCases } from "./checkCity";
import { pickCity } from "./pickCity";

const balance = loadBalance();
const log = (m: string): void => (globalThis as unknown as { console: { info(m: string): void } }).console.info(m);

describe("Story 11.2: the events and spawns work on generated cities (6.8's and 4.7's rules)", () => {
  const cities: DistrictMap[] = [];
  for (let seed = 1; cities.length < 6; seed++) cities.push(pickCity(seed, balance).map);

  cities.forEach((map, ci) => {
    it(`city ${ci + 1}: every open spawn's whole jitter area is free at every layout, for every zombie type`, () => {
      const lo = { x: 0, y: 0 };
      const hi = { x: 0, y: 0 };
      const radii = [...new Set(Object.values(balance.zombies.types).map((t) => t.radiusM))];
      const w = createWorld({ balance, seed: 1, map });
      let checked = 0;
      for (const { stage, mask } of cityCases(map)) {
        applyDecayStage(w, stage, mask);
        map.spawnPoints.forEach((sp, i) => {
          if (sp.minStage > stage || isSpawnBuried(w, i)) return;
          for (const rz of radii) {
            const j = spawnJitterFor(balance, rz);
            jitteredSpawn(w, sp, -j, rz, lo);
            jitteredSpawn(w, sp, j, rz, hi);
            const hit = w.obstacles.solids.find((s) => Math.min(lo.x, hi.x) - rz < s.maxX - 1e-9 && Math.max(lo.x, hi.x) + rz > s.minX + 1e-9 && Math.min(lo.y, hi.y) - rz < s.maxY - 1e-9 && Math.max(lo.y, hi.y) + rz > s.minY + 1e-9);
            expect(hit?.name, `${sp.name} r ${rz} stage ${stage}`).toBeUndefined();
            checked++;
          }
        });
      }
      expect(checked).toBeGreaterThan(500);
    });

    it(`city ${ci + 1}: a 30-Runner stampede runs every lane at stages 1 and 4 and ends`, () => {
      let exited = 0;
      let spawned = 0;
      const last = cityCases(map).at(-1)!;
      for (const { stage, mask } of [{ stage: 1, mask: 0 }, last]) {
        for (let li = 0; li < map.stampedeLanes.length; li++) {
          const w = createWorld({ balance, seed: 7 + li, map });
          applyDecayStage(w, stage, mask);
          for (let i = 0; i < 4; i++) addPlayer(w, `p${i}`, 34 + i, 35);
          w.debug.godMode = true;
          w.run.phase = "wave";
          w.waves.number = 3;
          w.waves.size = 100;
          w.waves.paused = true;
          w.special.scheduled = true;
          Object.assign(w.special.extra, { kind: EVENT_KINDS.indexOf("stampede"), wave: 3, startFraction: 0 });
          tickN(w, 1);
          expect(w.special.active.phase).toBe(EVENT_PHASE.WARNING);
          w.special.active.lane = li;
          for (let t = 0; t < 20 * 20 && w.special.active.kind !== -1; t++) tickN(w, 1);
          expect(w.special.active.kind).toBe(-1);
          const z = w.zombies;
          for (let k = 0; k < z.aliveCount; k++) expect(z.state[z.aliveIds[k]!]).not.toBe(ZOMBIE_STATE.STAMPEDE);
          expect(w.special.log.stampedeExited + w.special.log.stampedeConverted).toBe(w.special.log.stampedeSpawned);
          exited += w.special.log.stampedeExited;
          spawned += w.special.log.stampedeSpawned;
        }
      }
      expect(spawned).toBeGreaterThan(100);
      log(`[city stampede] city ${ci + 1}: ${exited}/${spawned} ran the whole lane`);
    });

    it(`city ${ci + 1}: the gas leak hisses at the city's own station and blows between its pumps (Stories 11.3, 11.4)`, () => {
      const w = createWorld({ balance, seed: 9, map });
      applyDecayStage(w, 2, 0);
      addPlayer(w, "p0", map.widthM / 2, map.heightM / 2);
      w.debug.godMode = true;
      w.run.phase = "wave";
      w.waves.number = 3;
      w.waves.size = 100;
      w.waves.paused = true;
      w.special.scheduled = true;
      Object.assign(w.special.extra, { kind: EVENT_KINDS.indexOf("gas_leak"), wave: 3, startFraction: 0 });
      let booms = 0;
      w.events.subscribe((e) => {
        if (e.type === "explosion.happened") booms++;
      });
      tickN(w, 1);
      const at = { x: w.special.active.x, y: w.special.active.y };
      expect(w.special.active.phase).toBe(EVENT_PHASE.HISS);
      const zone = map.hazards.find((h) => h.kind === "gas_leak")!;
      expect(at.x).toBeCloseTo((zone.minX + zone.maxX) / 2, 6);
      expect(at.y).toBeCloseTo((zone.minY + zone.maxY) / 2, 6);
      // the tank stands free, with a pump close by: the art draws it on the forecourt
      expect(w.obstacles.solids.some((b) => at.x > b.minX && at.x < b.maxX && at.y > b.minY && at.y < b.maxY)).toBe(false);
      expect(map.solids.some((b) => b.name.startsWith("gas_pump") && Math.hypot((b.minX + b.maxX) / 2 - at.x, (b.minY + b.maxY) / 2 - at.y) < 6)).toBe(true);
      tickN(w, Math.round(balance.events.gasLeak.hissS * 20) + 5);
      expect(w.special.log.gasBooms).toBe(1);
      expect(booms).toBeGreaterThanOrEqual(1);
      expect(w.special.active.kind).toBe(-1);
    });
  });
});
