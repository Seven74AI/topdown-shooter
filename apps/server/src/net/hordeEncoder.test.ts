import { describe, expect, it } from "vitest";
import { ClientState } from "@colyseus/core";
import {
  BYTES,
  HORDE_VIEW_MARGIN_M,
  TICK_DT_S,
  TICK_RATE_HZ,
  VIEW_TICK_SCALE,
  VIEW_WIDTH_M,
  ZOMBIE_SLOT_HOLD_TICKS,
  ZOMBIE_STATE,
  NEUTRAL_INPUT,
  addPlayer,
  createRng,
  createWorld,
  killZombie,
  linkPair,
  loadBalance,
  HORDE_KIND_KEY,
  SCREAM_RUSH_BIT,
  FROZEN_RUSH_BIT,
  isScreamClockTypeState,
  boostedOfTypeState,
  quantizeHeading,
  screamElapsedTicks,
  ticksFor,
  HordeStreamDecoder,
  setInput,
  snapshotWorld,
  spawnZombie,
  stateOfTypeState,
  typeOfTypeState,
  step,
  zombieGenerationOfNetId,
  type HordeSink,
  type World,
} from "@topdown/shared";
import { COLYSEUS_BYTES_HEADER, EVERYWHERE, HordeEncoder, headingSteps, newHordeStats } from "./hordeEncoder";

const balance = loadBalance();
/** One mechanic: no wave director spawning extra zombies. */
const NO_WAVES = { waves: () => {} };

class FakeClient {
  readonly ref = { bufferedAmount: 0 };
  state: number = ClientState.JOINED;
  readonly frames: Uint8Array[] = [];
  /** Story 8.10: each frame through the phone's stream decoder (keys and deltas), as full frames. */
  readonly stream = new HordeStreamDecoder();
  readonly decoded: { tick: number; recs: Rec[] }[] = [];
  sendBytes(type: number, bytes: Uint8Array): void {
    expect(type).toBe(BYTES.HORDE_FRAME);
    this.frames.push(bytes.slice()); // the encoder reuses its buffer
    const out = { tick: -1, recs: [] as Rec[] };
    expect(this.stream.decode(bytes, collect(out))).toBe(true);
    this.decoded.push(out);
  }
}

const collect = (out: { tick: number; recs: Rec[] }): HordeSink => ({
  begin: (tick) => (out.tick = tick),
  record: (_i, netId, x, y, heading, typeState) => out.recs.push({ netId, x, y, heading, typeState }),
  end: () => {},
});

interface Rec {
  netId: number;
  x: number;
  y: number;
  heading: number;
  typeState: number;
}

function setup(px = 24, py = 16): { world: World; enc: HordeEncoder; client: FakeClient } {
  const world = createWorld({ balance, seed: 7, systems: NO_WAVES });
  addPlayer(world, "p0", px, py);
  return { world, enc: new HordeEncoder(), client: new FakeClient() };
}

const slots = (recs: Rec[]): number[] => recs.map((r) => r.netId & 0xff).sort((a, b) => a - b);

