import { describe, expect, it } from "vitest";
import { Encoder } from "@colyseus/schema";
import { NEUTRAL_INPUT, TICK_DT_S, VIEW_TICK_SCALE, isGrabbed, loadBalance, setInput, spawnZombie, startWave, type ZombieTypeId } from "@topdown/shared";
import { RunController } from "./RunController";
import { PlayerState, RunState } from "../rooms/schema/RunState";
import { syncState } from "../rooms/schema/syncState";

/** Story 15.7 (NFR4): what two holds at once (the most there can be) cost a phone in the room's state, against two Walkers in their place. */
const balance = loadBalance();

/** A hold goes out as: offered, caught, held, and over (with until when they are safe). */
const TEXTS = 4;
const QUIET_B = 12;

type Sim = NonNullable<ReturnType<RunController["world"]["players"]["get"]>>;

function rig(type: ZombieTypeId) {
  const ids = ["p0", "p1", "p2", "p3"];
  const c = new RunController({ balance, seed: 21, players: ids.map((playerId, slot) => ({ playerId, slot })) });
  const w = c.world;
  w.debug.godMode = true;
  startWave(w);
  w.waves.paused = true;
  const state = new RunState({ phase: "wave", hostSlot: 0 });
  ids.forEach((id, slot) => state.players.set(id, new PlayerState({ slot, name: id, ready: true })));
  const [a, b, x, y] = ids.map((id) => w.players.get(id)!) as [Sim, Sim, Sim, Sim];
  b.x = b.prevX = a.x + 5;
  b.y = b.prevY = a.y;
  x.x = x.prevX = a.x + 2;
  y.x = y.prevX = a.x + 3;
  x.y = x.prevY = y.y = y.prevY = a.y + 6;
  syncState(state, c);
  const enc = new Encoder(state);
  enc.encodeAll();
  enc.discardChanges();
  for (const p of [a, b]) w.zombies.hp[spawnZombie(w, type, p.x, p.y - 0.9, true)] = 1e6;
  let total = 0;
  let most = 0;
  let heldTicks = 0;
  let quiet = 0;
  let texts = 0;
  const seen = new Map<string, string>();
  let quietTicks = 0;
  const n = 180;
  for (let i = 0; i < n; i++) {
    const before = isGrabbed(a) && isGrabbed(b);
    for (const id of ids) setInput(w, id, { ...NEUTRAL_INPUT, seq: i + 1, viewTick: w.tick * VIEW_TICK_SCALE });
    c.tick();
    syncState(state, c);
    state.players.forEach((p, id) => {
      if (p.grab !== (seen.get(id) ?? "")) texts++;
      seen.set(id, p.grab);
    });
    const bytes = enc.hasChanges ? enc.encode().length : 0;
    enc.discardChanges();
    total += bytes;
    most = Math.max(most, bytes);
    if (before && isGrabbed(a) && isGrabbed(b)) {
      heldTicks++;
      quiet += bytes;
      quietTicks++;
    }
  }
  return { perS: total / (n * TICK_DT_S), most, heldTicks, texts, quiet: quietTicks ? quiet / quietTicks : 0 };
}

describe("Story 15.7: wire", () => {
  it("two holds at once: a line of text per player at the start and the end, nothing a tick in between; under 0.1 KB/s more than two Walkers there", () => {
    const g = rig("grabber");
    const k = rig("walker");
    (globalThis as unknown as { console: { info(m: string): void } }).console.info(`[grabber wire] two holds: ${g.perS.toFixed(0)} B/s of state, at most ${g.most} B in a patch, ${g.quiet.toFixed(1)} B a tick while held; two Walkers: ${k.perS.toFixed(0)} B/s, at most ${k.most} B`);
    expect(g.heldTicks).toBeGreaterThan(80);
    expect(k.heldTicks).toBe(0);
    expect([g.texts, k.texts]).toEqual([2 * TEXTS, 0]);
    // in between only what a Walker costs too: the tick, the health
    expect(g.quiet).toBeLessThan(QUIET_B);
    expect(g.most).toBeLessThan(250);
    expect(g.perS - k.perS).toBeLessThan(100);
  });
});
