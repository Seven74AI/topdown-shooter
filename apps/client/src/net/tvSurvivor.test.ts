import { DOWNTOWN_MAP, NEUTRAL_INPUT, TICK_DT_S, loadBalance, type PlayerInput, type SimEvent } from "@topdown/shared";
import { describe, expect, it } from "vitest";
import { fakePlayer } from "./fakeRoom";
import { LocalFireClock } from "./localFire";
import { TvSurvivor } from "./tvSurvivor";

const balance = loadBalance();
const tv = balance.controls.tv;
const X = 24;
const Y = 16;
const STEP_M = balance.player.speedMps * TICK_DT_S;
const FRAME_S = 1 / 60;

/** A seat at the TV (Story 17.3; since 17.6 the only kind of survivor a TV plays). */
function setup() {
  const missed: number[] = [];
  const played: number[] = [];
  const s = new TvSurvivor(balance, DOWNTOWN_MAP, "p1", tv, (tick) => missed.push(tick));
  const play = (who: TvSurvivor, input: PlayerInput): void => {
    played.push(input.seq);
    who.predictor.applyLocal(input, who.fireClock.moveWeapon, who.fireClock.moveSwapping);
    who.fireClock.step(input, who.gate ?? undefined);
  };
  s.setLocal(true);
  s.patch(fakePlayer(1, { x: X, y: Y }));
  const right = (seq: number, over: Partial<PlayerInput> = {}): void => s.playLocal({ ...NEUTRAL_INPUT, seq, moveX: 1, ...over }, play);
  const run = (sec: number): void => {
    for (let t = 0; t < sec - 1e-9; t += FRAME_S) s.frame(FRAME_S);
  };
  const x = (): number => {
    s.alpha = 1;
    return s.predictor.renderX(1);
  };
  return { s, played, missed, right, run, play, x };
}

