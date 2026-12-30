/**
 * Story 17.3 (ADR-09): the seats at the TV's own computer. Each controller that presses A / ✕ on `/tv` (and the
 * keyboard, once) gets a seat: one more room connection opened by this page, joined exactly as a phone controller joins
 * (`connection.ts › joinSeat`), so the server sees a normal player and all its rules (host, Ready, vote, rewards, saves,
 * the 8.1 hold, the takeover by guest token, the 8.2 late join) apply unchanged.
 *
 * This module owns the seats in every phase: who sits where, the lobby's buttons (A ready, B leave, Start), a lost
 * controller (lobby: the seat is freed after a wait; run: the connection is cut so the server holds the survivor, and
 * the controller coming back rejoins by the seat's guest token), the Results' buttons, and a reload. In a run it hands
 * each seat's frame to `tvSeatRun.ts` (inputs, shop, building, Ready, vote, ping, menu, rumble). Story 17.4: the host's
 * seat picks the difficulty (◀ ▶) and a saved game (Y, then ▲ ▼ and A) in the lobby by controller.
 *
 * Phaser-free and SDK-free: the join, the identity and the store are injected (tests use fakes). One caller per frame:
 * `frame(nowMs, dtS, pads)`, before the Game scene's update. The seats' own code makes no object per frame (a carried
 * building's placement step is the game's shared one: see `tvSeatBuild.ts`).
 */
import { C2S, CLOSE_REMOVED, CLOSE_RUN_SAVED, CLOSE_TAKEN_OVER, DIFFICULTIES, MAX_PLAYERS, S2C, type Balance, type RunJoined, type RunStateView } from "@topdown/shared";
import { GamepadReader, MAX_PADS, PAD, type GamepadLike, type PadButton, type PadConfig, type PadFamily, type PadState } from "../input/gamepads";
import { letterAction } from "../input/keyMap";
import { KB_CHAIR, seatName, type SeatAccount, type SeatIdentity, type TvChairStore } from "./tvChairStore";
import { CARD_BTN, SeatCard, SeatClaim, type CardBtn, type CardResult, type CardView, type ClaimView, type SignInDeps } from "./tvSeatCard";
import type { SeatPanelView } from "./tvSeatPanel";
import { SeatRequests } from "./tvSeatRequests";
import { TvSeatRun, type TvRunView } from "./tvSeatRun";

/** The keyboard and mouse as a seat's "controller". */
export const KB_PAD = -1;

/** What a seat needs of its room connection (`RunConnection`; tests pass fakes). */
export interface SeatRoom {
  readonly roomId: string;
  readonly state?: Pick<RunStateView, "tick"> | undefined;
  send(type: string, message?: unknown): void;
  sendBytes(type: number, bytes: Uint8Array): void;
  onMessage(type: string | number, cb: (m: unknown) => void): unknown;
  onLeave(cb: (code: number) => void): unknown;
  leave(consented?: boolean): unknown;
  reconnection?: { enabled: boolean };
}

export type SeatJoinResult = { ok: true; room: SeatRoom } | { ok: false; reason: "seat_kept" | "gone" | "removed" | "network"; message: string };

export interface TvSeatsDeps {
  join(roomId: string, who: SeatIdentity): Promise<SeatJoinResult>;
  /** Who the chair's seat is (`tvSeatIdentity.ts`): its own guest, or the account `as` it signed in to (Story 17.5b). */
  /**
   * `how` "renew": the lobby's guest swap after Results asks; only then may a paid chair get a new guest (review M1).
   * "back": a seat returning to its run; a guest the server no longer knows then joins by its token (re-review RL1).
   */
  identity(chair: number, as?: SeatAccount, how?: "renew" | "back"): Promise<SeatIdentity>;
  /**
   * Story 17.5b: signing in on the TV (`tvLinkStore`). With it a seat opened in the lobby first shows its card (a QR
   * code, the remembered names, B = guest) and a guest seat shows its claim on Results; without it every seat is a
   * guest at once (17.3).
   */
  signIn?: SignInDeps;
  /** Story 17.5b: a wait between two looks at the room (the guest swap after Results). Default `setTimeout`. */
  wait?(ms: number): Promise<void>;
  store: TvChairStore;
  cfg: Balance["controls"]["tvSeats"];
  pad: PadConfig & { readonly menu?: { readonly openGuardMs: number } };
  /** When the Results' dawn ends (`performance.now()` clock; 0 = no Results on screen). */
  dawnEndsAtMs(): number;
  /** Why the host's saved game can't be opened here (`lobbyStore.resumeRefusedText`). */
  resumeRefusedText?(m: unknown): string;
}

/**
 * The seat's buttons, whatever drives it: a controller's A B X Y, Start and d-pad; the keyboard's Enter, Backspace, X,
 * Z, Space and arrows (17.4-B12).
 */
export const SEAT_BTN = { a: 0, b: 1, x: 2, start: 3, up: 4, down: 5, left: 6, right: 7, y: 8 } as const;
export type SeatBtn = (typeof SEAT_BTN)[keyof typeof SEAT_BTN];
const SEAT_CODES: Readonly<Record<string, SeatBtn>> = Object.freeze({ Enter: SEAT_BTN.a, NumpadEnter: SEAT_BTN.a, Backspace: SEAT_BTN.b, Space: SEAT_BTN.start, ArrowUp: SEAT_BTN.up, ArrowDown: SEAT_BTN.down, ArrowLeft: SEAT_BTN.left, ArrowRight: SEAT_BTN.right });
/**
 * The keyboard seat's button of a key press (`code` = the physical key, `key` = the layout's letter), or undefined.
 * X and Y are the keys MARKED X and Y on every layout (re-review RL3, B17: on AZERTY the key marked Z is the walk-up
 * key, so Z cannot be Y there); Z is Y too where it does not walk (`letterAction`, the desktop game's undo).
 */
export function seatKeyOf(code: string, key: string | undefined): SeatBtn | undefined {
  const k = key !== undefined && key.length === 1 ? key.toLowerCase() : "";
  if (k === "x") return SEAT_BTN.x;
  if (k === "y") return SEAT_BTN.y;
  if (Object.prototype.hasOwnProperty.call(SEAT_CODES, code)) return SEAT_CODES[code];
  return letterAction(code, key) === "undo" ? SEAT_BTN.y : undefined;
}
const PAD_OF: readonly PadButton[] = [PAD.a, PAD.b, PAD.x, PAD.start, PAD.up, PAD.down, PAD.left, PAD.right, PAD.y];

