import { bearTrapCounters, resetBearTrapCounters } from "../buildings/bearTrap";
import { beforeAll, describe, expect, it } from "vitest";
import { bundledBalanceFiles, loadBalance, withOverrides, type BalanceOverride } from "../config/balance";
import { formatRunLine, runHeadless, type HeadlessRunLog } from "../bots/headlessRun";
import { spitStats } from "../zombies/spit";
import { trapCounters } from "../buildings/trap";
import { explosionCounters } from "../combat/explosion";
import { mineCounters } from "../buildings/mine";

/**
 * Story 3.10 (AC 5, 7, 8): the seeded run (Story 5.8: `runWaves` 6; Story 6.1: still 6 here by override; the file keeps its 3.10 name) with 2/3/4 bots, the real balance (waves.json
 * curve, mix and player-count scale) and every real system. The bots shop from `bots.json ›
 * shoppingList` in each build phase (real shop and placement rules) and tap Ready. Each player's
 * earnings go to the test output, next to the GDD target cut to 5 waves (story Dev Notes: earned ≈
 * 650–790 per player). `tools/sims/fiveWave.ts` runs the same with more seeds and balance overrides.
 *
 * The sims of 3.2/3.3 once stopped running without failing, so this one must prove it ran: every
 * run ends in Results (extracted or wiped, never the tick limit), clears at least one wave, and the
 * bots buy weapons and place buildings; money adds up for every player.
 */
/** Story 6.1: the run is 10 waves now; these checks keep the 6-wave run (`runWaves` 6) inside the 180 s budget. `tenWaveSim.test.ts` plays all 10. */
const SIX: BalanceOverride[] = [["waves", "runWaves", 6]];
const balance = loadBalance(withOverrides(bundledBalanceFiles(), SIX));
/** Story 5.3's gun sim: every bot can buy either new gun in the first build phase. */
const richBalance = loadBalance(withOverrides(bundledBalanceFiles(), [...SIX, ["economy", "startingWallet", 500]]));
const SEEDS = [1, 2, 3];
const TEAM_SIZES = [2, 3, 4];

