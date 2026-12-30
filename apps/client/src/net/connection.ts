import { Callbacks, Client, type Room } from "@colyseus/sdk";
import {
  DOWNTOWN_MAP,
  cityProbe,
  NET_PROTOCOL_VERSION,
  RUN_ROOM_NAME,
  SCREEN_NAME,
  err,
  isRoomCode,
  normalizeRoomCode,
  ok,
  type JoinOptions,
  type PlayerStateView,
  type RecoveryJoin,
  type Result,
  type RunStateView,
} from "@topdown/shared";
import { JOIN_ERROR_TEXT, joinErrorText } from "./joinErrors";
import { clientBalance } from "../debug/clientBalance";
import { joinAccount, recoveryAccount } from "./account";
import { getGuestToken } from "./guestToken";
import { serverUrl } from "./serverUrl";
import { netMeter } from "./netMeter";
import { urlOptions } from "../debug/urlOptions";

/** A connected run room; `state` is read through the plain views from shared. */
export type RunConnection = Room<unknown, RunStateView>;

export { serverUrl } from "./serverUrl";

let client: Client | null = null;
let balanceVersion: string | null = null;

const sdk = (): Client => (client ??= new Client(serverUrl()));
/** The bundled balance version (or the dev `?zdmg` one, retro A5); the server refuses any other one (AC 4). */
const clientBalanceVersion = (): string => (balanceVersion ??= clientBalance().version);

/**
 * Join options. Story 7.1: `ticket` is the fresh session ticket from `/api/account/session` (fetched right before
 * each Create / Join, after which the guest token is the server's copy); none when the save server is down (P3).
 */
const options = (intent: JoinOptions["intent"], name: string, account: { ticket?: string; look?: string } = {}): JoinOptions => {
  const o: JoinOptions = { intent, name, balanceVersion: clientBalanceVersion(), mapVersion: DOWNTOWN_MAP.version, cityVersion: cityProbe(), netProtocolVersion: NET_PROTOCOL_VERSION, guestToken: getGuestToken() };
  if (account.ticket !== undefined) o.ticket = account.ticket;
  if (account.look !== undefined) o.look = account.look; // Story 7.9: the server checks it (L1, L2)
  // Story 2.10: `?scenario=net150` on the host's create asks for the fixed test scenario.
  const scenario = urlOptions().scenario;
  if (intent === "create" && scenario) o.scenario = scenario;
  // Story 4.4 (dev builds only): `?seed=` on the host's create asks for that run seed (DEV_ALLOW_RUN_SEED=1).
  const runSeed = urlOptions().runSeed;
  if (import.meta.env.DEV && intent === "create" && runSeed !== null) o.devRunSeed = runSeed;
  return o;
};

/** Story 2.10: the overlay's byte counters follow the room just joined. */
const counted = (room: RunConnection): RunConnection => {
  netMeter.attach(room as unknown as Parameters<typeof netMeter.attach>[0]);
  return room;
};

/** Creates a run (Story 2.1). The error is player text from `joinErrorText`. */
export async function createGame(name: string): Promise<Result<RunConnection, string>> {
  try {
    const room = await sdk().create<RunStateView>(RUN_ROOM_NAME, options("create", name, await joinAccount()));
    return ok(counted(room as RunConnection));
  } catch (e) {
    return err(joinErrorText(e));
  }
}

/**
 * Story 8.6 (AC 12): resumes a saved run — a new room for it, this player as host. Needs this device's session ticket
 * (the server links the save to the account); refusals are `save_busy`, `save_gone`, `save_unavailable`.
 */
export async function resumeGame(savedRunId: string, name: string): Promise<Result<RunConnection, string>> {
  try {
    const room = await sdk().create<RunStateView>(RUN_ROOM_NAME, { ...options("resume", name, await joinAccount()), savedRunId });
    return ok(counted(room as RunConnection));
  } catch (e) {
    return err(joinErrorText(e));
  }
}

/**
 * Joins a run by its code (Story 2.3). A code that can't exist is "Game not found" without asking
 * the server. The error is player text from `joinErrorText`.
 */
