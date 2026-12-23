/**
 * Story 9.7c (designer pick M1 "Plate banner", 2026-11-29, `docs/art/photoreal-decisions.md` › Page 3): a centre message
 * is one H1 plate with up to three lines — a kicker in steel caps ("STAGE 2 OF 5", "EVENT"), the title (white, or the
 * banner's colour: amber for an event you can use, red for boss danger), and one plain line of what it means. Pure
 * (tests import it); HudScene draws the plate.
 */

import { BRUTE_BANNER } from "../render/bruteCue";

/** How long the centre banner shows, unless it brings its own time. */
export const BANNER_SHOW_MS = 1500;

/** The kicker of an event banner (car alarm, stampede, gas leak, supply drop, power failure, survivor). */
export const EVENT_KICKER = "EVENT";

/**
 * Story 9.7c: one plain line per decay stage, under its name (Evening … Collapse). There was no such text in the game:
 * PROPOSED wording (FR59–FR63), for the designer to approve. Stage 2's is the M1 page's own line.
 */
export const DECAY_STAGE_LINES: readonly string[] = [
  "Dusk falls · the streets are still open",
  "Cars pull into the road · police lines",
  "Car fires and heavy rain · sandbags for cover",
  "Rubble blocks an alley · new ways in",
  "The power is out · stay near the light",
];

/** "STAGE 2 OF 5" for decay stage `stage` (1-based) of `total`. */
export function stageKicker(stage: number, total: number): string {
  return `STAGE ${stage} OF ${total}`;
}

export interface BannerParts {
  kicker: string;
  title: string;
  sub: string;
  /** An event banner (kicker "EVENT"): it gets the amber accent line at its foot. */
  event: boolean;
}

export function newBannerParts(): BannerParts {
  return { kicker: "", title: "", sub: "", event: false };
}

const cap = (s: string): string => (s === "" ? s : s.charAt(0).toUpperCase() + s.slice(1));

/** A stacked second banner that is a title of its own (review L2): the Brute's banner and "{name} is down!". */
function ownTitle(line: string): boolean {
  return line === BRUTE_BANNER || line.endsWith(DOWN_SUFFIX);
}
const DOWN_SUFFIX = " is down!";

/**
 * The plate's lines from the model's banner (built on a change only).
 * - With a kicker and a line (decay stages), the title is the text's last line.
 * - A two-line banner without a kicker: when its second line is a title of its own (the Brute, a teammate down: review
 *   L2), the first line is the kicker ("WAVE 3" over "BRUTE!"); otherwise (the evac banner and its pay line, the boss
 *   enraged line) title + line, the line capitalised.
 * - An event banner (kicker "EVENT") splits at its first " · " ("CAR ALARM · shoot it to set it off" → "CAR ALARM" /
 *   "Shoot it to set it off"). Any other one-line banner is a title as it stands (review L1: a name may hold a "·").
 */
export function bannerParts(text: string, kicker: string, sub: string, out: BannerParts): BannerParts {
  const nl = text.lastIndexOf("\n");
  let title: string;
  let line = sub;
  let kick = kicker;
  if (kicker !== "" && sub !== "") title = nl < 0 ? text : text.slice(nl + 1);
  else if (nl >= 0 && kicker === "") {
    const first = text.indexOf("\n");
    const head = text.slice(0, first);
    const rest = text.slice(first + 1);
    if (ownTitle(rest)) {
      kick = head;
      title = rest;
      line = "";
    } else {
      title = head;
      line = cap(rest.replace(/\n/g, " · "));
    }
  } else {
    const last = nl < 0 ? text : text.slice(nl + 1);
    const dot = kicker === EVENT_KICKER ? last.indexOf(" · ") : -1;
    title = dot > 0 ? last.slice(0, dot) : last;
    line = dot > 0 ? cap(last.slice(dot + 3)) : sub;
  }
  out.kicker = kick.toUpperCase();
  out.title = title.toUpperCase();
  out.sub = line;
  out.event = kicker === EVENT_KICKER;
  return out;
}

/** Story 9.7c: the loot line's two parts — "BAG FOUND" and " · {name}" (mine: "YOU") — from the toast's text. */
export function lootParts(toast: string, mineText: string): [string, string] {
  if (toast === mineText) return ["BAG FOUND", " · YOU"];
  const at = toast.lastIndexOf(" found a bag");
  return ["BAG FOUND", at > 0 ? ` · ${toast.slice(0, at)}` : ""];
}
