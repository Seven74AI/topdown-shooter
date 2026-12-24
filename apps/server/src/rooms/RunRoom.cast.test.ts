import type { ColyseusTestServer } from "@colyseus/testing";
import { C2S, CLOSE_RUN_SAVED, ZOMBIE_TYPES, skipWave, type RunSave, type RunStateView } from "@topdown/shared";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { openPglite, type Database } from "../db/client";
import { savedRunsRepo } from "../db/savedRunsRepo";
import { bootTestServer } from "../test/bootTestServer";
import { SAVE_SECRET, joinOptions, listen, lobby, newPlayer, start, type Lobby } from "../test/saveKit";
import { setRoomSaves } from "../run/roomSaves";

/** Story 15.1 through a real room: `cast.coming` on every phone (late join, reconnect), and the cast through a save. */
let colyseus: ColyseusTestServer;
let database: Database;

beforeAll(async () => {
  database = openPglite();
  ({ colyseus } = await bootTestServer({ database, sessionSecret: SAVE_SECRET, checkTicketRows: false }));
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  setRoomSaves(savedRunsRepo(database));
  await colyseus.cleanup();
});
afterAll(async () => {
  await colyseus.shutdown();
});

const world = (l: Lobby) => l.room.controller!.world;
const SCREAMER = ZOMBIE_TYPES.indexOf("screamer");
const RIOT = ZOMBIE_TYPES.indexOf("riot");
const target = (l: Lobby, type: number) => world(l).waves.typeTarget[type] as number;
async function toWave(l: Lobby, clients = l.clients): Promise<void> {
  for (const c of clients) c.send(C2S.BUILD_SET_READY, { ready: true });
  await vi.waitFor(() => expect(l.room.state.phase).toBe("wave"));
}
async function clearWave(l: Lobby): Promise<void> {
  skipWave(world(l));
  await vi.waitFor(() => expect(l.room.state.phase).toBe("build"));
}
const sees = async (clients: { state: RunStateView }[], coming: number) => {
  for (const c of clients) await vi.waitFor(() => expect(c.state.cast?.coming).toBe(coming));
};
/** The run in the build phase after wave `cleared` (waves played by hand from there on). */
const buildAfter = (l: Lobby, cleared: number) => {
  world(l).waves.number = cleared;
  world(l).debug.bossWaves = [];
  world(l).debug.godMode = true;
};

describe("Story 15.1 online", () => {
  it("`coming` reaches both clients in the build phase before wave 4, stays for the wave and is 0 after; a late joiner and one who comes back get it", async () => {
    const [a, b, c] = [await newPlayer(database, "Ana"), await newPlayer(database, "Bo"), await newPlayer(database, "Cy")];
    const l = await lobby(colyseus, [a, b]);
    await start(l);
    await sees(l.clients, 0);
    await vi.waitFor(() => expect(Array.from(world(l).cast.types)).toEqual([SCREAMER, -1, RIOT, -1]));
    buildAfter(l, 3);
    await sees(l.clients, SCREAMER + 1);
    const late = await colyseus.sdk.joinById<RunStateView>(l.room.roomId, joinOptions("join", c));
    listen(late);
    await late.waitForInitialState();
    await sees([late], SCREAMER + 1);
    await toWave(l, [...l.clients, late]);
    expect(world(l).waves.number).toBe(4);
    expect(target(l, SCREAMER)).toBeGreaterThan(0);
    await sees([...l.clients, late], SCREAMER + 1);
    // Bo's phone takes the seat again in the middle of the wave
    const back = await colyseus.sdk.joinById<RunStateView>(l.room.roomId, joinOptions("join", b));
    listen(back);
    await back.waitForInitialState();
    await sees([back], SCREAMER + 1);
    expect(l.room.members.size).toBe(3);
    await clearWave(l);
    await sees([l.clients[0]!, late, back], 0);
  });

  /** Night 1 up to wave 5's build phase, saved. */
  async function savedInWave5sBuild() {
    const [a, b] = [await newPlayer(database, "Ana"), await newPlayer(database, "Bo")];
    const l = await lobby(colyseus, [a, b]);
    await start(l);
    buildAfter(l, 3);
    await sees(l.clients, SCREAMER + 1);
    await toWave(l);
    await clearWave(l);
    const id = l.room.bank!.runId;
    l.clients[0]!.send(C2S.RUN_SAVE_QUIT, {});
    for (const got of l.inbox) await vi.waitFor(() => expect(got.closes).toEqual([CLOSE_RUN_SAVED]));
    return { id, a, b };
  }
  async function riotComesInWave7(l: Lobby) {
    expect(world(l).waves.number).toBe(4);
    expect([world(l).cast.drawn, ...world(l).cast.types]).toEqual([true, SCREAMER, -1, RIOT, -1]);
    await sees(l.clients, 0);
    await toWave(l);
    expect([target(l, SCREAMER) > 0, target(l, RIOT)]).toEqual([true, 0]);
    await clearWave(l);
    buildAfter(l, 6);
    await sees(l.clients, RIOT + 1);
    await toWave(l);
    expect([world(l).waves.number, target(l, RIOT) > 0]).toEqual([7, true]);
  }

  it("saved in wave 5's build phase and resumed: the Riot zombie still arrives in wave 7", async () => {
    const { id, a, b } = await savedInWave5sBuild();
    const l = await lobby(colyseus, [a, b], id);
    const info = vi.spyOn(l.room.log, "info");
    await start(l);
    expect(info).toHaveBeenCalledWith(expect.objectContaining({ digestChecked: true }), "run_resumed");
    await riotComesInWave7(l);
  });

  it("a save from the version before (no cast) resumes with the two it had", async () => {
    const { id, a, b } = await savedInWave5sBuild();
    const db = await database.db();
    const { rows } = (await db.execute(`select snapshot from saved_runs where id = '${id}'`)) as unknown as { rows: { snapshot: RunSave }[] };
    const old = JSON.parse(JSON.stringify(rows[0]?.snapshot)) as { schemaVersion: number; balanceVersion: string; world: Record<string, unknown> };
    expect([old.schemaVersion, "cast" in old.world]).toEqual([6, true]);
    delete old.world.cast;
    Object.assign(old, { schemaVersion: 5, balanceVersion: "before" });
    await db.execute(`update saved_runs set schema_version = 5, snapshot = '${JSON.stringify(old).replaceAll("'", "''")}' where id = '${id}'`);
    const l = await lobby(colyseus, [a, b], id);
    await start(l);
    await riotComesInWave7(l);
  });

  it("DEV_CAST plays its zombies from their waves; production ignores it", async () => {
    vi.stubEnv("DEV_CAST", "riot@2");
    const l = await lobby(colyseus, [await newPlayer(database, "Ana")]);
    await start(l);
    await sees(l.clients, 0);
    await toWave(l);
    await clearWave(l);
    await sees(l.clients, RIOT + 1);
    vi.stubEnv("NODE_ENV", "production");
    const p = await lobby(colyseus, [await newPlayer(database, "Bo")]);
    await start(p);
    expect(world(p).debug.cast).toBeNull();
  });
});