export async function joinGame(code: string, name: string): Promise<Result<RunConnection, string>> {
  const roomId = normalizeRoomCode(code);
  if (!isRoomCode(roomId)) return err(JOIN_ERROR_TEXT.notFound);
  try {
    const room = await sdk().joinById<RunStateView>(roomId, options("join", name, await joinAccount()));
    return ok(counted(room as RunConnection));
  } catch (e) {
    return err(joinErrorText(e));
  }
}

/**
 * Story 8.1 (AC 6, 9): what a takeover join's failure means for the seat. `seat_kept`: the hold ran
 * out, the seat waits for a build phase (D4); a refusal that can never change (`run_started`: the run
 * is on Results; `run_full` (8.2); the room is gone; another version) is `gone`; `removed` (8.3: the
 * host removed the seat) is its own answer; anything else (no answer: the line is still cut, a proxy
 * error, the rate limit) is `network` and is tried again.
 */
export function recoveryFailure(e: unknown): "seat_kept" | "gone" | "removed" | "network" {
  if (typeof e !== "object" || e === null) return "network";
  const code = (e as { code?: unknown }).code;
  const message = String((e as { message?: unknown }).message ?? "");
  if (typeof code !== "number") return "network";
  if (message === "seat_kept") return "seat_kept";
  if (message === "removed") return "removed"; // Story 8.3 review M3: gone for good, with its own message
  // Story 8.2: `run_full` (no slot for me) never changes by retrying.
  if (message === "run_started" || message === "balance_mismatch" || message === "invalid_options" || message === "already_joined" || message === "run_full" || message === "screen_taken" || message === "tv_controllers") return "gone";
  if (code === 522 && /not found/i.test(message)) return "gone";
  return "network";
}

/**
 * Story 8.1 (AC 6): takes my seat in a started run back with a fresh join by guest token (the
 * server matches it: a held or still-open seat is taken over, a remembered one restored in a build phase).
 */
export async function rejoinGame(roomId: string, name: string): Promise<RecoveryJoin<RunConnection>> {
  try {
    const room = await sdk().joinById<RunStateView>(roomId, options("join", name, await recoveryAccount()));
    return { ok: true, room: counted(room as RunConnection) };
  } catch (e) {
    return { ok: false, reason: recoveryFailure(e) };
  }
}

/**
 * Story 17.6 (review L6): the guest token this page's TV room was made with (or taken back with). The seats name their TV
 * by it, so a device token that changes while the room lives does not lock new seats out. In memory only (NR-1).
 */
let tvToken: string | null = null;

/** Story 16.2: a TV room, with this page as its screen (no account: a TV is no player). */
export async function createTv(): Promise<Result<RunConnection, string>> {
  try {
    const o = { ...options("create", SCREEN_NAME), role: "screen" } satisfies JoinOptions;
    const room = await sdk().create<RunStateView>(RUN_ROOM_NAME, o);
    tvToken = o.guestToken;
    return ok(counted(room as RunConnection));
  } catch (e) {
    return err(joinErrorText(e));
  }
}

/** Story 16.2 (AC 3, 8): takes this device's TV seat back with a fresh join (the server knows it by the guest token). */
export async function rejoinTv(roomId: string): Promise<RecoveryJoin<RunConnection>> {
  try {
    const o = { ...options("join", SCREEN_NAME), role: "screen" } satisfies JoinOptions;
    const room = await sdk().joinById<RunStateView>(roomId, o);
    tvToken = o.guestToken;
    return { ok: true, room: counted(room as RunConnection) };
  } catch (e) {
    return { ok: false, reason: recoveryFailure(e) };
  }
}

/** Story 17.3: how a TV seat's join ended. `message`: the server's reason (`run_full`, `already_joined`, …) or "". */
export type SeatJoin = { ok: true; room: RunConnection } | { ok: false; reason: ReturnType<typeof recoveryFailure>; message: string };

/**
 * Story 17.3 (ADR-09): one more connection of the TV page, for a seat at the TV's own computer (a controller or the
 * keyboard). A player's join with the SEAT's guest token and ticket (`tvSeatIdentity.ts`), so the server's rules are any
 * player's: a new seat in the lobby, a late join in a run, and the same token again takes its seat back. Story 17.6:
 * `seat` names this page's TV by its own guest token (the one `createTv` made the room with): a TV room takes nobody
 * else (a phone is refused with `tv_controllers`). Not counted by the byte meter (that follows the screen's connection).
 */
