/**
 * Story 7.6 (AC 1, 4–7; D11): which account a DEVICE plays as, and the two transactions that change it.
 *
 * - `logIn`: the device (its current token) becomes the account. If the device was a guest, the guest is MERGED into
 *   the account (`meta/merge.ts`), all in ONE `boundedTransaction` (7.2's bounds: a login reported as failed never
 *   commits later). One lock order for every switch (review L4): the device row FOR UPDATE, then the target account
 *   row FOR UPDATE, then the guest's `accounts` row and both `progress` rows (a bank of the guest waits or is
 *   redirected: `progressRepo.addSupplies`); the merged row is written to the account, the guest's progress row
 *   deleted, `merged_into` set, the guest's device rows deleted. The device gets a FRESH token row (decision 7.6 B1:
 *   the old token dies with its row; review L1: the room re-checks a ticket's token row at join, so an old ticket
 *   stops seating). A plain login re-checks under the lock that the verified password hash is still current. A
 *   forgotten-password reset passes `credentials`: the new hashes are written in the same transaction, conditional
 *   on the recovery hash still being the verified one (two resets with one code: one wins), and EVERY device row of
 *   the account is deleted first (review M2: a reset logs out every other phone).
 * - `logOut`: the device's row is deleted and a new guest (account + device row + empty progress) is made; the
 *   account is untouched.
 */
import { and, asc, eq, inArray, isNull, or } from "drizzle-orm";
import { parseStoredSettings } from "@topdown/shared";
import { mergeProgress, type MergeRefunds, type MergeRow } from "../meta/merge";
import type { Account } from "./accountsRepo";
import { boundedTransaction, type BoundedOptions, type Tx } from "./boundedTx";
import type { Database } from "./client";
import { readStats, type Progress } from "./progressRepo";
import { accounts, deviceTokens, progress, savedRunPlayers, tvTokens, type ProgressRow } from "./schema";

/** Compile-time half of the merge-writers check (`mergeRules.test.ts` is the runtime half): every column has a rule. */
type MissingMergeRule = Exclude<keyof ProgressRow, keyof typeof import("../meta/merge").MERGE_RULES>;
const everyColumnHasARule: [MissingMergeRule] extends [never] ? true : { missingRuleFor: MissingMergeRule } = true;
void everyColumnHasARule;

export interface LogInInput {
  /** SHA-256 of the token the device presented (cookie), or null (no device row yet). */
  oldTokenHash: string | null;
  /** SHA-256 of the fresh token the device gets. */
  newTokenHash: string;
  /** The account whose password (or recovery code) was verified. */
  accountId: string;
  /**
   * Forgot password: the new hashes, written only if the recovery hash is still `expectRecoveryHash`; every device row
   * of the account is deleted first (review M2: a reset logs out every other phone).
   */
  credentials?: { expectRecoveryHash: string; passwordHash: string; recoveryCodeHash: string };
  /** A plain login: the password hash that was verified; a different one in the transaction (a reset won) → stale. */
  expectPasswordHash?: string;
}

export type LogInResult =
  | { outcome: "ok"; account: Account; progress: Progress; merged: { guestId: string; refunds: MergeRefunds } | null }
  /** The verified recovery hash (reset) or password hash (login) changed meanwhile (another reset won): nothing written. */
  | { outcome: "stale_credentials" };

export interface DeviceTokensRepo {
  logIn(input: LogInInput): Promise<LogInResult>;
  /**
   * The device stops being a FULL account and becomes a new guest with `newTokenHash`. `not_logged_in`: the device's
   * row is missing or its account is a guest (a guest never logs out: its progress would be orphaned).
   */
  logOut(oldTokenHash: string, newTokenHash: string): Promise<{ outcome: "ok"; account: Account; previousAccountId: string } | { outcome: "not_logged_in" }>;
}

