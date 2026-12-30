// Story 10.6 (B6, review N2): first, so the report log sees every console line and error from boot on.
import "./debug/clientLogBoot";
import * as Phaser from "phaser";
// The condensed HUD face (asset fixes round 5: the boss warning display; also the boss bar and painted labels).
import "@fontsource/oswald/400.css"; // Story 9.7e: the shop's stat lines and hints (S1)
import "@fontsource/oswald/500.css"; // Story 9.7a: the H1 HUD labels
import "@fontsource/oswald/600.css";
import "@fontsource/oswald/700.css";
import { h, render } from "preact";
import { dpr } from "./display";
import { getSettings } from "./settings/settings";
import { autoQuality } from "./settings/autoQuality"; // Story 10.2-Q3
import { applyResolutionCap, bindResolution, deviceSize as resolutionDeviceSize } from "./settings/resolution"; // Story 10.2-Q2
import { bindBatterySaver, capFrames } from "./settings/batterySaver"; // Story 10.3-Q1
import { clientLog, reportProbes } from "./debug/clientLog";

import { BootScene } from "./scenes/BootScene";
import { GameScene } from "./scenes/GameScene";
import { HudScene } from "./scenes/HudScene";
import { App } from "./ui/App";
import { installPerfProbe } from "./debug/perfProbe";
import { installGraphicsGuard } from "./render/gfx/graphicsGuard";
import { installRoundedTexSelect } from "./render/gfx/texSelectFix";
import { gfxStatus } from "./render/gfx/gfxStatus";
import { textureRegistry } from "./render/gfx/textureRegistry";
import { urlOptions } from "./debug/urlOptions";
import { installAdminGate } from "./debug/adminGate";
import { accountStore } from "./net/accountStore";
import { openTvLink, uiStore } from "./ui/uiState";
import { lobbyStore } from "./net/lobbyStore";
import { JOIN_ERROR_TEXT, needsRefresh } from "./net/joinErrors";
import { isTvPath, parseJoinPath, parseTvLinkPath } from "./net/route";
import { NetSession, type NetRoomLike } from "./net/session";
import { DevThrottle, activeThrottle } from "./net/devThrottle";
import { createOnlinePhaseHandler } from "./net/onlineFlow";
import { clientBalance } from "./debug/clientBalance";
import { activeRun } from "./net/activeRun";
import type { RunConnection } from "./net/connection";
import { isRoomCode, type Result } from "@topdown/shared";
import { RUN_SAVED_TEXT, SERVER_RESTARTING_TEXT, serverNotice } from "./net/serverNotice";
import { seatStore, tvSeatStore } from "./net/seatStore";
import { tvReloadStore } from "./net/tvReloadStore";
import { startSoundUntouched } from "./audio/placeholderSfx";
import { soundWaits } from "./audio/soundWaits";
import { TV_RETRY_MS, TV_TEXT, openTvRoom, tvErrorNote, tvLostNote, tvOnlineUi } from "./net/tvPage";
import type { TvRoomCard } from "./ui/uiState";
import { controllerRun, controllerUi } from "./controller/controllerRun";
import { shareLink } from "./ui/share";
import { linkStore } from "./net/linkMonitor";
import { NET_PROTOCOL_VERSION, RECONNECT, shouldRescueReload } from "@topdown/shared";
import { signalBootLoader } from "./ui/bootLoaderSignal";
import { installHintStore } from "./install/installHint";
import { browserGamepads } from "./input/gamepads";
import { letterAction } from "./input/keyMap";
import { seatIdentity } from "./net/tvSeatIdentity";
import { tvChairStore } from "./net/tvChairStore";
import { SEAT_BTN, tvSeats, type SeatBtn } from "./net/tvSeats";
import { resumeRefusedText } from "./net/lobbyStore";
import { padMenu } from "./ui/padMenu";
import "./ui/overlay.css";

// Story 9.7a (AC 5): start fetching the HUD's Oswald faces now (the start screen shows first), so a run's HUD text is
// drawn in Oswald, not a fallback face; HudScene still waits for them before it measures its reserves.
void Promise.all(["500", "600"].map((wt) => document.fonts?.load(`${wt} 16px Oswald`))).catch(() => undefined);

// Story 10.5 (Q3 = C): keep the browser's install prompt for the Results hint's Install button.
installHintStore.capture(window);

