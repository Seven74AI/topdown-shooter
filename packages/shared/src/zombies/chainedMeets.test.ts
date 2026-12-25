/** Story 15.8: where a player lands whom the line has knocked, two of them at once, and the line beside the Behemoth. The ends are moved by the test. */
import { describe, expect, it } from "vitest";
import { placeBoss } from "../boss/testBoss";
import { BOSS_ATTACK, BOSS_STATE } from "../boss/bossState";
import { addBuildingAt } from "../buildings/buildings";
import { circleOverlapsBox } from "../buildings/collision";
import { loadBalance } from "../config/balance";
import { TICK_DT_S } from "../config/constants";
import type { SimEvent } from "../core/simEvents";
import { SYSTEM_ORDER } from "../core/systems";
import { ticksFor } from "../core/time";
import { createWorld, setInput, step, type World } from "../core/world";
import { DOWNTOWN_MAP } from "../map/downtown";
import { PLACEHOLDER_MAP } from "../map/placeholderMap";
import type { DistrictMap } from "../map/districtMap";
import { NEUTRAL_INPUT } from "../net/input";
import { addPlayer, type PlayerState } from "../player/player";
import { isGrabbed } from "../player/grab";
import { knockPlayerDir } from "../player/knockback";
import { ZOMBIE_STATE } from "./zombieTypes";
import { linkPair } from "./chained";
import { spawnZombie } from "./zombiePool";

const balance = loadBalance();
const T = balance.zombies.types.chained!.tie!;
const LEN = 3.8;
type Swept = Extract<SimEvent, { type: "chained.swept" }>;

/** The pair's middle is at (`at.x`, `at.y`) after each tick, the line across the way `at.dir`. */
function rig(map: DistrictMap) {
  const at = { x: 1e3, y: 1e3, dir: 0 };
  let a = -1;
  let b = -1;
  const w: World = createWorld({
    balance, seed: 1, map,
    systems: {
      waves: () => {},
      zombies: (world) => {
        const z = world.zombies;
        for (const [id, s] of [[a, 1], [b, -1]] as const) {
          z.prevX[id] = z.x[id]!;
          z.prevY[id] = z.y[id]!;
          z.x[id] = at.x - (Math.sin(at.dir) * s * LEN) / 2;
          z.y[id] = at.y + (Math.cos(at.dir) * s * LEN) / 2;
        }
      },
    },
  });
  w.run.phase = "wave";
  a = spawnZombie(w, "chained", 5, 5);
  b = spawnZombie(w, "chained", 5, 5 + LEN);
  linkPair(w, a, b);
  const swept: Swept[] = [];
  w.events.subscribe((e) => {
    if (e.type === "chained.swept") swept.push({ ...e });
  });
  let seq = 0;
  const tick = (): void => {
    seq++;
    for (const id of w.players.keys()) setInput(w, id, { ...NEUTRAL_INPUT, seq });
    step(w, TICK_DT_S);
  };
  /** The line comes from 0.7 m behind p and moves the way `dir`, until it has knocked them or is well past. */
  const over = (p: PlayerState, x: number, y: number, dir: number): boolean => {
    Object.assign(p, { x, prevX: x, y, prevY: y, knockTicks: 0, hp: 100 });
    w.chained.seen.clear();
    at.dir = dir;
    const n = swept.length;
    for (let k = -3; k < 20 && swept.length === n; k++) {
      const m = Math.max(0, k) * 0.09 - 0.7;
      at.x = x + Math.cos(dir) * m;
      at.y = y + Math.sin(dir) * m;
      tick();
      if (k === -1) for (const r of w.chained.seen.values()) r.safeTick = 0;
    }
    if (swept.length === n) return false;
    at.x = at.y = 1e3;
    for (let k = 0; k < ticksFor(T.knockS) + 2; k++) tick();
    return true;
  };
  return { w, at, swept, tick, over };
}
const inSolid = (w: World, p: PlayerState): boolean => w.obstacles.solids.some((s) => circleOverlapsBox(p.x, p.y, p.radiusM - 1e-3, s.minX, s.minY, s.maxX, s.maxY));

