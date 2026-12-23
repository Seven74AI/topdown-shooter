import type { ColyseusTestServer } from "@colyseus/testing";
import { C2S, CITY_GENERATOR_VERSION, CLOSE_RUN_SAVED, NET_PROTOCOL_VERSION, RUN_ROOM_NAME, S2C, buildCheckedCity, cityCode, cityProbe, generateCity, loadBalance, pickCity, skipWave, type LobbyCityRefused, type RunStateView } from "@topdown/shared";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { deleteSavedRun } from "../auth/savedRunsRoute";
import { accountsRepo } from "../db/accountsRepo";
import { type Database, openPglite } from "../db/client";
import { savedRunsRepo, type SavedRunsRepo } from "../db/savedRunsRepo";
import { runResultForTest } from "../db/testQueries";
import { SlidingWindowLimiter } from "../net/rateLimit";
import { hashGuestToken } from "../run/lobby";
import { setRoomSaves } from "../run/roomSaves";
import { bootTestServer } from "../test/bootTestServer";
import { SAVE_SECRET, hex, joinOptions, lobby, newPlayer, start, type Lobby } from "../test/saveKit";

/** Story 11.7: Random city in a real room: the pick, the typed code, what the phones get, saves, stats and old cities. */
let colyseus: ColyseusTestServer;
let database: Database;
let saves: SavedRunsRepo;
beforeAll(async () => {
  database = openPglite();
  ({ colyseus } = await bootTestServer({ database, sessionSecret: SAVE_SECRET, checkTicketRows: false }));
  saves = savedRunsRepo(database);
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  setRoomSaves(saves);
  await colyseus.cleanup();
});
afterAll(async () => {
  await colyseus.shutdown();
});

const balance = loadBalance();
/** A city check is real work (about 0.2 s, more on a busy box), and a room starts one a second at most. */
const SLOW = { timeout: 15_000 };
const world = (l: Lobby) => l.room.controller!.world;
const refusal = (p: Promise<unknown>): Promise<string> => p.then(() => "joined", (e: Error) => e.message);
/** A lobby whose host picked Random city; the refusals of typed codes land in `refused`. */
async function cityLobby(names = ["Ana"]): Promise<Lobby & { refused: string[]; accounts: string[] }> {
  const players = [];
  for (const n of names) players.push(await newPlayer(database, n));
  const l = await lobby(colyseus, players);
  const refused: string[] = [];
  l.clients[0]!.onMessage(S2C.LOBBY_CITY_REFUSED, (m: LobbyCityRefused) => refused.push(m.reason));
  l.clients[0]!.send(C2S.LOBBY_DISTRICT, { id: "random" });
  await vi.waitFor(() => expect(l.room.state.district).toBe("random"));
  return { ...l, refused, accounts: players.map((p) => p.accountId!) };
}