describe("HordeEncoder", () => {
  it("sends the zombies inside the view plus the margin, and rushers from anywhere", () => {
    const { world, enc, client } = setup(24, 16);
    const edge = 24 + VIEW_WIDTH_M / 2; // view edge at x = 36
    const inside = spawnZombie(world, "walker", 30, 16);
    const inMargin = spawnZombie(world, "walker", edge + HORDE_VIEW_MARGIN_M - 0.1, 16);
    const outside = spawnZombie(world, "walker", edge + HORDE_VIEW_MARGIN_M + 0.1, 16); // 4.1 m past the edge
    const stats = newHordeStats();
    enc.prepare(world);
    enc.send(world, client, stats, 24, 16);
    expect(slots((client.decoded[0] as { tick: number; recs: Rec[] }).recs)).toEqual([inside, inMargin]);
    expect(outside).toBeGreaterThan(0);

    // Player near the left wall: the view is clamped (x ∈ [-4, 28]); a rusher at x = 45 still comes, once.
    const w2 = setup(2, 16);
    const near = spawnZombie(w2.world, "walker", 5, 16);
    const rusher = spawnZombie(w2.world, "walker", 45, 30);
    const rushInside = spawnZombie(w2.world, "walker", 6, 17);
    w2.world.zombies.state[rusher] = ZOMBIE_STATE.RUSH;
    w2.world.zombies.state[rushInside] = ZOMBIE_STATE.RUSH;
    spawnZombie(w2.world, "walker", 40, 16); // plain walker far away: not sent
    w2.enc.prepare(w2.world);
    w2.enc.send(w2.world, w2.client, newHordeStats(), 2, 16);
    const recs = (w2.client.decoded[0] as { tick: number; recs: Rec[] }).recs;
    expect(slots(recs)).toEqual([near, rusher, rushInside].sort((a, b) => a - b));
    const r = recs.find((x) => (x.netId & 0xff) === rusher) as Rec;
    expect(stateOfTypeState(r.typeState)).toBe(ZOMBIE_STATE.RUSH);
    expect(r.x).toBeCloseTo(45, 2);
  });

  it("Story 5.6: a Spitter's windup goes out as-is in the record's state bits (0 B extra); a rushing one in its windup is still sent from anywhere", () => {
    const { world, enc, client } = setup(2, 16);
    const near = spawnZombie(world, "spitter", 5, 16);
    const far = spawnZombie(world, "spitter", 45, 30);
    world.zombies.state[near] = ZOMBIE_STATE.WINDUP;
    world.zombies.state[far] = ZOMBIE_STATE.RUSH_WINDUP;
    enc.prepare(world);
    enc.send(world, client, newHordeStats(), 2, 16);
    const recs = (client.decoded[0] as { tick: number; recs: Rec[] }).recs;
    expect(slots(recs)).toEqual([near, far].sort((a, b) => a - b));
    for (const [id, st] of [
      [near, ZOMBIE_STATE.WINDUP],
      [far, ZOMBIE_STATE.RUSH_WINDUP],
    ] as const) {
      const r = recs.find((x) => (x.netId & 0xff) === id) as Rec;
      expect(stateOfTypeState(r.typeState)).toBe(st);
      expect(typeOfTypeState(r.typeState)).toBe(3); // spitter = type 3
    }
  });

  it("skips (never queues) frames while the socket holds more than 64 KB", () => {
    const { world, enc, client } = setup();
    spawnZombie(world, "walker", 25, 16);
    const stats = newHordeStats();
    client.ref.bufferedAmount = 70_000;
    enc.prepare(world);
    expect(enc.send(world, client, stats, 24, 16)).toBe(0);
    expect(enc.send(world, client, stats, 24, 16)).toBe(0);
    expect(client.frames).toHaveLength(0);
    expect(stats).toEqual({ framesSent: 0, framesSkipped: 2, bytesSent: 0, keyframes: 0, lineSkipped: 0, maxLineWaitMs: 0, lineCapKeys: 0 }); // Story 8.13: no ack, no line skip
    client.ref.bufferedAmount = 0;
    expect(enc.send(world, client, stats, 24, 16)).toBe(16);
    expect(client.frames).toHaveLength(1);
    expect(stats).toEqual({ framesSent: 1, framesSkipped: 2, bytesSent: 16 + COLYSEUS_BYTES_HEADER, keyframes: 1, lineSkipped: 0, maxLineWaitMs: 0, lineCapKeys: 0 });
  });

  it("skips frames for a client that isn't JOINED (Colyseus would queue them)", () => {
    const { world, enc, client } = setup();
    const stats = newHordeStats();
    client.state = ClientState.RECONNECTING;
    enc.prepare(world);
    expect(enc.send(world, client, stats, 24, 16)).toBe(0);
    expect(client.frames).toHaveLength(0);
    expect(stats.framesSkipped).toBe(1);
  });

  it("encoding every tick never changes the simulation (the encoder rebuilds the zombie grid)", () => {
    const run = (withEncoder: boolean) => {
      const world = createWorld({ balance, seed: 21 }); // waves on: zombies spawn and chase
      addPlayer(world, "p0", 24, 16);
      const enc = new HordeEncoder();
      const client = new FakeClient();
      const stats = newHordeStats();
      for (let t = 0; t < 2000; t++) {
        setInput(world, "p0", { ...NEUTRAL_INPUT, seq: t + 1, aimX: Math.cos(t / 30), aimY: Math.sin(t / 30), fire: true, moveX: Math.sin(t / 50) });
        step(world, TICK_DT_S);
        if (withEncoder) {
          enc.prepare(world);
          enc.send(world, client, stats, 24, 16);
        }
      }
      return snapshotWorld(world);
    };
    expect(run(true)).toEqual(run(false));
  });

  it("sends empty frames with the tick (Story 8.10: a 7-byte keyframe, as an empty 9-byte delta would not be smaller)", () => {
    const { world, enc, client } = setup();
    step(world, TICK_DT_S);
    enc.prepare(world);
    enc.send(world, client, newHordeStats(), 24, 16);
    expect(client.frames[0]?.length).toBe(7);
    expect((client.decoded[0] as { tick: number; recs: Rec[] }).tick).toBe(world.tick);
    step(world, TICK_DT_S);
    enc.prepare(world);
    enc.send(world, client, newHordeStats(), 24, 16);
    expect(client.frames[1]?.length).toBe(7);
    expect(client.frames[1]?.[4]).toBe(HORDE_KIND_KEY);
    expect(client.decoded[1]?.tick).toBe(world.tick);
  });

  it("headings follow movement, hold when still, and reset with a new generation", () => {
    const { world, enc, client } = setup();
    const z = world.zombies;
    const id = spawnZombie(world, "walker", 20, 16);
    z.prevX[id] = 20;
    z.x[id] = 20;
    z.prevY[id] = 16;
    z.y[id] = 16.1; // moving +y → heading 64
    enc.prepare(world);
    enc.send(world, client, newHordeStats(), 24, 16);
    z.prevY[id] = 16.1; // standing still: keeps 64
    enc.prepare(world);
    enc.send(world, client, newHordeStats(), 24, 16);
    expect(client.decoded.map((f) => f.recs[0]?.heading)).toEqual([64, 64]);

    // Kill, wait out the hold, reuse the slot: new generation, heading not inherited.
    const gen0 = z.generation[id] as number;
    killZombie(world, id, null, "pistol");
    world.tick += ZOMBIE_SLOT_HOLD_TICKS;
    const again = spawnZombie(world, "walker", 22, 16);
    expect(again).toBe(id);
    enc.prepare(world);
    enc.send(world, client, newHordeStats(), 24, 16);
    const rec = (client.decoded[2]?.recs[0] as Rec);
    expect(zombieGenerationOfNetId(rec.netId)).toBe((gen0 + 1) & 0xff);
    expect(rec.heading).toBe(0);
  });

  it("150 Walkers in view: keyframes alone (today's frame) were 24.2 KB/s; Story 8.10's stream (all near, all moving: the jam worst case) is ≤ 12 KB/s and decodes to the full frame", () => {
    const { world, enc, client } = setup(24, 16);
    world.debug.godMode = true;
    const rng = createRng(150);
    for (let i = 0; i < 150; i++) spawnZombie(world, "walker", 24 + rng.range(-5, 5), 16 + rng.range(-3, 3));
    const stats = newHordeStats();
    let wire = 0;
    for (let t = 0; t < TICK_RATE_HZ; t++) {
      step(world, TICK_DT_S);
      enc.prepare(world);
      const p = world.players.get("p0");
      wire += COLYSEUS_BYTES_HEADER + enc.send(world, client, stats, p?.x ?? 24, p?.y ?? 16);
    }
    expect(world.zombies.aliveCount).toBe(150);
    expect(client.decoded[19]?.recs).toHaveLength(150);
    console.log(`[horde bandwidth] 150 Walkers in view, 20 frames: ${wire} B/s per client (keyframes ${stats.keyframes})`);
    expect(wire).toBe(stats.bytesSent);
    expect((2 + 7 + 150 * 8) * 20).toBe(24_180); // every frame a keyframe: today's 24.2 KB/s
    expect(stats.keyframes).toBe(1); // the join key; the 1 s key is the 21st frame
    expect(wire).toBeLessThanOrEqual(12 * 1024); // measured 11,835 B/s: ~3 B per moving near zombie (TINY moves)
  });

  it("one tick for 4 clients and 150 zombies costs well under 1 ms", () => {
    const { world, enc } = setup(24, 16);
    const rng = createRng(4);
    for (let i = 0; i < 150; i++) spawnZombie(world, "walker", rng.range(1, 47), rng.range(1, 31));
    const clients = [0, 1, 2, 3].map(() => new FakeClient());
    const stats = clients.map(() => newHordeStats());
    const at = [
      [10, 8],
      [38, 8],
      [10, 24],
      [38, 24],
    ] as const;
    const times: number[] = [];
    for (let t = 0; t < 400; t++) {
      step(world, TICK_DT_S);
      for (const c of clients) c.frames.length = 0;
      const t0 = performance.now();
      enc.prepare(world);
      for (let i = 0; i < 4; i++) enc.send(world, clients[i] as FakeClient, stats[i] as ReturnType<typeof newHordeStats>, at[i]?.[0] ?? 0, at[i]?.[1] ?? 0);
      if (t >= 100) times.push(performance.now() - t0);
    }
    times.sort((a, b) => a - b);
    const mean = times.reduce((s, v) => s + v, 0) / times.length;
    console.log(`[horde encode] 4 clients, 150 zombies: mean ${mean.toFixed(3)} ms, p99 ${times[Math.floor(times.length * 0.99)]?.toFixed(3)} ms`);
    expect(mean).toBeLessThan(1);
  });
});

