import { describe, expect, it } from "vitest";
import { botViewFromWorld, createBotView } from "../bots/botPolicy";
import { BOSS_ATTACK, BOSS_STATE } from "../boss/bossState";
import { placeBoss } from "../boss/testBoss";
import { addBuildingAt, buildingStats, type Building } from "../buildings/buildings";
import { circleOverlapsBox } from "../buildings/collision";
import { setLoadout } from "../combat/loadout";
import { loadBalance } from "../config/balance";
import { BUILD_GRID_M, TICK_DT_S } from "../config/constants";
import type { SimEvent } from "../core/simEvents";
import { ticksFor } from "../core/time";
import { createWorld, setInput, step, type World } from "../core/world";
import { snapshotWorld } from "../core/worldSnapshot";
import { EVENT_PHASE, NPC_STATE } from "../events/eventState";
import { eventWorld, startNext, tickN } from "../events/testEvents";
import { PLACEHOLDER_MAP } from "../map/placeholderMap";
import { NEUTRAL_INPUT, VIEW_TICK_SCALE, type PlayerInput } from "../net/input";
import { OBJECTIVE_SOLID } from "../objectives/objectiveState";
import { objectiveWorld } from "../objectives/testObjectives";
import { GRAB, breakGrab, endGrabAt, isGrabbed, offerGrab, readGrab, stepGrab } from "../player/grab";
import { addPlayer, type PlayerState } from "../player/player";
import { startBuild, startWave } from "../run/runStateMachine";
import { grabTarget, releaseGrabs } from "./grabber";
import { killZombie, removeZombie, spawnZombie } from "./zombiePool";
import { ZOMBIE_STATE, zombieTypeIndex, type ZombieTypeId } from "./zombieTypes";

/** Story 15.7, the review of fa7d28b: its findings, and the rules no test held. */
const balance = loadBalance();
const G = balance.zombies.types.grabber!;
const g = G.grab!;
const CLOSE = ticksFor(g.closeS);
const HOLD = ticksFor(g.holdS);
const SAFE = ticksFor(g.safeS);
const GUARDS = ["grabber", "walker"] as const;

interface Scene {
  w: World;
  p: PlayerState;
  f: PlayerState;
  ev: SimEvent[];
  seq: number;
}
/** p0 at (20, 16), p1 far off at (40, 28); a wave runs, nothing spawns. */
function open(): Scene {
  const w = createWorld({ balance, seed: 1, map: PLACEHOLDER_MAP, systems: { waves: () => {} } });
  w.run.phase = "wave";
  const p = addPlayer(w, "p0", 20, 16);
  const f = addPlayer(w, "p1", 40, 28);
  const ev: SimEvent[] = [];
  w.events.subscribe((e) => ev.push({ ...e }));
  return { w, p, f, ev, seq: 0 };
}
const run = (s: Scene, n = 1, a: Partial<PlayerInput> = {}, b: Partial<PlayerInput> = {}): void => {
  for (let i = 0; i < n; i++) {
    s.seq++;
    setInput(s.w, "p0", { ...NEUTRAL_INPUT, seq: s.seq, ...a });
    setInput(s.w, "p1", { ...NEUTRAL_INPUT, seq: s.seq, ...b });
    step(s.w, TICK_DT_S);
  }
};
const until = (s: Scene, ok: () => boolean, max = 60): void => {
  for (let i = 0; i < max && !ok(); i++) run(s);
  expect(ok()).toBe(true);
};
const at = (p: PlayerState, x: number, y: number): void => void Object.assign(p, { x, y, prevX: x, prevY: y });
const put = (s: Scene, type: ZombieTypeId, x: number, y: number): number => {
  const id = spawnZombie(s.w, type, x, y);
  s.w.zombies.hp[id] = 1e6;
  return id;
};
const stateOf = (s: Scene, id: number): number => s.w.zombies.state[id] as number;
const build = (w: World, type: string, x: number, y: number, rot: 0 | 1 = 0): Building =>
  addBuildingAt(w, { id: w.buildings.nextId, type, ownerId: "p1", gx: x / BUILD_GRID_M, gy: y / BUILD_GRID_M, rot, hp: buildingStats(balance, type)!.hp })!;
