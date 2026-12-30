import { randomUUID } from "node:crypto";
import { DOWNTOWN_MAP, NET_PROTOCOL_VERSION, RUN_ROOM_NAME, TV_MAX_PER_ACCOUNT, TV_REMEMBER_IDLE_MS, TV_SESSION_TTL_MS, TV_TICKET_TTL_MS, tvPollResponseSchema, tvSeatSessionSchema, tvTicketResponseSchema } from "@topdown/shared";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { accountsRepo, adminsRepo, isAdminAccount } from "../db/accountsRepo";
import { type Database, openPglite } from "../db/client";
import { deviceTokensRepo } from "../db/deviceTokensRepo";
import { progressRepo } from "../db/progressRepo";
import { savedRunsRepo } from "../db/savedRunsRepo";
import { accountRowForTest, accountStateForTest, ageTvTokensForTest, countRunRewards } from "../db/testQueries";
import { tvTokensRepo } from "../db/tvTokensRepo";
import { MAX_TV_WRONG_CODES_PER_ACCOUNT, MAX_TV_WRONG_CODES_PER_IP } from "../net/limits";
import { serverBalance } from "../rooms/RunRoom";
import { hashGuestToken } from "../run/lobby";
import { bootTestServer } from "../test/bootTestServer";
import { mintGuestToken } from "./guestSession";
import { readTicket, verifyTicket } from "./ticket";
import { labelFromUserAgent } from "./tvLinkRoutes";

const SECRET = "test-secret-".padEnd(48, "y");

