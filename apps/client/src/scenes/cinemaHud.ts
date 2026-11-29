/** Anything the Phaser camera filter applies to (a Game Object: `willRender` skips it for a camera whose id bit is set). */
export interface CameraFiltered {
  cameraFilter: number;
}

/**
 * Story 12.3 (AC 2): the HUD hides during the extraction's cinematic, except the objects in `keep` (the letterbox, the
 * fade, the debug overlay). Every top-level object of the HUD scene gets the HUD camera's id bit in its `cameraFilter`
 * (Phaser's `camera.ignore`), so whatever each draw method sets visible stays off screen, and objects made later are
 * caught on the next frame; `hide` false clears the bit again. Only that bit is touched. No allocation.
 */
export function filterHud(list: readonly CameraFiltered[], keep: readonly CameraFiltered[], camBit: number, hide: boolean): void {
  for (let i = 0; i < list.length; i++) {
    const o = list[i] as CameraFiltered;
    if (keep.indexOf(o) >= 0) continue;
    o.cameraFilter = hide ? o.cameraFilter | camBit : o.cameraFilter & ~camBit;
  }
}

/**
 * Story 9.7g (designer G3, 2026-11-29): while the evac vote is up (phase "vote", not the extraction that follows) the
 * whole in-play HUD hides except ☰ and the teammates' name tags; it comes back when the vote ends (Stay → endless, or
 * Extract → the extraction, which keeps 6.11 / 12.2's own rules and the cinematic's).
 */
export function voteHidesHud(m: { readonly voting: boolean; readonly extracting: boolean }): boolean {
  return m.voting && !m.extracting;
}

/** Story 12.3 review L1: what a HUD tap does under the cinematic: ☰ still opens the menu (Leave), anything else is dropped. */
export function cinemaTapPasses(cinemaOn: boolean, hitId: string | null): boolean {
  return !cinemaOn || hitId === "menu";
}

/** The bar height in px for `frac` of the screen (whole pixels: no shimmer while it eases). */
export function barPx(frac: number, screenH: number): number {
  return Math.round(Math.max(0, frac) * screenH);
}