describe("Story 5.7: the Brute on the wire (brief line 11)", () => {
  it("one Brute in view is one more 9 B horde record (= 180 B/s at 20 Hz, like a Walker); its windup rides the state bits", () => {
    const { world, enc, client } = setup(24, 16);
    const stats = newHordeStats();
    spawnZombie(world, "walker", 28, 16);
    enc.prepare(world);
    enc.send(world, client, stats, 24, 16);
    const one = enc.encode(world, 24, 16).length;
    const b = spawnZombie(world, "brute", 22, 16);
    world.zombies.state[b] = ZOMBIE_STATE.WINDUP;
    world.tick++; // the next tick (a frame per tick)
    enc.prepare(world);
    enc.send(world, client, stats, 24, 16);
    expect((client.frames[1] as Uint8Array).length).toBe(9 + 9); // Story 8.10: a delta: the new Brute is one full record
    const frame = enc.encode(world, 24, 16);
    expect(frame.length - one).toBe(9);
    const rec = client.decoded[1]?.recs.find((r) => (r.netId & 0xff) === b);
    expect(rec && typeOfTypeState(rec.typeState)).toBe(4); // ZOMBIE_TYPES index 4 = brute
    expect(rec && stateOfTypeState(rec.typeState)).toBe(ZOMBIE_STATE.WINDUP);
    console.info(`[bandwidth 5.7] a Brute in view: +${(frame.length - one) * TICK_RATE_HZ} B/s per phone (one horde record)`);
    expect((frame.length - one) * TICK_RATE_HZ).toBe(180);
  });
});

