import { describe, expect, it } from "vitest";
import {
  NEUTRAL_INPUT,
  TICK_DT_S,
  addPlayer,
  createWorld,
  decodeNetEvent,
  encodeNetEvent,
  loadBalance,
  setInput,
  startBuild,
  startWave,
  step,
  coneScaleAt,
  molotovConeAt,
  sdMolotovZone,
  type SimEvent,
  type World,
} from "@topdown/shared";
import { MolotovFires, type MolotovZoneDraw } from "./molotovFx";
import { GrenadeFlights } from "./grenadeFx";

/**
 * Story 5.12 (M-A, AC 8): the client's molotov zones are the server's — built from the wire events
 * only (encode → decode, like `sim.events_flushed`), the same cap rule, the same lifetime; a woken
 * tab's stale ignite never shows a ghost fire; a build start clears them.
 */
const balance = loadBalance();

function server(): { world: World; wire: SimEvent[] } {
  const world = createWorld({ balance, seed: 3, systems: { waves: () => {}, zombies: () => {} } });
  for (let i = 0; i < 4; i++) addPlayer(world, `p${i}`, 10 + i * 6, 10);
  startBuild(world);
  startWave(world);
  const wire: SimEvent[] = [];
  world.events.subscribe((e) => {
    const t = encodeNetEvent(e, { balance });
    if (!t) return;
    const d = decodeNetEvent(t, { balance, tick: world.tick + 1 });
    if (d) wire.push(d);
  });
  return { world, wire };
}

const serverIds = (w: World): number[] => {
  const a = w.molotovs.areas;
  const out: number[] = [];
  for (let i = 0; i < a.capacity; i++) if (a.active[i] === 1) out.push(a.id[i] as number);
  return out.sort((x, y) => x - y);
};

