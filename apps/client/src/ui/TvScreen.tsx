import { useEffect, useState } from "preact/hooks";
import { loadBalance, type SavedRunSummary } from "@topdown/shared";
import { soundWaits } from "../audio/soundWaits";
import { PAD, type PadFamily } from "../input/gamepads";
import { padPrompt } from "../input/padPrompts";
import { TV_TEXT } from "../net/tvPage";
import { lobbyStore, lobbyView, type LobbySnapshot } from "../net/lobbyStore";
import { isOldCity } from "../net/savedRuns";
import { seatSavedRuns } from "../net/tvLinkStore";
import { TV_SEAT_TEXT, tvSeats, type TvSeatView, type TvSeatsSnapshot } from "../net/tvSeats";
import { tvSettingsStore } from "../net/tvSettingsStore";
import { SLOT_COLOR_CSS, SLOT_COLOR_NAMES } from "../render/playerColors";
import { levelButtons } from "./districtModel";
import { pickedDistrict, resumeLine } from "./LobbyScreen";
import { SavedRunRow } from "./SavedRunRow";
import { TvSeatCard } from "./TvSeatCard";
import { uiStore, type UiScreen } from "./uiState";

const BUTTON_TEXT = { retry: "Try again", refresh: "Refresh", here: "Use this screen" } as const;

const LEVELS = loadBalance().waves.difficulty;

/** A seat's buttons in its controller's words (the keyboard: Enter, Backspace, Space). */
export function seatWords(family: PadFamily | "kb"): { a: string; b: string; start: string; y: string } {
  if (family === "kb") return { a: "Enter", b: "Backspace", start: "Space", y: "Y" };
  return { a: padPrompt(family, PAD.a), b: padPrompt(family, PAD.b), start: padPrompt(family, PAD.start), y: padPrompt(family, PAD.y) };
}

/** What a player's row says on the right (Story 17.3: a seat at this computer reads its own button). */
export function rowStatus(ready: boolean, seat: TvSeatView | undefined): string {
  if (seat?.state === "lost") return "Reconnect controller";
  if (ready) return "✓ Ready";
  return seat ? `${seatWords(seat.family).a}: ready` : "Not ready";
}

/** The line under the players: what the host's seat does next, or who is waited for. */
export function startLine(canStart: boolean, players: number, host: TvSeatView | undefined): string {
  if (players === 0) return "";
  if (!host) return canStart ? "The host can start" : "Everyone readies, then the host starts";
  return canStart ? `${seatWords(host.family).start}: start the game` : "Everyone readies, then the host starts";
}

/**
 * Story 17.3 (B15): the host's saved games on the TV, picked with the computer's mouse. Story 17.4 (B11): and with the
 * host seat's controller: Y opens the list, ▲ ▼ and A pick (the ring starts on Close), B closes (`TvSeats.lobbyFrame`).
 * Asked with the HOST SEAT's own identity (Story 17.5b, B17: its account's play-only token, or its guest's;
 * `who` changes when another player or another guest takes the host's chair); the pick goes through that seat's connection.
 */
