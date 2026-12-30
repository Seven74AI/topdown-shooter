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

  it("a knock that meets a late burst slides in: no jump while its slide is still drawn; without a knock 1 m stays the limit", () => {
    for (const knock of [true, false]) {
      const { s, right, run, x } = setup();
      right(1);
      run(0.1);
      const from = x();
      for (let i = 2; i <= 10; i++) right(i);
      // 1.4 m against the way it walks, one tick of 8 done
      if (knock) s.patch(fakePlayer(1, { x: from - 1.4, y: Y, ackSeq: 1, knockTicks: 7, knockDx: -127, knockDy: 0, knockStepMm: 250 }));
      let last = from;
      let most = 0;
      let furthest = 0;
      for (let f = 0; f < 60; f++) {
        run(FRAME_S);
        most = Math.max(most, Math.abs(x() - last));
        last = x();
        furthest = Math.max(furthest, Math.abs(x() - from));
      }
      expect(furthest).toBeGreaterThan(1);
      expect(s.predictor.stats.snaps).toBe(knock ? 0 : 1);
      if (knock) expect(most).toBeLessThan(0.6);
    }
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
    expect(missed).toEqual([]); // its own might still come: not yet
    for (let seq = 3; seq <= 10; seq++) {
      right(seq);
      run(0.05);
      s.patch(fakePlayer(1, { x: X + 2 * STEP_M, y: Y, ackSeq: seq, ammo0: 10 }));
    }
    run(0.2);
    expect(missed).toEqual([9]);
  });

  /** Fire held for 6 s against a server with its own fire clock, `mishap` in the middle; what was drawn against what the server fired. */
  const fight = (weapon: string, mishap: "none" | "reset" | "freeze" | "stall", at: number): { server: number; drawn: number; burst: number } => {
    const out = { server: 0, drawn: 0, burst: 0 };
    const s = new TvSurvivor(balance, DOWNTOWN_MAP, "p1", tv, () => out.drawn++);
    const server = new LocalFireClock(balance);
    const me = (ackSeq: number) => fakePlayer(1, { x: X, y: Y, weapon0: weapon, ammo0: 20, ackSeq });
    s.patch(me(0));
    const play = (who: TvSurvivor, input: PlayerInput, quiet?: boolean): void => {
      who.predictor.applyLocal(input);
      if (who.fireClock.step(input, who.gate ?? undefined) && quiet !== true) out.drawn++;
    };
    const shot = { type: "weapon.fired", playerId: "p1", weapon } as SimEvent;
    let seq = 0;
    for (let f = 0; f < 60 * 7; f++) {
      if (f % 3 === 0) {
        seq++;
        const frozen = mishap === "freeze" && seq > at && seq <= at + 20;
        if (mishap === "freeze" && (seq === at + 1 || seq === at + 21)) s.dropInputs();
        if (mishap === "reset" && seq === at) s.reset();
        const input: PlayerInput = { ...NEUTRAL_INPUT, seq, aimX: 1, fire: seq <= 120 };
        if (!frozen) {
          s.push(input);
          if (server.step(input, me(seq - 1))) {
            out.server++;
            s.serverShot(seq, shot);
          }
          s.patch(me(seq));
        }
      }
      if (mishap === "stall" && f >= at * 3 && f < at * 3 + 57) continue; // the page hangs for 0.95 s; the lines go on
      const before = out.drawn;
      s.frame(mishap === "stall" && f === at * 3 + 57 ? 0.95 + FRAME_S : FRAME_S, play);
      out.burst = Math.max(out.burst, out.drawn - before);
    }
    return out;
  };
  for (const weapon of ["pistol", "smg"]) {
    it.each(["none", "reset", "freeze", "stall"] as const)(`${weapon}, fire held: every shot is drawn once (%s)`, (mishap) => {
      for (let at = 40; at < 54; at++) {
        const w = fight(weapon, mishap, at);
        expect(w.server).toBeGreaterThan(12);
        expect(Math.abs(w.drawn - w.server), `${at}: ${JSON.stringify(w)}`).toBeLessThanOrEqual(1);
        if (mishap !== "stall") expect(w.burst).toBeLessThanOrEqual(2);
      }
    });
  }

  it("inputs the server refused (Story 16.3: made while the line was down) never come: the numbers jump, every shot is still drawn once", () => {
    for (let at = 40; at < 54; at++) {
      const missed: number[] = [];
      let drawn = 0;
      const s = new TvSurvivor(balance, DOWNTOWN_MAP, "p1", tv, (tick) => missed.push(tick));
      const server = new LocalFireClock(balance);
      const me = (ackSeq: number) => fakePlayer(1, { x: X, y: Y, ammo0: 20, ackSeq });
      s.patch(me(0));
      const play = (who: TvSurvivor, input: PlayerInput, quiet: boolean): void => {
        who.predictor.applyLocal(input);
        if (who.fireClock.step(input, who.gate ?? undefined) && !quiet) drawn++;
      };
      let fired = 0;
      for (let f = 0; f < 60 * 7; f++) {
        if (f % 3 === 0) {
          const seq = f / 3 + 1;
          const input: PlayerInput = { ...NEUTRAL_INPUT, seq, aimX: 1, fire: seq <= 120 };
          if (seq <= at || seq > at + 15) {
            s.push(input);
            if (server.step(input, me(seq - 1))) {
              fired++;
              s.serverShot(seq, { type: "weapon.fired", playerId: "p1", weapon: "pistol" } as SimEvent);
            }
            s.patch(me(seq));
          }
        }
        s.frame(FRAME_S, play);
      }
      expect(fired).toBeGreaterThan(12);
      expect(Math.abs(drawn + missed.length - fired)).toBeLessThanOrEqual(1);
    }
  });

  it("inputs the server has answered are not played after a hiccup, and late ones show no attack", () => {
    const { s, played } = setup();
    const loud: number[] = [];
    const play = (_: TvSurvivor, input: PlayerInput, quiet: boolean): void => {
      played.push(input.seq);
      if (!quiet) loud.push(input.seq);
    };
    for (let seq = 1; seq <= 20; seq++) {
      s.push({ ...NEUTRAL_INPUT, seq, fire: true, aimX: 1 });
      if (seq <= 12) s.patch(fakePlayer(1, { x: X, y: Y, ackSeq: seq }));
    }
    s.frame(FRAME_S, play);
    expect(played[0]).toBe(13);
    expect(loud).toEqual([17]);
  });

  it("is idle once nothing was played for a moment, and at once when its inputs are dropped", () => {
    const { s, right, run } = setup();
    expect(s.idle).toBe(true);
    for (let i = 1; i <= 2; i++) right(i);
    run(0.06);
    expect(s.idle).toBe(false);
    run(0.05 + tv.flameOutS + 0.02);
    expect(s.idle).toBe(true);
    right(3);
    run(0.04);
    expect(s.idle).toBe(false);
    s.dropInputs();
    expect(s.idle).toBe(true);
  });

  it("an empty seat whose phone still sends makes no fire clock anew", () => {
    const { s, right, run } = setup();
    right(1);
    run(0.1);
    s.reset();
    const clock = s.fireClock;
    for (let i = 2; i < 6; i++) {
      right(i);
      s.reset();
    }
    expect(s.fireClock).toBe(clock);
  });

  it("starts at its even pace", () => {
    const { s, right, played } = setup();
    let first = 0;
    const play = (_: TvSurvivor, input: PlayerInput): void => void played.push(input.seq);
    for (let f = 0; f < 600 && played.length < 3; f++) {
      if (f % 50 === 0) right(f / 50 + 1);
      s.frame(0.001, play);
      if (played.length === 1 && first === 0) first = f;
      if (played.length === 3) expect(f - first).toBeGreaterThan(98); // two steps of 50 ms, not slowed down …
      if (played.length === 3) expect(f - first).toBeLessThan(103); // … nor sped up
    }
    expect(played.length).toBe(3);
  });
});