describe("MolotovFires: the client holds the server's zones (Story 5.12)", () => {
  it("4 players × 2 molotovs, then 2 more: same live set every tick (cap 8 replaces the oldest), same end tick", () => {
    const { world, wire } = server();
    const fires = new MolotovFires(balance);
    const flights = new GrenadeFlights(balance.combat.explosion.maxLiveRounds, "p0", 1);
    let seq = 1;
    const ids: number[] = [];
    let maxLive = 0;
    let checked = 0;
    for (let t = 0; t < 200; t++) {
      for (let i = 0; i < 4; i++) {
        const p = world.players.get(`p${i}`)!;
        if (t === 0 || t === 12 || (i < 2 && t === 30)) {
          p.consumable = "molotovs";
          p.consumableCount = 2;
          p.consumableCooldownTicks = 0;
        }
        const tap = t === 0 || t === 12 || (i < 2 && t === 30);
        setInput(world, p.id, { ...NEUTRAL_INPUT, seq: seq++, aimX: Math.cos(i + t), aimY: Math.sin(i + t), consumable: tap, isMouse: true });
      }
      step(world, TICK_DT_S);
      const nowS = world.tick * TICK_DT_S;
      for (const e of wire) {
        fires.handle(e, nowS);
        flights.handle(e, nowS);
      }
      wire.length = 0;
      // The server's set after step T is the zones that burn in step T + 1; the client draws a zone for
      // the frames of its damage ticks (lit in step L → shown from tick L + 1 to L + 80): one tick ahead.
      fires.update(nowS + TICK_DT_S);
      expect(fires.ids(ids).sort((a, b) => a - b), `tick ${world.tick}`).toEqual(serverIds(world));
      // Story 9.18 (AC 7, 15): each drawn zone is the sim's teardrop — direction and clip to the bit, and the
      // same growth at the tick the server burns next (its age in ticks)
      const m = world.molotovs;
      for (const z of fires.live) {
        let slot = -1;
        for (let i = 0; i < m.areas.capacity; i++) if (m.areas.active[i] === 1 && m.areas.id[i] === z.id) slot = i;
        expect(slot).toBeGreaterThanOrEqual(0);
        expect(z.dirX).toBe(m.dirX[slot]);
        expect(z.dirY).toBe(m.dirY[slot]);
        expect(z.clipM).toBe(m.clipM[slot]);
        // the next step runs at tick `world.tick`: it burns at age world.tick − born; the client shows that at nowS + dt
        const simK = coneScaleAt(m.cone[slot]!, world.tick - (m.areas.bornTick[slot] as number));
        expect(MolotovFires.scaleAt(z, nowS + TICK_DT_S)).toBeCloseTo(simK, 9);
        checked++;
      }
      maxLive = Math.max(maxLive, fires.live.length);
    }
    expect(maxLive).toBe(8); // liveness: the cap was reached
    expect(fires.live.length).toBe(0);
    expect(flights.count).toBe(0); // every bottle ended at its fire
    expect(checked).toBeGreaterThan(500); // liveness: zones were compared at many ticks
  });

  it("a woken tab: an ignite older than its life draws nothing; a younger one is back-dated; a build start clears", () => {
    const fires = new MolotovFires(balance);
    type Ignited = Extract<SimEvent, { type: "molotov.ignited" }>;
    const e = (ageS: number): Ignited => ({ type: "molotov.ignited", zoneId: 9, item: 2, x: 5, y: 5, playerId: "p1", dirX: 0, dirY: 1, clipM: 4.5, ageS });
    expect(fires.handle(e(4.5), 100)).toBe(true);
    expect(fires.live.length).toBe(0);
    fires.handle({ ...e(1), zoneId: 10 }, 100);
    expect(fires.live.map((z) => [z.id, z.startS, z.dirX, z.dirY])).toEqual([[10, 99, 0, 1]]);
    expect(fires.live[0]?.k).toBe(1); // 1 s old: full size
    fires.update(102.99);
    expect(fires.live.length).toBe(1);
    fires.update(103);
    expect(fires.live.length).toBe(0);
    fires.handle({ ...e(0), zoneId: 11 }, 200);
    const clears = fires.clears;
    fires.handle({ type: "build.started", wave: 2 }, 200.1);
    expect(fires.live.length).toBe(0);
    expect(fires.clears).toBe(clears + 1);
  });

  it("the envelope fades over the last 0.6 s; the growth is 2 m → 4.5 m over 1 s (ease-out)", () => {
    const fires = new MolotovFires(balance);
    fires.handle({ type: "molotov.ignited", zoneId: 1, item: 2, x: 0, y: 0, playerId: null, dirX: 1, dirY: 0, clipM: 4.5 }, 0);
    const z = fires.live[0]!;
    expect(MolotovFires.envelope(z, 1)).toBe(1);
    expect(MolotovFires.envelope(z, 3.7)).toBeCloseTo(0.5, 9);
    expect(MolotovFires.envelope(z, 4)).toBe(0);
    expect(MolotovFires.scaleAt(z, 0) * 4.5).toBeCloseTo(2, 9);
    expect(MolotovFires.scaleAt(z, 0.5) * 4.5).toBeCloseTo(2 + 2.5 * 0.875, 9);
    expect(MolotovFires.scaleAt(z, 1) * 4.5).toBeCloseTo(4.5, 9);
    expect(MolotovFires.scaleAt(z, 3) * 4.5).toBeCloseTo(4.5, 9);
  });

  it("ended zones are handed over once for their scorch marks (life over, or replaced at the cap); a build start hands over none", () => {
    const fires = new MolotovFires(balance, 2);
    const out: MolotovZoneDraw[] = [];
    const lit = (id: number, t: number): void => void fires.handle({ type: "molotov.ignited", zoneId: id, item: 2, x: id, y: 0, playerId: null, dirX: 1, dirY: 0, clipM: 3 }, t);
    lit(1, 0);
    lit(2, 0.5);
    expect(fires.takeEnded(out)).toBe(0);
    lit(3, 1); // the cap (2): zone 1 replaced
    expect(fires.takeEnded(out)).toBe(1);
    expect(out[0]).toMatchObject({ id: 1, x: 1, clipM: 3 });
    fires.update(4.5); // zone 2 ends (0.5 + 4)
    expect(fires.takeEnded(out)).toBe(1);
    expect(out[0]).toMatchObject({ id: 2, k: 1 });
    expect(fires.takeEnded(out)).toBe(0);
    fires.handle({ type: "build.started", wave: 2 }, 4.6);
    expect(fires.takeEnded(out)).toBe(0);
  });

  it("AC 14: the light sits at the drawn cone's centroid (ahead of the impact) with half its length, growing with it; a zone cut at a face lights behind the impact", () => {
    const fires = new MolotovFires(balance);
    fires.handle({ type: "molotov.ignited", zoneId: 1, item: 2, x: 10, y: 10, playerId: null, dirX: 0, dirY: 1, clipM: 4.5 }, 0);
    fires.handle({ type: "molotov.ignited", zoneId: 2, item: 2, x: 30, y: 10, playerId: null, dirX: 1, dirY: 0, clipM: 0.02 }, 0);
    fires.update(2);
    const [open, cut] = fires.live;
    expect(open!.lightX).toBeCloseTo(10, 9);
    expect(open!.lightY - 10).toBeGreaterThan(1.2);
    expect(open!.lightY - 10).toBeLessThan(2.2);
    expect(open!.lightR).toBeCloseTo((4.5 + 0.8) / 2, 9);
    expect(cut!.lightX - 30).toBeLessThan(0);
    expect(cut!.lightR).toBeCloseTo((0.02 + 0.8) / 2, 9);
    fires.update(0); // back at landing: k = 2 / 4.5
    expect(open!.lightR).toBeCloseTo(((4.5 + 0.8) / 2) * (2 / 4.5), 9);
  });
});

