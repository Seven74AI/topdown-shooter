import { describe, expect, it } from "vitest";
import { headlessRunSteps, runHeadless } from "../../bots/headlessRun";
import { loadBalance } from "../../config/balance";
import { TICK_RATE_HZ } from "../../config/constants";
import { worldDigest } from "../../core/worldSnapshot";
import { replayRun, type InputLog } from "../../replay/inputLog";
import { pickCity } from "./pickCity";

/** Story 11.5: whole bot runs on generated cities (`tools/sims/cityRuns.ts` runs 8 seeds; two here keep the gate fast). */
const balance = loadBalance();

describe("Story 11.5: a full run on a random city", () => {
  // One run is over 20 s on a CI shard: played in parts, each resumes it (docs/ci.md, E8-A8); the last one asserts.
  const PARTS = [6, 8, 9, 10] as const;
  for (const seed of [1, 4]) {
    describe(`seed ${seed}`, () => {
      const seen = new Set<string>();
      let kills = 0;
      let run: ReturnType<typeof headlessRunSteps> | null = null;
      for (const upTo of PARTS)
        it(`plays on until wave ${upTo} is cleared`, () => {
          run ??= headlessRunSteps({
            balance, seed, players: 2, map: pickCity(seed, balance).map, god: true, maxTicks: 60 * 60 * TICK_RATE_HZ,
            setup: (w) => {
              w.events.subscribe((e) => {
                seen.add(e.type);
                if (e.type === "zombie.killed") kills++;
              });
            },
          });
          for (;;) {
            const r = run.next();
            if (r.done) throw new Error(`the run ended before wave ${upTo} was cleared: ${r.value.ending}, ${r.value.wavesCleared} cleared`);
            if (r.value === upTo) return;
          }
        });
      it("ten waves, the Behemoth, the vote and the helicopter", () => {
        const end = (run as NonNullable<typeof run>).next();
        if (!end.done) throw new Error(`it went on to wave ${end.value}`);
        const r = end.value;
        expect(r.ending).toBe("extracted");
        expect(r.wavesCleared).toBe(10);
        expect(kills).toBeGreaterThan(200);
        for (const t of ["boss.arrived", "run.lifted"]) expect(seen.has(t), t).toBe(true);
      });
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
