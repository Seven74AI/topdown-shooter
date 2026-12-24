import { describe, expect, it } from "vitest";
import { addBuildingAt, blockReason, createBlockReason, footprintBlocked } from "../buildings/buildings";
import { setLoadout } from "../combat/loadout";
import { snapshotWorld } from "../core/worldSnapshot";
import { createWorld, setInput, step, type World } from "../core/world";
import { TICK_DT_S } from "../config/constants";
import { loadBalance } from "../config/balance";
import { balance, ofType, startNext, tickN } from "../events/testEvents";
import { EVENT_KINDS, EVENT_NONE, EVENT_PHASE } from "../events/eventState";
import { boxBlocked } from "../player/freeSpot";
import { circleOverlapsBox } from "../buildings/collision";
import { DOWNTOWN_MAP } from "../map/downtown";
import { generateCity } from "../map/gen/generateCity";
import { pickCity } from "../map/gen/pickCity";
import { NEUTRAL_INPUT } from "../net/input";
import { holdPlayer, returnPlayer } from "../player/hold";
import { addPlayer, type PlayerState } from "../player/player";
import { endWave, openEvacVote, startBuild, startWave } from "../run/runStateMachine";
import { twistOfWave } from "../twists/twistState";
import { spawnZombie } from "../zombies/zombiePool";
import { applyDecayStage } from "../decay/applyDecayStage";
import { stageForWave } from "../decay/decayState";
import { BOSS_STATE } from "../boss/bossState";
import { migrateRunSave } from "../save/migrations";
import { restoreRunSave } from "../save/restore";
import { captureRunSave, type RunSave } from "../save/runSave";
import { LOOT_BAG } from "../loot/lootBag";
import { createObstacles } from "../map/obstacles";
import { DROP_PHASE, OBJECTIVE_KINDS, OBJECTIVE_SOLID, OBJECTIVE_STATE as S } from "./objectiveState";
import { OBJECTIVE_BOX, OBJECTIVE_OPENS_BOX } from "./objectiveSolids";
import { objectiveWaveFree, updateObjective } from "./objective";
import { RING_RULES, lastWaveOf, objectiveSpots } from "./placement";
import { boxNear, looksOf, objectiveHoldTicks, objectiveLook, propBoxDistance2 } from "./props";
import { away, finish, intoRing, objectiveWorld, ticks } from "./testObjectives";

const cfg = balance.objectives;
const APPEAR = ticks(cfg.appearS);
const player = (w: World, id = "p0"): PlayerState => w.players.get(id) as PlayerState;
const solids = (w: World): string[] => w.obstacles.solids.filter((b) => b.name === OBJECTIVE_BOX || b.name === OBJECTIVE_OPENS_BOX).map((b) => b.name);
/** Ends the wave by hand; the break starts (its first tick has run). */
function toBreak(w: World): void {
  endWave(w);
  tickN(w, 1);
  expect(w.run.phase).toBe("build");
}
function nextWave(w: World): void {
  if (w.run.phase === "wave") toBreak(w);
  startWave(w);
  w.waves.paused = true;
  tickN(w, 1);
}

describe("Story 14.5: the draw", () => {
  const drawn = (seed: number, setup?: (w: World) => void, b = balance): World => {
    const w = createWorld({ balance: b, seed, map: DOWNTOWN_MAP });
    addPlayer(w, "p0", 24, 16);
    setup?.(w);
    startBuild(w);
    step(w, TICK_DT_S);
    return w;
  };

  it("300 seeds: one prop in a wave of 4–8 without any special event (Double event's second one too); every look seen; the same seed draws the same", () => {
    const seen = new Set<string>();
    const waves = new Set<number>();
    let doubles = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const w = drawn(seed);
      const o = w.objective;
      expect(o.wave, `seed ${seed}`).toBeGreaterThanOrEqual(4);
      expect(o.wave).toBeLessThanOrEqual(8);
      expect(w.special.schedule.slice(0, w.special.count).some((e) => e.wave === o.wave), `seed ${seed}: an event in its wave`).toBe(false);
      expect(twistOfWave(w.twists, o.wave)).not.toBe("double_event");
      for (let n = 4; n <= 8; n++) if (twistOfWave(w.twists, n) === "double_event") doubles++;
      expect(o.state).toBe(S.NONE);
      seen.add(`${OBJECTIVE_KINDS[o.kind]}:${objectiveLook(w)?.id}`);
      waves.add(o.wave);
      if (seed % 60 === 0) expect(drawn(seed).objective).toEqual(o);
    }
    expect([...seen].sort()).toEqual(["generator:GN-E", "radio:RD-A", "radio:RD-B", "truck:AT-A", "truck:AT-B"]);
    expect([...waves].sort()).toEqual([4, 5, 6, 7, 8]);
    expect(doubles).toBeGreaterThan(20);
  });

  it("moves no other stream: events, twists and the world's generator are the same with objectives off", () => {
    const off = loadBalance();
    const b = { ...off, objectives: { ...off.objectives, perRun: 0 } } as typeof balance;
    for (let seed = 1; seed <= 20; seed++) {
      const a = drawn(seed);
      const z = drawn(seed, undefined, b);
      expect(z.objective.kind).toBe(-1);
      expect(z.objective.wave).toBe(0);
      expect(a.special).toEqual(z.special);
      expect(a.twists).toEqual(z.twists);
      const rest = (w: World) => ({ ...(snapshotWorld(w) as object), objective: null, balanceVersion: "" });
      expect(rest(a)).toEqual(rest(z)); // every generator's state is in it
    }
  });

  it("no wave of 4–8 free of events: no objective, and the run goes on", () => {
    const w = drawn(3, (x) => {
      x.debug.events = [4, 5, 6, 7, 8].map((wave) => ({ kind: "car_alarm", wave }));
    });
    expect(w.special.count).toBeGreaterThan(0);
    for (let n = 4; n <= 8; n++) expect(objectiveWaveFree(w, n)).toBe(w.special.schedule.slice(0, w.special.count).every((e) => e.wave !== n));
    w.special.count = 5;
    w.special.schedule.length = 0;
    for (const n of [4, 5, 6, 7, 8]) w.special.schedule.push({ kind: 0, wave: n, startFraction: 0 } as (typeof w.special.schedule)[number]);
    for (let n = 1; n <= 12; n++) expect(objectiveWaveFree(w, n)).toBe(false);
  });
});