describe("Story 9.18 review L: the light of a clipped zone while it grows", () => {
  it("at k = 0.44 / 0.7 / 1 and clips 0.3 … 4.5 m, the light sits at the DRAWN shape's centroid (fine grid on sdMolotovZone) and its radius is half the drawn length", () => {
    const cone = molotovConeAt(balance, 2)!;
    let checked = 0;
    for (const clip of [0.3, 1, 2, 3, 4.5]) {
      const fires = new MolotovFires(balance);
      fires.handle({ type: "molotov.ignited", zoneId: 1, item: 2, x: 10, y: 20, playerId: null, dirX: 0, dirY: 1, clipM: clip }, 0);
      const z = fires.live[0]!;
      // the times where k is 2 / 4.5 (landing), ≈ 0.7 and 1
      for (const t of [0, 0.2, 1.5]) {
        fires.update(t);
        const k = z.k;
        // the drawn shape: the sim's own test at this k and clip, on a 0.02 m grid
        let n = 0;
        let su = 0;
        let umin = Infinity;
        let umax = -Infinity;
        for (let u = -1; u <= 4.6; u += 0.02)
          for (let v = -2.3; v <= 2.3; v += 0.02)
            if (sdMolotovZone(cone, k, clip, u, v) < 0) {
              n++;
              su += u;
              umin = Math.min(umin, u);
              umax = Math.max(umax, u);
            }
        const centroid = su / n;
        expect(z.lightX).toBeCloseTo(10, 9);
        expect(Math.abs(z.lightY - 20 - centroid), `clip ${clip} k ${k.toFixed(2)}`).toBeLessThan(0.04);
        expect(Math.abs(z.lightR - (umax - umin) / 2), `clip ${clip} k ${k.toFixed(2)}`).toBeLessThan(0.04);
        checked++;
      }
    }
    expect(checked).toBe(15);
  });
});

describe("MolotovFires: direction (Story 9.18 AC 11; the 5.12 launch ring as the fallback)", () => {
  it("the event's direction wins; an older payload without one takes its throw's, even after 100 hand grenades filled the memory; none → +x", () => {
    const fires = new MolotovFires(balance);
    for (let i = 0; i < 100; i++) fires.handle({ type: "grenade.launched", playerId: "p0", grenadeId: (i % 250) + 1, x: 0, y: 0, tx: 5 + i * 0.1, ty: 5, landTick: 10, flightTicks: 10, seq: i, item: 2 }, 0);
    fires.handle({ type: "grenade.launched", playerId: "p1", grenadeId: 9, x: 10, y: 10, tx: 13, ty: 14, landTick: 10, flightTicks: 10, seq: 1, item: 3 }, 0);
    fires.handle({ type: "molotov.ignited", zoneId: 1, item: 2, x: 13, y: 14, playerId: "p1" }, 0.5);
    expect(fires.live[0]?.dir).toBeCloseTo(Math.atan2(4, 3), 9);
    expect(fires.live[0]?.clipM).toBe(4.5);
    fires.handle({ type: "molotov.ignited", zoneId: 2, item: 2, x: 40, y: 20, playerId: "p1", dirX: 0, dirY: -1, clipM: 1.25 }, 0.5);
    expect(fires.live[1]).toMatchObject({ dirX: 0, dirY: -1, clipM: 1.25 });
    fires.handle({ type: "molotov.ignited", zoneId: 3, item: 2, x: 44, y: 20, playerId: "p1" }, 0.5);
    expect(fires.live[2]).toMatchObject({ dirX: 1, dirY: 0, dir: 0 });
  });
});

