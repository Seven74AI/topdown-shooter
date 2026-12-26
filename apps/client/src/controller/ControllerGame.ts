import {
  NEUTRAL_INPUT,
  TICK_RATE_HZ,
  consumableAt,
  consumableStats,
  isLauncher,
  throwStatsOf,
  ticksFor,
  weaponStats,
  type Balance,
  type EvacChoice,
  type LobRange,
  type PlayerStateView,
  type RunStateView,
} from "@topdown/shared";
import { HudButtons } from "../input/HudButtons";
import { InputRouter, type MutablePlayerInput } from "../input/InputRouter";
import { neutralizeInput, standsStill } from "../input/menuInput";
import { STICK_RADIUS_CSS_PX, TouchSticks } from "../input/TouchSticks";
import { consumableUsable, consumableVisible, createConsumablePending, tapConsumable, updateConsumablePending, type ConsumableButtonInput } from "../scenes/consumableButton";
import { pingsInPhase } from "../scenes/pingFrame";
import { closePingWheel, markPingSent, newPingWheelState, pickPing, pingCooldownFrac, stepPingWheel, togglePingWheel } from "../scenes/pingWheelState";
import type { HudInsets } from "../scenes/hudTopLayout";
import { ReadyRequest } from "../scenes/readyRequest";
import { playerLeftText } from "../scenes/toastQueue";
import { HOST_TOAST_TEXT, HostToastWatch } from "../ui/hostToast";
import { CLOSED_VOTE, VoteRequest, VoteSender, addHeldVoters, pollVote, voteFrameKey, voteStore, voteView, type VotePlayerIn } from "../ui/voteModel";
import { waitingView } from "../ui/waitingView";
import { ControllerBuild, NEAR_BUTTONS, type BuildButton, type BuildFrame, type BuildView } from "./ControllerBuild";
import type { ControllerHost } from "./ControllerHost";
import { CONTROLLER_BUTTONS, buttonRect, controllerLayout, placeButton, type ControllerButton, type ControllerLayout } from "./controllerLayout";
import { controllerView, type ControllerView } from "./controllerView";

/** What the screen draws: the room's state (`view`) and what this phone adds to it. */
export interface ControllerScreenState {
  readonly view: ControllerView;
  readonly layout: ControllerLayout;
  /** Which buttons are there (a hidden one takes no touch either). */
  readonly shown: Readonly<Record<ControllerButton, boolean>>;
  readonly consumableUsable: boolean;
  readonly ready: boolean;
  readonly readyCount: number;
  readonly pingCooling: boolean;
  /** Story 16.7: the shop and building between waves. */
  readonly build: BuildView | null;
}

/** The view is built again at least this often without a patch (a pending tap that ran out, the ping's cooldown). */
const REFRESH_MS = 200;

/**
 * Story 16.3: the controller's rules, without a DOM: fingers and frames in, inputs and requests out, by the phone
 * game's own parts (sticks, buttons, input router, consumable gate, ping wheel, Ready, the vote's pacing). What
 * `HudScene` and `GameScene` do with them there, this does here.
 */
export class ControllerGame {
  readonly sticks: TouchSticks;
  readonly buttons = new HudButtons();
  private readonly router: InputRouter;
  private readonly input: MutablePlayerInput = { ...NEUTRAL_INPUT };
  private width = 0;
  private height = 0;
  private safe: HudInsets = { top: 0, right: 0, bottom: 0, left: 0 };
  private layout: ControllerLayout;
  private swapPressed = false;
  private consumablePressed = false;
  private readyPressed = false;
  readonly build: ControllerBuild;
  private readonly buildFrame: BuildFrame = { nowMs: 0, dtS: 0, can: false, standing: false, live: false };
  private readonly wheel = newPingWheelState();
  private readonly ready = new ReadyRequest();
  private readonly pending = createConsumablePending();
  private readonly consumableIn: ConsumableButtonInput = { item: null, count: 0, kind: null, alive: false, running: false, placement: false, shopOpen: false, menuOpen: false, phase: "", hp: 0, maxHp: 0 };
  private readonly voteReq = new VoteRequest();
  private readonly voteSend = new VoteSender();
  private readonly votePlayers: VotePlayerIn[] = [0, 1, 2, 3].map(() => ({ slot: 0, vote: 0, standing: true, mine: false }));
  private readonly heldSlots: number[] = [];
  private voteKey = -1;
  /** Story 16.6: as the phone game says it (`GameScene`). */
  private readonly hostWatch = new HostToastWatch();
  private readonly offLeft: () => void;
  private nowMs = 0;
  private menuOpen = false;
  private patches = -1;
  private builtAtMs = Number.NEGATIVE_INFINITY;
  private dirty = true;
  private screen: ControllerScreenState | null = null;

