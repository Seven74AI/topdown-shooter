/** Story 15.3: the Looter, its numbers at their edges, whose money it has, and how it goes. */
import { describe, expect, it } from "vitest";
import { TICK_RATE_HZ } from "../config/constants";
import { ticksFor } from "../core/time";
import { igniteMolotov } from "../hazards/molotov";
import { consumableIndex } from "../economy/consumables";
import { holdPlayer, releaseHeldPlayer, returnPlayer } from "../player/hold";
import { addPlayer, removePlayer } from "../player/player";
import { bagTotal, looterStats, startRun } from "./looter";
import { S, allMoney, balance, killAt, looterAt, of, run, type Rig } from "./looter.testkit";
import { isZombieAlive, killZombie, spawnZombie } from "./zombiePool";
import { ZOMBIE_STATE } from "./zombieTypes";

const T = balance.zombies.types.looter!;
const MOLOTOV = consumableIndex(balance, "molotovs");
const still = { zombies: () => {} };
const dist = (r: Rig, p = 0): number => Math.hypot((r.w.zombies.x[r.id] as number) - r.players[p]!.x, (r.w.zombies.y[r.id] as number) - r.players[p]!.y);
const wallets = (r: Rig): number[] => r.players.map((p) => p.wallet);

describe("Story 15.3: its numbers", () => {
  it("are the approved ones", () => {
    expect(T).toMatchObject({ hp: 20, speedMps: 2, damage: 0, reward: 30, maxAlive: 1, hearsScream: false });
    expect(S).toMatchObject({ standOffM: 3.5, reachM: 5, bagMax: 60, stealS: 0.5, runAfterS: 8, runMps: 3.5, goneS: 12, nextWayOutM: 4, minWalkM: 8, betterCornerM: 1, roundM: 0.3 });
    expect(balance.waves.cast.share.looter).toEqual({ count: [1, 1, 1, 1] });
    expect(balance.waves.cast.families[0]).toContain("looter");
  });
});

describe("AC 1, 2: it sneaks up, stops short, and hurts nobody", () => {
  it("2 m/s to 3.5 m from the nearest standing player, and not a step further; a Walker comes and bites", () => {
    const r = looterAt(30, 16, [[20, 16], [5, 5]]);
    const x0 = r.w.zombies.x[r.id] as number;
    run(r.w, TICK_RATE_HZ);
    expect(x0 - (r.w.zombies.x[r.id] as number)).toBeCloseTo(2, 3);
    let min = Infinity;
    for (let i = 0; i < 200; i++) {
      run(r.w, 1);
      min = Math.min(min, dist(r));
    }
    expect(dist(r)).toBeCloseTo(S.standOffM, 3);
    expect(min).toBeGreaterThan(S.standOffM - 1e-3);
    expect(of(r.ev, "player.damaged")).toHaveLength(0);
    spawnZombie(r.w, "walker", 23, 16);
    run(r.w, 100);
    expect(of(r.ev, "player.damaged").length).toBeGreaterThan(0); // the control
  });

  it("follows the nearest player who stands, not one who is down", () => {
    const r = looterAt(24, 16, [[20, 16], [40, 16]]);
    r.players[0]!.status = "downed";
    run(r.w, 40);
    expect(r.w.zombies.x[r.id]).toBeGreaterThan(27);
  });

  it("touched by a player it still doesn't hit", () => {
    const r = looterAt(20.6, 16, [[20, 16]]);
    run(r.w, 60);
    expect(of(r.ev, "player.damaged")).toHaveLength(0);
  });
});

