import { ResultsScreen } from "./ResultsScreen";
import { ControllerScreen } from "./ControllerScreen";
import { EvacVote } from "./EvacVote";
import { InRunMenu } from "./InRunMenu";
import { ShopScreen } from "./ShopScreen";
import { StartScreen } from "./StartScreen";
import { LobbyScreen } from "./LobbyScreen";
import { TvScreen } from "./TvScreen";
import { TvSeatPanels } from "./TvSeatPanels";
import { ProgressScreen } from "./ProgressScreen";
import { AccountScreen } from "./AccountScreen";
import { SurvivorEditor } from "./SurvivorEditor";
import { SettingsScreen } from "./SettingsScreen";
import { RotateOverlay } from "./RotateOverlay";
import { ServerNotice } from "./ServerNotice";
import { ConnectionOverlay } from "./ConnectionOverlay";
import { SoundNote } from "./SoundNote";
import { GfxNotice } from "./GfxNotice";
import { PadHints } from "./PadHints";
import { TuningPanel } from "../debug/TuningPanel";
import { urlOptions } from "../debug/urlOptions";
import { StressResults } from "../debug/StressResults";
import { NetResults } from "../debug/NetResults";

export interface AppProps {
  /** Code from a share link `/j/<code>` (Story 2.3), prefilled on the start screen. */
  joinCode?: string | null;
}

/** Root of the Preact overlay (#ui). Screens decide their own visibility. */
export function App({ joinCode = null }: AppProps) {
  return (
    <>
      <StartScreen joinCode={joinCode} />
      <LobbyScreen />
      <TvScreen />
      <ProgressScreen />
      <AccountScreen />
      <SurvivorEditor />
      <SettingsScreen />
      <ControllerScreen />
      <EvacVote />
      <ResultsScreen />
      <ShopScreen />
      <InRunMenu />
      <TvSeatPanels />
      {urlOptions().tune && <TuningPanel />}
      <StressResults />
      <NetResults />
      <ConnectionOverlay />
      <SoundNote />
      <ServerNotice />
      <GfxNotice />
      <PadHints />
      <RotateOverlay />
    </>
  );
}