/** "card": the seat is open and its card asks who it is; it has not joined the room yet (Story 17.5b, B1). */
export type SeatState = "card" | "joining" | "in" | "lost";

export class Seat {
  room: SeatRoom | null = null;
  /** The room's slot (colour), −1 until `run.joined`. */
  slot = -1;
  state: SeatState = "joining";
  /** A join is on its way (no second one meanwhile). */
  busy = false;
  /** The controller has been gone for this long (s); 0 while it is there. */
  goneS = 0;
  /** Lost: no new try before this. */
  retryAtMs = 0;
  /** In-run menu: the focused line, −1 closed. */
  menu = -1;
  /** In-run menu: "Leave the game" was chosen and is being asked again (review M2). */
  confirm = false;
  /** The plate's prompt in a run ("" none). */
  prompt = "";
  /** Story 17.4: what the seat asks the server for in a run, on its own connection (made with the connection). */
  req: SeatRequests | null = null;
  /** Story 17.4: the seat's panel in a run (its shop, a building, its menu), the ringed row's key, and its line. */
  panel: SeatPanelView | null = null;
  ring = "";
  line = "";
  hint = "";
  /** My money on the seat's line (−1: not shown). */
  money = -1;
  /** Story 17.5b: the seat's card in the lobby (who are you?), until it has joined. */
  card: SeatCard | null = null;
  /** Story 17.5b: the account this seat plays as; null = a guest. */
  account: SeatAccount | null = null;
  /** Story 17.5b: the token the seat joined with (never shown, never logged). */
  token = "";
  name = "";
  /** Story 17.5b: the run this seat's connection is in, and what that run paid this seat (saved Supplies). */
  runId = "";
  paid = 0;
  paidRun = "";
  /** Story 17.5b: a guest's claim on Results. */
  claim: SeatClaim | null = null;
  /** Story 17.5b (B9): this guest's rewards went to an account: it must not play another run as this guest. */
  claimed = false;
  /** Story 17.5b: the left stick's last direction on the card (a held stick moves once). */
  stickDir = 0;
  /** Story 17.5b (B4): the lobby reads none of this seat's buttons before this (it just sat down from its card). */
  guardUntilMs = 0;
  constructor(
    readonly chair: number,
    /** The controller's browser index, or `KB_PAD`. */
    public pad: number,
  ) {}
  get playerId(): string {
    return this.slot >= 0 ? `p${this.slot}` : "";
  }
}

/** What the TV's screens read (a new object on every change). */
export interface TvSeatView {
  readonly chair: number;
  readonly pad: number;
  readonly slot: number;
  readonly state: SeatState;
  /** The prompts' family; the keyboard has its own words. */
  readonly family: PadFamily | "kb";
  /** The seat's panel in a run (null none) and the ringed row's key. */
  readonly panel: SeatPanelView | null;
  readonly ring: string;
  /** The seat's line between waves: what it carries or why not, what its buttons do, its money (−1 hidden). */
  readonly line: string;
  readonly hint: string;
  readonly money: number;
  /** Story 17.5b: the seat's name ("Player 2", or its account's), and whether it is signed in. */
  readonly name: string;
  readonly signedIn: boolean;
  /** Story 17.5b: the card while the seat is being opened (null once it sits). */
  readonly card: CardView | null;
  /** Story 17.5b: a guest seat's claim on Results (null none). */
  readonly claim: ClaimView | null;
}
export interface TvSeatsSnapshot {
  readonly seats: readonly TvSeatView[];
  /** "The game is full" is showing. */
  readonly full: boolean;
  /** The keyboard has no seat yet (the "Enter: join" button shows). */
  readonly kbFree: boolean;
  /** Counts the Results' dawn skips (the Results screen skips when it changes). */
  readonly dawnSkips: number;
  /** Why the last seat could not be opened ("" none). */
  readonly note: string;
  /** The host seat's saved-games list is open by controller, and its ringed line (0 = Close, then the saves). */
  readonly savesOpen: boolean;
  readonly savesRing: number;
}

const EMPTY: TvSeatsSnapshot = { seats: [], full: false, kbFree: true, dawnSkips: 0, note: "", savesOpen: false, savesRing: 0 };
const RETRY_MS = 2000;
/** Schema default of `controls.tvSeats.resultsBackS` (used before `configure`). */
const RESULTS_BACK_S = 3;
const NO_SAVES: readonly string[] = Object.freeze([]);
const LEVEL_MSG = DIFFICULTIES.map((_, level) => Object.freeze({ level }));
/** The left stick counts as ▲ / ▼ on a card from this tilt (as in the seat's menu). */
const CARD_STICK = 0.5;
/** Story 17.5b (B9): how long a guest's old slot is waited for before its new guest joins anyway, and how often it is looked at. */
const SWAP_WAIT_MS = 1500;
const SWAP_LOOK_MS = 50;
const CARD_BTNS: readonly (readonly [SeatBtn, CardBtn])[] = [
  [0, CARD_BTN.a],
  [1, CARD_BTN.b],
  [2, CARD_BTN.x],
  [4, CARD_BTN.up],
  [5, CARD_BTN.down],
];

export const TV_SEAT_TEXT = {
  full: "The game is full",
  failed: "Couldn't open the seat. Press again.",
  resume: "This saved game can't be opened here",
  saveFailed: "Couldn't save the run",
  seatsBusy: "Getting seats ready…",
} as const;

const runPhase = (phase: string | undefined): boolean => phase === "wave" || phase === "build" || phase === "vote" || phase === "extract";

