/**
 * Story 17.5a: "Sign in on the TV with your phone", the client side of `@topdown/shared` › `net/tvLink`.
 *
 * TV side (no cookie; the TV's seat UI, Story 17.5b, calls these): `createTicket` → show `tvLinkUrl(ticketId)` as a QR
 * code and `code` as the fallback → `waitForTicket` → on "approved" join with the session (`token` as the join's
 * `guestToken`, `ticket` as its `ticket`) and, when `remembered`, `saveProfile`. Later: `listProfiles` → `seatSession(token)`
 * for a fresh join ticket; `forgetProfile` for "Forget me". Guest seats: `seatSession()`; after a run `createClaim` →
 * `waitForTicket` with the guest's token.
 *
 * Phone side (the account is the phone's cookie): `findTicket`, `approveTicket`, `refuseTicket`, `acceptClaim`,
 * `listTvs`, `removeTv`.
 *
 * NR-1: the remembered profiles are saved here and nowhere else. NR-2: every URL is built with `serverUrl()`.
 * Nothing here throws: a call answers `{ ok: false, error }` (an error code of `TV_LINK_ERRORS`, or "offline").
 */
import {
  TV_ACCEPT_PATH,
  TV_APPROVE_PATH,
  TV_CLAIM_PATH,
  TV_FIND_PATH,
  TV_FORGET_PATH,
  TV_LINK_ERRORS,
  TV_LIST_PATH,
  TV_POLL_INTERVAL_MS,
  TV_POLL_PATH,
  TV_REFUSE_PATH,
  TV_REMOVE_PATH,
  TV_SAVED_RUNS_PATH,
  TV_SESSION_PATH,
  TV_TICKET_PATH,
  TV_TICKET_TTL_MS,
  tvAcceptResponseSchema,
  tvClaimResponseSchema,
  tvFindResponseSchema,
  tvListResponseSchema,
  tvOkResponseSchema,
  tvPollResponseSchema,
  tvProfileSchema,
  tvSeatSessionSchema,
  tvTicketResponseSchema,
  type SavedRunSummary,
  type TvAcceptResponse,
  type TvClaimResponse,
  type TvFindResponse,
  type TvLinkErrorCode,
  type TvListEntry,
  type TvProfile,
  type TvSeatSession,
  type TvTicketResponse,
} from "@topdown/shared";
import { serverUrl } from "./serverUrl";

export type { TvProfile };
/** A zod schema, as far as this module needs one. */
interface Parser<T> {
  safeParse(value: unknown): { success: true; data: T } | { success: false };
}

export const TV_LINK_TIMEOUT_MS = 5000;
/** At most this many remembered profiles on one TV (the oldest goes). */
export const TV_PROFILES_MAX = 8;
const KEY = "topdown.tv.profiles";

export type TvLinkError = TvLinkErrorCode | "offline";
export type TvLinkResult<T> = { ok: true; value: T } | { ok: false; error: TvLinkError };

/** What the phone or the TV says for a refused call. */
export const tvLinkErrorText = (e: TvLinkError): string => (e === "offline" ? "Can't reach the server, try again" : TV_LINK_ERRORS[e]);

export interface TvLinkDeps {
  fetch: typeof fetch;
  /** The server's base URL (`serverUrl()`). */
  base: () => string;
  timeoutMs: number;
  /** Where the remembered profiles live (null = storage is off: remembered until the page is left). */
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem"> | null;
  now: () => number;
  sleep: (ms: number, signal?: AbortSignal) => Promise<void>;
}

function browserStorage(): TvLinkDeps["storage"] {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null; // storage is off
  }
}

const sleep = (ms: number, signal?: AbortSignal): Promise<void> =>
  new Promise((resolve) => {
    const t = setTimeout(done, ms);
    function done(): void {
      clearTimeout(t);
      signal?.removeEventListener("abort", done);
      resolve();
    }
    signal?.addEventListener("abort", done, { once: true });
  });