describe("AC 3: what it takes", () => {
  it("a kill within 5 m, killer and helpers; past 5 m nothing", () => {
    for (const [dx, stolen] of [[4.99, true], [5.01, false]] as const) {
      const r = looterAt(20, 16, [[10, 10], [10, 12]], still);
      killAt(r.w, "walker", 20 + dx, 16, "p0", ["p1"]);
      run(r.w, 1);
      const reward = balance.zombies.types.walker!.reward;
      expect(bagTotal(r.w, r.id), `${dx}`).toBe(stolen ? reward + Math.floor(reward / 2) : 0);
      expect(wallets(r)).toEqual(stolen ? [0, 0] : [reward, Math.floor(reward / 2)]);
      expect(r.players.map((p) => p.earned)).toEqual(wallets(r)); // stolen money isn't earned
      expect(of(r.ev, "looter.stole")).toEqual(stolen ? [{ type: "looter.stole", zombieId: r.id, x: Math.fround(20 + dx), y: 16, amount: 3 }] : []);
    }
  });

  it("a $25 Brute into a bag with $50: the killer's first $10 go in, the rest is paid, and the helper is paid", () => {
    const r = looterAt(20, 16, [[10, 10], [10, 12]], still);
    expect(balance.zombies.types.brute!.reward).toBe(25);
    killAt(r.w, "brute", 21, 16, "p0");
    killAt(r.w, "brute", 21, 16, "p0");
    run(r.w, 1);
    expect([bagTotal(r.w, r.id), ...wallets(r)]).toEqual([50, 0, 0]);
    expect(r.w.zombies.state[r.id]).toBe(ZOMBIE_STATE.STEALING);
    killAt(r.w, "brute", 21, 16, "p0", ["p1"]);
    run(r.w, 1);
    expect([bagTotal(r.w, r.id), ...wallets(r)]).toEqual([S.bagMax, 15, 12]);
    expect(r.w.zombies.state[r.id]).toBe(ZOMBIE_STATE.FLEEING); // full: off it goes
    killAt(r.w, "brute", 21, 16, "p1");
    run(r.w, 1);
    expect([bagTotal(r.w, r.id), ...wallets(r)]).toEqual([S.bagMax, 15, 37]); // no room: as usual
  });

  it("a turret's kill (its owner's half), a molotov's, and one with 3 helpers", () => {
    const r = looterAt(20, 16, [[10, 10], [10, 12], [10, 14], [10, 18]], still);
    killAt(r.w, "brute", 21, 16, "p2", [], 7);
    run(r.w, 1);
    expect([bagTotal(r.w, r.id), ...wallets(r)]).toEqual([12, 0, 0, 0, 0]);
    const burning = spawnZombie(r.w, "walker", 24.5, 16);
    r.w.zombies.hp[burning] = 1;
    igniteMolotov(r.w, MOLOTOV, 24.5, 16, "p3");
    for (let i = 0; i < 40 && isZombieAlive(r.w.zombies, burning); i++) run(r.w, 1);
    expect(isZombieAlive(r.w.zombies, burning)).toBe(false);
    expect([bagTotal(r.w, r.id), ...wallets(r)]).toEqual([14, 0, 0, 0, 0]);
    killAt(r.w, "brute", 20, 17, "p0", ["p1", "p2", "p3"]);
    run(r.w, 1);
    expect([bagTotal(r.w, r.id), ...wallets(r)]).toEqual([S.bagMax, 0, 0, 3, 12]); // p2: 9 of 12 went in
    killZombie(r.w, r.id, "p0", "pistol");
    run(r.w, 1);
    expect(wallets(r)).toEqual([25 + 30, 12, 12 + 12, 2 + 12]);
  });

  it("wave bonus, revives and the Bounty can't be stolen", () => {
    const r = looterAt(20, 16, [[21, 16]], still);
    r.w.events.emit({ type: "wave.ended", number: 3 });
    r.w.events.emit({ type: "player.revived", playerId: "p0", reviverId: "p0" });
    r.w.twists.bountyId = killAt(r.w, "brute", 21, 16, null);
    run(r.w, 1);
    const e = balance.economy;
    expect(bagTotal(r.w, r.id)).toBe(0);
    expect(wallets(r)).toEqual([3 * e.waveClearBonusPerWave + e.reviveReward + balance.waves.twists.bounty.reward]);
  });

  it("STEALING lasts half a second and changes nothing about how it goes", () => {
    const r = looterAt(30, 16, [[20, 16]]);
    killAt(r.w, "walker", 31, 16, "p0");
    run(r.w, 1);
    const x = r.w.zombies.x[r.id] as number;
    for (let i = 0; i < ticksFor(S.stealS); i++) {
      expect(r.w.zombies.state[r.id], `tick ${i}`).toBe(ZOMBIE_STATE.STEALING);
      run(r.w, 1);
    }
    expect(r.w.zombies.state[r.id]).toBe(ZOMBIE_STATE.CHASE);
    expect(x - (r.w.zombies.x[r.id] as number)).toBeCloseTo(1, 3);
  });
});

