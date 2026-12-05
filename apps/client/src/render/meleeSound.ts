import type { SfxName } from "../audio/placeholderSfx";
import { meleeHitSfxFor, swingSfxFor } from "./weaponLook";

/**
 * Story 9.10 (AC 1): my Machete / Fire Axe swing waits for this frame's hits: a swing that hit plays the hit recording
 * alone (the Machete's hit clip already contains its swing), a miss plays the swing. Other melee (the Chainsaw) sounds
 * at once as before. Pure: the caller feeds the frame's events and flushes once after them.
 * Online my swing is the local cosmetic event and my server `zombie.hit` comes RTT later (review M1), so the caller
 * also passes a predicted hit (a mirror zombie in the swing's arc): either one makes it the hit sound.
 */
export class MeleeSoundGate {
  private pending = "";
  private hit = false;

  constructor(private readonly play: (name: SfxName) => void) {}

  /** My swing (`melee.swung` from me); `predictedHit`: a zombie is in its arc on the drawn world. */
  swung(weapon: string, predictedHit = false): void {
    if (meleeHitSfxFor(weapon) !== null) {
      this.flush(); // two swings in one frame: the first sounds now
      this.pending = weapon;
      this.hit = predictedHit;
      return;
    }
    const sfx = swingSfxFor(weapon);
    if (sfx) this.play(sfx);
  }

  /** A `zombie.hit`: marks my waiting swing as a hit when it is mine with that weapon. */
  hitBy(sourceId: string | null | undefined, localId: string, weapon: string): void {
    if (this.pending !== "" && sourceId === localId && weapon === this.pending) this.hit = true;
  }

  /** After the frame's events: the hit alone, or the swing. */
  flush(): void {
    if (this.pending === "") return;
    const sfx = this.hit ? meleeHitSfxFor(this.pending) : swingSfxFor(this.pending);
    if (sfx) this.play(sfx);
    this.pending = "";
    this.hit = false;
  }
}