describe("Story 15.5: a molotov fire that a Firefighter puts out, and who joins or comes back while fires burn", () => {
  const lit = (zoneId: number): SimEvent => ({ type: "molotov.ignited", zoneId, item: 2, x: zoneId, y: 0, playerId: null, dirX: 1, dirY: 0, clipM: 3 });
  it("doused: it fades from full to nothing in 0.5 s from the server's moment, once; the others burn on; one with less left keeps its own end", () => {
    const fires = new MolotovFires(balance);
    fires.handle(lit(1), 0);
    fires.handle(lit(2), 0);
    fires.handle({ type: "molotov.doused", zoneId: 1, ageS: 0.1 }, 1.1);
    const [a, b] = fires.live;
    expect([a!.endS, b!.endS]).toEqual([1.5, 4]);
    expect(MolotovFires.envelope(a!, 1)).toBe(1);
    expect(MolotovFires.envelope(a!, 1.25)).toBeCloseTo(0.5, 9);
    fires.handle({ type: "molotov.doused", zoneId: 1 }, 1.4); // heard twice: no longer life
    expect(a!.endS).toBe(1.5);
    fires.handle({ type: "molotov.doused", zoneId: 2 }, 3.8);
    expect([b!.endS, b!.fadeS]).toEqual([4, 0.6]);
    fires.update(1.51);
    expect(fires.ids([])).toEqual([2]);
  });
  it("the next fire in the place of a doused one fades as any other, lit or told", () => {
    const fires = new MolotovFires(balance);
    const fades: number[] = [];
    for (const [k, next] of [lit(8), { type: "molotov.burning", zones: [{ zoneId: 8, item: 2, x: 5, y: 6, dirX: 0, dirY: 1, clipM: 2, ageTicks: 0, leftTicks: 60 }] } as SimEvent].entries()) {
      const t = k * 20;
      fires.handle({ type: "build.started", wave: 1 }, t);
      fires.handle(lit(1), t);
      fires.handle({ type: "molotov.doused", zoneId: 1 }, t);
      fades.push(fires.live[0]!.fadeS);
      fires.update(t + 1);
      expect(fires.ids([])).toEqual([]);
      fires.handle(next, t + 1);
      expect(fires.ids([])).toEqual([8]);
      fades.push(fires.live[0]!.fadeS);
    }
    expect(fades).toEqual([0.5, 0.6, 0.5, 0.6]);
  });
  it("told what burns now: exactly those, each with its age, growth and end; what I still drew goes; an ignite told twice is one fire", () => {
    const { world, wire } = server();
    const fires = new MolotovFires(balance);
    for (const e of wire) fires.handle(e, 0);
    expect(world.molotovs.areas.count).toBe(0);
    fires.handle(lit(9), 0);
    const zone = { zoneId: 3, item: 2, x: 5, y: 6, dirX: 0, dirY: 1, clipM: 2, ageTicks: 10, leftTicks: 30 };
    fires.handle({ type: "molotov.burning", zones: [zone, { ...zone, zoneId: 4, leftTicks: 1 }], ageS: 0.1 }, 2);
    expect(fires.ids([])).toEqual([3]); // zone 4 ended 0.05 s ago
    const z = fires.live[0]!;
    expect([z.startS, z.endS]).toEqual([2 - 0.1 - 10 * 0.05, 2 - 0.1 + 30 * 0.05].map((v) => expect.closeTo(v, 9)));
    expect(z).toMatchObject({ x: 5, y: 6, dirX: 0, dirY: 1, clipM: 2 });
    expect(z.k).toBeCloseTo(MolotovFires.scaleAt(z, 2), 9);
    fires.handle(lit(3), 2.1);
    expect(fires.ids([])).toEqual([3]);
    expect(z.x).toBe(5);
    fires.handle(lit(5), 2.1);
    expect(fires.ids([]).sort()).toEqual([3, 5]);
    fires.handle({ type: "molotov.burning", zones: [] }, 2.2);
    expect(fires.live).toHaveLength(0);
  });
});
