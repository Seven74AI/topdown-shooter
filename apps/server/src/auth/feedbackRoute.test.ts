import {
  FEEDBACK_COMMENT_MAX,
  FEEDBACK_WRITES_PER_MIN,
  feedbackAllResponseSchema,
  feedbackAnswerResponseSchema,
  feedbackMineResponseSchema,
} from "@topdown/shared/feedback";
import { upgradeResponseSchema } from "@topdown/shared";
import type { ColyseusTestServer } from "@colyseus/testing";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { accountsRepo, adminsRepo } from "../db/accountsRepo";
import { type Database, openPglite } from "../db/client";
import { feedbackRepo } from "../db/feedbackRepo";
import { feedbackAccountLimiter, feedbackIpLimiter, rateLimitLogGate, SlidingWindowLimiter } from "../net/rateLimit";
import { log } from "../ops/logger";
import { hashGuestToken } from "../run/lobby";
import { bootTestServer } from "../test/bootTestServer";
import { deleteAccountRowForTest } from "../db/testQueries";
import { saveAnswer } from "./feedbackRoute";

/** Story 10.13: the assets feedback routes over real HTTP, on PGlite (the real-PostgreSQL race: realPostgresFeedback). */
const PASSWORD = "correct horse 13";
let colyseus: ColyseusTestServer;
let database: Database;
let port: number;
let ipSeq = 0;
const nextIp = () => `10.113.${Math.floor(++ipSeq / 250)}.${ipSeq % 250}`;

type Res = { status: number; body: Record<string, unknown>; token: string | undefined };
async function post(path: string, body: unknown, opts: { cookie?: string; ip?: string; raw?: string; headers?: Record<string, string> } = {}): Promise<Res> {
  const headers: Record<string, string> = { "content-type": "application/json", "x-real-ip": opts.ip ?? nextIp(), ...opts.headers };
  if (opts.cookie !== undefined) headers.cookie = `__Host-tdg=${opts.cookie}`;
  const res = await fetch(`http://127.0.0.1:${port}${path}`, { method: "POST", headers, body: opts.raw ?? JSON.stringify(body) });
  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(text) as Record<string, unknown>;
  } catch {
    /* not JSON */
  }
  return { status: res.status, body: parsed, token: /^__Host-tdg=([0-9a-f]{32});/.exec(res.headers.get("set-cookie") ?? "")?.[1] };
}

let names = 0;
const uname = () => `fb_${Date.now() % 100000}_${++names}`;
async function guest(): Promise<string> {
  const g = await post("/account/session", {});
  expect(g.token).toMatch(/^[0-9a-f]{32}$/);
  return g.token as string;
}
/** A full account (a guest saved), optionally an admin. */
async function account(opts: { admin?: boolean } = {}): Promise<{ token: string; username: string; id: string }> {
  const token = await guest();
  const username = uname();
  const r = await post("/account/upgrade", { username, password: PASSWORD }, { cookie: token });
  expect(r.status).toBe(200);
  upgradeResponseSchema.parse(r.body);
  if (opts.admin) expect(await adminsRepo(database).setAdmin(username.toLowerCase(), true)).not.toBeNull();
  const a = await accountsRepo(database).findByTokenHash(hashGuestToken(token));
  return { token, username, id: a!.id };
}
const answer = (cookie: string, assetId: string, verdict: string, comment?: string, ip?: string) =>
  post("/account/feedback/answer", { assetId, verdict, ...(comment === undefined ? {} : { comment }) }, { cookie, ...(ip ? { ip } : {}) });
const mine = (cookie?: string, body: unknown = {}) => post("/account/feedback/mine", body, cookie === undefined ? {} : { cookie });

beforeAll(async () => {
  log.level = "silent";
  database = openPglite();
  const booted = await bootTestServer({ database });
  colyseus = booted.colyseus;
  port = booted.port;
});
afterEach(async () => {
  vi.restoreAllMocks();
  feedbackIpLimiter.reset();
  feedbackAccountLimiter.reset();
  await colyseus.cleanup();
});
afterAll(async () => colyseus.shutdown());

