import type { ColyseusTestServer } from "@colyseus/testing";
import { C2S, NET_EVENT_KIND, S2C, applyDecayStage, consumableIndex, decodeNetEvent, igniteMolotov, skipWave, spawnZombie, type RunStateView, type SimEvent, type SimEventsFlushed } from "@topdown/shared";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { openPglite, type Database } from "../db/client";
import { bootTestServer } from "../test/bootTestServer";
import { SAVE_SECRET, joinOptions, listen, lobby, newPlayer, start, type Lobby, type RunSdkRoom } from "../test/saveKit";
import { serverBalance } from "./RunRoom";

/** Story 15.5 through a real room: what a phone knows of the fires a Firefighter puts out, at a late join and a return. */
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
const MOLOTOV = consumableIndex(serverBalance, "molotovs");

/** Everything this phone is told, decoded as the game does. */
function events(c: RunSdkRoom): SimEvent[] {
  const got: SimEvent[] = [];
  c.onMessage(S2C.SIM_EVENTS_FLUSHED, (m: SimEventsFlushed) => {
    for (const t of m.events) {
      const e = decodeNetEvent(t, { balance: serverBalance, tick: m.tick });
      if (e) got.push(e);
    }
  });
  return got;
}
const of = <T extends SimEvent["type"]>(got: SimEvent[], type: T) => got.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type);

async function inWave() {
  const [a, b, c] = [await newPlayer(database, "Ana"), await newPlayer(database, "Bo"), await newPlayer(database, "Cy")];
  const l = await lobby(colyseus, [a, b]);
  await start(l);
  const w = world(l);
  w.debug.godMode = true;
  for (const x of l.clients) x.send(C2S.BUILD_SET_READY, { ready: true });
  await vi.waitFor(() => expect(l.room.state.phase).toBe("wave"));
  return { l, w, b, c };
}
async function join(l: Lobby, p: Parameters<typeof joinOptions>[1]) {
  const c = (await colyseus.sdk.joinById<RunStateView>(l.room.roomId, joinOptions("join", p))) as RunSdkRoom;
  listen(c);
  const got = events(c);
  await c.waitForInitialState();
  return { c, got };
}

describe("Story 15.5 online", () => {
  it("who joins late and who comes back in a wave get every molotov that burns, with the time it has left; one a Firefighter cut short is said so", async () => {
    const { l, w, b, c } = await inWave();
    const ana = events(l.clients[0]!);
    const [p] = [...w.players.values()];
    const zone = igniteMolotov(w, MOLOTOV, p!.x + 4, p!.y, "p0", 1, 0);
    expect(zone).toBeGreaterThanOrEqual(0);
    await vi.waitFor(() => expect(of(ana, "molotov.ignited").length).toBe(1));
    const id = of(ana, "molotov.ignited")[0]!.zoneId;
    const late = await join(l, c);
    const back = await join(l, b);
    for (const { got } of [late, back]) {
      await vi.waitFor(() => expect(of(got, "molotov.burning").length).toBe(1));
      const zones = of(got, "molotov.burning")[0]!.zones;
      expect(zones.map((z) => z.zoneId)).toEqual([id]);
      expect(zones[0]!.ageTicks).toBeGreaterThan(0);
      expect(zones[0]!.leftTicks).toBeGreaterThan(30);
    }
    // nobody else is told again
    expect(of(ana, "molotov.burning")).toEqual([]);
    spawnZombie(w, "firefighter", p!.x + 5, p!.y, true);
    for (const got of [ana, late.got, back.got]) await vi.waitFor(() => expect(of(got, "molotov.doused").map((e) => e.zoneId)).toEqual([id]));
    await vi.waitFor(() => expect(w.molotovs.areas.count).toBe(0));
    // who comes back after it is told that nothing burns: a phone that still shows it takes it away
    const again = await join(l, b);
    await vi.waitFor(() => expect(of(again.got, "molotov.burning").map((e) => e.zones)).toEqual([[]]));
  });

  it("who comes back in the build phase is told that nothing burns: they may have missed the build start that put it all out", async () => {
    const { l, w, b } = await inWave();
    const [p] = [...w.players.values()];
    igniteMolotov(w, MOLOTOV, p!.x + 4, p!.y, "p0", 1, 0);
    skipWave(w);
    await vi.waitFor(() => expect(l.room.state.phase).toBe("build"));
    const back = await join(l, b);
    await vi.waitFor(() => expect(of(back.got, "molotov.burning").map((e) => e.zones)).toEqual([[]]));
    expect(l.room.state.phase).toBe("build");
  });

  it("a car fire put out is out on every phone, also for who joins or comes back; one that is dying too, half a second later", async () => {
    const { l, w, b, c } = await inWave();
    applyDecayStage(w, 3, w.decay.variants, 0);
    await vi.waitFor(() => expect(l.clients[0]!.state.decayStage).toBe(3));
    expect(w.decay.fires.length).toBeGreaterThan(1);
    const f = w.decay.fires[0]!;
    const bit = 1 << f.index;
    const ana = events(l.clients[0]!);
    expect(l.clients[0]!.state.decayFiresOut & bit).toBe(0);
    spawnZombie(w, "firefighter", f.x, f.y - f.radiusM - 1.5, true);
    await vi.waitFor(() => expect(of(ana, "fire.doused").map((e) => e.index)).toContain(f.index));
    const [late, back] = [await join(l, c), await join(l, b)];
    for (const x of [l.clients[0]!, late.c, back.c]) await vi.waitFor(() => expect(x.state.decayFiresOut & bit).toBe(bit));
    expect(w.decay.fires).not.toContain(f);
  });

  it("the new kinds are the ones given to this story", () => {
    expect([NET_EVENT_KIND.FIRE_DOUSED, NET_EVENT_KIND.MOLOTOV_DOUSED, NET_EVENT_KIND.MOLOTOV_BURNING]).toEqual([170, 171, 172]);
  });
});
