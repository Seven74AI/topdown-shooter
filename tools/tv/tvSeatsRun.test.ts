import { downPlayer, isGrabbed, isZombieAlive, killZombie, knockPlayerDir, skipWave, spawnZombie, viewTickOfInput } from "@topdown/shared";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { PAD } from "../../apps/client/src/input/fakeGamepad";
import { sleep, startSeatsRig, until, type SeatsRig } from "./tvSeatsRig";

/**
 * Story 17.6: the phone controllers are gone, and with them the input the server handed on to the TV (message 4). These
 * prove, with the real `TvSeats` and the game's own TV host on a real server, that a TV page's own seats play a whole run
 * without it: every survivor is moved by the page from the inputs it sends itself, its shots kill what the TV shows, and
 * nothing snaps. The knock, the Grabber's hold and the downed survivor are the cases of the phone rig's test
 * (`tvPrediction.test.ts`, deleted) that still mean something for a seat.
 */
let rig: SeatsRig | null = null;
afterEach(async () => {
  await rig?.stop();
  rig = null;
  vi.unstubAllEnvs();
});
const start = async (waves: boolean): Promise<SeatsRig> => {
  if (!waves) vi.stubEnv("DEV_NO_WAVES", "1");
  return (rig = await startSeatsRig());
};
async function sit(r: SeatsRig, n: number): Promise<void> {
  for (let i = 0; i < n; i++) {
    r.plug(i);
    await r.press(i, PAD.a);
    await until(`seat ${i} in the room`, () => r.server.members.size === i + 1 && r.seats.seats.filter((s) => s.room !== null && s.slot >= 0).length === i + 1);
  }
}
async function play(r: SeatsRig, n: number): Promise<void> {
  for (let i = 0; i < n; i++) await r.press(i, PAD.a);
  await until("everyone ready", () => [...r.server.members.values()].every((m) => r.server.state.players.get(m.playerId)?.ready === true));
  await r.press(0, PAD.start);
  await until("the run", () => r.server.controller?.world.run.phase === "build", 20_000);
  await r.enterRun();
  await until("every survivor played on the TV", () => r.seats.seats.every((s) => r.host!.tvSurvivors[s.slot]!.ready && r.host!.tvSurvivors[s.slot]!.local));
  await r.closeShops();
}
const quiet = (r: SeatsRig): Promise<void> => sleep(r.world().balance.controls.pad.build.readyQuietMs + 80);
const gap = (r: SeatsRig, slot: number): number => Math.hypot(r.truth(slot).x - r.drawn(slot).x, r.truth(slot).y - r.drawn(slot).y);
const snaps = (r: SeatsRig, n: number): number[] => Array.from({ length: n }, (_, s) => r.host!.tvSurvivors[s]!.predictor.stats.snaps);
const settle = async (r: SeatsRig, n: number): Promise<void> => {
  for (let i = 0; i < n; i++) r.pads[i]!.left(0, 0);
  await until("the drawn survivors at rest on the server's", () => Array.from({ length: n }, (_, s) => gap(r, s)).every((g) => g < 0.02), 4000);
};
const allReady = async (r: SeatsRig, n: number): Promise<void> => {
  await quiet(r);
  for (let i = 0; i < n; i++) await r.press(i, PAD.a);
};

/**
 * The lobby, the first build phase, then a wave where each of the four seats kills ITS zombie, aiming at where the TV
 * draws it. Asserts: each seat walked, its own kill, its shots drawn, the picture under 1 m off, 0 snaps.
 */
