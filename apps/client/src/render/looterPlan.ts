/**
 * Story 15.3: the Looter's notes, ring and amounts as functions of time, ported from the picked page
 * (`docs/art/new-zombies/src/z/looter.ts › stealUnder … killOver`; metres, seconds). Pure: no Phaser, no allocation.
 */
import { clamp01, ramp } from "./animSample";

export const LOOT = Object.freeze({
  /** A note lying flat (m) and its print. */
  noteL: 0.15,
  noteW: 0.066,
  spotR: 0.02,
  /** A theft: so many notes, each `everyS` after the one before, `flyS` on the way, into the bag's mouth this far ahead of the thief. */
  steal: Object.freeze({ notes: 6, everyS: 0.06, flyS: 0.4, arcM: 0.18, bagM: 0.42 }),
  /** "−$N" over the thief: when it comes (what else it takes until then is in it), how it leaves. */
  taken: Object.freeze({ fromS: 0.63, inS: 0.15, riseFromS: 0.68, riseToS: 1.58, riseM: 0.25, outS: 1.48, endS: 1.88, upM: 0.7 }),
  /** The notes it loses on the way: one every `everyS`, the last six lie there. */
  trail: Object.freeze({ notes: 6, everyS: 0.45, backM: 0.55, rightM: 0.34, leftM: -0.3, alpha: 0.85 }),
  /** The ring that empties: its last `blinkS` it blinks. */
  ring: Object.freeze({ radiusM: 0.82, lineM: 0.05, underAlpha: 0.45, alpha: 0.8, blinkS: 3, blinkHz: 2 }),
  /** It fades out in the last part of its time (AC 5). */
  fadeS: 0.5,
  /** "$N LOST" where it got away (the page ends there: it stays readable, then goes as the other amounts do). */
  lost: Object.freeze({ inS: 0.2, outS: 1.5, endS: 1.85, upM: 0.6 }),
  /** Killed: the bag bursts this far ahead of where it was hit, the notes slide to who gets money back, "+$N" over the bag. */
  back: Object.freeze({ notes: 16, bagM: 0.59, overS: 1.05, endS: 2.4, amountM: 0.44, amountUpM: 0.9, amountInS: 0.45, amountOutS: 1.9, amountEndS: 2.25 }),
});

/** A flat note: where, how it lies, how much of it shows. */
export interface NoteAt {
  x: number;
  y: number;
  rot: number;
  a: number;
}

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Note `i` of a theft `t` s old: from the dead zombie at (kx, ky) into the bag at (bx, by). */
export function stolenNote(i: number, t: number, kx: number, ky: number, bx: number, by: number, o: NoteAt): void {
  const S = LOOT.steal;
  const u = clamp01((t - i * S.everyS) / S.flyS);
  o.x = mix(kx + Math.cos(i * 2.1) * 0.27, bx, u);
  o.y = mix(ky + Math.sin(i * 2.1) * 0.24, by, u) - Math.sin(u * Math.PI) * S.arcM;
  o.rot = i * 1.3 + u * 5;
  o.a = u < 1 ? 1 : 0;
}
export const STOLEN_END_S = LOOT.steal.everyS * (LOOT.steal.notes - 1) + LOOT.steal.flyS;

/** Note `i` out of the bag that burst at (bx, by), `t` s after the kill; `mine`: they slide to me at (mx, my), else they stay and fade. */
export function burstNote(i: number, t: number, bx: number, by: number, mine: boolean, mx: number, my: number, o: NoteAt): void {
  const a = i * 2.4;
  const u = ramp(t, 0.35, 0.65);
  const wait = (i % 5) * 0.07;
  const go = ramp(t, 1.05 + wait, 1.55 + wait);
  const far = 0.6 + (i % 3) * 0.25;
  const x = bx + Math.cos(a) * (0.3 + 0.55 * u * far);
  const y = by + Math.sin(a) * (0.2 + 0.6 * u * far);
  const k = mine ? go : 0;
  o.x = mix(x, mx, k);
  o.y = mix(y, my, k);
  o.rot = a * 2 + k * 6;
  o.a = u * (1 - (mine ? ramp(go, 0.85, 1) : go));
}

/** An amount's alpha: in from `fromS` in `inS`, out from `outS` to `endS`. */
export const amountAlpha = (t: number, fromS: number, inS: number, outS: number, endS: number): number => ramp(t, fromS, fromS + inS) * (1 - ramp(t, outS, endS));