function held(): Scene & { id: number } {
  const s = open();
  s.p.hp = s.p.maxHp = 1e6;
  const id = put(s, "grabber", 19, 16);
  until(s, () => isGrabbed(s.p));
  return Object.assign(s, { id });
}
/** Both held, each by their own. */
function bothHeld(): Scene & { a: number; b: number } {
  const s = open();
  s.p.hp = s.p.maxHp = s.f.hp = s.f.maxHp = 1e6;
  at(s.f, 30, 16);
  const a = put(s, "grabber", 19, 16);
  const b = put(s, "grabber", 31, 16);
  until(s, () => isGrabbed(s.p) && isGrabbed(s.f));
  return Object.assign(s, { a, b });
}
/** Its arms shut on p0 now, along (dx, dy): the coming tick it steps behind them. */
function shut(s: Scene, id: number, dx: number, dy: number): void {
  offerGrab(s.p, id, s.w.zombies.x[id] as number, s.w.zombies.y[id] as number, dx, dy, s.w.tick, s.w.tick + 200);
  Object.assign(s.p, { grabPhase: GRAB.HELD, grabDx: dx * 127, grabDy: dy * 127 });
  s.w.zombies.state[id] = ZOMBIE_STATE.SNATCH;
  s.w.zombies.spitTarget[id] = "p0";
}

describe("Story 15.7 review L1: nothing moves a held player", () => {
  it("the Behemoth's charge tears them out of its arms (and hurts and shoves them as ever); the Grabber lets go", () => {
    for (const guard of GUARDS) {
      const s = open();
      s.p.hp = s.p.maxHp = 1e6;
      const id = put(s, guard, 20, 15);
      if (guard === "grabber") until(s, () => isGrabbed(s.p));
      const b = s.w.boss;
      placeBoss(s.w, 13, 16.5);
      b.cooldown.slam = b.cooldown.throw = 1e9;
      b.targetId = "p0";
      b.lastSwitchTick = s.w.tick;
      const [x, y, hp] = [s.p.x, s.p.y, s.p.hp];
      run(s);
      expect([b.state, b.attack.kind]).toEqual([BOSS_STATE.TELEGRAPH, BOSS_ATTACK.CHARGE]);
      for (let i = 0; i < 80 && hp - s.p.hp < balance.boss.charge.damage; i++) {
        expect(isGrabbed(s.p), guard).toBe(guard === "grabber");
        run(s);
      }
      expect(hp - s.p.hp).toBeGreaterThanOrEqual(balance.boss.charge.damage);
      expect(s.p.grabPhase).toBe(GRAB.NONE);
      run(s, 10);
      expect(Math.hypot(s.p.x - x, s.p.y - y), guard).toBeGreaterThan(1);
      if (guard === "walker") continue;
      expect(stateOf(s, id)).not.toBe(ZOMBIE_STATE.HOLD);
      expect(s.p.grabSafeTick).toBeGreaterThan(s.w.tick);
    }
  });

  it("the walking Behemoth pushes a free player, not a held one", () => {
    for (const guard of GUARDS) {
      const s = open();
      s.p.hp = s.p.maxHp = 1e6;
      put(s, guard, 19, 16);
      if (guard === "grabber") until(s, () => isGrabbed(s.p));
      else run(s, 5);
      const b = s.w.boss;
      const { x, y } = s.p;
      placeBoss(s.w, x - balance.boss.radiusM - s.p.radiusM - 0.1, y + 0.3); // on its way to the other one, p0 in between
      b.cooldown.slam = b.cooldown.throw = b.cooldown.charge = 1e9;
      b.targetId = "p1";
      b.lastSwitchTick = s.w.tick;
      const from = b.x;
      run(s, 6);
      expect(b.x).toBeGreaterThan(from + 0.2);
      const moved = Math.hypot(s.p.x - x, s.p.y - y);
      if (guard === "grabber") expect([moved, isGrabbed(s.p)]).toEqual([0, true]);
      else expect(moved).toBeGreaterThan(0.05);
    }
  });

  it("an objective's prop walks a free player out of its place, not a held one; still inside when it turns solid, they are put out of it and are free", () => {
    for (const hold of [true, false]) {
      const { world: w } = objectiveWorld("truck", { look: 1, players: [[44, 10], [40, 10]] });
      const p = w.players.get("p0")!;
      p.hp = p.maxHp = 1e6;
      const o = w.objective;
      const [x, y] = [o.x, o.y];
      const stand = (): void => at(p, x, y);
      let walked = 0;
      for (let i = 0; i < 200; i++) {
        stand();
        if (hold) {
          offerGrab(p, 5, x - 1, y, 1, 0, w.tick, w.tick + 30);
          Object.assign(p, { grabPhase: GRAB.HELD, grabDx: 127 });
        }
        tickN(w, 1);
        if ((o.solid & OBJECTIVE_SOLID.BODY) !== 0) break;
        if (p.x !== x || p.y !== y) walked++;
        expect(isGrabbed(p)).toBe(hold);
      }
      expect(o.solid & OBJECTIVE_SOLID.BODY).not.toBe(0);
      expect(walked > 5, `held ${hold}: ${walked}`).toBe(!hold);
      expect(walked > 0).toBe(!hold);
      expect(p.grabPhase).toBe(GRAB.NONE);
      expect(w.obstacles.solids.some((b) => circleOverlapsBox(p.x, p.y, p.radiusM - 0.01, b.minX, b.minY, b.maxX, b.maxY))).toBe(false);
    }
  });
});