const accountColumns = { id: accounts.id, displayName: accounts.displayName, username: accounts.username, isAdmin: accounts.isAdmin }; // Story 10.11: + isAdmin
const viewOf = (r: Pick<ProgressRow, "accountId" | "supplies" | "lifetimeSupplies" | "unlocks" | "training" | "districts" | "look" | "cosmetics" | "stats" | "settings">): Progress => ({
  accountId: r.accountId,
  supplies: r.supplies,
  lifetimeSupplies: r.lifetimeSupplies,
  unlocks: r.unlocks,
  training: r.training,
  districts: r.districts,
  look: r.look, // Story 7.9
  cosmetics: r.cosmetics, // Stories 7.11 / 7.12
  stats: readStats(r.stats),
  settings: r.settings === null ? null : parseStoredSettings(r.settings), // Story 10.1: a login on a new phone gets them
});

/**
 * The account row is already locked by the caller (device → account → guest: review L4); the guest is locked here.
 * Story 17.5a: also the guest claim of a TV seat (`tvTokensRepo.claimGuest`), under the same lock order.
 */
export async function mergeGuest(tx: Tx, accountId: string, guestId: string): Promise<{ guestId: string; refunds: MergeRefunds } | null> {
  const [lo, hi] = accountId < guestId ? [accountId, guestId] : [guestId, accountId];
  const locked = await tx
    .select({ id: accounts.id, username: accounts.username, mergedInto: accounts.mergedInto })
    .from(accounts)
    .where(inArray(accounts.id, [lo, hi]))
    .orderBy(asc(accounts.id))
    .for("update");
  const guest = locked.find((r) => r.id === guestId);
  // Re-checked under the lock: a guest saved or merged meanwhile is not merged again.
  if (!guest || guest.username !== null || guest.mergedInto !== null) return null;
  await tx.insert(progress).values([{ accountId: lo }, { accountId: hi }]).onConflictDoNothing();
  const rows = await tx.select().from(progress).where(inArray(progress.accountId, [lo, hi])).orderBy(asc(progress.accountId)).for("update");
  const a = rows.find((r) => r.accountId === accountId);
  const g = rows.find((r) => r.accountId === guestId);
  if (!a || !g) throw new Error("progress rows missing after insert");
  const { row, refunds } = mergeProgress(a as unknown as MergeRow, g as unknown as MergeRow);
  const values: Partial<ProgressRow> = { ...(row as unknown as ProgressRow) };
  delete values.accountId; // the row stays the account's
  await tx.update(progress).set(values).where(eq(progress.accountId, accountId));
  await tx.delete(progress).where(eq(progress.accountId, guestId));
  await tx.update(accounts).set({ mergedInto: accountId }).where(eq(accounts.id, guestId));
  await tx.delete(deviceTokens).where(eq(deviceTokens.accountId, guestId));
  // Review M6 (Stories 8.4–8.6): the guest's saved runs follow it to the account (a run both played keeps one link).
  const links = await tx.select().from(savedRunPlayers).where(eq(savedRunPlayers.accountId, guestId));
  if (links.length > 0) {
    await tx.insert(savedRunPlayers).values(links.map((l) => ({ savedRunId: l.savedRunId, accountId, seatKey: l.seatKey }))).onConflictDoNothing();
    await tx.delete(savedRunPlayers).where(eq(savedRunPlayers.accountId, guestId));
  }
  return { guestId, refunds };
}

