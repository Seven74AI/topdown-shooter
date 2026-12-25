import type { ColyseusTestServer } from "@colyseus/testing";
import { BYTES, C2S, INPUT_BYTES, NET_EVENT_KIND, NEUTRAL_INPUT, PAIR_KIND, S2C, VIEW_TICK_SCALE, ZOMBIE_STATE, encodeInput, endWave, killZombie, linkPair, spawnZombie, zombieNetId, type PlayerState, type RunStateView, type SimEventsFlushed, type World } from "@topdown/shared";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { openPglite, type Database } from "../db/client";
import { bootTestServer } from "../test/bootTestServer";
import { SAVE_SECRET, joinOptions, listen, lobby, newPlayer, start, type Lobby, type RunSdkRoom } from "../test/saveKit";
import { keepSending, phone as tvPhone, reportTick, startTv, tvLobby } from "../test/screenKit";

/** Story 15.8 through a real room: every screen has the same two on the line, also who joins late or drops and is back; when one dies, the line is gone for all; a build phase has none; the next pair is another one. */
let colyseus: ColyseusTestServer;
let database: Database;
const timers: ReturnType<typeof setInterval>[] = [];

beforeAll(async () => {
  database = openPglite();
  ({ colyseus } = await bootTestServer({ database, sessionSecret: SAVE_SECRET, checkTicketRows: false }));
});
afterEach(async () => {
  for (const t of timers.splice(0)) clearInterval(t);
  await colyseus.cleanup();
});
afterAll(async () => {
  await colyseus.shutdown();
});

/** The pair as client `c` reads it (null: none). */
const pairOf = (c: RunSdkRoom, kind: number = PAIR_KIND.ROPE): [number, number] | null => {
  const s = c.state.cast!;
  return s.pairKind === kind ? [s.pairA!, s.pairB!] : null;
};
const idsOf = (w: World): [number, number] => [zombieNetId(w.chained.a, w.chained.genA), zombieNetId(w.chained.b, w.chained.genB)];
async function join(l: Lobby, p: Parameters<typeof joinOptions>[1]): Promise<RunSdkRoom> {
  const c = (await colyseus.sdk.joinById<RunStateView>(l.room.roomId, joinOptions("join", p))) as RunSdkRoom;
  listen(c);
  await c.waitForInitialState();
  return c;
}
/** Each phone sends inputs as a real one does: it stands still and has seen the newest state. */
function phone(c: RunSdkRoom): RunSdkRoom {
  const bytes = new Uint8Array(INPUT_BYTES);
  let seq = 0;
  timers.push(
    setInterval(() => {
      if (!c.connection.isOpen) return;
      encodeInput({ ...NEUTRAL_INPUT, seq: ++seq, viewTick: c.state.tick * VIEW_TICK_SCALE }, bytes);
      c.sendBytes(BYTES.INPUT, bytes);
    }, 50),
  );
  return c;
}
/** A pair, tight, west of `p`, coming east. */
function pairAt(w: World, p: PlayerState, d: number, second: "chained" | "chained_dog" = "chained"): [number, number] {
  const [a, b] = [spawnZombie(w, "chained", p.x - d, p.y - 1.9, true), spawnZombie(w, second, p.x - d, p.y + 1.9, true)];
  linkPair(w, a, b);
  w.zombies.hp[a] = w.zombies.hp[b] = 1e6;
  return [a, b];
}

