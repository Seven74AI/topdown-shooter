import { writeFileSync } from "node:fs";
import { CITY_GENERATOR_VERSION, generateCity } from "../../packages/shared/src/map/gen/generateCity";

/** Story 11.1: `npm run maps:cities` rewrites the 50-seed digest fixture. Only together with a new CITY_GENERATOR_VERSION. */
const maps: Record<string, string> = {};
for (let i = 0; i < 50; i++) maps[i * 18_401 + 7] = generateCity(i * 18_401 + 7)?.version ?? "none";
writeFileSync(new URL("../../packages/shared/src/map/gen/cityDigests.json", import.meta.url), `${JSON.stringify({ generatorVersion: CITY_GENERATOR_VERSION, maps }, null, 2)}\n`);