describe("Story 14.5: where it stands (J1, J2)", () => {
  const city = (): ReturnType<typeof generateCity> => {
    for (let s = 9026; ; s += 4513) {
      const m = generateCity(s);
      if (m) return m;
    }
  };
  const maps = { downtown: DOWNTOWN_MAP, random: city() as NonNullable<ReturnType<typeof generateCity>> };

  for (const [name, map] of Object.entries(maps)) {
    it(`${name}: every place keeps the ring, the street beside it and the zombies' holes clear at every stage it stands through`, () => {
      const w = createWorld({ balance, seed: 5, map });
      let checked = 0;
      for (const kind of OBJECTIVE_KINDS)
        for (const look of looksOf(cfg, kind))
          for (const wave of [4, 8]) {
            const stage = stageForWave(balance, wave, null);
            applyDecayStage(w, stage, w.decay.variants);
            const last = lastWaveOf(w, kind, wave);
            const spots = objectiveSpots(w, kind, look, last);
            expect(spots.length, `${name} ${look.id} wave ${wave}`).toBeGreaterThan(0);
            applyDecayStage(w, Math.max(stage, stageForWave(balance, last, null)), w.decay.variants);
            for (const s of spots) {
              checked++;
              for (const b of w.obstacles.solids) expect(propBoxDistance2([b.minX, b.minY, b.maxX, b.maxY], 0, 0, s.x, s.y), `${look.id} ${b.name}`).toBeGreaterThanOrEqual(cfg.ringM ** 2 - 1e-6);
              for (const p of map.spawnPoints) expect(propBoxDistance2(look.body, s.x, s.y, p.x, p.y)).toBeGreaterThanOrEqual(cfg.place.spawnClearM ** 2);
            }
          }
      expect(checked).toBeGreaterThan(30);
    });
  }

  it("stands ≥ 12 m from the team when it can; the same seed the same place; a player building in the ring moves it", () => {
    const at = objectiveWorld("truck", { players: [[44, 10]] }).world.objective;
    expect(at.state).toBe(S.WAITING);
    expect(Math.hypot(at.x - 44, at.y - 10)).toBeGreaterThanOrEqual(cfg.place.minFromTeamM);
    const again = objectiveWorld("truck", { players: [[44, 10]] }).world.objective;
    expect([again.x, again.y]).toEqual([at.x, at.y]);
  });

  it("no place in its wave: the next wave without an event; none left: no objective and nothing solid", () => {
    const { world: w, events } = objectiveWorld("generator", {
      wave: 6,
      prepare: (x) => {
        x.special.schedule.length = 0;
        x.special.schedule.push({ kind: 0, wave: 7, startFraction: 0.9 } as (typeof x.special.schedule)[number]);
        x.special.count = 1;
        blockEverywhere(x);
      },
    });
    expect(w.objective.state).toBe(S.NONE);
    expect(w.objective.wave).toBe(8); // wave 7 has an event
    w.special.count = 0;
    w.waves.number = 6;
    nextWave(w);
    nextWave(w);
    expect(w.waves.number).toBe(8);
    expect(w.objective.wave).toBe(0);
    expect(ofType(events, "objective.changed")).toHaveLength(0);
    expect(solids(w)).toEqual([]);
  });

  it("a place that frees up: it comes in the next wave", () => {
    const { world: w } = objectiveWorld("radio", { wave: 4, prepare: blockEverywhere });
    expect(w.objective.wave).toBe(5);
    w.buildings.list.length = 0;
    w.debug.objective = { kind: "radio", look: 0, wave: 5 };
    nextWave(w);
    expect(w.objective.state).toBe(S.WAITING);
    expect(w.waves.number).toBe(5);
  });
});

it("Story 14.5: Downtown's crossing full of player walls: it stands among them, a metre clear all round, and survivors can still walk round it", () => {
  const wall = (x: number, y: number) => ({ id: x * 100 + y, type: "wood_barricade", ownerId: "p0", minX: x, minY: y, maxX: x + 1, maxY: y + 1, hp: 1 }) as unknown as World["buildings"]["list"][number];
  const strict = objectiveWorld("generator").world;
  expect(objectiveSpots(strict, "generator", looksOf(cfg, "generator")[0]!, 9).length).toBeGreaterThan(0);
  const { world: w } = objectiveWorld("generator", { prepare: (x) => void x.buildings.list.push(wall(18, 10), wall(26, 10), wall(18, 21), wall(26, 21), wall(22, 16)) });
  const o = w.objective;
  expect(objectiveSpots(w, "generator", looksOf(cfg, "generator")[0]!, 9)).toEqual([]);
  expect(o.state).toBe(S.WAITING);
  const l = objectiveLook(w) as NonNullable<ReturnType<typeof objectiveLook>>;
  for (const b of w.buildings.list) {
    const gapX = Math.max(b.minX - (o.x + l.body[2]), o.x + l.body[0] - b.maxX);
    const gapY = Math.max(b.minY - (o.y + l.body[3]), o.y + l.body[1] - b.maxY);
    expect(Math.max(gapX, gapY)).toBeGreaterThanOrEqual(cfg.buildClearM - 1e-9);
  }
});

