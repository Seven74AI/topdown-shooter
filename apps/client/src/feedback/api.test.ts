import { describe, expect, it, vi } from "vitest";
import { fetchAll, fetchMine, sendAnswer, type FeedbackApiDeps } from "./api";

/** Story 10.13: the page's server calls. */
const res = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
function deps(replies: Response[]): Partial<FeedbackApiDeps> & { calls: { url: string; body: unknown }[]; session: ReturnType<typeof vi.fn> } {
  const calls: { url: string; body: unknown }[] = [];
  const session = vi.fn(async () => null);
  return {
    calls,
    session,
    base: () => "https://h.example/api",
    token: () => "ab".repeat(16),
    timeoutMs: 1000,
    fetch: (async (url: string, init: RequestInit) => {
      calls.push({ url, body: JSON.parse(init.body as string) });
      const r = replies.shift();
      if (!r) throw new Error("offline");
      return r;
    }) as unknown as typeof fetch,
  };
}

describe("Story 10.13: feedback api", () => {
  it("sends the answer with the device token (NR-2) to serverUrl()/account/feedback/answer", async () => {
    const d = deps([res(200, { ok: true, updatedAt: "2026-12-16T10:00:00.000Z" })]);
    expect(await sendAnswer("zombies/walker_a", "rework", "arms", d)).toEqual({ kind: "ok", value: { ok: true, updatedAt: "2026-12-16T10:00:00.000Z" } });
    expect(d.calls).toEqual([{ url: "https://h.example/api/account/feedback/answer", body: { assetId: "zombies/walker_a", verdict: "rework", comment: "arms", deviceToken: "ab".repeat(16) } }]);
  });

  it("an answer: 401 → asks for a session once and tries again; still 401 or 403 sign_in_required → sign_in", async () => {
    const ok = deps([res(401, { message: "no_account" }), res(200, { ok: true, updatedAt: "2026-12-16T10:00:00.000Z" })]);
    expect((await sendAnswer("a/b", "keep", "", ok)).kind).toBe("ok");
    expect(ok.session).toHaveBeenCalledTimes(1);
    expect((await sendAnswer("a/b", "keep", "", deps([res(401, {}), res(401, {})]))).kind).toBe("sign_in");
    expect((await fetchMine(deps([res(403, { message: "sign_in_required" })]))).kind).toBe("sign_in");
  });

  it("review L9: the page-load read answers sign_in on a 401 WITHOUT asking for a session (no guest made for an anonymous visit)", async () => {
    const d = deps([res(401, { message: "no_account" })]);
    expect((await fetchMine(d)).kind).toBe("sign_in");
    expect(d.session).not.toHaveBeenCalled();
    expect(d.calls).toHaveLength(1);
  });

  it("403 forbidden, 429, 503, a malformed reply and no network map to their kinds (never throws)", async () => {
    expect((await fetchAll(deps([res(403, { message: "forbidden" })]))).kind).toBe("forbidden");
    expect((await sendAnswer("a/b", "keep", "", deps([res(429, { message: "rate_limited" })]))).kind).toBe("limited");
    expect((await fetchAll(deps([res(503, {})]))).kind).toBe("failed");
    expect((await fetchAll(deps([res(200, { rows: "nope" })]))).kind).toBe("failed");
    expect((await fetchMine(deps([]))).kind).toBe("failed");
  });
});