const defaults = (): TvLinkDeps => ({ fetch: (...args) => globalThis.fetch(...args), base: serverUrl, timeoutMs: TV_LINK_TIMEOUT_MS, storage: browserStorage(), now: Date.now, sleep });

async function call<T>(path: string, body: unknown, schema: Parser<T>, credentials: RequestCredentials, over: Partial<TvLinkDeps>): Promise<TvLinkResult<T>> {
  const deps = { ...defaults(), ...over };
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), deps.timeoutMs);
  try {
    const res = await deps.fetch(`${deps.base()}${path}`, { method: "POST", credentials, headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: abort.signal });
    const json: unknown = await res.json().catch(() => null);
    if (!res.ok) {
      const message = (json as { message?: unknown } | null)?.message;
      return { ok: false, error: typeof message === "string" && message in TV_LINK_ERRORS ? (message as TvLinkErrorCode) : "offline" };
    }
    const parsed = schema.safeParse(json);
    return parsed.success ? { ok: true, value: parsed.data } : { ok: false, error: "offline" };
  } catch {
    return { ok: false, error: "offline" };
  } finally {
    clearTimeout(timer);
  }
}

/** TV calls carry no cookie: a TV's seats are named by their tokens only. */
const tv = <T>(path: string, body: unknown, schema: Parser<T>, over: Partial<TvLinkDeps>): Promise<TvLinkResult<T>> => call(path, body, schema, "omit", over);
/** Phone calls: the account is the phone's cookie, as for every account call. */
const phone = <T>(path: string, body: unknown, schema: Parser<T>, over: Partial<TvLinkDeps>): Promise<TvLinkResult<T>> => call(path, body, schema, "same-origin", over);

// ── TV side ──

/** A new sign-in ticket for one seat: 2 minutes, answered once. `label` names this TV on the phone (≤ 24 characters). */
export const createTicket = (label?: string, over: Partial<TvLinkDeps> = {}): Promise<TvLinkResult<TvTicketResponse>> => tv(TV_TICKET_PATH, label === undefined ? {} : { label: label.slice(0, 64) }, tvTicketResponseSchema, over);

export type TvWaitResult =
  | { status: "approved"; remembered: boolean; session: TvSeatSession }
  | { status: "refused" }
  /** A claim ticket was taken by the account called `name`. */
  | { status: "claimed"; name: string }
  /** Too late (2 minutes), or the ticket is not this seat's. */
  | { status: "gone" }
  /** The caller's `signal` stopped the wait. */
  | { status: "cancelled" };

/**
 * Waits for the phone's answer to a ticket (a sign-in ticket with its `seatToken`, or a claim ticket with the guest
 * seat's token): asks every 1.5 s until it is answered, `expiresInMs` has passed or `signal` aborts. A failed call
 * (offline, server busy) is tried again until the ticket's time is up.
 */
export async function waitForTicket(ticket: { ticketId: string; seatToken: string; expiresInMs?: number }, opts: { signal?: AbortSignal } = {}, over: Partial<TvLinkDeps> = {}): Promise<TvWaitResult> {
  const deps = { ...defaults(), ...over };
  // One poll interval past the end: an answer given in the ticket's last second is still fetched.
  const deadline = deps.now() + (ticket.expiresInMs ?? TV_TICKET_TTL_MS) + 2 * TV_POLL_INTERVAL_MS;
  for (;;) {
    if (opts.signal?.aborted) return { status: "cancelled" };
    const r = await tv(TV_POLL_PATH, { ticketId: ticket.ticketId, seatToken: ticket.seatToken }, tvPollResponseSchema, over);
    if (opts.signal?.aborted) return { status: "cancelled" };
    if (r.ok && r.value.status !== "waiting") return r.value;
    if (!r.ok && r.error === "invalid_body") return { status: "gone" };
    if (deps.now() >= deadline) return { status: "gone" };
    await deps.sleep(TV_POLL_INTERVAL_MS, opts.signal);
  }
}