// Story 6.11 re-review 2 (RR2-M1): when the page last became visible (no late dawn right after a freeze).
let lastShownMs = Number.NEGATIVE_INFINITY;
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) lastShownMs = performance.now();
});

// Phaser 4 has no `resolution` option: size the canvas in device pixels
// (capped at MAX_DPR and, Story 10.2, the Resolution setting) and zoom it back down to the CSS viewport.
autoQuality.boot(); // Story 10.2-Q3 B: a remembered device-class result lowers the defaults first
applyResolutionCap(getSettings());
const viewport = (): [number, number] => [window.innerWidth, window.innerHeight];
const deviceSize = (): [number, number] => resolutionDeviceSize(...viewport());

/** Touch pointers Phaser tracks: move stick + aim stick + one HUD button. */
const ACTIVE_TOUCH_POINTERS = 3;

const [width, height] = deviceSize();

// Story 9.23 (item 1): sprites pick their texture unit by rounding, not an exact float test (before any shader compiles)
installRoundedTexSelect(Phaser.Renderer?.WebGL?.ProgramManager?.prototype as Parameters<typeof installRoundedTexSelect>[0]);

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: "game",
  backgroundColor: "#000000",
  width,
  height,
  scale: { mode: Phaser.Scale.NONE, zoom: 1 / dpr() },
  input: { activePointers: ACTIVE_TOUCH_POINTERS },
  scene: [BootScene, GameScene, HudScene],
});

window.addEventListener("resize", () => {
  game.scale.resize(...deviceSize());
  game.scale.setZoom(1 / dpr());
});
bindResolution(game, viewport); // Story 10.2-Q2: a Resolution change re-sizes the canvas at once
// Story 10.3-Q1 A: Battery saver (≤ 30 frames drawn a second). Phaser sets the loop's callback right after READY
// (`Game.start`, same task), so the wrap goes in a microtask, before the first frame.
bindBatterySaver();
game.events.once(Phaser.Core.Events.READY, () => queueMicrotask(() => {
  capFrames(game.loop);
  if (controllerRun.active) controllerRun.picture.sleep();
}));

// Story 16.3: a phone that is a controller draws no picture. (The dev throttle is run by the loop: `?lag` keeps it.)
controllerRun.picture = {
  sleep: () => {
    if (game.isRunning && !activeThrottle.current) game.loop.sleep();
  },
  wake: () => {
    if (game.isRunning) game.loop.wake();
  },
};

// Performance overlay and ?stress timing (Story 1.11): release builds too.
installPerfProbe(game, urlOptions().debug);

// Story 4.13: survive a lost WebGL context (Android app switch): redraw every generated texture on
// restore; a reload notice if it never comes back; a message when there is no WebGL at all.
installGraphicsGuard(game, () => lobbyStore.current() !== null);

// Story 10.6 (AC 3): what a report reads about the run and the graphics (only when a report is made).
reportProbes.run = () => {
  const screen = uiStore.get();
  if (screen.kind === "results") return { seed: screen.seed, wave: screen.wave };
  if (screen.kind !== "playing") return null;
  const controller = controllerRun.state; // Story 16.3
  if (controller) return { seed: controller.runSeed, wave: controller.wave };
  const scene = game.scene.getScene("Game") as GameScene | null;
  const world = scene?.reportWorld();
  return scene && world ? { seed: scene.runSeed, wave: world.waves.number } : null;
};
let rendererName: string | undefined | null = null;
reportProbes.renderer = () => {
  if (rendererName !== null) return rendererName;
  try {
    const gl = (game.renderer as { gl?: WebGLRenderingContext }).gl;
    const ext = gl?.getExtension("WEBGL_debug_renderer_info");
    const r = gl ? gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) : undefined;
    rendererName = typeof r === "string" ? r.slice(0, 200) : undefined;
  } catch {
    rendererName = undefined;
  }
  return rendererName;
};
clientLog.note("boot", { protocol: NET_PROTOCOL_VERSION, mode: import.meta.env.MODE });

// Online lobby (Stories 2.1/2.3): networking stays in net/, the scenes don't know about it. The SDK
// is loaded on the first Create game or Join, so solo play doesn't download it.
type Connection = typeof import("./net/connection");

