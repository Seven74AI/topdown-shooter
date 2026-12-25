import { consumableAt, createSlot, type Balance, type PlayerState, type PlayerStateView, type WeaponSlot } from "@topdown/shared";

/**
 * One player of the room's state in a mirror World: everything but where they stand and look (each host has its own way
 * for that). `reviveTicksTotal`: a revive's ticks when the server sends no need.
 */
export function mirrorPlayer(balance: Balance, p: PlayerState, s: PlayerStateView, reviveTicksTotal: number): void {
  p.hp = s.hp;
  p.maxHp = s.maxHp;
  p.gear = s.gear; // Story 5.11: HUD icons, shop "Owned", the reviver's kit (the predictor has its own copy)
  p.protectTicks = s.protectTicks; // Story 8.1 (D3): the renderer blinks a spawn-protected body
  p.unlocks = (s.unlocks ?? 0) >>> 0; // Story 7.4: the build bar and consumables read the local mask
  p.trainHp = s.trainHp ?? 0; // Story 7.5: Results' Training column; the predicted reload reads trainReload
  p.trainDmg = s.trainDmg ?? 0;
  p.trainMoney = s.trainMoney ?? 0;
  p.trainReload = s.trainReload ?? 0;
  p.consumable = consumableAt(balance, s.consumable); // Story 5.12: the slot is server truth (never predicted)
  p.consumableCount = p.consumable === null ? 0 : s.consumableCount;
  p.status = s.status;
  // Story 8.2 (J4): while I wait (not in the server World) my mirror body is "out": not drawn, the camera spectates.
  if (s.waiting === true) p.status = "out";
  p.buildReady = s.buildReady;
  p.vote = s.vote ?? 0; // Story 6.11
  p.slowTicksLeft = s.slowTicks; // Story 3.9: the slowed look (the predictor has its own copy)
  p.slowPct = s.slowPct;
  p.knockTicks = s.knockTicks; // Story 5.7: mirrored for the look (the predictor has its own copy)
  p.knockDx = s.knockDx;
  p.knockDy = s.knockDy;
  p.knockStepMm = s.knockStepMm;
  applyDowned(p, s, reviveTicksTotal);
  // Story 3.2: money is server truth (schema), never predicted.
  p.wallet = s.wallet;
  p.earned = s.earned;
  const lo = p.loadout;
  lo.active = s.active === 1 ? 1 : 0;
  lo.swapTicks = s.swapTicks;
  lo.slots[0] = syncSlot(balance, lo.slots[0], s.weapon0, s.ammo0, s.reloadTicks0, s.level0) ?? lo.slots[0];
  lo.slots[1] = syncSlot(balance, lo.slots[1], s.weapon1, s.ammo1, s.reloadTicks1, s.level1);
}

/** Story 2.8: countdown and revive progress (0–255 → ticks) from the latest state. */
function applyDowned(p: PlayerState, s: PlayerStateView, reviveTicksTotal: number): void {
  p.downedTicksLeft = s.downedTicksLeft;
  // Story 5.11 review L2: progress is of the server's synced need (fastest kit in reach), never re-derived here.
  p.reviveNeedTicks = s.reviveNeed;
  p.reviveTicks = Math.round((s.reviveProgress / 255) * (s.reviveNeed > 0 ? s.reviveNeed : reviveTicksTotal));
}

/** Reuses the slot object unless the weapon changed ("" = empty). */
function syncSlot(balance: Balance, slot: WeaponSlot | null, weapon: string, ammo: number, reloadTicks: number, level: number): WeaponSlot | null {
  if (weapon === "" || !balance.weapons[weapon]) return null;
  const out = slot && slot.weapon === weapon ? slot : createSlot(balance, weapon);
  out.ammo = ammo;
  out.reloadTicks = reloadTicks;
  out.level = level > 0 ? level : 1; // Story 5.1: server truth (0 only for an empty slot); HUD and shop read it
  return out;
}
