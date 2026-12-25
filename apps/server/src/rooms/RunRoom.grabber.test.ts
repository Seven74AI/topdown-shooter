import type { ColyseusTestServer } from "@colyseus/testing";
import { BYTES, C2S, GRAB, INPUT_BYTES, NEUTRAL_INPUT, VIEW_TICK_SCALE, ZOMBIE_STATE, encodeInput, endWave, killZombie, offerGrab, spawnZombie, ticksFor, type PlayerState, type RunStateView } from "@topdown/shared";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { openPglite, type Database } from "../db/client";
import { bootTestServer } from "../test/bootTestServer";
import { SAVE_SECRET, joinOptions, listen, lobby, newPlayer, start, type Lobby, type RunSdkRoom } from "../test/saveKit";
import { serverBalance } from "./RunRoom";

/** Story 15.7 through a real room: every phone has the same hold, also who joins late; two on one tick; who drops and is back at once is in the same hold; a build phase holds nobody. */
let colyseus: ColyseusTestServer;
let database: Database;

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

const G = serverBalance.zombies.types.grabber!.grab!;
/** Who is held, by name, as client `c` reads it. */
const held = (c: RunSdkRoom): string[] => {
  const out: string[] = [];
  c.state.players.forEach((p) => {
    if (p.grab?.startsWith(`${GRAB.HELD},`)) out.push(p.name);
  });
  return out.sort();
};
async function join(l: Lobby, p: Parameters<typeof joinOptions>[1]): Promise<RunSdkRoom> {
  const c = (await colyseus.sdk.joinById<RunStateView>(l.room.roomId, joinOptions("join", p))) as RunSdkRoom;
  listen(c);
  await c.waitForInitialState();
  return c;
}

/** Each phone sends inputs as a real one does (a quiet seat leaves the street after 3 s): it stands still and has seen the newest state. */
const timers: ReturnType<typeof setInterval>[] = [];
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

