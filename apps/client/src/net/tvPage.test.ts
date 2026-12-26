import { afterEach, describe, expect, it, vi } from "vitest";
import { BYTES, NET_NONE, S2C, type RunPhase } from "@topdown/shared";
import type { UiScreen } from "../ui/uiState";
import type { RunConnection } from "./connection";
import { fakePlayer } from "./fakeRoom";
import { JOIN_ERROR_TEXT } from "./joinErrors";
import { lobbyStore } from "./lobbyStore";
import { seatStore, tvSeatStore, type SavedSeat, type SeatStore } from "./seatStore";
import { SERVER_RESTARTING_TEXT } from "./serverNotice";
import { SCREEN_PLAYER_ID } from "./session";
import { tvReloadStore } from "./tvReloadStore";
import { TV_TEXT, openTvRoom, tvErrorNote, tvLostNote, tvOnlineUi, type TvConnection } from "./tvPage";

const room = (id: string) => ({ roomId: id }) as unknown as RunConnection;
const SEAT: SavedSeat = { roomId: "ABCD", token: "ABCD:t", name: "TV" };

function seats(seat: SavedSeat | null): SeatStore & { now(): SavedSeat | null } {
  let s = seat;
  return { save: (v) => void (s = v), load: () => s, clear: () => void (s = null), now: () => s };
}
const connection = (over: Partial<TvConnection>): TvConnection => ({
  reconnectSeat: vi.fn(async () => null),
  rejoinTv: vi.fn(async () => ({ ok: false as const, reason: "gone" as const })),
  createTv: vi.fn(async () => ({ ok: true as const, value: room("NEWR") })),
  ...over,
});

describe("Story 16.2: which room the TV page opens", () => {
  it("no saved seat: a new room, nothing else asked", async () => {
    const c = connection({});
    expect(await openTvRoom(seats(null), c)).toEqual({ ok: true, value: room("NEWR") });
    expect(c.reconnectSeat).not.toHaveBeenCalled();
    expect(c.rejoinTv).not.toHaveBeenCalled();
  });

  it("a reload: the same room by the SDK's token, else by the device's token", async () => {
    const byToken = connection({ reconnectSeat: async () => room("ABCD") });
    expect(await openTvRoom(seats(SEAT), byToken)).toEqual({ ok: true, value: room("ABCD") });
    const byGuest = connection({ rejoinTv: async () => ({ ok: true, room: room("ABCD") }) });
    expect(await openTvRoom(seats(SEAT), byGuest)).toEqual({ ok: true, value: room("ABCD") });
    expect(byToken.createTv).not.toHaveBeenCalled();
    expect(byGuest.createTv).not.toHaveBeenCalled();
  });

  it("the room is gone: its seat is forgotten and a new room opens; no answer: the seat is kept, no new room", async () => {
    const gone = seats(SEAT);
    expect(await openTvRoom(gone, connection({}))).toEqual({ ok: true, value: room("NEWR") });
    expect(gone.now()).toBeNull();
    const kept = seats(SEAT);
    const c = connection({ rejoinTv: async () => ({ ok: false, reason: "network" }) });
    expect(await openTvRoom(kept, c)).toEqual({ ok: false, error: JOIN_ERROR_TEXT.unreachable });
    expect(kept.now()).toEqual(SEAT);
    expect(c.createTv).not.toHaveBeenCalled();
  });

  it("says why there is a new room", () => {
    expect(tvLostNote("saved")).toBe(TV_TEXT.saved);
    expect(tvLostNote("server_restarting", "Everyone left")).toBe("Everyone left");
    expect(tvLostNote("server_restarting")).toBe(SERVER_RESTARTING_TEXT);
    expect(tvLostNote("connection_lost")).toBe(TV_TEXT.lost);
  });

  it("Story 16.8: no answer yet: how the last game ended stays, then what is wrong", () => {
    expect(tvErrorNote("Server restarting, your run is saved", JOIN_ERROR_TEXT.unreachable)).toBe("Server restarting, your run is saved. Can't reach the server");
    expect(tvErrorNote(TV_TEXT.saved, JOIN_ERROR_TEXT.unreachable)).toBe("Run saved. Can't reach the server");
    expect(tvErrorNote("", JOIN_ERROR_TEXT.unreachable)).toBe("Can't reach the server");
  });

  it("the online flow's lobby is the TV's page, and its Results have nothing to press", () => {
    const set: UiScreen[] = [];
    const card = { code: "ABCD", link: "l", qr: "p", qrSize: 1 };
    const ui = tvOnlineUi({ set: (s) => void set.push(s), request: () => {} }, card);
    ui.set({ kind: "lobby", code: "ABCD" });
    ui.set({ kind: "results", wave: 1, rows: [], online: true, ending: "wiped", endless: false, seed: 1, dawnEndsAtMs: 0 });
    expect(set[0]).toEqual({ kind: "tv", room: card, note: "", button: "" });
    expect(set[1]).toMatchObject({ kind: "results", tv: true });
  });
});

