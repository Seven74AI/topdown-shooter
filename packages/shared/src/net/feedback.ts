/**
 * Story 10.13: the assets feedback page (`/feedback`). Friends signed in to a game account tap Keep or Rework (+ an
 * optional comment) on every asset; the designer (an admin account) reads the totals. Three POST routes on the game
 * server (the browser calls them under `/api`, which Caddy and Vite strip). Each takes `{ deviceToken? }` like
 * `/saved-runs` (8.6-B2): the `__Host-tdg` cookie is read first, the body's `localStorage` copy is the fallback (NR-2).
 * The limits are protocol limits, not gameplay numbers.
 */
import { z } from "zod";
import { cleanReportText } from "./report";

/** The friend's own answers (and whether the account is an admin). */
export const FEEDBACK_MINE_PATH = "/account/feedback/mine";
/** One answer: insert or change (one per account and asset). */
export const FEEDBACK_ANSWER_PATH = "/account/feedback/answer";
/** Every answer with its friend's name: admin accounts only (403 otherwise). */
export const FEEDBACK_ALL_PATH = "/account/feedback/all";

/** A comment is cut to this many characters (trimmed first). */
export const FEEDBACK_COMMENT_MAX = 280;
/** An asset id: `<section>/<name>` from the page's catalog, lower-case. */
export const FEEDBACK_ASSET_ID_MAX = 96;
/** A body over this is refused (the HTTP guard's 2 KB cap is the outer bound). */
export const FEEDBACK_MAX_BYTES = 2048;
/** Answers one account may keep (bounds growth: the catalog has a few hundred assets). */
export const FEEDBACK_MAX_ANSWERS = 2000;
/** Writes per account per minute (and per IP: twice that). */
export const FEEDBACK_WRITES_PER_MIN = 60;
/** The admin view reads at most this many rows (newest first). */
export const FEEDBACK_ALL_MAX_ROWS = 20_000;

export const FEEDBACK_VERDICTS = ["keep", "rework"] as const;
export type FeedbackVerdict = (typeof FEEDBACK_VERDICTS)[number];

export const feedbackAssetIdSchema = z.string().max(FEEDBACK_ASSET_ID_MAX).regex(/^[a-z0-9][a-z0-9_.-]*(\/[a-z0-9_.-]+)+$/);

/** Trimmed, NUL and lone surrogates removed, then cut to 280 characters (never splitting a pair). */
export function cleanFeedbackComment(s: string): string {
  const t = cleanReportText(s).trim();
  if (t.length <= FEEDBACK_COMMENT_MAX) return t;
  const end = /[\uD800-\uDBFF]/.test(t[FEEDBACK_COMMENT_MAX - 1] as string) ? FEEDBACK_COMMENT_MAX - 1 : FEEDBACK_COMMENT_MAX;
  return t.slice(0, end).trimEnd();
}

const deviceToken = z.string().max(64).optional();

export const feedbackMineRequestSchema = z.object({ deviceToken }).strict();
export const feedbackAllRequestSchema = feedbackMineRequestSchema;

/** A comment longer than 280 as sent (up to 2× for a pasted text with spaces) is cut, never refused. */
export const feedbackAnswerRequestSchema = z
  .object({
    deviceToken,
    assetId: feedbackAssetIdSchema,
    verdict: z.enum(FEEDBACK_VERDICTS),
    comment: z.string().max(FEEDBACK_COMMENT_MAX * 2).transform(cleanFeedbackComment).optional(),
  })
  .strict();
export type FeedbackAnswerRequest = z.infer<typeof feedbackAnswerRequestSchema>;

const iso = z.string().max(40);

export const feedbackAnswerSchema = z.object({ assetId: z.string().max(FEEDBACK_ASSET_ID_MAX), verdict: z.enum(FEEDBACK_VERDICTS), comment: z.string().max(FEEDBACK_COMMENT_MAX), updatedAt: iso });
export type FeedbackAnswer = z.infer<typeof feedbackAnswerSchema>;

export const feedbackMineResponseSchema = z.object({ name: z.string().max(64), admin: z.boolean(), answers: z.array(feedbackAnswerSchema).max(FEEDBACK_MAX_ANSWERS) });
export type FeedbackMineResponse = z.infer<typeof feedbackMineResponseSchema>;

export const feedbackAnswerResponseSchema = z.object({ ok: z.literal(true), updatedAt: iso });
export type FeedbackAnswerResponse = z.infer<typeof feedbackAnswerResponseSchema>;

/** One answer as the admin view reads it: `name` is the friend's display name, `username` their sign-in name. */
export const feedbackRowSchema = feedbackAnswerSchema.extend({ name: z.string().max(64), username: z.string().max(64), createdAt: iso });
export type FeedbackRow = z.infer<typeof feedbackRowSchema>;

/** `truncated` (review L3): more answers exist than the `FEEDBACK_ALL_MAX_ROWS` sent (the most-answered assets come first). */
export const feedbackAllResponseSchema = z.object({ rows: z.array(feedbackRowSchema).max(FEEDBACK_ALL_MAX_ROWS), truncated: z.boolean() });
export type FeedbackAllResponse = z.infer<typeof feedbackAllResponseSchema>;

/** The error codes the three routes answer with (`{ message }` in a 4xx/5xx body). */
export type FeedbackError = "no_account" | "sign_in_required" | "forbidden" | "invalid_body" | "too_many_answers" | "rate_limited" | "save_unavailable";