describe("AC 4, 5: it runs, and is gone", () => {
  it("8 s after its first theft (a second one doesn't put it off), then 12 s later, at 3.5 m/s", () => {
    const r = looterAt(24, 16, [[20, 16]]);
    killAt(r.w, "walker", 24, 16, "p0");
    run(r.w, 1);
    run(r.w, 60);
    killAt(r.w, "walker", 24, 16, "p0");
    run(r.w, ticksFor(S.runAfterS) - 61);
    expect(r.w.zombies.state[r.id]).toBe(ZOMBIE_STATE.CHASE);
    run(r.w, 1);
    expect(r.w.zombies.state[r.id]).toBe(ZOMBIE_STATE.FLEEING);
    let top = 0;
    let far = dist(r);
    const own = r.w.zombies;
    for (let i = 0; i < ticksFor(S.goneS) - 1; i++) {
      const [x, y] = [own.x[r.id] as number, own.y[r.id] as number];
      run(r.w, 1);
      top = Math.max(top, Math.hypot((own.x[r.id] as number) - x, (own.y[r.id] as number) - y) * TICK_RATE_HZ);
      far = Math.max(far, dist(r));
      expect(isZombieAlive(own, r.id)).toBe(true);
    }
    expect(top).toBeCloseTo(S.runMps, 2);
    expect(far).toBeGreaterThan(20);
    run(r.w, 1);
    expect(isZombieAlive(own, r.id)).toBe(false);
    expect(of(r.ev, "looter.escaped")).toMatchObject([{ zombieId: r.id, amount: 4 }]);
    expect(of(r.ev, "zombie.killed").some((e) => e.zombieId === r.id)).toBe(false);
    run(r.w, 40);
    expect([r.players[0]!.wallet, r.players[0]!.earned, r.w.looter.left, r.w.looter.bag]).toEqual([0, 0, 0, 0]);
  });

  it("never with nothing stolen, unless the wave's last ones are left", () => {
    const r = looterAt(24, 16, [[20, 16]]);
    run(r.w, 600);
    expect(r.w.zombies.state[r.id]).toBe(ZOMBIE_STATE.CHASE);
    r.w.waves.rushing = true;
    run(r.w, 1);
    expect(r.w.zombies.state[r.id]).toBe(ZOMBIE_STATE.FLEEING);
    run(r.w, ticksFor(S.goneS));
    expect(of(r.ev, "looter.escaped")).toMatchObject([{ amount: 0 }]);
  });

  it("a kill near it while it runs goes into the bag too, and it runs on", () => {
    const r = looterAt(24, 16, [[20, 16]]);
    startRun(r.w, r.id);
    run(r.w, 20);
    killAt(r.w, "walker", r.w.zombies.x[r.id] as number, r.w.zombies.y[r.id] as number, "p0");
    run(r.w, 1);
    expect([bagTotal(r.w, r.id), r.w.zombies.state[r.id]]).toEqual([2, ZOMBIE_STATE.FLEEING]);
    expect(r.w.zombies.spitTicks[r.id]).toBe(ticksFor(S.goneS) - 21);
  });

  it("tells the clients the seconds left and the bag, sneaking too", () => {
    const r = looterAt(24, 16, [[20, 16]]);
    killAt(r.w, "walker", 24, 16, "p0");
    run(r.w, 1);
    expect(r.w.looter).toEqual({ left: 0, bag: 2 });
    startRun(r.w, r.id);
    run(r.w, 1);
    expect(r.w.looter).toEqual({ left: 12, bag: 2 });
    run(r.w, 19);
    expect(r.w.looter.left).toBe(11);
    run(r.w, 219);
    expect(r.w.looter.left).toBe(1);
    run(r.w, 1);
    expect(r.w.looter).toEqual({ left: 0, bag: 0 });
  });
});

