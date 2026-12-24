import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { ColyseusTestServer } from "@colyseus/testing";
import type { Room as SdkRoom } from "@colyseus/sdk";
import { randomBytes } from "node:crypto";
import {
  BYTES,
  C2S,
  DOWNTOWN_MAP,
  HordeStreamDecoder,
  NET_EVENT_KIND,
  NET_PROTOCOL_VERSION,
  NEUTRAL_INPUT,
  RUN_ROOM_NAME,
  S2C,
  ZOMBIE_STATE,
  ZOMBIE_TYPES,
  boostedOfTypeState,
  headingToRad,
  isScreamClockTypeState,
  spawnZombie,
  stateOfTypeState,
  ticksFor,
  typeOfTypeState,
  zombieSlotOfNetId,
  type NetEvent,
  type RunStateView,
  type SimEventsFlushed,
} from "@topdown/shared";
import { bootTestServer } from "../test/bootTestServer";
import { sendInput } from "../test/sendInput";
import { RunRoom, serverBalance } from "./RunRoom";

/** Stories 14.3 / 14.4 through a real room: what a client sees of a Screamer and a Riot zombie. Waves paused. */
let colyseus: ColyseusTestServer;

beforeAll(async () => {
  ({ colyseus } = await bootTestServer());
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  await colyseus.cleanup();
});
afterAll(async () => {
  await colyseus.shutdown();
});

type RunSdkRoom = SdkRoom<unknown, RunStateView>;
const token = () => randomBytes(16).toString("hex");
const options = (intent: "create" | "join", name: string, guestToken: string) => ({ intent, name, balanceVersion: serverBalance.version, mapVersion: DOWNTOWN_MAP.version, netProtocolVersion: NET_PROTOCOL_VERSION, guestToken });

interface Sample {
  tick: number;
  /** Elapsed ticks of a warning or scream (−1: neither). */
  clock: number;
  type: string;
  state: number;
  boosted: boolean;
  heading: number;
}
/** Decodes the client's own horde stream: every (tick, zombie slot) it was shown, and every event. */
function record(client: RunSdkRoom) {
  const stream = new HordeStreamDecoder();
  const got = { events: [] as NetEvent[], seen: new Map<number, Sample[]>(), errors: 0 };
  let tick = 0;
  for (const type of [S2C.RUN_JOINED, S2C.NET_PINGED, S2C.PLAYER_LEFT, S2C.SHOP_OFFERED, S2C.RUN_STARTED, S2C.PLAYER_REMOVED]) client.onMessage(type, () => {});
  client.onMessage(S2C.SIM_EVENTS_FLUSHED, (m: SimEventsFlushed) => got.events.push(...m.events));
  client.onMessage(BYTES.HORDE_FRAME, (b: Uint8Array) => {
    const ok = stream.decode(b.slice(), {
      begin: (t) => void (tick = t),
      record: (_i, netId, _x, _y, heading, ts) => {
        const slot = zombieSlotOfNetId(netId);
        const list = got.seen.get(slot) ?? [];
        got.seen.set(slot, list);
        const clock = isScreamClockTypeState(ts) ? heading : -1;
        list.push({ clock, tick, type: ZOMBIE_TYPES[typeOfTypeState(ts)] as string, state: stateOfTypeState(ts), boosted: boostedOfTypeState(ts), heading: headingToRad(heading) });
      },
      end: () => {},
    });
    if (!ok) got.errors++;
  });
  return got;
}
const kinds = (g: { events: NetEvent[] }) => g.events.map((e) => e[0]);

async function started() {
  vi.stubEnv("DEV_NO_WAVES", "1");
  const tokens = [token(), token()];
  const host = await colyseus.sdk.create<RunStateView>(RUN_ROOM_NAME, options("create", "Ana", tokens[0] as string));
  const hostGot = record(host);
  await host.waitForInitialState();
  const room = colyseus.getRoomById<RunRoom>(host.roomId) as unknown as RunRoom;
  const guest = await colyseus.sdk.joinById<RunStateView>(host.roomId, options("join", "Bo", tokens[1] as string));
  const guestGot = record(guest);
  await guest.waitForInitialState();
  for (const c of [host, guest]) c.send(C2S.LOBBY_SET_READY, { ready: true });
  await vi.waitFor(() => expect([...room.members.values()].every((m) => room.state.players.get(m.playerId)?.ready)).toBe(true));
  host.send(C2S.RUN_START, {});
  for (const c of [host, guest]) await vi.waitFor(() => expect(c.state.phase).toBe("build"));
  const w = room.controller?.world;
  if (!w) throw new Error("no run");
  w.debug.godMode = true;
  return { host, guest, hostGot, guestGot, room, w, tokens };
}

