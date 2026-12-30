/**
 * Story 17.3: a TV seat in a run. Once per frame for every seat whose controller is there (`TvSeats.frame`), before the
 * Game scene's update: read the controller (17.1's rule, `padInput.ts`) or the keyboard and mouse, send ONE input per
 * 50 ms step on the seat's own connection (`InputStepper`, as a phone does) and play it on the TV in the same frame
 * (`NetSimHost.playSeat`: the same `Predictor` and fire clock a player's own survivor uses). Plus the seat's buttons:
 * A / X in the vote, the ping (hold LT, right stick), Start for its own menu, and the rumble.
 *
 * Story 17.4: between waves each seat has its own shop, its own building (`tvSeatBuild.ts`) and its own panel
 * (`tvSeatPanel.ts`: the shop, the building it stands by, the menu) with 17.2's focus, one `FocusScope` per seat. The
 * wrong-action rules, per seat: every button is taken every frame (nothing acts later); a panel that opens by itself
 * (the shop when a build phase starts) and the vote take no A / B for `pad.menu.openGuardMs`, a press in that time
 * starts the wait again; a direction held when a panel opens moves the ring only after it was let go; Ready has
 * `pad.build.readyQuietMs` after any build press or closed panel.
 *
 * Phaser-free and DOM-free. The seat's own code makes no object per frame (a seat's state is made when it first plays
 * in a run; a panel's rows when their content changes); see `tvSeatBuild.ts` for what a carried building costs.
 */
import { C2S, NEUTRAL_INPUT, PING_COOLDOWN_MS, PING_KINDS, TICK_DT_S, activeSlot, throwStatsOf, type LobRange, type PlayerInput, type PlayerState } from "@topdown/shared";
import { rumble } from "../audio/haptics";
import { PAD, type GamepadReader, type PadFamily, type PadState } from "../input/gamepads";
import { neutralizeInput } from "../input/menuInput";
import { PadInput } from "../input/padInput";
import { padPrompt } from "../input/padPrompts";
import { InputStepper } from "../sim/InputStepper";
import type { NetSimHost } from "../sim/NetSimHost";
import { FocusScope, type NavInput } from "../input/focusScope";
import { NAV_DOWN, NAV_LEFT, NAV_NONE, NAV_RIGHT, NAV_UP, NavRepeat, padNavDir } from "../input/focusNav";
import { SeatBuild, newSeatButtons, type ActId, type SeatBuildFrame, type SeatButtons } from "./tvSeatBuild";
import { SeatPanelHost, actPanel, menuPanel, shopPanel, type PanelRow } from "./tvSeatPanel";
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
/** Review M4: "Stay" is where "Leave the game" was in the menu (a second press on the same line stays); the ring starts on it. */
const MENU_CONFIRM: readonly string[] = Object.freeze([SEAT_MENU.leave, SEAT_MENU.stay]);
const MENU_PLAIN: readonly string[] = Object.freeze([SEAT_MENU.back, SEAT_MENU.leave]);
const MENU_HOST: readonly string[] = Object.freeze([SEAT_MENU.back, SEAT_MENU.leave, SEAT_MENU.save]);

interface Prompts {
  readonly ready: string;
  readonly vote: string;
  readonly ping: string;
  /** The seat's line between waves: a building in my hands / hands empty. */
  readonly hold: string;
  readonly empty: string;
}
const PING_PROMPT = "▲ Help  ▶ Here  ▼ Big one  ◀ Ready";
const EMPTY_HINT = "◀ ▶ Build · ▲ Shop · ▼ Repair";
const promptsOf = (family: PadFamily): Prompts => ({
  ready: `${padPrompt(family, PAD.a)} Ready`,
  vote: `${padPrompt(family, PAD.a)} Extract · ${padPrompt(family, PAD.x)} Stay`,
  ping: PING_PROMPT,
  hold: `${padPrompt(family, PAD.a)} Place · ${padPrompt(family, PAD.x)} Turn · ${padPrompt(family, PAD.b)} Away`,
  empty: EMPTY_HINT,
});
const PROMPTS: Readonly<Record<PadFamily | "kb", Prompts>> = Object.freeze({
  xbox: promptsOf("xbox"),
  playstation: promptsOf("playstation"),
  kb: { ready: "Enter: Ready", vote: "Enter: Extract · X: Stay", ping: "", hold: "Enter Place · X Turn · Backspace Away", empty: EMPTY_HINT },
});

