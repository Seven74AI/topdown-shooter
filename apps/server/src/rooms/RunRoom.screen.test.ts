import type { ColyseusTestServer } from "@colyseus/testing";
import {
  BYTES,
  C2S,
  MAX_PLAYERS,
  NET_PROTOCOL_VERSION,
  NEUTRAL_INPUT,
  RUN_ROOM_NAME,
  S2C,
  VIEW_TICK_SCALE,
  HordeStreamDecoder,
  castVote,
  skipWave,
  spawnZombie,
  startWave,
  type RunStateView,
  endRun as endWorldRun,
} from "@topdown/shared";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_INPUTS_PER_S, STALE_INPUT_TICKS } from "../net/limits";
import { deviceInRoom } from "../auth/devicesInRooms";
import { hashGuestToken } from "../run/lobby";
import { bootTestServer } from "../test/bootTestServer";
import { hex, joinOptions, listen } from "../test/saveKit";
import { keepSending, listenPhone, listenTv, phone, reportTick, sleep, startTv, tvLobby, tvOptions, worldOf, type RunSdkRoom } from "../test/screenKit";
import { sendInput } from "../test/sendInput";
import type { RunRoom } from "./RunRoom";

/** Story 16.2 in a real room: who gets the seat, what the TV and its phones get, and the shot's picture. */
let colyseus: ColyseusTestServer;
beforeAll(async () => {
  ({ colyseus } = await bootTestServer());
});
beforeEach(() => vi.stubEnv("DEV_NO_WAVES", "1"));
afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  await colyseus.cleanup();
});
afterAll(async () => {
  await colyseus.shutdown();
});

const four = () => ["Ana", "Bo", "Cy", "Di"].map(phone);
const join = (roomId: string, options: Record<string, unknown>) => colyseus.sdk.joinById<RunStateView>(roomId, options);

describe("AC 2: the TV is no player", () => {
  it("no slot, no name, no place; the first phone is host; four phones still join and a fifth is told the game is full", async () => {
    const t = await tvLobby(colyseus, []);
    await vi.waitFor(() => expect(t.tvIn.screens).toBe(1));
    expect(t.room.members.size).toBe(0);
    expect(t.room.state.players.size).toBe(0);
    for (const p of four()) {
      const c = await join(t.tv.roomId, joinOptions("join", p));
      t.inbox.push(listenPhone(c));
      t.phones.push(c);
    }
    expect([...t.room.members.values()].map((m) => m.slot)).toEqual([0, 1, 2, 3]);
    expect(t.room.state.hostSlot).toBe(0);
    await vi.waitFor(() => expect(t.tv.state.players.size).toBe(MAX_PLAYERS));
    expect(["p0", "p1", "p2", "p3"].map((id) => t.tv.state.players.get(id)?.name)).toEqual(["Ana", "Bo", "Cy", "Di"]);
    expect(t.tvIn.joined).toBe(0);
    await expect(join(t.tv.roomId, joinOptions("join", phone("Eve")))).rejects.toThrow("run_full");
    expect(t.room.members.size).toBe(MAX_PLAYERS);
  });

  it("Start waits for the phones only, waves count the phones only, and the vote closes on their votes", async () => {
    const t = await tvLobby(colyseus, four().slice(0, 2));
    await startTv(t);
    const w = worldOf(t.room);
    expect(w.players.size).toBe(2);
    w.debug.bossWaves = [];
    w.waves.number = 9;
    startWave(w);
    skipWave(w);
    expect(w.run.phase).toBe("vote");
    castVote(w, "p0", "stay");
    await sleep(150);
    expect(w.run.phase).toBe("vote"); // one of the two phones is still to vote
    castVote(w, "p1", "stay");
    await vi.waitFor(() => expect(w.run.phase).toBe("build"), { timeout: 3000 });
  });

  it("a TV's Ready, Start, city, Remove, input and build Ready do nothing (its vote, save and cheat: RunRoom.screenAway.test.ts)", async () => {
    const t = await tvLobby(colyseus, four().slice(0, 2));
    for (const c of t.phones) c.send(C2S.LOBBY_SET_READY, { ready: true });
    await vi.waitFor(() => expect([...t.room.state.players.values()].every((p) => p.ready)).toBe(true));
    const players = JSON.stringify(t.room.state.players);
    t.tv.send(C2S.LOBBY_SET_READY, { ready: true });
    t.tv.send(C2S.RUN_START, {});
    t.tv.send(C2S.LOBBY_CITY, { code: "" });
    t.tv.send(C2S.HOST_REMOVE, { playerId: "p1" });
    await sleep(200);
    expect(t.room.state.phase).toBe("lobby");
    expect(JSON.stringify(t.room.state.players)).toBe(players);
    await startTv(t);
    const w = worldOf(t.room);
    const queue = vi.spyOn(t.room.controller!, "queueInput");
    const money = w.players.get("p0")!.wallet;
    sendInput(t.tv, { ...NEUTRAL_INPUT, seq: 1, moveX: 1 });
    t.tv.send(C2S.BUILD_SET_READY, { ready: true });
    await sleep(300);
    expect(queue).not.toHaveBeenCalled();
    expect(w.run.phase).toBe("build");
    expect(w.players.get("p0")!.wallet).toBe(money);
    expect(t.room.members.size).toBe(2);
  });
});

