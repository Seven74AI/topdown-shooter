import { runHeadless } from "../bots/headlessRun";
import { describe, expect, it } from "vitest";
import { bundledBalanceFiles, loadBalance, withOverrides, type Balance } from "../config/balance";
import { TICK_DT_S } from "../config/constants";
import { createWorld, step, type World } from "../core/world";
import { snapshotWorld } from "../core/worldSnapshot";
import { DOWNTOWN_MAP } from "../map/downtown";
import { addPlayer } from "../player/player";
import { isBossWave } from "../boss/bossState";
import { applyStartWave } from "../run/devStartWave";
import { skipWave, startBuild, startWave } from "../run/runStateMachine";
import { TWIST_KINDS, type TwistKind } from "../twists/twistState";
import { killZombie } from "../zombies/zombiePool";
import { ZOMBIE_TYPES, zombieTypeIndex } from "../zombies/zombieTypes";
import { castAlive, castMask, castPictures, setCastMask, castTypeArriving, createCastState, drawCast, inCast, isCastType, parseDevCast } from "./cast";

/** Story 15.1: the run's special zombies: the draw, when they come, how many, the cap of 6 together. Numbers worked out by hand from the story. */
const balance = loadBalance();
const SCREAMER = zombieTypeIndex("screamer");
const RIOT = zombieTypeIndex("riot");
const FIREFIGHTER = zombieTypeIndex("firefighter"); // Story 15.5
const LINEMAN = zombieTypeIndex("lineman"); // Story 15.6
const GRABBER = zombieTypeIndex("grabber"); // Story 15.7
const BRUTE = zombieTypeIndex("brute");
const SLEEPER = zombieTypeIndex("sleeper"); // Story 15.2: its own numbers are in `zombies/sleeper.test.ts`
const STALKER = zombieTypeIndex("stalker"); // Story 15.4: `zombies/stalker.test.ts`
const CHAINED = zombieTypeIndex("chained"); // Story 15.8
const HUNTERS = [STALKER, GRABBER, CHAINED];
/** 15.1's two, in their waves: what the tables below were worked out for. */
const PAIR = [SCREAMER, -1, RIOT, -1];
const noAi = { zombies: () => {} };

function world(players = 4, seed = 5, b: Balance = balance): World {
  const w = createWorld({ balance: b, seed, map: DOWNTOWN_MAP, systems: noAi });
  w.debug.godMode = true;
  for (let i = 0; i < players; i++) addPlayer(w, `p${i}`, 24 + i, 16);
  startBuild(w);
  step(w, TICK_DT_S);
  return w;
}
/** The start of wave `n`; `twist`: that wave's only twist. */
function atWave(n: number, opts: { players?: number; twist?: TwistKind; difficulty?: 0 | 1 | 2; endless?: boolean; balance?: Balance } = {}): World {
  const w = world(opts.players, 5, opts.balance);
  w.twists.byWave.fill(0);
  if (opts.twist) w.twists.byWave[n] = TWIST_KINDS.indexOf(opts.twist) + 1;
  w.special.count = 0;
  w.run.difficulty = opts.difficulty ?? 0;
  w.run.endless = opts.endless ?? false;
  w.cast.types.set(PAIR);
  w.waves.number = n - 1;
  startWave(w);
  expect(w.waves.number).toBe(n);
  return w;
}
const counts = (w: World) => Object.fromEntries(ZOMBIE_TYPES.map((t, i) => [t, w.waves.typeTarget[i] as number]));
const sum = (w: World) => w.waves.typeTarget.reduce((a, b) => a + b, 0);

/** Only what `drawCast` reads: a pool of any families, without a real balance behind it. */
function drawOf(families: string[][], seed: number): number[] {
  const b = JSON.parse(JSON.stringify(balance)) as Balance;
  (b.waves.cast as unknown as { families: string[][] }).families = families;
  const w = { balance: b, seed, debug: { cast: null }, cast: createCastState() } as unknown as World;
  drawCast(w);
  expect(w.cast.drawn).toBe(true);
  return Array.from(w.cast.types);
}