describe("Story 17.3 / 17.6: a seat's survivor played on the TV", () => {
  it("is played the moment its input is made, one step each, and a slot nobody sits in is never played", () => {
    const { s, played, right, x, play } = setup();
    right(1);
    expect(played).toEqual([1]);
    expect(x() - X).toBeCloseTo(STEP_M, 5);
    right(2);
    right(3);
    expect(x() - X).toBeCloseTo(3 * STEP_M, 5);
    expect(played).toEqual([1, 2, 3]);
    const empty = new TvSurvivor(balance, DOWNTOWN_MAP, "p2", tv, () => {});
    empty.patch(fakePlayer(2, { x: X, y: Y }));
    empty.playLocal({ ...NEUTRAL_INPUT, seq: 1, moveX: 1 }, play);
    expect(played).toEqual([1, 2, 3]);
    expect(s.local).toBe(true);
    expect(empty.local).toBe(false);
  });

  it("a seat just taken starts over from the server's next word", () => {
    const s = new TvSurvivor(balance, DOWNTOWN_MAP, "p1", tv, () => {});
    const played: number[] = [];
    const play = (who: TvSurvivor, input: PlayerInput): void => {
      played.push(input.seq);
      who.predictor.applyLocal(input);
    };
    s.patch(fakePlayer(1, { x: X, y: Y }));
    s.setLocal(true);
    expect(s.ready).toBe(false);
    s.playLocal({ ...NEUTRAL_INPUT, seq: 1, moveX: 1 }, play);
    expect(played).toEqual([]);
    s.patch(fakePlayer(1, { x: X, y: Y }));
    s.playLocal({ ...NEUTRAL_INPUT, seq: 2, moveX: 1 }, play);
    expect(played).toEqual([2]);
  });

  it("a patch is the server's word after its input: applied at once, no correction when the TV got there the same way", () => {
    const { s, right } = setup();
    right(1);
    right(2);
    right(3);
    s.patch(fakePlayer(1, { x: X + 3 * STEP_M, y: Y, ackSeq: 3 }));
    expect(s.gate?.ackSeq).toBe(3);
    expect(s.predictor.stats.corrections).toBe(0);
  });

  it("inputs that count from one again, or an ack that goes back, are a new seat", () => {
    for (const again of ["input", "ack"] as const) {
      const { s, right, x } = setup();
      for (let i = 1; i <= 4; i++) right(i);
      s.patch(fakePlayer(1, { x: X + 4 * STEP_M, y: Y, ackSeq: 4 }));
      if (again === "input") {
        right(1);
        expect(s.ready).toBe(false);
      }
      s.patch(fakePlayer(1, { x: 10, y: Y, ackSeq: 0 }));
      expect(s.ready).toBe(true);
      expect(x()).toBeCloseTo(10, 6);
    }
  });

  it("dropped inputs move nobody", () => {
    const { s, right, run, x } = setup();
    for (let i = 1; i <= 3; i++) right(i);
    s.dropInputs();
    s.patch(fakePlayer(1, { x: X, y: Y, ackSeq: 3 }));
    run(1.5);
    expect(x()).toBeCloseTo(X, 2);
  });

  it("a shot of the server that was played here isn't drawn twice; one that wasn't is drawn once", () => {
    const { s, right, missed } = setup();
    const shot = { type: "weapon.fired", playerId: "p1" } as SimEvent;
    right(1, { fire: true, aimX: 1 });
    expect(s.fireClock.shotsFired).toBe(1);
    s.serverShot(5, shot);
    s.patch(fakePlayer(1, { x: X + STEP_M, y: Y, ackSeq: 1, ammo0: 11 }));
    expect(missed).toEqual([]);
    right(2);
    s.serverShot(9, shot); // the server fired where the TV's clock didn't
    s.patch(fakePlayer(1, { x: X + 2 * STEP_M, y: Y, ackSeq: 2, ammo0: 10 }));
    expect(missed).toEqual([]); // its own might still come: not yet
    for (let seq = 3; seq <= 10; seq++) {
      right(seq);
      s.patch(fakePlayer(1, { x: X + 2 * STEP_M, y: Y, ackSeq: seq, ammo0: 10 }));
    }
    expect(missed).toEqual([9]);
  });

  /** Fire held for 6 s against a server with its own fire clock, `mishap` in the middle; what was drawn against what the server fired. */
  const fight = (weapon: string, mishap: "none" | "reset" | "freeze" | "refused", at: number): { server: number; drawn: number; burst: number } => {
    const out = { server: 0, drawn: 0, burst: 0 };
    const s = new TvSurvivor(balance, DOWNTOWN_MAP, "p1", tv, () => out.drawn++);
    const server = new LocalFireClock(balance);
    const me = (ackSeq: number) => fakePlayer(1, { x: X, y: Y, weapon0: weapon, ammo0: 20, ackSeq });
    s.setLocal(true);
    s.patch(me(0));
    const play = (who: TvSurvivor, input: PlayerInput): void => {
      who.predictor.applyLocal(input);
      if (who.fireClock.step(input, who.gate ?? undefined)) out.drawn++;
    };
    const shot = { type: "weapon.fired", playerId: "p1", weapon } as SimEvent;
    for (let seq = 1; seq <= 140; seq++) {
      const before = out.drawn;
      // freeze: the seat sends nothing for a second (the World stands still); refused: it sends, the server throws them away
      const frozen = mishap === "freeze" && seq > at && seq <= at + 20;
      const refused = mishap === "refused" && seq > at && seq <= at + 15;
      if (mishap === "freeze" && (seq === at + 1 || seq === at + 21)) s.dropInputs();
      if (mishap === "reset" && seq === at) {
        s.reset();
        s.patch(me(seq - 1));
      }
      const input: PlayerInput = { ...NEUTRAL_INPUT, seq, aimX: 1, fire: seq <= 120 };
      if (!frozen) {
        s.playLocal(input, play);
        if (!refused) {
          if (server.step(input, me(seq - 1))) {
            out.server++;
            s.serverShot(seq, shot);
          }
          s.patch(me(seq));
        }
      }
      for (let f = 0; f < 3; f++) s.frame(FRAME_S);
      out.burst = Math.max(out.burst, out.drawn - before);
    }
    return out;
  };
  for (const weapon of ["pistol", "smg"]) {
    it.each(["none", "reset", "freeze"] as const)(`${weapon}, fire held: every shot is drawn once (%s)`, (mishap) => {
      for (let at = 40; at < 54; at++) {
        const w = fight(weapon, mishap, at);
        expect(w.server).toBeGreaterThan(12);
        expect(Math.abs(w.drawn - w.server), `${at}: ${JSON.stringify(w)}`).toBeLessThanOrEqual(1);
        expect(w.burst).toBeLessThanOrEqual(2);
      }
    });
  }

  it("inputs the server threw away (the World stood still for it): the TV's shots of that time are its own, the rest is drawn once", () => {
    for (let at = 40; at < 54; at++) {
      const w = fight("pistol", "refused", at);
      expect(w.server).toBeGreaterThan(12);
      // 15 steps of fire the server never saw: at most the shots of 0.75 s more on the TV, never fewer than the server's
      expect(w.drawn, `${at}: ${JSON.stringify(w)}`).toBeGreaterThanOrEqual(w.server - 1);
      expect(w.drawn - w.server).toBeLessThanOrEqual(Math.ceil(0.75 * balance.weapons.pistol!.rateHz) + 1);
    }
  });

  it("is idle once nothing was played for a moment", () => {
    const { s, right, run } = setup();
    expect(s.idle).toBe(true);
    right(1);
    expect(s.idle).toBe(false);
    run(tv.flameOutS + 0.02);
    expect(s.idle).toBe(true);
    right(2);
    expect(s.idle).toBe(false);
  });

  it("an emptied seat makes no fire clock anew while nothing is played", () => {
    const { s, right } = setup();
    right(1);
    s.reset();
    const clock = s.fireClock;
    for (let i = 0; i < 4; i++) s.reset();
    expect(s.fireClock).toBe(clock);
  });

  it("a seat taken back counts its inputs from 1 again", () => {
    const { s, played, right } = setup();
    for (let seq = 1; seq <= 5; seq++) right(seq);
    right(1); // a new connection of the same seat: from the server's next word
    expect(played).toEqual([1, 2, 3, 4, 5]);
    s.patch(fakePlayer(1, { x: X, y: Y }));
    right(2);
    expect(played).toEqual([1, 2, 3, 4, 5, 2]);
  });
});
