import { ZOMBIE_TYPES, type World, type ZombieTypeId } from "@topdown/shared";
import { TapDetector } from "../input/tapDetector";
import { HUD_BAND_GAP_CSS_PX, layoutHpBar, layoutMoneyLine, hudBandTop, statusLineRect, type HudInsets, type HudRect } from "./hudTopLayout";

/** Story 15.1: what a new zombie's card says (approved 2026-12-24): its name, then what it does and how to beat it. One row per built cast type. */
export const CAST_CARD_TEXT: Readonly<Partial<Record<ZombieTypeId, { readonly name: string; readonly line: string }>>> = {
  screamer: { name: "SCREAMER", line: "Its scream makes the horde run. Kill it first." },
  riot: { name: "RIOT ZOMBIE", line: "Its shield stops bullets. Get round it." },
  sleeper: { name: "SLEEPER", line: "Looks dead. Shoot bodies that twitch." },
  looter: { name: "LOOTER", line: "Steals your cash. Kill it to get it back." },
  stalker: { name: "STALKER", line: "Moves when nobody looks. Keep it in sight." },
  firefighter: { name: "FIREFIGHTER", line: "Fire can't hurt it. Use bullets." },
  lineman: { name: "LINEMAN", line: "Turns off turrets and lights. Kill it far away." },
  grabber: { name: "GRABBER", line: "Holds you still. A friend must kill it." },
  chained: { name: "CHAINED", line: "Two on one line. Kill both together." },
};

/** The phase must have run this long first (as `TWIST_HOLD_MS`: online the "Wave N cleared" banner comes 100-250 ms after the state). */
export const CARD_WAIT_MS = 600;
/** The card's times (`docs/art/15-1-card/page/card.js`): it slides in, stays 6 s, slides out. */
export const CARD_IN_MS = 250;
export const CARD_HOLD_MS = 6000;
export const CARD_OUT_MS = 300;
/** The most one frame adds to the card's time: a hidden tab or a switch to another app doesn't use it up. */
export const CARD_MAX_FRAME_MS = 100;
const CARD_END_MS = CARD_IN_MS + CARD_HOLD_MS + CARD_OUT_MS;

/** The card waits (its time too) under a banner, the menu, the open shop and the open Build panel. */
export const cardBlocked = (m: { readonly buildPanelOpen: boolean }, banner: boolean, menuOpen: boolean, shopOpen: boolean): boolean => banner || menuOpen || shopOpen || m.buildPanelOpen;

/**
 * Story 15.1 (AC 5): when the new zombie's card shows, read from the World every frame (solo, online, a late join, a
 * resumed run and a woken tab alike, no event needed). Once per arrival: in the build phase before it, or in its wave for
 * who missed it. It starts after the other banners, and gives way while `blocked` (`cardBlocked`):
 * its 6 s stop, so everyone gets all of them.
 */
export class CastCue {
  /** The card's zombie (null: no card) and its first wave. */
  type: ZombieTypeId | null = null;
  wave = 0;
  /** How long the card has been on screen (ms). */
  ageMs = 0;
  /** It is drawn this frame. */
  visible = false;
  private phase = "";
  private phaseSinceMs = 0;
  private lastMs = 0;
  private announcedWave = -1;

  update(world: Readonly<World>, blocked: boolean, nowMs: number): void {
    const phase = world.run.phase;
    const dt = Math.min(CARD_MAX_FRAME_MS, Math.max(0, nowMs - this.lastMs));
    this.lastMs = nowMs;
    if (phase !== this.phase) {
      this.phase = phase;
      this.phaseSinceMs = nowMs;
    }
    const coming = phase === "build" || phase === "wave" ? world.cast.coming : 0;
    const type = coming > 0 ? (ZOMBIE_TYPES[coming - 1] ?? null) : null;
    const wave = world.waves.number + (phase === "build" ? 1 : 0);
    if (type === null || (this.type !== null && (this.type !== type || this.wave !== wave))) this.type = null;
    if (this.type !== null) {
      if (!blocked) this.ageMs += dt;
      if (this.ageMs >= CARD_END_MS || (blocked && this.ageMs >= CARD_IN_MS + CARD_HOLD_MS)) this.type = null; // on its way out already: it doesn't come back after the banner
    } else if (type !== null && CAST_CARD_TEXT[type] && this.announcedWave !== wave && !blocked && nowMs - this.phaseSinceMs >= CARD_WAIT_MS) {
      this.type = type;
      this.wave = wave;
      this.announcedWave = wave;
      this.ageMs = 0;
    }
    this.visible = this.type !== null && !blocked;
  }

