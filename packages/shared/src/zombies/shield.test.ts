import { describe, expect, it } from "vitest";
import { loadBalance } from "../config/balance";
import { TICK_DT_S } from "../config/constants";
import { createWorld, setInput, step, type World } from "../core/world";
import type { SimEvent } from "../core/simEvents";
import { addBuildingAt } from "../buildings/buildings";
import { setLoadout } from "../combat/loadout";
import { createExplosionSpec, explode } from "../combat/explosion";
import { spawnProjectile, type ProjectileSpawn } from "../combat/projectilePool";
import { rewoundView, setZombieHistoryEnabled } from "../combat/rewind";
import { swingMelee } from "../combat/melee";
import type { MeleeStats } from "../config/balanceSchema";
import { DEG_TO_RAD } from "../math/vec";
import { NEUTRAL_INPUT } from "../net/input";
import { addPlayer, type PlayerState } from "../player/player";
import { ticksFor } from "../core/time";
import { spawnZombie } from "./zombiePool";
import { isWindupState } from "./zombieTypes";
import { shieldStops, turnShield, wayRoundShield } from "./shield";

/** Story 14.4: Riot zombies. One mechanic per test: no wave director. */
const NO_WAVES = { waves: () => {} };
const balance = loadBalance();
const riot = balance.zombies.types.riot!;
const SHIELD = riot.shield!;
const HALF = SHIELD.arcDeg / 2;
const ZX = 24;
const ZY = 16;

/** A World with one Riot zombie at (24, 16) whose shield points along `facingDeg`; it neither moves nor turns when `still`. */
function setup(facingDeg = 0, still = true) {
  const w = createWorld({ balance, seed: 1, systems: still ? { ...NO_WAVES, zombies: () => {} } : NO_WAVES });
  const p = addPlayer(w, "p0", 40, 28);
  p.hp = 1e9;
  const id = spawnZombie(w, "riot", ZX, ZY);
  w.zombies.facing[id] = facingDeg * DEG_TO_RAD;
  const ev: SimEvent[] = [];
  w.events.subscribe((e) => ev.push({ ...e }));
  return { w, p, id, ev };
}
/** A bullet that comes from bearing `fromDeg` (seen from the zombie), aimed at its centre. */
function shoot(w: World, fromDeg: number, over: Partial<ProjectileSpawn> = {}): void {
  const a = fromDeg * DEG_TO_RAD;
  const s: ProjectileSpawn = { x: ZX + Math.cos(a) * 3, y: ZY + Math.sin(a) * 3, dirX: -Math.cos(a), dirY: -Math.sin(a), speedMps: 40, rangeM: 10, damage: 10, pierce: 1, weaponIndex: 0, owner: "p0", advanceM: 0, ...over };
  expect(spawnProjectile(w.projectiles, s)).toBeGreaterThanOrEqual(0);
}
const run = (w: World, n: number): void => {
  for (let i = 0; i < n; i++) step(w, TICK_DT_S);
};
const count = (ev: SimEvent[], type: SimEvent["type"]): number => ev.filter((e) => e.type === type).length;