async function connectLazily(go: (c: Connection) => Promise<Result<RunConnection, string>>) {
  let c: Connection;
  try {
    c = await import("./net/connection");
  } catch {
    return; // chunk failed to load (offline)
  }
  return { result: await go(c), connection: c };
}

function enterLobby(go: (c: Connection) => Promise<Result<RunConnection, string>>): void {
  void connectLazily(go).then((r) => {
    if (!r) return uiStore.set({ kind: "start", error: JOIN_ERROR_TEXT.unreachable });
    if (!r.result.ok) return uiStore.set({ kind: "start", error: r.result.error });
    enterRoom(r.result.value, r.connection);
  });
}

/**
 * Follows a joined room (a create, a join, or Story 8.1's recovered seat: a takeover, a remembered
 * seat or a reload's reconnect). A recovered room in a run phase starts the Game scene with a new
 * session (the late-scene-start path; a running Game scene restarts onto it).
 */
function enterRoom(room: RunConnection, c: Connection, tv: TvRoomCard | null = null): void {
  {
    lobbyStore.attach(room, {
      watch: c.watchLobby,
      fight: throttled(room),
      // Story 8.1 (AC 6): the takeover by guest token, with the name this seat joined with.
      screen: tv !== null, // Story 16.2
      rejoin: () => (tv ? c.rejoinTv(room.roomId) : c.rejoinGame(room.roomId, seatStore.load()?.name ?? lobbyStore.myName() ?? "")),
      onRecovered: (next) => {
        room.reconnection.enabled = false; // the old room stops retrying; the new one has the seat
        enterRoom(next, c, tv);
        void room.leave(false); // after the attach (the store follows `next`); never consented: the old session no longer owns the seat, and a consented leave must never free it
      },
      onLost: (reason, serverText) => {
        if (tv) {
          // Story 16.2: the TV page never goes to the start screen: it opens its next room, or says who has the seat
          if (reason === "taken_over") {
            tvSeats.close(); // Story 17.3 (re-review M-a): another tab is the TV now: this tab's seats go, so that tab's can sit
            uiStore.set({ kind: "tv", room: null, note: TV_TEXT.takenOver, button: "here" });
          } else openTv(tvLostNote(reason, serverText)); // (review L2) the seats stay: the same room back keeps chairs and survivors; another room drops them (`tvSeats.watch` → `open`)
          uiStore.request("leaveRun"); // mid-run: stop the Game scene (the Boot scene keeps the TV's screen)
          return;
        }
        if (reason === "taken_over") {
          // Story 8.1 (D5): this seat is open in another tab now.
          uiStore.set({ kind: "start", error: JOIN_ERROR_TEXT.alreadyJoined });
          uiStore.request("leaveRun", JOIN_ERROR_TEXT.alreadyJoined);
          return;
        }
        if (reason === "saved") {
          // Story 8.5 (AC 9): "Run saved. Anyone from this run can resume it for 7 days." with OK; carried ghosts drop with the scene.
          uiStore.set({ kind: "start" });
          uiStore.request("leaveRun");
          serverNotice.show(RUN_SAVED_TEXT);
          return;
        }
        if (reason === "removed") {
          // Story 8.3 (AC 12): "You were removed from this run" with Back to start (the notice dialog); no reconnect.
          uiStore.set({ kind: "start" });
          uiStore.request("leaveRun");
          serverNotice.show(JOIN_ERROR_TEXT.removed);
          return;
        }
        if (reason === "connection_lost") {
          uiStore.set({ kind: "start", error: JOIN_ERROR_TEXT.unreachable });
          uiStore.request("leaveRun", JOIN_ERROR_TEXT.unreachable); // mid-run: stop the Game scene too
          return;
        }
        uiStore.set({ kind: "start" }); // Story 2.2: stop or redeploy, the dialog goes over the start screen
        uiStore.request("leaveRun"); // mid-run: stop the Game scene too
        serverNotice.show(serverText ?? SERVER_RESTARTING_TEXT); // e.g. "The game hit an error, sorry"
      },
      // Lobby → wave → results → lobby → wave … in the same room (Stories 2.4, 2.8).
      onPhase: createOnlinePhaseHandler({
        code: room.roomId,
        state: () => room.state,
        // The host started: a fresh session per run. `run.joined` came long before.
        makeSession: () => {
          const joined = lobbyStore.joinedInfo();
          const inbox = lobbyStore.inbox();
          const fight = lobbyStore.fightRoom(); // the dev throttle around the room when `?lag` is on (2.6)
          if (!joined || !inbox || !fight || lobbyStore.current() !== room) return null;
          // Bound to this room (Story 2.4 review): a late leave of this session never leaves a newer room.
          return new NetSession(fight, joined, () => leaveRoom(room), inbox);
        },
        inbox: () => lobbyStore.inbox(),
        mySlot: () => lobbyStore.joinedInfo()?.slot, // Story 7.2 review N1: the Results "YOU" row
        dawnS: clientBalance().waves.evac.dawnS, // Story 6.11
        pageHidden: () => document.hidden, // re-review 2 (RR2-M1)
        lastShownMs: () => lastShownMs,
        ui: tv ? tvOnlineUi(uiStore, tv) : controllerUi(uiStore, () => lobbyStore.joinedInfo()?.controller === true), // Story 16.3: a phone in a TV room is a controller
      }),
    });
    if (tv) tvSeats.watch(room.roomId, () => room.state); // Story 17.3: this room's controller seats (a reload brings them back)
    uiStore.set(tv ? { kind: "tv", room: tv, note: "", button: "" } : { kind: "lobby", code: room.roomId });
  }
}