  constructor(
    private readonly host: ControllerHost,
    private readonly balance: Balance,
    private readonly onMenu: () => void,
  ) {
    this.sticks = new TouchSticks(STICK_RADIUS_CSS_PX, balance.controls.moveDeadZone, balance.controls.aimDeadZone);
    this.router = new InputRouter(this.sticks);
    this.layout = controllerLayout(0, 0, this.safe);
    this.build = new ControllerBuild(host, (all) => (all ? this.router.releaseAll() : this.router.releaseAim()));
    // The menu and the ping chips lie over nothing else; the order is the routing order.
    for (const id of CONTROLLER_BUTTONS) this.buttons.set({ id, x: 0, y: 0, w: 0, h: 0, visible: false }, () => this.press(id));
    this.offLeft = host.session.onPlayerLeft((m) => {
      if (m.playerId !== host.session.playerId) this.build.say(playerLeftText(m.name, m.reason));
    });
    voteStore.set(CLOSED_VOTE);
    voteStore.handle((choice) => this.tapVote(choice));
  }

  dispose(): void {
    this.offLeft();
    this.build.dispose();
    voteStore.handle(null);
    voteStore.set(CLOSED_VOTE);
  }

  /** No vote on screen (the phase is over, or Results are up: no frame runs under them). */
  closeVote(): void {
    if (this.voteKey !== -1) voteStore.set(CLOSED_VOTE);
    this.voteKey = -1;
  }

  /** On create and every resize (CSS px). */
  resize(width: number, height: number, safe: Readonly<HudInsets>): void {
    this.width = width;
    this.height = height;
    this.safe = { ...safe };
    this.place();
  }

  private place(): void {
    this.layout = controllerLayout(this.width, this.height, this.safe);
    for (const id of CONTROLLER_BUTTONS) {
      const b = this.buttons.get(id);
      if (b) placeButton(b, buttonRect(this.layout, id));
    }
    this.dirty = true;
  }

  pointerDown(id: number, x: number, y: number): void {
    const hit = this.buttons.hit(x, y, this.width);
    if (this.wheel.open && (hit === null || !hit.startsWith("ping"))) this.closeWheel(); // Story 8.7: a touch elsewhere closes it, and does what it does
    const phase = this.host.state?.phase;
    if (hit === null && (phase === "vote" || phase === "extract")) return; // as `HudScene`: no hidden stick takes the finger
    const route = this.buttons.pointerDown(id, x, y, this.width);
    this.router.pointerDown(id, x, y, true, 0, route.kind === "button", this.width);
  }

  pointerMove(id: number, x: number, y: number): void {
    this.router.pointerMove(id, x, y, true, this.buttons.owns(id));
  }

  pointerUp(id: number): void {
    if (this.buttons.owns(id)) this.buttons.pointerUp(id);
    else this.router.pointerUp(id, true, false);
  }

  /** The page went away, or something covers the pads: nothing stays held, and no tap waits behind it. */
  release(): void {
    this.router.releaseAll();
    this.buttons.reset();
    this.host.clearEdges();
    this.swapPressed = false;
    this.consumablePressed = false;
    this.build.release();
  }

  /** A press on button `id` (a finger's touch, or a screen reader's click). */
  press(id: ControllerButton): void {
    if (!this.screen?.shown[id] || this.build.settling) return;
    this.dirty = true;
    if (id === "menu") this.onMenu();
    else if (id === "swap") this.swapPressed = true;
    else if (id === "consumable") this.consumablePressed = true;
    else if (id === "ready") this.readyPressed = true;
    else if (id === "ping") togglePingWheel(this.wheel, this.nowMs);
    else if (id.startsWith("ping")) {
      pickPing(this.wheel, Number(id.slice(4)), this.nowMs);
      this.build.quiet(); // on the smallest phone the chips lie over Build
    }
    else this.build.press(id === "undoHeld" ? "undo" : (id as BuildButton));
  }

  /** Story 16.7: the build list's buttons (its page lies over the sticks). */
  pickBuilding(type: string): void {
    this.build.pick(type);
    this.dirty = true;
  }

  closeBuildList(): void {
    this.build.closeList();
    this.dirty = true;
  }

  private closeWheel(): void {
    closePingWheel(this.wheel);
    this.dirty = true;
  }

