/**
 * Story 17.5a: "Sign in on the TV with your phone" — the HTTP API shared by the TV page, the phone and the server.
 *
 * A TV seat asks for a LINK ticket (`/account/tv/ticket`): a ticket id for the QR link, a 6-digit code as the fallback
 * and a seat token only the TV knows. A phone signed in to an account opens the link (or types the code), is asked
 * "Play as <name> on this TV?" and answers. On Yes the seat token becomes a PLAY-ONLY token of that account: it joins
 * rooms as the account and nothing else (every other account endpoint names its account by the cookie and a device row;
 * a play-only token is neither). A CLAIM ticket (GU A) puts a guest seat's rewards on the account that scans it, once.
 *
 * The TV calls read and write no cookie; the phone calls name the account by the `__Host-tdg` cookie, never by an id
 * in the body. The server sees these paths without `/api` (Caddy and Vite strip it).
 */
import { z } from "zod";
import { guestTokenSchema } from "./messages";
import { progressViewSchema, sessionTicketSchema } from "./account";

export const TV_TICKET_PATH = "/account/tv/ticket";
export const TV_POLL_PATH = "/account/tv/poll";
export const TV_SESSION_PATH = "/account/tv/session";
export const TV_FORGET_PATH = "/account/tv/forget";
export const TV_CLAIM_PATH = "/account/tv/claim";
/** Story 17.5b (B17): a TV seat's own saved games (the host seat's list on the TV). */
export const TV_SAVED_RUNS_PATH = "/account/tv/saved-runs";
export const TV_FIND_PATH = "/account/tv/find";
export const TV_APPROVE_PATH = "/account/tv/approve";
export const TV_REFUSE_PATH = "/account/tv/refuse";
export const TV_ACCEPT_PATH = "/account/tv/accept";
export const TV_LIST_PATH = "/account/tv/list";
export const TV_REMOVE_PATH = "/account/tv/remove";

/** AC 1: a ticket (link or claim) can be answered for this long. */
export const TV_TICKET_TTL_MS = 120_000;
/** B4: a sign-in without "Remember me on this TV" ends this long after the Yes. */
export const TV_SESSION_TTL_MS = 12 * 3_600_000;
/** B4: a remembered TV is dropped after this long without a seat session. */
export const TV_REMEMBER_IDLE_MS = 90 * 86_400_000;
/** B4: TVs one account can be signed in on; one more drops the one unused the longest. */
export const TV_MAX_PER_ACCOUNT = 8;
/** How often the TV asks whether its ticket was answered (`waitForTicket`). */
export const TV_POLL_INTERVAL_MS = 1500;
export const TV_LABEL_MAX = 24;
export const TV_CODE_LENGTH = 6;

/** A ticket id: 128 random bits, lowercase hex (the path segment of `/tv-link/<id>`). */
export const tvTicketIdSchema = z.string().regex(/^[0-9a-f]{32}$/);
export const tvCodeSchema = z.string().regex(/^[0-9]{6}$/);
const runIdSchema = z.string().uuid();
const tvLabelSchema = z.string().max(TV_LABEL_MAX);

/** The label as shown: printable, single spaces, trimmed, at most `TV_LABEL_MAX` characters ("" = none). */
export function cleanTvLabel(raw: string): string {
  return raw
    .replace(/[\p{C}\p{Z}]+/gu, " ")
    .trim()
    .slice(0, TV_LABEL_MAX)
    .trim();
}

// ── TV side (no cookie) ──

export const tvTicketRequestSchema = z.object({ label: z.string().max(64).optional() }).strict();
export const tvTicketResponseSchema = z.object({ ticketId: tvTicketIdSchema, code: tvCodeSchema, seatToken: guestTokenSchema, expiresInMs: z.number().int().positive() });
export type TvTicketResponse = z.infer<typeof tvTicketResponseSchema>;

/**
 * What a TV seat joins a room with: `token` as the join's `guestToken` and `ticket` as its `ticket` (10 minutes; ask
 * again before each join). `kind` "account" = a play-only token of an account; "guest" = a guest seat of this TV.
 * `expiresAt` (ms since 1970) is null for a remembered TV and for a guest.
 */
export const tvSeatSessionSchema = z.object({
  kind: z.enum(["account", "guest"]),
  token: guestTokenSchema,
  ticket: sessionTicketSchema,
  account: z.object({ displayName: z.string().max(64), username: z.string().max(64).nullable() }),
  remembered: z.boolean(),
  expiresAt: z.number().int().nullable(),
  progress: progressViewSchema.nullable(),
});
export type TvSeatSession = z.infer<typeof tvSeatSessionSchema>;