it("review MEDIUM-1: the Radio's crate never lands in or within a metre of a player's building, whichever way its place was found", () => {
  const wall = (x: number, y: number) => ({ id: x * 100 + y, type: "wood_barricade", ownerId: "p0", minX: x, minY: y, maxX: x + 1, maxY: y + 1, hp: 1 }) as unknown as World["buildings"]["list"][number];
  let blocked = 0;
  let spots = 0;
  for (let look = 0; look < 2; look++)
    for (let x = 15; x <= 28; x++) {
      const { world: w } = objectiveWorld("radio", { look, prepare: (q) => void q.buildings.list.push(wall(x, 16), wall(x + 5, 16), wall(x - 5, 16)) });
      const l = looksOf(cfg, "radio")[look]!;
      const bad = (s: { x: number; y: number }): boolean =>
        w.buildings.list.some((b) => propBoxDistance2([b.minX, b.minY, b.maxX, b.maxY], 0, 0, s.x + cfg.radio.dropAt[0], s.y + cfg.radio.dropAt[1]) < cfg.buildClearM ** 2 - 1e-9);
      blocked += objectiveSpots(w, "generator", l, 6, "buildings").filter(bad).length; // the same box without a crate: places the check must drop
      for (const ring of RING_RULES) {
        const list = objectiveSpots(w, "radio", l, 6, ring);
        spots += list.length;
        expect(list.filter(bad)).toEqual([]);
      }
      if (w.objective.state !== S.NONE) expect(bad(w.objective)).toBe(false);
    }
  expect(blocked).toBeGreaterThan(20);
  expect(spots).toBeGreaterThan(20);
});

it("review MEDIUM-2: no wall or car of the next break's decay stage comes down on a prop that is still held, or leaving", () => {
  let dropped = 0;
  let checked = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const { map } = pickCity(seed, balance);
    // [prop, its wave, the wave whose break can still find it there]
    for (const [kind, wave, met] of [["truck", 4, 5], ["truck", 6, 7], ["truck", 8, 9], ["radio", 5, 7], ["radio", 7, 9]] as const)
      for (const look of looksOf(cfg, kind)) {
        const w = createWorld({ balance, seed, map });
        applyDecayStage(w, stageForWave(balance, wave, null), w.decay.variants);
        const spots = objectiveSpots(w, kind, look, lastWaveOf(w, kind, wave));
        const early = objectiveSpots(w, kind, look, met - 1); // as if that break didn't count
        applyDecayStage(w, stageForWave(balance, met, null), w.decay.variants);
        const parts = look.opens ? [look.body, look.opens] : [look.body];
        const hit = (s: { x: number; y: number }): boolean => w.obstacles.solids.some((b) => parts.some((p) => boxNear(p, s.x, s.y, 0, b.minX, b.minY, b.maxX, b.maxY)));
        checked += spots.length;
        expect(spots.filter(hit), `seed ${seed} ${look.id} wave ${wave}`).toEqual([]);
        dropped += early.filter(hit).length;
      }
  }
  expect(checked).toBeGreaterThan(100);
  expect(dropped).toBeGreaterThan(0);
});

it("Downtown's loose ring (designer: A): cars and walls may stand in it and the prop on the sidewalk, but it keeps 1.5 m from them and 3 m of street beside it, and closes no way for a survivor or a Brute; random cities stay strict", () => {
  const count = { open: 0, buildings: 0, cars: 0, walls: 0, sidewalk: 0 };
  let flooded = 0;
  for (let seed = 1; seed <= 4; seed++) {
    const w = createWorld({ balance, seed, map: DOWNTOWN_MAP });
    applyDecayStage(w, 2, w.decay.variants);
    const stages = [2, 3, 4, 5].map((s) => [...createObstacles(DOWNTOWN_MAP, s, w.decay.variants).solids]);
    const all = stages.flat();
    const before = new Map(stages.flatMap((b, i) => [0.4, 0.6].map((r) => [`${i}:${r}`, regions(b, r)] as const)));
    for (const kind of OBJECTIVE_KINDS)
      for (const look of looksOf(cfg, kind)) {
        const parts = look.opens ? [look.body, look.opens] : [look.body];
        const [x0, y0, x1, y1] = [0, 1, 2, 3].map((i) => Math[i < 2 ? "min" : "max"](...parts.map((p) => p[i] as number))) as [number, number, number, number];
        const drop = cfg.radio.dropAt;
        for (const rule of RING_RULES) {
          const spots = objectiveSpots(w, kind, look, 9, rule);
          count[rule] += spots.length;
          const [from, to] = rule === "sidewalk" ? [10, 22] : [12, 20];
          spots.forEach((s, i) => {
            const at = `${rule} ${look.id} at ${s.x}, ${s.y}`;
            const box = { minX: s.x + x0, minY: s.y + y0, maxX: s.x + x1, maxY: s.y + y1 };
            expect(box.minY, at).toBeGreaterThanOrEqual(from);
            expect(box.maxY, at).toBeLessThanOrEqual(to);
            for (const b of all) {
              for (const p of parts) if (boxNear(p, s.x, s.y, cfg.place.solidClearM, b.minX, b.minY, b.maxX, b.maxY)) throw new Error(`${at}: ${b.name}`);
              if (kind === "radio" && circleOverlapsBox(s.x + drop[0], s.y + drop[1], cfg.buildClearM, b.minX, b.minY, b.maxX, b.maxY)) throw new Error(`${at}: ${b.name} where the crate lands`);
            }
            const clear = (a: number): boolean => a >= 0 && !all.some((b) => b.minX < box.maxX && b.maxX > box.minX && b.minY < a + cfg.place.loosePassM && b.maxY > a);
            expect(clear(box.maxY) || clear(box.minY - cfg.place.loosePassM), `${at}: the street beside it`).toBe(true);
            if ((i + seed) % 23 !== 0) return;
            for (let k = 0; k < stages.length; k++)
              for (const r of [0.4, 0.6]) {
                flooded++;
                expect(splits(before.get(`${k}:${r}`)!, regions([...stages[k]!, box], r)), `${at}: a way closed at stage ${k + 2} for a body of ${r} m`).toBe(false);
              }
          });
        }
      }
  }
  expect(flooded).toBeGreaterThan(200);
  expect(count.open).toBeGreaterThan(0);
  expect(count.sidewalk).toBeGreaterThan(count.walls);
  // the check does see a closed street
  const bare = regions(createObstacles(DOWNTOWN_MAP, 2, 0).solids, 0.6);
  expect(splits(bare, regions([...createObstacles(DOWNTOWN_MAP, 2, 0).solids, { minX: 29, minY: 9, maxX: 30, maxY: 23 }], 0.6))).toBe(true);
  // no open ring left on either row: Downtown still finds a place, the same street in a random city doesn't
  const wall = (x: number, y: number) => ({ id: x * 100 + y, type: "wood_barricade", ownerId: "p0", solid: true, minX: x, minY: y, maxX: x + 1, maxY: y + 1, hp: 1 }) as unknown as World["buildings"]["list"][number];
  const row = Array.from({ length: 14 }, (_, i) => wall(17 + i, 15.25));
  const at = (map: typeof DOWNTOWN_MAP): number => objectiveWorld("generator", { map, prepare: (x) => void x.buildings.list.push(...row) }).world.objective.state;
  expect(at(DOWNTOWN_MAP)).toBe(S.WAITING);
  expect(at({ ...DOWNTOWN_MAP, name: "random" })).toBe(S.NONE);
});