describe("Story 15.8: where the knock ends", () => {
  it("against every wall, car and other solid of the city, from all four sides: at its face, never inside", () => {
    const r = rig(DOWNTOWN_MAP);
    const p = addPlayer(r.w, "p0", 24, 16);
    const kinds = new Set<string>();
    let hits = 0;
    let short = 0;
    for (const s of [...r.w.obstacles.solids]) {
      const [cx, cy, g] = [(s.minX + s.maxX) / 2, (s.minY + s.maxY) / 2, p.radiusM + 0.3];
      for (const [x, y, dir] of [[s.minX - g, cy, 0], [s.maxX + g, cy, Math.PI], [cx, s.minY - g, Math.PI / 2], [cx, s.maxY + g, -Math.PI / 2]] as const) {
        if (x < 1 || y < 1 || x > r.w.map.widthM - 1 || y > r.w.map.heightM - 1) continue;
        Object.assign(p, { x, y });
        if (inSolid(r.w, p) || !r.over(p, x, y, dir)) continue; // (something stands there, or cuts the line)
        hits++;
        kinds.add(String((s as { kind?: string }).kind ?? (s as { name?: string }).name ?? "box"));
        expect(inSolid(r.w, p), `${(s as { name?: string }).name} ${dir}`).toBe(false);
        if (Math.hypot(p.x - x, p.y - y) < T.knockM - 0.1) short++;
      }
    }
    expect(hits).toBeGreaterThan(40);
    for (const k of ["car", "city_bus", "nw_apartments", "gas_pump_a"]) expect(kinds.has(k), k).toBe(true);
    expect(short).toBe(hits); // all of them were stopped by it
  });
  it("at the map's edge: on the map; in the open the whole metre", () => {
    const r = rig(PLACEHOLDER_MAP);
    const p = addPlayer(r.w, "p0", 24, 16);
    const { widthM, heightM } = r.w.map;
    for (const [x, y, dir] of [[0.7, 16, Math.PI], [widthM - 0.7, 16, 0], [24, 0.7, -Math.PI / 2], [24, heightM - 0.7, Math.PI / 2]] as const) {
      expect(r.over(p, x, y, dir)).toBe(true);
      expect(Math.min(p.x, p.y, widthM - p.x, heightM - p.y)).toBeCloseTo(p.radiusM, 3);
    }
    expect(r.over(p, 24, 16, 0)).toBe(true);
    expect(p.x - 24).toBeCloseTo(T.knockM, 2);
  });
  it("at a barricade: at its face", () => {
    const r = rig(PLACEHOLDER_MAP);
    const p = addPlayer(r.w, "p0", 24, 16);
    const b = addBuildingAt(r.w, { id: 1, type: "wood_barricade", ownerId: "p0", gx: 50, gy: 31, rot: 1, hp: 500 })!;
    expect(b.minX - 24).toBeGreaterThan(p.radiusM);
    expect(r.over(p, 24, (b.minY + b.maxY) / 2, 0)).toBe(true);
    expect(p.x).toBeLessThanOrEqual(b.minX - p.radiusM + 1e-3);
    expect(p.x).toBeLessThan(24 + T.knockM - 0.2);
  });
  it("never into a burning fire of the street: it stops at the edge", () => {
    const r = rig(PLACEHOLDER_MAP);
    const p = addPlayer(r.w, "p0", 24, 16);
    (r.w.decay as { fires: unknown }).fires = [{ x: 25.6, y: 16, radiusM: 0.8 }];
    expect(r.over(p, 24, 16, 0)).toBe(true);
    expect(p.x).toBeGreaterThan(24);
    expect(p.x).toBeLessThanOrEqual(25.6 - 0.8 - p.radiusM + 1e-3);
  });
});

