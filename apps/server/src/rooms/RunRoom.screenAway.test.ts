import type { ColyseusTestServer } from "@colyseus/testing";
import { randomBytes } from "node:crypto";
import { C2S, CLOSE_RUN_SAVED, NEUTRAL_INPUT, TICK_RATE_HZ, castVote, downPlayer, endRun as endWorldRun, skipWave, type RunSave, type RunStateView } from "@topdown/shared";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { type Database, openPglite } from "../db/client";
import { accountsRepo, adminsRepo } from "../db/accountsRepo";
import { hashGuestToken } from "../run/lobby";
import { savedRunsRepo, type SavedRunsRepo } from "../db/savedRunsRepo";
import { setRoomSaves } from "../run/roomSaves";
import { bootTestServer } from "../test/bootTestServer";
import { SAVE_SECRET, hex, newPlayer, supplies } from "../test/saveKit";
import { autoReconnect, cut, keepSending, listenTv, reportTick, seatOptions, sleep, startTv, tvLobby, tvOptions, worldOf, type TvRoom } from "../test/screenKit";
import { sendInput } from "../test/sendInput";
import { serverBalance } from "./RunRoom";
import { PLAYERS_GONE_MESSAGE, PLAYERS_GONE_SAVED_MESSAGE, SCREEN_GONE_MESSAGE } from "./screenSeat";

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
const room = async (n = 2, tvToken = hex()): Promise<TvRoom> => {
  const players = [];
  for (const name of ["Ana", "Bo", "Cy", "Di"].slice(0, n)) players.push(await newPlayer(database, name));
  return tvLobby(colyseus, players, tvToken);
};
async function inBuild(n = 2, tvToken = hex()): Promise<TvRoom> {
  const t = await room(n, tvToken);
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
/** A consumable every shop sells. */
const CONSUMABLE = Object.keys(serverBalance.consumables.items)[0]!;
/** Wave 1 is cleared (each player earns 20 Supplies) and wave 2 runs. */
async function inWaveTwo(): Promise<TvRoom> {
  const t = await inWave();
  const w = worldOf(t.room);
  skipWave(w);
  await vi.waitFor(() => expect(t.room.state.phase).toBe("build"));
  for (const c of t.phones) c.send(C2S.BUILD_SET_READY, { ready: true });
  await vi.waitFor(() => expect(w.run.phase).toBe("wave"));
  expect(w.waves.number).toBe(2);
  return t;
}
/** The save write waits until `finish(ok)`. */
function slowSave() {
  const gate: { open: ((ok: boolean) => void) | null } = { open: null };
  const calls: string[] = [];
  setRoomSaves({
    ...saves,
    markSaved: () => Promise.reject(new Error("db down")),
    saveResumable: async (row, expiresAt) => {
      calls.push(row.id);
      if (!(await new Promise<boolean>((r) => (gate.open = r)))) throw new Error("db down");
      return saves.saveResumable(row, expiresAt);
    },
  });
  return { calls, writing: () => vi.waitFor(() => expect(gate.open).not.toBeNull(), { timeout: 4000 }), finish: (ok: boolean) => gate.open?.(ok) };
}
/** The build phase's autosave is stored: from now on a failed save falls back to it. */
const autosaved = (t: TvRoom): Promise<void> => vi.waitFor(() => expect((t.room as unknown as { lastSave: RunSave | null }).lastSave).not.toBeNull());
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

  it.each([["a build phase", inBuild], ["the vote", inVote]] as const)("a reload (a clean leave, then the same device joins) comes back to the same room, in %s; its old drawn tick is forgotten", async (_where, start) => {
    const t = await start();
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
    const queued = vi.spyOn(t.room.controller!, "queueInput");
    sendInput(t.phones[0]!, { ...NEUTRAL_INPUT, seq: 1 });
    await vi.waitFor(() => expect(queued).toHaveBeenCalled());
    expect(queued.mock.calls[0]![2]).toBe(-1); // the view the TV reported before it left is forgotten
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

  it("Story 16.3 (16.2 review L8): a dropped player's clock keeps running while the room waits for its TV", async () => {
    const t = await inWave();
    const w = worldOf(t.room);
    autoReconnect(t.phones[1]!, false);
    t.room.holdS = 60;
    cut(t.room, t.phones[1]!);
    const me = () => t.phones[0]!.state.players.get("p1")!;
    const shownS = () => (me().heldUntilTick - t.phones[0]!.state.tick) / TICK_RATE_HZ;
    await vi.waitFor(() => expect(me().heldUntilTick).toBeGreaterThan(0), { timeout: 5000 });
    await tvGone(t);
    await vi.waitFor(() => expect(t.phones[0]!.state.frozen).toBe(true));
    const tick = w.tick;
    const from = shownS();
    await sleep(3000);
    expect(w.tick).toBe(tick);
    expect(from - shownS()).toBeGreaterThanOrEqual(1.9);
    expect(from - shownS()).toBeLessThan(4.1);
    const real = 60 - (performance.now() - [...t.room.holds.values()][0]!.atMs) / 1000;
    expect(Math.abs(shownS() - real)).toBeLessThan(1.2);
    expect(t.phones[0]!.state.players.get("p0")!.heldUntilTick).toBe(0); // nobody else shows a clock
  });

  it("Story 16.3 (review L1): a phone that drops in a wave while the TV is away shows its clock after its 3 s, and comes back", async () => {
    const t = await inWave();
    const w = worldOf(t.room);
    t.room.holdS = 60;
    await tvGone(t);
    await vi.waitFor(() => expect(t.room.state.frozen).toBe(true));
    const tick = w.tick;
    autoReconnect(t.phones[1]!, false);
    cut(t.room, t.phones[1]!);
    await vi.waitFor(() => expect(t.room.holds.size).toBe(1));
    const me = () => t.phones[0]!.state.players.get("p1")!;
    await sleep(2000);
    expect(me().heldUntilTick).toBe(0); // the body still stands
    expect(w.players.has("p1")).toBe(true);
    await vi.waitFor(() => expect(me().heldUntilTick).toBeGreaterThan(0), { timeout: 2500 });
    expect(w.players.has("p1")).toBe(false); // gone with its clock: never hidden but still hittable
    expect(w.tick).toBe(tick);
    const shownS = (me().heldUntilTick - t.phones[0]!.state.tick) / TICK_RATE_HZ;
    expect(shownS).toBeGreaterThan(54);
    expect(shownS).toBeLessThan(58);
    await colyseus.sdk.joinById(t.room.roomId, seatOptions(t.players[1]!, t.tvToken));
    await vi.waitFor(() => expect(w.players.has("p1")).toBe(true));
    await vi.waitFor(() => expect(me().heldUntilTick).toBe(0));
  });

  describe("Story 16.3 (re-review RR1-M1): a drop while the TV is away decides nothing in the fight", () => {
    /** Mid-wave, `downed` are down, the TV is away; `drop` loses phones for good (their own reconnect is off). */
    async function waitingFor(n: number, downed: string[]) {
      const t = await inWave(n);
      const w = worldOf(t.room);
      t.room.holdS = 60;
      await tvGone(t);
      await vi.waitFor(() => expect(t.room.state.frozen).toBe(true));
      for (const id of downed) downPlayer(w, w.players.get(id)!);
      const drop = async (i: number) => {
        const held = t.room.holds.size;
        autoReconnect(t.phones[i]!, false);
        cut(t.room, t.phones[i]!);
        await vi.waitFor(() => expect(t.room.holds.size).toBe(held + 1));
      };
      /** The TV is back and the World has moved for `ticks`; the run must still be on. */
      const resume = async (ticks: number) => {
        const tick = w.tick;
        await tvBack(t);
        await vi.waitFor(() => expect(w.tick).toBeGreaterThan(tick + ticks), { timeout: 8000, interval: 10 });
        expect([w.run.phase, t.room.state.phase]).toEqual(["wave", "wave"]);
      };
      return { t, w, drop, resume, tick: w.tick };
    }

    it("a downed player away for 4 s and back is still downed, with the same time left", async () => {
      const { t, w, drop, tick } = await waitingFor(2, ["p1"]);
      const left = w.players.get("p1")!.downedTicksLeft;
      expect(left).toBeGreaterThan(0);
      await drop(1);
      await sleep(4000);
      expect(t.room.state.players.get("p1")!.heldUntilTick).toBe(0);
      await colyseus.sdk.joinById(t.room.roomId, seatOptions(t.players[1]!, t.tvToken));
      await vi.waitFor(() => expect(t.room.holds.size).toBe(0));
      expect(w.tick).toBe(tick);
      expect(w.players.get("p1")).toMatchObject({ status: "downed", downedTicksLeft: left });
    });

    it("the last one standing is away at the resume: they still stand, and the run goes on", async () => {
      const { w, drop, resume } = await waitingFor(2, ["p0"]);
      await drop(1);
      await sleep(4000);
      expect(w.players.get("p1")?.status).toBe("alive");
      await resume(20);
      expect(w.players.get("p1")?.status).toBe("alive");
    });

    it("both standing ones drop, one after the other: the second one's body stays, and the run goes on", async () => {
      const { t, w, drop, resume } = await waitingFor(3, ["p2"]);
      await drop(0);
      await vi.waitFor(() => expect(w.players.has("p0")).toBe(false), { timeout: 5000 }); // p1 still stands
      await drop(1);
      await sleep(4000);
      expect(w.players.get("p1")?.status).toBe("alive");
      expect(t.room.state.players.get("p1")!.heldUntilTick).toBe(0);
      await resume(20);
      expect(w.players.get("p1")?.status).toBe("alive");
    });

    it("both standing ones drop together: both bodies stay", async () => {
      const { w, drop, resume } = await waitingFor(3, ["p2"]);
      await drop(0);
      await drop(1);
      await sleep(4000);
      expect([w.players.get("p0")?.status, w.players.get("p1")?.status]).toEqual(["alive", "alive"]);
      await resume(20);
    });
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

  it("mid-wave: lost; the phones see Results with their rewards; the TV comes back to them; gone again too long, the room closes", async () => {
    const t = await inWaveTwo();
    const id = t.room.bank!.runId;
    await vi.waitFor(async () => expect((await rowOf(id))?.status).toBe("open"));
    const info = vi.spyOn(t.room.log, "info");
    t.room.holdS = 0.4;
    await tvGone(t);
    t.room.holdS = 5; // the time on Results
    await vi.waitFor(() => expect(t.room.state.phase).toBe("results"), { timeout: 4000 });
    expect(t.room.state.frozen).toBe(false);
    await vi.waitFor(async () => expect(await rowOf(id)).toBeNull());
    expect(info).toHaveBeenCalledWith(expect.objectContaining({ saved: false }), "run_abandoned");
    for (const got of t.inbox) await vi.waitFor(() => expect(got.rewards.length).toBeGreaterThan(0));
    for (const p of t.players) await vi.waitFor(async () => expect(await supplies(database, p.accountId!)).toBe(20));
    t.room.holdS = 0.4;
    const back = await tvBack(t);
    await vi.waitFor(() => expect(back.got.screens).toBe(1));
    await sleep(700); // past the time it had left
    expect(t.room.state.phase).toBe("results");
    expect(t.inbox.every((g) => g.closes.length === 0)).toBe(true);
    await back.tv.leave(true);
    for (const got of t.inbox) await vi.waitFor(() => expect(got.closes).toHaveLength(1), { timeout: 4000 });
    for (const got of t.inbox) expect(got.shutdown).toEqual([SCREEN_GONE_MESSAGE]);
  });

  it("no save can be written and the TV is still away: the run ends as lost instead of hanging", async () => {
    const t = await inBuild();
    await autosaved(t);
    const down = vi.fn(() => Promise.reject(new Error("db down")));
    setRoomSaves({ ...saves, saveResumable: down, markSaved: down });
    t.room.holdS = 0.3;
    await tvGone(t);
    await vi.waitFor(() => expect(t.room.state.phase).toBe("results"), { timeout: 8000 });
    expect(down).toHaveBeenCalledTimes(2); // the save, then the last autosave
    expect(t.inbox.every((g) => g.saved.length === 0)).toBe(true);
  });

  it("only the new save fails: the last autosave is kept, and the phones get 'Run saved'", async () => {
    const t = await inBuild();
    const id = t.room.bank!.runId;
    await autosaved(t);
    const down = vi.fn(() => Promise.reject(new Error("db down")));
    setRoomSaves({ ...saves, saveResumable: down });
    t.room.holdS = 0.3;
    await tvGone(t);
    for (const got of t.inbox) await vi.waitFor(() => expect(got.closes).toEqual([CLOSE_RUN_SAVED]), { timeout: 4000 });
    for (const got of t.inbox) expect(got.saved).toHaveLength(1);
    expect(down).toHaveBeenCalledTimes(1);
    const row = await rowOf(id);
    expect(row?.status).toBe("saved");
    expect(row?.snapshot.seats.map((s) => s.name)).toEqual(["Ana", "Bo"]);
  });
});

describe("AC 9: the phones are gone, the TV is still there", () => {
  it("everyone leaves in a build phase: saved, and the room closes; the TV alone doesn't keep it", async () => {
    const t = await inBuild();
    const id = t.room.bank!.runId;
    for (const c of t.phones) await c.leave(true);
    await vi.waitFor(() => expect(t.tvIn.closes).toHaveLength(1), { timeout: 4000 });
    expect(t.tvIn.shutdown).toEqual([PLAYERS_GONE_SAVED_MESSAGE]);
    await vi.waitFor(async () => expect((await rowOf(id))?.status).toBe("saved"));
    await vi.waitFor(() => expect(colyseus.getRoomById(t.tv.roomId)).toBeUndefined(), { timeout: 4000 }); // Colyseus closes an empty room 1 s after a rejected reconnection
  });

  it("everyone drops mid-wave: frozen for the hold, then lost, and the room closes", async () => {
    const t = await inWave();
    const id = t.room.bank!.runId;
    await vi.waitFor(async () => expect((await rowOf(id))?.status).toBe("open"));
    t.room.holdS = 0.5;
    for (const c of t.phones) {
      autoReconnect(c, false);
      cut(t.room, c);
    }
    await vi.waitFor(() => expect(t.tvIn.closes).toHaveLength(1), { timeout: 12_000 });
    expect(t.tvIn.shutdown).toEqual([PLAYERS_GONE_MESSAGE]);
    await vi.waitFor(async () => expect(await rowOf(id)).toBeNull());
  });

  it("in the lobby the room and its code stay for the next phone", async () => {
    const t = await room();
    for (const c of t.phones) await c.leave(true);
    await vi.waitFor(() => expect(t.room.members.size).toBe(0));
    await sleep(300);
    expect(t.tvIn.closes).toEqual([]);
    const next = await colyseus.sdk.joinById<RunStateView>(t.tv.roomId, seatOptions(await newPlayer(database, "Eve"), t.tvToken));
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

describe("review: what the phones do while the TV is away", () => {
  it("M2: a Ready and a purchase show on the phones at once, in the frozen build phase", async () => {
    const t = await inBuild();
    const w = worldOf(t.room);
    await tvGone(t);
    await vi.waitFor(() => expect(t.phones[1]!.state.frozen).toBe(true));
    const tick = w.tick;
    const p0 = w.players.get("p0")!;
    p0.wallet = 1000;
    await vi.waitFor(() => expect(t.phones[1]!.state.players.get("p0")?.wallet).toBe(1000));
    t.phones[0]!.send(C2S.SHOP_BUY_ITEM, { item: CONSUMABLE });
    t.phones[1]!.send(C2S.BUILD_SET_READY, { ready: true });
    await vi.waitFor(() => expect(p0.wallet).toBeLessThan(1000));
    await vi.waitFor(() => expect(t.phones[1]!.state.players.get("p0")?.wallet).toBe(p0.wallet));
    await vi.waitFor(() => expect(t.phones[0]!.state.players.get("p1")?.buildReady).toBe(true));
    expect(w.tick).toBe(tick);
    expect(t.phones[0]!.state.frozen).toBe(true);
  });

  it("M3: a swap pressed in the freeze never happens; the phone's next inputs do, and its numbers just go on", async () => {
    const t = await inBuild();
    const w = worldOf(t.room);
    const p0 = w.players.get("p0")!;
    p0.loadout.slots[1] = { weapon: "smg", ammo: 10, reloadTicks: 0, cooldownS: 0, level: 1 };
    const phone = t.phones[0]!;
    sendInput(phone, { ...NEUTRAL_INPUT, seq: 1 });
    await vi.waitFor(() => expect(t.room.controller!.ackSeq("p0")).toBe(1));
    await tvGone(t);
    for (let seq = 2; seq <= 12; seq++) sendInput(phone, { ...NEUTRAL_INPUT, seq, swap: seq === 11 });
    await sleep(200);
    expect(t.room.controller!.ackSeq("p0")).toBe(1);
    await tvBack(t);
    await vi.waitFor(() => expect(t.room.state.frozen).toBe(false), { timeout: 5000 });
    expect(t.room.controller!.ackSeq("p0")).toBe(12);
    const tick = w.tick;
    await vi.waitFor(() => expect(w.tick).toBeGreaterThan(tick + 12));
    expect([p0.loadout.active, p0.loadout.swapTicks]).toEqual([0, 0]);
    sendInput(phone, { ...NEUTRAL_INPUT, seq: 13, swap: true }); // liveness: the next number is taken, and a swap works
    await vi.waitFor(() => expect(t.room.controller!.ackSeq("p0")).toBe(13));
    expect(p0.loadout.swapTicks).toBeGreaterThan(0); // it counts down with the next inputs
  });
});

describe("review: the TV is gone on Results", () => {
  it("dropped there: Results stay, it comes back to them; gone too long, the phones are told and the room closes", async () => {
    const t = await inBuild();
    endWorldRun(worldOf(t.room));
    await vi.waitFor(() => expect(t.room.state.phase).toBe("results"));
    t.room.holdS = 0.6;
    await tvGone(t);
    const back = await tvBack(t);
    await vi.waitFor(() => expect(back.got.screens).toBe(1));
    await sleep(900);
    expect(t.room.state.phase).toBe("results");
    expect(t.inbox.every((g) => g.closes.length === 0)).toBe(true);
    await back.tv.leave(true);
    for (const got of t.inbox) await vi.waitFor(() => expect(got.shutdown).toEqual([SCREEN_GONE_MESSAGE]), { timeout: 4000 });
  });
});

describe("review L3 to L5: while the save of a run without its TV is written", () => {
  /** A build phase whose TV is gone for good: its save is being written. */
  const expiring = async () => {
    const t = await inBuild();
    const save = slowSave();
    t.room.holdS = 0.3;
    await tvGone(t);
    await save.writing();
    t.room.holdS = 0.8;
    return { t, save };
  };

  it("L5: the TV is back: no 3-2-1 until the save failed; then it counts and the run goes on", async () => {
    const { t, save } = await expiring();
    await tvBack(t);
    await vi.waitFor(() => expect(t.room.screen?.away).toBe(false));
    await sleep(300);
    expect([t.room.state.frozen, t.room.state.resumeIn]).toEqual([true, 0]);
    save.finish(false);
    await vi.waitFor(() => expect(t.room.state.resumeIn).toBe(3));
    const tick = worldOf(t.room).tick;
    await vi.waitFor(() => expect(worldOf(t.room).tick).toBeGreaterThan(tick + 2), { timeout: 5000 });
    expect(t.room.state.phase).toBe("build");
  });

  it("L3: back and gone again meanwhile: the failed save doesn't end the run, its new time does", async () => {
    const { t, save } = await expiring();
    const back = await tvBack(t);
    await vi.waitFor(() => expect(t.room.screen?.away).toBe(false));
    t.room.holdS = 1.5;
    await back.tv.leave(true);
    await vi.waitFor(() => expect(t.room.screen?.away).toBe(true));
    save.finish(false);
    await sleep(500);
    expect(t.room.state.phase).toBe("build");
    setRoomSaves({ ...saves, saveResumable: () => Promise.reject(new Error("db down")), markSaved: () => Promise.reject(new Error("db down")) });
    await vi.waitFor(() => expect(t.room.state.phase).toBe("results"), { timeout: 4000 });
  });

  it("L3: the run ended meanwhile: the room still closes when the TV stays away", async () => {
    const { t, save } = await expiring();
    endWorldRun(worldOf(t.room)); // by hand: in a game, the last player's Leave with a late joiner still waiting does it
    await vi.waitFor(() => expect(t.room.state.phase).toBe("results"));
    save.finish(false);
    for (const got of t.inbox) await vi.waitFor(() => expect(got.shutdown).toEqual([SCREEN_GONE_MESSAGE]), { timeout: 4000 });
  });

  it.each([[true], [false]])("L4: the phones leave meanwhile: one save only (it works: %s)", async (ok) => {
    const { t, save } = await expiring();
    const id = t.room.bank!.runId;
    for (const c of t.phones) await c.leave(true);
    await vi.waitFor(() => expect(t.room.members.size).toBe(0));
    await sleep(200);
    expect(save.calls).toEqual([id]);
    save.finish(ok);
    if (ok) await vi.waitFor(async () => expect((await rowOf(id))?.status).toBe("saved"));
    else await vi.waitFor(async () => expect(await rowOf(id)).toBeNull()); // lost, never left open
    expect(save.calls).toEqual([id]);
  });

  it("L4: the same with the host's Save and quit", async () => {
    const t = await inBuild();
    const id = t.room.bank!.runId;
    const save = slowSave();
    t.phones[0]!.send(C2S.RUN_SAVE_QUIT, {});
    await save.writing();
    for (const c of t.phones) await c.leave(true);
    await vi.waitFor(() => expect(t.room.members.size).toBe(0));
    await sleep(200);
    expect(save.calls).toEqual([id]);
    save.finish(true);
    await vi.waitFor(async () => expect((await rowOf(id))?.status).toBe("saved"));
    await sleep(200);
    expect(save.calls).toEqual([id]); // a second one would wait for the first
  });
});

describe("review L2: a TV has no vote, no save and no cheat", () => {
  it("in a real vote and a real build phase, with a database and an admin's device as the TV", async () => {
    const tvToken = hex();
    const username = `tvadmin${Date.now() % 100000}`;
    const acc = await accountsRepo(database).createGuest(hashGuestToken(tvToken), "Admin");
    expect(await accountsRepo(database).setCredentials(acc.id, { username, passwordHash: "x", recoveryCodeHash: randomBytes(8).toString("hex") })).toBe("ok");
    expect(await adminsRepo(database).setAdmin(username, true)).not.toBeNull();
    const t = await inBuild(2, tvToken);
    const id = t.room.bank!.runId;
    const w = worldOf(t.room);
    const wallets = [...w.players.keys()].map((p) => w.players.get(p)!.wallet);
    t.tv.send(C2S.RUN_SAVE_QUIT, {});
    t.tv.send(C2S.ADMIN_CHEAT, { cheat: "money" });
    await sleep(400);
    expect(t.room.state.phase).toBe("build");
    expect((await rowOf(id))?.status ?? "none").not.toBe("saved");
    expect([...w.players.keys()].map((p) => w.players.get(p)!.wallet)).toEqual(wallets);
    for (const c of t.phones) {
      c.send(C2S.BUILD_SET_READY, { ready: true });
      keepSending(c);
    }
    await vi.waitFor(() => expect(w.run.phase).toBe("wave"));
    w.waves.number = 10;
    skipWave(w);
    await vi.waitFor(() => expect(t.room.state.phase).toBe("vote"));
    t.tv.send(C2S.EVAC_VOTE, { choice: "extract" });
    await sleep(300);
    expect(t.room.state.phase).toBe("vote");
    expect(["p0", "p1"].map((p) => w.players.get(p)!.vote)).toEqual([0, 0]);
    t.phones[0]!.send(C2S.EVAC_VOTE, { choice: "stay" }); // liveness: a phone's vote counts
    await vi.waitFor(() => expect(w.players.get("p0")!.vote).not.toBe(0));
  });
});
