import { TV_POLL_INTERVAL_MS, TV_TICKET_TTL_MS, type TvSeatSession } from "@topdown/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  TV_PROFILES_MAX,
  acceptClaim,
  approveTicket,
  createClaim,
  createTicket,
  dropProfile,
  findTicket,
  forgetProfile,
  forgetProfilesMemory,
  listProfiles,
  listTvs,
  refuseTicket,
  removeTv,
  saveProfile,
  seatSession,
  tvLinkErrorText,
  waitForClaim,
  waitForTicket,
  type TvLinkDeps,
} from "./tvLinkStore";

const ID = "0123456789abcdef0123456789abcdef";
const SEAT = "ab".repeat(16);
const GUEST = "cd".repeat(16);
const RUN = "3f0c1c9e-6f5b-4d5c-9a51-0d6c5c3d2b1a";
const TICKET = "cGF5bG9hZA.c2ln";
const session = (over: Partial<TvSeatSession> = {}): TvSeatSession => ({ kind: "account", token: SEAT, ticket: TICKET, account: { displayName: "Ana", username: "ana" }, remembered: true, expiresAt: null, progress: null, ...over });

type Reply = { status?: number; body: unknown } | "throw";
/** A fake server: answers in order (the last one repeats); records every call. */
function server(...replies: Reply[]) {
  const calls: { url: string; init: RequestInit; body: unknown }[] = [];
  const fetch = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const r = replies[Math.min(calls.length, replies.length - 1)] as Reply;
    calls.push({ url: String(url), init: init ?? {}, body: JSON.parse(String(init?.body)) });
    if (r === "throw") throw new TypeError("network");
    return new Response(JSON.stringify(r.body), { status: r.status ?? 200, headers: { "content-type": "application/json" } });
  }) as unknown as typeof globalThis.fetch;
  return { fetch, calls };
}
function storage(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return { data, getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => void (data[k] = v), removeItem: (k: string) => void delete data[k] };
}
/** A clock that only moves when the store sleeps. */
function clock() {
  let t = 1_000_000;
  const sleeps: number[] = [];
  return { now: () => t, sleep: async (ms: number) => void (sleeps.push(ms), (t += ms)), sleeps };
}
const deps = (s: { fetch: typeof globalThis.fetch }, more: Partial<TvLinkDeps> = {}): Partial<TvLinkDeps> => ({ fetch: s.fetch, base: () => "https://play.example/api", storage: storage(), ...more });

beforeEach(() => forgetProfilesMemory());

