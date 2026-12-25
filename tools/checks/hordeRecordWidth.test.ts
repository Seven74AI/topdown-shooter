/**
 * Story 15.1 (AC 8): the horde record's u16 typeState through the whole line: the server's encoder (its per-client state),
 * the phone's stream decoder, the interpolation buffer and the mirror World. A `Uint8Array` anywhere on the way would cut
 * the high bits without an error, so every step is checked with the largest type and state and both flags.
 */
import { describe, expect, it } from "vitest";
import {
  HORDE_CHG_TYPE_STATE,
  HORDE_HEADER_BYTES,
  HORDE_KIND_DELTA,
  HORDE_KIND_KEY,
  HORDE_RECORD_BYTES,
  HordeStreamDecoder,
  addPlayer,
  boostedOfTypeState,
  burningOfTypeState,
  createWorld,
  loadBalance,
  rebuildZombieGrid,
  spawnZombie,
  stateOfTypeState,
  typeOfTypeState,
  type HordeSink,
  isGrabberBusyState,
} from "@topdown/shared";
import { HordeEncoder, newHordeStats } from "../../apps/server/src/net/hordeEncoder";
import { HordeBuffer, HordeSample } from "../../apps/client/src/net/hordeBuffer";
import { HordeDecoder } from "../../apps/client/src/net/hordeDecoder";
import { mirrorZombies } from "../../apps/client/src/net/mirrorZombies";
import { HordeView } from "../bots/botClient";

const balance = loadBalance();
const NO_SINK: HordeSink = { begin: () => {}, record: () => {}, end: () => {} };

function line(zombies: number) {
  const world = createWorld({ balance, seed: 3, systems: { waves: () => {} } });
  addPlayer(world, "p0", 24, 16);
  const ids: number[] = [];
  for (let i = 0; i < zombies; i++) ids.push(spawnZombie(world, "walker", 16 + (i % 16), 9 + Math.floor(i / 16) * 0.8, true));
  const encoder = new HordeEncoder();
  const stats = newHordeStats();
  const frames: Uint8Array[] = [];
  const client = { state: 1, ref: { bufferedAmount: 0 }, sendBytes: (_t: number, b: Uint8Array) => void frames.push(b.slice()) };
  const send = (): Uint8Array => {
    world.tick++;
    rebuildZombieGrid(world); // as a tick does
    encoder.prepare(world);
    encoder.send(world, client, stats, 24, 16);
    return frames.at(-1) as Uint8Array;
  };
  return { world, z: world.zombies, ids, frames, send };
}

/** What the phone's mirror World holds for a slot after the newest frame. */
function phone() {
  const buffer = new HordeBuffer();
  const decoder = new HordeDecoder(buffer);
  const sample = new HordeSample();
  const mirror = createWorld({ balance, seed: 1, systems: { waves: () => {} } });
  return {
    decoder,
    sample,
    take(frame: Uint8Array): void {
      expect(decoder.receive(frame)).toBe(true);
      buffer.sample(buffer.latestTick, sample);
      mirrorZombies(sample, mirror);
    },
    of(slot: number): number[] {
      const z = mirror.zombies;
      return [z.type[slot] as number, z.state[slot] as number, z.igniteTicks[slot] as number, z.boostTicks[slot] as number];
    },
  };
}

