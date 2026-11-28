import { GLOW_LEVEL_K, RAIN_LEVEL_K, type PlayerSettings } from "@topdown/shared";
import { urlOptions } from "../../debug/urlOptions";
import { soloUrlOptions } from "../../debug/soloDevSwitches";
import { getSettings, subscribeSettings } from "../../settings/settings";
import { halfCap as halfCapOf } from "./fxKitCore";

/**
 * Story 9.6 (AC 4): the one place the effects read their quality from.
 * - `fxLow()`: `?fx=low` (Story 4.12, release-safe). It merges the two URL readers the scene used (`urlOptions()` for
 *   online and some views, `soloUrlOptions()` for a solo run's `opts`), so every view agrees. Views read it once, when
 *   they are made for a run.
 * - `halfCap(cap)`: a particle cap, halved under `?fx=low`.
 * - The Story 10.1 settings the effects scale by (`rain`, `glow`, `fog`): read live (`getSettings()` is cached, no
 *   allocation), so a change in the settings screen applies on the next frame without a reload;
 *   `subscribeFxSettings` for a view that rebuilds something on change.
 * There is no generic "effects" setting (not asked for).
 */
export function fxLow(): boolean {
  return urlOptions().lowFx || soloUrlOptions().lowFx;
}

/** `cap`, halved under `?fx=low`. */
export function halfCap(cap: number): number {
  return halfCapOf(cap, fxLow());
}

/** Story 10.1 (B3): rain, splashes and ash flakes × 1 / 0.5 / 0. */
export function rainK(): number {
  return RAIN_LEVEL_K[getSettings().rain];
}

/** Story 10.1 (B5): additive light glows × 1 / 0.5 / 0. */
export function glowK(): number {
  return GLOW_LEVEL_K[getSettings().glow];
}

/** Story 10.1 (B4): the fog setting ("full" draws the drifting texture, "plain" does not). */
export function fogSetting(): PlayerSettings["fog"] {
  return getSettings().fog;
}

/** The whole settings object (cached: the same object until something changes; for a view's change key). */
export function fxSettings(): PlayerSettings {
  return getSettings();
}

/** Called with the new settings after every change; returns the unsubscribe function. */
export function subscribeFxSettings(listener: (s: PlayerSettings) => void): () => void {
  return subscribeSettings(listener);
}
