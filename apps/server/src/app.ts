import { createRouter, defineRoom, defineServer } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { RUN_ROOM_NAME } from "@topdown/shared";
import { createAccountRoutes } from "./auth/accountRoutes";
import { setRoomAccounts } from "./auth/roomAccounts";
import { randomSessionSecret } from "./auth/ticket";
import { accountsRepo } from "./db/accountsRepo";
import { progressRepo } from "./db/progressRepo";
import { type Database, openPglite } from "./db/client";
import { createGuardedHttpServer } from "./net/httpGuard";
import { MAX_CLIENT_MESSAGE_BYTES, TRANSPORT_PING_INTERVAL_MS, TRANSPORT_PING_MAX_RETRIES } from "./net/limits";
import { originAllowed } from "./net/origin";
import { accountActionIpLimiter, accountActionLimiter, accountSessionLimiter, nameCheckIpLimiter, loginIpLimiter, loginNameLimiter, newGuestLimiter, rateLimitLogGate, lookAccountLimiter, lookIpLimiter, trainAccountLimiter, trainIpLimiter, unlockAccountLimiter, unlockIpLimiter, settingsIpLimiter, settingsAccountLimiter, deleteIpLimiter } from "./net/rateLimit";
import { deviceTokensRepo } from "./db/deviceTokensRepo";
import { warmDummyHash } from "./auth/passwords";
import { unlockRequests } from "./auth/unlock";
import { trainRequests } from "./auth/train";
import { health } from "./ops/health";
import { log } from "./ops/logger";
import { RunRoom } from "./rooms/RunRoom";
import { savedRunsRepo, type SavedRunsRepo } from "./db/savedRunsRepo";
import { setRoomSaves } from "./run/roomSaves";
import { runResultsRepo } from "./db/runResultsRepo";
import { setRoomRunResults } from "./run/roomRunResults";
import { createDeleteSavedRunRoute, createSavedRunsRoute } from "./auth/savedRunsRoute";
import { reportIpDayLimiter, reportIpLimiter, savedRunsIpLimiter } from "./net/rateLimit";
import { reportsRepo } from "./db/reportsRepo";
import { createReportRoute } from "./auth/reportRoute";
import { feedbackRepo } from "./db/feedbackRepo";
import { createFeedbackRoutes } from "./auth/feedbackRoute";
import { feedbackAccountLimiter, feedbackIpLimiter } from "./net/rateLimit";
import { tvActionAccountLimiter, tvCodeAccountFailures, tvCodeIpFailures, tvPhoneIpLimiter, tvPollIpLimiter, tvSessionIpLimiter, tvTicketIpLimiter } from "./net/rateLimit";
import { tvTokensRepo } from "./db/tvTokensRepo";
import { createTvLinkRoutes } from "./auth/tvLinkRoutes";
import { TvTickets } from "./auth/tvTickets";

export interface GameServerOptions {
  /**
   * Origins allowed to open a WebSocket (Story 2.2 AC 2), already parsed by `parseAllowedOrigins`
   * from `PUBLIC_ORIGIN`. Empty (dev, tests): every origin is allowed and a warning is logged.
   */
  allowedOrigins?: readonly string[];
  /** Dev builds let a host start alone (Story 2.3). Room defaults override anything a client sends. */
  allowSoloStart?: boolean;
  /** Story 2.10: hosts may run a fixed test scenario (`ALLOW_TEST_SCENARIOS=1`, the test day only). */
  allowTestScenarios?: boolean;
  /**
   * Story 7.1: where progress is saved. index.ts passes PostgreSQL (`DATABASE_URL`) or the dev PGlite directory;
   * omitted (tests, tools): a lazy in-memory PGlite, opened only if a route or room asks for it.
   */
  database?: Database;
  /** Story 7.1: HMAC key of the session tickets. Required in production (index.ts); random per start otherwise. */
  sessionSecret?: string;
  /** Story 7.6 review L1: re-check a join ticket's device row (default true; off only in tests with made-up accounts). */
  checkTicketRows?: boolean;
  /**
   * Story 10.7: write the run stats rows (default true). `bootTestServer` turns it off unless the test passes its own
   * database, so a room test never opens the lazy PGlite just for them.
   */
  recordRunStats?: boolean;
}

/**
 * The game server: the `run` room, `GET /health`, `POST /account/session` (Story 7.1), `POST /account/unlock` (7.3), `POST /account/training` (7.5), `POST /account/upgrade|login|recover|logout` (7.6), `POST /account/look` (7.10), `POST /account/settings|delete` (10.1), `POST /account/report` (10.6), `POST /account/feedback/mine|answer|all` (10.13), `POST /account/tv/*` (17.5a), a WebSocket transport that refuses frames over
 * 1 KB (Story 2.1 AC 5) and upgrades from other origins (Story 2.2 AC 2), on our own HTTP server
 * that refuses oversized request bodies before Colyseus buffers them (Story 2.1 review).
 * Not listening yet: `index.ts` (or a test) calls `listen(port)`.
 */
