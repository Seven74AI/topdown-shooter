/**
 * Story 17.5a: "Sign in on the TV with your phone" — the routes (the browser calls them under `/api`; contract and
 * texts in `@topdown/shared` `net/tvLink.ts`).
 *
 * TV side (no cookie is read or written; a TV holds several seats and has no account):
 * - `POST /account/tv/ticket` `{ label? }` → a link ticket: its id (QR link), a 6-digit code and the seat token;
 * - `POST /account/tv/poll` `{ ticketId, seatToken }` → waiting / approved (+ the seat session) / refused / claimed / gone;
 * - `POST /account/tv/session` `{ token? }` → a seat session (join ticket, name, look, unlocks) for a play-only token or
 *   a guest seat's token; no token = a new guest seat (B12); 401 `tv_gone` for a dead or unknown token;
 * - `POST /account/tv/forget` `{ token }` → the TV's "Forget me";
 * - `POST /account/tv/claim` `{ token, runId }` → a claim ticket for a guest seat that banked `runId` (GU A);
 * - `POST /account/tv/saved-runs` `{ token }` → that seat's resumable saved games (Story 17.5b, B17; read-only).
 *
 * Phone side (the `__Host-tdg` cookie names the device; its account must have a username; never an id from the body):
 * - `POST /account/tv/find` `{ ticketId } | { code }` → what the ticket is (the question to ask);
 * - `POST /account/tv/approve` `{ ticketId, remember }`, `/refuse` `{ ticketId }` → the answer, once;
 * - `POST /account/tv/accept` `{ ticketId }` → the guest seat's rewards merged into this account, once (B8);
 * - `POST /account/tv/list` `{}`, `/remove` `{ id }` → the TVs signed in as this account.
 *
 * A play-only token can ONLY play (AC 5, B3): it lives in `tv_tokens`, and every other account endpoint finds its
 * account through `device_tokens` (`accounts.findByTokenHash`), so it is "no account" there; here it is accepted only
 * by `/session`, `/poll`, `/forget` and `/saved-runs` (its own list, read-only), and it can't approve, accept, list or remove (those need a device's cookie).
 * Never logs a token, a seat token, a code or a hash.
 */
import { createEndpoint, type EndpointContext } from "@colyseus/core";
import {
  GUEST_COOKIE,
  TV_ACCEPT_PATH,
  TV_APPROVE_PATH,
  TV_CLAIM_PATH,
  TV_SAVED_RUNS_PATH,
  tvSavedRunsRequestSchema,
  type SavedRunSummary,
  TV_FIND_PATH,
  TV_FORGET_PATH,
  TV_LIST_PATH,
  TV_POLL_PATH,
  TV_REFUSE_PATH,
  TV_REMOVE_PATH,
  TV_SESSION_PATH,
  TV_TICKET_PATH,
  cleanTvLabel,
  guestTokenSchema,
  tvApproveRequestSchema,
  tvClaimRequestSchema,
  tvFindRequestSchema,
  tvForgetRequestSchema,
  tvListRequestSchema,
  tvPollRequestSchema,
  tvRemoveRequestSchema,
  tvSessionRequestSchema,
  tvTicketOnlyRequestSchema,
  tvTicketRequestSchema,
  type TvAcceptResponse,
  type TvClaimResponse,
  type TvFindResponse,
  type TvLinkErrorCode,
  type TvListEntry,
  type TvPollResponse,
  type TvSeatSession,
  type TvTicketResponse,
} from "@topdown/shared";
import type { Account, AccountsRepo } from "../db/accountsRepo";
import type { ProgressRepo } from "../db/progressRepo";
import type { SavedRunsRepo } from "../db/savedRunsRepo";
import type { TvTokensRepo } from "../db/tvTokensRepo";
import { originAllowed } from "../net/origin";
import { ipKey, type FailureLimiter, type SlidingWindowLimiter } from "../net/rateLimit";
import { log } from "../ops/logger";
import { hashGuestToken } from "../run/lobby";
import { canonicalLook, mintGuestToken } from "./guestSession";
import { signTicket } from "./ticket";
import type { TvTicket, TvTickets } from "./tvTickets";
import { toView } from "./unlock";