describe("Riot zombie's shield (Story 14.4)", () => {
  it("has the agreed numbers", () => expect(riot).toMatchObject({ hp: 150, maxAlive: 4 }));

  it("stops a bullet from the front: no damage, no push, its own event at the shield; one from behind or the side hurts", () => {
    const front = setup();
    shoot(front.w, 0);
    run(front.w, 4);
    expect(front.w.zombies.hp[front.id]).toBe(riot.hp);
    expect([front.w.zombies.x[front.id], front.w.zombies.y[front.id]]).toEqual([ZX, ZY]);
    expect([count(front.ev, "zombie.shot_blocked"), count(front.ev, "zombie.hit")]).toEqual([1, 0]);
    const e = front.ev.find((x) => x.type === "zombie.shot_blocked");
    expect(e).toMatchObject({ zombieId: front.id, sourceId: "p0" });
    if (e?.type === "zombie.shot_blocked") {
      expect(e.x).toBeCloseTo(ZX + riot.radiusM, 5);
      expect([e.y, e.dirX]).toEqual([ZY, -1]);
    }
    expect(front.w.projectiles.aliveCount).toBe(0);
    for (const deg of [90, 180, 270]) {
      const s = setup();
      shoot(s.w, deg);
      run(s.w, 4);
      expect([deg, s.w.zombies.hp[s.id], count(s.ev, "zombie.shot_blocked"), count(s.ev, "zombie.hit")]).toEqual([deg, riot.hp - 10, 0, 1]);
    }
  });

  it("the arc's edge is exact to 0.01° on both sides, for every facing", () => {
    const { w, id } = setup();
    let stopped = 0;
    let through = 0;
    for (let facing = -180; facing < 180; facing += 7.3) {
      w.zombies.facing[id] = facing * DEG_TO_RAD;
      for (const side of [-1, 1]) {
        for (let off = HALF - 1; off <= HALF + 1.0001; off += 0.01) {
          if (Math.abs(off - HALF) < 0.004) continue; // the edge itself: Float32 facing
          const a = (facing + side * off) * DEG_TO_RAD;
          const got = shieldStops(w, id, -Math.cos(a), -Math.sin(a), w.zombies.facing);
          if (got !== off < HALF) expect([facing, side, off, got]).toEqual([facing, side, off, off < HALF]);
          if (got) stopped++;
          else through++;
        }
      }
    }
    expect(stopped).toBeGreaterThan(5000);
    expect(through).toBeGreaterThan(5000);
  });

  it("an off-centre bullet counts by its direction, not by where it touches", () => {
    const { w, id, ev } = setup();
    shoot(w, 0, { y: ZY + riot.radiusM * 0.95 });
    run(w, 4);
    expect(count(ev, "zombie.shot_blocked")).toBe(1);
    expect(w.zombies.hp[id]).toBe(riot.hp);
  });

  it("a piercing round stops too: the Walker right behind it is safe; from behind it pierces both", () => {
    const a = setup();
    const behind = spawnZombie(a.w, "walker", ZX - 1, ZY);
    shoot(a.w, 0, { pierce: 5 });
    run(a.w, 4);
    expect(a.w.zombies.hp[behind]).toBe(balance.zombies.types.walker!.hp);
    expect(count(a.ev, "zombie.shot_blocked")).toBe(1);
    const b = setup(180);
    spawnZombie(b.w, "walker", ZX - 1, ZY);
    shoot(b.w, 0, { pierce: 5, damage: 1 });
    run(b.w, 4);
    expect(count(b.ev, "zombie.hit")).toBe(2);
  });

  it("a turret's shot is stopped the same way and names the turret; from behind it hurts", () => {
    for (const [facing, blocked] of [[0, 1], [180, 0]] as const) {
      const { w, id, ev } = setup(facing);
      const t = addBuildingAt(w, { id: 9, type: "auto_turret", gx: (ZX + 3) * 2, gy: ZY * 2 - 1, rot: 0, ownerId: "p0", hp: 100 });
      expect(t).not.toBeNull();
      w.run.phase = "wave";
      run(w, 20);
      expect(count(ev, "turret.fired")).toBeGreaterThan(0);
      const e = ev.find((x) => x.type === "zombie.shot_blocked");
      expect(count(ev, "zombie.shot_blocked") > 0 ? 1 : 0).toBe(blocked);
      if (blocked) expect(e).toMatchObject({ sourceId: null, buildingId: 9 });
      expect((w.zombies.hp[id] as number) < riot.hp).toBe(!blocked);
    }
  });

  it("melee, a blast and fire from straight ahead hurt it", () => {
    const m = setup();
    m.p.x = ZX + 1;
    m.p.y = ZY;
    const axe = balance.weapons.fire_axe as MeleeStats;
    run(m.w, 1);
    expect(swingMelee(m.w, m.p, "fire_axe", axe, 20, -1, 0)).toBe(1);
    expect(m.w.zombies.hp[m.id]).toBe(riot.hp - 20);
    const b = setup();
    expect(explode(b.w, { ...createExplosionSpec(), x: ZX + 1, y: ZY, radiusM: 2, zombieDamage: 30, sourcePlayerId: "p0", weapon: "grenade_launcher" })).toBe(1);
    expect(b.w.zombies.hp[b.id]).toBe(riot.hp - 30);
    const f = setup();
    f.p.x = ZX + 2;
    f.p.y = ZY;
    setLoadout(balance, f.p.loadout, ["flamethrower", null]);
    for (let i = 1; i <= 20; i++) {
      setInput(f.w, "p0", { ...NEUTRAL_INPUT, seq: i, aimX: -1, aimY: 0, fire: true, isMouse: true });
      step(f.w, TICK_DT_S);
    }
    expect(f.w.zombies.hp[f.id]).toBeLessThan(riot.hp);
    for (const s of [m, b, f]) expect(count(s.ev, "zombie.shot_blocked")).toBe(0);
  });

  it("turns toward its target at turnDegPerS, the short way round, and never past it", () => {
    const { w, id } = setup();
    for (const [from, to] of [[0, 170], [0, -170], [170, -170], [-170, 170], [10, 11]] as const) {
      w.zombies.facing[id] = from * DEG_TO_RAD;
      const way = ((to - from + 540) % 360) - 180;
      let turned = 0;
      let last: number = from;
      for (let t = 0; t < 200; t++) {
        turnShield(w, id, Math.cos(to * DEG_TO_RAD), Math.sin(to * DEG_TO_RAD), SHIELD, TICK_DT_S);
        const now = (w.zombies.facing[id] as number) / DEG_TO_RAD;
        const d = ((now - last + 540) % 360) - 180;
        expect(Math.abs(d)).toBeLessThanOrEqual(SHIELD.turnDegPerS * TICK_DT_S + 1e-3);
        if (Math.abs(d) > 1e-3) expect(Math.sign(d)).toBe(Math.sign(way));
        turned += d;
        last = now;
      }
      expect(turned).toBeCloseTo(way, 2);
    }
  });

  it("shoves: 0.35 s pull back with the shield up, then 15 damage and 1 m, at most every 1.5 s; bullets never interrupt it", () => {
    const { w, p, id, ev } = setup(0, false);
    p.x = ZX + riot.radiusM + p.radiusM;
    p.y = ZY;
    step(w, TICK_DT_S);
    expect(isWindupState(w.zombies.state[id] as number)).toBe(true);
    shoot(w, 180);
    shoot(w, 0, { x: ZX + 0.5 });
    run(w, ticksFor(riot.windupS) - 1);
    expect(count(ev, "zombie.hit")).toBe(1);
    expect(count(ev, "zombie.shot_blocked")).toBe(1);
    expect(count(ev, "player.damaged")).toBe(0);
    const x = p.x;
    step(w, TICK_DT_S);
    expect(ev.find((e) => e.type === "player.damaged")).toMatchObject({ amount: 15, sourceZombieId: id });
    run(w, 6);
    expect(p.x - x).toBeCloseTo(1, 1);
    const hits: number[] = [];
    for (let t = 0; t < 200; t++) {
      const n = count(ev, "player.damaged");
      p.x = (w.zombies.x[id] as number) + riot.radiusM + p.radiusM;
      p.y = w.zombies.y[id] as number;
      step(w, TICK_DT_S);
      if (count(ev, "player.damaged") > n) hits.push(t);
    }
    expect(hits.length).toBeGreaterThan(3);
    for (let i = 1; i < hits.length; i++) expect((hits[i] as number) - (hits[i - 1] as number)).toBeGreaterThanOrEqual(ticksFor(1.5));
  });

  it("faces the nearest standing player when it spawns", () => {
    const w = createWorld({ balance, seed: 1, systems: NO_WAVES });
    addPlayer(w, "p0", 24, 26).status = "downed";
    addPlayer(w, "p1", 40, 16);
    const id = spawnZombie(w, "riot", 24, 16);
    expect(w.zombies.facing[id]).toBeCloseTo(0, 6);
  });

  it("wayRoundShield: which way is shorter, also for an online heading in [0, 2π)", () => {
    const at = (deg: number, facing: number) => wayRoundShield(SHIELD.arcDeg, facing, 0, 0, Math.cos(deg * DEG_TO_RAD), Math.sin(deg * DEG_TO_RAD), 10);
    for (const turn of [0, 2 * Math.PI]) {
      expect([at(20, turn), at(-20, turn), at(HALF + 9, turn), at(HALF + 11, turn), at(180, turn)]).toEqual([1, -1, 1, 0, 0]);
    }
    expect([at(-175, 175 * DEG_TO_RAD), at(175, (185 * Math.PI) / 180)]).toEqual([1, -1]);
  });

  it("online a shot meets the shield where the shooter saw it pointing", () => {
    const { w, id } = setup(0);
    setZombieHistoryEnabled(w, true);
    run(w, 3);
    const seen = w.tick;
    w.zombies.facing[id] = Math.PI;
    run(w, 3);
    const v = rewoundView(w, seen - 0.5)!;
    expect(v).not.toBeNull();
    expect([shieldStops(w, id, -1, 0, v.facing), shieldStops(w, id, -1, 0, w.zombies.facing)]).toEqual([true, false]);
  });
});

