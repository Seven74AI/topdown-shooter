import type { ColyseusTestServer } from "@colyseus/testing";
import { BYTES, C2S, CLOSE_RUN_SAVED, HordeStreamDecoder, NEUTRAL_INPUT, ZOMBIE_STATE, ZOMBIE_TYPES, placeNear, skipWave, applyZombieDamage, bagTotal, spawnZombie, startRun, stateOfTypeState, zombieSlotOfNetId, type RunSave, type RunStateView } from "@topdown/shared";
import { afterAll, afterEach, beforeAll, describe, expect, it, onTestFinished, vi } from "vitest";
import { openPglite, type Database } from "../db/client";
import { savedRunsRepo } from "../db/savedRunsRepo";
import { bootTestServer } from "../test/bootTestServer";
import { SAVE_SECRET, joinOptions, listen, lobby, newPlayer, start, type Lobby } from "../test/saveKit";
import { sendInput } from "../test/sendInput";
import { setRoomSaves } from "../run/roomSaves";

/** Story 15.1 through a real room: `cast.coming` on every phone (late join, reconnect), and the cast through a save. */
let colyseus: ColyseusTestServer;
let database: Database;

beforeAll(async () => {
  database = openPglite();
  ({ colyseus } = await bootTestServer({ database, sessionSecret: SAVE_SECRET, checkTicketRows: false }));
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  setRoomSaves(savedRunsRepo(database));
  await colyseus.cleanup();
});
afterAll(async () => {
  await colyseus.shutdown();
});

const world = (l: Lobby) => l.room.controller!.world;
const SCREAMER = ZOMBIE_TYPES.indexOf("screamer");
const RIOT = ZOMBIE_TYPES.indexOf("riot");
const SLEEPER = ZOMBIE_TYPES.indexOf("sleeper");
/** Which cast a run draws is `cast.test.ts`'s business: here it always has the Screamer (wave 4) and the Riot zombie (wave 7). */
async function setCast(l: Lobby): Promise<void> {
  await vi.waitFor(() => expect(world(l).cast.drawn).toBe(true));
  world(l).cast.types.set([SCREAMER, -1, RIOT, -1]);
}
const target = (l: Lobby, type: number) => world(l).waves.typeTarget[type] as number;
async function toWave(l: Lobby, clients = l.clients): Promise<void> {
  for (const c of clients) c.send(C2S.BUILD_SET_READY, { ready: true });
  await vi.waitFor(() => expect(l.room.state.phase).toBe("wave"));
}
async function clearWave(l: Lobby): Promise<void> {
  skipWave(world(l));
  await vi.waitFor(() => expect(l.room.state.phase).toBe("build"));
}
const sees = async (clients: { state: RunStateView }[], coming: number) => {
  for (const c of clients) await vi.waitFor(() => expect(c.state.cast?.coming).toBe(coming));
};
/** The run in the build phase after wave `cleared` (waves played by hand from there on). */
const buildAfter = (l: Lobby, cleared: number) => {
  world(l).waves.number = cleared;
  world(l).debug.bossWaves = [];
  world(l).debug.godMode = true;
};

