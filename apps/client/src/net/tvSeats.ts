/**
 * Story 17.3 (ADR-09): the seats at the TV's own computer. Each controller that presses A / ✕ on `/tv` (and the
 * keyboard, once) gets a seat: one more room connection opened by this page, joined exactly as a phone controller joins
 * (`connection.ts › joinSeat`), so the server sees a normal player and all its rules (host, Ready, vote, rewards, saves,
 * the 8.1 hold, the takeover by guest token, the 8.2 late join) apply unchanged.
 *
 * This module owns the seats in every phase: who sits where, the lobby's buttons (A ready, B leave, Start), a lost
 * controller (lobby: the seat is freed after a wait; run: the connection is cut so the server holds the survivor, and
 * the controller coming back rejoins by the seat's guest token), the Results' buttons, and a reload. In a run it hands
 * each seat's frame to `tvSeatRun.ts` (inputs, Ready, vote, ping, menu, rumble).
 *
 * Phaser-free and SDK-free: the join, the identity and the store are injected (tests use fakes). One caller per frame:
 * `frame(nowMs, dtS, pads)`, before the Game scene's update. Nothing is allocated per frame.
 */
import { C2S, CLOSE_REMOVED, CLOSE_RUN_SAVED, CLOSE_TAKEN_OVER, MAX_PLAYERS, S2C, type Balance, type RunJoined, type RunStateView } from "@topdown/shared";
import { GamepadReader, MAX_PADS, PAD, type GamepadLike, type PadButton, type PadConfig, type PadFamily, type PadState } from "../input/gamepads";
import { KB_CHAIR, type SeatIdentity, type TvChairStore } from "./tvChairStore";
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
  identity(chair: number): Promise<SeatIdentity>;
  store: TvChairStore;
  cfg: Balance["controls"]["tvSeats"];
  pad: PadConfig;
  /** When the Results' dawn ends (`performance.now()` clock; 0 = no Results on screen). */
  dawnEndsAtMs(): number;
  /** Why the host's saved game can't be opened here (`lobbyStore.resumeRefusedText`). */
  resumeRefusedText?(m: unknown): string;
}

/** The seat's buttons, whatever drives it (a controller's A B X Start; the keyboard's Enter, Backspace, X, Space). */
export const SEAT_BTN = { a: 0, b: 1, x: 2, start: 3, up: 4, down: 5 } as const;
export type SeatBtn = (typeof SEAT_BTN)[keyof typeof SEAT_BTN];
const PAD_OF: readonly PadButton[] = [PAD.a, PAD.b, PAD.x, PAD.start, PAD.up, PAD.down];

export type SeatState = "joining" | "in" | "lost";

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
  readonly menu: number;
  readonly menuItems: readonly string[];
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
}

const EMPTY: TvSeatsSnapshot = { seats: [], full: false, kbFree: true, dawnSkips: 0, note: "" };
const RETRY_MS = 2000;
/** Schema default of `controls.tvSeats.resultsBackS` (used before `configure`). */
const RESULTS_BACK_S = 3;
const NO_ITEMS: readonly string[] = Object.freeze([]);

export const TV_SEAT_TEXT = {
  full: "The game is full",
  failed: "Couldn't open the seat. Press again.",
  resume: "This saved game can't be opened here",
  saveFailed: "Couldn't save the run",
} as const;

const runPhase = (phase: string | undefined): boolean => phase === "wave" || phase === "build" || phase === "vote" || phase === "extract";