export class TvSeats {
  readonly pads: GamepadReader;
  /** The seats, in the order they sat down. */
  readonly seats: Seat[] = [];
  /** The keyboard seat's pending presses (bit = `SEAT_BTN`). */
  private keys = 0;
  /** The keyboard seat's pending ping (1–4 → 0–3; −1 none). */
  private kbPing = -1;
  /** The host's saved games as the lobby lists them (their ids), and the controller's place in the list. */
  private saves: readonly string[] = NO_SAVES;
  private savesOpen = false;
  /** Review L5: until then the host seat's B does not leave (its saved games just closed under a mashed B). */
  private lobbyBackFromMs = Number.NEGATIVE_INFINITY;
  /** Review H1: the room's last known phase (the edge into the lobby, or out of Results, ends every seat's run). */
  private runPhase: string | undefined = undefined;
  private savesRing = 0;
  private roomId = "";
  private screen: (() => RunStateView | undefined) | null = null;
  private queue: Promise<void> = Promise.resolve();
  private readonly wasThere = new Uint8Array(MAX_PADS);
  private fullUntilMs = 0;
  private note = "";
  private noteUntilMs = 0;
  private dawnSkips = 0;
  private skippedAtMs = -1;
  private resultsAtMs = -1;
  private nowMs = 0;
  private snapshot: TvSeatsSnapshot = EMPTY;
  private readonly listeners = new Set<(s: TvSeatsSnapshot) => void>();
  private dirty = false;
  private run: TvSeatRun | null = null;
  private deps: TvSeatsDeps | null = null;
  private lastPhase: string | undefined = undefined;

  constructor(pad: PadConfig = { moveDeadZone: 0.15, aimDeadZone: 0.15, fireThreshold: 0.35, triggerHold: 0.5 }) {
    this.pads = new GamepadReader(pad);
  }

  /** The TV page starts: what the seats need (the SDK's join comes with the lazily loaded connection chunk). */
  configure(deps: TvSeatsDeps): void {
    this.deps = deps;
    this.pads.setConfig(deps.pad);
  }

  get(): TvSeatsSnapshot {
    return this.snapshot;
  }
  subscribe(l: (s: TvSeatsSnapshot) => void): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  /** The TV has this room now. After a reload of the same room, its seats come back (each once its controller is seen). */
  open(roomId: string, state: () => RunStateView | undefined): void {
    this.drop();
    this.roomId = roomId;
    this.screen = state;
    const saved = this.deps?.store.loadSeats();
    if (saved && saved.roomId === roomId) {
      for (const s of saved.seats) {
        const seat = new Seat(s.chair, s.pad);
        seat.state = "lost";
        seat.account = s.who ?? null; // Story 17.5b (B10): a signed-in seat returns as the same account
        seat.name = s.who?.name ?? seatName(s.chair);
        this.seats.push(seat);
      }
    } else {
      // re-review RL2: the seats of another room, kept for a reload that never came back to it: their sign-ins that
      // were not remembered end here (this TV keeps the token nowhere else)
      for (const s of saved?.seats ?? []) if (s.who && !s.who.remembered) void this.deps?.signIn?.link.forgetProfile(s.who.token);
      this.deps?.store.clearSeats();
    }
    this.dirty = true;
    this.publish();
  }

  /** The TV's screen connection of this room (a new one after its own reconnect keeps the seats). */
  watch(roomId: string, state: () => RunStateView | undefined): void {
    if (roomId === this.roomId) this.screen = state;
    else this.open(roomId, state);
  }

  /** The TV's room is over (lost, saved, replaced): the seats go with it. `leave`: tell the server each seat left. */
  close(leave = false, keepSignIns = false): void {
    this.drop(leave, keepSignIns);
    this.roomId = "";
    this.screen = null;
    this.deps?.store.clearSeats();
    this.dirty = true;
    this.publish();
  }

  private drop(leave = false, keepSignIns = false): void {
    for (const seat of this.seats) {
      const room = seat.room;
      this.unplug(seat);
      this.quiet(seat);
      if (!keepSignIns) this.endSignIn(seat);
      if (room) void room.leave(leave);
    }
    this.seats.length = 0;
    this.keys = 0;
    this.kbPing = -1;
    this.savesOpen = false;
    this.fullUntilMs = this.noteUntilMs = 0;
    this.note = "";
    this.skippedAtMs = this.resultsAtMs = -1;
    this.lastPhase = this.runPhase = undefined;
  }

  /** Story 17.5b: the seat stops asking the server (its card's code, its claim). */
  private quiet(seat: Seat): void {
    seat.card?.dispose();
    seat.card = null;
    seat.claim?.dispose();
    seat.claim = null;
  }

  /**
   * Story 17.5b: the token of the chair's seat ("" none): what its saved games are asked with (`TvScreen`) — the
   * seat's own account or guest. Not in the snapshot: a token is never drawn.
   */
  tokenOf(chair: number): string {
    for (const s of this.seats) if (s.chair === chair) return s.token;
    return "";
  }

  /** Story 17.5b (B7): whether this account (`accountKey`) already has a seat at this TV. */
  private accountSeated(account: string, but: Seat): boolean {
    for (const s of this.seats) if (s !== but && s.account?.account === account) return true;
    return false;
  }

  /** The Game scene runs on the TV: the seats' survivors are driven from here until `detachRun`. */
  attachRun(view: TvRunView): void {
    this.run = new TvSeatRun(view, this.pads, this.deps?.pad.fireThreshold ?? 0.35);
    for (const seat of this.seats) {
      seat.menu = -1;
      seat.confirm = false;
      this.clear(seat); // a new screen: presses from the last one are dropped
    }
    this.dirty = true;
  }
  detachRun(view: TvRunView): void {
    if (this.run?.view !== view) return;
    for (const seat of this.seats) {
      this.run.release(seat);
      this.clear(seat);
      seat.menu = -1;
      seat.confirm = false;
      seat.prompt = "";
    }
    this.run = null;
    this.dirty = true;
  }

  /** A key of the keyboard seat went down (`SEAT_BTN`). */
  key(btn: SeatBtn): void {
    this.keys |= 1 << btn;
  }

  /** The keyboard seat's ping keys (1–4): `kind` 0–3 as the ping chips (17.4-B12). */
  keyPing(kind: number): void {
    this.kbPing = kind;
  }
  takeKbPing(): number {
    const k = this.kbPing;
    this.kbPing = -1;
    return k;
  }

  /** A click on a row of the keyboard seat's panel (the mouse is that seat's; no other seat's panel takes clicks). */
  act(chair: number, key: string): void {
    for (const seat of this.seats) if (seat.chair === chair && seat.pad === KB_PAD && seat.room) this.run?.click(this, seat, key);
  }

