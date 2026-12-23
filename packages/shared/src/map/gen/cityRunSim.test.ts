import { describe, expect, it } from "vitest";
import { runHeadless } from "../../bots/headlessRun";
import { loadBalance } from "../../config/balance";
import { TICK_RATE_HZ } from "../../config/constants";
import { worldDigest } from "../../core/worldSnapshot";
import { replayRun, type InputLog } from "../../replay/inputLog";
import { pickCity } from "./pickCity";

/** Story 11.5: whole bot runs on generated cities (`tools/sims/cityRuns.ts` runs 8 seeds; two here keep the gate fast). */
const balance = loadBalance();

describe("Story 11.5: a full run on a random city", () => {
  for (const seed of [1, 4]) {
    it(`seed ${seed}: ten waves, the Behemoth, the vote and the helicopter`, () => {
      const city = pickCity(seed, balance);
      const seen = new Set<string>();
      let kills = 0;
      const r = runHeadless({
        balance, seed, players: 2, map: city.map, god: true, maxTicks: 60 * 60 * TICK_RATE_HZ,
        setup: (w) => {
          w.events.subscribe((e) => {
            seen.add(e.type);
            if (e.type === "zombie.killed") kills++;
          });
        },
      });
      expect(r.ending).toBe("extracted");
      expect(r.wavesCleared).toBe(10);
      expect(kills).toBeGreaterThan(200);
      for (const t of ["boss.arrived", "run.lifted"]) expect(seen.has(t), t).toBe(true);
    });
  }

  it("the input log of a city run replays to the same digest", () => {
    const city = pickCity(2, balance);
    const log: InputLog = { seed: 2, players: 2, endTick: 0, commands: [], citySeed: city.citySeed };
    let digest = 0;
    const r = runHeadless({ balance, seed: 2, players: 2, map: city.map, maxTicks: 90 * TICK_RATE_HZ, record: log, onEnd: (w) => void (digest = worldDigest(w)) });
    expect(r.ticks).toBeGreaterThan(1000);
    expect(log.commands.length).toBeGreaterThan(500);
    const w = replayRun(balance, log);
    expect(w.map.version).toBe(city.map.version);
    expect(worldDigest(w)).toBe(digest);
    expect(w.players.size).toBe(2);
  });
});
