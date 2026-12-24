import { describe, expect, it } from "vitest";
import { loadBalance } from "../config/balance";
import { milestonePartKey } from "../config/milestones";
import { TICK_DT_S } from "../config/constants";
import { createWorld, step, type World } from "../core/world";
import { EVENT_KINDS } from "../events/eventState";
import { DOWNTOWN_MAP } from "../map/downtown";
import { addPlayer } from "../player/player";
import { startBuild, startWave } from "../run/runStateMachine";
import { TWIST_KINDS, twistOfWave } from "../twists/twistState";
import { waveSize } from "../waves/waveDirector";
import { NIGHTMARE_KEY, difficultyMask, difficultyOf, difficultyRefusal, difficultyUnlocks, openDifficulty } from "./difficulty";
import { levelKillPay, payKill } from "../economy/economy";
import { spawnZombie } from "../zombies/zombiePool";
import { runSupplies } from "./supplies";

/** Story 14.2: the difficulty levels (designer 2026-12-23: Hard +25 %, 4 twists, × 1.5; Nightmare +50 %, 6, × 2). */
const balance = loadBalance();
const PART = milestonePartKey("m2");

function run(level: number, seed: number, players = 2): World {
  const w = createWorld({ balance, seed, map: DOWNTOWN_MAP });
  w.run.difficulty = level;
  for (let i = 0; i < players; i++) addPlayer(w, `p${i}`, 24 + i, 16);
  startBuild(w);
  step(w, TICK_DT_S);
  return w;
}

describe("Story 14.2: which levels are open", () => {
  it("Normal always; Hard once someone has extracted; Nightmare once someone has extracted on Hard", () => {
    expect(difficultyMask([])).toBe(0b001);
    expect(difficultyMask([{ districts: [], cosmetics: [] }, { districts: ["district_2"], cosmetics: [PART] }])).toBe(0b011);
    expect(difficultyMask([{ districts: [NIGHTMARE_KEY], cosmetics: [PART] }])).toBe(0b111);
  });

  it("only the host picks, only an open level; a lost level goes down to the hardest open one", () => {
    expect(difficultyRefusal(1, 0b011, false)).toBe("not_host");
    expect(difficultyRefusal(1, 0b001, true)).toBe("locked");
    expect(difficultyRefusal(3, 0b111, true)).toBe("unknown");
    expect(difficultyRefusal(2, 0b111, true)).toBeNull();
    expect([openDifficulty(2, 0b111), openDifficulty(2, 0b011), openDifficulty(2, 0b001), openDifficulty(0, 1)]).toEqual([2, 1, 0, 0]);
  });

  it("what an extraction opens, said once", () => {
    const has = new Set([PART]);
    expect(difficultyUnlocks(0, new Set(), [])).toEqual({ keys: [], lines: [{ id: "level:hard", name: "Hard" }] });
    expect(difficultyUnlocks(0, has, [])).toEqual({ keys: [], lines: [] });
    expect(difficultyUnlocks(1, has, [])).toEqual({ keys: [NIGHTMARE_KEY], lines: [{ id: NIGHTMARE_KEY, name: "Nightmare" }] });
    expect(difficultyUnlocks(2, has, [NIGHTMARE_KEY])).toEqual({ keys: [], lines: [] });
  });
});

describe("Story 14.2: the wave size", () => {
  it("× 1, × 1.25, × 1.5 in every wave, endless too; the alive cap, the mix and the zombies' HP stay", () => {
    for (const [level, mult] of [[0, 1], [1, 1.25], [2, 1.5]] as const) {
      for (const n of [1, 2, 9, 12]) {
        const w = run(level, 5);
        w.twists.byWave.fill(0);
        w.run.endless = n > 10;
        w.waves.number = n - 1;
        startWave(w);
        expect(w.waves.size, `level ${level} wave ${n}`).toBe(Math.round(waveSize(balance, n, 2, n > 10) * mult));
        expect(w.waves.queued + w.zombies.aliveCount).toBe(w.waves.size); // Story 15.2: the wave's Sleepers lie there already
        expect(w.waves.hpMult).toBe(1);
        expect(w.balance.waves.maxAlive).toBe(balance.waves.maxAlive);
      }
    }
    expect(difficultyOf(balance, 9)).toBe(balance.waves.difficulty[0]); // an unknown level plays as Normal
  });
});