describe("Story 15.7 review L2: whom the red ring goes round", () => {
  it("a phone hears until when somebody is safe: before it the arms would catch the other one, after it them again", () => {
    const s = held();
    until(s, () => !isGrabbed(s.p), HOLD + 10);
    expect(s.p.grabWire).toBe(`0,0,0,0,0,0,0,${s.p.grabSafeTick},0,0`);
    expect(s.p.grabSafeTick).toBe(s.w.tick + SAFE - 1);
    const phone = open();
    readGrab(phone.p, s.p.grabWire);
    expect([phone.p.grabPhase, phone.p.grabSafeTick]).toEqual([GRAB.NONE, s.p.grabSafeTick]);
    at(phone.f, 20, 16.4); // a little farther than p0
    const whom = (tick: number): string | undefined => grabTarget(phone.w, 19, 16, 1, 0, tick)?.id;
    expect(whom(s.p.grabSafeTick - 1)).toBe("p1");
    expect(whom(s.p.grabSafeTick)).toBe("p0");
    readGrab(phone.p, "");
    expect(phone.p.grabSafeTick).toBe(0);
  });
});

describe("Story 15.7 review L7: it is behind the player at once, with no speed", () => {
  it("its last place is its place, so nothing that aims ahead of a mover misses it", () => {
    const s = open();
    s.p.hp = s.p.maxHp = 1e6;
    const id = put(s, "grabber", 18.9, 16);
    const z = s.w.zombies;
    let before = NaN;
    until(s, () => {
      if (stateOf(s, id) !== ZOMBIE_STATE.HOLD) before = z.x[id] as number;
      return stateOf(s, id) === ZOMBIE_STATE.HOLD;
    });
    expect((z.x[id] as number) - before).toBeGreaterThan(0.2); // it did step
    expect([z.prevX[id], z.prevY[id]]).toEqual([z.x[id], z.y[id]]);
  });
});