/** The ring's alpha with `leftS` to go. */
export function ringShown(leftS: number): number {
  const R = LOOT.ring;
  return leftS < R.blinkS ? 0.65 + 0.35 * Math.cos((R.blinkS - leftS) * Math.PI * 2 * R.blinkHz) : R.alpha;
}
/** How much of a Looter with `leftS` to go is still there. */
export const goneFade = (leftS: number): number => clamp01(leftS / LOOT.fadeS);

/** What I got from one dead Looter. */
interface Payback {
  id: number;
  /** The entry of the burst it belongs to (`LooterView`). */
  slot: number;
  sum: number;
  paid: boolean;
}
/**
 * "+$N" once, over the bag (as the page shows it), not also at the wallet: adds up my own share of a dead Looter's bag and what the
 * kill pays me. The economy pays in this order, in one tick: `looter.returned`, every share ("returned"), the killer ("kill"), the
 * helpers ("assist"). `pays`: what this kill can pay (the kill, a building's owner, a helper).
 */
export class LooterPayback {
  private readonly p: Payback = { id: -1, slot: -1, sum: 0, paid: true };
  constructor(private readonly pays: readonly number[]) {}

  open(id: number, slot: number): void {
    this.p.id = id;
    this.p.slot = slot;
    this.p.sum = 0;
    this.p.paid = false;
  }
  /** My `money.earned`: the burst it belongs to, or −1 (another kill's, or nothing of mine was in the bag). */
  mine(reason: string, amount: number): number {
    const p = this.p;
    if (p.slot < 0) return -1;
    if (reason === "returned") p.sum += amount;
    else if (p.paid || p.sum === 0 || (reason !== "kill" && reason !== "assist") || !this.pays.includes(amount)) return -1;
    else {
      p.paid = true;
      p.sum += amount;
    }
    return p.slot;
  }
  /** The frame's events are over. */
  close(): void {
    this.p.slot = -1;
  }
}

/**
 * Seconds a running Looter has left, per zombie slot, on this screen's own clock (clamped frames), kept true by the whole seconds the
 * server tells (`world.looter.left`): when that number changes the time left is exactly it, so a phone that joined late, or slept,
 * is right within a second and then to the tick.
 */
export class LooterClock {
  private readonly left: Float32Array;
  private readonly owner: Int32Array;
  /** The generation seen in a slot before it ran. */
  private readonly before: Int32Array;
  private told = 0;

  constructor(
    capacity: number,
    readonly goneS: number,
  ) {
    this.left = new Float32Array(capacity);
    this.owner = new Int32Array(capacity).fill(-1);
    this.before = new Int32Array(capacity).fill(-1);
  }

  /** The Looter in slot `id` doesn't run (yet). */
  sneaks(id: number, gen: number): void {
    this.before[id] = gen;
    this.owner[id] = -1;
  }
  /** It runs: `told` = the server's whole seconds left (0: it doesn't say). Returns the seconds left. */
  runs(id: number, gen: number, told: number, dtS: number): number {
    if (this.owner[id] !== gen) {
      this.owner[id] = gen;
      this.left[id] = this.before[id] === gen || told <= 0 ? this.goneS : Math.min(this.goneS, told);
    } else {
      this.left[id] = Math.max(0, (this.left[id] as number) - dtS);
      if (told > 0 && this.told > told && Math.abs((this.left[id] as number) - told) > 0.25) this.left[id] = told;
    }
    // back in my view after it ran on out of it: the server knows better
    if (told > 0 && (this.left[id] as number) > told + 0.5) this.left[id] = told;
    return this.left[id] as number;
  }
  /** After the frame's Looters. */
  heard(told: number): void {
    this.told = told;
  }
  /** Seconds left of the Looter of generation `gen` in slot `id`, or −1 when it doesn't run. */
  of(id: number, gen: number): number {
    return this.owner[id] === gen ? (this.left[id] as number) : -1;
  }
}

/**
 * What the Looter on this screen carries (dollars). A bag never gets lighter while its thief lives, and the server's number
 * (`world.looter.bag`) is ahead of the horde drawn here: it is 0 some frames before the Looter dies or gets away on this screen.
 */
export class LooterBag {
  private id = -1;
  private gen = -1;
  private most = 0;

  of(id: number, gen: number, told: number): number {
    if (this.id !== id || this.gen !== gen) {
      this.id = id;
      this.gen = gen;
      this.most = 0;
    }
    if (told > this.most) this.most = told;
    return this.most;
  }
}