describe("five-wave bot sim (Story 3.10: 2/3/4 bots, shopping and building, seeded)", () => {
  describe("every run really runs to Results; logs survival by wave and each player's earnings", () => {
    // E8-A8 (no test over 30 s; was 20–24 s in CI, close): the same run in 3 parts, one per team size — the body is a
    // generator that yields after each team size, and each part resumes it (same seeds, order and checks).
    function* steps(): Generator<void, void, void> {
      const lines: string[] = [];
      const runs: HeadlessRunLog[] = [];
      const spits0 = { spits: spitStats.spits, hits: spitStats.spitHits, acid: spitStats.acidHits };
      for (const players of TEAM_SIZES) {
        let weapons = 0;
        let buildings = 0;
        for (const seed of SEEDS) {
          const r = runHeadless({ balance, seed, players });
          runs.push(r);
          expect(r.timedOut).toBe(false);
          expect((r.ending === "extracted") !== r.wiped).toBe(true); // exactly one ending
          expect(r.wavesCleared).toBeGreaterThanOrEqual(1);
          expect(r.waves.length).toBe(r.reached);
          expect(r.waves[0]?.size).toBe(Math.round(balance.waves.zombiesPerWave * (balance.waves.playerCountScale[players - 1] as number)));
          if ((r.ending === "extracted")) expect(r.wavesCleared).toBe(balance.waves.runWaves);
          for (let i = 0; i < players; i++) {
            expect(r.earned[i]).toBeGreaterThan(0);
            expect(r.wallet[i]).toBe(balance.economy.startingWallet + (r.earned[i] as number) - (r.spent[i] as number)); // money adds up
          }
          expect(r.earnedBy.kill + r.earnedBy.assist + r.earnedBy.revive + r.earnedBy.wave + r.earnedBy.boss + r.earnedBy.event + r.earnedBy.bounty + r.earnedBy.returned).toBe(r.earned.reduce((a, b) => a + b, 0)); // 6.10's survivor "event" pay, as in tenWaveSim (it came up here once FX-B1 changed the runs)
          weapons += r.purchases.reduce((a, p) => a + p.length, 0);
          buildings += r.buildingsPlaced.reduce((a, b) => a + b, 0);
          lines.push(formatRunLine(r));
        }
        expect(weapons).toBeGreaterThan(0); // the bots really shopped …
        expect(buildings).toBeGreaterThan(0); // … and built
        if (players !== TEAM_SIZES[TEAM_SIZES.length - 1]) yield; // E8-A8: one test part ends here
      }
      // Story 5.6 (liveness): Spitters (waves 4–5) really spat and hit in the runs that got there; every such wave ended (extracted runs above).
      const spits = spitStats.spits - spits0.spits;
      const spitHits = spitStats.spitHits - spits0.hits;
      const acidHits = spitStats.acidHits - spits0.acid;
      const reached4 = runs.filter((r) => r.reached >= 4).length;
      expect(reached4).toBeGreaterThan(0);
      expect(spits).toBeGreaterThan(reached4);
      expect(spitHits).toBeGreaterThanOrEqual(1);
      lines.push(`Story 5.6: ${reached4} runs reached wave 4; ${spits} spits, ${spitHits} spit hits, ${acidHits} acid puddle hits`);
      // AC 5: at least one full 5-wave run with 4 bots (its earnings are the comparison with the GDD).
      expect(runs.some((r) => r.players === 4 && (r.ending === "extracted"))).toBe(true);
      const summary = TEAM_SIZES.map((n) => {
        const rs = runs.filter((r) => r.players === n);
        const earned = rs.flatMap((r) => r.earned);
        const mean = Math.round(earned.reduce((a, b) => a + b, 0) / earned.length);
        const byWave = [1, 2, 3, 4, 5, 6].map((w) => rs.filter((r) => r.wavesCleared >= w).length);
        return `${n}p: extracted ${rs.filter((r) => (r.ending === "extracted")).length}/${rs.length}, cleared by wave ${byWave.join("/")}, earned per player mean ${mean} (${Math.min(...earned)}–${Math.max(...earned)})`;
      });
      (globalThis as unknown as { console: { info(msg: string): void } }).console.info(
        `[five-wave sim] GDD target cut to 5 waves: earned ≈ 650–790 per player\n${lines.join("\n")}\n${summary.join("\n")}`,
      );
    }
    let parts: Generator<void, void, void> | null = null;
    it.each(Array.from({ length: 3 }, (_, i) => i + 1))("part %i of 3", (part) => {
      if (part === 1) parts = steps();
      expect(parts, "run every part, in order: each part resumes the run part 1 started (a -t filter on one part alone can't run it)").not.toBeNull();
      expect((parts as Generator<void, void, void>).next().done, "the run reached this part's end (and no further)").toBe(part === 3);
    }, 120_000);
  });
});