  /**
   * The lobby shows these saved games of the host's seat (their ids, in order; "" for one that cannot be opened: its
   * Resume is off, review L5). A changed list puts the ring on Close.
   */
  setSaves(ids: readonly string[]): void {
    const was = this.saves;
    let same = was.length === ids.length;
    for (let i = 0; same && i < ids.length; i++) same = was[i] === ids[i];
    if (same) return;
    this.saves = ids;
    this.savesRing = 0; // a list that changed under the ring: the safe line
    if (ids.length === 0) this.savesOpen = false;
    this.dirty = true;
  }

  /** True once per press of `btn` on the seat's controller (or the keyboard). */
  take(seat: Seat, btn: SeatBtn): boolean {
    if (seat.pad === KB_PAD) {
      const bit = 1 << btn;
      if (!(this.keys & bit)) return false;
      this.keys &= ~bit;
      return true;
    }
    return this.pads.take(seat.pad, PAD_OF[btn] as PadButton);
  }

  /** The seat's controller is there (the keyboard always is). */
  present(seat: Seat): boolean {
    return seat.pad === KB_PAD || (this.pads.states[seat.pad] as PadState).connected;
  }

  /** The seat in this slot, if the TV's own computer drives it. */
  bySlot(slot: number): Seat | null {
    for (const s of this.seats) if (s.slot === slot && s.room !== null) return s;
    return null;
  }

  /** Whether this slot's seat is driven here and its controller is gone (its plate says "Reconnect controller"). */
  localLost(slot: number): boolean {
    for (const s of this.seats) if (s.slot === slot) return s.state === "lost" || s.goneS >= (this.deps?.cfg.lostGraceS ?? 0);
    return false;
  }

  /** The plate's prompt of this slot's seat in a run ("" none, or not a seat of this computer). */
  promptOf(slot: number): string {
    for (const s of this.seats) if (s.slot === slot) return s.prompt;
    return "";
  }

  /** Whether this slot's seat belongs to this computer (in any state). */
  isLocal(slot: number): boolean {
    for (const s of this.seats) if (s.slot === slot) return true;
    return false;
  }

  /** This slot's survivor was hurt (the Game scene's event): its controller rumbles. */
  hurt(playerId: string, nowMs: number): void {
    this.run?.hurt(this.seats, playerId, nowMs);
  }

  /** The keyboard (or a click on its button) asks for a seat. */
  sitKeyboard(): boolean {
    if (this.seats.some((s) => s.pad === KB_PAD)) return false;
    this.sit(KB_PAD);
    return true;
  }

  /** A saved game picked on the TV by mouse: through the host's seat ("" takes the choice back). False: no host seat here. */
  resumeSaved(savedRunId: string): boolean {
    const host = this.hostSeat();
    if (!host?.room) return false;
    host.room.send(C2S.LOBBY_RESUME, { savedRunId });
    return true;
  }

  /** The difficulty picked on the TV by mouse: through the host's seat. */
  pickDifficulty(level: number): boolean {
    const host = this.hostSeat();
    if (!host?.room) return false;
    host.room.send(C2S.LOBBY_DIFFICULTY, { level });
    return true;
  }

  /** The room's host, if it sits at this computer. */
  hostSeat(): Seat | null {
    const hostSlot = this.screen?.()?.hostSlot;
    return hostSlot === undefined ? null : this.bySlot(hostSlot);
  }

  /** The chair (its guest identity) of the host's seat, −1 if the host is not at this computer. */
  hostChair(): number {
    return this.hostSeat()?.chair ?? -1;
  }

  /**
   * One frame, in every phase. `list`: `browserGamepads()`.
   */
  frame(nowMs: number, dtS: number, list: ArrayLike<GamepadLike | null | undefined> | null | undefined): void {
    this.nowMs = nowMs;
    const deps = this.deps;
    this.pads.poll(list);
    if (!deps || this.roomId === "" || !this.screen) return;
    const state = this.screen();
    const phase = state?.phase;
    // controllers without a seat: A / ✕ sits down (the press that makes the browser show the controller counts too)
    for (let i = 0; i < MAX_PADS; i++) {
      const st = this.pads.states[i] as PadState;
      const fresh = st.connected && this.wasThere[i] === 0;
      this.wasThere[i] = st.connected ? 1 : 0;
      if (!st.connected || this.seatOfPad(i)) continue;
      const press = this.pads.take(i, PAD.a) || (fresh && this.pads.isHeld(i, PAD.a));
      this.pads.clearPressed(i); // nothing else pressed before it has a seat acts later
      if (press) this.sit(i);
    }
    if (phase !== undefined && phase !== this.runPhase) {
      // review H1: the run is over (back in the lobby, or Results left for anything else): no seat keeps its shop
      // offer or an untaken answer. Re-review RL2: a frame without a state is not a phase (results → none → lobby)
      if (this.runPhase !== undefined && (phase === "lobby" || this.runPhase === "results")) for (const seat of this.seats) seat.req?.endRun();
      this.runPhase = phase;
    }
    if (phase !== "results") this.skippedAtMs = this.resultsAtMs = -1;
    else if (this.resultsAtMs < 0) this.resultsAtMs = nowMs;
    if (phase !== this.lastPhase) {
      const was = this.lastPhase;
      this.lastPhase = phase;
      if (was === "results") this.resultsOver(phase === "lobby");
    }
    for (let k = this.seats.length - 1; k >= 0; k--) {
      const seat = this.seats[k] as Seat;
      const there = this.present(seat);
      if (seat.card) {
        // Story 17.5b: the seat is open, not in the room yet: its buttons are the card's
        if (!there) seat.goneS += dtS;
        else seat.goneS = 0;
        if (seat.goneS >= deps.cfg.lostGraceS || phase !== "lobby") this.forget(seat); // nothing to keep: no survivor yet
        else this.cardFrame(seat, nowMs);
        continue;
      }
      if (phase === "results" && seat.state === "in") this.claimFrame(seat);
      const wasGone = seat.goneS >= deps.cfg.lostGraceS;
      seat.goneS = there ? 0 : seat.goneS + dtS;
      const gone = seat.goneS >= deps.cfg.lostGraceS;
      if (gone !== wasGone) this.dirty = true;
      if (seat.state === "lost") {
        // no connection: back as soon as the controller is (a reload, a lost controller in a run)
        if (there && !seat.busy && nowMs >= seat.retryAtMs) this.rejoin(seat);
        else if (!there && phase === "lobby" && seat.goneS >= deps.cfg.lobbyFreeS) this.remove(seat, false);
        continue;
      }
      if (seat.state !== "in" || !seat.room) continue;
      if (gone) {
        if (runPhase(phase)) this.cut(seat); // the server holds its survivor (8.1)
        else if (phase === "lobby" && seat.goneS >= deps.cfg.lobbyFreeS) this.remove(seat, true);
        continue;
      }
      if (!there) continue; // inside the grace: nothing is read, nothing is lost
      if (phase === "lobby") this.lobbyFrame(seat, state as RunStateView);
      else if (phase === "results") this.resultsFrame(seat, nowMs);
      else if (this.run && seat.slot >= 0) this.run.seatFrame(this, seat, nowMs, dtS);
      else this.clear(seat);
    }
    if (this.savesOpen && (phase !== "lobby" || !this.hostSeat() || (state?.resumeWave ?? 0) > 0)) {
      this.savesOpen = false; // the list is the host seat's, in the lobby only
      this.dirty = true;
    }
    if (this.fullUntilMs > 0 && nowMs >= this.fullUntilMs) {
      this.fullUntilMs = 0;
      this.dirty = true;
    }
    if (this.noteUntilMs > 0 && nowMs >= this.noteUntilMs) {
      this.noteUntilMs = 0;
      this.note = "";
      this.dirty = true;
    }
    this.publish();
  }

