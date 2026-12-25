import type { ColyseusTestServer } from "@colyseus/testing";
import { C2S, NET_EVENT_KIND, S2C, addBuildingAt, buildingStats, decodeNetEvent, endWave, killZombie, spawnZombie, ticksFor, type RunStateView, type SimEvent, type SimEventsFlushed } from "@topdown/shared";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { openPglite, type Database } from "../db/client";
import { bootTestServer } from "../test/bootTestServer";
import { SAVE_SECRET, joinOptions, listen, lobby, newPlayer, start, type Lobby, type RunSdkRoom } from "../test/saveKit";
import { serverBalance } from "./RunRoom";

/** Story 15.6 through a real room: every phone knows the same machines off, also who joins late or comes back, and in the build phase. */
let colyseus: ColyseusTestServer;
let database: Database;

beforeAll(async () => {
  database = openPglite();
  ({ colyseus } = await bootTestServer({ database, sessionSecret: SAVE_SECRET, checkTicketRows: false }));
});
afterEach(async () => {
  await colyseus.cleanup();
});
afterAll(async () => {
  await colyseus.shutdown();
});

const world = (l: Lobby) => l.room.controller!.world;
const offs = (c: RunSdkRoom): string[] => {
  const out: string[] = [];
  c.state.buildings.forEach((b, id) => {
    if (b.off) out.push(id);
  });
  return out.sort();
};
function events(c: RunSdkRoom): SimEvent[] {
  const got: SimEvent[] = [];
  c.onMessage(S2C.SIM_EVENTS_FLUSHED, (m: SimEventsFlushed) => {
    for (const t of m.events) {
      const e = decodeNetEvent(t, { balance: serverBalance, tick: m.tick });
      if (e?.type === "machine.off" || e?.type === "machine.on") got.push(e);
    }
  });
  return got;
}
async function join(l: Lobby, p: Parameters<typeof joinOptions>[1]): Promise<RunSdkRoom> {
  const c = (await colyseus.sdk.joinById<RunStateView>(l.room.roomId, joinOptions("join", p))) as RunSdkRoom;
  listen(c);
  await c.waitForInitialState();
  return c;
}

describe("Story 15.6 online", () => {
  it("off for everyone, for who joins late and who drops and comes back; back on 2 s after the kill, also when he was the last of the wave and the build phase has begun, for a late joiner too", async () => {
    const [a, b, c, d] = [await newPlayer(database, "Ana"), await newPlayer(database, "Bo"), await newPlayer(database, "Cy"), await newPlayer(database, "Di")];
    const l = await lobby(colyseus, [a, b]);
    await start(l);
    const w = world(l);
    w.debug.godMode = true;
    const [p] = [...w.players.values()];
    // near player one, beside each other: a turret and a floodlight in reach, a turret out of it
    const put = (type: string, dx: number): number => {
      const x = Math.floor(p!.x) + dx;
      const id = w.buildings.nextId;
      expect(addBuildingAt(w, { id, type, ownerId: p!.id, gx: x * 2, gy: Math.floor(p!.y) * 2, rot: 0, hp: buildingStats(serverBalance, type)!.hp })).toBeDefined();
      return id;
    };
    const ids = [put("auto_turret", 3), put("floodlight", 5)].map(String);
    const far = String(put("smart_turret", 12));
    for (const x of l.clients) x.send(C2S.BUILD_SET_READY, { ready: true });
    await vi.waitFor(() => expect(l.room.state.phase).toBe("wave"));
    w.waves.paused = true;
    const got = events(l.clients[0]!);
    const at = (): number => {
      const z = spawnZombie(w, "lineman", Math.floor(p!.x) + 4, Math.floor(p!.y) + 1.5, true);
      w.zombies.hp[z] = 1e6;
      return z;
    };
    const z = at();
    await vi.waitFor(() => expect(offs(l.clients[0]!)).toEqual(ids));
    await vi.waitFor(() => expect(offs(l.clients[1]!)).toEqual(ids));
    expect(l.clients[0]!.state.buildings.get(far)!.off).toBe(false);
    await vi.waitFor(() => expect(got.map((e) => e.type)).toEqual(["machine.off", "machine.off"]));

    const late = await join(l, c);
    expect(offs(late)).toEqual(ids); // in its first state
    l.clients[1]!.connection.close(); // a real drop
    const back = await join(l, b);
    expect(offs(back)).toEqual(ids);

    // killed: 2 s later on, in the same patch for everyone
    const tick = w.tick;
    killZombie(w, z, p!.id, "pistol");
    await vi.waitFor(() => expect(w.buildings.someOff).toBe(false), { timeout: 5000 });
    expect(w.tick - tick).toBeGreaterThanOrEqual(ticksFor(serverBalance.zombies.types.lineman!.drain!.offS));
    for (const x of [l.clients[0]!, late, back]) await vi.waitFor(() => expect(offs(x)).toEqual([]));
    await vi.waitFor(() => expect(got.filter((e) => e.type === "machine.on")).toHaveLength(2));

    // choice 24 B: off again, and he dies as the wave ends: the build phase keeps them off for the rest of the 2 s, for a player who joins in it too
    const last = at();
    for (const x of [l.clients[0]!, late, back]) await vi.waitFor(() => expect(offs(x)).toEqual(ids));
    const died = w.tick;
    killZombie(w, last, p!.id, "pistol");
    endWave(w);
    await vi.waitFor(() => expect(l.clients[0]!.state.phase).toBe("build"));
    expect(offs(l.clients[0]!)).toEqual(ids);
    const joiner = await join(l, d);
    if (w.tick - died < 30) expect(offs(joiner)).toEqual(ids);
    await vi.waitFor(() => expect(w.buildings.someOff).toBe(false), { timeout: 5000 });
    expect(w.tick - died).toBeGreaterThanOrEqual(ticksFor(serverBalance.zombies.types.lineman!.drain!.offS));
    expect(l.room.state.phase).toBe("build");
    for (const x of [l.clients[0]!, late, back, joiner]) await vi.waitFor(() => expect(offs(x)).toEqual([]));
  }, 25_000);

  it("the new kinds are the ones given to this story", () => {
    expect([NET_EVENT_KIND.MACHINE_OFF, NET_EVENT_KIND.MACHINE_ON]).toEqual([175, 176]);
  });
});
