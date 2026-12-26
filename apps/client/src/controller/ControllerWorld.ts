import { NO_SYSTEMS, addPlayer, createWorld, removePlayer, ticksFor, type Balance, type DistrictMap, type PlayerInput, type PlayerState, type PlayerStateView, type RunStateView, type World } from "@topdown/shared";
import { LocalFireClock } from "../net/localFire";
import { mirrorBuildings } from "../net/mirrorBuildings";
import { mirrorDecay } from "../net/mirrorDecay";
import { mirrorObjective } from "../net/mirrorObjective";
import { mirrorPlayer } from "../net/mirrorPlayer";
import { Predictor } from "../net/prediction";

/**
 * Story 16.7: what a controller knows of the map: the players, the buildings and my survivor's own steps, by the phone
 * game's parts (`Predictor`, the mirrors). Nothing is drawn. It is what a placement is checked against, so a carried
 * building has the same cell and the same colour as in the phone game. No horde: a build phase has none.
 */
export class ControllerWorld {
  readonly world: World;
  readonly predictor: Predictor;
  private readonly fireClock: LocalFireClock;
  private readonly reviveTicksTotal: number;
  private state: RunStateView | undefined;

  constructor(
    balance: Balance,
    map: DistrictMap,
    private readonly playerId: string,
  ) {
    this.world = createWorld({ balance, seed: 0, map, systems: NO_SYSTEMS, loot: { off: true } });
    this.predictor = new Predictor(balance, map, playerId);
    this.fireClock = new LocalFireClock(balance);
    this.reviveTicksTotal = ticksFor(balance.player.reviveS);
  }

  /** One input went out: my survivor moves now (the weapon in hand can slow it). */
  sent(input: PlayerInput, me: PlayerStateView | undefined): void {
    this.predictor.applyLocal(input, this.fireClock.moveWeapon, this.fireClock.moveSwapping);
    this.fireClock.step(input, me);
  }

  /** A new patch: the server's word on my survivor, with the map it moved on. */
  patch(state: RunStateView): void {
    const p = this.predictor;
    p.syncBuildings(state.buildings);
    p.syncDecay(state.decayStage, state.decayVariants, state.decayFiresOut);
    p.syncObjective(state.objective);
    p.syncBoss(state.boss);
    const me = state.players.get(this.playerId);
    if (!me) return;
    p.reconcile(me.ackSeq, me.x, me.y, me.status, me.slowTicks, me.slowPct, me.knockTicks, me.knockDx, me.knockDy, me.knockStepMm, me.gear, me.grab);
    this.fireClock.ack(me.ackSeq);
  }

  /** Every frame: the World as the state has it, my survivor at the step fraction `alpha`. In a wave only its clock and me. */
  frame(dtS: number, state: RunStateView | undefined, alpha: number): void {
    this.predictor.frame(dtS);
    if (!state || state.phase === "lobby") return;
    const w = this.world;
    this.state = state;
    if (state.phase === "build") {
      w.players.forEach(this.dropMissing);
      state.players.forEach(this.addMissing);
      w.players.forEach(this.writePlayer);
      mirrorBuildings(state.buildings, w);
      mirrorDecay(w, state.decayStage, state.decayVariants, state.decayFiresOut);
      mirrorObjective(w, state.objective);
    }
    this.state = undefined;
    const me = w.players.get(this.playerId);
    if (me && this.predictor.ready) {
      me.x = me.prevX = this.predictor.renderX(alpha);
      me.y = me.prevY = this.predictor.renderY(alpha);
      me.facingX = this.predictor.facingX;
      me.facingY = this.predictor.facingY;
    }
    w.run.phase = state.phase;
    w.run.buildTicksLeft = state.buildTicksLeft;
    w.waves.number = state.wave;
    w.tick = state.tick;
  }

  // as `NetSimHost`: a teammate on hold or waiting has no body on the map
  private away(s: PlayerStateView | undefined, id: string): boolean {
    return !s || ((s.heldUntilTick > 0 || s.waiting === true) && id !== this.playerId);
  }
  private readonly dropMissing = (_p: PlayerState, id: string): void => {
    if (this.away(this.state?.players.get(id), id)) removePlayer(this.world, id);
  };
  private readonly addMissing = (s: PlayerStateView, id: string): void => {
    if (!this.away(s, id) && !this.world.players.has(id)) addPlayer(this.world, id, s.x, s.y);
  };
  private readonly writePlayer = (p: PlayerState): void => {
    const s = this.state?.players.get(p.id);
    if (!s) return;
    mirrorPlayer(this.world.balance, p, s, this.reviveTicksTotal);
    p.x = p.prevX = s.x;
    p.y = p.prevY = s.y;
  };
}
