import { skipWave } from "@topdown/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PAD } from "../../apps/client/src/input/fakeGamepad";
import { SEAT_MENU } from "../../apps/client/src/net/tvSeatRun";
import { KB_CHAIR } from "../../apps/client/src/net/tvChairStore";
import { SEAT_BTN } from "../../apps/client/src/net/tvSeats";
import { sleep, startSeatsRig, until, type SeatsRig } from "./tvSeatsRig";

/**
 * Story 17.4: every seat's own shop, building, Ready and menu on the TV, on a real server (one room connection per
 * seat, fake controllers, the game's own TV host). The server is unchanged: each seat's purchases and buildings are its
 * own connection's, so each spends only its own wallet.
 */
let rig: SeatsRig | null = null;
afterEach(async () => {
  await rig?.stop();
  rig = null;
  vi.unstubAllEnvs();
});
const seated = (r: SeatsRig): number => r.seats.seats.filter((s) => s.room !== null && s.slot >= 0).length;
/** `n` controllers sit down, ready, and the host's seat starts: the first build phase, every shop opening by itself. */
async function run(n: number, waves = false): Promise<SeatsRig> {
  if (!waves) vi.stubEnv("DEV_NO_WAVES", "1");
  const r = (rig = await startSeatsRig());
  for (let i = 0; i < n; i++) {
    r.plug(i);
    await r.press(i, PAD.a);
    await until(`seat ${i} in the room`, () => seated(r) === i + 1 && r.server.members.size === i + 1);
  }
  for (let i = 0; i < n; i++) await r.press(i, PAD.a);
  await r.press(0, PAD.start);
  await until("the run", () => r.server.controller?.world.run.phase === "build", 20_000);
  await r.enterRun();
  await until("every survivor played on the TV", () => r.seats.seats.every((s) => r.host!.tvSurvivors[s.slot]!.ready && r.host!.tvSurvivors[s.slot]!.local));
  return r;
}
const guard = (r: SeatsRig): number => r.world().balance.controls.pad.menu.openGuardMs;
const quiet = (r: SeatsRig): number => r.world().balance.controls.pad.build.readyQuietMs;
const kinds = (r: SeatsRig): string[] => r.seats.get().seats.map((s) => s.panel?.kind ?? "");
/** A tile just taken is not placed by the same burst of presses (`controls.build.barQuietMs`). */
const settle = (r: SeatsRig): Promise<void> => sleep(r.world().balance.controls.build.barQuietMs + 60);
const mine = (r: SeatsRig, slot: number) => r.world().buildings.list.filter((b) => b.ownerId === `p${slot}`);

