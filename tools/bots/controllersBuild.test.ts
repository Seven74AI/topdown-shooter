import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { ColyseusTestServer } from "@colyseus/testing";
import { C2S, HAND_LOOK, S2C, buildingStats, buildingTypeIds, cardPrice, ownedCount, skipWave, type Building, type World } from "@topdown/shared";
import { TvHands } from "../../apps/client/src/net/tvHands";
import { placeRefusalText } from "../../apps/client/src/scenes/placement";
import { shopStore } from "../../apps/client/src/ui/shopStore";
import { bootTestServer } from "../../apps/server/src/test/bootTestServer";
import { autoReconnect, sleep } from "../../apps/server/src/test/screenKit";
import { Phone, startPhones } from "./controllerPhone";

/**
 * Story 16.7: shopping and building with controllers (`ControllerGame` on real connections, played with fingers) on a
 * real server with a TV: every action, all four at once, the same cell, the last money, the wave, a lost line, a lost TV.
 */
let colyseus: ColyseusTestServer;
beforeAll(async () => {
  ({ colyseus } = await bootTestServer());
});
afterEach(async () => {
  await colyseus.cleanup();
});
afterAll(async () => {
  await colyseus.shutdown();
});

const WOOD = "wood_barricade";
const soon = { timeout: 5000 };

async function start(games = 4) {
  const r = await startPhones(colyseus, games);
  const hands = new TvHands();
  r.t.tv.onMessage(S2C.BUILDING_HAND_SHOWN, (m: unknown) => hands.receive(m));
  const { w } = r;
  // everyone on open ground of their own, with money
  const spots = [[-3, -3], [3, -3], [-3, 3], [3, 3]] as const;
  const c = { ...w.players.get("p0")! };
  [...w.players.values()].forEach((p, i) => {
    p.x = p.prevX = c.x + spots[i]![0];
    p.y = p.prevY = c.y + spots[i]![1];
    p.wallet = 2000;
    p.unlocks = 0xffffffff;
  });
  w.run.buildTicksLeft = 20 * 600;
  await vi.waitFor(() => {
    for (const p of r.phones) {
      expect(p.host.mirror.predictor.renderX(1)).toBeCloseTo(w.players.get(p.host.localPlayerId)!.x, 1);
      expect(p.screen?.view.money).toBe(2000);
    }
  }, soon);
  return { ...r, hands };
}

const wallet = (w: World, i: number): number => w.players.get(`p${i}`)!.wallet;
const mine = (w: World, i: number): Building[] => w.buildings.list.filter((b) => b.ownerId === `p${i}`);

/** Turns until the building in hand can stand there (the spawn square is open, but not every side of it). */
async function findPlace(p: Phone): Promise<void> {
  for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]] as const) {
    p.walk(dx, dy);
    await sleep(120);
    p.walk(0, 0);
    await sleep(700); // the reason is held a moment, and the TV shows the cell
    if (p.screen?.build?.carry?.ok) return;
  }
  throw new Error(`no place: ${p.screen?.build?.carry?.reason}`);
}