describe("Story 14.2: the twists", () => {
  it("300 seeds: 3 / 4 / 6 twists, always wave 6; Nightmare one on every wave 3–8, never the same twice in a row, Double event at most once", () => {
    let hardRepeats = 0;
    for (const [level, count] of [[0, 3], [1, 4], [2, 6]] as const) {
      for (let seed = 1; seed <= 300; seed++) {
        const w = run(level, seed, 1);
        const waves = Array.from(w.twists.byWave, (_, i) => i).filter((i) => w.twists.byWave[i] !== 0);
        const kinds = waves.map((n) => twistOfWave(w.twists, n));
        expect(waves, `level ${level} seed ${seed}`).toHaveLength(count);
        expect(waves).toContain(6);
        if (level === 2) expect(waves).toEqual([3, 4, 5, 6, 7, 8]);
        for (let i = 1; i < kinds.length; i++) expect(kinds[i], `level ${level} seed ${seed}`).not.toBe(kinds[i - 1]);
        expect(kinds.filter((k) => k === "double_event").length).toBeLessThanOrEqual(1);
        for (const k of TWIST_KINDS) expect(kinds.filter((x) => x === k).length).toBeLessThanOrEqual(2);
        if (level === 1 && new Set(kinds).size < count) hardRepeats++;
        const entries = w.special.schedule.slice(0, w.special.count);
        expect(new Set(entries.map((e) => e.kind)).size).toBe(entries.length); // no event kind twice in a run
        waves.forEach((n, i) => {
          const names = entries.filter((e) => e.wave === n).map((e) => EVENT_KINDS[e.kind]);
          if (kinds[i] === "fog") expect(names).not.toContain("power_failure");
          if (kinds[i] === "double_event") expect(names).toHaveLength(2);
        });
      }
    }
    expect(hardRepeats).toBeLessThan(150); // Hard normally has all four kinds
  });

  it("the same seed on another level keeps its scheduled events, decay and streams", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const [a, b] = [run(0, seed, 1), run(2, seed, 1)];
      expect(b.decay.variants).toEqual(a.decay.variants);
      expect(b.streams.spawns).toEqual(a.streams.spawns);
    }
  });
});

describe("Story 14.2: kill money (KM-A)", () => {
  it("over a wave's worth of slots each type pays 1 / the zombie multiplier, in whole dollars; Brutes and Normal pay in full", () => {
    for (const [level, mult] of [[0, 1], [1, 1.25], [2, 1.5]] as const) {
      const w = createWorld({ balance, seed: 3, map: DOWNTOWN_MAP });
      w.run.difficulty = level;
      for (const type of ["walker", "crawler", "runner", "spitter", "bloater", "brute"] as const) {
        const reward = balance.zombies.types[type]?.reward as number;
        const ids = Array.from({ length: 20 }, () => spawnZombie(w, type, 24, 16));
        for (const amount of [reward, Math.floor(reward / 2)]) {
          for (const id of ids) expect(Number.isInteger(levelKillPay(w, id, amount))).toBe(true);
          const total = ids.reduce((a, id) => a + levelKillPay(w, id, amount), 0);
          expect(Math.abs(total - (20 * amount) / (type === "brute" ? 1 : mult)), `level ${level} ${type} ${amount}`).toBeLessThan(1);
        }
      }
    }
  });

  it("the killer's wallet really gets the level's pay", () => {
    const w = createWorld({ balance, seed: 3, map: DOWNTOWN_MAP });
    const p = addPlayer(w, "p0", 24, 16);
    w.run.difficulty = 2;
    const before = p.wallet;
    for (let i = 0; i < 30; i++) payKill(w, spawnZombie(w, "walker", 24, 16), "p0", 1);
    expect(Math.abs(p.wallet - before - 40)).toBeLessThanOrEqual(1); // 30 × $2 / 1.5
  });
});

describe("Story 14.2: Supplies", () => {
  const rec = { wavesIn: 10, endlessWavesIn: 0, bossesIn: 1, endlessBossesIn: 0 };
  it("× 1.5 and × 2 of every line, then the rookie doubling; a loss is multiplied too; Normal has no bonus line", () => {
    expect(runSupplies(rec, "extracted", 1e9).total).toBe(250);
    expect(runSupplies(rec, "extracted", 1e9)).not.toHaveProperty("levelBonus");
    expect(runSupplies(rec, "extracted", 1e9, undefined, 1.5)).toMatchObject({ waves: 100, levelBonus: 125, total: 375 });
    expect(runSupplies(rec, "extracted", 1e9, undefined, 2)).toMatchObject({ levelBonus: 250, total: 500 });
    expect(runSupplies(rec, "extracted", 0, undefined, 1.5)).toMatchObject({ rookie: true, levelBonus: 125, total: 750 });
    expect(runSupplies({ ...rec, wavesIn: 3, bossesIn: 0 }, "wiped", 1e9, undefined, 1.5).total).toBe(45);
  });
});
