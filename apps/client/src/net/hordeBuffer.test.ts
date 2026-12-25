import { describe, expect, it } from "vitest";
import {
  stateOfTypeState,
  HORDE_MAX_FRAME_BYTES,
  HORDE_MISSING_TICKS,
  ZOMBIE_STATE,
  ZOMBIE_TYPES,
  SCREAM_RUSH_BIT,
  FROZEN_RUSH_BIT,
  isFrozenState,
  isRushing,
  screamElapsedTicks,
  TICK_DT_S,
  createWorld,
  zombieTypeIndex,
  hordeFrameBytes,
  loadBalance,
  packTypeState,
  typeOfTypeState,
  writeHordeHeader,
  writeHordeRecord,
  wireType,
  zombieNetId,
} from "@topdown/shared";
import { HORDE_RING_SIZE, HordeBuffer, HordeSample } from "./hordeBuffer";
import { HordeDecoder } from "./hordeDecoder";
import { mirrorZombies } from "./mirrorZombies";

interface Z {
  netId: number;
  x: number;
  y: number;
  heading?: number;
  state?: number;
  /** The record's "sped up" bit. */
  boosted?: boolean;
  /** `ZOMBIE_TYPES` index (default 0, Walker). */
  type?: number;
}

const scratch = new Uint8Array(HORDE_MAX_FRAME_BYTES);
const view = new DataView(scratch.buffer);

/** A frame as the server writes it (shared format writers). */
function frame(tick: number, zs: Z[]): Uint8Array {
  writeHordeHeader(view, tick, zs.length);
  zs.forEach((z, i) => writeHordeRecord(view, i, z.netId, z.x, z.y, z.heading ?? 0, packTypeState(wireType(z.type ?? 0, z.boosted === true), z.state ?? ZOMBIE_STATE.CHASE)));
  return scratch.slice(0, hordeFrameBytes(zs.length));
}

function setup() {
  const buffer = new HordeBuffer();
  const decoder = new HordeDecoder(buffer);
  const out = new HordeSample();
  const push = (tick: number, zs: Z[]): boolean => decoder.receive(frame(tick, zs));
  const sample = (renderTick: number): Map<number, { x: number; y: number; heading: number }> => {
    buffer.sample(renderTick, out);
    const m = new Map<number, { x: number; y: number; heading: number }>();
    for (let i = 0; i < out.count; i++) m.set(out.netId[i] as number, { x: out.x[i] as number, y: out.y[i] as number, heading: out.heading[i] as number });
    return m;
  };
  return { buffer, decoder, push, sample, out };
}

const A = zombieNetId(3, 0);
const B = zombieNetId(4, 0);

