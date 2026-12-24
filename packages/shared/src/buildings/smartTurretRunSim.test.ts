import { describe, expect, it } from "vitest";
import { runHeadless } from "../bots/headlessRun";
import { bulletLineClear } from "../combat/cover";
import { loadBalance } from "../config/balance";
import { createInputLog, replayRun } from "../replay/inputLog";
import { worldDigest } from "../core/worldSnapshot";
import type { World } from "../core/world";
import { isWindupState, zombieTypeIndex } from "../zombies/zombieTypes";
import { smartPriority, SMART_PRIORITY } from "./smartTurret";
import { TICK_DT_S } from "../config/constants";
import { buildingCentreX, buildingCentreY, turretStats } from "./turret";

/** Story 14.6: whole runs with every system: bots buy a turret, upgrade it once rich, and it calls the right targets. */
const balance = loadBalance();
const SCREAMER = zombieTypeIndex("screamer");

/** How often a Smart turret's new target was a warning Screamer with another shootable zombie at least 1 m nearer. */
function watch() {
  const seen = { chosen: 0, overNearer: 0, waves: new Set<number>(), killedWarning: 0 };
  const onTick = (w: World): void => {
    const z = w.zombies;
    for (const b of w.buildings.list) {
      if (b.type !== "smart_turret" || b.targetTick !== w.tick - 1 || b.targetZombie < 0) continue;
      const id = b.targetZombie;
      if (z.type[id] !== SCREAMER || !isWindupState(z.state[id] as number)) continue;
      const t = turretStats(w.balance, b.type)!;
      const cx = buildingCentreX(b);
      const cy = buildingCentreY(b);
      seen.chosen++;
      expect(smartPriority(w, b, t, t.smart!, id, cx, cy, TICK_DT_S)).toBe(SMART_PRIORITY.SCREAMER);
      const d = Math.hypot((z.x[id] as number) - cx, (z.y[id] as number) - cy);
      for (let i = 0; i < z.aliveCount; i++) {
        const j = z.aliveIds[i] as number;
        const x = z.x[j] as number;
        const y = z.y[j] as number;
        if (j === id || Math.hypot(x - cx, y - cy) > d - 1 || !bulletLineClear(w, cx, cy, x, y)) continue;
        seen.overNearer++;
        seen.waves.add(w.waves.number);
        break;
      }
    }
  };
  return { seen, onTick };
}

describe("Story 14.6: Smart turrets in a whole run", () => {
  it("bots upgrade their turret when rich; it really chose a warning Screamer over a nearer zombie; all 10 waves are played", () => {
    const { seen, onTick } = watch();
    // seed 9, not 4 (which had one such choice), since the bots changed (Story 14.4): 48 over seeds 1 to 16, 44 before
    const log = runHeadless({ balance, seed: 9, players: 2, god: true, onTick, setup: (w) => void (w.debug.cast = [{ type: "screamer", wave: 4 }, { type: "riot", wave: 7 }]) }); // the Screamer from wave 4 on (its seed was picked for that; since Story 15.2 the draw has the Sleeper too)
    expect(log.timedOut).toBe(false);
    expect(log.wavesCleared).toBe(10);
    expect(log.purchases.flat().filter((p) => p.startsWith("smart_turret@")).length).toBeGreaterThan(0);
    expect(log.turretKills).toBeGreaterThan(20);
    expect(seen).toMatchObject({ chosen: expect.any(Number) });
    expect(seen.chosen).toBeGreaterThan(0);
    expect(seen.overNearer).toBeGreaterThan(0);
  });

  it("a recorded run with an upgrade replays to the same World", () => {
    // Story 15.1: seed 7, not 4 (its bot no longer gets rich enough for the upgrade since waves 4 to 10 changed with the cast)
    const record = createInputLog(7, 1);
    let digest: string | number = "";
    const log = runHeadless({ balance, seed: 7, players: 1, record, list: ["auto_turret", "smart_turret"], maxTicks: 6000, onEnd: (w) => void (digest = worldDigest(w)) });
    expect(log.purchases.flat().some((p) => p.startsWith("smart_turret@"))).toBe(true);
    expect(record.commands.some((c) => c.kind === "upgradeBuilding")).toBe(true);
    expect(worldDigest(replayRun(balance, record))).toBe(digest);
  });
});