  /** One frame. `linkOk`: the line to the server is up (no ping otherwise). Returns the screen when it changed, else null. */
  frame(nowMs: number, dtS: number, menuOpen: boolean, linkOk: boolean): ControllerScreenState | null {
    this.nowMs = nowMs;
    const state = this.host.state;
    if (menuOpen && !this.menuOpen) this.release();
    if (!menuOpen && this.menuOpen) this.build.uncovered();
    if (menuOpen !== this.menuOpen) this.dirty = true;
    this.menuOpen = menuOpen;
    if (!state) return null;
    const me = this.host.me;
    const b = this.buildFrame;
    b.nowMs = nowMs;
    b.dtS = dtS;
    b.standing = me !== undefined && !me.waiting && me.status === "alive";
    b.live = linkOk && !state.frozen;
    b.can = state.phase === "build" && b.live && b.standing && !menuOpen;
    this.build.before(b);
    const input = this.makeInput(state, me, nowMs);
    this.updateReady(state, me, nowMs);
    this.updateVote(state, me, nowMs);
    this.updatePing(state, me, nowMs, linkOk);
    if (this.hostWatch.observe(state.hostSlot, me?.slot)) this.build.say(HOST_TOAST_TEXT);
    this.build.step(input); // the host steps in it
    return this.refresh(state, me, nowMs, linkOk);
  }

  private makeInput(state: RunStateView, me: PlayerStateView | undefined, nowMs: number): MutablePlayerInput {
    const alive = me !== undefined && me.status === "alive" && !me.waiting;
    const item = alive && me.consumableCount > 0 ? consumableAt(this.balance, me.consumable) : null;
    const thrown = throwStatsOf(this.balance, item);
    let lob: Readonly<LobRange> | null = thrown;
    if (alive && me.swapTicks === 0) {
      const stats = this.balance.weapons[me.active === 1 ? me.weapon1 : me.weapon0] ? weaponStats(this.balance, me.active === 1 ? me.weapon1 : me.weapon0) : null;
      if (stats && isLauncher(stats)) lob = stats; // Story 5.5: the aim's length carries the lob's range
    }
    const out = this.router.build(this.input, this.swapPressed, 0, 0, 0, 0, lob, 0, this.consumablePressed, thrown);
    this.swapPressed = false;
    this.consumablePressed = false;
    if (standsStill(this.menuOpen, this.build.overlay, state.phase)) neutralizeInput(out);
    const b = this.consumableIn;
    b.item = item;
    b.count = item === null ? 0 : (me?.consumableCount ?? 0);
    b.kind = consumableStats(this.balance, item)?.kind ?? null;
    b.alive = alive;
    b.running = true;
    b.menuOpen = this.menuOpen;
    b.placement = this.build.carrying;
    b.shopOpen = this.build.overlay;
    b.phase = state.phase;
    b.hp = me?.hp ?? 0;
    b.maxHp = me?.maxHp ?? 0;
    const waited = this.pending.active;
    updateConsumablePending(this.pending, nowMs, b.item, b.count);
    if (waited !== this.pending.active) this.dirty = true;
    if (out.consumable && !tapConsumable(this.pending, nowMs, b)) out.consumable = false;
    return out;
  }

  private updateReady(state: RunStateView, me: PlayerStateView | undefined, nowMs: number): void {
    const server = me?.buildReady === true;
    this.ready.update(state.phase, state.wave, server, nowMs);
    if (this.readyPressed && state.phase === "build" && me && !me.waiting) this.host.setBuildReady(this.ready.tap(server, nowMs));
    this.readyPressed = false;
  }

  private readonly collectVoter = (p: PlayerStateView, id: string): void => {
    const o = this.votePlayers[this.voteCount];
    if (p.waiting) return;
    if (p.heldUntilTick > 0) {
      this.heldSlots.push(p.slot);
      return;
    }
    if (!o) return;
    o.slot = p.slot;
    o.vote = p.vote;
    o.standing = p.status === "alive"; // Story 8.12 (`countsInVote`)
    o.mine = id === this.host.session.playerId;
    this.voteCount++;
  };
  private voteCount = 0;

