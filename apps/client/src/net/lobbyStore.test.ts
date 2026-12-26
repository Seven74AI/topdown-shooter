import { createCanvas } from "@napi-rs/canvas";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { C2S, S2C, type PlayerStateView, type RunPhase, type RunStateView } from "@topdown/shared";
import { START_HINT, START_HINT_SHORT, lobbyStore, lobbyView, resumeRefusedText, parseLeftSeats, snapshotLobby, type LobbySnapshot } from "./lobbyStore";
import type { RunConnection } from "./connection";
import { FakeRoom, fakePlayer } from "./fakeRoom";
import { runContext } from "../debug/clientLog";

const player = (slot: number, name: string, ready = false): PlayerStateView => fakePlayer(slot, { name, ready });

function snap(over: Partial<LobbySnapshot> = {}): LobbySnapshot {
  return {
    code: "ABCD",
    phase: "lobby",
    hostSlot: 0,
    localPlayerId: "p0",
    district: "downtown", // Story 7.7
    districtsOpen: 1,
    difficulty: 0, // Story 14.2
    difficultyOpen: 1,
    cityCode: "",
    cityError: "",
    cityErrorSeq: 0,
    resumeRefused: "", // Story 16.8
    resumeRefusedSeq: 0,
    districtReset: "",
    districtResetSeq: 0,
    left: [], // Story 8.3
    resumeWave: 0, // Story 8.6
    players: [
      { playerId: "p0", slot: 0, name: "Ana", ready: true, look: "" },
      { playerId: "p2", slot: 2, name: "Cid", ready: true, look: "" },
    ],
    ...over,
  };
}

describe("parseLeftSeats (Story 8.3 AC 11)", () => {
  it("reads the remembered seats; empty or malformed → none", () => {
    expect(parseLeftSeats('[["p3","Di"],["p1","Bo"]]')).toEqual([
      { playerId: "p3", name: "Di" },
      { playerId: "p1", name: "Bo" },
    ]);
    expect(parseLeftSeats("")).toEqual([]);
    expect(parseLeftSeats(undefined)).toEqual([]);
    expect(parseLeftSeats("{")).toEqual([]);
    expect(parseLeftSeats('[["x9","Eve"],[1,2],"p2"]')).toEqual([]);
  });
});

describe("snapshotLobby", () => {
  it("copies players in slot order as plain data", () => {
    const players = new Map<string, PlayerStateView>([
      ["p2", fakePlayer(2, { who: 3, name: "Cid", ready: true, look: "v1|top:hoodie|head:beanie" })], // Story 7.9 review L1: a real code
      ["p0", { ...player(0, "Ana"), who: 1 }],
    ]);
    const state: RunStateView = { phase: "lobby", hostSlot: 0, players, buildings: new Map(), tick: 0, wave: 0, remaining: 0, aliveCount: 0, resultWave: 0, resultEnding: "", buildTicksLeft: 0, scenario: "", runSeed: 0, decayStage: 0, decayVariants: 0, decayFiresOut: 0, blackoutPct: 0, halfDark: false, voteTicksLeft: 0, endless: false, eventKind: 255, twist: 0, bountyZombie: 65535, eventPhase: 0, eventStartTick: 0, eventPhaseTick: 0, eventX: 0, eventY: 0, eventLane: 255, crateWeapon: 255, crateClaimSlot: 255, crateClaimTicks: 0, npcX: 0, npcY: 0, npcHp: 0, npcState: 0, npcLook: 0, npcLeaderSlot: 255, safeX: 0, safeY: 0, frozen: false, resumeIn: 0, lootBagState: 0, lootBagX: 0, lootBagY: 0, lootBagUntilTick: 0, lootBagVariant: 0, district: "downtown", districtsOpen: 1, difficulty: 1, difficultyOpen: 3, cityCode: "", citySeed: 0, cityVersion: 0, leftSeats: "" };
    const s = snapshotLobby("ABCD", state, "p2");
    expect(s).toEqual({
      code: "ABCD",
      phase: "lobby",
      hostSlot: 0,
      localPlayerId: "p2",
      players: [
        { playerId: "p0", slot: 0, name: "Ana", ready: false, look: "", waiting: false, held: false, who: 1 },
        { playerId: "p2", slot: 2, name: "Cid", ready: true, look: "v1|top:hoodie|head:beanie", waiting: false, held: false, who: 3 }, // Story 8.2/8.3: waiting, held; 16.8: who
      ],
      resumeWave: 0, // Story 8.6
      district: "downtown", // Story 7.7
      districtsOpen: 1,
      difficulty: 1, // Story 14.2
      difficultyOpen: 3,
      cityCode: "",
      cityError: "",
      cityErrorSeq: 0,
      districtReset: "",
      resumeRefused: "", // Story 16.8
      resumeRefusedSeq: 0,
      districtResetSeq: 0,
      left: [], // Story 8.3
    });
    expect(s.players[0]).not.toBe(players.get("p0"));
  });

  it("Story 8.2/8.3: copies waiting and held (the in-run Players list)", () => {
    const players = new Map<string, PlayerStateView>([
      ["p1", fakePlayer(1, { name: "Bo", waiting: true })],
      ["p3", fakePlayer(3, { name: "Dee", heldUntilTick: 4000 })],
    ]);
    const s = snapshotLobby("ABCD", { phase: "wave", hostSlot: 0, players } as unknown as RunStateView, "p0");
    expect(s.players.map((p) => [p.playerId, p.waiting, p.held])).toEqual([
      ["p1", true, false],
      ["p3", false, true],
    ]);
  });
});