describe("Story 14.3: a Screamer's elapsed ticks in the heading byte", () => {
  it("are exact in every frame, from the first to the last tick of the warning and the scream; a client whose first frame comes in the middle has them at once; the heading comes back after", () => {
    const { world, enc, client } = setup();
    world.debug.godMode = true;
    const id = spawnZombie(world, "screamer", 30, 16);
    const late = new FakeClient();
    const seen = new Set<string>();
    let lateFirst = -2;
    for (let t = 0; t < 70; t++) {
      step(world, TICK_DT_S);
      enc.prepare(world);
      enc.send(world, client, newHordeStats(), 24, 16);
      const want = screamElapsedTicks(world, id);
      const state = world.zombies.state[id] as number;
      const rec = client.decoded.at(-1)?.recs.find((r) => (r.netId & 0xff) === id) as Rec;
      expect(isScreamClockTypeState(rec.typeState)).toBe(want >= 0);
      if (want >= 0) {
        expect(rec.heading).toBe(want);
        seen.add(`${state}:${want}`);
      } else if (seen.size > 0) expect(headingSteps(rec.heading, 128)).toBeLessThanOrEqual(4); // walking toward −x again
      if (state === ZOMBIE_STATE.SCREAM || (state === ZOMBIE_STATE.WINDUP && want >= 11)) {
        enc.send(world, late, newHordeStats(), 24, 16);
        const r = late.decoded.at(-1)?.recs.find((x) => (x.netId & 0xff) === id) as Rec;
        if (lateFirst === -2) lateFirst = r.heading;
        expect(r.heading).toBe(want);
      }
    }
    expect(lateFirst).toBe(11);
    const s = balance.zombies.types.screamer!.scream!;
    expect(seen.size).toBe(ticksFor(s.windupS) + ticksFor(s.screamS) + ticksFor(s.recoverS));
    for (const k of [`${ZOMBIE_STATE.WINDUP}:0`, `${ZOMBIE_STATE.WINDUP}:${ticksFor(s.windupS) - 1}`, `${ZOMBIE_STATE.SCREAM}:0`]) expect(seen.has(k)).toBe(true);
  });

  it("review L2: a rushing one far outside the view is sent on every tick of its scream too, marked as rushing; one that doesn't rush isn't", () => {
    for (const rush of [true, false]) {
      const { world, enc, client } = setup(2, 16);
      world.debug.godMode = true;
      addPlayer(world, "p1", 44, 28);
      const id = spawnZombie(world, "screamer", 40, 28, true);
      world.waves.rushing = rush;
      if (rush) world.zombies.state[id] = ZOMBIE_STATE.RUSH;
      let screaming = 0;
      for (let t = 0; t < 70; t++) {
        step(world, TICK_DT_S);
        enc.prepare(world);
        enc.send(world, client, newHordeStats(), 2, 16);
        const rec = client.decoded.at(-1)?.recs.find((r) => (r.netId & 0xff) === id);
        expect([t, rec !== undefined]).toEqual([t, rush]);
        if (!rec || world.zombies.state[id] !== ZOMBIE_STATE.SCREAM) continue;
        screaming++;
        expect(rec.heading).toBe(screamElapsedTicks(world, id) + SCREAM_RUSH_BIT);
      }
      expect(screaming > 0).toBe(rush);
    }
  });
});

