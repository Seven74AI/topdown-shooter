import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeRoom, fakePlayer, fakeState } from "../net/fakeRoom";
import { NetSession } from "../net/session";
import { uiStore, type UiScreen } from "../ui/uiState";
import { voteStore } from "../ui/voteModel";
import { controllerRun, controllerUi } from "./controllerRun";

const results: UiScreen = { kind: "results", wave: 10, rows: [], online: true, ending: "extracted", endless: false, seed: 1, dawnEndsAtMs: 9999 };
const session = {} as NetSession;

describe("controllerUi: the online flow in a TV room and in any other", () => {
  const setup = (controller: boolean) => {
    const ui = { set: vi.fn(), request: vi.fn() };
    const run = { active: false, start: vi.fn(() => void (run.active = true)), stop: vi.fn(() => void (run.active = false)) };
    return { ui, run, out: controllerUi(ui, () => controller, run) };
  };

  it("AC 12: a normal room's screens and requests pass through untouched", () => {
    const { ui, run, out } = setup(false);
    out.request("startOnline", session);
    out.request("backToLobby");
    out.set(results);
    expect(ui.request.mock.calls).toEqual([["startOnline", session], ["backToLobby"]]);
    expect(ui.set.mock.calls[0]![0]).toBe(results);
    expect(run.start).not.toHaveBeenCalled();
    expect(run.stop).not.toHaveBeenCalled();
  });

  it("a TV room: the controller starts and stops instead of the Game scene, and Results come without the dawn", () => {
    const { ui, run, out } = setup(true);
    out.request("startOnline", session);
    out.set(results);
    out.request("backToLobby");
    out.set({ kind: "lobby", code: "ABCD" });
    expect(run.start).toHaveBeenCalledWith(session);
    expect(run.stop).toHaveBeenCalledTimes(1);
    expect(ui.request).not.toHaveBeenCalled();
    expect(ui.set.mock.calls.map((c) => c[0])).toEqual([{ ...results, dawnEndsAtMs: 0 }, { kind: "lobby", code: "ABCD" }]);
  });
});

describe("controllerRun", () => {
  const picture = { sleep: vi.fn(), wake: vi.fn() };
  let frame: FrameRequestCallback | null = null;
  beforeEach(() => {
    vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => ((frame = f), 1));
    vi.stubGlobal("cancelAnimationFrame", () => (frame = null));
    vi.stubGlobal("document", { hidden: false, documentElement: { style: { setProperty: () => {} } }, addEventListener: () => {}, removeEventListener: () => {} });
    controllerRun.picture = picture;
    picture.sleep.mockClear();
    picture.wake.mockClear();
  });
  afterEach(() => {
    controllerRun.stop();
    vi.unstubAllGlobals();
    uiStore.set({ kind: "start" });
  });
  const start = () => {
    const room = new FakeRoom(fakeState([fakePlayer(0), fakePlayer(1)]));
    controllerRun.start(new NetSession(room, { playerId: "p1", slot: 1, tickRateHz: 20 }, () => room.leave()));
    return room;
  };
  const frames = (n: number, from = performance.now()) => {
    for (let i = 1; i <= n; i++) frame?.(from + i * 20);
  };

  it("shows itself, plays, and Leave game leaves the room once and goes to the start screen", () => {
    const room = start();
    expect(uiStore.get()).toEqual({ kind: "playing", menu: "closed", online: true });
    expect(picture.sleep).toHaveBeenCalledTimes(1);
    frames(20);
    expect(room.inputsSent().length).toBeGreaterThan(5);
    expect(controllerRun.get()?.view.hp).toBe(100);
    uiStore.request("menu", "toggle");
    expect(uiStore.get()).toMatchObject({ kind: "playing", menu: "open" });
    uiStore.request("menu", "leave");
    uiStore.request("menu", "confirm");
    expect(uiStore.get().kind).toBe("start");
    expect(room.left).toBe(1);
    expect(controllerRun.active).toBe(false);
    expect(picture.wake).toHaveBeenCalledTimes(1);
    expect(frame).toBeNull();
  });

  it("a lost room stops it and keeps the screen the loss chose", () => {
    start();
    uiStore.set({ kind: "start", error: "gone" });
    uiStore.request("leaveRun", "gone");
    expect(uiStore.get()).toEqual({ kind: "start", error: "gone" });
    expect(controllerRun.active).toBe(false);
  });

  it("a seat that came back (a new session) replaces the old one", () => {
    const old = start();
    const next = start();
    expect(old.left).toBe(1);
    expect(old.stateListeners.size).toBe(0);
    frames(20);
    expect(next.inputsSent().length).toBeGreaterThan(5);
    expect(old.inputsSent()).toEqual([]);
    expect(uiStore.get().kind).toBe("playing");
  });

  it("review L2: the vote's panel doesn't stay open under Results", () => {
    const room = start();
    Object.assign(room.state, { phase: "vote", voteTicksLeft: 200 });
    frames(5);
    expect(voteStore.get().open).toBe(true);
    uiStore.set(results);
    frames(2);
    expect(voteStore.get().open).toBe(false);
  });

  it("sends nothing on Results", () => {
    const room = start();
    uiStore.set(results);
    frames(30);
    expect(room.inputsSent()).toEqual([]);
  });
});
