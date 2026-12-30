import { afterEach, describe, expect, it, vi } from "vitest";
import { PAD } from "../../apps/client/src/input/fakeGamepad";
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
    await r.press(0, PAD.b);
    expect(kinds(r)[0]).toBe("");
    expect(mine(r, 0)).toHaveLength(1);
    await r.press(0, PAD.down);
    await until("the panel again", () => kinds(r)[0] === "act");
    await r.pick(0, "sell");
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

  it("a shop that is open when the wave starts closes by itself, and a list that shrinks puts the ring on a row that is there", async () => {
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
