/**
 * Story 17.5a: what the phone's TV screens say, as data the Preact screens render and the tests read. The SERVER
 * decides every outcome (`net/tvLinkStore.ts`); this only holds the words and two small formatters.
 */
import { TV_CODE_LENGTH, type TvListEntry } from "@topdown/shared";
import type { TvLinkError } from "../net/tvLinkStore";
import type { UiScreen } from "./uiState";

export const TV_TEXT = {
  question: (name: string) => `Play as ${name} on this TV?`,
  tvLine: (label: string) => `TV: ${label}`,
  remember: "Remember me on this TV",
  rememberOff: "Off: this TV forgets you after 12 hours.",
  rememberOn: "On: it stays signed in until you remove it in TVs.",
  yes: "Yes",
  no: "No",
  signedIn: "You're in. Look at the TV.",
  close: "Done",
  looking: "Looking for the TV…",
  need: "Log in or save your progress first. Then you can play on the TV as you.",
  codeLabel: "Code shown on the TV",
  codeHint: `${TV_CODE_LENGTH} digits`,
  next: "Next",
  claimQuestion: (supplies: number) => `Take +${supplies} Supplies?`,
  claimLine: (name: string) => `The guest seat's rewards from the game on the TV go to ${name}. Only one player can take them.`,
  take: "Take them",
  noThanks: "No thanks",
  claimed: (supplies: number, name: string) => `+${supplies} Supplies added to ${name}.`,
  enterCode: "Enter a TV code",
  empty: "You're not signed in on any TV.",
  listNote: "Remove signs a TV out at once. A game it is in the middle of still finishes.",
  remove: "Remove",
  loading: "…",
} as const;

/** What the code field keeps of what was typed or pasted: digits only, at most six. */
export const cleanTvCode = (raw: string): string => raw.replace(/\D/g, "").slice(0, TV_CODE_LENGTH);
export const isTvCode = (code: string): boolean => code.length === TV_CODE_LENGTH;

/** The second line of a TV in the list: "Remembered · since 29 Dec" or "Until 30 Dec, 07:30 · since 29 Dec". */
export function tvWhen(tv: Pick<TvListEntry, "createdAt" | "remembered" | "expiresAt">, locale?: string): string {
  const day = (ms: number) => new Date(ms).toLocaleDateString(locale, { day: "numeric", month: "short" });
  const since = `since ${day(tv.createdAt)}`;
  if (tv.remembered || tv.expiresAt === null) return `Remembered · ${since}`;
  const time = new Date(tv.expiresAt).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  return `Until ${day(tv.expiresAt)}, ${time} · ${since}`;
}

/** After a refused lookup: ask to log in (true), or show the error over the code entry (false). */
export const needsAccount = (e: TvLinkError): boolean => e === "need_account" || e === "no_account";

/**
 * Is this a TV screen, or an account form opened from one (Log in, Save my progress, the recovery code)? Those are
 * shown upright too: a phone that just scanned a QR code is held upright, often with rotation locked, and may never
 * play on its own screen. Every other screen keeps "Rotate your phone".
 */
export function inTvFlow(s: UiScreen): boolean {
  if (s.kind !== "account") return false;
  return s.view === "tv" || s.view === "tvs" || inTvFlow(s.back);
}
