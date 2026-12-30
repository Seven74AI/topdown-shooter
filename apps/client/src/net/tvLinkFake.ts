/**
 * Tests only (Story 17.5b): `tvLinkStore` as the seat's card and claim see it, faked. Tickets are numbered; the test
 * answers each wait by hand.
 */
import type { TvProfile, TvSeatSession } from "@topdown/shared";
import type { SignInDeps, TvLinkApi } from "./tvSeatCard";

export const tok = (c: string): string => c.repeat(32);
export const session = (token: string, username: string): TvSeatSession => ({ kind: "account", token, ticket: "t".repeat(40), account: { displayName: username, username }, remembered: false, expiresAt: null, progress: null });
export type Wait = { status: "approved"; remembered: boolean; session: TvSeatSession } | { status: "refused" } | { status: "claimed"; name: string } | { status: "gone" } | { status: "cancelled" };

/** `tvLinkStore`, faked: tickets are numbered, and the test answers each wait by hand. */
export function fakeLink() {
  const profiles: TvProfile[] = [];
  const waits: { ticketId: string; seatToken: string; signal: AbortSignal | undefined; answer: (r: Wait) => void }[] = [];
  const log: string[] = [];
  const ctl = { ticketFails: false, claimFails: false, n: 0, saved: new Set<string>() };
  const wait = (ticketId: string, seatToken: string, signal?: AbortSignal): Promise<Wait> =>
    new Promise((resolve) => {
      waits.push({ ticketId, seatToken, signal, answer: resolve });
      signal?.addEventListener("abort", () => resolve({ status: "cancelled" }), { once: true });
    });
  const link: TvLinkApi = {
    createTicket: async () => {
      log.push("ticket");
      if (ctl.ticketFails) return { ok: false, error: "offline" };
      const n = ++ctl.n;
      return { ok: true, value: { ticketId: String(n).padStart(32, "0"), code: String(100000 + n), seatToken: tok(String(n % 10)), expiresInMs: 120_000 } };
    },
    waitForTicket: (t, o) => wait(t.ticketId, t.seatToken, o.signal),
    listProfiles: () => profiles.slice(),
    saveProfile: (s) => {
      log.push(`save:${s.account.username}`);
      profiles.unshift({ token: s.token, name: s.account.username ?? s.account.displayName, username: s.account.username, savedAt: 0 });
      return profiles.slice();
    },
    forgetProfile: async (token) => {
      log.push(`forget:${token[0]}`);
      const i = profiles.findIndex((p) => p.token === token);
      if (i >= 0) profiles.splice(i, 1);
      return profiles.slice();
    },
    dropProfile: (token) => {
      log.push(`drop:${token[0]}`);
      const i = profiles.findIndex((p) => p.token === token);
      if (i >= 0) profiles.splice(i, 1);
      return profiles.slice();
    },
    createClaim: async () => {
      log.push("claim");
      if (ctl.claimFails) return { ok: false, error: "claim_nothing" };
      const n = ++ctl.n;
      return { ok: true, value: { ticketId: String(n).padStart(32, "0"), code: String(100000 + n), expiresInMs: 120_000 } };
    },
    waitForClaim: (c, guestToken, o) => wait(c.ticketId, guestToken, o.signal),
    seatSavedRuns: async (token) => ({ ok: true, value: ctl.saved.has(token) ? [{}] : [] }),
  };
  const deps: SignInDeps = { link, linkUrl: (id) => `https://tv.example/tv-link/${id}`, now: () => 5_000_000 };
  return { link, deps, profiles, waits, log, ctl };
}