async function firstWave(r: SeatsRig): Promise<void> {
  await sit(r, 4);
  await play(r, 4);
  const w = r.world();
  w.debug.bossWaves = [];
  w.debug.godMode = true;
  await allReady(r, 4);
  await until("wave 1", () => r.server.state.phase === "wave");
  w.waves.paused = true; // only the four zombies below: whose shot killed which is then certain

  // each seat walks a little (its own stick), then gets a walker 3.5 m away, each in another direction
  const from = [0, 1, 2, 3].map((s) => ({ x: r.truth(s).x, y: r.truth(s).y }));
  const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;
  [0, 1, 2, 3].forEach((s) => r.pads[s]!.left(DIRS[s]![0], DIRS[s]![1]));
  await sleep(500);
  await settle(r, 4);
  for (const s of [0, 1, 2, 3]) expect(Math.hypot(r.truth(s).x - from[s]!.x, r.truth(s).y - from[s]!.y), `seat ${s} walked`).toBeGreaterThan(0.5);
  const killsBefore = [0, 1, 2, 3].map((s) => r.truth(s).kills);
  const zs = [0, 1, 2, 3].map((s) => spawnZombie(w, "walker", r.truth(s).x + DIRS[s]![0] * 3.5, r.truth(s).y + DIRS[s]![1] * 3.5, true));
  for (const z of zs) expect(z).toBeGreaterThanOrEqual(0);
  // each seat aims its right stick at ITS zombie where THE TV DRAWS it (the TV's mirror of the horde), from where the
  // TV draws its survivor (the one the page plays itself): never at the server's truth. Which of the TV's zombies is
  // its own: the one nearest to where the server has (or last had) it.
  const tvZombies = (): { x: number; y: number }[] => {
    const pool = r.host!.world.zombies;
    const out: { x: number; y: number }[] = [];
    for (let i = 0; i < pool.capacity; i++) if (isZombieAlive(pool, i)) out.push({ x: pool.x[i] as number, y: pool.y[i] as number });
    return out;
  };
  const last = zs.map((z) => ({ x: w.zombies.x[z] as number, y: w.zombies.y[z] as number }));
  let aimed = 0;
  let farthestOff = 0;
  r.onFrame = () => {
    zs.forEach((z, i) => isZombieAlive(w.zombies, z) && Object.assign(last[i]!, { x: w.zombies.x[z] as number, y: w.zombies.y[z] as number }));
    const seen = tvZombies();
    for (const s of [0, 1, 2, 3]) {
      const me = r.drawn(s);
      const mine = last[s]!;
      let best: { x: number; y: number } | null = null;
      for (const z of seen) if (!best || Math.hypot(z.x - mine.x, z.y - mine.y) < Math.hypot(best.x - mine.x, best.y - mine.y)) best = z;
      const off = best ? Math.hypot(best.x - mine.x, best.y - mine.y) : Infinity;
      if (!best || off > 1.5) {
        r.pads[s]!.right(0, 0); // the TV doesn't show it (yet, or any more)
        continue;
      }
      const d = Math.hypot(best.x - me.x, best.y - me.y) || 1;
      r.pads[s]!.right((best.x - me.x) / d, (best.y - me.y) / d);
      aimed++;
      farthestOff = Math.max(farthestOff, off);
    }
  };
  await until("every seat killed its zombie", () => zs.every((z) => !isZombieAlive(w.zombies, z)), 12_000);
  r.onFrame = null;
  [0, 1, 2, 3].forEach((s) => r.pads[s]!.right(0, 0));
  expect(aimed).toBeGreaterThan(20);
  expect(farthestOff).toBeLessThan(1); // the TV's picture of the horde is about 0.1 s old: a walker is under 0.3 m off
  for (const s of [0, 1, 2, 3]) {
    expect(r.truth(s).kills - killsBefore[s]!, `seat ${s}'s own kill`).toBe(1);
    expect(r.events.filter((e) => e.type === "weapon.fired" && e.playerId === `p${s}`).length, `seat ${s}'s shots drawn`).toBeGreaterThan(0);
    expect(r.host!.tvSurvivors[s]!.fireClock.shotsFired).toBeGreaterThan(0);
  }
  await settle(r, 4);
  expect(snaps(r, 4)).toEqual([0, 0, 0, 0]);

}