describe("Story 15.8: two and the Behemoth", () => {
  it("two players on the line are knocked on one tick, each once, the same way", () => {
    const r = rig(PLACEHOLDER_MAP);
    const p = addPlayer(r.w, "p0", 24, 16);
    const q = addPlayer(r.w, "p1", 24, 17);
    const far = addPlayer(r.w, "p2", 24, 25);
    expect(r.over(p, 24, 16, 0)).toBe(true);
    expect(r.swept.map((e) => e.playerId)).toEqual(["p0", "p1"]);
    for (const x of [p, q]) expect(x.x - 24).toBeCloseTo(T.knockM, 2);
    expect(far.x).toBe(24);
  });
  it("the line looks after the Behemoth has moved: whom its charge threw across a still line isn't knocked by it; a line that comes on takes them its own way, once", () => {
    expect(SYSTEM_ORDER.indexOf("zombies")).toBeLessThan(SYSTEM_ORDER.indexOf("boss"));
    for (const comes of [false, true]) {
      const r = rig(PLACEHOLDER_MAP);
      const { w, at } = r;
      const lure = addPlayer(w, "lure", 23, 16);
      const p = addPlayer(w, "p0", 18, 16.3);
      lure.hp = p.hp = 100;
      at.dir = -Math.PI / 2; // along the lane, moving toward it
      at.x = 18;
      at.y = 18.6;
      placeBoss(w, 12, 16);
      w.boss.cooldown.slam = w.boss.cooldown.throw = 1e9;
      w.boss.targetId = "lure";
      w.boss.lastSwitchTick = w.tick;
      r.tick();
      expect([w.boss.state, w.boss.attack.kind]).toEqual([BOSS_STATE.TELEGRAPH, BOSS_ATTACK.CHARGE]);
      let thrown = false;
      let far = 0;
      for (let k = 0; k < 70; k++) {
        r.tick();
        thrown ||= p.knockTicks > 0;
        if (thrown && comes) at.y -= 0.09;
        far = Math.max(far, p.y);
      }
      expect(thrown).toBe(true);
      const mine = r.swept.filter((e) => e.playerId === "p0");
      if (!comes) {
        expect(far).toBeGreaterThan(18.7); // it went right through the line
        expect(mine).toHaveLength(0);
      } else {
        expect(mine).toHaveLength(1);
        expect(mine[0]!.dirY).toBeLessThan(-0.99);
      }
    }
  });
});

describe("Story 15.8: a Grabber's closing arms and the line", () => {
  /** A Grabber `from` metres west of p0 snatches; from that tick on p0 slides `m` metres east (0: stands). Until it holds them or has missed. */
  const snatched = (from: number, m: number): { p: PlayerState; w: World; states: number[] } => {
    const w = createWorld({ balance, seed: 1, map: PLACEHOLDER_MAP, systems: { waves: () => {} } });
    w.run.phase = "wave";
    const p = addPlayer(w, "p0", 19 + from, 16);
    addPlayer(w, "p1", 40, 28);
    const id = spawnZombie(w, "grabber", 19, 16);
    const states: number[] = [];
    let seq = 0;
    let slides = false;
    for (let k = 0; k < 120 && !states.includes(ZOMBIE_STATE.HOLD) && !states.includes(ZOMBIE_STATE.SLIP); k++) {
      if (m > 0 && !slides && w.zombies.state[id] === ZOMBIE_STATE.SNATCH) {
        slides = true;
        knockPlayerDir(p, 1, 0, m, T.knockS);
      }
      setInput(w, "p0", { ...NEUTRAL_INPUT, seq: ++seq });
      step(w, TICK_DT_S);
      if (states.at(-1) !== w.zombies.state[id]) states.push(w.zombies.state[id]!);
    }
    return { p, w, states };
  };
  it("who is still sliding when they close is held only within 2 m of it, as one who walks: from 1.1 m away the line saves them, from 0.9 m it doesn't; without a knock both are held", () => {
    for (const [from, m, held] of [[1.1, 0, true], [1.1, T.knockM, false], [0.9, 0, true], [0.9, T.knockM, true]] as const) {
      const s = snatched(from, m);
      expect([s.states.at(-1), isGrabbed(s.p)], `${from} m away, knocked ${m} m`).toEqual([held ? ZOMBIE_STATE.HOLD : ZOMBIE_STATE.SLIP, held]);
      expect(s.p.x - 19, `${from} m away, knocked ${m} m`).toBeCloseTo(from + m, 6);
      expect(s.p.knockTicks).toBe(0);
    }
  });
});
