import { C2S, NET_EVENT_KIND, S2C, consumableIndex, loadBalance, type PlayerInput } from "@topdown/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { STICK_RADIUS_CSS_PX, TouchSticks } from "../input/TouchSticks";
import { InputRouter, type MutablePlayerInput } from "../input/InputRouter";
import { NEUTRAL_INPUT } from "@topdown/shared";
import { DevThrottle } from "../net/devThrottle";
import { FakeRoom, fakePlayer, fakeState, type FakePlayer, type FakeState } from "../net/fakeRoom";
import { NetSession } from "../net/session";
import { NetSimHost } from "../sim/NetSimHost";
import { voteStore } from "../ui/voteModel";
import { ControllerGame, type ControllerScreenState } from "./ControllerGame";
import { ControllerHost } from "./ControllerHost";
import type { ControllerButton } from "./controllerLayout";
import { buttonRect } from "./controllerLayout";

const W = 844;
const H = 390;
const NO_INSETS = { top: 0, right: 0, bottom: 0, left: 0 };
const balance = loadBalance();
const FRAME = 1000 / 60;

class Rig {
  readonly room: FakeRoom;
  readonly me: FakePlayer;
  readonly host: ControllerHost;
  readonly game: ControllerGame;
  readonly onMenu = vi.fn();
  readonly onBossTarget = vi.fn();
  screen: ControllerScreenState | null = null;
  now = 1000;
  up = true;
  menu = false;
  throttle: DevThrottle | null = null;

  constructor(over: Partial<FakePlayer> = {}, state: Partial<FakeState> = {}, lagMs = 0) {
    this.me = fakePlayer(1, { weapon1: "smg", ammo1: 20, level1: 2, ...over });
    this.room = new FakeRoom(Object.assign(fakeState([fakePlayer(0), this.me]), { wave: 3, remaining: 14 }, state));
    if (lagMs > 0) this.throttle = new DevThrottle(this.room, { lagMs, jitterMs: 0, now: () => this.now });
    const session = new NetSession(this.throttle ?? this.room, { playerId: "p1", slot: 1, tickRateHz: 20, controller: true } as never, () => this.room.leave());
    this.host = new ControllerHost({ session, now: () => this.now, linkUp: () => this.up, onBossTarget: this.onBossTarget });
    this.game = new ControllerGame(this.host, balance, this.onMenu);
    this.game.resize(W, H, NO_INSETS);
    if (lagMs > 0) this.run(lagMs + 100);
    else this.frames(1);
  }

  get state(): FakeState {
    return this.room.state;
  }

  frames(n: number, onFrame?: () => void): void {
    for (let i = 0; i < n; i++) {
      this.now += FRAME;
      const tick = Math.floor(this.now / 50);
      if (tick !== this.state.tick) {
        this.state.tick = tick;
        this.room.patch();
      }
      this.throttle?.pump(this.now);
      this.screen = this.game.frame(this.now, FRAME / 1000, this.menu, this.up) ?? this.screen;
      onFrame?.();
    }
  }

  run(ms: number): void {
    this.frames(Math.ceil(ms / FRAME));
  }

  sent(): PlayerInput[] {
    return this.room.inputsSent();
  }

  last(): PlayerInput {
    return this.sent().at(-1)!;
  }

  /** A finger taps a shown button. */
  tap(id: ControllerButton, finger = 9): void {
    if (!this.screen!.shown[id]) throw new Error(`${id} isn't shown`);
    const r = buttonRect(this.screen!.layout, id);
    this.game.pointerDown(finger, r.x + r.w / 2, r.y + r.h / 2);
    this.game.pointerUp(finger);
  }
}
afterEach(() => voteStore.handle(null));

