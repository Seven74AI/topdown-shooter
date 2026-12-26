import { useEffect, useState } from "preact/hooks";
import type { SavedRunSummary } from "@topdown/shared";
import { lobbyStore, type LobbySnapshot } from "../net/lobbyStore";
import { loadSavedRuns } from "../net/savedRuns";
import type { Rect } from "./lobbyLayout";
import { SavedRunRow } from "./SavedRunRow";

/** The answer normally comes in well under a second; the server retries for a few. Only a lost one ends here. */
const OPENING_MAX_MS = 10_000;
/** A run given back is on the server's list again a moment later. */
const RELISTED_MS = 1500;

/** The server's list, and the run this phone opened: it is off that list while it is open here. */
export function withOpened(list: readonly SavedRunSummary[] | null | undefined, opened: SavedRunSummary | null): readonly SavedRunSummary[] | null | undefined {
  return !list || opened === null || list.some((r) => r.id === opened.id) ? list : [opened, ...list];
}

export interface TvSaves {
  /** Undefined: not asked yet; null: the save server couldn't answer. */
  readonly list: readonly SavedRunSummary[] | null | undefined;
  /** The run being opened ("" none). */
  readonly opening: string;
  readonly sheet: boolean;
  /** Why the last one can't be opened. */
  readonly note: string;
  toggle(): void;
  resume(id: string): void;
  cancel(): void;
  retry(): void;
}

/** Story 16.8 (AC 7, 8): the saved games of a TV room's host, in the lobby. `active`: this phone is that host's. */
export function useTvSaves(lobby: LobbySnapshot, active: boolean): TvSaves {
  const [list, setList] = useState<readonly SavedRunSummary[] | null | undefined>(undefined);
  const [tries, setTries] = useState(0);
  const [opened, setOpened] = useState<SavedRunSummary | null>(null);
  const [opening, setOpening] = useState("");
  const [sheet, setSheet] = useState(false);
  const [note, setNote] = useState("");
  useEffect(() => {
    if (!active) {
      setSheet(false);
      setOpening("");
      return;
    }
    let live = true;
    void loadSavedRuns().then((l) => {
      if (live) setList(l);
    });
    return () => {
      live = false;
    };
  }, [active, tries]);
  useEffect(() => {
    if (lobby.resumeRefusedSeq === 0) return;
    setOpening("");
    setOpened(null);
    setNote(lobby.resumeRefused);
    setSheet(true); // said where it was tapped
    setTries((n) => n + 1);
  }, [lobby.resumeRefusedSeq]);
  useEffect(() => {
    setOpening("");
    if (lobby.resumeWave > 0) return setSheet(false);
    const id = setTimeout(() => setTries((n) => n + 1), RELISTED_MS);
    return () => clearTimeout(id);
  }, [lobby.resumeWave]);
  useEffect(() => {
    if (lobby.phase === "lobby") return;
    setOpened(null); // it is being played: over, or saved as a newer one, when the lobby is back
    setList(undefined);
  }, [lobby.phase]);
  useEffect(() => {
    if (opening === "") return;
    const id = setTimeout(() => {
      setOpening("");
      lobbyStore.resumeSaved(""); // the server stops too: it must not open by itself later
    }, OPENING_MAX_MS);
    return () => clearTimeout(id);
  }, [opening]);
  return {
    list: withOpened(list, opened),
    opening,
    sheet: sheet && active,
    note,
    toggle: () => {
      setNote("");
      if (!sheet) setTries(tries + 1); // the list as it is now
      setSheet(!sheet);
    },
    resume: (id) => {
      setNote("");
      setOpening(id);
      setOpened(list?.find((r) => r.id === id) ?? opened);
      lobbyStore.resumeSaved(id);
    },
    cancel: () => {
      setOpening("");
      lobbyStore.resumeSaved("");
    },
    retry: () => setTries(tries + 1),
  };
}

/** The sheet over the cards, like the districts'. */
export function TvSavesSheet({ saves, at }: { saves: TvSaves; at: Rect }) {
  if (!saves.sheet) return null;
  return (
    <section class="lobby__panel tv-saves" style={{ left: `${at.x}px`, top: `${at.y}px`, width: `${at.w}px`, height: `${at.h}px` }} aria-label="Saved games" data-testid="tv-saves">
      {saves.note && (
        <p class="tv-saves__note" role="alert">
          {saves.note}
        </p>
      )}
      {saves.list === null ? (
        <p class="saved-games__error" role="status">
          Couldn't load saved games
          <button type="button" class="btn btn--small btn--secondary" onClick={saves.retry}>
            Retry
          </button>
        </p>
      ) : saves.list && saves.list.length === 0 ? (
        <p class="saved-games__error">No saved games</p>
      ) : (
        <ul class="saved-games__list">
          {saves.list?.map((r) => (
            <SavedRunRow key={r.id} run={r} disabled={saves.opening !== ""} busy={saves.opening === r.id} onResume={() => saves.resume(r.id)} />
          ))}
        </ul>
      )}
    </section>
  );
}