describe("Story 14.4 review L6: a shield's direction is exact on the phone", () => {
  it("within half a wire step (0.7°) on every tick of a circling fight, for a few bytes", () => {
    const { world, enc, client } = setup();
    world.debug.godMode = true;
    const id = spawnZombie(world, "riot", 27, 16);
    const p = world.players.get("p0")!;
    let turning = 0;
    let bytes = 0;
    let last = world.zombies.facing[id] as number;
    for (let t = 0; t < 400; t++) {
      const zx = world.zombies.x[id] as number;
      const zy = world.zombies.y[id] as number;
      const d = Math.hypot(p.x - zx, p.y - zy) || 1;
      const pull = 2 - d;
      setInput(world, "p0", { ...NEUTRAL_INPUT, seq: t + 1, moveX: -(p.y - zy) / d + ((p.x - zx) / d) * pull, moveY: (p.x - zx) / d + ((p.y - zy) / d) * pull });
      step(world, TICK_DT_S);
      enc.prepare(world);
      enc.send(world, client, newHordeStats(), p.x, p.y);
      bytes += client.frames.at(-1)?.length ?? 0;
      const f = world.zombies.facing[id] as number;
      if (f !== last) turning++;
      last = f;
      const rec = client.decoded.at(-1)?.recs.find((r) => (r.netId & 0xff) === id) as Rec;
      expect(rec.heading).toBe(quantizeHeading(Math.cos(f), Math.sin(f)));
    }
    expect(turning).toBeGreaterThan(200);
    expect(bytes / 400).toBeLessThan(16); // header included: one heading byte a tick more at most
  });
  it("Story 15.8: so is the dog's, by which bullets are judged, also while it turns on the spot to run", () => {
    const { world, enc, client } = setup();
    world.debug.godMode = true;
    world.run.phase = "wave";
    const p = world.players.get("p0")!;
    const owner = spawnZombie(world, "chained", p.x - 6, p.y - 0.5);
    const dog = spawnZombie(world, "chained_dog", p.x - 6, p.y + 0.5);
    linkPair(world, owner, dog);
    let turning = 0;
    let was = 0;
    for (let t = 0; t < 40; t++) {
      if (t === 10) {
        p.x = p.prevX = world.zombies.x[dog]! - 5; // the player is behind it now
        killZombie(world, owner, "p0", "pistol");
      }
      step(world, TICK_DT_S);
      enc.prepare(world);
      enc.send(world, client, newHordeStats(), p.x, p.y);
      const z = world.zombies;
      const f = z.facing[dog]!;
      const rec = client.decoded.at(-1)?.recs.find((r) => (r.netId & 0xff) === dog) as Rec;
      expect(rec.heading, `tick ${t}`).toBe(quantizeHeading(Math.cos(f), Math.sin(f)));
      if (z.state[dog] === ZOMBIE_STATE.BERSERK_WINDUP && Math.cos(f - was) < 0.99) turning++; // in its howl
      was = f;
    }
    expect(turning).toBeGreaterThan(1);
    expect(Math.cos(was)).toBeLessThan(-0.9);
  });
});