// Story 16.2: `/tv`. One attempt at a time; a failed one is tried again by itself (nobody holds a TV's remote).
let tvOpening = false;
let tvRetry: ReturnType<typeof setTimeout> | null = null;
/** Story 16.8: how the last game ended, until the next one is open (the retries and "Try again" keep it). */
let tvNote = "";
function openTv(note = tvNote): void {
  if (tvOpening) return;
  tvNote = note;
  tvOpening = true;
  if (tvRetry !== null) clearTimeout(tvRetry);
  tvRetry = null;
  uiStore.set({ kind: "tv", room: null, note: note || TV_TEXT.opening, button: "" });
  void Promise.all([import("./net/connection"), import("./net/qr")])
    .then(async ([c, { qrPath }]) => {
      // Story 17.3 (ADR-09): each controller seat is one more connection of this page (the SDK came with `c`)
      tvSeats.configure({
        join: c.joinSeat,
        identity: seatIdentity,
        store: tvChairStore,
        cfg: clientBalance().controls.tvSeats,
        pad: clientBalance().controls.pad,
        dawnEndsAtMs: () => {
          const s = uiStore.get();
          return s.kind === "results" ? s.dawnEndsAtMs : 0;
        },
        resumeRefusedText: (m) => resumeRefusedText(m as Parameters<typeof resumeRefusedText>[0]),
      });
      const r = await openTvRoom(tvSeatStore, c);
      if (!r.ok) return r.error;
      tvReloadStore.clear();
      tvNote = "";
      const link = shareLink(r.value.roomId);
      const { path, size } = qrPath(link);
      enterRoom(r.value, c, { code: r.value.roomId, link, qr: path, qrSize: size });
      if (note) uiStore.set({ kind: "tv", room: { code: r.value.roomId, link, qr: path, qrSize: size }, note, button: "" });
      return null;
    })
    .catch(() => JOIN_ERROR_TEXT.unreachable)
    .then((error) => {
      tvOpening = false;
      if (error === null) return;
      const refresh = needsRefresh(error);
      if (refresh && tvReloadStore.take(note)) return location.reload(); // review L6: once; then the button
      uiStore.set({ kind: "tv", room: null, note: tvErrorNote(note, error), button: refresh ? "refresh" : "retry" });
      if (!refresh) tvRetry = setTimeout(() => openTv(), TV_RETRY_MS);
    });
}
uiStore.handle("openTv", () => openTv());

/**
 * Story 8.1 (AC 6, 7): a reload (or the hung-reconnect rescue below) with a seat in sessionStorage
 * goes straight back into it: the SDK token first, then the takeover by guest token. Nothing saved,
 * or the seat is gone: the start screen as usual.
 */
function resumeSavedSeat(): void {
  const seat = seatStore.load();
  if (!seat) return;
  void import("./net/connection")
    .then(async (c) => {
      let removed = false;
      const room =
        (await c.reconnectSeat(seat.token)) ??
        (await c.rejoinGame(seat.roomId, seat.name).then((r) => {
          if (!r.ok && r.reason === "removed") removed = true;
          return r.ok ? r.room : null;
        }));
      if (!room) {
        seatStore.clear();
        if (removed) serverNotice.show(JOIN_ERROR_TEXT.removed); // Story 8.3 review M3: a removed seat reloads into the notice
        return;
      }
      enterRoom(room, c);
    })
    .catch(() => {});
}

