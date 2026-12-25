import { describe, expect, it } from "vitest";
import { REWIND_MAX_TICKS, TICK_DT_S } from "../config/constants";
import { setZombieHistoryEnabled } from "../combat/rewind";
import { setLoadout } from "../combat/loadout";
import { ticksFor } from "../core/time";
import { setInput, step } from "../core/world";
import { NEUTRAL_INPUT } from "../net/input";
import { S, balance, frozen, place, spot, stalkerAt } from "./stalker.testkit";
import { isZombieAlive } from "./zombiePool";
import { ZOMBIE_STATE } from "./zombieTypes";

/** Story 15.4 with lag: shots at the Stalker as the shooter's screen showed it, round every change of what it does. */
const BACK = 4;

/** Shooters 10 m west of a Stalker, on a server that keeps the zombies' places. */
function lagged(players = 1, zombies = false) {
  const at: [number, number, number][] = [[10, 16, 0], [10, 17, 0]];
  const r = stalkerAt(20, 16, at.slice(0, players), { systems: zombies ? {} : { zombies: () => {} } });
  setZombieHistoryEnabled(r.w, true);
  for (const p of r.players) {
    p.wallet = 0;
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
  return { ...r, shoot, wait };
}

describe("Story 15.4 with lag", () => {
  const { CHASE, WINDUP, FROZEN, FROZEN_NEAR, RUSH } = ZOMBIE_STATE;
  for (const [name, saw, now] of [
    ["running, frozen by now", CHASE, FROZEN],
    ["opening its arms, frozen by now", WINDUP, FROZEN_NEAR],
    ["frozen, running by now", FROZEN, CHASE],
    ["frozen with its hands up, rushing by now", FROZEN_NEAR, RUSH],
  ] as const) {
    const shotAtOldPlace = (back: number) => {
      const r = lagged();
      r.w.zombies.state[r.id] = saw;
      r.wait(BACK + 6);
      r.w.zombies.state[r.id] = now; // and it is 6 m off: only the older place is on the line of fire
      place(r.w, r.id, 20, 22);
      r.w.zombies.hp[r.id] = 1;
      r.shoot([0], 20, 16, back);
      const at = spot(r.w, r.id);
      for (let i = 0; i < 12 && isZombieAlive(r.w.zombies, r.id); i++) r.shoot([], 20, 16, back);
      return { alive: isZombieAlive(r.w.zombies, r.id), at, wallet: r.players[0]!.wallet, fired: r.ev.filter((e) => e.type === "weapon.fired").length };
    };
    it(`it was ${name}: the shot hits it where the shooter saw it and pays; without lag it misses`, () => {
      expect(shotAtOldPlace(BACK)).toEqual({ alive: false, at: [20, 22], wallet: 20, fired: 1 });
      expect(shotAtOldPlace(0)).toEqual({ alive: true, at: [20, 22], wallet: 0, fired: 1 });
    });
  }

  it("a shot from the past doesn't push the frozen one, nor thaw it", () => {
    const r = lagged(1, true);
    r.wait(6);
    const at = spot(r.w, r.id);
    expect(frozen(r.w, r.id)).toBe(true);
    r.w.zombies.hp[r.id] = 1000;
    for (let i = 0; i < 60; i++) {
      r.shoot([0], 20, 16);
      expect([frozen(r.w, r.id), ...spot(r.w, r.id)]).toEqual([true, ...at]);
    }
    expect(r.w.zombies.hp[r.id]).toBeLessThan(1000);
  });

  it("two players shoot it dead on one tick: one kill, one $20", () => {
    const r = lagged(2);
    r.w.zombies.state[r.id] = FROZEN;
    r.wait(BACK + 6);
    r.w.zombies.hp[r.id] = 1;
    r.shoot([0, 1], 20, 16);
    r.wait(12);
    expect(r.ev.filter((e) => e.type === "weapon.fired").length).toBe(2);
    expect(r.ev.filter((e) => e.type === "zombie.killed" && e.zombieId === r.id).length).toBe(1);
    expect(r.players.map((p) => p.wallet).sort((a, b) => a - b)).toEqual([0, 20]);
  });

  it("the watcher drops out of the run: it stands its 0.25 s, then runs; back and looking, it freezes on that tick", () => {
    const r = lagged(1, true);
    r.wait(6);
    const p = r.players[0]!;
    p.status = "out"; // a held seat
    const states: boolean[] = [];
    for (let i = 0; i <= ticksFor(S.lingerS); i++) {
      step(r.w, TICK_DT_S);
      states.push(frozen(r.w, r.id));
    }
    expect(states).toEqual([...Array<boolean>(ticksFor(S.lingerS)).fill(true), false]);
    p.status = "alive";
    r.wait(1);
    expect(frozen(r.w, r.id)).toBe(true);
  });
});