describe("Story 15.1: the draw (AC 1, 2)", () => {
  it("300 seeds of a pool of two families of one: always the Screamer (wave 4) and the Riot zombie (wave 7), no Hunter, no surprise", () => {
    for (let seed = 1; seed <= 300; seed++) expect(drawOf([["screamer"], [], ["riot"]], seed)).toEqual(PAIR);
  });

  it("300 seeds of a family of two and one of one: the Riot zombie (wave 7), the Screamer or the Sleeper in wave 4 and the other one as the surprise (wave 8), no Hunter", () => {
    let screamers = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const t = drawOf([["screamer", "sleeper"], [], ["riot"]], seed);
      expect([[SCREAMER, -1, RIOT, SLEEPER], [SLEEPER, -1, RIOT, SCREAMER]]).toContainEqual(t);
      if (t[0] === SCREAMER) screamers++;
    }
    expect(screamers).toBeGreaterThan(110);
    expect(screamers).toBeLessThan(190);
    const w = world();
    const [trick, hunter, tank, surprise] = w.cast.types;
    expect(Array.from({ length: 12 }, (_, i) => castTypeArriving(w, i + 1))).toEqual([-1, -1, -1, trick, hunter, -1, tank, surprise, -1, -1, -1, -1]);
    expect(HUNTERS).toContain(hunter); // Stories 15.4 / 15.7 / 15.8: today's pool has three hunters, one of them in wave 5
  });

  it("Story 15.3: 600 seeds of today's pool: wave 4 brings the Screamer, the Sleeper or the Looter, a third each, wave 5 the Stalker (Story 15.4), the Grabber (Story 15.7) or the Chained (Story 15.8), a third each, wave 7 the Riot zombie, (Story 15.5) the Firefighter or (Story 15.6) the Lineman, a third each, wave 8 one of the ones left", () => {
    const three = [SCREAMER, SLEEPER, zombieTypeIndex("looter")];
    const forts = [RIOT, FIREFIGHTER, LINEMAN];
    const tanks = [0, 0, 0];
    const tanksLast = [0, 0, 0];
    const seen = [0, 0, 0];
    const last = [0, 0, 0];
    const hunters = [0, 0, 0];
    const huntersLast = [0, 0, 0];
    for (let seed = 1; seed <= 600; seed++) {
      const [trick, hunter, tank, surprise] = drawOf(balance.waves.cast.families as string[][], seed) as [number, number, number, number];
      expect(HUNTERS).toContain(hunter);
      expect([trick, hunter, tank]).not.toContain(surprise);
      seen[three.indexOf(trick)]!++;
      tanks[forts.indexOf(tank)]!++;
      hunters[HUNTERS.indexOf(hunter)]!++;
      if (forts.includes(surprise)) tanksLast[forts.indexOf(surprise)]!++;
      else if (HUNTERS.includes(surprise)) huntersLast[HUNTERS.indexOf(surprise)]!++;
      else last[three.indexOf(surprise)]!++;
    }
    for (const n of seen) expect(n).toBeGreaterThan(160);
    for (const n of tanks) expect(n).toBeGreaterThan(160);
    for (const n of hunters) expect(n).toBeGreaterThan(160);
    for (const n of [...last, ...tanksLast, ...huntersLast]) expect(n).toBeGreaterThan(45); // about 67 of the 600 each (left over in 2 of 3, then 1 of 6)
    expect([...seen, ...tanks, ...last, ...tanksLast, ...hunters, ...huntersLast].reduce((a, b) => a + b)).toBe(2400);
  });

  it("Story 15.3: one Looter a wave, whatever the players, from its wave to wave 9, and one alive", () => {
    for (const [n, players] of [[4, 1], [4, 4], [8, 1], [9, 4]] as const) {
      const w = world(players);
      w.twists.byWave.fill(0);
      w.cast.types.set([zombieTypeIndex("looter"), -1, RIOT, -1]);
      w.waves.number = n - 1;
      startWave(w);
      expect([counts(w).looter, sum(w)], `wave ${n}, ${players} players`).toEqual([1, w.waves.size]);
    }
    expect(balance.zombies.types.looter!.maxAlive).toBe(1);
  });

  it("Story 15.4: one Stalker in wave 5, two in every later wave to wave 9 and in an endless one, whatever the players, one alive; none in wave 10", () => {
    for (const [n, players, want] of [[4, 4, 0], [5, 1, 1], [5, 4, 1], [6, 1, 2], [6, 4, 2], [9, 4, 2], [10, 4, 0], [11, 1, 2]] as const) {
      const w = world(players);
      w.twists.byWave.fill(0);
      w.cast.types.set([SCREAMER, STALKER, RIOT, -1]);
      w.waves.number = n - 1;
      if (n > 10) w.run.endless = true;
      startWave(w);
      expect([counts(w).stalker, sum(w)], `wave ${n}, ${players} players`).toEqual([want, w.waves.size]);
    }
    expect(balance.zombies.types.stalker!.maxAlive).toBe(1);
  });

  it("a pool of nine: 300 seeds draw one of each family and a surprise that is none of them; every type comes up in both places; the same seed draws the same", () => {
    const names = ZOMBIE_TYPES as unknown as string[];
    names.push("fake");
    try {
      const families = [[0, 1, 2], [3, 4, 5], [6, 7, 8]];
      const ids = families.map((f) => f.map((i) => names[i] as string));
      const bySlot = [new Set<number>(), new Set<number>(), new Set<number>(), new Set<number>()];
      for (let seed = 1; seed <= 300; seed++) {
        const t = drawOf(ids, seed);
        for (let s = 0; s < 3; s++) expect(families[s]).toContain(t[s]);
        expect(new Set(t).size, `seed ${seed}`).toBe(4);
        expect(t[3]).toBeGreaterThanOrEqual(0);
        t.forEach((x, s) => bySlot[s]?.add(x));
        if (seed % 50 === 0) expect(drawOf(ids, seed)).toEqual(t);
      }
      expect(bySlot.map((x) => x.size)).toEqual([3, 3, 3, 9]);
    } finally {
      names.pop();
    }
  });

  it("an empty family leaves its slot empty; a pool of one gives one; the surprise is the one left", () => {
    expect(drawOf([[], ["riot"], []], 3)).toEqual([-1, RIOT, -1, -1]);
    expect(drawOf([[], [], []], 3)).toEqual([-1, -1, -1, -1]);
    const two = drawOf([["screamer", "riot"], [], []], 3);
    expect([two[0], two[3]].sort()).toEqual([SCREAMER, RIOT]);
    expect(two.slice(1, 3)).toEqual([-1, -1]);
  });

  it("drawn once: the late caller, the next builds and waves keep it; a wave started without a build draws it too", () => {
    const w = world();
    w.cast.types.set([RIOT, -1, -1, -1]); // a mark the real draw never makes
    for (let i = 0; i < 3; i++) {
      startWave(w);
      step(w, TICK_DT_S);
      skipWave(w);
      step(w, TICK_DT_S);
    }
    expect(w.waves.number).toBe(3);
    expect(Array.from(w.cast.types)).toEqual([RIOT, -1, -1, -1]);
    const cold = createWorld({ balance, seed: 5, map: DOWNTOWN_MAP, systems: noAi });
    addPlayer(cold, "p0", 24, 16);
    startBuild(cold);
    Object.assign(cold.cast, createCastState());
    startWave(cold);
    expect([cold.cast.drawn, ...cold.cast.types]).toEqual([true, ...world().cast.types]);
    expect([RIOT, FIREFIGHTER, LINEMAN]).toContain(cold.cast.types[2]);
  });

  it("no other stream moves: 100 seeds have the same events, twists, objective, loot, shop and wave 1 with and without the draw", () => {
    const play = (seed: number, draw: boolean) => {
      const w = createWorld({ balance, seed, map: DOWNTOWN_MAP, loot: { salt: 7 }, systems: noAi });
      if (!draw) w.cast.drawn = true;
      for (let i = 0; i < 2; i++) addPlayer(w, `p${i}`, 24 + i, 16);
      startBuild(w);
      step(w, TICK_DT_S);
      startWave(w);
      for (let t = 0; t < 40; t++) step(w, TICK_DT_S);
      expect(w.zombies.aliveCount).toBeGreaterThan(3);
      expect(w.special.count + w.twists.byWave.filter((x) => x > 0).length).toBeGreaterThan(0);
      return { ...(snapshotWorld(w) as object), cast: null };
    };
    for (let seed = 1; seed <= 100; seed++) expect(play(seed, true), `seed ${seed}`).toEqual(play(seed, false));
  });
});