describe("shop and building with controllers on a real server", () => {
  it("carry → the TV shows it green in front of me → Place: it stands on that cell, paid; the next one is in hand and stands where it was shown; Undo gives each back", async () => {
    const { t, w, phones, hands } = await start(1);
    const p = phones[0]!;
    expect(p.screen!.shown).toMatchObject({ shop: true, build: true, place: false, undo: false });
    await p.pick(WOOD);
    expect(p.screen!.shown).toMatchObject({ shop: false, build: false, place: true, rotate: true, cancel: true, swap: false, consumable: false, ready: true });
    await findPlace(p);
    const shown = { ...hands.live(0)! };
    expect(shown).toMatchObject({ typeIdx: buildingTypeIds(w.balance).indexOf(WOOD), look: HAND_LOOK.ok });
    await p.tap("place");
    await vi.waitFor(() => expect(mine(w, 0)).toHaveLength(1), soon);
    expect(mine(w, 0)[0]).toMatchObject({ type: WOOD, gx: shown.gx, gy: shown.gy, rot: shown.rot });
    const price = buildingStats(w.balance, WOOD)!.price;
    expect(wallet(w, 0)).toBe(2000 - price);
    await vi.waitFor(() => expect(p.screen).toMatchObject({ build: { carry: { label: `Wood barricade · $${price}` }, owned: 1, undo: true }, view: { money: 2000 - price } }), soon);
    // the chain's second one, on the cell the TV shows
    await sleep(700);
    if (!p.screen!.build!.carry!.ok) await findPlace(p);
    const next = { ...hands.live(0)! };
    expect(next.gx !== shown.gx || next.gy !== shown.gy).toBe(true);
    await p.tap("place");
    await vi.waitFor(() => expect(mine(w, 0)).toHaveLength(2), soon);
    expect(mine(w, 0)[1]).toMatchObject({ gx: next.gx, gy: next.gy, rot: next.rot });
    expect(wallet(w, 0)).toBe(2000 - 2 * price);
    await sleep(350);
    await p.tap("undoHeld"); // the newest one
    await vi.waitFor(() => expect(mine(w, 0).map((b) => [b.gx, b.gy])).toEqual([[shown.gx, shown.gy]]), soon);
    expect(wallet(w, 0)).toBe(2000 - price);
    await p.tap("cancel");
    await vi.waitFor(() => expect(hands.live(0)).toBeNull(), soon);
    expect(p.screen!.shown.shop).toBe(true);
    expect(t.room.controller!.world.run.phase).toBe("build");
  });

  it("Rotate turns it on the TV; by the building: upgrade, repair, move and sell, with the TV's mark; a teammate's offers only Repair", async () => {
    const { w, phones, hands } = await start(1);
    const p = phones[0]!;
    await p.pick(WOOD);
    await findPlace(p);
    const rot = hands.live(0)!.rot;
    await p.tap("rotate");
    await vi.waitFor(() => expect(hands.live(0)!.rot).toBe((rot + 1) % 4), soon);
    for (let i = 0; i < 3; i++) {
      await sleep(150);
      await p.tap("rotate");
    }
    await sleep(500);
    await p.tap("place");
    await vi.waitFor(() => expect(mine(w, 0)).toHaveLength(1), soon);
    const b = mine(w, 0)[0]!;
    await sleep(200);
    await p.tap("cancel");
    await vi.waitFor(() => expect(p.screen!.build!.near).toMatchObject({ name: "Wood barricade" }), soon);
    expect(p.screen!.build!.near!.buttons.map((n) => `${n.label} ${n.price} ${n.off}`)).toEqual(["Repair $20 true", "Upgrade $50 false", "Take back +$40 false", "Move  false"]);
    await vi.waitFor(() => expect(hands.live(0)).toMatchObject({ typeIdx: -1, id: b.id }), soon);
    b.hp = 40;
    b.maxHp = buildingStats(w.balance, WOOD)!.hp;
    await vi.waitFor(() => expect(p.screen!.build!.near!.buttons[0]!.off).toBe(false), soon);
    await sleep(350);
    let before = wallet(w, 0);
    await p.tap("repair");
    await vi.waitFor(() => expect(b.hp).toBe(b.maxHp), { ...soon, interval: 1 });
    expect(wallet(w, 0)).toBe(before - 20);
    // the phone has the answer too: until then its buttons are grey and take no tap
    await vi.waitFor(() => expect(p.screen!.build!.near!.buttons.map((n) => n.off)).toEqual([true, false, false, false]), soon);
    await p.tap("upgrade");
    await vi.waitFor(() => expect(b.type).toBe("reinforced_barricade"), soon);
    expect(wallet(w, 0)).toBe(before - 70);
    // move: it starts where it stands, the stick takes it along
    await vi.waitFor(() => expect(p.screen!.build!.near!.name).toBe("Reinforced barricade"), soon);
    await sleep(350); // the buttons wait a moment on the new tier (review M3)
    const from = { gx: b.gx, gy: b.gy };
    before = wallet(w, 0);
    await p.tap("move");
    await vi.waitFor(() => expect(hands.live(0)).toMatchObject({ id: b.id, ...from }), soon);
    expect(p.screen!.build!.carry!.label).toBe("Move Reinforced barricade · free");
    for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]] as const) {
      p.walk(dx, dy);
      await sleep(250);
      p.walk(0, 0);
      await sleep(600);
      const h = hands.live(0)!;
      if (p.screen!.build!.carry!.ok && (h.gx !== from.gx || h.gy !== from.gy)) break;
    }
    const to = { ...hands.live(0)! };
    await p.tap("place");
    await vi.waitFor(() => expect({ gx: b.gx, gy: b.gy, rot: b.rot }).toEqual({ gx: to.gx, gy: to.gy, rot: to.rot }), soon);
    expect(b.gx !== from.gx || b.gy !== from.gy).toBe(true);
    expect(wallet(w, 0)).toBe(before);
    // a teammate's: only Repair
    b.ownerId = "p1";
    w.buildings.version++;
    const me = w.players.get("p0")!;
    me.x = me.prevX = b.maxX + 0.8;
    me.y = me.prevY = (b.minY + b.maxY) / 2;
    await vi.waitFor(() => expect(p.screen!.build!.near?.buttons.map((n) => n.id)).toEqual(["repair"]), soon);
    b.ownerId = "p0";
    w.buildings.version++;
    await vi.waitFor(() => expect(p.screen!.shown.sell).toBe(true), soon);
    await sleep(350);
    await p.tap("sell");
    await vi.waitFor(() => expect(mine(w, 0)).toHaveLength(0), soon);
    expect(wallet(w, 0)).toBeGreaterThan(before);
  });

  it("the shop: a card, a reroll and a consumable with today's rules; it closes when the wave starts", async () => {
    const { w, phones } = await start(1);
    const p = phones[0]!;
    await p.tap("shop");
    await vi.waitFor(() => expect(shopStore.get()).toMatchObject({ open: true, wallet: 2000 }), soon);
    await vi.waitFor(() => expect(shopStore.get().offer).toBeTruthy(), soon);
    p.walk(1, 0);
    const at = w.players.get("p0")!.x;
    const rev = shopStore.get().offer!.rev;
    p.game.build.shopAction({ type: "reroll" } as never);
    await vi.waitFor(() => expect(shopStore.get().offer!.rev).toBeGreaterThan(rev), soon);
    expect(w.players.get("p0")!.x).toBeCloseTo(at, 3); // I stand still in the shop
    p.walk(0, 0);
    const cash = wallet(w, 0);
    p.host.buyItem("medkit");
    await vi.waitFor(() => expect(wallet(w, 0)).toBeLessThan(cash), soon);
    await vi.waitFor(() => expect(shopStore.get().wallet).toBe(wallet(w, 0)), soon);
    const o = shopStore.get().offer!;
    const card = o.cards.findIndex((_, i) => (o.sold & (1 << i)) === 0);
    const before = wallet(w, 0);
    const price = cardPrice(w.balance, o.cards[card]!, w.waves.number)!;
    expect(price).toBeGreaterThan(0);
    p.host.buyCard(card, o.cards[card]!, null);
    await vi.waitFor(() => expect(wallet(w, 0)).toBe(before - price), soon);
    await vi.waitFor(() => expect(shopStore.get().offer!.sold & (1 << card)).not.toBe(0), soon);
    await vi.waitFor(() => expect(shopStore.get().wallet).toBe(before - price), soon);
    skipWave(w);
    w.run.buildTicksLeft = 1;
    await vi.waitFor(() => expect(w.run.phase).toBe("wave"), soon);
    await vi.waitFor(() => expect(shopStore.get().open).toBe(false), soon);
    expect(p.screen!.shown.shop).toBe(false);
  });

  it("all four carry and place at the same time; on one cell the server takes one and the others read why; the last money buys one", async () => {
    const { w, phones, hands } = await start(4);
    await Promise.all(phones.map((p) => p.pick(WOOD)));
    await Promise.all(phones.map(findPlace));
    expect([0, 1, 2, 3].every((i) => hands.live(i)?.look === HAND_LOOK.ok)).toBe(true);
    const cells = [0, 1, 2, 3].map((i) => ({ gx: hands.live(i)!.gx, gy: hands.live(i)!.gy }));
    await Promise.all(phones.map((p) => p.tap("place")));
    await vi.waitFor(() => expect(w.buildings.list).toHaveLength(4), soon);
    for (let i = 0; i < 4; i++) expect(mine(w, i)[0]).toMatchObject(cells[i]!);
    await Promise.all(phones.map((p) => p.tap("cancel")));
    // the same cell: two stand on one spot, facing the same way
    const a = w.players.get("p0")!;
    const b = w.players.get("p1")!;
    b.x = b.prevX = a.x;
    b.y = b.prevY = a.y;
    a.wallet = b.wallet = buildingStats(w.balance, WOOD)!.price;
    await sleep(500);
    await phones[0]!.pick(WOOD);
    await phones[1]!.pick(WOOD);
    for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]] as const) {
      for (const p of phones.slice(0, 2)) p.walk(dx, dy);
      await sleep(60);
      for (const p of phones.slice(0, 2)) p.walk(0, 0);
      b.x = b.prevX = a.x;
      b.y = b.prevY = a.y;
      await sleep(700);
      if (hands.live(0)!.look === HAND_LOOK.ok && hands.live(0)!.gx === hands.live(1)!.gx && hands.live(0)!.gy === hands.live(1)!.gy) break;
    }
    expect({ gx: hands.live(1)!.gx, gy: hands.live(1)!.gy }).toEqual({ gx: hands.live(0)!.gx, gy: hands.live(0)!.gy });
    await Promise.all(phones.slice(0, 2).map((p) => p.tap("place")));
    await vi.waitFor(() => expect(w.buildings.list).toHaveLength(5), soon);
    const loser = mine(w, 0).length === 2 ? 1 : 0;
    await vi.waitFor(() => expect(phones[loser]!.screen!.build!.note).toBe(placeRefusalText("blocked", w.balance)), soon);
    expect(wallet(w, loser)).toBe(buildingStats(w.balance, WOOD)!.price); // nothing charged
    expect(wallet(w, 1 - loser)).toBe(0);
    expect(ownedCount(w, `p${loser}`)).toBe(1);
  });

  it("put away with nothing charged: the wave starts, my line drops, I go down, the TV goes away", async () => {
    const { t, w, phones, hands } = await start(2);
    const p = phones[0]!;
    // the line
    await p.pick(WOOD);
    await vi.waitFor(() => expect(hands.live(0)).toBeTruthy(), soon);
    await p.dropAndReturn();
    await vi.waitFor(() => expect(p.screen!.shown.build).toBe(true), soon);
    expect(p.screen!.build!.carry).toBeNull();
    // down
    await sleep(400);
    await p.pick(WOOD);
    const me = w.players.get("p0")!;
    me.status = "downed";
    me.downedTicksLeft = 400;
    await vi.waitFor(() => expect(hands.live(0)).toBeNull(), soon);
    expect(p.screen!.build!.carry).toBeNull();
    expect(p.screen!.shown.build).toBe(false);
    me.status = "alive";
    await vi.waitFor(() => expect(p.screen!.shown.build).toBe(true), soon);
    // the wave, on the very moment of a Place: either it stands and is paid, or nothing is charged
    await sleep(400);
    await p.pick(WOOD);
    await findPlace(p);
    w.run.buildTicksLeft = 1;
    await p.tap("place");
    await vi.waitFor(() => expect(w.run.phase).toBe("wave"), soon);
    await vi.waitFor(() => expect(p.game.build.carrying).toBe(false), soon);
    await sleep(300);
    expect(wallet(w, 0)).toBe(2000 - mine(w, 0).length * buildingStats(w.balance, WOOD)!.price);
    expect(p.screen!.shown).toMatchObject({ shop: false, build: false, place: false, cancel: false, rotate: false, ready: false });
    // back in a build, the TV goes
    skipWave(w);
    await vi.waitFor(() => expect(w.run.phase).toBe("build"), { timeout: 8000 });
    await vi.waitFor(() => expect(p.screen!.shown.build).toBe(true), soon);
    await sleep(400);
    await p.pick(WOOD);
    const cash = wallet(w, 0);
    autoReconnect(t.tv, false);
    void t.tv.leave(false);
    await vi.waitFor(() => expect(t.room.state.frozen).toBe(true), soon);
    await vi.waitFor(() => expect(p.game.build.carrying).toBe(false), soon);
    expect(p.screen!.shown.place).toBe(false);
    p.host.session.room.send(C2S.BUILDING_HAND, { type: WOOD, gx: 1, gy: 1, rot: 0, look: 0, id: 0 }); // no TV: nothing breaks
    await sleep(100);
    expect(wallet(w, 0)).toBe(cash);
  });
});
