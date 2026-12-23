import { CITY_GENERATOR_VERSION, DOWNTOWN_MAP, cityCode, generateCity, loadBalance, pickCity } from "@topdown/shared";
import { describe, expect, it, vi } from "vitest";
import { cityErrorText } from "./lobbyStore";
import { fakeState } from "./fakeRoom";
import { resultsFromState } from "./onlineFlow";
import { practiceMap, runMap } from "./runMap";
import { deleteSavedRun, isOldCity, savedRunTitle } from "./savedRuns";

/** Story 11.7: what the phone does with a Random city: its map, the Results code, the saved list. */
const { citySeed } = pickCity(3, loadBalance());
const code = cityCode(citySeed);

describe("Story 11.7: Random city on the phone", () => {
  it("builds the server's city from its seed; Downtown when none was sent", () => {
    expect(runMap({ citySeed: 0, cityVersion: 0 })).toBe(DOWNTOWN_MAP);
    expect(runMap({ citySeed, cityVersion: CITY_GENERATOR_VERSION }).version).toBe(generateCity(citySeed)?.version);
    expect(practiceMap(code).version).toBe(generateCity(citySeed)?.version);
    expect(practiceMap(null)).toBe(DOWNTOWN_MAP);
    expect(practiceMap("nope")).toBe(DOWNTOWN_MAP);
  });

  it("Results shows the code of the city played, and none on Downtown", () => {
    expect(resultsFromState(fakeState()).cityCode).toBeUndefined();
    expect(resultsFromState({ ...fakeState(), citySeed, cityVersion: CITY_GENERATOR_VERSION }).cityCode).toBe(code);
  });

  it("a saved city names its code; only one from another generator version is 'old'", () => {
    const row = { id: "x", district: `random:${code}`, wave: 4, names: [{ name: "Ana", slot: 0 }], savedAt: "", expiresAt: "" };
    expect(savedRunTitle(row)).toBe(`Random city ${code} · Wave 4 · Ana`);
    expect(isOldCity(row)).toBe(false);
    expect(isOldCity({ district: `random:${cityCode(citySeed, CITY_GENERATOR_VERSION + 1)}` })).toBe(true);
    expect(isOldCity({ district: "downtown" })).toBe(false);
  });

  it("Delete posts the run id with the device token; a failure is said", async () => {
    const tokens = { get: () => "ab".repeat(16) } as never;
    const fetch = vi.fn(async () => new Response("{}", { status: 200 }));
    expect(await deleteSavedRun("run-1", { fetch, url: () => "http://s/saved-runs", tokens })).toBe(true);
    expect(fetch).toHaveBeenCalledWith("http://s/saved-runs/delete", expect.objectContaining({ body: JSON.stringify({ id: "run-1", deviceToken: "ab".repeat(16) }) }));
    expect(await deleteSavedRun("run-1", { fetch: async () => new Response("", { status: 503 }), url: () => "http://s", tokens })).toBe(false);
  });

  it("the refusal texts", () => {
    expect(cityErrorText("old_version")).toBe("This city is from an older version");
    expect(cityErrorText("no_city")).toBe("There's no city with this code");
    expect(cityErrorText("invalid")).toBe("That isn't a city code");
  });
});