describe("Story 10.13: POST /account/feedback/answer and /mine", () => {
  it("a signed-in friend answers; /mine gives the answers back; a change keeps one row (upsert), keeps created_at, moves updated_at", async () => {
    const a = await account();
    const r1 = await answer(a.token, "zombies/walker_a", "rework", "  arms too long  ");
    expect(r1.status).toBe(200);
    const t1 = feedbackAnswerResponseSchema.parse(r1.body).updatedAt;
    expect((await answer(a.token, "ui/hud_ammo", "keep")).status).toBe(200);
    let m = feedbackMineResponseSchema.parse((await mine(a.token)).body);
    expect(m.admin).toBe(false);
    expect(m.name).toBe(a.username);
    expect(m.answers).toEqual([
      { assetId: "ui/hud_ammo", verdict: "keep", comment: "", updatedAt: expect.any(String) },
      { assetId: "zombies/walker_a", verdict: "rework", comment: "arms too long", updatedAt: t1 },
    ]);
    const before = (await feedbackRepo(database).mine(a.id)).find((x) => x.assetId === "zombies/walker_a")!;
    await new Promise((res) => setTimeout(res, 5));
    const r2 = await answer(a.token, "zombies/walker_a", "keep", "fine after all");
    expect(r2.status).toBe(200);
    m = feedbackMineResponseSchema.parse((await mine(a.token)).body);
    expect(m.answers).toHaveLength(2);
    const after = (await feedbackRepo(database).mine(a.id)).find((x) => x.assetId === "zombies/walker_a")!;
    expect(after.verdict).toBe("keep");
    expect(after.comment).toBe("fine after all");
    expect(after.createdAt.getTime()).toBe(before.createdAt.getTime());
    expect(after.updatedAt.getTime()).toBeGreaterThan(before.updatedAt.getTime());
  });

  it("the body's device token works without the cookie (NR-2, like /saved-runs); a cookie wins over the body", async () => {
    const a = await account();
    const b = await account();
    expect((await post("/account/feedback/answer", { deviceToken: a.token, assetId: "music/wave", verdict: "rework" })).status).toBe(200);
    expect(feedbackMineResponseSchema.parse((await mine(undefined, { deviceToken: a.token })).body).answers.map((x) => x.assetId)).toEqual(["music/wave"]);
    // cookie b + body a: b's (empty) answers
    expect(feedbackMineResponseSchema.parse((await post("/account/feedback/mine", { deviceToken: a.token }, { cookie: b.token })).body).answers).toEqual([]);
  });

  it("a comment is trimmed, cut to 280 and cleaned (NUL, lone surrogates); stored as typed text (no HTML escaping server-side)", async () => {
    const a = await account();
    const long = `  <b>x</b>\u0000\uD83D ${"é".repeat(400)}  `;
    expect((await answer(a.token, "effects/fire", "rework", long)).status).toBe(200);
    const row = (await feedbackRepo(database).mine(a.id))[0]!;
    expect(row.comment.startsWith("<b>x</b> éé")).toBe(true);
    expect(row.comment.length).toBe(FEEDBACK_COMMENT_MAX);
    // eslint-disable-next-line no-control-regex -- the point
    expect(/\u0000|[\uD800-\uDFFF]/.test(row.comment)).toBe(false);
    // over 2× the max as sent: refused (not cut)
    expect((await answer(a.token, "effects/fire", "rework", "x".repeat(FEEDBACK_COMMENT_MAX * 2 + 1))).status).toBe(400);
  });

  it("400 for a bad verdict, a bad asset id, an unknown field, a body over 2 KB; 413 by Content-Length; nothing stored", async () => {
    const a = await account();
    for (const body of [
      { assetId: "zombies/walker_a", verdict: "maybe" },
      { assetId: "Zombies/Walker", verdict: "keep" },
      { assetId: "noslash", verdict: "keep" },
      { assetId: "../etc/passwd", verdict: "keep" },
      { assetId: "zombies/walker_a", verdict: "keep", accountId: "x" },
      { assetId: `zombies/${"a".repeat(100)}`, verdict: "keep" },
    ]) {
      expect((await post("/account/feedback/answer", body, { cookie: a.token })).status, JSON.stringify(body)).toBe(400);
    }
    const big = JSON.stringify({ assetId: "zombies/walker_a", verdict: "keep", comment: "x".repeat(2100) });
    expect((await post("/account/feedback/answer", null, { cookie: a.token, raw: big })).status).toBe(413);
    expect(await feedbackRepo(database).mine(a.id)).toEqual([]);
  });

  it("401 without a device / with an unknown one; 403 sign_in_required for a guest (nothing stored)", async () => {
    expect((await post("/account/feedback/answer", { assetId: "zombies/walker_a", verdict: "keep" })).status).toBe(401);
    expect((await answer("0".repeat(32), "zombies/walker_a", "keep")).status).toBe(401);
    const g = await guest();
    const r = await answer(g, "zombies/walker_a", "keep");
    expect(r.status).toBe(403);
    expect(r.body.message).toBe("sign_in_required");
    expect((await mine(g)).body.message).toBe("sign_in_required");
  });

  it(`429 after ${FEEDBACK_WRITES_PER_MIN} answers per account per minute (from many IPs); another account is not limited`, async () => {
    const a = await account();
    const b = await account();
    for (let i = 0; i < FEEDBACK_WRITES_PER_MIN; i++) expect((await answer(a.token, `zombies/z${i}`, "keep")).status).toBe(200);
    const r = await answer(a.token, "zombies/one_more", "keep");
    expect(r.status).toBe(429);
    expect(r.body.message).toBe("rate_limited");
    expect((await answer(b.token, "zombies/one_more", "keep")).status).toBe(200);
    expect(await feedbackRepo(database).mine(a.id)).toHaveLength(FEEDBACK_WRITES_PER_MIN);
  });

  it("429 after 120 calls per IP per minute, before the database", async () => {
    const a = await account();
    const ip = "10.113.250.1";
    for (let i = 0; i < 120; i++) await post("/account/feedback/mine", {}, { ip });
    expect((await post("/account/feedback/mine", {}, { ip, cookie: a.token })).status).toBe(429);
  });

  it("too_many_answers: a NEW asset over the per-account cap is refused; changing an existing answer still works", async () => {
    const a = await account();
    const deps = { accounts: accountsRepo(database), feedback: feedbackRepo(database), accountLimiter: new SlidingWindowLimiter(1000, 60_000), logGate: rateLimitLogGate, maxAnswers: 3 };
    for (const id of ["a/1", "a/2", "a/3"]) expect((await saveAnswer(a.token, { assetId: id, verdict: "keep" }, "ip", deps)).status).toBe(200);
    const over = await saveAnswer(a.token, { assetId: "a/4", verdict: "keep" }, "ip", deps);
    expect(over).toEqual({ status: 429, error: "too_many_answers" });
    expect((await saveAnswer(a.token, { assetId: "a/2", verdict: "rework", comment: "changed" }, "ip", deps)).status).toBe(200);
    expect((await feedbackRepo(database).mine(a.id)).map((r) => [r.assetId, r.verdict])).toEqual([["a/1", "keep"], ["a/2", "rework"], ["a/3", "keep"]]);
  });

  it("403 for a foreign Origin on all three routes when PUBLIC_ORIGIN is set (CSRF)", async () => {
    const other = await bootTestServer({ allowedOrigins: ["https://hordes.example"], database: openPglite() });
    try {
      for (const path of ["/account/feedback/mine", "/account/feedback/answer", "/account/feedback/all"]) {
        const send = (origin?: string) =>
          fetch(`http://127.0.0.1:${other.port}${path}`, { method: "POST", headers: { "content-type": "application/json", "x-real-ip": nextIp(), ...(origin ? { origin } : {}) }, body: JSON.stringify({ assetId: "a/b", verdict: "keep" }) });
        expect((await send("https://evil.example")).status, path).toBe(403);
        expect((await send()).status, path).toBe(403);
        expect((await send("https://hordes.example")).status, path).toBe(path.endsWith("answer") ? 401 : 400); // past the check (mine/all refuse the extra fields)
      }
    } finally {
      await other.colyseus.shutdown();
    }
  });

  it("a deleted account's answers go with it (cascade)", async () => {
    const a = await account();
    expect((await answer(a.token, "zombies/walker_a", "rework")).status).toBe(200);
    expect(await feedbackRepo(database).mine(a.id)).toHaveLength(1);
    await deleteAccountRowForTest(database, a.id);
    expect(await feedbackRepo(database).mine(a.id)).toEqual([]);
    expect((await feedbackRepo(database).all()).rows.some((r) => r.username === a.username)).toBe(false);
  });

  it("503 save_unavailable when the database fails (no stack, no text in the log)", async () => {
    const a = await account();
    const deps = { accounts: accountsRepo(database), feedback: { ...feedbackRepo(database), answer: () => Promise.reject(new Error("down")) }, accountLimiter: new SlidingWindowLimiter(1000, 60_000), logGate: rateLimitLogGate };
    expect(await saveAnswer(a.token, { assetId: "a/1", verdict: "keep", comment: "secret" }, "ip", deps)).toEqual({ status: 503, error: "save_unavailable" });
  });
});

