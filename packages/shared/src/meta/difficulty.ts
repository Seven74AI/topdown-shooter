import type { Balance } from "../config/balance";
import { MILESTONES, milestonePartKey } from "../config/milestones";

/**
 * Story 14.2 (Epic 14, designer 2026-12-23): the difficulty levels, pure (server and lobby UI alike).
 *
 * A level's index goes on the wire, in the lobby mask (bit i = level i) and in the save. Its numbers are
 * `waves.json › difficulty` (`sizeMult`, `extraTwists`, `suppliesMult`); zombie stats and the alive cap never change.
 *
 * Open levels: Normal always; Hard once ANY member has extracted (the "first extraction" milestone part, so players who
 * extracted before this story have it); Nightmare once any member has extracted on Hard or Nightmare
 * (`NIGHTMARE_KEY` in `progress.districts`, the account's list of what extractions opened: it merges with a guest's
 * progress like the districts do, and needs no migration).
 */
export const DIFFICULTIES = [
  { id: "normal", name: "Normal" },
  { id: "hard", name: "Hard" },
  { id: "nightmare", name: "Nightmare" },
] as const;
const HARD = 1;
const NIGHTMARE = 2;
export const NIGHTMARE_KEY = "level:nightmare";

export const difficultyName = (level: number): string => (DIFFICULTIES[level] ?? DIFFICULTIES[0]).name;

/** A level's numbers (an unknown level plays as Normal). */
export function difficultyOf(balance: Balance, level: number): Balance["waves"]["difficulty"][number] {
  return (balance.waves.difficulty[level] ?? balance.waves.difficulty[0]) as Balance["waves"]["difficulty"][number];
}

/** The part every account gets for its first extraction. */
const extractedPart = (): string => milestonePartKey((MILESTONES.find((m) => m.rule.kind === "extracted") as (typeof MILESTONES)[number]).id);

interface MemberUnlocks {
  readonly districts: readonly string[];
  readonly cosmetics: readonly string[];
}

/** The union of what the lobby's members have opened. */
export function difficultyMask(members: Iterable<MemberUnlocks>): number {
  let mask = 1;
  const part = extractedPart();
  for (const m of members) {
    if (m.cosmetics.includes(part)) mask |= 1 << HARD;
    if (m.districts.includes(NIGHTMARE_KEY)) mask |= (1 << HARD) | (1 << NIGHTMARE);
  }
  return mask;
}

export type DifficultyRefusal = "not_host" | "unknown" | "locked";

/** Why a pick is refused, or null when it's allowed. */
export function difficultyRefusal(level: number, mask: number, isHost: boolean): DifficultyRefusal | null {
  if (!isHost) return "not_host";
  if (!Number.isInteger(level) || level < 0 || level >= DIFFICULTIES.length) return "unknown";
  return (mask & (1 << level)) === 0 ? "locked" : null;
}

/** The hardest open level at or below `level` (a pick whose last holder left). */
export function openDifficulty(level: number, mask: number): number {
  let l = Math.min(Math.max(0, level), DIFFICULTIES.length - 1);
  while (l > 0 && (mask & (1 << l)) === 0) l--;
  return l;
}

/**
 * What an extraction on `level` opens for an account that owned `cosmetics` and `districts` before it: `keys` go into
 * `progress.districts` (Hard needs none: the milestone part of the same bank opens it), `lines` are for Results.
 */
export function difficultyUnlocks(level: number, cosmetics: ReadonlySet<string>, districts: readonly string[]): { keys: string[]; lines: { id: string; name: string }[] } {
  const keys: string[] = [];
  const lines: { id: string; name: string }[] = [];
  if (!cosmetics.has(extractedPart()) && !districts.includes(NIGHTMARE_KEY)) lines.push({ id: "level:hard", name: difficultyName(HARD) });
  if (level >= HARD && !districts.includes(NIGHTMARE_KEY)) {
    keys.push(NIGHTMARE_KEY);
    lines.push({ id: NIGHTMARE_KEY, name: difficultyName(NIGHTMARE) });
  }
  return { keys, lines };
}
