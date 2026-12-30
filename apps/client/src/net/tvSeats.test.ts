import { C2S, CLOSE_REMOVED, S2C, loadBalance, type RunStateView } from "@topdown/shared";
import { describe, expect, it } from "vitest";
import { DUALSENSE_ID, FakeGamepad, PAD } from "../input/fakeGamepad";
import { KB_CHAIR, makeTvChairStore, seatName } from "./tvChairStore";
import { KB_PAD, SEAT_BTN, TV_SEAT_TEXT, TvSeats, seatKeyOf, type SeatJoinResult, type SeatRoom } from "./tvSeats";

const balance = loadBalance();

/** A seat's room connection that records what was sent (the real one is the SDK's; `tools/tv/tvSeats.test.ts` uses it). */
class FakeRoom implements SeatRoom {
  readonly sent: [string | number, unknown][] = [];
  readonly handlers = new Map<string | number, (m: unknown) => void>();
  leaveCb: ((code: number) => void) | null = null;
  left: boolean | null = null;
  reconnection = { enabled: true };
  state: RunStateView | undefined = undefined;
  constructor(
    readonly roomId: string,
    readonly slot: number,
  ) {}
  send(type: string | number, message?: unknown): void {
    this.sent.push([type, message === undefined ? undefined : structuredClone(message)]);
  }
  sendBytes(): void {}
  onMessage(type: string | number, cb: (m: unknown) => void): void {
    this.handlers.set(type, cb);
    if (type === S2C.RUN_JOINED) queueMicrotask(() => this.joined(this.slot)); // the server's first word
  }
  onLeave(cb: (code: number) => void): void {
    this.leaveCb = cb;
  }
  leave(consented = true): void {
    this.left = consented;
  }
  joined(slot: number): void {
    this.handlers.get(S2C.RUN_JOINED)?.({ playerId: `p${slot}`, slot, tickRateHz: 20, controller: true });
  }
}

function setup(roomId = "ABCD") {
  const session = new Map<string, string>();
  const store = makeTvChairStore(() => null, () => ({ getItem: (k) => session.get(k) ?? null, setItem: (k, v) => void session.set(k, v), removeItem: (k) => void session.delete(k) }));
  const rooms: FakeRoom[] = [];
  const joins: { chair: string; token: string }[] = [];
  const state = { phase: "lobby", hostSlot: 0, players: new Map<string, { ready: boolean }>() };
  const ctl = { fail: null as Extract<SeatJoinResult, { ok: false }> | null, nextSlot: 0, dawnEndsAtMs: 0 };
  const make = (): TvSeats => {
    const seats = new TvSeats();
    seats.configure({
      identity: async (chair) => ({ guestToken: store.token(chair), name: seatName(chair) }),
      join: async (id, who) => {
        joins.push({ chair: who.name, token: who.guestToken });
        if (ctl.fail) return ctl.fail;
        const room = new FakeRoom(id, ctl.nextSlot++);
        rooms.push(room);
        return { ok: true, room };
      },
      store,
      cfg: balance.controls.tvSeats,
      pad: balance.controls.pad,
      dawnEndsAtMs: () => ctl.dawnEndsAtMs,
    });
    seats.open(roomId, () => state as unknown as RunStateView);
    return seats;
  };
  const pads: (FakeGamepad | null)[] = [null, null, null, null];
  let now = 1000;
  const env = {
    seats: make(),
    store,
    rooms,
    joins,
    state,
    ctl,
    pads,
    reload: (): TvSeats => (env.seats = make()),
    /** One frame, then everything asynchronous that it started. */
    frame: async (dtS = 1 / 60): Promise<void> => {
      now += dtS * 1000;
      env.seats.frame(now, dtS, pads);
      for (let i = 0; i < 8; i++) await Promise.resolve();
    },
    press: async (i: number, b: (typeof PAD)[keyof typeof PAD]): Promise<void> => {
      pads[i]!.press(b);
      await env.frame();
      pads[i]!.release(b);
      await env.frame();
    },
    now: () => now,
  };
  return env;
}