describe("Story 17.4: shop, building, vote and Results on the TV", () => {
  it("at the build phase's start all four shops open at once, each in its seat; mashing A buys nothing; each seat buys with its own controller and its own wallet", async () => {
    const r = await run(4);
    await until("four shops", () => kinds(r).every((k) => k === "shop"), 5000);
    for (let i = 0; i < 4; i++) r.truth(i).wallet = 1000 + i;
    await until("each seat's panel shows its own money", () => [0, 1, 2, 3].every((i) => r.seat(i).panel?.wallet === 1000 + i));
    // each seat has its own offer (the server deals one per player)
    const cards = [0, 1, 2, 3].map((i) => r.seat(i).panel!.rows.filter((x) => x.key.startsWith("card:")).map((x) => x.label));
    expect(cards.every((c) => c.length > 0)).toBe(true);
    // a press never acts on the panel that appeared under it: A again and again, from the first moment on
    for (let k = 0; k < 6; k++) await r.press(1, PAD.a);
    expect(kinds(r)[1]).toBe("shop");
    expect(r.truth(1).wallet).toBe(1001);
    expect(r.seat(1).panel!.rows.some((x) => x.tone === "sel")).toBe(false);
    // the survivors stand still while their shop is open
    const x0 = r.truth(0).x;
    r.pads[0]!.left(1, 0);
    await sleep(300);
    r.pads[0]!.left(0, 0);
    expect(Math.abs(r.truth(0).x - x0)).toBeLessThan(0.01);
    await sleep(guard(r) + 60);
    // seats 1 and 3 buy their first card at the same time; A picks, A again buys
    const key = (i: number): string => r.seat(i).panel!.rows.find((x) => x.key.startsWith("card:") && !x.off && x.tone !== "short")!.key;
    const k1 = key(1);
    const k3 = key(3);
    const name1 = r.seat(1).panel!.rows.find((x) => x.key === k1)!.label;
    await Promise.all([r.pick(1, k1), r.pick(3, k3)]);
    expect(r.seat(1).panel!.rows.find((x) => x.key === k1)!.tone).toBe("sel");
    expect(r.truth(1).wallet).toBe(1001); // one press is not a purchase
    await Promise.all([r.press(1, PAD.a), r.press(3, PAD.a)]);
    await until("both paid, each from its own wallet", () => r.truth(1).wallet < 1001 && r.truth(3).wallet < 1003);
    expect(r.truth(0).wallet).toBe(1000);
    expect(r.truth(2).wallet).toBe(1002);
    await until("the panel says what was bought, in the buyer's seat only", () => r.seat(1).panel!.status.includes(name1));
    expect(r.seat(0).panel!.status).toBe("");
    expect(r.seat(2).panel!.status).toBe("");
    await until("the bought card is gone from the buyer's list", () => r.seat(1).panel!.rows.find((x) => x.key === k1)?.off !== false);
    // a list that shrinks moves the ring to its safe line: one more A closes the shop, it never buys the next card
    await until("the ring is on Close", () => r.seat(1).ring === "close");
    expect(r.seat(3).ring).toBe("close");
    expect(r.seat(0).ring).not.toBe("close"); // the others' rings are where they were
    const w1 = r.truth(1).wallet;
    // (re-review RL1: the shop's answer starts the wait again: an A of the same mash does not even close the shop)
    await r.press(1, PAD.a);
    expect(kinds(r)[1]).toBe("shop");
    await sleep(guard(r) + 60);
    await r.press(1, PAD.a); // (on Close)
    expect(kinds(r)).toEqual(["shop", "", "shop", "shop"]);
    expect(r.truth(1).wallet).toBe(w1);
    await r.press(1, PAD.up); // ▲ opens it again (my own press: no wait)
    expect(kinds(r)[1]).toBe("shop");
    // B closes my shop only
    await r.press(1, PAD.b);
    expect(kinds(r)).toEqual(["shop", "", "shop", "shop"]);
    await r.press(1, PAD.up);
    expect(kinds(r)[1]).toBe("shop");
  });

  it("a seat builds with its own controller: ◀ ▶ take a tile, the stick carries it, X turns it, A places it from its own wallet, Y takes it back, B puts it away", async () => {
    const r = await run(2);
    await r.closeShops();
    for (const i of [0, 1]) r.truth(i).wallet = 2000;
    await until("the seats' lines show their money", () => r.seat(0).money === 2000 && r.seat(1).money === 2000);
    expect(r.seat(0).hint).not.toBe("");
    await r.press(0, PAD.right);
    await until("seat 1 holds a building", () => r.seat(0).line !== "");
    expect(r.seat(1).line).toBe(""); // the other seat's hands are empty
    const first = r.seat(0).line;
    await r.press(0, PAD.right);
    await until("the next tile", () => r.seat(0).line !== first && r.seat(0).line !== "");
    await r.press(0, PAD.left);
    await until("back to the first", () => r.seat(0).line === first);
    // the TV draws what the seat carries, in its slot
    expect(r.host!.tvHands!.live(0)!.typeIdx).toBeGreaterThanOrEqual(0);
    expect(r.host!.tvHands!.live(1)).toBeNull();
    // carrying, the survivor walks (17.2: the building goes along)
    const x = r.truth(0).x;
    r.pads[0]!.left(-1, 0); // (away from Player 2)
    await sleep(400);
    r.pads[0]!.left(0, 0);
    expect(x - r.truth(0).x).toBeGreaterThan(0.5);
    await sleep(150);
    await r.press(0, PAD.x);
    await sleep(100);
    expect(r.seat(0).line).toBe(first); // (it can stand there: the line would say why not)
    await r.press(0, PAD.a);
    await until("the server has seat 1's building", () => mine(r, 0).length === 1, 5000);
    expect(mine(r, 1)).toHaveLength(0);
    expect(r.truth(0).wallet).toBeLessThan(2000);
    expect(r.truth(1).wallet).toBe(2000);
    const paid = 2000 - r.truth(0).wallet;
    // B puts the next one away (a chain: the tile stays in the hands after a placement)
    await r.press(0, PAD.b);
    await until("hands empty", () => r.seat(0).line === "" && r.host!.tvHands!.live(0) === null);
    // Y takes the last placement back: the building is sold for what it cost
    await r.press(0, PAD.y);
    await until("taken back", () => mine(r, 0).length === 0, 5000);
    expect(r.truth(0).wallet).toBe(2000);
    expect(paid).toBeGreaterThan(0);
    // seat 2 builds at the same time as seat 1 carries
    await r.press(0, PAD.right);
    await r.press(1, PAD.right);
    await until("both carry", () => r.seat(0).line !== "" && r.seat(1).line !== "");
    await r.press(1, PAD.a); // A in the same burst as the tile's ▶: nothing is placed
    await sleep(200);
    expect(mine(r, 1)).toHaveLength(0);
    await settle(r);
    await r.press(1, PAD.a);
    await until("seat 2's building is seat 2's", () => mine(r, 1).length === 1, 5000);
    expect(mine(r, 0)).toHaveLength(0);
    expect(r.truth(0).wallet).toBe(2000);
  });

  it("▼ by a building opens its panel in the seat: Sell is that seat's, the ring starts off it, B closes", async () => {
    const r = await run(2);
    await r.closeShops();
    r.truth(0).wallet = 2000;
    await r.press(0, PAD.right);
    await until("holds a building", () => r.seat(0).line !== "");
    await settle(r);
    await r.press(0, PAD.a);
    await until("placed", () => mine(r, 0).length === 1, 5000);
    await r.press(0, PAD.b);
    await until("hands empty", () => r.seat(0).line === "");
    await r.press(0, PAD.down);
    await until("the building's panel", () => kinds(r)[0] === "act");
    expect(kinds(r)[1]).toBe("");
    const rows = r.seat(0).panel!.rows.map((x) => x.key);
    expect(rows).toContain("sell");
    expect(rows[rows.length - 1]).toBe("close");
    expect(r.seat(0).ring).toBe("close"); // review M1: a whole building: the ring starts on Close, never on Sell
    await r.press(0, PAD.b);
    expect(kinds(r)[0]).toBe("");
    expect(mine(r, 0)).toHaveLength(1);
    await r.press(0, PAD.down);
    await until("the panel again", () => kinds(r)[0] === "act");
    await r.pick(0, "sell", false);
    await r.press(0, PAD.a); // (re-review R2-L1: an A right after the ring came onto Sell sells nothing)
    await sleep(200);
    expect(mine(r, 0)).toHaveLength(1);
    await sleep(guard(r) + 60);
    await r.press(0, PAD.a);
    await until("sold", () => mine(r, 0).length === 0, 5000);
    await until("the panel closed with its building", () => kinds(r)[0] === "");
  });

  it("Ready is A with empty hands, only after the seat's buttons were quiet: closing the shop with A mashed readies nobody", async () => {
    const r = await run(2, true);
    r.world().debug.godMode = true;
    await until("the shops", () => kinds(r).every((k) => k === "shop"), 5000);
    await sleep(guard(r) + 60);
    await r.press(0, PAD.b);
    // mashing A from the moment the shop closed: every press starts the wait again
    for (let k = 0; k < 10; k++) await r.press(0, PAD.a);
    expect(r.truth(0).buildReady).toBe(false);
    await sleep(quiet(r) + 80);
    await r.press(0, PAD.a);
    await until("seat 1 is ready", () => r.truth(0).buildReady);
    // Ready is not undone by a second quick A either
    await r.press(0, PAD.a);
    await sleep(200);
    expect(r.truth(0).buildReady).toBe(true);
    // with a building in the hands A places: it never readies
    await r.press(1, PAD.b);
    r.truth(1).wallet = 2000;
    await r.press(1, PAD.right);
    await until("seat 2 holds a building", () => r.seat(1).line !== "");
    await sleep(quiet(r) + 80);
    await r.press(1, PAD.a);
    await until("placed", () => mine(r, 1).length === 1, 5000);
    expect(r.truth(1).buildReady).toBe(false);
    expect(r.server.state.phase).toBe("build");
    await r.press(1, PAD.b);
    await sleep(quiet(r) + 80);
    await r.press(1, PAD.a);
    await until("the wave", () => r.server.state.phase === "wave");
    await until("no panel and no line in a wave", () => r.seats.get().seats.every((s) => s.panel === null && s.line === "" && s.hint === "" && s.money < 0));
  });

  it("a shop that is open when the wave starts closes by itself; the ring was on a row that can be pressed", async () => {
    const r = await run(2, true);
    r.world().debug.godMode = true;
    await until("the shops", () => kinds(r).every((k) => k === "shop"), 5000);
    await sleep(guard(r) + 60);
    await r.press(0, PAD.up); // the ring moves off its first row
    await r.press(0, PAD.down);
    await r.press(0, PAD.down);
    const ring = r.seat(0).ring;
    expect(r.seat(0).panel!.rows.some((x) => x.key === ring && !x.off)).toBe(true);
    r.world().run.buildTicksLeft = 1;
    await until("the wave", () => r.tv.state.phase === "wave" && r.host!.world.run.phase === "wave");
    await until("the shops closed", () => kinds(r).every((k) => k === ""));
    // the survivors play at once
    const x = r.truth(0).x;
    r.pads[0]!.left(1, 0);
    await sleep(400);
    r.pads[0]!.left(0, 0);
    expect(r.truth(0).x - x).toBeGreaterThan(0.5);
  });

  it("re-review RM1: two hurt buildings in reach: ▼ ▼ ▼ then A sells nothing, and 3 s of ▼ / A mashed sells nothing", async () => {
    const r = await run(1);
    await r.closeShops();
    r.truth(0).wallet = 5000;
    await r.press(0, PAD.right);
    await until("holds a building", () => r.seat(0).line !== "");
    await settle(r);
    await r.press(0, PAD.a);
    await until("the first", () => mine(r, 0).length === 1, 5000);
    r.pads[0]!.left(0, 1);
    await sleep(350);
    r.pads[0]!.left(0, 0);
    await sleep(150);
    await r.press(0, PAD.a);
    await until("the second", () => mine(r, 0).length === 2, 5000);
    await r.press(0, PAD.b);
    await until("hands empty", () => r.seat(0).line === "");
    for (const b of mine(r, 0)) b.hp = Math.ceil(b.hp / 2);
    await until("the TV sees the damage", () => r.host!.world.buildings.list.every((b) => b.ownerId !== "p0" || b.hp < b.maxHp));
    // ▼ ▼ ▼: there, the other, back: every time the ring is on Repair, never where it was left (and never on Sell)
    const layers: string[] = [];
    for (let k = 0; k < 3; k++) {
      const was = r.seat(0).panel?.layer ?? "";
      await r.press(0, PAD.down);
      await until(`▼ ${k + 1}: another building's panel`, () => kinds(r)[0] === "act" && r.seat(0).panel!.layer !== was);
      layers.push(r.seat(0).panel!.layer);
      expect(r.seat(0).ring).toBe("repair");
    }
    expect(layers[2]).toBe(layers[0]);
    expect(layers[1]).not.toBe(layers[0]);
    await r.press(0, PAD.a); // (a Repair at most)
    await sleep(300);
    expect(mine(r, 0)).toHaveLength(2);
    // 3 s of ▼ and A mashed: repairs, never a sale
    let sold = false;
    const end = Date.now() + 3000;
    for (let k = 0; Date.now() < end; k++) {
      await r.press(0, k % 2 === 0 ? PAD.down : PAD.a);
      if (r.seat(0).ring === "sell") sold = true; // the ring was never even on Sell
    }
    await sleep(300);
    expect(sold).toBe(false);
    expect(mine(r, 0)).toHaveLength(2);
    expect(r.truth(0).wallet).toBeLessThanOrEqual(5000);
  });

  it("re-review round 2 (R2-L1, R2-L2): the ring come onto Sell takes no A at first; after a buy B closes the shop at once", async () => {
    const r = await run(1);
    await until("the shop's cards", () => r.seat(0).panel?.rows.some((x) => x.key === "card:0") === true, 5000);
    r.truth(0).wallet = 5000;
    await until("the TV sees the wallet", () => r.seat(0).panel?.wallet === 5000);
    await sleep(guard(r) + 60);
    // R2-L2: a card bought; B, pressed in the answer's wait, closes the shop (A would not)
    await r.pick(0, "card:0");
    await r.press(0, PAD.a);
    await until("paid", () => r.truth(0).wallet < 5000, 5000);
    await until("the answer is on the TV", () => r.seat(0).ring === "close");
    await r.press(0, PAD.a); // (held: the same mash)
    expect(kinds(r)[0]).toBe("shop");
    await r.press(0, PAD.b);
    await until("B closed the shop", () => kinds(r)[0] === "");
    // R2-L1: one hurt building in reach: ▼ opens its panel on Repair, ▼ again is the ring's down: onto Sell
    await r.press(0, PAD.right);
    await until("holds a building", () => r.seat(0).line !== "");
    await settle(r);
    await r.press(0, PAD.a);
    await until("built", () => mine(r, 0).length === 1, 5000);
    await r.press(0, PAD.b);
    await until("hands empty", () => r.seat(0).line === "");
    const b = mine(r, 0)[0]!;
    b.hp = Math.ceil(b.hp / 2);
    await until("the TV sees the damage", () => r.host!.world.buildings.list.some((x) => x.id === b.id && x.hp === b.hp));
    await r.press(0, PAD.down);
    await until("its panel, on Repair", () => kinds(r)[0] === "act" && r.seat(0).ring === "repair");
    await r.press(0, PAD.down);
    await until("the ring on Sell", () => r.seat(0).ring === "sell");
    for (let k = 0; k < 4; k++) await r.press(0, PAD.a); // A at once, mashed: nothing is sold
    await sleep(300);
    expect(mine(r, 0)).toHaveLength(1);
    await sleep(guard(r) + 60);
    await r.press(0, PAD.a); // a calm A sells
    await until("sold", () => mine(r, 0).length === 0, 5000);
  });

  it("re-review RL1: A mashed on a shop upgrade buys one level and the shop stays open; mashed on Reroll, one reroll", async () => {
    const r = await run(1);
    await until("the shop's cards", () => r.seat(0).panel?.rows.some((x) => x.key === "card:0") === true, 5000);
    r.truth(0).wallet = 5000;
    await until("the TV sees the wallet", () => r.seat(0).panel?.wallet === 5000);
    await sleep(guard(r) + 60);
    const up = r.seat(0).panel!.rows.find((x) => x.key.startsWith("up:"))!;
    const price = Number(up.right.replace(/\D/g, ""));
    expect(price).toBeGreaterThan(0);
    await r.pick(0, up.key, false);
    expect(r.seat(0).ring).toBe(up.key);
    const end = Date.now() + 3000;
    while (Date.now() < end) await r.press(0, PAD.a);
    await sleep(300);
    expect(r.truth(0).wallet).toBe(5000 - price);
    expect(kinds(r)[0]).toBe("shop");
    // the reroll's price and label stay the same: the shop's answer itself starts the wait
    await sleep(guard(r) + 60);
    const reroll = Number(r.seat(0).panel!.rows.find((x) => x.key === "reroll")!.right.replace(/\D/g, ""));
    expect(reroll).toBeGreaterThan(0);
    await r.pick(0, "reroll", false);
    const before = r.truth(0).wallet;
    const end2 = Date.now() + 2000;
    while (Date.now() < end2) await r.press(0, PAD.a);
    await sleep(300);
    expect(r.truth(0).wallet).toBe(before - reroll);
  });

  it("the building's panel by controller: Repair first when it is hurt (my wallet pays), Upgrade once however A is mashed, ▼ = the next building, X = Move", async () => {
    const r = await run(2);
    await r.closeShops();
    r.truth(0).wallet = 5000;
    r.truth(0).unlocks = 0xffffffff; // (Barricade upgrades are a train reward)
    await until("the TV sees the unlocks", () => r.drawn(0).unlocks === 0xffffffff);
    // two buildings side by side, by seat 1
    await r.press(0, PAD.right);
    await until("holds a building", () => r.seat(0).line !== "");
    await settle(r);
    await r.press(0, PAD.a);
    await until("the first", () => mine(r, 0).length === 1, 5000);
    r.pads[0]!.left(0, 1);
    await sleep(350);
    r.pads[0]!.left(0, 0);
    await sleep(150);
    await r.press(0, PAD.a);
    await until("the second", () => mine(r, 0).length === 2, 5000);
    await r.press(0, PAD.b);
    await until("hands empty", () => r.seat(0).line === "");
    const [b1, b2] = mine(r, 0);
    // ▼: the nearest; ▼ again: the other one, its panel on its own first row (review M2)
    await r.press(0, PAD.down);
    await until("a building's panel", () => kinds(r)[0] === "act");
    const first = r.seat(0).panel!.layer;
    expect(r.seat(0).ring).toBe("close");
    await r.press(0, PAD.down);
    await until("the other building's panel", () => kinds(r)[0] === "act" && r.seat(0).panel!.layer !== first);
    expect([`act:${b1!.id}`, `act:${b2!.id}`].sort()).toEqual([first, r.seat(0).panel!.layer].sort());
    expect(r.seat(0).ring).toBe("close");
    await r.press(0, PAD.down);
    await until("and back", () => r.seat(0).panel?.layer === first);
    // hurt, its panel opens on Repair (review M1); A repairs from my wallet
    const id = Number(first.slice(4));
    const hurt = r.world().buildings.list.find((b) => b.id === id)!;
    await r.press(0, PAD.b);
    const full = hurt.hp;
    hurt.hp = Math.ceil(full / 2);
    await until("the TV sees the damage", () => r.host!.world.buildings.list.find((b) => b.id === id)?.hp === hurt.hp);
    await r.press(0, PAD.down);
    await until("the panel", () => kinds(r)[0] === "act");
    if (r.seat(0).panel!.layer !== first) await r.press(0, PAD.down);
    await until("the hurt one's panel, on Repair", () => r.seat(0).panel?.layer === first && r.seat(0).ring === "repair");
    const before = r.truth(0).wallet;
    await r.press(0, PAD.a);
    await until("repaired", () => hurt.hp === full, 5000);
    expect(r.truth(0).wallet).toBeLessThan(before);
    expect(r.truth(1).wallet).not.toBe(r.truth(0).wallet);
    // Upgrade: A mashed buys ONE level (the price changed under the ring: review L6)
    await until("Repair is off again, the ring on Close", () => r.seat(0).ring === "close");
    let upgraded = false;
    const upRow = (): boolean => r.seat(0).panel?.rows.some((x) => x.key === "upgrade" && !x.off) === true;
    await until("the panel's buttons are back (the Repair was answered)", upRow, 5000);
    if (upRow()) {
      const type = hurt.type;
      await r.pick(0, "upgrade", false);
      for (let k = 0; k < 8; k++) await r.press(0, PAD.a);
      await until("upgraded", () => hurt.type !== type, 5000);
      const next = hurt.type;
      for (let k = 0; k < 4; k++) await r.press(0, PAD.a);
      await sleep(300);
      expect(hurt.type).toBe(next); // one level, not two
      upgraded = true;
    }
    if (!upgraded) throw new Error("no upgrade row: " + JSON.stringify(r.seat(0).panel?.rows.map((x) => [x.key, x.label, x.right, x.off])));
    // X = Move: the building is in my hands, its panel is gone
    await sleep(guard(r) + 60);
    await r.press(0, PAD.x);
    await until("the building is carried", () => kinds(r)[0] === "" && r.seat(0).line !== "");
    await r.press(0, PAD.b);
    await until("put back", () => r.seat(0).line === "");
    expect(mine(r, 0)).toHaveLength(2);
  });

  it("review L1: X, Y and the d-pad pressed in the frame the build phase starts do nothing; the shop still opens", async () => {
    const r = await run(1, true);
    const w = r.world();
    w.debug.godMode = true;
    w.debug.bossWaves = [];
    r.truth(0).wallet = 3000;
    await until("the shop", () => kinds(r)[0] === "shop", 5000);
    await sleep(guard(r) + 60);
    await r.press(0, PAD.b);
    await sleep(quiet(r) + 80);
    await r.press(0, PAD.a);
    await until("the wave", () => r.tv.state.phase === "wave" && r.host!.world.run.phase === "wave");
    // the buttons go down in the very frame the TV's world enters the build phase
    const pad = r.pads[0]!;
    let pressed = false;
    r.onFrame = () => {
      if (pressed || r.host!.world.run.phase !== "build") return;
      pressed = true;
      pad.press(PAD.right);
      pad.press(PAD.x);
      pad.press(PAD.y);
    };
    skipWave(w);
    await until("pressed at the phase's change", () => pressed, 5000);
    await sleep(120);
    r.onFrame = null;
    pad.release(PAD.right);
    pad.release(PAD.x);
    pad.release(PAD.y);
    await until("the shop opened by itself", () => kinds(r)[0] === "shop", 3000);
    expect(r.seat(0).line).toBe("");
    expect(r.host!.tvHands!.live(0)).toBeNull(); // ▶ took no tile
    expect(mine(r, 0)).toHaveLength(0);
  });

  it("review M4: the keyboard seat's mouse: two clicks on the same line never leave the game; the question takes no click at first", async () => {
    vi.stubEnv("DEV_NO_WAVES", "1");
    const r = (rig = await startSeatsRig());
    r.plug(0);
    await r.press(0, PAD.a);
    await until("seat 1", () => r.server.members.size === 1);
    expect(r.seats.sitKeyboard()).toBe(true);
    await until("the keyboard's seat", () => r.server.members.size === 2 && r.seats.get().seats[1]?.slot === 1);
    await r.press(0, PAD.a);
    r.seats.key(SEAT_BTN.a);
    await until("both ready", () => [...r.server.state.players.values()].every((p) => p.ready));
    await r.press(0, PAD.start);
    await until("the run", () => r.server.controller?.world.run.phase === "build", 20_000);
    await r.enterRun();
    await until("the shops", () => kinds(r).every((k) => k === "shop"), 5000);
    r.seats.key(SEAT_BTN.start); // Esc / Space: the keyboard seat's menu
    await until("its menu", () => kinds(r)[1] === "menu");
    const rowsOf = (): string[] => r.seat(1).panel!.rows.map((x) => x.key);
    expect(rowsOf()).toEqual([SEAT_MENU.back, SEAT_MENU.leave]);
    // the first click asks; a second click at once, wherever, does nothing; where Leave was is now Stay
    r.seats.act(KB_CHAIR, SEAT_MENU.leave);
    await until("the question", () => r.seat(1).panel?.layer === "menu:confirm");
    expect(rowsOf()).toEqual([SEAT_MENU.leave, SEAT_MENU.stay]);
    r.seats.act(KB_CHAIR, SEAT_MENU.leave);
    await sleep(150);
    expect(r.server.members.size).toBe(2);
    expect(r.seat(1).panel?.layer).toBe("menu:confirm");
    // a click on a line the panel does not have (the screen was a frame behind) does nothing either
    r.seats.act(KB_CHAIR, SEAT_MENU.back);
    await sleep(guard(r) + 80);
    expect(r.seat(1).panel?.layer).toBe("menu:confirm");
    // another seat's chair cannot be clicked at all
    r.seats.act(0, "close");
    await sleep(60);
    expect(kinds(r)[0]).toBe("shop");
    // after the wait, the question's own Leave line leaves
    r.seats.act(KB_CHAIR, SEAT_MENU.leave);
    await until("the keyboard seat left", () => r.server.members.size === 1, 5000);
  });

  it("the host's choices are the first seat's: ◀ ▶ pick the difficulty from its controller, never from another seat's", async () => {
    const r = (rig = await startSeatsRig());
    for (let i = 0; i < 2; i++) {
      r.plug(i);
      await r.press(i, PAD.a);
      await until(`seat ${i} in the room`, () => seated(r) === i + 1 && r.server.members.size === i + 1);
    }
    expect(r.tv.state.hostSlot).toBe(0);
    (r.server.state as unknown as { difficultyOpen: number }).difficultyOpen = 0b101; // Hard is locked, Nightmare open
    await until("the TV sees the open levels", () => r.tv.state.difficultyOpen === 0b101);
    await r.press(1, PAD.right);
    await sleep(200);
    expect(r.server.state.difficulty).toBe(0);
    await r.press(0, PAD.right); // the next OPEN level: the locked one is stepped over
    await until("Nightmare", () => r.server.state.difficulty === 2);
    await r.press(0, PAD.right);
    await sleep(150);
    expect(r.server.state.difficulty).toBe(2);
    await r.press(0, PAD.left);
    await until("Normal again", () => r.server.state.difficulty === 0);
    // the saved-games list is the host seat's: Y opens it on Close, ▲ ▼ move, B closes; another seat's Y does nothing
    r.seats.setSaves(["s1", "s2"]);
    await r.press(1, PAD.y);
    expect(r.seats.get().savesOpen).toBe(false);
    await r.press(0, PAD.y);
    expect(r.seats.get()).toMatchObject({ savesOpen: true, savesRing: 0 });
    await r.press(0, PAD.down);
    await r.press(0, PAD.down);
    await r.press(0, PAD.down);
    expect(r.seats.get().savesRing).toBe(2);
    r.seats.setSaves(["s2"]); // the list shrank under the ring: back on Close
    await sleep(60);
    expect(r.seats.get().savesRing).toBe(0);
    await r.press(0, PAD.a); // A on Close closes; the host's seat is not readied by it
    expect(r.seats.get().savesOpen).toBe(false);
    expect(r.server.state.players.get("p0")!.ready).toBe(false);
    expect(seated(r)).toBe(2);
  });
});