describe("HordeBuffer", () => {
  it("Story 3.8: a Runner at 4 m/s drawn at 60 Hz moves in even steps (no stutter) and keeps its type", () => {
    const { push, sample, out } = setup();
    const R = zombieNetId(7, 1);
    const runner = zombieTypeIndex("runner");
    const step = 4.0 * TICK_DT_S; // 0.2 m per server tick
    let pushed = -1;
    const arrive = (upTo: number) => {
      // Frames arrive a little ahead of the render tick (the ring keeps the last HORDE_RING_SIZE).
      while (pushed < upTo) {
        pushed++;
        push(100 + pushed, [{ netId: R, x: 5 + pushed * step, y: 10, type: runner }]);
      }
    };
    arrive(3);
    let prev = sample(100).get(R)?.x ?? 0;
    const frames = 3 * 40; // 60 Hz render ticks across 40 server ticks (2 s)
    for (let f = 1; f <= frames; f++) {
      arrive(Math.ceil(f / 3) + 3);
      const x = sample(100 + f / 3).get(R)?.x ?? 0;
      expect(x - prev).toBeCloseTo(step / 3, 3); // 0.0667 m per frame, within 1 mm
      prev = x;
    }
    expect(typeOfTypeState(out.typeState[0] as number)).toBe(runner);
  });

  it("lerps a zombie at t = 0.5; heading from A before the half, from B after", () => {
    const { push, sample } = setup();
    push(10, [{ netId: A, x: 1, y: 2, heading: 10 }]);
    push(11, [{ netId: A, x: 2, y: 4, heading: 20 }]);
    const mid = sample(10.5).get(A);
    expect(mid?.x).toBeCloseTo(1.5, 5);
    expect(mid?.y).toBeCloseTo(3, 5);
    expect(mid?.heading).toBe(20);
    expect(sample(10.25).get(A)?.heading).toBe(10);
  });

  it("holds the newest frame past it (no extrapolation) and shows the oldest before it", () => {
    const { push, sample } = setup();
    push(10, [{ netId: A, x: 1, y: 1 }]);
    push(11, [{ netId: A, x: 2, y: 1 }]);
    expect(sample(14).get(A)?.x).toBeCloseTo(2, 5);
    expect(sample(3).get(A)?.x).toBeCloseTo(1, 5);
  });

  it("Story 8.9 (D4): holds a zombie missing from frames until the render tick is 3 ticks (150 ms) past the first frame that lacked it", () => {
    const { push, sample } = setup();
    push(1, [{ netId: A, x: 1, y: 1 }, { netId: B, x: 5, y: 5 }]);
    push(2, [{ netId: A, x: 2, y: 1 }, { netId: B, x: 6, y: 5 }]);
    expect(sample(2).get(B)?.x).toBeCloseTo(6, 5);
    push(3, [{ netId: A, x: 3, y: 1 }]);
    expect(sample(3).get(B)?.x).toBeCloseTo(6, 5); // held at its last sampled position
    push(4, [{ netId: A, x: 4, y: 1 }]);
    push(5, [{ netId: A, x: 5, y: 1 }]);
    push(6, [{ netId: A, x: 6, y: 1 }]);
    expect(HORDE_MISSING_TICKS).toBe(3);
    expect(sample(5.9).get(B)?.x).toBeCloseTo(6, 5); // 145 ms of missing render time: still there
    const s = sample(6); // 150 ms past frame 3, the first without it
    expect(s.has(B)).toBe(false);
    expect(s.get(A)?.x).toBeCloseTo(6, 5);
  });

  it("Story 8.9 (F5): three frames without a margin zombie landing in one burst don't remove it while the render tick is behind them", () => {
    const { push, sample } = setup();
    push(1, [{ netId: A, x: 1, y: 1 }, { netId: B, x: 5, y: 5 }]);
    push(2, [{ netId: A, x: 2, y: 1 }, { netId: B, x: 6, y: 5 }]);
    expect(sample(1.5).has(B)).toBe(true);
    // A stall: frames 3–5 (B just outside the margin for them) arrive in one task, then 6 has B again.
    push(3, [{ netId: A, x: 3, y: 1 }]);
    push(4, [{ netId: A, x: 4, y: 1 }]);
    push(5, [{ netId: A, x: 5, y: 1 }]);
    for (const t of [2, 2.5, 3, 4, 5.5]) expect(sample(t).has(B)).toBe(true); // the old missing-3 rule dropped it here
    push(6, [{ netId: A, x: 6, y: 1 }, { netId: B, x: 7, y: 5 }]);
    expect(sample(5.9).has(B)).toBe(true);
    expect(sample(6).get(B)?.x).toBeCloseTo(7, 5);
  });

  it("Story 8.9: a zombie really gone leaves 150 ms of render time after the first frame without it, not later", () => {
    const { push, sample } = setup();
    push(1, [{ netId: B, x: 5, y: 5 }]);
    expect(sample(1).has(B)).toBe(true);
    for (let t = 2; t <= 8; t++) push(t, []);
    expect(sample(3).has(B)).toBe(true);
    expect(sample(4.9).has(B)).toBe(true);
    expect(sample(5).has(B)).toBe(false); // first frame without it: 2; 2 + 3 = 5
    expect(sample(8).has(B)).toBe(false);
  });

  it("a zombie back within 2 frames keeps showing (no flicker at the margin)", () => {
    const { push, sample } = setup();
    push(1, [{ netId: B, x: 5, y: 5 }]);
    sample(1);
    push(2, []);
    push(3, []);
    push(4, [{ netId: B, x: 7, y: 5 }]);
    for (const t of [1.5, 2, 2.5, 3, 3.5, 4]) expect(sample(t).has(B)).toBe(true);
  });

  it("markDead hides it at once, and a later frame with the same net id stays hidden", () => {
    const { buffer, push, sample } = setup();
    push(1, [{ netId: A, x: 1, y: 1 }, { netId: B, x: 2, y: 2 }]);
    push(2, [{ netId: A, x: 1, y: 1 }, { netId: B, x: 2, y: 2 }]);
    buffer.markDead(A);
    expect(sample(1.5).has(A)).toBe(false);
    push(3, [{ netId: A, x: 1, y: 1 }, { netId: B, x: 2, y: 2 }]); // sent before the server freed the slot
    expect(sample(3).has(A)).toBe(false);
    expect(sample(3).has(B)).toBe(true);
  });

  it("killAt hides the net id only once the render tick reaches the kill", () => {
    const { buffer, push, sample } = setup();
    push(1, [{ netId: A, x: 1, y: 1 }]);
    push(2, [{ netId: A, x: 1, y: 1 }]);
    push(3, []);
    buffer.killAt(3, A);
    expect(sample(2).has(A)).toBe(true);
    expect(sample(2.9).has(A)).toBe(true); // held while the kill is ahead of the render tick
    expect(sample(3).has(A)).toBe(false);
  });

  it("a killed zombie stays drawn until its kill tick even when 3+ empty frames already arrived (review)", () => {
    const { buffer, push, sample } = setup();
    for (let t = 1; t <= 5; t++) push(t, [{ netId: A, x: 2, y: 2 }]);
    buffer.killAt(6, A); // killed on tick 6: the server stops sending it from frame 6
    for (let t = 6; t <= 9; t++) push(t, []);
    const visible = [4, 4.5, 5, 5.5, 5.99, 6, 7, 10].map((rt) => sample(rt).has(A));
    expect(visible).toEqual([true, true, true, true, true, false, false, false]);
  });

  it("a reused slot (new generation) is never interpolated from the dead zombie", () => {
    const { buffer, push, sample } = setup();
    const old = zombieNetId(7, 4);
    const next = zombieNetId(7, 5);
    push(100, [{ netId: old, x: 10, y: 10 }]);
    buffer.killAt(101, old);
    push(101, []);
    for (let t = 102; t <= 120; t++) push(t, []); // the server holds the slot 20 ticks
    push(121, [{ netId: next, x: 40, y: 30 }]); // reused far away
    push(122, [{ netId: next, x: 40.1, y: 30 }]);
    sample(101);
    const s = sample(120.5); // between the empty frame and the first one with the new zombie
    expect(s.has(old)).toBe(false);
    expect(s.get(next)?.x).toBeCloseTo(40, 5); // at its own position, no lerp from (10, 10)
    expect(s.get(next)?.y).toBeCloseTo(30, 5);
    expect(sample(121.5).get(next)?.x).toBeCloseTo(40.05, 5);
  });

  it("a new generation in consecutive frames shows at B's position, not lerped", () => {
    const { push, sample } = setup();
    push(1, [{ netId: zombieNetId(7, 1), x: 10, y: 10 }]);
    push(2, [{ netId: zombieNetId(7, 2), x: 30, y: 20 }]);
    const s = sample(1.5);
    expect(s.get(zombieNetId(7, 2))?.x).toBeCloseTo(30, 5);
    expect(s.has(zombieNetId(7, 1))).toBe(false);
  });

  it("ignores out-of-order and duplicate frames, counts bad lengths", () => {
    const { decoder, buffer, push } = setup();
    expect(push(5, [{ netId: A, x: 1, y: 1 }])).toBe(true);
    expect(push(5, [{ netId: A, x: 9, y: 9 }])).toBe(false);
    expect(push(4, [{ netId: A, x: 9, y: 9 }])).toBe(false);
    expect(decoder.staleFrames).toBe(2);
    expect(decoder.receive(frame(6, [{ netId: A, x: 1, y: 1 }]).subarray(0, 10))).toBe(false);
    expect(decoder.receive("nope")).toBe(false);
    expect(decoder.decodeErrors).toBe(2);
    expect(decoder.framesReceived).toBe(1);
    expect(buffer.latestTick).toBe(5);
    expect(buffer.size).toBe(1);
  });

  it("keeps the last HORDE_RING_SIZE frames", () => {
    const { buffer, push, sample } = setup();
    for (let t = 1; t <= 20; t++) push(t, [{ netId: A, x: t, y: 0 }]);
    expect(buffer.size).toBe(HORDE_RING_SIZE);
    expect(sample(1).get(A)?.x).toBeCloseTo(20 - HORDE_RING_SIZE + 1, 5); // before the oldest held
  });

  it("mirrorZombies writes the sample into the pool and frees slots not shown", () => {
    const { push, sample, out } = setup();
    const world = createWorld({ balance: loadBalance(), seed: 0, systems: { waves: () => {} } });
    const z = world.zombies;
    push(1, [{ netId: zombieNetId(3, 9), x: 1.5, y: 2.5, heading: 64, state: ZOMBIE_STATE.RUSH }, { netId: B, x: 4, y: 4 }]);
    sample(1);
    mirrorZombies(out, world);
    expect(z.aliveCount).toBe(2);
    expect(z.x[3]).toBeCloseTo(1.5, 5);
    expect(z.prevX[3]).toBeCloseTo(1.5, 5);
    expect(z.generation[3]).toBe(9);
    expect(z.heading[3]).toBe(64);
    expect(z.state[3]).toBe(ZOMBIE_STATE.RUSH);
    expect(z.alivePos[4]).toBeGreaterThanOrEqual(0);
    push(2, [{ netId: B, x: 4, y: 4 }]);
    out.count = 0;
    out.netId[0] = B;
    out.count = 1;
    mirrorZombies(out, world);
    expect(z.aliveCount).toBe(1);
    expect(z.alivePos[3]).toBe(-1);
    expect(z.state[3]).toBe(ZOMBIE_STATE.FREE);
    expect(z.aliveIds[0]).toBe(4);
  });

  it("Story 14.3: a warning Screamer's heading byte becomes its elapsed ticks, always with its own state, and leaves the heading alone", () => {
    const { push, sample, out } = setup();
    const world = createWorld({ balance: loadBalance(), seed: 0, systems: { waves: () => {} } });
    const type = ZOMBIE_TYPES.indexOf("screamer");
    push(1, [{ netId: B, x: 4, y: 4, heading: 200, type, state: ZOMBIE_STATE.CHASE }]);
    push(2, [{ netId: B, x: 4, y: 4, heading: 0, type, state: ZOMBIE_STATE.WINDUP }]);
    push(3, [{ netId: B, x: 4, y: 4, heading: 1, type, state: ZOMBIE_STATE.WINDUP }]);
    push(4, [{ netId: B, x: 4, y: 4, heading: 0, type, state: ZOMBIE_STATE.SCREAM }]);
    push(5, [{ netId: B, x: 4, y: 4, heading: 130, type, state: ZOMBIE_STATE.CHASE }]);
    for (const [at, elapsed, heading] of [[0.5, -1, 200], [1, 0, 200], [1.2, 0, 200], [2.2, 1, 200], [3.2, 0, 200], [4.2, -1, 130], [5, -1, 130]] as const) {
      sample(at);
      mirrorZombies(out, world);
      expect([at, screamElapsedTicks(world, 4), world.zombies.heading[4]]).toEqual([at, elapsed, heading]);
    }
  });

  it("Story 14.3 review L2: a rushing Screamer keeps its red mark while it screams; the next scream without the bit has none", () => {
    const { push, sample, out } = setup();
    const world = createWorld({ balance: loadBalance(), seed: 0, systems: { waves: () => {} } });
    const type = ZOMBIE_TYPES.indexOf("screamer");
    push(1, [{ netId: B, x: 4, y: 4, heading: 29, type, state: ZOMBIE_STATE.RUSH_WINDUP }]);
    push(2, [{ netId: B, x: 4, y: 4, heading: SCREAM_RUSH_BIT, type, state: ZOMBIE_STATE.SCREAM }]);
    push(3, [{ netId: B, x: 4, y: 4, heading: SCREAM_RUSH_BIT + 23, type, state: ZOMBIE_STATE.SCREAM }]);
    push(4, [{ netId: B, x: 4, y: 4, heading: 0, type, state: ZOMBIE_STATE.SCREAM }]);
    push(5, [{ netId: B, x: 4, y: 4, heading: 1, type, state: ZOMBIE_STATE.CHASE }]);
    for (const [at, elapsed, rushes] of [[0.5, 29, true], [1.5, 0, true], [2.5, 23, true], [3.5, 0, false], [5, -1, false]] as const) {
      sample(at);
      mirrorZombies(out, world);
      expect([at, screamElapsedTicks(world, 4), isRushing(world, 4)]).toEqual([at, elapsed, rushes]);
    }
  });

  it("Story 15.6: the pool's list of Linemen is the drawn ones, each once, whatever comes and goes", () => {
    const { push, sample, out } = setup();
    const world = createWorld({ balance: loadBalance(), seed: 0, systems: { waves: () => {} } });
    const type = ZOMBIE_TYPES.indexOf("lineman");
    push(1, [{ netId: A, x: 1, y: 1, type }, { netId: B, x: 4, y: 4, type }]);
    push(2, [{ netId: A, x: 1, y: 1, type }, { netId: B, x: 4, y: 4, type }]);
    push(3, [{ netId: A, x: 1, y: 1 }, { netId: B, x: 4, y: 4, type }]);
    const got: number[][] = [];
    for (const at of [1, 1.5, 3]) {
      sample(at);
      mirrorZombies(out, world);
      got.push(Array.from(world.zombies.drainIds.subarray(0, world.zombies.drainCount)).sort());
    }
    expect(got).toEqual([[3, 4], [3, 4], [4]]);
  });

  describe("Story 15.4: a Stalker that freezes", () => {
    const type = ZOMBIE_TYPES.indexOf("stalker");
    const { CHASE, FROZEN, FROZEN_NEAR } = ZOMBIE_STATE;
    const S = (x: number, state: number, heading = 100): Z => ({ netId: B, x, y: 4, heading, type, state });
    /** What the screen shows between ticks `from` and `to`: [x, state, heading] every tenth of a tick. */
    function film(frames: [number, Z][], from: number, to: number): [number, number, number][] {
      const { push, sample, out } = setup();
      const world = createWorld({ balance: loadBalance(), seed: 0, systems: { waves: () => {} } });
      for (const [tick, z] of frames) push(tick, [z]);
      const shots: [number, number, number][] = [];
      for (let k = Math.round(from * 10); k <= Math.round(to * 10); k++) {
        sample(k / 10);
        mirrorZombies(out, world);
        shots.push([Math.round((world.zombies.x[4] as number) * 1000) / 1000, world.zombies.state[4] as number, world.zombies.heading[4] as number]);
      }
      return shots;
    }
    /** Frozen pictures that moved or turned since the frozen one before. */
    const slides = (shots: [number, number, number][]) => shots.filter(([x, s, h], i) => i > 0 && isFrozenState(s) && isFrozenState(shots[i - 1]![1]) && (x !== shots[i - 1]![0] || h !== shots[i - 1]![2])).length;

    it("on a clean line it changes on the sample where its body stands still", () => {
      const shots = film([[1, S(4, CHASE)], [2, S(4.25, CHASE)], [3, S(4.25, FROZEN)], [4, S(4.25, FROZEN)]], 1, 4);
      expect(shots.filter(([, s]) => s === FROZEN).every(([x]) => x === 4.25)).toBe(true);
      expect(shots.filter(([, s]) => s === FROZEN).length).toBeGreaterThan(15);
      expect(slides(shots)).toBe(0);
    });

    it("after lost frames it runs to the place where it froze and stands there: no frozen picture slides", () => {
      const shots = film([[1, S(4, CHASE)], [6, S(5, FROZEN, 100)], [7, S(5, FROZEN, 100)]], 1, 7);
      expect(shots.slice(0, 50).every(([, s]) => s === CHASE)).toBe(true);
      expect(shots[25]![0]).toBeCloseTo(4.5, 1);
      expect(shots.slice(50).every(([x, s]) => x === 5 && s === FROZEN)).toBe(true);
    });

    it("dropped from the stream on its way there, it is held as it was shown: running, not frozen half way", () => {
      const shots = film([[1, S(4, CHASE)], [6, S(5, FROZEN, 100)]], 1, 3.5);
      expect(shots.at(-1)).toEqual([4.5, CHASE, 100]);
      const { push, sample, out } = setup();
      push(1, [S(4, CHASE)]);
      push(6, [S(5, FROZEN, 100)]);
      sample(3.5);
      push(7, []);
      push(8, []);
      sample(7.5);
      expect([out.count, out.x[0], stateOfTypeState(out.typeState[0] as number)]).toEqual([1, 4.5, CHASE]);
    });

    it("frozen at one place and, frames later, at another: it stays at the first until the second is reached", () => {
      const shots = film([[1, S(4, FROZEN, 100)], [6, S(5, FROZEN_NEAR, 140)], [7, S(5, FROZEN_NEAR, 140)]], 1, 7);
      expect(shots.slice(0, 50).every(([x, s, h]) => x === 4 && s === FROZEN && h === 100)).toBe(true);
      expect(shots.slice(50).every(([x, s, h]) => x === 5 && s === FROZEN_NEAR && h === 140)).toBe(true);
    });

    it("the red mark of a frozen one comes with its bit and goes without it; a running one is marked by its state", () => {
      const { sample, out, decoder } = setup();
      const world = createWorld({ balance: loadBalance(), seed: 0, systems: { waves: () => {} } });
      const send = (tick: number, state: number, bit: number): void => {
        writeHordeHeader(view, tick, 1);
        writeHordeRecord(view, 0, B, 4, 4, 0, packTypeState(type, state) | bit);
        decoder.receive(scratch.slice(0, hordeFrameBytes(1)));
      };
      send(1, FROZEN, 0);
      send(2, FROZEN, FROZEN_RUSH_BIT);
      send(3, ZOMBIE_STATE.RUSH, 0);
      send(4, FROZEN_NEAR, FROZEN_RUSH_BIT);
      send(5, FROZEN_NEAR, 0);
      for (const [at, marked] of [[0.5, false], [1.5, true], [2.5, true], [3.5, true], [4.5, false]] as const) {
        sample(at);
        mirrorZombies(out, world);
        expect([at, isRushing(world, 4), typeOfTypeState(out.typeState[0] as number)]).toEqual([at, marked, type]);
      }
    });
  });

  it("Stories 15.7, 15.8: a Grabber that snatches, holds or slips, and one of the Chained that lost its partner, say with its last bit that they rush, not that a scream hurries them; a Walker's bit is the scream's", () => {
    const { push, sample, out } = setup();
    const world = createWorld({ balance: loadBalance(), seed: 0, systems: { waves: () => {} } });
    const type = ZOMBIE_TYPES.indexOf("grabber");
    const seen = (state: number, boosted: boolean, t = type): unknown[] => {
      const n = ++tick;
      push(n, [{ netId: A, x: 1, y: 1, type: t, state, boosted }]);
      sample(n);
      world.waves.rushing = false;
      world.zombies.waveZombie.fill(0);
      mirrorZombies(out, world);
      return [isRushing(world, A & 255), (world.zombies.boostTicks[A & 255] as number) > 0];
    };
    let tick = 0;
    for (const st of [ZOMBIE_STATE.SNATCH, ZOMBIE_STATE.HOLD, ZOMBIE_STATE.SLIP]) {
      expect(seen(st, true), `state ${st}`).toEqual([true, false]);
      expect(seen(st, false), `state ${st}`).toEqual([false, false]);
    }
    const chained = ZOMBIE_TYPES.indexOf("chained");
    for (const st of [ZOMBIE_STATE.BERSERK_WINDUP, ZOMBIE_STATE.BERSERK]) {
      expect(seen(st, true, chained), `state ${st}`).toEqual([true, false]);
      expect(seen(st, false, chained), `state ${st}`).toEqual([false, false]);
    }
    expect(seen(ZOMBIE_STATE.CHASE, true)).toEqual([false, true]);
    expect(seen(ZOMBIE_STATE.CHASE, true, 0)).toEqual([false, true]);
  });
});