  /** `GameScene.updateVote`'s part that isn't the helicopter: the panel, and my choice, paced. */
  private updateVote(state: RunStateView, me: PlayerStateView | undefined, nowMs: number): void {
    if (state.phase !== "vote") {
      this.closeVote();
      return;
    }
    this.voteCount = 0;
    this.heldSlots.length = 0;
    state.players.forEach(this.collectVoter);
    this.voteCount = addHeldVoters(this.votePlayers, this.voteCount, this.heldSlots);
    const mine = me?.vote ?? 0;
    const send = pollVote(this.voteSend, state.wave, mine, nowMs, state.voteTicksLeft, TICK_RATE_HZ, this.votePlayers, this.voteCount);
    if (send) this.host.castVote(send);
    const shown = this.voteReq.update(state.wave, mine, nowMs);
    const total = ticksFor(this.balance.waves.evac.voteS);
    const pending = this.voteReq.isPending();
    const key = voteFrameKey(state.voteTicksLeft, total, TICK_RATE_HZ, this.votePlayers, this.voteCount, shown, pending);
    if (key === this.voteKey) return;
    this.voteKey = key;
    voteStore.set(voteView(true, state.voteTicksLeft, total, TICK_RATE_HZ, this.votePlayers.slice(0, this.voteCount), shown, pending));
  }

  private tapVote(choice: EvacChoice): void {
    const me = this.host.me;
    if (this.host.state?.phase !== "vote" || me?.status !== "alive" || me.waiting) return;
    this.voteSend.want(this.voteReq.tap(choice, this.nowMs));
  }

  /** `pingFrame`'s rule: my survivor stands or is down, in a run that moves, nothing in front (here the vote's panel is), no film on the TV. */
  private pingAllowed(state: RunStateView, me: PlayerStateView | undefined, linkOk: boolean): boolean {
    return pingsInPhase(state.phase) && state.phase !== "vote" && state.phase !== "extract" && linkOk && !state.frozen && !this.menuOpen && me !== undefined && !me.waiting && (me.status === "alive" || me.status === "downed");
  }

  private updatePing(state: RunStateView, me: PlayerStateView | undefined, nowMs: number, linkOk: boolean): void {
    const allowed = this.pingAllowed(state, me, linkOk);
    const open = this.wheel.open;
    stepPingWheel(this.wheel, nowMs, allowed);
    if (open !== this.wheel.open) {
      this.dirty = true;
      this.build.quiet();
    }
    if (this.wheel.pick < 0) return;
    if (allowed) {
      this.host.sendPing(this.wheel.pick);
      markPingSent(this.wheel, nowMs);
    }
    this.wheel.pick = -1;
    this.dirty = true;
  }

  private refresh(state: RunStateView, me: PlayerStateView | undefined, nowMs: number, linkOk: boolean): ControllerScreenState | null {
    if (!this.dirty && this.patches === this.host.patches && nowMs - this.builtAtMs < REFRESH_MS) return null;
    const build = state.phase === "build" && !waitingView(me, state.phase).waiting;
    this.patches = this.host.patches;
    this.builtAtMs = nowMs;
    this.dirty = false;
    const view = controllerView(this.balance, state, this.host.session.playerId);
    const vote = state.phase === "vote"; // Story 9.7g (G3): only ☰ stays beside the vote's panel
    const plates = !vote && state.phase !== "extract" && !this.menuOpen; // Story 16.8 (AC 4): the film is on the TV, nothing here asks for a tap
    const wheel = this.wheel.open;
    const ping = this.pingAllowed(state, me, linkOk);
    const b = this.build.view(state);
    const can = this.buildFrame.can && plates && b !== null && !this.build.overlay;
    const empty = can && b.carry === null;
    const near = (id: (typeof NEAR_BUTTONS)[number]): boolean => empty && !wheel && b.near !== null && b.near.buttons.some((n) => n.id === id);
    const shown: Record<ControllerButton, boolean> = {
      menu: !this.menuOpen,
      ping,
      swap: plates && !this.build.carrying && view.active && view.other !== null,
      consumable: plates && !this.build.carrying && view.active && consumableVisible(this.consumableIn),
      ready: plates && build,
      ping0: ping && wheel,
      ping1: ping && wheel,
      ping2: ping && wheel,
      ping3: ping && wheel,
      shop: empty,
      undo: empty && b.undo,
      build: empty,
      cancel: can && !empty,
      rotate: can && !empty,
      place: can && !empty,
      undoHeld: can && !empty && b.undo && !wheel,
      repair: near("repair"),
      upgrade: near("upgrade"),
      sell: near("sell"),
      move: near("move"),
    };
    for (const id of CONTROLLER_BUTTONS) this.buttons.setVisible(id, shown[id]);
    const server = me?.buildReady === true;
    const ready = this.ready.update(state.phase, state.wave, server, nowMs);
    this.screen = {
      view,
      layout: this.layout,
      shown,
      consumableUsable: consumableUsable(this.consumableIn) && !this.pending.active,
      ready,
      readyCount: view.readyCount + (ready === server ? 0 : ready ? 1 : -1),
      pingCooling: pingCooldownFrac(this.wheel, nowMs) > 0,
      build: b,
    };
    return this.screen;
  }
}
