import { err, type RecoveryJoin, type Result } from "@topdown/shared";
import type { TvRoomCard, UiRequests, UiScreen } from "../ui/uiState";
import type { RunConnection } from "./connection";
import { JOIN_ERROR_TEXT } from "./joinErrors";
import type { SeatStore } from "./seatStore";
import { SERVER_RESTARTING_TEXT, type LostReason } from "./serverNotice";

/** Story 16.2: the TV page tries a failed opening again after this long. */
export const TV_RETRY_MS = 10_000;

/** Story 16.2: the TV page's plain lines. */
export const TV_TEXT = {
  opening: "Opening a game…",
  /** The same device opened `/tv` with this seat in another tab (a duplicated tab). */
  takenOver: "This game is open in another tab",
  saved: "Run saved. Here is a new game.",
  lost: "The connection was lost. Here is a new game.",
  /** Story 16.6: the browser plays nothing before a click or a key. */
  sound: "Click once for sound",
} as const;

/** The line over the new room's code, by how the last one ended (the server's own words when it said why). */
export function tvLostNote(reason: LostReason, serverText?: string): string {
  if (reason === "saved") return TV_TEXT.saved;
  if (reason === "server_restarting") return serverText ?? SERVER_RESTARTING_TEXT;
  return TV_TEXT.lost;
}

/** Story 16.8: no new room yet: how the last one ended stays (its run may be saved), then what is wrong now. */
export function tvErrorNote(note: string, error: string): string {
  const ended = note.replace(/ Here is a new game\.$/, "").replace(/\.$/, "");
  return ended === "" ? error : `${ended}. ${error}`;
}

/** What `openTvRoom` needs of `net/connection.ts` (loaded lazily: the SDK). */
export interface TvConnection {
  reconnectSeat(token: string): Promise<RunConnection | null>;
  rejoinTv(roomId: string): Promise<RecoveryJoin<RunConnection>>;
  createTv(): Promise<Result<RunConnection, string>>;
}

/**
 * Story 16.2 (AC 8): the TV's room: the one this tab had (a reload: the SDK's token, then the seat by guest token), or a
 * new one. No answer from the server keeps the old seat (its run may be waiting, frozen): the page tries again.
 */
export async function openTvRoom(seats: SeatStore, c: TvConnection): Promise<Result<RunConnection, string>> {
  const seat = seats.load();
  if (seat) {
    const back = await c.reconnectSeat(seat.token);
    if (back) return { ok: true, value: back };
    const r = await c.rejoinTv(seat.roomId);
    if (r.ok) return { ok: true, value: r.room };
    if (r.reason === "network") return err(JOIN_ERROR_TEXT.unreachable);
    seats.clear();
  }
  return c.createTv();
}

/** The online flow's screens on a TV: its own page in the lobby, Results without buttons. */
export function tvOnlineUi(
  ui: { set(screen: UiScreen): void; request<K extends keyof UiRequests>(name: K, ...args: Parameters<UiRequests[K]>): void },
  room: TvRoomCard,
): typeof ui {
  return {
    set: (screen) => ui.set(screen.kind === "lobby" ? { kind: "tv", room, note: "", button: "" } : screen.kind === "results" ? { ...screen, tv: true } : screen),
    request: (name, ...args) => ui.request(name, ...args),
  };
}
