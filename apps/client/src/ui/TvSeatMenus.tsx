import { useEffect, useState } from "preact/hooks";
import { seatName } from "../net/tvChairStore";
import { tvSeats, type TvSeatsSnapshot } from "../net/tvSeats";
import { SLOT_COLOR_CSS } from "../render/playerColors";
import { seatWords } from "./TvScreen";
import { uiStore, type UiScreen } from "./uiState";

/**
 * Story 17.3 (B12): a seat's own menu in a run on the TV, opened with Start / Options (Esc or Space for the keyboard
 * seat). Nothing pauses; only that seat's survivor stands still. Its own tiny focus (▲ ▼, A, B): Story 17.4 replaces it
 * with 17.2's focus system. Nothing here takes the mouse.
 */
export function TvSeatMenus() {
  const [screen, setScreen] = useState<UiScreen>(uiStore.get());
  const [seats, setSeats] = useState<TvSeatsSnapshot>(tvSeats.get());
  useEffect(() => uiStore.subscribe(setScreen), []);
  useEffect(() => tvSeats.subscribe(setSeats), []);
  const open = seats.seats.filter((s) => s.menu >= 0 && s.slot >= 0);
  if (screen.kind !== "playing" || open.length === 0) return null;
  return (
    <div class="tv-seat-menus" data-testid="tv-seat-menus">
      {open.map((s) => {
        const w = seatWords(s.family);
        return (
          <ul key={s.chair} class="tv-seat-menu" style={{ "--seat": SLOT_COLOR_CSS[s.slot] }} role="menu" aria-label={`${seatName(s.chair)} menu`} data-testid="tv-seat-menu" data-slot={s.slot}>
            <li class="tv-seat-menu__who" role="presentation">
              {seatName(s.chair)}
            </li>
            {s.menuItems.map((item, i) => (
              <li key={item} class={`tv-seat-menu__item${i === s.menu ? " tv-seat-menu__item--on" : ""}`} role="menuitem" aria-current={i === s.menu}>
                {item}
              </li>
            ))}
            <li class="tv-seat-menu__keys" role="presentation">
              {w.a}: choose · {w.b}: close
            </li>
          </ul>
        );
      })}
    </div>
  );
}

/** Story 17.3 (B11): Results on the TV: the seats' one button. Nothing without a seat at this computer (a phone goes back as before). */
export function TvResultsHint() {
  const [seats, setSeats] = useState<TvSeatsSnapshot>(tvSeats.get());
  useEffect(() => tvSeats.subscribe(setSeats), []);
  const first = seats.seats.find((s) => s.slot >= 0 && s.state === "in");
  if (!first) return null;
  return (
    <p class="tv-results-hint" data-testid="tv-results-hint">
      {seatWords(first.family).a}: back to lobby
    </p>
  );
}
