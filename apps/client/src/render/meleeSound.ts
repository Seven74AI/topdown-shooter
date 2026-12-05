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

/**
 * Story 9.10a: the same rule for teammates' Machete / Fire Axe swings (a swing that hit plays the hit alone), one waiting
 * swing per teammate (fixed slots, no allocation per swing). Their swing and its `zombie.hit` come from the server in the
 * same tick, so they drain in the same frame; `play` gets the swing's place for the positional sound.
 */
export class MateMeleeSounds {
  private readonly ids: string[];
  private readonly weapons: string[];
  private readonly xs: Float64Array;
  private readonly ys: Float64Array;
  private readonly hits: Uint8Array;
  private n = 0;

  constructor(
    capacity: number,
    private readonly play: (name: SfxName, playerId: string, x: number, y: number) => void,
  ) {
    this.ids = new Array<string>(capacity).fill("");
    this.weapons = new Array<string>(capacity).fill("");
    this.xs = new Float64Array(capacity);
    this.ys = new Float64Array(capacity);
    this.hits = new Uint8Array(capacity);
  }

  /** A teammate's `melee.swung` at (x, y). The Chainsaw (no swing sound) plays nothing. */
  swung(playerId: string, weapon: string, x: number, y: number): void {
    if (meleeHitSfxFor(weapon) === null) {
      const sfx = swingSfxFor(weapon);
      if (sfx) this.play(sfx, playerId, x, y);
      return;
    }
    let i = 0;
    while (i < this.n && this.ids[i] !== playerId) i++;
    if (i < this.n) this.sound(i); // their second swing this frame: the first sounds now
    else if (this.n < this.ids.length) this.n++;
    else return; // more swingers than slots: impossible with MAX_PLAYERS slots; skipped
    this.ids[i] = playerId;
    this.weapons[i] = weapon;
    this.xs[i] = x;
    this.ys[i] = y;
    this.hits[i] = 0;
  }

  /** A `zombie.hit`: marks that teammate's waiting swing with that weapon as a hit. */
  hitBy(sourceId: string | null | undefined, weapon: string): void {
    for (let i = 0; i < this.n; i++) if (this.ids[i] === sourceId && this.weapons[i] === weapon) this.hits[i] = 1;
  }

  /** After the frame's events. */
  flush(): void {
    for (let i = 0; i < this.n; i++) this.sound(i);
    this.n = 0;
  }

  private sound(i: number): void {
    const w = this.weapons[i] as string;
    const sfx = this.hits[i] === 1 ? meleeHitSfxFor(w) : swingSfxFor(w);
    if (sfx) this.play(sfx, this.ids[i] as string, this.xs[i] as number, this.ys[i] as number);
  }
}
