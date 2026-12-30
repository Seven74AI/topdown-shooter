import { PAD } from "../input/gamepads";
import { padPrompt } from "../input/padPrompts";
import type { PadMenuState } from "./padMenu";

/*
 * The strip's words (Story 17.2), in a file of their own since Story 17.7's re-review M1b: `ui/padMenu.ts` asks how
 * wide the strip will be before it is drawn (`ui/hintsPlace.ts`), and `PadHints.tsx` imports `padMenu`.
 */

/** Story 17.2: the strip's words. */
export const PAD_HINT_TEXT = {
  select: "Select",
  back: "Back",
  change: "Change",
  type: "Type on the keyboard",
  /** Story 17.7 (B3): on a phone whose keyboard is not up. */
  tap: "Tap the field to type",
} as const;

/** The strip's entries for a state: `[button name, what it does]` ("" name = a plain line). */
export function padHintItems(s: PadMenuState): readonly (readonly [string, string])[] {
  if (!s.active || !s.layer) return [];
  const a = padPrompt(s.family, PAD.a);
  const b = padPrompt(s.family, PAD.b);
  let items: (readonly [string, string])[];
  if (s.kind === "text") items = [["", s.tapToType ? PAD_HINT_TEXT.tap : PAD_HINT_TEXT.type], [b, PAD_HINT_TEXT.back]];
  else if (s.kind === "range" || s.kind === "select") items = [["◀ ▶", PAD_HINT_TEXT.change], [b, PAD_HINT_TEXT.back]];
  else if (s.kind === "switch") items = [["◀ ▶", PAD_HINT_TEXT.change], [a, PAD_HINT_TEXT.select], [b, PAD_HINT_TEXT.back]];
  else items = [[a, PAD_HINT_TEXT.select], [b, PAD_HINT_TEXT.back]];
  // B does nothing while typed text would be lost (review L1): the strip does not promise it (re-review L10)
  if (s.backHeld) items.pop();
  return items;
}