export function deviceTokensRepo(database: Database, opts: BoundedOptions = {}): DeviceTokensRepo {
  return {
    logIn: (input) =>
      boundedTransaction(
        database,
        "devices.logIn",
        async (tx): Promise<LogInResult> => {
          // LOCK ORDER (`accountsRepo.ts`). Review L4 + Story 10.1 re-review M2: one lock order for every account switch and delete — the device rows (sorted by
          // token hash), then the account row, then the guest. A reset also locks every device row of the account here
          // (it deletes them below), in the same sorted statement as the device's own row.
          let current: string | undefined;
          const old = input.oldTokenHash;
          if (old !== null || input.credentials) {
            const which = input.credentials
              ? old !== null
                ? or(eq(deviceTokens.tokenHash, old), eq(deviceTokens.accountId, input.accountId))
                : eq(deviceTokens.accountId, input.accountId)
              : eq(deviceTokens.tokenHash, old as string);
            const devs = await tx.select({ h: deviceTokens.tokenHash, accountId: deviceTokens.accountId }).from(deviceTokens).where(which).orderBy(asc(deviceTokens.tokenHash)).for("update");
            current = old === null ? undefined : devs.find((d) => d.h === old)?.accountId;
          }
          const target = await tx
            .select({ passwordHash: accounts.passwordHash, recoveryCodeHash: accounts.recoveryCodeHash })
            .from(accounts)
            .where(eq(accounts.id, input.accountId))
            .for("update");
          const t = target[0];
          // Story 10.1 review L4: the account was deleted between the verify and this transaction: a wrong login now.
          if (!t) return { outcome: "stale_credentials" };
          if (input.credentials) {
            // A reset: only if the recovery hash is still the one that was verified (two resets, one code: one wins).
            if (t.recoveryCodeHash !== input.credentials.expectRecoveryHash) return { outcome: "stale_credentials" };
            await tx
              .update(accounts)
              .set({ passwordHash: input.credentials.passwordHash, recoveryCodeHash: input.credentials.recoveryCodeHash })
              .where(eq(accounts.id, input.accountId));
            // Review M2: a reset logs out EVERY other device of the account (a thief who knew the old password included).
            await tx.delete(deviceTokens).where(eq(deviceTokens.accountId, input.accountId));
            await tx.delete(tvTokens).where(eq(tvTokens.accountId, input.accountId)); // Story 17.5a (B14): …and every TV
          } else if (input.expectPasswordHash !== undefined && t.passwordHash !== input.expectPasswordHash) {
            // The password changed (a reset) between the verify and this transaction: the old password no longer logs in.
            return { outcome: "stale_credentials" };
          }
          let merged: { guestId: string; refunds: MergeRefunds } | null = null;
          if (input.oldTokenHash !== null) {
            if (current !== undefined && current !== input.accountId) {
              const isGuest = await tx
                .select({ id: accounts.id })
                .from(accounts)
                .where(and(eq(accounts.id, current), isNull(accounts.username), isNull(accounts.mergedInto)))
                .limit(1);
              if (isGuest.length === 1) merged = await mergeGuest(tx, input.accountId, current);
            }
            await tx.delete(deviceTokens).where(eq(deviceTokens.tokenHash, input.oldTokenHash));
          }
          await tx.insert(deviceTokens).values({ tokenHash: input.newTokenHash, accountId: input.accountId });
          const acc = await tx.select(accountColumns).from(accounts).where(eq(accounts.id, input.accountId)).limit(1);
          if (!acc[0]) throw new Error("account missing at login");
          await tx.insert(progress).values({ accountId: input.accountId }).onConflictDoNothing();
          const p = await tx.select().from(progress).where(eq(progress.accountId, input.accountId)).limit(1);
          if (!p[0]) throw new Error("progress missing at login");
          return { outcome: "ok", account: acc[0], progress: viewOf(p[0]), merged };
        },
        opts,
      ),
    logOut: (oldTokenHash, newTokenHash) =>
      boundedTransaction(
        database,
        "devices.logOut",
        async (tx) => {
          const dev = await tx
            .select({ accountId: deviceTokens.accountId, username: accounts.username })
            .from(deviceTokens)
            .innerJoin(accounts, eq(accounts.id, deviceTokens.accountId))
            .where(eq(deviceTokens.tokenHash, oldTokenHash))
            .for("update", { of: deviceTokens });
          const row = dev[0];
          if (!row || row.username === null) return { outcome: "not_logged_in" as const };
          await tx.delete(deviceTokens).where(eq(deviceTokens.tokenHash, oldTokenHash));
          const made = await tx.insert(accounts).values({ displayName: "" }).returning(accountColumns);
          const guest = made[0];
          if (!guest) throw new Error("guest insert returned nothing");
          await tx.insert(deviceTokens).values({ tokenHash: newTokenHash, accountId: guest.id });
          await tx.insert(progress).values({ accountId: guest.id });
          return { outcome: "ok" as const, account: guest, previousAccountId: row.accountId };
        },
        opts,
      ),
  };
}