describe("Story 17.4: the host's choices by its seat's controller", () => {
  const two = async () => {
    const e = setup();
    for (const i of [0, 1]) {
      e.pads[i] = new FakeGamepad(i);
      await e.press(i, PAD.a);
    }
    return e;
  };
  it("◀ ▶ pick the next open difficulty from the host's seat only; nothing while a saved game is picked", async () => {
    const e = await two();
    Object.assign(e.state, { difficulty: 0, difficultyOpen: 0b101 });
    await e.press(1, PAD.right);
    expect(e.rooms[1]!.sent).toEqual([]);
    await e.press(0, PAD.right);
    expect(e.rooms[0]!.sent).toEqual([[C2S.LOBBY_DIFFICULTY, { level: 2 }]]); // Hard is locked: stepped over
    Object.assign(e.state, { difficulty: 2 });
    await e.press(0, PAD.right); // nothing further
    await e.press(0, PAD.left);
    expect(e.rooms[0]!.sent.slice(1)).toEqual([[C2S.LOBBY_DIFFICULTY, { level: 0 }]]);
    Object.assign(e.state, { difficulty: 0, difficultyOpen: 0b001 });
    await e.press(0, PAD.right);
    expect(e.rooms[0]!.sent).toHaveLength(2); // nothing else is open
    Object.assign(e.state, { difficultyOpen: 0b111, resumeWave: 3 });
    await e.press(0, PAD.right);
    expect(e.rooms[0]!.sent).toHaveLength(2); // a saved game has its own
  });

  it("Y opens the host's saved games on Close; ▲ ▼ move, A opens the ringed game, B and Y close; the list's buttons act on nothing else", async () => {
    const e = await two();
    await e.press(0, PAD.y);
    expect(e.seats.get().savesOpen).toBe(false); // no saved game: nothing to open
    e.seats.setSaves(["s1", "s2"]);
    await e.press(1, PAD.y);
    expect(e.seats.get().savesOpen).toBe(false); // not the host's seat
    await e.press(0, PAD.y);
    expect(e.seats.get()).toMatchObject({ savesOpen: true, savesRing: 0 });
    await e.press(0, PAD.a); // A on Close: closes, and readies nobody
    expect(e.seats.get().savesOpen).toBe(false);
    expect(e.rooms[0]!.sent).toEqual([]);
    await e.press(0, PAD.y);
    await e.press(0, PAD.up);
    expect(e.seats.get().savesRing).toBe(0);
    for (let k = 0; k < 4; k++) await e.press(0, PAD.down);
    expect(e.seats.get().savesRing).toBe(2); // stops at the last line
    await e.press(0, PAD.b);
    expect(e.seats.get().savesOpen).toBe(false);
    expect(e.seats.seats).toHaveLength(2); // B closed the list: the host did not leave its seat
    await e.press(0, PAD.y);
    expect(e.seats.get().savesRing).toBe(0); // every opening starts on Close
    await e.press(0, PAD.down);
    // the other seat still has its own buttons meanwhile
    await e.press(1, PAD.a);
    expect(e.rooms[1]!.sent).toEqual([[C2S.LOBBY_SET_READY, { ready: true }]]);
    // the list changes under the ring: back on Close, so an A meant for a game opens nothing
    e.seats.setSaves(["s2"]);
    await e.frame();
    expect(e.seats.get().savesRing).toBe(0);
    await e.press(0, PAD.down);
    await e.press(0, PAD.a);
    expect(e.rooms[0]!.sent).toEqual([[C2S.LOBBY_RESUME, { savedRunId: "s2" }]]);
    expect(e.seats.get().savesOpen).toBe(false);
    // a saved game is picked: Y is "Start a new game instead"
    Object.assign(e.state, { resumeWave: 2 });
    await e.press(0, PAD.y);
    expect(e.rooms[0]!.sent[1]).toEqual([C2S.LOBBY_RESUME, { savedRunId: "" }]);
    expect(e.seats.get().savesOpen).toBe(false);
  });

  it("the list closes when the host's seat is gone or the lobby is over", async () => {
    const e = await two();
    e.seats.setSaves(["s1"]);
    await e.press(0, PAD.y);
    expect(e.seats.get().savesOpen).toBe(true);
    Object.assign(e.state, { hostSlot: 3 });
    await e.frame();
    expect(e.seats.get().savesOpen).toBe(false);
  });

  it("review L5: a game whose Resume is off opens nothing; the list closes once a game is picked; a second B of the mash that closed it does not leave the seat", async () => {
    const e = await two();
    e.seats.setSaves(["", "s2"]); // the first is an old city: its Resume is off
    await e.press(0, PAD.y);
    await e.press(0, PAD.down);
    expect(e.seats.get().savesRing).toBe(1);
    await e.press(0, PAD.a);
    expect(e.rooms[0]!.sent).toEqual([]);
    expect(e.seats.get().savesOpen).toBe(true); // nothing sent, the list stays
    // B closes the list; B again at once (the same mash) keeps the seat; after a moment B leaves as before
    await e.press(0, PAD.b);
    expect(e.seats.get().savesOpen).toBe(false);
    for (let k = 0; k < 5; k++) await e.press(0, PAD.b);
    expect(e.seats.seats).toHaveLength(2);
    // the picked game closes an open list (the mouse picked it, or another answer came)
    await e.frame(balance.controls.pad.menu.openGuardMs / 1000 + 0.05);
    await e.press(0, PAD.y);
    expect(e.seats.get().savesOpen).toBe(true);
    Object.assign(e.state, { resumeWave: 4 });
    await e.frame();
    expect(e.seats.get().savesOpen).toBe(false);
    Object.assign(e.state, { resumeWave: 0 });
    await e.frame(balance.controls.pad.menu.openGuardMs / 1000 + 0.05);
    await e.press(0, PAD.b);
    expect(e.seats.seats).toHaveLength(1); // B is Leave again
  });

  it("the keyboard seat has the same buttons: arrows, Z; and its ping keys are taken once", async () => {
    const e = setup();
    e.seats.sitKeyboard();
    await e.frame();
    Object.assign(e.state, { difficulty: 0, difficultyOpen: 0b011 });
    e.seats.key(SEAT_BTN.right);
    await e.frame();
    expect(e.rooms[0]!.sent).toEqual([[C2S.LOBBY_DIFFICULTY, { level: 1 }]]);
    e.seats.setSaves(["s1"]);
    e.seats.key(SEAT_BTN.y);
    await e.frame();
    expect(e.seats.get().savesOpen).toBe(true);
    e.seats.keyPing(2);
    expect(e.seats.takeKbPing()).toBe(2);
    expect(e.seats.takeKbPing()).toBe(-1);
  });
});

