import { DOWNTOWN_MAP, generateCity, parseCityCode, type DistrictMap, type RunStateView } from "@topdown/shared";

/** Story 11.7: the online run's map. The server sends a Random city as its seed and version; the phone builds it here. */
export function runMap(state: Pick<RunStateView, "citySeed" | "cityVersion">): DistrictMap {
  if (!state.cityVersion) return DOWNTOWN_MAP;
  // Another generator version never gets here: the join was refused (`cityProbe`). The server only sends seeds it built.
  const map = generateCity(state.citySeed, state.cityVersion);
  if (map === null) throw new Error(`city ${state.citySeed} can't be built`);
  return map;
}

/** `?city=` (dev builds): the typed city for a practice run, or Downtown. */
export function practiceMap(code: string | null): DistrictMap {
  const p = code === null ? null : parseCityCode(code);
  return (p?.ok ? generateCity(p.citySeed) : null) ?? DOWNTOWN_MAP;
}
