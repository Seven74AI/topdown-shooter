import type { SavedRunSummary } from "@topdown/shared";
import { JOIN_ERROR_TEXT } from "../net/joinErrors";
import { isOldCity, savedAgo, savedRunTitle } from "../net/savedRuns";

/** One saved game (Story 8.6 › the start screen; Story 16.8 › a TV room's lobby): what it is, how old, and Resume. */
export function SavedRunRow({ run, disabled, busy, onResume, onDelete, ring }: { run: SavedRunSummary; disabled: boolean; busy: boolean; onResume: () => void; onDelete?: { disabled: boolean; run: () => void }; /** Story 17.4: the TV host seat's controller is on this line. */ ring?: boolean }) {
  const old = isOldCity(run); // Story 11.7: a city from an older generator can't be built again: Resume is off, only Delete works
  return (
    <li class="saved-games__row" data-pad-ring={ring ? "" : undefined}>
      <span class="saved-games__text">
        <span class="saved-games__name">{savedRunTitle(run)}</span>
        <span class="saved-games__ago">{old ? JOIN_ERROR_TEXT.cityTooOld : savedAgo(run.savedAt)}</span>
      </span>
      {old && onDelete ? (
        <button type="button" class="btn btn--small btn--secondary saved-games__delete" disabled={onDelete.disabled} onClick={onDelete.run}>
          Delete
        </button>
      ) : null}
      <button type="button" class="btn saved-games__resume" disabled={disabled || old} onClick={onResume}>
        {busy ? "Resuming…" : "Resume"}
      </button>
    </li>
  );
}