/** Downtown on a 0.25 m lattice: which connected region a body of radius `r` stands in at each point (−1: it can't). */
function regions(boxes: readonly { minX: number; minY: number; maxX: number; maxY: number }[], r: number): Int32Array {
  const [cols, rows] = [DOWNTOWN_MAP.widthM * 4 + 1, DOWNTOWN_MAP.heightM * 4 + 1];
  const out = new Int32Array(cols * rows).fill(-2);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) if (i / 4 < r || j / 4 < r || (cols - 1 - i) / 4 < r || (rows - 1 - j) / 4 < r) out[j * cols + i] = -1;
  for (const b of boxes)
    for (let j = Math.max(0, Math.floor((b.minY - r) * 4)); j <= Math.min(rows - 1, Math.ceil((b.maxY + r) * 4)); j++)
      for (let i = Math.max(0, Math.floor((b.minX - r) * 4)); i <= Math.min(cols - 1, Math.ceil((b.maxX + r) * 4)); i++) if (circleOverlapsBox(i / 4, j / 4, r, b.minX, b.minY, b.maxX, b.maxY)) out[j * cols + i] = -1;
  let id = 0;
  for (let v = 0; v < out.length; v++) {
    if (out[v] !== -2) continue;
    const stack = [v];
    out[v] = id;
    while (stack.length > 0) {
      const c = stack.pop() as number;
      for (const n of [c - 1, c + 1, c - cols, c + cols]) if (out[n] === -2) { out[n] = id; stack.push(n); }
    }
    id++;
  }
  return out;
}
/** Two points that were joined, both still free, no longer are. */
function splits(before: Int32Array, after: Int32Array): boolean {
  const to = new Map<number, number>();
  for (let v = 0; v < before.length; v++) {
    const [b, a] = [before[v] as number, after[v] as number];
    if (b < 0 || a < 0) continue;
    if ((to.get(b) ?? a) !== a) return true;
    to.set(b, a);
  }
  return false;
}

describe("Story 14.5 re-review", () => {
  const box = (w: World) => w.obstacles.objective.solids[0] as (typeof w.obstacles.objective.solids)[number];

  it("a finished prop a dev boss wave took away never comes back, so it pays once; the Radio's crate stays", () => {
    for (const kind of ["truck", "radio"] as const) {
      const { world: w, events } = objectiveWorld(kind, { wave: 4, seed: 11 });
      finish(w);
      tickN(w, ticks(cfg.finishS));
      w.debug.bossWaves = [5];
      w.debug.objective = null;
      expect(w.objective.state).toBe(S.DONE);
      startWaveNow(w);
      expect([w.waves.number, w.objective.state, w.objective.wave]).toEqual([5, S.NONE, 0]);
      expect(w.objective.drop.wave).toBe(kind === "radio" ? 5 : 0);
      away(w);
      for (let i = 0; i < 3; i++) nextWave(w);
      expect(w.waves.number).toBe(8);
      expect(ofType(events, "objective.changed").filter((e) => e.state === S.WAITING), kind).toHaveLength(1);
      expect(ofType(events, "objective.changed").filter((e) => e.state === S.FINISHING), kind).toHaveLength(1);
    }
  });
  function startWaveNow(w: World): void {
    endWave(w);
    startWave(w);
    w.waves.paused = true;
    tickN(w, 1);
  }

  it("a survivor held while the prop fades in comes back beside it, not inside it; one who only touches it stays", () => {
    const { world: w } = objectiveWorld("truck", { players: [[44, 10], [40, 10]] });
    const p = player(w);
    p.x = w.objective.x;
    p.y = w.objective.y;
    holdPlayer(w, "p0");
    tickN(w, APPEAR + 5);
    expect(solids(w)).toEqual([OBJECTIVE_BOX]);
    const { x, y } = w.objective;
    expect(returnPlayer(w, "p0", false)).toBe(true);
    expect(boxBlocked(w, p.x, p.y, p.radiusM - 1e-6)).toBe(false);
    expect(Math.hypot(p.x - x, p.y - y)).toBeLessThan(6);
    const at = { x, y: box(w).maxY + p.radiusM - 1e-9 };
    Object.assign(p, at);
    holdPlayer(w, "p0");
    returnPlayer(w, "p0", false);
    expect({ x: p.x, y: p.y }).toEqual(at);
  });

  it("a loot bag the prop turns solid on moves out of it, within reach; one beside it stays", () => {
    const bag = (dx: number, dy: number): World => {
      const { world: w } = objectiveWorld("truck", {});
      Object.assign(w.loot, { state: LOOT_BAG.OUT, x: w.objective.x + dx, y: w.objective.y + dy, dropTick: w.tick, untilTick: w.tick + 400 });
      tickN(w, APPEAR + 1);
      expect(solids(w)).toEqual([OBJECTIVE_BOX]);
      expect(w.loot.state).toBe(LOOT_BAG.OUT);
      return w;
    };
    const w = bag(0.3, 0.2);
    expect(circleOverlapsBox(w.loot.x, w.loot.y, balance.loot.bagRadiusM, box(w).minX, box(w).minY, box(w).maxX, box(w).maxY)).toBe(false);
    expect(Math.hypot(w.loot.x - w.objective.x, w.loot.y - w.objective.y)).toBeLessThan(3);
    const near = bag(0, 1.3); // under its edge, its middle still outside
    expect([near.loot.x, near.loot.y]).toEqual([near.objective.x, near.objective.y + 1.3]);
  });
});