describe("Story 15.7: decided by the main session, pinned here so nobody takes them for mistakes", () => {
  it("choice 28: behind a full ring of Walkers it doesn't get within reach, and never warns; in a ring with one place free it does", () => {
    const warned = (walkers: number): boolean => {
      const s = open();
      s.p.hp = s.p.maxHp = 1e6;
      for (let k = 0; k < walkers; k++) put(s, "walker", 20 + 0.8 * Math.cos((k * Math.PI) / 3), 16 + 0.8 * Math.sin((k * Math.PI) / 3));
      run(s, 40);
      const id = put(s, "grabber", 16.5, 16);
      let w = false;
      for (let i = 0; i < 300; i++) {
        run(s);
        w ||= stateOf(s, id) === ZOMBIE_STATE.WINDUP;
      }
      return w;
    };
    expect(warned(6)).toBe(false);
    expect(warned(5)).toBe(true);
  });

  it("choice 29: two who are held each count as the other's friend: 5 s for both", () => {
    const s = bothHeld();
    for (const p of [s.p, s.f]) expect(p.grabEndTick - p.grabTick).toBe(CLOSE + HOLD);
  });
});

describe("Story 15.7: rules no test held", () => {
  it("one Grabber's death frees its own player, not another's", () => {
    const s = bothHeld();
    killZombie(s.w, s.a, "p1", "pistol");
    run(s, 3);
    expect([isGrabbed(s.p), isGrabbed(s.f), s.f.grabHurts]).toEqual([false, true, true]);
  });

  it("two held at once: each shoots within their own arms' fan", () => {
    const s = bothHeld(); // p0 looks east, p1 west
    for (const p of [s.p, s.f]) setLoadout(balance, p.loadout, ["pistol", null]);
    s.ev.length = 0;
    run(s, 20, { aimX: -0.1, aimY: 1, fire: true }, { aimX: 0.1, aimY: 1, fire: true });
    const shots = s.ev.filter((e) => e.type === "weapon.fired");
    for (const [id, sign] of [["p0", 1], ["p1", -1]] as const) {
      const mine = shots.filter((e) => e.playerId === id);
      expect(mine.length, id).toBeGreaterThan(0);
      for (const e of mine) expect(e.dirX * sign, id).toBeGreaterThan(0.3);
    }
    expect(s.p.facingX).toBeCloseTo(0.5, 2);
    expect(s.f.facingX).toBeCloseTo(-0.5, 2);
  });

  it("its step behind the player keeps out of a wall beside that place, and on the map", () => {
    const wall = open();
    const id = put(wall, "grabber", 19, 16);
    const b = build(wall.w, "wood_barricade", 18.5, 16.2, 0); // (its top edge just under the way)
    shut(wall, id, 1, 0);
    run(wall);
    const z = wall.w.zombies;
    expect(stateOf(wall, id)).toBe(ZOMBIE_STATE.HOLD);
    expect(circleOverlapsBox(20 - g.holdM, 16, G.radiusM, b.minX, b.minY, b.maxX, b.maxY)).toBe(true); // the place itself is in it
    expect(circleOverlapsBox(z.x[id] as number, z.y[id] as number, G.radiusM - 1e-3, b.minX, b.minY, b.maxX, b.maxY)).toBe(false);

    const edge = open();
    at(edge.p, G.radiusM + 0.2, 16);
    const e = put(edge, "grabber", G.radiusM, 16);
    shut(edge, e, 1, 0);
    run(edge);
    expect(stateOf(edge, e)).toBe(ZOMBIE_STATE.HOLD);
    expect(edge.w.zombies.x[e]).toBeCloseTo(G.radiusM, 5);
    expect(edge.w.zombies.prevX[e]).toBeCloseTo(G.radiusM, 5); // it was never off it
  });

  it("a rushing one warns too, and is still a rushing one", () => {
    const s = open();
    const id = put(s, "grabber", 19, 16);
    s.w.zombies.state[id] = ZOMBIE_STATE.RUSH;
    run(s);
    expect(stateOf(s, id)).toBe(ZOMBIE_STATE.RUSH_WINDUP);
    until(s, () => isGrabbed(s.p));
  });

  it("two exactly as near: the lower id, whoever joined first", () => {
    for (const p1First of [true, false]) {
      const w = createWorld({ balance, seed: 1, map: PLACEHOLDER_MAP, systems: { waves: () => {} } });
      for (const id of p1First ? ["p1", "p0"] : ["p0", "p1"]) addPlayer(w, id, 20.75, id === "p0" ? 16.5 : 15.5);
      expect(grabTarget(w, 20, 16, 1, 0, 0)?.id).toBe("p0");
    }
  });

  it("a build phase: the hold costs nothing more from that moment and ends at the next tick a player sees", () => {
    const s = held();
    releaseGrabs(s.w);
    expect([s.p.grabHurts, s.p.grabEndTick]).toEqual([false, s.w.tick + 1]);
  });

  it("a miss leaves it helpless with nobody as its target", () => {
    const s = open();
    const id = put(s, "grabber", 19, 16);
    until(s, () => stateOf(s, id) === ZOMBIE_STATE.SNATCH);
    expect(s.w.zombies.spitTarget[id]).toBe("p0");
    at(s.p, 26, 16);
    until(s, () => stateOf(s, id) === ZOMBIE_STATE.SLIP);
    expect(s.w.zombies.spitTarget[id]).toBeNull();
  });

  it("the end of a hold only ever moves nearer, and goes out when it does", () => {
    const s = open();
    offerGrab(s.p, 5, 19, 16, 1, 0, 100, 200);
    const wire = s.p.grabWire;
    endGrabAt(s.p, 300);
    expect([s.p.grabEndTick, s.p.grabWire]).toEqual([200, wire]);
    endGrabAt(s.p, 150);
    expect(s.p.grabEndTick).toBe(150);
    expect(s.p.grabWire).not.toBe(wire);
  });

  it("killed while the arms only reach (offered): nobody is ever held", () => {
    const s = open();
    const id = put(s, "grabber", 19, 16);
    until(s, () => s.p.grabPhase === GRAB.OFFERED);
    killZombie(s.w, id, "p1", "pistol");
    const hp = s.p.hp;
    for (let i = 0; i < 20; i++) {
      run(s);
      expect(isGrabbed(s.p)).toBe(false);
    }
    expect([s.p.grabPhase, s.p.hp]).toEqual([GRAB.NONE, hp]);
  });

  it("another Grabber in the slot of one taken off the map holds nobody", () => {
    const s = held();
    removeZombie(s.w, s.id);
    s.w.zombies.freedAtTick.fill(-1e6); // (the pool keeps a slot back for a while; the rule holds without that)
    let id = -1;
    for (let i = 0; i < 600 && id !== s.id; i++) id = put(s, "walker", 40, 5);
    expect(id).toBe(s.id);
    s.w.zombies.type[id] = zombieTypeIndex("grabber");
    run(s, 2);
    expect([s.p.grabPhase, s.p.grabHurts]).toEqual([GRAB.NONE, false]);
    expect(stateOf(s, id)).toBe(ZOMBIE_STATE.CHASE);
  });

  it("walking out on the last tick of the warning is enough, on the one after it is not", () => {
    const out = (last: number): boolean => {
      const s = open();
      at(s.p, 20 - 1e-3, 16);
      const id = put(s, "grabber", 18.85, 16); // 1.149 m: one step is out
      until(s, () => stateOf(s, id) === ZOMBIE_STATE.WINDUP);
      run(s, ticksFor(g.openS) - last);
      run(s, 1, { moveX: 1 });
      run(s, 12);
      return !isGrabbed(s.p);
    };
    expect(out(1)).toBe(true); // the arms snatch at the end of that tick
    expect(out(0)).toBe(false);
  });

  it("goes for the players, not for a survivor who is nearer: a Walker does", () => {
    for (const guard of GUARDS) {
      const t = eventWorld({ seed: 11, players: [[40, 5]], systems: { waves: () => {} } });
      const w = t.world;
      startNext(w, "survivor");
      tickN(w, 1);
      const n = w.special.survivor;
      const p = t.players[0]!;
      p.hp = p.maxHp = 1e6;
      at(p, n.x + 6, n.y);
      const id = spawnZombie(w, guard, n.x + 2, n.y);
      const x = w.zombies.x[id] as number;
      tickN(w, 10);
      expect(n.state).toBe(NPC_STATE.WAITING);
      expect(Math.sign((w.zombies.x[id] as number) - x), guard).toBe(guard === "walker" ? -1 : 1);
    }
  });

  it("a car alarm draws its lure over it, and a hold goes on to its end", () => {
    const t = eventWorld({ seed: 11, players: [[24, 16], [40, 5]], systems: { waves: () => {} } });
    const w = t.world;
    const p = t.players[0]!;
    p.hp = p.maxHp = 1e6;
    startNext(w, "car_alarm");
    tickN(w, 395);
    const c = w.special.carAlarm;
    expect(w.special.active.phase).toBe(EVENT_PHASE.ARMED);
    const id = spawnZombie(w, "grabber", p.x - 0.9, p.y);
    const far = spawnZombie(w, "grabber", 30, 28);
    for (let i = 0; i < 60 && !isGrabbed(p); i++) tickN(w, 1);
    expect([isGrabbed(p), w.special.active.phase]).toEqual([true, EVENT_PHASE.ALARM]);
    const d = (): number => Math.hypot((w.zombies.x[far] as number) - (c.minX + c.maxX) / 2, (w.zombies.y[far] as number) - (c.minY + c.maxY) / 2);
    const was = d();
    let lured = 0;
    let n = 0;
    for (; n < 200 && isGrabbed(p); n++) {
      tickN(w, 1);
      if ((w.zombies.lureTicks[id] as number) > 0) lured++;
      if (isGrabbed(p) && n < HOLD - 5) expect(w.zombies.state[id]).toBe(ZOMBIE_STATE.HOLD);
    }
    expect(n).toBe(HOLD);
    expect(lured).toBeGreaterThan(20);
    expect(d()).toBeLessThan(was);
  });

  it("bots: of two free friends only the nearer one leaves what it does for the holder", () => {
    const s = open();
    const p2 = addPlayer(s.w, "p2", 26.5, 14);
    at(s.f, 25, 16);
    const id = put(s, "grabber", 19.4, 16);
    s.w.zombies.state[id] = ZOMBIE_STATE.HOLD;
    Object.assign(s.p, { grabPhase: GRAB.HELD, grabBy: id, grabDx: 127, grabDy: 0 });
    put(s, "walker", 25, 18);
    const near2 = put(s, "walker", p2.x, 11);
    const view = createBotView();
    botViewFromWorld(s.w, "p1", view);
    expect(view.shotZombie?.x).toBe(s.w.zombies.x[id]);
    botViewFromWorld(s.w, "p2", view);
    expect(view.shotZombie?.x).toBe(s.w.zombies.x[near2]);
  });

  it("bots: a held one shoots at the Behemoth in front of them, not at one behind", () => {
    const targets = (bossX: number, holds: boolean): boolean => {
      const s = open();
      placeBoss(s.w, bossX, 16);
      if (holds) Object.assign(s.p, { grabPhase: GRAB.HELD, grabBy: 99, grabDx: 127, grabDy: 0 });
      const view = createBotView();
      botViewFromWorld(s.w, "p0", view);
      return view.shot.x === bossX;
    };
    expect([targets(25, true), targets(15, true), targets(15, false)]).toEqual([true, false, true]);
  });
});

