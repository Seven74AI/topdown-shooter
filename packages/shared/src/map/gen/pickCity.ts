import type { Balance } from "../../config/balance";
import { createRng } from "../../core/rng";
import { streamSeed } from "../../core/seedStreams";
import type { DistrictMap } from "../districtMap";
import { checkCity, checkCitySteps, type CityCheck } from "./checkCity";
import { CITY_SEED_COUNT, generateCity } from "./generateCity";

/** Tries before giving up. About 3 in 4 seeds pass, so 20 misses in a row never happen in practice. */
export const CITY_MAX_TRIES = 20;

export interface PickedCity {
  readonly citySeed: number;
  readonly map: DistrictMap;
  /** Cities looked at, the accepted one included. */
  readonly tries: number;
}

/** `buildCheckedCity` in pieces (a typed code, checked in the lobby while other rooms play). */
export function* buildCheckedCitySteps(citySeed: number, balance: Balance): Generator<void, DistrictMap | null, void> {
  const map = generateCity(citySeed);
  return map !== null && (yield* checkCitySteps(map, balance)).length === 0 ? map : null;
}

/** Builds and checks one city: the map, or null when the seed has no fair city (a code nobody was ever given). */
export function buildCheckedCity(citySeed: number, balance: Balance): DistrictMap | null {
  const map = generateCity(citySeed);
  return map !== null && checkCity(map, balance).length === 0 ? map : null;
}

/**
 * Story 11.1 (server, once per run): the first fair city among the next values of the run seed's `city`
 * stream. `onReject` (tests, sims) sees why each other one was dropped. Throws after `CITY_MAX_TRIES`.
 */
export function pickCity(runSeed: number, balance: Balance, onReject?: (why: readonly CityCheck[] | "plan") => void): PickedCity {
  const steps = pickCitySteps(runSeed, balance, onReject);
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
  }
}

/** `pickCity` in pieces (`checkCitySteps`): the run room yields to its event loop between them (Story 11.7). */
export function* pickCitySteps(runSeed: number, balance: Balance, onReject?: (why: readonly CityCheck[] | "plan") => void): Generator<void, PickedCity, void> {
  const rng = createRng(streamSeed(runSeed, "city"));
  for (let tries = 1; tries <= CITY_MAX_TRIES; tries++) {
    const citySeed = rng.int(0, CITY_SEED_COUNT - 1);
    const map = generateCity(citySeed);
    const why = map === null ? "plan" : (yield* checkCitySteps(map, balance));
    if (map !== null && why.length === 0) return { citySeed, map, tries };
    onReject?.(why);
  }
  throw new Error(`pickCity: no fair city in ${CITY_MAX_TRIES} tries for run seed ${runSeed}`);
}