describe("Story 14.5: no prop is there when the Behemoth comes (Downtown's keep no room for it)", () => {
  /** The wave's zombies are out: the Behemoth comes with the next ticks, and nothing of the prop is solid then. */
  const arrives = (w: World): void => {
    expect([w.objective.state, solids(w)]).toEqual([S.NONE, []]); // at once, before any tick of the wave
    w.waves.queued = 0;
    w.debug.godMode = true;
    let there = 0;
    for (let t = 0; t < 60; t++) {
      tickN(w, 1);
      if (w.boss.state !== BOSS_STATE.NONE) there++;
      expect(solids(w)).toEqual([]);
    }
    expect(there).toBeGreaterThan(0);
  };
  /** A finished Generator of wave 8 at the end of wave 9, its last wave. */
  const lastBreak = (): World => {
    const { world: w } = objectiveWorld("generator", { wave: 8 });
    finish(w);
    nextWave(w);
    expect([w.waves.number, w.objective.state, solids(w)]).toEqual([9, S.DONE, [OBJECTIVE_BOX]]);
    return w;
  };

  it("the break before wave 10 skipped at once, in the prop's last solid half second", () => {
    const w = lastBreak();
    toBreak(w);
    expect(solids(w)).toEqual([OBJECTIVE_BOX]);
    startWave(w);
    arrives(w);
  });

  it("the same in a run saved and resumed in that break", () => {
    const w = lastBreak();
    toBreak(w);
    const seats = [{ seatKey: "acct:1", accountId: "1", name: "A", slot: 0, playerId: "p0", kills: 0 }];
    const m = migrateRunSave(JSON.parse(JSON.stringify(captureRunSave(w, seats, { runId: "x", district: "downtown" }))) as RunSave);
    if (!m.ok) throw new Error(m.reason);
    const b = restoreRunSave(m.save, { balance, map: DOWNTOWN_MAP }).world;
    expect(solids(b)).toEqual([OBJECTIVE_BOX]);
    startWave(b);
    arrives(b);
  });

  it("a dev jump to wave 10 with a dev objective for it, and a dev boss wave: none comes, and one that stands goes", () => {
    const { world: a } = objectiveWorld("truck", { wave: 10 });
    arrives(a);
    const { world: b } = objectiveWorld("radio", { wave: 4 });
    finish(b);
    expect(solids(b)).toEqual([OBJECTIVE_BOX]);
    b.debug.bossWaves = [5];
    toBreak(b);
    startWave(b);
    arrives(b);
    expect(b.objective.drop.wave).toBe(5); // the reward stays
  });

  it("endless: none comes in its waves, and nothing is left when its Behemoth does (wave 15)", () => {
    const w = lastBreak();
    w.objective.wave = 15;
    w.debug.objective = { kind: "generator", look: 0, wave: 15 };
    toBreak(w);
    w.run.endless = true;
    w.waves.number = 14;
    startWave(w);
    expect(w.waves.number).toBe(15);
    arrives(w);
  });
});

/** A player's trap at every metre of the avenue (only `list` matters to the placement). */
function blockEverywhere(w: World): void {
  for (let x = 1; x < w.map.widthM; x += 3) for (const y of [12, 16, 20]) w.buildings.list.push({ id: 1000 + w.buildings.list.length, type: "wood_barricade", ownerId: "p0", minX: x, minY: y, maxX: x + 1, maxY: y + 1, hp: 1 } as unknown as World["buildings"]["list"][number]);
}

