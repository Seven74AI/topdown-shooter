/**
 * Player text for a failed create/join (Story 2.1; Story 2.3 reuses it). Short and plain
 * (architecture › Error Handling). Server refusals arrive as an SDK `MatchMakeError` whose
 * `message` is the `JoinRefusal` reason; Colyseus' own 522 errors are told apart by message.
 */
import { clientLog } from "../debug/clientLog";
export const JOIN_ERROR_TEXT = {
  balanceMismatch: "Please refresh",
  /** Story 8.10 (D5): the server's wire format changed (a tab left open across a deploy). */
  updateRequired: "A new version is out. Please reload.",
  notFound: "Game not found",
  full: "This game is full",
  /** Story 8.2: a started run takes new players in build phases; `run_started` now means the run shows Results. */
  started: "This run is ending, try again in a moment",
  /** Story 8.2 (J3, decision E8-J3): every free slot is taken or kept for a teammate's seat. */
  runFull: "This run is full",
  /** Story 8.3 (H3): the host removed this player from the room. */
  removed: "You were removed from this run",
  /** Story 8.6 (S3): the saved run is open in another room right now. */
  saveBusy: "This run is already being played",
  /** Story 8.6: expired, finished, or not yours. */
  saveGone: "This saved game is no longer available",
  /** Story 8.6: the save server is down (brief 20: Create / Join / Practice still work). */
  saveUnavailable: "Couldn't open the saved game",
  /** Review M3 (decision 8.6-B8): the save was made for another map; it is removed (its Supplies were paid). */
  saveTooOld: "This saved game is too old",
  rateLimited: "Too many games created, try again in a minute",
  unreachable: "Can't reach the server",
  invalid: "Check your name and try again",
  /** Same guest token already in the room: this device joined in another tab (Story 2.3). */
  alreadyJoined: "You're already in this game",
  /** Story 11.7: a saved Random city from an older generator. */
  cityTooOld: "This city is from an older version",
  /** Story 16.2: another device is this room's TV. */
  screenTaken: "This game already has a TV",
  /**
   * Story 17.6: a phone opened a TV room's link or typed its code. Shown as a notice of its own with "Back to start"
   * (`main.ts › enterLobby`), not as the start screen's error line.
   */
  tvControllers: "This game is on a TV. It is played with PlayStation or Xbox controllers: pick one up at the TV and press ✕ or A to join.",
  unknown: "Something went wrong, try again",
} as const;

/** Colyseus "invalid room id" (not found, or locked when full). */
const INVALID_ROOM_ID = 522;
/** Gateway/proxy errors (Vite proxy or Caddy with the game server down) and shutdown. */
/** 404/405: a static host with no game server (e.g. the GitHub Pages build). */
const UNREACHABLE_STATUS = new Set([404, 405, 502, 503, 504]);

export function joinErrorText(err: unknown): string {
  if (typeof err !== "object" || err === null) return JOIN_ERROR_TEXT.unreachable;
  const code = (err as { code?: unknown }).code;
  const message = String((err as { message?: unknown }).message ?? "");
  clientLog.note("join.refused", { code: typeof code === "number" ? code : "none", reason: message.slice(0, 40) }); // Story 10.6
  if (typeof code !== "number") return JOIN_ERROR_TEXT.unreachable; // fetch/WebSocket failure
  switch (message) {
    case "balance_mismatch":
      return JOIN_ERROR_TEXT.balanceMismatch;
    case "update_required":
      return JOIN_ERROR_TEXT.updateRequired;
    case "run_started":
      return JOIN_ERROR_TEXT.started;
    case "run_full":
      return JOIN_ERROR_TEXT.runFull;
    case "removed":
      return JOIN_ERROR_TEXT.removed;
    case "save_busy":
      return JOIN_ERROR_TEXT.saveBusy;
    case "save_gone":
      return JOIN_ERROR_TEXT.saveGone;
    case "save_unavailable":
      return JOIN_ERROR_TEXT.saveUnavailable;
    case "save_too_old":
      return JOIN_ERROR_TEXT.saveTooOld;
    case "city_too_old":
      return JOIN_ERROR_TEXT.cityTooOld;
    case "rate_limited":
      return JOIN_ERROR_TEXT.rateLimited;
    case "invalid_options":
      return JOIN_ERROR_TEXT.invalid;
    case "screen_taken":
      return JOIN_ERROR_TEXT.screenTaken;
    case "tv_controllers":
      return JOIN_ERROR_TEXT.tvControllers;
    case "already_joined":
      return JOIN_ERROR_TEXT.alreadyJoined;
  }
  if (code === INVALID_ROOM_ID && /not found/i.test(message)) return JOIN_ERROR_TEXT.notFound;
  if (code === INVALID_ROOM_ID && /locked/i.test(message)) return JOIN_ERROR_TEXT.full;
  if (UNREACHABLE_STATUS.has(code)) return JOIN_ERROR_TEXT.unreachable;
  return JOIN_ERROR_TEXT.unknown;
}

/** The balance mismatch and update texts come with a Refresh button. */
export function needsRefresh(text: string | undefined): boolean {
  return text === JOIN_ERROR_TEXT.balanceMismatch || text === JOIN_ERROR_TEXT.updateRequired;
}
