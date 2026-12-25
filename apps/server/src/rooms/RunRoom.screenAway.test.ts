import type { ColyseusTestServer } from "@colyseus/testing";
import { C2S, CLOSE_RUN_SAVED, NEUTRAL_INPUT, castVote, skipWave, type RunSave, type RunStateView } from "@topdown/shared";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { type Database, openPglite } from "../db/client";
import { savedRunsRepo, type SavedRunsRepo } from "../db/savedRunsRepo";
import { setRoomSaves } from "../run/roomSaves";
import { bootTestServer } from "../test/bootTestServer";
import { SAVE_SECRET, joinOptions, newPlayer, supplies } from "../test/saveKit";
import { autoReconnect, cut, keepSending, listenTv, reportTick, sleep, startTv, tvLobby, tvOptions, worldOf, type TvRoom } from "../test/screenKit";
import { sendInput } from "../test/sendInput";
import { PLAYERS_GONE_MESSAGE, SCREEN_GONE_MESSAGE } from "./screenSeat";

/** Story 16.2 (AC 8, 9 and AC 2's saves and rewards): the TV goes away and comes back, or the phones do, with a database. */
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

async function rowOf(id: string): Promise<{ status: string; snapshot: RunSave } | null> {
  const db = await database.db();
  const r = (await db.execute(`select status, snapshot from saved_runs where id = '${id}'`)) as unknown as { rows: { status: string; snapshot: RunSave }[] };
  return r.rows[0] ?? null;
}
const room = async (n = 2): Promise<TvRoom> => {
  const players = [];
  for (const name of ["Ana", "Bo", "Cy", "Di"].slice(0, n)) players.push(await newPlayer(database, name));
  return tvLobby(colyseus, players);
};
async function inBuild(n = 2): Promise<TvRoom> {
  const t = await room(n);
  await startTv(t);
  worldOf(t.room).debug.bossWaves = [];
  return t;
}
async function inWave(n = 2): Promise<TvRoom> {
  const t = await inBuild(n);
  for (const c of t.phones) {
    c.send(C2S.BUILD_SET_READY, { ready: true });
    keepSending(c);
  }
  await vi.waitFor(() => expect(worldOf(t.room).run.phase).toBe("wave"));
  return t;
}
const inVote = async (): Promise<TvRoom> => {
  const t = await inWave();
  const w = worldOf(t.room);
  w.waves.number = 10;
  skipWave(w);
  await vi.waitFor(() => expect(t.room.state.phase).toBe("vote"));
  return t;
};
/** The TV is cut and doesn't come back by itself. */
async function tvGone(t: TvRoom): Promise<void> {
  autoReconnect(t.tv, false);
  cut(t.room, t.tv);
  await vi.waitFor(() => expect(t.room.screen?.away ?? true).toBe(true));
}
const tvBack = async (t: TvRoom) => {
  const tv = await colyseus.sdk.joinById<RunStateView>(t.tv.roomId, tvOptions("join", t.tvToken));
  return { tv, got: listenTv(tv) };
};