describe("five-wave bot sim with spike traps and mines (Story 5.9, task 8.2)", () => {
  /** A test-local shopping list (bots.json stays untouched): the SMG, then traps and mines, then barricades. */
  const LIST = ["smg", "spike_trap", "mine", "spike_trap", "mine", "wood_barricade", "wood_barricade"];
  it("every run ends (extracted or wiped, never the tick limit); traps and mines really fired; earnings vs spend logged", () => {
    trapCounters.pulses = trapCounters.kills = trapCounters.wornOut = 0;
    mineCounters.exploded = 0;
    const lines: string[] = [];
    let placed = 0;
    for (const players of [2, 4]) {
      for (const seed of [1, 2]) {
        const r = runHeadless({ balance, seed, players, list: LIST });
        expect(r.timedOut).toBe(false);
        expect((r.ending === "extracted") !== r.wiped).toBe(true);
        expect(r.wavesCleared).toBeGreaterThanOrEqual(1);
        for (const w of r.waves.slice(0, r.wavesCleared)) expect(w.size).toBeGreaterThan(0);
        placed += r.buildingsPlaced.reduce((a, b) => a + b, 0);
        const earned = r.earned.reduce((a, b) => a + b, 0);
        const spent = r.spent.reduce((a, b) => a + b, 0);
        lines.push(`${formatRunLine(r)} | team earned ${earned}, spent ${spent}`);
      }
    }
    (globalThis as unknown as { console: { info(msg: string): void } }).console.info(
      `[five-wave sim 5.9] list ${LIST.join(",")}: ${placed} buildings placed, ${trapCounters.pulses} spike hits, ${trapCounters.kills} trap kills, ${trapCounters.wornOut} worn out, ${mineCounters.exploded} mines exploded\n${lines.join("\n")}`,
    );
    expect(placed).toBeGreaterThan(0);
    expect(trapCounters.pulses).toBeGreaterThan(0); // liveness: the traps really worked in real waves
    expect(mineCounters.exploded).toBeGreaterThan(0);
  }, 180_000);
});
describe("six-wave bot sim with bear traps (Story 5.14, brief lines 9 and 15)", () => {
  /** A test-local shopping list (bots.json stays untouched): the SMG, then bear traps, then barricades. */
  const LIST = ["smg", "bear_trap", "bear_trap", "bear_trap", "wood_barricade", "bear_trap"];
  it("every run ends (extracted or wiped, never the tick limit); bear traps really caught zombies; earnings vs spend logged", () => {
    resetBearTrapCounters();
    const lines: string[] = [];
    let placed = 0;
    for (const players of [2, 4]) {
      for (const seed of [1, 2]) {
        const r = runHeadless({ balance, seed, players, list: LIST });
        expect(r.timedOut).toBe(false);
        expect((r.ending === "extracted") !== r.wiped).toBe(true);
        expect(r.wavesCleared).toBeGreaterThanOrEqual(1);
        for (const w of r.waves.slice(0, r.wavesCleared)) expect(w.size).toBeGreaterThan(0);
        placed += r.buildingsPlaced.reduce((a, b) => a + b, 0);
        const earned = r.earned.reduce((a, b) => a + b, 0);
        const spent = r.spent.reduce((a, b) => a + b, 0);
        lines.push(`${formatRunLine(r)} | team earned ${earned}, spent ${spent}`);
      }
    }
    const c = bearTrapCounters;
    (globalThis as unknown as { console: { info(msg: string): void } }).console.info(
      `[wave sim 5.14] runWaves ${balance.waves.runWaves}, list ${LIST.join(",")}: ${placed} buildings placed, ${c.catches} catches (${c.bruteCatches} Brutes), ${c.releases} releases, ${c.kills} snap kills, ${c.wornOut} worn out\n${lines.join("\n")}`,
    );
    expect(placed).toBeGreaterThan(0);
    expect(c.catches).toBeGreaterThan(0); // liveness: the traps really caught zombies in real waves
  }, 180_000);
});
describe("five-wave bot sim with the Shotgun and the Assault Rifle (Story 5.3, brief line 15)", () => {
  it("bots that buy them still run to Results, and the new guns really kill", () => {
    // A test-only shopping list (not bots.json): bot 1 buys the Shotgun, bot 2 the Assault Rifle when affordable.
    const lists: Record<string, readonly string[]> = { shotgun: ["shotgun", "wood_barricade"], assault_rifle: ["assault_rifle", "wood_barricade"] };
    const lines: string[] = [];
    for (const [weapon, list] of Object.entries(lists)) {
      let kills = 0;
      let bought = 0;
      for (const seed of [1, 2]) {
        // Merge with 5.6: Spitters (wave 4) now wipe these pistol bots before they can save 450 for the
        // Assault Rifle, so the bots start with that money (this test checks the guns kill, not survival).
        const r = runHeadless({ balance: richBalance, seed, players: 4, list });
        expect(r.timedOut).toBe(false);
        expect((r.ending === "extracted") !== r.wiped).toBe(true);
        expect(r.wavesCleared).toBeGreaterThanOrEqual(1);
        kills += r.killsByWeapon[weapon] ?? 0;
        bought += r.purchases.flat().filter((p) => p.startsWith(`${weapon}@`)).length;
        lines.push(`${weapon} seed ${seed}: ${formatRunLine(r)} kills by ${weapon} ${r.killsByWeapon[weapon] ?? 0}`);
      }
      expect(bought).toBeGreaterThan(0);
      expect(kills).toBeGreaterThan(0); // liveness: the new gun was used (bot survival is not difficulty evidence)
    }
    (globalThis as unknown as { console: { info(msg: string): void } }).console.info(`[five-wave sim 5.3]\n${lines.join("\n")}`);
  }, 180_000);
});


