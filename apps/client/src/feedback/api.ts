/**
 * Story 10.13: the feedback page's three server calls (`/api/account/feedback/{mine,answer,all}`). Same identity as
 * the game: the session cookie, else the `localStorage` copy of the device token in the body (NR-2, like `/saved-runs`).
 * A 401 on an answer or the admin read (no session cookie yet on this browser) asks for a session once
 * (`/account/session`, as Create / Join do), then tries again; the page-load read never does (review L9). Never throws: every failure is a `{ kind }` the page shows.
 */
import {
  FEEDBACK_ALL_PATH,
  FEEDBACK_ANSWER_PATH,
  FEEDBACK_MINE_PATH,
  feedbackAllResponseSchema,
  feedbackAnswerResponseSchema,
  feedbackMineResponseSchema,
  type FeedbackAllResponse,
  type FeedbackMineResponse,
  type FeedbackVerdict,
} from "@topdown/shared/feedback";
import type { z } from "zod";
import { accountSession } from "../net/account";
import { guestTokens } from "../net/guestToken";
import { serverUrl } from "../net/serverUrl";

export const FEEDBACK_TIMEOUT_MS = 8000;

export type Call<T> = { kind: "ok"; value: T } | { kind: "sign_in" } | { kind: "forbidden" } | { kind: "limited" } | { kind: "failed" };

export interface FeedbackApiDeps {
  fetch: typeof fetch;
  base: () => string;
  token: () => string;
  session: () => Promise<unknown>;
  timeoutMs: number;
}

const defaults = (): FeedbackApiDeps => ({
  fetch: (...args) => globalThis.fetch(...args),
  base: serverUrl,
  token: () => guestTokens.get(),
  session: () => accountSession(),
  timeoutMs: FEEDBACK_TIMEOUT_MS,
});

async function call<T>(path: string, body: Record<string, unknown>, schema: z.ZodType<T>, over: Partial<FeedbackApiDeps>, makeSession = true): Promise<Call<T>> {
  const deps = { ...defaults(), ...over };
  const post = async (): Promise<Response> => {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), deps.timeoutMs);
    try {
      return await deps.fetch(`${deps.base()}${path}`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...body, deviceToken: deps.token() }),
        signal: abort.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  };
  try {
    let res = await post();
    if (res.status === 401 && makeSession) {
      await deps.session(); // no device known yet on this browser: make one, then try once more
      res = await post();
    }
    if (res.status === 401) return { kind: "sign_in" };
    if (res.status === 403) {
      const msg = ((await res.json().catch(() => ({}))) as { message?: unknown }).message;
      return msg === "sign_in_required" ? { kind: "sign_in" } : { kind: "forbidden" };
    }
    if (res.status === 429) return { kind: "limited" };
    if (!res.ok) return { kind: "failed" };
    const parsed = schema.safeParse(await res.json());
    return parsed.success ? { kind: "ok", value: parsed.data } : { kind: "failed" };
  } catch {
    return { kind: "failed" };
  }
}

/**
 * The page-load read. Review L9: a 401 here (this browser's device is unknown) is answered "sign in" WITHOUT asking for a
 * session first, so an anonymous visit doesn't create a guest account just to be told to sign in.
 */
export function fetchMine(over: Partial<FeedbackApiDeps> = {}): Promise<Call<FeedbackMineResponse>> {
  return call(FEEDBACK_MINE_PATH, {}, feedbackMineResponseSchema, over, false);
}

export function sendAnswer(assetId: string, verdict: FeedbackVerdict, comment: string, over: Partial<FeedbackApiDeps> = {}): Promise<Call<{ ok: true; updatedAt: string }>> {
  return call(FEEDBACK_ANSWER_PATH, { assetId, verdict, comment }, feedbackAnswerResponseSchema, over);
}

export function fetchAll(over: Partial<FeedbackApiDeps> = {}): Promise<Call<FeedbackAllResponse>> {
  return call(FEEDBACK_ALL_PATH, {}, feedbackAllResponseSchema, over);
}