describe("tvLinkStore, the TV side (Story 17.5a)", () => {
  it("createTicket posts the label to the server's URL without a cookie and returns the ticket", async () => {
    const s = server({ body: { ticketId: ID, code: "123456", seatToken: SEAT, expiresInMs: 120000 } });
    const r = await createTicket("Living room", deps(s));
    expect(r).toEqual({ ok: true, value: { ticketId: ID, code: "123456", seatToken: SEAT, expiresInMs: 120000 } });
    expect(s.calls[0]!.url).toBe("https://play.example/api/account/tv/ticket");
    expect(s.calls[0]!.init.method).toBe("POST");
    expect(s.calls[0]!.init.credentials).toBe("omit"); // a TV seat is never the browser's cookie account
    expect(s.calls[0]!.body).toEqual({ label: "Living room" });
    await createTicket(undefined, deps(s));
    expect(s.calls[1]!.body).toEqual({});
  });

  it("never throws: no network, a refusal and a malformed reply are errors with a text", async () => {
    expect(await createTicket("x", deps(server("throw")))).toEqual({ ok: false, error: "offline" });
    expect(await createTicket("x", deps(server({ status: 429, body: { message: "rate_limited" } })))).toEqual({ ok: false, error: "rate_limited" });
    expect(await createTicket("x", deps(server({ status: 500, body: { message: "boom" } })))).toEqual({ ok: false, error: "offline" });
    expect(await createTicket("x", deps(server({ body: { ticketId: "nope" } })))).toEqual({ ok: false, error: "offline" });
    expect(tvLinkErrorText("rate_limited")).toMatch(/Too many/);
    expect(tvLinkErrorText("offline")).toMatch(/Can't reach/);
  });

  it("a call that hangs is given up after the timeout", async () => {
    const fetch = ((_u: unknown, init?: RequestInit) => new Promise((_res, rej) => init?.signal?.addEventListener("abort", () => rej(new DOMException("aborted", "AbortError"))))) as unknown as typeof globalThis.fetch;
    expect(await createTicket("x", { fetch, base: () => "", timeoutMs: 20 })).toEqual({ ok: false, error: "offline" });
  });

  it("waitForTicket asks every 1.5 s until the phone answers, and returns the seat session", async () => {
    const c = clock();
    const s = server({ body: { status: "waiting" } }, { body: { status: "waiting" } }, { body: { status: "approved", remembered: true, session: session() } });
    const r = await waitForTicket({ ticketId: ID, seatToken: SEAT, expiresInMs: 120000 }, {}, deps(s, c));
    expect(r).toEqual({ status: "approved", remembered: true, session: session() });
    expect(s.calls).toHaveLength(3);
    expect(s.calls[0]!.url).toBe("https://play.example/api/account/tv/poll");
    expect(s.calls[0]!.body).toEqual({ ticketId: ID, seatToken: SEAT });
    expect(c.sleeps).toEqual([TV_POLL_INTERVAL_MS, TV_POLL_INTERVAL_MS]);
  });

  it("waitForTicket: refused and gone end the wait at once", async () => {
    const c = clock();
    expect(await waitForTicket({ ticketId: ID, seatToken: SEAT }, {}, deps(server({ body: { status: "refused" } }), c))).toEqual({ status: "refused" });
    expect(await waitForTicket({ ticketId: ID, seatToken: SEAT }, {}, deps(server({ body: { status: "gone" } }), c))).toEqual({ status: "gone" });
    expect(c.sleeps).toEqual([]);
  });

  it("waitForTicket keeps trying through failed calls and gives up when the ticket's time is over", async () => {
    const c = clock();
    const flaky = server("throw", { status: 503, body: { message: "save_unavailable" } }, { body: { status: "approved", remembered: false, session: session({ remembered: false, expiresAt: 5 }) } });
    expect((await waitForTicket({ ticketId: ID, seatToken: SEAT }, {}, deps(flaky, c))).status).toBe("approved");
    const c2 = clock();
    const never = server({ body: { status: "waiting" } });
    const start = c2.now();
    expect(await waitForTicket({ ticketId: ID, seatToken: SEAT, expiresInMs: 6000 }, {}, deps(never, c2))).toEqual({ status: "gone" });
    expect(c2.now() - start).toBe(6000 + 2 * TV_POLL_INTERVAL_MS);
    // without `expiresInMs`: the ticket's full 2 minutes
    const c3 = clock();
    await waitForTicket({ ticketId: ID, seatToken: SEAT }, {}, deps(server({ body: { status: "waiting" } }), c3));
    expect(c3.sleeps.length).toBe(TV_TICKET_TTL_MS / TV_POLL_INTERVAL_MS + 2);
  });

  it("waitForTicket stops when the caller cancels (the seat closed its QR code), also mid-wait", async () => {
    const abort = new AbortController();
    abort.abort();
    const s = server({ body: { status: "waiting" } });
    expect(await waitForTicket({ ticketId: ID, seatToken: SEAT }, { signal: abort.signal }, deps(s, clock()))).toEqual({ status: "cancelled" });
    expect(s.calls).toHaveLength(0);
    // the real sleep wakes on abort
    const live = new AbortController();
    const s2 = server({ body: { status: "waiting" } });
    const p = waitForTicket({ ticketId: ID, seatToken: SEAT }, { signal: live.signal }, { fetch: s2.fetch, base: () => "" });
    await vi.waitFor(() => expect(s2.calls.length).toBe(1));
    live.abort();
    expect(await p).toEqual({ status: "cancelled" });
  });

  it("seatSession: a remembered token gets its account; without a token a new guest seat; a removed TV says tv_gone", async () => {
    const s = server({ body: session() }, { body: session({ kind: "guest", token: GUEST, account: { displayName: "", username: null }, remembered: false }) }, { status: 401, body: { message: "tv_gone" } });
    expect(await seatSession(SEAT, deps(s))).toEqual({ ok: true, value: session() });
    expect(s.calls[0]!.url).toBe("https://play.example/api/account/tv/session");
    expect(s.calls[0]!.body).toEqual({ token: SEAT });
    expect(s.calls[0]!.init.credentials).toBe("omit");
    const g = await seatSession(undefined, deps(s));
    expect(s.calls[1]!.body).toEqual({});
    expect(g.ok && g.value.kind).toBe("guest");
    expect(await seatSession(SEAT, deps(s))).toEqual({ ok: false, error: "tv_gone" });
  });

  it("createClaim and waitForClaim: the guest seat's token and the run; the wait ends with the claimer's name", async () => {
    const s = server({ body: { ticketId: ID, code: "654321", expiresInMs: 120000 } }, { body: { status: "waiting" } }, { body: { status: "claimed", name: "ana" } });
    const made = await createClaim(GUEST, RUN, deps(s));
    expect(made).toEqual({ ok: true, value: { ticketId: ID, code: "654321", expiresInMs: 120000 } });
    expect(s.calls[0]!.url).toBe("https://play.example/api/account/tv/claim");
    expect(s.calls[0]!.body).toEqual({ token: GUEST, runId: RUN });
    if (!made.ok) throw new Error("claim");
    expect(await waitForClaim(made.value, GUEST, {}, deps(s, clock()))).toEqual({ status: "claimed", name: "ana" });
    expect(s.calls[1]!.body).toEqual({ ticketId: ID, seatToken: GUEST });
    expect(await createClaim(GUEST, RUN, deps(server({ status: 409, body: { message: "claim_nothing" } })))).toEqual({ ok: false, error: "claim_nothing" });
  });
});

describe("tvLinkStore, the TV's remembered profiles (NR-1)", () => {
  const off = server({ body: { ok: true } });

  it("save, list, forget: kept in storage under one key, the newest first", () => {
    const st = storage();
    const d = { ...deps(off), storage: st, now: () => 10 };
    expect(listProfiles(d)).toEqual([]);
    saveProfile(session(), d);
    const other = "ef".repeat(16);
    const list = saveProfile(session({ token: other, account: { displayName: "Bo", username: "bo" } }), { ...d, now: () => 20 });
    expect(list).toEqual([
      { token: other, name: "bo", username: "bo", savedAt: 20 },
      { token: SEAT, name: "ana", username: "ana", savedAt: 10 },
    ]);
    expect(Object.keys(st.data)).toEqual(["topdown.tv.profiles"]);
    expect(listProfiles(d)).toEqual(list);
    expect(dropProfile(other, d).map((p) => p.username)).toEqual(["ana"]);
    expect(dropProfile(SEAT, d)).toEqual([]);
    expect(st.data).toEqual({}); // nothing left behind
  });

  it("one profile per account: signing the same account in again replaces its old token", () => {
    const d = { ...deps(off), storage: storage() };
    saveProfile(session(), d);
    const fresh = "12".repeat(16);
    const list = saveProfile(session({ token: fresh, account: { displayName: "Ana", username: "ANA" } }), d);
    expect(list.map((p) => p.token)).toEqual([fresh]);
  });

  it(`keeps at most ${TV_PROFILES_MAX}: the oldest goes`, () => {
    const d = { ...deps(off), storage: storage() };
    for (let i = 0; i < TV_PROFILES_MAX + 2; i++) saveProfile(session({ token: i.toString(16).padStart(2, "0").repeat(16), account: { displayName: "", username: `u${i}` } }), d);
    const list = listProfiles(d);
    expect(list).toHaveLength(TV_PROFILES_MAX);
    expect(list[0]!.username).toBe(`u${TV_PROFILES_MAX + 1}`);
    expect(list.at(-1)!.username).toBe("u2");
  });

  it("forgetProfile drops it from the TV at once and kills the token on the server; offline it is still dropped here", async () => {
    const st = storage();
    const s = server({ body: { ok: true } });
    const d = { ...deps(s), storage: st };
    saveProfile(session(), d);
    expect(await forgetProfile(SEAT, d)).toEqual([]);
    expect(s.calls[0]!.url).toBe("https://play.example/api/account/tv/forget");
    expect(s.calls[0]!.body).toEqual({ token: SEAT });
    expect(listProfiles(d)).toEqual([]);
    saveProfile(session(), d);
    expect(await forgetProfile(SEAT, { ...d, fetch: server("throw").fetch })).toEqual([]);
    expect(listProfiles(d)).toEqual([]);
  });

  it("damaged storage: a bad entry is dropped alone, garbage is an empty list, and nothing throws", () => {
    const good = { token: SEAT, name: "ana", username: "ana", savedAt: 1 };
    expect(listProfiles({ storage: storage({ "topdown.tv.profiles": JSON.stringify([{ token: "short" }, good, 5, null]) }) })).toEqual([good]);
    expect(listProfiles({ storage: storage({ "topdown.tv.profiles": "{not json" }) })).toEqual([]);
    expect(listProfiles({ storage: storage({ "topdown.tv.profiles": '{"a":1}' }) })).toEqual([]);
  });

  it("storage off or full: remembered until the page is left", () => {
    const throwing = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
      removeItem: () => {
        throw new Error("SecurityError");
      },
    };
    for (const st of [throwing, null]) {
      forgetProfilesMemory();
      const d = { ...deps(off), storage: st };
      expect(listProfiles(d)).toEqual([]);
      expect(saveProfile(session(), d)).toHaveLength(1);
      expect(listProfiles(d).map((p) => p.username)).toEqual(["ana"]);
      expect(dropProfile(SEAT, d)).toEqual([]);
    }
  });
});

