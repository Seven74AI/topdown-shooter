import type { ColyseusTestServer } from "@colyseus/testing";
import { C2S, CLOSE_REMOVED, CLOSE_RUN_SAVED, NIGHTMARE_KEY, RANDOM_CITY, S2C, cityCode, skipWave, type LobbyResumeRefused, type RunStateView } from "@topdown/shared";
import { afterAll, afterEach, beforeAll, describe, expect, it, onTestFinished, vi } from "vitest";
import { type Database, openPglite } from "../db/client";
import { savedRunsRepo, type SavedRunsRepo } from "../db/savedRunsRepo";
import { countRunRewards, savedRunStatus } from "../db/testQueries";
import { setRoomSaves } from "../run/roomSaves";
import { bootTestServer } from "../test/bootTestServer";
import { SAVE_SECRET, joinOptions, lobby, newPlayer, start, supplies, type Lobby, type Player } from "../test/saveKit";
import { listenPhone, seatOptions, startTv, tvLobby, worldOf, type TvRoom } from "../test/screenKit";
import type { RunRoom } from "./RunRoom";

/** Story 16.8 (AC 7–9): a saved run opened in a TV room's lobby from the host's phone, with the database's answer early, late or lost. */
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
  setRoomSaves(saves);
  await colyseus.cleanup();
});
afterAll(async () => {
  await colyseus.shutdown();
});

const people = (...names: string[]): Promise<Player[]> => Promise.all(names.map((n) => newPlayer(database, n)));
const statusOf = (id: string): Promise<string | undefined> => savedRunStatus(database, id);
const seats = (room: RunRoom): Record<string, string> => Object.fromEntries([...room.members.values()].map((m) => [m.name, m.playerId]));

function playersOf(state: RunStateView): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  state.players.forEach((p, id) => (out[id] = [p.name, p.slot, p.ready]));
  return out;
}

/** Plays `waves` waves in any room and saves it from the host's phone. */
async function playAndSave(room: RunRoom, clients: Lobby["clients"], closes: { closes: number[] }[], waves: number): Promise<string> {
  const w = worldOf(room);
  w.debug.bossWaves = [];
  for (let i = 0; i < waves; i++) {
    for (const c of clients) if (c.connection.isOpen) c.send(C2S.BUILD_SET_READY, { ready: true });
    await vi.waitFor(() => expect(w.run.phase).toBe("wave"));
    skipWave(w);
    await vi.waitFor(() => expect(room.state.phase).toBe("build"));
  }
  const id = room.bank!.runId;
  clients[0]!.send(C2S.RUN_SAVE_QUIT, {});
  for (const got of closes) await vi.waitFor(() => expect(got.closes).toHaveLength(1));
  expect(closes.map((got) => got.closes[0]).filter((code) => code !== CLOSE_REMOVED)).toEqual(Array(clients.length + (room.tvRoom ? 1 : 0) - closes.filter((got) => got.closes[0] === CLOSE_REMOVED).length).fill(CLOSE_RUN_SAVED));
  return id;
}
/** A phone game of these players, saved after `waves` waves. */
async function savedRun(players: Player[], waves = 1, setup?: (l: Lobby) => void | Promise<void>): Promise<string> {
  const l = await lobby(colyseus, players);
  await start(l);
  await setup?.(l);
  return playAndSave(l.room, l.clients, l.inbox, waves);
}

async function remove(l: Lobby, i: number): Promise<void> {
  l.clients[i]!.onMessage(S2C.PLAYER_REMOVED, () => {});
  l.clients[0]!.send(C2S.HOST_REMOVE, { playerId: `p${i}` });
  await vi.waitFor(() => expect(l.room.members.has(l.clients[i]!.sessionId)).toBe(false));
}

