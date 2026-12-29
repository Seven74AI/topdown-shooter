/**
 * Story 17.5a: the play-only tokens of TV seats (`tv_tokens`) and the guest claim.
 *
 * - `approve`: the phone said Yes. ONE bounded transaction: the phone's device row is locked (LOCK ORDER 1,
 *   `accountsRepo.ts`), it must name an account with a username (the account comes from the phone's token, never from
 *   the request), the account row is locked (2), the seat token's hash is stored, dead rows of the account go and the
 *   cap is kept (B4: the one unused the longest is dropped).
 * - `findSeat`: the live token's account (a 12-hour one before its end, a remembered one used in the last 90 days).
 * - `claimGuest` (GU A, B8): the guest seat's account is MERGED into the phone's account with 7.6's `mergeGuest` (the
 *   code a login uses), under the same lock order as a login: device rows (the phone's and the guest's, sorted), the
 *   account, then the guest. Refused when the account has rewards of a run the guest has rewards of.
 */
import { and, asc, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { TV_MAX_PER_ACCOUNT, TV_REMEMBER_IDLE_MS, TV_SESSION_TTL_MS } from "@topdown/shared";
import type { Account } from "./accountsRepo";
import { boundedTransaction, type BoundedOptions, type Tx } from "./boundedTx";
import type { Database } from "./client";
import { mergeGuest } from "./deviceTokensRepo";
import { readStats, type Progress } from "./progressRepo";
import { accounts, deviceTokens, progress, runRewards, tvTokens } from "./schema";
import { DB_TIMEOUT_MS, withDbTimeout } from "./timeout";

export interface TvSeat {
  id: string;
  account: Account;
  remembered: boolean;
  /** ms since 1970; null = remembered. */
  expiresAt: number | null;
}

export interface TvListRow {
  id: string;
  label: string;
  createdAt: number;
  remembered: boolean;
  expiresAt: number | null;
}

export type ApproveResult = { outcome: "ok"; account: Account } | { outcome: "no_account" } | { outcome: "need_account" } | { outcome: "taken" };

export type ClaimResult =
  | { outcome: "ok"; account: Account; supplies: number; progress: Progress }
  | { outcome: "no_account" }
  | { outcome: "need_account" }
  /** The account has its own rewards from a run this guest played. */
  | { outcome: "already_played" }
  /** The guest was claimed (or saved, or deleted) meanwhile. */
  | { outcome: "nothing" };

export interface TvTokensRepo {
  approve(input: { phoneTokenHash: string; seatTokenHash: string; label: string; remembered: boolean }): Promise<ApproveResult>;
  findSeat(tokenHash: string): Promise<TvSeat | null>;
  /** Marks a remembered TV as used (at most one write a day). */
  touch(tokenHash: string): Promise<void>;
  list(accountId: string): Promise<TvListRow[]>;
  /** Remove on the phone: only a row of this account. */
  remove(accountId: string, id: string): Promise<boolean>;
  /** The TV's "Forget me". */
  forget(tokenHash: string): Promise<boolean>;
  /** GU A: the guest account of this device token and what it banked in `runId`, or null (not a guest, nothing banked, claimed). */
  claimable(guestTokenHash: string, runId: string): Promise<{ guestId: string; supplies: number } | null>;
  claimGuest(input: { phoneTokenHash: string; guestId: string }): Promise<ClaimResult>;
}

const accountColumns = { id: accounts.id, displayName: accounts.displayName, username: accounts.username };

/** A row that can no longer sign in: past its end, or remembered and unused for 90 days. */
const dead = (now: Date) => or(lt(tvTokens.expiresAt, now), and(isNull(tvTokens.expiresAt), lt(tvTokens.lastUsedAt, new Date(now.getTime() - TV_REMEMBER_IDLE_MS))));

/** The phone's account, its device row locked (and the guest's device rows, in one sorted statement). */
async function lockPhone(tx: Tx, phoneTokenHash: string, guestId?: string): Promise<Account | null> {
  const which = guestId === undefined ? eq(deviceTokens.tokenHash, phoneTokenHash) : or(eq(deviceTokens.tokenHash, phoneTokenHash), eq(deviceTokens.accountId, guestId));
  const devs = await tx.select({ h: deviceTokens.tokenHash, accountId: deviceTokens.accountId }).from(deviceTokens).where(which).orderBy(asc(deviceTokens.tokenHash)).for("update");
  const mine = devs.find((d) => d.h === phoneTokenHash)?.accountId;
  if (mine === undefined) return null;
  const acc = await tx.select(accountColumns).from(accounts).where(eq(accounts.id, mine)).for("update");
  return acc[0] ?? null;
}

export function tvTokensRepo(database: Database, opts: BoundedOptions & { now?: () => number; timeoutMs?: number } = {}): TvTokensRepo {
  const nowMs = opts.now ?? (() => Date.now());
  const timeoutMs = opts.timeoutMs ?? DB_TIMEOUT_MS;
  return {
    approve: (input) =>
      boundedTransaction(
        database,
        "tvTokens.approve",
        async (tx): Promise<ApproveResult> => {
          const account = await lockPhone(tx, input.phoneTokenHash);
          if (account === null) return { outcome: "no_account" };
          if (account.username === null) return { outcome: "need_account" };
          const now = new Date(nowMs());
          // Review L5: a hash that is already a phone's device token never also becomes a TV token.
          const device = await tx.select({ h: deviceTokens.tokenHash }).from(deviceTokens).where(eq(deviceTokens.tokenHash, input.seatTokenHash)).limit(1);
          if (device.length > 0) return { outcome: "taken" };
          await tx.delete(tvTokens).where(and(eq(tvTokens.accountId, account.id), dead(now)));
          const made = await tx
            .insert(tvTokens)
            .values({ tokenHash: input.seatTokenHash, accountId: account.id, label: input.label, remembered: input.remembered, createdAt: now, lastUsedAt: now, expiresAt: input.remembered ? null : new Date(now.getTime() + TV_SESSION_TTL_MS) })
            .onConflictDoNothing()
            .returning({ id: tvTokens.id });
          // A seat token is approved once (the ticket already guarantees it; this is the database saying the same).
          if (made.length === 0) return { outcome: "taken" };
          // B4: at most TV_MAX_PER_ACCOUNT; the ones unused the longest go (never the one just made).
          const rows = await tx.select({ id: tvTokens.id, h: tvTokens.tokenHash }).from(tvTokens).where(eq(tvTokens.accountId, account.id)).orderBy(sql`${tvTokens.lastUsedAt} desc`, sql`${tvTokens.createdAt} desc`);
          const extra = rows.filter((r) => r.h !== input.seatTokenHash).slice(TV_MAX_PER_ACCOUNT - 1);
          if (extra.length > 0) await tx.delete(tvTokens).where(inArray(tvTokens.id, extra.map((r) => r.id)));
          return { outcome: "ok", account };
        },
        opts,
      ),
    findSeat: (tokenHash) =>
      withDbTimeout(
        "tvTokens.findSeat",
        async () => {
          const db = await database.db();
          const now = nowMs();
          const rows = await db
            .select({ ...accountColumns, tvId: tvTokens.id, remembered: tvTokens.remembered, expiresAt: tvTokens.expiresAt, lastUsedAt: tvTokens.lastUsedAt })
            .from(tvTokens)
            .innerJoin(accounts, eq(accounts.id, tvTokens.accountId))
            .where(eq(tvTokens.tokenHash, tokenHash))
            .limit(1);
          const r = rows[0];
          if (!r) return null;
          if (r.expiresAt !== null ? r.expiresAt.getTime() <= now : r.lastUsedAt.getTime() < now - TV_REMEMBER_IDLE_MS) return null;
          return { id: r.tvId, account: { id: r.id, displayName: r.displayName, username: r.username }, remembered: r.remembered, expiresAt: r.expiresAt?.getTime() ?? null };
        },
        timeoutMs,
      ),
    touch: (tokenHash) =>
      withDbTimeout(
        "tvTokens.touch",
        async () => {
          const db = await database.db();
          const now = new Date(nowMs());
          await db.update(tvTokens).set({ lastUsedAt: now }).where(and(eq(tvTokens.tokenHash, tokenHash), lt(tvTokens.lastUsedAt, new Date(now.getTime() - 86_400_000))));
        },
        timeoutMs,
      ),
    list: (accountId) =>
      withDbTimeout(
        "tvTokens.list",
        async () => {
          const db = await database.db();
          const now = nowMs();
          const rows = await db.select().from(tvTokens).where(eq(tvTokens.accountId, accountId)).orderBy(sql`${tvTokens.createdAt} desc`);
          return rows
            .filter((r) => (r.expiresAt !== null ? r.expiresAt.getTime() > now : r.lastUsedAt.getTime() >= now - TV_REMEMBER_IDLE_MS))
            .map((r) => ({ id: r.id, label: r.label, createdAt: r.createdAt.getTime(), remembered: r.remembered, expiresAt: r.expiresAt?.getTime() ?? null }));
        },
        timeoutMs,
      ),
    // Bounded (not `withDbTimeout`): a Remove reported as failed must never land later, and one reported done is done.
    remove: (accountId, id) =>
      boundedTransaction(database, "tvTokens.remove", async (tx) => (await tx.delete(tvTokens).where(and(eq(tvTokens.id, id), eq(tvTokens.accountId, accountId))).returning({ id: tvTokens.id })).length > 0, opts),
    forget: (tokenHash) => boundedTransaction(database, "tvTokens.forget", async (tx) => (await tx.delete(tvTokens).where(eq(tvTokens.tokenHash, tokenHash)).returning({ id: tvTokens.id })).length > 0, opts),
    claimable: (guestTokenHash, runId) =>
      withDbTimeout(
        "tvTokens.claimable",
        async () => {
          const db = await database.db();
          const rows = await db
            // Review M1: `supplies` is the guest's whole balance, which is exactly what `claimGuest` moves and reports
            // (the phone's question and its result are the same number). The run's row only proves the seat banked it.
            .select({ guestId: accounts.id, supplies: sql<number>`coalesce(${progress.supplies}, 0)`.mapWith(Number) })
            .from(deviceTokens)
            .innerJoin(accounts, eq(accounts.id, deviceTokens.accountId))
            .innerJoin(runRewards, and(eq(runRewards.accountId, accounts.id), eq(runRewards.runId, runId)))
            .leftJoin(progress, eq(progress.accountId, accounts.id))
            .where(and(eq(deviceTokens.tokenHash, guestTokenHash), isNull(accounts.username), isNull(accounts.mergedInto)))
            .limit(1);
          return rows[0] ?? null;
        },
        timeoutMs,
      ),
    claimGuest: (input) =>
      boundedTransaction(
        database,
        "tvTokens.claimGuest",
        async (tx): Promise<ClaimResult> => {
          const account = await lockPhone(tx, input.phoneTokenHash, input.guestId);
          if (account === null) return { outcome: "no_account" };
          if (account.username === null) return { outcome: "need_account" };
          if (account.id === input.guestId) return { outcome: "nothing" };
          // B8: never two rewards for one run. The account (or a guest merged into it earlier) already has a row of a
          // run this guest has a row of: it played there itself.
          const mine = tx.select({ id: accounts.id }).from(accounts).where(or(eq(accounts.id, account.id), eq(accounts.mergedInto, account.id)));
          const guestRuns = tx.select({ runId: runRewards.runId }).from(runRewards).where(eq(runRewards.accountId, input.guestId));
          const both = await tx.select({ x: sql`1` }).from(runRewards).where(and(inArray(runRewards.accountId, mine), inArray(runRewards.runId, guestRuns))).limit(1);
          if (both.length > 0) return { outcome: "already_played" };
          // Re-review L-a/L-b: the result is the account's real gain (after − before), read in this transaction with the
          // account locked: it counts what the merge refunds (an unlock both own) and can't be stale.
          const before = await tx.select({ supplies: progress.supplies }).from(progress).where(eq(progress.accountId, account.id)).limit(1);
          const merged = await mergeGuest(tx, account.id, input.guestId); // locks and re-checks the guest (not saved, not merged)
          if (merged === null) return { outcome: "nothing" };
          const p = await tx.select().from(progress).where(eq(progress.accountId, account.id)).limit(1);
          const row = p[0];
          if (!row) throw new Error("progress missing after claim");
          return {
            outcome: "ok",
            account,
            supplies: Math.max(0, row.supplies - (before[0]?.supplies ?? 0)),
            progress: { accountId: row.accountId, supplies: row.supplies, lifetimeSupplies: row.lifetimeSupplies, unlocks: row.unlocks, training: row.training, districts: row.districts, look: row.look, cosmetics: row.cosmetics, stats: readStats(row.stats) },
          };
        },
        opts,
      ),
  };
}