/**
 * What a seat joins a room with. With a remembered or just-approved `token`: that account (error `tv_gone` = it was
 * removed or ran out: forget the profile and offer the sign-in again). Without a token: a new guest seat (keep its
 * `token` for the seat's later joins and for `createClaim`). The join ticket lasts 10 minutes: ask before each join.
 */
export const seatSession = (token?: string, over: Partial<TvLinkDeps> = {}): Promise<TvLinkResult<TvSeatSession>> => tv(TV_SESSION_PATH, token === undefined ? {} : { token }, tvSeatSessionSchema, over);

/** A claim code for a guest seat's finished run (`runId` of the Results): 2 minutes, re-creatable until someone takes it. */
export const createClaim = (guestToken: string, runId: string, over: Partial<TvLinkDeps> = {}): Promise<TvLinkResult<TvClaimResponse>> => tv(TV_CLAIM_PATH, { token: guestToken, runId }, tvClaimResponseSchema, over);

/** The same wait for a claim ticket: "claimed" (with the account's name), "gone" or "cancelled". */
export const waitForClaim = (claim: { ticketId: string; expiresInMs?: number }, guestToken: string, opts: { signal?: AbortSignal } = {}, over: Partial<TvLinkDeps> = {}): Promise<TvWaitResult> =>
  waitForTicket({ ticketId: claim.ticketId, seatToken: guestToken, ...(claim.expiresInMs === undefined ? {} : { expiresInMs: claim.expiresInMs }) }, opts, over);

const str = (v: unknown, max: number): string => (typeof v === "string" ? v.slice(0, max) : "");
/** The saved-games list as sent, shape-checked like `savedRuns.ts` (a malformed row is dropped). */
const savedRunsParser: Parser<SavedRunSummary[]> = {
  safeParse(value) {
    if (!Array.isArray(value)) return { success: false };
    const rows: SavedRunSummary[] = [];
    for (const v of value) {
      const r = v as Record<string, unknown> | null;
      if (typeof r !== "object" || r === null || typeof r.id !== "string" || typeof r.wave !== "number" || !Array.isArray(r.names)) continue;
      const names = r.names.filter((n): n is { name: string; slot: number } => typeof n === "object" && n !== null && typeof (n as { name?: unknown }).name === "string").map((n) => ({ name: str(n.name, 24), slot: Number(n.slot) || 0 }));
      rows.push({ id: r.id.slice(0, 36), district: str(r.district, 32), wave: Math.max(0, Math.floor(r.wave)), names, savedAt: str(r.savedAt, 40), expiresAt: str(r.expiresAt, 40) });
    }
    return { success: true, data: rows.slice(0, 3) };
  },
};

/**
 * Story 17.5b (B17): the saved games of the seat that holds `token` (its account's, or its guest's): the host seat's
 * list on the TV. Read-only; the resume itself goes through that seat's room connection.
 */
export const seatSavedRuns = (token: string, over: Partial<TvLinkDeps> = {}): Promise<TvLinkResult<SavedRunSummary[]>> => tv(TV_SAVED_RUNS_PATH, { token }, savedRunsParser, over);

// ── The TV's remembered profiles (NR-1) ──

/** Storage off: remembered until the page is left. */
let memory: TvProfile[] | null = null;

function read(deps: TvLinkDeps): TvProfile[] {
  if (memory !== null) return memory;
  try {
    const raw = deps.storage?.getItem(KEY);
    if (!raw) return [];
    const list: unknown = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    // A damaged entry is dropped alone; the others stay.
    return list.flatMap((p) => {
      const ok = tvProfileSchema.safeParse(p);
      return ok.success ? [ok.data] : [];
    });
  } catch {
    return [];
  }
}
function write(deps: TvLinkDeps, list: TvProfile[]): void {
  try {
    if (!deps.storage) throw new Error("no storage");
    if (list.length === 0) deps.storage.removeItem(KEY);
    else deps.storage.setItem(KEY, JSON.stringify(list));
    memory = null;
  } catch {
    memory = list; // storage is off or full: until the page is left
  }
}