describe("Story 16.2: the lobby store follows a TV's room", () => {
  afterEach(() => {
    lobbyStore.leave();
    vi.unstubAllGlobals();
  });

  it("screen.joined stands in for run.joined: a run phase starts the watching session, and the seat is saved apart from a phone's", async () => {
    const m = new Map<string, string>();
    vi.stubGlobal("sessionStorage", { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) });
    const handlers = new Map<unknown, ((v: unknown) => void)[]>();
    const phases: RunPhase[] = [];
    const fake = {
      roomId: "ABCD",
      reconnectionToken: "ABCD:tok",
      state: { phase: "wave", hostSlot: 0, players: new Map([["p0", fakePlayer(0, { name: "Ana" })]]), tick: 0 },
      send: vi.fn(),
      leave: vi.fn(async () => 4000),
      onMessage: (type: unknown, cb: (v: unknown) => void) => {
        handlers.set(type, [...(handlers.get(type) ?? []), cb]);
        return () => {};
      },
      onStateChange: () => {},
      onLeave: () => {},
    };
    lobbyStore.attach(fake as unknown as RunConnection, { screen: true, watch: () => () => {}, onLost: () => {}, onPhase: (p) => void phases.push(p) });
    await Promise.resolve();
    expect(phases).toEqual([]);
    handlers.get(S2C.SCREEN_JOINED)?.forEach((f) => f({ tickRateHz: 20 }));
    await Promise.resolve();
    expect(phases).toEqual(["wave"]);
    expect(lobbyStore.joinedInfo()).toEqual({ playerId: SCREEN_PLAYER_ID, slot: NET_NONE, tickRateHz: 20 });
    expect(lobbyStore.get().localPlayerId).toBe(SCREEN_PLAYER_ID);
    expect(tvSeatStore.load()).toEqual({ roomId: "ABCD", token: "ABCD:tok", name: "TV" });
    expect(seatStore.load()).toBeNull();
    expect(handlers.has(BYTES.INPUT_FORWARDED)).toBe(true); // the SDK warns about a message nobody listens to
  });
});

describe("Story 16.2 review L6: one automatic reload for a new version", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("once, again only after a room opened, and never when it can't be remembered", () => {
    const m = new Map<string, string>();
    vi.stubGlobal("sessionStorage", { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) });
    expect([tvReloadStore.take(), tvReloadStore.take()]).toEqual([true, false]);
    tvReloadStore.clear();
    expect(tvReloadStore.take("your run is saved")).toBe(true);
    expect(tvReloadStore.note()).toBe("your run is saved"); // Story 16.8: said on the reloaded page
    expect(tvReloadStore.take()).toBe(false);
    vi.stubGlobal("sessionStorage", undefined);
    expect(tvReloadStore.take()).toBe(false);
    expect(() => tvReloadStore.clear()).not.toThrow();
  });
});