describe("Story 15.7: the wave's end", () => {
  it("only a Grabber is left: it rushes, holds, lets go, and the wave ends when it is killed", () => {
    const w = createWorld({ balance, seed: 1, map: PLACEHOLDER_MAP });
    const p = addPlayer(w, "p0", 20, 16);
    p.hp = p.maxHp = 1e6;
    startBuild(w);
    startWave(w);
    let id = -1;
    for (let i = 0; i < 6000 && id < 0; i++) {
      step(w, TICK_DT_S);
      while (w.zombies.aliveCount > (w.waves.queued > 0 ? 0 : 1)) killZombie(w, w.zombies.aliveIds[0] as number, null, "pistol");
      if (w.waves.queued === 0 && w.zombies.aliveCount === 1) id = w.zombies.aliveIds[0] as number;
      if (w.run.phase !== "wave") break;
    }
    expect([w.run.phase, w.zombies.aliveCount]).toEqual(["wave", 1]);
    const z = w.zombies;
    z.type[id] = zombieTypeIndex("grabber");
    z.hp[id] = 1e6;
    z.x[id] = z.prevX[id] = p.x - 1;
    z.y[id] = z.prevY[id] = p.y;
    let holds = 0;
    let was = false;
    for (let i = 0; i < 400; i++) {
      step(w, TICK_DT_S);
      if (isGrabbed(p) && !was) holds++;
      was = isGrabbed(p);
    }
    expect(holds).toBeGreaterThan(1); // it goes on for as long as it lives
    expect([w.run.phase, w.waves.rushing]).toEqual(["wave", true]);
    killZombie(w, id, "p0", "pistol");
    for (let i = 0; i < 5; i++) step(w, TICK_DT_S);
    expect([w.run.phase, isGrabbed(p)]).toEqual(["build", false]);
  });
});