describe("Story 15.1: how many (AC 3, 4)", () => {
  /** Walkers, Runners, Crawlers, Spitters, Bloaters, Screamers, Riot zombies, Brutes at 4, 3, 2, 1 players: the mix's floors and leftovers, then the cast's (rounded down) and the Brutes out of the Walkers. */
  const TABLE: Record<number, number[][]> = {
    4: [[78, 40, 27, 12, 0, 3, 0, 0], [63, 32, 21, 10, 0, 2, 0, 0], [48, 24, 16, 7, 0, 1, 0, 0], [28, 14, 9, 4, 0, 1, 0, 0]],
    5: [[83, 50, 44, 16, 0, 6, 0, 1], [68, 40, 35, 12, 0, 4, 0, 1], [51, 30, 26, 9, 0, 3, 0, 1], [29, 17, 16, 5, 0, 2, 0, 1]],
    6: [[88, 48, 36, 24, 36, 7, 0, 1], [71, 39, 29, 19, 28, 5, 0, 1], [53, 29, 22, 14, 21, 4, 0, 1], [31, 17, 13, 8, 12, 2, 0, 1]],
    7: [[89, 61, 42, 28, 42, 8, 8, 2], [72, 49, 34, 22, 33, 6, 6, 2], [52, 37, 26, 16, 25, 5, 5, 2], [32, 22, 15, 9, 14, 2, 2, 2]],
    8: [[90, 76, 48, 35, 48, 9, 12, 2], [71, 61, 39, 28, 38, 7, 10, 2], [54, 46, 29, 21, 28, 5, 7, 2], [31, 27, 17, 12, 16, 3, 4, 2]],
    9: [[119, 64, 61, 36, 54, 10, 14, 2], [95, 52, 49, 28, 43, 8, 11, 2], [71, 39, 37, 21, 32, 6, 8, 2], [41, 23, 22, 12, 18, 3, 5, 2]],
    10: [[150, 88, 60, 40, 60, 0, 0, 2], [120, 70, 48, 32, 48, 0, 0, 2], [90, 52, 36, 24, 36, 0, 0, 2], [52, 30, 21, 14, 21, 0, 0, 2]],
  };
  const SIZES: Record<number, number[]> = { 4: [160, 128, 96, 56], 5: [200, 160, 120, 70], 6: [240, 192, 144, 84], 7: [280, 224, 168, 98], 8: [320, 256, 192, 112], 9: [360, 288, 216, 126], 10: [400, 320, 240, 140] };

  it("waves 4 to 10 at 4, 3, 2 and 1 players: the exact wave, its size unchanged", () => {
    for (const [n, rows] of Object.entries(TABLE)) {
      rows.forEach(([walker, runner, crawler, spitter, bloater, screamer, riot, brute], i) => {
        const w = atWave(Number(n), { players: 4 - i });
        expect(counts(w), `wave ${n}, ${4 - i} players`).toEqual({ walker, runner, crawler, spitter, bloater, screamer, riot, brute, sleeper: 0, looter: 0, stalker: 0, firefighter: 0, lineman: 0, grabber: 0, chained: 0, chained_dog: 0 });
        expect([w.waves.size, sum(w)]).toEqual([SIZES[Number(n)]?.[i], SIZES[Number(n)]?.[i]]);
      });
    }
  });

  const special = (w: World) => {
    expect(sum(w), `wave ${w.waves.number}`).toBe(w.waves.size);
    return [w.waves.size, w.waves.typeTarget[SCREAMER], w.waves.typeTarget[RIOT]];
  };
  const each = (opts: Parameters<typeof atWave>[1]) => [4, 5, 6, 7, 8, 9, 10].map((n) => special(atWave(n, opts)));

  it("a Sprint wave takes the share from its smaller size (× 0.7); a small one keeps one", () => {
    expect(each({ twist: "sprint" }).slice(0, 5)).toEqual([[112, 2, 0], [140, 4, 0], [168, 5, 0], [196, 5, 5], [224, 6, 8]]);
    expect(each({ twist: "sprint", players: 1 }).slice(0, 5)).toEqual([[39, 1, 0], [49, 1, 0], [59, 1, 0], [69, 2, 2], [78, 2, 3]]);
  });

  it("Hard (× 1.25) and Nightmare (× 1.5): the same shares of the bigger wave, none in wave 10", () => {
    expect(each({ difficulty: 1 })).toEqual([[200, 4, 0], [250, 7, 0], [300, 9, 0], [350, 10, 10], [400, 12, 16], [450, 13, 18], [500, 0, 0]]);
    expect(each({ difficulty: 2 })).toEqual([[240, 4, 0], [300, 9, 0], [360, 10, 0], [420, 12, 12], [480, 14, 19], [540, 16, 21], [600, 0, 0]]);
  });

  it("a Bounty wave: one Brute more, the same cast", () => {
    for (const n of [4, 5, 7]) {
      const w = atWave(n, { twist: "bounty" });
      const row = TABLE[n]?.[0] as number[];
      expect([w.waves.typeTarget[SCREAMER], w.waves.typeTarget[RIOT], w.waves.typeTarget[BRUTE]]).toEqual([row[5], row[6], (row[7] as number) + 1]);
      expect(sum(w)).toBe(SIZES[n]?.[0]);
    }
  });

  /** The rule by hand: size × the twist's 0.7 (rounded), the mix's floors with the leftovers in type order, then the cast and the Brutes out of the Walkers. Columns as TABLE's. */
  it.each([
    ["Sprint, 4 players", { twist: "sprint" }, 4, [112, 140, 168, 196, 224], [[36, 56, 13, 5, 0, 2, 0, 0], [38, 70, 20, 7, 0, 4, 0, 1], [37, 84, 16, 10, 15, 5, 0, 1], [36, 99, 19, 12, 18, 5, 5, 2], [36, 112, 22, 16, 22, 6, 8, 2]]],
    ["Sprint, solo", { twist: "sprint", players: 1 }, 4, [39, 49, 59, 69, 78], [[13, 19, 4, 2, 0, 1, 0, 0], [13, 24, 8, 2, 0, 1, 0, 1], [13, 30, 6, 3, 5, 1, 0, 1], [11, 35, 7, 4, 6, 2, 2, 2], [11, 40, 8, 5, 7, 2, 3, 2]]],
    ["Hard, 4 players", { difficulty: 1 }, 4, [200, 250, 300, 350, 400, 450, 500], [[96, 50, 34, 16, 0, 4, 0, 0], [105, 62, 55, 20, 0, 7, 0, 1], [110, 60, 45, 30, 45, 9, 0, 1], [112, 77, 52, 35, 52, 10, 10, 2], [110, 96, 60, 44, 60, 12, 16, 2], [148, 81, 76, 45, 67, 13, 18, 2], [188, 110, 75, 50, 75, 0, 0, 2]]],
    ["Nightmare, 4 players", { difficulty: 2 }, 4, [240, 300, 360, 420, 480, 540, 600], [[117, 60, 40, 19, 0, 4, 0, 0], [125, 75, 66, 24, 0, 9, 0, 1], [133, 72, 54, 36, 54, 10, 0, 1], [134, 92, 63, 42, 63, 12, 12, 2], [134, 115, 72, 52, 72, 14, 19, 2], [178, 97, 91, 54, 81, 16, 21, 2], [226, 132, 90, 60, 90, 0, 0, 2]]],
    ["Bounty, waves 4 and 5", { twist: "bounty" }, 4, [160, 200], [[77, 40, 27, 12, 0, 3, 0, 1], [82, 50, 44, 16, 0, 6, 0, 2]]],
    ["Bounty, wave 7", { twist: "bounty" }, 7, [280], [[88, 61, 42, 28, 42, 8, 8, 3]]],
  ] as [string, Parameters<typeof atWave>[1], number, number[], number[][]][])("%s: the exact wave, its size unchanged", (_, opts, from, sizes, rows) => {
    rows.forEach((row, i) => {
      const w = atWave(from + i, opts);
      const [walker, runner, crawler, spitter, bloater, screamer, riot, brute] = row;
      expect(counts(w), `wave ${from + i}`).toEqual({ walker, runner, crawler, spitter, bloater, screamer, riot, brute, sleeper: 0, looter: 0, stalker: 0, firefighter: 0, lineman: 0, grabber: 0, chained: 0, chained_dog: 0 });
      expect([w.waves.size, sum(w)]).toEqual([sizes[i], sizes[i]]);
    });
  });

  it("no new zombie ever arrives in a boss wave (its card would lie under the Behemoth's bar): 300 seeds, 60 waves, with and without Stay", () => {
    let cards = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const w = createWorld({ balance, seed });
      drawCast(w);
      for (const endless of [false, true])
        for (let wave = 1; wave <= 60; wave++) {
          w.run.endless = endless;
          if (castTypeArriving(w, wave) < 0) continue;
          cards++;
          expect(isBossWave(balance, wave, endless), `seed ${seed} wave ${wave}`).toBe(false);
        }
    }
    expect(cards).toBeGreaterThan(300);
  });
  it("none in waves 1 to 3, nor in a dev start at wave 10; every endless wave has the whole pool", () => {
    for (const n of [1, 2, 3]) expect(special(atWave(n)).slice(1)).toEqual([0, 0]);
    const ten = createWorld({ balance, seed: 5, map: DOWNTOWN_MAP, systems: noAi });
    for (let i = 0; i < 4; i++) addPlayer(ten, `p${i}`, 24 + i, 16);
    applyStartWave(ten, 10);
    startBuild(ten);
    step(ten, TICK_DT_S);
    startWave(ten);
    expect([ten.waves.number, ...special(ten)]).toEqual([10, 400, 0, 0]);
    // 11: 440 zombies, 12: 480 (solo 154, 168); 3 % and 4 %
    expect([11, 12].map((n) => special(atWave(n, { endless: true })))).toEqual([[440, 13, 17], [480, 14, 19]]);
    expect([11, 12].map((n) => special(atWave(n, { endless: true, players: 1 })))).toEqual([[154, 4, 6], [168, 5, 6]]);
    // the pool, not the cast: a run that drew only one of them
    const w = atWave(10, { endless: true });
    w.cast.types.set([SCREAMER, -1, -1, -1]);
    expect([inCast(w, RIOT, 9), inCast(w, RIOT, 11), castTypeArriving(w, 11)]).toEqual([false, true, -1]);
  });

  it("a share bigger than the wave takes the whole wave and no more", () => {
    const b = loadBalance(withOverrides(bundledBalanceFiles(), [["waves", "cast.share.screamer.pct", 80], ["waves", "cast.share.riot.arrivePct", 80]]));
    const w = atWave(7, { balance: b });
    expect(special(w)[0]).toBe(280);
    expect([w.waves.typeTarget[SCREAMER], (w.waves.typeTarget[RIOT] as number) + (w.waves.typeTarget[BRUTE] as number)]).toEqual([222, 58]); // 224 and the 56 left; the two Brutes come out of the largest share
  });
});