describe("six-wave bot sim with the Brute (Story 5.7, brief lines 9 and 15)", () => {
  // `runWaves` 6 (the run Story 5.8 makes live): waves 5 and 6 each bring one Brute.
  const six = loadBalance(withOverrides(bundledBalanceFiles(), [["waves", "runWaves", 6]]));
    // Story 9.23 (item 8, E8-A8): was 12–16 s on a CI shard and 33–40 s on a slow one; the same runs as a generator that
    // yields after each run, each part resumes it (same seeds, order and checks; the last part makes the totals asserts).
  function* bruteRuns(): Generator<void, void, void> {
    const lines: string[] = [];
    let reached5 = 0;
    let killed = 0;
    let pay = 0;
    for (const players of [2, 4]) {
      for (const seed of SEEDS) {
        const r = runHeadless({ balance: six, seed, players });
        const bounty = (w: number): number => (r.waves[w - 1]?.twist === "bounty" ? 1 : 0); // Story 14.1: one Brute more
        expect(r.timedOut).toBe(false);
        expect((r.ending === "extracted") !== r.wiped).toBe(true);
        if ((r.ending === "extracted")) expect(r.wavesCleared).toBe(6);
        if (r.reached >= 5) {
          reached5++;
          expect(r.brutes.spawnedInWave.filter((w) => w === 5), `seed ${seed} ${players}p`).toHaveLength(1 + bounty(5));
        }
        if (r.reached >= 6) expect(r.brutes.spawnedInWave.filter((w) => w === 6)).toHaveLength(1 + bounty(6));
        expect(r.brutes.spawnedInWave.every((w) => w === 5 || w === 6 || bounty(w) === 1)).toBe(true);
        if (r.wavesCleared >= 5) expect(r.brutes.killed).toBeGreaterThanOrEqual(1); // a cleared wave 5 killed its Brute
        killed += r.brutes.killed;
        pay += r.brutes.killPay;
        lines.push(`${formatRunLine(r)} | Brutes spawned in waves ${r.brutes.spawnedInWave.join(",") || "-"}, killed ${r.brutes.killed}, paid ${r.brutes.killPay}`);
        yield; // E8-A8: one test part ends here
      }
    }
    (globalThis as unknown as { console: { info(m: string): void } }).console.info(`[sim] Story 5.7 six waves:\n${lines.join("\n")}`);
    expect(reached5).toBeGreaterThan(0);
    expect(killed).toBeGreaterThan(0);
    expect(pay).toBeGreaterThanOrEqual(12 * killed); // each Brute kill paid: 25 (+ assists) by a player, 50 % to a turret's owner (D6)
  }
  let bruteParts: Generator<void, void, void> | null = null;
  it.each(Array.from({ length: 7 }, (_, i) => i + 1))("every run ends; a Brute spawned in wave 5 (and 6), was killed, and its kill was paid (25 + assists): part %i of 7", (part) => {
    if (part === 1) bruteParts = bruteRuns();
    expect(bruteParts, "run every part, in order: each part resumes the run part 1 started (a -t filter on one part alone can't run it)").not.toBeNull();
    expect((bruteParts as Generator<void, void, void>).next().done, "the runs reached this part's end (and no further)").toBe(part === 7);
  }, 120_000);
});