describe("Story 10.13: POST /account/feedback/all (admin view)", () => {
  it("an admin reads every answer of every friend with name and dates; 403 forbidden for a friend, a guest; 401 without a device", async () => {
    const f1 = await account();
    const f2 = await account();
    const boss = await account({ admin: true });
    await answer(f1.token, "zombies/walker_a", "rework", "too bright");
    await answer(f2.token, "zombies/walker_a", "rework");
    await answer(f2.token, "behemoth/walk", "keep", "love it");
    const r = await post("/account/feedback/all", {}, { cookie: boss.token });
    expect(r.status).toBe(200);
    expect(feedbackAllResponseSchema.parse(r.body).truncated).toBe(false);
    const rows = feedbackAllResponseSchema.parse(r.body).rows.filter((x) => [f1.username, f2.username].includes(x.username));
    expect(rows).toHaveLength(3);
    expect(rows.find((x) => x.username === f1.username)).toMatchObject({ assetId: "zombies/walker_a", verdict: "rework", comment: "too bright", name: f1.username });
    expect(rows.every((x) => !Number.isNaN(Date.parse(x.createdAt)) && !Number.isNaN(Date.parse(x.updatedAt)))).toBe(true);
    expect(feedbackMineResponseSchema.parse((await mine(boss.token)).body).admin).toBe(true);

    const friend = await post("/account/feedback/all", {}, { cookie: f1.token });
    expect([friend.status, friend.body.message]).toEqual([403, "forbidden"]);
    expect(friend.body.rows).toBeUndefined();
    const g = await post("/account/feedback/all", {}, { cookie: await guest() });
    expect([g.status, g.body.message]).toEqual([403, "forbidden"]);
    expect((await post("/account/feedback/all", {})).status).toBe(401);
  });
});