type Tv = TvRoom & { refused: LobbyResumeRefused[][] };
async function tvWith(players: Player[]): Promise<Tv> {
  const t = await tvLobby(colyseus, players);
  const refused = t.phones.map((c) => {
    const got: LobbyResumeRefused[] = [];
    c.onMessage(S2C.LOBBY_RESUME_REFUSED, (m: LobbyResumeRefused) => got.push(m));
    return got;
  });
  return { ...t, refused };
}
const tap = (t: Tv, id: string, i = 0): void => t.phones[i]!.send(C2S.LOBBY_RESUME, { savedRunId: id });
const resumed = (t: Tv, wave = 1): Promise<void> => vi.waitFor(() => expect(t.room.state.resumeWave).toBe(wave), { timeout: 5000 });
const free = (id: string): Promise<void> => vi.waitFor(async () => expect(await statusOf(id)).toBe("saved"), { timeout: 5000 });

/** The claim runs in the database, but the room hears its answer only after `go()`. */
function holdClaim(): { claims: () => number; go: () => void } {
  let go = (): void => {};
  const gate = new Promise<void>((r) => (go = r));
  onTestFinished(() => go());
  let claims = 0;
  setRoomSaves({
    ...saves,
    claim: async (...a) => {
      const r = await saves.claim(...a);
      claims++;
      await gate;
      return r;
    },
  });
  return { claims: () => claims, go: () => go() };
}