describe("AC 6: killed, everyone gets back what was theirs", () => {
  /** p0 has $25 in the bag, p1 $12, p2 $2. */
  const robbed = (): Rig => {
    const r = looterAt(20, 16, [[10, 10], [10, 12], [10, 14], [10, 18]], still);
    killAt(r.w, "brute", 21, 16, "p0", ["p1"]);
    killAt(r.w, "walker", 21, 16, "p2");
    run(r.w, 1);
    expect([bagTotal(r.w, r.id), ...wallets(r)]).toEqual([39, 0, 0, 0, 0]);
    return r;
  };

  it("whoever kills it: their shares, and $30 with half for a helper, in `earned`", () => {
    const r = robbed();
    r.w.zombies.hp[r.id] = 20;
    r.w.economy.damagers[r.id * 4] = "p1";
    r.w.economy.damagerCount[r.id] = 1;
    killZombie(r.w, r.id, "p3", "pistol");
    run(r.w, 1);
    expect(wallets(r)).toEqual([25, 12 + 15, 2, 30]);
    expect(r.players.map((p) => p.earned)).toEqual(wallets(r));
    expect(of(r.ev, "looter.returned")).toMatchObject([{ zombieId: r.id, amount: 39 }]);
    expect(of(r.ev, "money.earned").map((e) => [e.playerId, e.amount, e.reason])).toEqual([["p0", 25, "returned"], ["p1", 12, "returned"], ["p2", 2, "returned"], ["p3", 30, "kill"], ["p1", 15, "assist"]]);
    run(r.w, 50);
    expect(wallets(r)).toEqual([25, 27, 2, 30]); // once
  });

  it("nobody kills it (a car fire): the shares go back, no $30", () => {
    const r = robbed();
    r.w.zombies.hp[r.id] = 0.1;
    r.w.decay.fires.push({ name: "f", target: "c", x: 20, y: 16, radiusM: 1, stage: 3, index: 0 });
    for (let i = 0; i < 60 && isZombieAlive(r.w.zombies, r.id); i++) run(r.w, 1);
    expect(isZombieAlive(r.w.zombies, r.id)).toBe(false);
    run(r.w, 5);
    expect(wallets(r)).toEqual([25, 12, 2, 0]);
  });

  it("burnt by a molotov: the shares and the $30, once", () => {
    const r = robbed();
    r.w.zombies.hp[r.id] = 0.1;
    igniteMolotov(r.w, MOLOTOV, 20, 16, "p3");
    run(r.w, 60);
    expect(wallets(r)).toEqual([25, 12, 2, 30]);
  });

  it("Hard and Nightmare don't make its $30 less; a Walker's $2 they do", () => {
    let walkers = 0;
    for (const difficulty of [0, 1, 2]) {
      const r = looterAt(20, 16, [[10, 10]], still);
      r.w.run.difficulty = difficulty;
      killZombie(r.w, r.id, "p0", "pistol");
      run(r.w, 1);
      expect(wallets(r)).toEqual([30]);
      for (let k = 0; k < 30; k++) killAt(r.w, "walker", 40, 20, "p0");
      run(r.w, 1);
      if (difficulty > 0) expect(r.players[0]!.wallet - 30).toBeLessThan(walkers);
      else walkers = r.players[0]!.wallet - 30;
    }
  });

  it("kills in the tick it dies pay as usual, whichever came first; its own kill goes in no bag", () => {
    for (const first of [true, false]) {
      const r = looterAt(20, 16, [[10, 10]], still);
      if (first) killAt(r.w, "walker", 21, 16, "p0");
      killZombie(r.w, r.id, "p0", "pistol");
      if (!first) killAt(r.w, "walker", 21, 16, "p0");
      run(r.w, 1);
      expect(wallets(r)).toEqual([32]);
      expect(of(r.ev, "looter.stole")).toHaveLength(0);
    }
    const r = looterAt(20, 16, [[10, 10]], still);
    const other = spawnZombie(r.w, "looter", 21, 16);
    killZombie(r.w, r.id, "p0", "pistol");
    run(r.w, 1);
    expect([bagTotal(r.w, other), ...wallets(r)]).toEqual([0, 30]);
  });

  it("a held player gets theirs in the held wallet; back before it dies, in their own; downed or out changes nothing", () => {
    const r = robbed();
    r.players[2]!.status = "downed";
    expect(holdPlayer(r.w, "p0")).toBe(true);
    expect(holdPlayer(r.w, "p1")).toBe(true);
    run(r.w, 5);
    expect(returnPlayer(r.w, "p1")).toBe(true);
    killZombie(r.w, r.id, null, "fire");
    run(r.w, 1);
    expect(r.w.heldPlayers.get("p0")!.player.wallet).toBe(25);
    expect(wallets(r)).toEqual([25, 12, 2, 0]);
  });

  it("one who left for good loses theirs, and a new player with the same id never gets it", () => {
    for (const how of ["leave", "hold ran out"] as const) {
      const r = robbed();
      if (how === "leave") removePlayer(r.w, "p0");
      else {
        holdPlayer(r.w, "p0");
        expect(releaseHeldPlayer(r.w, "p0")).not.toBeNull();
      }
      expect(bagTotal(r.w, r.id)).toBe(39); // it still carries it, and has no more room for it
      const again = addPlayer(r.w, "p0", 10, 10);
      again.wallet = 0;
      killAt(r.w, "walker", 21, 16, "p0"); // the new one is robbed too
      run(r.w, 1);
      killZombie(r.w, r.id, null, "fire");
      run(r.w, 1);
      expect([again.wallet, r.players[1]!.wallet, r.players[2]!.wallet], how).toEqual([2, 12, 2]);
      expect(of(r.ev, "looter.returned")).toMatchObject([{ amount: 16 }]);
    }
  });
});