describe("Story 17.5a: sign in on the TV with your phone (routes, PGlite)", () => {
  let database: Database;
  let port: number;
  let colyseus: Awaited<ReturnType<typeof bootTestServer>>["colyseus"];

  beforeAll(async () => {
    database = openPglite();
    const booted = await bootTestServer({ database, sessionSecret: SECRET });
    port = booted.port;
    colyseus = booted.colyseus;
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    await colyseus.cleanup();
  });
  afterAll(async () => {
    await colyseus.shutdown();
  });

  interface Reply<T = Record<string, unknown>> {
    status: number;
    body: T & { message?: string };
    cookie: string | null;
  }
  async function post<T = Record<string, unknown>>(path: string, body: unknown, opts: { cookie?: string; ip?: string; ua?: string } = {}): Promise<Reply<T>> {
    const headers: Record<string, string> = { "content-type": "application/json", "x-real-ip": opts.ip ?? "10.1.0.1" };
    if (opts.cookie !== undefined) headers.cookie = `__Host-tdg=${opts.cookie}`;
    if (opts.ua !== undefined) headers["user-agent"] = opts.ua;
    const res = await fetch(`http://127.0.0.1:${port}${path}`, { method: "POST", headers, body: JSON.stringify(body) });
    const text = await res.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { message: text };
    }
    return { status: res.status, body: parsed as T & { message?: string }, cookie: res.headers.get("set-cookie") };
  }

  let n = 0;
  /** A phone: a device token whose account has `supplies`; with `username` it is a full account (no Argon2 here). */
  async function phone(opts: { username?: boolean; supplies?: number } = {}): Promise<{ token: string; id: string; username: string | null }> {
    const token = mintGuestToken();
    const a = await accountsRepo(database).createGuest(hashGuestToken(token), "");
    const username = opts.username === false ? null : `tv_user_${++n}`;
    if (username !== null) expect(await accountsRepo(database).setCredentials(a.id, { username, passwordHash: "p", recoveryCodeHash: "r" })).toBe("ok");
    if (opts.supplies) await progressRepo(database).addSupplies(randomUUID(), a.id, () => ({ supplies: opts.supplies as number, breakdown: {} }));
    return { token, id: a.id, username };
  }
  type Ticket = { ticketId: string; code: string; seatToken: string; expiresInMs: number };
  const newTicket = async (label?: string): Promise<Ticket> => {
    const r = await post<Ticket>("/account/tv/ticket", label === undefined ? {} : { label }, { ua: "Mozilla/5.0 (Windows NT 10.0) Chrome/130.0 Safari/537.36" });
    expect(r.status).toBe(200);
    return tvTicketResponseSchema.parse(r.body);
  };
  const poll = async (t: Pick<Ticket, "ticketId" | "seatToken">) => tvPollResponseSchema.parse((await post("/account/tv/poll", { ticketId: t.ticketId, seatToken: t.seatToken })).body);
  /** A TV seat signed in as `who` (the whole flow: ticket → approve → poll). */
  async function signedInSeat(who: { token: string }, remember = false): Promise<Ticket> {
    const t = await newTicket();
    expect((await post("/account/tv/approve", { ticketId: t.ticketId, remember }, { cookie: who.token })).status).toBe(200);
    return t;
  }
  const joinOptions = (name: string, guestToken: string, ticket?: string) => ({ name, balanceVersion: serverBalance.version, mapVersion: DOWNTOWN_MAP.version, netProtocolVersion: NET_PROTOCOL_VERSION, guestToken, ...(ticket ? { ticket } : {}) });
  const refusal = async (p: Promise<unknown>): Promise<string> => p.then(() => "joined", (e: unknown) => (e as { message?: string }).message ?? "refused");

  // ── AC 1–3: the ticket, the question, the answer ──

  it("the whole sign-in: ticket → the phone finds it → Yes → the TV's poll gets a seat session of that account", async () => {
    const me = await phone({ supplies: 250 });
    const t = await newTicket("Living room");
    expect(t.expiresInMs).toBeGreaterThan(TV_TICKET_TTL_MS - 5000);
    expect(await poll(t)).toEqual({ status: "waiting" });
    const found = await post("/account/tv/find", { ticketId: t.ticketId }, { cookie: me.token });
    expect(found.status).toBe(200);
    expect(found.body).toMatchObject({ kind: "link", ticketId: t.ticketId, label: "Living room" });
    expect(JSON.stringify(found.body)).not.toContain(t.seatToken); // the phone never sees the seat token
    const yes = await post("/account/tv/approve", { ticketId: t.ticketId, remember: false }, { cookie: me.token });
    expect(yes.status).toBe(200);
    expect(yes.cookie).toBeNull();
    const done = await poll(t);
    if (done.status !== "approved") throw new Error(`expected approved, got ${done.status}`);
    expect(done.remembered).toBe(false);
    expect(done.session).toMatchObject({ kind: "account", token: t.seatToken, account: { username: me.username }, remembered: false });
    expect(done.session.progress).toMatchObject({ supplies: 250 });
    expect(done.session.expiresAt).toBeGreaterThan(Date.now() + TV_SESSION_TTL_MS - 60_000);
    // The join ticket names the account and is bound to the seat token (the room accepts only the pair).
    expect(verifyTicket(done.session.ticket, SECRET, hashGuestToken(t.seatToken))).toBe(me.id);
    expect(readTicket(done.session.ticket, SECRET)?.accountId).toBe(me.id);
  });

  it("the label comes from the TV, cleaned and cut; without one the server names the browser", async () => {
    const me = await phone();
    const named = await newTicket("  Sofa\u0000\n TV with a very long name indeed  ");
    expect((await post("/account/tv/find", { ticketId: named.ticketId }, { cookie: me.token })).body.label).toBe("Sofa TV with a very long");
    const plain = await newTicket();
    expect((await post("/account/tv/find", { ticketId: plain.ticketId }, { cookie: me.token })).body.label).toBe("Chrome on Windows");
    expect(labelFromUserAgent("Mozilla/5.0 (Macintosh; Intel Mac OS X 14) AppleWebKit/605 Version/17 Safari/605")).toBe("Safari on Mac");
    expect(labelFromUserAgent(undefined)).toBe("TV");
  });

  it("No: the TV's poll says refused, and the ticket can't be approved afterwards", async () => {
    const me = await phone();
    const t = await newTicket();
    expect((await post("/account/tv/refuse", { ticketId: t.ticketId }, { cookie: me.token })).status).toBe(200);
    expect(await poll(t)).toEqual({ status: "refused" });
    expect((await post("/account/tv/approve", { ticketId: t.ticketId, remember: true }, { cookie: me.token })).status).toBe(404);
    expect((await post("/account/tv/session", { token: t.seatToken })).status).toBe(401);
  });

  it("EXPLOIT reused ticket: a second Yes (the same or another account) is refused and changes nothing", async () => {
    const me = await phone();
    const other = await phone();
    const t = await signedInSeat(me);
    for (const who of [me, other]) {
      const again = await post("/account/tv/approve", { ticketId: t.ticketId, remember: true }, { cookie: who.token });
      expect(again.status).toBe(404);
      expect(again.body.message).toBe("tv_ticket_gone");
    }
    expect((await post("/account/tv/find", { ticketId: t.ticketId }, { cookie: other.token })).status).toBe(404);
    expect((await post("/account/tv/list", {}, { cookie: other.token })).body.tvs).toEqual([]);
    const s = await post("/account/tv/session", { token: t.seatToken });
    expect(s.body).toMatchObject({ account: { username: me.username }, remembered: false });
  });

  it("EXPLOIT expired ticket: after 2 minutes find, approve and poll all say it is gone, and no token was made", async () => {
    const me = await phone();
    const t = await newTicket();
    const real = Date.now();
    vi.spyOn(Date, "now").mockImplementation(() => real + TV_TICKET_TTL_MS + 1);
    expect((await post("/account/tv/find", { ticketId: t.ticketId }, { cookie: me.token })).status).toBe(404);
    expect((await post("/account/tv/find", { code: t.code }, { cookie: me.token })).status).toBe(404);
    expect((await post("/account/tv/approve", { ticketId: t.ticketId, remember: false }, { cookie: me.token })).status).toBe(404);
    expect(await poll(t)).toEqual({ status: "gone" });
    vi.restoreAllMocks();
    expect((await post("/account/tv/session", { token: t.seatToken })).status).toBe(401);
  });

  it("EXPLOIT photo of the QR code: polling with the ticket id but not the seat token gets nothing, before and after the Yes", async () => {
    const me = await phone();
    const t = await newTicket();
    const guess = { ticketId: t.ticketId, seatToken: mintGuestToken() };
    expect(await poll(guess)).toEqual({ status: "gone" });
    await post("/account/tv/approve", { ticketId: t.ticketId, remember: false }, { cookie: me.token });
    expect(await poll(guess)).toEqual({ status: "gone" });
    expect((await post("/account/tv/session", { token: guess.seatToken })).status).toBe(401);
    expect((await post("/account/tv/session", { token: t.ticketId })).status).toBe(401); // the public id is not a token
  });

  it("EXPLOIT approving for someone else: no cookie, a guest phone and a body that names an account are all refused", async () => {
    const victim = await phone();
    const guest = await phone({ username: false });
    const t = await newTicket();
    expect((await post("/account/tv/approve", { ticketId: t.ticketId, remember: true })).status).toBe(401);
    const asGuest = await post("/account/tv/approve", { ticketId: t.ticketId, remember: true }, { cookie: guest.token });
    expect([asGuest.status, asGuest.body.message]).toEqual([401, "need_account"]);
    expect((await post("/account/tv/find", { ticketId: t.ticketId }, { cookie: guest.token })).body.message).toBe("need_account");
    // An account id (or a username) in the body is not part of the contract: the strict schema refuses the whole call.
    for (const extra of [{ accountId: victim.id }, { username: victim.username }, { account: victim.id }]) {
      expect((await post("/account/tv/approve", { ticketId: t.ticketId, remember: true, ...extra }, { cookie: guest.token })).status).toBe(400);
    }
    expect(await poll(t)).toEqual({ status: "waiting" }); // still unanswered
    expect((await post("/account/tv/list", {}, { cookie: victim.token })).body.tvs).toEqual([]);
  });

  // ── AC 4: the 6-digit code ──

  it("the 6-digit code leads to the same ticket", async () => {
    const me = await phone();
    const t = await newTicket("Den");
    const found = await post("/account/tv/find", { code: t.code }, { cookie: me.token });
    expect(found.body).toMatchObject({ kind: "link", ticketId: t.ticketId, label: "Den" });
    expect((await post("/account/tv/find", { code: "12345" }, { cookie: me.token })).status).toBe(400);
    expect((await post("/account/tv/find", { code: t.code, ticketId: t.ticketId }, { cookie: me.token })).status).toBe(400);
  });

  it("EXPLOIT guessed code flood: 5 wrong codes per account, then even the right code is refused", async () => {
    const me = await phone();
    const t = await newTicket();
    const wrong = t.code === "000000" ? "000001" : "000000";
    for (let i = 0; i < MAX_TV_WRONG_CODES_PER_ACCOUNT; i++) expect((await post("/account/tv/find", { code: wrong }, { cookie: me.token, ip: `10.2.0.${i + 1}` })).status).toBe(404);
    const blocked = await post("/account/tv/find", { code: t.code }, { cookie: me.token, ip: "10.2.0.99" });
    expect([blocked.status, blocked.body.message]).toEqual([429, "rate_limited"]);
    // Another account from another address is not affected, and the QR link still works for the blocked one.
    const other = await phone();
    expect((await post("/account/tv/find", { code: t.code }, { cookie: other.token, ip: "10.2.1.1" })).status).toBe(200);
    expect((await post("/account/tv/find", { ticketId: t.ticketId }, { cookie: me.token, ip: "10.2.0.99" })).status).toBe(200);
  });

  it("EXPLOIT guessed code flood: 10 wrong codes per address across many accounts, then that address is refused", async () => {
    const t = await newTicket();
    const wrong = t.code === "000000" ? "000001" : "000000";
    const accounts = await Promise.all(Array.from({ length: 4 }, () => phone()));
    for (let i = 0; i < MAX_TV_WRONG_CODES_PER_IP; i++) expect((await post("/account/tv/find", { code: wrong }, { cookie: accounts[i % 3]!.token, ip: "10.3.0.1" })).status).toBe(404);
    expect((await post("/account/tv/find", { code: t.code }, { cookie: accounts[3]!.token, ip: "10.3.0.1" })).status).toBe(429);
    expect((await post("/account/tv/find", { code: t.code }, { cookie: accounts[3]!.token, ip: "10.3.0.2" })).status).toBe(200);
  });

  it("a right code is never counted as a wrong one", async () => {
    const me = await phone();
    const t = await newTicket();
    for (let i = 0; i < MAX_TV_WRONG_CODES_PER_ACCOUNT + 3; i++) expect((await post("/account/tv/find", { code: t.code }, { cookie: me.token })).status).toBe(200);
  });

  it("tickets are limited per address (20 a minute), before any work", async () => {
    for (let i = 0; i < 20; i++) expect((await post("/account/tv/ticket", {}, { ip: "10.4.0.1" })).status).toBe(200);
    expect((await post("/account/tv/ticket", {}, { ip: "10.4.0.1" })).status).toBe(429);
    expect((await post("/account/tv/ticket", {}, { ip: "10.4.0.2" })).status).toBe(200);
  });

  // ── AC 5: the token can only play ──

  it("EXPLOIT a play-only token on every account endpoint: each one refuses it and the account is untouched", async () => {
    const me = await phone({ supplies: 100_000 });
    await adminsRepo(database).setAdmin((me.username as string).toLowerCase(), true);
    const seat = await signedInSeat(me, true);
    const tv = seat.seatToken;
    const before = await accountStateForTest(database, me.id);
    const cookie = { cookie: tv };
    const id = randomUUID();
    const calls: [string, unknown, number[]][] = [
      ["/account/unlock", { unlockId: "assault_rifle", requestId: id }, [401]],
      ["/account/training", { boost: "max_hp", level: 1, requestId: id }, [401]],
      ["/account/look", { look: "" }, [401]],
      ["/account/settings", { settings: { haptics: false } }, [401]],
      ["/account/upgrade", { username: "thief_name", password: "a long password 1" }, [401]],
      ["/account/logout", {}, [409, 401]],
      // the token is nobody's device: a login or a recovery with it needs the password or the code like anyone else
      ["/account/login", { username: me.username, password: "not the password 1" }, [401, 429]],
      ["/account/recover", { username: me.username, code: "ABCD-EFGH-JKLM-NPQR", newPassword: "a new long password 1" }, [401, 400, 429]],
      ["/account/delete", { password: "p" }, [401]],
      ["/account/delete", {}, [401]],
      ["/account/report", { note: "x", lines: [], context: {} }, [401, 400]],
      ["/account/feedback/mine", {}, [401]],
      ["/account/feedback/answer", { assetId: "zombies/walker_a", verdict: "keep" }, [401]],
      ["/account/feedback/all", {}, [401]],
      // …and with the token in the body, where a route reads the device token from it
      ["/account/feedback/mine", { deviceToken: tv }, [401]],
      ["/account/feedback/all", { deviceToken: tv }, [401]],
      // the TV-link phone calls: a TV can't sign another TV in, take a guest's rewards, list or remove
      ["/account/tv/find", { ticketId: (await newTicket()).ticketId }, [401]],
      ["/account/tv/approve", { ticketId: (await newTicket()).ticketId, remember: true }, [401]],
      ["/account/tv/accept", { ticketId: (await newTicket()).ticketId }, [401]],
      ["/account/tv/list", {}, [401]],
      ["/account/tv/remove", { id: randomUUID() }, [401]],
    ];
    for (const [path, body, statuses] of calls) {
      const r = await post(path, body, cookie);
      expect(statuses, `${path} answered ${r.status} ${JSON.stringify(r.body)}`).toContain(r.status);
      expect(r.cookie, path).toBeNull();
    }
    // Saved games: the list is empty for it and nothing is deleted.
    expect((await post("/saved-runs", {}, cookie)).body).toEqual([]);
    expect((await post("/saved-runs/delete", { id: randomUUID() }, cookie)).body).toEqual({ deleted: false });
    // The device session never adopts it: no account, no ticket, and it does not become a device.
    const s = await post("/account/session", { deviceToken: tv }, cookie);
    expect(s.body).toMatchObject({ saved: false, ticket: null, account: null });
    expect(await accountsRepo(database).findByTokenHash(hashGuestToken(tv))).toBeNull();
    // Admin: the seat's account lookup carries no admin mark (the cheat gate reads `findByTokenHash`: nobody).
    const seatAccount = await accountsRepo(database).findSeatByTokenHash(hashGuestToken(tv));
    expect(seatAccount?.id).toBe(me.id);
    expect(isAdminAccount(seatAccount!)).toBe(false);
    expect(await accountStateForTest(database, me.id)).toBe(before);
    // …while the account's own phone still can (the refusals above were about the token, not the request).
    const mine = await post("/account/unlock", { unlockId: "assault_rifle", requestId: randomUUID() }, { cookie: me.token });
    expect(mine.body).toMatchObject({ ok: true });
  });

  it("EXPLOIT a full account's phone token is never accepted from a body by the seat session", async () => {
    const me = await phone();
    const r = await post("/account/tv/session", { token: me.token });
    expect([r.status, r.body.message]).toEqual([401, "tv_gone"]);
  });

  it("a play-only seat joins a room as the account, never renames it, and the account can't hold a second seat there", async () => {
    const me = await phone();
    await accountsRepo(database).setDisplayName(me.id, "Mo");
    const seat = await signedInSeat(me);
    const session = tvSeatSessionSchema.parse((await post("/account/tv/session", { token: seat.seatToken })).body);
    const host = await colyseus.sdk.create(RUN_ROOM_NAME, { intent: "create", ...joinOptions("TV seat one", seat.seatToken, session.ticket) });
    try {
      // The phone of the same account joining the same room: the same account already holds a seat (7.1 `sameSeat`).
      const mine = await post<{ ticket: string }>("/account/session", {}, { cookie: me.token });
      expect(await refusal(colyseus.sdk.joinById(host.roomId, { intent: "join", ...joinOptions("Mo", me.token, mine.body.ticket) }))).toBe("already_joined");
      // …and so does a second TV seat signed in as the same account.
      const second = await signedInSeat(me);
      const s2 = tvSeatSessionSchema.parse((await post("/account/tv/session", { token: second.seatToken })).body);
      expect(await refusal(colyseus.sdk.joinById(host.roomId, { intent: "join", ...joinOptions("Again", second.seatToken, s2.ticket) }))).toBe("already_joined");
      await new Promise((r) => setTimeout(r, 150)); // the best-effort name save of the join
      expect((await accountRowForTest(database, me.id))?.displayName).toBe("Mo"); // B11: not "TV seat one"
    } finally {
      await host.leave();
    }
    // A phone's own join still saves its name (7.1 AC 7 unchanged).
    const mine = await post<{ ticket: string }>("/account/session", {}, { cookie: me.token });
    const own = await colyseus.sdk.create(RUN_ROOM_NAME, { intent: "create", ...joinOptions("Momo", me.token, mine.body.ticket) });
    await vi.waitFor(async () => expect((await accountRowForTest(database, me.id))?.displayName).toBe("Momo"));
    await own.leave();
  });

  // ── AC 6, 7: lifetimes, the list, Remove, Forget ──

  it("the phone lists its TVs (label, date, remembered or until when) and nobody else's", async () => {
    const me = await phone();
    const other = await phone();
    await signedInSeat(me, true);
    const t = await newTicket("Game room");
    await post("/account/tv/approve", { ticketId: t.ticketId, remember: false }, { cookie: me.token });
    await signedInSeat(other, true);
    const list = (await post<{ tvs: { id: string; label: string; createdAt: number; remembered: boolean; expiresAt: number | null }[] }>("/account/tv/list", {}, { cookie: me.token })).body.tvs;
    expect(list).toHaveLength(2);
    expect(list.map((x) => x.remembered).sort()).toEqual([false, true]);
    const session = list.find((x) => !x.remembered)!;
    expect(session.label).toBe("Game room");
    expect(session.expiresAt).toBeGreaterThan(Date.now() + TV_SESSION_TTL_MS - 60_000);
    expect(list.find((x) => x.remembered)!.expiresAt).toBeNull();
    expect(JSON.stringify(list)).not.toContain(hashGuestToken(t.seatToken)); // ids, never hashes
    expect((await post("/account/tv/list", {}, { cookie: other.token })).body.tvs).toHaveLength(1);
  });

  it("EXPLOIT a removed TV's token: no session, no join ticket, and a join with its old ticket is seated without the account", async () => {
    const me = await phone();
    const seat = await signedInSeat(me, true);
    const old = tvSeatSessionSchema.parse((await post("/account/tv/session", { token: seat.seatToken })).body);
    const list = (await post<{ tvs: { id: string }[] }>("/account/tv/list", {}, { cookie: me.token })).body.tvs;
    // Someone else can't remove it.
    const other = await phone();
    expect((await post("/account/tv/remove", { id: list[0]!.id }, { cookie: other.token })).status).toBe(200);
    expect((await post("/account/tv/session", { token: seat.seatToken })).status).toBe(200);
    expect((await post("/account/tv/remove", { id: list[0]!.id }, { cookie: me.token })).status).toBe(200);
    const gone = await post("/account/tv/session", { token: seat.seatToken });
    expect([gone.status, gone.body.message]).toEqual([401, "tv_gone"]);
    expect((await post("/account/tv/list", {}, { cookie: me.token })).body.tvs).toEqual([]);
    // Its still-valid 10-minute join ticket no longer seats the account: the phone of that account can join the same
    // room (were the TV seat the account, the phone would be refused `already_joined`).
    const room = await colyseus.sdk.create(RUN_ROOM_NAME, { intent: "create", ...joinOptions("Old TV", seat.seatToken, old.ticket) });
    try {
      const mine = await post<{ ticket: string }>("/account/session", {}, { cookie: me.token });
      const phoneSeat = await colyseus.sdk.joinById(room.roomId, { intent: "join", ...joinOptions("Me", me.token, mine.body.ticket) });
      await phoneSeat.leave();
    } finally {
      await room.leave();
    }
  });

  it("the TV's own Forget me kills its token; forgetting twice or an unknown token is fine", async () => {
    const me = await phone();
    const seat = await signedInSeat(me, true);
    expect((await post("/account/tv/forget", { token: seat.seatToken })).body).toEqual({ ok: true });
    expect((await post("/account/tv/session", { token: seat.seatToken })).status).toBe(401);
    expect((await post("/account/tv/forget", { token: seat.seatToken })).status).toBe(200);
    expect((await post("/account/tv/list", {}, { cookie: me.token })).body.tvs).toEqual([]);
    // A phone's device token is not a TV token: forgetting it does nothing.
    expect((await post("/account/tv/forget", { token: me.token })).status).toBe(200);
    expect((await accountsRepo(database).findByTokenHash(hashGuestToken(me.token)))?.id).toBe(me.id);
  });

  it("not remembered: dead 12 hours after the Yes (session, list and room); remembered: alive then, dead after 90 days unused", async () => {
    const me = await phone();
    const short = await signedInSeat(me, false);
    const long = await signedInSeat(me, true);
    await ageTvTokensForTest(database, me.id, TV_SESSION_TTL_MS - 60_000);
    expect((await post("/account/tv/session", { token: short.seatToken })).status).toBe(200);
    await ageTvTokensForTest(database, me.id, 61_000);
    expect((await post("/account/tv/session", { token: short.seatToken })).status).toBe(401);
    expect(await accountsRepo(database).findSeatByTokenHash(hashGuestToken(short.seatToken))).toBeNull();
    expect((await post("/account/tv/session", { token: long.seatToken })).status).toBe(200);
    expect((await post("/account/tv/list", {}, { cookie: me.token })).body.tvs).toHaveLength(1);
    await ageTvTokensForTest(database, me.id, TV_REMEMBER_IDLE_MS);
    expect((await post("/account/tv/session", { token: long.seatToken })).status).toBe(401);
    expect(await accountsRepo(database).findSeatByTokenHash(hashGuestToken(long.seatToken))).toBeNull();
    expect((await post("/account/tv/list", {}, { cookie: me.token })).body.tvs).toEqual([]);
  });

  it("a remembered TV that is used stays: a seat session marks it used (once a day)", async () => {
    const me = await phone();
    const seat = await signedInSeat(me, true);
    await ageTvTokensForTest(database, me.id, TV_REMEMBER_IDLE_MS - 3_600_000);
    expect((await post("/account/tv/session", { token: seat.seatToken })).status).toBe(200);
    await vi.waitFor(async () => {
      await ageTvTokensForTest(database, me.id, 0);
      const s = await tvTokensRepo(database, { now: () => Date.now() + 7_200_000 }).findSeat(hashGuestToken(seat.seatToken));
      expect(s).not.toBeNull(); // 2 hours later it would be past 90 days, had the session not marked it
    });
  });

  it(`the ninth TV drops the one unused the longest (at most ${TV_MAX_PER_ACCOUNT})`, async () => {
    const me = await phone();
    const seats: Ticket[] = [];
    for (let i = 0; i < TV_MAX_PER_ACCOUNT; i++) {
      seats.push(await signedInSeat(me, true));
      await ageTvTokensForTest(database, me.id, 60_000); // each older than the next
    }
    const ninth = await signedInSeat(me, true);
    expect((await post("/account/tv/list", {}, { cookie: me.token })).body.tvs).toHaveLength(TV_MAX_PER_ACCOUNT);
    expect((await post("/account/tv/session", { token: seats[0]!.seatToken })).status).toBe(401);
    expect((await post("/account/tv/session", { token: seats[1]!.seatToken })).status).toBe(200);
    expect((await post("/account/tv/session", { token: ninth.seatToken })).status).toBe(200);
  });

  it("a password reset signs every TV out; logging the phone out does not", async () => {
    const me = await phone();
    const seat = await signedInSeat(me, true);
    const fresh = mintGuestToken();
    expect((await deviceTokensRepo(database).logOut(hashGuestToken(me.token), hashGuestToken(fresh))).outcome).toBe("ok");
    expect((await post("/account/tv/session", { token: seat.seatToken })).status).toBe(200);
    const back = mintGuestToken();
    const r = await deviceTokensRepo(database).logIn({ oldTokenHash: null, newTokenHash: hashGuestToken(back), accountId: me.id, credentials: { expectRecoveryHash: "r", passwordHash: "p2", recoveryCodeHash: "r2" } });
    expect(r.outcome).toBe("ok");
    expect((await post("/account/tv/session", { token: seat.seatToken })).status).toBe(401);
    expect((await post("/account/tv/list", {}, { cookie: back })).body.tvs).toEqual([]);
  });

  it("Delete my progress is refused while a TV seat of the account is in a room, and removes the TVs when it goes through", async () => {
    const me = await phone({ username: false });
    // A guest can't approve, so make the row the way an approval does for an account, then use a guest delete (no Argon2).
    const full = await phone();
    const seat = await signedInSeat(full, true);
    const session = tvSeatSessionSchema.parse((await post("/account/tv/session", { token: seat.seatToken })).body);
    expect(await accountsRepo(database).deviceHashes(full.id)).toContain(hashGuestToken(seat.seatToken));
    const room = await colyseus.sdk.create(RUN_ROOM_NAME, { intent: "create", ...joinOptions("TV", seat.seatToken, session.ticket) });
    try {
      // The repository refuses a TV row the route did not room-check (a seat approved meanwhile).
      const r = await accountsRepo(database).deleteAccount(hashGuestToken(full.token), full.id, "p", new Set([hashGuestToken(full.token)]));
      expect(r.outcome).toBe("new_device");
    } finally {
      await room.leave();
    }
    const done = await accountsRepo(database).deleteAccount(hashGuestToken(full.token), full.id, "p", new Set(await accountsRepo(database).deviceHashes(full.id)));
    expect(done.outcome).toBe("deleted");
    expect((await post("/account/tv/session", { token: seat.seatToken })).status).toBe(401);
    expect(me.username).toBeNull();
  });

  it("the Delete call itself answers Leave the game first while a TV seat of the account is in a room, then deletes the TVs with it", async () => {
    // A real account through the real routes (a real password hash for Delete).
    const first = await post<{ deviceToken: string }>("/account/session", {}, { ip: "10.6.0.1" });
    const cookie = first.body.deviceToken;
    const name = `tv_del_${++n}`;
    expect((await post("/account/upgrade", { username: name, password: "couch-coop-horde-17" }, { cookie, ip: "10.6.0.1" })).status).toBe(200);
    const seat = await signedInSeat({ token: cookie }, true);
    const session = tvSeatSessionSchema.parse((await post("/account/tv/session", { token: seat.seatToken })).body);
    const room = await colyseus.sdk.create(RUN_ROOM_NAME, { intent: "create", ...joinOptions("TV", seat.seatToken, session.ticket) });
    try {
      const no = await post("/account/delete", { password: "couch-coop-horde-17" }, { cookie, ip: "10.6.0.1" });
      expect([no.status, no.body.message]).toEqual([409, "in_room"]);
      expect((await post("/account/tv/session", { token: seat.seatToken })).status).toBe(200);
    } finally {
      await room.leave();
    }
    await vi.waitFor(async () => expect((await post("/account/delete", { password: "couch-coop-horde-17" }, { cookie, ip: "10.6.0.1" })).status).toBe(200), { timeout: 10_000, interval: 500 });
    expect((await post("/account/tv/session", { token: seat.seatToken })).status).toBe(401);
  });

  // ── B12: guest seats ──

  it("the seat session makes a guest seat without a cookie and finds it again by its token", async () => {
    const a = await post("/account/tv/session", {});
    expect(a.status).toBe(200);
    expect(a.cookie).toBeNull();
    const first = tvSeatSessionSchema.parse(a.body);
    expect(first).toMatchObject({ kind: "guest", account: { username: null }, remembered: false, expiresAt: null });
    const b = await post("/account/tv/session", {});
    expect(tvSeatSessionSchema.parse(b.body).token).not.toBe(first.token); // each seat its own guest
    const again = tvSeatSessionSchema.parse((await post("/account/tv/session", { token: first.token })).body);
    expect(readTicket(again.ticket, SECRET)?.accountId).toBe(readTicket(first.ticket, SECRET)?.accountId);
    expect((await post("/account/tv/session", { token: mintGuestToken() })).status).toBe(401); // an unknown token is not adopted
  });

  // ── AC 8: the guest claim ──

  /** A TV guest seat that banked `supplies` in a run; returns its token, account id and the run. */
  async function guestSeatWithRun(supplies: number, runId = randomUUID()): Promise<{ token: string; id: string; runId: string }> {
    const s = tvSeatSessionSchema.parse((await post("/account/tv/session", {})).body);
    const id = readTicket(s.ticket, SECRET)!.accountId;
    const r = await progressRepo(database).addSupplies(runId, id, () => ({ supplies, breakdown: { lines: [] } }), { statsDelta: { kills: 12, revives: 1, barricades: 0, runs: 1 }, grant: () => ({ cosmetics: ["hat:cap_red"], districts: [], breakdown: {} }) });
    expect(r.banked).toBe(true);
    return { token: s.token, id, runId };
  }
  type Claim = { ticketId: string; code: string; expiresInMs: number };

  it("the whole claim: the TV makes a code for its guest seat's run, the phone takes it, the rewards are on the account", async () => {
    const me = await phone({ supplies: 1000 });
    const guest = await guestSeatWithRun(180);
    const made = await post<Claim>("/account/tv/claim", { token: guest.token, runId: guest.runId });
    expect(made.status).toBe(200);
    expect(await poll({ ticketId: made.body.ticketId, seatToken: guest.token })).toEqual({ status: "waiting" });
    const found = await post("/account/tv/find", { code: made.body.code }, { cookie: me.token });
    expect(found.body).toMatchObject({ kind: "claim", ticketId: made.body.ticketId, supplies: 180 });
    const taken = await post<{ supplies: number; progress: { supplies: number; lifetimeSupplies: number; cosmetics: string[] } }>("/account/tv/accept", { ticketId: made.body.ticketId }, { cookie: me.token });
    expect(taken.status).toBe(200);
    expect(taken.body.supplies).toBe(180);
    expect(taken.body.progress).toMatchObject({ supplies: 1180, lifetimeSupplies: 1180, cosmetics: ["hat:cap_red"] });
    const p = await progressRepo(database).get(me.id);
    expect(p).toMatchObject({ supplies: 1180, lifetimeSupplies: 1180, stats: { kills: 12, revives: 1, runs: 1 } }); // what a run normally banks
    expect((await accountRowForTest(database, guest.id))?.mergedInto).toBe(me.id);
    expect(await poll({ ticketId: made.body.ticketId, seatToken: guest.token })).toEqual({ status: "claimed", name: me.username });
    // The guest seat's identity is over: the TV asks for a new guest.
    expect((await post("/account/tv/session", { token: guest.token })).status).toBe(401);
  });

  it("review M1: a guest seat that carries an older run: the phone is asked for exactly what it then gets (the whole balance)", async () => {
    const me = await phone({ supplies: 1000 });
    const guest = await guestSeatWithRun(5000); // an older run of the same guest seat
    const runId = randomUUID();
    expect((await progressRepo(database).addSupplies(runId, guest.id, () => ({ supplies: 180, breakdown: {} }))).banked).toBe(true); // this run
    const made = await post<Claim>("/account/tv/claim", { token: guest.token, runId });
    const found = await post<{ supplies: number }>("/account/tv/find", { ticketId: made.body.ticketId }, { cookie: me.token });
    expect(found.body.supplies).toBe(5180);
    const taken = await post<{ supplies: number; progress: { supplies: number } }>("/account/tv/accept", { ticketId: made.body.ticketId }, { cookie: me.token });
    expect(taken.body.supplies).toBe(found.body.supplies); // question == result
    expect(taken.body.progress.supplies).toBe(1000 + 5180);
    expect((await progressRepo(database).get(me.id))?.supplies).toBe(6180);
  });

  it("re-review L-a/L-b: the result is the account's real gain, a refund for an unlock both own included", async () => {
    const me = await phone({ supplies: 100_000 });
    const guest = await guestSeatWithRun(100_000);
    const buy = (cookie: string) => post<{ ok: boolean; progress: { supplies: number } }>("/account/unlock", { unlockId: "assault_rifle", requestId: randomUUID() }, { cookie });
    const mine = await buy(me.token);
    const theirs = await buy(guest.token);
    expect([mine.body.ok, theirs.body.ok]).toEqual([true, true]);
    const price = 100_000 - mine.body.progress.supplies;
    expect(price).toBeGreaterThan(0);
    const guestBalance = theirs.body.progress.supplies; // 100,000 − price
    const made = await post<Claim>("/account/tv/claim", { token: guest.token, runId: guest.runId });
    const found = await post<{ supplies: number }>("/account/tv/find", { ticketId: made.body.ticketId }, { cookie: me.token });
    expect(found.body.supplies).toBe(guestBalance); // the question: the guest's balance
    const taken = await post<{ supplies: number; progress: { supplies: number } }>("/account/tv/accept", { ticketId: made.body.ticketId }, { cookie: me.token });
    expect(taken.body.progress.supplies).toBe(mine.body.progress.supplies + guestBalance + price); // the merge refunds the second copy
    expect(taken.body.supplies).toBe(guestBalance + price); // the result says what really arrived
    expect(taken.body.supplies).toBe(taken.body.progress.supplies - mine.body.progress.supplies);
  });

  it("review L5: a seat token whose hash is already a phone's device token is never approved as a TV token", async () => {
    const me = await phone();
    const victim = await phone();
    const r = await tvTokensRepo(database).approve({ phoneTokenHash: hashGuestToken(me.token), seatTokenHash: hashGuestToken(victim.token), label: "", remembered: true });
    expect(r.outcome).toBe("taken");
    expect(await tvTokensRepo(database).list(me.id)).toEqual([]);
    expect((await accountsRepo(database).findSeatByTokenHash(hashGuestToken(victim.token)))?.id).toBe(victim.id); // still the victim's own device
  });

  it("EXPLOIT a claim twice: the same ticket, a new ticket and another account all get nothing more", async () => {
    const me = await phone();
    const other = await phone();
    const guest = await guestSeatWithRun(90);
    const made = await post<Claim>("/account/tv/claim", { token: guest.token, runId: guest.runId });
    expect((await post("/account/tv/accept", { ticketId: made.body.ticketId }, { cookie: me.token })).status).toBe(200);
    for (const who of [me, other]) expect((await post("/account/tv/accept", { ticketId: made.body.ticketId }, { cookie: who.token })).status).toBe(404);
    const again = await post("/account/tv/claim", { token: guest.token, runId: guest.runId });
    expect([again.status, again.body.message]).toEqual([409, "claim_nothing"]);
    expect((await progressRepo(database).get(me.id))?.supplies).toBe(90);
    expect((await progressRepo(database).get(other.id))?.supplies ?? 0).toBe(0);
    // A late bank or top-up of the claimed seat pays the account once and never twice (7.6 / 8.4–8.6).
    const late = await progressRepo(database).addSupplies(guest.runId, guest.id, () => ({ supplies: 90, breakdown: {} }));
    expect(late.banked).toBe(false);
    expect((await progressRepo(database).get(me.id))?.supplies).toBe(90);
  });

  it("EXPLOIT two claim tickets alive for one guest seat: only the newest exists, and it pays once", async () => {
    const me = await phone();
    const guest = await guestSeatWithRun(70);
    const one = await post<Claim>("/account/tv/claim", { token: guest.token, runId: guest.runId });
    const two = await post<Claim>("/account/tv/claim", { token: guest.token, runId: guest.runId });
    expect((await post("/account/tv/accept", { ticketId: one.body.ticketId }, { cookie: me.token })).status).toBe(404);
    const [a, b] = await Promise.all([post("/account/tv/accept", { ticketId: two.body.ticketId }, { cookie: me.token }), post("/account/tv/accept", { ticketId: two.body.ticketId }, { cookie: me.token })]);
    expect([a.status, b.status].sort()).toEqual([200, 404]);
    expect((await progressRepo(database).get(me.id))?.supplies).toBe(70);
  });

  it("EXPLOIT a claim by an account that played in the same run: refused, nothing moves, and someone else can still claim", async () => {
    const runId = randomUUID();
    const played = await phone();
    await progressRepo(database).addSupplies(runId, played.id, () => ({ supplies: 200, breakdown: {} }));
    const guest = await guestSeatWithRun(150, runId);
    const made = await post<Claim>("/account/tv/claim", { token: guest.token, runId });
    const no = await post("/account/tv/accept", { ticketId: made.body.ticketId }, { cookie: played.token });
    expect([no.status, no.body.message]).toEqual([409, "already_played"]);
    expect((await progressRepo(database).get(played.id))?.supplies).toBe(200);
    expect((await accountRowForTest(database, guest.id))?.mergedInto).toBeNull();
    expect(await countRunRewards(database, played.id)).toBe(1);
    // The friend who really played the guest seat (no rewards of their own from this run) takes it with the same code.
    const friend = await phone();
    expect((await post("/account/tv/accept", { ticketId: made.body.ticketId }, { cookie: friend.token })).status).toBe(200);
    expect((await progressRepo(database).get(friend.id))?.supplies).toBe(150);
  });

  it("EXPLOIT the same person through a merged guest: an account whose earlier guest played the run can't claim another seat of it", async () => {
    const runId = randomUUID();
    const me = await phone();
    const first = await guestSeatWithRun(100, runId);
    const second = await guestSeatWithRun(100, runId);
    const c1 = await post<Claim>("/account/tv/claim", { token: first.token, runId });
    expect((await post("/account/tv/accept", { ticketId: c1.body.ticketId }, { cookie: me.token })).status).toBe(200);
    const c2 = await post<Claim>("/account/tv/claim", { token: second.token, runId });
    expect((await post("/account/tv/accept", { ticketId: c2.body.ticketId }, { cookie: me.token })).body.message).toBe("already_played");
    expect((await progressRepo(database).get(me.id))?.supplies).toBe(100);
  });

  it("EXPLOIT claim tickets only for a guest seat that banked that run: no token, a wrong run, a full account's token, a play-only token", async () => {
    const guest = await guestSeatWithRun(60);
    const full = await phone({ supplies: 500 });
    const seat = await signedInSeat(full);
    for (const body of [
      { token: mintGuestToken(), runId: guest.runId },
      { token: guest.token, runId: randomUUID() },
      { token: full.token, runId: guest.runId },
      { token: seat.seatToken, runId: guest.runId },
    ]) {
      const r = await post("/account/tv/claim", body);
      expect([r.status, r.body.message]).toEqual([409, "claim_nothing"]);
    }
    expect((await post("/account/tv/claim", { runId: guest.runId })).status).toBe(400);
  });

  it("EXPLOIT a guest phone, no cookie or a play-only token can't take a claim; an expired claim is gone", async () => {
    const guest = await guestSeatWithRun(60);
    const made = await post<Claim>("/account/tv/claim", { token: guest.token, runId: guest.runId });
    const guestPhone = await phone({ username: false });
    const seat = await signedInSeat(await phone());
    expect((await post("/account/tv/accept", { ticketId: made.body.ticketId })).status).toBe(401);
    expect((await post("/account/tv/accept", { ticketId: made.body.ticketId }, { cookie: guestPhone.token })).body.message).toBe("need_account");
    expect((await post("/account/tv/accept", { ticketId: made.body.ticketId }, { cookie: seat.seatToken })).status).toBe(401);
    expect((await post("/account/tv/accept", { ticketId: made.body.ticketId }, { cookie: guest.token })).body.message).toBe("need_account"); // the guest itself
    // A claim ticket is not a sign-in ticket.
    const me = await phone();
    expect((await post("/account/tv/approve", { ticketId: made.body.ticketId, remember: true }, { cookie: me.token })).status).toBe(404);
    const real = Date.now();
    vi.spyOn(Date, "now").mockImplementation(() => real + TV_TICKET_TTL_MS + 1);
    expect((await post("/account/tv/accept", { ticketId: made.body.ticketId }, { cookie: me.token })).status).toBe(404);
    vi.restoreAllMocks();
    expect((await accountRowForTest(database, guest.id))?.mergedInto).toBeNull();
    // …and the TV can ask for a new code while the seat is unclaimed (B9).
    expect((await post("/account/tv/claim", { token: guest.token, runId: guest.runId })).status).toBe(200);
  });

  // ── Story 17.5b (B17): a seat's own saved games ──

  it("Story 17.5b B17: /account/tv/saved-runs lists a play-only seat's and a guest seat's saved games, and nobody else's", async () => {
    const me = await phone();
    const other = await phone();
    const saves = savedRunsRepo(database);
    const row = (id: string, accountId: string, roomCode: string) => ({ id, district: "downtown", seed: 7, snapshot: { schemaVersion: 1, wave: 4 }, schemaVersion: 1, wave: 4, names: [{ name: "Ana", slot: 0 }], roomCode, links: [{ accountId, seatKey: `acct:${accountId}` }] });
    const mine = randomUUID();
    const theirs = randomUUID();
    const later = new Date(Date.now() + 86_400_000);
    expect(await saves.upsertOpen(row(mine, me.id, "TVSA"))).toBe(true);
    expect(await saves.upsertOpen(row(theirs, other.id, "TVSB"))).toBe(true);
    expect(await saves.markSaved(mine, "TVSA", later)).toBe(true);
    expect(await saves.markSaved(theirs, "TVSB", later)).toBe(true);
    const seat = await signedInSeat(me);
    const list = await post<never>("/account/tv/saved-runs", { token: seat.seatToken });
    expect(list.status).toBe(200);
    expect(list.body as unknown).toMatchObject([{ id: mine, wave: 4, district: "downtown" }]);
    expect((list.body as unknown as unknown[]).length).toBe(1);
    expect(list.cookie).toBeNull();
    // the general list still knows nothing of a play-only token (17.5a AC 5)
    expect((await post("/saved-runs", { deviceToken: seat.seatToken })).body).toEqual([]);
    // a guest seat of a TV: its own saves
    const guest = tvSeatSessionSchema.parse((await post("/account/tv/session", {})).body);
    expect((await post("/account/tv/saved-runs", { token: guest.token })).body).toEqual([]);
    // a full account's DEVICE token is never accepted from a body; an unknown or removed token neither
    expect((await post("/account/tv/saved-runs", { token: me.token })).body.message).toBe("tv_gone");
    expect((await post("/account/tv/saved-runs", { token: mintGuestToken() })).status).toBe(401);
    expect((await post("/account/tv/forget", { token: seat.seatToken })).status).toBe(200);
    expect((await post("/account/tv/saved-runs", { token: seat.seatToken })).body.message).toBe("tv_gone");
    expect((await post("/account/tv/saved-runs", {})).status).toBe(400);
  });

  it("refuses a foreign Origin when PUBLIC_ORIGIN is set, and bad bodies", async () => {
    const strict = await bootTestServer({ database, sessionSecret: SECRET, allowedOrigins: ["https://hordes.example"] });
    try {
      const call = (origin?: string) => fetch(`http://127.0.0.1:${strict.port}/account/tv/ticket`, { method: "POST", headers: { "content-type": "application/json", ...(origin ? { origin } : {}) }, body: "{}" });
      expect((await call("https://evil.example")).status).toBe(403);
      expect((await call()).status).toBe(403);
      const good = await call("https://hordes.example");
      expect(good.status).toBe(200);
      expect(good.headers.get("cache-control")).toBe("no-store");
    } finally {
      await strict.colyseus.shutdown();
    }
    expect((await post("/account/tv/ticket", { label: "x", extra: 1 })).status).toBe(400);
    expect((await post("/account/tv/poll", { ticketId: "nope", seatToken: "nope" })).status).toBe(400);
    expect((await post("/account/tv/session", { token: "short" })).status).toBe(400);
  });
});
