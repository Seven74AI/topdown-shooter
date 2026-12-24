import { randomBytes } from "node:crypto";
import type { Room as SdkRoom } from "@colyseus/sdk";
import type { ColyseusTestServer } from "@colyseus/testing";
import { C2S, CLOSE_RUN_SAVED, DOWNTOWN_MAP, NET_PROTOCOL_VERSION, NIGHTMARE_KEY, RUN_ROOM_NAME, S2C, milestonePartKey, skipWave, type RunStateView } from "@topdown/shared";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { signTicket } from "../auth/ticket";
import { accountsRepo } from "../db/accountsRepo";
import { type Database, openPglite } from "../db/client";
import { setProgressListsForTest } from "../db/testQueries";
import { hashGuestToken } from "../run/lobby";
import { bootTestServer } from "../test/bootTestServer";
import { RunRoom, serverBalance } from "./RunRoom";

/** Story 14.2: the difficulty in a real room with a PGlite database: the pick, who opens a level, the run, save and resume. */
const SECRET = "difficulty-secret-".padEnd(48, "d");
const PART = milestonePartKey("m2");
let colyseus: ColyseusTestServer;
let database: Database;
beforeAll(async () => {
  database = openPglite();
  ({ colyseus } = await bootTestServer({ database, sessionSecret: SECRET, checkTicketRows: false }));
});
afterEach(async () => {
  vi.restoreAllMocks();
  await colyseus.cleanup();
});
afterAll(async () => {
  await colyseus.shutdown();
});

type RunSdkRoom = SdkRoom<unknown, RunStateView>;
async function account(districts: string[] = [], cosmetics: string[] = []): Promise<string> {
  const id = (await accountsRepo(database).createGuest(randomBytes(32).toString("hex"), "")).id;
  await setProgressListsForTest(database, id, districts, cosmetics);
  return id;
}
const options = (intent: "create" | "join" | "resume", name: string, accountId: string, savedRunId?: string) => {
  const guestToken = randomBytes(16).toString("hex");
  return { intent, name, balanceVersion: serverBalance.version, mapVersion: DOWNTOWN_MAP.version, netProtocolVersion: NET_PROTOCOL_VERSION, guestToken, ticket: signTicket(accountId, hashGuestToken(guestToken), SECRET), ...(savedRunId ? { savedRunId } : {}) };
};
async function create(accountId: string, savedRunId?: string): Promise<{ host: RunSdkRoom; room: RunRoom }> {
  const host = (await colyseus.sdk.create<RunStateView>(RUN_ROOM_NAME, options(savedRunId ? "resume" : "create", "Host", accountId, savedRunId))) as RunSdkRoom;
  for (const t of Object.values(S2C)) host.onMessage(t, () => {});
  await host.waitForInitialState();
  return { host, room: colyseus.getRoomById<RunRoom>(host.roomId) as unknown as RunRoom };
}
async function start(c: RunSdkRoom, room: RunRoom): Promise<void> {
  c.send(C2S.LOBBY_SET_READY, { ready: true });
  await vi.waitFor(() => expect([...room.state.players.values()].every((p) => p.ready)).toBe(true));
  c.send(C2S.RUN_START, {});
  await vi.waitFor(() => expect(room.state.phase).toBe("build"));
}

