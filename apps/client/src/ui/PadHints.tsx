import { useEffect, useState } from "preact/hooks";
import { padHintItems } from "./padHintItems";
import { padMenu, type PadMenuState } from "./padMenu";

export { PAD_HINT_TEXT, padHintItems } from "./padHintItems";

/**
 * Story 17.2: the prompt strip, shown while the controller is the menus' input and a screen is up: A / ✕ Select,
 * B / ○ Back in the controller family's names (17.1's `padPrompts`); on a slider or a switch ◀ ▶ Change; on a text
 * field "Type on the keyboard". Story 17.7: on a phone "Tap the field to type" while its keyboard is not up, and the
 * strip moves to another corner when it would cover a control (`ui/hintsPlace.ts`).
 */
export function PadHints() {
  const [s, setS] = useState<PadMenuState>(padMenu().get());
  useEffect(() => padMenu().subscribe(setS), []);
  const items = padHintItems(s);
  if (items.length === 0) return null;
  return (
    <div class={s.hintsPlace ? `pad-hints pad-hints--${s.hintsPlace}` : "pad-hints"} data-testid="pad-hints" aria-hidden="true">
      {items.map(([key, text]) => (
        <span key={text}>
          {key && <span class="pad-hints__key">{key}</span>}
          {text}
        </span>
      ))}
    </div>
  );
}
