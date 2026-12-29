/**
 * Story 7.2: read-only queries for tests outside `src/db` (brief 21: only this folder talks SQL). Never used by the
 * game server itself.
 */
import { eq, sql } from "drizzle-orm";
import type { Database } from "./client";
import { accounts, problemReports, progress, runRewards, savedRuns } from "./schema";

/** How many `run_rewards` rows an account has (one per banked run). */
export async function countRunRewards(database: Database, accountId: string): Promise<number> {
  const db = await database.db();
  const rows = await db.select({ n: sql<number>`count(*)::int` }).from(runRewards).where(eq(runRewards.accountId, accountId));
  return rows[0]?.n ?? 0;
}

/** Story 16.8: a saved run's status; undefined when it is gone. */
export async function savedRunStatus(database: Database, id: string): Promise<string | undefined> {
  const db = await database.db();
  return (await db.select({ status: savedRuns.status }).from(savedRuns).where(eq(savedRuns.id, id)))[0]?.status;
}

/** Stories 7.7 / 7.11 (tests only): set an account's unlocked districts and owned parts. */
export async function setProgressListsForTest(database: Database, accountId: string, districts: string[], cosmetics: string[]): Promise<void> {
  const db = await database.db();
  await db.update(progress).set({ districts, cosmetics }).where(eq(progress.accountId, accountId));
}

/**
 * Story 10.1 (tests only): how many rows each account-keyed table holds for these account ids, and whether these saved
 * runs still exist (Delete my progress must leave 0 of each, B12).
 */
export async function accountFootprintForTest(database: Database, accountIds: readonly string[], savedRunIds: readonly string[] = []): Promise<Record<string, number>> {
  const db = await database.db();
  const ids = sql.join(accountIds.map((id) => sql`${id}::uuid`), sql`, `);
  const runIds = savedRunIds.length > 0 ? sql.join(savedRunIds.map((id) => sql`${id}::uuid`), sql`, `) : sql`NULL::uuid`;
  const one = async (q: ReturnType<typeof sql>): Promise<number> => ((await db.execute(q)) as unknown as { rows: { n: number }[] }).rows[0]?.n ?? 0;
  return {
    accounts: await one(sql`select count(*)::int as n from accounts where id in (${ids}) or merged_into in (${ids})`),
    progress: await one(sql`select count(*)::int as n from progress where account_id in (${ids})`),
    runRewards: await one(sql`select count(*)::int as n from run_rewards where account_id in (${ids})`),
    deviceTokens: await one(sql`select count(*)::int as n from device_tokens where account_id in (${ids})`),
    savedRunPlayers: await one(sql`select count(*)::int as n from saved_run_players where account_id in (${ids})`),
    savedRuns: await one(sql`select count(*)::int as n from saved_runs where id in (${runIds})`),
  };
}

/** Story 10.1 review L5 (tests only): a saved run's snapshot and list names. */
export async function savedRunForTest(database: Database, id: string): Promise<{ snapshot: Record<string, unknown>; names: { name: string; slot: number }[] } | null> {
  const db = await database.db();
  const r = ((await db.execute(sql`select snapshot, names from saved_runs where id = ${id}::uuid`)) as unknown as { rows: { snapshot: Record<string, unknown>; names: { name: string; slot: number }[] }[] }).rows[0];
  return r ?? null;
}

/** Story 10.7 (tests only): a run's `run_results` row (snake_case columns), or undefined. */
export async function runResultForTest(database: Database, id: string): Promise<Record<string, unknown> | undefined> {
  const db = await database.db();
  return ((await db.execute(sql`select * from run_results where id = ${id}::uuid`)) as unknown as { rows: Record<string, unknown>[] }).rows[0];
}

/** Story 10.7 (tests only): a run's seat rows, by slot then seat id. */
export async function runResultSeatsForTest(database: Database, id: string): Promise<{ seat: string; account_id: string | null; slot: number; loadout: string; waves_in: number; kills: number }[]> {
  const db = await database.db();
  return ((await db.execute(sql`select seat, account_id, slot, loadout, waves_in, kills from run_result_players where run_id = ${id}::uuid order by slot, seat`)) as unknown as { rows: { seat: string; account_id: string | null; slot: number; loadout: string; waves_in: number; kills: number }[] }).rows;
}