describe("AC 8: the TV goes away and comes back", () => {
  it("mid-wave: the fight freezes, the phones keep their seats, and 3-2-1 runs when the TV reconnects", async () => {
    const t = await inWave();
    const w = worldOf(t.room);
    autoReconnect(t.tv, true);
    t.room.holdS = 30;
    cut(t.room, t.tv);
    await vi.waitFor(() => expect(t.room.state.frozen).toBe(true));
    const tick = w.tick;
    await vi.waitFor(() => expect(t.room.screen?.away).toBe(false), { timeout: 4000 }); // the SDK's own reconnect
    await vi.waitFor(() => expect(t.room.state.resumeIn).toBe(3));
    expect(w.tick).toBe(tick);
    await vi.waitFor(() => expect(t.room.state.frozen).toBe(false), { timeout: 5000 });
    await vi.waitFor(() => expect(w.tick).toBeGreaterThan(tick + 3));
    expect(t.room.holds.size).toBe(0);
    const frames = t.tvIn.horde.length;
    await vi.waitFor(() => expect(t.tvIn.horde.length).toBeGreaterThan(frames + 2));
    expect(t.tvIn.screens).toBe(2);
  });

  it("a reload (a clean leave, then the same device joins) comes back to the same room, in a build phase and in the vote; its old drawn tick is forgotten", async () => {
    const t = await inBuild();
    const w = worldOf(t.room);
    await vi.waitFor(() => expect(w.tick).toBeGreaterThan(10));
    const noted = vi.spyOn(t.room, "onScreenReport");
    reportTick(t.tv, 5);
    await vi.waitFor(() => expect(noted).toHaveBeenCalled());
    await t.tv.leave(true);
    await vi.waitFor(() => expect(t.room.state.frozen).toBe(true));
    const back = await tvBack(t);
    await vi.waitFor(() => expect(back.got.screens).toBe(1));
    await vi.waitFor(() => expect(t.room.state.frozen).toBe(false), { timeout: 5000 });
    sendInput(t.phones[0]!, { ...NEUTRAL_INPUT, seq: 1 });
    await vi.waitFor(() => expect(back.got.forwarded).toHaveLength(1));
    expect(back.got.forwarded[0]!.input.viewTick).toBe(-1);
    expect(t.inbox.every((g) => g.closes.length === 0)).toBe(true);
  });

  it("in the vote: frozen, no vote runs out, and the vote goes on when it is back", async () => {
    const t = await inVote();
    const w = worldOf(t.room);
    await tvGone(t);
    await vi.waitFor(() => expect(t.room.state.frozen).toBe(true));
    const left = w.run.voteTicksLeft;
    await sleep(200);
    expect(w.run.voteTicksLeft).toBe(left);
    await tvBack(t);
    await vi.waitFor(() => expect(t.room.state.frozen).toBe(false), { timeout: 5000 });
    castVote(w, "p0", "stay");
    castVote(w, "p1", "stay");
    await vi.waitFor(() => expect(w.run.phase).toBe("build"), { timeout: 3000 });
  });

  it("dropping again during the 3-2-1 freezes again", async () => {
    const t = await inBuild();
    const w = worldOf(t.room);
    await tvGone(t);
    const back = await tvBack(t);
    await vi.waitFor(() => expect(t.room.state.resumeIn).toBe(3));
    await back.tv.leave(true);
    await vi.waitFor(() => expect(t.room.state.resumeIn).toBe(0));
    const tick = w.tick;
    await sleep(400);
    expect(t.room.state.frozen).toBe(true);
    expect(w.tick).toBe(tick);
  });

  it("in the lobby: back within the time → the same room; gone too long → the phones are told and the room closes", async () => {
    const t = await room();
    await tvGone(t);
    const back = await tvBack(t);
    await vi.waitFor(() => expect(back.got.screens).toBe(1));
    expect(t.room.members.size).toBe(2);
    t.room.holdS = 0.3;
    await back.tv.leave(true);
    for (const got of t.inbox) await vi.waitFor(() => expect(got.closes).toHaveLength(1), { timeout: 4000 });
    for (const got of t.inbox) expect(got.shutdown).toEqual([SCREEN_GONE_MESSAGE]);
    await vi.waitFor(() => expect(colyseus.getRoomById(t.tv.roomId)).toBeUndefined(), { timeout: 4000 }); // Colyseus closes an empty room 1 s after a rejected reconnection
    await expect(colyseus.sdk.joinById(t.tv.roomId, tvOptions("join", t.tvToken))).rejects.toThrow();
  });

  it("a Start pressed while the TV is away waits for it", async () => {
    const t = await room();
    await tvGone(t);
    await startTv(t);
    expect(t.room.state.frozen).toBe(true);
    const w = worldOf(t.room);
    const tick = w.tick;
    await sleep(200);
    expect(w.tick).toBe(tick);
    await tvBack(t);
    await vi.waitFor(() => expect(w.tick).toBeGreaterThan(tick + 2), { timeout: 5000 });
  });
});

describe("AC 8: the TV gone for good (the 2 minutes, shortened)", () => {
  it("in a build phase: the run is kept, the phones get 'Run saved'", async () => {
    const t = await inBuild();
    const id = t.room.bank!.runId;
    t.room.holdS = 0.3;
    await tvGone(t);
    for (const got of t.inbox) await vi.waitFor(() => expect(got.closes).toEqual([CLOSE_RUN_SAVED]), { timeout: 4000 });
    for (const got of t.inbox) expect(got.saved).toHaveLength(1);
    const row = await rowOf(id);
    expect(row?.status).toBe("saved");
    expect(row?.snapshot.seats.map((s) => s.name)).toEqual(["Ana", "Bo"]);
    await vi.waitFor(() => expect(colyseus.getRoomById(t.tv.roomId)).toBeUndefined(), { timeout: 4000 }); // Colyseus closes an empty room 1 s after a rejected reconnection
  });

  it("in the vote: kept too", async () => {
    const t = await inVote();
    const id = t.room.bank!.runId;
    t.room.holdS = 0.3;
    await tvGone(t);
    for (const got of t.inbox) await vi.waitFor(() => expect(got.closes).toEqual([CLOSE_RUN_SAVED]), { timeout: 4000 });
    expect((await rowOf(id))?.status).toBe("saved");
  });

  it("mid-wave: lost; the phones see Results with their rewards; the TV can still come back, else the room closes", async () => {
    const t = await inWave();
    const id = t.room.bank!.runId;
    const info = vi.spyOn(t.room.log, "info");
    t.room.holdS = 0.4;
    await tvGone(t);
    await vi.waitFor(() => expect(t.room.state.phase).toBe("results"), { timeout: 4000 });
    expect(t.room.state.frozen).toBe(false);
    await vi.waitFor(async () => expect(await rowOf(id)).toBeNull());
    expect(info).toHaveBeenCalledWith(expect.objectContaining({ saved: false }), "run_abandoned");
    expect(t.inbox.every((g) => g.closes.length === 0)).toBe(true);
    for (const got of t.inbox) await vi.waitFor(() => expect(got.closes).toHaveLength(1), { timeout: 4000 });
    for (const got of t.inbox) expect(got.shutdown).toEqual([SCREEN_GONE_MESSAGE]);
  });

  it("the save fails and the TV is still away: the run ends as lost instead of hanging", async () => {
    const t = await inBuild();
    setRoomSaves({ ...saves, saveResumable: () => Promise.reject(new Error("db down")) });
    t.room.holdS = 0.3;
    await tvGone(t);
    await vi.waitFor(() => expect(t.room.state.phase).toBe("results"), { timeout: 8000 });
  });
});