describe("review M5, L7: the TV's line and device", () => {
  it("the TV is pinged in the lobby, before a run and after one", async () => {
    const t = await tvLobby(colyseus, four().slice(0, 1));
    await vi.waitFor(() => expect(t.tvIn.pings).toBeGreaterThanOrEqual(2), { timeout: 4000 });
    await startTv(t);
    endWorldRun(worldOf(t.room));
    await vi.waitFor(() => expect(t.room.state.phase).toBe("results"));
    const onResults = t.tvIn.pings;
    await vi.waitFor(() => expect(t.tvIn.pings).toBeGreaterThan(onResults), { timeout: 3000 });
    t.phones[0]!.send(C2S.LOBBY_RETURN, {});
    await vi.waitFor(() => expect(t.room.state.phase).toBe("lobby"));
    const inLobby = t.tvIn.pings;
    await vi.waitFor(() => expect(t.tvIn.pings).toBeGreaterThanOrEqual(inLobby + 2), { timeout: 4000 });
  });

  it("the TV's device counts as in the room, while it is away too; not once the room is gone", async () => {
    const t = await tvLobby(colyseus, four().slice(0, 1));
    const device = hashGuestToken(t.tvToken);
    expect(deviceInRoom(device)).toBe(true);
    await t.tv.leave(true);
    await vi.waitFor(() => expect(t.room.screen?.away).toBe(true));
    expect(deviceInRoom(device)).toBe(true);
    await t.phones[0]!.leave(true);
    await vi.waitFor(() => expect(deviceInRoom(device)).toBe(false), { timeout: 4000 });
  });
});

describe("AC 3: one TV per room, set when it is made", () => {
  it("a normal room refuses a TV; a TV room refuses a second one; a resume as a TV and an old client are refused", async () => {
    const ana = phone("Ana");
    const normal = await colyseus.sdk.create<RunStateView>(RUN_ROOM_NAME, joinOptions("create", ana));
    listen(normal);
    await expect(join(normal.roomId, tvOptions("join", hex()))).rejects.toThrow("invalid_options");
    await expect(join(normal.roomId, tvOptions("join", ana.token))).rejects.toThrow("invalid_options"); // the host's own device neither
    const t = await tvLobby(colyseus, [phone("Bo")]);
    await expect(join(t.tv.roomId, tvOptions("join", hex()))).rejects.toThrow("screen_taken");
    await expect(join(t.tv.roomId, tvOptions("join", t.players[0]!.token))).rejects.toThrow("screen_taken"); // a phone claiming to be the TV
    await expect(join(t.tv.roomId, joinOptions("join", phone("Old"), { netProtocolVersion: NET_PROTOCOL_VERSION - 1 }))).rejects.toThrow("update_required");
    await expect(colyseus.sdk.create(RUN_ROOM_NAME, tvOptions("resume", hex(), { savedRunId: "00000000-0000-4000-8000-000000000000" }))).rejects.toThrow("invalid_options");
    expect(t.tvIn.closes).toEqual([]);
  });

  it("the same device takes the seat over, in a full lobby and in a run; the old page is closed with 4021", async () => {
    const t = await tvLobby(colyseus, four());
    const again = await join(t.tv.roomId, tvOptions("join", t.tvToken));
    const got = listenTv(again);
    await vi.waitFor(() => expect(t.tvIn.closes).toEqual([4021]));
    await vi.waitFor(() => expect(got.screens).toBe(1));
    await startTv(t);
    const third = await join(t.tv.roomId, tvOptions("join", t.tvToken));
    const got3 = listenTv(third);
    await vi.waitFor(() => expect(got.closes).toEqual([4021]));
    await vi.waitFor(() => expect(got3.horde.length).toBeGreaterThan(2));
    expect(t.room.state.frozen).toBe(false);
    expect(t.room.members.size).toBe(4);
  });

  it("the TV's own browser can also join as a player (two tabs, one device): the TV seat stays", async () => {
    const t = await tvLobby(colyseus, []);
    const same = await join(t.tv.roomId, joinOptions("join", { name: "Me", accountId: null, token: t.tvToken }));
    listenPhone(same);
    expect(t.room.members.size).toBe(1);
    expect(t.room.screen?.away).toBe(false);
  });
});