describe("Story 15.1 online", () => {
  it("`coming` reaches both clients in the build phase before wave 4, stays for the wave and is 0 after; a late joiner and one who comes back get it", async () => {
    const [a, b, c] = [await newPlayer(database, "Ana"), await newPlayer(database, "Bo"), await newPlayer(database, "Cy")];
    const l = await lobby(colyseus, [a, b]);
    await start(l);
    await sees(l.clients, 0);
    await setCast(l);
    for (const c of l.clients) await vi.waitFor(() => expect(c.state.cast?.types).toBe((1 << SCREAMER) | (1 << RIOT))); // Story 15.2
    buildAfter(l, 3);
    await sees(l.clients, SCREAMER + 1);
    const late = await colyseus.sdk.joinById<RunStateView>(l.room.roomId, joinOptions("join", c));
    listen(late);
    await late.waitForInitialState();
    await sees([late], SCREAMER + 1);
    await toWave(l, [...l.clients, late]);
    expect(world(l).waves.number).toBe(4);
    expect(target(l, SCREAMER)).toBeGreaterThan(0);
    await sees([...l.clients, late], SCREAMER + 1);
    // Bo's phone takes the seat again in the middle of the wave
    const back = await colyseus.sdk.joinById<RunStateView>(l.room.roomId, joinOptions("join", b));
    listen(back);
    await back.waitForInitialState();
    await sees([back], SCREAMER + 1);
    expect(l.room.members.size).toBe(3);
    await clearWave(l);
    await sees([l.clients[0]!, late, back], 0);
  });

  /** Night 1 up to wave 5's build phase, saved. */
  async function savedInWave5sBuild() {
    const [a, b] = [await newPlayer(database, "Ana"), await newPlayer(database, "Bo")];
    const l = await lobby(colyseus, [a, b]);
    await start(l);
    await setCast(l);
    buildAfter(l, 3);
    await sees(l.clients, SCREAMER + 1);
    await toWave(l);
    await clearWave(l);
    const id = l.room.bank!.runId;
    l.clients[0]!.send(C2S.RUN_SAVE_QUIT, {});
    for (const got of l.inbox) await vi.waitFor(() => expect(got.closes).toEqual([CLOSE_RUN_SAVED]));
    return { id, a, b };
  }
  async function riotComesInWave7(l: Lobby) {
    expect(world(l).waves.number).toBe(4);
    expect([world(l).cast.drawn, ...world(l).cast.types]).toEqual([true, SCREAMER, -1, RIOT, -1]);
    await sees(l.clients, 0);
    await toWave(l);
    expect([target(l, SCREAMER) > 0, target(l, RIOT)]).toEqual([true, 0]);
    await clearWave(l);
    buildAfter(l, 6);
    await sees(l.clients, RIOT + 1);
    await toWave(l);
    expect([world(l).waves.number, target(l, RIOT) > 0]).toEqual([7, true]);
  }

  it("saved in wave 5's build phase and resumed: the Riot zombie still arrives in wave 7", async () => {
    const { id, a, b } = await savedInWave5sBuild();
    const l = await lobby(colyseus, [a, b], id);
    const info = vi.spyOn(l.room.log, "info");
    await start(l);
    expect(info).toHaveBeenCalledWith(expect.objectContaining({ digestChecked: true }), "run_resumed");
    await riotComesInWave7(l);
  });

  it("a save from the version before (no cast) resumes with the two it had", async () => {
    const { id, a, b } = await savedInWave5sBuild();
    const db = await database.db();
    const { rows } = (await db.execute(`select snapshot from saved_runs where id = '${id}'`)) as unknown as { rows: { snapshot: RunSave }[] };
    const old = JSON.parse(JSON.stringify(rows[0]?.snapshot)) as { schemaVersion: number; balanceVersion: string; world: Record<string, unknown> };
    expect([old.schemaVersion, "cast" in old.world]).toEqual([7, true]);
    delete old.world.cast;
    Object.assign(old, { schemaVersion: 5, balanceVersion: "before" });
    await db.execute(`update saved_runs set schema_version = 5, snapshot = '${JSON.stringify(old).replaceAll("'", "''")}' where id = '${id}'`);
    const l = await lobby(colyseus, [a, b], id);
    await start(l);
    await riotComesInWave7(l);
  });

  it("DEV_CAST plays its zombies from their waves; production ignores it", async () => {
    vi.stubEnv("DEV_CAST", "riot@2");
    const l = await lobby(colyseus, [await newPlayer(database, "Ana")]);
    await start(l);
    await sees(l.clients, 0);
    await toWave(l);
    await clearWave(l);
    await sees(l.clients, RIOT + 1);
    vi.stubEnv("NODE_ENV", "production");
    const p = await lobby(colyseus, [await newPlayer(database, "Bo")]);
    await start(p);
    expect(world(p).debug.cast).toBeNull();
  });

  it("Story 15.2: bodies and Sleepers with two clients: one joins in the middle of the wave; saved, resumed: the same streets", async () => {
    vi.stubEnv("DEV_CAST", "sleeper@2");
    const [a, b] = [await newPlayer(database, "Ana"), await newPlayer(database, "Bo")];
    const l = await lobby(colyseus, [a]);
    await start(l);
    const w = world(l);
    w.debug.godMode = true;
    const full = (1 << w.bodies.count) - 1;
    expect(w.bodies.count).toBeGreaterThan(9);
    await vi.waitFor(() => expect(l.clients[0]!.state.cast?.bodies).toBe(full));
    await toWave(l);
    await clearWave(l);
    await toWave(l);
    const mine = () => Array.from(w.zombies.aliveIds.slice(0, w.zombies.aliveCount)).filter((id) => w.zombies.type[id] === SLEEPER);
    expect(mine().length).toBe(4);
    const placeOf = (id: number) => placeNear(w.bodies, w.zombies.x[id]!, w.zombies.y[id]!, 0.1);
    const [up, walks] = mine() as [number, number];
    const places = [placeOf(up), placeOf(walks)];
    // four lie, and the clients can't tell: every place still has its body
    expect(l.clients[0]!.state.cast?.bodies).toBe(full);
    expect(w.bodies.mask).not.toBe(full);
    w.zombies.state[walks] = ZOMBIE_STATE.RISING;
    w.zombies.spitTicks[walks] = 1;
    w.zombies.state[up] = ZOMBIE_STATE.RISING;
    w.zombies.spitTicks[up] = 200;
    await vi.waitFor(() => expect(w.zombies.state[walks]).toBe(ZOMBIE_STATE.CHASE));
    // Bo comes in with one walking, one getting up and two lying
    const late = await colyseus.sdk.joinById<RunStateView>(l.room.roomId, joinOptions("join", b));
    listen(late);
    await late.waitForInitialState();
    const left = full & ~(1 << places[0]!) & ~(1 << places[1]!);
    for (const c of [l.clients[0]!, late]) await vi.waitFor(() => expect(c.state.cast?.bodies).toBe(left));
    expect([late.state.cast?.types, late.state.runSeed]).toEqual([1 << SLEEPER, w.seed]);
    await clearWave(l);
    const mask = w.bodies.mask;
    const at = Array.from(w.bodies.x);
    const id = l.room.bank!.runId;
    l.clients[0]!.send(C2S.RUN_SAVE_QUIT, {});
    await vi.waitFor(() => expect(l.inbox[0]!.closes).toEqual([CLOSE_RUN_SAVED]));
    const r = await lobby(colyseus, [a], id);
    const info = vi.spyOn(r.room.log, "info");
    await start(r);
    expect(info).toHaveBeenCalledWith(expect.objectContaining({ digestChecked: true }), "run_resumed");
    expect([world(r).bodies.mask, Array.from(world(r).bodies.x)]).toEqual([mask, at]);
    await vi.waitFor(() => expect(r.clients[0]!.state.cast?.bodies).toBe(mask));
  });

  /** The last state and place of each zombie slot on this client's own horde stream. */
  function places(client: { onMessage(type: number | string, cb: (b: Uint8Array) => void): unknown }) {
    const stream = new HordeStreamDecoder();
    const last = new Map<number, { state: number; x: number }>();
    client.onMessage(BYTES.HORDE_FRAME, (b) => {
      stream.decode(b.slice(), { begin: () => {}, record: (_i, netId, x, _y, _h, ts) => void last.set(zombieSlotOfNetId(netId), { state: stateOfTypeState(ts), x }), end: () => {} });
    });
    return last;
  }

  /** Every state each zombie slot was shown in on this client's own horde stream. */
  function states(client: { onMessage(type: number | string, cb: (b: Uint8Array) => void): unknown }) {
    const stream = new HordeStreamDecoder();
    const seen = new Map<number, Set<number>>();
    client.onMessage(BYTES.HORDE_FRAME, (b) => {
      stream.decode(b.slice(), {
        begin: () => {},
        record: (_i, netId, _x, _y, _h, ts) => {
          const slot = zombieSlotOfNetId(netId);
          seen.set(slot, (seen.get(slot) ?? new Set()).add(stateOfTypeState(ts)));
        },
        end: () => {},
      });
    });
    return seen;
  }

  it("Story 15.2 review: who comes back, and who joins, while one gets up sees it getting up and the others lying, in their own horde records", async () => {
    vi.stubEnv("DEV_CAST", "sleeper@2");
    const [a, b, c] = [await newPlayer(database, "Ana"), await newPlayer(database, "Bo"), await newPlayer(database, "Cy")];
    const l = await lobby(colyseus, [a, b]);
    await start(l);
    const w = world(l);
    w.debug.godMode = true;
    await toWave(l);
    await clearWave(l);
    await toWave(l);
    const z = w.zombies;
    const [up, lies] = Array.from(z.aliveIds.slice(0, z.aliveCount)).filter((id) => z.type[id] === SLEEPER) as [number, number];
    // a phone gets the zombies near its player: everybody 4 m from both, out of reach of either
    for (const [k, id] of [up, lies].entries()) {
      const at = placeNear(w.bodies, z.x[id]!, z.y[id]!, 0.1);
      expect(at).toBeGreaterThanOrEqual(0);
      w.bodies.x[at] = z.x[id] = z.prevX[id] = 20;
      w.bodies.y[at] = z.y[id] = z.prevY[id] = 12 + 8 * k;
    }
    for (const p of w.players.values()) [p.x, p.y] = [20, 16];
    z.state[up] = ZOMBIE_STATE.RISING;
    z.spitTicks[up] = 400;
    const left = ((1 << w.bodies.count) - 1) & ~(1 << placeNear(w.bodies, z.x[up]!, z.y[up]!, 0.1));
    const back = await colyseus.sdk.joinById<RunStateView>(l.room.roomId, joinOptions("join", b));
    listen(back);
    const backSaw = states(back as never);
    const late = await colyseus.sdk.joinById<RunStateView>(l.room.roomId, joinOptions("join", c));
    listen(late);
    const lateSaw = states(late as never);
    for (const [client, saw] of [[back, backSaw], [late, lateSaw]] as const) {
      await vi.waitFor(() => expect([[...(saw.get(up) ?? [])], [...(saw.get(lies) ?? [])]]).toEqual([[ZOMBIE_STATE.RISING], [ZOMBIE_STATE.LYING]]), { timeout: 4000 });
      await vi.waitFor(() => expect(client.state.cast?.bodies).toBe(left));
    }
    expect([z.state[up], z.state[lies]]).toEqual([9, 8]);
  });

  it("Story 15.3: a Looter with two real clients: both see it steal and run; who comes back and who joins in the middle get its seconds, bag and state; the money is exact", async () => {
    vi.stubEnv("DEV_CAST", "looter@2");
    const [a, b, c] = [await newPlayer(database, "Ana"), await newPlayer(database, "Bo"), await newPlayer(database, "Cy")];
    const l = await lobby(colyseus, [a, b]);
    await start(l);
    const w = world(l);
    w.debug.godMode = true;
    await toWave(l);
    await clearWave(l);
    await toWave(l);
    const z = w.zombies;
    expect(target(l, ZOMBIE_TYPES.indexOf("looter"))).toBe(1);
    w.waves.paused = true; // it comes later in the wave: here at once
    const id = spawnZombie(w, "looter", 23.4, 16, true);
    const ids = [...w.players.keys()] as [string, string];
    const sum = () => [...w.players.values()].reduce((n, p) => n + p.wallet, 0) + bagTotal(w, id);
    const put = (x: number, y: number) => {
      z.x[id] = z.prevX[id] = x;
      z.y[id] = z.prevY[id] = y;
    };
    for (const p of w.players.values()) [p.x, p.y] = [20, 16];
    put(23.4, 16);
    const [ana, bo] = l.clients.map((x) => states(x as never)) as [ReturnType<typeof states>, ReturnType<typeof states>];
    const before = sum();
    const kill = () => {
      const k = spawnZombie(w, "walker", 22, 16);
      z.hp[k] = 1000;
      applyZombieDamage(w, k, 1, 0, 0, 0, ids[1], "pistol");
      applyZombieDamage(w, k, 1e6, 0, 0, 0, ids[0], "pistol");
    };
    kill();
    await vi.waitFor(() => expect(l.clients.map((x) => x.state.cast?.looterBag)).toEqual([3, 3]));
    for (const saw of [ana, bo]) await vi.waitFor(() => expect([...(saw.get(id) ?? [])]).toContain(ZOMBIE_STATE.STEALING));
    expect(sum()).toBe(before + 3);
    // it runs: Bo's phone comes back and Cy joins
    startRun(w, id);
    await vi.waitFor(() => expect(l.clients[0]!.state.cast?.looterLeft).toBeGreaterThan(8));
    put(23.4, 16);
    const back = await colyseus.sdk.joinById<RunStateView>(l.room.roomId, joinOptions("join", b));
    listen(back);
    const backSaw = states(back as never);
    const late = await colyseus.sdk.joinById<RunStateView>(l.room.roomId, joinOptions("join", c));
    listen(late);
    const lateSaw = states(late as never);
    for (const p of w.players.values()) [p.x, p.y] = [20, 16];
    for (const [client, saw] of [[back, backSaw], [late, lateSaw]] as const) {
      put(23.4, 16);
      await vi.waitFor(() => expect([...(saw.get(id) ?? [])]).toEqual([ZOMBIE_STATE.FLEEING]));
      expect(client.state.cast?.looterBag).toBe(3);
      await vi.waitFor(() => expect(client.state.cast?.looterLeft).toBe(w.looter.left)); // (the second may turn before the patch comes)
    }
    const had = ids.map((k) => w.players.get(k)!.wallet);
    applyZombieDamage(w, id, 1e6, 0, 0, 0, ids[0], "pistol");
    await vi.waitFor(() => expect([l.clients[0]!, back, late].map((x) => [x.state.cast?.looterLeft, x.state.cast?.looterBag])).toEqual([[0, 0], [0, 0], [0, 0]]));
    expect(ids.map((k) => w.players.get(k)!.wallet)).toEqual([had[0]! + 2 + 30, had[1]! + 1]); // each their own, and Ana's kill
    expect(ids.reduce((n, k) => n + w.players.get(k)!.wallet, 0)).toBe(before + 3 + 30);
  });

  it("Story 15.3 review: Bo's phone drops for real after a theft and comes back while the Looter runs: held, he keeps his share, gets it, and sees it run", async () => {
    vi.stubEnv("DEV_CAST", "looter@2");
    const l = await lobby(colyseus, [await newPlayer(database, "Ana"), await newPlayer(database, "Bo")]);
    await start(l);
    const w = world(l);
    w.debug.godMode = true;
    await toWave(l);
    await clearWave(l);
    await toWave(l);
    w.waves.paused = true;
    const z = w.zombies;
    const id = spawnZombie(w, "looter", 23.4, 16, true);
    const [ana, bo] = ["p0", "p1"].map((k) => w.players.get(k)!);
    for (const p of [ana!, bo!]) [p.x, p.y] = [20, 16];
    const [wa, wb] = [ana!.wallet, bo!.wallet];
    const kill = () => {
      const k = spawnZombie(w, "walker", 22, 16);
      z.hp[k] = 1000;
      applyZombieDamage(w, k, 1, 0, 0, 0, "p0", "pistol");
      applyZombieDamage(w, k, 1e6, 0, 0, 0, "p1", "pistol"); // $2 of Bo's, $1 of Ana's
    };
    kill();
    await vi.waitFor(() => expect(l.clients[1]!.state.cast?.looterBag).toBe(3));
    // Ana's phone keeps talking: with everyone away the run would wait
    let seq = 0;
    const present = setInterval(() => sendInput(l.clients[0] as never, { ...NEUTRAL_INPUT, seq: ++seq }), 50);
    onTestFinished(() => clearInterval(present));
    const phone = l.clients[1]!;
    phone.reconnection.enabled = false;
    (l.room.clients.find((c) => c.sessionId === phone.sessionId)?.ref as unknown as { terminate(): void }).terminate();
    await vi.waitFor(() => expect(w.heldPlayers.has("p1")).toBe(true), { timeout: 6000 }); // in a wave it stands there for 3 s first
    startRun(w, id);
    await vi.waitFor(() => expect(w.looter.left).toBeGreaterThan(0));
    await vi.waitFor(() => expect(w.looter.left).toBeLessThan(12)); // it has run for a while without him
    const back = await colyseus.sdk.reconnect<RunStateView>(phone.reconnectionToken);
    listen(back);
    const saw = states(back as never);
    await vi.waitFor(() => expect(w.players.has("p1")).toBe(true));
    expect(bagTotal(w, id)).toBe(3);
    await vi.waitFor(() => {
      [z.x[id], z.y[id]] = [23.4, 16]; // kept in his view
      expect([...(saw.get(id) ?? [])]).toEqual([ZOMBIE_STATE.FLEEING]);
    });
    await vi.waitFor(() => expect([back.state.cast?.looterLeft, back.state.cast?.looterBag]).toEqual([w.looter.left, 3]));
    expect(w.looter.left).toBeGreaterThan(0);
    applyZombieDamage(w, id, 1e6, 0, 0, 0, "p0", "pistol");
    await vi.waitFor(() => expect([back.state.cast?.looterLeft, back.state.cast?.looterBag]).toEqual([0, 0]));
    expect([w.players.get("p0")!.wallet - wa, w.players.get("p1")!.wallet - wb]).toEqual([1 + 30, 2]);
    await back.leave(true);
  });

  it("Story 15.4: a Stalker with two real clients: who comes back and who joins gets it running, frozen and frozen with its hands up, at the server's place", async () => {
    vi.stubEnv("DEV_CAST", "stalker@2");
    const [a, b, c] = [await newPlayer(database, "Ana"), await newPlayer(database, "Bo"), await newPlayer(database, "Cy")];
    const l = await lobby(colyseus, [a, b]);
    await start(l);
    const w = world(l);
    w.debug.godMode = true;
    await toWave(l);
    await clearWave(l);
    await toWave(l);
    const z = w.zombies;
    const STALKER = ZOMBIE_TYPES.indexOf("stalker");
    expect(target(l, STALKER)).toBe(1);
    for (const x of l.clients) await vi.waitFor(() => expect(x.state.cast?.types).toBe(1 << STALKER));
    w.waves.paused = true; // it comes later in the wave: here at once
    const id = spawnZombie(w, "stalker", 40, 16, true);
    const put = (x: number) => {
      z.x[id] = z.prevX[id] = x;
      z.y[id] = z.prevY[id] = 16;
    };
    const look = (dir: number) => {
      for (const p of w.players.values()) {
        [p.x, p.y] = [20, 16];
        [p.facingX, p.facingY] = [dir, 0];
      }
    };
    const { CHASE, FROZEN, FROZEN_NEAR } = ZOMBIE_STATE;
    const steps: [number, number, number][] = [[28, 1, FROZEN], [22.5, 1, FROZEN_NEAR], [38, -1, CHASE]];
    for (const [x, dir, state] of steps) {
      z.state[id] = CHASE;
      put(x);
      look(dir);
      await vi.waitFor(() => expect(z.state[id]).toBe(state));
      // Bo's phone takes its seat again, and Cy comes in, in the middle of it
      const come = [await colyseus.sdk.joinById<RunStateView>(l.room.roomId, joinOptions("join", b)), await colyseus.sdk.joinById<RunStateView>(l.room.roomId, joinOptions("join", c))];
      for (const client of come) {
        listen(client);
        const saw = places(client as never);
        if (state === CHASE) put(38);
        look(dir);
        await vi.waitFor(() => expect(saw.get(id)?.state).toBe(state), { timeout: 4000 });
        expect(client.state.cast?.types).toBe(1 << STALKER);
        if (state !== CHASE) expect([saw.get(id)!.x, z.x[id]]).toEqual([expect.closeTo(x, 1), expect.closeTo(x, 1)]);
      }
      expect(l.room.members.size).toBe(3);
    }
  });

  it("Story 15.2 review: a map with room for fewer than 12 bodies is written in the log; Downtown isn't", async () => {
    const l = await lobby(colyseus, [await newPlayer(database, "Ana")]);
    const warn = vi.spyOn(l.room.log, "warn");
    await start(l);
    expect(world(l).bodies.count).toBe(12);
    expect(warn).not.toHaveBeenCalledWith(expect.anything(), "bodies_short");
    world(l).bodies.count = 9;
    (l.room as unknown as { logShortBodies(w: unknown): void }).logShortBodies(world(l));
    expect(warn).toHaveBeenCalledWith(expect.objectContaining({ count: 9, want: 12 }), "bodies_short");
  });
});