describe("Story 14.5: holding it (J7–J10)", () => {
  it("fades in, then one tick of progress per tick, however many stand there; pauses and never runs back", () => {
    const { world: w, events } = objectiveWorld("generator", { players: [[44, 10], [45, 10]] });
    const o = w.objective;
    intoRing(w, "p0");
    intoRing(w, "p1");
    player(w, "p1").x += 1;
    tickN(w, APPEAR - 1);
    expect([o.state, o.progress, solids(w)]).toEqual([S.WAITING, 0, []]);
    tickN(w, 11);
    expect([o.state, o.progress]).toEqual([S.HELD, 11]);
    expect(solids(w)).toEqual([OBJECTIVE_BOX]);
    away(w, "p0");
    tickN(w, 5);
    expect([o.state, o.progress]).toEqual([S.HELD, 16]);
    away(w, "p1");
    tickN(w, 200);
    expect([o.state, o.progress]).toEqual([S.PAUSED, 16]);
    intoRing(w);
    player(w).status = "downed"; // a downed survivor doesn't count
    player(w).downedTicksLeft = 9999;
    tickN(w, 5);
    expect([o.state, o.progress]).toEqual([S.PAUSED, 16]);
    player(w).status = "alive";
    tickN(w, objectiveHoldTicks(w) - 17);
    expect([o.state, o.progress]).toEqual([S.HELD, objectiveHoldTicks(w) - 1]);
    tickN(w, 1);
    expect(o.state).toBe(S.FINISHING);
    tickN(w, ticks(cfg.finishS));
    expect(o.state).toBe(S.DONE);
    expect(ofType(events, "objective.changed").map((e) => e.state)).toEqual([S.WAITING, S.HELD, S.PAUSED, S.HELD, S.FINISHING, S.DONE]);
  });

  it("the ring is 4 m from the prop's middle", () => {
    const { world: w } = objectiveWorld("radio");
    tickN(w, APPEAR);
    player(w).x = w.objective.x;
    player(w).y = w.objective.y + 4.01;
    tickN(w, 1);
    expect(w.objective.state).toBe(S.WAITING);
    player(w).y = w.objective.y + 3.99;
    tickN(w, 1);
    expect(w.objective.state).toBe(S.HELD);
  });

  it("the wave ends and nobody is there: it leaves, passable after 0.5 s, gone after 1.5 s, no reward", () => {
    const { world: w } = objectiveWorld("truck");
    tickN(w, APPEAR);
    intoRing(w);
    tickN(w, 40);
    away(w);
    toBreak(w);
    expect(w.objective.state).toBe(S.LEAVING);
    tickN(w, ticks(cfg.leaveSolidS) - 1);
    expect(solids(w)).toContain(OBJECTIVE_BOX);
    tickN(w, 1);
    expect(solids(w)).toEqual([]);
    tickN(w, ticks(cfg.leaveS - cfg.leaveSolidS));
    expect(w.objective.state).toBe(S.NONE);
    expect(player(w).loadout.slots[0]?.level).toBe(1);
    nextWave(w);
    expect(w.objective.state).toBe(S.NONE);
  });

  it("J9: held into the break they may finish it; stepping out ends it", () => {
    for (const stay of [true, false]) {
      const { world: w } = objectiveWorld("truck");
      tickN(w, APPEAR);
      intoRing(w);
      tickN(w, 400);
      toBreak(w);
      intoRing(w);
      const before = w.objective.progress;
      if (!stay) {
        away(w);
        tickN(w, 1);
        expect(w.objective.state).toBe(S.LEAVING);
        intoRing(w);
        tickN(w, 100);
        expect(w.objective.progress).toBeLessThanOrEqual(before + 1);
        continue;
      }
      tickN(w, objectiveHoldTicks(w) - before);
      expect(player(w).loadout.slots[0]?.level).toBe(2);
      tickN(w, ticks(cfg.finishS) + 1);
      expect(w.objective.state).toBe(S.LEAVING);
    }
  });

  it("the next wave starts in the middle of a hold: it is over", () => {
    const { world: w } = objectiveWorld("truck");
    tickN(w, APPEAR);
    intoRing(w);
    tickN(w, 100);
    toBreak(w);
    intoRing(w);
    nextWave(w);
    expect(w.objective.state).toBe(S.LEAVING);
    tickN(w, ticks(cfg.leaveS));
    expect(solids(w)).toEqual([]);
    expect(player(w).loadout.slots[0]?.level).toBe(1);
  });

  it("everybody downed, out or held away: it waits; nobody left in the world: no error", () => {
    const { world: w } = objectiveWorld("generator", { players: [[44, 10], [45, 10]] });
    tickN(w, APPEAR);
    intoRing(w);
    intoRing(w, "p1");
    tickN(w, 10);
    holdPlayer(w, "p0", 99999);
    holdPlayer(w, "p1", 99999);
    tickN(w, 50);
    expect(w.objective.state).toBe(S.PAUSED);
    expect(w.objective.progress).toBe(10);
  });

  it("the vote opens (a shortened run) with a prop still standing: gone at once, crate too", () => {
    const { world: w } = objectiveWorld("generator", { wave: 8 });
    finish(w);
    expect(solids(w)).toEqual([OBJECTIVE_BOX]);
    openEvacVote(w);
    expect(w.objective.state).toBe(S.NONE);
    expect(solids(w)).toEqual([]);
  });
});