describe("a saved run in the TV's lobby", () => {
  it("AC 7: the TV and every phone show it; players who were there already get their own survivors back, a newcomer another place", async () => {
    const [ana, bo, cy, di] = (await people("Ana", "Bo", "Cy", "Di")) as [Player, Player, Player, Player];
    const id = await savedRun([ana, bo, cy], 2, (l) => {
      worldOf(l.room).players.get("p1")!.wallet = 40_000; // Bo is the rich one, whatever the waves pay
    });
    const t = await tvWith([bo, di, ana]); // Bo hosts; Di is in Bo's old place, Ana in Cy's
    expect(seats(t.room)).toEqual({ Bo: "p0", Di: "p1", Ana: "p2" });
    t.phones[1]!.send(C2S.LOBBY_SET_READY, { ready: true });
    await vi.waitFor(() => expect(t.room.state.players.get("p1")?.ready).toBe(true));
    tap(t, id);
    await resumed(t, 2);
    expect(seats(t.room)).toEqual({ Bo: "p1", Di: "p3", Ana: "p0" });
    expect(t.room.state.hostSlot).toBe(1);
    for (const c of [t.tv, ...t.phones]) {
      await vi.waitFor(() => expect(c.state.resumeWave).toBe(2));
      expect(playersOf(c.state)).toEqual({ p0: ["Ana", 0, false], p1: ["Bo", 1, false], p3: ["Di", 3, true] });
      expect(c.state.hostSlot).toBe(1);
    }
    await vi.waitFor(() => expect(t.inbox.map((x) => x.joined.at(-1))).toEqual([1, 3, 0].map((slot) => ({ playerId: `p${slot}`, slot, tickRateHz: 20 }))));
    // Cy scans the code after the tap
    const c = await colyseus.sdk.joinById<RunStateView>(t.tv.roomId, seatOptions(cy, t.tvToken));
    t.phones.push(c);
    t.inbox.push(listenPhone(c));
    expect(seats(t.room)).toEqual({ Bo: "p1", Di: "p3", Ana: "p0", Cy: "p2" });
    await startTv(t);
    const w = worldOf(t.room);
    expect(w.waves.number).toBe(2);
    expect(t.room.bank!.runId).toBe(id);
    expect(w.players.get("p1")!.wallet).toBeGreaterThanOrEqual(40_000);
    expect(w.players.get("p0")!.wallet).toBeLessThan(40_000);
    expect([...w.players.keys()].sort()).toEqual(["p0", "p1", "p2", "p3"]);
    expect(await statusOf(id)).toBe("open");
  });

  it("AC 8: the host takes it back: free for its other owners, the lobby as it was, and a fresh run can start", async () => {
    const [ana, bo, cy] = (await people("Ana", "Bo", "Cy")) as [Player, Player, Player];
    const id = await savedRun([ana, bo, cy], 1, (l) => remove(l, 2));
    const t = await tvWith([ana, bo]);
    tap(t, id);
    await resumed(t);
    await expect(colyseus.sdk.joinById(t.tv.roomId, seatOptions(cy, t.tvToken))).rejects.toThrow("removed"); // that run's ban
    tap(t, "");
    await vi.waitFor(() => expect(t.room.state.resumeWave).toBe(0));
    await free(id);
    const phone = await colyseus.sdk.joinById<RunStateView>(t.tv.roomId, seatOptions(cy, t.tvToken)); // not this room's
    await phone.leave(true);
    const own = await lobby(colyseus, [bo], id); // Bo opens it as a phone game meanwhile
    expect(own.room.state.resumeWave).toBe(1);
    await vi.waitFor(() => expect(t.room.members.size).toBe(2));
    await startTv(t);
    expect(t.room.bank!.runId).not.toBe(id);
    expect(worldOf(t.room).waves.number).toBe(0);
  });

  it("AC 8: the host who opened it leaves before Start: it is free, also with its other owners still there", async () => {
    const [ana, bo] = (await people("Ana", "Bo")) as [Player, Player];
    const id = await savedRun([ana, bo]);
    const t = await tvWith([ana, bo]);
    tap(t, id);
    await resumed(t);
    await t.phones[0]!.leave(true);
    await vi.waitFor(() => expect(t.room.state.resumeWave).toBe(0));
    await free(id);
    expect(t.room.state.hostSlot).toBe(1);
    tap(t, id, 1); // the next host opens it again
    await resumed(t);
    expect(await statusOf(id)).toBe("open");
  });

  it("a city code the host typed is not the resumed run's; taking the run back brings it back with the host's district", async () => {
    const [ana] = (await people("Ana")) as [Player];
    const id = await savedRun([ana]);
    const t = await tvWith([ana]);
    t.phones[0]!.send(C2S.LOBBY_DISTRICT, { id: RANDOM_CITY });
    await vi.waitFor(() => expect(t.room.state.district).toBe(RANDOM_CITY));
    const code = cityCode(12345);
    t.phones[0]!.send(C2S.LOBBY_CITY, { code });
    await vi.waitFor(() => expect(t.room.state.cityCode).toBe(code), { timeout: 10_000 });
    tap(t, id);
    await resumed(t);
    expect([t.room.state.district, t.room.state.cityCode]).toEqual(["downtown", ""]);
    tap(t, "");
    await vi.waitFor(() => expect(t.room.state.resumeWave).toBe(0));
    expect([t.room.state.district, t.room.state.cityCode]).toEqual([RANDOM_CITY, code]);
  });

  it("a harder level the host picked is back when the run is taken back", async () => {
    const [ana] = (await people("Ana")) as [Player];
    const id = await savedRun([ana]);
    const t = await tvWith([ana]);
    const progress = (t.room as unknown as { memberProgress: Map<string, unknown> }).memberProgress;
    await vi.waitFor(() => expect(progress.size).toBe(1));
    progress.set("p0", { districts: [NIGHTMARE_KEY], cosmetics: [] });
    t.room.state.difficultyOpen = 7;
    t.phones[0]!.send(C2S.LOBBY_DIFFICULTY, { level: 2 });
    await vi.waitFor(() => expect(t.room.state.difficulty).toBe(2));
    tap(t, id);
    await resumed(t);
    expect(t.room.state.difficulty).toBe(0); // the save's
    tap(t, "");
    await vi.waitFor(() => expect(t.room.state.resumeWave).toBe(0));
    expect(t.room.state.difficulty).toBe(2);
  });

  it("review L4: taking a run back lifts its own bans, not those of a run played here before", async () => {
    const [ana, cy, di] = (await people("Ana", "Cy", "Di")) as [Player, Player, Player];
    const a = await savedRun([ana, cy], 1, (l) => remove(l, 1));
    const b = await savedRun([ana, di], 1, (l) => remove(l, 1));
    const t = await tvWith([ana]);
    tap(t, a);
    await resumed(t);
    await startTv(t);
    t.phones[0]!.send(C2S.BUILD_SET_READY, { ready: true });
    await vi.waitFor(() => expect(t.room.state.phase).toBe("wave"));
    Object.assign(worldOf(t.room).players.get("p0")!, { hp: 0, status: "out" });
    await vi.waitFor(() => expect(t.room.state.phase).toBe("results"), { timeout: 5000 });
    t.phones[0]!.send(C2S.LOBBY_RETURN, {});
    await vi.waitFor(() => expect(t.room.state.phase).toBe("lobby"));
    tap(t, b);
    await resumed(t);
    await expect(colyseus.sdk.joinById(t.tv.roomId, seatOptions(di, t.tvToken))).rejects.toThrow("removed");
    tap(t, "");
    await vi.waitFor(() => expect(t.room.state.resumeWave).toBe(0));
    await expect(colyseus.sdk.joinById(t.tv.roomId, seatOptions(cy, t.tvToken))).rejects.toThrow("removed");
    await colyseus.sdk.joinById(t.tv.roomId, seatOptions(di, t.tvToken));
    expect(seats(t.room)).toEqual({ Ana: "p0", Di: "p1" });
  });

  it("review L5: a host who joined while the account server was down is told that, not that the game is gone", async () => {
    const [ana] = (await people("Ana")) as [Player];
    const id = await savedRun([ana]);
    const t = await tvWith([{ ...ana, accountId: null }]);
    tap(t, id);
    await vi.waitFor(() => expect(t.refused[0]).toEqual([{ reason: "save_unavailable" }]));
    expect(await statusOf(id)).toBe("saved");
  });

  it("review L6: taken back while Start is loading: no refusal; the run starts", async () => {
    const [ana] = (await people("Ana")) as [Player];
    const id = await savedRun([ana]);
    const t = await tvWith([ana]);
    tap(t, id);
    await resumed(t);
    t.phones[0]!.send(C2S.LOBBY_SET_READY, { ready: true });
    await vi.waitFor(() => expect(t.room.state.players.get("p0")?.ready).toBe(true));
    const host = t.room.clients.find((c) => t.room.members.has(c.sessionId)) as never;
    t.room.onStart(host);
    t.room.onLobbyResume(host, "");
    await vi.waitFor(() => expect(t.room.controller?.world.run.phase).toBe("build"), { timeout: 10_000 });
    expect(t.room.bank!.runId).toBe(id);
    await vi.waitFor(() => expect(t.phones[0]!.state.phase).toBe("build"));
    expect(t.refused[0]).toEqual([]);
  });

  it("the room throws while it takes the run: said, free again, and the next tap works (review L8)", async () => {
    const [ana] = (await people("Ana")) as [Player];
    const id = await savedRun([ana]);
    const t = await tvWith([ana]);
    const spy = vi.spyOn(t.room as unknown as { reseat(): void }, "reseat").mockImplementationOnce(() => {
      throw new Error("a bug");
    });
    tap(t, id);
    await vi.waitFor(() => expect(t.refused[0]).toEqual([{ reason: "save_unavailable" }]));
    expect(spy).toHaveBeenCalledTimes(1);
    expect(t.room.state.resumeWave).toBe(0);
    await free(id);
    tap(t, id);
    await resumed(t);
    expect(await statusOf(id)).toBe("open");
  });

  it("AC 8: the room closes: free again", async () => {
    const [ana] = (await people("Ana")) as [Player];
    const id = await savedRun([ana]);
    const t = await tvWith([ana]);
    tap(t, id);
    await resumed(t);
    await t.room.disconnect();
    await free(id);
  });

  it("refusals: nobody is thrown out, and the run stays free", async () => {
    const [ana, bo, cy, di, eve] = (await people("Ana", "Bo", "Cy", "Di", "Eve")) as [Player, Player, Player, Player, Player];
    const three = await savedRun([ana, bo, cy]);
    const banned = await savedRun([ana, eve], 1, (l) => remove(l, 1));
    const t = await tvWith([ana, di, eve]);
    tap(t, three);
    await vi.waitFor(() => expect(t.refused[0]).toEqual([{ reason: "full", name: "Eve" }]));
    await free(three);
    tap(t, banned);
    await vi.waitFor(() => expect(t.refused[0]!.at(-1)).toEqual({ reason: "removed", name: "Eve" }), { timeout: 5000 });
    await free(banned);
    tap(t, three, 1); // Di isn't the host
    await vi.waitFor(() => expect(t.refused[1]).toEqual([{ reason: "not_now" }]));
    expect(seats(t.room)).toEqual({ Ana: "p0", Di: "p1", Eve: "p2" });
    expect(t.room.state.resumeWave).toBe(0);
    const other = await tvWith([di]);
    tap(other, three); // not Di's run
    await vi.waitFor(() => expect(other.refused[0]).toEqual([{ reason: "save_gone" }]));
    const game = await lobby(colyseus, [ana]); // a normal game has no such thing
    const no: LobbyResumeRefused[] = [];
    game.clients[0]!.onMessage(S2C.LOBBY_RESUME_REFUSED, (m: LobbyResumeRefused) => no.push(m));
    game.clients[0]!.send(C2S.LOBBY_RESUME, { savedRunId: three });
    await vi.waitFor(() => expect(no).toEqual([{ reason: "not_now" }]));
    expect(await statusOf(three)).toBe("saved");
  });

  it("AC 9: two TVs want one run: one gets it, the other says it is being played", async () => {
    const [ana, bo] = (await people("Ana", "Bo")) as [Player, Player];
    const id = await savedRun([ana, bo]);
    const [a, b] = [await tvWith([ana]), await tvWith([bo])];
    tap(a, id);
    tap(b, id);
    await vi.waitFor(() => expect([a, b].map((t) => t.room.state.resumeWave + t.refused[0]!.length)).toEqual([1, 1]), { timeout: 5000 });
    const [won, lost] = a.room.state.resumeWave === 1 ? [a, b] : [b, a];
    expect(lost.refused[0]).toEqual([{ reason: "save_busy" }]);
    await startTv(won);
    expect(won.room.bank!.runId).toBe(id);
  });

  it("AC 9: phone game → TV → phone game → TV: one run, its Supplies once", async () => {
    const [ana, bo] = (await people("Ana", "Bo")) as [Player, Player];
    const id = await savedRun([ana, bo], 2);
    const perWave = async (waves: number): Promise<void> => {
      for (const p of [ana, bo]) await vi.waitFor(async () => expect(await supplies(database, p.accountId!)).toBe(waves * 20));
    };
    await perWave(2);
    const night = async (n: number): Promise<void> => {
      const t = await tvWith([bo, ana]);
      tap(t, id);
      await resumed(t, n);
      await startTv(t);
      expect(await playAndSave(t.room, t.phones, [t.tvIn, ...t.inbox], 1)).toBe(id);
      await perWave(n + 1);
    };
    await night(2);
    const l = await lobby(colyseus, [ana, bo], id);
    await start(l);
    expect(worldOf(l.room).waves.number).toBe(3);
    expect(await playAndSave(l.room, l.clients, l.inbox, 1)).toBe(id);
    await perWave(4);
    await night(4);
    for (const p of [ana, bo]) expect(await countRunRewards(database, p.accountId!)).toBe(1);
  });
});

