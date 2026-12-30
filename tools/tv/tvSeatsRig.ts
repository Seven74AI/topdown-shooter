/**
 * Story 17.3: the TV page's worth of connections on a real server, in one process: the TV's screen connection with the
 * game's own `NetSimHost`, and the real `TvSeats` (one more connection per seat) driven by fake controllers, 60 frames a
 * second. Used by `tvSeats.test.ts` and the measurement (`tools/perf/tvSeatDelay.ts` uses a browser instead).
 */
import { Client, type Room } from "@colyseus/sdk";
import { DOWNTOWN_MAP, NET_NONE, NET_PROTOCOL_VERSION, RUN_ROOM_NAME, S2C, SCREEN_NAME, type PlayerInput, type PlayerState, type RunStateView, type SimEvent, type World } from "@topdown/shared";
import { randomBytes } from "node:crypto";
import { startLagLine } from "../netaudit/lagLine";
import { FakeGamepad, PAD } from "../../apps/client/src/input/fakeGamepad";
import type { PadButton } from "../../apps/client/src/input/gamepads";
import { NetSession, SCREEN_PLAYER_ID, type NetRoomLike } from "../../apps/client/src/net/session";
import { makeTvChairStore, seatName, type SeatAccount, type SeatIdentity, type TvChairStore } from "../../apps/client/src/net/tvChairStore";
import type { SignInDeps } from "../../apps/client/src/net/tvSeatCard";
import { TvSeats, type SeatJoinResult, type TvSeatView } from "../../apps/client/src/net/tvSeats";
import type { TvRunView } from "../../apps/client/src/net/tvSeatRun";
import { NetSimHost } from "../../apps/client/src/sim/NetSimHost";
import type { RunRoom } from "../../apps/server/src/rooms/RunRoom";
import { serverBalance } from "../../apps/server/src/rooms/RunRoom";
import { bootTestServer } from "../../apps/server/src/test/bootTestServer";

type TestServer = Awaited<ReturnType<typeof bootTestServer>>;
type MutableInput = { -readonly [K in keyof PlayerInput]: PlayerInput[K] };

export const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

export async function until(what: string, ok: () => boolean | Promise<boolean>, timeoutMs = 10_000): Promise<void> {
  const end = performance.now() + timeoutMs;
  while (!(await ok())) {
    if (performance.now() > end) throw new Error(`waited ${timeoutMs} ms for: ${what}`);
    await sleep(10);
  }
}

class MemoryStorage {
  readonly map = new Map<string, string>();
  getItem(k: string): string | null {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.map.set(k, v);
  }
  removeItem(k: string): void {
    this.map.delete(k);
  }
}

export interface SeatsRigOptions {
  /** The seats' waits (defaults: short ones, so a test does not wait 10 s). */
  cfg?: Partial<typeof serverBalance.controls.tvSeats>;
  /** A ticket for a chair's guest token (a server with accounts), else none. */
  ticket?: (chair: number, guestToken: string) => Promise<string | undefined>;
  server?: TestServer;
  /** Story 17.5b: signing in on the TV (the seats' cards and claims); without it a seat joins at once, as in 17.3. */
  signIn?: SignInDeps;
  /** Story 17.5b: who a seat is (the game's own `seatIdentity` over the test server), given this page's chair store. */
  identity?: (chairs: TvChairStore) => (chair: number, as?: SeatAccount, how?: "renew" | "back") => Promise<SeatIdentity>;
  /** Story 17.6 (review M1): the TV page's line to the server (its own connection and every seat's), as `lagLine.ts` makes it. */
  line?: { rttMs: number; jitterMs: number };
}