  /** Something the screens show changed (the run part calls it for a menu). */
  touch(): void {
    this.dirty = true;
  }

  /** Leaves the seat for good (B in the lobby, "Leave the game" in a run). */
  leave(seat: Seat): void {
    this.remove(seat, true);
  }

  /** Story 17.5b: one frame of an open seat's card: each press once, the left stick as ▲ ▼, nothing kept for later. */
  private cardFrame(seat: Seat, nowMs: number): void {
    const card = seat.card as SeatCard;
    card.tick(nowMs);
    for (const [btn, to] of CARD_BTNS) if (this.take(seat, btn) && seat.card === card) card.press(to, nowMs);
    if (seat.pad !== KB_PAD) {
      const y = (this.pads.states[seat.pad] as PadState).moveY;
      const dir = y <= -CARD_STICK ? -1 : y >= CARD_STICK ? 1 : 0;
      if (dir !== seat.stickDir) {
        seat.stickDir = dir;
        if (dir !== 0 && seat.card === card) card.press(dir < 0 ? CARD_BTN.up : CARD_BTN.down, nowMs);
      }
    }
    if (this.seats.includes(seat)) this.clear(seat);
  }

  /** Story 17.5b: the card answered: the seat closes, or joins as a guest or as the account. */
  private cardDone(seat: Seat, r: CardResult): void {
    if (!this.seats.includes(seat) || seat.state !== "card") return;
    if (r.kind === "close") return this.forget(seat);
    seat.account = r.kind === "account" ? r.account : null;
    this.dirty = true;
    this.join(seat, true);
  }

  /** Story 17.5b (GU A, B14): on Results a guest seat that this run paid shows its claim (made once per Results). */
  private claimFrame(seat: Seat): void {
    const signIn = this.deps?.signIn;
    if (!signIn || seat.claim || seat.account || seat.claimed || seat.paid <= 0 || seat.paidRun === "" || seat.token === "") return;
    const cfg = this.deps?.cfg;
    seat.claim = new SeatClaim(signIn, { claimRenewals: cfg?.claimRenewals ?? 0 }, seat.token, seat.paidRun, seat.paid, {
      changed: () => this.touch(),
      claimed: () => {
        seat.claimed = true;
        this.deps?.store.markSpent(seat.chair);
      },
    });
    this.dirty = true;
  }

  /**
   * Story 17.5b (B9): the Results are over. Claims stop. Back in the lobby, every guest seat whose run paid it (its
   * chair is "spent") or whose reward was claimed gets a NEW guest for the next run: one after the other, in the order
   * they sat (so the host role, which follows the longest-connected member, ends where it began when all are guests).
   */
  private resultsOver(toLobby: boolean): void {
    const swap: Seat[] = [];
    for (const seat of this.seats) {
      if (seat.claim) {
        seat.claim.dispose();
        seat.claim = null;
        this.dirty = true;
      }
      // review L3: what these Results paid is over with them (a seat that keeps its guest must not show this run's
      // code on the next Results)
      seat.paid = 0;
      seat.paidRun = "";
      if (toLobby && seat.state === "in" && !seat.busy && !seat.account && this.deps && (seat.claimed || this.deps.store.spent(seat.chair))) {
        seat.busy = true;
        swap.push(seat);
      }
    }
    if (swap.length > 0) this.swapGuests(swap);
  }

  /**
   * The guest swap, one seat after the other. Who is left out (they keep their guest; "spent" stays, so the next
   * Results ask again):
   * - review M2: **a guest that still has a saved game** (as another guest it could not open it, nor take its
   *   survivor back). One `seatSavedRuns` call per seat; no answer keeps the guest too;
   * - review M3: **the host's seat, unless every other member of the room is a seat swapping here** (a leave hands
   *   the host role to the longest-connected member that stays: a phone, a signed-in seat, a guest that keeps its
   *   guest). When all swap, the order they sat in ends the role on the first seat again. A host whose reward was
   *   CLAIMED swaps all the same: its guest no longer exists, and it would play on unsaved.
   */
  private swapGuests(list: Seat[]): void {
    const deps = this.deps;
    const roomId = this.roomId;
    if (!deps) return;
    const here = (seat: Seat): boolean => this.roomId === roomId && this.seats.includes(seat) && seat.state === "in" && seat.room !== null;
    this.queue = this.queue
      .then(async () => {
        const go: Seat[] = [];
        for (const seat of list) {
          let keep = !here(seat);
          if (!keep && !seat.claimed && deps.signIn) {
            const r = await deps.signIn.link.seatSavedRuns(seat.token);
            keep = r.ok ? r.value.length > 0 : r.error !== "tv_gone";
            // re-review RL1: a code answered after the Results closed: this guest is the claimer's now, as if claimed
            if (!r.ok && r.error === "tv_gone") seat.claimed = true;
          }
          if (keep) seat.busy = false;
          else go.push(seat);
        }
        const host = this.hostSeat();
        if (host && !host.claimed && go.includes(host) && (this.screen?.()?.players?.size ?? 0) > go.length) {
          host.busy = false;
          go.splice(go.indexOf(host), 1);
        }
        for (const seat of go) {
          try {
            await this.swapGuest(seat, deps, roomId);
          } catch {
            seat.busy = false;
            if (this.roomId === roomId && this.seats.includes(seat) && seat.room === null) this.forget(seat);
          }
        }
      })
      .catch(() => {
        for (const seat of list) seat.busy = false;
      });
  }