describe("review M2: the host removes somebody around a resume", () => {
  const removeRefused = (t: Tv, reason: string) => ({ info: vi.spyOn(t.room.log, "info"), want: [expect.objectContaining({ reason }), "remove_refused"] as const });

  it("a Remove sent before the seats moved never hits who sits there now; the right one still goes", async () => {
    const [ana, bo, max] = (await people("Ana", "Bo", "Max")) as [Player, Player, Player];
    const id = await savedRun([ana, bo]);
    const t = await tvWith([ana, max, bo]); // Max sits in Bo's saved place
    const who = t.room.state.players.get("p1")!.who;
    expect(who).toBeGreaterThan(0);
    tap(t, id);
    await resumed(t);
    expect(seats(t.room)).toEqual({ Ana: "p0", Max: "p2", Bo: "p1" });
    const { info, want } = removeRefused(t, "somebody_else");
    t.phones[0]!.send(C2S.HOST_REMOVE, { playerId: "p1", who }); // meant for Max
    await vi.waitFor(() => expect(info).toHaveBeenCalledWith(...want));
    expect(t.room.members.size).toBe(3);
    expect(t.room.bannedSeats).toEqual([]);
    expect(t.room.state.players.get("p2")!.who).toBe(who); // the number went with Max
    t.phones[1]!.onMessage(S2C.PLAYER_REMOVED, () => {});
    t.phones[0]!.send(C2S.HOST_REMOVE, { playerId: "p2", who });
    await vi.waitFor(() => expect(seats(t.room)).toEqual({ Ana: "p0", Bo: "p1" }));
  });

  it("re-review R1: in a run, a Remove meant for a late joiner who left never hits the next one in that place", async () => {
    const [ana, bo, max, zed] = (await people("Ana", "Bo", "Max", "Zed")) as [Player, Player, Player, Player];
    const l = await lobby(colyseus, [ana, bo]);
    await start(l);
    for (const c of l.clients) c.send(C2S.BUILD_SET_READY, { ready: true });
    await vi.waitFor(() => expect(l.room.state.phase).toBe("wave")); // a late joiner only waits, and leaves nothing behind
    const late = async (p: Player) => {
      const c = await colyseus.sdk.joinById(l.room.roomId, joinOptions("join", p));
      c.onMessage("*", () => {});
      return c;
    };
    const first = await late(max);
    const who = l.room.state.players.get("p2")!.who;
    await first.leave(true);
    await vi.waitFor(() => expect(l.room.members.size).toBe(2));
    await late(zed);
    expect(l.room.state.players.get("p2")!.name).toBe("Zed");
    const info = vi.spyOn(l.room.log, "info");
    worldOf(l.room).debug.godMode = true;
    skipWave(worldOf(l.room));
    await vi.waitFor(() => expect(l.room.state.phase).toBe("build")); // where the host can remove
    l.clients[0]!.send(C2S.HOST_REMOVE, { playerId: "p2", who });
    await vi.waitFor(() => expect(info).toHaveBeenCalledWith(expect.objectContaining({ reason: "somebody_else" }), "remove_refused"));
    expect(l.room.state.players.get("p2")!.name).toBe("Zed");
    expect(l.room.bannedSeats).toEqual([]);
  });

  it("while a claim is open nobody is removed", async () => {
    const [ana, max] = (await people("Ana", "Max")) as [Player, Player];
    const id = await savedRun([ana]);
    const t = await tvWith([ana, max]);
    const held = holdClaim();
    tap(t, id);
    await vi.waitFor(() => expect(held.claims()).toBe(1));
    const { info, want } = removeRefused(t, "opening_save");
    t.phones[0]!.send(C2S.HOST_REMOVE, { playerId: "p1", who: t.room.state.players.get("p1")!.who });
    await vi.waitFor(() => expect(info).toHaveBeenCalledWith(...want));
    held.go();
    await resumed(t);
    expect(t.room.members.size).toBe(2);
  });

  it("the host removes the last of a run's own players (a phone game too): the save is free", async () => {
    const [ana, bo, cy] = (await people("Ana", "Bo", "Cy")) as [Player, Player, Player];
    const id = await savedRun([ana, bo]);
    const l = await lobby(colyseus, [ana, cy, bo], id);
    await l.clients[0]!.leave(true);
    await vi.waitFor(() => expect(l.room.members.size).toBe(2));
    expect(await statusOf(id)).toBe("open"); // Bo is still here
    l.clients[2]!.onMessage(S2C.PLAYER_REMOVED, () => {});
    l.clients[1]!.send(C2S.HOST_REMOVE, { playerId: "p1" });
    await vi.waitFor(() => expect(l.room.members.size).toBe(1));
    await free(id);
    expect(l.room.state.resumeWave).toBe(0);
  });
});

