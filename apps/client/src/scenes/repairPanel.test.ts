import { describe, expect, it } from "vitest";
import { TICK_RATE_HZ, UPGRADE_ERRORS, addBuildingAt, addPlayer, buildingStats, createWorld, loadBalance, placeBuilding, removeBuilding, setBuildingType, startBuild, startWave, upgradeBuilding, type Building, type World } from "@topdown/shared";
import { RepairPanel, repairRefusalText, upgradeRefusalText } from "./repairPanel";

const balance = loadBalance();
const names = (id: string) => (id === "p1" ? "Bo" : id);

function setup(): { world: World; b: Building } {
  const world = createWorld({ balance, seed: 1, systems: { waves: () => {} } });
  addPlayer(world, "p0", 10, 10);
  addPlayer(world, "p1", 30, 20);
  startBuild(world);
  const r = placeBuilding(world, "p1", { type: "wood_barricade", gx: 10, gy: 14, rot: 0 });
  if (!r.ok) throw new Error(r.error);
  return { world, b: r.value };
}

describe("RepairPanel (Story 3.7)", () => {
  it("a tap on a damaged teammate's barricade opens it with the name, HP, owner and the full-repair cost", () => {
    const { world, b } = setup();
    b.hp = 100;
    const p = new RepairPanel();
    p.tap(world, (b.minX + b.maxX) / 2, b.maxY + 0.25); // inside the 0.4 m tolerance of the 0.5 m barricade
    expect(p.update(world, "p0", true, names)).toBe(true);
    expect(p.id).toBe(b.id);
    expect(p.info).toBe("Wood barricade · Bo's · HP 100/200\nOnly Bo can move, upgrade or\u00a0sell\u00a0it"); // Story 5.21 (AC 1, 2)
    expect(p.label).toBe("Repair $20");
    expect(p.reason).toBe("");
    expect(p.error).toBeNull();
  });

  it("my own building has no owner tag; full HP and too little money show the reason; texts follow the HP", () => {
    const { world, b } = setup();
    const p = new RepairPanel();
    p.tap(world, (b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2);
    p.update(world, "p1", true, names);
    expect(p.info).toBe("Wood barricade · Yours · HP 200/200\n→ Reinforced barricade · 350 HP"); // Story 5.9: my own: the next tier
    expect(p.reason).toBe("Nothing to repair");
    b.hp = 12.3; // synced HP is rounded up
    const me = world.players.get("p1");
    if (!me) throw new Error("no p1");
    me.wallet = 5;
    p.update(world, "p1", true, names);
    expect(p.info).toBe("Wood barricade · Yours · HP 13/200\n→ Reinforced barricade · 350 HP");
    expect(p.reason).toBe("Not enough money");
  });

  it("closes on a tap on empty ground, when not allowed, when the building is gone; press returns the id once", () => {
    const { world, b } = setup();
    b.hp = 10;
    const p = new RepairPanel();
    p.tap(world, (b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2);
    p.tap(world, b.maxX + 5, b.maxY + 5);
    expect(p.open).toBe(false);
    p.tap(world, (b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2);
    expect(p.update(world, "p0", false, names)).toBe(false);
    p.tap(world, (b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2);
    removeBuilding(world, b.id);
    expect(p.update(world, "p0", true, names)).toBe(false);
    const { world: w2, b: b2 } = setup();
    p.tap(w2, (b2.minX + b2.maxX) / 2, (b2.minY + b2.maxY) / 2);
    expect(p.press()).toBe(b2.id);
    expect(p.press()).toBe(0);
    startWave(w2);
    p.tap(w2, (b2.minX + b2.maxX) / 2, (b2.minY + b2.maxY) / 2);
    expect(p.update(w2, "p0", true, names)).toBe(true); // `allowed` is the scene's call; the reason says why
    expect(p.reason).toBe("Only during the build phase");
  });

  it("closes when the wave number changed, even if the phase is build again (hidden tab slept through a wave; 3.7 review)", () => {
    const { world, b } = setup();
    b.hp = 100;
    const p = new RepairPanel();
    p.tap(world, (b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2);
    expect(p.update(world, "p0", true, names)).toBe(true);
    world.waves.number += 1; // a whole wave passed between two frames
    expect(p.update(world, "p0", true, names)).toBe(false);
  });

  it("Story 14.6: my Auto-turret shows the Smart turret and its $350; a teammate's doesn't; the Smart turret is the last tier", () => {
    const { world } = setup();
    world.players.get("p1")!.wallet = 1000;
    const r = placeBuilding(world, "p1", { type: "auto_turret", gx: 40, gy: 40, rot: 0 });
    if (!r.ok) throw new Error(r.error);
    const t = r.value;
    const p = new RepairPanel();
    p.tap(world, t.minX + 0.5, t.minY + 0.5);
    p.update(world, "p1", true, names);
    expect(p.info).toBe("Auto-turret · Yours · HP 300/300\n→ Smart turret · 10 m range, picks targets");
    expect([p.upgradeShown, p.upgradeLabel, p.upgradeReason]).toEqual([true, "Upgrade $350", ""]);
    p.update(world, "p0", true, names);
    expect(p.upgradeShown).toBe(false);
    expect(p.pressUpgrade(world)).toBe(0);
    p.update(world, "p1", true, names);
    expect(p.pressUpgrade(world)).toBe(t.id);
    upgradeBuilding(world, "p1", t.id);
    p.update(world, "p1", true, names);
    expect(p.info).toBe("Smart turret · Yours · HP 300/300");
    expect([p.upgradeShown, p.upgradePending, p.label]).toEqual([false, false, "Repair $300"]);
  });

  it("has a text for every refusal", () => {
    expect(repairRefusalText("money")).toBe("Not enough money");
    expect(repairRefusalText("full_hp")).toBe("Nothing to repair");
    expect(repairRefusalText("not_build_phase")).toBe("Only during the build phase");
    expect(repairRefusalText("gone")).toBe("That building is gone");
    expect(repairRefusalText("unknown_player")).toBe("Can't repair that");
  });
});

describe("RepairPanel upgrade line (Story 5.9)", () => {
  const open = (world: World, b: Building, who: string): RepairPanel => {
    const p = new RepairPanel();
    p.tap(world, (b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2);
    p.update(world, who, true, names);
    return p;
  };

  it("shows the next tier's name, HP and price on MY upgradable building only", () => {
    const { world, b } = setup();
    const mine = open(world, b, "p1");
    expect(mine.upgradeShown).toBe(true);
    expect(mine.upgradeLabel).toBe("Upgrade $50");
    expect(mine.info.split("\n")[1]).toBe("→ Reinforced barricade · 350 HP");
    expect(mine.upgradeReason).toBe("");
    const theirs = open(world, b, "p0");
    expect(theirs.upgradeShown).toBe(false);
    expect(theirs.info).not.toContain("→");
    setBuildingType(world, b, "metal_barricade");
    const top = open(world, b, "p1");
    expect(top.upgradeShown).toBe(false); // the strongest tier: no Upgrade
  });

  it("predicts the refusal text (money); pending after a press until the World shows the new tier", () => {
    const { world, b } = setup();
    const me = world.players.get("p1");
    if (!me) throw new Error("p1");
    me.wallet = 10;
    const p = open(world, b, "p1");
    expect(p.upgradeReason).toBe("Not enough money");
    me.wallet = 500;
    p.update(world, "p1", true, names);
    expect(p.upgradeReason).toBe("");
    expect(p.pressUpgrade(world)).toBe(b.id);
    expect(p.pressUpgrade(world)).toBe(0); // a second tap while pending sends nothing
    p.update(world, "p1", true, names);
    expect([p.open, p.upgradePending, p.upgradeLabel]).toEqual([true, true, "Upgrade…"]);
    expect(p.info).toBe("Wood barricade · Yours · HP 200/200"); // still the old tier: server truth
    upgradeBuilding(world, "p1", b.id); // what the next state patch carries
    p.update(world, "p1", true, names);
    expect(p.upgradePending).toBe(false);
    expect(p.info).toBe("Reinforced barricade · Yours · HP 350/350\n→ Metal barricade · 600 HP");
    expect(p.upgradeLabel).toBe("Upgrade $70");
    p.pressUpgrade(world);
    p.upgradeRefused(b.id); // a refusal ends the wait
    p.update(world, "p1", true, names);
    expect(p.upgradeLabel).toBe("Upgrade $70");
  });

  describe("one press, one tier (the double tap on Upgrade)", () => {
    const QUIET = balance.controls.build.barQuietMs;
    const TIMEOUT_TICKS = (balance.controls.build.pendingTimeoutMs * TICK_RATE_HZ) / 1000;
    const tapOn = (p: RepairPanel, world: World, b: Building): void => p.tap(world, (b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2);
    const rich = (): { world: World; b: Building; b2: Building } => {
      const { world, b } = setup();
      const r = placeBuilding(world, "p1", { type: "wood_barricade", gx: 10, gy: 20, rot: 0 });
      if (!r.ok) throw new Error(r.error);
      (world.players.get("p1") as { wallet: number }).wallet = 5000;
      return { world, b, b2: r.value };
    };
    /** The World moves on by `n` ticks, one per frame. */
    const run = (p: RepairPanel, world: World, n: number, allowed = true): void => {
      for (let i = 0; i < n; i++) {
        world.tick++;
        p.update(world, "p1", allowed, names);
      }
    };

    it("quiet for barQuietMs after the selected building's tier changed, however it changed; not when it opens or another is selected", () => {
      const { world, b, b2 } = rich();
      const p = open(world, b, "p1");
      expect(p.quiet(world, 1000, QUIET)).toBe(false); // just opened
      expect(p.quiet(world, 1016, QUIET)).toBe(false);
      expect(p.pressUpgrade(world)).toBe(b.id);
      upgradeBuilding(world, "p1", b.id);
      expect(p.quiet(world, 1200, QUIET)).toBe(true); // the first look that shows the new tier
      p.update(world, "p1", true, names);
      expect(p.quiet(world, 1200 + QUIET - 1, QUIET)).toBe(true);
      expect(p.quiet(world, 1200 + QUIET, QUIET)).toBe(false);
      expect(p.pressUpgrade(world)).toBe(b.id); // a press that means the next tier
      upgradeBuilding(world, "p1", b.id);
      expect(p.quiet(world, 3000, QUIET)).toBe(true); // the top tier: Move is where Upgrade was
      tapOn(p, world, b2);
      expect(p.quiet(world, 3016, QUIET)).toBe(false); // another building, another type: nothing changed on it
      p.close();
      expect(p.quiet(world, 3032, QUIET)).toBe(false);
    });

    it("an upgrade still waiting is kept when the panel closes, and when the building is tapped again", () => {
      const { world, b } = rich();
      const p = open(world, b, "p1");
      expect(p.pressUpgrade(world)).toBe(b.id);
      run(p, world, 3, false); // a menu
      expect(p.open).toBe(false);
      tapOn(p, world, b);
      run(p, world, 1);
      expect([p.open, p.upgradePending, p.upgradeLabel]).toEqual([true, true, "Upgrade…"]);
      expect(p.pressUpgrade(world)).toBe(0);
      p.close();
      tapOn(p, world, b);
      expect(p.pressUpgrade(world)).toBe(0);
      upgradeBuilding(world, "p1", b.id);
      run(p, world, 1);
      expect(p.upgradeLabel).toBe("Upgrade $70");
      expect(p.pressUpgrade(world)).toBe(b.id);
    });

    it("two buildings wait side by side; a refusal ends its own wait only, a late one of a removed building none", () => {
      const { world, b, b2 } = rich();
      const p = open(world, b, "p1");
      expect(p.pressUpgrade(world)).toBe(b.id);
      tapOn(p, world, b2);
      run(p, world, 1);
      expect(p.pressUpgrade(world)).toBe(b2.id); // the first one doesn't block it
      p.upgradeRefused(b2.id); // before the patch that shows the first one's new tier
      expect(p.pressUpgrade(world)).toBe(b2.id);
      tapOn(p, world, b);
      run(p, world, 1);
      expect(p.pressUpgrade(world)).toBe(0); // still guarded
      removeBuilding(world, b2.id);
      run(p, world, 1);
      p.upgradeRefused(b2.id);
      expect(p.pressUpgrade(world)).toBe(0);
      p.upgradeRefused(b.id);
      expect(p.pressUpgrade(world)).toBe(b.id);
    });

    it("no answer: free again after pendingTimeoutMs of the World's own ticks, open or closed; a silent line and the jump after it don't count", () => {
      for (const shown of [true, false]) {
        const { world, b } = rich();
        const p = open(world, b, "p1");
        expect(p.pressUpgrade(world)).toBe(b.id);
        for (let i = 0; i < 600; i++) p.update(world, "p1", shown, names); // 10 s of frames, no word from the server
        world.tick += 200; // the line is back
        p.update(world, "p1", shown, names);
        tapOn(p, world, b);
        expect(p.pressUpgrade(world)).toBe(0);
        run(p, world, TIMEOUT_TICKS - 6, shown);
        tapOn(p, world, b);
        expect(p.pressUpgrade(world)).toBe(0);
        run(p, world, 6, shown);
        tapOn(p, world, b);
        run(p, world, 1);
        expect(p.upgradeLabel).toBe("Upgrade $50");
        expect(p.pressUpgrade(world)).toBe(b.id);
      }
    });

    it("the building goes, or a new run starts: nothing waits", () => {
      const { world, b } = rich();
      const p = open(world, b, "p1");
      expect(p.pressUpgrade(world)).toBe(b.id);
      p.reset();
      tapOn(p, world, b);
      run(p, world, 1);
      expect(p.pressUpgrade(world)).toBe(b.id);
      removeBuilding(world, b.id);
      run(p, world, 1);
      expect(p.open).toBe(false);
      p.id = b.id;
      expect(p.upgradePending).toBe(false);
    });
  });

  it("has a text for every refusal reason", () => {
    for (const e of UPGRADE_ERRORS) expect(upgradeRefusalText(e).length).toBeGreaterThan(0);
  });
});

describe("Story 5.20: Sell / Take back in the panel (AC 8)", () => {
  it("my building: 'Take back +$40' when all of it was paid this phase, 'Sell +$20' otherwise; a teammate's has no Sell", () => {
    const { world, b } = setup();
    const p = new RepairPanel();
    p.tap(world, (b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2);
    p.update(world, "p1", true, names, (id) => (id === b.id ? 40 : 0));
    expect([p.sellShown, p.sellLabelText, p.sellReason]).toEqual([true, "Take back +$40", ""]);
    p.update(world, "p1", true, names, () => 0);
    expect(p.sellLabelText).toBe("Sell +$20");
    setBuildingType(world, b, "metal_barricade");
    p.update(world, "p1", true, names, () => 70); // old wood → reinforced last phase, metal now
    expect(p.sellLabelText).toBe("Sell +$115"); // 70 + floor(0.5 × 90)
    p.update(world, "p0", true, names);
    expect(p.sellShown).toBe(false);
    expect(p.pressSell()).toBe(0);
  });

  it("pressSell sends my building's id and closes; downed: the reason shows and nothing is sent", () => {
    const { world, b } = setup();
    const p = new RepairPanel();
    p.tap(world, (b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2);
    const me = world.players.get("p1");
    if (!me) throw new Error("p1");
    me.status = "downed";
    p.update(world, "p1", true, names);
    expect(p.sellReason).toBe("Not while you're down");
    expect(p.pressSell()).toBe(0);
    me.status = "alive";
    p.update(world, "p1", true, names);
    expect(p.pressSell()).toBe(b.id);
    expect(p.open).toBe(false);
  });
});

describe("Story 5.21 / 5.22: the action bar's button sets (F3)", () => {
  it("MY building: Move, Upgrade, Repair, Sell; a teammate's: Repair only + who may change it", () => {
    const { world, b } = setup(); // p1's barricade
    const mine = new RepairPanel();
    mine.tap(world, (b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2);
    mine.update(world, "p1", true, names);
    expect([mine.moveShown, mine.upgradeShown, mine.sellShown, mine.moveErrorNow, mine.moveLabel]).toEqual([true, true, true, null, "Move"]);
    expect(mine.info).not.toContain("Only");
    const theirs = new RepairPanel();
    theirs.tap(world, (b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2);
    theirs.update(world, "p0", true, names);
    expect([theirs.moveShown, theirs.upgradeShown, theirs.sellShown]).toEqual([false, false, false]);
    expect(theirs.info.split("\n")[1]).toBe("Only Bo can move, upgrade or\u00a0sell\u00a0it");
    expect(theirs.pressMove()).toBe(0); // F3: never picks up a teammate's
    expect(theirs.open).toBe(true);
  });

  it("pressMove picks my building up (the panel closes); not while a move of it waits ('Moving…'), not while I'm down", () => {
    const { world, b } = setup();
    const p = new RepairPanel();
    const tap = () => p.tap(world, (b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2);
    tap();
    p.update(world, "p1", true, names, () => 0, (id) => id === b.id);
    expect([p.movePending, p.moveLabel, p.pressMove(), p.open]).toEqual([true, "Moving…", 0, true]);
    p.update(world, "p1", true, names, () => 0, () => false);
    expect(p.moveLabel).toBe("Move");
    const p1 = world.players.get("p1");
    if (!p1) throw new Error("p1");
    p1.status = "downed";
    p.update(world, "p1", true, names);
    expect([p.moveErrorNow, p.moveReason, p.pressMove()]).toEqual(["not_alive", "Not while you're down", 0]);
    p1.status = "alive";
    p.update(world, "p1", true, names);
    expect(p.pressMove()).toBe(b.id);
    expect(p.open).toBe(false);
  });

  it("a pick-up is never refused for its own spot (a teammate standing on my spike trap doesn't block picking it up)", () => {
    const { world } = setup();
    const owner = world.players.get("p1");
    if (owner) owner.wallet = 1000;
    const r = placeBuilding(world, "p1", { type: "spike_trap", gx: 40, gy: 40, rot: 0 });
    if (!r.ok) throw new Error(r.error);
    const p0 = world.players.get("p0");
    if (!p0) throw new Error("p0");
    p0.x = (r.value.minX + r.value.maxX) / 2;
    p0.y = (r.value.minY + r.value.maxY) / 2;
    const p = new RepairPanel();
    p.tap(world, p0.x, p0.y);
    p.update(world, "p1", true, names);
    expect([p.id, p.moveErrorNow]).toEqual([r.value.id, null]);
  });

  it("Story 12.1 review M1: a wall of an old save's sealed fort can be picked up (its own spot is never a seals_path)", () => {
    const { world } = setup();
    const hp = buildingStats(balance, "wood_barricade")?.hp ?? 1;
    let id = 100;
    // A closed ring round [6, 10] × [6, 10] from an old save (no checks); its north-east piece is p1's.
    for (const [x, y, rot] of [[6, 5.5, 0], [6, 10, 0], [8, 10, 0], [5.5, 5.5, 1], [5.5, 7.5, 1], [5.5, 9.5, 1], [10, 5.5, 1], [10, 7.5, 1], [10, 9.5, 1]] as const) {
      addBuildingAt(world, { id: id++, type: "wood_barricade", ownerId: "old", gx: x * 2, gy: y * 2, rot, hp });
    }
    const mine = addBuildingAt(world, { id, type: "wood_barricade", ownerId: "p1", gx: 16, gy: 11, rot: 0, hp });
    if (!mine) throw new Error("piece");
    const p = new RepairPanel();
    p.tap(world, (mine.minX + mine.maxX) / 2, (mine.minY + mine.maxY) / 2);
    p.update(world, "p1", true, names);
    expect([p.id, p.moveErrorNow]).toEqual([mine.id, null]);
    expect(p.pressMove()).toBe(mine.id);
  });

  it("barReason: the first refusal among Upgrade, Repair (not full HP: the label says it), Sell, Move", () => {
    const { world, b } = setup();
    const p1 = world.players.get("p1");
    if (!p1) throw new Error("p1");
    const p = new RepairPanel();
    p.tap(world, (b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2);
    p1.wallet = 0;
    p.update(world, "p1", true, names);
    expect(p.barReason).toBe("Not enough money"); // the upgrade (full HP: no repair reason)
    p1.wallet = 1000;
    p.update(world, "p1", true, names);
    expect(p.barReason).toBe("");
    b.hp = 10;
    p1.wallet = 5;
    setBuildingType(world, b, "metal_barricade", 10); // top tier: no upgrade
    p.update(world, "p1", true, names);
    expect([p.upgradeShown, p.barReason]).toEqual([false, "Not enough money"]); // the repair's
  });
});