describe("Story 15.7, the re-review: guards no test held", () => {
  /** An input that has seen `tick`. */
  const seen = (seq: number, tick: number): PlayerInput => ({ ...NEUTRAL_INPUT, seq, viewTick: Math.round(tick * VIEW_TICK_SCALE) });

  it("the 3 s are for who was held: after a mere miss it may reach for them at once", () => {
    const s = open();
    const id = put(s, "grabber", 19, 16);
    until(s, () => s.p.grabPhase === GRAB.OFFERED);
    at(s.p, 26, 16);
    until(s, () => s.p.grabPhase === GRAB.NONE);
    expect([s.p.grabSafeTick, s.p.grabWire]).toEqual([0, ""]);
    until(s, () => stateOf(s, id) === ZOMBIE_STATE.CHASE);
    at(s.p, (s.w.zombies.x[id] as number) + 1, s.w.zombies.y[id] as number);
    until(s, () => stateOf(s, id) === ZOMBIE_STATE.WINDUP, 3);
  });

  it("a charge on somebody who has just been let go leaves them their 3 s", () => {
    const s = open();
    s.p.grabSafeTick = 500;
    breakGrab(s.w, s.p);
    expect(s.p.grabSafeTick).toBe(500);
  });

  it("the lead is noted from new inputs only, and a view from the future counts as the present", () => {
    const s = open();
    s.w.tick = 100;
    stepGrab(s.w, s.p, seen(10, 96), true, true);
    expect(s.p.grabLead).toBe(86);
    s.w.tick = 140;
    stepGrab(s.w, s.p, seen(10, 140), true, false); // the last input once more
    expect(s.p.grabLead).toBe(86);
    stepGrab(s.w, s.p, seen(11, 900), true, true);
    expect(s.p.grabLead).toBe(129);
  });

  it("a snapshot has the safe time only while it runs", () => {
    const s = open();
    run(s, 3);
    const has = (): boolean => "grabSafeTick" in (snapshotWorld(s.w).players[0] as unknown as [string, object])[1];
    s.p.grabSafeTick = s.w.tick + 1;
    expect(has()).toBe(true);
    s.p.grabSafeTick = s.w.tick;
    expect(has()).toBe(false);
  });
});
