import type { ColyseusTestServer } from "@colyseus/testing";
import { BYTES, C2S, NEUTRAL_INPUT, RUN_ROOM_NAME, SCREEN_REPORT_BYTES, VIEW_TICK_SCALE, encodeScreenReport, skipWave, type RunStateView } from "@topdown/shared";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { bootTestServer } from "../test/bootTestServer";
import { joinOptions } from "../test/saveKit";
import { cut, keepSending, listenPhone, phone, reportTick, sleep, startTv, tvLobby, tvOptions, worldOf, type RunSdkRoom, type TvRoom } from "../test/screenKit";
import { sendInput } from "../test/sendInput";

/**
 * Story 17.3 (ADR-09): a TV page holds the screen's connection and one more connection per controller seat. The server
 * is unchanged: a seat's connection is a controller's, as a phone's was. These pin what the seats rely on, with the TV
 * page's worth of connections coming from one place (and what a cheating seat connection can not do).
 */
let colyseus: ColyseusTestServer;
beforeAll(async () => {
  ({ colyseus } = await bootTestServer());
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await colyseus.cleanup();
});
afterAll(async () => {
  await colyseus.shutdown();
});

const seat = (n: number) => phone(n === 4 ? "Keyboard" : `Player ${n + 1}`);
const page = (n: number): Promise<TvRoom> => tvLobby(colyseus, Array.from({ length: n }, (_, i) => seat(i)));
const refusal = (p: Promise<unknown>): Promise<string> => p.then(() => "joined", (e: { message?: string }) => String(e.message));
const walk = (c: RunSdkRoom, seq: number, moveX: number): void => sendInput(c, { ...NEUTRAL_INPUT, seq, moveX, viewTick: -1 });
async function toWave(t: TvRoom): Promise<void> {
  for (const c of t.phones) if (c.connection.isOpen) c.send(C2S.BUILD_SET_READY, { ready: true });
  await vi.waitFor(() => expect(t.room.state.phase).toBe("wave"), { timeout: 5000 });
}