export interface TvLinkDeps {
  accounts: Pick<AccountsRepo, "findByTokenHash" | "createGuest">;
  progress: Pick<ProgressRepo, "get">;
  tvTokens: TvTokensRepo;
  /** Story 17.5b (B17): the seat's saved games. */
  saves: Pick<SavedRunsRepo, "listForAccount">;
  tickets: TvTickets;
  sessionSecret: string;
  allowedOrigins: readonly string[];
  ticketIpLimiter: SlidingWindowLimiter;
  pollIpLimiter: SlidingWindowLimiter;
  sessionIpLimiter: SlidingWindowLimiter;
  phoneIpLimiter: SlidingWindowLimiter;
  actionLimiter: SlidingWindowLimiter;
  codeAccountFailures: FailureLimiter;
  codeIpFailures: FailureLimiter;
  newGuestLimiter: SlidingWindowLimiter;
  logGate: SlidingWindowLimiter;
  now?: () => number;
}

type Status = 400 | 401 | 404 | 409 | 429 | 503;
export type TvOutcome<T> = { status: 200; body: T } | { status: Status; error: TvLinkErrorCode };
const fail = (status: Status, error: TvLinkErrorCode) => ({ status, error }) as const;
const ok = <T>(body: T): TvOutcome<T> => ({ status: 200, body });

/** "Chrome on Windows" from a User-Agent (B7: the label when the TV sends none); "TV" when nothing is recognised. */
export function labelFromUserAgent(ua: string | null | undefined): string {
  const s = ua ?? "";
  const browser = /Edg\//.test(s) ? "Edge" : /OPR\/|Opera/.test(s) ? "Opera" : /Firefox\//.test(s) ? "Firefox" : /Chrome\//.test(s) ? "Chrome" : /Safari\//.test(s) ? "Safari" : "";
  const os = /Windows/.test(s) ? "Windows" : /Android/.test(s) ? "Android" : /iPhone|iPad/.test(s) ? "iOS" : /Mac OS X|Macintosh/.test(s) ? "Mac" : /CrOS/.test(s) ? "ChromeOS" : /Linux/.test(s) ? "Linux" : "";
  return browser && os ? `${browser} on ${os}` : browser || os || "TV";
}

/** The phone's account: the cookie's device row, which must name an account with a username. */
async function phoneAccount(cookieToken: string | null | undefined, deps: Pick<TvLinkDeps, "accounts">): Promise<{ account: Account; tokenHash: string } | ReturnType<typeof fail>> {
  const t = guestTokenSchema.safeParse(cookieToken);
  if (!t.success) return fail(401, "no_account");
  const tokenHash = hashGuestToken(t.data);
  const account = await deps.accounts.findByTokenHash(tokenHash); // device rows only: a play-only token is nobody here
  if (account === null) return fail(401, "no_account");
  if (account.username === null) return fail(401, "need_account");
  return { account, tokenHash };
}

const warn = (deps: Pick<TvLinkDeps, "logGate">, kind: string, ip: string): void => {
  if (deps.logGate.allow(`${kind}:${ipKey(ip)}`)) log.warn({ ip }, `${kind}_rate_limited`);
};

/** What a seat joins with (AC 5): the account's name, look and unlocks, and a join ticket bound to this token. */
async function sessionOf(kind: "account" | "guest", token: string, account: Account, seat: { remembered: boolean; expiresAt: number | null }, deps: Pick<TvLinkDeps, "progress" | "sessionSecret" | "now">): Promise<TvSeatSession> {
  let progress: TvSeatSession["progress"];
  try {
    const row = await deps.progress.get(account.id);
    if (row) {
      const { settings: _phoneOnly, ...rest } = row; // the account's settings are the phone's business, not the TV's
      void _phoneOnly;
      progress = { ...toView(rest), look: canonicalLook(row.look) };
    } else progress = { supplies: 0, lifetimeSupplies: 0, unlocks: [], look: null };
  } catch {
    progress = null; // logged by the repository; the seat still plays
  }
  return {
    kind,
    token,
    ticket: signTicket(account.id, hashGuestToken(token), deps.sessionSecret, (deps.now ?? Date.now)()),
    account: { displayName: account.displayName, username: account.username },
    remembered: seat.remembered,
    expiresAt: seat.expiresAt,
    progress,
  };
}