export class TvSeats {
  readonly pads: GamepadReader;
  /** The seats, in the order they sat down. */
  readonly seats: Seat[] = [];
  /** The keyboard seat's pending presses (bit = `SEAT_BTN`). */
  private keys = 0;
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
        this.seats.push(seat);
      }
    } else this.deps?.store.clearSeats();
    this.dirty = true;
    this.publish();
  }

  /** The TV's screen connection of this room (a new one after its own reconnect keeps the seats). */
  watch(roomId: string, state: () => RunStateView | undefined): void {
    if (roomId === this.roomId) this.screen = state;
    else this.open(roomId, state);
  }

  /** The TV's room is over (lost, saved, replaced): the seats go with it. `leave`: tell the server each seat left. */
  close(leave = false): void {
    this.drop(leave);
    this.roomId = "";
    this.screen = null;
    this.deps?.store.clearSeats();
    this.dirty = true;
    this.publish();
  }

  private drop(leave = false): void {
    for (const seat of this.seats) {
      const room = seat.room;
      seat.room = null;
      this.run?.release(seat);
      if (room) void room.leave(leave);
    }
    this.seats.length = 0;
    this.keys = 0;
    this.fullUntilMs = this.noteUntilMs = 0;
    this.note = "";
    this.skippedAtMs = this.resultsAtMs = -1;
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
    if (phase !== "results") this.skippedAtMs = this.resultsAtMs = -1;
    else if (this.resultsAtMs < 0) this.resultsAtMs = nowMs;
    for (let k = this.seats.length - 1; k >= 0; k--) {
      const seat = this.seats[k] as Seat;
      const there = this.present(seat);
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

  private lobbyFrame(seat: Seat, state: RunStateView): void {
    const room = seat.room as SeatRoom;
    if (this.take(seat, SEAT_BTN.b)) return this.remove(seat, true);
    if (this.take(seat, SEAT_BTN.a)) room.send(C2S.LOBBY_SET_READY, { ready: state.players?.get(seat.playerId)?.ready !== true });
    if (this.take(seat, SEAT_BTN.start) && state.hostSlot === seat.slot) room.send(C2S.RUN_START, {});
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
    if (seat.pad === KB_PAD) this.keys = 0;
    else this.pads.clearPressed(seat.pad);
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
    this.seats.push(seat);
    this.dirty = true;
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
        if (this.roomId !== roomId || !this.seats.includes(seat)) return;
        const who = await deps.identity(seat.chair);
        const r = await deps.join(roomId, who);
        seat.busy = false;
        if (this.roomId !== roomId || !this.seats.includes(seat)) {
          if (r.ok) void r.room.leave(true);
          return;
        }
        if (r.ok) return this.attach(seat, r.room);
        if (r.message === "run_full") {
          this.sayFull();
          return this.forget(seat);
        }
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

  private attach(seat: Seat, room: SeatRoom): void {
    seat.room = room;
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
    room.onMessage("*", () => undefined); // everything else is the screen connection's to read
    room.onLeave((code) => {
      if (seat.room !== room) return; // left on purpose
      seat.room = null;
      this.run?.release(seat);
      this.dirty = true;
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
    seat.room = null;
    seat.state = "lost";
    seat.menu = -1;
    seat.confirm = false;
    seat.prompt = "";
    this.run?.release(seat);
    this.dirty = true;
    if (room) void room.leave(false);
  }

  private remove(seat: Seat, consented: boolean): void {
    const room = seat.room;
    seat.room = null;
    this.run?.release(seat);
    this.forget(seat);
    if (room) void room.leave(consented);
  }

  private forget(seat: Seat): void {
    const i = this.seats.indexOf(seat);
    if (i < 0) return;
    this.seats.splice(i, 1);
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
    this.deps.store.saveSeats({ roomId: this.roomId, seats: this.seats.filter((s) => s.state !== "joining").map((s) => ({ chair: s.chair, pad: s.pad })) });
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
        menu: s.menu,
        menuItems: s.menu >= 0 && this.run ? this.run.menuItems(this, s) : NO_ITEMS,
      })),
      full: this.fullUntilMs > 0,
      kbFree: !this.seats.some((s) => s.pad === KB_PAD),
      dawnSkips: this.dawnSkips,
      note: this.note,
    };
    for (const l of this.listeners) l(this.snapshot);
  }
}

/** The TV page's seats. */
export const tvSeats = new TvSeats();