/**
 * Flanking (the story's promise): with a real, chasing Riot zombie, straight fire from in front does nothing; one player
 * who circles it close, or two who stand apart, get their bullets past the shield.
 */
describe("a Riot zombie can be flanked (Story 14.4)", () => {
  /** `steer` moves the players each tick; everyone fires a pistol at the zombie. Returns the share of shots that hurt. */
  function duel(players: number, steer: (p: PlayerState, i: number, zx: number, zy: number) => [number, number], seconds = 8, at = [4, 4]): { hits: number; blocks: number; dead: boolean } {
    const { w, id, ev } = setup(0, false);
    w.players.get("p0")!.x = ZX + (at[0] as number);
    w.players.get("p0")!.y = ZY;
    for (let i = 1; i < players; i++) {
      const p = addPlayer(w, `p${i}`, ZX, ZY + (at[1] as number));
      p.hp = 1e9;
    }
    for (let t = 1; t <= seconds / TICK_DT_S; t++) {
      if (w.zombies.aliveCount === 0) break;
      const zx = w.zombies.x[id] as number;
      const zy = w.zombies.y[id] as number;
      let i = 0;
      w.players.forEach((p) => {
        const [mx, my] = steer(p, i++, zx, zy);
        const n = Math.hypot(mx, my) || 1;
        const d = Math.hypot(zx - p.x, zy - p.y) || 1;
        setInput(w, p.id, { ...NEUTRAL_INPUT, seq: t, moveX: mx / n, moveY: my / n, aimX: (zx - p.x) / d, aimY: (zy - p.y) / d, fire: true, isMouse: true });
      });
      step(w, TICK_DT_S);
    }
    return { hits: count(ev, "zombie.hit"), blocks: count(ev, "zombie.shot_blocked"), dead: w.zombies.aliveCount === 0 };
  }

  it("standing or backing off in front of it: every bullet is stopped", () => {
    for (const steer of [() => [0, 0], (p: PlayerState, _i: number, zx: number, zy: number) => [p.x - zx, p.y - zy]] as ((p: PlayerState, i: number, zx: number, zy: number) => [number, number])[]) {
      const r = duel(1, steer, 4, [6]);
      expect(r.blocks).toBeGreaterThan(3); // backing off, it is soon out of the pistol's range
      expect(r.hits).toBe(0);
    }
  });

  /** Circles at `distM`, always the same way round. */
  const circle = (distM: number) => (p: PlayerState, _i: number, zx: number, zy: number): [number, number] => {
    const dx = p.x - zx;
    const dy = p.y - zy;
    const d = Math.hypot(dx, dy) || 1;
    const pull = Math.max(-1, Math.min(1, distM - d));
    return [-dy / d + (dx / d) * pull, dx / d + (dy / d) * pull];
  };

  it("ONE player circling it close (1.4 m) gets past the shield; from farther out its turn keeps up (measured)", () => {
    const at = [1.2, 1.4, 1.6, 1.8, 2, 2.5, 3].map((m) => [m, duel(1, circle(m))] as const);
    for (const [m, r] of at) (globalThis as unknown as { console: { info(msg: string): void } }).console.info(`[riot flank] 1 player circling at ${m} m for 8 s: ${r.hits} hits, ${r.blocks} blocked`);
    const near = at[1]?.[1];
    expect(near?.hits).toBeGreaterThan(near?.blocks as number);
  });

  it("TWO players standing apart: the one it doesn't walk at hurts it", () => {
    const r = duel(2, () => [0, 0], 6, [5, 6]);
    (globalThis as unknown as { console: { info(msg: string): void } }).console.info(`[riot flank] 2 players standing 90° apart: ${r.hits} hits, ${r.blocks} blocked`);
    expect(r.hits).toBeGreaterThan(5);
    expect(r.blocks).toBeGreaterThan(5);
  });
});