describe("Story 14.5: solid boxes (J3, J6, T2)", () => {
  it.each([["when the truck turns solid", APPEAR], ["when its crates do", APPEAR + 1 + ticks(cfg.pushS)]] as const)("review HIGH-1: %s, a survivor leaning on a far barricade among zombies is not moved, nor are they", (_n, at) => {
    const { world: w } = objectiveWorld("truck", { look: 1, players: [[44, 10], [40, 10]], systems: { zombies: () => {}, combat: () => {} } });
    const o = w.objective;
    intoRing(w, "p1");
    const wall = addBuildingAt(w, { id: 900, type: "wood_barricade", ownerId: "p0", gx: 84, gy: 20, rot: 0 } as Parameters<typeof addBuildingAt>[1]);
    if (!wall) throw new Error("no wall");
    const p = player(w);
    // touching it, with the float residue a slide along a wall leaves; the zombies as close as they get
    const x = (wall.minX + wall.maxX) / 2;
    const y = wall.maxY + p.radiusM - 1e-9;
    const zs = [spawnZombie(w, "walker", x + 0.7, y), spawnZombie(w, "walker", x - 0.7, y), spawnZombie(w, "walker", x, y + 0.7)] as number[];
    const lean = (): void => {
      p.x = x;
      p.y = y;
      zs.forEach((z, i) => {
        w.zombies.x[z] = x + ([0.7, -0.7, 0][i] as number);
        w.zombies.y[z] = y + ([0, 0, 0.7][i] as number);
      });
    };
    // everything else in the tick would only push the residue out: look at the objective's own step
    lean();
    for (let t = 0; t < at + 5; t++) {
      const was = o.solid;
      w.tick++;
      lean();
      updateObjective(w);
      if (o.solid !== was) expect([p.x, p.y, ...zs.map((z) => w.zombies.x[z])], `solid ${o.solid}`).toEqual([x, y, ...zs.map((_, i) => Math.fround(x + ([0.7, -0.7, 0][i] as number)))]);
      expect(p.y).toBe(y);
    }
    expect(circleOverlapsBox(p.x, p.y, p.radiusM, wall.minX, wall.minY, wall.maxX, wall.maxY)).toBe(true); // it did overlap by the residue
    expect(o.solid).toBe(at === APPEAR ? OBJECTIVE_SOLID.BODY : OBJECTIVE_SOLID.BODY | OBJECTIVE_SOLID.OPENS);
  });

  const LOOKS = OBJECTIVE_KINDS.flatMap((kind) => looksOf(cfg, kind).map((l, look) => ({ kind, look, id: l.id })));
  it.each(LOOKS)("$id: whoever stands where it appears is walked out, survivors and zombies, and nobody is ever inside it", ({ kind, look }) => {
    const { world: w } = objectiveWorld(kind, { look, players: [[44, 10], [45, 10], [46, 10]], systems: { zombies: () => {} } });
    const o = w.objective;
    const l = objectiveLook(w) as NonNullable<ReturnType<typeof objectiveLook>>;
    const place = (): void => {
      player(w, "p0").x = o.x;
      player(w, "p0").y = o.y;
      player(w, "p1").x = o.x + l.body[0] + 0.1;
      player(w, "p1").y = o.y - 0.1;
      if (l.opens) {
        player(w, "p2").x = o.x + (l.opens[0] + l.opens[2]) / 2;
        player(w, "p2").y = o.y;
      }
    };
    place();
    const zs = [-1, 0, 1].map((k) => spawnZombie(w, "walker", o.x + k, o.y + 0.2));
    let maxStep = 0;
    let was = { x: player(w).x, y: player(w).y };
    for (let t = 0; t < APPEAR + 60; t++) {
      tickN(w, 1);
      const p = player(w);
      maxStep = Math.max(maxStep, Math.hypot(p.x - was.x, p.y - was.y));
      was = { x: p.x, y: p.y };
      for (const b of w.obstacles.solids) for (const q of w.players.values()) expect(circleOverlapsBox(q.x, q.y, q.radiusM - 0.01, b.minX, b.minY, b.maxX, b.maxY), `tick ${t} ${q.id} in ${b.name}`).toBe(false);
    }
    expect(maxStep).toBeGreaterThan(0);
    expect(maxStep).toBeLessThan(0.6); // walked out, not thrown across the street
    for (const z of zs) expect(boxBlocked(w, w.zombies.x[z as number] as number, w.zombies.y[z as number] as number, 0.3)).toBe(false);
    expect(o.solid).toBe(l.opens ? OBJECTIVE_SOLID.BODY | OBJECTIVE_SOLID.OPENS : OBJECTIVE_SOLID.BODY);
  });

  it("survivors walk into it and stop; the nav grid and shots know it: the truck stops bullets, the pit doesn't", () => {
    for (const kind of ["truck", "generator"] as const) {
      const { world: w } = objectiveWorld(kind);
      tickN(w, APPEAR + 1);
      const o = w.objective;
      const p = player(w);
      p.x = o.x;
      p.y = o.y + 3;
      for (let i = 1; i <= 60; i++) {
        setInput(w, "p0", { ...NEUTRAL_INPUT, seq: i, moveY: -1 });
        step(w, TICK_DT_S);
      }
      expect(p.y).toBeGreaterThan(o.y + cfg[kind].looks[0]!.body[3] + p.radiusM - 0.02);
      const nav = w.pathing.nav;
      expect(nav.wallAt[Math.floor(o.y / 0.5) * nav.cols + Math.floor(o.x / 0.5)]).not.toBe(0);
      expect(w.obstacles.shotBlockers.some((b) => b.name === OBJECTIVE_BOX)).toBe(kind === "truck");
    }
  });

  it("J6: no building within 1 m of the prop or the radio's landing place, any further in the ring is fine", () => {
    const { world: w } = objectiveWorld("radio");
    tickN(w, APPEAR);
    const o = w.objective;
    const l = objectiveLook(w) as NonNullable<ReturnType<typeof objectiveLook>>;
    const box = (x: number, y: number) => ({ minX: x, minY: y, maxX: x + 0.5, maxY: y + 0.5 });
    const near = box(o.x + l.body[2] + 0.9, o.y - 0.25);
    expect(footprintBlocked(w, near)).toBe(true);
    expect(blockReason(w, "p0", near, 0, createBlockReason())?.cause).toBe("objective");
    expect(footprintBlocked(w, box(o.x + l.body[2] + 1.05, o.y - 0.25))).toBe(false);
    expect(footprintBlocked(w, box(o.x, o.y + 2.4))).toBe(true); // where the crate lands
  });
});

