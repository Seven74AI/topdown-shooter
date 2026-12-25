import { describe, expect, it } from "vitest";
import { Encoder } from "@colyseus/schema";
import { pack } from "msgpackr";
import { TICK_DT_S, addBuildingAt, buildingStats, encodeNetEvent, loadBalance, spawnZombie, startWave, type NetEvent, type NetEventContext, type ZombieTypeId } from "@topdown/shared";
import { RunController } from "./RunController";
import { PlayerState, RunState } from "../rooms/schema/RunState";
import { syncState } from "../rooms/schema/syncState";

/** Story 15.6 (NFR4): what 24 turrets (a full team's cap) round one Lineman cost a phone, against a Walker at the same place. */
const balance = loadBalance();

function rig(type: ZombieTypeId) {
  const ids = ["p0", "p1", "p2", "p3"];
  const c = new RunController({ balance, seed: 21, players: ids.map((playerId, slot) => ({ playerId, slot })) });
  const w = c.world;
  w.debug.godMode = true;
  const p = w.players.get("p0")!;
  const gx = Math.floor(p.x) * 2 - 4;
  const gy = Math.floor(p.y) * 2 - 4;
  for (let i = 0; i < 25; i++) if (i !== 12) addBuildingAt(w, { id: w.buildings.nextId, type: "auto_turret", ownerId: ids[i % 4]!, gx: gx + (i % 5) * 2, gy: gy + Math.floor(i / 5) * 2, rot: 0, hp: buildingStats(balance, "auto_turret")!.hp });
  expect(w.buildings.list).toHaveLength(24);
  startWave(w);
  w.waves.paused = true;
  const state = new RunState({ phase: "wave", hostSlot: 0 });
  ids.forEach((id, slot) => state.players.set(id, new PlayerState({ slot, name: id, ready: true })));
  syncState(state, c);
  const enc = new Encoder(state);
  enc.encodeAll();
  enc.discardChanges();
  const ctx: NetEventContext = { balance, zombieNetId: (id) => id | ((w.zombies.generation[id] ?? 0) << 8) };
  const z = spawnZombie(w, type, gx / 2 + 2.5, gy / 2 + 2.5, true);
  w.zombies.hp[z] = 1e6;
  let flips = 0;
  /** One tick with the zombie in the middle of the turrets, or far off; its bytes. */
  const tick = (inReach: boolean): { patch: number; events: number } => {
    w.zombies.x[z] = w.zombies.prevX[z] = gx / 2 + 2.5 + (inReach ? 0 : 7);
    w.zombies.y[z] = w.zombies.prevY[z] = gy / 2 + 2.5;
    const tuples: NetEvent[] = [];
    for (const e of c.tick()) {
      if (e.type === "machine.off" || e.type === "machine.on") flips++;
      const t = encodeNetEvent(e, ctx);
      if (t) tuples.push(t);
    }
    syncState(state, c);
    const patch = enc.hasChanges ? enc.encode().length : 0;
    enc.discardChanges();
    return { patch, events: tuples.length ? pack({ tick: w.tick, events: tuples }).length : 0 };
  };
  return { w, tick, flips: () => flips };
}

describe("Story 15.6: wire", () => {
  it("24 turrets round one Lineman: under 1 KB once when they go off, nothing while they are off, and at its worst rhythm still less than 24 turrets that shoot", () => {
    const l = rig("lineman");
    const first = l.tick(true);
    expect(l.flips()).toBe(24);
    let quiet = 0;
    let patch = 0;
    for (let i = 0; i < 100; i++) {
      const b = l.tick(true);
      quiet = Math.max(quiet, b.events);
      patch = Math.max(patch, b.patch);
    }
    // its worst rhythm: out of reach just long enough for all to come back, one tick in, and out again
    const per = (r: ReturnType<typeof rig>): number => {
      let bytes = 0;
      const n = 420;
      for (let i = 0; i < n; i++) {
        const b = r.tick(i % 42 === 0);
        bytes += b.patch + b.events;
      }
      return bytes / (n * TICK_DT_S) / 1024;
    };
    const lineman = per(l);
    expect(l.flips()).toBe(20 * 24);
    const walker = per(rig("walker"));
    (globalThis as unknown as { console: { info(m: string): void } }).console.info(`[lineman wire] 24 go off: ${first.patch} B patch + ${first.events} B events; while off ${patch} B patch + ${quiet} B of events a tick; worst rhythm ${lineman.toFixed(2)} KB/s, a Walker there ${walker.toFixed(2)} KB/s`);
    expect(first.patch + first.events).toBeLessThan(1024);
    expect(quiet).toBe(0);
    expect(patch).toBeLessThan(8); // the tick's number alone (as `syncState.test.ts`)
    expect(lineman).toBeLessThan(walker);
  });
});
