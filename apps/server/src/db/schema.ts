/**
 * Story 7.1: the database tables (Drizzle, PostgreSQL 18 in production, PGlite in dev/tests). Only the repositories in
 * this folder import it (`noDbImports.test.ts`). Migrations are generated from this file with `npm run db:generate`
 * and committed under `apps/server/drizzle/`; never edit a committed migration, add a new one.
 */
import { sql } from "drizzle-orm";
import { type AnyPgColumn, bigint, boolean, check, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";

/**
 * One row per player. A guest account has no `username`; Story 7.6 fills `username` (as typed), `username_lower` (the
 * unique, case-blind key), `password_hash` and `recovery_code_hash` (both argon2id; never the clear text). The devices
 * that are this account live in `device_tokens` (7.6 copied `guest_token_hash` there: one account, several phones).
 * `merged_into`: a guest whose progress was merged into this account at a login (D11; the guest is retired, its
 * `run_rewards` rows stay as history and a late bank of it pays the account). No email, no IP (privacy, brief 28).
 */
export const accounts = pgTable("accounts", {
  id: uuid("id").primaryKey().defaultRandom(),
  username: text("username").unique(),
  usernameLower: text("username_lower").unique(),
  passwordHash: text("password_hash"),
  recoveryCodeHash: text("recovery_code_hash"),
  /**
   * UNUSED since Story 7.6 (devices live in `device_tokens`; review ops item): kept nullable for one release so a
   * rollback to a 7.1–7.3 build still finds the guests it made; dropped by a later migration. Nothing writes it.
   */
  guestTokenHash: text("guest_token_hash").unique(),
  displayName: text("display_name").notNull().default(""),
  mergedInto: uuid("merged_into").references((): AnyPgColumn => accounts.id),
  /** Story 7.6 (AC 10, D9): the one-time Results "Save my progress" line was sent. */
  saveNudged: boolean("save_nudged").notNull().default(false),
  /**
   * Story 10.11 (AD-1): an admin (the dev cheat panel in a production build). Set only by the operator command
   * (`npm run admin`, `adminCli.ts`), and only on an account with a username; a session reports it as `account.admin`.
   */
  isAdmin: boolean("is_admin").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Story 7.6 (AC 1): one row per device: the SHA-256 hex of its 128-bit guest token (never the token) → the account it
 * plays as. A login re-points the device (with a fresh token: decision 7.6 B1); a logout deletes the row and makes a
 * new guest. 7.1's lookups read this table.
 */
export const deviceTokens = pgTable("device_tokens", {
  tokenHash: text("token_hash").primaryKey(),
  accountId: uuid("account_id")
    .notNull()
    .references(() => accounts.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("device_tokens_account_idx").on(t.accountId)]);

/**
 * Story 17.5a (AC 5–7; B3): one row per TV seat signed in as an account by its phone ("Play as <name> on this TV?").
 * `token_hash` is the SHA-256 hex of the seat token the TV holds (never the token). The token can ONLY play: the room's
 * ticket re-check and `/account/tv/session` read this table; every other endpoint names its account through
 * `device_tokens` and so never sees it. `expires_at` null = "Remember me on this TV" (dropped after 90 days unused:
 * `last_used_at`), else 12 hours after the Yes. `label` is what the TV called itself (untrusted text). Deleted with the
 * account, by Remove on the phone, by the TV's "Forget me" and by a password reset. Only `tvTokensRepo` and
 * `accountsRepo` touch it.
 */
export const tvTokens = pgTable("tv_tokens", {
  id: uuid("id").primaryKey().defaultRandom(),
  tokenHash: text("token_hash").notNull().unique(),
  accountId: uuid("account_id")
    .notNull()
    .references(() => accounts.id, { onDelete: "cascade" }),
  label: text("label").notNull().default(""),
  remembered: boolean("remembered").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
}, (t) => [index("tv_tokens_account_idx").on(t.accountId)]);

/**
 * One row per account. `unlocks` holds only BOUGHT unlock ids (decision 7.1 D4: the starter pool is data in
 * `progression.json`), so a new row is "starter pool only" by definition.
 */
export const progress = pgTable("progress", {
  accountId: uuid("account_id")
    .primaryKey()
    .references(() => accounts.id, { onDelete: "cascade" }),
  supplies: integer("supplies").notNull().default(0),
  lifetimeSupplies: integer("lifetime_supplies").notNull().default(0),
  unlocks: jsonb("unlocks").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
  training: jsonb("training").$type<Record<string, number>>().notNull().default(sql`'{}'::jsonb`),
  districts: jsonb("districts").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
  /** Story 7.9: the survivor look code (`lookCode.ts`, ≤ 96 chars); null = the default look. Written by 7.10's editor. */
  look: text("look"),
  /**
   * Story 7.11 (AC 1): owned milestone and loot part keys (`slot:id`; a starter key is never stored). Written only
   * inside the end-of-run bank (7.11 milestones, 7.12 loot finds), as a union under the row lock.
   */
  cosmetics: text("cosmetics").array().notNull().default(sql`'{}'::text[]`),
  /** Story 7.11 (AC 1, 5): lifetime counters for the lifetime milestones, added under the row lock at each bank. */
  stats: jsonb("stats").$type<LifetimeStatsRow>().notNull().default(sql`'{"revives":0,"kills":0,"barricades":0,"runs":0}'::jsonb`),
  /**
   * Story 10.1 (AC 6): the player's synced settings (only the fields they changed: `playerSettingsSchema`); null = none
   * synced yet. Written only by `progressRepo.saveSettings` (schema-parsed); read back with `parseStoredSettings`.
   */
  settings: jsonb("settings").$type<Record<string, unknown>>(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  // Brief 18: a balance can never go below 0, whatever a later story's bank or purchase code does.
  check("progress_supplies_nonneg", sql`${t.supplies} >= 0 AND ${t.lifetimeSupplies} >= 0`),
]);

/**
 * Story 7.2 (AC 4, decision 7.2 D3): one row per player per run, written in the SAME transaction as the Supplies it
 * records. The primary key (run_id, account_id) is the "already banked" guard (brief 18): a retry, a reconnect or a
 * second `endRun` inserts nothing and pays nothing. `breakdown` is the `runSupplies` result (lines, rookie, ending) so
 * a failed bank can be granted by hand and later stories (7.7, 7.11, 7.12) can add their own keys.
 */
export const runRewards = pgTable("run_rewards", {
  runId: uuid("run_id").notNull(),
  accountId: uuid("account_id")
    .notNull()
    .references(() => accounts.id, { onDelete: "cascade" }),
  supplies: integer("supplies").notNull(),
  breakdown: jsonb("breakdown").$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  primaryKey({ name: "run_rewards_pk", columns: [t.runId, t.accountId] }),
  check("run_rewards_supplies_nonneg", sql`${t.supplies} >= 0`),
]);

/**
 * Stories 8.4–8.6 (AC 1, decision E8-S5): one row per saved run. `id` IS the run id (Story 7.2's `runId`, kept across
 * resumes: E8-S3). `snapshot` is the versioned `RunSave` JSON (opaque to SQL: never queried by field); `wave` and
 * `names` feed the Saved games list without loading it. `status`: 'open' = a room is playing it (autosaves land here;
 * nobody can resume it), 'saved' = resumable until `expires_at`. Only `savedRunsRepo` touches it.
 */
export const savedRuns = pgTable("saved_runs", {
  id: uuid("id").primaryKey(),
  district: text("district").notNull(),
  seed: bigint("seed", { mode: "number" }).notNull(),
  snapshot: jsonb("snapshot").$type<Record<string, unknown>>().notNull(),
  schemaVersion: integer("schema_version").notNull(),
  wave: integer("wave").notNull(),
  names: jsonb("names").$type<{ name: string; slot: number }[]>().notNull(),
  status: text("status").notNull(),
  roomCode: text("room_code"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  /** Review L: when the run last became resumable (the list's "saved 2 days ago"); a claim or release never moves it. */
  savedAt: timestamp("saved_at", { withTimezone: true }),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
}, (t) => [check("saved_runs_status", sql`${t.status} in ('open', 'saved')`)]);

/** Stories 8.4–8.6 (AC 1, 6): the accounts that may resume a saved run (seats with an account; guests can't). */
export const savedRunPlayers = pgTable("saved_run_players", {
  savedRunId: uuid("saved_run_id")
    .notNull()
    .references(() => savedRuns.id, { onDelete: "cascade" }),
  accountId: uuid("account_id")
    .notNull()
    .references(() => accounts.id, { onDelete: "cascade" }),
  seatKey: text("seat_key").notNull(),
}, (t) => [primaryKey({ name: "saved_run_players_pk", columns: [t.savedRunId, t.accountId] }), index("saved_run_players_account_idx").on(t.accountId)]);

/**
 * Story 10.1 review L6: the runs whose loot bag was paid to an account that was later deleted (Delete my progress drops
 * its `run_rewards` rows, which were the "bag already paid" proof). One row per run, no account, no personal data;
 * `oneBagPerRun` reads it next to the other accounts' rows.
 */
export const paidBags = pgTable("paid_bags", {
  runId: uuid("run_id").primaryKey(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Story 10.7 (AC 1, B1): one row per online run, for the run stats (`npm run stats`). `id` IS the run id (7.2's
 * `runId`, kept across resumes). Created at the run's first Start (`ended_at` null: open), +1 `nights_played` per
 * resume, finished once (`ended_at` set) by the room at the run's end or by the housekeeping step when its save expired
 * unresumed (`ending = 'abandoned'`). The stats read finished rows only. Only `runResultsRepo` touches it.
 */
export const runResults = pgTable("run_results", {
  id: uuid("id").primaryKey(),
  district: text("district").notNull(),
  seed: bigint("seed", { mode: "number" }).notNull(),
  playerCount: integer("player_count").notNull().default(0),
  waveReached: integer("wave_reached").notNull().default(0),
  extracted: boolean("extracted").notNull().default(false),
  /** Null while the run is open. */
  ending: text("ending"),
  endless: boolean("endless").notNull().default(false),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  endedAt: timestamp("ended_at", { withTimezone: true }),
  nightsPlayed: integer("nights_played").notNull().default(1),
  /** Review L1: the key of the last resume counted (a random token per Start: a retried `resumed` adds no night). */
  lastResume: text("last_resume"),
  /** Story 10.12 (Q3 A, B8): an admin cheat was used in this run (left out of `npm run stats`); never cleared. */
  cheated: boolean("cheated").notNull().default(false),
  /** Story 14.2: the run's difficulty level (0 Normal, 1 Hard, 2 Nightmare); older rows are Normal. */
  difficulty: integer("difficulty").notNull().default(0),
}, (t) => [
  check("run_results_ending", sql`${t.ending} is null or ${t.ending} in ('wiped', 'extracted', 'lost', 'endless', 'abandoned')`),
  index("run_results_ended_idx").on(t.endedAt),
]);

/**
 * Story 10.7 (AC 1, 2; B5): one row per seat that was in a finished run. `seat` is the seat id (`playerId#gen`, 8.3 H1:
 * a reused player id or slot is a new seat, so the key is the seat, not the slot). `account_id` is nulled when the
 * account is deleted (10.1: the run numbers stay, nobody is named). `loadout` = the weapons the seat bought, sorted,
 * joined by "+" ("" none: designer Q1 = C). `kills` = own kills (7.11 counter) as at the bank (frozen during `extract`,
 * Q4 = B). No names.
 */
export const runResultPlayers = pgTable("run_result_players", {
  runId: uuid("run_id")
    .notNull()
    .references(() => runResults.id, { onDelete: "cascade" }),
  seat: text("seat").notNull(),
  accountId: uuid("account_id").references(() => accounts.id, { onDelete: "set null" }),
  slot: integer("slot").notNull(),
  loadout: text("loadout").notNull(),
  wavesIn: integer("waves_in").notNull(),
  kills: integer("kills").notNull().default(0),
}, (t) => [primaryKey({ name: "run_result_players_pk", columns: [t.runId, t.seat] }), index("run_result_players_account_idx").on(t.accountId)]);

/**
 * Story 10.6 (AC 4, 5; B1, B4): "Report a problem". One row per report: the player's note as typed, the payload (log
 * lines, run context, device info; no names, tokens, cookies or IP: B7) and the 4-character code the player sees (Q3 B;
 * indexed, not unique: a code plus its date is enough). `account_id` is set null when the account is deleted (10.1's
 * delete transaction, B4). Kept 30 days (`ops/housekeeping.ts`, B5).
 */
export const problemReports = pgTable(
  "problem_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: uuid("account_id").references(() => accounts.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    code: text("code").notNull(),
    note: text("note").notNull(),
    payload: jsonb("payload").notNull(),
  },
  (t) => [index("problem_reports_created_idx").on(t.createdAt), index("problem_reports_account_created_idx").on(t.accountId, t.createdAt), index("problem_reports_code_idx").on(t.code)],
);

/**
 * Story 10.13: the assets feedback page. One answer per (account, asset): Keep or Rework and an optional comment (plain
 * text, ≤ 280 characters, trimmed; shown with textContent only). Only accounts with a username answer (friends signed
 * in). Deleted with the account (10.1's delete: ON DELETE CASCADE, like its progress). The asset id is the page's
 * catalog id (`zombies/walker_a`); the server does not know the catalog, it only checks the id's shape.
 */
export const assetFeedback = pgTable(
  "asset_feedback",
  {
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    assetId: text("asset_id").notNull(),
    verdict: text("verdict").notNull(),
    comment: text("comment").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ name: "asset_feedback_pk", columns: [t.accountId, t.assetId] }),
    index("asset_feedback_updated_idx").on(t.updatedAt),
    check("asset_feedback_verdict_check", sql`${t.verdict} in ('keep', 'rework')`),
  ],
);

/** Story 7.11: `progress.stats`. */
export interface LifetimeStatsRow {
  revives: number;
  kills: number;
  barricades: number;
  runs: number;
}

export type AccountRow = typeof accounts.$inferSelect;
export type ProgressRow = typeof progress.$inferSelect;
export type DeviceTokenRow = typeof deviceTokens.$inferSelect;
export type TvTokenRow = typeof tvTokens.$inferSelect;
