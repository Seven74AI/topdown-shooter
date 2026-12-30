import type { ColyseusTestServer } from "@colyseus/testing";
import { C2S, skipWave, type RunStateView } from "@topdown/shared";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { type Database, openPglite } from "../db/client";
import { countRunRewards } from "../db/testQueries";
import { bootTestServer } from "../test/bootTestServer";
import { SAVE_SECRET, newPlayer, supplies } from "../test/saveKit";
import { autoReconnect, cut, keepSending, listenPhone, seatOptions, startTv, tvLobby, worldOf, type TvRoom } from "../test/screenKit";

/** Story 16.8 (AC 2–5): whole runs in a TV room with 1 to 4 phones: waves, the vote, the film, Results, Back to lobby, and a second run to a wipe. */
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

async function room(n: number): Promise<TvRoom> {
  const t = await tvLobby(colyseus, await Promise.all(["Ana", "Bo", "Cy", "Di"].slice(0, n).map((name) => newPlayer(database, name))));
  for (const c of t.phones) keepSending(c);
  return t;
}
async function wave(t: TvRoom): Promise<number> {
  for (const c of t.phones) if (c.connection.isOpen) c.send(C2S.BUILD_SET_READY, { ready: true });
  await vi.waitFor(() => expect(t.room.state.phase).toBe("wave"), { timeout: 5000 });
  return worldOf(t.room).waves.number;
}
async function toVote(t: TvRoom): Promise<void> {
  const w = worldOf(t.room);
  w.debug.bossWaves = [];
  expect(await wave(t)).toBe(1);
  skipWave(w);
  await vi.waitFor(() => expect(t.room.state.phase).toBe("build"));
  w.waves.number = 9;
  expect(await wave(t)).toBe(10);
  skipWave(w);
  await vi.waitFor(() => expect(t.tv.state.phase).toBe("vote"));
}
const vote = (t: TvRoom, choice: string, only = t.phones): void => only.forEach((c) => c.send(C2S.EVAC_VOTE, { choice }));

describe("a whole run on the TV", () => {
  for (const n of [1, 2, 3, 4]) {
    it(`${n} phone(s): extracted, rewards once, the same room again, then a wipe`, async () => {
      const t = await room(n);
      const code = t.room.roomId;
      await startTv(t);
      const w = worldOf(t.room);
      expect([...w.players.keys()]).toHaveLength(n); // the TV has no survivor
      await toVote(t);
      vote(t, "extract");
      await vi.waitFor(() => expect(t.tv.state.phase).toBe("extract"), { timeout: 5000 });
      for (const p of w.players.values()) Object.assign(p, { x: w.extract.padX, y: w.extract.padY });
      await vi.waitFor(() => expect(t.tv.state.phase).toBe("results"), { timeout: 20_000, interval: 100 });
      for (const c of t.phones) await vi.waitFor(() => expect([c.state.phase, c.state.resultEnding, c.state.resultWave]).toEqual(["results", "extracted", 10]));
      const banked = async (runs: number): Promise<number[]> => {
        for (const p of t.players) await vi.waitFor(async () => expect(await countRunRewards(database, p.accountId!)).toBe(runs));
        return Promise.all(t.players.map((p) => supplies(database, p.accountId!)));
      };
      const first = await banked(1);
      expect(Math.min(...first)).toBeGreaterThan(100); // the extraction's bonus

      t.phones.at(-1)!.send(C2S.LOBBY_RETURN, {});
      await vi.waitFor(() => expect(t.tv.state.phase).toBe("lobby"));
      expect(t.room.roomId).toBe(code);
      expect(t.room.members.size).toBe(n);
      await startTv(t);
      const w2 = worldOf(t.room);
      expect(w2).not.toBe(w);
      expect(await wave(t)).toBe(1);
      for (const p of w2.players.values()) Object.assign(p, { hp: 0, status: "out" });
      await vi.waitFor(() => expect([t.tv.state.phase, t.tv.state.resultEnding]).toEqual(["results", "wiped"]), { timeout: 5000 });
      const second = await banked(2);
      second.forEach((s, i) => expect(s).toBeGreaterThan(first[i]!));
      expect(t.tvIn.closes).toEqual([]);
    }, 30_000);
  }

  it("a tie extracts; a majority to stay plays on without an end", async () => {
    const tie = await room(2);
    await startTv(tie);
    await toVote(tie);
    vote(tie, "stay", [tie.phones[0]!]);
    vote(tie, "extract", [tie.phones[1]!]);
    await vi.waitFor(() => expect(tie.tv.state.phase).toBe("extract"), { timeout: 5000 });
    const stay = await room(3);
    await startTv(stay);
    await toVote(stay);
    vote(stay, "stay", stay.phones.slice(0, 2));
    vote(stay, "extract", [stay.phones[2]!]);
    await vi.waitFor(() => expect([stay.tv.state.phase, stay.tv.state.endless]).toEqual(["build", true]), { timeout: 5000 });
  });

  it("a phone drops in the vote: it doesn't hold the others up, it is back for the film, and its rewards come once", async () => {
    const t = await room(3);
    await startTv(t);
    await toVote(t);
    autoReconnect(t.phones[2]!, false);
    cut(t.room, t.phones[2]!);
    await vi.waitFor(() => expect(t.tv.state.players.get("p2")!.heldUntilTick).toBeGreaterThan(0)); // the TV can show it
    vote(t, "extract", t.phones.slice(0, 2));
    await vi.waitFor(() => expect(t.tv.state.phase).toBe("extract"), { timeout: 5000 });
    const back = await colyseus.sdk.joinById<RunStateView>(t.room.roomId, seatOptions(t.players[2]!, t.tvToken));
    listenPhone(back);
    await vi.waitFor(() => expect(t.tv.state.players.get("p2")!.heldUntilTick).toBe(0));
    const w = worldOf(t.room);
    for (const p of w.players.values()) Object.assign(p, { x: w.extract.padX, y: w.extract.padY });
    await vi.waitFor(() => expect([back.state.phase, back.state.resultEnding]).toEqual(["results", "extracted"]), { timeout: 20_000, interval: 100 });
    for (const p of t.players) await vi.waitFor(async () => expect(await countRunRewards(database, p.accountId!)).toBe(1));
  });

  it("everyone but one is out before the vote: that one decides alone, and staying brings the others back", async () => {
    const t = await room(3);
    await startTv(t);
    const w = worldOf(t.room);
    w.debug.bossWaves = [];
    w.waves.number = 9;
    await wave(t);
    for (const id of ["p1", "p2"]) Object.assign(w.players.get(id)!, { hp: 0, status: "out" });
    skipWave(w);
    await vi.waitFor(() => expect(t.tv.state.phase).toBe("vote"));
    const statuses = (): string[] => [...w.players.values()].map((p) => p.status);
    expect(statuses()).toEqual(["alive", "out", "out"]);
    vote(t, "extract", t.phones.slice(1)); // not theirs to say
    vote(t, "stay", [t.phones[0]!]);
    await vi.waitFor(() => expect([t.tv.state.phase, t.tv.state.endless]).toEqual(["build", true]), { timeout: 5000 });
    expect(statuses()).toEqual(["alive", "alive", "alive"]);
  });
});
