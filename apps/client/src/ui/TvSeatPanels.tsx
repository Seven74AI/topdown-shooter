import { useEffect, useRef, useState } from "preact/hooks";
import { seatName } from "../net/tvChairStore";
import type { PanelRow } from "../net/tvSeatPanel";
import {
  KB_PAD,
  tvSeats,
  type TvSeatView,
  type TvSeatsSnapshot,
} from "../net/tvSeats";
import { SLOT_COLOR_CSS } from "../render/playerColors";
import { seatWords } from "./TvScreen";
import { uiStore, type UiScreen } from "./uiState";

/**
 * Story 17.4 (B1): each seat's own part of the TV in a run: a column over its side of the screen, in the seats' order
 * (the plates' order), in the seat's colour. It holds the seat's panel (its shop, the building it stands by, its menu)
 * or, between waves with nothing open, the seat's line (its money, what it carries, what its buttons do).
 *
 * The panels are driven by each seat's own controller (`tvSeatRun.ts`: 17.2's focus, one per seat); the ring is the
 * row whose key the seat's focus is on. Only the keyboard seat's panel takes the mouse (it is that seat's mouse).
 */
export function TvSeatPanels() {
  const [screen, setScreen] = useState<UiScreen>(uiStore.get());
  const [seats, setSeats] = useState<TvSeatsSnapshot>(tvSeats.get());
  useEffect(() => uiStore.subscribe(setScreen), []);
  useEffect(() => tvSeats.subscribe(setSeats), []);
  const shown = seats.seats.filter(
    (s) =>
      s.slot >= 0 &&
      (s.panel !== null || s.line !== "" || s.hint !== "" || s.money >= 0),
  );
  if (screen.kind !== "playing" || shown.length === 0) return null;
  return (
    <div class="tv-seat-cols" data-testid="tv-seat-panels">
      {shown.map((s) => (
        <div
          key={s.chair}
          class="tv-seat-col"
          style={{
            "--seat": SLOT_COLOR_CSS[s.slot],
            gridColumn: `${s.slot + 1}`,
          }}
          data-slot={s.slot}
        >
          {s.panel ? <SeatPanel seat={s} /> : <SeatLine seat={s} />}
        </div>
      ))}
    </div>
  );
}

function SeatPanel({ seat }: { seat: TvSeatView }) {
  const v = seat.panel;
  const list = useRef<HTMLUListElement>(null);
  // a long list (the shop with every upgrade) keeps the ringed row in sight
  useEffect(() => {
    const on = list.current?.querySelector("[data-pad-ring]");
    if (on instanceof HTMLElement && typeof on.scrollIntoView === "function")
      on.scrollIntoView({ block: "nearest" });
  }, [seat.ring, v]);
  if (!v) return null;
  const w = seatWords(seat.family);
  const kb = seat.pad === KB_PAD;
  let detail = "";
  for (const r of v.rows) if (r.key === seat.ring) detail = r.detail;
  return (
    <section
      class={`tv-seat-panel tv-seat-panel--${v.kind}`}
      role="dialog"
      aria-label={`${seatName(seat.chair)}: ${v.title}`}
      data-testid="tv-seat-panel"
      data-kind={v.kind}
      data-layer={v.layer}
      data-slot={seat.slot}
    >
      <header class="tv-seat-panel__head">
        <span class="tv-seat-panel__title">{v.title}</span>
        {v.wallet >= 0 && (
          <span class="tv-seat-panel__money" data-testid="tv-seat-money">
            ${v.wallet}
          </span>
        )}
      </header>
      <ul ref={list} class="tv-seat-panel__rows" role="menu">
        {v.rows.map((r: PanelRow) => [
          r.head !== "" ? (
            <li
              key={`h:${r.key}`}
              class="tv-seat-panel__sec"
              role="presentation"
            >
              {r.head}
            </li>
          ) : null,
          <li
            key={r.key}
            class={`tv-seat-row${r.tone !== "" ? ` tv-seat-row--${r.tone}` : ""}${r.off ? " tv-seat-row--off" : ""}${kb && !r.off ? " tv-seat-row--mouse" : ""}`}
            role="menuitem"
            aria-disabled={r.off}
            aria-current={r.key === seat.ring}
            data-pad-ring={r.key === seat.ring ? "" : undefined}
            data-key={r.key}
            onClick={
              kb && !r.off ? () => tvSeats.act(seat.chair, r.key) : undefined
            }
          >
            <span class="tv-seat-row__label">{r.label}</span>
            {r.right !== "" && (
              <span class="tv-seat-row__right">{r.right}</span>
            )}
          </li>,
        ])}
      </ul>
      {v.kind !== "menu" && (
        <p class="tv-seat-panel__detail" data-testid="tv-seat-detail">
          {detail}
        </p>
      )}
      {v.kind === "shop" && (
        <p
          class={`tv-seat-panel__status${v.refused ? " tv-seat-panel__status--no" : ""}`}
          role="status"
          data-testid="tv-seat-status"
        >
          {v.status}
        </p>
      )}
      <p class="tv-seat-panel__keys">
        {w.a}: choose · {w.b}: {v.layer === "shop:choose" ? "cancel" : "close"}
      </p>
    </section>
  );
}

/** B16: the seat's line between waves, when no panel is open. */
function SeatLine({ seat }: { seat: TvSeatView }) {
  return (
    <div class="tv-seat-line" data-testid="tv-seat-line" data-slot={seat.slot}>
      <p class="tv-seat-line__top">
        {seat.money >= 0 && (
          <span class="tv-seat-line__money">${seat.money}</span>
        )}
        {seat.line !== "" && (
          <span class="tv-seat-line__text">{seat.line}</span>
        )}
      </p>
      {seat.hint !== "" && <p class="tv-seat-line__hint">{seat.hint}</p>}
    </div>
  );
}

/**
 * Results on the TV (17.3-B11, 17.4-B10): one card per seat at this computer, in the seat's colour, and the seats' one
 * button. Each card keeps one spare line (`tv-results-seat__extra`): Story 17.5b writes the seat's claim code there.
 * Nothing without a seat at this computer (a phone goes back as before).
 */
export function TvResultsSeats() {
  const [seats, setSeats] = useState<TvSeatsSnapshot>(tvSeats.get());
  useEffect(() => tvSeats.subscribe(setSeats), []);
  const here = seats.seats.filter((s) => s.slot >= 0 && s.state === "in");
  const first = here[0];
  if (!first) return null;
  // Story 17.5b: a guest's code to keep its rewards has its own cell per seat (`TvClaims`, above): both rows do not
  // fit at 1280 × 720 with four players, and the cells already name every guest in its colour
  const claims = seats.seats.some(
    (s) => s.claim !== null && s.claim.state !== "making",
  );
  return (
    <div class="tv-results-foot">
      {claims ? null : (
        <ul class="tv-results-seats" data-testid="tv-results-seats">
          {here.map((s) => (
            <li
              key={s.chair}
              class="tv-results-seat"
              style={{ "--seat": SLOT_COLOR_CSS[s.slot] }}
              data-testid="tv-results-seat"
              data-slot={s.slot}
              data-chair={s.chair}
            >
              <span class="tv-results-seat__who">
                {s.name || seatName(s.chair)}
              </span>
              <span
                class="tv-results-seat__extra"
                data-testid="tv-results-extra"
                data-chair={s.chair}
              />
            </li>
          ))}
        </ul>
      )}
      <p class="tv-results-hint" data-testid="tv-results-hint">
        {seatWords(first.family).a}: back to lobby
      </p>
    </div>
  );
}
