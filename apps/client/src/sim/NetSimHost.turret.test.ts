import { describe, expect, it } from "vitest";
import { BYTES, HORDE_MAX_FRAME_BYTES, NET_EVENT_KIND, PLACEHOLDER_MAP, S2C, beginSmartTurrets, loadBalance, quantizeHeading, smartTarget, turretStats, writeHordeHeader, writeHordeRecord, hordeFrameBytes, packTypeState, zombieNetId, ZOMBIE_STATE, type Building, type SimEvent, type SimEventsFlushed } from "@topdown/shared";
import { NetSession } from "../net/session";
import { FakeRoom, fakePlayer, fakeState } from "../net/fakeRoom";
import { NetSimHost, RENDER_DELAY_TICKS } from "./NetSimHost";

/** Story 3.6: a turret's shot from `turret.fired` (id + heading): muzzle at the mirror building, aim turned, a cosmetic shot. */
const balance = loadBalance();
const T = balance.buildings.types["auto_turret"]?.turret as { muzzleM: number; projectileSpeedMps: number };

function setup() {
  const room = new FakeRoom(fakeState([fakePlayer(0, { x: 10, y: 10 }), fakePlayer(1, { x: 20, y: 10 })]));
  room.state.phase = "wave";
  let now = 0;
  const session = new NetSession(room, { playerId: "p1", slot: 1, tickRateHz: 20 }, () => {});
  // Story 4.2: the open street (on Downtown (15.5, 5.5) is inside the apartments, whose walls stop the shot).
  const host = new NetSimHost({ balance, session, now: () => now, map: PLACEHOLDER_MAP });
  // A turret with its min corner at (15, 5): centre (15.5, 5.5). Owned by p0 (not me).
  room.state.buildings.set("4", { type: "auto_turret", owner: "p0", gx: 30, gy: 10, rot: 0, hp: 300, trap: 0 });
  now = 500;
  room.state.tick = 10;
  room.patch();
  host.update(0);
  return { room, host, setNow: (ms: number) => (now = ms) };
}