describe("Story 15.8 online", () => {
  it("two are swept on one tick; the same pair on every screen, a late joiner's and one's who drops and is back; one dies: no line anywhere, the other runs; the build phase has none", async () => {
    const [a, b, c] = [await newPlayer(database, "Ana"), await newPlayer(database, "Bo"), await newPlayer(database, "Cy")];
    const l = await lobby(colyseus, [a, b]);
    await start(l);
    const w = l.room.controller!.world;
    const swept: { client: number; who: number }[] = [];
    l.clients.forEach((x, client) =>
      x.onMessage(S2C.SIM_EVENTS_FLUSHED, (m: SimEventsFlushed) => {
        for (const e of m.events) if (e[0] === NET_EVENT_KIND.CHAINED_SWEPT) swept.push({ client, who: e[1] as number });
      }),
    );
    for (const x of l.clients) x.send(C2S.BUILD_SET_READY, { ready: true });
    await vi.waitFor(() => expect(l.room.state.phase).toBe("wave"));
    l.clients.forEach(phone);
    w.waves.paused = true;
    w.waves.queued = 9; // not the wave's last ones: they spread
    const [ana, bo] = [...w.players.values()] as [PlayerState, PlayerState];
    const hp = (): void => void (ana.hp = bo.hp = 100);
    bo.x = bo.prevX = ana.x;
    bo.y = bo.prevY = ana.y + 0.9;
    pairAt(w, ana, 2.5);
    const first = idsOf(w);
    for (const s of l.clients) await vi.waitFor(() => expect(pairOf(s)).toEqual(first), { timeout: 4000 });
    await vi.waitFor(() => (hp(), expect(new Set(swept.map((e) => `${e.client}${e.who}`)).size).toBe(4)), { timeout: 8000 });
    expect(new Set(swept.map((e) => e.who)).size).toBe(2);

    const late = phone(await join(l, c));
    expect(pairOf(late)).toEqual(first); // in its first state
    l.clients[1]!.connection.close();
    const back = phone(await join(l, b));
    expect(pairOf(back)).toEqual(first);

    const [za, zb] = [w.chained.a, w.chained.b];
    killZombie(w, za, ana.id, "pistol");
    const all = [l.clients[0]!, late, back];
    for (const s of all) await vi.waitFor(() => (hp(), expect(pairOf(s)).toBeNull()), { timeout: 4000 });
    await vi.waitFor(() => (hp(), expect(w.zombies.state[zb]).toBe(ZOMBIE_STATE.BERSERK)), { timeout: 4000 });
    // who joins while it runs: no line, but which pair it was of
    const di = phone(await join(l, await newPlayer(database, "Di")));
    expect(pairOf(di)).toBeNull();
    expect(pairOf(di, PAIR_KIND.ROPE_TORN)).toEqual(first);

    // the next pair is another one, an owner and a dog, on every screen; and the wave's end is its end
    killZombie(w, zb, ana.id, "pistol");
    pairAt(w, ana, 9, "chained_dog");
    const second = idsOf(w);
    expect(second).not.toEqual(first);
    for (const s of all) await vi.waitFor(() => (hp(), expect(pairOf(s, PAIR_KIND.LEASH)).toEqual(second)), { timeout: 4000 });
    endWave(w);
    for (const s of all) await vi.waitFor(() => expect([s.state.phase, s.state.cast?.pairKind]).toEqual(["build", PAIR_KIND.NONE]), { timeout: 5000 });
    // a real drop in the build phase, and back
    back.connection.close();
    expect(pairOf(await join(l, b))).toBeNull();
  }, 28_000);
  it("a TV room: the TV, which has no player, gets the leash, the hit and the torn leash, far from everyone's own view too", async () => {
    const t = await tvLobby(colyseus, [tvPhone("Ana")]);
    await startTv(t);
    t.phones[0]!.send(C2S.BUILD_SET_READY, { ready: true });
    await vi.waitFor(() => expect(t.room.state.phase).toBe("wave"));
    const w = t.room.controller!.world;
    w.waves.paused = true;
    w.waves.queued = 9;
    keepSending(t.phones[0]!);
    timers.push(setInterval(() => reportTick(t.tv, t.tv.state.tick), 50));
    const [ana] = [...w.players.values()] as [PlayerState];
    const hits = (): number => t.tvIn.events.filter((e) => e[0] === NET_EVENT_KIND.CHAINED_SWEPT).length;
    const [za, zb] = pairAt(w, ana, 2.5, "chained_dog");
    const ids = idsOf(w);
    await vi.waitFor(() => expect(pairOf(t.tv as RunSdkRoom, PAIR_KIND.LEASH)).toEqual(ids), { timeout: 4000 });
    await vi.waitFor(() => ((ana.hp = 100), expect(hits()).toBeGreaterThan(0)), { timeout: 8000 });
    const before = hits();
    w.events.emit({ type: "chained.swept", playerId: ana.id, x: w.map.widthM - 2, y: ana.y < w.map.heightM / 2 ? w.map.heightM - 2 : 2, dirX: 1, dirY: 0 });
    await vi.waitFor(() => expect(hits()).toBeGreaterThan(before));
    killZombie(w, za, ana.id, "pistol");
    await vi.waitFor(() => ((ana.hp = 100), expect(pairOf(t.tv as RunSdkRoom, PAIR_KIND.LEASH_TORN)).toEqual(ids)), { timeout: 4000 });
    await vi.waitFor(() => ((ana.hp = 100), expect(w.zombies.state[zb]).toBe(ZOMBIE_STATE.BERSERK)), { timeout: 4000 });
  }, 28_000);
});
