/**
 * Story 8.4 (D14, S6 "Updates never kill a save"): saves migrate step by step; a save newer than the code or of a
 * foreign shape is refused cleanly; the committed version-1 save keeps resuming; and the saved SHAPE can't change
 * without a `SAVE_SCHEMA_VERSION` bump plus its migration step.
 */
import { describe, expect, it } from "vitest";
import { loadBalance } from "../config/balance";
import { DOWNTOWN_MAP } from "../map/downtown";
import { SAVE_MIGRATIONS, migrateRunSave } from "./migrations";
import { SAVE_SCHEMA_VERSION, captureRunSave, saveDigest } from "./runSave";
import { restoreRunSave } from "./restore";
import { playToBuild } from "./saveFixtures";
import { TICK_DT_S } from "../config/constants";
import { step } from "../core/world";
import { startWave } from "../run/runStateMachine";
import { addBuildingAt } from "../buildings/buildings";
import { upgradeBuilding } from "../buildings/upgrade";
import { ZOMBIE_TYPES } from "../zombies/zombieTypes";

import v1json from "./fixtures/runSave.v1.json";

const v1 = v1json as unknown as Record<string, unknown>;
/** The shape hash of every save version (append one per bump; never change an old one). */
const SHAPES: Record<number, string> = { 1: "ce5075fe", 2: "36cd5e58", 3: "3e46985c", 4: "e081274f", 5: "65f3ba25", 6: "5f07e972", 7: "c2326d62" }; // v7: Story 15.2 world.bodies; v6: Story 15.1 world.cast (and debug.cast); v5 (unreleased until 14.5): Story 14.2 run.difficulty + Story 14.5 world.objective + Story 14.6 the target of a Building; v4: Story 14.1 world.twists; v2: Story 10.7 PlayerState.weaponsBought; v3: Story 11.7 city

/** Every key path of a JSON value (array items as `[]`) with the value types seen there, sorted: the save's shape. */
function shape(v: unknown, path = "", out = new Map<string, Set<string>>()): Map<string, Set<string>> {
  const add = (p: string, t: string) => (out.get(p) ?? out.set(p, new Set()).get(p))!.add(t);
  if (Array.isArray(v)) {
    add(path, "array");
    for (const x of v) shape(x, `${path}[]`, out);
  } else if (v !== null && typeof v === "object") {
    add(path, "object");
    for (const k of Object.keys(v)) shape((v as Record<string, unknown>)[k], `${path}.${k}`, out);
  } else add(path, v === null ? "null" : typeof v);
  return out;
}
const shapeList = (v: unknown): string[] => [...shape(v).entries()].map(([p, t]) => `${p}:${[...t].sort().join("|")}`).sort();
/** A stable fingerprint of a shape (FNV-1a of the joined list). */
function shapeHash(list: readonly string[]): string {
  let h = 0x811c9dc5;
  for (const c of list.join("\n")) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, "0");
}

