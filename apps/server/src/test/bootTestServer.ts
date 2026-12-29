import { ColyseusTestServer } from "@colyseus/testing";
import { createServer } from "node:net";
import { createGameServer, type GameServerOptions } from "../app";
import { accountSessionLimiter, newGuestLimiter, rateLimitLogGate, roomCreateLimiter, unlockAccountLimiter, unlockIpLimiter, lookIpLimiter, lookAccountLimiter, loginIpLimiter, loginNameLimiter, accountActionIpLimiter, accountActionLimiter, nameCheckIpLimiter } from "../net/rateLimit";
import { tvActionAccountLimiter, tvCodeAccountFailures, tvCodeIpFailures, tvPhoneIpLimiter, tvPollIpLimiter, tvSessionIpLimiter, tvTicketIpLimiter } from "../net/rateLimit";
import { log } from "../ops/logger";

/**
 * Starts the real game server for an integration test file on a free port the OS picks, because
 * `@colyseus/testing`'s `boot()` always listens on 2568, and fixed ports collide when two test
 * runs share the machine (parallel agents in worktrees).
 * Logs are silent unless `LOG_LEVEL` is set. Call `shutdown()` in `afterAll`. Solo starts are
 * allowed by default, as in dev; a test can flip `room.allowSoloStart` on a live room.
 * `cleanup()` (call it in `afterEach`) also resets the per-IP room creation limit (Story 2.2), so
 * tests creating many rooms from 127.0.0.1 don't hit it, and the new-guest limit (Story 7.1).
 * Story 7.1: without `options.database` the server gets a lazy in-memory PGlite (opened only when a test calls
 * `/account/session` or joins with an account), closed by `shutdown()`.
 */
export async function bootTestServer(
  options: GameServerOptions = {},
): Promise<{ colyseus: ColyseusTestServer; port: number }> {
  log.level = process.env.LOG_LEVEL ?? "silent";
  const port = await freePort();
  // Story 10.7: run stats rows only with a database the test passed (never the lazy PGlite opened just for them).
  const server = createGameServer({ allowSoloStart: true, recordRunStats: options.database !== undefined, ...options });
  await server.listen(port, "127.0.0.1");
  const colyseus = new ColyseusTestServer(server);
  const cleanup = colyseus.cleanup.bind(colyseus);
  colyseus.cleanup = async () => {
    roomCreateLimiter.reset();
    newGuestLimiter.reset();
    accountSessionLimiter.reset();
    rateLimitLogGate.reset();
    unlockIpLimiter.reset();
    unlockAccountLimiter.reset();
    resetAccountLimiters();
    lookIpLimiter.reset();
    lookAccountLimiter.reset();
    await cleanup();
  };
  roomCreateLimiter.reset();
  newGuestLimiter.reset();
  accountSessionLimiter.reset();
  rateLimitLogGate.reset();
  unlockIpLimiter.reset();
  unlockAccountLimiter.reset();
  resetAccountLimiters();
  lookIpLimiter.reset();
  lookAccountLimiter.reset();
  return { colyseus, port };
}

/** Story 7.6: the login / account-action limiters. */
function resetAccountLimiters(): void {
  loginIpLimiter.reset();
  loginNameLimiter.reset();
  accountActionIpLimiter.reset();
  accountActionLimiter.reset();
  nameCheckIpLimiter.reset();
  for (const l of [tvActionAccountLimiter, tvCodeAccountFailures, tvCodeIpFailures, tvPhoneIpLimiter, tvPollIpLimiter, tvSessionIpLimiter, tvTicketIpLimiter]) l.reset(); // Story 17.5a
}

/** A port that was free a moment ago (bind to 0, read it, close). */
function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      const port = typeof address === "object" && address ? address.port : 0;
      probe.close(() => (port > 0 ? resolve(port) : reject(new Error("no free port"))));
    });
  });
}
