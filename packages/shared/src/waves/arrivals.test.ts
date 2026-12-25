/** Story 15.2, choice 4 (designer 2026-12-25, B: "Don't count Sleepers there"): what waits for a share of the wave comes as without Sleepers. */
import { describe, expect, it } from "vitest";
import { bundledBalanceFiles, loadBalance } from "../config/balance";
import { TICK_DT_S } from "../config/constants";
import { createWorld, type World } from "../core/world";
import { updateBoss } from "../boss/behemoth";
import { BOSS_STATE } from "../boss/bossState";
import { triggerPointReached } from "../events/specialEvents";
import type { ScheduleEntry } from "../events/eventState";
import { DOWNTOWN_MAP } from "../map/downtown";
import { addPlayer } from "../player/player";
import { startBuild, startWave } from "../run/runStateMachine";
import { killZombie } from "../zombies/zombiePool";
import { zombieTypeIndex } from "../zombies/zombieTypes";
import { haveCome, laidDown } from "./arrivals";
import { updateWaves } from "./waveDirector";

const balance = loadBalance(bundledBalanceFiles());
const BRUTE = zombieTypeIndex("brute");

function wave(n: number, cast: "sleeper" | "screamer"): World {
  const w = createWorld({ balance, seed: 9, map: DOWNTOWN_MAP });
  w.debug.cast = [{ type: cast, wave: n }];
  for (let i = 0; i < 4; i++) addPlayer(w, `p${i}`, 24 + i, 16).hp = 1e9;
  startBuild(w);
  w.waves.number = n - 1;
  startWave(w);
  return w;
}
const lying = (w: World): number => w.waves.typeSpawned[zombieTypeIndex("sleeper")] as number;
/** Spawns the whole wave, killing what comes at once; calls `each` after every tick. Ticks it took. */
function play(w: World, each: () => void): void {
  for (let t = 0; t < 20 * 600 && w.waves.queued > 0; t++) {
    updateWaves(w);
    w.tick++;
    each();
    const z = w.zombies;
    for (let i = z.aliveCount - 1; i >= 0; i--) if (z.state[z.aliveIds[i] as number] !== 0 || i > 3) killZombie(w, z.aliveIds[i] as number, null, "cheat");
  }
}

describe("a share of the wave has come: laid-down Sleepers don't count", () => {
  it("at the wave's start nothing has, though Sleepers lie there", () => {
    const w = wave(5, "sleeper");
    expect(lying(w)).toBeGreaterThan(2);
    expect(laidDown(w)).toBe(lying(w));
    expect(w.waves.size - w.waves.queued).toBeGreaterThanOrEqual(lying(w));
    expect(haveCome(w, 1)).toBe(w.waves.size - w.waves.queued > lying(w));
  });

  for (const n of [5, 7, 9]) {
    it(`wave ${n}: events, the boss's share and each Brute come after as many arrivals as in a wave without Sleepers`, () => {
      const points = (cast: "sleeper" | "screamer") => {
        const w = wave(n, cast);
        const laid = laidDown(w);
        expect(laid > 0).toBe(cast === "sleeper");
        const came = (): number => w.waves.size - w.waves.queued - laid;
        const at: Record<string, number> = {};
        let brutes = 0;
        play(w, () => {
          for (const f of [0.2, 0.5, 0.6]) if (at[f] === undefined && triggerPointReached(w, { wave: n, startFraction: f } as unknown as ScheduleEntry)) at[f] = came();
          while (brutes < (w.waves.fixedSpawned[BRUTE] as number)) at[`brute ${brutes++}`] = came();
        });
        expect(w.waves.queued, "the whole wave came").toBe(0);
        expect(w.waves.fixedServed).toBe(w.waves.fixedTotal);
        return { at, size: w.waves.size, total: w.waves.fixedTotal };
      };
      const a = points("sleeper");
      const b = points("screamer");
      expect(a.size).toBe(b.size);
      expect(Object.keys(a.at)).toHaveLength(3 + a.total);
      expect(a.at).toEqual(b.at);
    });
  }

  it("a share larger than all that come is there once they all came (no event or Brute waits for ever)", () => {
    const w = wave(5, "sleeper");
    play(w, () => {});
    expect(haveCome(w, w.waves.size)).toBe(true);
    w.waves.queued = 1;
    expect(haveCome(w, w.waves.size)).toBe(false);
  });

  it("the Behemoth comes at half of those that come, as many as without Sleepers", () => {
    const at = (cast: "sleeper" | "screamer"): number => {
      const w = wave(5, cast);
      w.debug.bossWaves = [5];
      let came = -1;
      play(w, () => {
        updateBoss(w, TICK_DT_S);
        if (came < 0 && w.boss.state !== BOSS_STATE.NONE) came = w.waves.size - w.waves.queued - laidDown(w);
      });
      expect(came).toBeGreaterThanOrEqual(Math.round(w.waves.size * balance.boss.arriveAtFraction));
      return came;
    };
    expect(at("sleeper")).toBe(at("screamer"));
  });

  it("fixed zombies due at the wave's very end still come: they get the last places among those that walk in", () => {
    const w = wave(7, "sleeper");
    expect(w.waves.fixedTotal).toBe(2);
    w.waves.fixedAtList[0] = w.waves.size - 2;
    w.waves.fixedAtList[1] = w.waves.size - 1;
    play(w, () => {});
    expect([w.waves.queued, w.waves.fixedServed, w.waves.fixedSpawned[BRUTE]]).toEqual([0, 2, 2]);
  });

  it("a dev wave mix lays none down: its Sleepers count as they come", () => {
    const w = createWorld({ balance, seed: 9, map: DOWNTOWN_MAP });
    w.debug.waveMix = ["sleeper"];
    addPlayer(w, "p0", 24, 16).hp = 1e9;
    startBuild(w);
    startWave(w);
    for (let i = 0; i < 200; i++) updateWaves(w);
    expect(lying(w)).toBeGreaterThan(0);
    expect(laidDown(w)).toBe(0);
  });
});