export interface SeatsRig {
  readonly colyseus: TestServer["colyseus"];
  /** The server's room of the TV now. */
  server: RunRoom;
  tv: Room<unknown, RunStateView>;
  seats: TvSeats;
  /** `navigator.getGamepads()`: index = the browser's. */
  readonly pads: (FakeGamepad | null)[];
  /** The keyboard seat's keys and mouse, as the Game scene would read them. */
  readonly kb: MutableInput;
  kbMenu: boolean;
  host: NetSimHost | null;
  readonly events: SimEvent[];
  readonly chairs: TvChairStore;
  /** Story 17.6: every kind of message the TV's own connection got that the page has no listener for here (the horde's frames, 1, among them). */
  readonly tvTypes: ReadonlySet<string | number>;
  /** Story 17.6: the TV's guest token (a seat proves with it that it is this TV's). */
  readonly tvToken: string;
  /** Plugs a controller in at `index`. */
  plug(index: number, id?: string): FakeGamepad;
  /** One press and release of a controller's button (as long as two frames each). */
  press(index: number, button: PadButton): Promise<void>;
  /** Story 17.4: the seat (by the order it sat down) as the screens read it. */
  seat(index: number): TvSeatView;
  /** Story 17.4: the shops that opened by themselves (a build phase began, a seat sat down in one): each seat closes its own with B, after the open guard. */
  closeShops(): Promise<void>;
  /** Story 17.4: the seat's controller moves its ring to the row `key` (d-pad ▲ ▼), then presses A if `press`. */
  pick(index: number, key: string, press?: boolean): Promise<void>;
  /** The Game scene starts on the TV (a run phase) / stops (back to the lobby). */
  enterRun(): Promise<void>;
  leaveRun(): void;
  /** The TV page is reloaded: every connection drops without a goodbye, a new page takes the screen's seat and the stored seats. */
  reload(): Promise<void>;
  /**
   * `/tv` is opened in a second tab (same browser: the same chair tokens): it takes the screen's seat, and the first
   * tab does what `main.ts` does when told "taken over" (`closeOld`: `tvSeats.close()`). The rig is the second tab after.
   */
  duplicate(closeOld?: boolean): Promise<void>;
  /** The TV opens a new room (after its room ended). */
  newRoom(): Promise<void>;
  world(): World;
  truth(slot: number): PlayerState;
  drawn(slot: number): PlayerState;
  onFrame: ((nowMs: number) => void) | null;
  /** The TV page stands still (a hidden tab, a hitch): no frame runs while true; its connections stay open. */
  stalled: boolean;
  stop(): Promise<void>;
}

const options = (intent: "create" | "join", name: string, guestToken: string, extra: Record<string, unknown> = {}) => ({
  intent,
  name,
  balanceVersion: serverBalance.version,
  mapVersion: DOWNTOWN_MAP.version,
  netProtocolVersion: NET_PROTOCOL_VERSION,
  guestToken,
  ...extra,
});

/**
 * The server's refusal → what the seats do with it: a copy of `connection.ts › recoveryFailure`'s rule (that module needs
 * a browser, so it can't be imported here). Keep the two lists the same.
 */
function failure(e: unknown): Extract<SeatJoinResult, { ok: false }> {
  const message = String((e as { message?: unknown } | null)?.message ?? "");
  const code = (e as { code?: unknown } | null)?.code;
  const gone = ["run_started", "balance_mismatch", "invalid_options", "already_joined", "run_full", "screen_taken", "tv_controllers"];
  const reason = typeof code !== "number" ? "network" : message === "seat_kept" ? "seat_kept" : message === "removed" ? "removed" : gone.includes(message) || (code === 522 && /not found/i.test(message)) ? "gone" : "network";
  return { ok: false, reason, message };
}