/** One seat's run state: its step clock on its own connection, what its controller rule remembers, its shop and building. */
class SeatRun {
  readonly input: MutableInput = { ...NEUTRAL_INPUT };
  readonly stepper: InputStepper;
  readonly padIn: PadInput;
  pingAtMs = -Infinity;
  rumbleUntilMs = 0;
  /** The room tick of the last patch the step pacing saw. */
  pacedTick = -1;
  readonly pingMsg = { kind: PING_KINDS[0] as (typeof PING_KINDS)[number] };
  readonly readyMsg = { ready: false };
  /** Story 17.4: the seat's shop and building, its panel and the focus on it. */
  readonly build: SeatBuild;
  readonly panel: SeatPanelHost;
  readonly scope: FocusScope<string>;
  readonly repeat = new NavRepeat();
  readonly dir = { dir: NAV_NONE };
  readonly nav: NavInput = { dir: NAV_NONE, confirm: false, back: false };
  readonly btn: SeatButtons = newSeatButtons();
  readonly facts: SeatBuildFrame = { nowMs: 0, can: false, standing: false, live: false };
  /** What the panel's rows were built from (the shop's state object, the menu's list), and the building panel's `rev`. */
  viewSrc: unknown = null;
  viewRev = -1;
  viewWallet = -1;
  /** The run's phase at this seat's last frame. */
  phase = "";
  /** A build phase began: my shop opens by itself, once. */
  autoShop = false;
  /** Until then a panel that opened by itself takes no A / B; the vote likewise. */
  guardUntilMs = Number.NEGATIVE_INFINITY;
  /** Re-review R2-L2: until then A is dropped (the shop answered, a price changed, the ring came onto Sell); B and Close go through. */
  holdAUntilMs = Number.NEGATIVE_INFINITY;
  /** Re-review R2-L1: until then A on a building's Sell is dropped (the ring just came onto it). */
  sellFromMs = Number.NEGATIVE_INFINITY;
  voteFromMs = Number.NEGATIVE_INFINITY;
  /** Review L6: the ringed row and what it costs, to see a price change under the ring. */
  ringKey = "";
  ringRight = "";
  shopBusy = false;
  /** The seat left the game from its menu this frame. */
  left = false;

  constructor(
    readonly room: SeatRoom,
    public slot: number,
    host: NetSimHost,
    pads: GamepadReader,
    fireThreshold: number,
    seat: Seat,
    run: TvSeatRun,
    seats: TvSeats,
  ) {
    // each input is played on the TV the moment it is sent (the seat's `slot` may move in a resumed lobby, never in a run)
    this.stepper = new InputStepper(room, () => performance.now(), (sent) => host.playSeat(this.slot, sent));
    this.padIn = new PadInput(pads, fireThreshold);
    const req = seat.req;
    if (!req) throw new Error("a seat in a run has its requests");
    req.bind(host.world, seat.playerId);
    this.build = new SeatBuild(req, host.tvHands, slot, (id) => host.playerInfo(id).name);
    this.panel = new SeatPanelHost(
      (key) => run.activate(seats, seat, key),
      () => run.back(seats, seat),
      () => {
        seat.ring = this.panel.ring;
        seats.touch();
      },
    );
    this.scope = new FocusScope(this.panel, seat.pad);
    this.scope.setShown(true);
  }
}

