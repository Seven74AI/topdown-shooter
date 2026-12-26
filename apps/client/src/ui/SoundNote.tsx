import { useEffect, useState } from "preact/hooks";
import { soundWaits } from "../audio/soundWaits";
import { TV_TEXT } from "../net/tvPage";
import { uiStore } from "./uiState";

/**
 * Story 16.6 (AC 6, review M1): "Click once for sound" on every TV screen but its lobby, which has its own line (`TvScreen`): a TV
 * reloaded in the middle of a run is silent until a click. Bottom left, where no plate, timer, vote or toast stands.
 */
export function SoundNote() {
  const [waits, setWaits] = useState(soundWaits.get());
  const [inLobby, setInLobby] = useState(uiStore.get().kind === "tv");
  useEffect(() => soundWaits.subscribe(setWaits), []);
  useEffect(() => uiStore.subscribe((s) => setInLobby(s.kind === "tv")), []);
  if (!waits || inLobby) return null;
  return (
    <p class="sound-note" role="status" data-testid="sound-note">
      {TV_TEXT.sound}
    </p>
  );
}