describe("Story 17.3: the TV's controller seats", () => {
  it("A opens a seat in the next free chair, one join at a time; a controller first seen with A held sits down too", async () => {
    const e = setup();
    e.pads[2] = new FakeGamepad(2);
    await e.frame();
    expect(e.seats.seats).toHaveLength(0); // seen, not seated
    await e.press(2, PAD.b);
    await e.press(2, PAD.start);
    expect(e.seats.seats).toHaveLength(0); // only A sits down
    await e.press(2, PAD.a);
    expect(e.seats.get().seats).toMatchObject([{ chair: 0, pad: 2, slot: 0, state: "in", family: "xbox" }]);
    // the press that makes the browser show the controller is the join press
    e.pads[0] = new FakeGamepad(0, DUALSENSE_ID).press(PAD.a);
    await e.frame();
    e.pads[0]!.release(PAD.a);
    await e.frame();
    expect(e.seats.get().seats[1]).toMatchObject({ chair: 1, pad: 0, slot: 1, family: "playstation" });
    expect(e.joins.map((j) => j.chair)).toEqual(["Player 1", "Player 2"]);
    expect(new Set(e.joins.map((j) => j.token)).size).toBe(2);
    // the join press readied nobody
    expect(e.rooms.flatMap((r) => r.sent)).toEqual([]);
    expect(e.rooms.every((r) => !r.reconnection.enabled)).toBe(true); // the seats do their own coming back
    expect(e.store.loadSeats()).toEqual({ roomId: "ABCD", seats: [{ chair: 0, pad: 2 }, { chair: 1, pad: 0 }] });
  });

  it("the lobby: A toggles ready, B leaves, Start starts for the host's seat only", async () => {
    const e = setup();
    for (const i of [0, 1]) {
      e.pads[i] = new FakeGamepad(i);
      await e.press(i, PAD.a);
    }
    await e.press(1, PAD.a);
    expect(e.rooms[1]!.sent).toEqual([[C2S.LOBBY_SET_READY, { ready: true }]]);
    e.state.players.set("p1", { ready: true });
    await e.press(1, PAD.a);
    expect(e.rooms[1]!.sent[1]).toEqual([C2S.LOBBY_SET_READY, { ready: false }]);
    await e.press(1, PAD.start);
    expect(e.rooms[1]!.sent).toHaveLength(2); // not the host
    await e.press(0, PAD.start);
    expect(e.rooms[0]!.sent).toEqual([[C2S.RUN_START, {}]]);
    expect(e.seats.hostChair()).toBe(0);
    expect(e.seats.pickDifficulty(2)).toBe(true);
    expect(e.seats.resumeSaved("run-1")).toBe(true);
    expect(e.rooms[0]!.sent.slice(1)).toEqual([[C2S.LOBBY_DIFFICULTY, { level: 2 }], [C2S.LOBBY_RESUME, { savedRunId: "run-1" }]]);
    await e.press(1, PAD.b);
    expect(e.rooms[1]!.left).toBe(true); // told the server
    expect(e.seats.seats.map((s) => s.chair)).toEqual([0]);
    e.state.hostSlot = 3; // the host is a phone
    expect(e.seats.hostChair()).toBe(-1);
    expect(e.seats.pickDifficulty(1)).toBe(false);
  });

  it("what was pressed on one screen does nothing on the next (17.1 review L2): RB in the lobby is not a swap waiting for the run", async () => {
    const e = setup();
    e.pads[0] = new FakeGamepad(0);
    await e.press(0, PAD.a);
    await e.press(0, PAD.rb);
    await e.press(0, PAD.lt);
    const reader = (e.seats as unknown as { pads: { take(i: number, b: number): boolean } }).pads;
    expect(reader.take(0, PAD.rb)).toBe(false);
    expect(reader.take(0, PAD.lt)).toBe(false);
    // and a press made in the same frame the run's scene starts is dropped with the screen
    e.pads[0].press(PAD.rb);
    e.seats.frame(e.now() + 16, 1 / 60, e.pads);
    e.seats.attachRun({ host: {} } as unknown as Parameters<TvSeats["attachRun"]>[0]);
    expect(reader.take(0, PAD.rb)).toBe(false);
  });

  it("review L4: what a controller pressed while its seat was still joining presses nothing once it sits", async () => {
    const e = setup();
    e.pads[0] = new FakeGamepad(0);
    e.pads[0].press(PAD.a);
    e.seats.frame(e.now() + 16, 1 / 60, e.pads); // the join starts (not awaited)
    e.pads[0].release(PAD.a);
    e.seats.frame(e.now() + 32, 1 / 60, e.pads);
    e.pads[0].press(PAD.a).press(PAD.b); // a second A and a B while "joining"
    e.seats.frame(e.now() + 48, 1 / 60, e.pads);
    e.pads[0].release(PAD.a).release(PAD.b);
    await e.frame();
    await e.frame();
    expect(e.seats.seats.map((s) => s.state)).toEqual(["in"]);
    expect(e.rooms[0]!.sent).toEqual([]); // not readied, not left
    expect(e.rooms[0]!.left).toBeNull();
  });

  it("the keyboard is one seat: its keys are its buttons, and what was typed before it sat presses nothing", async () => {
    const e = setup();
    e.seats.key(SEAT_BTN.a); // no seat: nothing
    expect(e.seats.sitKeyboard()).toBe(true);
    expect(e.seats.sitKeyboard()).toBe(false);
    await e.frame();
    await e.frame();
    expect(e.seats.get()).toMatchObject({ kbFree: false, seats: [{ chair: KB_CHAIR, pad: KB_PAD, family: "kb", slot: 0 }] });
    await e.frame();
    expect(e.rooms[0]!.sent).toEqual([]);
    e.seats.key(SEAT_BTN.a);
    await e.frame();
    expect(e.rooms[0]!.sent).toEqual([[C2S.LOBBY_SET_READY, { ready: true }]]);
    e.seats.key(SEAT_BTN.b);
    await e.frame();
    expect(e.seats.get()).toMatchObject({ kbFree: true, seats: [] });
  });

  it("a fifth is told the game is full for a moment; so is a seat the server refuses as full", async () => {
    const e = setup();
    for (const i of [0, 1, 2, 3]) {
      e.pads[i] = new FakeGamepad(i);
      await e.press(i, PAD.a);
    }
    expect(e.seats.seats).toHaveLength(4);
    e.seats.sitKeyboard();
    await e.frame();
    expect(e.seats.get().full).toBe(true);
    expect(e.joins).toHaveLength(4); // the server was not even asked
    await e.frame(balance.controls.tvSeats.fullNoteS + 0.1);
    expect(e.seats.get().full).toBe(false);
    // a phone took the place meanwhile: the server says full
    await e.press(3, PAD.b);
    e.ctl.fail = { ok: false, reason: "gone", message: "run_full" };
    await e.press(3, PAD.a);
    expect(e.seats.get()).toMatchObject({ full: true });
    expect(e.seats.seats).toHaveLength(3);
  });

  it("a seat that could not open says so and goes; the next press tries again", async () => {
    const e = setup();
    e.pads[0] = new FakeGamepad(0);
    e.ctl.fail = { ok: false, reason: "network", message: "" };
    await e.press(0, PAD.a);
    expect(e.seats.get()).toMatchObject({ seats: [], note: TV_SEAT_TEXT.failed });
    e.ctl.fail = null;
    await e.press(0, PAD.a);
    expect(e.seats.get().seats).toMatchObject([{ chair: 0, state: "in" }]);
  });

  it("a controller gone in the lobby: 'Reconnect controller' after the grace, the seat freed after the wait, kept if it is back", async () => {
    const e = setup();
    const { lostGraceS, lobbyFreeS } = balance.controls.tvSeats;
    e.pads[0] = new FakeGamepad(0);
    await e.press(0, PAD.a);
    const pad = e.pads[0];
    e.pads[0] = null;
    await e.frame(lostGraceS / 2);
    expect(e.seats.localLost(0)).toBe(false);
    await e.frame(lostGraceS);
    expect(e.seats.localLost(0)).toBe(true);
    expect(e.seats.get().seats[0]).toMatchObject({ state: "lost" });
    e.pads[0] = pad;
    await e.frame();
    expect(e.seats.get().seats[0]).toMatchObject({ state: "in" });
    expect(e.rooms[0]!.left).toBeNull();
    e.pads[0] = null;
    await e.frame(lobbyFreeS + 0.1);
    expect(e.seats.seats).toHaveLength(0);
    expect(e.rooms[0]!.left).toBe(true);
  });

  it("a controller gone in a run: its connection is cut without a goodbye (the server holds the survivor), and A on ANY controller takes the seat back", async () => {
    const e = setup();
    for (const i of [0, 1]) {
      e.pads[i] = new FakeGamepad(i);
      await e.press(i, PAD.a);
    }
    e.state.phase = "wave";
    e.pads[0] = null;
    await e.frame(balance.controls.tvSeats.lostGraceS + 0.05);
    expect(e.rooms[0]!.left).toBe(false); // not consented: 8.1's hold
    expect(e.seats.get().seats[0]).toMatchObject({ chair: 0, slot: 0, state: "lost" });
    expect(e.seats.seats).toHaveLength(2);
    await e.frame(10); // it waits as long as it takes
    expect(e.seats.seats).toHaveLength(2);
    // a controller the browser gives index 3 (re-paired) is seen: nothing yet; its A takes the lost seat, not a third one
    e.pads[3] = new FakeGamepad(3);
    await e.frame();
    expect(e.joins).toHaveLength(2);
    e.ctl.nextSlot = 0; // the server gives the seat its own place back
    await e.press(3, PAD.a);
    expect(e.joins.map((j) => j.chair)).toEqual(["Player 1", "Player 2", "Player 1"]);
    expect(e.joins[2]!.token).toBe(e.joins[0]!.token);
    expect(e.seats.get().seats[0]).toMatchObject({ chair: 0, pad: 3, slot: 0, state: "in" });
    expect(e.seats.seats).toHaveLength(2);
  });

  it("a seat's line breaks in a run: it is tried again every 2 s until it is back; removed by the host: gone for good", async () => {
    const e = setup();
    for (const i of [0, 1]) {
      e.pads[i] = new FakeGamepad(i);
      await e.press(i, PAD.a);
    }
    e.state.phase = "build";
    e.ctl.fail = { ok: false, reason: "network", message: "" };
    e.rooms[0]!.leaveCb!(1006);
    expect(e.seats.seats[0]).toMatchObject({ state: "lost", room: null });
    await e.frame(1.1);
    expect(e.joins).toHaveLength(3);
    await e.frame(1);
    expect(e.joins).toHaveLength(3); // not before 2 s
    await e.frame(1.1);
    expect(e.joins).toHaveLength(4);
    e.ctl.fail = null;
    e.ctl.nextSlot = 0;
    await e.frame(2.1);
    await e.frame();
    expect(e.seats.get().seats[0]).toMatchObject({ chair: 0, slot: 0, state: "in" });
    e.rooms[1]!.leaveCb!(CLOSE_REMOVED);
    await e.frame();
    expect(e.seats.seats.map((s) => s.chair)).toEqual([0]);
  });

  it("a reload of the TV page: the same room's seats come back once their controllers are seen; another room starts empty", async () => {
    const e = setup();
    for (const i of [0, 1]) {
      e.pads[i] = new FakeGamepad(i);
      await e.press(i, PAD.a);
    }
    e.seats.sitKeyboard();
    await e.frame();
    e.state.phase = "wave";
    const tokens = e.joins.map((j) => j.token);
    const kept = [...e.pads];
    e.pads.fill(null);
    const again = e.reload();
    expect(again.get().seats.map((s) => [s.chair, s.pad, s.state])).toEqual([[0, 0, "lost"], [1, 1, "lost"], [KB_CHAIR, KB_PAD, "lost"]]);
    e.ctl.nextSlot = 0;
    await e.frame(); // the keyboard is always there
    expect(e.joins.slice(3).map((j) => j.chair)).toEqual(["Keyboard"]);
    e.pads[1] = kept[1]!; // any button shows a controller to the page again
    await e.frame();
    await e.frame();
    expect(e.joins.slice(3).map((j) => j.chair)).toEqual(["Keyboard", "Player 2"]);
    expect(e.joins[4]!.token).toBe(tokens[1]);
    expect(again.get().seats.map((s) => s.state)).toEqual(["lost", "in", "in"]);
    // the TV opens another room: nothing is carried over
    again.open("WXYZ", () => e.state as unknown as RunStateView);
    expect(again.get().seats).toEqual([]);
    expect(e.store.loadSeats()).toBeNull();
  });

  it("Results: A skips the dawn, a second A goes back to the lobby; no seat opens there", async () => {
    const e = setup();
    e.pads[0] = new FakeGamepad(0);
    await e.press(0, PAD.a);
    e.state.phase = "results";
    e.ctl.dawnEndsAtMs = e.now() + 60_000;
    await e.frame();
    const skips = e.seats.get().dawnSkips;
    await e.press(0, PAD.a);
    expect(e.seats.get().dawnSkips).toBe(skips + 1);
    expect(e.rooms[0]!.sent).toEqual([]);
    await e.press(0, PAD.a); // the same thumb, too soon
    expect(e.rooms[0]!.sent).toEqual([]);
    await e.frame(0.6);
    await e.press(0, PAD.a); // review M3: still too soon after the table showed
    expect(e.rooms[0]!.sent).toEqual([]);
    await e.frame(balance.controls.tvSeats.resultsBackS - 0.7);
    await e.press(0, PAD.a);
    expect(e.rooms[0]!.sent).toEqual([[C2S.LOBBY_RETURN, {}]]);
    e.pads[1] = new FakeGamepad(1);
    await e.press(1, PAD.a);
    expect(e.seats.seats).toHaveLength(1);
  });

  it("the TV's room is over: every seat's connection goes and the stored seats are cleared", async () => {
    const e = setup();
    e.pads[0] = new FakeGamepad(0);
    await e.press(0, PAD.a);
    e.seats.close();
    expect(e.rooms[0]!.left).toBe(false);
    expect(e.seats.get().seats).toEqual([]);
    expect(e.store.loadSeats()).toBeNull();
    await e.press(0, PAD.a); // no room: no seat
    expect(e.joins).toHaveLength(1);
  });

  it("re-review RL2: the run's end reaches every seat (its shop offer is forgotten) through a frame without a state, and from Results to anything", async () => {
    const e = setup();
    for (const i of [0, 1]) {
      e.pads[i] = new FakeGamepad(i);
      await e.press(i, PAD.a);
    }
    const req = e.seats.seats[0]!.req!;
    let ends = 0;
    const real = req.endRun.bind(req);
    req.endRun = () => {
      ends++;
      real();
    };
    const to = async (phase: string | undefined): Promise<void> => {
      Object.assign(e.state, { phase });
      await e.frame();
    };
    await to("build");
    await to("wave");
    expect(ends).toBe(0);
    await to("results");
    await to(undefined); // the screen has no state for a frame
    await to("lobby");
    expect(ends).toBe(1);
    await to("build");
    await to("results");
    await to("build"); // Results left for a run at once
    expect(ends).toBe(2);
    await to(undefined);
    await to("build");
    expect(ends).toBe(2); // a frame without a state inside a run ends nothing
  });

  it("re-review RL3: the keyboard seat's X and Y are the keys marked X and Y on every layout; Z is Y only where it does not walk", () => {
    // QWERTY
    expect(seatKeyOf("KeyX", "x")).toBe(SEAT_BTN.x);
    expect(seatKeyOf("KeyY", "y")).toBe(SEAT_BTN.y);
    expect(seatKeyOf("KeyZ", "Z")).toBe(SEAT_BTN.y);
    // AZERTY: the key marked Z is KeyW (walk up): not a button; Y and X are where they are marked
    expect(seatKeyOf("KeyW", "z")).toBeUndefined();
    expect(seatKeyOf("KeyY", "y")).toBe(SEAT_BTN.y);
    expect(seatKeyOf("KeyX", "x")).toBe(SEAT_BTN.x);
    // QWERTZ: the key marked Y is KeyZ, the key marked Z is KeyY: both are Y
    expect(seatKeyOf("KeyZ", "y")).toBe(SEAT_BTN.y);
    expect(seatKeyOf("KeyY", "z")).toBe(SEAT_BTN.y);
    // the rest by position
    expect([seatKeyOf("Enter", "Enter"), seatKeyOf("Backspace", "Backspace"), seatKeyOf("Space", " "), seatKeyOf("ArrowDown", "ArrowDown")]).toEqual([SEAT_BTN.a, SEAT_BTN.b, SEAT_BTN.start, SEAT_BTN.down]);
    expect(seatKeyOf("KeyW", "w")).toBeUndefined();
    expect(seatKeyOf("KeyQ", "a")).toBeUndefined();
  });
});