describe("Story 15.1: at most 6 alive together (AC 4)", () => {
  it("over a whole wave with far more of them, both types' own caps out of the way: 6 is reached and never passed, and all of them come", () => {
    const b = loadBalance(withOverrides(bundledBalanceFiles(), [["zombies", "types.screamer.maxAlive", 50], ["zombies", "types.riot.maxAlive", 50], ["waves", "cast.share.screamer.pct", 10], ["waves", "cast.share.riot.pct", 10]]));
    const w = atWave(8, { players: 1, balance: b });
    expect([w.waves.typeTarget[SCREAMER], w.waves.typeTarget[RIOT]]).toEqual([11, 11]);
    const seen = new Set<number>();
    let most = 0;
    let onlyHeld = 0;
    for (let t = 0; t < 6000 && w.run.phase === "wave"; t++) {
      step(w, TICK_DT_S);
      const z = w.zombies;
      let others = 0;
      for (let i = 0; i < z.aliveCount; i++) {
        const id = z.aliveIds[i] as number;
        if (isCastType(b, z.type[id] as number)) seen.add(id | ((z.generation[id] as number) << 16));
        else others++;
      }
      const n = castAlive(w);
      expect(n).toBeLessThanOrEqual(6);
      most = Math.max(most, n);
      if (others === 0 && n === 6 && w.waves.queued > 0) {
        onlyHeld++;
        expect(w.waves.rushing).toBe(false);
      }
      // the others die at once, a cast zombie every 2 s
      for (const id of Array.from(z.aliveIds.subarray(0, z.aliveCount))) if (!isCastType(b, z.type[id] as number)) killZombie(w, id, null, "smg");
      if (t % 60 === 59) for (const id of Array.from(z.aliveIds.subarray(0, z.aliveCount)).slice(0, 1)) killZombie(w, id, null, "smg");
    }
    expect(most).toBe(6);
    expect(onlyHeld).toBeGreaterThan(0); // only held ones were left in the queue …
    expect(w.run.phase).toBe("build"); // … and the wave still ended
    expect(seen.size).toBe(22);
  });
});

