import { describe, expect, it } from "vitest";
import { GRAB, NEUTRAL_INPUT, PLACEHOLDER_MAP, VIEW_TICK_SCALE, isGrabbed, loadBalance } from "@topdown/shared";
import { NetSession } from "../net/session";
import { FakeRoom, fakePlayer, fakeState } from "../net/fakeRoom";
import { NetSimHost } from "./NetSimHost";

/** Story 15.7: a Grabber's hold on a phone: mine as I play it (at the tick I see), a friend's at the tick the horde is drawn at. */
const balance = loadBalance();
/** Held from the south, facing north: it may aim within 60° of straight up. */
const wire = (phase: number, tick: number, end: number): string => `${phase},4,10000,10900,0,-127,${tick},${end},0,${phase === GRAB.HELD ? -127 : 0}`;

function setup(grabMe: (tick: number) => string, grabFriend: (tick: number) => string = () => "") {
  const players = [fakePlayer(0, { x: 10, y: 10, weapon1: "smg", ammo1: 30 }), fakePlayer(1, { x: 20, y: 10 })];
  const room = new FakeRoom(fakeState(players));
  room.state.phase = "wave";
  let now = 0;
  const session = new NetSession(room, { playerId: "p0", slot: 0, tickRateHz: 20 }, () => {});
  const host = new NetSimHost({ balance, session, now: () => now, map: PLACEHOLDER_MAP });
  const me = room.state.players.get("p0")!;
  const friend = room.state.players.get("p1")!;
  /** Three frames a tick; the server has applied each input at once, standing still. `until`: patches stop there (a stalled line). */
  const play = (from: number, to: number, input = {}, each: (tick: number) => void = () => {}, until = Infinity): void => {
    for (let t = from; t <= to; t++) {
      now = t * 50;
      if (t <= until) {
        room.state.tick = t;
        Object.assign(me, { grab: grabMe(t), ackSeq: room.inputsSent().at(-1)?.seq ?? 0 });
        Object.assign(friend, { grab: grabFriend(t) });
        room.patch();
      }
      for (let f = 0; f < 3; f++) {
        now = t * 50 + (f * 50) / 3;
        host.setLocalInput({ ...NEUTRAL_INPUT, ...input });
        host.update(1 / 60);
        each(t);
      }
    }
  };
  return { room, host, play };
}
const held = (host: NetSimHost, id: string): boolean => isGrabbed(host.world.players.get(id)!);

describe("NetSimHost: a Grabber's hold (Story 15.7)", () => {
  it("mine begins and ends on the input whose view has got there, not when the state says so; a friend's shows with the horde", () => {
    const { room, host, play } = setup((t) => (t < 40 ? "" : wire(GRAB.OFFERED, 40, 60)), (t) => (t < 40 ? "" : t < 60 ? wire(GRAB.HELD, 40, 60) : ""));
    const mine: number[] = [];
    const theirs: number[] = [];
    play(10, 58, {}, () => {
      const view = (room.inputsSent().at(-1)?.viewTick ?? -1) / VIEW_TICK_SCALE;
      if (held(host, "p0")) mine.push(view);
      if (held(host, "p1")) theirs.push(host.renderTick);
    });
    expect(mine.length).toBeGreaterThan(10);
    expect(mine[0]).toBeGreaterThanOrEqual(44); // T + 0.2 s
    expect(mine[0]).toBeLessThan(45.5);
    expect(theirs[0]).toBeGreaterThanOrEqual(40);
    expect(theirs[0]).toBeLessThan(41.5);
  });

  it("the view an input tells never passes the newest state, also while the line stalls", () => {
    const { room, play } = setup(() => "");
    play(10, 60);
    const before = room.inputsSent().length;
    play(61, 72, {}, () => {}, 60);
    const views = room.inputsSent().slice(before).map((i) => i.viewTick / VIEW_TICK_SCALE);
    expect(views.length).toBeGreaterThan(8);
    expect(Math.max(...views)).toBe(60); // it got there, and waited
  });

  it("held, I don't walk or swap, and my shots go within the fan; free, I do all of it", () => {
    for (const grabbed of [true, false]) {
      const { host, play } = setup((t) => (grabbed && t >= 12 ? wire(GRAB.HELD, 5, 5000) : ""));
      play(10, 30);
      expect(held(host, "p0")).toBe(grabbed);
      const at = { x: host.world.players.get("p0")!.x };
      host.drainEvents();
      const dirs: number[] = [];
      const guns = new Set<string>();
      play(31, 31, { swap: true }, () => {}, 30); // no patches from here on: only what I play myself
      play(32, 60, { moveX: 1, aimX: 0.1, aimY: 1, fire: true }, () => {
        for (const e of host.drainEvents()) if (e.type === "weapon.fired" && e.playerId === "p0") {
          dirs.push(Math.atan2(e.dirY, e.dirX));
          guns.add(e.weapon);
        }
      }, 30);
      expect([...guns]).toEqual([grabbed ? "pistol" : "smg"]);
      expect(host.world.players.get("p0")!.x > at.x + 0.5).toBe(!grabbed);
      expect(dirs.length).toBeGreaterThan(1);
      const spread = 0.35;
      // aimed down, a little right (+84°); held, the nearest edge of the fan is 60° right of straight up (−30°)
      for (const d of dirs) expect(Math.abs(d - (grabbed ? -Math.PI / 6 : Math.atan2(1, 0.1)))).toBeLessThan(spread);
    }
  });
});
