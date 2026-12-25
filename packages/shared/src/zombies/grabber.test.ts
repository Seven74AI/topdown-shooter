/** Story 15.7: a Grabber holds one player. Rules with an "ignored by" or "first" have a Walker in its place as the control. */
import { describe, expect, it } from "vitest";
import { botInput, botConfigOf, botViewFromWorld, createBotView } from "../bots/botPolicy";
import { addBuildingAt, buildingStats, type Building } from "../buildings/buildings";
import { smartTarget } from "../buildings/smartTurret";
import { turretStats } from "../buildings/turret";
import { assistAim } from "../combat/aimAssist";
import { createThrowAim, throwDirection } from "../combat/consumables";
import { applyZombieDamage, knockbackShare } from "../combat/damage";
import { activeSlot } from "../combat/loadout";
import { loadBalance } from "../config/balance";
import { BUILD_GRID_M, TICK_DT_S } from "../config/constants";
import type { SimEvent } from "../core/simEvents";
import { ticksFor } from "../core/time";
import { createWorld, setInput, step, type World } from "../core/world";
import { snapshotWorld, worldDigest } from "../core/worldSnapshot";
import { throwStatsOf } from "../economy/consumables";
import { PLACEHOLDER_MAP } from "../map/placeholderMap";
import { NEUTRAL_INPUT, VIEW_TICK_SCALE, type PlayerInput } from "../net/input";
import { GRAB, clampGrabAim, grabAim, isGrabbed, offerGrab, readGrab, stepGrab } from "../player/grab";
import { holdPlayer, returnPlayer } from "../player/hold";
import { knockPlayerBy } from "../player/knockback";
import { addPlayer, type PlayerState } from "../player/player";
import { endRun, openEvacVote, startBuild, startWave } from "../run/runStateMachine";
import { beginExtract } from "../run/extract";
import { saveDigest } from "../save/runSave";
import { updateWaves } from "../waves/waveDirector";
import { skippedInputWeaponTick } from "../combat/firing";
import { grabberStats } from "./grabber";
import { isRushing } from "./screamer";
import { killZombie, removeZombie, spawnZombie } from "./zombiePool";
import { ZOMBIE_STATE, zombieTypeIndex, type ZombieTypeId } from "./zombieTypes";

const balance = loadBalance();
const G = balance.zombies.types.grabber!;
const g = G.grab!;
const OPEN = ticksFor(g.openS);
const CLOSE = ticksFor(g.closeS);
const HOLD = ticksFor(g.holdS);
const ALONE = ticksFor(g.aloneS);
const SLIP = ticksFor(g.slipS);
const SAFE = ticksFor(g.safeS);
const GUARDS = ["grabber", "walker"] as const;
const noop = (): void => {};

interface Scene {
  w: World;
  p: PlayerState;
  friend: PlayerState | null;
  ev: SimEvent[];
  seq: number;
}
/** p0 at (20, 16), a friend far off at (40, 28); a wave runs, nothing spawns. */
function open(friend = true): Scene {
  const w = createWorld({ balance, seed: 1, map: PLACEHOLDER_MAP, systems: { waves: noop } });
  w.run.phase = "wave";
  const p = addPlayer(w, "p0", 20, 16);
  const f = friend ? addPlayer(w, "p1", 40, 28) : null;
  const ev: SimEvent[] = [];
  w.events.subscribe((e) => ev.push({ ...e }));
  return { w, p, friend: f, ev, seq: 0 };
}
const run = (s: Scene, n = 1, input: Partial<PlayerInput> = {}): void => {
  for (let i = 0; i < n; i++) {
    setInput(s.w, "p0", { ...NEUTRAL_INPUT, seq: ++s.seq, ...input });
    step(s.w, TICK_DT_S);
  }
};
/** Runs until `ok` (at most `max` ticks); how many it took, or -1. */
const until = (s: Scene, ok: () => boolean, max = 400, input: Partial<PlayerInput> = {}): number => {
  for (let n = 1; n <= max; n++) {
    run(s, 1, input);
    if (ok()) return n;
  }
  return -1;
};
const put = (s: Scene, type: ZombieTypeId, x: number, y: number): number => spawnZombie(s.w, type, x, y);
/** p0 in the arms of a Grabber that stood 1 m west of them. */
function held(friend = true): Scene & { id: number } {
  const s = open(friend);
  const id = put(s, "grabber", 19, 16);
  expect(until(s, () => isGrabbed(s.p), 40)).toBeGreaterThan(0);
  return Object.assign(s, { id });
}
const stateOf = (s: Scene, id: number): number => s.w.zombies.state[id] as number;
const dist = (s: Scene, id: number): number => Math.hypot((s.w.zombies.x[id] as number) - s.p.x, (s.w.zombies.y[id] as number) - s.p.y);
const build = (s: Scene, type: string, x: number, y: number, rot: 0 | 1 = 0): Building =>
  addBuildingAt(s.w, { id: s.w.buildings.nextId, type, ownerId: "p0", gx: x / BUILD_GRID_M, gy: y / BUILD_GRID_M, rot, hp: buildingStats(balance, type)!.hp })!;