describe("Story 11.7: Random city", () => {
  it("Downtown stays the default and sends no city; Random city is always open", async () => {
    const l = await lobby(colyseus, [await newPlayer(database, "Ana")]);
    expect(l.room.state.district).toBe("downtown");
    expect(l.room.state.districtsOpen & 0b100).toBe(0b100);
    await start(l);
    expect([l.room.state.citySeed, l.room.state.cityVersion]).toEqual([0, 0]);
  });

  it("the city comes from the run seed's `city` stream; every phone gets the seed and version that rebuild it; the stats store random:<code>", async () => {
    const l = await cityLobby(["Ana", "Bo"]);
    await start(l);
    const picked = pickCity(world(l).seed, balance);
    expect(l.room.state.citySeed).toBe(picked.citySeed);
    expect(l.room.state.cityVersion).toBe(CITY_GENERATOR_VERSION);
    for (const c of l.clients) {
      await vi.waitFor(() => expect((c.state as RunStateView).cityVersion).toBe(CITY_GENERATOR_VERSION));
      const s = c.state as RunStateView;
      expect(generateCity(s.citySeed, s.cityVersion)?.version).toBe(world(l).map.version);
    }
    await l.room.runResultWrites;
    expect(await runResultForTest(database, l.room.bank!.runId)).toMatchObject({ district: `random:${cityCode(picked.citySeed)}` });
  });

  it("a typed code gives that layout while the run seed is new; a guest can't type one; a wrong, old or empty city is refused", async () => {
    const l = await cityLobby(["Ana", "Bo"]);
    const { citySeed, map } = pickCity(99, balance);
    const code = cityCode(citySeed);
    l.clients[1]!.send(C2S.LOBBY_CITY, { code });
    l.clients[0]!.send(C2S.LOBBY_CITY, { code: "O0I1L" });
    l.clients[0]!.send(C2S.LOBBY_CITY, { code: cityCode(citySeed, CITY_GENERATOR_VERSION - 1) });
    await vi.waitFor(() => expect(l.refused).toEqual(["invalid", "old_version"]));
    let empty = 0;
    while (generateCity(empty) !== null) empty++; // a seed the generator has no city for
    l.clients[0]!.send(C2S.LOBBY_CITY, { code: cityCode(empty) });
    await vi.waitFor(() => expect(l.refused).toHaveLength(3), SLOW);
    expect(l.refused[2]).toBe("no_city");
    expect(l.room.state.cityCode).toBe("");
    l.clients[0]!.send(C2S.LOBBY_CITY, { code: ` ${code.toLowerCase()}` });
    await vi.waitFor(() => expect(l.room.state.cityCode).toBe(code), SLOW);
    await start(l);
    expect(world(l).map.version).toBe(map.version);
    expect(pickCity(world(l).seed, balance).citySeed).not.toBe(citySeed); // not the run seed's own city
  });

  it("D4 A: Restart with seed keeps the typed city", async () => {
    vi.stubEnv("DEV_ADMIN_CHEATS", "1");
    const l = await cityLobby();
    const { citySeed, map } = pickCity(7, balance);
    l.clients[0]!.send(C2S.LOBBY_CITY, { code: cityCode(citySeed) });
    await vi.waitFor(() => expect(l.room.state.cityCode).not.toBe(""), SLOW);
    await start(l);
    const first = l.room.bank!.runId;
    l.clients[0]!.send(C2S.ADMIN_CHEAT, { cheat: "restart", seed: 4242 });
    await vi.waitFor(() => expect(l.room.bank?.runId).not.toBe(first));
    await vi.waitFor(() => expect(l.room.controller?.world.seed).toBe(4242), SLOW);
    expect(world(l).map.version).toBe(map.version);
  });

  it("review HIGH-1: once Start has begun, the district can't change under the city being picked", async () => {
    const l = await cityLobby();
    l.clients[0]!.send(C2S.LOBBY_SET_READY, { ready: true });
    await vi.waitFor(() => expect([...l.room.state.players.values()].every((p) => p.ready)).toBe(true));
    l.clients[0]!.send(C2S.RUN_START, {});
    l.clients[0]!.send(C2S.LOBBY_DISTRICT, { id: "downtown" });
    await vi.waitFor(() => expect(l.room.state.phase).toBe("build"), SLOW);
    expect(l.room.state.district).toBe("random");
    expect(world(l).map.name).toBe("random");
  });

  it("review MEDIUM-1: the latest typed code wins, and Start right after typing plays it", async () => {
    const l = await cityLobby();
    const [a, b] = [pickCity(11, balance), pickCity(12, balance)];
    const host = l.clients[0]!;
    host.send(C2S.LOBBY_CITY, { code: cityCode(a.citySeed) });
    host.send(C2S.LOBBY_CITY, { code: "" });
    host.send(C2S.LOBBY_SET_READY, { ready: true });
    host.send(C2S.LOBBY_CITY, { code: cityCode(a.citySeed) });
    host.send(C2S.LOBBY_CITY, { code: cityCode(b.citySeed) });
    host.send(C2S.RUN_START, {});
    await vi.waitFor(() => expect(l.room.state.phase).toBe("build"), SLOW);
    expect(l.room.state.cityCode).toBe(cityCode(b.citySeed));
    expect(world(l).map.version).toBe(b.map.version);
  });

  it("re-review LOW-1: a code still being checked doesn't refuse a Start on Downtown", async () => {
    const l = await cityLobby();
    const host = l.clients[0]!;
    host.send(C2S.LOBBY_SET_READY, { ready: true });
    await vi.waitFor(() => expect([...l.room.state.players.values()].every((p) => p.ready)).toBe(true));
    let bad = 0;
    while (buildCheckedCity(bad, balance) !== null) bad++;
    host.send(C2S.LOBBY_CITY, { code: cityCode(bad) });
    host.send(C2S.LOBBY_DISTRICT, { id: "downtown" });
    host.send(C2S.RUN_START, {});
    await vi.waitFor(() => expect(l.room.state.phase).toBe("build"), SLOW);
    expect(world(l).map.name).toBe("downtown");
  });

  it("clearing the code while it is checked keeps it cleared", async () => {
    const l = await cityLobby();
    const host = l.clients[0]!;
    host.send(C2S.LOBBY_CITY, { code: cityCode(pickCity(11, balance).citySeed) });
    host.send(C2S.LOBBY_CITY, { code: "" });
    await new Promise((r) => setTimeout(r, 1500));
    expect(l.room.state.cityCode).toBe("");
  });

  it("a join whose generator makes other cities is told to refresh", async () => {
    const p = await newPlayer(database, "Ana");
    expect(NET_PROTOCOL_VERSION).toBeGreaterThanOrEqual(7);
    expect(await refusal(colyseus.sdk.create(RUN_ROOM_NAME, joinOptions("create", p, { cityVersion: `${CITY_GENERATOR_VERSION}:00000000` })))).toBe("balance_mismatch");
    expect(await refusal(colyseus.sdk.create(RUN_ROOM_NAME, joinOptions("create", p, { cityVersion: cityProbe() })))).toBe("joined");
  });
});