  /** A tap on the card: it leaves now, from the opacity it has (a tap while it still slides in turns it round). */
  close(): void {
    if (this.type === null) return;
    const here = Math.min(1, this.ageMs / CARD_IN_MS);
    this.ageMs = Math.max(this.ageMs, CARD_IN_MS + CARD_HOLD_MS + (1 - here) * CARD_OUT_MS);
  }

  reset(): void {
    this.type = null;
    this.wave = 0;
    this.ageMs = 0;
    this.visible = false;
    this.phase = "";
    this.phaseSinceMs = 0;
    this.lastMs = 0;
    this.announcedWave = -1;
  }
}

/**
 * A tap on the card, watched beside the sticks and the fire (the touch is never taken from them). Only the primary button
 * or a finger, never through a HUD button, and never the touch that closes the open Build panel.
 */
export class CardTouch {
  private readonly tap = new TapDetector();
  down(id: number, x: number, y: number, nowMs: number, on: { readonly card: boolean; readonly primary: boolean; readonly button: string | null; readonly panelOpen: boolean }): void {
    this.tap.down(id, x, y, nowMs, on.card && on.primary && on.button === null && !on.panelOpen);
  }
  move(id: number, x: number, y: number, slopPx: number): void {
    this.tap.move(id, x, y, slopPx);
  }
  /** True: that was a tap on the card. */
  up(id: number, x: number, y: number, nowMs: number, slopPx: number): boolean {
    return this.tap.up(id, x, y, nowMs, slopPx);
  }
  reset(): void {
    this.tap.reset();
  }
}

/** How much of the card is there `ageMs` in (0–1, eased): its opacity, and its slide down. */
export function cardShown(ageMs: number): number {
  const a = ageMs < CARD_IN_MS ? ageMs / CARD_IN_MS : ageMs > CARD_IN_MS + CARD_HOLD_MS ? 1 - (ageMs - CARD_IN_MS - CARD_HOLD_MS) / CARD_OUT_MS : 1;
  const b = 1 - Math.min(1, Math.max(0, a));
  return 1 - b * b;
}
/** The part of its 6 s still to come (the red line). */
export const cardTimeLeft = (ageMs: number): number => Math.min(1, Math.max(0, 1 - (ageMs - CARD_IN_MS) / CARD_HOLD_MS));

