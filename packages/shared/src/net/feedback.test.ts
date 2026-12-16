import { describe, expect, it } from "vitest";
import { cleanFeedbackComment, FEEDBACK_COMMENT_MAX, feedbackAnswerRequestSchema, feedbackAssetIdSchema } from "./feedback";

/** Story 10.13: the feedback protocol's checks. */
describe("Story 10.13: feedback protocol", () => {
  it("asset ids: <section>/<name>, lower case, ≤ 96", () => {
    for (const ok of ["zombies/walker_a", "music/ambience_collapse_ash", "other/fx_ambient", "a/b/c"]) expect(feedbackAssetIdSchema.safeParse(ok).success, ok).toBe(true);
    for (const bad of ["Zombies/walker", "walker", "/x", "a//b", "a/b/", "../x", "a/b c", `a/${"x".repeat(95)}`]) expect(feedbackAssetIdSchema.safeParse(bad).success, bad).toBe(false);
  });

  it("comments: trimmed, NUL and lone surrogates removed, cut to 280 without splitting a pair", () => {
    expect(cleanFeedbackComment("  hi\u0000 \uD83D  ")).toBe("hi");
    const emoji = `${"x".repeat(FEEDBACK_COMMENT_MAX - 1)}😀more`;
    expect(cleanFeedbackComment(emoji)).toBe("x".repeat(FEEDBACK_COMMENT_MAX - 1));
    expect(cleanFeedbackComment("y".repeat(400))).toHaveLength(FEEDBACK_COMMENT_MAX);
  });

  it("the answer body: strict, verdict keep | rework, comment optional and cleaned", () => {
    expect(feedbackAnswerRequestSchema.parse({ assetId: "ui/ping", verdict: "keep", comment: "  ok  " })).toEqual({ assetId: "ui/ping", verdict: "keep", comment: "ok" });
    expect(feedbackAnswerRequestSchema.safeParse({ assetId: "ui/ping", verdict: "meh" }).success).toBe(false);
    expect(feedbackAnswerRequestSchema.safeParse({ assetId: "ui/ping", verdict: "keep", accountId: "x" }).success).toBe(false);
  });
});
