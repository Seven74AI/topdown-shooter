import { DROP_PHASE, OBJECTIVE_STATE, applyObjectiveSolids, type ObjectiveStateView, type World } from "@topdown/shared";

/**
 * Story 14.5: the room's side objective into a client World's `world.objective` (the mirror: views, HUD, the build ghost;
 * the Predictor: what my survivor bumps into), then its solid boxes with the shared `applyObjectiveSolids`. Everything the
 * view needs is the server's own: a late join, a reconnect and a woken tab draw the right moment. `level` as the event's crate.
 */
export function mirrorObjective(world: World, s: Readonly<ObjectiveStateView> | undefined): void {
  const o = world.objective;
  if (!s || s.kind === 255) {
    o.kind = -1;
    o.state = OBJECTIVE_STATE.NONE;
    o.drop.phase = DROP_PHASE.NONE;
    o.solid = 0;
    applyObjectiveSolids(world);
    return;
  }
  o.kind = s.kind;
  o.look = s.look;
  o.state = s.state;
  o.stateTick = s.stateTick;
  o.x = s.x / 100;
  o.y = s.y / 100;
  o.progress = s.progress;
  o.solid = s.solid;
  o.openTick = s.openTick;
  const d = o.drop;
  d.phase = s.dropPhase;
  d.phaseTick = s.dropPhaseTick;
  d.x = s.dropX / 100;
  d.y = s.dropY / 100;
  d.weapon = s.dropWeapon === 255 ? -1 : s.dropWeapon;
  d.level = world.balance.events.supplyDrop.level;
  d.claimSlot = s.dropClaimSlot === 255 ? -1 : s.dropClaimSlot;
  d.claimTicks = s.dropClaimTicks;
  applyObjectiveSolids(world);
}
