import { describe, expect, it } from "vitest";
import { Encoder } from "@colyseus/schema";
import { NEUTRAL_INPUT, TICK_DT_S, VIEW_TICK_SCALE, killZombie, linkPair, loadBalance, pairLinked, setInput, spawnZombie, startWave } from "@topdown/shared";
import { RunController } from "./RunController";
import { PlayerState, RunState } from "../rooms/schema/RunState";
import { syncState } from "../rooms/schema/syncState";

/** Story 15.8 (NFR4): what the pair costs a phone in the room's state: tied, for 8 s, then one of them killed; against the same two untied. (Their places are the horde's, as a Walker's.) */
const balance = loadBalance();

function rig(tied: boolean) {
  const ids = ["p0", "p1"];
  const c = new RunController({ balance, seed: 21, players: ids.map((playerId, slot) => ({ playerId, slot })) });
  const w = c.world;
  w.debug.godMode = true; // the same health in both
  startWave(w);
  w.waves.paused = true;
  const state = new RunState({ phase: "wave", hostSlot: 0 });
  ids.forEach((id, slot) => state.players.set(id, new PlayerState({ slot, name: id, ready: true })));
  syncState(state, c);
  const enc = new Encoder(state);
  enc.encodeAll();
  enc.discardChanges();
  const p = w.players.get("p0")!;
  const [a, b] = [spawnZombie(w, "chained", p.x - 6, p.y - 0.5, true), spawnZombie(w, "chained", p.x - 6, p.y + 0.5, true)];
  w.zombies.hp[a] = w.zombies.hp[b] = 1e6;
  if (tied) linkPair(w, a, b);
  let total = 0;
  let linked = 0;
  const n = 200;
  for (let i = 0; i < n; i++) {
    if (i === 160) killZombie(w, a, null, "cheat");
    for (const id of ids) setInput(w, id, { ...NEUTRAL_INPUT, seq: i + 1, viewTick: w.tick * VIEW_TICK_SCALE });
    c.tick();
    syncState(state, c);
    if (pairLinked(w)) linked++;
    if (enc.hasChanges) total += enc.encode().length;
    enc.discardChanges();
  }
  return { total, perS: total / (n * TICK_DT_S), linked };
}

describe("Story 15.8: wire", () => {
  it("a pair's line costs its two numbers when it comes and one when it goes, nothing a tick", () => {
    const [on, off] = [rig(true), rig(false)];
    (globalThis as unknown as { console: { info(m: string): void } }).console.info(`[chained wire] ${on.total - off.total} B for a pair in all; the room's state ${on.perS.toFixed(0)} B/s, untied ${off.perS.toFixed(0)} B/s`);
    expect([on.linked >= 159, off.linked]).toEqual([true, 0]);
    expect(on.total).toBeGreaterThan(off.total);
    expect(on.total - off.total).toBeLessThanOrEqual(12);
  });
});