  private async swapGuest(seat: Seat, deps: TvSeatsDeps, roomId: string): Promise<void> {
    const wait = deps.wait ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
    const here = (): boolean => this.roomId === roomId && this.seats.includes(seat);
    // re-review RM1: a seat only leaves a LOBBY (in a run its leave would take its survivor away)
    const lobby = (): boolean => this.screen?.()?.phase === "lobby";
    if (!here() || seat.state !== "in" || !seat.room || !lobby()) return void (seat.busy = false);
    const was = seat.token;
    const who = await deps.identity(seat.chair, undefined, "renew");
    if (!here() || seat.state !== "in" || !seat.room || !lobby()) {
      // not swapped after all: the chair's guest is the one that sits there (and is still owed a new one)
      if (who.guestToken !== was && this.seats.includes(seat)) {
        deps.store.setToken(seat.chair, was);
        deps.store.markSpent(seat.chair);
      }
      return void (seat.busy = false);
    }
    if (who.guestToken === seat.token && !seat.claimed) return void (seat.busy = false); // no new guest to be had: it keeps the one it has
    // out as the old guest…
    const old = seat.room;
    const pid = seat.playerId;
    seat.room = null;
    seat.state = "joining";
    seat.slot = -1;
    seat.claimed = false;
    seat.paid = 0;
    this.dirty = true;
    await Promise.race([Promise.resolve(old.leave(true)).catch(() => undefined), wait(SWAP_WAIT_MS)]);
    for (let t = 0; t < SWAP_WAIT_MS && here() && this.screen?.()?.players?.has(pid) === true; t += SWAP_LOOK_MS) await wait(SWAP_LOOK_MS); // …its slot (colour) is free again
    if (!here()) return void (seat.busy = false);
    // …and in as the new one
    const r = await deps.join(roomId, who);
    seat.busy = false;
    if (!here()) {
      if (r.ok) void r.room.leave(true);
      return;
    }
    if (r.ok) return this.attach(seat, r.room, who);
    if (r.message === "run_full") this.sayFull();
    else this.say(TV_SEAT_TEXT.failed);
    this.forget(seat);
  }

  private lobbyFrame(seat: Seat, state: RunStateView): void {
    const room = seat.room as SeatRoom;
    const host = state.hostSlot === seat.slot;
    if (this.nowMs < seat.guardUntilMs) return this.clear(seat);
    if (host && this.savesOpen) {
      // 17.4-B11: the host's saved games have its buttons: ▲ ▼ the line, A opens it (or Close), B and Y close
      const n = this.saves.length + 1;
      let ring = this.savesRing;
      if (this.take(seat, SEAT_BTN.up)) ring = Math.max(0, ring - 1);
      if (this.take(seat, SEAT_BTN.down)) ring = Math.min(n - 1, ring + 1);
      let close = this.take(seat, SEAT_BTN.b) || this.take(seat, SEAT_BTN.y);
      if (this.take(seat, SEAT_BTN.a)) {
        const id = ring > 0 ? this.saves[ring - 1] : undefined;
        if (id === "") {
          // review L5: a game whose Resume is off: nothing is sent, the list stays
        } else {
          if (id !== undefined) room.send(C2S.LOBBY_RESUME, { savedRunId: id });
          close = true;
        }
      }
      if (close) {
        this.savesOpen = false;
        this.lobbyBackFromMs = this.nowMs + (this.deps?.pad.menu?.openGuardMs ?? 0); // a second B of the same mash does not leave the seat
      }
      if (close || ring !== this.savesRing) this.dirty = true;
      this.savesRing = ring;
      this.clear(seat);
      return;
    }
    if (this.take(seat, SEAT_BTN.b)) {
      if (!host || this.nowMs >= this.lobbyBackFromMs) return this.remove(seat, true);
      this.lobbyBackFromMs = this.nowMs + (this.deps?.pad.menu?.openGuardMs ?? 0);
    }
    if (this.take(seat, SEAT_BTN.a)) room.send(C2S.LOBBY_SET_READY, { ready: state.players?.get(seat.playerId)?.ready !== true });
    if (this.take(seat, SEAT_BTN.start) && host) {
      // re-review RM1: not while a seat is on its way in (a new seat, the guest swap after Results): the run would
      // start without it. The press is answered with a note.
      if (this.seats.some((s) => s.busy || s.state === "joining")) this.say(TV_SEAT_TEXT.seatsBusy);
      else room.send(C2S.RUN_START, {});
    }
    if (host) {
      const resumed = (state.resumeWave ?? 0) > 0;
      // 17.4-B11: ◀ ▶ the difficulty (the next one that is open), Y the saved games ("Start a new game instead" while one is picked)
      const dir = (this.take(seat, SEAT_BTN.right) ? 1 : 0) - (this.take(seat, SEAT_BTN.left) ? 1 : 0);
      if (dir !== 0 && !resumed) {
        const mask = state.difficultyOpen ?? 1;
        for (let level = (state.difficulty ?? 0) + dir; level >= 0 && level < LEVEL_MSG.length; level += dir) {
          if (!(mask & (1 << level))) continue;
          room.send(C2S.LOBBY_DIFFICULTY, LEVEL_MSG[level]);
          break;
        }
      }
      if (this.take(seat, SEAT_BTN.y)) {
        if (resumed) room.send(C2S.LOBBY_RESUME, { savedRunId: "" });
        else if (this.saves.length > 0) {
          this.savesOpen = true;
          this.savesRing = 0;
          this.dirty = true;
        }
      }
    }
    this.clear(seat); // 17.1 review L2: nothing else pressed in the lobby (RB, LB, X …) acts on the next screen
  }