describe("Story 15.7: the Grabber's grab", () => {
  it("has the agreed numbers; the cast brings it as a Hunter", () => {
    expect(G).toMatchObject({ hp: 30, speedMps: 1.3, damage: 10, reward: 10, maxAlive: 2, hearsScream: true });
    expect(g).toMatchObject({ reachM: 1.15, openS: 0.8, holdS: 5, aloneS: 2, slipS: 1, safeS: 3, missM: 2, holdM: 0.64 });
    expect(g.hurt / g.hurtEveryS).toBe(5); // HP a second
    expect(g.aimCos).toBe(0.5); // 60 degrees either side
    expect(balance.waves.cast.families[1]).toContain("grabber");
    expect(balance.waves.cast.share.grabber).toEqual({ arrivePct: 2, pct: 3 });
  });

  it("warns within 1.15 m for 0.8 s, standing still, then holds; a Walker never does", () => {
    for (const type of GUARDS) {
      const s = open();
      s.p.hp = s.p.maxHp = 1e6;
      const id = put(s, type, 17.5, 16);
      const n = until(s, () => stateOf(s, id) === ZOMBIE_STATE.WINDUP, 80);
      if (type === "walker") {
        expect([n, isGrabbed(s.p)]).toEqual([-1, false]);
        continue;
      }
      expect(dist(s, id)).toBeLessThanOrEqual(g.reachM);
      expect(dist(s, id)).toBeGreaterThan(g.reachM - (G.speedMps * TICK_DT_S + 0.01));
      const x = s.w.zombies.x[id];
      expect(until(s, () => stateOf(s, id) !== ZOMBIE_STATE.WINDUP)).toBe(OPEN);
      expect([s.w.zombies.x[id], stateOf(s, id)]).toEqual([x, ZOMBIE_STATE.SNATCH]);
      expect(until(s, () => isGrabbed(s.p))).toBe(1 + CLOSE);
      expect(stateOf(s, id)).toBe(ZOMBIE_STATE.HOLD);
      expect(dist(s, id)).toBeCloseTo(g.holdM, 5);
    }
  });

  it("5 health a second for 5 s with a friend standing (25 in all), 2 s without (10); then helpless 1 s, and 3 s nobody can grab them", () => {
    for (const friend of [true, false]) {
      const s = held(friend);
      const hp0 = s.p.maxHp;
      const n = 1 + until(s, () => !isGrabbed(s.p));
      expect(n).toBe(1 + (friend ? HOLD : ALONE));
      expect(hp0 - s.p.hp).toBe(friend ? 25 : 10);
      expect(stateOf(s, s.id)).toBe(ZOMBIE_STATE.SLIP);
      const hits = grabberStats.hits;
      const warned = until(s, () => stateOf(s, s.id) === ZOMBIE_STATE.WINDUP, 200);
      expect(warned).toBeGreaterThanOrEqual(SAFE - 1);
      expect(warned).toBeLessThanOrEqual(SAFE + 2);
      expect(warned).toBeGreaterThan(SLIP);
      expect(grabberStats.hits).toBe(hits);
    }
  });

  it("whoever walks out in the 0.8 s is free (the very last tick: `grabberReview.test.ts`); it stands helpless for 1 s", () => {
    for (const leaveAt of [1, OPEN - 6]) {
      const s = open();
      const id = put(s, "grabber", 19, 16);
      expect(until(s, () => stateOf(s, id) === ZOMBIE_STATE.WINDUP)).toBeGreaterThan(0);
      run(s, leaveAt);
      expect(until(s, () => stateOf(s, id) === ZOMBIE_STATE.SLIP, 60, { moveX: 1 })).toBeGreaterThan(0);
      expect([s.p.grabPhase, s.p.hp]).toEqual([GRAB.NONE, s.p.maxHp]);
      const x = s.w.zombies.x[id];
      expect(until(s, () => stateOf(s, id) !== ZOMBIE_STATE.SLIP)).toBe(SLIP);
      expect(s.w.zombies.x[id]).not.toBeNaN();
      expect(Math.abs((s.w.zombies.x[id] as number) - (x as number))).toBeLessThanOrEqual(G.speedMps * TICK_DT_S + 1e-6);
    }
  });

  it("snatches only at its front half; at the nearest of two; one behind a wall is out of reach", () => {
    const behind = open();
    const a = put(behind, "grabber", 19, 16);
    until(behind, () => stateOf(behind, a) === ZOMBIE_STATE.WINDUP);
    behind.p.x = behind.p.prevX = 18; // 1 m behind it
    expect(until(behind, () => stateOf(behind, a) !== ZOMBIE_STATE.WINDUP)).toBeGreaterThan(0);
    expect([stateOf(behind, a), behind.p.grabPhase]).toEqual([ZOMBIE_STATE.SLIP, GRAB.NONE]);

    const two = open();
    const f = two.friend!;
    const b = put(two, "grabber", 19, 16);
    until(two, () => stateOf(two, b) === ZOMBIE_STATE.WINDUP);
    f.x = f.prevX = 19.5;
    f.y = f.prevY = 16.7; // 0.86 m, the player 1 m
    until(two, () => isGrabbed(f) || isGrabbed(two.p));
    expect([isGrabbed(f), isGrabbed(two.p)]).toEqual([true, false]);

    for (const wall of [true, false]) {
      const s = open();
      if (wall) build(s, "wood_barricade", 19.5, 15, 1); // its corner is on the line between the two
      s.p.x = s.p.prevX = 20.05;
      s.p.y = s.p.prevY = 14.6;
      const id = put(s, "grabber", 19.15, 15.3);
      s.w.zombies.holdTicks[id] = 100; // it stays there
      expect(until(s, () => stateOf(s, id) === ZOMBIE_STATE.WINDUP, 20) > 0, `wall ${wall}`).toBe(!wall);
    }
  });

  it("two of them: only one holds; the other can't take the same player, nor in the 3 s after", () => {
    const s = open();
    const a = put(s, "grabber", 19, 16);
    const b = put(s, "grabber", 21, 16);
    until(s, () => isGrabbed(s.p));
    let both = 0;
    until(s, () => {
      if (stateOf(s, a) === ZOMBIE_STATE.HOLD && stateOf(s, b) === ZOMBIE_STATE.HOLD) both++;
      return !isGrabbed(s.p);
    });
    expect(both).toBe(0);
    expect(s.p.maxHp - s.p.hp).toBe(25);
    run(s, SAFE - 2);
    expect(s.p.grabPhase).toBe(GRAB.NONE);
  });

  it("the friend goes down in the hold: 2 s in all, never less than already served", () => {
    const total = (downAt: number): number => {
      const s = held();
      run(s, downAt - 1);
      s.friend!.hp = 0;
      s.friend!.status = "downed";
      s.friend!.downedTicksLeft = 9999;
      return downAt + until(s, () => !isGrabbed(s.p));
    };
    expect(total(10)).toBe(1 + ALONE);
    expect(total(ALONE - 1)).toBe(1 + ALONE);
    const late = total(60);
    expect(late).toBeGreaterThanOrEqual(60);
    expect(late).toBeLessThanOrEqual(62);
  });

  it("killed while its arms close, in the middle and on the last tick: free at once, not a point more", () => {
    for (const at of [-CLOSE, 0, 37, HOLD - 1]) {
      const s = open();
      const id = put(s, "grabber", 19, 16);
      until(s, () => stateOf(s, id) === ZOMBIE_STATE.SNATCH);
      run(s, 1 + CLOSE + at);
      expect(s.p.grabPhase, `at ${at}`).toBe(at < 0 ? GRAB.CAUGHT : GRAB.HELD);
      const hp = s.p.hp;
      // (between two ticks, so the coming one still belongs to the hold)
      killZombie(s.w, id, "p1", "pistol");
      run(s, 2, { moveX: 1 });
      expect([s.p.grabPhase, s.p.hp]).toEqual([GRAB.NONE, hp]);
      const x = s.p.x;
      run(s, 1, { moveX: 1 });
      expect(s.p.x).toBeGreaterThan(x);
    }
  });

  it("the held player's own grenade, thrown as the arms close, kills it and frees them (from inside a hold none reaches it)", () => {
    const s = open();
    const id = put(s, "grabber", 19, 16);
    s.p.consumable = "grenades";
    s.p.consumableCount = 2;
    until(s, () => stateOf(s, id) === ZOMBIE_STATE.SNATCH);
    s.w.zombies.hp[id] = 1;
    run(s, 1, { aimX: -0.01, consumable: true }); // as near as it goes, over it
    expect(s.p.consumableCount).toBe(1);
    expect(until(s, () => isGrabbed(s.p), 10)).toBeGreaterThan(0);
    const n = until(s, () => !isGrabbed(s.p), HOLD);
    expect(n).toBeGreaterThan(0);
    expect(n).toBeLessThan(20);
    expect(s.ev.filter((e) => e.type === "zombie.killed").map((e) => e.zombieId)).toEqual([id]);

    const h = held();
    h.p.consumable = "grenades";
    h.p.consumableCount = 1;
    h.w.zombies.hp[h.id] = 1;
    run(h, 1, { aimX: -0.01, consumable: true });
    expect(h.p.consumableCount).toBe(0);
    expect(until(h, () => !isGrabbed(h.p))).toBeGreaterThan(HOLD - 5);
  });

  it("its health: a hold ends when the player goes down, and it lets go", () => {
    const s = held();
    s.p.hp = 3;
    expect(until(s, () => s.p.status === "downed", 30)).toBeGreaterThan(0);
    expect(s.p.grabPhase).toBe(GRAB.NONE);
    run(s, 2);
    expect(stateOf(s, s.id)).toBe(ZOMBIE_STATE.SLIP);
    expect(s.ev.filter((e) => e.type === "player.downed")).toHaveLength(1);
  });

  it("a god-mode player is held and hurt nothing", () => {
    const s = open();
    s.w.debug.godMode = true;
    put(s, "grabber", 19, 16);
    expect(until(s, () => isGrabbed(s.p))).toBeGreaterThan(0);
    expect(until(s, () => !isGrabbed(s.p))).toBe(HOLD);
    expect(s.p.hp).toBe(s.p.maxHp);
  });

  it("hits a barricade in its way for 10, and breaks in like any other", () => {
    const s = open(false);
    const ring = [
      ...[18, 20].flatMap((x) => [build(s, "wood_barricade", x, 13.5), build(s, "wood_barricade", x, 18)]),
      ...[14, 16].flatMap((y) => [build(s, "wood_barricade", 17.5, y, 1), build(s, "wood_barricade", 22, y, 1)]),
    ];
    expect(ring.every(Boolean)).toBe(true);
    const full = ring[0]!.hp;
    put(s, "grabber", 16, 16);
    const lost = (): number => ring.reduce((n, b) => n + (full - b.hp), 0);
    expect(until(s, () => lost() > 0, 200)).toBeGreaterThan(0);
    expect(lost()).toBe(10);
  });
});

