import { describe, expect, it } from "vitest";
import { REWIND_MAX_TICKS, TICK_DT_S } from "../config/constants";
import { setLoadout } from "../combat/loadout";
import { setZombieHistoryEnabled } from "../combat/rewind";
import { setInput, step } from "../core/world";
import { NEUTRAL_INPUT } from "../net/input";
import { S, allMoney, balance, killAt, looterAt, of } from "./looter.testkit";
import { isZombieAlive, zombieTypeOf } from "./zombiePool";
import { ZOMBIE_STATE } from "./zombieTypes";

/** Story 15.3 with lag: shots at the Looter as the shooter's screen showed it, round every change of what it does. */
const BACK = 4;
const LOOTER_HP = balance.zombies.types.looter!.hp;

/** p0 (and p1 next to them) 10 m west of a Looter that stands still, on a server that keeps the zombies' places. */
function lagged(players = 1) {
  const at: [number, number][] = [[10, 16], [10, 17]];
  const r = looterAt(20, 16, at.slice(0, players), { zombies: () => {} });
  setZombieHistoryEnabled(r.w, true);
  for (const p of r.players) {
    p.rewindMaxTicks = REWIND_MAX_TICKS;
    setLoadout(balance, p.loadout, ["hunting_rifle", null]);
  }
  let seq = 0;
  /** One tick: those of `who` shoot at (x, y) as they saw it `back` ticks ago. */
  const shoot = (who: number[], x: number, y: number, back = BACK): void => {
    seq++;
    r.players.forEach((p, i) => {
      const a = Math.atan2(y - p.y, x - p.x);
      setInput(r.w, p.id, { ...NEUTRAL_INPUT, seq, aimX: Math.cos(a), aimY: Math.sin(a), fire: who.includes(i), isMouse: true, viewTick: Math.round((r.w.tick - back) * 100) });
    });
    step(r.w, TICK_DT_S);
  };
  const wait = (n: number): void => {
    for (let i = 0; i < n; i++) shoot([], 20, 16);
  };
  const place = (id: number, x: number, y: number): void => {
    r.w.zombies.x[id] = r.w.zombies.prevX[id] = x;
    r.w.zombies.y[id] = r.w.zombies.prevY[id] = y;
  };
  return { ...r, shoot, wait, place };
}