// Story 8.1 (AC 7, D6: any browser): a page hidden > 10 s whose reconnect still hasn't opened 5 s
// after it was shown again reloads; `resumeSavedSeat` then takes the seat straight back.
let hiddenAtMs = Number.NEGATIVE_INFINITY;
let hiddenForMs = 0;
document.addEventListener("visibilitychange", () => {
  const now = performance.now();
  if (document.hidden) {
    hiddenAtMs = now;
    return;
  }
  hiddenForMs = Number.isFinite(hiddenAtMs) ? now - hiddenAtMs : 0;
  const shownAt = now;
  if (hiddenForMs <= RECONNECT.hiddenRescueMs) return;
  setTimeout(() => {
    if (document.hidden) return;
    if (shouldRescueReload(hiddenForMs, performance.now() - shownAt, linkStore.get().status === "reconnecting")) location.reload();
  }, RECONNECT.rescueOpenMs);
});

/**
 * `?lag=<rttMs>&jitter=<ms>` (Story 2.6, release builds too; Story 8.8 `&loss=<pct>&stall=<ms>`): the fight reads this room through
 * the dev throttle. It wraps the room at the join, before the RunInbox exists, so pings, event
 * batches, patches and inputs are all delayed alike. Pumped from the game loop (no timers), in the
 * lobby too, until the room is left.
 */
function throttled(room: RunConnection): NetRoomLike {
  const o = urlOptions().throttle;
  if (!o) return room;
  const throttle = new DevThrottle(room, { lagMs: o.rttMs, jitterMs: o.jitterMs, lossPct: o.lossPct, stallMs: o.stallMs });
  activeThrottle.current = throttle; // Story 8.8: the overlay's loss line
  const pump = (): void => throttle.pump(performance.now());
  game.events.on(Phaser.Core.Events.PRE_STEP, pump);
  room.onLeave(() => {
    game.events.off(Phaser.Core.Events.PRE_STEP, pump);
    throttle.close();
    if (activeThrottle.current === throttle) activeThrottle.current = null;
  });
  return throttle;
}

uiStore.handle("createGame", (name) => enterLobby((c) => c.createGame(name)));
uiStore.handle("joinGame", (code, name) => enterLobby((c) => c.joinGame(code, name)));
uiStore.handle("resumeGame", (id, name) => enterLobby((c) => c.resumeGame(id, name))); // Story 8.6
/**
 * Leaves the room for good: the current one, or with `room` only if that is still the current one.
 * A share link is done with once you leave (BASE_URL: "/" on the VPS).
 */
function leaveRoom(room?: RunConnection): void {
  if (room !== undefined && !lobbyStore.leave(room)) return; // a stale session: a newer room stays
  if (room === undefined) lobbyStore.leave();
  activeRun.set(null); // no run of that room is current any more
  history.replaceState(null, "", import.meta.env.BASE_URL);
}

uiStore.handle("lobbyReturn", () => lobbyStore.returnToLobby());
uiStore.handle("leaveLobby", () => {
  leaveRoom();
  // Safety net (2.11 review): if an online Game scene runs behind the lobby screen, stop it too
  // (a request with no handler, the usual case, does nothing).
  uiStore.request("leaveRun");
  uiStore.set({ kind: "start" });
});

signalBootLoader(uiStore); // Story 10.4: "Drawing the city…", then gone at the first screen

