import type { ColyseusTestServer } from "@colyseus/testing";
import { skipWave } from "@topdown/shared";
import { afterAll, beforeAll, expect, it, onTestFinished, vi } from "vitest";
import { type Database, openPglite } from "../../apps/server/src/db/client";
import { countRunRewards } from "../../apps/server/src/db/testQueries";
import { bootTestServer } from "../../apps/server/src/test/bootTestServer";
import { SAVE_SECRET, newPlayer, supplies } from "../../apps/server/src/test/saveKit";
import { startPhones } from "./controllerPhone";

/** Story 16.8 (review L9): a run on the TV with a wave really fought by its phones, to the vote, the film and the rewards. */
let colyseus: ColyseusTestServer;
let database: Database;
beforeAll(async () => {
  database = openPglite();
  ({ colyseus } = await bootTestServer({ database, sessionSecret: SAVE_SECRET, checkTicketRows: false }));
});
afterAll(async () => {
  await colyseus.shutdown();
});

it("two phones shoot wave 1 down, vote, fly out, and get their kills and rewards once", async () => {
  const players = await Promise.all(["Ana", "Bo"].map((name) => newPlayer(database, name)));
  const { t, w, phones } = await startPhones(colyseus, 2, players);
  for (const p of phones) await p.tap("ready");
  await vi.waitFor(() => expect(w.run.phase).toBe("wave"), { timeout: 5000 });
  w.debug.godMode = true;
  const { size } = w.waves;
  const z = w.zombies;
  const me = (i: number) => w.players.get(phones[i]!.host.session.playerId)!;
  let turn = 0;
  const feed = setInterval(() => {
    w.waves.spawnTimerTicks = Math.min(w.waves.spawnTimerTicks, 1); // the wave's own zombies, all soon, brought within reach
    for (let k = 0; k < z.aliveCount; k++) {
      const id = z.aliveIds[k]!;
      const p = me(k % 2);
      if (Math.hypot(z.x[id]! - p.x, z.y[id]! - p.y) <= 2) continue;
      turn += 1.1;
      z.x[id] = p.x + Math.cos(turn) * 1.5;
      z.y[id] = p.y + Math.sin(turn) * 1.5;
    }
    for (const p of phones) p.aimAtNearest(w);
    for (const i of [0, 1]) me(i).loadout.slots[0].ammo = 12; // no reloads: the wave ends in time
  }, 50);
  onTestFinished(() => clearInterval(feed));
  await vi.waitFor(() => expect(w.run.phase).toBe("build"), { timeout: 18_000, interval: 50 });
  clearInterval(feed);
  const kills = [me(0).kills, me(1).kills];
  expect(size).toBeGreaterThan(5);
  expect(kills[0]! + kills[1]!).toBe(size); // every zombie of the wave, by their bullets
  expect(Math.min(...kills)).toBeGreaterThan(0);

  w.waves.number = 9;
  for (const p of phones) await p.tap("ready");
  await vi.waitFor(() => expect(w.run.phase).toBe("wave"), { timeout: 5000 });
  skipWave(w);
  await vi.waitFor(() => expect(phones[1]!.screen!.view.phase).toBe("vote"), { timeout: 3000 });
  for (const p of phones) p.host.castVote("extract");
  await vi.waitFor(() => expect(w.run.phase).toBe("extract"), { timeout: 5000 });
  for (const p of w.players.values()) Object.assign(p, { x: w.extract.padX, y: w.extract.padY });
  await vi.waitFor(() => expect([t.tv.state.phase, t.tv.state.resultEnding]).toEqual(["results", "extracted"]), { timeout: 15_000, interval: 100 });
  expect(phones.map((p) => t.tv.state.players.get(p.host.session.playerId)!.kills)).toEqual(kills);
  for (const p of players) {
    await vi.waitFor(async () => expect(await countRunRewards(database, p.accountId!)).toBe(1));
    expect(await supplies(database, p.accountId!)).toBeGreaterThan(100);
  }
});