describe("Story 14.2: the difficulty pick (server)", () => {
  it("a locked level and a guest's pick are refused; a member who has it opens it; it goes down when that member leaves", async () => {
    const { host, room } = await create(await account());
    const info = vi.spyOn(room.log, "info");
    host.send(C2S.LOBBY_DIFFICULTY, { level: 1 });
    await vi.waitFor(() => expect(info).toHaveBeenCalledWith(expect.objectContaining({ reason: "locked" }), "difficulty_pick_refused"));
    expect(room.state.difficulty).toBe(0);

    const vet = (await colyseus.sdk.joinById<RunStateView>(host.roomId, options("join", "Vet", await account([NIGHTMARE_KEY], [PART])))) as RunSdkRoom;
    for (const t of Object.values(S2C)) vet.onMessage(t, () => {});
    await vet.waitForInitialState();
    await vi.waitFor(() => expect(room.state.difficultyOpen).toBe(0b111));
    vet.send(C2S.LOBBY_DIFFICULTY, { level: 2 });
    await vi.waitFor(() => expect(info).toHaveBeenCalledWith(expect.objectContaining({ reason: "not_host" }), "difficulty_pick_refused"));
    host.send(C2S.LOBBY_DIFFICULTY, { level: 2 });
    await vi.waitFor(() => expect(room.state.difficulty).toBe(2));
    await vet.leave();
    await vi.waitFor(() => expect(room.state.difficulty).toBe(0));
    expect(room.state.difficultyOpen).toBe(0b001);
  });

  it("Hard: the run has it from its first build (4 twists); no change mid-run; save, quit and resume keep it", async () => {
    const acct = await account([], [PART]);
    const { host, room } = await create(acct);
    await vi.waitFor(() => expect(room.state.difficultyOpen).toBe(0b011));
    host.send(C2S.LOBBY_DIFFICULTY, { level: 1 });
    await vi.waitFor(() => expect(room.state.difficulty).toBe(1));
    await start(host, room);
    const w = room.controller!.world;
    expect(w.run.difficulty).toBe(1);
    await vi.waitFor(() => expect(Array.from(w.twists.byWave).filter((x) => x !== 0)).toHaveLength(4));
    host.send(C2S.LOBBY_DIFFICULTY, { level: 0 });
    host.send(C2S.BUILD_SET_READY, { ready: true });
    await vi.waitFor(() => expect(w.run.phase).toBe("wave"));
    expect([w.run.difficulty, room.state.difficulty]).toEqual([1, 1]);
    skipWave(w);
    await vi.waitFor(() => expect(room.state.phase).toBe("build"));
    const id = room.bank!.runId;
    const closed = new Promise<number>((r) => host.onLeave((code) => r(code)));
    host.send(C2S.RUN_SAVE_QUIT, {});
    expect(await closed).toBe(CLOSE_RUN_SAVED);

    const again = await create(acct, id);
    expect(again.room.state.difficulty).toBe(1);
    again.host.send(C2S.LOBBY_DIFFICULTY, { level: 0 }); // a resumed run keeps its level
    await start(again.host, again.room);
    expect(again.room.controller!.world.run.difficulty).toBe(1);
    expect(again.room.state.difficulty).toBe(1);
    expect(Array.from(again.room.controller!.world.twists.byWave)).toEqual(Array.from(w.twists.byWave));
  });

  it("review: the save's owner leaves a resumed Nightmare lobby: the lobby turns plain and the level goes down with them", async () => {
    const acct = await account([NIGHTMARE_KEY], [PART]);
    const { host, room } = await create(acct);
    await vi.waitFor(() => expect(room.state.difficultyOpen).toBe(0b111));
    host.send(C2S.LOBBY_DIFFICULTY, { level: 2 });
    await vi.waitFor(() => expect(room.state.difficulty).toBe(2));
    await start(host, room);
    host.send(C2S.BUILD_SET_READY, { ready: true });
    await vi.waitFor(() => expect(room.controller!.world.run.phase).toBe("wave"));
    skipWave(room.controller!.world);
    await vi.waitFor(() => expect(room.state.phase).toBe("build"));
    const id = room.bank!.runId;
    const closed = new Promise<number>((r) => host.onLeave((code) => r(code)));
    host.send(C2S.RUN_SAVE_QUIT, {});
    expect(await closed).toBe(CLOSE_RUN_SAVED);

    const again = await create(acct, id);
    const guest = (await colyseus.sdk.joinById<RunStateView>(again.host.roomId, options("join", "New", await account()))) as RunSdkRoom;
    for (const t of Object.values(S2C)) guest.onMessage(t, () => {});
    await guest.waitForInitialState();
    expect(again.room.state.difficulty).toBe(2); // still the save's
    await again.host.leave();
    await vi.waitFor(() => expect(again.room.state.resumeWave).toBe(0));
    expect([again.room.state.difficulty, again.room.state.difficultyOpen]).toEqual([0, 0b001]);
    await start(guest, again.room);
    expect(again.room.controller!.world.run.difficulty).toBe(0);
  });
});