describe("Story 14.5: rewards", () => {
  it("Generator: the streetlights stay on in wave 9 (and the break before it); solid until its end; without it they are out", () => {
    for (const done of [true, false]) {
      const { world: w } = objectiveWorld("generator", { wave: 8 });
      if (done) finish(w);
      expect(w.objective.lights).toBe(done);
      away(w);
      nextWave(w);
      expect(w.waves.number).toBe(9);
      tickN(w, 100);
      expect(w.lights.blackoutPct === 0, `done ${done}: ${w.lights.blackoutPct}`).toBe(done);
      expect(solids(w)).toEqual(done ? [OBJECTIVE_BOX] : []);
      toBreak(w);
      tickN(w, ticks(cfg.leaveS) + 100);
      expect(solids(w)).toEqual([]);
      expect(w.objective.state).toBe(S.NONE);
      expect(w.lights.blackoutPct).toBeGreaterThan(0); // wave 10 is as dark as ever
    }
  });

  it("Ammo truck (T1): the weapon in hand; at the top the other one; both at the top nothing; downed, out and disconnected players too", () => {
    const max = balance.shop.upgrades.maxLevel;
    const { world: w, events } = objectiveWorld("truck", { players: [[44, 10], [45, 10], [46, 10], [47, 10]] });
    const [a, b, c, d] = ["p0", "p1", "p2", "p3"].map((id) => player(w, id)) as [PlayerState, PlayerState, PlayerState, PlayerState];
    for (const p of [a, b, c, d]) setLoadout(w.balance, p.loadout, ["pistol", "smg"]);
    a.loadout.active = 1;
    (b.loadout.slots[b.loadout.active] as { level: number }).level = max;
    for (const s of c.loadout.slots) if (s) s.level = max;
    b.status = "downed";
    b.downedTicksLeft = 99999;
    c.status = "out";
    holdPlayer(w, "p3", 99999);
    finish(w);
    expect(a.loadout.slots.map((s) => s?.level)).toEqual([1, 2]);
    expect(b.loadout.slots.map((s) => s?.level).sort()).toEqual([2, max].sort());
    expect(c.loadout.slots.map((s) => s?.level)).toEqual([max, max]);
    const held = [...w.heldPlayers.values()][0]?.player as PlayerState;
    expect(held.loadout.slots.map((s) => s?.level).sort()).toEqual([1, 2]);
    expect(ofType(events, "weapon.upgraded")).toHaveLength(3);
  });

  it("Radio (R1): a supply drop at the start of the next wave, 2.4 m below it, taken with the usual 1 s claim; it goes with that wave", () => {
    const sd = balance.events.supplyDrop;
    for (const take of [true, false]) {
      const { world: w, events } = objectiveWorld("radio", { players: [[44, 10]] });
      finish(w);
      away(w);
      const o = w.objective;
      nextWave(w);
      expect(o.drop.phase).toBe(DROP_PHASE.FLARE);
      expect([o.drop.x, o.drop.y]).toEqual([o.x, o.y + 2.4]);
      expect(sd.weapons.length).toBeGreaterThan(o.drop.weapon < 0 ? 999 : 0);
      tickN(w, ticks(sd.flareS));
      expect(o.drop.phase).toBe(DROP_PHASE.LANDED);
      if (take) {
        player(w).x = o.drop.x;
        player(w).y = o.drop.y;
        tickN(w, ticks(sd.takeS) + 2);
        expect(o.drop.phase).toBe(DROP_PHASE.NONE);
        expect(player(w).loadout.slots.some((s) => s?.level === sd.level && sd.weapons.includes(s.weapon))).toBe(true);
        expect(ofType(events, "objective.drop").at(-1)?.playerId).toBe("p0");
      }
      expect(solids(w)).toEqual([OBJECTIVE_BOX]); // R3: stands until the wave ends
      away(w);
      toBreak(w);
      expect(o.drop.phase).toBe(DROP_PHASE.NONE);
      expect(o.state).toBe(S.LEAVING);
    }
  });

  it("the next wave has its own supply drop: two crates, in two places, and each can be taken", () => {
    const { world: w } = objectiveWorld("radio");
    finish(w);
    away(w);
    nextWave(w);
    startNext(w, "supply_drop");
    tickN(w, 1 + ticks(balance.events.supplyDrop.flareS));
    const a = w.special.active;
    expect([a.kind, a.phase]).toEqual([EVENT_KINDS.indexOf("supply_drop"), EVENT_PHASE.LANDED]);
    expect(w.objective.drop.phase).toBe(DROP_PHASE.LANDED);
    expect(Math.hypot(a.x - w.objective.drop.x, a.y - w.objective.drop.y)).toBeGreaterThan(2);
    player(w).x = w.objective.drop.x;
    player(w).y = w.objective.drop.y;
    tickN(w, ticks(balance.events.supplyDrop.takeS) + 2);
    expect(w.objective.drop.phase).toBe(DROP_PHASE.NONE);
    expect(w.special.active.kind).toBe(EVENT_KINDS.indexOf("supply_drop"));
  });

  it("a finished prop and every kind of event in a later wave: the event starts, its place is clear of the prop, nobody is stuck", () => {
    let ran = 0;
    for (const kind of EVENT_KINDS)
      for (let seed = 1; seed <= 6; seed++) {
        const { world: w } = objectiveWorld("generator", { seed, systems: {} });
        finish(w);
        away(w);
        player(w).maxHp = player(w).hp = 1e6;
        nextWave(w);
        startNext(w, kind);
        tickN(w, 1);
        const a = w.special.active;
        if (a.kind === EVENT_NONE) continue; // no car or spot for it here: skipped as always
        ran++;
        if (kind === "supply_drop" || kind === "survivor" || kind === "gas_leak") {
          const l = objectiveLook(w) as NonNullable<ReturnType<typeof objectiveLook>>;
          expect(propBoxDistance2(l.body, w.objective.x, w.objective.y, a.x, a.y), `${kind} seed ${seed}`).toBeGreaterThan(0.5 ** 2);
        }
        tickN(w, 300);
        const z = w.zombies;
        for (let i = 0; i < z.aliveCount; i++) {
          const id = z.aliveIds[i] as number;
          const b = w.obstacles.solids.at(-1);
          if (b?.name === OBJECTIVE_BOX) expect((z.x[id] as number) > b.minX && (z.x[id] as number) < b.maxX && (z.y[id] as number) > b.minY && (z.y[id] as number) < b.maxY).toBe(false);
        }
      }
    expect(ran).toBeGreaterThan(20);
  });
});

it("Story 14.5: the agreed numbers", () => {
  expect(OBJECTIVE_KINDS.map((k) => cfg[k].holdS)).toEqual([20, 30, 20]);
  expect([cfg.ringM, cfg.waves, cfg.buildClearM, cfg.generator.lightsWave]).toEqual([4, [4, 5, 6, 7, 8], 1, 9]);
});