describe("the sticks (AC 3): what a controller sends is what the phone game sends", () => {
  /** The phone game's own path: canvas pixels at DPR 2, then the router's build and `NetSimHost`'s steps. */
  function phoneGame(over: Partial<FakePlayer>, move: [number, number, number, number] | null, aim: [number, number, number, number] | null): PlayerInput {
    const dpr = 2;
    const room = new FakeRoom(fakeState([fakePlayer(0), fakePlayer(1, over)]));
    const session = new NetSession(room, { playerId: "p1", slot: 1, tickRateHz: 20 }, () => {});
    const host = new NetSimHost({ balance, session, now: () => 1000 });
    const router = new InputRouter(new TouchSticks(STICK_RADIUS_CSS_PX * dpr, balance.controls.moveDeadZone, balance.controls.aimDeadZone));
    const put = (id: number, t: [number, number, number, number] | null): void => {
      if (!t) return;
      router.pointerDown(id, t[0] * dpr, t[1] * dpr, true, 0, false, W * dpr);
      router.pointerMove(id, t[2] * dpr, t[3] * dpr, true, false);
    };
    put(1, move);
    put(2, aim);
    const out = router.build({ ...NEUTRAL_INPUT } as MutablePlayerInput, false, 0, 0, NaN, NaN);
    host.setLocalInput(out as PlayerInput);
    host.update(0.05);
    const sent = room.inputsSent().at(-1)!;
    host.dispose();
    return sent;
  }
  const play = (i: PlayerInput) => ({ moveX: i.moveX, moveY: i.moveY, aimX: i.aimX, aimY: i.aimY, fire: i.fire, isMouse: i.isMouse });

  it("over a sweep of both sticks' positions, and with no view tick", () => {
    let fired = 0;
    let moved = 0;
    for (let i = 0; i < 160; i++) {
      const a = (i / 160) * Math.PI * 2 * 7;
      const d = (i % 16) * 6; // 0 to 90 px: past the 60 px ring too
      const move: [number, number, number, number] = [110, 280, 110 + Math.cos(a) * d, 280 + Math.sin(a) * d];
      const aim: [number, number, number, number] = [730, 270, 730 + Math.cos(a * 1.3) * (90 - d), 270 - Math.sin(a * 1.3) * (90 - d)];
      const rig = new Rig();
      rig.game.pointerDown(1, move[0], move[1]);
      rig.game.pointerMove(1, move[2], move[3]);
      rig.game.pointerDown(2, aim[0], aim[1]);
      rig.game.pointerMove(2, aim[2], aim[3]);
      rig.run(60);
      const sent = rig.last();
      expect(play(sent), `position ${i}`).toEqual(play(phoneGame({}, move, aim)));
      expect(sent.viewTick).toBe(-1);
      if (sent.fire) fired++;
      if (Math.hypot(sent.moveX, sent.moveY) > 0) moved++;
      rig.game.dispose();
    }
    expect(fired).toBeGreaterThan(60);
    expect(fired).toBeLessThan(160);
    expect(moved).toBeGreaterThan(100);
  });

  it("one input per 50 ms, numbered without a gap", () => {
    const rig = new Rig();
    rig.game.pointerDown(1, 100, 280);
    rig.game.pointerMove(1, 160, 280);
    const before = rig.sent().length;
    rig.run(5000);
    const sent = rig.sent();
    expect(sent.length - before).toBeGreaterThanOrEqual(99);
    expect(sent.length - before).toBeLessThanOrEqual(101);
    expect(sent.every((s, i) => s.seq === i + 1)).toBe(true);
  });

  it("two thumbs at once; a thumb that crosses the middle keeps its stick; lifting one leaves the other", () => {
    const rig = new Rig();
    rig.game.pointerDown(1, 380, 280);
    rig.game.pointerDown(2, 470, 280);
    rig.game.pointerMove(1, 480, 280); // over the middle
    rig.game.pointerMove(2, 470, 200);
    rig.run(60);
    expect(rig.last().moveX).toBeCloseTo(1, 1);
    expect(rig.last().aimY).toBeCloseTo(-1, 1);
    expect(rig.last().fire).toBe(true);
    rig.game.pointerUp(1);
    rig.run(60);
    expect(rig.last().moveX).toBe(0);
    expect(rig.last().fire).toBe(true);
    rig.game.pointerUp(2);
    rig.run(60);
    expect(rig.last().fire).toBe(false);
  });

  it("a tap on Swap while both thumbs drag: one swap, both sticks unmoved", () => {
    const rig = new Rig();
    rig.game.pointerDown(1, 100, 280);
    rig.game.pointerMove(1, 100, 220);
    rig.game.pointerDown(2, 740, 280);
    rig.game.pointerMove(2, 800, 280);
    rig.run(200);
    const held = play(rig.last());
    rig.tap("swap", 3);
    rig.run(300);
    expect(rig.sent().filter((s) => s.swap)).toHaveLength(1);
    expect(play(rig.last())).toEqual(held);
    expect(held.fire).toBe(true);
    expect(held.moveY).toBeCloseTo(-1, 1);
  });

  it("the page going away lets go of everything", () => {
    const rig = new Rig();
    rig.game.pointerDown(2, 740, 280);
    rig.game.pointerMove(2, 800, 280);
    rig.run(100);
    expect(rig.last().fire).toBe(true);
    rig.game.release();
    rig.run(100);
    expect(rig.last().fire).toBe(false);
  });
});