describe("review L4: a bag with only a leaver's money", () => {
  it("is lost, not brought back: nobody hears a till for $0; with a dollar of someone else's it is brought back", () => {
    for (const other of [false, true]) {
      const r = looterAt(20, 16, [[10, 10], [10, 12]], still);
      killAt(r.w, "brute", 21, 16, "p0");
      if (other) killAt(r.w, "walker", 21, 16, "p1");
      run(r.w, 1);
      removePlayer(r.w, "p0");
      const t0 = { ...looterStats };
      killZombie(r.w, r.id, null, "fire");
      run(r.w, 1);
      expect(of(r.ev, "looter.returned").map((e) => e.amount)).toEqual(other ? [2] : []);
      expect([looterStats.lost - t0.lost, looterStats.returned - t0.returned]).toEqual([25, other ? 2 : 0]);
      expect([bagTotal(r.w, r.id), r.w.looter.bag]).toEqual([0, 0]);
    }
  });
});

describe("the sum is always exact", () => {
  it("wallets + bags + what got away = what the kills would have paid, through 25 random fights with leaves, holds and returns", () => {
    let thefts = 0;
    let returned = 0;
    let lost = 0;
    for (let seed = 1; seed <= 25; seed++) {
      let s = seed * 7919;
      const rnd = (n: number): number => {
        s = (Math.imul(s, 1103515245) + 12345) >>> 0;
        return (s >>> 8) % n;
      };
      const pay = (looter: boolean): number => {
        const r = looterAt(24, 16, [[20, 16], [21, 17], [22, 18], [20, 18]]);
        if (!looter) r.w.zombies.x[r.id] = 1; // the control: too far off to take anything
        let away = 0;
        r.w.events.subscribe((e) => {
          if (e.type === "looter.escaped") away += e.amount;
        });
        for (let k = 0; k < 30; k++) {
          if (!looter) r.w.zombies.x[r.id] = 1;
          const types = ["walker", "runner", "brute", "spitter"] as const;
          const [t, a, b, x, y] = [types[rnd(4)]!, rnd(4), rnd(4), 20 + rnd(12), 12 + rnd(8)];
          killAt(r.w, t, x, y, rnd(6) === 0 ? null : `p${a}`, rnd(2) === 0 ? [`p${b}`] : [], rnd(4) === 0 ? 9 : 0);
          if (rnd(8) === 0) holdPlayer(r.w, `p${b}`);
          if (rnd(4) === 0) returnPlayer(r.w, `p${b}`);
          run(r.w, 4 + rnd(12));
        }
        const before = allMoney(r.w) + away;
        if (looter && isZombieAlive(r.w.zombies, r.id)) {
          const bag = bagTotal(r.w, r.id);
          killZombie(r.w, r.id, null, "fire");
          run(r.w, 1);
          expect(allMoney(r.w) + away, `seed ${seed}: $${bag} back`).toBe(before);
        }
        return before;
      };
      const saved = s;
      const t0 = { ...looterStats };
      const withOne = pay(true);
      thefts += looterStats.thefts - t0.thefts;
      returned += looterStats.returned - t0.returned;
      lost += looterStats.lost - t0.lost;
      s = saved;
      expect(withOne, `seed ${seed}`).toBe(pay(false));
    }
    expect(thefts).toBeGreaterThan(100);
    expect(returned).toBeGreaterThan(150);
    expect(lost).toBeGreaterThan(150);
  });
});