describe("bot sim with the Fire Axe and the Chainsaw (Story 5.2, brief lines 9 and 15)", () => {
    // Story 9.23 (item 8, E8-A8): was 12–16 s on a CI shard and 33–40 s on a slow one; the same runs as a generator that
    // yields after each run, each part resumes it (same seeds, order and checks; the last part makes the totals asserts).
  function* meleeRuns(): Generator<void, void, void> {
    // A test-only shopping list: the bots start with 700 (enough for the Chainsaw at the first build).
    const rich = loadBalance(withOverrides(bundledBalanceFiles(), [...SIX, ["economy", "startingWallet", 700]]));
    const lists: Record<string, readonly string[]> = { fire_axe: ["fire_axe", "wood_barricade"], chainsaw: ["chainsaw", "wood_barricade"] };
    const lines: string[] = [];
    for (const [weapon, list] of Object.entries(lists)) {
      let kills = 0;
      let bought = 0;
      for (const seed of [1, 2]) {
        const r = runHeadless({ balance: rich, seed, players: 4, list });
        expect(r.timedOut).toBe(false);
        expect((r.ending === "extracted") !== r.wiped).toBe(true);
        expect(r.wavesCleared).toBeGreaterThanOrEqual(1); // waves really ended
        kills += r.killsByWeapon[weapon] ?? 0;
        bought += r.purchases.flat().filter((p) => p.startsWith(`${weapon}@`)).length;
        lines.push(`${weapon} seed ${seed}: ${formatRunLine(r)} kills by ${weapon} ${r.killsByWeapon[weapon] ?? 0}`);
        yield; // E8-A8: one test part ends here
      }
      expect(bought).toBeGreaterThan(0);
      expect(kills).toBeGreaterThan(0); // liveness: the new weapon was used (bot survival is not difficulty evidence)
    }
    (globalThis as unknown as { console: { info(msg: string): void } }).console.info(`[five-wave sim 5.2]\n${lines.join("\n")}`);
  }
  let meleeParts: Generator<void, void, void> | null = null;
  it.each(Array.from({ length: 5 }, (_, i) => i + 1))("bots that buy them still run to Results (waves ended), and both really kill: part %i of 5", (part) => {
    if (part === 1) meleeParts = meleeRuns();
    expect(meleeParts, "run every part, in order: each part resumes the run part 1 started (a -t filter on one part alone can't run it)").not.toBeNull();
    expect((meleeParts as Generator<void, void, void>).next().done, "the runs reached this part's end (and no further)").toBe(part === 5);
  }, 120_000);
});

describe("five-wave bot sim with weapon upgrades (Story 5.1, brief lines 9 and 15)", () => {
  it("bots that upgrade their SMG still run to Results, and upgraded weapons really kill", () => {
    // A test-only shopping list (bots.json stays untouched): the SMG, two upgrades, then a barricade.
    const LIST = ["smg", "upgrade:smg", "upgrade:smg", "wood_barricade"];
    const lines: string[] = [];
    let upgrades = 0;
    let upgradedKills = 0;
    for (const players of [2, 4]) {
      for (const seed of [1, 2]) {
        const r = runHeadless({ balance, seed, players, list: LIST });
        expect(r.timedOut).toBe(false);
        expect((r.ending === "extracted") !== r.wiped).toBe(true);
        expect(r.wavesCleared).toBeGreaterThanOrEqual(1); // waves really ended
        for (let i = 0; i < players; i++) expect(r.wallet[i]).toBe(balance.economy.startingWallet + (r.earned[i] as number) - (r.spent[i] as number));
        upgrades += r.upgrades.reduce((a, b) => a + b, 0);
        upgradedKills += r.upgradedKills;
        lines.push(`${formatRunLine(r)} | upgrades ${r.upgrades.join("/")}, kills with an upgraded weapon ${r.upgradedKills}, spent ${r.spent.join("/")}`);
      }
    }
    (globalThis as unknown as { console: { info(msg: string): void } }).console.info(`[five-wave sim 5.1] list ${LIST.join(",")}: ${upgrades} upgrades, ${upgradedKills} upgraded kills\n${lines.join("\n")}`);
    expect(upgrades).toBeGreaterThanOrEqual(1); // liveness: upgrades were bought …
    expect(upgradedKills).toBeGreaterThanOrEqual(1); // … and an upgraded weapon really killed
  }, 180_000);
});

