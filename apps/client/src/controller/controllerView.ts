import {
  GRAB,
  TICK_RATE_HZ,
  consumableAt,
  consumableStats,
  hasMagazine,
  isFlame,
  reloadSecondsFor,
  ticksFor,
  weaponStats,
  type Balance,
  type PlayerStateView,
  type RunStateView,
} from "@topdown/shared";
import { fuelPercent, hudTierMark, waveLine } from "../scenes/hudModel";
import { waitingView } from "../ui/waitingView";

/** The state my survivor is in, when it isn't simply playing (AC 5). Pausing and reconnecting are `ConnectionOverlay`'s. */
export interface ControllerStatus {
  readonly kind: "none" | "downed" | "revived" | "out" | "waiting" | "held" | "extract";
  readonly title: string;
  readonly line: string;
  /** 0–1: the bar under it (downed: time left; being revived: progress); −1 = none. */
  readonly frac: number;
}

export interface ControllerWeapon {
  /** "SMG", and its roman upgrade mark ("II") or "". */
  readonly name: string;
  readonly tier: string;
  /** "24 / 30", "80 %" (fuel) or "" (melee). */
  readonly ammo: string;
  /** 0–1: the magazine, the fuel, or the reload's or swap's progress; −1 = no bar (melee). */
  readonly fill: number;
  readonly state: "" | "RELOAD" | "SWAP";
  /** Under a quarter left. */
  readonly low: boolean;
}

export interface ControllerView {
  readonly phase: string;
  readonly slot: number;
  /** The room waits (for its TV, or the 3-2-1 before it goes on): its line stands in the weapon's place. */
  readonly frozen: boolean;
  readonly name: string;
  readonly hp: number;
  readonly maxHp: number;
  readonly money: number;
  readonly waveLine: string;
  readonly status: ControllerStatus;
  readonly weapon: ControllerWeapon | null;
  readonly other: ControllerWeapon | null;
  readonly consumable: { readonly name: string; readonly count: number } | null;
  /** I stand and play: the sticks and Swap do something. */
  readonly active: boolean;
  readonly readyCount: number;
  readonly readyTotal: number;
}

const NO_STATUS: ControllerStatus = { kind: "none", title: "", line: "", frac: -1 };
/** `PlayerStateView.reviveProgress` is a byte. */
const REVIVE_FULL = 255;

/** The hold's phase is the first number of the text a hold goes out as (`PlayerStateView.grab`). */
export const isHeldByGrabber = (me: Pick<PlayerStateView, "grab">): boolean => Number.parseInt(me.grab ?? "", 10) === GRAB.HELD;

/** `fullS`: the downed time of a first down, for the bar. */
export function controllerStatus(me: PlayerStateView | undefined, phase: string, fullS: number): ControllerStatus {
  const waiting = waitingView(me, phase as RunStateView["phase"]);
  if (waiting.waiting) return phase === "build" ? { kind: "waiting", title: waiting.line, line: "", frac: -1 } : { kind: "waiting", title: "Wave in progress", line: "You join at the next build", frac: -1 };
  if (phase === "extract") return { kind: "extract", title: "You're flying out", line: "Watch the TV", frac: -1 };
  if (!me) return NO_STATUS;
  if (me.status === "downed") {
    const secs = Math.max(0, Math.ceil(me.downedTicksLeft / TICK_RATE_HZ));
    if (me.reviveProgress > 0) return { kind: "revived", title: "Being revived", line: `Downed · ${secs} s left`, frac: me.reviveProgress / REVIVE_FULL };
    return { kind: "downed", title: `Downed · ${secs} s`, line: "A teammate can revive you", frac: Math.min(1, me.downedTicksLeft / ticksFor(fullS)) };
  }
  if (me.status === "out") return { kind: "out", title: "You're out", line: "Back after this wave", frac: -1 };
  if (isHeldByGrabber(me)) return { kind: "held", title: "A Grabber has you", line: "Teammates: kill it!", frac: -1 };
  return NO_STATUS;
}

function weapon(balance: Balance, me: PlayerStateView, slot: 0 | 1): ControllerWeapon | null {
  const id = slot === 0 ? me.weapon0 : me.weapon1;
  if (id === "" || !balance.weapons[id]) return null;
  const stats = weaponStats(balance, id);
  const raw = slot === 0 ? me.ammo0 : me.ammo1;
  const reload = slot === 0 ? me.reloadTicks0 : me.reloadTicks1;
  const flame = isFlame(stats);
  const mag = hasMagazine(stats) ? stats.magazine : 0;
  const share = flame ? fuelPercent(raw, stats) / 100 : mag > 0 ? raw / mag : -1;
  const active = me.active === slot;
  const swap = ticksFor(balance.player.swapS);
  const state = active && me.swapTicks > 0 ? "SWAP" : active && reload > 0 && share >= 0 ? "RELOAD" : "";
  const progress = state === "SWAP" ? (swap - me.swapTicks + 1) / swap : state === "RELOAD" && (flame || hasMagazine(stats)) ? 1 - reload / ticksFor(reloadSecondsFor(me, stats)) : share;
  return {
    name: id.replace(/_/g, " ").toUpperCase(),
    tier: hudTierMark(slot === 0 ? me.level0 : me.level1),
    ammo: flame ? `${fuelPercent(raw, stats)} %` : mag > 0 ? `${raw} / ${mag}` : "",
    fill: progress < 0 ? -1 : Math.min(1, Math.max(0, progress)),
    state,
    low: share >= 0 && share < 0.25,
  };
}

/** What the controller shows of the room's state. Built on a patch, not per frame. */
export function controllerView(balance: Balance, state: RunStateView, myId: string): ControllerView {
  const me = state.players.get(myId);
  const status = controllerStatus(me, state.phase, balance.player.downedS);
  let readyCount = 0;
  let readyTotal = 0;
  state.players.forEach((p) => {
    if (p.waiting || p.heldUntilTick > 0) return;
    readyTotal++;
    if (p.buildReady) readyCount++;
  });
  const here = me !== undefined && !me.waiting;
  const item = here ? consumableAt(balance, me.consumable) : null;
  const active = me?.active === 1 ? 1 : 0;
  return {
    phase: state.phase,
    slot: me?.slot ?? 0,
    frozen: state.frozen,
    name: me?.name ?? "",
    hp: here ? me.hp : 0,
    maxHp: here ? me.maxHp : 0,
    money: here ? me.wallet : 0,
    waveLine: waveLine({ wave: state.wave, remaining: state.remaining, buildSecs: state.phase === "build" ? Math.ceil(state.buildTicksLeft / TICK_RATE_HZ) : -1, endless: state.endless, voting: state.phase === "vote", extracting: state.phase === "extract" }, true),
    status,
    weapon: here ? weapon(balance, me, active) : null,
    other: here ? weapon(balance, me, active === 0 ? 1 : 0) : null,
    consumable: item !== null && here && me.consumableCount > 0 ? { name: consumableStats(balance, item)?.name ?? item, count: me.consumableCount } : null,
    active: here && me.status === "alive" && state.phase !== "extract",
    readyCount,
    readyTotal,
  };
}
