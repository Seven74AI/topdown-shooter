import { bossRelitLook, bossRelitProgress } from "./bossRelit";
import { buildingsBakeBusy } from "./buildingsAtlas";
import { charBakeProgress } from "./charactersAtlas";
import { objectiveBakeBusy } from "./objectiveBake";

/**
 * Story 14.6: the city's own pictures (characters, buildings, objective, Behemoth) are still being made: what is baked ahead waits.
 * It allocates a little (the progress counts): ask every 30 frames, like `BossView`. The Behemoth's bake starts at most 30 frames
 * after the characters' ends: only two quiet answers in a row mean that all is done.
 */
export function cityBakesBusy(): boolean {
  if (buildingsBakeBusy() || objectiveBakeBusy()) return true;
  const c = charBakeProgress();
  if (c.landed < c.total) return true;
  if (bossRelitLook() < 0) return false;
  const b = bossRelitProgress();
  return b.ready < b.total;
}