describe("Story 15.1: the horde record holds 32 types and 32 states, end to end", () => {
  it("type 31, state 31 and both flags reach the phone's mirror in a keyframe and in deltas that change only the type or only the state", () => {
    const { z, ids, send } = line(20);
    const id = ids[7] as number;
    const p = phone();
    z.type[id] = 31;
    z.state[id] = 31;
    z.igniteTicks[id] = 5;
    z.boostTicks[id] = 5;
    let f = send();
    expect(f[4]).toBe(HORDE_KIND_KEY);
    expect(f.length).toBe(HORDE_HEADER_BYTES + HORDE_RECORD_BYTES * 20);
    p.take(f);
    expect(p.of(id)).toEqual([31, 31, 1, 1]);
    const steps: [string, () => void, number[]][] = [
      ["only the state", () => void (z.state[id] = 8), [31, 8, 1, 1]],
      ["only the type", () => void (z.type[id] = 16), [16, 8, 1, 1]],
      ["only the burning flag", () => void (z.igniteTicks[id] = 0), [16, 8, 0, 1]],
      ["only the sped-up flag", () => void (z.boostTicks[id] = 0), [16, 8, 0, 0]],
      ["back to the top", () => { z.type[id] = 31; z.state[id] = 31; }, [31, 31, 0, 0]],
    ];
    for (const [name, change, want] of steps) {
      change();
      f = send();
      expect(f[4], name).toBe(HORDE_KIND_DELTA);
      expect([...f.slice(6, 11)], name).toEqual([0, 1, 0, id, HORDE_CHG_TYPE_STATE]); // one changed record, nothing else in it
      expect(f.length, name).toBe(9 + 2 + 2);
      p.take(f);
      expect(p.of(id), name).toEqual(want);
      expect(p.of(ids[8] as number), name).toEqual([0, z.state[ids[8] as number], 0, 0]); // its neighbour didn't change
    }
    expect(p.decoder.decodeErrors).toBe(0);
  });

  it("a zombie held on screen after it left the frames keeps its whole typeState", () => {
    const buffer = new HordeBuffer();
    const out = new HordeSample();
    const ts = 31 | (31 << 5) | (3 << 10);
    buffer.begin(1, 1);
    buffer.record(0, 5, 10, 10, 0, ts);
    buffer.end();
    buffer.sample(1, out);
    for (const tick of [2, 3]) {
      buffer.begin(tick, 0);
      buffer.end();
      buffer.sample(tick, out);
      expect(out.count).toBe(1);
      expect(out.typeState[0]).toBe(ts);
    }
  });

  it("the bots' reader keeps it too", () => {
    const { z, ids, send } = line(1);
    const id = ids[0] as number;
    z.type[id] = 31;
    z.state[id] = 31;
    z.igniteTicks[id] = 1;
    z.boostTicks[id] = 1;
    const sink = new HordeView();
    expect(new HordeStreamDecoder().decode(send(), sink)).toBe(true);
    const ts = sink.typeStates[0] as number;
    expect([typeOfTypeState(ts), stateOfTypeState(ts), burningOfTypeState(ts), boostedOfTypeState(ts)]).toEqual([31, 31, true, true]);
  });

  it("every cut of a keyframe and of a delta with new, changed and left zombies is refused, and so is one byte too many", () => {
    const { world, z, ids, send } = line(12);
    const key = send();
    for (const id of ids.slice(0, 3)) z.state[id] = 31;
    z.x[ids[4] as number] = (z.x[ids[4] as number] as number) + 0.05;
    z.x[ids[11] as number] = 1; // out of view: left
    const fresh = spawnZombie(world, "walker", 25, 15, true);
    const delta = send();
    expect(key[4]).toBe(HORDE_KIND_KEY);
    expect(fresh).toBeGreaterThanOrEqual(0);
    expect(delta[4]).toBe(HORDE_KIND_DELTA);
    expect(delta[7]).toBeGreaterThanOrEqual(3);
    for (let n = 0; n < key.length; n++) expect(new HordeStreamDecoder().decode(key.slice(0, n), NO_SINK), `key cut at ${n}`).toBe(false);
    expect(new HordeStreamDecoder().decode(Uint8Array.from([...key, 0]), NO_SINK)).toBe(false);
    const after = (bytes: Uint8Array): boolean => {
      const d = new HordeStreamDecoder();
      expect(d.decode(key, NO_SINK)).toBe(true);
      return d.decode(bytes, NO_SINK);
    };
    for (let n = 0; n < delta.length; n++) expect(after(delta.slice(0, n)), `delta cut at ${n}`).toBe(false);
    expect(after(Uint8Array.from([...delta, 0]))).toBe(false);
    expect(after(delta)).toBe(true);
  });

  it("a keyframe of all 256 slots, each with its own type and state", () => {
    const { z, ids, send } = line(256);
    ids.forEach((id, i) => {
      z.type[id] = i & 31;
      z.state[id] = (i >> 3) & 31;
      z.igniteTicks[id] = i & 1;
      z.boostTicks[id] = (i >> 1) & 1;
    });
    const f = send();
    expect(f.length).toBe(7 + 9 * 256);
    const p = phone();
    p.take(f);
    expect(p.sample.count).toBe(256);
    ids.forEach((id, i) => {
      const screamClock = (i & 31) === 6 && [3, 4, 7].includes((i >> 3) & 31); // its heading byte is a clock: not this test
      if (isGrabberBusyState((i >> 3) & 31)) expect(p.of(id)).toEqual([i & 31, (i >> 3) & 31, i & 1, 0]); // Story 15.7: in these states the last bit is its rush, and no wave rushes here
      else if (!screamClock) expect(p.of(id)).toEqual([i & 31, (i >> 3) & 31, i & 1, (i >> 1) & 1]);
    });
  });
});