describe("AC 4, 5: what the TV and its phones get", () => {
  it("the TV gets every zombie and every event wherever they are; the phones are told they are controllers and get no horde frame", async () => {
    const t = await tvLobby(colyseus, four().slice(0, 2));
    await startTv(t);
    for (const got of t.inbox) expect(got.joined[0]?.controller).toBe(true);
    const w = worldOf(t.room);
    startWave(w);
    for (const c of t.phones) keepSending(c);
    const { widthM, heightM } = w.map;
    const spots = [[2, 2], [widthM - 2, 2], [2, heightM - 2], [widthM - 2, heightM - 2]] as const; // no view of one player reaches them all
    const ids = spots.map(([x, y]) => spawnZombie(w, "walker", x, y));
    // a local event at each corner too (a player's phone gets only those in its own view)
    ids.forEach((id, i) => w.events.emit({ type: "zombie.shot_blocked", zombieId: id, x: spots[i]![0], y: spots[i]![1], dirX: 1, dirY: 0, weapon: "pistol", sourceId: null }));
    const decoder = new HordeStreamDecoder();
    const seen = new Set<number>();
    let read = 0;
    const sink = { begin: () => {}, record: (_i: number, netId: number) => void seen.add(netId & 0xff), end: () => {} };
    await vi.waitFor(() => {
      for (; read < t.tvIn.horde.length; read++) expect(decoder.decode(t.tvIn.horde[read]!, sink)).toBe(true);
      for (const id of ids) expect(seen.has(id)).toBe(true);
    });
    await vi.waitFor(() => expect(t.tvIn.events.filter((e) => e[0] === 142)).toHaveLength(4));
    for (const got of t.inbox) expect(got.events.filter((e) => e[0] === 142).length).toBeLessThan(4);
    await vi.waitFor(() => expect(t.room.hordeStats.get("tv")?.framesSent).toBeGreaterThan(0));
    expect(t.inbox.map((g) => g.horde)).toEqual([0, 0]);
  });
});