describe("lobbyView", () => {
  it("lays out 4 rows by slot and finds me and the host", () => {
    const v = lobbyView(snap(), false);
    expect(v.rows.map((r) => r?.name ?? null)).toEqual(["Ana", null, "Cid", null]);
    expect(v.me?.playerId).toBe("p0");
    expect(v.isHost).toBe(true);
    expect(v.canStart).toBe(true);
    expect(v.startHint).toBeNull();
  });

  it("explains a disabled Start to the host", () => {
    const notReady = snap({ players: [{ playerId: "p0", slot: 0, name: "Ana", ready: true, look: "" }, { playerId: "p1", slot: 1, name: "Bo", ready: false, look: "" }] });
    expect(lobbyView(notReady, false)).toMatchObject({ canStart: false, startHint: START_HINT.notReady });
    // Story 7.9 review L6: the Start button shows the short reason (fits its second line at 568 and 800 px wide)
    expect(lobbyView(notReady, false).startHintShort).toBe(START_HINT_SHORT.notReady);
    // re-review RR2: measured in px at the button's hint font (11 px), inside Start's ≥ 112 px minus border and padding
    const g = createCanvas(10, 10).getContext("2d");
    g.font = "500 11px sans-serif";
    for (const t of Object.values(START_HINT_SHORT)) expect(g.measureText(t).width).toBeLessThanOrEqual(100);
    const alone = snap({ players: [{ playerId: "p0", slot: 0, name: "Ana", ready: true, look: "" }] });
    // Designer 2026-11-23: a host alone may start a real online run in every build.
    expect(lobbyView(alone, false)).toMatchObject({ canStart: true, startHint: null });
    expect(lobbyView(alone, true)).toMatchObject({ canStart: true, startHint: null });
    const aloneNotReady = snap({ players: [{ playerId: "p0", slot: 0, name: "Ana", ready: false, look: "" }] });
    expect(lobbyView(aloneNotReady, false)).toMatchObject({ canStart: false, startHint: START_HINT.notReady });
  });

  it("never lets a guest start, and shows no hint", () => {
    const v = lobbyView(snap({ localPlayerId: "p2" }), true);
    expect(v.isHost).toBe(false);
    expect(v.canStart).toBe(false);
    expect(v.startHint).toBeNull();
  });

  it("has no local player until run.joined arrives", () => {
    const v = lobbyView(snap({ localPlayerId: null }), true);
    expect(v.me).toBeNull();
    expect(v.isHost).toBe(false);
  });
});

