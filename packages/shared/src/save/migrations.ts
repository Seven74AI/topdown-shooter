/**
 * Story 8.4 (D14, S6 "Updates never kill a save"): step-by-step save migrations. `SAVE_MIGRATIONS[v]` turns a version-v
 * save into a version-(v + 1) save; `migrateRunSave` applies them in order up to `SAVE_SCHEMA_VERSION`. A save NEWER
 * than the code (a rollback) or of a foreign shape is refused (never thrown into a room). A test fails when
 * `SAVE_SCHEMA_VERSION` grows without its step, or when the saved shape changes without a version bump.
 */
import { MAX_BODIES } from "../bodies/bodies";
import { ZOMBIE_TYPES, zombieTypeIndex } from "../zombies/zombieTypes";
import { TWIST_WAVES } from "../twists/twistState";
import { PER_TYPE_COUNTS, SAVE_SCHEMA_VERSION, type RunSave } from "./runSave";

export type SaveMigration = (save: Record<string, unknown>) => Record<string, unknown>;

/** v → v + 1. */
export const SAVE_MIGRATIONS: Readonly<Record<number, SaveMigration>> = {
  // Story 10.7: version 2 adds `PlayerState.weaponsBought` (the run stats' loadout). Nothing to rewrite here: the
  // restore gives a seat without it an empty list AFTER its digest check (the v1 digest was taken without the field).
  1: (s) => s,
  // Story 11.7: version 3 adds `city`; every older save was played on a built-in map.
  2: (s) => ({ ...s, city: null }),
  // Story 14.1: version 4 adds the wave twists; a run started before them goes on without any.
  3: (s) => ({ ...s, world: { ...(s.world as object), twists: { drawn: true, byWave: new Array<number>(TWIST_WAVES).fill(0), current: 0, bountyId: -1, bountySpawned: false } } }),
  // Story 14.2: version 5 adds the difficulty; every older run is a Normal one.
  // Stories 14.3 / 14.4: its per-type wave counts have a place for the two new zombie types (none of them in the finished wave).
  4: (s) => {
    const w = s.world as { run: object; waves: Record<string, unknown> };
    const waves = { ...w.waves };
    for (const k of PER_TYPE_COUNTS) {
      const counts = waves[k];
      if (!Array.isArray(counts)) continue; // no wave data: `savedSeats` reads such a save too; a resume refuses it
      waves[k] = [...(counts as number[]), ...new Array<number>(Math.max(0, ZOMBIE_TYPES.length - counts.length)).fill(0)];
    }
    // Story 14.6: a turret has a target now (nobody between waves).
    const placed = (s.world as { buildings?: { list?: unknown } }).buildings;
    const buildings = Array.isArray(placed?.list) ? { ...placed, list: (placed.list as object[]).map((b) => ({ targetZombie: -1, targetGen: 0, targetTick: -1, ...b })) } : placed;
    // Story 14.5: a run started before the side objectives goes on without one (the rest of the record is the default).
    return { ...s, world: { ...w, run: { ...w.run, difficulty: 0 }, waves, ...(buildings ? { buildings } : {}), objective: { drawn: true } } };
  },
  // Story 15.1: version 6 adds the run's cast; an older run goes on with the two it already had, the Screamer and the Riot zombie.
  // A save without a world stays without one: a resume refuses it.
  5: (s) => (isObj(s.world) ? { ...s, world: { ...s.world, cast: { drawn: true, types: [zombieTypeIndex("screamer"), -1, zombieTypeIndex("riot"), -1], coming: 0 } } } : s),
  // Story 15.2: version 7 adds the still bodies; an older run gets one at every place (the restore drops the bits past the last place).
  6: (s) => (isObj(s.world) ? { ...s, world: { ...s.world, bodies: { mask: (1 << MAX_BODIES) - 1 } } } : s),
};

export type MigrateResult = { ok: true; save: RunSave; from: number } | { ok: false; reason: "not_a_save" | "newer" | "no_migration" | "broken"; version: number | null };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** A stored save (parsed JSON) → the current format, or why not. Never throws. */
export function migrateRunSave(raw: unknown, migrations: Readonly<Record<number, SaveMigration>> = SAVE_MIGRATIONS, current = SAVE_SCHEMA_VERSION): MigrateResult {
  if (!isObj(raw) || !Number.isInteger(raw.schemaVersion)) return { ok: false, reason: "not_a_save", version: null };
  const from = raw.schemaVersion as number;
  if (from < 1) return { ok: false, reason: "not_a_save", version: from };
  if (from > current) return { ok: false, reason: "newer", version: from };
  let s: Record<string, unknown> = raw;
  try {
    for (let v = from; v < current; v++) {
      const step = migrations[v];
      if (!step) return { ok: false, reason: "no_migration", version: v };
      s = { ...step(s), schemaVersion: v + 1 };
    }
  } catch {
    return { ok: false, reason: "broken", version: from };
  }
  if (typeof s.runId !== "string" || typeof s.seed !== "number" || !isObj(s.world) || !Array.isArray(s.seats) || (s.phase !== "build" && s.phase !== "vote")) {
    return { ok: false, reason: "not_a_save", version: from };
  }
  return { ok: true, save: s as unknown as RunSave, from };
}