/**
 * Flanking by people: they see everything 0.25 s late, move in 8 directions at walking speed, aim up to 6° off and have a
 * Pistol, 100 HP and nothing else. The Riot zombie turns, walks and shoves for real.
 */
describe("human-speed players flank a Riot zombie at 120°/s (Story 14.4)", () => {
  const LATE_TICKS = ticksFor(0.25);
  const EIGHTH = Math.PI / 4;
  interface Seen { x: number; y: number; px: number[]; py: number[] }
  type Plan = (i: number, s: Seen) => [number, number];

  function fight(seed: number, starts: readonly (readonly [number, number])[], plan: Plan, maxS: number) {
    const w = createWorld({ balance, seed, systems: NO_WAVES });
    const players = starts.map(([dx, dy], i) => addPlayer(w, `p${i}`, ZX + dx, ZY + dy));
    const id = spawnZombie(w, "riot", ZX, ZY);
    const ev: SimEvent[] = [];
    w.events.subscribe((e) => ev.push({ ...e }));
    const past: Seen[] = [];
    let t = 0;
    for (; t < maxS / TICK_DT_S && w.zombies.aliveCount > 0; t++) {
      past.push({ x: w.zombies.x[id] as number, y: w.zombies.y[id] as number, px: players.map((p) => p.x), py: players.map((p) => p.y) });
      const s = past[Math.max(0, t - LATE_TICKS)] as Seen;
      players.forEach((p, i) => {
        const [mx, my] = plan(i, s);
        const way = Math.round(Math.atan2(my, mx) / EIGHTH) * EIGHTH;
        const still = mx === 0 && my === 0;
        const aim = Math.atan2(s.y - p.y, s.x - p.x) + 6 * DEG_TO_RAD * Math.sin(t * 0.7 + i * 2 + seed);
        setInput(w, p.id, { ...NEUTRAL_INPUT, seq: t + 1, moveX: still ? 0 : Math.cos(way), moveY: still ? 0 : Math.sin(way), aimX: Math.cos(aim), aimY: Math.sin(aim), fire: true, isMouse: true });
      });
      step(w, TICK_DT_S);
    }
    return { dead: w.zombies.aliveCount === 0, s: t * TICK_DT_S, hits: count(ev, "zombie.hit"), blocks: count(ev, "zombie.shot_blocked"), hp: players.map((p) => p.hp), downs: count(ev, "player.downed") };
  }
  /** Round (x, y) at `distM`, one way round. */
  const round = (px: number, py: number, x: number, y: number, distM: number): [number, number] => {
    const dx = px - x;
    const dy = py - y;
    const d = Math.hypot(dx, dy) || 1;
    const pull = Math.max(-1, Math.min(1, (distM - d) * 1.5));
    return [-dy / d + (dx / d) * pull, dx / d + (dy / d) * pull];
  };
  const info = (msg: string): void => (globalThis as unknown as { console: { info(msg: string): void } }).console.info(msg);

  it("ONE player, from 5 m in front, walks round it close and kills it alive", () => {
    for (const seed of [1, 2, 3, 4]) {
      const r = fight(seed, [[5, 0]], (_i, s) => round(s.px[0] as number, s.py[0] as number, s.x, s.y, 1.5), 60);
      info(`[riot, 1 human] seed ${seed}: ${r.s.toFixed(1)} s, ${r.hits} hits, ${r.blocks} blocked, HP left ${r.hp.join("/")}`);
      expect(r.dead).toBe(true);
      expect(r.downs).toBe(0);
    }
  });

  it("TWO players, both from in front: one backs off with it, the other walks round behind", () => {
    for (const seed of [1, 2, 3, 4]) {
      const r = fight(seed, [[5, -0.5], [5, 0.5]], (i, s) => {
        const px = s.px[i] as number;
        const py = s.py[i] as number;
        const d = Math.hypot(px - s.x, py - s.y);
        if (i === 0) return d < 3 ? [px - s.x, py - s.y] : [0, 0]; // the bait: holds its look, keeps 3 m
        const bx = 2 * s.x - (s.px[0] as number); // the spot across from the bait
        const by = 2 * s.y - (s.py[0] as number);
        return Math.hypot(bx - px, by - py) < 1.5 ? [0, 0] : round(px, py, s.x, s.y, 4);
      }, 60);
      info(`[riot, 2 humans] seed ${seed}: ${r.s.toFixed(1)} s, ${r.hits} hits, ${r.blocks} blocked, HP left ${r.hp.join("/")}`);
      expect(r.dead).toBe(true);
      expect(r.downs).toBe(0);
    }
  });

  it("standing in front of it with the same aim kills nothing (liveness of the shield in these fights)", () => {
    const r = fight(1, [[5, 0]], () => [0, 0], 4);
    expect([r.dead, r.hits]).toEqual([false, 0]);
    expect(r.blocks).toBeGreaterThan(3);
  });
});

