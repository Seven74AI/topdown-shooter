/** Story 15.2, the review's behaviour fixes: a Sleeper hit, killed or covered in the moment it gets up, and the last-5 rush. */
import { describe, expect, it } from "vitest";
import { REWIND_MAX_TICKS } from "../config/constants";
import { createWorld, type World } from "../core/world";
import { hasBody, refillBodies, setBody } from "../bodies/bodies";
import { setZombieHistoryEnabled } from "../combat/rewind";
import type { MapBox } from "../map/districtMap";
import { DOWNTOWN_MAP } from "../map/downtown";
import { addPlayer } from "../player/player";
import { startBuild, startWave } from "../run/runStateMachine";
import { applyLyingDamage, wakeLastSleepers } from "./sleeper";
import { balance, buildAt, lyingAt, playerAt, run, shootRight } from "./sleeper.testkit";
import { isZombieAlive, killZombie, spawnZombie } from "./zombiePool";
import { ZOMBIE_STATE } from "./zombieTypes";

const { LYING, RISING, RUSH } = ZOMBIE_STATE;

describe("review M1: killed in the moment it gets up, its body stays", () => {
  it("by a shot of someone who still saw it lying", () => {
    const { w, ids, ev } = lyingAt([[20, 16, 0]]);
    const id = ids[0] as number;
    setZombieHistoryEnabled(w, true);
    const p = playerAt(w, 17, 16);
    p.rewindMaxTicks = REWIND_MAX_TICKS;
    const other = playerAt(w, 30, 25, "pistol", "p1");
    run(w, 14);
    w.zombies.lieHp[id] = 6;
    const seen = w.tick;
    other.x = 20;
    other.y = 18.3;
    run(w, 1);
    expect([w.zombies.state[id], w.bodies.mask]).toEqual([RISING, 0]);
    shootRight(w, p, 1, Math.round((seen - 6) * 100));
    run(w, 3);
    expect(ev.filter((e) => e.type === "zombie.killed")).toHaveLength(1);
    expect(isZombieAlive(w.zombies, id)).toBe(false);
    expect(w.bodies.mask).toBe(1);
  });

  it("also when it got up beside its place, for something stood on it", () => {
    const { w, ids } = lyingAt([[20, 16, 0], [30, 16, 0]]);
    const id = ids[0] as number;
    buildAt(w, "wood_barricade", 20, 16);
    wakeLastSleepers(w);
    expect([w.zombies.x[id], w.zombies.y[id]]).not.toEqual([20, 16]);
    expect(applyLyingDamage(w, id, 40, null, "pistol")).toBe(true);
    expect(w.bodies.mask).toBe(1); // its own place, not the other's
  });

  it("killed by a shot that saw it getting up, no body comes back", () => {
    const { w, ids } = lyingAt([[20, 16, 0]]);
    wakeLastSleepers(w);
    killZombie(w, ids[0] as number, null, "pistol");
    expect(w.bodies.mask).toBe(0);
  });
});

it("review low 4: with no free spot to get up on it is gone, and its body stays", () => {
  const { w, ids } = lyingAt([[20, 16, 0]]);
  w.obstacles.solids.push({ name: "all", minX: -50, minY: -50, maxX: 150, maxY: 150 } as MapBox);
  wakeLastSleepers(w);
  expect(isZombieAlive(w.zombies, ids[0] as number)).toBe(false);
  expect(w.bodies.mask).toBe(1);
});

it("review low 8: one bullet hits it once, though it gets up while the bullet is over it", () => {
  let both = 0;
  for (let from = 16; from < 18.5; from += 0.05) {
    const { w, ids } = lyingAt([[20, 16, 0]], { still: true });
    const id = ids[0] as number;
    shootRight(w, playerAt(w, from, 16), 1);
    for (let k = 0; k < 10 && w.zombies.lieHp[id] === 40; k++) run(w, 1);
    expect(w.zombies.lieHp[id]).toBe(34);
    w.zombies.state[id] = RISING;
    const inFlight = w.projectiles.aliveCount === 1 && (w.projectiles.x[w.projectiles.aliveIds[0] as number] as number) < 20;
    if (inFlight) both++;
    run(w, 4);
    expect(w.zombies.hp[id], `from ${from}`).toBe(10);
  }
  expect(both).toBeGreaterThan(0); // some of these bullets did stop short of its middle
});

/** The end of a wave: `up` Walkers and `lie` lying Sleepers left, nothing queued, the players far from all of them. */
function ending(up: number, lie: number): { w: World; ups: number[]; rushes: number[] } {
  const w = createWorld({ balance, seed: 9, map: DOWNTOWN_MAP });
  w.debug.cast = [{ type: "sleeper", wave: 2 }];
  for (let i = 0; i < 4; i++) addPlayer(w, `p${i}`, 24 + i, 16).hp = 1e9;
  startBuild(w);
  w.waves.number = 1;
  startWave(w);
  const z = w.zombies;
  const lying = Array.from(z.aliveIds.subarray(0, z.aliveCount)).filter((id) => z.state[id] === LYING);
  const ups = Array.from({ length: up }, (_, k) => spawnZombie(w, "walker", 32, 14 + k, true));
  w.waves.queued = 0;
  const keep = new Set([...ups, ...lying.slice(0, lie)]);
  for (let i = z.aliveCount - 1; i >= 0; i--) if (!keep.has(z.aliveIds[i] as number)) killZombie(w, z.aliveIds[i] as number, null, "cheat");
  for (const id of ups) z.hp[id] = 1e9;
  const rushes: number[] = [];
  w.events.subscribe((e) => void (e.type === "wave.rush_started" && rushes.push(e.count)));
  run(w, 3);
  return { w, ups, rushes };
}
describe("review low 1: the last-5 rush doesn't count the ones that lie", () => {
  it("5 others and 4 lying: the 5 rush", () => {
    const { w, ups, rushes } = ending(5, 4);
    expect(rushes).toEqual([5]);
    expect(ups.map((id) => w.zombies.state[id])).toEqual([RUSH, RUSH, RUSH, RUSH, RUSH]);
  });
  it("6 others: nobody, with lying ones or without", () => {
    expect(ending(6, 4).rushes).toEqual([]);
    expect(ending(6, 0).rushes).toEqual([]);
  });
});

it("review low 7: an empty place gets no body back while something stands within the metre that first placement keeps", () => {
  const filled = (type: string | null, dx = 0): boolean => {
    const { w } = lyingAt([[10, 10, 0]], { bodies: true });
    playerAt(w, 45, 28);
    if (type) buildAt(w, type, 10 + dx, 10);
    setBody(w.bodies, 0, false);
    refillBodies(w);
    return hasBody(w.bodies, 0);
  };
  expect(filled(null)).toBe(true);
  expect(filled("wood_barricade")).toBe(false);
  expect(filled("wood_barricade", 0.5)).toBe(false);
  expect(filled("spike_trap")).toBe(false);
  expect(filled("wood_barricade", 6)).toBe(true);
});