/** `/account/tv/session` (pure of HTTP, for tests). */
export async function seatSession(token: string | undefined, ip: string, deps: TvLinkDeps): Promise<TvOutcome<TvSeatSession>> {
  try {
    if (token === undefined) {
      // B12: a new guest seat (the same 20 an hour per address as a phone's new guest).
      if (!deps.newGuestLimiter.allow(ip)) {
        warn(deps, "new_guest", ip);
        return fail(429, "rate_limited");
      }
      const fresh = mintGuestToken();
      const guest = await deps.accounts.createGuest(hashGuestToken(fresh), "");
      log.info({ accountId: guest.id }, "tv_guest_seat");
      return ok(await sessionOf("guest", fresh, guest, { remembered: false, expiresAt: null }, deps));
    }
    const hash = hashGuestToken(token);
    const seat = await deps.tvTokens.findSeat(hash);
    if (seat !== null) {
      void deps.tvTokens.touch(hash).catch(() => undefined);
      return ok(await sessionOf("account", token, seat.account, seat, deps));
    }
    const device = await deps.accounts.findByTokenHash(hash);
    // A guest seat this TV made earlier. A full account's device token is never accepted from a body (only its cookie).
    if (device !== null && device.username === null) return ok(await sessionOf("guest", token, device, { remembered: false, expiresAt: null }, deps));
    return fail(401, "tv_gone");
  } catch {
    return fail(503, "save_unavailable");
  }
}

/**
 * Story 17.5b (B17), `/account/tv/saved-runs` (pure of HTTP, for tests): the resumable saved games of the account a
 * SEAT plays as: a live play-only token's account, or a guest seat of a TV. Read-only. A full account's device token
 * is never accepted from a body (as `/session`); a dead or unknown token is `tv_gone`.
 */
export async function seatSavedRuns(token: string, deps: Pick<TvLinkDeps, "accounts" | "tvTokens" | "saves">): Promise<TvOutcome<SavedRunSummary[]>> {
  try {
    const hash = hashGuestToken(token);
    const seat = await deps.tvTokens.findSeat(hash);
    let accountId = seat?.account.id ?? null;
    if (accountId === null) {
      const device = await deps.accounts.findByTokenHash(hash);
      if (device !== null && device.username === null) accountId = device.id;
    }
    if (accountId === null) return fail(401, "tv_gone");
    const rows = await deps.saves.listForAccount(accountId);
    return ok(rows.map((r) => ({ id: r.id, district: r.district, wave: r.wave, names: r.names.map((n) => ({ name: n.name.slice(0, 24), slot: n.slot })), savedAt: r.savedAt, expiresAt: r.expiresAt })));
  } catch {
    return fail(503, "save_unavailable");
  }
}

const findBody = (t: TvTicket, now: number): TvFindResponse => ({ kind: t.kind, ticketId: t.id, label: t.label, expiresInMs: Math.max(0, t.expiresAtMs - now), ...(t.kind === "claim" ? { supplies: t.supplies ?? 0 } : {}) });

/** `/account/tv/find` (pure of HTTP, for tests). */
export async function findTicket(cookieToken: string | null | undefined, request: { ticketId: string } | { code: string }, ip: string, deps: TvLinkDeps): Promise<TvOutcome<TvFindResponse>> {
  try {
    const who = await phoneAccount(cookieToken, deps);
    if ("status" in who) return who;
    const now = (deps.now ?? Date.now)();
    if ("ticketId" in request) {
      const t = deps.tickets.waiting(request.ticketId);
      return t ? ok(findBody(t, now)) : fail(404, "tv_ticket_gone");
    }
    // B5: wrong codes are counted per account and per address; over either, even a right code is refused.
    if (deps.codeAccountFailures.blocked(who.account.id) || deps.codeIpFailures.blocked(ip)) {
      warn(deps, "tv_code", ip);
      return fail(429, "rate_limited");
    }
    const t = deps.tickets.waitingByCode(request.code);
    if (!t) {
      deps.codeAccountFailures.fail(who.account.id);
      deps.codeIpFailures.fail(ip);
      return fail(404, "tv_ticket_gone");
    }
    return ok(findBody(t, now));
  } catch {
    return fail(503, "save_unavailable");
  }
}