const tvPage = isTvPath(location.pathname, import.meta.env.BASE_URL);
if (tvPage) document.documentElement.classList.add("tv-page"); // Story 16.6: the TV's sizes and plates (`overlay.css`)
const ui = document.getElementById("ui");
// A share link `/j/<code>` opens the start screen with the code filled in and the name focused.
const joinCode = parseJoinPath(location.pathname, import.meta.env.BASE_URL);
// A share link whose code can't exist (e.g. a typo, /j/ABCDE) says so instead of guessing a code.
if (joinCode !== null && !isRoomCode(joinCode)) uiStore.set({ kind: "start", error: JOIN_ERROR_TEXT.notFound });
// Story 17.5a: a TV sign-in link `/tv-link/<ticket>` opens "Play as <name> on this TV?" over the start screen.
// (When the first start screen arrives: the boot scene sets it once the city is drawn.)
const tvTicket = parseTvLinkPath(location.pathname, import.meta.env.BASE_URL);
if (tvTicket !== null) {
  const stop = uiStore.subscribe((s) => {
    if (s.kind !== "start") return;
    stop();
    // after this notification is over: the other listeners are still being told about the start screen
    queueMicrotask(() => uiStore.set(openTvLink({ kind: "start" }, tvTicket)));
  });
}
if (ui) render(h(App, { joinCode: joinCode !== null && isRoomCode(joinCode) ? joinCode : null }), ui);
// Story 17.2: the controller in the menus (one focus over the overlay). Not on the TV page: its seats are Stories 17.3 / 17.4.
if (!tvPage) padMenu().start();
if (tvPage) startSoundUntouched(soundWaits.set); // Story 16.6
if (tvPage) {
  // Story 17.3: the TV's controller seats, once per frame in every phase, before the scenes' update (a seat's input
  // moves its survivor in the same frame). The keyboard is one more "controller": Enter = A, Backspace = B, X, Z = Y, Space = Start, the arrows = the d-pad (17.4).
  game.events.on(Phaser.Core.Events.PRE_STEP, (_time: number, deltaMs: number) => tvSeats.frame(performance.now(), deltaMs / 1000, browserGamepads()));
  const SEAT_KEYS: Readonly<Record<string, SeatBtn>> = { Enter: SEAT_BTN.a, NumpadEnter: SEAT_BTN.a, Backspace: SEAT_BTN.b, KeyX: SEAT_BTN.x, Space: SEAT_BTN.start, ArrowUp: SEAT_BTN.up, ArrowDown: SEAT_BTN.down, ArrowLeft: SEAT_BTN.left, ArrowRight: SEAT_BTN.right };
  // Story 17.4 (B12): the keyboard seat's pings: 1 Help, 2 Here, 3 Big one, 4 Ready (the chips' order)
  const PING_KEYS: Readonly<Record<string, number>> = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3 };
  window.addEventListener("keydown", (e) => {
    // review L3: Y is the layout's letter Z, as the desktop game's undo (`letterAction`: AZERTY's Z key walks up)
    const btn = SEAT_KEYS[e.code] ?? (letterAction(e.code, e.key) === "undo" ? SEAT_BTN.y : undefined);
    const ping = PING_KEYS[e.code];
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target instanceof HTMLElement && e.target.closest("button, input, select, textarea, a")) return; // a focused button keeps its own Enter / Space (review L4: and a field its digits)
    if (ping !== undefined) tvSeats.keyPing(ping);
    if (btn === undefined) return;
    if (btn === SEAT_BTN.a && tvSeats.sitKeyboard()) return; // no seat yet: Enter joins (a seat's Enter is its A)
    tvSeats.key(btn);
  });
}
if (tvPage) openTv(tvReloadStore.note()); // Story 16.2: a TV room, or this tab's one after a reload
else resumeSavedSeat(); // Story 8.1: a reload mid-run takes its seat back

if (import.meta.env.DEV) {
  // Dev builds only: Vite replaces import.meta.env.DEV with false in production and drops this
  // block (checked by tools/checks/noCheatsInRelease.test.ts).
  Object.assign(window, { __game: game }); // for automated browser checks (docs/perf/epic-1-stress.md)
  // Story 4.13 browser checks: renderer, lost / restored counts, registry rebuilds.
  Object.assign(window, {
    __gfx: () => ({ line: gfxStatus.line(), rebuilds: textureRegistry.rebuildCount, last: textureRegistry.lastReport, keys: textureRegistry.keys() }),
  });
  void import("./debug/adminTools").then(({ mountAdminTools }) => mountAdminTools(game));
  void import("./debug/memProbe").then(({ installMemProbe }) => installMemProbe(game)); // Story 10.3: `__mem` / `__memRun`
} else {
  // Story 10.11 (AC 3, 7): production builds download the cheat panel only for an admin account (never `__game` /
  // `__gfx`: those stay dev-only above). The chunk is `assets/admin-tools-*` (vite.config.ts).
  installAdminGate(game, accountStore, () => import("./debug/adminTools"));
}
