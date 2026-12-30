import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeTvChairStore } from "./tvChairStore";
import { forgetSeatTickets, seatIdentity } from "./tvSeatIdentity";

const store = () => makeTvChairStore(() => null, () => null);
const answer = (body: unknown, ok = true) => vi.fn<typeof fetch>(async () => ({ ok, json: async () => body }) as Response);
const TICKET = "t".repeat(40);
const session = (deviceToken: string, saved = true) => (saved ? { saved, deviceToken, ticket: TICKET, account: { displayName: "Guest", username: null } } : { saved, deviceToken, ticket: null, account: null });

describe("Story 17.3: who a seat is (the one function 17.5b swaps)", () => {
  beforeEach(() => forgetSeatTickets());

  it("a seat is its own guest: the chair's token in the body, no cookie, and the server's ticket", async () => {
    const s = store();
    const token = s.token(2);
    const fetch = answer(session(token));
    const who = await seatIdentity(2, { fetch, url: () => "https://x/api/account/session", store: s, now: () => 0 });
    expect(who).toEqual({ guestToken: token, ticket: TICKET, name: "Player 3" });
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe("https://x/api/account/session");
    expect(init).toMatchObject({ method: "POST", credentials: "omit" }); // never the browser's own account cookie
    expect(JSON.parse(String(init!.body))).toEqual({ deviceToken: token });
  });
  it("the ticket is reused for 9 minutes for the same chair, and asked again after", async () => {
    const s = store();
    const fetch = answer(session(s.token(0)));
    let now = 0;
    const deps = { fetch, url: () => "u", store: s, now: () => now };
    await seatIdentity(0, deps);
    now = 8 * 60_000;
    expect((await seatIdentity(0, deps)).ticket).toBe(TICKET);
    expect(fetch).toHaveBeenCalledTimes(1);
    await seatIdentity(1, deps); // another chair asks for itself
    expect(fetch).toHaveBeenCalledTimes(2);
    now = 10 * 60_000;
    await seatIdentity(0, deps);
    expect(fetch).toHaveBeenCalledTimes(3);
  });
  it("the server's copy of the token becomes the chair's", async () => {
    const s = store();
    const other = "cd".repeat(16);
    const who = await seatIdentity(1, { fetch: answer(session(other)), url: () => "u", store: s, now: () => 0 });
    expect(who.guestToken).toBe(other);
    expect(s.token(1)).toBe(other);
  });
  it("no database, an error, a bad answer or no network: still a seat, without a ticket; it never throws", async () => {
    const s = store();
    const token = s.token(3);
    const plain = { guestToken: token, name: "Player 4" };
    const base = { url: () => "u", store: s, now: () => 0 };
    expect(await seatIdentity(3, { ...base, fetch: answer(session(token, false)) })).toEqual(plain);
    expect(await seatIdentity(3, { ...base, fetch: answer({}, false) })).toEqual(plain);
    expect(await seatIdentity(3, { ...base, fetch: answer({ nonsense: true }) })).toEqual(plain);
    expect(await seatIdentity(3, { ...base, fetch: vi.fn(async () => Promise.reject(new Error("offline"))) })).toEqual(plain);
    expect(await seatIdentity(4, { ...base, fetch: answer({}, false) })).toMatchObject({ name: "Keyboard" });
  });
});
