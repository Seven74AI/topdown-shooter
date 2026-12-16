/**
 * Story 10.13: the assets feedback page's three routes (the browser calls them under `/api`):
 * - `POST /account/feedback/mine` `{ deviceToken? }` → `{ name, admin, answers }`: the friend's own answers;
 * - `POST /account/feedback/answer` `{ deviceToken?, assetId, verdict, comment? }` → `{ ok, updatedAt }`: one answer,
 *   inserted or changed (one per account and asset);
 * - `POST /account/feedback/all` `{ deviceToken? }` → `{ rows }`: every answer with its friend's name, admin only.
 *
 * Identity like `/saved-runs` (8.6-B2, NR-2): the `__Host-tdg` cookie names the device, else the body's
 * `localStorage` copy of the device token; the device row names the account (never an id from the client). Only an
 * account with a username answers (a guest gets 403 `sign_in_required`); `/all` needs the admin mark (`npm run admin`,
 * 10.11) and answers 403 `forbidden` to everyone else. Review N2: stricter than `/saved-runs` on the Origin: with
 * `PUBLIC_ORIGIN` set, a foreign OR missing `Origin` is refused (403) on all three, like `/account/report` (a browser
 * always sends it on these POSTs).
 *
 * Errors: 400 `invalid_body` (schema; a body over 2 KB), 401 `no_account` (no or unknown device), 403, 413 (Content-Length
 * over 2 KB), 429 `rate_limited` (120 / min per IP on every route; 60 answers / min per account) or `too_many_answers`
 * (2,000 per account), 503 `save_unavailable`. Comments are plain text (trimmed, ≤ 280, cleaned of NUL and lone
 * surrogates) and are never logged; the page shows them with textContent only.
 */
import { createEndpoint, type EndpointContext } from "@colyseus/core";
import {
  FEEDBACK_ALL_PATH,
  FEEDBACK_ANSWER_PATH,
  FEEDBACK_MAX_BYTES,
  FEEDBACK_MINE_PATH,
  feedbackAllRequestSchema,
  feedbackAnswerRequestSchema,
  feedbackMineRequestSchema,
  type FeedbackAllResponse,
  type FeedbackAnswerRequest,
  type FeedbackAnswerResponse,
  type FeedbackError,
  type FeedbackMineResponse,
} from "@topdown/shared/feedback";
import { GUEST_COOKIE, guestTokenSchema } from "@topdown/shared";
import { type Account, type AccountsRepo, isAdminAccount } from "../db/accountsRepo";
import type { FeedbackRepo } from "../db/feedbackRepo";
import { originAllowed } from "../net/origin";
import { ipKey, type SlidingWindowLimiter } from "../net/rateLimit";
import { log } from "../ops/logger";
import { hashGuestToken } from "../run/lobby";

export interface FeedbackRouteDeps {
  accounts: Pick<AccountsRepo, "findByTokenHash">;
  feedback: FeedbackRepo;
  allowedOrigins: readonly string[];
  ipLimiter: SlidingWindowLimiter;
  /** `FEEDBACK_WRITES_PER_MIN` answers per account per minute. */
  accountLimiter: SlidingWindowLimiter;
  logGate: SlidingWindowLimiter;
  /** Tests lower it; default `FEEDBACK_MAX_ANSWERS`. */
  maxAnswers?: number;
}

export type FeedbackOutcome<T> = { status: 200; body: T } | { status: 400 | 401 | 403 | 429 | 503; error: FeedbackError };
const fail = (status: 400 | 401 | 403 | 429 | 503, error: FeedbackError) => ({ status, error }) as const;

type Who = { ok: true; account: Account } | { ok: false; out: ReturnType<typeof fail> };

/** The cookie's (else the body's) device → its account, which must have a username. */
async function signedIn(token: string | null | undefined, deps: Pick<FeedbackRouteDeps, "accounts">): Promise<Who> {
  const t = guestTokenSchema.safeParse(token);
  if (!t.success) return { ok: false, out: fail(401, "no_account") };
  const account = await deps.accounts.findByTokenHash(hashGuestToken(t.data));
  if (account === null) return { ok: false, out: fail(401, "no_account") };
  if (account.username === null) return { ok: false, out: fail(403, "sign_in_required") };
  return { ok: true, account };
}

const iso = (d: Date): string => d.toISOString();

/** The friend's own answers (pure of HTTP, for tests). */
export async function readMine(token: string | null | undefined, deps: Pick<FeedbackRouteDeps, "accounts" | "feedback">): Promise<FeedbackOutcome<FeedbackMineResponse>> {
  try {
    const who = await signedIn(token, deps);
    if (!who.ok) return who.out;
    const rows = await deps.feedback.mine(who.account.id);
    const answers = rows.map((r) => ({ assetId: r.assetId, verdict: r.verdict, comment: r.comment, updatedAt: iso(r.updatedAt) }));
    return { status: 200, body: { name: who.account.displayName || (who.account.username ?? ""), admin: isAdminAccount(who.account), answers } };
  } catch {
    return fail(503, "save_unavailable"); // logged as db_error by the repository
  }
}

