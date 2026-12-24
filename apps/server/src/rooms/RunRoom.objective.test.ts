import { afterAll, afterEach, beforeAll, describe, expect, it, onTestFinished, vi } from "vitest";
import type { ColyseusTestServer } from "@colyseus/testing";
import type { Room as SdkRoom } from "@colyseus/sdk";
import { randomBytes } from "node:crypto";
import { BYTES, C2S, INPUT_BYTES, NEUTRAL_INPUT, encodeInput, DOWNTOWN_MAP, NET_EVENT_KIND, NET_PROTOCOL_VERSION, OBJECTIVE_KINDS, OBJECTIVE_STATE, RUN_ROOM_NAME, S2C, objectiveHoldTicks, startWave, ticksFor, type NetEvent, type RunStateView, type SimEventsFlushed } from "@topdown/shared";
import { bootTestServer } from "../test/bootTestServer";
import { RunRoom, serverBalance } from "./RunRoom";

/** Story 14.5 through a real room with two clients: what they see of the Ammo truck, together, late and coming back. */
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

type RunSdkRoom = SdkRoom<unknown, RunStateView>;
const token = () => randomBytes(16).toString("hex");
const options = (intent: "create" | "join", name: string, guestToken: string) => ({ intent, name, balanceVersion: serverBalance.version, mapVersion: DOWNTOWN_MAP.version, netProtocolVersion: NET_PROTOCOL_VERSION, guestToken });
function eventsOf(client: RunSdkRoom): NetEvent[] {
  const got: NetEvent[] = [];
  for (const type of [S2C.RUN_JOINED, S2C.NET_PINGED, S2C.PLAYER_LEFT, S2C.SHOP_OFFERED, S2C.RUN_STARTED, S2C.PLAYER_REMOVED]) client.onMessage(type, () => {});
  client.onMessage(S2C.SIM_EVENTS_FLUSHED, (m: SimEventsFlushed) => got.push(...m.events));
  client.onMessage(BYTES.HORDE_FRAME, () => {});
  return got;
}
const view = (c: RunSdkRoom) => {
  const o = c.state.objective!;
  return { kind: o.kind, look: o.look, state: o.state, stateTick: o.stateTick, x: o.x, y: o.y, solid: o.solid };
};