describe("Story 15.3 with lag", () => {
  for (const [name, state] of [["sneaking", ZOMBIE_STATE.CHASE], ["taking money", ZOMBIE_STATE.STEALING], ["running", ZOMBIE_STATE.FLEEING]] as const)
    it(`it was ${name} where the shooter saw it and is off by now: the shot hits it, and its bag comes back`, () => {
      const r = lagged();
      r.wait(8);
      killAt(r.w, "walker", 21, 16, "p0");
      r.wait(1);
      r.w.zombies.state[r.id] = state;
      if (state === ZOMBIE_STATE.FLEEING) r.w.zombies.spitTicks[r.id] = 200;
      r.wait(BACK + 2);
      // what it does changes, and it is 6 m away at once: only the older place is on the line of fire
      r.w.zombies.state[r.id] = state === ZOMBIE_STATE.FLEEING ? ZOMBIE_STATE.CHASE : ZOMBIE_STATE.FLEEING;
      r.w.zombies.spitTicks[r.id] = 200;
      r.place(r.id, 20, 22);
      r.w.zombies.hp[r.id] = 1;
      for (let i = 0; i < 40 && isZombieAlive(r.w.zombies, r.id); i++) {
        r.shoot([0], 20, 16, Math.min(REWIND_MAX_TICKS, BACK));
        if (i === 0) r.place(r.id, 20, 22);
      }
      expect(isZombieAlive(r.w.zombies, r.id)).toBe(false);
      r.wait(2);
      expect(of(r.ev, "looter.returned").map((e) => e.amount)).toEqual([2]);
      expect(r.players[0]!.wallet).toBe(2 + 30);
    });

  it("without lag the same shot at the older place misses it", () => {
    const r = lagged();
    r.wait(14);
    r.place(r.id, 20, 22);
    r.w.zombies.hp[r.id] = 1;
    for (let i = 0; i < 20; i++) r.shoot([0], 20, 16, 0);
    expect(isZombieAlive(r.w.zombies, r.id)).toBe(true);
  });

  it("gone with the money: a shot that still sees it hits nobody, pays nothing and brings nothing back", () => {
    // (its clock runs in the zombies' system: the real one here)
    const real = looterAt(20, 16, [[10, 16]]);
    setZombieHistoryEnabled(real.w, true);
    const p = real.players[0]!;
    p.rewindMaxTicks = REWIND_MAX_TICKS;
    setLoadout(balance, p.loadout, ["hunting_rifle", null]);
    killAt(real.w, "walker", 21, 16, "p0");
    step(real.w, TICK_DT_S);
    real.w.zombies.state[real.id] = ZOMBIE_STATE.FLEEING;
    real.w.zombies.spitTicks[real.id] = 6;
    let seq = 0;
    let sawIt = 0;
    for (let i = 0; i < 40; i++) {
      const z = real.w.zombies;
      const alive = isZombieAlive(z, real.id) && zombieTypeOf(z, real.id) === "looter";
      if (!alive) sawIt++;
      const a = Math.atan2((z.y[real.id] as number) - p.y, (z.x[real.id] as number) - p.x);
      setInput(real.w, "p0", { ...NEUTRAL_INPUT, seq: ++seq, aimX: Math.cos(a), aimY: Math.sin(a), fire: !alive && sawIt <= BACK, isMouse: true, viewTick: Math.round((real.w.tick - BACK) * 100) });
      step(real.w, TICK_DT_S);
    }
    expect(of(real.ev, "weapon.fired").length).toBeGreaterThan(0);
    expect(of(real.ev, "looter.escaped").map((e) => e.amount)).toEqual([2]);
    expect(of(real.ev, "looter.returned")).toEqual([]);
    expect(of(real.ev, "zombie.killed").filter((e) => e.zombieId === real.id)).toEqual([]);
    expect(p.wallet).toBe(0);
  });

  it("two players shoot it dead on one tick: one kill, one $30, the bag back once, the sum exact", () => {
    const r = lagged(2);
    r.wait(4);
    killAt(r.w, "walker", 21, 16, "p0", ["p1"]);
    r.wait(6);
    expect(allMoney(r.w)).toBe(3);
    r.w.zombies.hp[r.id] = LOOTER_HP;
    r.shoot([0, 1], 20, 16);
    for (let i = 0; i < 60 && isZombieAlive(r.w.zombies, r.id); i++) r.shoot([0, 1], 20, 16);
    r.wait(3);
    expect(of(r.ev, "zombie.killed").filter((e) => e.zombieId === r.id).length).toBe(1);
    expect(of(r.ev, "looter.returned").length).toBe(1);
    const got = r.players.map((p) => p.wallet).sort((a, b) => a - b);
    expect(of(r.ev, "money.earned").filter((e) => e.reason === "kill" && e.amount === 30).length).toBe(1);
    expect(got[0]! + got[1]!).toBe(3 + 30); // the first bullet kills it: the other one hits nobody, no helper
    expect(allMoney(r.w)).toBe(got[0]! + got[1]!);
  });

  it("two kills on one tick by two players into a bag with $1 of room: $1 goes in, the rest is paid", () => {
    const r = lagged(2);
    r.w.zombies.bagOwner[r.id * 4] = "p0";
    r.w.zombies.bagAmount[r.id * 4] = S.bagMax - 1;
    r.w.zombies.spitTicks[r.id] = 100;
    killAt(r.w, "walker", 21, 16, "p0");
    killAt(r.w, "walker", 21, 17, "p1");
    r.wait(1);
    expect(r.players.map((p) => p.wallet)).toEqual([1, 2]);
    expect(allMoney(r.w)).toBe(S.bagMax - 1 + 4);
  });
});