describe("Story 15.7: the held player", () => {
  it("neither walks nor is pushed, knocked, slowed out of it; a free one is", () => {
    for (const hold of [true, false]) {
      const s: Scene = hold ? held() : open();
      if (!hold) run(s, 5);
      const [x, y] = [s.p.x, s.p.y];
      knockPlayerBy(s.p, 19, 16, 2, 0.3);
      put(s, "brute", s.p.x + 0.9, s.p.y);
      run(s, 12, { moveY: 1 });
      expect(s.p.x === x && s.p.y === y, `held ${hold}`).toBe(hold);
      if (hold) expect(isGrabbed(s.p)).toBe(true);
    }
  });

  it("a swap tap does nothing, a reload runs, the quick item works", () => {
    const s = held();
    s.p.loadout.slots[1] = { weapon: "shotgun", ammo: 2, reloadTicks: 0, cooldownS: 0, level: 1 };
    run(s, 1, { swap: true });
    expect([s.p.loadout.swapTicks, s.p.loadout.active]).toEqual([0, 0]);
    activeSlot(s.p.loadout).ammo = 0;
    activeSlot(s.p.loadout).reloadTicks = 10;
    expect(until(s, () => activeSlot(s.p.loadout).ammo > 0, 60)).toBe(10);
    expect(isGrabbed(s.p)).toBe(true);
    s.p.consumable = "medkit";
    s.p.consumableCount = 1;
    const hp = s.p.hp;
    run(s, 1, { consumable: true });
    expect(s.p.consumableCount).toBe(0);
    expect(s.p.hp).toBeGreaterThan(hp);
    until(s, () => !isGrabbed(s.p));
    run(s, 1, { swap: true });
    expect(s.p.loadout.swapTicks).toBeGreaterThan(0); // free: it swaps
  });

  it("can bring a friend back up", () => {
    const s = held();
    const f = s.friend!;
    f.x = f.prevX = s.p.x + 0.6;
    f.y = f.prevY = s.p.y;
    f.hp = 0;
    f.status = "downed";
    f.downedTicksLeft = 9999;
    run(s, 10);
    expect([isGrabbed(s.p), f.reviverId]).toEqual([true, "p0"]);
    expect(f.reviveTicks).toBeGreaterThan(0);
  });

  it("the aim stays within 60 degrees of straight away, swept in 0.01 degree steps; its length stays", () => {
    const s = held();
    const away = Math.atan2(s.p.grabDy, s.p.grabDx);
    const off = (a: number): number => Math.abs(Math.atan2(Math.sin(a - away), Math.cos(a - away))) * (180 / Math.PI);
    let turned = 0;
    for (let k = 0; k < 36000; k++) {
      const a = (k / 36000) * 2 * Math.PI;
      clampGrabAim(s.p, Math.cos(a) * 0.7, Math.sin(a) * 0.7, g);
      const got = Math.atan2(grabAim.y, grabAim.x);
      expect(off(got)).toBeLessThanOrEqual(60 + 1e-6);
      expect(Math.hypot(grabAim.x, grabAim.y)).toBeCloseTo(0.7, 9);
      if (off(a) < 60 - 1e-6) expect([grabAim.x, grabAim.y]).toEqual([Math.cos(a) * 0.7, Math.sin(a) * 0.7]);
      else {
        turned++;
        if (off(a) < 179.9) expect(Math.abs(off(got) - 60)).toBeLessThan(1e-6);
        if (off(a) < 179.9) expect(Math.sign(Math.sin(got - away))).toBe(Math.sign(Math.sin(a - away))); // the nearer edge
      }
    }
    expect(turned).toBeGreaterThan(20000);
  });

  it("shoots all round for the whole hold and never hits the one that holds them, but does hit one in front", () => {
    const s = held();
    s.w.zombies.hp[s.id] = 1e6;
    s.p.hp = s.p.maxHp = 1e6;
    const front = put(s, "sleeper", 24, 16);
    s.w.zombies.state[front] = ZOMBIE_STATE.CHASE;
    s.w.zombies.hp[front] = 1e6;
    let k = 0;
    let faced = 0;
    until(s, () => {
      k++;
      activeSlot(s.p.loadout).ammo = 12;
      const a = k * 0.35;
      s.seq++;
      setInput(s.w, "p0", { ...NEUTRAL_INPUT, seq: s.seq, fire: true, aimX: k % 3 === 0 ? 1 : Math.cos(a), aimY: k % 3 === 0 ? 0 : Math.sin(a) });
      step(s.w, TICK_DT_S);
      if (!isGrabbed(s.p)) return true;
      faced++;
      expect(s.p.facingX * s.p.grabDx + s.p.facingY * s.p.grabDy).toBeGreaterThanOrEqual(0.5 * Math.hypot(s.p.grabDx, s.p.grabDy) - 1e-6);
      return false;
    }, HOLD);
    expect(faced).toBeGreaterThan(40);
    expect(s.w.zombies.hp[s.id]).toBe(1e6);
    expect(s.w.zombies.hp[front]).toBeLessThan(1e6);
  });

  it("a throw without an aim goes where the arms let them, never at the holder", () => {
    for (const hold of [true, false]) {
      const s: Scene = hold ? held() : open();
      if (!hold) put(s, "walker", 19, 16);
      const t = throwStatsOf(balance, "grenades")!;
      const out = createThrowAim();
      s.p.lastAimTicks = 0;
      throwDirection(s.w, s.p, NEUTRAL_INPUT, t, out);
      expect([out.source, out.dx > 0], `held ${hold}`).toEqual(hold ? ["facing", true] : ["zombie", false]);
      s.p.lastAimTicks = 5;
      s.p.lastAimX = -1;
      s.p.lastAimY = 0;
      throwDirection(s.w, s.p, NEUTRAL_INPUT, t, out);
      expect(out.source).toBe("memory");
      expect(out.dx).toBeCloseTo(hold ? 0.5 : -1, 2);
    }
  });

  it("the wire's text brings back every number, also negative ones", () => {
    const s = held();
    expect(s.p.grabWire).not.toBe("");
    const q = addPlayer(createWorld({ balance, seed: 1, map: PLACEHOLDER_MAP }), "p0", 0, 0);
    readGrab(q, s.p.grabWire);
    for (const k of ["grabPhase", "grabBy", "grabX", "grabY", "grabFx", "grabFy", "grabTick", "grabEndTick", "grabDx", "grabDy", "grabWire"] as const) expect(q[k], k).toBe(s.p[k]);
    readGrab(q, "3,7,-1500,2250,-127,0,900,1004,0,-127");
    expect([q.grabX, q.grabY, q.grabFx, q.grabDy, q.grabEndTick]).toEqual([-1.5, 2.25, -127, -127, 1004]);
    readGrab(q, "");
    expect([q.grabPhase, q.grabEndTick]).toEqual([0, 0]);
  });
});

