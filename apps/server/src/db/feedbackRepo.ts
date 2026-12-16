/**
 * Story 10.13: the assets feedback page. The only code that reads or writes `asset_feedback`.
 *
 * `answer` runs in ONE bounded transaction (an answer reported as failed never commits later, so a late write can't
 * overwrite the friend's newer tap): count the account's answers → refuse a NEW asset at `FEEDBACK_MAX_ANSWERS` →
 * insert, or update the verdict, comment and `updated_at` of the existing row (`created_at` is kept). The insert's
 * foreign key takes a KEY SHARE lock on the account row only (no other lock, so no lock-order cycle with 10.1's delete:
 * an answer racing a delete either lands first and is cascaded, or fails on the key and is answered 503).
 */
import { FEEDBACK_ALL_MAX_ROWS, FEEDBACK_MAX_ANSWERS, type FeedbackVerdict } from "@topdown/shared/feedback";
import { and, asc, desc, eq, isNotNull, sql } from "drizzle-orm";
import type { Database } from "./client";
import { accounts, assetFeedback } from "./schema";
import { boundedTransaction } from "./boundedTx";
import { DB_TIMEOUT_MS, withDbTimeout } from "./timeout";

export type FeedbackAnswerResult = { outcome: "saved"; updatedAt: Date } | { outcome: "too_many" };

export interface FeedbackAnswerRow {
  assetId: string;
  verdict: FeedbackVerdict;
  comment: string;
  createdAt: Date;
  updatedAt: Date;
}

/** One answer with its friend, for the admin view. */
export interface FeedbackAdminRow extends FeedbackAnswerRow {
  name: string;
  username: string;
}

export interface FeedbackRepo {
  answer(accountId: string, assetId: string, verdict: FeedbackVerdict, comment: string, opts?: { maxAnswers?: number }): Promise<FeedbackAnswerResult>;
  /** The account's answers, by asset id. */
  mine(accountId: string): Promise<FeedbackAnswerRow[]>;
  /**
   * Every answer of a registered account, at most `limit` (review L3): the assets most friends answered first (made-up
   * ids one account sends rank below assets several friends answered; several colluding accounts could still fill the
   * read: re-review R1-N1), then the newest change; `truncated` when rows were left out, which the admin view shows.
   */
  all(limit?: number): Promise<{ rows: FeedbackAdminRow[]; truncated: boolean }>;
}

const verdictOf = (v: string): FeedbackVerdict => (v === "rework" ? "rework" : "keep");

export function feedbackRepo(database: Database, timeoutMs = DB_TIMEOUT_MS): FeedbackRepo {
  const cols = { assetId: assetFeedback.assetId, verdict: assetFeedback.verdict, comment: assetFeedback.comment, createdAt: assetFeedback.createdAt, updatedAt: assetFeedback.updatedAt };
  return {
    answer: (accountId, assetId, verdict, comment, opts = {}) =>
      boundedTransaction(database, "feedback.answer", async (tx): Promise<FeedbackAnswerResult> => {
        const counted = await tx.select({ n: sql<number>`count(*)::int` }).from(assetFeedback).where(eq(assetFeedback.accountId, accountId));
        if ((counted[0]?.n ?? 0) >= (opts.maxAnswers ?? FEEDBACK_MAX_ANSWERS)) {
          const exists = await tx.select({ a: assetFeedback.assetId }).from(assetFeedback).where(and(eq(assetFeedback.accountId, accountId), eq(assetFeedback.assetId, assetId)));
          if (exists.length === 0) return { outcome: "too_many" };
        }
        const rows = await tx
          .insert(assetFeedback)
          .values({ accountId, assetId, verdict, comment })
          .onConflictDoUpdate({ target: [assetFeedback.accountId, assetFeedback.assetId], set: { verdict, comment, updatedAt: sql`now()` } })
          .returning({ updatedAt: assetFeedback.updatedAt });
        return { outcome: "saved", updatedAt: rows[0]!.updatedAt };
      }),
    mine: (accountId) =>
      withDbTimeout(
        "feedback.mine",
        async () => {
          const db = await database.db();
          const rows = await db.select(cols).from(assetFeedback).where(eq(assetFeedback.accountId, accountId)).orderBy(asc(assetFeedback.assetId)).limit(FEEDBACK_MAX_ANSWERS);
          return rows.map((r) => ({ ...r, verdict: verdictOf(r.verdict) }));
        },
        timeoutMs,
      ),
    all: (limit = FEEDBACK_ALL_MAX_ROWS) =>
      withDbTimeout(
        "feedback.all",
        async () => {
          const db = await database.db();
          const rows = await db
            .select({ ...cols, name: accounts.displayName, username: accounts.username })
            .from(assetFeedback)
            .innerJoin(accounts, eq(accounts.id, assetFeedback.accountId))
            .where(isNotNull(accounts.username))
            .orderBy(desc(sql`count(*) over (partition by ${assetFeedback.assetId})`), asc(assetFeedback.assetId), desc(assetFeedback.updatedAt))
            .limit(limit + 1);
          const truncated = rows.length > limit;
          return { rows: rows.slice(0, limit).map((r) => ({ ...r, verdict: verdictOf(r.verdict), username: r.username ?? "" })), truncated };
        },
        timeoutMs,
      ),
  };
}
