/**
 * Story 16.4: a TV and its phones on a real server, each on its own lagged line, in one process. The phones only send what
 * their stick says every 50 ms; the TV is the game's own `NetSimHost`, drawn 60 times a second. Used by the tests
 * (`tvPrediction.test.ts`) and the measurement (`tvDelay.ts`).
 */
import { Client, type Room } from "@colyseus/sdk";
import {
  C2S,
  BYTES,
  DOWNTOWN_MAP,
  INPUT_BYTES,
  NET_NONE,
  NET_PROTOCOL_VERSION,
  NEUTRAL_INPUT,
  RUN_ROOM_NAME,
  S2C,
  SCREEN_NAME,
  VIEW_TICK_SCALE,
  encodeInput,
  type PlayerInput,
  type PlayerState,
  type RunJoined,
  type RunStateView,
  type SimEvent,
  type World,
} from "@topdown/shared";
import { randomBytes } from "node:crypto";
import { ControllerGame } from "../../apps/client/src/controller/ControllerGame";
import { ControllerHost } from "../../apps/client/src/controller/ControllerHost";
import { NetSession, SCREEN_PLAYER_ID, type NetRoomLike } from "../../apps/client/src/net/session";
import type { TvSurvivor } from "../../apps/client/src/net/tvSurvivor";
import { NetSimHost } from "../../apps/client/src/sim/NetSimHost";
import type { RunRoom } from "../../apps/server/src/rooms/RunRoom";
import { serverBalance } from "../../apps/server/src/rooms/RunRoom";
import { bootTestServer } from "../../apps/server/src/test/bootTestServer";
import { startLagLine, type LagLine } from "../netaudit/lagLine";

export interface Line {
  readonly rttMs: number;
  readonly jitterMs: number;
  readonly lossPct: number;
}

export interface RigPhone {
  readonly slot: number;
  readonly id: string;
  readonly room: Room<unknown, RunStateView>;
  /** What the thumb does now; `seq` is set by the rig. */
  readonly stick: { -readonly [K in keyof PlayerInput]: PlayerInput[K] };
  /** Called before each input. */
  onStep: ((step: number) => void) | null;
  /** Story 16.7: the real controller on this line (`controllers`), in place of the rig's own stick. */
  game: ControllerGame | null;
  /** It sends nothing (its app is in the background, its line is dead). */
  silent: boolean;
}

export interface TvRig {
  readonly server: RunRoom;
  readonly host: NetSimHost;
  readonly tv: Room<unknown, RunStateView>;
  readonly phones: readonly RigPhone[];
  readonly lines: readonly LagLine[];
  readonly events: SimEvent[];
  world(): World;
  /** The server's survivor. */
  truth(slot: number): PlayerState;
  /** The TV's drawn survivor. */
  drawn(slot: number): PlayerState;
  survivor(slot: number): TvSurvivor;
  /** Runs after each drawn frame. */
  onFrame: ((nowMs: number) => void) | null;
  stop(): Promise<void>;
}

export const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

export async function until(what: string, ok: () => boolean, timeoutMs = 10_000): Promise<void> {
  const end = performance.now() + timeoutMs;
  while (!ok()) {
    if (performance.now() > end) throw new Error(`waited ${timeoutMs} ms for: ${what}`);
    await sleep(10);
  }
}

const options = (intent: "create" | "join", name: string, extra: Record<string, unknown> = {}) => ({
  intent,
  name,
  balanceVersion: serverBalance.version,
  mapVersion: DOWNTOWN_MAP.version,
  netProtocolVersion: NET_PROTOCOL_VERSION,
  guestToken: randomBytes(16).toString("hex"),
  ...extra,
});