/** `/account/tv/approve` and `/refuse` (pure of HTTP, for tests). */
export async function answerTicket(cookieToken: string | null | undefined, request: { ticketId: string; remember?: boolean; yes: boolean }, ip: string, deps: TvLinkDeps): Promise<TvOutcome<{ ok: true }>> {
  let taken: TvTicket | null = null;
  try {
    const who = await phoneAccount(cookieToken, deps);
    if ("status" in who) return who;
    if (!deps.actionLimiter.allow(who.account.id)) {
      warn(deps, "tv_action", ip);
      return fail(429, "rate_limited");
    }
    taken = deps.tickets.begin(request.ticketId, "link");
    if (taken === null) return fail(404, "tv_ticket_gone");
    if (!request.yes) {
      deps.tickets.settle(taken, "refused");
      return ok({ ok: true });
    }
    const remembered = request.remember === true;
    const r = await deps.tvTokens.approve({ phoneTokenHash: who.tokenHash, seatTokenHash: taken.secretHash, label: taken.label, remembered });
    if (r.outcome === "taken") {
      deps.tickets.settle(taken, "refused"); // its seat token is already someone's: this ticket can never be approved
      return fail(404, "tv_ticket_gone");
    }
    if (r.outcome !== "ok") {
      deps.tickets.release(taken);
      return fail(401, r.outcome);
    }
    deps.tickets.settle(taken, "approved", { remembered });
    log.info({ accountId: r.account.id, remembered }, "tv_signed_in");
    return ok({ ok: true });
  } catch {
    if (taken) deps.tickets.release(taken);
    return fail(503, "save_unavailable");
  }
}

/** `/account/tv/accept` (GU A; pure of HTTP, for tests). */
export async function acceptClaim(cookieToken: string | null | undefined, ticketId: string, ip: string, deps: TvLinkDeps): Promise<TvOutcome<TvAcceptResponse>> {
  let taken: TvTicket | null = null;
  try {
    const who = await phoneAccount(cookieToken, deps);
    if ("status" in who) return who;
    if (!deps.actionLimiter.allow(who.account.id)) {
      warn(deps, "tv_action", ip);
      return fail(429, "rate_limited");
    }
    taken = deps.tickets.begin(ticketId, "claim");
    if (taken === null || taken.guestId === undefined) return fail(404, "tv_ticket_gone");
    const r = await deps.tvTokens.claimGuest({ phoneTokenHash: who.tokenHash, guestId: taken.guestId });
    if (r.outcome === "ok") {
      deps.tickets.settle(taken, "claimed", { name: r.account.username ?? r.account.displayName });
      log.info({ accountId: r.account.id, guestId: taken.guestId, supplies: r.supplies }, "tv_guest_claimed");
      return ok({ ok: true, supplies: r.supplies, progress: { ...toView(r.progress), look: canonicalLook(r.progress.look) } });
    }
    if (r.outcome === "nothing") {
      deps.tickets.settle(taken, "refused"); // nothing left to claim: the ticket is over
      return fail(409, "claim_nothing");
    }
    deps.tickets.release(taken); // another account may still claim it
    return r.outcome === "already_played" ? fail(409, "already_played") : fail(401, r.outcome);
  } catch {
    if (taken) deps.tickets.release(taken);
    return fail(503, "save_unavailable");
  }
}

/** `/account/tv/poll` (pure of HTTP, for tests). */
export async function pollTicket(request: { ticketId: string; seatToken: string }, ip: string, deps: TvLinkDeps): Promise<TvOutcome<TvPollResponse>> {
  const t = deps.tickets.forTv(request.ticketId, hashGuestToken(request.seatToken));
  if (t === null) return ok({ status: "gone" });
  if (t.state === "waiting" || t.state === "busy") return ok({ status: "waiting" });
  if (t.state === "claimed") return ok({ status: "claimed", name: t.name ?? "" });
  if (t.state === "refused") return ok(t.kind === "claim" ? { status: "gone" } : { status: "refused" });
  const s = await seatSession(request.seatToken, ip, deps);
  if (s.status === 200 && s.body.kind === "account") return ok({ status: "approved", remembered: t.remembered === true, session: s.body });
  return s.status === 503 ? fail(503, "save_unavailable") : ok({ status: "gone" }); // removed between the Yes and this poll
}

