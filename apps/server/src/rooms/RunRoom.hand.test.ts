import type { ColyseusTestServer } from "@colyseus/testing";
import { BUILD_GRID_M, C2S, S2C, buildingTypeIds, type NetPinged } from "@topdown/shared";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { bootTestServer } from "../test/bootTestServer";
import { phone, sleep, startTv, tvLobby, worldOf } from "../test/screenKit";
import { serverBalance } from "./RunRoom";

/** Story 16.7 in a real room: what a controller carries reaches the TV and nobody else. */
let colyseus: ColyseusTestServer;
beforeAll(async () => {
  ({ colyseus } = await bootTestServer());
});
beforeEach(() => vi.stubEnv("DEV_NO_WAVES", "1"));
afterEach(async () => {
  vi.unstubAllEnvs();
  await colyseus.cleanup();
});
afterAll(async () => {
  await colyseus.shutdown();
});

async function start() {
  const t = await tvLobby(colyseus, ["Ana", "Bo"].map(phone));
  const tv: unknown[] = [];
  const others: unknown[] = [];
  t.tv.onMessage(S2C.BUILDING_HAND_SHOWN, (m: unknown) => tv.push(m));
  t.tv.onMessage(S2C.BUILDING_GHOSTED, (m: unknown) => others.push(m));
  for (const c of t.phones) for (const k of [S2C.BUILDING_HAND_SHOWN, S2C.BUILDING_GHOSTED]) c.onMessage(k, (m: unknown) => others.push(m));
  await startTv(t);
  const w = worldOf(t.room);
  const me = w.players.get("p1")!;
  const at = { gx: Math.floor(me.x / BUILD_GRID_M) + 2, gy: Math.floor(me.y / BUILD_GRID_M) };
  return { t, w, me, at, tv, others };
}
const HAND = { type: "auto_turret", rot: 1, look: 1, id: 0 };

describe("building.hand (Story 16.7)", () => {
  it("goes to the TV only, with my slot, my colour and the building I stand by; an empty hand too; nothing is built", async () => {
    const { t, w, at, tv, others } = await start();
    const idx = buildingTypeIds(serverBalance).indexOf("auto_turret");
    t.phones[1]!.send(C2S.BUILDING_HAND, { ...HAND, ...at });
    t.phones[1]!.send(C2S.BUILDING_HAND, { type: "", gx: 0, gy: 0, rot: 0, look: 0, id: 12 });
    await vi.waitFor(() => expect(tv).toEqual([[1, idx, at.gx, at.gy, 1, 1, 0], [1, -1, 0, 0, 0, 0, 12]]));
    await sleep(150);
    expect(others).toEqual([]);
    expect(w.buildings.list).toHaveLength(0);
  });

  it("drops: far away, unknown, malformed, downed, in a wave, and all of it without a TV", async () => {
    const { t, w, me, at, tv } = await start();
    const p = t.phones[1]!;
    for (const m of [{ ...HAND, ...at, gx: at.gx + 40 }, { ...HAND, ...at, type: "tank" }, { ...HAND, ...at, look: 3 }, { ...HAND, ...at, id: -1 }, { ...HAND, ...at, slot: 0 }]) p.send(C2S.BUILDING_HAND, m);
    await sleep(150);
    me.status = "downed";
    p.send(C2S.BUILDING_HAND, { ...HAND, ...at });
    await sleep(150);
    me.status = "alive";
    expect(tv).toEqual([]);
    p.send(C2S.BUILDING_HAND, { ...HAND, ...at });
    await vi.waitFor(() => expect(tv).toHaveLength(1));
    w.run.phase = "wave";
    p.send(C2S.BUILDING_HAND, { ...HAND, ...at });
    await sleep(150);
    expect(tv).toHaveLength(1);
  });

  it("a controller learns the TV's round trip with its own; the TV gets no such field", async () => {
    const { t } = await start();
    t.room.screen!.rttMs = 84;
    const got: NetPinged[] = [];
    t.phones[1]!.onMessage(S2C.NET_PINGED, (m: NetPinged) => got.push(m));
    const own: NetPinged[] = [];
    t.tv.onMessage(S2C.NET_PINGED, (m: NetPinged) => own.push(m));
    await vi.waitFor(() => expect(Math.min(got.length, own.length)).toBeGreaterThan(0), { timeout: 5000 });
    expect(got[0]!.tvRttMs).toBe(84);
    expect(own[0]).not.toHaveProperty("tvRttMs");
  });
});