/** One answer (pure of HTTP, for tests). `request` is already schema-parsed (its comment cleaned and cut). */
export async function saveAnswer(token: string | null | undefined, request: FeedbackAnswerRequest, ip: string, deps: Pick<FeedbackRouteDeps, "accounts" | "feedback" | "accountLimiter" | "logGate" | "maxAnswers">): Promise<FeedbackOutcome<FeedbackAnswerResponse>> {
  try {
    const who = await signedIn(token, deps);
    if (!who.ok) return who.out;
    if (!deps.accountLimiter.allow(who.account.id)) {
      if (deps.logGate.allow(`feedback_acct:${ipKey(ip)}`)) log.warn({ ip }, "feedback_rate_limited");
      return fail(429, "rate_limited");
    }
    const opts = deps.maxAnswers === undefined ? {} : { maxAnswers: deps.maxAnswers };
    const r = await deps.feedback.answer(who.account.id, request.assetId, request.verdict, request.comment ?? "", opts);
    if (r.outcome === "too_many") return fail(429, "too_many_answers");
    log.debug({ verdict: request.verdict, comment: (request.comment ?? "").length > 0 }, "feedback_saved"); // no id, no text
    return { status: 200, body: { ok: true, updatedAt: iso(r.updatedAt) } };
  } catch {
    return fail(503, "save_unavailable");
  }
}

/** Every answer, for an admin account only (pure of HTTP, for tests). */
export async function readAll(token: string | null | undefined, deps: Pick<FeedbackRouteDeps, "accounts" | "feedback">): Promise<FeedbackOutcome<FeedbackAllResponse>> {
  try {
    const who = await signedIn(token, deps);
    if (!who.ok) return who.out.status === 401 ? who.out : fail(403, "forbidden");
    if (!isAdminAccount(who.account)) return fail(403, "forbidden");
    const { rows, truncated } = await deps.feedback.all();
    return {
      status: 200,
      body: { truncated, rows: rows.map((r) => ({ assetId: r.assetId, verdict: r.verdict, comment: r.comment, name: r.name || r.username, username: r.username, createdAt: iso(r.createdAt), updatedAt: iso(r.updatedAt) })) },
    };
  } catch {
    return fail(503, "save_unavailable");
  }
}

const byteLength = (body: unknown): number => (body === undefined ? 0 : Buffer.byteLength(typeof body === "string" ? body : JSON.stringify(body), "utf8"));

export function createFeedbackRoutes(deps: FeedbackRouteDeps) {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type -- the router's own context type, as createEndpoint gives it
  type Ctx = EndpointContext<string, { method: "POST" }, {}>;
  /** Origin, IP limit, body size: the checks every route makes before the body is parsed or the database is touched. */
  const gate = (ctx: Ctx): { ip: string; token: string | undefined; body: unknown } => {
    const headers = ctx.request?.headers ?? (ctx.headers ? new Headers(ctx.headers) : undefined);
    const origin = headers?.get("origin");
    if (!originAllowed(origin, deps.allowedOrigins)) {
      log.warn({ origin: origin ?? null }, "account_origin_refused");
      throw ctx.error(403, { message: "forbidden" });
    }
    ctx.setHeader("cache-control", "no-store");
    const ip = (ctx as { ip?: string }).ip ?? headers?.get("x-real-ip")?.split(",")[0]?.trim() ?? "unknown";
    if (!deps.ipLimiter.allow(ip)) {
      if (deps.logGate.allow(`feedback:${ipKey(ip)}`)) log.warn({ ip }, "feedback_rate_limited");
      throw ctx.error(429, { message: "rate_limited" });
    }
    const declared = Number(headers?.get("content-length") ?? NaN);
    if (Number.isFinite(declared) && declared > FEEDBACK_MAX_BYTES) throw ctx.error(413, { message: "too_large" });
    if (byteLength(ctx.body) > FEEDBACK_MAX_BYTES) throw ctx.error(400, { message: "invalid_body" });
    const body = ctx.body ?? {};
    const sent = (body as { deviceToken?: unknown }).deviceToken;
    return { ip, token: ctx.getCookie(GUEST_COOKIE) ?? (typeof sent === "string" ? sent : undefined), body };
  };
  const answer = <T>(ctx: Ctx, out: FeedbackOutcome<T>): T => {
    if (out.status !== 200) throw ctx.error(out.status, { message: out.error });
    return out.body;
  };
  const feedbackMine = createEndpoint(FEEDBACK_MINE_PATH, { method: "POST" }, async (ctx) => {
    const g = gate(ctx);
    if (!feedbackMineRequestSchema.safeParse(g.body).success) throw ctx.error(400, { message: "invalid_body" });
    return answer(ctx, await readMine(g.token, deps));
  });
  const feedbackAnswer = createEndpoint(FEEDBACK_ANSWER_PATH, { method: "POST" }, async (ctx) => {
    const g = gate(ctx);
    const parsed = feedbackAnswerRequestSchema.safeParse(g.body);
    if (!parsed.success) throw ctx.error(400, { message: "invalid_body" });
    return answer(ctx, await saveAnswer(g.token, parsed.data, g.ip, deps));
  });
  const feedbackAll = createEndpoint(FEEDBACK_ALL_PATH, { method: "POST" }, async (ctx) => {
    const g = gate(ctx);
    if (!feedbackAllRequestSchema.safeParse(g.body).success) throw ctx.error(400, { message: "invalid_body" });
    return answer(ctx, await readAll(g.token, deps));
  });
  return { feedbackMine, feedbackAnswer, feedbackAll };
}
