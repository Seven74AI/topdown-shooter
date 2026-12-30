import { useEffect, useState } from "preact/hooks";
import { PAD } from "../input/gamepads";
import { padPrompt } from "../input/padPrompts";
import { padMenu, type PadMenuState } from "./padMenu";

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

/**
 * Story 17.2: the prompt strip, shown while the controller is the menus' input and a screen is up: A / ✕ Select,
 * B / ○ Back in the controller family's names (17.1's `padPrompts`); on a slider or a switch ◀ ▶ Change; on a text
 * field "Type on the keyboard". Story 17.7: on a phone "Tap the field to type" while its keyboard is not up, and the
 * strip moves to the top left when it would cover the control the ring is on.
 */
export function PadHints() {
  const [s, setS] = useState<PadMenuState>(padMenu().get());
  useEffect(() => padMenu().subscribe(setS), []);
  const items = padHintItems(s);
  if (items.length === 0) return null;
  return (
    <div class={s.hintsTop ? "pad-hints pad-hints--top" : "pad-hints"} data-testid="pad-hints" aria-hidden="true">
      {items.map(([key, text]) => (
        <span key={text}>
          {key && <span class="pad-hints__key">{key}</span>}
          {text}
        </span>
      ))}
    </div>
  );
}