describe("AC 9: the phones are gone, the TV is still there", () => {
  it("everyone leaves in a build phase: saved, and the room closes; the TV alone doesn't keep it", async () => {
    const t = await inBuild();
    const id = t.room.bank!.runId;
    for (const c of t.phones) await c.leave(true);
    await vi.waitFor(() => expect(t.tvIn.closes).toHaveLength(1), { timeout: 4000 });
    expect(t.tvIn.shutdown).toEqual([PLAYERS_GONE_MESSAGE]);
    await vi.waitFor(async () => expect((await rowOf(id))?.status).toBe("saved"));
    await vi.waitFor(() => expect(colyseus.getRoomById(t.tv.roomId)).toBeUndefined(), { timeout: 4000 }); // Colyseus closes an empty room 1 s after a rejected reconnection
  });

  it("everyone drops mid-wave: frozen for the hold, then lost, and the room closes", async () => {
    const t = await inWave();
    const id = t.room.bank!.runId;
    t.room.holdS = 0.5;
    for (const c of t.phones) {
      autoReconnect(c, false);
      cut(t.room, c);
    }
    await vi.waitFor(() => expect(t.tvIn.closes).toHaveLength(1), { timeout: 12_000 });
    await vi.waitFor(async () => expect(await rowOf(id)).toBeNull());
  });

  it("in the lobby the room and its code stay for the next phone", async () => {
    const t = await room();
    for (const c of t.phones) await c.leave(true);
    await vi.waitFor(() => expect(t.room.members.size).toBe(0));
    await sleep(300);
    expect(t.tvIn.closes).toEqual([]);
    const next = await colyseus.sdk.joinById<RunStateView>(t.tv.roomId, joinOptions("join", await newPlayer(database, "Eve")));
    await vi.waitFor(() => expect(t.room.state.players.get("p0")?.name).toBe("Eve"));
    expect(t.room.state.hostSlot).toBe(0);
    await next.leave(true);
  });
});

describe("AC 2: rewards, saves and names with a TV are the players' only", () => {
  it("Save and quit: the same Supplies as without a TV (20 for wave 1, Story 8.5's test), no account or name for the TV", async () => {
    const t = await inWave();
    skipWave(worldOf(t.room));
    await vi.waitFor(() => expect(t.room.state.phase).toBe("build"));
    const id = t.room.bank!.runId;
    t.phones[0]!.send(C2S.RUN_SAVE_QUIT, {});
    for (const got of t.inbox) await vi.waitFor(() => expect(got.closes).toEqual([CLOSE_RUN_SAVED]));
    await vi.waitFor(() => expect(t.tvIn.closes).toEqual([CLOSE_RUN_SAVED]));
    const row = await rowOf(id);
    expect(row?.snapshot.seats).toHaveLength(2);
    for (const p of t.players) await vi.waitFor(async () => expect(await supplies(database, p.accountId!)).toBe(20));
    const db = await database.db();
    const accounts = (await db.execute("select count(*)::int as n from accounts where display_name = 'TV'")) as unknown as { rows: { n: number }[] };
    expect(accounts.rows[0]!.n).toBe(0);
  });

  it("the run's stats row counts the phones only", async () => {
    const t = await inWave();
    for (const c of t.phones) await c.leave(true);
    await vi.waitFor(() => expect(t.tvIn.closes).toHaveLength(1), { timeout: 4000 });
    await t.room.runResultWrites;
    const db = await database.db();
    const rows = (await db.execute("select * from run_results order by started_at desc limit 1")) as unknown as { rows: Record<string, unknown>[] };
    expect(rows.rows).toHaveLength(1);
    expect(rows.rows[0]!.player_count).toBe(2);
  });
});
