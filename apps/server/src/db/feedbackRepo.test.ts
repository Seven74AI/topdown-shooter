import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { log } from "../ops/logger";
import { accountsRepo } from "./accountsRepo";
import { openPglite, type Database } from "./client";
import { feedbackRepo } from "./feedbackRepo";

/** Story 10.13 review L3: the admin read's order and truncation, on its own PGlite. */
let database: Database;
const hex = () => randomUUID().replace(/-/g, "").padEnd(64, "0");
async function friend(name: string): Promise<string> {
  const a = await accountsRepo(database).createGuest(hex(), name);
  await (await database.db()).execute(sql`update accounts set username = ${name}, username_lower = ${name.toLowerCase()} where id = ${a.id}`);
  return a.id;
}

beforeAll(() => {
  log.level = "silent";
  database = openPglite();
});
afterAll(async () => database.close());

describe("Story 10.13 review L3: feedbackRepo.all", () => {
  it("the assets most friends answered come first, so one account's many made-up ids can't push real answers out; truncated says rows were left out", async () => {
    const repo = feedbackRepo(database);
    const [mina, theo, zoe, junk] = [await friend("Mina"), await friend("Theo"), await friend("Zoe"), await friend("Junk")];
    for (const f of [mina, theo, zoe]) await repo.answer(f, "zombies/walker_a", "rework", "");
    for (const f of [mina, theo]) await repo.answer(f, "behemoth/walk", "keep", "");
    for (let i = 0; i < 6; i++) await repo.answer(junk, `junk/x${i}`, "rework", "spam"); // newer than the real ones
    const some = await repo.all(5);
    expect(some.truncated).toBe(true);
    expect(some.rows.map((r) => r.assetId)).toEqual(["zombies/walker_a", "zombies/walker_a", "zombies/walker_a", "behemoth/walk", "behemoth/walk"]);
    const every = await repo.all(100);
    expect(every.truncated).toBe(false);
    expect(every.rows).toHaveLength(11);
    expect((await repo.all(11)).truncated).toBe(false);
  });
});
