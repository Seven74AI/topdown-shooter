/**
 * Story 16.2 test kit: a TV room with real clients, with or without accounts and saves: the TV and its players. Since
 * Story 17.6 a player of a TV room is a seat of that TV (it names the TV's token in its join, `seatOptions`); the tests
 * written when phones were the controllers still call them `phones`.
 */
import type { Room as SdkRoom } from "@colyseus/sdk";
import type { ColyseusTestServer } from "@colyseus/testing";
import {
  BYTES,
  C2S,
  NEUTRAL_INPUT,
  RUN_ROOM_NAME,
  S2C,
  SCREEN_NAME,
  SCREEN_REPORT_BYTES,
  VIEW_TICK_SCALE,
  encodeScreenReport,
  type NetEvent,
  type RunJoined,
  type RunRewards,
  type RunStateView,
} from "@topdown/shared";
import { expect, onTestFinished, vi } from "vitest";
import type { RunRoom } from "../rooms/RunRoom";
import { hex, joinOptions, listen, type Inbox, type Player } from "./saveKit";
import { sendInput } from "./sendInput";

export type RunSdkRoom = SdkRoom<unknown, RunStateView>;

export interface TvInbox extends Inbox {
  /** `screen.joined` messages. */
  screens: number;
  joined: number;
  pings: number;
  horde: Uint8Array[];
  events: NetEvent[];
}

export interface PhoneInbox extends Inbox {
  joined: RunJoined[];
  horde: number;
  events: NetEvent[];
  rewards: RunRewards[];
}

export const phone = (name: string): Player => ({ name, accountId: null, token: hex() });
/** Story 17.6: a seat's join: a player's own options, plus the token of the TV whose seat it is. */
export const seatOptions = (p: Player, tvToken: string, extra: Record<string, unknown> = {}) => joinOptions("join", p, { seat: tvToken, ...extra });
export const tvOptions = (intent: "create" | "join" | "resume", token: string, extra: Record<string, unknown> = {}) =>
  joinOptions(intent, { name: SCREEN_NAME, accountId: null, token }, { role: "screen", ...extra });

export function listenTv(c: RunSdkRoom): TvInbox {
  const got: TvInbox = Object.assign(listen(c), { screens: 0, joined: 0, pings: 0, horde: [], events: [] });
  c.onMessage(S2C.SCREEN_JOINED, () => got.screens++);
  c.onMessage(S2C.RUN_JOINED, () => got.joined++);
  c.onMessage(S2C.NET_PINGED, () => got.pings++);
  c.onMessage(BYTES.HORDE_FRAME, (b: Uint8Array) => got.horde.push(b.slice()));
  c.onMessage(S2C.SIM_EVENTS_FLUSHED, (m: { events: NetEvent[] }) => got.events.push(...m.events));
  return got;
}

export function listenPhone(c: RunSdkRoom): PhoneInbox {
  const got: PhoneInbox = Object.assign(listen(c), { joined: [], horde: 0, events: [], rewards: [] });
  c.onMessage(S2C.RUN_REWARDS, (m: RunRewards) => got.rewards.push(m));
  c.onMessage(S2C.RUN_JOINED, (m: RunJoined) => got.joined.push(m));
  c.onMessage(BYTES.HORDE_FRAME, () => got.horde++);
  c.onMessage(S2C.SIM_EVENTS_FLUSHED, (m: { events: NetEvent[] }) => got.events.push(...m.events));
  return got;
}

export interface TvRoom {
  readonly tv: RunSdkRoom;
  readonly tvToken: string;
  readonly tvIn: TvInbox;
  readonly phones: RunSdkRoom[];
  readonly players: Player[];
  readonly inbox: PhoneInbox[];
  readonly room: RunRoom;
}

/** A TV room and `players` as its seats in its lobby. */
export async function tvLobby(colyseus: ColyseusTestServer, players: Player[], tvToken = hex()): Promise<TvRoom> {
  const tv = await colyseus.sdk.create<RunStateView>(RUN_ROOM_NAME, tvOptions("create", tvToken));
  const tvIn = listenTv(tv);
  await tv.waitForInitialState();
  const room = colyseus.getRoomById<RunRoom>(tv.roomId) as unknown as RunRoom;
  room.bankRetryMs = 20;
  const phones: RunSdkRoom[] = [];
  const inbox: PhoneInbox[] = [];
  for (const p of players) {
    const c = await colyseus.sdk.joinById<RunStateView>(tv.roomId, seatOptions(p, tvToken));
    inbox.push(listenPhone(c));
    await c.waitForInitialState();
    phones.push(c);
  }
  return { tv, tvToken, tvIn, phones, players, inbox, room };
}

export async function startTv(t: TvRoom): Promise<void> {
  for (const c of t.phones) c.send(C2S.LOBBY_SET_READY, { ready: true });
  await vi.waitFor(() => expect([...t.room.members.values()].every((m) => t.room.state.players.get(m.playerId)?.ready)).toBe(true));
  t.phones[0]!.send(C2S.RUN_START, {});
  await vi.waitFor(() => expect(t.room.controller?.world.run.phase).toBe("build"), { timeout: 15_000 });
}

export const worldOf = (room: RunRoom) => {
  const w = room.controller?.world;
  if (!w) throw new Error("no run");
  return w;
};

/** Cuts a connection without a close handshake (a lost signal). */
export function cut(room: RunRoom, client: RunSdkRoom): void {
  const server = room.clients.find((c) => c.sessionId === client.sessionId);
  if (!server) throw new Error("not connected");
  (server.ref as unknown as { terminate(): void }).terminate();
}

/** The SDK's own reconnect: on (a real page) or off (a page that is gone). */
export function autoReconnect(client: RunSdkRoom, on: boolean): void {
  client.reconnection.enabled = on;
  client.reconnection.minUptime = 0;
  client.reconnection.minDelay = 50;
  client.reconnection.maxDelay = 100;
  client.reconnection.maxEnqueuedMessages = 0;
}

/** The phone keeps sending inputs, so its seat never goes quiet in a wave. */
export function keepSending(client: RunSdkRoom, from = 0): void {
  let seq = from;
  const timer = setInterval(() => sendInput(client, { ...NEUTRAL_INPUT, seq: ++seq }), 50);
  onTestFinished(() => clearInterval(timer));
}

/** The TV says it draws `tick` (whole ticks). */
export function reportTick(tv: RunSdkRoom, tick: number): void {
  const b = new Uint8Array(SCREEN_REPORT_BYTES);
  encodeScreenReport(Math.round(tick * VIEW_TICK_SCALE), -1, 0, b);
  tv.sendBytes(BYTES.SCREEN_REPORT, b);
}

export const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