describe("the claim's answer comes late", () => {
  /** Ana's saved run, wanted in the TV's lobby by Ana, its answer held back. */
  async function waiting(extra: Player[] = []): Promise<{ t: Tv; id: string; ana: Player; bo: Player; go: () => void; claims: () => number }> {
    const [ana, bo] = (await people("Ana", "Bo")) as [Player, Player];
    const id = await savedRun([ana, bo]);
    const t = await tvWith([ana, ...extra]);
    const held = holdClaim();
    tap(t, id);
    await vi.waitFor(() => expect(held.claims()).toBe(1));
    expect(await statusOf(id)).toBe("open");
    expect(t.room.state.resumeWave).toBe(0);
    return { t, id, ana, bo, ...held };
  }

  it("taken back meanwhile: free, the lobby plain", async () => {
    const { t, id, go } = await waiting();
    tap(t, "");
    t.phones[0]!.send(C2S.LOBBY_SET_READY, { ready: true }); // the take-back has arrived once this has
    await vi.waitFor(() => expect(t.room.state.players.get("p0")?.ready).toBe(true));
    go();
    await free(id);
    expect(t.room.state.resumeWave).toBe(0);
    expect(t.refused[0]).toEqual([]);
  });

  it("the host leaves meanwhile: free, the next host has a plain lobby", async () => {
    const [cy] = (await people("Cy")) as [Player];
    const { t, id, go } = await waiting([cy]);
    await t.phones[0]!.leave(true);
    await vi.waitFor(() => expect(t.room.members.size).toBe(1));
    go();
    await free(id);
    expect(t.room.state.resumeWave).toBe(0);
    expect(t.room.state.hostSlot).toBe(1);
  });

  it("the room closes meanwhile: free", async () => {
    const { t, id, go } = await waiting();
    await t.room.disconnect();
    await vi.waitFor(() => expect(colyseus.getRoomById(t.tv.roomId)).toBeUndefined());
    go();
    await free(id);
  });

  it("the server stops meanwhile: free", async () => {
    const { t, id, go } = await waiting();
    t.room.onBeforeShutdown();
    go();
    await free(id);
  });

  it("Start meanwhile does nothing; after the answer it starts the saved run", async () => {
    const { t, id, go } = await waiting();
    const info = vi.spyOn(t.room.log, "info");
    t.phones[0]!.send(C2S.LOBBY_SET_READY, { ready: true });
    t.phones[0]!.send(C2S.RUN_START, {});
    await vi.waitFor(() => expect(info).toHaveBeenCalledWith(expect.objectContaining({ reason: "opening_save" }), "run_start_refused"));
    go();
    await resumed(t);
    expect(t.room.controller).toBeNull();
    await startTv(t);
    expect(t.room.bank!.runId).toBe(id);
  });

  it("a double tap is one claim; players who come in meanwhile get their own places", async () => {
    const [cy] = (await people("Cy")) as [Player];
    const { t, id, bo, go, claims } = await waiting();
    tap(t, id);
    for (const p of [cy, bo]) await colyseus.sdk.joinById(t.tv.roomId, seatOptions(p, t.tvToken)); // Cy sits in Bo's place, Bo in the third
    expect(seats(t.room)).toEqual({ Ana: "p0", Cy: "p1", Bo: "p2" });
    go();
    await resumed(t);
    expect(claims()).toBe(1);
    expect(seats(t.room)).toEqual({ Ana: "p0", Cy: "p2", Bo: "p1" });
  });

  it("another run tapped meanwhile: that one opens, the first is free", async () => {
    const { t, id, ana, go } = await waiting();
    setRoomSaves(saves);
    const other = await savedRun([ana], 2);
    tap(t, other);
    t.phones[0]!.send(C2S.LOBBY_SET_READY, { ready: true });
    await vi.waitFor(() => expect(t.room.state.players.get("p0")?.ready).toBe(true));
    go();
    await resumed(t, 2);
    await free(id);
    expect(await statusOf(other)).toBe("open");
    tap(t, id); // and changed back once it is open
    await resumed(t, 1);
    await free(other);
    expect(await statusOf(id)).toBe("open");
  });

  it("the answer is lost although the claim landed: said, and free again; the next tap opens it", async () => {
    const [ana] = (await people("Ana")) as [Player];
    const id = await savedRun([ana]);
    const t = await tvWith([ana]);
    setRoomSaves({
      ...saves,
      claim: async (...a) => {
        await saves.claim(...a);
        throw new Error("the line to the database is gone");
      },
    });
    tap(t, id);
    await vi.waitFor(() => expect(t.refused[0]).toEqual([{ reason: "save_unavailable" }]));
    await free(id);
    setRoomSaves(saves);
    tap(t, id);
    await resumed(t);
    await startTv(t);
    expect(t.room.bank!.runId).toBe(id);
  });
});