describe("NetSimHost turret shots (Story 3.6)", () => {
  it("turret.fired at the render tick: muzzle from the building, its aim turned, a cosmetic projectile tagged with it", () => {
    const { room, host, setNow } = setup();
    const b = host.world.buildings.list[0];
    expect(b?.type).toBe("auto_turret");
    expect([b?.aimX, b?.aimY]).toEqual([1, 0]);
    room.deliver(S2C.SIM_EVENTS_FLUSHED, { tick: 11, events: [[NET_EVENT_KIND.TURRET_FIRED, 4, quantizeHeading(0, 1)]] } satisfies SimEventsFlushed);
    setNow(500 + (11 + RENDER_DELAY_TICKS) * 50);
    host.update(0);
    const events = host.drainEvents() as SimEvent[];
    const shot = events.find((e) => e.type === "turret.fired");
    expect(shot).toMatchObject({ buildingId: 4 });
    if (shot?.type !== "turret.fired") return;
    expect(shot.x).toBeCloseTo(15.5, 6);
    expect(shot.y).toBeCloseTo(5.5 + T.muzzleM, 6);
    expect(b?.aimX).toBeCloseTo(0, 6);
    expect(b?.aimY).toBeCloseTo(1, 6);
    const pool = host.world.projectiles;
    expect(pool.aliveCount).toBe(1);
    const id = pool.aliveIds[0] as number;
    expect(pool.building[id]).toBe(4);
    expect(pool.owner[id]).toBeNull(); // never "mine": the reversed-hit check ignores it
    expect(pool.speedMps[id]).toBe(T.projectileSpeedMps);
    host.update(0.1);
    expect(pool.y[id]).toBeGreaterThan(shot.y); // it flies
  });

  it("Story 14.6: tier from the state, direction and the tick of a new target from the shots; also from a stale one", () => {
    const { room, host, setNow } = setup();
    const b = host.world.buildings.list[0]!;
    room.state.buildings.get("4")!.type = "smart_turret"; // upgraded: same record
    room.patch();
    host.update(0);
    expect([b.type, b.maxHp, b.targetTick]).toEqual(["smart_turret", 300, -1]);
    const at = (tick: number): void => {
      setNow(500 + (tick - 10 + RENDER_DELAY_TICKS) * 50);
      room.state.tick = tick + RENDER_DELAY_TICKS;
      room.patch();
      host.update(0);
      host.drainEvents();
    };
    const T23 = NET_EVENT_KIND.TURRET_FIRED;
    room.deliver(S2C.SIM_EVENTS_FLUSHED, { tick: 12, events: [[T23, 4, quantizeHeading(0, 1), 1]] } satisfies SimEventsFlushed);
    room.deliver(S2C.SIM_EVENTS_FLUSHED, { tick: 16, events: [[T23, 4, quantizeHeading(0, 1)]] } satisfies SimEventsFlushed);
    at(17);
    expect(b.targetTick).toBe(12);
    expect(b.aimY).toBeCloseTo(1, 6);
    expect(host.renderTick - b.targetTick).toBeGreaterThanOrEqual(4);
    room.deliver(S2C.SIM_EVENTS_FLUSHED, { tick: 20, events: [[T23, 4, quantizeHeading(-1, 0), 1]] } satisfies SimEventsFlushed);
    at(60); // a hidden tab: 40 ticks late, nothing is drawn
    expect([b.targetTick, Math.round(b.aimX)]).toEqual([20, -1]);
  });

  it("Story 14.6 review M1: a Smart turret's camera finds a zombie before any shot flies; no Smart turret or no wave: no work", () => {
    const { room, host, setNow } = setup();
    const w = host.world;
    const b = w.buildings.list[0] as Building;
    const cosmetics = (host as unknown as { cosmetics: { ensureGrid(): void } }).cosmetics;
    const own = cosmetics.ensureGrid.bind(cosmetics);
    let calls = 0;
    cosmetics.ensureGrid = () => { calls++; own(); };
    const scratch = new Uint8Array(HORDE_MAX_FRAME_BYTES);
    const view = new DataView(scratch.buffer);
    let tick = 10;
    /** One tick of the room with the zombie 2 m from the turret, moving; the calls that update made. */
    const next = (): number => {
      tick++;
      setNow(500 + (tick - 10) * 50);
      writeHordeHeader(view, tick, 1);
      writeHordeRecord(view, 0, zombieNetId(3, 1), 17.5 + tick * 0.01, 5.5, 0, packTypeState(0, ZOMBIE_STATE.CHASE));
      room.deliver(BYTES.HORDE_FRAME, scratch.slice(0, hordeFrameBytes(1)));
      room.state.tick = tick;
      room.patch();
      calls = 0;
      host.update(0.05);
      return calls;
    };
    for (let i = 0; i < 6; i++) expect(next()).toBe(0);
    room.state.buildings.get("4")!.type = "smart_turret";
    next(); // the mirror hears of the upgrade
    expect(next()).toBe(1);
    expect([w.zombies.aliveCount, w.projectiles.aliveCount]).toEqual([1, 0]);
    const t = turretStats(balance, "smart_turret")!;
    beginSmartTurrets(w);
    expect(smartTarget(w, b, t, t.smart!, 15.5, 5.5, 0.05)).toBe(3);
    room.state.phase = "build";
    next();
    expect(next()).toBe(0);
  });

  it("Story 14.6 review L4: upgrades, repairs and losses carry their age, so a woken tab doesn't play old ones", () => {
    const { room, host, setNow } = setup();
    const K = NET_EVENT_KIND;
    const smart = Object.keys(balance.buildings.types).indexOf("smart_turret");
    room.deliver(S2C.SIM_EVENTS_FLUSHED, { tick: 12, events: [[K.BUILDING_UPGRADED, 4, 0, 10, smart, 1550, 550], [K.BUILDING_REPAIRED, 4, 0, 10, 1550, 550], [K.BUILDING_DESTROYED, 4, smart, 0, 30, 10, 0]] } satisfies SimEventsFlushed);
    setNow(500 + (42 - 10 + RENDER_DELAY_TICKS) * 50);
    room.state.tick = 42 + RENDER_DELAY_TICKS;
    room.patch();
    host.update(0);
    const ages = host.drainEvents().filter((e) => e.type === "building.upgraded" || e.type === "building.repaired" || e.type === "building.destroyed").map((e) => e.ageS);
    expect(ages.length).toBe(3);
    for (const a of ages) expect(a).toBeCloseTo((host.renderTick - 12) * 0.05, 6);
    expect(ages[0]).toBeGreaterThan(0.5);
  });

  it("a turret.fired for a building the mirror doesn't have draws nothing (x/y stay NaN)", () => {
    const { room, host, setNow } = setup();
    room.deliver(S2C.SIM_EVENTS_FLUSHED, { tick: 11, events: [[NET_EVENT_KIND.TURRET_FIRED, 99, 0]] } satisfies SimEventsFlushed);
    setNow(500 + (11 + RENDER_DELAY_TICKS) * 50);
    host.update(0);
    const shot = host.drainEvents().find((e) => e.type === "turret.fired");
    expect(shot?.type === "turret.fired" && Number.isNaN(shot.x)).toBe(true);
    expect(host.world.projectiles.aliveCount).toBe(0);
  });

  it("review L1: after a backlog, turret and teammates' shots older than the render tick − 10 are dropped (aim still turns), newer ones play", () => {
    const { room, host, setNow } = setup();
    room.deliver(S2C.SIM_EVENTS_FLUSHED, {
      tick: 11,
      events: [
        [NET_EVENT_KIND.TURRET_FIRED, 4, quantizeHeading(0, 1)],
        [NET_EVENT_KIND.WEAPON_FIRED, 0, 0, 1000, 500, 0], // p0's (a teammate's) shot
        [NET_EVENT_KIND.WAVE_RUSH_STARTED, 5],
      ],
    } satisfies SimEventsFlushed);
    room.deliver(S2C.SIM_EVENTS_FLUSHED, {
      tick: 28,
      events: [
        [NET_EVENT_KIND.TURRET_FIRED, 4, quantizeHeading(-1, 0)],
        [NET_EVENT_KIND.WEAPON_FIRED, 0, 0, 1000, 500, 0],
      ],
    } satisfies SimEventsFlushed);
    for (let t = 11; t <= 30 + RENDER_DELAY_TICKS; t++) {
      setNow(500 + (t - 10) * 50); // the server keeps ticking (a hidden tab: nothing drained)
      room.state.tick = t;
      room.patch();
    }
    setNow(500 + (30 + RENDER_DELAY_TICKS - 10) * 50); // render tick 30: tick 11 is stale, 28 is not
    host.update(0);
    expect(host.renderTick).toBeCloseTo(30, 0);
    const types = host.drainEvents().map((e) => e.type);
    expect(types).toEqual(["wave.rush_started", "turret.fired", "weapon.fired"]);
    expect(host.world.projectiles.aliveCount).toBe(2); // one turret shot + one teammate shot, from tick 28
    const b = host.world.buildings.list[0];
    expect(b?.aimX).toBeCloseTo(-1, 6);
  });
});