/** A fake SDK room: just what lobbyStore uses. */
function fakeRoom(roomId = "ABCD") {
  const handlers = new Map<string, (m: unknown) => void>();
  let onLeave: ((code?: number) => void) | undefined;
  const players = new Map<string, PlayerStateView>([["p0", player(0, "Ana")]]);
  const state = { phase: "lobby" as RunPhase, hostSlot: 0, players };
  const room = {
    roomId,
    state,
    send: vi.fn(),
    leave: vi.fn(async () => 1000),
    onMessage: (type: string, cb: (m: unknown) => void) => {
      handlers.set(type, cb);
      return () => handlers.delete(type); // the SDK returns an unsubscribe
    },
    onLeave: (cb: (code?: number) => void) => (onLeave = cb),
  };
  return {
    room: room as unknown as RunConnection,
    raw: room,
    state,
    message: (type: string, m: unknown) => handlers.get(type)?.(m),
    drop: (code?: number) => onLeave?.(code),
  };
}

const tick = () => new Promise<void>((r) => queueMicrotask(r));

describe("lobbyStore", () => {
  it("Story 10.6 review L1: the report's room id and phase are set on join and cleared on leave and on a lost room", async () => {
    for (const end of ["leave", "drop"] as const) {
      const f = fakeRoom();
      let changed: () => void = () => {};
      lobbyStore.attach(f.room, { watch: (_r, onChange) => ((changed = onChange), () => {}), onLost: vi.fn(), onPhase: vi.fn() });
      await tick();
      expect(runContext.roomId).toBe("ABCD");
      f.state.phase = "build";
      f.message(S2C.RUN_JOINED, { playerId: "p0", slot: 0, tickRateHz: 20 });
      changed();
      await tick();
      expect(runContext.phase).toBe("build");
      f.state.phase = "lobby";
      if (end === "leave") lobbyStore.leave();
      else f.drop();
      expect(runContext, end).toEqual({ roomId: null, phase: null });
    }
  });

  it("snapshots on changes, learns the local player from run.joined and reports phase changes", async () => {
    const f = fakeRoom();
    let changed: () => void = () => {};
    const unwatch = vi.fn();
    const onPhase = vi.fn();
    const seen: LobbySnapshot[] = [];
    const off = lobbyStore.subscribe((s) => seen.push(s));
    lobbyStore.attach(f.room, {
      watch: (_room, onChange) => {
        changed = onChange;
        return unwatch;
      },
      onLost: vi.fn(),
      onPhase,
    });
    await tick();
    expect(lobbyStore.get().players).toHaveLength(1);
    expect(lobbyStore.get().localPlayerId).toBeNull();

    f.message(S2C.RUN_JOINED, { playerId: "p0", slot: 0, tickRateHz: 20 });
    await tick();
    expect(lobbyStore.get().localPlayerId).toBe("p0");
    expect(lobbyStore.joinedInfo()).toEqual({ playerId: "p0", slot: 0, tickRateHz: 20 });

    // Several callbacks in one patch give one snapshot.
    const before = seen.length;
    f.state.players.set("p1", player(1, "Bo", true));
    changed();
    changed();
    changed();
    await tick();
    expect(seen.length).toBe(before + 1);
    expect(lobbyStore.get().players.map((p) => p.name)).toEqual(["Ana", "Bo"]);

    lobbyStore.setReady(true);
    lobbyStore.start();
    expect(f.raw.send).toHaveBeenCalledWith(C2S.LOBBY_SET_READY, { ready: true });
    expect(f.raw.send).toHaveBeenCalledWith(C2S.RUN_START, {});

    // Tick 1's events can arrive before the start patch: the room's inbox keeps them (2.4 review).
    f.message(S2C.SIM_EVENTS_FLUSHED, { tick: 1, events: [] });
    f.state.phase = "wave";
    changed();
    await tick();
    expect(onPhase).toHaveBeenCalledExactlyOnceWith("wave");
    const early: number[] = [];
    lobbyStore.inbox()?.onEvents((m) => early.push(m.tick));
    expect(early).toEqual([1]);

    lobbyStore.leave();
    expect(unwatch).toHaveBeenCalled();
    // Story 7.2 (D4): a Leave mid-run first asks the server to bank (run.leave) and leaves on its run.rewards answer.
    expect(f.raw.send).toHaveBeenCalledWith(C2S.RUN_LEAVE, {});
    expect(f.raw.leave).not.toHaveBeenCalled();
    f.message(S2C.RUN_REWARDS, { runId: "0f1e2d3c-4b5a-4968-8776-655443322110", seed: 1, status: "not_saved", lines: { waves: 0, boss: 0, extract: 0, endless: 0, endlessBoss: 0 }, waveCount: 0, endlessWaveCount: 0, rookie: false, total: 0, newTotal: 0 });
    expect(f.raw.leave).toHaveBeenCalledWith(true);
    expect(lobbyStore.get().players).toEqual([]);
    expect(lobbyStore.current()).toBeNull();
    expect(lobbyStore.inbox()).toBeNull();
    off();
  });

  it("Story 8.2 (AC 7): a NEW seat joining a started run reports the build phase once run.joined is here (straight to the Game scene), and remove() sends host.remove", async () => {
    const f = fakeRoom();
    f.state.phase = "build"; // the run is going: this phone is a late joiner (no seat of its own before)
    f.state.players.set("p1", player(1, "Late"));
    let changed: () => void = () => {};
    const onPhase = vi.fn();
    lobbyStore.attach(f.room, { watch: (_r, on) => ((changed = on), () => {}), onLost: vi.fn(), onPhase });
    await tick();
    expect(onPhase).not.toHaveBeenCalled(); // no player id yet: the session can't be built
    f.message(S2C.RUN_JOINED, { playerId: "p1", slot: 1, tickRateHz: 20 });
    await tick();
    expect(onPhase).toHaveBeenCalledExactlyOnceWith("build");
    changed();
    await tick();
    expect(onPhase).toHaveBeenCalledOnce();
    lobbyStore.remove("p0");
    expect(f.raw.send).toHaveBeenCalledWith(C2S.HOST_REMOVE, { playerId: "p0" });
    lobbyStore.leave();
  });

  it("Story 7.13 (W6): a look worn on Results is held until the room is back in the lobby, then sent once; in the lobby it goes at once", async () => {
    const f = fakeRoom();
    let changed: () => void = () => {};
    lobbyStore.attach(f.room, { watch: (_r, on) => ((changed = on), () => {}), onLost: vi.fn(), onPhase: vi.fn() });
    f.message(S2C.RUN_JOINED, { playerId: "p0", slot: 0, tickRateHz: 20 });
    f.state.phase = "results";
    changed();
    await tick();
    expect(lobbyStore.get().phase).toBe("results");
    phoneLook = "v1|head:fire"; // Wear it stored it on this phone (RR2-L1)
    lobbyStore.setLookOnLobby("v1|head:riot");
    lobbyStore.setLookOnLobby("v1|head:fire"); // the last one wins
    expect(f.raw.send).not.toHaveBeenCalledWith(C2S.LOBBY_SET_LOOK, expect.anything()); // the room ignores looks in results
    f.state.phase = "lobby";
    changed();
    await tick();
    expect(f.raw.send.mock.calls.filter((c) => c[0] === C2S.LOBBY_SET_LOOK)).toEqual([[C2S.LOBBY_SET_LOOK, { look: "v1|head:fire" }]]);
    changed();
    await tick();
    expect(f.raw.send.mock.calls.filter((c) => c[0] === C2S.LOBBY_SET_LOOK)).toHaveLength(1); // sent once
    lobbyStore.setLookOnLobby("v1|head:gas");
    expect(f.raw.send).toHaveBeenLastCalledWith(C2S.LOBBY_SET_LOOK, { look: "v1|head:gas" });
    // a look held for a room that is then left is dropped (the next room starts clean)
    f.state.phase = "results";
    changed();
    await tick();
    lobbyStore.setLookOnLobby("v1|head:cone");
    lobbyStore.leave();
    const g = fakeRoom();
    let changed2: () => void = () => {};
    lobbyStore.attach(g.room, { watch: (_r, on) => ((changed2 = on), () => {}), onLost: vi.fn(), onPhase: vi.fn() });
    g.message(S2C.RUN_JOINED, { playerId: "p0", slot: 0, tickRateHz: 20 });
    g.state.phase = "build";
    changed2();
    await tick();
    g.state.phase = "lobby";
    changed2();
    await tick();
    expect(g.raw.send).not.toHaveBeenCalledWith(C2S.LOBBY_SET_LOOK, expect.anything());
    lobbyStore.leave();
  });

  it("Story 7.13 review L1: a seat recovered in the SAME room after a drop on Results keeps the held look; another room doesn't", async () => {
    for (const next of ["ABCD", "WXYZ"] as const) {
      const f = fakeRoom("ABCD");
      let changed: () => void = () => {};
      lobbyStore.attach(f.room, { watch: (_r, on) => ((changed = on), () => {}), onLost: vi.fn(), onPhase: vi.fn() });
      f.message(S2C.RUN_JOINED, { playerId: "p0", slot: 0, tickRateHz: 20 });
      f.state.phase = "results";
      changed();
      await tick();
      phoneLook = "v1|head:riot";
      lobbyStore.setLookOnLobby("v1|head:riot");
      f.drop(); // the socket drops on Results (detach), then the seat comes back (Story 8.1: enterRoom → attach)
      const g = fakeRoom(next);
      g.state.phase = "results";
      let changed2: () => void = () => {};
      lobbyStore.attach(g.room, { watch: (_r, on) => ((changed2 = on), () => {}), onLost: vi.fn(), onPhase: vi.fn() });
      g.message(S2C.RUN_JOINED, { playerId: "p0", slot: 0, tickRateHz: 20 });
      changed2();
      await tick();
      g.state.phase = "lobby";
      changed2();
      await tick();
      const sent = g.raw.send.mock.calls.filter((c) => c[0] === C2S.LOBBY_SET_LOOK);
      expect(sent, next).toEqual(next === "ABCD" ? [[C2S.LOBBY_SET_LOOK, { look: "v1|head:riot" }]] : []);
      lobbyStore.leave();
    }
  });

  /** Story 7.13 RR2-L1: the phone's current look as these tests set it (the device copy is not in Node). */
  let phoneLook: string | undefined;
  beforeEach(() => {
    phoneLook = undefined;
    lobbyStore.lookNow = () => phoneLook;
  });
  /** Story 7.13 RR1-L1 helpers: join `id` with my seat; move the room to `phase` (one snapshot). */
  const join = async (id = "ABCD", phase: RunPhase = "lobby") => {
    const f = fakeRoom(id);
    f.state.phase = phase;
    let changed: () => void = () => {};
    lobbyStore.attach(f.room, { watch: (_r, on) => ((changed = on), () => {}), onLost: vi.fn(), onPhase: vi.fn() });
    f.message(S2C.RUN_JOINED, { playerId: "p0", slot: 0, tickRateHz: 20 });
    changed();
    await tick();
    const to = async (p: RunPhase) => {
      f.state.phase = p;
      changed();
      await tick();
    };
    const looks = () => f.raw.send.mock.calls.filter((c) => c[0] === C2S.LOBBY_SET_LOOK).map((c) => (c[1] as { look: string }).look);
    return { f, to, looks };
  };

  it("Story 7.13 RR1-L1: the reviewer's scenario — Wear it A, drop, re-join the room already in the lobby, pick B, run 2 → A is never sent after B", async () => {
    const a = await join("ABCD", "results");
    phoneLook = "A";
    lobbyStore.setLookOnLobby("A");
    a.f.drop(); // connection_lost on Results: the look is kept for the re-join
    const b = await join("ABCD", "lobby"); // re-join by code: the room went Back to lobby meanwhile
    expect(b.looks()).toEqual(["A"]); // (b) the first snapshot already in the lobby sends it once
    lobbyStore.setLook("B"); // the editor's pick
    await b.to("build");
    await b.to("results");
    await b.to("lobby");
    expect(b.looks()).toEqual(["A", "B"]); // B is the last word: nothing stale after run 2
    lobbyStore.leave();
  });

  it("Story 7.13 RR2-L1: a look saved in the editor away from the room (no setLook) wins: the held look is not sent on the re-join", async () => {
    const a = await join("ABCD", "results");
    phoneLook = "A";
    lobbyStore.setLookOnLobby("A");
    a.f.drop(); // connection_lost on Results
    phoneLook = "B"; // the start screen's editor saved B (7.10: the device copy), never through setLook
    const b = await join("ABCD", "lobby");
    await b.to("build");
    await b.to("lobby");
    expect(b.looks()).toEqual([]);
    lobbyStore.leave();
  });

  it("Story 7.13 RR1-L1 (a): a newer explicit look (the editor) clears a held one", async () => {
    const r = await join("ABCD", "results");
    lobbyStore.setLookOnLobby("A");
    lobbyStore.setLook("B"); // the newer choice (a room in results ignores it, so it isn't sent now)
    await r.to("lobby");
    expect(r.looks()).toEqual([]); // the held A is dropped: never sent over the newer choice
    lobbyStore.leave();
  });

  for (const end of [
    { id: "taken_over", code: 4021 },
    { id: "removed", code: 4022 },
    { id: "saved", code: 4023 },
    { id: "server shutdown", code: 4001 },
  ] as const) {
    it(`Story 7.13 RR1-L1 (c): ${end.id} (${end.code}) drops a held look; a later room with the same code sends nothing`, async () => {
      const r = await join("ABCD", "results");
      lobbyStore.setLookOnLobby("A");
      r.f.drop(end.code);
      const again = await join("ABCD", "lobby");
      await again.to("build");
      await again.to("lobby");
      expect(again.looks()).toEqual([]);
      lobbyStore.leave();
    });
  }

  it("waits for the first full state and reports a lost connection", async () => {
    const f = fakeRoom();
    (f.raw as { state: unknown }).state = {}; // not decoded yet
    const onLost = vi.fn();
    lobbyStore.attach(f.room, { watch: () => () => {}, onLost, onPhase: vi.fn() });
    await tick();
    expect(lobbyStore.get().code).toBe("");
    f.drop();
    expect(onLost).toHaveBeenCalledOnce();
    expect(lobbyStore.current()).toBeNull();
  });

  it("the inbox listens on the fight room (the dev throttle) when one is given (Story 2.6)", () => {
    const f = fakeRoom();
    const fight = new FakeRoom();
    lobbyStore.attach(f.room, { watch: () => () => {}, onLost: vi.fn(), onPhase: vi.fn(), fight });
    expect(lobbyStore.fightRoom()).toBe(fight);
    fight.deliver(S2C.NET_PINGED, { id: 4, rttMs: 10 });
    expect(fight.sentOf(C2S.NET_PONG)).toEqual([{ id: 4 }]);
    expect(f.raw.send).not.toHaveBeenCalledWith(C2S.NET_PONG, expect.anything());
    lobbyStore.leave();
    expect(lobbyStore.fightRoom()).toBeNull();
  });

  it("without a fight room, the fight reads the room itself", () => {
    const f = fakeRoom();
    lobbyStore.attach(f.room, { watch: () => () => {}, onLost: vi.fn(), onPhase: vi.fn() });
    expect(lobbyStore.fightRoom()).toBe(f.room);
    lobbyStore.leave();
  });

  it("leave(room) leaves only that room: a stale session's leave never leaves a newer room (Story 2.11)", () => {
    const old = fakeRoom();
    lobbyStore.attach(old.room, { watch: () => () => {}, onLost: vi.fn(), onPhase: vi.fn() });
    expect(lobbyStore.leave(old.room)).toBe(true);
    expect(old.raw.leave).toHaveBeenCalledWith(true);
    const now = fakeRoom();
    lobbyStore.attach(now.room, { watch: () => () => {}, onLost: vi.fn(), onPhase: vi.fn() });
    expect(lobbyStore.leave(old.room)).toBe(false); // the first run's session, disposed late
    expect(lobbyStore.current()).toBe(now.room);
    expect(now.raw.leave).not.toHaveBeenCalled();
    lobbyStore.leave();
  });
});

describe("Story 16.8: a saved game that can't be opened in the lobby", () => {
  it("says why, with the name of who is in the way", () => {
    expect(resumeRefusedText({ reason: "full", name: "Eve" })).toBe("There's no place for Eve in this saved game");
    expect(resumeRefusedText({ reason: "removed", name: "Eve" })).toBe("Eve was removed from this saved game");
    expect(resumeRefusedText({ reason: "save_busy" })).toBe("This run is already being played");
    expect(resumeRefusedText({ reason: "save_gone" })).toBe("This saved game is no longer available");
    expect(resumeRefusedText({ reason: "city_too_old" })).toBe("This city is from an older version");
    expect(resumeRefusedText(undefined)).toBe("Couldn't open the saved game");
  });
});
