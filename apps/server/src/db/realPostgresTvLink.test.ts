import { randomUUID } from "node:crypto";
import { TV_MAX_PER_ACCOUNT } from "@topdown/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { log } from "../ops/logger";
import { accountsRepo } from "./accountsRepo";
import { openPostgres, type Database } from "./client";
import { deviceTokensRepo } from "./deviceTokensRepo";
import { migrateDb } from "./migrate";
import { progressRepo } from "./progressRepo";
import { accountRowForTest } from "./testQueries";
import { tvTokensRepo } from "./tvTokensRepo";

/**
 * Story 17.5a: the TV sign-in approval and the guest claim under racing calls, on a REAL PostgreSQL (PGlite runs on
 * one connection and can't race). Opt-in like the other real-PG files: `TEST_DATABASE_URL=postgres://… npx vitest run
 * realPostgresTvLink --no-file-parallelism` (the CI `postgres` job).
 */
const URL = process.env.TEST_DATABASE_URL;
log.level = process.env.LOG_LEVEL ?? "silent";
let database: Database;
const hex = () => randomUUID().replace(/-/g, "").padEnd(64, "0");
let n = 0;

async function fullAccount(supplies = 0): Promise<{ hash: string; id: string }> {
  const hash = hex();
  const a = await accountsRepo(database).createGuest(hash, "");
  expect(await accountsRepo(database).setCredentials(a.id, { username: `tvpg_${Date.now()}_${++n}`, passwordHash: "p", recoveryCodeHash: "r" })).toBe("ok");
  if (supplies > 0) await progressRepo(database).addSupplies(randomUUID(), a.id, () => ({ supplies, breakdown: {} }));
  return { hash, id: a.id };
}
async function guestWithRun(supplies: number, runId = randomUUID()): Promise<{ hash: string; id: string; runId: string }> {
  const hash = hex();
  const a = await accountsRepo(database).createGuest(hash, "");
  expect((await progressRepo(database).addSupplies(runId, a.id, () => ({ supplies, breakdown: {} }))).banked).toBe(true);
  return { hash, id: a.id, runId };
}

describe.skipIf(!URL)("Story 17.5a: TV tokens and guest claims on real PostgreSQL (TEST_DATABASE_URL)", () => {
  beforeAll(async () => {
    database = openPostgres(URL as string);
    await migrateDb({ kind: "postgres", db: await database.db() });
  });
  afterAll(async () => database?.close());

  it(`20 racing approvals of different TVs by one account: no error, never more than ${TV_MAX_PER_ACCOUNT} TVs`, async () => {
    const me = await fullAccount();
    const repo = tvTokensRepo(database);
    const seats = Array.from({ length: 20 }, () => hex());
    const results = await Promise.allSettled(seats.map((h, i) => repo.approve({ phoneTokenHash: me.hash, seatTokenHash: h, label: `TV ${i}`, remembered: true })));
    const rejected = results.filter((r) => r.status === "rejected");
    expect(rejected, rejected.map((r) => String((r as PromiseRejectedResult).reason)).join("; ")).toHaveLength(0);
    const list = await repo.list(me.id);
    expect(list).toHaveLength(TV_MAX_PER_ACCOUNT);
    const alive = (await Promise.all(seats.map((h) => repo.findSeat(h)))).filter((s) => s !== null);
    expect(alive).toHaveLength(TV_MAX_PER_ACCOUNT);
    for (const s of alive) expect(s?.account.id).toBe(me.id);
  });

  it("the same seat token approved twice at once (two accounts): one row, one account; the other call is told it is taken", async () => {
    const a = await fullAccount();
    const b = await fullAccount();
    const repo = tvTokensRepo(database);
    const seat = hex();
    const results = await Promise.all([repo.approve({ phoneTokenHash: a.hash, seatTokenHash: seat, label: "", remembered: false }), repo.approve({ phoneTokenHash: b.hash, seatTokenHash: seat, label: "", remembered: false })]);
    expect(results.map((r) => r.outcome).sort()).toEqual(["ok", "taken"]); // the unique token hash refuses the second
    const s = await repo.findSeat(seat);
    expect([a.id, b.id]).toContain(s?.account.id);
    expect((await repo.list(a.id)).length + (await repo.list(b.id)).length).toBe(1);
  });

  it("two accounts claiming ONE guest seat at once: exactly one gets the Supplies, once", async () => {
    const a = await fullAccount(100);
    const b = await fullAccount(100);
    const guest = await guestWithRun(250);
    const repo = tvTokensRepo(database);
    const results = await Promise.all([repo.claimGuest({ phoneTokenHash: a.hash, guestId: guest.id }), repo.claimGuest({ phoneTokenHash: b.hash, guestId: guest.id })]);
    expect(results.map((r) => r.outcome).sort()).toEqual(["nothing", "ok"]);
    const supplies = [(await progressRepo(database).get(a.id))?.supplies, (await progressRepo(database).get(b.id))?.supplies].sort();
    expect(supplies).toEqual([100, 350]);
    const winner = results[0]!.outcome === "ok" ? a : b;
    expect((await accountRowForTest(database, guest.id))?.mergedInto).toBe(winner.id);
  });

  it("one account claiming the same guest seat 10 times at once: paid once", async () => {
    const me = await fullAccount();
    const guest = await guestWithRun(80);
    const repo = tvTokensRepo(database);
    const results = await Promise.all(Array.from({ length: 10 }, () => repo.claimGuest({ phoneTokenHash: me.hash, guestId: guest.id })));
    expect(results.filter((r) => r.outcome === "ok")).toHaveLength(1);
    expect((await progressRepo(database).get(me.id))?.supplies).toBe(80);
  });

  it("a claim racing the same run's own bank for the claimer: never both (already_played, or the bank lands on an account that then has it)", async () => {
    for (let i = 0; i < 5; i++) {
      const me = await fullAccount();
      const runId = randomUUID();
      const guest = await guestWithRun(60, runId);
      const [claim, bank] = await Promise.all([tvTokensRepo(database).claimGuest({ phoneTokenHash: me.hash, guestId: guest.id }), progressRepo(database).addSupplies(runId, me.id, () => ({ supplies: 40, breakdown: {} }))]);
      const supplies = (await progressRepo(database).get(me.id))?.supplies ?? 0;
      // Either order is one payment for the run: the claim first (the bank then finds the run already paid through the
      // merged guest) or the bank first (the claim is refused).
      if (claim.outcome === "ok") expect([supplies, bank.banked]).toEqual([60, false]);
      else expect([claim.outcome, supplies, bank.banked]).toEqual(["already_played", 40, true]);
    }
  });

  it("a claim racing a password reset or a logout of the claiming phone: no error, and the Supplies end on the account or nowhere", async () => {
    const me = await fullAccount();
    const guest = await guestWithRun(70);
    const [claim, out] = await Promise.all([tvTokensRepo(database).claimGuest({ phoneTokenHash: me.hash, guestId: guest.id }), deviceTokensRepo(database).logOut(me.hash, hex())]);
    expect(out.outcome).toBe("ok");
    expect(["ok", "no_account", "need_account"]).toContain(claim.outcome);
    expect((await progressRepo(database).get(me.id))?.supplies ?? 0).toBe(claim.outcome === "ok" ? 70 : 0);
  });
});
