import { describe, expect, it } from "vitest";
import { NET_EVENT_KIND, PLACEHOLDER_MAP, S2C, addBuildingAt, createWorld, lightsOf, loadBalance, type SimEvent, type SimEventsFlushed } from "@topdown/shared";
import { PowerMirror } from "../net/mirrorPower";
import { NetSession } from "../net/session";
import { FakeRoom, fakePlayer, fakeState } from "../net/fakeRoom";
import { NetSimHost, RENDER_DELAY_TICKS } from "./NetSimHost";

/** Story 15.6: a machine that a Lineman switched off goes dark on the phone when the drawn horde gets there, not when the state lands. */
const balance = loadBalance();
const DELAY = RENDER_DELAY_TICKS;

function setup(offAtJoin = false) {
  const room = new FakeRoom(fakeState([fakePlayer(0, { x: 10, y: 10 }), fakePlayer(1, { x: 20, y: 10 })]));
  room.state.phase = "wave";
  let now = 0;
  const session = new NetSession(room, { playerId: "p1", slot: 1, tickRateHz: 20 }, () => {});
  const host = new NetSimHost({ balance, session, now: () => now, map: PLACEHOLDER_MAP });
  const b = (type: string, gx: number) => ({ type, owner: "p0", gx, gy: 10, rot: 0, hp: 150, trap: 0, off: offAtJoin });
  room.state.buildings.set("4", b("floodlight", 30));
  room.state.buildings.set("5", b("auto_turret", 34));
  /** The room at `tick`, drawn at once: the render tick is DELAY behind. */
  const at = (tick: number): void => {
    now = 500 + (tick - 10) * 50;
    room.state.tick = tick;
    room.patch();
    host.update(0);
  };
  const say = (off: boolean): void => room.state.buildings.forEach((x) => (x.off = off));
  const dark = (): boolean[] => host.world.buildings.list.map((x) => x.off !== null);
  const lit = (): number => lightsOf(host.world).length;
  at(10);
  return { room, host, at, say, dark, lit };
}

describe("NetSimHost: machines that are off (Story 15.6)", () => {
  it("goes off, and on again, at the render tick: turret and light in the same frame; the buildings' version stays", () => {
    const { host, at, say, dark, lit } = setup();
    for (let t = 11; t < 20; t++) at(t);
    const v = host.world.buildings.version;
    expect([dark(), lit()]).toEqual([[false, false], 1]);
    say(true);
    for (let t = 20; t < 20 + DELAY; t++) {
      at(t);
      expect(host.renderTick).toBeLessThan(20);
      expect([dark(), lit()], `tick ${t}`).toEqual([[false, false], 1]);
    }
    at(20 + DELAY);
    expect(host.renderTick).toBeGreaterThanOrEqual(20);
    expect([dark(), lit()]).toEqual([[true, true], 0]);
    say(false);
    at(40);
    expect(dark()).toEqual([true, true]);
    at(40 + DELAY + 1);
    expect([dark(), lit()]).toEqual([[false, false], 1]);
    expect(host.world.buildings.version).toBe(v);
  });

  it("who joins or comes back while they are off sees them off at once", () => {
    const { dark, lit } = setup(true);
    expect([dark(), lit()]).toEqual([[true, true], 0]);
  });

  it("off and on within the delay (a build phase starts): it shows both, and ends on", () => {
    const { host, at, say, dark } = setup();
    at(20);
    say(true);
    at(21);
    say(false);
    const p = host.world.buildings.powerVersion;
    at(22);
    at(40);
    expect([dark(), host.world.buildings.powerVersion - p]).toEqual([[false, false], 4]);
  });

  it("a machine that is gone while a change waits leaves nothing; a new one with the next id is as the server says", () => {
    const { room, at, say, dark } = setup();
    at(20);
    say(true);
    at(21);
    room.state.buildings.delete("5");
    at(22);
    room.state.buildings.set("6", { type: "auto_turret", owner: "p0", gx: 34, gy: 10, rot: 0, hp: 300, trap: 0, off: false });
    at(40);
    expect(dark()).toEqual([true, false]);
  });

  it("review F6: a machine the World doesn't have yet is shown off once it is there", () => {
    const m = new PowerMirror();
    const w = createWorld({ balance, seed: 1, map: PLACEHOLDER_MAP });
    const said = new Map([["9", { type: "auto_turret", owner: "p0", gx: 30, gy: 10, rot: 0, hp: 150, trap: 0, off: true }]]);
    m.apply(said, w, 10, 10);
    const b = addBuildingAt(w, { id: 9, type: "auto_turret", ownerId: "p0", gx: 30, gy: 10, rot: 0, hp: 150 })!;
    expect(b.off).toBeNull();
    m.apply(said, w, 11, 11);
    expect([b.off !== null, w.buildings.powerVersion]).toEqual([true, 1]);
  });

  it("the flash carries its age, so a woken tab plays no old one", () => {
    const { room, host, at } = setup();
    room.deliver(S2C.SIM_EVENTS_FLUSHED, { tick: 12, events: [[NET_EVENT_KIND.MACHINE_OFF, 5, 3, 1900, 550], [NET_EVENT_KIND.MACHINE_ON, 5, 1900, 550]] } satisfies SimEventsFlushed);
    at(60);
    const got = (host.drainEvents() as SimEvent[]).filter((e) => e.type === "machine.off" || e.type === "machine.on");
    expect(got.map((e) => [e.type, (e as { ageS?: number }).ageS! > 1.5])).toEqual([["machine.off", true], ["machine.on", true]]);
  });
});
