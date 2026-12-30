import type { TvSeatSession } from "@topdown/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeTvChairStore, type SeatAccount } from "./tvChairStore";
import { forgetSeatTickets, seatIdentity } from "./tvSeatIdentity";
import type { TvLinkError, TvLinkResult } from "./tvLinkStore";

const store = () => makeTvChairStore(() => null, () => null);
const TICKET = "t".repeat(40);
const tok = (c: string) => c.repeat(32);
const guest = (token: string): TvSeatSession => ({ kind: "guest", token, ticket: TICKET, account: { displayName: "", username: null }, remembered: false, expiresAt: null, progress: null });
const account = (token: string, username: string, look: string | null = null): TvSeatSession => ({ kind: "account", token, ticket: TICKET, account: { displayName: username, username }, remembered: true, expiresAt: null, progress: { supplies: 5, lifetimeSupplies: 5, unlocks: [], look } as never });
const ok = (value: TvSeatSession): TvLinkResult<TvSeatSession> => ({ ok: true, value });
const no = (error: TvLinkError): TvLinkResult<TvSeatSession> => ({ ok: false, error });
const ANA: SeatAccount = { token: tok("a"), name: "Ana", account: "ana", remembered: true };

describe("Story 17.5b: who a seat is", () => {
  beforeEach(() => forgetSeatTickets());

  it("a guest seat: the server makes the chair's guest once, and the chair keeps it", async () => {
    const s = store();
    const session = vi.fn(async (token?: string) => ok(guest(token ?? tok("1"))));
    let now = 0;
    const deps = { session, store: s, now: () => now };
    expect(await seatIdentity(2, undefined, deps)).toEqual({ guestToken: tok("1"), ticket: TICKET, name: "Player 3" });
    expect(session.mock.calls).toEqual([[]]); // no token: a new guest
    expect(s.guest(2)).toBe(tok("1"));
    // within 9 minutes the ticket is reused; after, asked again for the SAME guest
    now = 8 * 60_000;
    await seatIdentity(2, undefined, deps);
    expect(session).toHaveBeenCalledTimes(1);
    now = 10 * 60_000;
    expect((await seatIdentity(2, undefined, deps)).guestToken).toBe(tok("1"));
    expect(session.mock.calls[1]).toEqual([tok("1")]);
    // another chair is another guest
    session.mockImplementationOnce(async () => ok(guest(tok("2"))));
    expect((await seatIdentity(0, undefined, deps)).guestToken).toBe(tok("2"));
  });

  it("B9 (review M1, L1): after a run that paid it (spent) ONLY the lobby's swap (`renew`) gets the chair a NEW guest; a seat coming back or sitting again keeps it", async () => {
    const s = store();
    let n = 0;
    const session = vi.fn(async (token?: string) => ok(guest(token ?? tok(String(++n)))));
    const deps = { session, store: s, now: () => 0 };
    await seatIdentity(1, undefined, deps);
    forgetSeatTickets(); // (a reload)
    expect((await seatIdentity(1, undefined, deps)).guestToken).toBe(tok("1")); // a reload mid-run: the same guest
    s.markSpent(1);
    expect((await seatIdentity(1, undefined, deps)).guestToken).toBe(tok("1")); // a rejoin, a reload, a new sit: the same guest
    forgetSeatTickets();
    expect((await seatIdentity(1, undefined, { ...deps, renew: false })).guestToken).toBe(tok("1"));
    expect(s.spent(1)).toBe(true);
    expect((await seatIdentity(1, undefined, { ...deps, renew: true })).guestToken).toBe(tok("2")); // …and not from the ticket cache
    expect(s.spent(1)).toBe(false);
    expect(s.guest(1)).toBe(tok("2"));
  });

  it("B9: no new guest to be had (the server's limit): the chair keeps its guest; a claimed one plays unsaved", async () => {
    const s = store();
    s.setToken(0, tok("7"));
    s.markSpent(0);
    const limited = vi.fn(async (token?: string) => (token === undefined ? no("rate_limited") : ok(guest(token))));
    expect(await seatIdentity(0, undefined, { session: limited, store: s, now: () => 0, renew: true })).toEqual({ guestToken: tok("7"), ticket: TICKET, name: "Player 1" });
    expect(s.spent(0)).toBe(true); // still owed a new guest at the next swap
    // review M1: …and the limit is free again when the seat comes back to its run: still the same guest
    forgetSeatTickets();
    const free = vi.fn(async (token?: string) => ok(guest(token ?? tok("9"))));
    expect((await seatIdentity(0, undefined, { session: free, store: s, now: () => 0 })).guestToken).toBe(tok("7"));
    expect(free).toHaveBeenCalledTimes(1);
    // its reward was claimed: the token is dead, and no new guest → a token of this page, no ticket
    forgetSeatTickets();
    const dead = vi.fn(async (token?: string) => (token === undefined ? no("rate_limited") : no("tv_gone")));
    s.setToken(0, tok("7"));
    // re-review RL1: back to its run, the dead guest joins by its token (the server knows the seat by it): no new guest
    const back = vi.fn(async (token?: string) => (token === undefined ? ok(guest(tok("9"))) : no("tv_gone")));
    expect(await seatIdentity(0, undefined, { session: back, store: s, now: () => 0, back: true })).toEqual({ guestToken: tok("7"), name: "Player 1" });
    expect(back).toHaveBeenCalledTimes(1);
    expect(s.guest(0)).toBe(tok("7"));
    const who = await seatIdentity(0, undefined, { session: dead, store: s, now: () => 0, random: (b) => b.fill(0xab) });
    expect(who).toEqual({ guestToken: "ab".repeat(16), name: "Player 1" });
  });

  it("a guest the server no longer knows (claimed, or a token of an older page) is replaced; no answer keeps it unsaved", async () => {
    const s = store();
    s.setToken(3, tok("9"));
    const session = vi.fn(async (token?: string) => (token === undefined ? ok(guest(tok("4"))) : no("tv_gone")));
    expect((await seatIdentity(3, undefined, { session, store: s, now: () => 0 })).guestToken).toBe(tok("4"));
    forgetSeatTickets();
    const offline = vi.fn(async () => no("offline"));
    expect(await seatIdentity(3, undefined, { session: offline, store: s, now: () => 0 })).toEqual({ guestToken: tok("4"), name: "Player 4" });
    expect(offline).toHaveBeenCalledTimes(1); // no new guest is asked for while the server is away
  });

  it("a signed-in seat: a ticket for its play-only token, the account's name and look; the chair's guest is untouched", async () => {
    const s = store();
    s.setToken(1, tok("5"));
    const session = vi.fn(async (token?: string) => ok(account(token as string, "Ana_real", "look-1")));
    const who = await seatIdentity(1, ANA, { session, store: s, now: () => 0 });
    expect(who).toEqual({ guestToken: ANA.token, ticket: TICKET, name: "Ana_real", look: "look-1", account: "ana" });
    expect(session.mock.calls).toEqual([[ANA.token]]);
    expect(s.guest(1)).toBe(tok("5"));
  });

  it("tv_gone for a signed-in seat says so (and still gives the token: a seat in a run returns by it); offline is not gone", async () => {
    const s = store();
    expect(await seatIdentity(0, ANA, { session: async () => no("tv_gone"), store: s, now: () => 0 })).toEqual({ guestToken: ANA.token, name: "Ana", account: "ana", gone: true });
    expect(await seatIdentity(0, ANA, { session: async () => no("offline"), store: s, now: () => 0 })).toEqual({ guestToken: ANA.token, name: "Ana", account: "ana" });
    // a token that turned out to be a guest's is not this account
    expect((await seatIdentity(0, ANA, { session: async () => ok(guest(ANA.token)), store: s, now: () => 0 })).gone).toBe(true);
  });
});