describe("Story 17.3: a seat of the TV's own computer", () => {
  it("is played the moment its input is made: no play-out wait, and the server's forwarded copy is dropped", () => {
    const { s, played, run, x } = setup();
    const play = (who: TvSurvivor, input: PlayerInput): void => {
      played.push(input.seq);
      who.predictor.applyLocal(input);
    };
    s.setLocal(true);
    expect(s.local).toBe(true);
    expect(s.ready).toBe(false); // starts over from the server's next word
    s.playLocal({ ...NEUTRAL_INPUT, seq: 1, moveX: 1 }, play);
    expect(played).toEqual([]);
    s.patch(fakePlayer(1, { x: X, y: Y }));
    played.length = 0;
    s.setLocal(false);
    s.setLocal(true);
    s.patch(fakePlayer(1, { x: X, y: Y }));
    s.playLocal({ ...NEUTRAL_INPUT, seq: 1, moveX: 1 }, play);
    expect(played).toEqual([1]); // at once, not after `playOutS`
    s.alpha = 1;
    expect(x() - X).toBeCloseTo(STEP_M, 5);
    // the server sends the same input back (16.2's forwarding stays for phones): not played twice
    s.push({ ...NEUTRAL_INPUT, seq: 1, moveX: 1 });
    s.push({ ...NEUTRAL_INPUT, seq: 2, moveX: 1 });
    run(0.3);
    expect(played).toEqual([1]);
    expect(s.starved).toBe(0); // a frame without an input is the seat's own clock's business
    s.playLocal({ ...NEUTRAL_INPUT, seq: 2, moveX: 1 }, play);
    s.playLocal({ ...NEUTRAL_INPUT, seq: 3, moveX: 1 }, play);
    s.alpha = 1;
    expect(x() - X).toBeCloseTo(3 * STEP_M, 5);
    expect(played).toEqual([1, 2, 3]);
  });

  it("a seat taken back counts its inputs from 1 again; given back to a phone, forwarded inputs play again", () => {
    const { s, played, run } = setup();
    const play = (who: TvSurvivor, input: PlayerInput): void => {
      played.push(input.seq);
      who.predictor.applyLocal(input);
    };
    s.setLocal(true);
    s.patch(fakePlayer(1, { x: X, y: Y }));
    for (let seq = 1; seq <= 5; seq++) s.playLocal({ ...NEUTRAL_INPUT, seq, moveX: 1 }, play);
    s.playLocal({ ...NEUTRAL_INPUT, seq: 1, moveX: 1 }, play); // a new connection of the same seat: from the server's next word
    expect(played).toEqual([1, 2, 3, 4, 5]);
    s.patch(fakePlayer(1, { x: X, y: Y }));
    s.playLocal({ ...NEUTRAL_INPUT, seq: 2, moveX: 1 }, play);
    expect(played).toEqual([1, 2, 3, 4, 5, 2]);
    s.setLocal(false);
    s.patch(fakePlayer(1, { x: X, y: Y }));
    played.length = 0;
    for (let seq = 1; seq <= 4; seq++) s.push({ ...NEUTRAL_INPUT, seq, moveX: 1 });
    run(0.4);
    expect(played.length).toBeGreaterThan(2);
  });
});
