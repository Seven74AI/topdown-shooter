/**
 * Story 17.3: a TV seat in a run. Once per frame for every seat whose controller is there (`TvSeats.frame`), before the
 * Game scene's update: read the controller (17.1's rule, `padInput.ts`) or the keyboard and mouse, send ONE input per
 * 50 ms step on the seat's own connection (`InputStepper`, as a phone does) and play it on the TV in the same frame
 * (`NetSimHost.playSeat`: the same `Predictor` and fire clock a player's own survivor uses). Plus the seat's buttons:
 * A Ready between waves, A / X in the vote, the ping (hold LT, right stick), Start for its own small menu, and the rumble.
 *
 * Phaser-free. Nothing is allocated per frame (a seat's state is made when it first plays in a run).
 */
import { C2S, NEUTRAL_INPUT, PING_COOLDOWN_MS, PING_KINDS, TICK_DT_S, activeSlot, throwStatsOf, type LobRange, type PlayerInput, type PlayerState } from "@topdown/shared";
import { rumble } from "../audio/haptics";
import { PAD, type GamepadReader, type PadFamily, type PadState } from "../input/gamepads";
import { neutralizeInput } from "../input/menuInput";
import { PadInput } from "../input/padInput";
import { padPrompt } from "../input/padPrompts";
import { InputStepper } from "../sim/InputStepper";
import type { NetSimHost } from "../sim/NetSimHost";
import { KB_PAD, SEAT_BTN, type Seat, type SeatRoom, type TvSeats } from "./tvSeats";

type MutableInput = { -readonly [K in keyof PlayerInput]: PlayerInput[K] };

/** What the seats need of the Game scene on the TV. */
export interface TvRunView {
  readonly host: NetSimHost;
  /**
   * The keyboard seat's frame: the move keys, the mouse through the camera of the view `playerId`'s survivor is in,
   * the swap and consumable keys (taken once per press).
   */
  keyboard(out: MutableInput, playerId: string, lob: Readonly<LobRange> | null, throwLob: Readonly<LobRange> | null): void;
  /** Esc was pressed (the keyboard seat's menu), once per press. */
  takeKbMenu(): boolean;
}

export const SEAT_MENU = { back: "Back to game", leave: "Leave the game", save: "Save and quit", stay: "Stay in the game" } as const;
/** "Leave the game" asks once (review M2): the safe line first. */
const MENU_CONFIRM: readonly string[] = Object.freeze([SEAT_MENU.stay, SEAT_MENU.leave]);
const MENU_PLAIN: readonly string[] = Object.freeze([SEAT_MENU.back, SEAT_MENU.leave]);
const MENU_HOST: readonly string[] = Object.freeze([SEAT_MENU.back, SEAT_MENU.leave, SEAT_MENU.save]);

interface Prompts {
  readonly ready: string;
  readonly vote: string;
  readonly ping: string;
}
const PING_PROMPT = "▲ Help  ▶ Here  ▼ Big one  ◀ Ready";
const promptsOf = (family: PadFamily): Prompts => ({ ready: `${padPrompt(family, PAD.a)} Ready`, vote: `${padPrompt(family, PAD.a)} Extract · ${padPrompt(family, PAD.x)} Stay`, ping: PING_PROMPT });
const PROMPTS: Readonly<Record<PadFamily | "kb", Prompts>> = Object.freeze({
  xbox: promptsOf("xbox"),
  playstation: promptsOf("playstation"),
  kb: { ready: "Enter: Ready", vote: "Enter: Extract · X: Stay", ping: "" },
});

/** The left stick counts as ▲ / ▼ in the seat's menu from this tilt. */
const MENU_STICK = 0.5;
const stickDirOf = (moveY: number): number => (moveY <= -MENU_STICK ? -1 : moveY >= MENU_STICK ? 1 : 0);

/** One seat's run state: its step clock on its own connection, and what its controller rule remembers. */
class SeatRun {
  readonly input: MutableInput = { ...NEUTRAL_INPUT };
  readonly stepper: InputStepper;
  readonly padIn: PadInput;
  pingAtMs = -Infinity;
  rumbleUntilMs = 0;
  /** The menu's stick direction last frame (−1 up, 1 down, 0 centre): one move per push. */
  stickDir = 0;
  /** The room tick of the last patch the step pacing saw. */
  pacedTick = -1;
  readonly pingMsg = { kind: PING_KINDS[0] as (typeof PING_KINDS)[number] };
  readonly readyMsg = { ready: false };