describe("Story 15.7 online", () => {
  it("two are held on one tick, on every screen and a late joiner's first state; one is freed by the kill; the other drops and is back in the same hold, which ends when it would have", async () => {
    const [a, b, c, d] = [await newPlayer(database, "Ana"), await newPlayer(database, "Bo"), await newPlayer(database, "Cy"), await newPlayer(database, "Di")];
    const l = await lobby(colyseus, [a, b, c]);
    await start(l);
    const w = l.room.controller!.world;
    w.debug.godMode = true; // held all the same
    for (const x of l.clients) x.send(C2S.BUILD_SET_READY, { ready: true });
    await vi.waitFor(() => expect(l.room.state.phase).toBe("wave"));
    l.clients.forEach(phone);
    w.waves.paused = true;
    const [ana, bo, cy] = [...w.players.values()] as [PlayerState, PlayerState, PlayerState];
    // far enough from each other for two Grabbers; the friend who stands is off to the side
    const { x, y } = ana;
    bo.x = bo.prevX = x + 4;
    bo.y = bo.prevY = y;
    cy.x = cy.prevX = x + 2;
    cy.y = cy.prevY = y + 5;
    const at = (p: PlayerState): number => {
      const z = spawnZombie(w, "grabber", p.x, p.y - 0.9, true);
      w.zombies.hp[z] = 1e6;
      return z;
    };
    const [za, zb] = [at(ana), at(bo)];
    for (const s of l.clients) await vi.waitFor(() => expect(held(s)).toEqual(["Ana", "Bo"]), { timeout: 5000 });
    expect(ana.grabTick).toBe(bo.grabTick);
    expect([ana.grabBy, bo.grabBy]).toEqual([za, zb]);

    const late = phone(await join(l, d));
    expect(held(late)).toEqual(["Ana", "Bo"]); // in its first state

    // one is freed by the kill, on every screen
    expect(ana.grabEndTick - w.tick).toBeGreaterThan(20); // not by the clock
    const tick = w.tick;
    killZombie(w, za, cy.id, "pistol");
    for (const c of [...l.clients, late]) await vi.waitFor(() => expect(held(c)).toEqual(["Bo"]), { timeout: 4000 });
    expect(w.tick - tick).toBeLessThan(ticksFor(G.lateS) / 2);

    // the other really drops and is back at once: they never left the street, so they are still in its arms, and no longer than before
    const end = bo.grabEndTick;
    l.clients[1]!.connection.close();
    const back = phone(await join(l, b));
    expect(held(back)).toEqual(["Bo"]);
    expect(end - w.tick).toBeGreaterThan(1);
    expect(bo.grabEndTick).toBe(end);
    for (const c of [l.clients[0]!, late, back]) await vi.waitFor(() => expect(held(c)).toEqual([]), { timeout: 8000 });
    expect(w.tick - end).toBeLessThan(ticksFor(G.closeS) + 10);
    expect([ZOMBIE_STATE.SNATCH, ZOMBIE_STATE.HOLD]).not.toContain(w.zombies.state[zb]);
  }, 25_000);

  it("the wave ends in the middle of a hold: free in the build phase, on every screen and a late joiner's", async () => {
    const [a, b, c] = [await newPlayer(database, "Ana"), await newPlayer(database, "Bo"), await newPlayer(database, "Cy")];
    const l = await lobby(colyseus, [a, b]);
    await start(l);
    const w = l.room.controller!.world;
    w.debug.godMode = true;
    for (const x of l.clients) x.send(C2S.BUILD_SET_READY, { ready: true });
    await vi.waitFor(() => expect(l.room.state.phase).toBe("wave"));
    l.clients.forEach(phone);
    w.waves.paused = true;
    const [ana, bo] = [...w.players.values()] as [PlayerState, PlayerState];
    bo.x = bo.prevX = ana.x + 6;
    const z = spawnZombie(w, "grabber", ana.x, ana.y - 0.9, true);
    w.zombies.hp[z] = 1e6;
    for (const s of l.clients) await vi.waitFor(() => expect(held(s)).toEqual(["Ana"]), { timeout: 5000 });
    endWave(w);
    for (const s of l.clients) await vi.waitFor(() => expect([s.state.phase, ...held(s)]).toEqual(["build"]), { timeout: 5000 });
    const late = await join(l, c);
    expect(held(late)).toEqual([]);
  }, 25_000);

  it("a new tab takes the seat in the middle of the snatch and claims to have seen nothing yet: held as soon as the arms are shut", async () => {
    const [a, b] = [await newPlayer(database, "Ana"), await newPlayer(database, "Bo")];
    const l = await lobby(colyseus, [a, b]);
    await start(l);
    const w = l.room.controller!.world;
    w.debug.godMode = true;
    for (const x of l.clients) x.send(C2S.BUILD_SET_READY, { ready: true });
    await vi.waitFor(() => expect(l.room.state.phase).toBe("wave"));
    l.clients.forEach(phone);
    w.waves.paused = true;
    const [ana, bo] = [...w.players.values()] as [PlayerState, PlayerState];
    bo.x = bo.prevX = ana.x + 6;
    const first = w.tick;
    await vi.waitFor(() => expect(w.tick).toBeGreaterThan(first + 45), { timeout: 6000 }); // the old tab's input numbers are far ahead of a new one's
    expect(ana.grabLead).toBeGreaterThan(-1e6);
    // the snatch, put off until the new tab is in: the room's own way to take a seat, at the worst moment
    const z = spawnZombie(w, "grabber", ana.x, ana.y - 0.9, true);
    w.zombies.hp[z] = 1e6;
    const reset = vi.spyOn(l.room.controller!, "resetInputs");
    const from = w.tick;
    await vi.waitFor(() => expect(w.zombies.state[z]).toBe(ZOMBIE_STATE.WINDUP), { interval: 5 });
    // joining takes a few ticks: the arms stay open until the seat is taken, then snatch in that very tick
    w.zombies.spitTicks[z] = 1e6;
    reset.mockImplementationOnce((id) => {
      offerGrab(ana, z, w.zombies.x[z] as number, w.zombies.y[z] as number, 0, 1, w.tick, w.tick + 100);
      w.zombies.state[z] = ZOMBIE_STATE.SNATCH;
      w.zombies.spitTarget[z] = ana.id;
      l.room.controller!.resetInputs(id);
    });
    const back = await join(l, a);
    expect(reset).toHaveBeenCalled();
    expect(ana.grabTick).toBeGreaterThan(from);
    const bytes = new Uint8Array(INPUT_BYTES);
    const frozen = ana.grabTick - 1;
    let seq = 0;
    timers.push(
      setInterval(() => {
        encodeInput({ ...NEUTRAL_INPUT, seq: ++seq, viewTick: frozen * VIEW_TICK_SCALE }, bytes);
        if (back.connection.isOpen) back.sendBytes(BYTES.INPUT, bytes);
      }, 50),
    );
    let at = -1;
    await vi.waitFor(() => {
      if (ana.grabPhase === GRAB.HELD && at < 0) at = w.tick;
      expect(at).toBeGreaterThan(0);
    }, { timeout: 5000, interval: 10 });
    expect(seq).toBeGreaterThan(0);
    expect(at - ana.grabTick).toBeLessThan(ticksFor(G.closeS) + 10); // believed for `viewLateS` or `lateS` it would be 24 or more
  }, 25_000);
});
