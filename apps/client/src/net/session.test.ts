import { describe, expect, it } from "vitest";
import { C2S, NET_EVENT_KIND, S2C, type SimEventsFlushed } from "@topdown/shared";
import { EARLY_EVENT_BATCHES_MAX, NetSession, RunInbox, parsePlayerLeft } from "./session";
import { FakeRoom } from "./fakeRoom";

const joined = { playerId: "p1", slot: 1, tickRateHz: 20 };
const batch = (tick: number): SimEventsFlushed => ({ tick, events: [[NET_EVENT_KIND.WAVE_STARTED, 1, 8]] });

describe("NetSession (Story 2.4 review: events before the Game scene exists)", () => {
  it("buffers event batches until a listener attaches, then hands them over in order, then live", () => {
    const room = new FakeRoom();
    const session = new NetSession(room, joined, () => {});
    room.deliver(S2C.SIM_EVENTS_FLUSHED, batch(1));
    room.deliver(S2C.SIM_EVENTS_FLUSHED, batch(2));
    const got: number[] = [];
    session.onEvents((m) => got.push(m.tick));
    expect(got).toEqual([1, 2]);
    room.deliver(S2C.SIM_EVENTS_FLUSHED, batch(3));
    expect(got).toEqual([1, 2, 3]);
  });

  it("answers pings at once even before any listener, and keeps the RTT", () => {
    const room = new FakeRoom();
    const session = new NetSession(room, joined, () => {});
    room.deliver(S2C.NET_PINGED, { id: 3, rttMs: 140 });
    expect(room.sentOf(C2S.NET_PONG)).toEqual([{ id: 3 }]);
    expect(session.rttMs).toBe(140);
  });

  it("forgets the TV's round trip when the TV leaves, when another one comes, and with the next run (review L9 of 16.7)", () => {
    const room = new FakeRoom();
    const { inbox } = new NetSession(room, joined, () => {});
    room.deliver(S2C.NET_PINGED, { id: 1, rttMs: 40, tvRttMs: 180 });
    expect(inbox.tvRttMs).toBe(180);
    room.deliver(S2C.NET_PINGED, { id: 2, rttMs: 40 }); // no TV in the room
    expect(inbox.tvRttMs).toBe(0);
    room.deliver(S2C.NET_PINGED, { id: 3, rttMs: 40, tvRttMs: 180 });
    room.deliver(S2C.NET_PINGED, { id: 4, rttMs: 40, tvRttMs: 0 }); // a new one, not measured yet
    expect(inbox.tvRttMs).toBe(0);
    room.deliver(S2C.NET_PINGED, { id: 5, rttMs: 40, tvRttMs: 180 });
    inbox.reset();
    expect(inbox.tvRttMs).toBe(0);
  });

  it("keeps at most EARLY_EVENT_BATCHES_MAX batches, dropping the oldest", () => {
    const room = new FakeRoom();
    const session = new NetSession(room, joined, () => {});
    for (let t = 1; t <= EARLY_EVENT_BATCHES_MAX + 5; t++) room.deliver(S2C.SIM_EVENTS_FLUSHED, batch(t));
    const got: number[] = [];
    session.onEvents((m) => got.push(m.tick));
    expect(got).toHaveLength(EARLY_EVENT_BATCHES_MAX);
    expect(got[0]).toBe(6);
    expect(session.inbox.earlyDropped).toBe(5);
  });

  it("uses the inbox the lobby opened at join time, so batches from before the start are kept", () => {
    const room = new FakeRoom();
    const inbox = new RunInbox(room); // lobbyStore.attach
    room.deliver(S2C.SIM_EVENTS_FLUSHED, batch(1)); // tick 1 can beat the start patch
    room.deliver(S2C.NET_PINGED, { id: 1, rttMs: 0 });
    const session = new NetSession(room, joined, () => {}, inbox);
    const got: number[] = [];
    session.onEvents((m) => got.push(m.tick));
    expect(got).toEqual([1]);
    expect(room.sentOf(C2S.NET_PONG)).toEqual([{ id: 1 }]);
    session.leave();
    expect([...room.handlers.values()].every((l) => l.length === 0)).toBe(true);
  });

  it("leave stops listening, once", () => {
    const room = new FakeRoom();
    let leaves = 0;
    const session = new NetSession(room, joined, () => leaves++);
    session.leave();
    session.leave();
    expect(leaves).toBe(1);
    expect([...room.handlers.values()].every((l) => l.length === 0)).toBe(true);
  });
});

describe("player.left (Story 2.11)", () => {
  it("goes to the listener, well-formed only; dropped while no one listens", () => {
    const room = new FakeRoom();
    const session = new NetSession(room, joined, () => {});
    room.deliver(S2C.PLAYER_LEFT, { playerId: "p2", name: "Cy", reason: "left" }); // lobby: no toast
    const got: unknown[] = [];
    const off = session.onPlayerLeft((m) => got.push(m));
    room.deliver(S2C.PLAYER_LEFT, { playerId: "p2", name: "Cy", reason: "disconnected" });
    room.deliver(S2C.PLAYER_LEFT, { playerId: "p3", name: 7, reason: "left" });
    expect(got).toEqual([{ playerId: "p2", name: "Cy", reason: "disconnected" }]);
    off();
    room.deliver(S2C.PLAYER_LEFT, { playerId: "p0", name: "Ana", reason: "left" });
    expect(got).toHaveLength(1);
  });

  it("parsePlayerLeft checks the reason", () => {
    expect(parsePlayerLeft({ playerId: "p1", name: "Bo", reason: "left" })).toEqual({ playerId: "p1", name: "Bo", reason: "left" });
    expect(parsePlayerLeft({ playerId: "p1", name: "Bo", reason: "removed" })?.reason).toBe("removed"); // Story 8.3
    expect(parsePlayerLeft({ playerId: "p1", name: "Bo", reason: "kicked" })).toBeNull();
    expect(parsePlayerLeft(null)).toBeNull();
  });
});