  constructor(
    readonly room: SeatRoom,
    public slot: number,
    host: NetSimHost,
    pads: GamepadReader,
    fireThreshold: number,
  ) {
    // each input is played on the TV the moment it is sent (the seat's `slot` may move in a resumed lobby, never in a run)
    this.stepper = new InputStepper(room, () => performance.now(), (sent) => host.playSeat(this.slot, sent));
    this.padIn = new PadInput(pads, fireThreshold);
  }
}

export class TvSeatRun {
  /** By chair (`tvSeatStore.TV_CHAIRS`). */
  private readonly data: (SeatRun | null)[] = [null, null, null, null, null];

  constructor(
    readonly view: TvRunView,
    private readonly pads: GamepadReader,
    private readonly fireThreshold: number,
  ) {}

  /** The seat stops playing here (left, lost, the run is over): its survivor is no longer driven by this computer. */
  release(seat: Seat): void {
    const d = this.data[seat.chair];
    if (!d) return;
    this.data[seat.chair] = null;
    this.view.host.setSeatLocal(d.slot, false);
  }

  menuItems(seats: TvSeats, seat: Seat): readonly string[] {
    if (seat.confirm) return MENU_CONFIRM;
    return seats.hostSeat() === seat && this.view.host.world.run.phase === "build" ? MENU_HOST : MENU_PLAIN;
  }

  /** The survivor of `playerId` was hurt: one short rumble in its seat's controller (not restarted while it runs). */
  hurt(seats: readonly Seat[], playerId: string, nowMs: number): void {
    for (const seat of seats) {
      if (seat.pad === KB_PAD || seat.playerId !== playerId) continue;
      const d = this.data[seat.chair];
      if (!d || nowMs < d.rumbleUntilMs) return;
      const ms = this.view.host.world.balance.controls.pad.rumbleMs;
      if (rumble(ms, (this.pads.states[seat.pad] as PadState).raw)) d.rumbleUntilMs = nowMs + ms;
      return;
    }
  }

  /** One frame of a seat that is in the room, with its controller there. */
  seatFrame(seats: TvSeats, seat: Seat, nowMs: number, dtS: number): void {
    const host = this.view.host;
    const room = seat.room as SeatRoom;
    let d = this.data[seat.chair];
    if (!d || d.room !== room || d.slot !== seat.slot) {
      if (d) host.setSeatLocal(d.slot, false);
      d = this.data[seat.chair] = new SeatRun(room, seat.slot, host, this.pads, this.fireThreshold);
      host.setSeatLocal(seat.slot, true);
    }
    const kb = seat.pad === KB_PAD;
    const world = host.world;
    const phase = world.run.phase;
    const p = world.players.get(seat.playerId);
    const prompts = PROMPTS[kb ? "kb" : (this.pads.states[seat.pad] as PadState).family];

    // Start / Options (Esc or Space on the keyboard): this seat's own menu; nothing pauses
    let start = seats.take(seat, SEAT_BTN.start);
    if (kb && this.view.takeKbMenu()) start = true;
    if (start) {
      seat.menu = seat.menu >= 0 ? -1 : 0;
      seat.confirm = false;
      d.stickDir = kb ? 0 : stickDirOf((this.pads.states[seat.pad] as PadState).moveY); // review M2: a stick already held moves nothing
      seats.touch();
    }
    const a = seats.take(seat, SEAT_BTN.a);
    const b = seats.take(seat, SEAT_BTN.b);
    const x = seats.take(seat, SEAT_BTN.x);
    const up = seats.take(seat, SEAT_BTN.up);
    const down = seats.take(seat, SEAT_BTN.down);
    let prompt = "";
    if (seat.menu >= 0) {
      if (this.menuFrame(seats, seat, d, a, b, up, down)) return; // the seat left
    } else if (p && phase === "build") {
      if (a) {
        d.readyMsg.ready = !p.buildReady;
        room.send(C2S.BUILD_SET_READY, d.readyMsg);
      }
      if (!p.buildReady) prompt = prompts.ready;
    } else if (p && phase === "vote") {
      if (a) room.send(C2S.EVAC_VOTE, VOTE_EXTRACT);
      else if (x) room.send(C2S.EVAC_VOTE, VOTE_STAY);
      if (p.vote === 0) prompt = prompts.vote;
    }

    // this frame's input: the controller's rule, or the keyboard and mouse
    const out = d.input;
    out.swap = false;
    out.consumable = false;
    const throwS = p && p.status === "alive" && p.consumableCount > 0 ? throwStatsOf(world.balance, p.consumable) : null;
    const lob = launcherOf(p, world.balance) ?? throwS;
    if (kb) this.view.keyboard(out, seat.playerId, lob, throwS);
    else {
      d.padIn.edges(seat.pad, out);
      const throwing = out.consumable && throwS !== null;
      d.padIn.chipsOpen = seat.menu < 0; // 17.1 review M1: LT has the right stick while the plate shows the ping words
      d.padIn.sticks(seat.pad, out, throwing ? throwS : lob, throwing);
      // the ping (17.1-B5): hold LT / L2, push the right stick; the plate shows the four words meanwhile
      const ping = d.padIn.ping;
      if (ping.held && seat.menu < 0) {
        prompt = prompts.ping;
        if (ping.dir >= 0 && nowMs - d.pingAtMs >= PING_COOLDOWN_MS && (phase === "build" || phase === "wave" || phase === "vote")) {
          d.pingMsg.kind = PING_KINDS[ping.dir] as (typeof PING_KINDS)[number];
          room.send(C2S.PING_SEND, d.pingMsg);
          d.pingAtMs = nowMs;
        }
      }
    }
    if (out.consumable && !(p && p.status === "alive" && p.consumableCount > 0)) out.consumable = false; // nothing to use: no flag goes out
    if (seat.menu >= 0 || phase === "vote" || phase === "extract") neutralizeInput(out); // stands still (as a phone's menu and the vote do)
    if (seat.prompt !== prompt) seat.prompt = prompt;

    if (!host.seatSends(seat.slot)) {
      d.stepper.hold();
      return;
    }
    const tick = host.roomTick;
    if (tick !== d.pacedTick) {
      d.pacedTick = tick;
      d.stepper.pacing.onPatch(host.seatQueued(seat.slot)); // Story 8.9: the server's count of this seat's waiting inputs
    }
    d.stepper.setInput(out);
    // review H1: no view tick, as a phone controller: the server stamps the screen's reported view on every input of a
    // TV room (`RunController.queueInput`), and judges "made while the line was down" by the tick this seat acked
    d.stepper.run(dtS, -1, room.state?.tick ?? tick);
    host.seatAlpha(seat.slot, d.stepper.accumulatorS / TICK_DT_S);
  }