  /** Results (B11): A skips the dawn, then A is Back to lobby (for the whole room, as on a phone). */
  private resultsFrame(seat: Seat, nowMs: number): void {
    const a = this.take(seat, SEAT_BTN.a);
    this.clear(seat);
    if (!a) return;
    const dawnEnds = this.deps?.dawnEndsAtMs() ?? 0;
    if (this.skippedAtMs < 0 && nowMs < dawnEnds) {
      this.skippedAtMs = nowMs;
      this.dawnSkips++;
      this.dirty = true;
      return;
    }
    const shownAt = this.skippedAtMs >= 0 ? this.skippedAtMs : Math.max(dawnEnds, this.resultsAtMs);
    if (nowMs - shownAt >= (this.deps?.cfg.resultsBackS ?? RESULTS_BACK_S) * 1000) (seat.room as SeatRoom).send(C2S.LOBBY_RETURN, {});
  }

  /** Drops every pending press of the seat. */
  clear(seat: Seat): void {
    if (seat.pad === KB_PAD) {
      this.keys = 0;
      this.kbPing = -1;
    } else this.pads.clearPressed(seat.pad);
  }

  private seatOfPad(pad: number): Seat | null {
    for (const s of this.seats) if (s.pad === pad) return s;
    return null;
  }

  private sit(pad: number): void {
    const phase = this.screen?.()?.phase;
    // a lost seat first: any controller pressing A takes the lowest one (B7: a re-paired pad often has another index)
    if (pad !== KB_PAD) {
      let lost: Seat | null = null;
      for (const s of this.seats) if (s.pad !== KB_PAD && s.state === "lost" && !this.present(s) && (lost === null || s.chair < lost.chair)) lost = s;
      if (lost) {
        lost.pad = pad;
        lost.goneS = 0;
        this.save();
        this.dirty = true;
        if (!lost.busy) this.rejoin(lost);
        return;
      }
    }
    if (phase !== "lobby" && phase !== "wave" && phase !== "build" && phase !== "vote") return; // no seat opens on Results or in the helicopter
    if (this.seats.length >= MAX_PLAYERS) return this.sayFull();
    let chair = KB_CHAIR;
    if (pad !== KB_PAD) for (chair = 0; chair < MAX_PLAYERS; chair++) if (!this.seats.some((s) => s.chair === chair)) break;
    const seat = new Seat(chair, pad);
    seat.name = seatName(chair);
    this.seats.push(seat);
    this.dirty = true;
    const deps = this.deps;
    if (deps?.signIn && phase === "lobby") {
      // Story 17.5b (B1): in the lobby the seat first asks who it is; it joins once it is somebody. (In a run a new
      // seat is a guest at once, B8: the lobby is not on screen.)
      seat.state = "card";
      this.clear(seat); // the press that opened the seat presses nothing on its card
      if (pad !== KB_PAD) {
        const y = (this.pads.states[pad] as PadState).moveY;
        seat.stickDir = y <= -CARD_STICK ? -1 : y >= CARD_STICK ? 1 : 0; // a stick already held moves nothing
      }
      const cfg = deps.cfg;
      seat.card = new SeatCard(deps.signIn, cfg, { changed: () => this.touch(), done: (r) => this.cardDone(seat, r), taken: (account) => this.accountSeated(account, seat) }, this.nowMs);
      return;
    }
    this.join(seat, true);
  }

  private rejoin(seat: Seat): void {
    this.join(seat, false);
  }

  /** One join at a time, in order (the colours follow the order the seats sat down). */
  private join(seat: Seat, fresh: boolean): void {
    const deps = this.deps;
    const roomId = this.roomId;
    if (!deps || seat.busy) return;
    seat.busy = true;
    this.queue = this.queue
      .then(async () => {
        if (this.roomId !== roomId || !this.seats.includes(seat)) return void (seat.busy = false);
        const who = await deps.identity(seat.chair, seat.account ?? undefined, !fresh && runPhase(this.screen?.()?.phase) ? "back" : undefined);
        if (this.roomId !== roomId || !this.seats.includes(seat)) return void (seat.busy = false);
        // Story 17.5b (B13): a NEW seat whose account was removed from this TV does not sit (a seat returning to its
        // run still joins: the server knows it by its token and lets it finish, 17.5a B6)
        if (fresh && who.gone === true && seat.card) {
          seat.busy = false;
          return this.backToCard(seat, "gone");
        }
        // Story 17.5b (B7): one account, one seat, also when two cards were answered by the same account at once
        if (fresh && seat.account && this.accountSeated(seat.account.account, seat) && seat.card) {
          seat.busy = false;
          return this.backToCard(seat, "already");
        }
        const r = await deps.join(roomId, who);
        seat.busy = false;
        if (this.roomId !== roomId || !this.seats.includes(seat)) {
          if (r.ok) void r.room.leave(true);
          return;
        }
        if (r.ok) return this.attach(seat, r.room, who);
        if (r.message === "run_full") {
          this.sayFull();
          return this.forget(seat);
        }
        // Story 17.5b (B7): the server's own refusal of an account that already plays here (a phone, another TV)
        if (fresh && seat.card && seat.account) return this.backToCard(seat, r.message === "already_joined" ? "already" : "failed");
        // a new seat that could not open goes; a lost one is tried again unless the server says it never can
        if (fresh || r.reason === "gone" || r.reason === "removed") {
          if (fresh && r.reason === "network") this.say(TV_SEAT_TEXT.failed);
          return this.forget(seat);
        }
        seat.retryAtMs = this.nowMs + RETRY_MS;
      })
      .catch(() => {
        seat.busy = false;
        if (fresh) this.forget(seat);
        else seat.retryAtMs = this.nowMs + RETRY_MS;
      });
  }

  /** Story 17.5b: the picked account could not sit: the seat is not somebody yet, its card comes back with a note. */
  private backToCard(seat: Seat, why: "gone" | "already" | "failed"): void {
    // a sign-in that was not remembered is kept nowhere on this TV: its token is of no more use (B10)
    if (seat.account && !seat.account.remembered && why !== "gone") void this.deps?.signIn?.link.forgetProfile(seat.account.token);
    seat.account = null;
    seat.state = "card";
    this.dirty = true;
    seat.card?.rejected(why);
  }