export const tvPollRequestSchema = z.object({ ticketId: tvTicketIdSchema, seatToken: guestTokenSchema }).strict();
export const tvPollResponseSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("waiting") }),
  z.object({ status: z.literal("approved"), remembered: z.boolean(), session: tvSeatSessionSchema }),
  z.object({ status: z.literal("refused") }),
  /** A claim ticket was taken: `name` is the account that now holds the rewards. */
  z.object({ status: z.literal("claimed"), name: z.string().max(64) }),
  /** Expired, never existed, or the seat token is not this ticket's. */
  z.object({ status: z.literal("gone") }),
]);
export type TvPollResponse = z.infer<typeof tvPollResponseSchema>;

export const tvSessionRequestSchema = z.object({ token: guestTokenSchema.optional() }).strict();
export const tvForgetRequestSchema = z.object({ token: guestTokenSchema }).strict();
export const tvOkResponseSchema = z.object({ ok: z.literal(true) });

export const tvClaimRequestSchema = z.object({ token: guestTokenSchema, runId: runIdSchema }).strict();
export const tvClaimResponseSchema = z.object({ ticketId: tvTicketIdSchema, code: tvCodeSchema, expiresInMs: z.number().int().positive() });
export type TvClaimResponse = z.infer<typeof tvClaimResponseSchema>;

/** Story 17.5b (B17): `{ token }` of a seat (a play-only token or a guest seat's) → its resumable saved games, as `/saved-runs` lists them. */
export const tvSavedRunsRequestSchema = z.object({ token: guestTokenSchema }).strict();

/** An account a TV remembers (kept on the TV by the client's `tvLinkStore`): `token` is its play-only token. */
export const tvProfileSchema = z.object({ token: guestTokenSchema, name: z.string().max(64), username: z.string().max(64).nullable(), savedAt: z.number() });
export type TvProfile = z.infer<typeof tvProfileSchema>;

// ── Phone side (the cookie names the account) ──

export const tvFindRequestSchema = z.union([z.object({ ticketId: tvTicketIdSchema }).strict(), z.object({ code: tvCodeSchema }).strict()]);
export const tvFindResponseSchema = z.object({
  kind: z.enum(["link", "claim"]),
  ticketId: tvTicketIdSchema,
  label: tvLabelSchema,
  expiresInMs: z.number().int().nonnegative(),
  /** A claim: the Supplies the claim will add: the guest seat's whole balance (review M1; equals `accept`'s `supplies`). */
  supplies: z.number().int().nonnegative().optional(),
});
export type TvFindResponse = z.infer<typeof tvFindResponseSchema>;

export const tvApproveRequestSchema = z.object({ ticketId: tvTicketIdSchema, remember: z.boolean() }).strict();
export const tvTicketOnlyRequestSchema = z.object({ ticketId: tvTicketIdSchema }).strict();
export const tvAcceptResponseSchema = z.object({ ok: z.literal(true), supplies: z.number().int().nonnegative(), progress: progressViewSchema });
export type TvAcceptResponse = z.infer<typeof tvAcceptResponseSchema>;

export const tvListRequestSchema = z.object({}).strict();
export const tvListEntrySchema = z.object({
  id: z.string().uuid(),
  label: tvLabelSchema,
  /** ms since 1970. */
  createdAt: z.number().int(),
  remembered: z.boolean(),
  /** ms since 1970; null = remembered (no end date). */
  expiresAt: z.number().int().nullable(),
});
export type TvListEntry = z.infer<typeof tvListEntrySchema>;
export const tvListResponseSchema = z.object({ tvs: z.array(tvListEntrySchema).max(TV_MAX_PER_ACCOUNT + 8) });
export const tvRemoveRequestSchema = z.object({ id: z.string().uuid() }).strict();

/** Why a TV-link call was refused (the `message` of a non-200 answer) and what the phone says. */
export const TV_LINK_ERRORS = {
  invalid_body: "That isn't a TV code",
  no_account: "Log in first",
  need_account: "Log in or save your progress first",
  forbidden: "Can't reach the save server, try later",
  tv_ticket_gone: "That code is no longer on the TV. Ask for a new one.",
  tv_gone: "This TV was signed out",
  already_played: "You already have your own rewards from this game",
  claim_nothing: "These rewards were already taken",
  rate_limited: "Too many attempts, try again in a few minutes",
  save_unavailable: "Can't reach the save server, try later",
} as const;
export type TvLinkErrorCode = keyof typeof TV_LINK_ERRORS;
