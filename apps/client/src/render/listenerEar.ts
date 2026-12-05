/**
 * Story 9.10 review M2: where positional cues are heard from. My survivor while alive or downed; the camera (the
 * spectated teammate, the extraction shot, aboard the helicopter) otherwise, so what is on screen is what is heard.
 */
export function earOnMySurvivor(status: string, aboard: boolean, shotActive: boolean): boolean {
  return status !== "out" && !aboard && !shotActive;
}