/**
 * Nobody is ever walled in: a walking player pushes zombies along. Between two parked cars or barricades (a 1 m lane, one
 * Riot zombie coming in at each end) no bullet hurts either; the player walks out, alive.
 */
describe("a player between two Riot zombies in a 1 m lane can walk out (Story 14.4)", () => {
  /** A lane along y, 1 m wide and 6 m long, its middle at (24, 16); a Riot zombie touching the player on each side. */
  function lane(hp: number) {
    const w = createWorld({ balance, seed: 1, systems: NO_WAVES });
    let n = 1;
    for (const x of [23, 24.5]) for (const y of [13, 15, 17]) expect(addBuildingAt(w, { id: n++, type: "metal_barricade", ownerId: "p0", gx: x * 2, gy: y * 2, rot: 1, hp: 1e9 })).not.toBeNull();
    const p = addPlayer(w, "p0", 24, 16);
    p.hp = hp;
    const reach = p.radiusM + riot.radiusM;
    const a = spawnZombie(w, "riot", 24, 16 - reach);
    const b = spawnZombie(w, "riot", 24, 16 + reach);
    w.zombies.facing[a] = Math.PI / 2;
    w.zombies.facing[b] = -Math.PI / 2;
    const ev: SimEvent[] = [];
    w.events.subscribe((e) => ev.push({ ...e }));
    return { w, p, ev };
  }

  it("holding one direction gets out, with at most 60 damage", () => {
    for (const way of [-1, 1]) {
      const { w, p, ev } = lane(100);
      let t = 0;
      for (; t < ticksFor(10) && Math.abs(p.y - 16) < 5; t++) {
        setInput(w, "p0", { ...NEUTRAL_INPUT, seq: t + 1, moveY: way });
        step(w, TICK_DT_S);
        if (Math.abs(p.y - 16) < 2.5) expect(Math.abs(p.x - 24)).toBeLessThanOrEqual(0.1 + 1e-6); // it is a lane
      }
      const hurt = ev.reduce((sum, e) => sum + (e.type === "player.damaged" ? e.amount : 0), 0);
      (globalThis as unknown as { console: { info(msg: string): void } }).console.info(`[riot lane] out in ${(t * TICK_DT_S).toFixed(1)} s, ${hurt} damage`);
      expect(Math.abs(p.y - 16)).toBeGreaterThanOrEqual(5);
      expect(hurt).toBeGreaterThan(0); // they did shove
      expect(hurt).toBeLessThanOrEqual(60);
      expect(p.status).toBe("alive");
    }
  });
});