export function createGameServer({
  allowedOrigins = [],
  allowSoloStart = false,
  allowTestScenarios = false,
  database = openPglite(),
  sessionSecret = randomSessionSecret(),
  checkTicketRows = true,
  recordRunStats = true,
}: GameServerOptions = {}) {
  if (allowedOrigins.length === 0) log.warn("origin_check_disabled");
  const accounts = accountsRepo(database);
  const progress = progressRepo(database);
  const { accountSession, accountUnlock, accountTraining, accountUpgrade, accountLogin, accountRecover, accountLogout, accountLook, accountSettings, accountDelete } = createAccountRoutes({
    accounts,
    progress, // Story 7.3 (AC 4) + 7.9: the session reply carries the progress (Supplies, unlocks, look); one repo shared with the rooms
    newGuestLimiter,
    sessionLimiter: accountSessionLimiter,
    logGate: rateLimitLogGate,
    sessionSecret,
    allowedOrigins,
    unlock: { progress, ipLimiter: unlockIpLimiter, accountLimiter: unlockAccountLimiter, requests: unlockRequests }, // Story 7.3
    train: { progress, ipLimiter: trainIpLimiter, accountLimiter: trainAccountLimiter, requests: trainRequests }, // Story 7.5
    // Story 7.6: upgrade / login / recover / logout
    auth: { devices: deviceTokensRepo(database), loginIpLimiter, loginNameLimiter, actionIpLimiter: accountActionIpLimiter, actionLimiter: accountActionLimiter, nameCheckIpLimiter },
    look: { progress, ipLimiter: lookIpLimiter, accountLimiter: lookAccountLimiter }, // Story 7.10
    settings: { progress, ipLimiter: settingsIpLimiter, accountLimiter: settingsAccountLimiter }, // Story 10.1
    remove: { ipLimiter: deleteIpLimiter, nameLimiter: loginNameLimiter }, // Story 10.1 (E7-A8)
  });
  void warmDummyHash(); // Story 7.6 review N3: the missing-name verify costs the same from the first login
  setRoomAccounts({ sessionSecret, accounts, progress, checkTicketRows }); // Story 7.2: banking; 7.6 L1: ticket row check
  const saves: SavedRunsRepo = savedRunsRepo(database);
  setRoomSaves(saves); // Stories 8.4–8.6: autosaves, Save and quit, resume
  setRoomRunResults(recordRunStats ? runResultsRepo(database) : null); // Story 10.7: the run stats rows
  const savedRuns = createSavedRunsRoute({ accounts, saves, allowedOrigins, ipLimiter: savedRunsIpLimiter }); // Story 8.6
  const savedRunDelete = createDeleteSavedRunRoute({ accounts, saves, allowedOrigins, ipLimiter: savedRunsIpLimiter }); // Story 11.7
  // Story 10.6: Report a problem (the one 64 KB body path, B2)
  const accountReport = createReportRoute({ reports: reportsRepo(database), allowedOrigins, ipLimiter: reportIpLimiter, ipDayLimiter: reportIpDayLimiter, logGate: rateLimitLogGate });
  // Story 10.13: the assets feedback page (friends signed in answer; admins read everything)
  const { feedbackMine, feedbackAnswer, feedbackAll } = createFeedbackRoutes({ accounts, feedback: feedbackRepo(database), allowedOrigins, ipLimiter: feedbackIpLimiter, accountLimiter: feedbackAccountLimiter, logGate: rateLimitLogGate });
  // Story 17.5a: sign in on the TV with your phone (link tickets in memory, play-only tokens, guest claims)
  const tvTickets = new TvTickets();
  const tvRoutes = createTvLinkRoutes({ accounts, progress, tvTokens: tvTokensRepo(database), saves, tickets: tvTickets, sessionSecret, allowedOrigins, ticketIpLimiter: tvTicketIpLimiter, pollIpLimiter: tvPollIpLimiter, sessionIpLimiter: tvSessionIpLimiter, phoneIpLimiter: tvPhoneIpLimiter, actionLimiter: tvActionAccountLimiter, codeAccountFailures: tvCodeAccountFailures, codeIpFailures: tvCodeIpFailures, newGuestLimiter, logGate: rateLimitLogGate });
  const server = defineServer({
    rooms: { [RUN_ROOM_NAME]: defineRoom(RunRoom, { allowSoloStart, allowTestScenarios }) },
    routes: createRouter({ health, accountSession, accountUnlock, accountTraining, accountUpgrade, accountLogin, accountRecover, accountLogout, accountLook, accountSettings, accountDelete, savedRuns, savedRunDelete, accountReport, feedbackMine, feedbackAnswer, feedbackAll, ...tvRoutes }),
    transport: new WebSocketTransport({
      server: createGuardedHttpServer(),
      maxPayload: MAX_CLIENT_MESSAGE_BYTES,
      // Story 8.1 (AC 8, D8): ≈ 12–15 s before a silent socket is terminated (Colyseus default 2 retries ≈ 6–9 s).
      pingInterval: TRANSPORT_PING_INTERVAL_MS,
      pingMaxRetries: TRANSPORT_PING_MAX_RETRIES,
      beforeUpgrade: (_request, ctx) => {
        if (originAllowed(ctx.headers.get("origin"), allowedOrigins)) return;
        log.warn({ origin: ctx.headers.get("origin"), ip: ctx.ip }, "ws_origin_refused");
        return new Response("Forbidden", { status: 403 });
      },
    }),
    // Colyseus's own lines carry no roomId: keep only its errors (rooms log refusals themselves).
    logger: log.child({ src: "colyseus" }, { level: "error" }),
    greet: false,
  });
  // Story 7.1: close the pool / PGlite after the rooms have closed (graceful stop, redeploy, test teardown).
  server.onShutdown(() => database.close());
  return Object.assign(server, { saves, tvTickets });
}

export type GameServer = ReturnType<typeof createGameServer>;
