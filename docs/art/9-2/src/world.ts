/**
 * Story 9.2 proposal: Downtown at each decay stage, from the game's OWN rules (no copy of the map): a World made by
 * `createWorld` on the real `DOWNTOWN_MAP`, brought to stage N by the shared `applyDecayStage` (the same call the
 * server, solo and the client's mirror make). What the page draws comes from it: the walls, the cover, the fires.
 *
 * Fires follow the game: the stage-3 cars burn waves 5–6 (`fire.durationWaves` 2) and are OUT from the build start of
 * wave 7, i.e. at stages 4 and 5 (`firesOut` bits set), exactly like a real run.
 */
import { DOWNTOWN_MAP, applyDecayStage, createWorld, loadBalance, type World } from "@topdown/shared";
import type { CityScene } from "../../../../apps/client/src/render/city/drawCity";
import { DOWNTOWN_DRESSING } from "../../../../apps/client/src/render/city/dressing";
import type { AtlasCanvas } from "../../../../apps/client/src/render/city/spriteAtlas";

export const MAP = DOWNTOWN_MAP;
export const W_M = MAP.widthM;
export const H_M = MAP.heightM;
const balance = loadBalance();
/** The run seed the page shows (its decay draw: which 4 curb cars slew, which 2 cars burn, which alley collapses). */
export const SEED = 11;

export interface StageWorld {
  readonly stage: number;
  readonly world: World;
  /** Every car that burned in this run so far (also after its fire went out). */
  readonly burnt: readonly string[];
}

const cache = new Map<number, StageWorld>();
export function stageWorld(stage: number): StageWorld {
  let s = cache.get(stage);
  if (s) return s;
  const world = createWorld({ balance, seed: SEED, map: MAP, loot: { off: true } });
  const v = world.decay.variants;
  // the fires lit at stage 3 (to know what burned), then the real stage with its burned-out bits
  applyDecayStage(world, 3, v, 0);
  const burnt = world.decay.fires.map((f) => f.target);
  const out = stage >= 4 ? (1 << world.decay.fireSlots.length) - 1 : 0;
  applyDecayStage(world, Math.max(1, stage === 3 ? 2 : 1), v, 0); // force a change so the next apply runs
  applyDecayStage(world, stage, v, out);
  s = { stage, world, burnt: stage >= 3 ? burnt : [] };
  cache.set(stage, s);
  return s;
}

/** Ruins material RU1–RU4 (0–3) and Collapse style CO1–CO4 (0–3) the page shows (selectable). */
export const view = { ruinsLook: 0, collapseStyle: 0 };

/** The game's CityScene for a stage (the same fields `CityView.showStage` fills), with the page's atlas. */
export function cityScene(stage: number, atlas: AtlasCanvas, carSoot = true): CityScene {
  const { world } = stageWorld(stage);
  const o = world.obstacles;
  return {
    map: MAP,
    dressing: DOWNTOWN_DRESSING,
    stage,
    cover: o.cover,
    walls: o.walls,
    fires: world.decay.fires,
    atlas,
    ruinsLook: stage >= 4 ? view.ruinsLook : 0,
    collapseStyle: stage >= 5 ? view.collapseStyle : -1,
    powerOut: stage >= balance.decay.collapse.powerOutFromStage,
    lowFx: false,
    carSoot,
  };
}

export const STAGE_NAMES = ["Evening", "Panic", "Breakdown", "Ruins", "Collapse"] as const;
export const STAGE_LIGHT = ["dusk", "full night", "deep night + heavy rain", "late night, rain, lamps drop out", "before dawn: blackout + fog, power out"] as const;
export const balanceNow = balance;