describe("the release comes late", () => {
  it("taken back and tapped again at once: the late release never frees the run this lobby has", async () => {
    const [ana] = (await people("Ana")) as [Player];
    const id = await savedRun([ana]);
    const t = await tvWith([ana]);
    tap(t, id);
    await resumed(t);
    let go = (): void => {};
    const gate = new Promise<void>((r) => (go = r));
    let releases = 0;
    setRoomSaves({
      ...saves,
      releaseOpen: async (...a) => {
        await gate;
        releases++;
        return saves.releaseOpen(...a);
      },
    });
    tap(t, "");
    tap(t, id);
    await vi.waitFor(() => expect(t.room.state.resumeWave).toBe(0));
    go();
    await resumed(t);
    expect(releases).toBe(1);
    expect(await statusOf(id)).toBe("open");
    await startTv(t);
    expect(t.room.bank!.runId).toBe(id);
    expect(await statusOf(id)).toBe("open");
  });

  it("the database fails once: it is tried again", async () => {
    const [ana] = (await people("Ana")) as [Player];
    const id = await savedRun([ana]);
    const t = await tvWith([ana]);
    tap(t, id);
    await resumed(t);
    let tries = 0;
    setRoomSaves({
      ...saves,
      releaseOpen: (...a) => (++tries === 1 ? Promise.reject(new Error("down")) : saves.releaseOpen(...a)),
    });
    tap(t, "");
    await free(id);
    expect(tries).toBe(2);
  });
});