describe("six-wave bot sim with the Grenade Launcher (Story 5.5, brief lines 9 and 15; AC 8)", () => {
    // Story 9.23 (item 8, E8-A8): was 12–16 s on a CI shard and 33–40 s on a slow one; the same runs as a generator that
    // yields after each run, each part resumes it (same seeds, order and checks; the last part makes the totals asserts).
  function* launcherRuns(): Generator<void, void, void> {
    // A test-only shopping list and start money (bots.json stays untouched): 800 buys the launcher at the first build.
    const six = loadBalance(withOverrides(bundledBalanceFiles(), [["waves", "runWaves", 6], ["economy", "startingWallet", 800]]));
    const lines: string[] = [];
    let kills = 0;
    let bought = 0;
    explosionCounters.happened = explosionCounters.selfDamage = explosionCounters.friendlyDamage = explosionCounters.playersHit = 0;
    for (const players of [2, 4]) {
      for (const seed of [1, 2]) {
        const r = runHeadless({ balance: six, seed, players, list: ["grenade_launcher", "wood_barricade"] });
        expect(r.timedOut).toBe(false);
        expect((r.ending === "extracted") !== r.wiped).toBe(true);
        expect(r.wavesCleared).toBeGreaterThanOrEqual(1); // waves really ended
        kills += r.killsByWeapon.grenade_launcher ?? 0;
        bought += r.purchases.flat().filter((p) => p.startsWith("grenade_launcher@")).length;
        lines.push(`${players}p seed ${seed}: ${formatRunLine(r)} kills by grenade_launcher ${r.killsByWeapon.grenade_launcher ?? 0}`);
        yield; // E8-A8: one test part ends here
      }
    }
    (globalThis as unknown as { console: { info(msg: string): void } }).console.info(
      `[six-wave sim 5.5] ${explosionCounters.happened} blasts; player hits ${explosionCounters.playersHit}, self damage ${explosionCounters.selfDamage}, friendly damage ${explosionCounters.friendlyDamage} (bots: not difficulty evidence)\n${lines.join("\n")}`,
    );
    expect(bought).toBeGreaterThan(0);
    expect(explosionCounters.happened).toBeGreaterThan(0); // liveness: ≥ 1 explosion
    expect(kills).toBeGreaterThan(0);
  }
  let launcherParts: Generator<void, void, void> | null = null;
  it.each(Array.from({ length: 5 }, (_, i) => i + 1))("bots that buy it still run to Results (waves ended), its rounds really burst and kill; self- and friendly damage logged: part %i of 5", (part) => {
    if (part === 1) launcherParts = launcherRuns();
    expect(launcherParts, "run every part, in order: each part resumes the run part 1 started (a -t filter on one part alone can't run it)").not.toBeNull();
    expect((launcherParts as Generator<void, void, void>).next().done, "the runs reached this part's end (and no further)").toBe(part === 5);
  }, 120_000);
});