describe("Story 14.5 online", () => {
  it("the draw stays secret; both clients see the truck, its progress and the reward; one who joins and one who comes back in the middle see the same", async () => {
    vi.stubEnv("DEV_NO_WAVES", "1");
    vi.stubEnv("DEV_OBJECTIVE", "truck:1@4");
    const tokens = [token(), token()] as const;
    const host = await colyseus.sdk.create<RunStateView>(RUN_ROOM_NAME, options("create", "Ana", tokens[0]));
    const hostGot = eventsOf(host);
    await host.waitForInitialState();
    const room = colyseus.getRoomById<RunRoom>(host.roomId) as unknown as RunRoom;
    const guest = await colyseus.sdk.joinById<RunStateView>(host.roomId, options("join", "Bo", tokens[1]));
    const guestGot = eventsOf(guest);
    await guest.waitForInitialState();
    for (const c of [host, guest]) c.send(C2S.LOBBY_SET_READY, { ready: true });
    await vi.waitFor(() => expect([...room.members.values()].every((m) => room.state.players.get(m.playerId)?.ready)).toBe(true));
    host.send(C2S.RUN_START, {});
    for (const c of [host, guest]) await vi.waitFor(() => expect(c.state.phase).toBe("build"));
    const w = room.controller!.world;
    w.debug.godMode = true;
    await vi.waitFor(() => expect(w.objective.wave).toBe(4)); // drawn on the server…
    expect(room.state.objective.kind).toBe(255); // …and not on the wire
    w.special.count = 0;
    w.waves.number = 3;
    w.waves.paused = true;
    startWave(w);
    const o = w.objective;
    for (const c of [host, guest]) await vi.waitFor(() => expect(c.state.objective?.state).toBe(OBJECTIVE_STATE.WAITING));
    expect(view(guest)).toEqual(view(host));
    expect(view(host)).toMatchObject({ kind: OBJECTIVE_KINDS.indexOf("truck"), look: 1, x: Math.round(o.x * 100), y: Math.round(o.y * 100), stateTick: o.stateTick });

    const p = w.players.get("p0")!;
    for (const q of w.players.values()) Object.assign(q, { x: 44, y: 10 });
    // a phone's inputs (standing still): a client that sends none is held after 3 s in a wave (Story 8.1), and the run freezes
    let seq = 0;
    const inputs = setInterval(() => {
      const bytes = new Uint8Array(INPUT_BYTES);
      encodeInput({ ...NEUTRAL_INPUT, seq: ++seq }, bytes);
      host.sendBytes(BYTES.INPUT, bytes);
    }, 50);
    onTestFinished(() => clearInterval(inputs));
    p.x = o.x;
    p.y = o.y + 3;
    for (const c of [host, guest]) await vi.waitFor(() => expect(c.state.objective?.progress).toBeGreaterThan(5), { timeout: 4000 });
    // Bo's phone takes the seat again and a third player joins, in the middle of the hold
    const back = await colyseus.sdk.joinById<RunStateView>(host.roomId, options("join", "Bo", tokens[1]));
    const backGot = eventsOf(back);
    const third = await colyseus.sdk.joinById<RunStateView>(host.roomId, options("join", "Cy", token()));
    eventsOf(third);
    for (const c of [back, third]) {
      await c.waitForInitialState();
      await vi.waitFor(() => expect(c.state.objective?.solid).toBe(3)); // the police truck's crates are out
      await vi.waitFor(() => expect(view(c)).toEqual(view(host)));
      expect(c.state.objective?.openTick).toBe(o.openTick);
    }
    expect(backGot.filter((e) => e[0] === NET_EVENT_KIND.OBJECTIVE_CHANGED)).toHaveLength(0); // from the state alone
    for (const q of w.players.values()) Object.assign(q, { x: 44, y: 10 }); // everyone out of the ring (the run's seed is random: the prop may stand by the spawn)
    for (const c of [host, back, third]) await vi.waitFor(() => expect(c.state.objective?.state).toBe(OBJECTIVE_STATE.PAUSED));
    // Bo leaves for good: only the room remembers the seat now
    await back.leave(true);
    await vi.waitFor(() => expect(room.rememberedSeats.size).toBe(1));
    const bo = [...room.rememberedSeats.values()][0]!.player;
    expect(w.players.has(bo.id) || w.heldPlayers.has(bo.id)).toBe(false);
    const boLevel = bo.loadout.slots[bo.loadout.active]!.level;
    const at = o.progress;
    o.progress = objectiveHoldTicks(w) - 3;
    expect(at).toBeGreaterThan(5);
    const levels = [...w.players.values()].map((q) => q.loadout.slots[q.loadout.active]?.level ?? 0);
    p.x = o.x;
    p.y = o.y + 3;
    for (const c of [host, third]) await vi.waitFor(() => expect(c.state.objective?.state).toBeGreaterThanOrEqual(OBJECTIVE_STATE.FINISHING));
    expect([...w.players.values()].map((q) => q.loadout.slots[q.loadout.active]?.level ?? 0)).toEqual(levels.map((l) => l + 1));
    expect(bo.loadout.slots[bo.loadout.active]!.level).toBe(boLevel + 1); // T1: everyone, a seat only the room remembers too
    expect(hostGot.filter((e) => e[0] === NET_EVENT_KIND.WEAPON_UPGRADED)).toHaveLength(levels.length); // and no event names it
    for (const c of [host, third]) await vi.waitFor(() => expect(c.state.objective?.state).toBe(OBJECTIVE_STATE.DONE), { timeout: ticksFor(serverBalance.objectives.finishS) * 50 + 1500 });
    const states = hostGot.filter((e) => e[0] === NET_EVENT_KIND.OBJECTIVE_CHANGED).map((e) => e[3]);
    expect(states).toEqual([1, 2, 3, 2, 4, 5]);
    expect(guestGot.some((e) => e[0] === NET_EVENT_KIND.OBJECTIVE_CHANGED)).toBe(true);
  });

  it("only the coming prop's kind and look are sent, from the build phase before its wave: also to one who joins then, also when it moves to a later wave; none once it has gone", async () => {
    vi.stubEnv("DEV_NO_WAVES", "1");
    vi.stubEnv("DEV_OBJECTIVE", "radio:1@4");
    const host = await colyseus.sdk.create<RunStateView>(RUN_ROOM_NAME, options("create", "Ana", token()));
    const got = eventsOf(host);
    await host.waitForInitialState();
    const room = colyseus.getRoomById<RunRoom>(host.roomId) as unknown as RunRoom;
    host.send(C2S.LOBBY_SET_READY, { ready: true });
    await vi.waitFor(() => expect([...room.members.values()].every((m) => room.state.players.get(m.playerId)?.ready)).toBe(true));
    host.send(C2S.RUN_START, {});
    await vi.waitFor(() => expect(host.state.phase).toBe("build"));
    const w = room.controller!.world;
    w.debug.godMode = true;
    await vi.waitFor(() => expect(w.objective.wave).toBe(4));
    const settle = async (): Promise<void> => {
      const t = w.tick;
      await vi.waitFor(() => expect(w.tick).toBeGreaterThan(t + 2));
    };
    const coming = { kind: OBJECTIVE_KINDS.indexOf("radio"), look: 1, state: OBJECTIVE_STATE.NONE, x: 0, y: 0, solid: 0 };
    w.waves.number = 2; // the build phase before wave 3: not yet
    await settle();
    expect(room.state.objective.kind).toBe(255);
    w.waves.number = 3;
    await vi.waitFor(() => expect(host.state.objective).toMatchObject(coming));
    const late = await colyseus.sdk.joinById<RunStateView>(host.roomId, options("join", "Bo", token()));
    eventsOf(late);
    await late.waitForInitialState();
    await vi.waitFor(() => expect(late.state.objective).toMatchObject(coming));
    // wave 4 can't have it after all (an event came into it): it moves on, and stays named
    w.debug.objective = null;
    w.special.schedule.length = 0;
    w.special.schedule.push({ kind: 0, wave: 4, startFraction: 1 } as (typeof w.special.schedule)[number]);
    w.special.count = 1;
    w.waves.paused = true;
    startWave(w);
    await vi.waitFor(() => expect(w.objective.wave).toBeGreaterThan(4));
    await settle();
    expect(host.state.objective).toMatchObject(coming);
    expect(got.some((e) => e[0] === NET_EVENT_KIND.OBJECTIVE_CHANGED)).toBe(false);
    w.objective.wave = 0; // gone
    for (const c of [host, late]) await vi.waitFor(() => expect(c.state.objective?.kind).toBe(255));
  });
});