/** The accounts this TV remembers, the most recently saved first. */
export function listProfiles(over: Partial<TvLinkDeps> = {}): TvProfile[] {
  return read({ ...defaults(), ...over }).slice();
}

/**
 * Remembers an approved session on this TV (call it when `waitForTicket` answers `remembered: true`). One profile per
 * account: signing the same account in again replaces its old one. Returns the profiles as `listProfiles`.
 */
export function saveProfile(session: Pick<TvSeatSession, "token" | "account">, over: Partial<TvLinkDeps> = {}): TvProfile[] {
  const deps = { ...defaults(), ...over };
  const profile: TvProfile = { token: session.token, name: session.account.username ?? session.account.displayName, username: session.account.username, savedAt: deps.now() };
  const same = (p: TvProfile): boolean => p.token === profile.token || (profile.username !== null && p.username?.toLowerCase() === profile.username.toLowerCase());
  const list = [profile, ...read(deps).filter((p) => !same(p))].slice(0, TV_PROFILES_MAX);
  write(deps, list);
  return list.slice();
}

/**
 * "Forget me" on the TV: the profile leaves this TV at once and its token is killed on the server (best effort: with
 * no network the token stays alive until its owner removes this TV in the Account screen, or 90 days unused).
 */
export async function forgetProfile(token: string, over: Partial<TvLinkDeps> = {}): Promise<TvProfile[]> {
  const deps = { ...defaults(), ...over };
  const list = read(deps).filter((p) => p.token !== token);
  write(deps, list);
  await tv(TV_FORGET_PATH, { token }, tvOkResponseSchema, over);
  return list.slice();
}

/** Drops a profile from this TV only (after `seatSession` answered `tv_gone`: the server already forgot it). */
export function dropProfile(token: string, over: Partial<TvLinkDeps> = {}): TvProfile[] {
  const deps = { ...defaults(), ...over };
  const list = read(deps).filter((p) => p.token !== token);
  write(deps, list);
  return list.slice();
}

/** Tests: as on a fresh page. */
export function forgetProfilesMemory(): void {
  memory = null;
}

// ── Phone side ──

/** The ticket behind a scanned link (`{ ticketId }`) or a typed 6-digit code (`{ code }`): a sign-in or a claim. */
export const findTicket = (by: { ticketId: string } | { code: string }, over: Partial<TvLinkDeps> = {}): Promise<TvLinkResult<TvFindResponse>> => phone(TV_FIND_PATH, by, tvFindResponseSchema, over);
/** "Yes": this phone's account plays on that TV; `remember` = "Remember me on this TV". */
export const approveTicket = (ticketId: string, remember: boolean, over: Partial<TvLinkDeps> = {}): Promise<TvLinkResult<{ ok: true }>> => phone(TV_APPROVE_PATH, { ticketId, remember }, tvOkResponseSchema, over);
/** "No": the TV is told at once. */
export const refuseTicket = (ticketId: string, over: Partial<TvLinkDeps> = {}): Promise<TvLinkResult<{ ok: true }>> => phone(TV_REFUSE_PATH, { ticketId }, tvOkResponseSchema, over);
/** Takes a guest seat's rewards onto this phone's account (once). */
export const acceptClaim = (ticketId: string, over: Partial<TvLinkDeps> = {}): Promise<TvLinkResult<TvAcceptResponse>> => phone(TV_ACCEPT_PATH, { ticketId }, tvAcceptResponseSchema, over);
/** The TVs this account is signed in on. */
export const listTvs = async (over: Partial<TvLinkDeps> = {}): Promise<TvLinkResult<TvListEntry[]>> => {
  const r = await phone(TV_LIST_PATH, {}, tvListResponseSchema, over);
  return r.ok ? { ok: true, value: r.value.tvs } : r;
};
/** Signs one TV out: its token stops working at once. */
export const removeTv = (id: string, over: Partial<TvLinkDeps> = {}): Promise<TvLinkResult<{ ok: true }>> => phone(TV_REMOVE_PATH, { id }, tvOkResponseSchema, over);