/** `count` phones in a build phase without waves (set `DEV_NO_WAVES=1` first). `controllers`: they are real controllers (`ControllerGame`). */
export async function startTvRig(count: number, line: Line, controllers = false): Promise<TvRig> {
  const { colyseus, port } = await bootTestServer();
  const lines: LagLine[] = [];
  const client = async (): Promise<Client> => {
    const l = await startLagLine({ listen: 0, target: port, ...line });
    lines.push(l);
    return new Client(`http://127.0.0.1:${l.port}`);
  };
  const tv = await (await client()).create<RunStateView>(RUN_ROOM_NAME, options("create", SCREEN_NAME, { role: "screen" }));
  tv.reconnection.minUptime = 0;
  tv.reconnection.minDelay = 50;
  tv.reconnection.maxDelay = 100;
  tv.onMessage(S2C.SCREEN_JOINED, () => {});
  const session = new NetSession(tv as unknown as NetRoomLike, { playerId: SCREEN_PLAYER_ID, slot: NET_NONE, tickRateHz: 20 }, () => {});
  const server = colyseus.getRoomById(tv.roomId) as unknown as RunRoom;
  const phones: RigPhone[] = [];
  for (let slot = 0; slot < count; slot++) {
    const room = await (await client()).joinById<RunStateView>(tv.roomId, options("join", `Phone ${slot}`));
    room.onMessage("*", () => {});
    const phone: RigPhone = { slot, id: `p${slot}`, room, stick: { ...NEUTRAL_INPUT }, onStep: null, silent: false, game: null };
    if (controllers) {
      const joined = await new Promise<RunJoined>((ok) => room.onMessage(S2C.RUN_JOINED, ok));
      const host = new ControllerHost({ session: new NetSession(room as unknown as NetRoomLike, joined, () => {}) });
      phone.game = new ControllerGame(host, serverBalance, () => {});
      phone.game.resize(844, 390, { top: 0, right: 0, bottom: 0, left: 0 });
    }
    phones.push(phone);
    room.send(C2S.LOBBY_SET_READY, { ready: true });
  }
  await until("everyone ready", () => server.members.size === count && [...server.members.values()].every((m) => server.state.players.get(m.playerId)?.ready === true));
  phones[0]!.room.send(C2S.RUN_START, {});
  await until("the run", () => server.controller?.world.run.phase === "build" && tv.state.phase === "build", 20_000);

  const host = new NetSimHost({ balance: serverBalance, session });
  const events: SimEvent[] = [];
  let last = performance.now();
  const rig: TvRig = {
    server,
    host,
    tv,
    phones,
    lines,
    events,
    world: () => server.controller!.world,
    truth: (slot) => server.controller!.world.players.get(`p${slot}`)!,
    drawn: (slot) => host.world.players.get(`p${slot}`)!,
    survivor: (slot) => host.tvSurvivors[slot]!,
    onFrame: null,
    stop: async () => {
      stopped = true;
      clearInterval(frames);
      host.dispose();
      for (const c of [tv, ...phones.map((p) => p.room)]) c.reconnection.enabled = false;
      for (const l of lines) await l.close();
      await colyseus.shutdown();
    },
  };
  let stopped = false;
  const frames = setInterval(() => {
    const t = performance.now();
    host.update((t - last) / 1000);
    last = t;
    for (const e of host.drainEvents()) events.push({ ...e });
    rig.onFrame?.(t);
  }, 1000 / 60);
  phones.forEach((p) => {
    if (p.game) {
      const game = p.game;
      let at = performance.now();
      const timer = setInterval(() => {
        if (stopped) return clearInterval(timer);
        const t = performance.now();
        game.frame(t, (t - at) / 1000, false, true);
        at = t;
      }, 1000 / 60);
      return;
    }
    const bytes = new Uint8Array(INPUT_BYTES);
    let next = performance.now() + p.slot * 11;
    const step = (): void => {
      if (stopped) return;
      if (!p.silent) {
        p.onStep?.(p.stick.seq);
        p.stick.seq++;
        p.stick.viewTick = p.room.state.tick * VIEW_TICK_SCALE; // it draws the newest state it has
        encodeInput(p.stick, bytes);
        p.room.sendBytes(BYTES.INPUT, bytes);
      }
      next += 50;
      setTimeout(step, Math.max(0, next - performance.now()));
    };
    step();
  });
  await until("every survivor played on the TV", () => phones.every((p) => rig.survivor(p.slot).ready));
  return rig;
}