describe("Start and the host's leave", () => {
  it("the host leaves while Start reads the progress: no fresh run on the saved run's map, and the save is free", async () => {
    const [ana, bo] = (await people("Ana", "Bo")) as [Player, Player];
    const id = await savedRun([ana, bo]);
    const t = await tvWith([ana, bo]);
    tap(t, id);
    await resumed(t);
    for (const c of t.phones) c.send(C2S.LOBBY_SET_READY, { ready: true });
    await vi.waitFor(() => expect([...t.room.state.players.values()].every((p) => p.ready)).toBe(true));
    const host = [...t.room.clients].find((c) => t.room.members.get(c.sessionId)?.name === "Ana")!;
    const info = vi.spyOn(t.room.log, "info");
    t.room.onStart(host as never);
    t.room.onLeave(host as never, 4000);
    await vi.waitFor(() => expect(info).toHaveBeenCalledWith({ reason: "resume_gone" }, "run_start_refused"));
    expect(t.room.controller).toBeNull();
    await free(id);
  });
});

it("everyone has left and the save is being written: nobody gets into the closing room", async () => {
  const [ana] = (await people("Ana")) as [Player];
  const t = await tvWith([ana]);
  await startTv(t);
  worldOf(t.room).debug.bossWaves = [];
  let go = (): void => {};
  const gate = new Promise<void>((r) => (go = r));
  setRoomSaves({
    ...saves,
    saveResumable: async (...a) => {
      await gate;
      return saves.saveResumable(...a);
    },
  });
  const id = t.room.bank!.runId;
  await t.phones[0]!.leave(true);
  await vi.waitFor(() => expect(t.room.members.size).toBe(0));
  const tick = worldOf(t.room).tick;
  await new Promise((r) => setTimeout(r, 300));
  expect(worldOf(t.room).tick).toBe(tick); // review L2: nobody plays any more, the World stands still
  await expect(colyseus.sdk.joinById<RunStateView>(t.tv.roomId, seatOptions(ana, t.tvToken))).rejects.toThrow("run_started");
  go();
  await vi.waitFor(() => expect(t.tvIn.shutdown).toEqual(["Everyone left. The run is saved for 7 days."]));
  await free(id);
});