describe("Story 11.7: a saved Random city", () => {
  async function saved(): Promise<{ id: string; accountId: string; token: string; citySeed: number; version: string }> {
    const p = await newPlayer(database, "Ana");
    const l = await lobby(colyseus, [p]);
    l.clients[0]!.send(C2S.LOBBY_DISTRICT, { id: "random" });
    await vi.waitFor(() => expect(l.room.state.district).toBe("random"));
    await start(l);
    world(l).debug.bossWaves = [];
    l.clients[0]!.send(C2S.BUILD_SET_READY, { ready: true });
    await vi.waitFor(() => expect(world(l).run.phase).toBe("wave"));
    skipWave(world(l));
    await vi.waitFor(() => expect(l.room.state.phase).toBe("build"));
    const { citySeed } = l.room.state;
    const { version } = world(l).map;
    const id = l.room.bank!.runId;
    l.clients[0]!.send(C2S.RUN_SAVE_QUIT, {});
    await vi.waitFor(() => expect(l.inbox[0]!.closes).toEqual([CLOSE_RUN_SAVED]));
    return { id, accountId: p.accountId!, token: p.token, citySeed, version };
  }

  it("is listed with its code and resumes on the same streets", async () => {
    const s = await saved();
    expect(await saves.listForAccount(s.accountId)).toMatchObject([{ id: s.id, district: `random:${cityCode(s.citySeed)}`, wave: 1 }]);
    const l = await lobby(colyseus, [{ name: "Ana", accountId: s.accountId, token: s.token }], s.id);
    expect(l.room.state.district).toBe("random");
    const info = vi.spyOn(l.room.log, "info");
    await start(l);
    expect(info).toHaveBeenCalledWith(expect.objectContaining({ digestChecked: true }), "run_resumed");
    expect(world(l).map.version).toBe(s.version);
    expect(l.room.state.citySeed).toBe(s.citySeed);
  });

  it("from an older generator: Resume is refused and the save stays, until the player deletes it", async () => {
    const s = await saved();
    await (await database.db()).execute(`update saved_runs set snapshot = jsonb_set(snapshot, '{city,generatorVersion}', '0') where id = '${s.id}'`);
    const p = { name: "Ana", accountId: s.accountId, token: s.token };
    expect(await refusal(colyseus.sdk.create(RUN_ROOM_NAME, joinOptions("resume", p, { savedRunId: s.id })))).toBe("city_too_old");
    expect(await saves.listForAccount(s.accountId)).toHaveLength(1);
    const accounts = accountsRepo(database);
    const deps = { accounts, saves, ipLimiter: new SlidingWindowLimiter(10, 60_000) };
    const token = hex();
    await accounts.createGuest(hashGuestToken(token), "Eve"); // somebody else's phone
    expect(await deleteSavedRun(token, "1.1.1.1", s.id, deps)).toEqual({ status: 200, body: { deleted: false } });
    expect(await deleteSavedRun(undefined, "1.1.1.1", s.id, deps)).toEqual({ status: 200, body: { deleted: false } });
    expect(await saves.listForAccount(s.accountId)).toHaveLength(1);
    expect(await saves.removeForAccount(s.id, s.accountId)).toBe(true);
    expect(await saves.listForAccount(s.accountId)).toHaveLength(0);
    expect(await saves.removeForAccount(s.id, s.accountId)).toBe(false);
  });
});