export function createTvLinkRoutes(deps: TvLinkDeps) {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type -- the router's own context type, as createEndpoint gives it
  type Ctx = EndpointContext<string, { method: "POST" }, {}>;
  /** Origin, `no-store` and the per-address limit, before the body is parsed or anything is looked up. */
  const gate = (ctx: Ctx, limiter: SlidingWindowLimiter, kind: string): { ip: string; body: unknown; headers: Headers | undefined } => {
    const headers = ctx.request?.headers ?? (ctx.headers ? new Headers(ctx.headers) : undefined);
    const origin = headers?.get("origin");
    if (!originAllowed(origin, deps.allowedOrigins)) {
      log.warn({ origin: origin ?? null }, "account_origin_refused");
      throw ctx.error(403, { message: "forbidden" });
    }
    ctx.setHeader("cache-control", "no-store");
    const first = (name: string) => headers?.get(name)?.split(",")[0]?.trim() || undefined;
    const ip = first("x-real-ip") ?? first("x-forwarded-for") ?? "unknown";
    if (!limiter.allow(ip)) {
      warn(deps, kind, ip);
      throw ctx.error(429, { message: "rate_limited" });
    }
    return { ip, body: ctx.body ?? {}, headers };
  };
  const answer = <T>(ctx: Ctx, out: TvOutcome<T>): T => {
    if (out.status !== 200) throw ctx.error(out.status, { message: out.error });
    return out.body;
  };
  const bad = (ctx: Ctx): never => {
    throw ctx.error(400, { message: "invalid_body" });
  };
  const now = () => (deps.now ?? Date.now)();

  const tvTicket = createEndpoint(TV_TICKET_PATH, { method: "POST" }, async (ctx): Promise<TvTicketResponse> => {
    const g = gate(ctx, deps.ticketIpLimiter, "tv_ticket");
    const body = tvTicketRequestSchema.safeParse(g.body);
    if (!body.success) return bad(ctx);
    const made = deps.tickets.createLink(cleanTvLabel(body.data.label ?? "") || labelFromUserAgent(g.headers?.get("user-agent")));
    if (made === null) throw ctx.error(429, { message: "rate_limited" });
    return { ticketId: made.ticket.id, code: made.ticket.code, seatToken: made.seatToken, expiresInMs: made.ticket.expiresAtMs - now() };
  });
  const tvPoll = createEndpoint(TV_POLL_PATH, { method: "POST" }, async (ctx) => {
    const g = gate(ctx, deps.pollIpLimiter, "tv_poll");
    const body = tvPollRequestSchema.safeParse(g.body);
    if (!body.success) return bad(ctx);
    return answer(ctx, await pollTicket(body.data, g.ip, deps));
  });
  const tvSession = createEndpoint(TV_SESSION_PATH, { method: "POST" }, async (ctx) => {
    const g = gate(ctx, deps.sessionIpLimiter, "tv_session");
    const body = tvSessionRequestSchema.safeParse(g.body);
    if (!body.success) return bad(ctx);
    return answer(ctx, await seatSession(body.data.token, g.ip, deps));
  });
  const tvForget = createEndpoint(TV_FORGET_PATH, { method: "POST" }, async (ctx): Promise<{ ok: true }> => {
    const g = gate(ctx, deps.sessionIpLimiter, "tv_session");
    const body = tvForgetRequestSchema.safeParse(g.body);
    if (!body.success) return bad(ctx);
    try {
      if (await deps.tvTokens.forget(hashGuestToken(body.data.token))) log.info("tv_forgotten");
    } catch {
      throw ctx.error(503, { message: "save_unavailable" });
    }
    return { ok: true };
  });
  const tvClaim = createEndpoint(TV_CLAIM_PATH, { method: "POST" }, async (ctx): Promise<TvClaimResponse> => {
    const g = gate(ctx, deps.sessionIpLimiter, "tv_session");
    const body = tvClaimRequestSchema.safeParse(g.body);
    if (!body.success) return bad(ctx);
    const hash = hashGuestToken(body.data.token);
    let found: Awaited<ReturnType<TvTokensRepo["claimable"]>>;
    try {
      found = await deps.tvTokens.claimable(hash, body.data.runId);
    } catch {
      throw ctx.error(503, { message: "save_unavailable" });
    }
    if (found === null) throw ctx.error(409, { message: "claim_nothing" });
    const t = deps.tickets.createClaim(hash, found.guestId, found.supplies, "");
    if (t === null) throw ctx.error(429, { message: "rate_limited" });
    return { ticketId: t.id, code: t.code, expiresInMs: t.expiresAtMs - now() };
  });
  const tvSavedRuns = createEndpoint(TV_SAVED_RUNS_PATH, { method: "POST" }, async (ctx) => {
    const g = gate(ctx, deps.sessionIpLimiter, "tv_session");
    const body = tvSavedRunsRequestSchema.safeParse(g.body);
    if (!body.success) return bad(ctx);
    return answer(ctx, await seatSavedRuns(body.data.token, deps));
  });

  const tvFind = createEndpoint(TV_FIND_PATH, { method: "POST" }, async (ctx) => {
    const g = gate(ctx, deps.phoneIpLimiter, "tv_phone");
    const body = tvFindRequestSchema.safeParse(g.body);
    if (!body.success) return bad(ctx);
    return answer(ctx, await findTicket(ctx.getCookie(GUEST_COOKIE), body.data, g.ip, deps));
  });
  const tvApprove = createEndpoint(TV_APPROVE_PATH, { method: "POST" }, async (ctx) => {
    const g = gate(ctx, deps.phoneIpLimiter, "tv_phone");
    const body = tvApproveRequestSchema.safeParse(g.body);
    if (!body.success) return bad(ctx);
    return answer(ctx, await answerTicket(ctx.getCookie(GUEST_COOKIE), { ...body.data, yes: true }, g.ip, deps));
  });
  const tvRefuse = createEndpoint(TV_REFUSE_PATH, { method: "POST" }, async (ctx) => {
    const g = gate(ctx, deps.phoneIpLimiter, "tv_phone");
    const body = tvTicketOnlyRequestSchema.safeParse(g.body);
    if (!body.success) return bad(ctx);
    return answer(ctx, await answerTicket(ctx.getCookie(GUEST_COOKIE), { ...body.data, yes: false }, g.ip, deps));
  });
  const tvAccept = createEndpoint(TV_ACCEPT_PATH, { method: "POST" }, async (ctx) => {
    const g = gate(ctx, deps.phoneIpLimiter, "tv_phone");
    const body = tvTicketOnlyRequestSchema.safeParse(g.body);
    if (!body.success) return bad(ctx);
    return answer(ctx, await acceptClaim(ctx.getCookie(GUEST_COOKIE), body.data.ticketId, g.ip, deps));
  });
  const tvList = createEndpoint(TV_LIST_PATH, { method: "POST" }, async (ctx): Promise<{ tvs: TvListEntry[] }> => {
    const g = gate(ctx, deps.phoneIpLimiter, "tv_phone");
    if (!tvListRequestSchema.safeParse(g.body).success) return bad(ctx);
    try {
      const who = await phoneAccount(ctx.getCookie(GUEST_COOKIE), deps);
      if ("status" in who) return answer(ctx, who);
      return { tvs: await deps.tvTokens.list(who.account.id) };
    } catch (e) {
      if (e instanceof Error && "status" in e) throw e;
      throw ctx.error(503, { message: "save_unavailable" });
    }
  });
  const tvRemove = createEndpoint(TV_REMOVE_PATH, { method: "POST" }, async (ctx): Promise<{ ok: true }> => {
    const g = gate(ctx, deps.phoneIpLimiter, "tv_phone");
    const body = tvRemoveRequestSchema.safeParse(g.body);
    if (!body.success) return bad(ctx);
    let out: TvOutcome<{ ok: true }>;
    try {
      const who = await phoneAccount(ctx.getCookie(GUEST_COOKIE), deps);
      if ("status" in who) out = who;
      else if (!deps.actionLimiter.allow(who.account.id)) out = fail(429, "rate_limited");
      else {
        if (await deps.tvTokens.remove(who.account.id, body.data.id)) log.info({ accountId: who.account.id }, "tv_removed");
        out = ok({ ok: true }); // already gone is fine: the TV is signed out either way
      }
    } catch {
      out = fail(503, "save_unavailable");
    }
    return answer(ctx, out);
  });
  return { tvTicket, tvPoll, tvSession, tvForget, tvClaim, tvSavedRuns, tvFind, tvApprove, tvRefuse, tvAccept, tvList, tvRemove };
}