describe("Story 17.6: the TV's own seats play without any input handed on by the server", () => {
  /** One run, carried through three cases (each under the time a case may take): the rig stays up between them. */
  describe("four seats play a whole run", () => {
    let r: SeatsRig;
    let run = Promise.resolve();
    /** A case that failed stops the ones after it (they would only time out on a run that never got there). */
    const step = (name: string, f: () => Promise<void>): void =>
      it(name, async () => {
        await run;
        await (run = f());
      }, 30_000);
    afterAll(async () => {
      await r?.stop();
      vi.unstubAllEnvs();
    });

    step("the lobby, the first build phase, a wave where each seat kills the zombie the TV shows it", async () => {
      r = await startSeatsRig();
      await firstWave(r);
    });

    step("the next build phase, the last wave and the vote: by controllers only", async () => {
      const w = r.world();
      w.waves.paused = false;
      skipWave(w);
      await until("the build phase, on the TV too", () => r.server.state.phase === "build" && r.host!.world.run.phase === "build");
      w.waves.number = w.balance.waves.runWaves - 1;
      await r.closeShops();
      [0, 1, 2, 3].forEach((s) => r.pads[s]!.left(s < 2 ? 1 : -1, 0)); // everyone walks in the build phase too
      await sleep(400);
      await settle(r, 4);
      await allReady(r, 4);
      await until("the last wave", () => r.server.state.phase === "wave" && w.waves.number === w.balance.waves.runWaves);
      skipWave(w);
      await until("the vote's prompt", () => r.tv.state.phase === "vote" && r.seats.promptOf(3) !== "");
      await sleep(w.balance.controls.pad.menu.openGuardMs + 60);
      for (let i = 0; i < 4; i++) await r.press(i, PAD.a);
      await until("the extraction", () => r.tv.state.phase === "extract", 5000);
      // up to the helicopter nobody's survivor jumped: each was moved by the TV page from the inputs it sent itself
      expect(snaps(r, 4)).toEqual([0, 0, 0, 0]);
    });

    step("the helicopter and Results; the TV never got a handed-on input", async () => {
      const w = r.world();
      w.extract.landTicksLeft = Math.min(w.extract.landTicksLeft, 1); // (the helicopter is down at once: the test's time)
      for (const p of w.players.values()) Object.assign(p, { x: w.extract.padX, y: w.extract.padY }); // (and everyone at the pad: a jump the test makes)
      await until("everyone is aboard", () => w.extract.boarded.size === 4, 8000);
      if (w.extract.beatTicksLeft > 1) w.extract.beatTicksLeft = 1;
      await until("Results", () => r.tv.state.phase === "results", 12_000);
      expect(r.tv.state.resultEnding).toBe("extracted");
      expect(r.server.members.size).toBe(4);
      expect(r.tvTypes.has(4)).toBe(false); // the handed-on input's old number
      for (const s of [0, 1, 2, 3]) expect(r.server.state.players.get(`p${s}`)!.ackSeq, `seat ${s}'s inputs reached the server`).toBeGreaterThan(40);
    });
  });

  it("review M1: the same lobby and wave on a 150 ± 20 ms line (the TV page's connection and every seat's): each seat still kills where the TV shows it, 0 snaps, no input dropped as stale or late, every input stamped with the TV's view (the rewind itself: RunRoom.screen.test.ts)", async () => {
    const r = await startSeatsRig({ line: { rttMs: 150, jitterMs: 20 } });
    try {
      await firstWave(r);
      for (const s of [0, 1, 2, 3]) {
        const d = r.server.controller!.drops(`p${s}`);
        expect({ stale: d.stale, offline: d.offline, jumped: d.jumped, resyncs: d.resyncs }, `seat ${s}'s inputs`).toEqual({ stale: 0, offline: 0, jumped: 0, resyncs: 0 });
      }
      expect([...r.tvTypes]).not.toContain(4);
      // re-review L-a: every seat's input is stamped with the TV's view (a tick the TV drew: known, and behind the
      // server's own). What the server does with that tick (the rewind of a shot) is guarded by `RunRoom.screen.test.ts`.
      const controller = r.server.controller!;
      const queue = controller.queueInput.bind(controller);
      const views = new Map<string, { view: number; tick: number }[]>();
      vi.spyOn(controller, "queueInput").mockImplementation((id, input, view, ack) => {
        const q = queue(id, input, view, ack);
        if (q) views.set(id, [...(views.get(id) ?? []), { view: viewTickOfInput(q), tick: controller.world.tick }]);
        return q;
      });
      await until("ten inputs of every seat", () => [0, 1, 2, 3].every((s) => (views.get(`p${s}`)?.length ?? 0) >= 10));
      for (const s of [0, 1, 2, 3]) {
        for (const v of views.get(`p${s}`)!) {
          expect(v.view, `seat ${s}: stamped`).toBeGreaterThanOrEqual(0);
          expect(v.view, `seat ${s}: the TV's picture is behind the server`).toBeLessThan(v.tick);
        }
      }
    } finally {
      vi.restoreAllMocks();
      await r.stop();
    }
  }, 30_000);

  it("a knock: the seat's survivor slides on the TV as on the server, and stops with it, no snap", async () => {
    const r = await start(false);
    await sit(r, 1);
    await play(r, 1);
    r.pads[0]!.left(0, 1);
    await sleep(300);
    const from = r.drawn(0).x;
    let most = 0;
    let x = r.drawn(0).x;
    r.onFrame = () => {
      most = Math.max(most, Math.abs(r.drawn(0).x - x));
      x = r.drawn(0).x;
    };
    knockPlayerDir(r.truth(0), 1, 0, 2, 0.4);
    await until("the TV knows", () => r.host!.tvSurvivors[0]!.predictor.knockTicks > 0, 2000);
    await until("the slide is over", () => r.truth(0).knockTicks === 0);
    await settle(r, 1);
    expect(r.drawn(0).x - from).toBeGreaterThan(1);
    expect(most).toBeLessThan(0.6); // a slide, not a jump
    expect(snaps(r, 1)).toEqual([0]);
  });

  it("a Grabber's hold: the survivor stands in its arms on the TV and walks on after", async () => {
    const r = await start(true);
    await sit(r, 2);
    await play(r, 2);
    const w = r.world();
    w.debug.godMode = true;
    await allReady(r, 2);
    await until("the wave", () => r.server.state.phase === "wave");
    w.waves.paused = true;
    const p = r.truth(0);
    r.truth(1).x += 6;
    const z = spawnZombie(w, "grabber", p.x, p.y - 0.9, true);
    w.zombies.hp[z] = 1e6;
    await until("the hold", () => isGrabbed(p), 6000);
    r.pads[0]!.left(1, 0);
    await until("the hold on the TV", () => isGrabbed(r.host!.tvSurvivors[0]!.predictor.me!), 1000);
    await sleep(300);
    expect(gap(r, 0)).toBeLessThan(0.05);
    const before = snaps(r, 1)[0];
    killZombie(w, z, "p1", "pistol");
    await until("free again", () => !isGrabbed(p), 6000);
    const x = p.x;
    await sleep(600);
    expect(p.x - x).toBeGreaterThan(1);
    expect(snaps(r, 1)[0]).toBe(before);
    await settle(r, 2);
  });

  it("a downed survivor lies where the server has them", async () => {
    const r = await start(false);
    await sit(r, 2);
    await play(r, 2);
    r.pads[0]!.left(1, 0);
    await sleep(500);
    downPlayer(r.world(), r.truth(0));
    await until("down on the TV", () => r.drawn(0).status === "downed");
    await settle(r, 2);
    expect(r.truth(0).status).toBe("downed");
  });
});