describe("AC 6: input forwarding", () => {
  it("each accepted input reaches the TV before the next tick, with the slot and the input as queued, in order", async () => {
    const t = await tvLobby(colyseus, four().slice(0, 2));
    await startTv(t);
    const bo = t.phones[1]!;
    const tickAt: number[] = [];
    const controller = t.room.controller!;
    const server = t.room.screen!.client!;
    const send = vi.spyOn(server, "sendBytes");
    const queue = controller.queueInput.bind(controller);
    vi.spyOn(controller, "queueInput").mockImplementation((id, input, view) => {
      const before = send.mock.calls.length;
      const q = queue(id, input, view);
      queueMicrotask(() => {
        // the same turn of the event loop: no tick can come in between
        if (send.mock.calls.slice(before).some((c) => c[0] === BYTES.INPUT_FORWARDED)) tickAt.push(controller.world.tick);
      });
      return q;
    });
    for (let seq = 1; seq <= 10; seq++) sendInput(bo, { ...NEUTRAL_INPUT, seq, moveX: 1, fire: seq % 2 === 0, swap: seq === 4 });
    await vi.waitFor(() => expect(t.tvIn.forwarded).toHaveLength(10));
    expect(tickAt).toHaveLength(10);
    expect(t.tvIn.forwarded.map((f) => f.input.seq)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(t.tvIn.forwarded.every((f) => f.slot === 1 && f.input.moveX === 1)).toBe(true);
    expect(t.tvIn.forwarded.map((f) => f.input.swap)).toEqual([false, false, false, true, false, false, false, false, false, false]);
    sendInput(bo, { ...NEUTRAL_INPUT, seq: 10 }); // a repeat
    sendInput(bo, { ...NEUTRAL_INPUT, seq: 3 }); // an old one
    bo.sendBytes(BYTES.INPUT, new Uint8Array([1, 2, 3])); // malformed
    await sleep(150);
    expect(t.tvIn.forwarded).toHaveLength(10);
  });

  it("a flooding phone's dropped inputs never reach the TV, and the other phone's still do", async () => {
    const t = await tvLobby(colyseus, four().slice(0, 2));
    await startTv(t);
    await sleep(1100); // full buckets
    for (let seq = 1; seq <= 300; seq++) sendInput(t.phones[1]!, { ...NEUTRAL_INPUT, seq });
    sendInput(t.phones[0]!, { ...NEUTRAL_INPUT, seq: 1 });
    await vi.waitFor(() => expect(t.tvIn.forwarded.some((f) => f.slot === 0)).toBe(true));
    await sleep(100);
    const flood = t.tvIn.forwarded.filter((f) => f.slot === 1).length;
    expect(flood).toBeGreaterThan(0);
    expect(flood).toBeLessThanOrEqual(MAX_INPUTS_PER_S * 2);
    expect(t.tvIn.closes).toEqual([]);
  });
});

describe("AC 7: shots use the TV's picture", () => {
  it("the TV's newest drawn tick replaces the phone's own; none reported: an input without a view tick", async () => {
    const t = await tvLobby(colyseus, four().slice(0, 1));
    await startTv(t);
    const w = worldOf(t.room);
    const queue = vi.spyOn(t.room.controller!, "queueInput");
    const seen = () => t.tvIn.forwarded.map((f) => f.input.viewTick);
    let seq = 0;
    const shoot = async (own: number) => {
      sendInput(t.phones[0]!, { ...NEUTRAL_INPUT, seq: ++seq, fire: true, viewTick: own });
      await vi.waitFor(() => expect(seen()).toHaveLength(seq));
      return seen()[seq - 1];
    };
    expect(await shoot((w.tick - 1) * VIEW_TICK_SCALE)).toBe(-1);
    await vi.waitFor(() => expect(w.tick).toBeGreaterThan(60), { timeout: 6000 });
    const drawn = w.tick - 5;
    const noted = vi.spyOn(t.room, "onScreenReport");
    const report = async (tick: number) => {
      const n = noted.mock.calls.length;
      reportTick(t.tv, tick);
      await vi.waitFor(() => expect(noted.mock.calls.length).toBeGreaterThan(n));
    };
    await report(drawn);
    expect(await shoot(-1)).toBe(drawn * VIEW_TICK_SCALE);
    await report(drawn - 3); // going back
    await report(w.tick + 1000); // from the future
    expect(await shoot((w.tick - 1) * VIEW_TICK_SCALE)).toBe(drawn * VIEW_TICK_SCALE);
    expect(queue.mock.calls.length).toBe(3);
  });

  it("a TV that stopped reporting never makes a phone's input stale", async () => {
    const t = await tvLobby(colyseus, four().slice(0, 1));
    await startTv(t);
    const w = worldOf(t.room);
    const noted = vi.spyOn(t.room, "onScreenReport");
    await vi.waitFor(() => expect(w.tick).toBeGreaterThan(5));
    reportTick(t.tv, 1);
    await vi.waitFor(() => expect(noted).toHaveBeenCalled());
    await vi.waitFor(() => expect(w.tick).toBeGreaterThan(STALE_INPUT_TICKS + 20), { timeout: 5000 });
    sendInput(t.phones[0]!, { ...NEUTRAL_INPUT, seq: 1, moveX: 1 });
    await vi.waitFor(() => expect(t.tvIn.forwarded).toHaveLength(1));
    const view = t.tvIn.forwarded[0]!.input.viewTick / VIEW_TICK_SCALE;
    expect(view).toBeGreaterThan(1);
    expect(w.tick - view).toBeGreaterThanOrEqual(STALE_INPUT_TICKS);
  });

  it("Story 16.3 (review L7): a controller's input made more than 2 s ago (by its ack) swaps nothing late; a fresh one does", async () => {
    const t = await tvLobby(colyseus, four().slice(0, 1));
    await startTv(t);
    const w = worldOf(t.room);
    await vi.waitFor(() => expect(w.tick).toBeGreaterThan(STALE_INPUT_TICKS + 20), { timeout: 5000 });
    const queue = vi.spyOn(t.room.controller!, "queueInput");
    sendInput(t.phones[0]!, { ...NEUTRAL_INPUT, seq: 1, swap: true }, w.tick - STALE_INPUT_TICKS - 5);
    sendInput(t.phones[0]!, { ...NEUTRAL_INPUT, seq: 2, swap: true }, w.tick - 5);
    await vi.waitFor(() => expect(queue).toHaveBeenCalledTimes(2));
    expect(queue.mock.results.map((r) => r.value !== null)).toEqual([false, true]);
    await vi.waitFor(() => expect(t.tvIn.forwarded).toHaveLength(1));
    expect(t.tvIn.forwarded[0]!.input.seq).toBe(2);
  });

  it("a phone's report counts for nothing, and a TV that floods reports is rate limited, not disconnected", async () => {
    const t = await tvLobby(colyseus, four().slice(0, 1));
    await startTv(t);
    const w = worldOf(t.room);
    await vi.waitFor(() => expect(w.tick).toBeGreaterThan(10));
    reportTick(t.phones[0]! as RunSdkRoom, 5);
    await sleep(100);
    sendInput(t.phones[0]!, { ...NEUTRAL_INPUT, seq: 1 });
    await vi.waitFor(() => expect(t.tvIn.forwarded).toHaveLength(1));
    expect(t.tvIn.forwarded[0]!.input.viewTick).toBe(-1);
    const noted = vi.spyOn(t.room, "onScreenReport");
    for (let i = 0; i < 300; i++) reportTick(t.tv, 5);
    await sleep(200);
    expect(noted.mock.calls.length).toBeGreaterThan(0);
    expect(noted.mock.calls.length).toBeLessThanOrEqual(MAX_INPUTS_PER_S * 2);
    expect(t.tvIn.closes).toEqual([]);
  });
});

describe("AC 10: a normal room is as before", () => {
  it("run.joined has the same fields, the places are 4 then 8, a full lobby is locked, nothing TV-only is sent", async () => {
    const [ana, bo] = [phone("Ana"), phone("Bo")];
    const a = await colyseus.sdk.create<RunStateView>(RUN_ROOM_NAME, joinOptions("create", ana));
    const got = listenPhone(a);
    let tvOnly = 0;
    a.onMessage(S2C.SCREEN_JOINED, () => tvOnly++);
    a.onMessage(BYTES.INPUT_FORWARDED, () => tvOnly++);
    const b = await join(a.roomId, joinOptions("join", bo));
    listenPhone(b);
    const room = colyseus.getRoomById<RunRoom>(a.roomId) as unknown as RunRoom;
    expect(Object.keys(got.joined[0]!).sort()).toEqual(["playerId", "slot", "tickRateHz"]);
    expect(room.maxClients).toBe(MAX_PLAYERS);
    for (const c of [a, b]) c.send(C2S.LOBBY_SET_READY, { ready: true });
    await vi.waitFor(() => expect([...room.state.players.values()].every((p) => p.ready)).toBe(true));
    a.send(C2S.RUN_START, {});
    await vi.waitFor(() => expect(room.state.phase).toBe("build"));
    expect(room.maxClients).toBe(MAX_PLAYERS * 2);
    const world = worldOf(room);
    await vi.waitFor(() => expect(world.tick).toBeGreaterThan(5));
    reportTick(a, 3); // a stray TV report in a normal room
    const queued = vi.spyOn(room.controller!, "queueInput");
    sendInput(a, { ...NEUTRAL_INPUT, seq: 1, viewTick: 400 });
    await vi.waitFor(() => expect(queued).toHaveBeenCalled());
    expect(queued.mock.calls[0]).toHaveLength(2); // the phone's own view tick stands
    await vi.waitFor(() => expect(got.horde).toBeGreaterThan(2));
    expect(tvOnly).toBe(0);
  });
});