describe("Story 8.4 S6: save migrations", () => {
  it("every version below the current one has its step (a version bump without a migration fails here)", () => {
    for (let v = 1; v < SAVE_SCHEMA_VERSION; v++) expect(SAVE_MIGRATIONS[v], `migration ${v} → ${v + 1}`).toBeTypeOf("function");
  });

  it("the committed version-1 save migrates and restores on today's code", () => {
    const m = migrateRunSave(v1);
    expect(m.ok).toBe(true);
    if (!m.ok) return;
    expect(m.from).toBe(1);
    const r = restoreRunSave(m.save, { balance: loadBalance(), map: DOWNTOWN_MAP });
    expect(r.present.length + r.away.length).toBe(2);
    expect(r.world.waves.number).toBe(2);
  });

  it("review L: the saved shape (key paths AND value types) is the one recorded for SAVE_SCHEMA_VERSION — a change needs a version bump, a migration step and a new SHAPES entry", () => {
    const { world, seats } = playToBuild({ players: 2, waves: 2, buildings: 6 });
    const now = JSON.parse(JSON.stringify(captureRunSave(world, seats, { runId: "x", district: "downtown", citySeed: 7, lootFinderSeat: "p0#1" })));
    for (let v = 1; v <= SAVE_SCHEMA_VERSION; v++) expect(SHAPES[v], `SHAPES[${v}] (the shape hash of version ${v})`).toMatch(/^[0-9a-f]{8}$/);
    expect(shapeHash(shapeList(now)), "the save's shape changed: bump SAVE_SCHEMA_VERSION, add its migration step and record the new hash in SHAPES").toBe(SHAPES[SAVE_SCHEMA_VERSION]);
  });

  it("the committed fixture has the current version's shape (re-record it with the shape)", () => {
    expect(shapeHash(shapeList(v1))).toBe(SHAPES[1]);
  });

  it("Story 10.7: a version-1 seat restores with an empty weaponsBought", () => {
    const m = migrateRunSave(v1);
    expect(m.ok && m.save.schemaVersion).toBe(SAVE_SCHEMA_VERSION);
    expect(m.ok && m.save.city).toBeNull(); // Story 11.7: older saves are all from built-in maps
    if (!m.ok) return;
    expect((m.save.seats[0]?.player as Record<string, unknown>).weaponsBought).toBeUndefined();
    const r = restoreRunSave(m.save, { balance: loadBalance(), map: DOWNTOWN_MAP });
    for (const x of [...r.present, ...r.away]) expect(x.player.weaponsBought).toEqual([]);
  });

  it("Story 14.1: a save with a twist coming resumes with the same twists; an older one resumes without any", () => {
    const { world, seats } = playToBuild({ players: 2, waves: 2, buildings: 2 });
    world.twists.byWave.fill(0);
    world.twists.byWave[3] = 1;
    world.twists.byWave[6] = 4;
    world.twists.current = 1;
    const save = JSON.parse(JSON.stringify(captureRunSave(world, seats, { runId: "x", district: "downtown", citySeed: null, lootFinderSeat: null })));
    const back = migrateRunSave(save);
    if (!back.ok) throw new Error(back.reason);
    expect(restoreRunSave(back.save, { balance: world.balance, map: DOWNTOWN_MAP }).world.twists).toEqual(world.twists);

    const old = Object.fromEntries(Object.entries(save.world as object).filter(([k]) => k !== "twists"));
    const m = migrateRunSave({ ...save, schemaVersion: 3, balanceVersion: "before", world: old });
    if (!m.ok) throw new Error(m.reason);
    const t = restoreRunSave(m.save, { balance: world.balance, map: DOWNTOWN_MAP }).world.twists;
    expect([t.drawn, Math.max(...t.byWave), t.current, t.bountyId]).toEqual([true, 0, 0, -1]);
  });

  it("Story 14.2: the difficulty is saved; an older save resumes on Normal", () => {
    const { world, seats } = playToBuild({ players: 2, waves: 2, buildings: 2 });
    world.run.difficulty = 2;
    const save = JSON.parse(JSON.stringify(captureRunSave(world, seats, { runId: "x", district: "downtown", citySeed: null, lootFinderSeat: null })));
    const level = (raw: unknown): number => {
      const m = migrateRunSave(raw);
      if (!m.ok) throw new Error(m.reason);
      return restoreRunSave(m.save, { balance: world.balance, map: DOWNTOWN_MAP }).world.run.difficulty;
    };
    expect(level(save)).toBe(2);
    const oldRun = Object.fromEntries(Object.entries(save.world.run as object).filter(([k]) => k !== "difficulty"));
    expect(level({ ...save, schemaVersion: 4, balanceVersion: "before", world: { ...save.world, run: oldRun } })).toBe(0);
  });

  it("Stories 14.3 / 14.4: an older save, with counts for the 6 types it knew, resumes with a place for the new ones and plays a wave with them", () => {
    const { world, seats } = playToBuild({ players: 2, waves: 6, buildings: 2 });
    const save = JSON.parse(JSON.stringify(captureRunSave(world, seats, { runId: "x", district: "downtown", citySeed: null, lootFinderSeat: null })));
    const KEYS = ["typeTarget", "typeSpawned", "fixedTarget", "fixedSpawned"] as const;
    const waves = { ...save.world.waves };
    for (const k of KEYS) {
      expect(waves[k]).toHaveLength(ZOMBIE_TYPES.length);
      waves[k] = waves[k].slice(0, 6);
    }
    const run = Object.fromEntries(Object.entries(save.world.run as object).filter(([k]) => k !== "difficulty"));
    const m = migrateRunSave({ ...save, schemaVersion: 4, balanceVersion: "before", world: { ...save.world, run, waves } });
    if (!m.ok) throw new Error(m.reason);
    for (const k of KEYS) expect((m.save.world as { waves: Record<string, number[]> }).waves[k]).toHaveLength(ZOMBIE_TYPES.length);
    const w = restoreRunSave(m.save, { balance: world.balance, map: DOWNTOWN_MAP }).world;
    w.debug.godMode = true;
    startWave(w);
    expect(w.waves.number).toBe(7);
    expect(w.waves.typeTarget[ZOMBIE_TYPES.indexOf("screamer")]).toBeGreaterThan(0);
    expect(w.waves.typeTarget[ZOMBIE_TYPES.indexOf("riot")]).toBeGreaterThan(0);
    const seen = new Set<number>();
    for (let t = 0; t < 600; t++) {
      step(w, TICK_DT_S);
      for (let i = 0; i < w.zombies.aliveCount; i++) seen.add(w.zombies.type[w.zombies.aliveIds[i] as number] as number);
    }
    expect([seen.has(ZOMBIE_TYPES.indexOf("screamer")), seen.has(ZOMBIE_TYPES.indexOf("riot"))]).toEqual([true, true]);
  });

  it("Story 14.6: a Smart turret is saved with its $600 and its aim; an older save's turrets resume without a target and can be upgraded", () => {
    const { world, seats } = playToBuild({ players: 2, waves: 2, buildings: 2 });
    const p0 = world.players.get("p0")!;
    p0.wallet = 1000;
    world.buildings.list.length = 0;
    const b = addBuildingAt(world, { id: world.buildings.nextId, type: "auto_turret", ownerId: "p0", gx: 40, gy: 30, rot: 0, hp: 300 })!;
    const json = () => JSON.parse(JSON.stringify(captureRunSave(world, seats, { runId: "x", district: "downtown", citySeed: null, lootFinderSeat: null })));
    const before = json();
    expect(upgradeBuilding(world, "p0", b.id).ok).toBe(true);
    [b.aimX, b.aimY, b.targetTick] = [0, 1, 77];
    const resume = (raw: unknown) => {
      const m = migrateRunSave(raw);
      if (!m.ok) throw new Error(m.reason);
      return restoreRunSave(m.save, { balance: world.balance, map: DOWNTOWN_MAP }).world;
    };
    expect(resume(json()).buildings.list).toEqual(world.buildings.list);
    expect(resume(json()).buildings.list[0]).toMatchObject({ type: "smart_turret", paid: 600, aimY: 1, targetTick: 77, targetZombie: -1 });

    const list = (before.world.buildings.list as Record<string, unknown>[]).map((x) => Object.fromEntries(Object.entries(x).filter(([k]) => !k.startsWith("target"))));
    expect(Object.keys(list[0]!)).not.toContain("targetTick");
    const run = Object.fromEntries(Object.entries(before.world.run as object).filter(([k]) => k !== "difficulty"));
    const old = resume({ ...before, schemaVersion: 4, balanceVersion: "before", world: { ...before.world, run, buildings: { ...before.world.buildings, list } } });
    const t = old.buildings.list[0]!;
    expect(t).toMatchObject({ type: "auto_turret", targetZombie: -1, targetGen: 0, targetTick: -1 });
    old.players.get("p0")!.wallet = 350;
    expect(upgradeBuilding(old, "p0", t.id).ok).toBe(true);

    // review L5: a version-5 save made before 14.6 has no migration step to add them
    const five = resume({ ...before, balanceVersion: "before", world: { ...before.world, buildings: { ...before.world.buildings, list } } });
    expect(five.buildings.list[0]).toMatchObject({ type: "auto_turret", targetZombie: -1, targetGen: 0, targetTick: -1 });
  });

  it("Story 15.1: a run saved before the cast goes on with the two it already had; a newer one keeps its own", () => {
    const { world, seats } = playToBuild({ players: 2, waves: 4, buildings: 2 });
    const types = (raw: unknown) => {
      const m = migrateRunSave(raw);
      if (!m.ok) throw new Error(m.reason);
      const w = restoreRunSave(m.save, { balance: world.balance, map: DOWNTOWN_MAP }).world;
      return { w, cast: [w.cast.drawn, ...w.cast.types] };
    };
    world.cast.types.set([-1, -1, ZOMBIE_TYPES.indexOf("riot"), -1]);
    const save = JSON.parse(JSON.stringify(captureRunSave(world, seats, { runId: "x", district: "downtown", citySeed: null, lootFinderSeat: null })));
    expect(types(save).cast).toEqual([true, -1, -1, 7, -1]);
    const old = Object.fromEntries(Object.entries(save.world as object).filter(([k]) => k !== "cast"));
    const { w, cast } = types({ ...save, schemaVersion: 5, balanceVersion: "before", world: old });
    expect(cast).toEqual([true, 6, -1, 7, -1]);
    step(w, TICK_DT_S);
    expect([w.waves.number, w.cast.coming]).toEqual([4, 0]); // wave 5 brings nobody new
    w.waves.number = 6;
    step(w, TICK_DT_S);
    expect(w.cast.coming).toBe(8); // the Riot zombie, in wave 7
    startWave(w);
    expect(w.waves.typeTarget[7]).toBeGreaterThan(0);
  });

  it("Story 15.1: a broken save without a world gets none from the migration: it is refused", () => {
    for (const world of [undefined, null, "x", []]) {
      expect(migrateRunSave({ schemaVersion: 5, runId: "x", seed: 1, phase: "build", seats: [], world })).toEqual({ ok: false, reason: "not_a_save", version: 5 });
    }
  });

  it("Story 15.1: a save with counts for fewer zombie types passes its own digest and resumes with zeros for the new ones, without a migration", () => {
    const { world, seats } = playToBuild({ players: 2, waves: 2, buildings: 2 });
    const KEYS = ["typeTarget", "typeSpawned", "fixedTarget", "fixedSpawned"] as const;
    for (const k of KEYS) world.waves[k].fill(3); // something to lose
    const save = JSON.parse(JSON.stringify(captureRunSave(world, seats, { runId: "x", district: "downtown", citySeed: null, lootFinderSeat: null })));
    for (const k of KEYS) save.world.waves[k] = save.world.waves[k].slice(0, 6); // as a code with 6 types wrote it
    save.digest = saveDigest(world, [], 6);
    expect(save.digest).not.toBe(saveDigest(world));
    const r = restoreRunSave(save, { balance: world.balance, map: DOWNTOWN_MAP });
    expect(r.digestChecked).toBe(true);
    for (const k of KEYS) expect(Array.from(r.world.waves[k]), k).toEqual([3, 3, 3, 3, 3, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    save.world.waves.typeTarget[2] = 4; // a changed count is still found
    expect(() => restoreRunSave(save, { balance: world.balance, map: DOWNTOWN_MAP })).toThrow(/digest/);
  });

  it("Story 15.2: a version-6 save resumes with a still body at every place", () => {
    const { world, seats } = playToBuild({ players: 2, waves: 2, buildings: 2 });
    const save = JSON.parse(JSON.stringify(captureRunSave(world, seats, { runId: "x", district: "downtown", citySeed: null, lootFinderSeat: null })));
    const old = Object.fromEntries(Object.entries(save.world as object).filter(([k]) => k !== "bodies"));
    const m = migrateRunSave({ ...save, schemaVersion: 6, world: old });
    if (!m.ok) throw new Error(m.reason);
    const r = restoreRunSave(m.save, { balance: world.balance, map: DOWNTOWN_MAP });
    expect([r.digestChecked, r.world.bodies.count, r.world.bodies.mask]).toEqual([true, 12, 0xfff]);
    expect(migrateRunSave({ schemaVersion: 6, runId: "x", seed: 1, phase: "build", seats: [], world: null })).toEqual({ ok: false, reason: "not_a_save", version: 6 });
  });

  it("steps run in order, each stamped with its new version", () => {
    const seen: number[] = [];
    const steps = { 1: (s: Record<string, unknown>) => (seen.push(1), { ...s, a: 1 }), 2: (s: Record<string, unknown>) => (seen.push(2), { ...s, b: (s.a as number) + 1 }) };
    const r = migrateRunSave({ ...v1, schemaVersion: 1 }, steps, 3);
    expect(seen).toEqual([1, 2]);
    expect(r.ok && r.save.schemaVersion).toBe(3);
    expect(r.ok && (r.save as unknown as { b: number }).b).toBe(2);
  });

  it("refuses a newer save, a missing step, a throwing step and foreign data — never throws", () => {
    expect(migrateRunSave({ ...v1, schemaVersion: SAVE_SCHEMA_VERSION + 1 })).toEqual({ ok: false, reason: "newer", version: SAVE_SCHEMA_VERSION + 1 });
    expect(migrateRunSave({ ...v1, schemaVersion: 1 }, {}, 2)).toEqual({ ok: false, reason: "no_migration", version: 1 });
    expect(migrateRunSave({ ...v1, schemaVersion: 1 }, { 1: () => { throw new Error("x"); } }, 2)).toEqual({ ok: false, reason: "broken", version: 1 });
    for (const bad of [null, 3, "save", [], {}, { schemaVersion: "1" }, { schemaVersion: 0 }, { schemaVersion: 1, runId: 3 }, { ...v1, phase: "wave" }]) expect(migrateRunSave(bad).ok).toBe(false);
  });
});
