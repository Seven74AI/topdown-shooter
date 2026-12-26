import { useEffect, useState } from "preact/hooks";
import { PROGRESSION, VOTE_EXTRACT, VOTE_STAY } from "@topdown/shared";
import { lobbyStore } from "../net/lobbyStore";
import { SCREEN_PLAYER_ID } from "../net/session";
import { SLOT_COLOR_CSS } from "../render/playerColors";
import { voteStore, type VoteView } from "./voteModel";

/**
 * Story 6.11 (look EX1, architecture › UI "EvacVote"): the evacuation vote over the live game while
 * the run is in phase "vote". Title, a green EXTRACT and a red STAY button (140 × 56 px, bottom
 * centre, under the thumbs), the ring timer between them (drawn from the server's ticks, F4), and the
 * slot-coloured chips above that fill with each player's choice (Story 8.12: downed, out and held
 * seats dimmed and marked "not voting"; my buttons disabled while I'm down or out).
 * After everyone voted: "EXTRACT · 3 – 1" for the 1 s beat. The colours are the picked look's UI
 * buttons (green / red), not map danger (the boss-only red rule is about the map, brief 24).
 */
const RING_R = 20;
const RING_C = 2 * Math.PI * RING_R;
const CHIP_TEXT = ["", "⬆ EXT", "✕ STAY"];
/** Story 9.7g (M1 kicker): the line above the title while voting ("EVACUATION · 9 s") and on the result beat. */
export const EVAC_KICKER = "Evacuation";
export const VOTE_CLOSED = "Vote closed";
/** Story 8.12 (AC 6): a downed, out or held player's chip. */
export const NOT_VOTING = "not voting";

/** Story 7.2 (AC 7, S4): what each choice pays in Supplies, from `progression.json › supplies` (the bet, said plainly). */
export function voteStakesLine(s = PROGRESSION.supplies): string {
  return `Extract now: +${s.extract} · Stay: +${s.perEndlessWave} a wave, lost if you wipe`;
}

/** Story 9.7g (P1): the stakes line split so its Supplies amounts ("+100", "+20") show in amber (odd indexes). */
export const stakesParts = (line: string): string[] => line.split(/(\+\d+)/);

export function EvacVote() {
  const [v, setV] = useState<VoteView>(voteStore.get());
  useEffect(() => voteStore.subscribe(setV), []);
  if (!v.open) return null;
  const done = v.result !== "";
  const tv = lobbyStore.joinedInfo()?.playerId === SCREEN_PLAYER_ID; // Story 16.6: the phones vote, the TV shows it
  return (
    <div class="evac" role="dialog" aria-labelledby="evac-title" data-testid="evac-vote">
      {/* Story 9.7g (P1 + M1 plate banner): a kicker, the title (amber on the result beat), one line, an amber foot. */}
      <div class="evac__head">
        <p class="evac__kicker">{done ? VOTE_CLOSED : `${EVAC_KICKER} · ${v.secondsLeft} s`}</p>
        <h2 id="evac-title" class={`evac__title${done ? " evac__title--done" : ""}`}>{done ? v.result : "EVAC IS HERE"}</h2>
        <p class="evac__sub">{done ? (v.result.startsWith("STAY") ? "Fight on: endless waves" : "Get to the helicopter") : "Extract now, or stay and fight on (endless)?"}</p>
      </div>
      <div class="evac__bottom">
        <div class="evac__chips">
          {v.chips.map((c) => (
            <span
              key={c.slot}
              class={`evac__chip${c.vote ? " evac__chip--in" : ""}${c.dimmed ? " evac__chip--dim" : ""}${c.mine ? " evac__chip--mine" : ""}`}
              style={{ "--slot": SLOT_COLOR_CSS[c.slot] }} // Story 9.7g: the slot colour is the chip plate's edge (CSS)
              data-vote={c.vote}
            >
              {c.dimmed ? (c.mine ? "You" : NOT_VOTING) : c.vote ? CHIP_TEXT[c.vote] : c.mine ? "You" : "…"}
            </span>
          ))}
        </div>
        {/* Story 7.2 (AC 7, build-time choice 7.2 B3): above the buttons, so the tested button rects never move. */}
        <p class="evac__stakes" data-testid="evac-stakes">
          {stakesParts(voteStakesLine()).map((t, i) => (i % 2 ? <span key={i} class="evac__amt">{t}</span> : t))}
        </p>
        <div class="evac__row">
          {!tv && (
            <button
              type="button"
              class={`evac__btn evac__btn--extract${v.mine === VOTE_EXTRACT ? " evac__btn--on" : ""}`}
              aria-pressed={v.mine === VOTE_EXTRACT}
              disabled={!v.canVote}
              onPointerDown={(e) => {
                e.preventDefault();
                if (v.canVote) voteStore.tap("extract");
              }}
            >
              EXTRACT
            </button>
          )}
          <svg class="evac__ring" width="48" height="48" viewBox="0 0 48 48" aria-label={`${v.secondsLeft} seconds left`}>
            <circle class="evac__ring-face" cx="24" cy="24" r="23" />
            <circle
              cx="24"
              cy="24"
              r={RING_R}
              fill="none"
              stroke="#e8e4da"
              stroke-width="4"
              stroke-dasharray={`${RING_C * v.ringFrac} ${RING_C}`}
              transform="rotate(-90 24 24)"
            />
            <text x="24" y="31" text-anchor="middle" class="evac__secs">
              {v.secondsLeft}
            </text>
          </svg>
          {!tv && (
            <button
              type="button"
              class={`evac__btn evac__btn--stay${v.mine === VOTE_STAY ? " evac__btn--on" : ""}${done && !v.result.startsWith("STAY") ? " evac__btn--lost" : ""}`}
              aria-pressed={v.mine === VOTE_STAY}
              disabled={!v.canVote}
              onPointerDown={(e) => {
                e.preventDefault();
                if (v.canVote) voteStore.tap("stay");
              }}
            >
              STAY
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