describe("Story 17.3: the TV page's seat connections", () => {
  it("1 to 4 seats join beside the screen; a fifth is refused; one seat can not sit twice", async () => {
    const t = await page(4);
    expect([...t.room.members.values()].map((m) => [m.playerId, m.name])).toEqual([["p0", "Player 1"], ["p1", "Player 2"], ["p2", "Player 3"], ["p3", "Player 4"]]);
    expect(t.room.state.hostSlot).toBe(0);
    await vi.waitFor(() => expect(t.tv.state.players.size).toBe(4)); // the screen is nobody's survivor
    expect(await refusal(colyseus.sdk.joinById(t.tv.roomId, joinOptions("join", seat(4))))).toBe("run_full");
    await t.phones[3]!.leave(true);
    await vi.waitFor(() => expect(t.room.members.size).toBe(3));
    expect(await refusal(colyseus.sdk.joinById(t.tv.roomId, joinOptions("join", t.players[1]!)))).toBe("already_joined");
    const again = await colyseus.sdk.joinById<RunStateView>(t.tv.roomId, joinOptions("join", seat(4)));
    listenPhone(again);
    await vi.waitFor(() => expect(t.room.members.size).toBe(4));
    expect(t.room.state.players.get("p3")?.name).toBe("Keyboard");
  });

  it("a seat's connection can not take the screen's place, nor speak as the screen", async () => {
    const t = await page(2);
    // the screen role with a seat's own identity
    expect(await refusal(colyseus.sdk.joinById(t.tv.roomId, tvOptions("join", t.players[1]!.token)))).toBe("screen_taken");
    expect(await refusal(colyseus.sdk.joinById(t.tv.roomId, tvOptions("join", phone("x").token)))).toBe("screen_taken");
    await startTv(t);
    for (const c of t.phones) keepSending(c);
    const heard = vi.spyOn(t.room.screen!, "noteView");
    // a seat's connection reports a view tick: only the screen's connection is heard
    const b = new Uint8Array(SCREEN_REPORT_BYTES);
    encodeScreenReport(t.room.state.tick * VIEW_TICK_SCALE, -1, 0, b);
    t.phones[1]!.sendBytes(BYTES.SCREEN_REPORT, b);
    await sleep(200);
    expect(heard).not.toHaveBeenCalled();
    reportTick(t.tv, t.room.state.tick);
    await vi.waitFor(() => expect(heard).toHaveBeenCalled());
    expect(t.room.clients.length).toBe(3); // and it was not thrown out for it (a dropped message)
  });

  it("review H1 (b): a seat's input carries no view tick; the server judges its shots at the tick the SCREEN reported, whatever the seat claims", async () => {
    vi.stubEnv("DEV_NO_WAVES", "1");
    const t = await page(2);
    await startTv(t);
    const queued = vi.spyOn(t.room.controller!, "queueInput");
    const w = worldOf(t.room);
    await vi.waitFor(() => expect(w.tick).toBeGreaterThan(10));
    const seen = w.tick - 2;
    reportTick(t.tv, seen);
    await vi.waitFor(() => expect(t.room.screen!.viewAt(w.tick)).toBe(seen * VIEW_TICK_SCALE));
    sendInput(t.phones[0]!, { ...NEUTRAL_INPUT, seq: 1, fire: true, aimX: 1, viewTick: -1 }); // as the TV's seats send
    sendInput(t.phones[1]!, { ...NEUTRAL_INPUT, seq: 1, fire: true, aimX: 1, viewTick: (w.tick - 1) * VIEW_TICK_SCALE }); // a claim of its own
    await vi.waitFor(() => expect(queued.mock.results.filter((r) => r.value).length).toBe(2));
    for (const r of queued.mock.results) expect((r.value as { viewTick: number }).viewTick).toBe(seen * VIEW_TICK_SCALE);
  });

  it("one seat's connection moves its own survivor only (an input names no seat: the connection is the seat)", async () => {
    vi.stubEnv("DEV_NO_WAVES", "1");
    const t = await page(3);
    await startTv(t);
    const w = worldOf(t.room);
    const from = ["p0", "p1", "p2"].map((id) => w.players.get(id)!.x);
    for (let seq = 1; seq <= 12; seq++) {
      walk(t.phones[1]!, seq, 1);
      await sleep(50);
    }
    await vi.waitFor(() => expect(w.players.get("p1")!.x - from[1]!).toBeGreaterThan(1));
    expect(w.players.get("p0")!.x).toBe(from[0]);
    expect(w.players.get("p2")!.x).toBe(from[2]);
    // the TV got that seat's inputs back as that seat's (16.2's forwarding is still there for phones)
    expect(new Set(t.tvIn.forwarded.map((f) => f.slot))).toEqual(new Set([1]));
    // ready and the vote are per connection too: seat 2 can not ready seat 1
    t.phones[1]!.send(C2S.BUILD_SET_READY, { ready: true, playerId: "p0", slot: 0 }); // a message that names another seat is dropped whole
    await sleep(200);
    expect(["p0", "p1", "p2"].map((id) => w.players.get(id)!.buildReady)).toEqual([false, false, false]);
    t.phones[1]!.send(C2S.BUILD_SET_READY, { ready: true });
    await vi.waitFor(() => expect(w.players.get("p1")!.buildReady).toBe(true));
    expect(w.players.get("p0")!.buildReady).toBe(false);
  });

  it.each(["build", "wave", "vote"] as const)("a seat lost in the %s phase is held and comes back to the same survivor with the same token", async (phase) => {
    const t = await page(2);
    await startTv(t);
    const w = worldOf(t.room);
    w.debug.bossWaves = [];
    w.debug.godMode = true;
    for (const c of t.phones) keepSending(c);
    if (phase !== "build") await toWave(t);
    if (phase === "vote") {
      skipWave(w);
      await vi.waitFor(() => expect(t.room.state.phase).toBe("build"));
      w.waves.number = 9;
      await toWave(t);
      skipWave(w);
      await vi.waitFor(() => expect(t.room.state.phase).toBe("vote"));
    } else if (phase === "wave") w.waves.paused = true;
    const wallet = (w.players.get("p1")!.wallet = 777);
    t.phones[1]!.reconnection.enabled = false;
    cut(t.room, t.phones[1]!);
    await vi.waitFor(() => expect(t.room.state.players.get("p1")!.heldUntilTick).toBeGreaterThan(0), { timeout: 8000 });
    expect(t.room.state.phase).toBe(phase);
    expect(w.players.has("p1")).toBe(false); // out of the world, safe (8.1)
    // the TV page opens that seat's connection again (same guest token)
    const back = await colyseus.sdk.joinById<RunStateView>(t.tv.roomId, joinOptions("join", t.players[1]!));
    const got = listenPhone(back);
    await vi.waitFor(() => expect(got.joined.at(-1)).toMatchObject({ playerId: "p1", slot: 1, controller: true }));
    await vi.waitFor(() => expect(t.room.state.players.get("p1")!.heldUntilTick).toBe(0));
    await vi.waitFor(() => expect(w.players.get("p1")?.wallet).toBeGreaterThanOrEqual(wallet));
    expect(t.room.members.size).toBe(2);
    if (phase === "vote") {
      // and the run can be finished: both vote
      back.send(C2S.EVAC_VOTE, { choice: "extract" });
      t.phones[0]!.send(C2S.EVAC_VOTE, { choice: "extract" });
      await vi.waitFor(() => expect(t.room.state.phase).toBe("extract"), { timeout: 5000 });
    } else {
      const x = w.players.get("p1")!.x;
      for (let seq = 1; seq <= 10; seq++) {
        walk(back, seq, 1); // a new connection starts its inputs from 1 again
        await sleep(50);
      }
      await vi.waitFor(() => expect(w.players.get("p1")!.x - x).toBeGreaterThan(1));
    }
  });

  it("every connection of the page dropped at once in a wave (a reload): the screen and all seats come back to the same run", async () => {
    const t = await page(3);
    await startTv(t);
    const w = worldOf(t.room);
    w.debug.godMode = true;
    for (const c of t.phones) keepSending(c);
    await toWave(t);
    w.waves.paused = true;
    for (const c of [t.tv, ...t.phones]) {
      c.reconnection.enabled = false;
      cut(t.room, c);
    }
    await vi.waitFor(() => expect(t.room.clients.length).toBe(0));
    const tv = await colyseus.sdk.joinById<RunStateView>(t.tv.roomId, tvOptions("join", t.tvToken));
    await tv.waitForInitialState();
    expect(tv.state.phase).toBe("wave");
    for (const [i, p] of t.players.entries()) {
      const c = await colyseus.sdk.joinById<RunStateView>(t.tv.roomId, joinOptions("join", p));
      const got = listenPhone(c);
      await vi.waitFor(() => expect(got.joined.at(-1)).toMatchObject({ playerId: `p${i}`, slot: i }));
    }
    await vi.waitFor(() => expect([0, 1, 2].map((s) => t.room.state.players.get(`p${s}`)!.heldUntilTick)).toEqual([0, 0, 0]));
    expect(worldOf(t.room)).toBe(w);
    expect(t.room.members.size).toBe(3);
    expect(t.room.state.hostSlot).toBe(0);
  });

  it("a room without a TV is as before: a plain game's inputs are not forwarded and nobody is a controller", async () => {
    vi.stubEnv("DEV_NO_WAVES", "1");
    const a = await colyseus.sdk.create<RunStateView>(RUN_ROOM_NAME, joinOptions("create", phone("Ana")));
    const got = listenPhone(a);
    let forwarded = 0;
    a.onMessage(BYTES.INPUT_FORWARDED, () => forwarded++);
    await vi.waitFor(() => expect(got.joined).toHaveLength(1));
    expect(got.joined[0]).toEqual({ playerId: "p0", slot: 0, tickRateHz: 20 });
    a.send(C2S.LOBBY_SET_READY, { ready: true });
    await vi.waitFor(() => expect(a.state.players.get("p0")?.ready).toBe(true));
    a.send(C2S.RUN_START, {});
    await vi.waitFor(() => expect(a.state.phase).toBe("build"), { timeout: 15_000 });
    for (let seq = 1; seq <= 6; seq++) {
      walk(a, seq, 1);
      await sleep(50);
    }
    await vi.waitFor(() => expect(a.state.players.get("p0")!.ackSeq).toBeGreaterThan(3));
    expect(forwarded).toBe(0);
  });
});
