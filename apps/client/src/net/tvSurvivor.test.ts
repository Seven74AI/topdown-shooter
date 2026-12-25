import { DOWNTOWN_MAP, NEUTRAL_INPUT, TICK_DT_S, loadBalance, type PlayerInput, type SimEvent } from "@topdown/shared";
import { describe, expect, it } from "vitest";
import { fakePlayer } from "./fakeRoom";
import { TvSurvivor } from "./tvSurvivor";

const balance = loadBalance();
const tv = balance.controls.tv;
const X = 24;
const Y = 16;
const STEP_M = balance.player.speedMps * TICK_DT_S;
const FRAME_S = 1 / 60;

function setup() {
  const missed: number[] = [];
  const played: number[] = [];
  const s = new TvSurvivor(balance, DOWNTOWN_MAP, "p1", tv, (tick) => missed.push(tick));
  const play = (who: TvSurvivor, input: PlayerInput): void => {
    played.push(input.seq);
    who.predictor.applyLocal(input, who.fireClock.moveWeapon, who.fireClock.moveSwapping);
    who.fireClock.step(input, who.gate ?? undefined);
  };
  s.patch(fakePlayer(1, { x: X, y: Y }));
  const right = (seq: number, over: Partial<PlayerInput> = {}): void => s.push({ ...NEUTRAL_INPUT, seq, moveX: 1, ...over });
  const run = (sec: number): void => {
    for (let t = 0; t < sec - 1e-9; t += FRAME_S) s.frame(FRAME_S, play);
  };
  return { s, played, missed, right, run, x: () => s.predictor.renderX(s.alpha) };
}

describe("Story 16.4: a phone's survivor played on the TV", () => {
  it("moves half a step after the first input, then evenly, whenever the inputs come", () => {
    const { s, right, x, played } = setup();
    const play = (who: TvSurvivor, input: PlayerInput): void => {
      played.push(input.seq);
      who.predictor.applyLocal(input);
    };
    let seq = 0;
    let t = 0;
    let first = -1;
    let least = Infinity;
    let last = X;
    // every 50 ms ± 20
    const due = Array.from({ length: 41 }, (_, i) => i * 0.05 + (i % 3) * 0.01);
    while (t < 1.2) { // the bus is 5.6 m away
      while (seq < due.length && due[seq]! <= t) right(++seq);
      s.frame(FRAME_S, play);
      t += FRAME_S;
      if (first < 0 && x() > X) first = t;
      if (t > 0.3) least = Math.min(least, x() - last);
      last = x();
    }
    expect(first).toBeLessThan(tv.playOutS + 3 * FRAME_S);
    expect(s.starved).toBe(0);
    expect(least).toBeGreaterThan(balance.player.speedMps * FRAME_S * (1 - tv.playOutRate) - 1e-6); // no frame stands still
    expect(played).toEqual(played.map((_, i) => i + 1));
  });

  it("runs dry: it stands at the end of the step, and goes on without a jump", () => {
    const { s, right, run, x } = setup();
    right(1);
    right(2);
    run(0.3);
    expect(x()).toBeCloseTo(X + 2 * STEP_M, 6);
    expect(s.starved).toBe(1);
    right(3);
    run(0.2);
    expect(x()).toBeCloseTo(X + 3 * STEP_M, 6);
  });

  it("a stall's worth of inputs at once: the surplus plays now and the drawn survivor glides", () => {
    const { s, right, run, x, played } = setup();
    for (let i = 1; i <= 8; i++) right(i);
    const before = x();
    run(FRAME_S);
    expect(played.length).toBeGreaterThanOrEqual(8 - Math.ceil(tv.playOutMaxS / TICK_DT_S));
    expect(x() - before).toBeLessThan(0.5); // 4 steps at once are 0.9 m
    run(1.2);
    expect(played.length).toBe(8);
    expect(x()).toBeCloseTo(X + 8 * STEP_M, 2);
    expect(s.predictor.stats.snaps).toBe(0);
  });

  it("a patch ahead of what was played waits for its input", () => {
    const { s, right, run } = setup();
    right(1);
    right(2);
    right(3);
    s.patch(fakePlayer(1, { x: X + 3 * STEP_M, y: Y, ackSeq: 3 }));
    expect(s.gate?.ackSeq).toBe(0);
    run(0.4);
    expect(s.gate?.ackSeq).toBe(3);
    expect(s.predictor.stats.corrections).toBe(0);
  });

  it("inputs that count from one again, or an ack that goes back, are a new seat", () => {
    for (const again of ["input", "ack"] as const) {
      const { s, right, run, x } = setup();
      for (let i = 1; i <= 4; i++) right(i);
      run(0.4);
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
    run(0.06);
    s.dropInputs();
    s.patch(fakePlayer(1, { x: X, y: Y, ackSeq: 3 }));
    run(1.5);
    expect(s.queued).toBe(0);
    expect(x()).toBeCloseTo(X, 2);
  });

  it("a shot of the server that was played here isn't drawn twice; one that wasn't is drawn once", () => {
    const { s, right, run, missed } = setup();
    const shot = { type: "weapon.fired", playerId: "p1" } as SimEvent;
    right(1, { fire: true, aimX: 1 });
    run(0.2);
    expect(s.fireClock.shotsFired).toBe(1);
    s.serverShot(5, shot);
    s.patch(fakePlayer(1, { x: X + STEP_M, y: Y, ackSeq: 1, ammo0: 11 }));
    expect(missed).toEqual([]);
    right(2);
    run(0.2);
    s.serverShot(9, shot); // the server fired where the TV's clock didn't
    s.patch(fakePlayer(1, { x: X + 2 * STEP_M, y: Y, ackSeq: 2, ammo0: 10 }));
    s.patch(fakePlayer(1, { x: X + 2 * STEP_M, y: Y, ackSeq: 2, ammo0: 10 }));
    expect(missed).toEqual([9]);
  });
});
