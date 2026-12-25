import { describe, expect, it } from "vitest";
import { PAIR_KIND, PLACEHOLDER_MAP, S2C, encodeNetEvent, loadBalance, zombieNetId, type SimEvent, type SimEventsFlushed } from "@topdown/shared";
import { NetSession } from "../net/session";
import { FakeRoom, fakePlayer, fakeState } from "../net/fakeRoom";
import { NetSimHost, RENDER_DELAY_TICKS } from "./NetSimHost";

/** Story 9.10c review L1: a teammate's throw and swing carry their age, so a woken tab's backlog plays no late throw / rev. */
const balance = loadBalance();

function setup() {
  const room = new FakeRoom(fakeState([fakePlayer(0, { x: 10, y: 10 }), fakePlayer(1, { x: 20, y: 10 })]));
  room.state.phase = "wave";
  let now = 0;
  const session = new NetSession(room, { playerId: "p1", slot: 1, tickRateHz: 20 }, () => {});
  const host = new NetSimHost({ balance, session, now: () => now, map: PLACEHOLDER_MAP });
  now = 500;
  room.state.tick = 10;
  room.patch();
  host.update(0);
  return { room, host, setNow: (ms: number) => (now = ms) };
}
function playTo(room: FakeRoom, host: NetSimHost, setNow: (ms: number) => void, from: number, to: number, drain: boolean): SimEvent[] {
  const out: SimEvent[] = [];
  for (let t = from; t <= to; t++) {
    setNow(500 + (t - 10) * 50);
    room.state.tick = t;
    room.patch();
    if (drain) {
      host.update(0.05);
      out.push(...(host.drainEvents() as SimEvent[]).map((e) => ({ ...e })));
    }
  }
  if (!drain) {
    host.update(0);
    out.push(...(host.drainEvents() as SimEvent[]).map((e) => ({ ...e })));
  }
  return out;
}
const wire = (e: SimEvent) => encodeNetEvent(e, { balance }) as NonNullable<ReturnType<typeof encodeNetEvent>>;
const used: SimEvent = { type: "consumable.used", playerId: "p0", item: 1 };
const bounty: SimEvent = { type: "money.earned", playerId: "p0", amount: 50, reason: "bounty" };
const swung: SimEvent = { type: "melee.swung", playerId: "p0", weapon: "chainsaw", x: 10, y: 10, dirX: 1, dirY: 0, arcDeg: 60, rangeM: 1.5 };
const age = (evs: SimEvent[], type: string) => evs.filter((e) => e.type === type).map((e) => (e as { ageS?: number }).ageS ?? 99);

describe("Story 9.10c review L1: a teammate's consumable.used / melee.swung (Epic 14: and the money of a bounty) carry their age", () => {
  it("live: fresh (within a few ticks); a tab hidden across them wakes with them stale", () => {
    const live = setup();
    live.room.deliver(S2C.SIM_EVENTS_FLUSHED, { tick: 12, events: [wire(used), wire(swung), wire(bounty)] } satisfies SimEventsFlushed);
    const now = playTo(live.room, live.host, live.setNow, 11, 12 + RENDER_DELAY_TICKS + 2, true);
    expect(age(now, "consumable.used")).toHaveLength(1);
    expect(age(now, "consumable.used")[0]).toBeLessThanOrEqual(0.2);
    expect(age(now, "melee.swung")[0]).toBeLessThanOrEqual(0.2);
    expect(age(now, "money.earned")[0]).toBeLessThanOrEqual(0.2);
    const slept = setup();
    slept.room.deliver(S2C.SIM_EVENTS_FLUSHED, { tick: 20, events: [wire(used), wire(swung), wire(bounty)] } satisfies SimEventsFlushed);
    const late = playTo(slept.room, slept.host, slept.setNow, 11, 200 + RENDER_DELAY_TICKS, false);
    expect(age(late, "consumable.used")[0]).toBeGreaterThan(5);
    expect(age(late, "melee.swung")[0]).toBeGreaterThan(5);
    expect(age(late, "money.earned")[0]).toBeGreaterThan(5);
  });

  it("Story 15.3: so do a Looter's three events", () => {
    const looter: SimEvent[] = [
      { type: "looter.stole", zombieId: 3, x: 10, y: 10, amount: 5 },
      { type: "looter.escaped", zombieId: 3, x: 10, y: 10, amount: 5 },
      { type: "looter.returned", zombieId: 3, x: 10, y: 10, amount: 5 },
    ];
    const live = setup();
    live.room.deliver(S2C.SIM_EVENTS_FLUSHED, { tick: 12, events: looter.map(wire) } satisfies SimEventsFlushed);
    const now = playTo(live.room, live.host, live.setNow, 11, 12 + RENDER_DELAY_TICKS + 2, true);
    const slept = setup();
    slept.room.deliver(S2C.SIM_EVENTS_FLUSHED, { tick: 20, events: looter.map(wire) } satisfies SimEventsFlushed);
    const late = playTo(slept.room, slept.host, slept.setNow, 11, 200 + RENDER_DELAY_TICKS, false);
    for (const { type } of looter) {
      expect(age(now, type), type).toHaveLength(1);
      expect(age(now, type)[0], type).toBeLessThanOrEqual(0.2);
      expect(age(late, type)[0], type).toBeGreaterThan(5);
      expect(age(late, type)[0], type).toBeLessThan(99);
    }
  });

  it("Story 15.8: so does a hit of the line; and the host's World has the room's pair by slot and generation, until the room has none", () => {
    const swept: SimEvent = { type: "chained.swept", playerId: "p0", x: 10, y: 10, dirX: 1, dirY: 0 };
    const live = setup();
    live.room.deliver(S2C.SIM_EVENTS_FLUSHED, { tick: 12, events: [wire(swept)] } satisfies SimEventsFlushed);
    const now = playTo(live.room, live.host, live.setNow, 11, 12 + RENDER_DELAY_TICKS + 2, true);
    expect(age(now, "chained.swept")).toHaveLength(1);
    expect(age(now, "chained.swept")[0]).toBeLessThanOrEqual(0.2);
    const slept = setup();
    slept.room.deliver(S2C.SIM_EVENTS_FLUSHED, { tick: 20, events: [wire(swept)] } satisfies SimEventsFlushed);
    const late = playTo(slept.room, slept.host, slept.setNow, 11, 200 + RENDER_DELAY_TICKS, false);
    expect(age(late, "chained.swept")[0]).toBeGreaterThan(5);
    expect(age(late, "chained.swept")[0]).toBeLessThan(99);

    const c = (): number[] => [live.host.world.chained.a, live.host.world.chained.genA, live.host.world.chained.b, live.host.world.chained.genB];
    expect([c()[0], c()[2]]).toEqual([-1, -1]);
    Object.assign(live.room.state.cast!, { pairKind: PAIR_KIND.ROPE, pairA: zombieNetId(7, 200), pairB: zombieNetId(255, 255) });
    playTo(live.room, live.host, live.setNow, 20, 21, true);
    expect(c()).toEqual([7, 200, 255, 255]);
    Object.assign(live.room.state.cast!, { pairKind: PAIR_KIND.NONE });
    playTo(live.room, live.host, live.setNow, 22, 23, true);
    expect([c()[0], c()[2]]).toEqual([-1, -1]);
  });
});