/** The picture (MV-B): 0–9 the walk's pictures, 10–12 the three of its act, played once `ACT_AT_MS` in, then it walks on. */
export const CARD_WALK_FRAMES = 10;
const WALK_PER_S = 0.9;
export const ACT_AT_MS = 1800;
/** How long each act picture shows (ms): the Screamer breathes in, holds, screams; the Riot zombie pulls his shield in, shoves, ducks; the Stalker stops dead. */
const ACT_MS: Readonly<Partial<Record<ZombieTypeId, readonly [number, number, number]>>> = { screamer: [350, 550, 950], riot: [400, 350, 800], sleeper: [250, 350, 700], looter: [200, 200, 300], stalker: [700, 700, 700], firefighter: [200, 100, 400], lineman: [200, 100, 400], grabber: [250, 600, 350], chained: [200, 200, 700], chained_dog: [200, 200, 700] };
/** The act's pictures by key (`newZombieFrames.ts`). */
export const ACT_KEYS: Readonly<Partial<Record<ZombieTypeId, readonly [string, string, string]>>> = { screamer: ["inhale", "warn", "scream"], riot: ["pull", "shove", "brace"], sleeper: ["strike1", "strike2", "strike3"], looter: ["steal1", "steal2", "steal3"], stalker: ["still", "still", "still"], firefighter: ["strike1", "strike3", "strike4"], lineman: ["strike1", "strike3", "strike4"], grabber: ["reach2", "reach5", "snatch3"], chained: ["rage1", "rage2", "rage4"], chained_dog: ["rage1", "rage2", "rage4"] };
export function cardFrame(type: ZombieTypeId, ageMs: number): number {
  const act = ACT_MS[type];
  let t = ageMs - ACT_AT_MS;
  if (act && t >= 0) {
    for (let i = 0; i < act.length; i++) {
      if (t < (act[i] as number)) return CARD_WALK_FRAMES + i;
      t -= act[i] as number;
    }
  }
  return cardWalkFrame(ageMs);
}
/** The walk's picture at that moment (also for an act picture that isn't baked yet). */
export const cardWalkFrame = (ageMs: number): number => Math.floor((((ageMs / 1000) * WALK_PER_S) % 1) * CARD_WALK_FRAMES);

/** The card's sizes (CSS px): its height, the picture's bay, the text column (narrow and wide screens). */
export const CARD_H = 88;
export const CARD_BAY = 88;
const NARROW_W = 700;
const CARD_TEXT_MIN = 150;
export const cardTextMax = (cssW: number): number => (cssW < NARROW_W ? 206 : 226);
export const CARD_TEXT_X = CARD_BAY + 13;
/** The text column's own width inside the card: the red line under it. */
export const cardFootW = (cardW: number): number => cardW - CARD_BAY - 29;

/** The line in one or two rows: after its first sentence when both halves fit (what it does / how to beat it), else by words. */
export function cardLines(line: string, fits: (s: string) => boolean): [string, string] {
  const dot = line.indexOf(". ");
  const a = line.slice(0, dot + 1);
  const b = line.slice(dot + 2);
  if (dot > 0 && fits(a) && fits(b)) return [a, b];
  if (fits(line)) return [line, ""];
  const words = line.split(" ");
  let n = 1;
  while (n < words.length && fits(words.slice(0, n + 1).join(" "))) n++;
  return [words.slice(0, n).join(" "), words.slice(n).join(" ")];
}

const bands: HudRect[] = [0, 1, 2].map(() => ({ x: 0, y: 0, w: 0, h: 0 }));
/**
 * The card's rect (canvas px): centred under the wave plate, pushed down under the status line while that shows
 * (`statusChars` letters) and under the HP and money plates where it would touch them. `tvTop`: a TV's own place for it.
 */
export function layoutCard(width: number, insets: HudInsets, k: number, textW: number, statusChars: number, out: HudRect, tvTop = -1): HudRect {
  const narrow = width / k < NARROW_W;
  out.w = (CARD_BAY + 30) * k + Math.max(CARD_TEXT_MIN * k, textW);
  out.h = CARD_H * k;
  const left = insets.left * k;
  const right = width - insets.right * k;
  out.x = Math.max(left, Math.min(width / 2 - out.w / 2, right - out.w));
  if (tvTop >= 0) {
    out.y = tvTop;
    return out;
  }
  let top = ((narrow ? 55 : 46) + hudBandTop(insets.top)) * k;
  const [hp, money, status] = bands as [HudRect, HudRect, HudRect];
  layoutHpBar(insets, k, hp);
  layoutMoneyLine(insets, k, money);
  statusLineRect(width, insets, k, statusChars, status);
  if (statusChars > 0) top = Math.max(top, status.y + status.h);
  for (let i = 0; i < 2; i++) {
    const r = bands[i] as HudRect;
    if (out.x < r.x + r.w + HUD_BAND_GAP_CSS_PX * k && top < r.y + r.h) top = r.y + r.h + k;
  }
  out.y = top;
  return out;
}