describe("six-wave bot sim with Bloaters (Story 5.8, brief lines 9 and 15)", () => {
  describe("1–4 bots × seeds 1–4: every run reaches Results (extracted or wiped); wave 6 really brings Bloaters that swell and burst", () => {
    // E8-A8 (no test over 30 s): one test per run (team size × seed), then the totals. Same runs, order and assertions as
    // the old single test (30 s in CI); the totals need every run test above to have run (a -t filter fails them).
    const lines: string[] = [];
    let reached6 = 0;
    let bursts6 = 0;
    let chains = 0;
    let casesRun = 0;
    it.each([1, 2, 3, 4].flatMap((n) => [1, 2, 3, 4].map((s) => [n, s] as const)))("%i bots, seed %i", (players, seed) => {
      const r = runHeadless({ balance, seed, players });
      expect(r.timedOut).toBe(false);
      expect((r.ending === "extracted") !== r.wiped).toBe(true);
      expect(r.wavesCleared).toBeGreaterThanOrEqual(1); // waves really ended
      if ((r.ending === "extracted")) expect(r.wavesCleared).toBe(6);
      // Bloaters only from wave 6 (D9).
      expect(r.bloaters.burstsInWave.slice(0, 5).every((n) => n === 0)).toBe(true);
      if (r.reached >= 6) {
        reached6++;
        bursts6 += r.bloaters.burstsInWave[5] ?? 0;
      }
      chains += r.bloaters.chains;
      const earned = r.earned.reduce((a, b) => a + b, 0);
      lines.push(`${formatRunLine(r)} | W6 Bloater swells ${r.bloaters.swellsInWave[5] ?? 0}, bursts ${r.bloaters.burstsInWave[5] ?? 0}, chain links ${r.bloaters.chains}, blast hits on players ${r.bloaters.playerHits}; team earned ${earned}`);
      casesRun++;
    }, 120_000);

    it("the 16 runs together: some reached wave 6 and Bloaters burst there", () => {
      expect(casesRun, "every case above ran and passed").toBe(16);
      (globalThis as unknown as { console: { info(m: string): void } }).console.info(`[sim] Story 5.8 six waves:\n${lines.join("\n")}`);
      expect(reached6).toBeGreaterThan(0); // liveness: some runs got to wave 6 …
      expect(bursts6).toBeGreaterThanOrEqual(reached6); // … and Bloaters burst there (≥ 1 per such run on average)
      expect(chains).toBeGreaterThanOrEqual(0);
    });
  });
});

describe("six-wave bot sim with gear (Story 5.11, brief lines 9 and 15)", () => {
  it("bots that buy armor, shoes and the revive kit still run to Results (waves ended); every bot bought gear", () => {
    // A test-only shopping list (bots.json stays untouched): gear first, then the SMG and a barricade.
    const LIST = ["body_armor_1", "running_shoes", "smg", "revive_kit", "body_armor_2", "wood_barricade"];
    const lines: string[] = [];
    let bought = 0;
    let spentOnGear = 0;
    let armored = 0;
    for (const players of [2, 4]) {
      for (const seed of [1, 2]) {
        const r = runHeadless({ balance, seed, players, list: LIST });
        expect(r.timedOut).toBe(false);
        expect((r.ending === "extracted") !== r.wiped).toBe(true);
        expect(r.wavesCleared).toBeGreaterThanOrEqual(1); // waves really ended
        for (let i = 0; i < players; i++) {
          expect(r.gear[i]).toBeGreaterThanOrEqual(1); // liveness: every bot bought gear
          expect(r.wallet[i]).toBe(balance.economy.startingWallet + (r.earned[i] as number) - (r.spent[i] as number));
          if (((r.gearMask[i] as number) & 3) !== 0) {
            armored++;
            expect(r.maxHp[i]).toBe((r.gearMask[i] as number) & 2 ? 150 : 125); // the best armor only
          }
        }
        bought += r.gear.reduce((a, b) => a + b, 0);
        spentOnGear += r.gearSpent.reduce((a, b) => a + b, 0);
        lines.push(`${formatRunLine(r)} | gear ${r.gear.join("/")} (masks ${r.gearMask.join("/")}), spent on gear ${r.gearSpent.join("/")} of ${r.spent.join("/")}`);
      }
    }
    (globalThis as unknown as { console: { info(msg: string): void } }).console.info(`[six-wave sim 5.11] list ${LIST.join(",")}: ${bought} gear items, $${spentOnGear} on gear\n${lines.join("\n")}`);
    expect(bought).toBeGreaterThanOrEqual(8);
    expect(armored).toBeGreaterThanOrEqual(1);
  }, 180_000);
});