  private attach(seat: Seat, room: SeatRoom, who?: SeatIdentity): void {
    if (seat.card) seat.guardUntilMs = this.nowMs + (this.deps?.cfg.cardGuardS ?? 0) * 1000; // B4: the press that answered the card readies nobody and leaves no seat
    seat.card?.dispose();
    seat.card = null;
    if (who) {
      seat.token = who.guestToken;
      seat.name = who.name;
    }
    seat.runId = "";
    seat.room = room;
    seat.req?.close();
    seat.req = new SeatRequests(room); // from the first message on: the shop's offer comes with the join (17.4)
    seat.state = "in";
    seat.goneS = 0;
    seat.menu = -1;
    seat.confirm = false;
    this.clear(seat); // what was pressed or typed before it had a seat presses nothing (review L4: a controller too)
    if (room.reconnection) room.reconnection.enabled = false; // a cut line is repaired by the takeover below, one way only
    room.onMessage(S2C.RUN_JOINED, (raw) => {
      const m = raw as Partial<RunJoined> | null;
      if (seat.room !== room || !m || typeof m.slot !== "number") return;
      if (seat.slot !== m.slot) this.run?.release(seat);
      seat.slot = m.slot;
      this.dirty = true;
    });
    room.onMessage(S2C.NET_PINGED, (raw) => {
      const m = raw as { id?: unknown } | null;
      if (seat.room === room && m && typeof m.id === "number") room.send(C2S.NET_PONG, { id: m.id });
    });
    // the answers to what the host's seat asked for (the server tells the asker only)
    room.onMessage(S2C.LOBBY_RESUME_REFUSED, (m) => {
      if (seat.room === room) this.say(this.deps?.resumeRefusedText?.(m) ?? TV_SEAT_TEXT.resume);
    });
    room.onMessage(S2C.RUN_SAVE_FAILED, () => {
      if (seat.room === room) this.say(TV_SEAT_TEXT.saveFailed);
    });
    // Story 17.5b (GU A): which run this is, and what it paid this seat (a guest's claim on Results needs both)
    room.onMessage(S2C.RUN_STARTED, (raw) => {
      const id = (raw as { runId?: unknown } | null)?.runId;
      if (seat.room === room && typeof id === "string") seat.runId = id;
    });
    room.onMessage(S2C.RUN_REWARDS, (raw) => {
      const m = raw as { runId?: unknown; status?: unknown; total?: unknown } | null;
      if (seat.room !== room || !m || typeof m.runId !== "string" || m.status !== "saved" || typeof m.total !== "number" || !(m.total > 0)) return;
      seat.paidRun = m.runId;
      seat.paid = m.total;
      if (!seat.account) this.deps?.store.markSpent(seat.chair); // B9: this guest has been paid: the next run gets a new one
      this.dirty = true;
    });
    room.onMessage("*", () => undefined); // everything else is the screen connection's to read
    room.onLeave((code) => {
      if (seat.room !== room) return; // left on purpose
      this.unplug(seat);
      // taken over elsewhere, removed by the host, the run saved: the seat is over. Else the line broke: take it back.
      if (code === CLOSE_TAKEN_OVER || code === CLOSE_REMOVED || code === CLOSE_RUN_SAVED || !runPhase(this.screen?.()?.phase)) return this.forget(seat);
      seat.state = "lost";
      seat.retryAtMs = this.nowMs + RETRY_MS / 2;
    });
    this.save();
    this.dirty = true;
  }

  /** A controller lost in a run: the connection is closed without consent, so the server holds the survivor (8.1). */
  private cut(seat: Seat): void {
    const room = seat.room;
    seat.state = "lost";
    seat.menu = -1;
    seat.confirm = false;
    seat.prompt = "";
    this.unplug(seat);
    if (room) void room.leave(false);
  }

  /** The seat's connection is over (or about to be): its run state and its requests go with it. */
  private unplug(seat: Seat): void {
    seat.room = null;
    this.run?.release(seat);
    seat.req?.close();
    seat.req = null;
    this.dirty = true;
  }

  private remove(seat: Seat, consented: boolean): void {
    const room = seat.room;
    this.unplug(seat);
    this.forget(seat);
    if (room) void room.leave(consented);
  }

  /**
   * Story 17.5b (B10; review L2): a sign-in that was not remembered ends with its seat, however the seat ends (left,
   * its controller gone, refused, the room over): this TV keeps the token nowhere, so the server forgets it.
   */
  private endSignIn(seat: Seat): void {
    if (seat.account && !seat.account.remembered) void this.deps?.signIn?.link.forgetProfile(seat.account.token);
    seat.account = null;
  }

  private forget(seat: Seat): void {
    const i = this.seats.indexOf(seat);
    if (i < 0) return;
    this.seats.splice(i, 1);
    this.quiet(seat);
    this.endSignIn(seat);
    if (seat.pad === KB_PAD) this.keys = 0;
    this.save();
    this.dirty = true;
  }

  private sayFull(): void {
    this.fullUntilMs = this.nowMs + (this.deps?.cfg.fullNoteS ?? 3) * 1000;
    this.dirty = true;
  }

  private say(note: string): void {
    this.note = note;
    this.noteUntilMs = this.nowMs + (this.deps?.cfg.fullNoteS ?? 3) * 1000;
    this.dirty = true;
  }

  private save(): void {
    if (this.roomId === "" || !this.deps) return;
    this.deps.store.saveSeats({ roomId: this.roomId, seats: this.seats.filter((s) => s.state === "in" || s.state === "lost").map((s) => (s.account ? { chair: s.chair, pad: s.pad, who: s.account } : { chair: s.chair, pad: s.pad })) });
  }

  private publish(): void {
    if (!this.dirty) return;
    this.dirty = false;
    const cfg = this.deps?.cfg;
    this.snapshot = {
      seats: this.seats.map((s) => ({
        chair: s.chair,
        pad: s.pad,
        slot: s.slot,
        state: s.state === "in" && cfg && s.goneS >= cfg.lostGraceS ? "lost" : s.state,
        family: s.pad === KB_PAD ? "kb" : (this.pads.states[s.pad] as PadState).family,
        panel: s.panel,
        ring: s.ring,
        line: s.line,
        hint: s.hint,
        money: s.money,
        name: s.account?.name ?? s.name,
        signedIn: s.account !== null && s.state !== "card",
        card: s.card ? s.card.view() : null,
        claim: s.claim ? s.claim.view() : null,
      })),
      full: this.fullUntilMs > 0,
      kbFree: !this.seats.some((s) => s.pad === KB_PAD),
      dawnSkips: this.dawnSkips,
      note: this.note,
      savesOpen: this.savesOpen,
      savesRing: this.savesRing,
    };
    for (const l of this.listeners) l(this.snapshot);
  }
}

/** The TV page's seats. */
export const tvSeats = new TvSeats();
