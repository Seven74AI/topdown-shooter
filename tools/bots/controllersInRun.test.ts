import { afterAll, afterEach, beforeAll, describe, expect, it, onTestFinished, vi } from "vitest";
import type { ColyseusTestServer } from "@colyseus/testing";
import { TICK_RATE_HZ, skipWave, spawnZombie, type RunStateView, type World } from "@topdown/shared";
import { voteStore } from "../../apps/client/src/ui/voteModel";
import { bootTestServer } from "../../apps/server/src/test/bootTestServer";
import { joinOptions } from "../../apps/server/src/test/saveKit";
import { autoReconnect, cut, listenPhone, type TvRoom } from "../../apps/server/src/test/screenKit";
import { Phone, startPhones } from "./controllerPhone";

/**
 * Story 16.3: a TV and four real controllers (`ControllerGame` on real connections, played with fingers) on a real
 * server: they Ready up, shoot a wave down, lose their line and come back in the build phase, the wave and the vote.
 */
let colyseus: ColyseusTestServer;
beforeAll(async () => {
  ({ colyseus } = await bootTestServer());
});
afterEach(async () => {
  await colyseus.cleanup();
});
afterAll(async () => {
  await colyseus.shutdown();
});

const start = (): Promise<{ t: TvRoom; w: World; phones: Phone[] }> => startPhones(colyseus);

describe("a TV and four controllers on a real server", () => {
  it("build → Ready → a wave shot down by all four, with a drop and return in the build and in the wave", async () => {
    const { t, w, phones } = await start();
    await phones[0]!.dropAndReturn();
    for (const p of phones) await p.tap("ready");
    await vi.waitFor(() => expect(w.run.phase).toBe("wave"), { timeout: 5000 });
    w.debug.godMode = true;
    // Each survivor always gets a zombie within arm's reach, on a new side each time: one 5 m away can stand behind a
    // wall and never be hit (seen under load), and this is about the phones' inputs, not the map.
    let angle = 0;
    let turn = 0;
    const feed = setInterval(() => {
      if (w.run.phase !== "wave") return;
      turn++;
      for (const p of phones) {
        const me = w.players.get(p.host.session.playerId)!;
        const near = p.aimAtNearest(w);
        if (near > 2 || turn % 40 === 0) spawnZombie(w, "walker", me.x + Math.cos(angle) * 1.5, me.y + Math.sin(angle) * 1.5);
        angle += 1.1;
      }
    }, 50);
    onTestFinished(() => clearInterval(feed));
    const kills = (): number[] => phones.map((p) => w.players.get(p.host.session.playerId)!.kills);
    await vi.waitFor(() => expect(Math.min(...kills())).toBeGreaterThan(0), { timeout: 12_000, interval: 100 });
    const before = kills()[2]!;
    await phones[2]!.dropAndReturn();
    await vi.waitFor(() => expect(kills()[2]!).toBeGreaterThan(before), { timeout: 8000, interval: 100 });
    // a phone never gets the horde, and its numbers are the server's
    expect(t.inbox.every((i) => i.horde === 0)).toBe(true);
    await vi.waitFor(() => expect(phones[1]!.screen!.view.money).toBe(w.players.get("p1")!.wallet));
  });

  it("a page that loads again in the wave gets its controller back; then the four finish the wave", async () => {
    const { t, w, phones } = await start();
    for (const p of phones) await p.tap("ready");
    await vi.waitFor(() => expect(w.run.phase).toBe("wave"), { timeout: 5000 });
    w.debug.godMode = true;
    // the old page is gone without a goodbye; the new one joins by the code with the same device
    const old = t.phones[1]!;
    autoReconnect(old, false);
    cut(t.room, old);
    const next = await colyseus.sdk.joinById<RunStateView>(t.room.roomId, joinOptions("join", t.players[1]!));
    t.inbox[1] = listenPhone(next);
    await next.waitForInitialState();
    t.phones[1] = next;
    await vi.waitFor(() => expect(t.inbox[1]!.joined).toHaveLength(1));
    const back = new Phone(t, 1);
    expect(back.host.session.playerId).toBe("p1");
    const all = phones.map((p, i) => (i === 1 ? back : p));
    const z = w.zombies;
    let turn = 0;
    const feed = setInterval(() => {
      // the wave's own zombies, brought within reach
      for (let i = 0; i < z.aliveCount; i++) {
        const id = z.aliveIds[i]!;
        const me = w.players.get(all[i % 4]!.host.session.playerId)!;
        if (Math.hypot(z.x[id]! - me.x, z.y[id]! - me.y) > 2) {
          turn += 1.1;
          z.x[id] = me.x + Math.cos(turn) * 1.5;
          z.y[id] = me.y + Math.sin(turn) * 1.5;
        }
      }
      for (const p of all) p.aimAtNearest(w);
    }, 50);
    onTestFinished(() => clearInterval(feed));
    await vi.waitFor(() => expect(w.run.phase).toBe("build"), { timeout: 22_000, interval: 100 });
    expect(w.waves.number).toBe(1);
    for (const p of all) expect(w.players.get(p.host.session.playerId)!.kills).toBeGreaterThan(0);
    await vi.waitFor(() => expect(back.screen!.shown.ready).toBe(true));
  });

  it("in the vote: a phone drops, comes back and votes; the run goes on, and time runs in the clocks it shows", async () => {
    const { w, phones } = await start();
    for (const p of phones) await p.tap("ready");
    await vi.waitFor(() => expect(w.run.phase).toBe("wave"), { timeout: 5000 });
    w.waves.number = 10;
    skipWave(w);
    await vi.waitFor(() => expect(phones[3]!.screen!.view.phase).toBe("vote"), { timeout: 3000 });
    await phones[3]!.dropAndReturn();
    for (const p of phones.slice(0, 3)) p.host.castVote("stay");
    voteStore.tap("stay"); // the panel's button (one store per page: here the last phone's)
    await vi.waitFor(() => expect(w.run.phase).toBe("build"), { timeout: 5000 });
    await vi.waitFor(() => expect(phones[3]!.screen!.view.phase).toBe("build"));
    expect(phones[3]!.screen!.view.waveLine).toMatch(/\d/);
    expect(w.run.buildTicksLeft).toBeLessThanOrEqual(120 * TICK_RATE_HZ);
  });
});
