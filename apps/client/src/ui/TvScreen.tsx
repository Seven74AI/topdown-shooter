import { useEffect, useState } from "preact/hooks";
import { soundWaits } from "../audio/soundWaits";
import { TV_TEXT } from "../net/tvPage";
import { lobbyStore, lobbyView, type LobbySnapshot } from "../net/lobbyStore";
import { tvSettingsStore } from "../net/tvSettingsStore";
import { SLOT_COLOR_CSS, SLOT_COLOR_NAMES } from "../render/playerColors";
import { pickedDistrict, resumeLine } from "./LobbyScreen";
import { uiStore, type UiScreen } from "./uiState";

const BUTTON_TEXT = { retry: "Try again", refresh: "Refresh", here: "Use this screen" } as const;

/**
 * Story 16.2 (AC 1): the TV page's lobby (`/tv`): scan the QR code or type the code, and who is in. A plain layout in
 * the menu's style; Story 16.6 designs it. Nothing here is a control of the game: the phones hold them all.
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
  if (screen.kind !== "tv") return null;
  const { room, note, button } = screen;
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
          <section class="tv__join" aria-label="Join">
            <svg class="tv__qr" viewBox={`0 0 ${room.qrSize} ${room.qrSize}`} role="img" aria-label={`QR code: ${room.link}`} shape-rendering="crispEdges" data-testid="tv-qr">
              <rect width={room.qrSize} height={room.qrSize} fill="#fff" />
              <path d={room.qr} fill="#000" />
            </svg>
            <p class="tv__label">Scan with your phone, or enter this code</p>
            <p class="tv__code" data-testid="tv-code" aria-label={`Game code ${room.code.split("").join(" ")}`}>
              {room.code}
            </p>
          </section>
          <div class="tv__who">
            {lobby.resumeWave > 0 && (
              <p class="tv__resume" data-testid="tv-resume">
                Resuming · {resumeLine(pickedDistrict(lobby), lobby.resumeWave)}
              </p>
            )}
            <ul class="tv__players" aria-label="Players">
              {lobbyView(lobby, true).rows.map((p, slot) => (
                <li key={slot} class={`tv__player${p ? "" : " tv__player--open"}`} data-testid={p ? "tv-player" : undefined}>
                  <span class="tv__colour" style={{ background: p ? SLOT_COLOR_CSS[slot] : "transparent" }} role="img" aria-label={p ? `${SLOT_COLOR_NAMES[slot]} survivor` : "Open"} />
                  <span class="tv__name">{p ? p.name : "Open"}</span>
                  <span class={`tv__ready${p?.ready ? " tv__ready--on" : ""}`}>{p ? (p.ready ? "✓ Ready" : "Not ready") : ""}</span>
                </li>
              ))}
            </ul>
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
