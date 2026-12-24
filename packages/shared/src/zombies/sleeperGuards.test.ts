/** Story 15.2, review M2 and low 13: one test per place that leaves a lying Sleeper out, each with a Walker it does count. */
import { describe, expect, it } from "vitest";
import type { MapBox } from "../map/districtMap";
import { ticksFor } from "../core/time";
import { blockReason, footprintBlocked } from "../buildings/buildings";
import { placeBoss } from "../boss/testBoss";
import { zombiesUnderBoss } from "../boss/bossDamage";
import { relocateBodies } from "../decay/decaySystem";
import { tickN } from "../events/testEvents";
import { objectiveWorld } from "../objectives/testObjectives";
import { boxBlocked } from "../player/freeSpot";
import type { WeaponId } from "../combat/weapons";
import { allRemainingHoldingSpitters } from "./spit";
import { balance, buildAt, lyingAt, playerAt, run, shootRight } from "./sleeper.testkit";
import { layDown } from "./sleeper";
import { isZombieAlive, spawnZombie } from "./zombiePool";
import { ZOMBIE_STATE } from "./zombieTypes";

const S = balance.zombies.types.sleeper!.sleep!;
const { LYING } = ZOMBIE_STATE;

describe("review M2: a lying one is left out, a Walker is not", () => {
  it("lying down: no Sleeper at a place whose head or feet are under a building, a floor one too", () => {
    const laid = (type: string | null, dx: number): number => {
      const { w } = lyingAt([[20, 16, 0]], { bodies: true });
      if (type) buildAt(w, type, 20 + dx, 16);
      w.players.clear();
      return layDown(w, 1, 1);
    };
    expect(laid(null, 0)).toBe(1);
    for (const type of ["wood_barricade", "spike_trap"]) for (const dx of [-1, 0, 0.5]) expect(laid(type, dx), `${type} ${dx}`).toBe(0);
    expect(laid("spike_trap", 4)).toBe(1);
  });

  it("building places: it blocks none and is no reason; a Walker does and is", () => {
    const { w, ids } = lyingAt([[20, 16, 0]]);
    playerAt(w, 30, 25);
    const box = { minX: 19.5, minY: 15.5, maxX: 20.5, maxY: 16.5 };
    expect([footprintBlocked(w, box), blockReason(w, "p0", box)]).toEqual([false, null]);
    const walker = spawnZombie(w, "walker", 20, 16);
    expect(footprintBlocked(w, box)).toBe(true);
    expect(blockReason(w, "p0", box)).toMatchObject({ cause: "zombie", id: walker });
    expect(w.zombies.state[ids[0] as number]).toBe(LYING);
  });

  it("the prop of an objective appears on it: it isn't walked out; a Walker is", () => {
    const { world: w } = objectiveWorld("truck", { look: 1, systems: { zombies: () => {} } });
    const o = w.objective;
    const walker = spawnZombie(w, "walker", o.x, o.y);
    const sleeper = spawnZombie(w, "sleeper", o.x, o.y);
    w.zombies.state[sleeper] = LYING;
    tickN(w, ticksFor(balance.objectives.appearS) + 5);
    expect(boxBlocked(w, o.x, o.y, 0.3)).toBe(true);
    expect([w.zombies.x[sleeper], w.zombies.y[sleeper]]).toEqual([Math.fround(o.x), Math.fround(o.y)]);
    expect(boxBlocked(w, w.zombies.x[walker] as number, w.zombies.y[walker] as number, 0.3)).toBe(false);
  });

  it("a wall comes down on it: it stays under it; a Walker is moved out", () => {
    const { w, ids } = lyingAt([[20, 16, 0]], { still: true });
    const walker = spawnZombie(w, "walker", 20, 16);
    w.obstacles.solids.push({ name: "fallen", minX: 19, minY: 15, maxX: 21, maxY: 17 } as MapBox);
    relocateBodies(w);
    const z = w.zombies;
    expect([z.x[ids[0] as number], z.y[ids[0] as number]]).toEqual([20, 16]);
    expect(Math.max(Math.abs((z.x[walker] as number) - 20), Math.abs((z.y[walker] as number) - 16))).toBeGreaterThan(1.2);
  });

  it("the Behemoth over it isn't dimmed for it; for a Walker it is", () => {
    const { w } = lyingAt([[20, 16, 0]], { still: true });
    placeBoss(w, 20, 16);
    expect(zombiesUnderBoss(w)).toBe(0);
    spawnZombie(w, "walker", 20, 16);
    expect(zombiesUnderBoss(w)).toBe(1);
  });

  it("the Spitters' stand-off: Spitters that hold are all that is left though one lies there; a Walker breaks it", () => {
    const { w, ids } = lyingAt([[30, 16, 0]]);
    w.run.phase = "wave";
    playerAt(w, 24.5, 16);
    for (let k = 0; k < 3; k++) spawnZombie(w, "spitter", 20, 14.5 + k, true);
    expect(w.zombies.waveZombie[ids[0] as number]).toBe(1);
    expect(allRemainingHoldingSpitters(w)).toBe(true);
    spawnZombie(w, "walker", 30, 20, true);
    expect(allRemainingHoldingSpitters(w)).toBe(false);
  });

  it.each(["mine", "bear_trap", "spike_trap"])("a %s it lies on stays as it is; a Walker sets it off", (type) => {
    const after = (walker: boolean): unknown[] => {
      const { w, ids } = lyingAt([[20, 16, 0]]);
      playerAt(w, 14, 16);
      w.run.phase = "wave";
      const b = buildAt(w, type, 20, 16);
      const box = [b.hp, b.trapState];
      const id = walker ? spawnZombie(w, "walker", (b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2) : (ids[0] as number);
      const hp = w.zombies.hp[id];
      run(w, 40);
      const z = w.zombies;
      const still = w.buildings.list.length === 1 && b.hp === box[0] && b.trapState === box[1];
      const unhurt = isZombieAlive(z, id) && z.hp[id] === hp && z.holdTicks[id] === 0 && z.slowPct[id] === 0;
      return [still && unhurt];
    };
    expect(after(false)).toEqual([true]);
    expect(after(true)).toEqual([false]);
  });
});

describe("review low 13: every weapon at its head, at its feet and just past them", () => {
  const HALF = S.lengthM / 2;
  /** One pull from 1.1 m beside a body lying across, `u` m along it from its middle. The lying HP it cost. */
  const cost = (weapon: WeaponId, u: number): number => {
    const { w, ids } = lyingAt([[20, 16, Math.PI / 2]], { still: true });
    const p = playerAt(w, 18.9, 16 + u, weapon);
    const s = p.loadout.slots[0]!;
    s.level = 1;
    shootRight(w, p, 1);
    run(w, 6);
    return isZombieAlive(w.zombies, ids[0] as number) ? 40 - (w.zombies.lieHp[ids[0] as number] as number) : 40;
  };
  it.each(["pistol", "smg", "assault_rifle", "hunting_rifle", "shotgun"] as const)("%s", (weapon) => {
    for (const end of [-1, 1]) {
      expect(cost(weapon, end * (HALF - 0.12)), `end ${end}`).toBeGreaterThan(0);
      expect(cost(weapon, end * (HALF + (weapon === "shotgun" ? 0.8 : 0.2))), `past ${end}`).toBe(0);
    }
  });
  it.each(["machete", "fire_axe"] as const)("%s: as far as its reach", (weapon) => {
    const reach = (balance.weapons[weapon] as unknown as { rangeM: number }).rangeM;
    for (const rot of [0, Math.PI]) { // its feet or its head towards the player
      const at = (gap: number): number => {
        const { w, ids } = lyingAt([[20, 16, rot]], { still: true });
        shootRight(w, playerAt(w, 20 - HALF - reach - gap, 16, weapon), 1);
        run(w, 10);
        return 40 - (isZombieAlive(w.zombies, ids[0] as number) ? (w.zombies.lieHp[ids[0] as number] as number) : 0);
      };
      expect(at(-0.05)).toBeGreaterThan(0);
      expect(at(0.05)).toBe(0);
    }
  });

  it("6 pistol bullets, a pause over 2 s, 6 more: alive; a pause under 2 s: the 7th kills", () => {
    for (const [pause, alive] of [[ticksFor(S.lieForgetS) + 3, true], [ticksFor(S.lieForgetS) - 3, false]] as const) {
      const { w, ids } = lyingAt([[20, 16, 0]]);
      const id = ids[0] as number;
      const p = playerAt(w, 17, 16);
      let seq = 1;
      const hit = (): void => {
        const was = w.zombies.lieHp[id];
        shootRight(w, p, (seq += 2));
        for (let k = 0; k < 6 && isZombieAlive(w.zombies, id) && w.zombies.lieHp[id] === was; k++) run(w, 1);
      };
      for (let k = 0; k < 6; k++) hit();
      expect(w.zombies.lieHp[id]).toBe(4);
      run(w, pause);
      hit();
      expect(isZombieAlive(w.zombies, id)).toBe(alive);
      if (alive) for (let k = 0; k < 5; k++) hit();
      expect(isZombieAlive(w.zombies, id)).toBe(alive);
    }
  });

  it("getting up it is shot like a Walker: 2 pistol bullets, each one told", () => {
    const { w, ids, ev } = lyingAt([[20, 16, 0]]);
    const p = playerAt(w, 17.6, 16);
    run(w, 1);
    expect(w.zombies.state[ids[0] as number]).toBe(ZOMBIE_STATE.RISING);
    shootRight(w, p, 1);
    run(w, 3);
    expect(w.zombies.hp[ids[0] as number]).toBe(4);
    expect(ev.filter((e) => e.type === "zombie.hit")).toHaveLength(1);
    shootRight(w, p, 3);
    run(w, 3);
    expect(ev.filter((e) => e.type === "zombie.killed")).toHaveLength(1);
    expect(isZombieAlive(w.zombies, ids[0] as number)).toBe(false);
    expect(w.bodies.mask).toBe(0); // it fell where it stood; its place is empty
  });
});