  /** The seat's menu (B12): ▲ ▼, A confirms, B closes. Returns true when the seat left the game. */
  private menuFrame(seats: TvSeats, seat: Seat, d: SeatRun, a: boolean, b: boolean, up: boolean, down: boolean): boolean {
    const items = this.menuItems(seats, seat);
    if (seat.pad !== KB_PAD) {
      const dir = stickDirOf((this.pads.states[seat.pad] as PadState).moveY);
      if (dir !== d.stickDir) {
        d.stickDir = dir;
        if (dir < 0) up = true;
        else if (dir > 0) down = true;
      }
    }
    let at = seat.menu < items.length ? seat.menu : 0; // review M1: the list shrank under the focus (the wave began): "Back to game"
    if (up) at = (at + items.length - 1) % items.length;
    if (down) at = (at + 1) % items.length;
    if (b) at = -1;
    else if (a) {
      const item = items[at];
      const room = seat.room as SeatRoom;
      if (item === SEAT_MENU.leave && !seat.confirm) {
        // review M2: leaving asks once, and the question opens on its safe line
        seat.confirm = true;
        seat.menu = 0;
        seats.touch();
        return false;
      }
      if (item === SEAT_MENU.leave) {
        room.send(C2S.RUN_LEAVE, {}); // the server banks this seat now (7.2); the consented leave follows on the same line
        seats.leave(seat);
        return true;
      }
      if (item === SEAT_MENU.save) room.send(C2S.RUN_SAVE_QUIT, {});
      at = -1;
    }
    if (at < 0) seat.confirm = false;
    if (at !== seat.menu) {
      seat.menu = at;
      seats.touch();
    }
    return false;
  }
}

const VOTE_EXTRACT = Object.freeze({ choice: "extract" as const });
const VOTE_STAY = Object.freeze({ choice: "stay" as const });

/** The launcher in hand (its lob range rides the aim's length, Story 5.5), else null. */
function launcherOf(p: PlayerState | undefined, balance: NetSimHost["world"]["balance"]): LobRange | null {
  if (!p || p.status !== "alive" || p.loadout.swapTicks > 0) return null;
  const stats = balance.weapons[activeSlot(p.loadout).weapon];
  return stats?.kind === "launcher" ? stats : null;
}
