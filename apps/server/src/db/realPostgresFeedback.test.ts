import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { feedbackAnswerRequestSchema } from "@topdown/shared/feedback";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { log } from "../ops/logger";
import { accountsRepo } from "./accountsRepo";
import { openPostgres, type Database } from "./client";
import { feedbackRepo } from "./feedbackRepo";
import { migrateDb } from "./migrate";

/**
 * Story 10.13: the feedback upsert and its per-account cap under racing writes, on a REAL PostgreSQL (PGlite runs on one
 * connection and can't race). Opt-in like the other real-PG files: `TEST_DATABASE_URL=postgres://… npx vitest run
 * realPostgresFeedback --no-file-parallelism` (the CI `postgres` job).
 */
const URL = process.env.TEST_DATABASE_URL;
log.level = process.env.LOG_LEVEL ?? "silent";
let database: Database;
const hex = () => randomUUID().replace(/-/g, "").padEnd(64, "0");
const count = async (accountId: string): Promise<number> => {
  const r = (await (await database.db()).execute(sql`select count(*)::int as n from asset_feedback where account_id = ${accountId}`)) as unknown as { rows: { n: number }[] };
  return r.rows[0]?.n ?? -1;
};

describe.skipIf(!URL)("Story 10.13: asset feedback on real PostgreSQL (TEST_DATABASE_URL)", () => {
  beforeAll(async () => {
    database = openPostgres(URL as string);
    await migrateDb({ kind: "postgres", db: await database.db() });
  });
  afterAll(async () => database?.close());

  it("20 racing answers to ONE asset over separate connections: one row, no error, the last write's verdict; created_at kept", async () => {
    const a = await accountsRepo(database).createGuest(hex(), "");
    const repo = feedbackRepo(database);
    const first = await repo.answer(a.id, "zombies/walker_a", "keep", "first");
    expect(first.outcome).toBe("saved");
    const created = (await repo.mine(a.id))[0]!.createdAt;
    const results = await Promise.allSettled(Array.from({ length: 20 }, (_, i) => repo.answer(a.id, "zombies/walker_a", i % 2 ? "keep" : "rework", `c${i}`)));
    const rejected = results.filter((r) => r.status === "rejected");
    expect(rejected, rejected.map((r) => String((r as PromiseRejectedResult).reason)).join("; ")).toHaveLength(0);
    expect(await count(a.id)).toBe(1);
    const row = (await repo.mine(a.id))[0]!;
    expect(row.createdAt.getTime()).toBe(created.getTime());
    expect(row.updatedAt.getTime()).toBeGreaterThanOrEqual(created.getTime());
    expect(row.comment).toMatch(/^c\d+$/);
  });

  it("the cap: 30 racing NEW assets with maxAnswers 10 store ≥ 10 (the count is not locked: a race may pass a few over, as documented), never an error; then every new asset is refused", async () => {
    const a = await accountsRepo(database).createGuest(hex(), "");
    const repo = feedbackRepo(database);
    const results = await Promise.allSettled(Array.from({ length: 30 }, (_, i) => repo.answer(a.id, `effects/x${i}`, "keep", "", { maxAnswers: 10 })));
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(0);
    const saved = (results as PromiseFulfilledResult<{ outcome: string }>[]).filter((r) => r.value.outcome === "saved").length;
    expect(saved).toBeGreaterThanOrEqual(10);
    expect(await count(a.id)).toBe(saved);
    // then, one at a time: the cap refuses every new asset (an existing one can still change)
    expect((await repo.answer(a.id, "effects/late", "keep", "", { maxAnswers: 10 })).outcome).toBe("too_many");
    const kept = (await repo.mine(a.id))[0]!.assetId;
    expect((await repo.answer(a.id, kept, "rework", "", { maxAnswers: 10 })).outcome).toBe("saved");
  });

  it("a cleaned comment (NUL, lone surrogates) is stored; the raw one is refused by PostgreSQL; the verdict check refuses anything else", async () => {
    const a = await accountsRepo(database).createGuest(hex(), "");
    const repo = feedbackRepo(database);
    await expect(repo.answer(a.id, "ui/raw", "keep", "a\u0000b")).rejects.toThrow();
    const req = feedbackAnswerRequestSchema.parse({ assetId: "ui/clean", verdict: "rework", comment: " a\u0000b\uD83D 😀 " });
    expect((await repo.answer(a.id, req.assetId, req.verdict, req.comment ?? "")).outcome).toBe("saved");
    expect((await repo.mine(a.id)).map((r) => r.comment)).toEqual(["ab 😀"]);
    await expect(repo.answer(a.id, "ui/bad", "maybe" as "keep", "")).rejects.toThrow();
  });

  it("a deleted account's answers are deleted with it (ON DELETE CASCADE)", async () => {
    const a = await accountsRepo(database).createGuest(hex(), "");
    await feedbackRepo(database).answer(a.id, "music/wave", "rework", "");
    await (await database.db()).execute(sql`delete from accounts where id = ${a.id}`);
    expect(await count(a.id)).toBe(0);
  });
});