describe("six-wave bot sim with consumables (Story 5.12, brief lines 9 and 15)", () => {
  // Bots shop one consumable type per run (one slot: a second type would replace the first) and use
  // it by `botPolicy`'s rule (medkit below 40 % HP, a throw at ≥ 5 zombies in its radius).
  const rich = loadBalance(withOverrides(bundledBalanceFiles(), [...SIX, ["economy", "startingWallet", 300]]));
  // Story 9.23 (item 8, E8-A8): was 13 s on a CI shard; the same runs as a generator that yields after each run, each
  // part resumes it (same items, seeds, order and checks).
  type Mods = [typeof import("../combat/consumables"), typeof import("../combat/grenades"), typeof import("../hazards/molotov")];
  let mods: Mods | null = null;
  beforeAll(async () => {
    mods = await Promise.all([import("../combat/consumables"), import("../combat/grenades"), import("../hazards/molotov")]);
  });
  function* consumableRuns(): Generator<void, void, void> {
    const [{ consumableCounters }, { grenadeCounters }, { molotovStats }] = mods as Mods;
    const lines: string[] = [];
    for (const item of ["medkit", "grenades", "molotovs"] as const) {
      const heals0 = consumableCounters.heals;
      const blasts0 = grenadeCounters.handBlasts;
      const ign0 = molotovStats.ignited;
      const hits0 = molotovStats.zombieHits;
      const kills0 = explosionCounters.zombiesKilled;
      for (const seed of [1, 2]) {
        const r = runHeadless({ balance: rich, seed, players: 3, list: [item, "smg", "wood_barricade"] });
        expect(r.timedOut).toBe(false);
        expect((r.ending === "extracted") !== r.wiped).toBe(true);
        expect(r.wavesCleared).toBeGreaterThanOrEqual(1);
        lines.push(`${item} seed ${seed}: ${formatRunLine(r)}`);
        yield; // E8-A8: one test part ends here
      }
      if (item === "medkit") expect(consumableCounters.heals - heals0).toBeGreaterThanOrEqual(1);
      if (item === "grenades") {
        expect(grenadeCounters.handBlasts - blasts0).toBeGreaterThanOrEqual(1);
        expect(explosionCounters.zombiesKilled - kills0).toBeGreaterThanOrEqual(1); // ≥ 1 blast kill
      }
      if (item === "molotovs") {
        expect(molotovStats.ignited - ign0).toBeGreaterThanOrEqual(1);
        expect(molotovStats.zombieHits - hits0).toBeGreaterThanOrEqual(1); // ≥ 1 molotov burn
      }
      lines.push(`${item}: heals ${consumableCounters.heals - heals0}, hand blasts ${grenadeCounters.handBlasts - blasts0}, molotovs ${molotovStats.ignited - ign0} (burns ${molotovStats.zombieHits - hits0})`);
    }
    (globalThis as unknown as { console: { info(msg: string): void } }).console.info(lines.join("\n"));
  }
  let consumableParts: Generator<void, void, void> | null = null;
  it.each(Array.from({ length: 7 }, (_, i) => i + 1))("every run ends (waves ended, never the tick limit) and each type was really used (heal / blast kill / molotov burn): part %i of 7", (part) => {
    if (part === 1) consumableParts = consumableRuns();
    expect(consumableParts, "run every part, in order: each part resumes the run part 1 started (a -t filter on one part alone can't run it)").not.toBeNull();
    expect((consumableParts as Generator<void, void, void>).next().done, "the runs reached this part's end (and no further)").toBe(part === 7);
  }, 120_000);
});