describe("Swap and the consumable (AC 4)", () => {
  for (const lag of [0, 150, 300])
    it(`one press per tap at ${lag} ms`, () => {
      const rig = new Rig({ consumable: consumableIndex(balance, "medkit"), consumableCount: 2, hp: 40 }, {}, lag);
      for (let i = 0; i < 4; i++) {
        rig.tap("swap");
        rig.run(700);
      }
      rig.tap("consumable");
      rig.run(100);
      rig.tap("consumable"); // the answer isn't in: the second tap of a double tap is nothing
      rig.run(100);
      expect(rig.screen!.consumableUsable).toBe(false);
      rig.me.consumableCount = 1; // the server used it
      rig.run(lag + 700);
      expect(rig.screen!.view.consumable).toEqual({ name: "Medkit", count: 1 });
      rig.tap("consumable");
      rig.run(lag + 300);
      const sent = rig.sent();
      expect(sent.filter((s) => s.swap)).toHaveLength(4);
      expect(sent.filter((s) => s.consumable)).toHaveLength(2);
      expect(sent.length).toBeGreaterThan(50);
    });

  it("a medkit at full health sends nothing; a grenade carries its throw and holds fire that step", () => {
    const full = new Rig({ consumable: consumableIndex(balance, "medkit"), consumableCount: 1 });
    full.tap("consumable");
    full.run(300);
    expect(full.sent().some((s) => s.consumable)).toBe(false);
    const rig = new Rig({ consumable: consumableIndex(balance, "grenades"), consumableCount: 3 });
    rig.game.pointerDown(2, 740, 280);
    rig.game.pointerMove(2, 770, 280); // half way: half the range
    rig.run(100);
    expect(rig.last().fire).toBe(true);
    rig.tap("consumable");
    rig.run(200);
    const thrown = rig.sent().filter((s) => s.consumable);
    expect(thrown).toHaveLength(1);
    expect(thrown[0]!.fire).toBe(false);
    expect(Math.hypot(thrown[0]!.aimX, thrown[0]!.aimY)).toBeLessThan(0.95);
  });

  it("no Swap with one weapon, no consumable without one", () => {
    const rig = new Rig({ weapon1: "" });
    expect(rig.screen!.shown.swap).toBe(false);
    expect(rig.screen!.shown.consumable).toBe(false);
    rig.game.press("swap");
    rig.run(100);
    expect(rig.sent().some((s) => s.swap)).toBe(false);
  });
});