export class TvSeatRun {
  /** By chair (`tvSeatStore.TV_CHAIRS`). */
  private readonly data: (SeatRun | null)[] = [null, null, null, null, null];
  /** By chair: the build phase (its wave number) whose shop already opened by itself; a seat coming back gets no second one. */
  private readonly shopBuild = new Int16Array(5).fill(-1);
  private nowMs = 0;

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
    d.build.dispose();
    seat.panel = null;
    seat.ring = "";
    seat.line = seat.hint = "";
    seat.money = -1;
    this.view.host.setSeatLocal(d.slot, false);
  }

  menuItems(seats: TvSeats, seat: Seat): readonly string[] {
    if (seat.confirm) return MENU_CONFIRM;
    return seats.hostSeat() === seat && this.view.host.world.run.phase === "build" ? MENU_HOST : MENU_PLAIN;
  }

  /** Tests and the measurement: a seat's shop and building. */
  buildOf(seat: Seat): SeatBuild | null {
    return this.data[seat.chair]?.build ?? null;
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
    this.nowMs = nowMs;
    let d = this.data[seat.chair];
    if (!d || d.room !== room || d.slot !== seat.slot) {
      if (d) {
        d.build.dispose();
        host.setSeatLocal(d.slot, false);
      }
      d = this.data[seat.chair] = new SeatRun(room, seat.slot, host, this.pads, this.fireThreshold, seat, this, seats);
      host.setSeatLocal(seat.slot, true);
    }
    const kb = seat.pad === KB_PAD;
    const world = host.world;
    const phase = world.run.phase;
    const p = world.players.get(seat.playerId);
    const prompts = PROMPTS[kb ? "kb" : (this.pads.states[seat.pad] as PadState).family];
    const menuCfg = world.balance.controls.pad.menu;
    const build = d.build;
    d.scope.padIndex = seat.pad;

    // the phase changed under the seat: nothing pressed for the last one acts on this one
    const flipped = phase !== d.phase;
    if (flipped) {
      d.phase = phase;
      d.autoShop = phase === "build" && this.shopBuild[seat.chair] !== world.waves.number;
      if (d.autoShop) this.shopBuild[seat.chair] = world.waves.number;
      build.touch(nowMs);
      if (phase === "vote") d.voteFromMs = nowMs + menuCfg.openGuardMs;
    }

    // every button is taken every frame: none is kept for a later screen
    let start = seats.take(seat, SEAT_BTN.start);
    if (kb && this.view.takeKbMenu()) start = true;
    let a = seats.take(seat, SEAT_BTN.a);
    let b = seats.take(seat, SEAT_BTN.b);
    let x = seats.take(seat, SEAT_BTN.x);
    let y = seats.take(seat, SEAT_BTN.y);
    let up = seats.take(seat, SEAT_BTN.up);
    let down = seats.take(seat, SEAT_BTN.down);
    let left = seats.take(seat, SEAT_BTN.left);
    let right = seats.take(seat, SEAT_BTN.right);
    // review L1: nothing pressed in the frame the phase changed acts on the new phase (it was meant for the old one)
    if (flipped) start = a = b = x = y = up = down = left = right = false;

    // Start / Options (Esc or Space on the keyboard): this seat's own menu; nothing pauses
    if (start) {
      seat.menu = seat.menu >= 0 ? -1 : 0;
      seat.confirm = false;
      d.guardUntilMs = Number.NEGATIVE_INFINITY; // my own press opened (or closed) it: the wait of a panel that opened by itself is over
      build.closeShop();
      build.closeAct();
      build.touch(nowMs);
      seats.touch();
    }

    // the seat's panel (B1): its menu, else its shop, else the building it stands by
    const layerWas = d.scope.layer;
    const ringWas = d.panel.ring;
    const panelWas = seat.panel;
    this.syncPanel(seats, seat, d);
    d.scope.sync();
    // review M3: a panel closed during the vote (the seat's menu): A / X were its buttons a moment ago, not the vote's
    if (panelWas !== null && seat.panel === null && phase === "vote") d.voteFromMs = nowMs + menuCfg.openGuardMs;
    if (seat.panel !== panelWas && seat.panel?.layer === "menu:confirm" && panelWas?.layer !== "menu:confirm") d.guardUntilMs = nowMs + menuCfg.openGuardMs; // review M4: the question takes no press at first
    // a list that shrank under the ring (the card I bought, the building I repaired): the safe line, not the next row
    if (seat.panel !== null && d.scope.layer === layerWas && ringWas !== "" && d.panel.ring !== ringWas) d.scope.focus(seat.panel.safe);
    // review L6: the ringed row's price changed under the ring (an upgrade went through, the reroll costs more): the
    // A that bought the last one does not buy the next
    if (seat.panel !== null) {
      const ring = d.panel.ring;
      let right = "";
      if (seat.panel !== panelWas || ring !== d.ringKey) {
        const rows = seat.panel.rows;
        for (let i = 0; i < rows.length; i++) if ((rows[i] as PanelRow).key === ring) right = (rows[i] as PanelRow).label + "\u0000" + (rows[i] as PanelRow).right;
        if (ring === d.ringKey && d.scope.layer === layerWas && right !== d.ringRight && (ring === "reroll" || ring.startsWith("up:") || ring.startsWith("item:"))) d.holdAUntilMs = nowMs + menuCfg.openGuardMs;
        d.ringKey = ring;
        d.ringRight = right;
      }
    } else d.ringKey = "";
    // re-review RL1: the shop answered (a buy, an upgrade, a reroll at a flat price): the A that asked does not ask again
    const shopBusy = build.shop.pending !== null;
    if (d.shopBusy && !shopBusy && seat.panel?.kind === "shop") d.holdAUntilMs = nowMs + menuCfg.openGuardMs;
    d.shopBusy = shopBusy;
    // re-review RM1: a building's panel always opens on its own first row (Repair or Close): the ring has no memory of
    // where it was on that building, so ▼ ▼ ▼ round two buildings never lands on Sell
    if (seat.panel !== null && d.scope.layer !== layerWas && seat.panel.kind === "act") d.scope.restart();
    if (seat.panel !== null) {
      const st = kb ? null : (this.pads.states[seat.pad] as PadState);
      if (d.scope.layer !== layerWas) {
        // 17.2 review M3: a direction already held (walking with the stick) moves the ring only after it was let go
        d.repeat.reset();
        d.dir.dir = st ? padNavDir(st, NAV_NONE, menuCfg) : NAV_NONE;
        d.repeat.step(d.dir.dir, nowMs + 1e9, menuCfg);
      }
      if (st) {
        d.dir.dir = padNavDir(st, d.dir.dir, menuCfg);
        d.nav.dir = d.repeat.step(d.dir.dir, nowMs, menuCfg);
      } else d.nav.dir = up ? NAV_UP : down ? NAV_DOWN : left ? NAV_LEFT : right ? NAV_RIGHT : NAV_NONE;
      if (nowMs < d.guardUntilMs) {
        // a panel that opened by itself: a press dropped by the guard starts it again (mashing A never gets through)
        if (a || b) d.guardUntilMs = nowMs + menuCfg.openGuardMs;
        a = b = false;
      }
      if (a && nowMs < d.holdAUntilMs) {
        // re-review R2-L2: an answer's wait holds A only (B still closes)
        d.holdAUntilMs = nowMs + menuCfg.openGuardMs;
        a = false;
      }
      if (a && seat.panel.kind === "act" && (d.nav.dir !== NAV_NONE || (d.panel.ring === "sell" && nowMs < d.sellFromMs))) {
        // re-review R2-L1: by a building the ring moves first, and Sell takes a calm A once the ring is on it
        if (d.nav.dir === NAV_NONE) d.sellFromMs = nowMs + menuCfg.openGuardMs;
        a = false;
      }
      const ringBefore = d.panel.ring;
      // re-review RM1: by a building's panel the d-pad's ▼ that goes to the next building is not the ring's "down" too
      if (down && seat.panel.kind === "act" && build.otherInReach()) d.nav.dir = NAV_NONE;
      d.nav.confirm = a;
      d.nav.back = b;
      d.left = false;
      d.scope.frame(d.nav);
      if (d.left) return; // the seat left the game
      // re-review R2-L1: the ring came onto Sell (▼ meant "the next building" a moment ago): Sell takes a calm A
      if (d.panel.ring === "sell" && ringBefore !== "sell") d.sellFromMs = nowMs + menuCfg.openGuardMs;
      // the panel has the buttons; of the build set only X (Move) and Y (undo) by a building's panel
      const act = seat.panel?.kind === "act";
      const btn = d.btn;
      btn.a = btn.b = btn.up = btn.left = btn.right = false;
      btn.x = act && x;
      btn.y = act && y;
      btn.down = act && down; // review M2 (B6): ▼ again = the next building in reach (its panel opens on its own safe row)
    } else {
      d.repeat.reset();
      d.dir.dir = NAV_NONE;
      const btn = d.btn;
      btn.a = a;
      btn.b = b;
      btn.x = x;
      btn.y = y;
      btn.up = up;
      btn.down = down;
      btn.left = left;
      btn.right = right;
    }

    let prompt = "";
    if (seat.panel === null && p && phase === "build") {
      if (!p.buildReady && !build.carrying) prompt = prompts.ready;
    } else if (seat.panel === null && p && phase === "vote") {
      // B9: the vote takes no press in its first moments, and a press in that time starts the wait again
      if (nowMs < d.voteFromMs) {
        if (a || x) d.voteFromMs = nowMs + menuCfg.openGuardMs;
      } else if (a) {
        if (p.vote !== 1) room.send(C2S.EVAC_VOTE, VOTE_EXTRACT); // (review L7: not again when it is my vote already)
      } else if (x && p.vote !== 2) room.send(C2S.EVAC_VOTE, VOTE_STAY);
      if (p.vote === 0) prompt = prompts.vote;
    }

    // this frame's input: the controller's rule, or the keyboard and mouse
    const out = d.input;
    out.swap = false;
    out.consumable = false;
    const throwS = p && p.status === "alive" && p.consumableCount > 0 ? throwStatsOf(world.balance, p.consumable) : null;
    const lob = launcherOf(p, world.balance) ?? throwS;
    const pingOk = phase === "build" || phase === "wave" || phase === "vote";
    if (kb) {
      this.view.keyboard(out, seat.playerId, lob, throwS);
      // B12: the keyboard seat's ping: 1–4
      const kind = seats.takeKbPing();
      if (kind >= 0 && seat.panel === null && pingOk && nowMs - d.pingAtMs >= PING_COOLDOWN_MS) {
        d.pingMsg.kind = PING_KINDS[kind] as (typeof PING_KINDS)[number];
        room.send(C2S.PING_SEND, d.pingMsg);
        d.pingAtMs = nowMs;
      }
    } else {
      d.padIn.edges(seat.pad, out);
      const throwing = out.consumable && throwS !== null;
      d.padIn.chipsOpen = seat.panel === null; // 17.1 review M1: LT has the right stick while the plate shows the ping words
      d.padIn.sticks(seat.pad, out, throwing ? throwS : lob, throwing);
      // the ping (17.1-B5): hold LT / L2, push the right stick; the plate shows the four words meanwhile
      const ping = d.padIn.ping;
      if (ping.held && seat.panel === null) {
        prompt = prompts.ping;
        if (ping.dir >= 0 && nowMs - d.pingAtMs >= PING_COOLDOWN_MS && pingOk) {
          d.pingMsg.kind = PING_KINDS[ping.dir] as (typeof PING_KINDS)[number];
          room.send(C2S.PING_SEND, d.pingMsg);
          d.pingAtMs = nowMs;
        }
      }
    }
    if (out.consumable && !(p && p.status === "alive" && p.consumableCount > 0)) out.consumable = false; // nothing to use: no flag goes out
    if (seat.panel !== null || phase === "vote" || phase === "extract") neutralizeInput(out); // stands still (as a phone's menu and the vote do)
    if (seat.prompt !== prompt) seat.prompt = prompt;

    // the seat's shop and building (the carried building follows this frame's stick)
    const sends = host.seatSends(seat.slot);
    const alive = p !== undefined && p.status === "alive";
    const f = d.facts;
    f.nowMs = nowMs;
    f.standing = alive;
    f.live = sends;
    f.can = phase === "build" && alive && sends && seat.menu < 0;
    build.frame(f, d.btn, out);
    if (build.ready && p) {
      d.readyMsg.ready = !p.buildReady;
      room.send(C2S.BUILD_SET_READY, d.readyMsg);
    }
    if (d.autoShop) {
      // B3: my shop opens by itself when the build phase starts, once; it takes no A / B at first
      if (phase !== "build" || (p !== undefined && p.buildReady) || build.carrying || build.shopOpen) d.autoShop = false; // (review L8: ▲ opened it already)
      else if (f.can && build.openShop()) {
        d.autoShop = false;
        d.guardUntilMs = nowMs + menuCfg.openGuardMs;
      }
    }
    this.syncLine(seats, seat, d, phase === "build" && alive, p !== undefined && p.buildReady, prompts);

    if (!sends) {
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

  /** The seat's panel follows its state: rows are built again only when what they show changed. */
  private syncPanel(seats: TvSeats, seat: Seat, d: SeatRun): void {
    const build = d.build;
    let view = seat.panel;
    if (seat.menu >= 0) {
      const items = this.menuItems(seats, seat);
      if (view?.kind !== "menu" || d.viewSrc !== items) {
        view = menuPanel(items, seat.confirm, seat.confirm ? SEAT_MENU.stay : undefined);
        d.viewSrc = items;
      }
    } else if (build.shopOpen) {
      if (view?.kind !== "shop" || d.viewSrc !== build.shop) {
        view = shopPanel(build.shop);
        d.viewSrc = build.shop;
      }
    } else if (build.selected) {
      const wallet = build.wallet;
      if (view?.kind !== "act" || d.viewRev !== build.rev || d.viewWallet !== wallet) {
        const act = build.actView();
        view = act ? actPanel(act, wallet) : null;
        d.viewRev = build.rev;
        d.viewWallet = wallet;
      }
    } else view = null;
    d.panel.view = view;
    if (view === seat.panel) return;
    seat.panel = view;
    seats.touch();
  }

  /** The seat's line above its plate (B16): my money, what I carry or why not, and what my buttons do now. */
  private syncLine(seats: TvSeats, seat: Seat, d: SeatRun, on: boolean, ready: boolean, prompts: Prompts): void {
    const build = d.build;
    let line = "";
    let hint = "";
    let money = -1;
    if (on && seat.panel === null && !build.shopOpen && !build.selected) {
      money = build.wallet;
      line = build.note !== "" ? build.note : build.carryLabel;
      hint = build.carrying ? prompts.hold : ready ? "" : prompts.empty;
    }
    if (line === seat.line && hint === seat.hint && money === seat.money) return;
    seat.line = line;
    seat.hint = hint;
    seat.money = money;
    seats.touch();
  }

  /** The keyboard seat's mouse on a row: as its Enter, with the same open guard (review M4). */
  click(seats: TvSeats, seat: Seat, key: string): void {
    const d = this.data[seat.chair];
    if (!d) return;
    const now = this.nowMs;
    const guardMs = this.view.host.world.balance.controls.pad.menu.openGuardMs;
    if (now < d.guardUntilMs) {
      d.guardUntilMs = now + guardMs;
      return;
    }
    if (now < d.holdAUntilMs && key !== "close") {
      d.holdAUntilMs = now + guardMs; // (re-review R2-L2: Close goes through)
      return;
    }
    this.activate(seats, seat, key);
  }

  /** A press on a row of the seat's panel (its controller's A through the focus, or the keyboard seat's mouse). */
  activate(seats: TvSeats, seat: Seat, key: string): void {
    const d = this.data[seat.chair];
    const v = seat.panel;
    if (!d || !v) return;
    let found: PanelRow | null = null;
    for (let i = 0; i < v.rows.length; i++) if ((v.rows[i] as PanelRow).key === key) found = v.rows[i] as PanelRow;
    if (!found || found.off) return;
    const build = d.build;
    if (v.kind === "menu") {
      const room = seat.room as SeatRoom;
      if (key === SEAT_MENU.leave && !seat.confirm) {
        // review M2: leaving asks once, and the question opens on its safe line
        seat.confirm = true;
        seats.touch();
        return;
      }
      if (key === SEAT_MENU.leave) {
        if (v.layer !== "menu:confirm") return; // review M4: only the question's own line leaves
        room.send(C2S.RUN_LEAVE, {}); // the server banks this seat now (7.2); the consented leave follows on the same line
        d.left = true;
        seats.leave(seat);
        return;
      }
      if (key === SEAT_MENU.save) room.send(C2S.RUN_SAVE_QUIT, {});
      this.closeMenu(seats, seat, d);
    } else if (v.kind === "shop") {
      if (key === "close") build.closeShop();
      else if (key === "cancel") build.shopAction(SHOP_CANCEL);
      else if (key === "reroll") build.shopAction(SHOP_REROLL);
      else if (key.startsWith("slot:")) build.shopAction(key === "slot:0" ? SHOP_SLOT0 : SHOP_SLOT1);
      else if (key.startsWith("card:")) build.shopAction({ type: "card", card: Number(key.slice(5)) });
      else if (key.startsWith("up:")) build.shopAction({ type: "upgrade", weapon: key.slice(3) });
      else if (key.startsWith("item:")) build.shopAction({ type: "item", item: key.slice(5) });
    } else if (key === "close") build.closeAct();
    else build.act(key as ActId);
  }

  /** B / ○ on the seat's panel: its way back. */
  back(seats: TvSeats, seat: Seat): void {
    const d = this.data[seat.chair];
    const v = seat.panel;
    if (!d || !v) return;
    if (v.kind === "menu") this.closeMenu(seats, seat, d);
    else if (v.kind === "act") d.build.closeAct();
    else if (v.layer === "shop:choose") d.build.shopAction(SHOP_CANCEL);
    else d.build.closeShop();
  }

  private closeMenu(seats: TvSeats, seat: Seat, d: SeatRun): void {
    seat.menu = -1;
    seat.confirm = false;
    d.build.touch(this.nowMs);
    seats.touch();
  }
}

const SHOP_CANCEL = Object.freeze({ type: "cancel" as const });
const SHOP_REROLL = Object.freeze({ type: "reroll" as const });
const SHOP_SLOT0 = Object.freeze({ type: "slot" as const, slot: 0 as const });
const SHOP_SLOT1 = Object.freeze({ type: "slot" as const, slot: 1 as const });
const VOTE_EXTRACT = Object.freeze({ choice: "extract" as const });
const VOTE_STAY = Object.freeze({ choice: "stay" as const });

/** The launcher in hand (its lob range rides the aim's length, Story 5.5), else null. */
function launcherOf(p: PlayerState | undefined, balance: NetSimHost["world"]["balance"]): LobRange | null {
  if (!p || p.status !== "alive" || p.loadout.swapTicks > 0) return null;
  const stats = balance.weapons[activeSlot(p.loadout).weapon];
  return stats?.kind === "launcher" ? stats : null;
}
