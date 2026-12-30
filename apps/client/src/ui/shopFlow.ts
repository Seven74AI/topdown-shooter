import { ALL_UNLOCKED, allGear, cardCatalog, cardPrice, inPoolOnly, shopConsumables, upgradePriceTable, weaponName, type Balance, type ShopOfferView, type World } from "@topdown/shared";
import type { SimHost } from "../sim/SimHost";
import { cardStatLines } from "./cardStats";
import { shopStep, shopStore, type ShopInput, type ShopState } from "./shopStore";

/** Where a shop's state lives: the page's one store, or a TV seat's own (Story 17.4: four shops open at once). */
export interface ShopStateStore {
  get(): ShopState;
  set(state: ShopState): void;
}

/** Who the shop buys from: the Game scene's host, or a controller's (Story 16.7). */
export type ShopHost = Pick<SimHost, "shopOffer" | "takeShopAnswer" | "buyCard" | "reroll" | "upgradeWeapon" | "buyItem"> & { readonly world: Readonly<World>; readonly localPlayerId: string };

const SHOP_CLOSE: ShopInput = Object.freeze({ type: "close" });
const shopTime: { type: "time"; nowMs: number } = { type: "time", nowMs: 0 };
/** Story 5.13: the per-frame offer feed (reused: no allocation per frame). */
const shopOffer: { type: "offer"; offer: ShopOfferView | null; build: number } = { type: "offer", offer: null, build: -1 };

/** Story 7.4 (K5): my unlock mask (the World's copy: solo from progress, online from the schema); every unlock if unknown. */
export function localUnlocks(host: { readonly world: { readonly players: ReadonlyMap<string, { readonly unlocks: number }> }; readonly localPlayerId: string }): number {
  return host.world.players.get(host.localPlayerId)?.unlocks ?? ALL_UNLOCKED;
}

/** Whose weapon names the messages use (reused: no function made per call). */
let names: Readonly<Balance> | null = null;
const nameOfWeapon = (id: string): string => (names ? weaponName(names, id) : id);

/** One step of the shop's state machine, and its effect (a purchase or an upgrade). */
export function shopInput(host: ShopHost | null, input: ShopInput, store: ShopStateStore = shopStore): void {
  names = host ? host.world.balance : null;
  const r = shopStep(store.get(), input, nameOfWeapon);
  store.set(r.state);
  const e = r.effect;
  if (e === null || !host) return;
  if (e.type === "card") host.buyCard(e.card, e.item, e.slot); // Story 5.13
  else if (e.type === "reroll") host.reroll();
  else if (e.type === "upgrade") host.upgradeWeapon(e.weapon); // Story 5.1
  else host.buyItem(e.item); // Story 5.12 consumables
}

export function closeShop(host: ShopHost | null, store: ShopStateStore = shopStore): void {
  if (store.get().open) shopInput(host, SHOP_CLOSE, store);
}

/** Opens it with the card catalog and each item's price for this build (`cardPrice`, the server's function: Story 5.13, F9). */
export function openShop(host: ShopHost, store: ShopStateStore = shopStore): void {
  const balance = host.world.balance;
  const build = host.world.waves.number;
  const catalog = cardCatalog(balance);
  const cardPrices: Record<string, number> = {};
  for (const c of catalog) cardPrices[c.id] = cardPrice(balance, c.id, build) ?? c.basePrice;
  shopInput(host, { type: "open", catalog, cardPrices, cardStats: cardStatLines(balance), upgradePrices: upgradePriceTable(balance), maxLevel: balance.shop.upgrades.maxLevel, gear: allGear(balance), consumables: inPoolOnly(shopConsumables(balance), localUnlocks(host)) }, store); // Story 7.4 (K5)
}

/**
 * Every frame: the purchase answers (dropped while closed: the World already has the result), and while open my offer, my
 * wallet and weapons when they change, and the clock for the pending timeout. `wallet`: as shown (pending prices off).
 */
export function feedShop(host: ShopHost, wallet: number, nowMs: number, store: ShopStateStore = shopStore): void {
  for (let a = host.takeShopAnswer(); a !== null; a = host.takeShopAnswer()) shopInput(host, { type: "answer", answer: a }, store);
  if (!store.get().open) return;
  // Story 5.13: my offer (solo: world.shop; online: the latest shop.offered) and the build it must match.
  shopOffer.offer = host.shopOffer();
  shopOffer.build = host.world.waves.number;
  // (17.4 review L2: nothing to step when the offer and the build are the ones the state has; four TV seats feed every frame)
  const was = store.get();
  if (was.offer !== shopOffer.offer || was.build !== shopOffer.build) shopInput(host, shopOffer, store);
  const s = store.get();
  const me = host.world.players.get(host.localPlayerId);
  if (me) {
    const w0 = me.loadout.slots[0].weapon;
    const w1 = me.loadout.slots[1]?.weapon ?? null;
    // Story 5.1: levels from the World (online: the state mirror), so the shop shows server truth.
    const l0 = me.loadout.slots[0].level;
    const l1 = me.loadout.slots[1]?.level ?? 0;
    // Story 5.11: the owned gear from the World (online: the state's `gear`), never the tap.
    if (wallet !== s.wallet || w0 !== s.slots[0] || w1 !== s.slots[1] || l0 !== s.levels[0] || l1 !== s.levels[1] || me.gear !== s.gearMask || me.consumable !== s.slotItem || me.consumableCount !== s.slotCount) {
      // Story 5.12: and my consumable slot (server truth online).
      shopInput(host, { type: "sync", wallet, slots: [w0, w1], levels: [l0, l1], gearMask: me.gear, slotItem: me.consumable, slotCount: me.consumableCount }, store);
    }
  }
  if (s.pending !== null) {
    shopTime.nowMs = nowMs;
    shopInput(host, shopTime, store);
  }
}