describe("Story 15.4: a Stalker on every phone", () => {
  it("is sent from anywhere, running or frozen, with its last heading; a Walker there isn't", () => {
    const { world, enc, client } = setup(2, 16);
    world.debug.godMode = true;
    addPlayer(world, "p1", 44, 28);
    const id = spawnZombie(world, "stalker", 40, 28);
    const walker = spawnZombie(world, "walker", 40, 25);
    const seen = new Set<number>();
    let heading = -1;
    const p1 = world.players.get("p1")!;
    for (let t = 0; t < 40; t++) {
      [p1.facingX, p1.facingY] = t < 6 ? [1, 0] : [-1, 0];
      step(world, TICK_DT_S);
      enc.prepare(world);
      enc.send(world, client, newHordeStats(), 2, 16);
      const recs = client.decoded.at(-1)!.recs;
      const rec = recs.find((r) => (r.netId & 0xff) === id)!;
      expect([t, slots(recs).includes(id), slots(recs).includes(walker)]).toEqual([t, true, false]);
      const state = stateOfTypeState(rec.typeState);
      seen.add(state);
      if (state === ZOMBIE_STATE.FROZEN || state === ZOMBIE_STATE.FROZEN_NEAR) expect(rec.heading).toBe(heading);
      heading = rec.heading;
      expect(rec.typeState & FROZEN_RUSH_BIT).toBe(0);
    }
    expect(seen.has(ZOMBIE_STATE.CHASE) && (seen.has(ZOMBIE_STATE.FROZEN) || seen.has(ZOMBIE_STATE.FROZEN_NEAR))).toBe(true);
  });

  it("frozen as one of the last ones it carries the mark's bit, else not", () => {
    for (const rushing of [true, false]) {
      const { world, enc, client } = setup(24, 16);
      const id = spawnZombie(world, "stalker", 30, 16, true);
      world.zombies.state[id] = ZOMBIE_STATE.FROZEN;
      world.waves.rushing = rushing;
      enc.prepare(world);
      enc.send(world, client, newHordeStats(), 24, 16);
      const rec = client.decoded[0]!.recs[0]!;
      expect([stateOfTypeState(rec.typeState), (rec.typeState & FROZEN_RUSH_BIT) !== 0]).toEqual([ZOMBIE_STATE.FROZEN, rushing]);
    }
  });
});

describe("Story 15.7: a Grabber on the wire", () => {
  /** Each tick of a warning, a snatch, a hold and a slip, as the phone reads it. */
  function play(type: "grabber" | "walker", rushing: boolean) {
    const { world, enc, client } = setup();
    addPlayer(world, "p1", 40, 28);
    world.run.phase = "wave";
    const p = world.players.get("p0")!;
    const id = spawnZombie(world, type, p.x - 0.8, p.y + 0.6, true);
    world.zombies.hp[id] = 1e6;
    if (rushing) world.waves.rushing = true;
    world.zombies.waveZombie[id] = 1;
    const rows: { state: number; exact: boolean; quick: boolean }[] = [];
    for (let t = 0; t < 150; t++) {
      setInput(world, "p0", { ...NEUTRAL_INPUT, seq: t + 1, viewTick: world.tick * VIEW_TICK_SCALE });
      step(world, TICK_DT_S);
      enc.prepare(world);
      enc.send(world, client, newHordeStats(), p.x, p.y);
      const rec = client.decoded.at(-1)?.recs.find((r) => (r.netId & 0xff) === id) as Rec;
      const f = world.zombies.facing[id] as number;
      rows.push({ state: stateOfTypeState(rec.typeState), exact: rec.heading === quantizeHeading(Math.cos(f), Math.sin(f)), quick: boostedOfTypeState(rec.typeState) });
    }
    return rows;
  }
  it("points where it reaches in every tick of the warning and the hold; its last bit says it rushes", () => {
    for (const rushing of [false, true]) {
      const rows = play("grabber", rushing);
      const busy = rows.filter((r) => r.state === ZOMBIE_STATE.SNATCH || r.state === ZOMBIE_STATE.HOLD || r.state === ZOMBIE_STATE.SLIP);
      const warn = rows.filter((r) => r.state === ZOMBIE_STATE.WINDUP || r.state === ZOMBIE_STATE.RUSH_WINDUP);
      expect(warn.length).toBeGreaterThan(10);
      expect(busy.filter((r) => r.state === ZOMBIE_STATE.HOLD).length).toBeGreaterThan(80);
      expect([...warn, ...busy].filter((r) => !r.exact)).toEqual([]);
      expect(new Set(busy.map((r) => r.quick))).toEqual(new Set([rushing]));
    }
  });
});