export async function joinSeat(roomId: string, who: { guestToken: string; ticket?: string; name: string; look?: string }): Promise<SeatJoin> {
  try {
    // Story 17.5b (B12): a signed-in seat wears its account's look (the server checks it against what the account owns)
    const base = options("join", who.name, { ...(who.ticket === undefined ? {} : { ticket: who.ticket }), ...(who.look === undefined ? {} : { look: who.look }) });
    const o: JoinOptions = { ...base, seat: tvToken ?? base.guestToken, guestToken: who.guestToken };
    return { ok: true, room: (await sdk().joinById<RunStateView>(roomId, o)) as RunConnection };
  } catch (e) {
    return { ok: false, reason: recoveryFailure(e), message: String((e as { message?: unknown } | null)?.message ?? "") };
  }
}

/** Story 8.1 (AC 6): a reload's first try: the SDK's reconnection token from sessionStorage (`roomId:token`). */
export async function reconnectSeat(token: string): Promise<RunConnection | null> {
  try {
    return counted((await sdk().reconnect<RunStateView>(token)) as RunConnection);
  } catch {
    return null;
  }
}

/**
 * Calls `onChange` whenever a lobby field changes: players added or removed, a name or Ready
 * flag, `hostSlot` or `phase` (schema 5 `Callbacks`). Lives here, not in lobbyStore, so the SDK
 * stays in the lazily loaded chunk. Returns the unsubscribe.
 */
export function watchLobby(room: RunConnection, onChange: () => void): () => void {
  // The schema callback types need the decoded schema classes; the client only has plain views.
  const $ = Callbacks.get(room as unknown as Parameters<typeof Callbacks.get>[0]) as unknown as LobbyCallbacks;
  const perPlayer = new Map<PlayerStateView, (() => void)[]>();
  const offs = [
    $.listen("phase", onChange),
    $.listen("hostSlot", onChange),
    $.listen("district", onChange), // Story 7.7
    $.listen("districtsOpen", onChange),
    $.listen("difficulty", onChange), // Story 14.2
    $.listen("difficultyOpen", onChange),
    $.listen("cityCode", onChange), // Story 11.7
    $.listen("resumeWave", onChange), // Story 16.8: a TV room's host takes a saved game back
    $.listen("leftSeats", onChange), // Story 8.3: the host's Players list shows remembered seats
    $.onAdd("players", (player: PlayerStateView) => {
      // Story 7.9: + look (set with the name at join; 7.10 D3 changes it in the lobby).
      // Story 8.2/8.3: + waiting and heldUntilTick (the in-run Players list; both change rarely, on change only).
      perPlayer.set(player, [$.listen(player, "ready", onChange), $.listen(player, "name", onChange), $.listen(player, "look", onChange), $.listen(player, "waiting", onChange), $.listen(player, "heldUntilTick", onChange), $.listen(player, "who", onChange)]);
      onChange();
    }),
    $.onRemove("players", (player: PlayerStateView) => {
      for (const off of perPlayer.get(player) ?? []) off();
      perPlayer.delete(player);
      onChange();
    }),
  ];
  return () => {
    for (const off of offs) off();
    for (const list of perPlayer.values()) for (const off of list) off();
    perPlayer.clear();
  };
}

/** The slice of the schema `StateCallbackStrategy` API `watchLobby` uses. */
interface LobbyCallbacks {
  listen(property: "phase" | "hostSlot" | "district" | "districtsOpen" | "difficulty" | "difficultyOpen" | "cityCode" | "resumeWave" | "leftSeats", handler: () => void): () => void;
  listen(instance: PlayerStateView, property: "ready" | "name" | "look" | "waiting" | "heldUntilTick" | "who", handler: () => void): () => void;
  onAdd(property: "players", handler: (player: PlayerStateView, key: string) => void): () => void;
  onRemove(property: "players", handler: (player: PlayerStateView, key: string) => void): () => void;
}