describe("review of Story 16.3", () => {
  const medkit = { consumable: consumableIndex(balance, "medkit"), consumableCount: 2, hp: 40 };
  /** Where button `id` is now, touched there later whatever is there by then. */
  const spot = (rig: Rig, id: ControllerButton) => {
    const r = buttonRect(rig.screen!.layout, id);
    return () => {
      rig.game.pointerDown(9, r.x + r.w / 2, r.y + r.h / 2);
      rig.run(60);
      rig.game.pointerUp(9);
    };
  };

  it("M1: a second tap on Ready as the wave starts uses no item, swaps nothing and fires nothing", () => {
    for (const late of [0, 50, 150, 300, 600]) {
      const rig = new Rig(medkit, { phase: "build", buildTicksLeft: 200 });
      const again = spot(rig, "ready");
      rig.tap("ready");
      rig.run(100);
      rig.state.phase = "wave";
      rig.run(late);
      const n = rig.sent().length;
      again();
      rig.run(300);
      const sent = rig.sent().slice(n);
      expect(sent.length).toBeGreaterThan(4);
      expect(sent.some((s) => s.consumable || s.swap || s.fire), `${late} ms`).toBe(false);
      expect(rig.room.sentOf(C2S.BUILD_SET_READY)).toEqual([{ ready: true }]);
    }
  });

  it("M1, smoke test (the layout test keeps the places apart): a second tap on the item or Swap as the wave ends sends no Ready", () => {
    for (const id of ["consumable", "swap"] as const) {
      const rig = new Rig(medkit);
      const again = spot(rig, id);
      rig.tap(id);
      rig.run(100);
      expect(rig.sent().filter((s) => s[id])).toHaveLength(1);
      rig.state.phase = "build";
      rig.state.buildTicksLeft = 200;
      rig.run(150);
      expect(rig.screen!.shown.ready).toBe(true);
      again();
      rig.run(300);
      expect(rig.room.sentOf(C2S.BUILD_SET_READY)).toEqual([]);
    }
  });

  it("L3: in the vote and the extraction a touch takes no stick; ☰ still answers", () => {
    for (const phase of ["vote", "extract"] as const) {
      const rig = new Rig({}, { phase, voteTicksLeft: 200 });
      rig.game.pointerDown(1, 100, 280);
      rig.game.pointerDown(2, 740, 280);
      expect([rig.game.sticks.move, rig.game.sticks.aim]).toEqual([null, null]);
      rig.tap("menu");
      expect(rig.onMenu).toHaveBeenCalledTimes(1);
    }
    const wave = new Rig();
    wave.game.pointerDown(1, 100, 280);
    expect(wave.game.sticks.move).not.toBeNull();
  });

  it("L5: ping choices open when the vote starts are closed after it, and nothing was pinged", () => {
    const rig = new Rig({}, { voteTicksLeft: 200 });
    rig.tap("ping");
    rig.run(100);
    expect(rig.screen!.shown.ping0).toBe(true);
    rig.state.phase = "vote";
    rig.run(100);
    expect(rig.screen!.shown.ping0).toBe(false);
    rig.state.phase = "build";
    rig.run(100);
    expect([rig.screen!.shown.ping, rig.screen!.shown.ping0]).toEqual([true, false]);
    expect(rig.room.sentOf(C2S.PING_SEND)).toEqual([]);
  });
});