describe("Story 15.8: a berserk one is one of the wave's last", () => {
  it.each([[true, 1, true], [true, 0, false], [false, 1, false]])("the rush has begun %s, it belongs to the wave %i: a phone 40 m away gets it, marked: %s", (rushing, wave, sent) => {
    const { world, enc, client } = setup(2, 16);
    world.run.phase = "wave";
    const p = world.players.get("p0")!;
    const a = spawnZombie(world, "chained", 43, 28);
    const b = spawnZombie(world, "chained", 43, 29);
    linkPair(world, a, b);
    world.zombies.waveZombie[b] = wave;
    killZombie(world, a, "p0", "pistol");
    world.waves.rushing = rushing;
    world.waves.queued = 9;
    const states = new Set<number>();
    for (let t = 0; t < 20; t++) {
      step(world, TICK_DT_S);
      enc.prepare(world);
      enc.send(world, client, newHordeStats(), p.x, p.y);
      const rec = client.decoded.at(-1)?.recs.find((r) => (r.netId & 0xff) === b);
      expect(rec !== undefined, `tick ${t}`).toBe(sent);
      if (rec) {
        states.add(stateOfTypeState(rec.typeState));
        expect(boostedOfTypeState(rec.typeState)).toBe(true);
      }
    }
    expect(states).toEqual(new Set(sent ? [ZOMBIE_STATE.BERSERK_WINDUP, ZOMBIE_STATE.BERSERK] : []));
  });
});

describe("Story 16.2: EVERYWHERE (the TV's frames)", () => {
  it("holds every living zombie of the map, and its size stays in a home line's reach (150 walking zombies)", () => {
    const { world, enc, client } = setup();
    const { widthM, heightM } = world.map;
    const rng = createRng(5);
    const ids: number[] = [];
    for (let i = 0; i < 150; i++) ids.push(spawnZombie(world, "walker", 1 + rng.next() * (widthM - 2), 1 + rng.next() * (heightM - 2)));
    const phone = new FakeClient();
    const tv = newHordeStats();
    const one = newHordeStats();
    const ticks = TICK_RATE_HZ * 10;
    let late = 0;
    for (let i = 0; i < ticks; i++) {
      step(world, TICK_DT_S);
      enc.prepare(world, i * 50);
      enc.send(world, client, tv, EVERYWHERE, 0);
      enc.send(world, phone, one, 24, 16);
      // Review L1: every zombie is where it is NOW, each tick: the far rule (every 2nd tick) never applies to the TV.
      for (const r of client.decoded.at(-1)!.recs) {
        const id = r.netId & 0xff;
        if (Math.abs(r.x - (world.zombies.x[id] as number)) > 0.011 || Math.abs(r.y - (world.zombies.y[id] as number)) > 0.011) late++;
      }
    }
    expect(late).toBe(0);
    expect(slots(client.decoded.at(-1)!.recs)).toEqual([...ids].sort((a, b) => a - b));
    expect(phone.decoded.at(-1)!.recs.length).toBeLessThan(client.decoded.at(-1)!.recs.length);
    const kbPerS = tv.bytesSent / 10 / 1024;
    if (process.env.SCREEN_KB) console.log(`TV ${kbPerS.toFixed(1)} KB/s, one phone ${(one.bytesSent / 10 / 1024).toFixed(1)} KB/s`);
    expect(tv.framesSent).toBe(ticks);
    expect(kbPerS).toBeGreaterThan(2);
    expect(kbPerS).toBeLessThan(30); // the upper bound of the story: 150 × 9 bytes, 20 times per second
  });
});