/** Story 10.6 (tests only): move reports back in time (`hours` ago). `ids` absent = every report of the account. */
export async function backdateReportsForTest(database: Database, filter: { accountId?: string; ids?: readonly string[] }, hours: number): Promise<void> {
  const db = await database.db();
  const at = new Date(Date.now() - hours * 3_600_000);
  const where = filter.ids ? sql`${problemReports.id} in (${sql.join(filter.ids.map((id) => sql`${id}::uuid`), sql`, `)})` : eq(problemReports.accountId, filter.accountId ?? "00000000-0000-0000-0000-000000000000");
  await db.update(problemReports).set({ createdAt: at }).where(where);
}

/** Story 10.6 (tests only): the reports an account (or, with null, no account) holds, and the whole table's count. */
export async function reportsForTest(database: Database, accountId: string | null): Promise<{ id: string; accountId: string | null }[]> {
  const db = await database.db();
  const where = accountId === null ? sql`${problemReports.accountId} is null` : eq(problemReports.accountId, accountId);
  return db.select({ id: problemReports.id, accountId: problemReports.accountId }).from(problemReports).where(where);
}

/** Story 10.6 (tests only): delete an account row directly (its device rows cascade; its reports are set null). */
export async function deleteAccountRowForTest(database: Database, accountId: string): Promise<void> {
  const db = await database.db();
  await db.delete(accounts).where(eq(accounts.id, accountId));
}

/** Story 10.6 (tests only): every report row (housekeeping tests). */
export async function countReportsForTest(database: Database): Promise<number> {
  const db = await database.db();
  const rows = await db.select({ n: sql<number>`count(*)::int` }).from(problemReports);
  return rows[0]?.n ?? 0;
}

/**
 * Story 17.5a (tests only): everything an account endpoint could change for one account, as one comparable string: its
 * `accounts` row, its `progress` row, its device and TV rows, its feedback answers and saved-run links.
 */
export async function accountStateForTest(database: Database, accountId: string): Promise<string> {
  const db = await database.db();
  const rows = async (q: ReturnType<typeof sql>): Promise<unknown[]> => ((await db.execute(q)) as unknown as { rows: unknown[] }).rows;
  return JSON.stringify({
    account: await rows(sql`select * from accounts where id = ${accountId}::uuid`),
    progress: await rows(sql`select * from progress where account_id = ${accountId}::uuid`),
    devices: await rows(sql`select token_hash from device_tokens where account_id = ${accountId}::uuid order by token_hash`),
    tvs: await rows(sql`select id, remembered, expires_at from tv_tokens where account_id = ${accountId}::uuid order by id`),
    feedback: await rows(sql`select * from asset_feedback where account_id = ${accountId}::uuid`),
    saves: await rows(sql`select saved_run_id from saved_run_players where account_id = ${accountId}::uuid`),
    reports: await rows(sql`select id from problem_reports where account_id = ${accountId}::uuid`),
  });
}

/** Story 17.5a (tests only): move an account's TV rows back in time (`ms` ago), as if approved and last used then. */
export async function ageTvTokensForTest(database: Database, accountId: string, ms: number): Promise<void> {
  const db = await database.db();
  const s = `${Math.round(ms / 1000)} seconds`;
  await db.execute(sql`update tv_tokens set created_at = created_at - ${s}::interval, last_used_at = last_used_at - ${s}::interval, expires_at = expires_at - ${s}::interval where account_id = ${accountId}::uuid`);
}

/** Story 17.5a (tests only): an account's display name and `merged_into`. */
export async function accountRowForTest(database: Database, accountId: string): Promise<{ displayName: string; mergedInto: string | null } | undefined> {
  const db = await database.db();
  return (await db.select({ displayName: accounts.displayName, mergedInto: accounts.mergedInto }).from(accounts).where(eq(accounts.id, accountId)))[0];
}
