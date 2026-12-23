import type { World } from "../core/world";
import type { Balance } from "./balance";

/** Story 11.5: one district's overrides (`districts.json`); an absent key keeps the game-wide value. */
export type DistrictRules = Balance["districts"][string];

const NONE: DistrictRules = Object.freeze({});

/** The overrides of the World's district (Downtown and test maps: none). No allocation. */
export function districtRules(world: Readonly<World>): DistrictRules {
  return world.balance.districts[world.map.name] ?? NONE;
}