describe("what it says (AC 2, 5, 6)", () => {
  it("my numbers and both weapons", () => {
    const rig = new Rig({ hp: 62, wallet: 340, ammo1: 5, active: 1 });
    const v = rig.screen!.view;
    expect([v.hp, v.maxHp, v.money, v.slot]).toEqual([62, 100, 340, 1]);
    expect(v.weapon).toMatchObject({ name: "SMG", state: "" });
    expect(v.weapon!.ammo).toMatch(/^5 \/ \d+$/);
    expect(v.weapon!.low).toBe(true);
    expect(v.other!.name).toBe("PISTOL");
    expect(v.waveLine).toContain("14");
    expect(v.status.kind).toBe("none");
  });

  it("downed with a countdown, being revived, out, waiting, held by a Grabber, flying out", () => {
    const rig = new Rig();
    const status = (over: Partial<FakePlayer>, phase: FakeState["phase"] = "wave") => {
      Object.assign(rig.me, { status: "alive", waiting: false, grab: "", reviveProgress: 0 }, over);
      rig.state.phase = phase;
      rig.run(100);
      return rig.screen!;
    };
    const downed = status({ status: "downed", downedTicksLeft: 200 });
    expect(downed.view.status).toMatchObject({ kind: "downed", title: "Downed · 10 s" });
    expect([downed.shown.swap, downed.shown.ping, downed.view.active]).toEqual([false, true, false]);
    expect(status({ status: "downed", downedTicksLeft: 200, reviveProgress: 128 }).view.status).toMatchObject({ kind: "revived", title: "Being revived" });
    expect(status({ status: "out" }).view.status).toMatchObject({ kind: "out", line: "Back after this wave" });
    expect(status({ waiting: true }).view.status).toMatchObject({ kind: "waiting", title: "Wave in progress" });
    expect(status({ waiting: true }, "build").view.status).toMatchObject({ kind: "waiting", title: "Joining…" });
    expect(status({ grab: "3,7,120" }).view.status.kind).toBe("held");
    expect(status({ grab: "1,7,120" }).view.status.kind).toBe("none"); // still reaching for me
    expect(status({}, "extract").view.status.kind).toBe("extract");
    expect(status({}).view.status.kind).toBe("none");
  });

  it("Ready between waves: sent once, shown at once, and taken back by a second tap", () => {
    const rig = new Rig({}, { phase: "build", buildTicksLeft: 29 * 20 });
    expect(rig.screen!.view.waveLine).toMatch(/29/);
    expect([rig.screen!.shown.ready, rig.screen!.ready, rig.screen!.readyCount, rig.screen!.view.readyTotal]).toEqual([true, false, 0, 2]);
    rig.tap("ready");
    rig.frames(2);
    expect([rig.screen!.ready, rig.screen!.readyCount]).toEqual([true, 1]);
    rig.me.buildReady = true;
    rig.run(200);
    expect(rig.screen!.readyCount).toBe(1);
    rig.tap("ready");
    rig.run(100);
    expect(rig.room.sentOf(C2S.BUILD_SET_READY)).toEqual([{ ready: true }, { ready: false }]);
    rig.state.phase = "wave";
    rig.run(100);
    expect(rig.screen!.shown.ready).toBe(false);
  });

  it("ping: opens, sends one, cools down, and a touch elsewhere closes it and still gives a stick", () => {
    const rig = new Rig();
    rig.tap("ping");
    rig.frames(1);
    expect(rig.screen!.shown.ping2).toBe(true);
    rig.tap("ping2");
    rig.frames(2);
    expect(rig.room.sentOf(C2S.PING_SEND)).toEqual([{ kind: "big" }]);
    expect([rig.screen!.shown.ping2, rig.screen!.pingCooling]).toEqual([false, true]);
    rig.run(6000);
    rig.tap("ping");
    rig.frames(1);
    rig.game.pointerDown(1, 100, 280);
    rig.game.pointerMove(1, 160, 280);
    rig.run(100);
    expect(rig.screen!.shown.ping2).toBe(false);
    expect(rig.last().moveX).toBeCloseTo(1, 1);
    expect(rig.room.sentOf(C2S.PING_SEND)).toHaveLength(1);
  });

  it("☰ opens the menu; behind it nothing is pressed or held, and standing still is still sent", () => {
    const rig = new Rig();
    rig.game.pointerDown(1, 100, 280);
    rig.game.pointerMove(1, 160, 280);
    rig.run(100);
    rig.tap("menu");
    expect(rig.onMenu).toHaveBeenCalledTimes(1);
    rig.menu = true;
    const n = rig.sent().length;
    rig.run(500);
    expect(rig.sent().length).toBeGreaterThan(n + 7);
    expect(rig.last().moveX).toBe(0);
    expect([rig.screen!.shown.swap, rig.screen!.shown.menu]).toEqual([false, false]);
  });
});

describe("the vote (AC 7)", () => {
  it("shows the panel, sends my choice once, and is silent when I'm down", () => {
    const rig = new Rig({}, { phase: "vote", voteTicksLeft: 200 });
    expect(voteStore.get()).toMatchObject({ open: true, canVote: true });
    expect(Object.entries(rig.screen!.shown).filter(([, on]) => on)).toEqual([["menu", true]]);
    voteStore.tap("extract");
    rig.run(1000);
    expect(rig.room.sentOf(C2S.EVAC_VOTE)[0]).toEqual({ choice: "extract" });
    rig.me.vote = 1;
    const n = rig.room.sentOf(C2S.EVAC_VOTE).length;
    rig.run(2000);
    expect(rig.room.sentOf(C2S.EVAC_VOTE)).toHaveLength(n);
    expect(voteStore.get()).toMatchObject({ mine: 1 });
    rig.state.phase = "build";
    rig.run(100);
    expect(voteStore.get().open).toBe(false);
    const down = new Rig({ status: "out" }, { phase: "vote", voteTicksLeft: 200 });
    voteStore.tap("stay");
    down.run(500);
    expect(down.room.sentOf(C2S.EVAC_VOTE)).toEqual([]);
  });
});