function TvSavedGames({ lobby, chair, who, seats, y }: { lobby: LobbySnapshot; chair: number; who: string; seats: TvSeatsSnapshot; y: string }) {
  const [mouseOpen, setOpen] = useState(false);
  const open = mouseOpen || seats.savesOpen;
  const [list, setList] = useState<readonly SavedRunSummary[] | null | undefined>(undefined);
  const [busy, setBusy] = useState("");
  useEffect(() => {
    let live = true;
    const token = tvSeats.tokenOf(chair);
    if (token === "") setList(null);
    else
      void seatSavedRuns(token).then((r) => {
        if (live) setList(r.ok ? r.value : null);
      });
    return () => {
      live = false;
    };
  }, [chair, who, open, lobby.resumeWave]);
  useEffect(() => {
    setBusy("");
    if (lobby.resumeWave > 0) setOpen(false);
  }, [lobby.resumeWave]);
  // the controller's list is this one (the same order); gone with the host row
  useEffect(() => {
    tvSeats.setSaves(list ? list.map((r) => (isOldCity(r) ? "" : r.id)) : []); // (an old city's Resume is off: "" is never sent)
  }, [list]);
  useEffect(() => () => tvSeats.setSaves([]), []);
  useEffect(() => {
    if (busy === "") return;
    const id = setTimeout(() => setBusy(""), 5000); // the answer (or the refusal's line) normally comes at once
    return () => clearTimeout(id);
  }, [busy]);
  if (lobby.resumeWave > 0) {
    return (
      <button type="button" class="btn btn--secondary btn--small" data-testid="tv-saves-cancel" onClick={() => tvSeats.resumeSaved("")}>
        Start a new game instead{y !== "" ? ` (${y})` : ""}
      </button>
    );
  }
  if (!list || list.length === 0) return null;
  return (
    <div class="tv__saves">
      <button type="button" class="btn btn--secondary btn--small" aria-expanded={open} data-testid="tv-saves-open" onClick={() => setOpen(!open)}>
        Saved games ({list.length}){y !== "" ? ` · ${y}` : ""}
      </button>
      {open && (
        <ul class="saved-games__list tv-saves tv__saves-list" data-testid="tv-saves">
          {seats.savesOpen && (
            <li class="saved-games__row tv__saves-close" data-pad-ring={seats.savesRing === 0 ? "" : undefined} data-testid="tv-saves-close">
              Close
            </li>
          )}
          {list.map((r, i) => (
            <SavedRunRow
              key={r.id}
              run={r}
              ring={seats.savesOpen && seats.savesRing === i + 1}
              disabled={busy !== ""}
              busy={busy === r.id}
              onResume={() => {
                setBusy(r.id);
                tvSeats.resumeSaved(r.id);
              }}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Story 16.2 (AC 1): the TV page's lobby (`/tv`). Story 17.3: every controller that presses A / ✕ gets a seat (and the
 * keyboard, with Enter); a seat readies with A, leaves with B, and the host's seat starts with Start / Options. No QR
 * code any more: the small game code stays (Story 17.6: a phone that types it is told the TV is played with controllers). Story 17.4: the host's other
 * choices are its seat's too: ◀ ▶ the difficulty, Y the saved games (the computer's mouse still works).
 */
export function TvScreen() {
  const [screen, setScreen] = useState<UiScreen>(uiStore.get());
  const [lobby, setLobby] = useState<LobbySnapshot>(lobbyStore.get());
  useEffect(() => uiStore.subscribe(setScreen), []);
  useEffect(() => lobbyStore.subscribe(setLobby), []);
  const [split, setSplit] = useState(tvSettingsStore.split);
  useEffect(() => tvSettingsStore.subscribe(setSplit), []);
  const [mute, setMute] = useState(soundWaits.get());
  useEffect(() => soundWaits.subscribe(setMute), []);
  const [seats, setSeats] = useState<TvSeatsSnapshot>(tvSeats.get());
  useEffect(() => tvSeats.subscribe(setSeats), []);
  if (screen.kind !== "tv") return null;
  const { room, note, button } = screen;
  const view = lobbyView(lobby, true);
  const seatAt = (slot: number): TvSeatView | undefined => seats.seats.find((s) => s.slot === slot && s.card === null);
  const cards = seats.seats.filter((s) => s.card !== null); // Story 17.5b: seats being opened (who are you?)
  const host = seatAt(lobby.hostSlot);
  const players = lobby.players.length;
  const canStart = players > 0 && lobby.players.every((p) => p.ready);
  const levels = levelButtons(lobby.difficulty, lobby.difficultyOpen, host !== undefined, LEVELS);
  return (
    <div class="menu menu--center tv" role="dialog" aria-label="TV">
      {note && lobby.resumeWave === 0 && (
        <p class="tv__note" role="status">
          {note}
        </p>
      )}
      {mute && (
        <p class="tv__note" role="status" data-testid="tv-sound">
          {TV_TEXT.sound}
        </p>
      )}
      {button !== "" && (
        <button type="button" class="btn" onClick={() => (button === "refresh" ? location.reload() : uiStore.request("openTv"))}>
          {BUTTON_TEXT[button]}
        </button>
      )}
      {room && (
        <div class="tv__room">
          <section class={`tv__join${cards.length > 0 ? " tv__join--cards" : ""}`} aria-label="Join">
            {cards.length > 0 && (
              <ul class="tv__cards" data-testid="tv-cards" data-count={cards.length}>
                {cards.map((s) => (
                  <TvSeatCard key={s.chair} seat={s} />
                ))}
              </ul>
            )}
            <p class="tv__press" data-testid="tv-press">
              Press <b>✕</b> or <b>A</b>
            </p>
            <p class="tv__label">on your controller to join</p>
            {seats.kbFree && (
              <button type="button" class="btn btn--secondary btn--small tv__kb" data-testid="tv-kb-join" onClick={() => tvSeats.sitKeyboard()}>
                Enter: join with the keyboard
              </button>
            )}
            <p class="tv__label tv__codeline">
              Game{" "}
              <span class="tv__code" data-testid="tv-code" aria-label={`Game code ${room.code.split("").join(" ")}`}>
                {room.code}
              </span>
            </p>
          </section>
          <div class="tv__who">
            {lobby.resumeWave > 0 && (
              <p class="tv__resume" data-testid="tv-resume">
                Resuming · {resumeLine(pickedDistrict(lobby), lobby.resumeWave)}
              </p>
            )}
            <ul class="tv__players" aria-label="Players">
              {view.rows.map((p, slot) => {
                const seat = seatAt(slot);
                return (
                  <li key={slot} class={`tv__player${p ? "" : " tv__player--open"}`} data-testid={p ? "tv-player" : undefined} data-seat={seat ? seat.state : undefined}>
                    <span class="tv__colour" style={{ background: p ? SLOT_COLOR_CSS[slot] : "transparent" }} role="img" aria-label={p ? `${SLOT_COLOR_NAMES[slot]} survivor` : "Open"} />
                    <span class="tv__name">
                      {p ? p.name : "Open"}
                      {p && slot === lobby.hostSlot ? <span class="tv__host"> · host</span> : null}
                    </span>
                    <span class={`tv__ready${p?.ready && seat?.state !== "lost" ? " tv__ready--on" : ""}`}>{p ? rowStatus(p.ready, seat) : ""}</span>
                  </li>
                );
              })}
            </ul>
            <p class="tv__start" role="status" data-testid="tv-start">
              {seats.full ? TV_SEAT_TEXT.full : seats.note || startLine(canStart, players, host)}
            </p>
            {host && lobby.phase === "lobby" && (
              <div class="tv__host-row" data-testid="tv-host">
                {lobby.resumeWave === 0 && (
                  <div class="tv__levels" role="group" aria-label="Difficulty" data-testid="tv-levels">
                    <span class="tv__levels-keys" aria-hidden="true">
                      ◀ ▶
                    </span>
                    {levels.map((d) => (
                      <button key={d.level} type="button" class={`btn btn--small ${d.state === "selected" ? "" : "btn--secondary"}`} disabled={!d.pickable && d.state !== "selected"} aria-pressed={d.state === "selected"} title={d.line} onClick={() => tvSeats.pickDifficulty(d.level)}>
                        {d.name}
                      </button>
                    ))}
                  </div>
                )}
                <TvSavedGames lobby={lobby} chair={host.chair} who={`${host.name}:${host.signedIn}:${host.state}`} seats={seats} y={seatWords(host.family).y} />
              </div>
            )}
          </div>
        </div>
      )}
      {room && (
        <button type="button" class="btn btn--secondary btn--small tv__split" data-testid="tv-split" onClick={() => tvSettingsStore.setSplit(split === "diagonal" ? "straight" : "diagonal")}>
          {split === "diagonal" ? "Split screen: slanted lines" : "Split screen: straight lines"}
        </button>
      )}
    </div>
  );
}
