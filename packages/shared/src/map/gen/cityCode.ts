import { CITY_GENERATOR_VERSION, CITY_SEED_COUNT, RANDOM_CITY, generateCity } from "./generateCity";

/**
 * Story 11.7 (FR94): the city code, 5 characters: 4 for the city seed, 1 for the generator version. Digits and
 * capitals without 0/O, 1/I/L, so it can be read aloud and typed on a phone.
 */
export const CITY_CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const CITY_CODE_LENGTH = 5;
const BASE = CITY_CODE_ALPHABET.length;

export function cityCode(citySeed: number, generatorVersion: number = CITY_GENERATOR_VERSION): string {
  let s = "";
  let n = citySeed;
  for (let i = 0; i < CITY_CODE_LENGTH - 1; i++) {
    s = `${CITY_CODE_ALPHABET.charAt(n % BASE)}${s}`;
    n = Math.floor(n / BASE);
  }
  return s + CITY_CODE_ALPHABET.charAt(generatorVersion % BASE);
}

export type ParsedCityCode = { readonly ok: true; readonly citySeed: number } | { readonly ok: false; readonly reason: "invalid" | "old_version" };

/** Reads a typed code (any case, spaces ignored). `old_version`: well formed, from another generator. */
export function parseCityCode(text: string): ParsedCityCode {
  const t = text.replace(/\s+/g, "").toUpperCase();
  if (t.length !== CITY_CODE_LENGTH) return { ok: false, reason: "invalid" };
  let n = 0;
  for (let i = 0; i < CITY_CODE_LENGTH; i++) {
    const d = CITY_CODE_ALPHABET.indexOf(t.charAt(i));
    if (d < 0) return { ok: false, reason: "invalid" };
    if (i < CITY_CODE_LENGTH - 1) n = n * BASE + d;
    else if (d !== CITY_GENERATOR_VERSION % BASE) return { ok: false, reason: "old_version" };
  }
  return n < CITY_SEED_COUNT ? { ok: true, citySeed: n } : { ok: false, reason: "invalid" };
}

/** What saved runs and run stats store as the district of a Random city run (FR88): `random:<code>`. */
export const randomDistrict = (code: string): string => `${RANDOM_CITY}:${code}`;

/** The code inside a `random:<code>` district, or null for any other district. */
export function cityCodeOf(district: string): string | null {
  return district.startsWith(`${RANDOM_CITY}:`) ? district.slice(RANDOM_CITY.length + 1) : null;
}

const PROBE_SEED = 7;
let probe: string | null = null;

/**
 * What a join carries (FR94): this build's generator version and the digest of one fixed city it really generated, so a
 * phone whose generator (or whose maths) differs is told to refresh instead of walking through walls.
 */
export function cityProbe(): string {
  return (probe ??= `${CITY_GENERATOR_VERSION}:${generateCity(PROBE_SEED)?.version ?? "none"}`);
}