export async function startSeatsRig(opts: SeatsRigOptions = {}): Promise<SeatsRig> {
  const boot = opts.server ?? (await bootTestServer());
  const { colyseus, port } = boot;
  const line = opts.line ? await startLagLine({ listen: 0, target: port, ...opts.line }) : null;
  const client = new Client(`http://127.0.0.1:${line?.port ?? port}`);
  const tvToken = randomBytes(16).toString("hex");
  const local = new MemoryStorage();
  const session = new MemoryStorage();
  const chairs = makeTvChairStore(() => local, () => session);
  const cfg = { ...serverBalance.controls.tvSeats, lostGraceS: 0.1, lobbyFreeS: 0.6, fullNoteS: 0.5, ...opts.cfg };
  const pads: (FakeGamepad | null)[] = [null, null, null, null];
  const events: SimEvent[] = [];
  const kb: MutableInput = { seq: 0, moveX: 0, moveY: 0, aimX: 1, aimY: 0, fire: false, swap: false, consumable: false, isMouse: true, viewTick: -1 };
  let stopped = false;
  let view: TvRunView | null = null;
  const tvTypes = new Set<string | number>();

  const identity =
    opts.identity?.(chairs) ??
    (async (chair: number): Promise<SeatIdentity> => {
      const guestToken = chairs.token(chair);
      const ticket = await opts.ticket?.(chair, guestToken);
      return ticket === undefined ? { guestToken, name: seatName(chair) } : { guestToken, ticket, name: seatName(chair) };
    });
  const makeSeats = (): TvSeats => {
    const s = new TvSeats();
    s.configure({
      join: async (roomId, who) => {
        try {
          const room = await client.joinById<RunStateView>(roomId, options("join", who.name, who.guestToken, { seat: tvToken, ...(who.ticket === undefined ? {} : { ticket: who.ticket }), ...(who.look === undefined ? {} : { look: who.look }) }));
          return { ok: true, room };
        } catch (e) {
          return failure(e);
        }
      },
      identity,
      ...(opts.signIn ? { signIn: opts.signIn } : {}),
      store: chairs,
      cfg,
      pad: serverBalance.controls.pad,
      dawnEndsAtMs: () => 0,
    });
    return s;
  };
  const openTv = async (create: boolean, roomId = ""): Promise<Room<unknown, RunStateView>> => {
    const tv = create
      ? await client.create<RunStateView>(RUN_ROOM_NAME, options("create", SCREEN_NAME, tvToken, { role: "screen" }))
      : await client.joinById<RunStateView>(roomId, options("join", SCREEN_NAME, tvToken, { role: "screen" }));
    tv.reconnection.enabled = false;
    tv.onMessage(S2C.SCREEN_JOINED, () => {});
    tv.onMessage("*", (type) => void tvTypes.add(type as string | number));
    await tv.waitForInitialState();
    return tv;
  };

  const tv = await openTv(true);
  const rig: SeatsRig = {
    colyseus,
    server: colyseus.getRoomById(tv.roomId) as unknown as RunRoom,
    tv,
    seats: makeSeats(),
    pads,
    kb,
    kbMenu: false,
    host: null,
    events,
    chairs,
    tvTypes,
    tvToken,
    plug: (index, id) => (pads[index] = id === undefined ? new FakeGamepad(index) : new FakeGamepad(index, id)),
    press: async (index, button) => {
      const pad = pads[index];
      if (!pad) throw new Error(`no controller at ${index}`);
      pad.press(button);
      await sleep(45);
      pad.release(button);
      await sleep(45);
    },
    seat: (index) => {
      const v = rig.seats.get().seats[index];
      if (!v) throw new Error(`no seat ${index}`);
      return v;
    },
    closeShops: async () => {
      const here = (): TvSeatView[] => rig.seats.get().seats.filter((s) => s.slot >= 0 && s.state === "in" && s.pad >= 0 && pads[s.pad]);
      await until("a seat's shop opened by itself", () => here().some((s) => s.panel?.kind === "shop"), 5000);
      await sleep(serverBalance.controls.pad.menu.openGuardMs + 160); // (the others' open in the same frames)
      for (const s of here()) if (s.panel?.kind === "shop") await rig.press(s.pad, PAD.b);
      await until("the shops are closed", () => here().every((s) => s.panel === null), 3000);
    },
    pick: async (index, key, press = true) => {
      const pad = rig.seat(index).pad;
      const rows = (): string[] => (rig.seat(index).panel?.rows ?? []).filter((r) => !r.off).map((r) => r.key);
      if (!rows().includes(key)) throw new Error(`seat ${index} has no row ${key} (${rows().join(", ")})`);
      for (let n = 0; n < 40 && rig.seat(index).ring !== key; n++) await rig.press(pad, rows().indexOf(key) > rows().indexOf(rig.seat(index).ring) ? PAD.down : PAD.up);
      if (rig.seat(index).ring !== key) throw new Error(`seat ${index}: the ring never reached ${key} (on ${rig.seat(index).ring})`);
      if (press) await rig.press(pad, PAD.a);
    },
    enterRun: async () => {
      await until("a run phase on the TV", () => rig.tv.state.phase !== "lobby" && rig.tv.state.players.size > 0, 20_000);
      const net = new NetSession(rig.tv as unknown as NetRoomLike, { playerId: SCREEN_PLAYER_ID, slot: NET_NONE, tickRateHz: 20 }, () => {});
      const host = (rig.host = new NetSimHost({ balance: serverBalance, session: net }));
      view = {
        host,
        keyboard: (out) => {
          const seq = out.seq;
          Object.assign(out, kb);
          out.seq = seq;
          kb.swap = kb.consumable = false;
        },
        takeKbMenu: () => {
          const was = rig.kbMenu;
          rig.kbMenu = false;
          return was;
        },
      };
      rig.seats.attachRun(view);
    },
    leaveRun: () => {
      if (view) rig.seats.detachRun(view);
      view = null;
      rig.host?.dispose(); // (the session's leave is a no-op here: the TV keeps its room, as the Game scene's does on Back to lobby)
      rig.host = null;
    },
    reload: async () => {
      const roomId = rig.tv.roomId;
      rig.leaveRun();
      const old = rig.seats;
      // the page is gone: its sockets close without consent, nothing is told to anyone
      for (const s of old.seats) {
        const room = s.room;
        s.room = null;
        if (room) void room.leave(false);
      }
      void rig.tv.leave(false);
      rig.seats = makeSeats();
      rig.tv = await openTv(false, roomId);
      rig.seats.open(roomId, () => rig.tv.state);
    },
    duplicate: async (closeOld = true) => {
      const roomId = rig.tv.roomId;
      const old = rig.seats;
      const tab2 = await openTv(false, roomId); // the server tells tab 1 "taken over" and closes its screen connection
      if (closeOld) old.close();
      rig.seats = makeSeats();
      rig.tv = tab2;
      rig.seats.open(roomId, () => rig.tv.state);
    },
    newRoom: async () => {
      rig.leaveRun();
      rig.seats.close();
      rig.tv = await openTv(true);
      rig.server = colyseus.getRoomById(rig.tv.roomId) as unknown as RunRoom;
      rig.seats.open(rig.tv.roomId, () => rig.tv.state);
    },
    world: () => rig.server.controller!.world,
    truth: (slot) => rig.server.controller!.world.players.get(`p${slot}`)!,
    drawn: (slot) => rig.host!.world.players.get(`p${slot}`)!,
    onFrame: null,
    stalled: false,
    stop: async () => {
      stopped = true;
      clearInterval(frames);
      rig.leaveRun();
      rig.seats.close();
      void rig.tv.leave(true);
      await line?.close();
      if (!opts.server) await colyseus.shutdown();
    },
  };
  rig.seats.open(tv.roomId, () => rig.tv.state);
  let last = performance.now();
  const frames = setInterval(() => {
    if (stopped || rig.stalled) return;
    const t = performance.now();
    const dt = (t - last) / 1000;
    last = t;
    rig.seats.frame(t, dt, pads);
    const host = rig.host;
    if (host) {
      host.update(dt);
      for (const e of host.drainEvents()) events.push({ ...e });
    }
    rig.onFrame?.(t);
  }, 1000 / 60);
  return rig;
}