describe("Story 15.1: `coming` and the dev switch", () => {
  it("`coming`: the build phase before an arrival and that wave, 0 otherwise", () => {
    const w = world(1);
    w.cast.types.set(PAIR);
    const got: Record<string, number> = {};
    for (let n = 1; n <= 9; n++) {
      step(w, TICK_DT_S);
      got[`b${n}`] = w.cast.coming;
      startWave(w);
      step(w, TICK_DT_S);
      got[`w${n}`] = w.cast.coming;
      skipWave(w);
      step(w, TICK_DT_S);
    }
    expect(w.waves.number).toBe(9);
    expect(Object.fromEntries(Object.entries(got).filter(([, v]) => v !== 0))).toEqual({ b4: SCREAMER + 1, w4: SCREAMER + 1, b7: RIOT + 1, w7: RIOT + 1 });
    expect(w.cast.coming).toBe(0);
  });

  it("`riot@2,screamer@3` is played as given, with the arrival share; anything unknown or repeated is ignored", () => {
    const dev = parseDevCast("riot@2, screamer@3", balance);
    expect(dev).toEqual([{ type: "riot", wave: 2 }, { type: "screamer", wave: 3 }]);
    for (const none of [null, undefined, "", "walker@2", "riot", "riot@0", "riot@10", "nope@3", "riot@x"]) expect(parseDevCast(none, balance), String(none)).toBeNull();
    expect(parseDevCast("riot@2,riot@3,screamer@2,screamer@5", balance)).toEqual([{ type: "riot", wave: 2 }, { type: "screamer", wave: 5 }]);
    const w = createWorld({ balance, seed: 5, map: DOWNTOWN_MAP, systems: noAi });
    w.debug.cast = dev;
    for (let i = 0; i < 4; i++) addPlayer(w, `p${i}`, 24 + i, 16);
    startBuild(w);
    step(w, TICK_DT_S);
    w.twists.byWave.fill(0);
    const got: (number | undefined)[][] = [];
    for (let n = 1; n <= 4; n++) {
      startWave(w);
      step(w, TICK_DT_S);
      got.push([w.cast.coming, w.waves.typeTarget[SCREAMER], w.waves.typeTarget[RIOT]]);
      skipWave(w);
      step(w, TICK_DT_S);
    }
    // 80 × 3 % = 2.4; 120 × 2 % = 2.4 and 4 % = 4.8; 160 × 3 % = 4.8 and 4 % = 6.4
    expect(got).toEqual([[0, 0, 0], [RIOT + 1, 0, 2], [SCREAMER + 1, 2, 4], [0, 4, 6]]);
  });

  it("the balance refuses a cast that can't be played", () => {
    const bad = (path: string, value: unknown) => () => loadBalance(withOverrides(bundledBalanceFiles(), [["waves", path, value as never]]));
    expect(bad("cast.families", [["screamer", "tank"], [], ["riot"]])).toThrow(/tank is not a built zombie type/);
    expect(bad("cast.families", [["screamer", "sleeper"], ["riot"], ["riot"]])).toThrow(/riot is there twice/);
    expect(bad("cast.families", [["screamer", "sleeper"], [], []])).toThrow(/cast.share: riot is in no family/);
    expect(bad("cast.share", { screamer: { arrivePct: 2, pct: 3 }, sleeper: { count: [4, 4, 5, 6] } })).toThrow(/cast.share: riot has none/);
    expect(bad("cast.arrive", [4, 4, 7])).toThrow(/two zombies can't arrive in one wave/);
    expect(bad("cast.surpriseWave", 7)).toThrow(/two zombies can't arrive in one wave/);
    expect(bad("cast.lastWave", 7)).toThrow(/lastWave/);
    expect(bad("mix.4", { walker: 98, riot: 2 })).toThrow(/riot is in the cast/);
    expect(bad("fixed.6", { brute: 2, screamer: 1 })).toThrow(/screamer is in the cast/);
  });
});

describe("Story 15.1: the bot runs log the cast", () => {
  it("each wave's new zombie, once, in its wave", () => {
    const r = runHeadless({ balance: loadBalance(), seed: 3, players: 2, maxTicks: 20 * 240, setup: (w) => void (w.debug.cast = [{ type: "riot", wave: 1 }, { type: "screamer", wave: 2 }]) });
    expect(r.waves.length).toBeGreaterThanOrEqual(3);
    expect(r.waves.map((w) => w.arrived)).toEqual(["riot", "screamer", ...r.waves.slice(2).map(() => null)]);
  });
});

describe("Story 15.2: which pictures a screen needs", () => {
  it("the run's own; the whole pool from the vote on; over the wire as a mask", () => {
    const w = createWorld({ balance: loadBalance(), seed: 5 });
    expect([castMask(w), castPictures(w)]).toEqual([0, 0]);
    w.cast.types.set([ZOMBIE_TYPES.indexOf("sleeper"), -1, ZOMBIE_TYPES.indexOf("riot"), -1]);
    const two = (1 << ZOMBIE_TYPES.indexOf("sleeper")) | (1 << ZOMBIE_TYPES.indexOf("riot"));
    expect([castMask(w), castPictures(w)]).toEqual([two, two]);
    const m = createWorld({ balance: loadBalance(), seed: 0 });
    setCastMask(m, two);
    expect([castMask(m), castPictures(m)]).toEqual([two, two]);
    setCastMask(m, 0);
    expect(castMask(m)).toBe(0);
    w.run.phase = "vote";
    const pool = castPictures(w);
    for (const [i] of ZOMBIE_TYPES.entries()) expect((pool >>> i) & 1).toBe(isCastType(w.balance, i) || i === ZOMBIE_TYPES.indexOf("chained_dog") ? 1 : 0); // (Story 15.8: the dog comes with its owner)
    w.run.phase = "wave";
    w.run.endless = true;
    expect(castPictures(w)).toBe(pool);
  });
});