describe("Stories 14.3 / 14.4 online", () => {
  it("both clients see the Screamer's warning, its scream and the sped-up Walker; one who comes back mid-warning, and one who joins then, see it too", async () => {
    const { guest, hostGot, guestGot, room, w, tokens } = await started();
    const p = w.players.get("p0")!;
    const s = spawnZombie(w, "screamer", p.x + 3, p.y);
    const walker = spawnZombie(w, "walker", p.x + 6, p.y);
    const warning = (g: typeof hostGot, since = 0) => (g.seen.get(s) ?? []).some((x) => x.tick > since && x.type === "screamer" && x.state === ZOMBIE_STATE.WINDUP);
    await vi.waitFor(() => expect(warning(hostGot) && warning(guestGot)).toBe(true));
    expect(kinds(hostGot)).toContain(NET_EVENT_KIND.SCREAMER_WARNED);
    // Bo's phone takes the seat again (same guest token) and a third player joins, both in the middle of the warning
    const at = w.tick;
    const back = await colyseus.sdk.joinById<RunStateView>(guest.roomId, options("join", "Bo", tokens[1] as string));
    const backGot = record(back);
    const third = await colyseus.sdk.joinById<RunStateView>(guest.roomId, options("join", "Cy", token()));
    const thirdGot = record(third);
    const warnedTicks = ticksFor(serverBalance.zombies.types.screamer!.scream!.windupS);
    await vi.waitFor(() => expect(warning(backGot, at) && warning(thirdGot, at)).toBe(true), { timeout: 1400 });
    expect(kinds(backGot)).not.toContain(NET_EVENT_KIND.SCREAMER_WARNED); // from the state alone: the event was before
    expect(room.members.size).toBe(3);
    // how far it is: the late ones read the same as the one who saw it start, from their first frame on
    const hostAt = new Map((hostGot.seen.get(s) ?? []).map((x) => [x.tick, x.clock]));
    for (const g of [backGot, thirdGot]) {
      const first = (g.seen.get(s) ?? []).find((x) => x.state === ZOMBIE_STATE.WINDUP) as Sample;
      expect(first.clock).toBeGreaterThan(0);
      expect(first.clock).toBeLessThan(warnedTicks);
      if (hostAt.has(first.tick)) expect(first.clock).toBe(hostAt.get(first.tick));
    }
    for (const g of [hostGot, backGot, thirdGot]) {
      await vi.waitFor(() => expect(kinds(g)).toContain(NET_EVENT_KIND.SCREAMER_SCREAMED), { timeout: 3000 });
      await vi.waitFor(() => expect((g.seen.get(s) ?? []).some((x) => x.state === ZOMBIE_STATE.SCREAM)).toBe(true));
      await vi.waitFor(() => expect((g.seen.get(walker) ?? []).some((x) => x.type === "walker" && x.boosted)).toBe(true));
      expect(g.errors).toBe(0);
    }
    const warned = (hostGot.seen.get(s) ?? []).filter((x) => x.state === ZOMBIE_STATE.WINDUP).map((x) => x.tick);
    expect(Math.max(...warned) - Math.min(...warned)).toBeGreaterThanOrEqual(warnedTicks - 3);
    expect(Math.max(...warned) - Math.min(...warned)).toBeLessThanOrEqual(warnedTicks);
  });

  it("a token reconnect in the middle of the scream: the first frame says how far the scream is", async () => {
    const { guest, hostGot, room, w } = await started();
    const p = w.players.get("p0")!;
    const s = spawnZombie(w, "screamer", p.x + 3, p.y);
    await vi.waitFor(() => expect((hostGot.seen.get(s) ?? []).some((x) => x.state === ZOMBIE_STATE.SCREAM)).toBe(true), { timeout: 4000 });
    guest.reconnection.enabled = false;
    const seat = room.clients.find((c) => c.sessionId === guest.sessionId);
    (seat?.ref as unknown as { terminate(): void }).terminate(); // the line drops
    await vi.waitFor(() => expect(room.clients.some((c) => c.sessionId === guest.sessionId)).toBe(false));
    const back = await colyseus.sdk.reconnect<RunStateView>(guest.reconnectionToken);
    const g = record(back);
    await vi.waitFor(() => expect((g.seen.get(s) ?? []).length).toBeGreaterThan(0));
    const first = (g.seen.get(s) ?? [])[0] as Sample;
    const st = serverBalance.zombies.types.screamer!.scream!;
    expect(first.state).toBe(ZOMBIE_STATE.SCREAM);
    expect(first.clock).toBeGreaterThan(0);
    expect(first.clock).toBeLessThan(ticksFor(st.screamS) + ticksFor(st.recoverS));
    await vi.waitFor(() => expect((hostGot.seen.get(s) ?? []).find((x) => x.tick === first.tick)?.clock).toBe(first.clock));
    expect(room.members.size).toBe(2);
  });

  it("a bullet on the Riot zombie's shield reaches both clients as its own event, with the shooter, and no hit; its heading is the shield's", async () => {
    const { host, hostGot, guestGot, w } = await started();
    const p = w.players.get("p0")!;
    const id = spawnZombie(w, "riot", p.x + 4, p.y);
    const hp = w.zombies.hp[id];
    for (let seq = 1; seq <= 12; seq++) {
      sendInput(host, { ...NEUTRAL_INPUT, seq, aimX: 1, fire: true, isMouse: true });
      await new Promise((r) => setTimeout(r, 50));
    }
    for (const g of [hostGot, guestGot]) {
      await vi.waitFor(() => expect(kinds(g)).toContain(NET_EVENT_KIND.ZOMBIE_SHOT_BLOCKED));
      expect(kinds(g)).not.toContain(NET_EVENT_KIND.ZOMBIE_HIT);
      expect(g.events.find((e) => e[0] === NET_EVENT_KIND.ZOMBIE_SHOT_BLOCKED)?.[6]).toBe(0); // the shooter's slot
      const last = (g.seen.get(id) ?? []).at(-1);
      expect(last?.type).toBe("riot");
      expect(Math.cos((last?.heading ?? 0) - Math.PI)).toBeGreaterThan(0.95); // toward the shooter
    }
    expect(w.zombies.hp[id]).toBe(hp);
  });
});
