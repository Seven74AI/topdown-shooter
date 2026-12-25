import { describe, expect, it } from "vitest";
import { TICK_DT_S } from "../config/constants";
import { loadBalance } from "../config/balance";
import { step } from "../core/world";
import type { SimEvent } from "../core/simEvents";
import { DOWNTOWN_MAP } from "../map/downtown";
import { GRAB, isGrabbed, offerGrab } from "../player/grab";
import { castVote, endWave } from "../run/runStateMachine";
import { captureRunSave, type RunSave } from "./runSave";
import { restoreRunSave, resumeSavedRun } from "./restore";
import { playToBuild } from "./saveFixtures";
import { linkPair, partnerOf } from "../zombies/chained";
import { killZombie, removeZombie, spawnZombie } from "../zombies/zombiePool";

/** Story 12.2 (AC 18, X7): `extract` is never saved; a save taken in the vote (8.4–8.6 S12) still extracts on resume. */
const balance = loadBalance();
const meta = { runId: "11111111-1111-4111-8111-111111111111", district: "downtown", bannedSeats: [] };
const json = (s: RunSave): RunSave => JSON.parse(JSON.stringify(s)) as RunSave;

describe("Story 12.2: a vote save resumes into the extraction", () => {
  it("wave 10 → vote → save → restore → resume → Extract: everyone boards, lifts off, Results 'extracted'", () => {
    const { world, seats } = playToBuild({ players: 3, waves: 10, buildings: 9 });
    expect(world.run.phase).toBe("vote");
    expect(world.waves.number).toBe(10);
    const save = json(captureRunSave(world, seats, meta));
    expect(save.phase).toBe("vote");
    expect(JSON.stringify(save)).not.toContain("liftedAtTick"); // the extract state is not in the save
    const r = restoreRunSave(save, { balance, map: DOWNTOWN_MAP });
    resumeSavedRun(r.world);
    const w = r.world;
    expect(w.run.phase).toBe("vote");
    expect(w.extract.started).toBe(false);
    expect(w.extract.landTicksLeft).toBe(0); // resumed: the helicopter is already on the pad
    const events: SimEvent[] = [];
    w.events.subscribe((e) => events.push(e));
    for (const id of w.players.keys()) castVote(w, id, "extract");
    for (let t = 0; t < 1200 && w.run.phase !== "results"; t++) step(w, TICK_DT_S);
    expect(w.run.phase).toBe("results");
    expect(w.run.ending).toBe("extracted");
    expect(events.filter((e) => e.type === "player.boarded").map((e) => (e as { playerId: string }).playerId).sort()).toEqual(["p0", "p1", "p2"]);
    expect(events.filter((e) => e.type === "run.lifted")).toHaveLength(1);
    expect(events.filter((e) => e.type === "run.extract_done")).toHaveLength(1);
  });

  it("Story 15.7: wave 10 ends in the middle of a Grabber's hold: free in the vote, in its save and in the resumed run", () => {
    const { world, seats } = playToBuild({ players: 2, waves: 10, buildings: 2 });
    const p = [...world.players.values()][0]!;
    const hold = (): void => {
      offerGrab(p, 3, p.x - 1, p.y, 1, 0, world.tick, world.tick + 100);
      p.grabPhase = GRAB.HELD;
    };
    world.run.phase = "wave"; // back into wave 10
    hold();
    expect(isGrabbed(p)).toBe(true);
    endWave(world);
    expect([world.run.phase, p.grabPhase, p.grabWire, p.grabSafeTick]).toEqual(["vote", GRAB.NONE, "", 0]);
    hold(); // and a save never carries one, whatever the player says
    const save = json(captureRunSave(world, seats, meta));
    expect([save.phase, JSON.stringify(save).includes("grab")]).toEqual(["vote", false]);
    const w = restoreRunSave(save, { balance, map: DOWNTOWN_MAP }).world;
    resumeSavedRun(w);
    expect(w.players.size).toBe(2);
    for (const q of w.players.values()) expect([q.grabPhase, q.grabWire, q.grabBy, q.grabTick, q.grabEndTick, q.grabSafeTick]).toEqual([GRAB.NONE, "", 0, 0, 0, 0]);
  });

  it.each(["chained", "chained_dog"] as const)("Story 15.8 (the other one a %s): wave 10 ends while one of the Chained runs, then with a pair that is tied: no pair in the vote, in its save and in the resumed run", (other) => {
    for (const mad of [true, false]) {
      const { world, seats } = playToBuild({ players: 2, waves: 10, buildings: 2 });
      world.run.phase = "wave"; // back into wave 10
      const a = spawnZombie(world, "chained", 20, 14, true);
      const b = spawnZombie(world, other, 20, 16, true);
      linkPair(world, a, b);
      if (mad) killZombie(world, a, "p0", "pistol");
      expect(world.chained.serial).toBeGreaterThan(0);
      endWave(world);
      expect([world.run.phase, world.chained.serial, partnerOf(world, b)]).toEqual(["vote", 0, -1]);
      for (const id of mad ? [b] : [a, b]) removeZombie(world, id); // (a save has no zombies)
      const save = json(captureRunSave(world, seats, meta));
      expect([save.phase, /chain|pair/i.test(JSON.stringify(save))]).toEqual(["vote", false]);
      const w = restoreRunSave(save, { balance, map: DOWNTOWN_MAP }).world;
      resumeSavedRun(w);
      expect([w.chained.serial, w.chained.a, w.chained.b, w.zombies.aliveCount]).toEqual([0, -1, -1, 0]);
    }
  });

  it("an extract-phase World refuses a capture (phase_extract)", () => {
    const { world, seats } = playToBuild({ players: 1, waves: 10, buildings: 2 });
    for (const id of world.players.keys()) castVote(world, id, "extract");
    for (let t = 0; t < 100 && world.run.phase === "vote"; t++) step(world, TICK_DT_S);
    expect(world.run.phase).toBe("extract");
    expect(() => captureRunSave(world, seats, meta)).toThrow(/phase_extract/);
  });
});