describe("Story 15.7: the Grabber among the others", () => {
  it("bullets don't push it off while it holds; a warning one and a Walker are pushed", () => {
    const s = held();
    expect(knockbackShare(s.w, s.id)).toBe(0);
    const w = put(s, "walker", 30, 20);
    expect(knockbackShare(s.w, w)).toBe(1);
    const x = s.w.zombies.x[s.id];
    s.w.zombies.hp[s.id] = 1000;
    applyZombieDamage(s.w, s.id, 5, -1, 0, 0.5, "p1", "pistol");
    s.w.zombies.hp[w] = 1000;
    applyZombieDamage(s.w, w, 5, -1, 0, 0.5, "p1", "pistol");
    expect([s.w.zombies.x[s.id], s.w.zombies.x[w]]).toEqual([x, 29.5]);
    put(s, "brute", (x as number) - 0.6, 16); // leans on it
    run(s, 10);
    expect([s.w.zombies.x[s.id], stateOf(s, s.id)]).toEqual([x, ZOMBIE_STATE.HOLD]);
  });

  it("in a bear trap it holds from where it is", () => {
    const s = open();
    const id = put(s, "grabber", 19, 16);
    s.w.zombies.holdTicks[id] = 200;
    expect(until(s, () => isGrabbed(s.p), 60)).toBeGreaterThan(0);
    run(s, 5);
    expect([s.w.zombies.x[id], s.w.zombies.y[id], stateOf(s, id)]).toEqual([19, 16, ZOMBIE_STATE.HOLD]);
  });

  it("among the wave's last it rushes, but a hold goes on; it is marked all the time", () => {
    const s = held();
    s.w.zombies.waveZombie[s.id] = 1;
    s.w.waves.rushing = true;
    run(s, 5);
    expect([stateOf(s, s.id), isRushing(s.w, s.id), isGrabbed(s.p)]).toEqual([ZOMBIE_STATE.HOLD, true, true]);
    until(s, () => stateOf(s, s.id) !== ZOMBIE_STATE.HOLD);
    expect([stateOf(s, s.id), isRushing(s.w, s.id)]).toEqual([ZOMBIE_STATE.SLIP, true]);
    until(s, () => stateOf(s, s.id) !== ZOMBIE_STATE.SLIP);
    expect(stateOf(s, s.id)).toBe(ZOMBIE_STATE.RUSH);
  });

  it("a scream hurries it when it walks, and breaks neither a warning nor a hold", () => {
    const scream = (s: Scene): void => {
      const id = put(s, "screamer", 24, 20);
      s.w.zombies.state[id] = ZOMBIE_STATE.WINDUP;
      s.w.zombies.spitTicks[id] = 1;
    };
    const walks = open();
    const w = put(walks, "grabber", 12, 16);
    scream(walks);
    run(walks, 2);
    const x = walks.w.zombies.x[w] as number;
    run(walks, 4);
    expect((walks.w.zombies.x[w] as number) - x).toBeGreaterThan(4 * TICK_DT_S * G.speedMps * 1.5);
    const holds = held();
    scream(holds);
    run(holds, 10);
    expect([stateOf(holds, holds.id), isGrabbed(holds.p)]).toEqual([ZOMBIE_STATE.HOLD, true]);
    const warns = open();
    const id = put(warns, "grabber", 19, 16);
    until(warns, () => stateOf(warns, id) === ZOMBIE_STATE.WINDUP);
    scream(warns);
    expect(until(warns, () => stateOf(warns, id) === ZOMBIE_STATE.SNATCH)).toBe(OPEN);
  });

  it("a Smart turret and a teammate's aim assist take the holder before a nearer Walker; a Walker in its place not", () => {
    for (const guard of GUARDS) {
      const w = createWorld({ balance, seed: 1, map: PLACEHOLDER_MAP, systems: { waves: noop, zombies: noop } });
      w.run.phase = "wave";
      addPlayer(w, "p1", 45, 28);
      const b = addBuildingAt(w, { id: 1, type: "smart_turret", ownerId: "p1", gx: 24 / BUILD_GRID_M, gy: 15.5 / BUILD_GRID_M, rot: 0, hp: 100 })!;
      const [cx, cy] = [(b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2];
      const near = spawnZombie(w, "walker", cx - 3, cy);
      const far = spawnZombie(w, guard, cx + 6, cy);
      if (guard === "grabber") w.zombies.state[far] = ZOMBIE_STATE.HOLD;
      step(w, TICK_DT_S);
      const t = turretStats(balance, "smart_turret")!;
      expect(smartTarget(w, b, t, t.smart!, cx, cy, TICK_DT_S), guard).toBe(guard === "grabber" ? far : near);

      // Aim assist: two in the cone, the nearer one a Walker.
      const a = createWorld({ balance, seed: 1, map: PLACEHOLDER_MAP, systems: { waves: noop, zombies: noop } });
      a.run.phase = "wave";
      addPlayer(a, "p1", 10, 10);
      const wn = spawnZombie(a, "walker", 15.6, 10.5);
      const wh = spawnZombie(a, guard, 18, 9.1);
      if (guard === "grabber") a.zombies.state[wh] = ZOMBIE_STATE.HOLD;
      step(a, TICK_DT_S);
      const out = { x: 0, y: 0 };
      expect(assistAim(a, 10.6, 10, 1, 0, 12, out), guard).toBe(guard === "grabber" ? wh : wn);
    }
  });

  it("bots: the free one nearest to it shoots the holder first; a warned one walks out; a held one looks ahead", () => {
    const view = createBotView();
    const out = { ...NEUTRAL_INPUT };
    for (const guard of GUARDS) {
      const s = open();
      const f = s.friend!;
      f.x = f.prevX = 26;
      f.y = f.prevY = 16;
      const id = put(s, guard, 19.4, 16);
      const near = put(s, "walker", 26, 19);
      if (guard === "grabber") {
        s.w.zombies.state[id] = ZOMBIE_STATE.HOLD;
        Object.assign(s.p, { grabPhase: GRAB.HELD, grabBy: id, grabDx: 127, grabDy: 0 });
      }
      botViewFromWorld(s.w, "p1", view);
      expect(view.shotZombie?.x, guard).toBe(s.w.zombies.x[guard === "grabber" ? id : near]);
      // The held one: only what is in front of them.
      put(s, "walker", 23, 16);
      botViewFromWorld(s.w, "p0", view);
      expect(view.shotZombie?.x, guard).toBe(guard === "grabber" ? 23 : 19.399999618530273);
    }
    for (const guard of GUARDS) {
      const s = open(false);
      const id = put(s, guard, 19, 16);
      s.w.zombies.state[id] = ZOMBIE_STATE.WINDUP;
      botViewFromWorld(s.w, "p0", view);
      expect(view.grabAwayX > 0, guard).toBe(guard === "grabber");
      expect(Math.abs(view.grabAwayY)).toBe(0);
      botInput(view, { ...botConfigOf(balance), keepDistanceM: 0 }, 1, out);
      expect(out.moveX, guard).toBe(guard === "grabber" ? 1 : 0);
    }
  });
});

describe("Story 15.7: every way out of a wave", () => {
  const ways: Record<string, (s: Scene) => void> = {
    "the endless vote": (s) => {
      s.w.waves.number = 10;
      openEvacVote(s.w);
    },
    "the end of the run": (s) => endRun(s.w),
    "the extraction": (s) => beginExtract(s.w),
    "a dropped player's held seat": (s) => void holdPlayer(s.w, "p0"),
  };
  for (const [name, out] of Object.entries(ways)) {
    it(`${name}: nobody is held, nothing is left`, () => {
      const s = held();
      out(s);
      for (const k of ["grabPhase", "grabBy", "grabTick", "grabEndTick", "grabServed", "grabSafeTick", "grabDx", "grabDy"] as const) expect(s.p[k], k).toBe(0);
      expect([s.p.grabWire, s.p.grabHurts]).toEqual(["", false]);
    });
  }

  it("a build phase: it costs nothing more and is over at once; the 3 s run out in it", () => {
    const s = held();
    const hp = s.p.hp;
    s.p.hp = s.p.maxHp; // (the build phase heals)
    startBuild(s.w);
    run(s, 2);
    expect([s.p.grabPhase, s.p.hp >= hp]).toEqual([GRAB.NONE, true]);
    expect(s.p.grabSafeTick - s.w.tick).toBeLessThanOrEqual(SAFE);
    expect(s.w.run.buildTicksLeft).toBeGreaterThan(SAFE);
  });

  it("coming back after a drop: free, and the Grabber lets go", () => {
    const s = held();
    holdPlayer(s.w, "p0");
    run(s, 2);
    expect(stateOf(s, s.id)).toBe(ZOMBIE_STATE.SLIP);
    expect(returnPlayer(s.w, "p0")).toBe(true);
    expect(s.w.players.get("p0")!.grabPhase).toBe(GRAB.NONE);
  });

  it("a Grabber taken off the map frees its player (another one in its slot: `grabberReview.test.ts`)", () => {
    const s = held();
    removeZombie(s.w, s.id);
    run(s, 2);
    expect(s.p.grabPhase).toBe(GRAB.NONE);
  });

  it("a snapshot has the hold's fields only while there is one, a save never", () => {
    const s = open();
    run(s, 3);
    const keys = (): string[] => Object.keys((snapshotWorld(s.w).players[0] as unknown as [string, object])[1]);
    expect(keys().some((k) => k.startsWith("grab"))).toBe(false);
    const [snap, save] = [worldDigest(s.w), saveDigest(s.w)];
    Object.assign(s.p, { grabPhase: GRAB.HELD, grabBy: 3, grabWire: "x" });
    expect(keys()).toContain("grabPhase");
    expect(worldDigest(s.w)).not.toBe(snap);
    expect(saveDigest(s.w)).toBe(save);
  });
});

/** The view (in ticks) as an input tells it. */
const seen = (tick: number): PlayerInput => ({ ...NEUTRAL_INPUT, seq: 1, viewTick: Math.round(tick * VIEW_TICK_SCALE) });

describe("Story 15.7: when a hold begins and ends, by what the player has seen", () => {
  /** p0 offered to a Grabber 1 m west of them at tick 100, the World at `now`; far off, nothing else moves. */
  function offered(now = 100, end = 100 + CLOSE + HOLD): Scene {
    const s = open();
    s.w.tick = now;
    offerGrab(s.p, 5, 19, 16, 1, 0, 100, end);
    return s;
  }
  it("the server takes a view of the present at most, one `viewLateS` old at least, and waits `lateS` for a silent phone", () => {
    const LATE = ticksFor(g.viewLateS);
    const ahead = offered(99);
    stepGrab(ahead.w, ahead.p, seen(900), true, true);
    expect(ahead.p.grabPhase).toBe(GRAB.OFFERED);
    const waits = offered(100 + LATE - 1);
    stepGrab(waits.w, waits.p, seen(50), true, true);
    expect(waits.p.grabPhase).toBe(GRAB.OFFERED);
    waits.w.tick++;
    stepGrab(waits.w, waits.p, seen(50), true, true);
    expect(waits.p.grabPhase).toBe(GRAB.CAUGHT);
    // a tick without a new input: only time runs, whatever the last one had seen
    const silent = offered(100 + ticksFor(g.lateS) - 1);
    stepGrab(silent.w, silent.p, undefined, true, false);
    expect(silent.p.grabPhase).toBe(GRAB.OFFERED);
    silent.w.tick++;
    stepGrab(silent.w, silent.p, undefined, true, false);
    expect(silent.p.grabPhase).toBe(GRAB.CAUGHT);
    const quiet = offered(110);
    stepGrab(quiet.w, quiet.p, seen(110), true, false);
    expect(quiet.p.grabPhase).toBe(GRAB.OFFERED);
    stepGrab(quiet.w, quiet.p, seen(110), true, true);
    expect(quiet.p.grabPhase).toBe(GRAB.HELD);
  });

  it("while the arms close: whoever is beyond `missM` or behind a wall when they shut is free", () => {
    const at = (x: number, wall = false): number => {
      const s = offered();
      stepGrab(s.w, s.p, seen(100), true, true);
      expect(s.p.grabPhase).toBe(GRAB.CAUGHT);
      if (wall) build(s, "wood_barricade", 19.5, 15, 1);
      s.p.x = s.p.prevX = x;
      s.w.tick = 100 + CLOSE;
      stepGrab(s.w, s.p, seen(100 + CLOSE), true, true);
      return s.p.grabPhase;
    };
    expect(at(19 + g.missM - 0.01)).toBe(GRAB.HELD);
    expect(at(19 + g.missM + 0.01)).toBe(GRAB.NONE);
    expect(at(20.2, true)).toBe(GRAB.NONE);
    expect(at(20.2)).toBe(GRAB.HELD);
  });

  it("a phone that hears it is down lets go by itself", () => {
    const s = offered();
    s.p.status = "downed";
    expect(stepGrab(s.w, s.p, seen(100 + CLOSE), false, true)).toBe(false);
    expect([s.p.grabPhase, s.p.grabWire]).toEqual([GRAB.NONE, ""]);
  });

  it("an input the server skips has seen what it has seen: it can end a hold", () => {
    const s = offered(200, 200);
    s.p.grabPhase = GRAB.HELD;
    skippedInputWeaponTick(s.w, "p0", seen(199));
    expect(s.p.grabPhase).toBe(GRAB.HELD);
    skippedInputWeaponTick(s.w, "p0", seen(200));
    expect(s.p.grabPhase).toBe(GRAB.NONE);
  });

  it("a slow line's hold goes on until the player sees its end, but costs no more: not past its length, not once the Grabber is dead", () => {
    for (const killed of [false, true]) {
      const s = open();
      const id = put(s, "grabber", 19, 16);
      let lag = killed ? 20 : 2; // 2: the line gets slower while they are held: on the server the hold lasts longer than 5 s
      const late = (n: number): void => {
        for (let i = 0; i < n; i++) run(s, 1, { viewTick: (s.w.tick + 1 - lag) * VIEW_TICK_SCALE });
      };
      for (let i = 0; i < 90 && !isGrabbed(s.p); i++) late(1);
      lag = 20;
      late(24);
      if (killed) killZombie(s.w, id, "p1", "pistol");
      const hp = s.p.hp;
      const from = s.w.tick;
      while (isGrabbed(s.p) && s.w.tick < from + 300) late(1);
      expect(s.w.tick - from).toBeGreaterThan(killed ? lag - 3 : HOLD - 24 + 10);
      expect(killed ? hp - s.p.hp : s.p.maxHp - s.p.hp).toBe(killed ? 0 : 25);
    }
  });

  it("alone, the first word of it already says 2 s; with a friend 5 s", () => {
    for (const friend of [true, false]) {
      const s = open(friend);
      const id = put(s, "grabber", 19, 16);
      until(s, () => stateOf(s, id) === ZOMBIE_STATE.SNATCH);
      expect(s.p.grabEndTick - s.p.grabTick).toBe(CLOSE + (friend ? HOLD : ALONE));
    }
  });
});

describe("Story 15.7: whom it leaves alone", () => {
  it("a downed one, and one who has just come back (protected); without either it warns", () => {
    for (const [why, on] of [["downed", true], ["protected", true], ["neither", false]] as const) {
      const s = open();
      if (why === "downed") Object.assign(s.p, { hp: 0, status: "downed", downedTicksLeft: 9999 });
      if (why === "protected") s.p.protectTicks = 9999;
      const id = put(s, "grabber", 19, 16);
      s.w.zombies.holdTicks[id] = 9999; // it stays there
      expect(until(s, () => stateOf(s, id) === ZOMBIE_STATE.WINDUP, 40) < 0, why).toBe(on);
    }
  });

  it("the one it reached for is in another's arms: it lets go of nobody", () => {
    const s = held();
    const other = put(s, "grabber", 21, 17);
    s.w.zombies.state[other] = ZOMBIE_STATE.SNATCH;
    s.w.zombies.spitTarget[other] = "p0";
    run(s, 1);
    expect([stateOf(s, other), stateOf(s, s.id), s.p.grabBy]).toEqual([ZOMBIE_STATE.SLIP, ZOMBIE_STATE.HOLD, s.id]);
  });

  it("a wall between it and the place behind the player: it holds from where it is", () => {
    for (const wall of [true, false]) {
      const s = open();
      const id = put(s, "grabber", 19, 16);
      until(s, () => s.p.grabPhase === GRAB.CAUGHT);
      const x = s.w.zombies.x[id];
      s.p.grabPhase = GRAB.HELD; // closed just now, straight north; then the place behind them is south of a wall
      s.p.grabDx = 0;
      s.p.grabDy = -127;
      if (wall) build(s, "wood_barricade", 19, 16.5, 0);
      run(s, 1);
      expect(stateOf(s, id)).toBe(ZOMBIE_STATE.HOLD);
      expect(s.w.zombies.x[id] === x, `wall ${wall}`).toBe(wall);
    }
  });

  it("a knock taken in its arms is over: nothing slides when it lets go", () => {
    const s = held();
    knockPlayerBy(s.p, 19, 16, 2, 0.3);
    run(s, 1);
    expect(s.p.knockTicks).toBe(0);
  });

  it("whoever leans on it is the one that moves, whichever of the two came first", () => {
    for (const first of [true, false]) {
      const s = open();
      const lean = (): number => put(s, "walker", 30, 20);
      const early = first ? lean() : -1;
      const id = put(s, "grabber", 30.2, 20);
      const other = first ? early : lean();
      Object.assign(s.friend!, { x: 30.8, y: 20, prevX: 30.8, prevY: 20 });
      offerGrab(s.friend!, id, 30.2, 20, 1, 0, s.w.tick, s.w.tick + 200);
      s.friend!.grabPhase = GRAB.HELD;
      s.friend!.grabDx = 127;
      s.w.zombies.state[id] = ZOMBIE_STATE.HOLD;
      s.w.zombies.spitTarget[id] = "p1";
      s.w.zombies.hp[id] = 1e6;
      run(s, 3);
      expect(s.w.zombies.x[id], `first ${first}`).toBeCloseTo(30.2, 5);
      expect(s.w.zombies.x[other]).not.toBeCloseTo(30, 2);
    }
  });

  it("a build phase leaves no 3 s behind for who was just let go", () => {
    const s = held();
    until(s, () => !isGrabbed(s.p));
    expect(s.p.grabSafeTick).toBeGreaterThan(40);
    startBuild(s.w);
    expect(s.p.grabSafeTick).toBe(0);
  });

  it("the rush of the wave's last five breaks no hold; a Walker beside it runs", () => {
    const w = createWorld({ balance, seed: 1, map: PLACEHOLDER_MAP });
    w.debug.godMode = true;
    const p = addPlayer(w, "p0", 20, 16);
    startBuild(w);
    startWave(w);
    for (let i = 0; i < 4000 && (w.waves.queued > 0 || w.waves.remaining > 6); i++) {
      step(w, TICK_DT_S);
      if (w.zombies.aliveCount > (w.waves.queued > 0 ? 10 : 6)) killZombie(w, w.zombies.aliveIds[0] as number, null, "pistol");
    }
    expect([w.waves.queued, w.waves.rushing, w.run.phase]).toEqual([0, false, "wave"]);
    const id = w.zombies.aliveIds[0] as number;
    w.zombies.type[id] = zombieTypeIndex("grabber");
    w.zombies.hp[id] = 1e6;
    w.zombies.x[id] = p.x - 1;
    w.zombies.y[id] = p.y;
    w.zombies.state[id] = ZOMBIE_STATE.CHASE;
    for (let i = 0; i < 60 && w.zombies.state[id] !== ZOMBIE_STATE.HOLD; i++) step(w, TICK_DT_S);
    expect([w.zombies.state[id], w.waves.rushing]).toEqual([ZOMBIE_STATE.HOLD, false]);
    while (w.zombies.aliveCount > 3) killZombie(w, w.zombies.aliveIds[w.zombies.aliveCount - 1] as number, null, "pistol");
    // the rules of the wave alone, so nothing puts it right again in the same tick
    updateWaves(w);
    expect(w.waves.rushing).toBe(true);
    const other = [...w.zombies.aliveIds.subarray(0, w.zombies.aliveCount)].find((k) => k !== id)!;
    expect([w.zombies.state[id], w.zombies.state[other]]).toEqual([ZOMBIE_STATE.HOLD, ZOMBIE_STATE.RUSH]);
  });
});