describe("tvLinkStore, the phone side", () => {
  it("find by link or by code, with the phone's cookie", async () => {
    const found = { kind: "link", ticketId: ID, label: "Living room", expiresInMs: 90000 };
    const s = server({ body: found });
    expect(await findTicket({ ticketId: ID }, deps(s))).toEqual({ ok: true, value: found });
    expect(s.calls[0]!.url).toBe("https://play.example/api/account/tv/find");
    expect(s.calls[0]!.init.credentials).toBe("same-origin");
    expect(s.calls[0]!.body).toEqual({ ticketId: ID });
    await findTicket({ code: "123456" }, deps(s));
    expect(s.calls[1]!.body).toEqual({ code: "123456" });
    expect(await findTicket({ code: "123456" }, deps(server({ status: 404, body: { message: "tv_ticket_gone" } })))).toEqual({ ok: false, error: "tv_ticket_gone" });
    expect(await findTicket({ code: "123456" }, deps(server({ status: 401, body: { message: "need_account" } })))).toEqual({ ok: false, error: "need_account" });
  });

  it("Yes carries the Remember switch; No, take the rewards, list and remove hit their paths", async () => {
    const s = server({ body: { ok: true } });
    await approveTicket(ID, false, deps(s));
    await approveTicket(ID, true, deps(s));
    await refuseTicket(ID, deps(s));
    await removeTv(RUN, deps(s));
    expect(s.calls.map((c) => [c.url.replace("https://play.example/api/account/tv/", ""), c.body])).toEqual([
      ["approve", { ticketId: ID, remember: false }],
      ["approve", { ticketId: ID, remember: true }],
      ["refuse", { ticketId: ID }],
      ["remove", { id: RUN }],
    ]);
    for (const c of s.calls) expect(c.init.credentials).toBe("same-origin");
    const tvs = [{ id: RUN, label: "Chrome on Windows", createdAt: 5, remembered: true, expiresAt: null }];
    expect(await listTvs(deps(server({ body: { tvs } })))).toEqual({ ok: true, value: tvs });
    expect(await listTvs(deps(server({ status: 401, body: { message: "no_account" } })))).toEqual({ ok: false, error: "no_account" });
    expect(await acceptClaim(ID, deps(server({ status: 409, body: { message: "already_played" } })))).toEqual({ ok: false, error: "already_played" });
  });
});
