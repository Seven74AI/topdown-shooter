import type { RunStateView } from "@topdown/shared";
import { vibrate } from "../audio/haptics";
import { clientBalance } from "../debug/clientBalance";
import { linkStore } from "../net/linkMonitor";
import type { NetSession } from "../net/session";
import { BOSS_TARGET_BUZZ } from "../render/bossCue";
import { menuStep, playingScreen, uiStore, type MenuAction, type UiRequests, type UiScreen } from "../ui/uiState";
import { ControllerGame, type ControllerScreenState } from "./ControllerGame";
import { ControllerHost } from "./ControllerHost";
import { keepAwake } from "./wakeLock";

/** A longer gap between two frames is a page that was away: its time isn't played after it. */
const MAX_FRAME_S = 0.25;

type Listener = (screen: ControllerScreenState | null) => void;

/**
 * Story 16.3: the run on a phone that is a controller. It takes the place of the Game scene for the online flow
 * (`controllerUi`): started with the run's session, stopped at the lobby or when the room is left. The Game and Hud
 * scenes never start, so no city and no zombies are ever built.
 */
class ControllerRun {
  /** The Phaser loop has nothing to draw meanwhile (`main.ts`; tests: nothing). */
  picture: { sleep(): void; wake(): void } = { sleep: () => {}, wake: () => {} };
  /** Runs started on this page: the Boot scene's title doesn't put the start screen over one. */
  started = 0;
  private host: ControllerHost | null = null;
  private game: ControllerGame | null = null;
  private screen: ControllerScreenState | null = null;
  private readonly listeners = new Set<Listener>();
  private frameId = 0;
  private lastMs = 0;
  private letSleep: () => void = () => {};
  /** The screen moves its stick knobs with it (each frame, no state). */
  onFrame: ((game: ControllerGame) => void) | null = null;

  get active(): boolean {
    return this.host !== null;
  }

  /** The room's state while it runs (a report's seed and wave). */
  get state(): RunStateView | undefined {
    return this.host?.state;
  }

  current(): ControllerGame | null {
    return this.game;
  }

  get(): ControllerScreenState | null {
    return this.screen;
  }

  subscribe(l: Listener): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  /** The host started the run, or my seat came back on a new room (Story 8.1): the same screen with the new session. */
  start(session: NetSession): void {
    this.drop();
    this.started++;
    this.host = new ControllerHost({ session, linkUp: () => linkStore.get().status === "ok", onBossTarget: () => void vibrate(BOSS_TARGET_BUZZ) });
    this.game = new ControllerGame(this.host, clientBalance(), () => this.onMenu("toggle"));
    uiStore.handle("menu", (action) => this.onMenu(action));
    uiStore.handle("leaveRun", () => this.stop());
    uiStore.handle("shop", (action) => this.game?.build.shopAction(action));
    document.documentElement.style.setProperty("--hud-gear-row", "0px"); // a solo run's HUD before this may have moved the held chips
    this.letSleep = keepAwake();
    this.picture.sleep();
    this.lastMs = performance.now();
    this.frameId = requestAnimationFrame(this.frame);
    if (session.room.state?.phase !== "results") uiStore.set(playingScreen(true));
    this.publish(null);
  }

  /** The run is over on this phone; whoever ended it has set the next screen. */
  stop(): void {
    if (!this.host) return;
    this.drop();
    this.picture.wake();
    this.publish(null);
  }

  private drop(): void {
    if (!this.host) return;
    cancelAnimationFrame(this.frameId);
    uiStore.handle("menu", undefined);
    uiStore.handle("leaveRun", undefined);
    uiStore.handle("shop", undefined);
    this.letSleep();
    this.game?.dispose();
    const host = this.host;
    this.host = null;
    this.game = null;
    host.dispose(); // leaves the room if this phone is still in it with this session
  }

  private readonly frame = (nowMs: number): void => {
    const game = this.game;
    if (!game) return;
    this.frameId = requestAnimationFrame(this.frame);
    const dtS = Math.min(MAX_FRAME_S, Math.max(0, (nowMs - this.lastMs) / 1000));
    this.lastMs = nowMs;
    const ui = uiStore.get();
    if (ui.kind !== "playing") {
      this.letSleep(); // Results: the phone may sleep again
      game.closeVote();
      game.build.closePages();
      return;
    }
    const next = game.frame(nowMs, dtS, ui.menu !== "closed", linkStore.get().status === "ok");
    if (next) this.publish(next);
    this.onFrame?.(game);
  };

  /** `GameScene.onMenu`, without the game: ☰ and the in-run menu's buttons. */
  private onMenu(action: MenuAction): void {
    const ui = uiStore.get();
    if (ui.kind !== "playing" || !this.host) return;
    const next = menuStep(ui.menu, action);
    if (next === "left") {
      this.stop();
      uiStore.set({ kind: "start" });
      return;
    }
    if (next !== ui.menu) uiStore.set({ kind: "playing", menu: next, online: ui.online });
  }

  private publish(screen: ControllerScreenState | null): void {
    this.screen = screen;
    for (const l of this.listeners) l(screen);
  }
}

export const controllerRun = new ControllerRun();

interface OnlineUi {
  set(screen: UiScreen): void;
  request<K extends keyof UiRequests>(name: K, ...args: Parameters<UiRequests[K]>): void;
}

/**
 * The online flow's screens on a player's phone: `isController()` (known from `run.joined` on) sends a run to the
 * controller instead of the Game scene. In every other room the flow is what it was.
 */
export function controllerUi(ui: OnlineUi, isController: () => boolean, run: Pick<ControllerRun, "start" | "stop" | "active"> = controllerRun): OnlineUi {
  return {
    // the dawn plays over the map, and that is on the TV: here the card comes at once
    set: (screen) => ui.set(screen.kind === "results" && isController() ? { ...screen, dawnEndsAtMs: 0 } : screen),
    request: (name, ...args) => {
      if (name === "startOnline" && isController()) return run.start(args[0] as NetSession);
      if (name === "backToLobby" && run.active) return run.stop();
      ui.request(name, ...args);
    },
  };
}
