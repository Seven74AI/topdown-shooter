/**
 * Story 10.13: the admin view's numbers (pure, for tests): per asset how many friends said Rework and Keep, with every
 * comment (name, date, verdict), worst first; filtered by friend and by section. Comment text is untrusted: the page
 * shows it with textContent only.
 */
import type { FeedbackRow, FeedbackVerdict } from "@topdown/shared/feedback";
import { SECTIONS, type SectionKey } from "./catalog";

export interface AssetTotals {
  readonly assetId: string;
  readonly title: string;
  readonly section: SectionKey;
  readonly rework: number;
  readonly keep: number;
  readonly comments: readonly { name: string; username: string; verdict: FeedbackVerdict; text: string; at: string }[];
}

export interface AdminFilter {
  /** A friend's username, or "" for everyone. */
  friend: string;
  /** A section, or "" for all. */
  section: SectionKey | "";
}

/** The section of an asset id (`zombies/walker_a` → zombies); an id from an older catalog keeps its prefix if known. */
export function sectionOf(assetId: string): SectionKey {
  const s = assetId.split("/")[0] as SectionKey;
  return SECTIONS.some((x) => x.key === s) ? s : "other";
}

/** The friends who answered, by name (username as the key). */
export function friendsOf(rows: readonly FeedbackRow[]): { username: string; name: string; answers: number }[] {
  const m = new Map<string, { username: string; name: string; answers: number }>();
  for (const r of rows) {
    const f = m.get(r.username) ?? { username: r.username, name: r.name, answers: 0 };
    f.answers++;
    m.set(r.username, f);
  }
  return [...m.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Totals per asset for the rows that pass `filter`, sorted most Rework first, then fewest Keep, then title. `titles`
 * names the assets of the current catalog; an answered id it doesn't know (an asset renamed or removed since) is shown
 * by its id.
 */
export function totals(rows: readonly FeedbackRow[], titles: ReadonlyMap<string, string>, filter: AdminFilter): AssetTotals[] {
  const m = new Map<string, { rework: number; keep: number; comments: AssetTotals["comments"][number][] }>();
  for (const r of rows) {
    if (filter.friend && r.username !== filter.friend) continue;
    if (filter.section && sectionOf(r.assetId) !== filter.section) continue;
    const t = m.get(r.assetId) ?? { rework: 0, keep: 0, comments: [] };
    if (r.verdict === "rework") t.rework++;
    else t.keep++;
    if (r.comment) t.comments.push({ name: r.name, username: r.username, verdict: r.verdict, text: r.comment, at: r.updatedAt });
    m.set(r.assetId, t);
  }
  return [...m]
    .map(([assetId, t]) => ({ assetId, title: titles.get(assetId) ?? assetId, section: sectionOf(assetId), rework: t.rework, keep: t.keep, comments: t.comments.sort((a, b) => (a.verdict === b.verdict ? b.at.localeCompare(a.at) : a.verdict === "rework" ? -1 : 1)) }))
    .sort((a, b) => b.rework - a.rework || a.keep - b.keep || a.title.localeCompare(b.title));
}

/** One CSV line per answer (asset, title, verdict, friend, date, comment), quoted for a spreadsheet. */
export function toCsv(rows: readonly FeedbackRow[], titles: ReadonlyMap<string, string>): string {
  // a leading = + - @ would run as a formula in a spreadsheet: prefix it with a quote (untrusted text)
  const q = (s: string): string => `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
  const lines = [["asset", "title", "verdict", "friend", "username", "updated", "comment"].join(",")];
  for (const r of rows) lines.push([r.assetId, titles.get(r.assetId) ?? r.assetId, r.verdict, r.name, r.username, r.updatedAt, r.comment].map(q).join(","));
  return `${lines.join("\r\n")}\r\n`;
}