describe("Story 16.8 (AC 4): the film is on the TV", () => {
  it("nothing here asks for a tap, only ☰ stays; an open ping wheel closes", () => {
    const rig = new Rig();
    rig.tap("ping");
    rig.run(100);
    expect(rig.screen!.shown.ping0).toBe(true);
    rig.state.phase = "extract";
    rig.run(100);
    expect(Object.entries(rig.screen!.shown).filter(([, on]) => on)).toEqual([["menu", true]]);
    expect(rig.room.sentOf(C2S.PING_SEND)).toEqual([]);
  });
});

describe("the line (AC 5, 9)", () => {
  it("nothing goes out while the link is down, while I wait, or in the extraction, and no burst after", () => {
    const rig = new Rig();
    const count = (ms: number): number => {
      const n = rig.sent().length;
      rig.run(ms);
      return rig.sent().length - n;
    };
    expect(count(500)).toBeGreaterThan(8);
    rig.up = false;
    expect(count(3000)).toBe(0);
    rig.up = true;
    expect(count(500)).toBeLessThan(12);
    rig.me.waiting = true;
    count(60);
    expect(count(1000)).toBe(0);
    rig.me.waiting = false;
    rig.state.phase = "extract";
    count(60);
    expect(count(1000)).toBe(0);
  });

  it("keeps sending while the room is paused for its TV (a quiet phone would lose its seat)", () => {
    const rig = new Rig({}, { frozen: true });
    const n = rig.sent().length;
    for (let i = 0; i < 60; i++) {
      rig.now += FRAME;
      rig.game.frame(rig.now, FRAME / 1000, false, true);
    }
    expect(rig.sent().length - n).toBeGreaterThan(17);
    expect(rig.screen!.shown.ping).toBe(false);
  });

  it("buzzes when the Behemoth turns on me, not on a teammate and not late; and leaves the room once", () => {
    const rig = new Rig();
    const flush = (tick: number, slot: number) => rig.room.deliver(S2C.SIM_EVENTS_FLUSHED, { tick, events: [[NET_EVENT_KIND.BOSS_TARGET_CHANGED, slot]] });
    flush(rig.state.tick, 0);
    flush(rig.state.tick - 200, 1);
    expect(rig.onBossTarget).not.toHaveBeenCalled();
    flush(rig.state.tick, 1);
    expect(rig.onBossTarget).toHaveBeenCalledTimes(1);
    rig.host.dispose();
    rig.host.dispose();
    expect(rig.room.left).toBe(1);
    expect(rig.room.stateListeners.size).toBe(0);
  });
});

describe("Story 16.6 AC 7: who left, and who is the host now", () => {
  const note = (r: Rig): string => r.screen?.build?.note ?? "";

  it("says it in the wave line's place, in a wave and in a build, one after the other, in the phone game's words", () => {
    for (const phase of ["wave", "build"] as const) {
      const rig = new Rig({}, { phase } as Partial<FakeState>);
      rig.run(500);
      expect(note(rig)).toBe("");
      rig.room.deliver(S2C.PLAYER_LEFT, { playerId: "p0", name: "Ana", reason: "left" });
      rig.state.hostSlot = 1;
      rig.run(300);
      expect(note(rig)).toBe("Ana left");
      rig.run(3000);
      expect(note(rig)).toBe("You are now the host");
      rig.run(3200);
      expect(note(rig)).toBe("");
      rig.game.dispose();
    }
  });

  it("not for my own seat, nor for the host I was from the start; during the vote it waits for its line", () => {
    const rig = new Rig({}, { hostSlot: 1, phase: "vote" } as Partial<FakeState>);
    rig.room.deliver(S2C.PLAYER_LEFT, { playerId: "p1", name: "Me", reason: "left" });
    rig.run(500);
    expect(note(rig)).toBe("");
    rig.room.deliver(S2C.PLAYER_LEFT, { playerId: "p0", name: "Ana", reason: "disconnected" });
    rig.run(5000);
    rig.state.phase = "wave";
    rig.run(300);
    expect(note(rig)).toBe("Ana lost connection");
    rig.game.dispose();
  });
});
