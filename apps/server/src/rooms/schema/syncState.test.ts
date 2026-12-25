import { describe, expect, it } from "vitest";
import { Decoder, Encoder } from "@colyseus/schema";
import { LOOT_BAG, NEUTRAL_INPUT, disownBuildings, knockPlayer, applyZombieDamage, changeDecayStage, downPlayer, loadBalance, quantizeHeading, removeBuilding, setForcedBlackout, setLoadout, slowPlayer, spawnZombie } from "@topdown/shared";
import { RunController } from "../../run/RunController";
import { PlayerState, RunState } from "./RunState";
import { resetRunFields, syncState } from "./syncState";

const balance = loadBalance();

function setup() {
  const controller = new RunController({
    balance,
    seed: 7,
    players: [
      { playerId: "p0", slot: 0 },
      { playerId: "p1", slot: 1 },
    ],
    pauseWaves: true,
  });
  const state = new RunState({ phase: "wave", hostSlot: 0 });
  state.players.set("p0", new PlayerState({ slot: 0, name: "Ana", ready: true }));
  state.players.set("p1", new PlayerState({ slot: 1, name: "Bo", ready: true }));
  return { controller, state, encoder: new Encoder(state) };
}

describe("syncState", () => {
  it("copies World values into the schema", () => {
    const { controller, state } = setup();
    const p0 = controller.world.players.get("p0");
    if (!p0) throw new Error("no p0");
    setLoadout(balance, p0.loadout, ["smg", "machete"]);
    for (let seq = 1; seq <= 10; seq++) {
      controller.queueInput("p0", { ...NEUTRAL_INPUT, seq, moveX: 1, aimX: 0, aimY: 1, fire: true });
      controller.tick();
    }
    p0.hp = 37.4;
    syncState(state, controller);
    const s = state.players.get("p0");
    expect(s?.x).toBe(Math.fround(p0.x));
    expect(s?.y).toBe(Math.fround(p0.y));
    expect(s?.heading).toBe(quantizeHeading(p0.facingX, p0.facingY));
    expect(s?.heading).toBe(64);
    expect(s?.hp).toBe(38);
    expect(s?.maxHp).toBe(100);
    expect(s?.status).toBe("alive");
    expect(s?.ackSeq).toBe(10);
    expect(s?.weapon0).toBe("smg");
    expect(s?.weapon1).toBe("machete");
    expect(s?.ammo0).toBe(p0.loadout.slots[0].ammo);
    expect(s?.ammo0).toBeLessThan(40);
    expect(s?.active).toBe(0);
    expect(state.players.get("p1")?.weapon1).toBe("");
    expect(state.tick).toBe(10);
    expect(state.wave).toBe(controller.world.waves.number);
    expect(state.aliveCount).toBe(2);
  });

  it("Story 8.9: inputQueued is my queue depth when the last tick started (the drain rule's depth), on change only", () => {
    const { controller, state, encoder } = setup();
    for (let seq = 1; seq <= 5; seq++) controller.queueInput("p0", { ...NEUTRAL_INPUT, seq });
    controller.tick(); // started with 5, applied 1
    syncState(state, controller);
    expect(controller.queued("p0")).toBe(4);
    expect(controller.queuedAtTick("p0")).toBe(5);
    expect(state.players.get("p0")?.inputQueued).toBe(5);
    expect(state.players.get("p1")?.inputQueued).toBe(0);
    controller.tick();
    syncState(state, controller);
    expect(state.players.get("p0")?.inputQueued).toBe(4);
    encoder.encode();
    encoder.discardChanges();
    for (let i = 0; i < 6; i++) controller.tick(); // drains to 0, then starves: depth stays 0
    syncState(state, controller);
    encoder.encode();
    encoder.discardChanges();
    controller.tick();
    syncState(state, controller);
    const idle = encoder.encode().length;
    expect(state.players.get("p0")?.inputQueued).toBe(0);
    expect(idle).toBeLessThan(8); // only `tick`: an unchanged depth costs no bytes
  });

  it("assigns nothing when nothing changed", () => {
    const { controller, state, encoder } = setup();
    controller.tick();
    syncState(state, controller);
    encoder.encode();
    encoder.discardChanges();
    syncState(state, controller); // same tick, same World
    expect(encoder.hasChanges).toBe(false);
    controller.tick(); // idle players, paused waves: only `tick` changes
    syncState(state, controller);
    const bytes = encoder.encode().length;
    expect(bytes).toBeGreaterThan(0);
    expect(bytes).toBeLessThan(8);
  });

  it("counts only alive players", () => {
    const { controller, state } = setup();
    const p1 = controller.world.players.get("p1");
    if (p1) p1.status = "downed";
    syncState(state, controller);
    expect(state.aliveCount).toBe(1);
    expect(state.players.get("p1")?.status).toBe("downed");
  });

  it("copies the downed countdown, revive progress (0–255) and kills (Story 2.8)", () => {
    const { controller, state } = setup();
    const w = controller.world;
    const p0 = w.players.get("p0");
    const p1 = w.players.get("p1");
    if (!p0 || !p1) throw new Error("no players");
    downPlayer(w, p0);
    p1.x = p0.x + 1; // within reach: the revive runs, the countdown pauses
    p1.y = p0.y;
    for (let i = 0; i < 30; i++) controller.tick();
    syncState(state, controller);
    const s0 = state.players.get("p0");
    expect(s0?.status).toBe("downed");
    expect(s0?.downedTicksLeft).toBe(400);
    expect(s0?.reviveProgress).toBe(128); // 30 / 60 ticks
    expect(s0?.kills).toBe(0);
    expect(state.aliveCount).toBe(1);
  });

  it("copies wallet and earned (Story 3.2), and only when they change", () => {
    const { controller, state, encoder } = setup();
    syncState(state, controller);
    const S = balance.economy.startingWallet; // Story 5.13: 200
    expect(state.players.get("p0")?.wallet).toBe(S);
    expect(state.players.get("p0")?.earned).toBe(0);
    const w = controller.world;
    const id = spawnZombie(w, "walker", 40, 28);
    applyZombieDamage(w, id, 1, 1, 0, 0, "p0", "pistol");
    applyZombieDamage(w, id, 100, 1, 0, 0, "p1", "pistol");
    controller.tick(); // the economy pays the kill and the assist
    syncState(state, controller);
    expect(state.players.get("p1")).toMatchObject({ wallet: S + 2, earned: 2 });
    expect(state.players.get("p0")).toMatchObject({ wallet: S + 1, earned: 1 });
    encoder.encode();
    encoder.discardChanges();
    syncState(state, controller);
    expect(encoder.hasChanges).toBe(false);
  });

  it("Story 3.4: a placed building is sent once (~40 B), idle buildings cost nothing, HP only on change, removal deletes it", () => {
    const { controller, state, encoder } = setup();
    controller.tick();
    syncState(state, controller);
    encoder.encode();
    encoder.discardChanges();
    const w = controller.world;
    w.run.phase = "build"; // RunController started in a build phase; setup's state says "wave"
    const r = controller.placeBuilding("p0", { type: "wood_barricade", gx: 18, gy: 28, rot: 1 }); // Story 4.2: clear of street_car_west (x 4–8.5)
    expect(r.ok).toBe(true);
    controller.tick(); // the wallet change and the building go out with this tick
    syncState(state, controller);
    expect([...state.buildings.keys()]).toEqual(["1"]);
    expect(state.buildings.get("1")?.toJSON()).toEqual({ type: "wood_barricade", owner: "p0", gx: 18, gy: 28, rot: 1, hp: 200, trap: 0, off: false });
    const placedBytes = encoder.encode().length;
    encoder.discardChanges();
    controller.tick();
    syncState(state, controller);
    const idleBytes = encoder.encode().length; // only `tick`, as without buildings
    encoder.discardChanges();
    console.info(`[bandwidth] building placed: ${placedBytes} B patch (incl. tick + wallet); idle tick with 1 building: ${idleBytes} B`);
    expect(placedBytes).toBeLessThan(60);
    expect(idleBytes).toBeLessThan(8);
    const b = w.buildings.list[0];
    if (b) b.hp = 150.2; // Story 3.5 damage
    syncState(state, controller);
    expect(state.buildings.get("1")?.hp).toBe(151);
    encoder.encode();
    encoder.discardChanges();
    syncState(state, controller);
    expect(encoder.hasChanges).toBe(false);
    removeBuilding(w, 1);
    syncState(state, controller);
    expect(state.buildings.size).toBe(0);
    controller.placeBuilding("p1", { type: "wood_barricade", gx: 8, gy: 34, rot: 0 }); // Story 4.6: above curb_car_west_far (y 18–20)
    syncState(state, controller);
    resetRunFields(state);
    expect(state.buildings.size).toBe(0);
    syncState(state, controller); // a new sync after the reset adds it again (fresh bookkeeping)
    expect([...state.buildings.keys()]).toEqual(["2"]);
  });

  it("Story 15.6: a machine that goes off or on is written once, on that change", () => {
    const { controller, state, encoder } = setup();
    const w = controller.world;
    w.run.phase = "build";
    expect(controller.placeBuilding("p0", { type: "wood_barricade", gx: 18, gy: 28, rot: 1 }).ok).toBe(true);
    syncState(state, controller);
    const b = w.buildings.list[0]!;
    const entry = state.buildings.get("1")!;
    let writes = 0;
    let value = entry.off;
    Object.defineProperty(entry, "off", { configurable: true, get: () => value, set: (v: boolean) => { writes++; value = v; } });
    for (const [off, seen] of [[true, 1], [false, 2]] as const) {
      b.off = off ? { ticks: 40, by: 0, gen: 0, x: 1, y: 1 } : null;
      for (let i = 0; i < 5; i++) {
        if (b.off) b.off.ticks--; // its clock is no news
        syncState(state, controller);
      }
      expect([value, writes]).toEqual([off, seen]);
    }
    expect(encoder).toBeDefined();
  });

  it("Story 5.9: an upgrade retypes the same schema entry (a type + HP patch, ~20 B), no remove/add", () => {
    const { controller, state, encoder } = setup();
    const w = controller.world;
    w.run.phase = "build";
    const me = w.players.get("p0");
    if (me) me.wallet = 500;
    expect(controller.placeBuilding("p0", { type: "wood_barricade", gx: 18, gy: 28, rot: 1 }).ok).toBe(true);
    controller.tick();
    syncState(state, controller);
    const entry = state.buildings.get("1");
    encoder.encode();
    encoder.discardChanges();
    expect(controller.upgradeBuilding("p0", 1).ok).toBe(true);
    syncState(state, controller);
    expect(state.buildings.get("1")).toBe(entry); // the same entry
    expect(state.buildings.get("1")?.toJSON()).toEqual({ type: "reinforced_barricade", owner: "p0", gx: 18, gy: 28, rot: 1, hp: 350, trap: 0, off: false });
    const bytes = encoder.encode().length;
    encoder.discardChanges();
    console.info(`[bandwidth] building upgraded: ${bytes} B patch (incl. wallet)`);
    expect(bytes).toBeLessThan(40);
  });

  it("Story 8.3 E8-H3: disowning a building already sent clears its owner on the same entry", () => {
    const { controller, state } = setup();
    const w = controller.world;
    w.run.phase = "build";
    expect(controller.placeBuilding("p0", { type: "wood_barricade", gx: 18, gy: 28, rot: 1 }).ok).toBe(true);
    controller.tick();
    syncState(state, controller);
    const entry = state.buildings.get("1");
    expect(entry?.owner).toBe("p0");
    expect(disownBuildings(w, "p0")).toBe(1);
    syncState(state, controller);
    expect(state.buildings.get("1")).toBe(entry);
    expect(state.buildings.get("1")?.owner).toBe("");
  });

  it("Story 5.14: a bear trap's jaws go out on change only (a 1-field patch), never per tick", () => {
    const { controller, state, encoder } = setup();
    const w = controller.world;
    w.run.phase = "build";
    expect(controller.placeBuilding("p0", { type: "bear_trap", gx: 18, gy: 28, rot: 0 }).ok).toBe(true);
    controller.tick();
    syncState(state, controller);
    expect(state.buildings.get("1")?.trap).toBe(0);
    encoder.encode();
    encoder.discardChanges();
    const b = w.buildings.list[0];
    if (!b) throw new Error("no trap");
    b.trapState = 1; // what updateBearTraps does on a snap (with version +1)
    w.buildings.version++;
    syncState(state, controller);
    expect(state.buildings.get("1")?.trap).toBe(1);
    const bytes = encoder.encode().length;
    encoder.discardChanges();
    console.info(`[bandwidth] bear trap snapped: ${bytes} B patch`);
    expect(bytes).toBeLessThan(12);
    syncState(state, controller);
    expect(encoder.hasChanges).toBe(false); // holding costs nothing per tick
    b.trapState = 2;
    w.buildings.version++;
    syncState(state, controller);
    expect(state.buildings.get("1")?.trap).toBe(2);
  });

  it("copies the bite slow (Story 3.9), counted down by the World", () => {
    const { controller, state } = setup();
    const p0 = controller.world.players.get("p0");
    if (!p0) throw new Error("no p0");
    slowPlayer(p0, 30, 20);
    let seq = 0;
    // The slow counts applied seqs (3.9 review: a starved tick doesn't count it): send one per tick.
    const tick = () => {
      controller.queueInput("p0", { ...NEUTRAL_INPUT, seq: ++seq });
      controller.tick();
    };
    tick(); // one movement tick slowed
    syncState(state, controller);
    expect(state.players.get("p0")?.slowTicks).toBe(19);
    expect(state.players.get("p0")?.slowPct).toBe(30);
    controller.tick(); // starved: the slow waits for the next seq
    syncState(state, controller);
    expect(state.players.get("p0")?.slowTicks).toBe(19);
    for (let i = 0; i < 19; i++) tick();
    syncState(state, controller);
    expect(state.players.get("p0")?.slowTicks).toBe(0);
    expect(state.players.get("p0")?.slowPct).toBe(0);
  });

  it("Story 5.7: copies a Brute's knockback (ticks, int8 direction, mm per tick), counted down; reset clears it", () => {
    const { controller, state, encoder } = setup();
    const p0 = controller.world.players.get("p0");
    const brute = balance.zombies.types.brute;
    if (!p0 || !brute) throw new Error("setup");
    syncState(state, controller);
    encoder.encode();
    encoder.discardChanges();
    knockPlayer(p0, p0.x - 0.6, p0.y + 0.8, brute); // knocked toward (+0.6, −0.8)
    syncState(state, controller);
    const s = state.players.get("p0");
    expect([s?.knockTicks, s?.knockDx, s?.knockDy, s?.knockStepMm]).toEqual([4, 76, -102, 375]);
    const bytes = encoder.encode().length;
    encoder.discardChanges();
    console.info(`[bandwidth] Brute knockback: ${bytes} B patch at the hit`);
    expect(bytes).toBeLessThan(20);
    let seq = 0;
    for (let i = 0; i < 4; i++) {
      controller.queueInput("p0", { ...NEUTRAL_INPUT, seq: ++seq });
      controller.tick();
    }
    syncState(state, controller);
    expect(s?.knockTicks).toBe(0);
    resetRunFields(state);
    expect([s?.knockTicks, s?.knockDx, s?.knockDy, s?.knockStepMm]).toEqual([0, 0, 0, 0]);
  });

  it("Story 5.1: levels are synced (0 = empty slot), written only on change, and reset", () => {
    const { controller, state, encoder } = setup();
    const p0 = controller.world.players.get("p0");
    if (!p0) throw new Error("no p0");
    syncState(state, controller);
    expect(state.players.get("p0")).toMatchObject({ level0: 1, level1: 0 }); // Pistol at I, no second weapon
    setLoadout(balance, p0.loadout, ["pistol", "smg"], [2, 3]);
    syncState(state, controller);
    expect(state.players.get("p0")).toMatchObject({ level0: 2, level1: 3 });
    encoder.encode();
    encoder.discardChanges();
    syncState(state, controller);
    expect(encoder.hasChanges).toBe(false); // a level costs nothing per tick
    (p0.loadout.slots[1] as { level: number }).level = 4;
    syncState(state, controller);
    expect(encoder.hasChanges).toBe(true);
    const bytes = encoder.encode().length;
    expect(bytes).toBeLessThan(12); // one uint8 field patch
    expect(state.players.get("p0")?.level1).toBe(4);
    resetRunFields(state);
    expect(state.players.get("p0")).toMatchObject({ level0: 0, level1: 0 });
  });

  it("Story 6.11/6.12: a vote, its ticks, the ending and endless are synced on change and reset on lobby return", () => {
    const { controller, state, encoder } = setup();
    const w = controller.world;
    const p0 = w.players.get("p0");
    if (!p0) throw new Error("no p0");
    syncState(state, controller);
    encoder.encode();
    encoder.discardChanges();
    p0.vote = 2;
    w.run.voteTicksLeft = 120;
    w.run.endless = true;
    syncState(state, controller);
    expect(state.players.get("p0")?.vote).toBe(2);
    expect(state.voteTicksLeft).toBe(120);
    expect(state.endless).toBe(true);
    expect(encoder.encode().length).toBeLessThan(24); // three small field patches
    encoder.discardChanges();
    syncState(state, controller);
    expect(encoder.hasChanges).toBe(false); // nothing per tick when nothing changed
    state.resultEnding = "lost";
    resetRunFields(state);
    expect(state.players.get("p0")?.vote).toBe(0);
    expect(state.voteTicksLeft).toBe(0);
    expect(state.endless).toBe(false);
    expect(state.resultEnding).toBe("");
  });

  it("Story 5.11: gear (with maxHp/hp) written on change only (one small patch), reset on lobby return", () => {
    const { controller, state, encoder } = setup();
    const w = controller.world;
    const p0 = w.players.get("p0");
    if (!p0) throw new Error("no p0");
    syncState(state, controller);
    expect(state.players.get("p0")?.gear).toBe(0);
    encoder.encode();
    encoder.discardChanges();
    syncState(state, controller);
    expect(encoder.hasChanges).toBe(false); // 0 B/s while nothing is bought
    p0.gear = 4;
    syncState(state, controller);
    expect(encoder.encode().length).toBeLessThan(12); // one uint8 field patch
    encoder.discardChanges();
    p0.gear = 5;
    p0.maxHp = 125;
    p0.hp = 125;
    syncState(state, controller);
    const bytes = encoder.encode().length;
    expect(bytes).toBeLessThan(20); // gear + maxHp + hp: an armor purchase
    expect(state.players.get("p0")).toMatchObject({ gear: 5, maxHp: 125, hp: 125 });
    resetRunFields(state);
    expect(state.players.get("p0")?.gear).toBe(0);
  });

  it("Story 5.12 (review L2): the consumable slot is written on change only (a use drops the count), reset on lobby return", () => {
    const { controller, state, encoder } = setup();
    const p0 = controller.world.players.get("p0");
    if (!p0) throw new Error("no p0");
    syncState(state, controller);
    expect(state.players.get("p0")).toMatchObject({ consumable: 255, consumableCount: 0 });
    encoder.encode();
    encoder.discardChanges();
    syncState(state, controller);
    expect(encoder.hasChanges).toBe(false); // 0 B/s with an untouched slot
    p0.consumable = "grenades";
    p0.consumableCount = 3;
    syncState(state, controller);
    expect(state.players.get("p0")).toMatchObject({ consumable: 1, consumableCount: 3 });
    expect(encoder.encode().length).toBeLessThan(16); // two uint8 fields
    encoder.discardChanges();
    p0.consumableCount = 2; // a use
    syncState(state, controller);
    expect(state.players.get("p0")?.consumableCount).toBe(2);
    expect(encoder.encode().length).toBeLessThan(12);
    encoder.discardChanges();
    p0.consumable = null; // the last one
    p0.consumableCount = 0;
    syncState(state, controller);
    expect(state.players.get("p0")).toMatchObject({ consumable: 255, consumableCount: 0 });
    p0.consumable = "medkit";
    p0.consumableCount = 1;
    syncState(state, controller);
    resetRunFields(state);
    expect(state.players.get("p0")).toMatchObject({ consumable: 255, consumableCount: 0 });
  });

  it("Story 5.11: revive progress uses the current reviver's need (kit owner: 15 of 30 ticks = 50 %)", () => {
    const { controller, state } = setup();
    const w = controller.world;
    const p0 = w.players.get("p0");
    const p1 = w.players.get("p1");
    if (!p0 || !p1) throw new Error("no players");
    p1.gear = 8; // revive_kit
    downPlayer(w, p0);
    p1.x = p0.x + 1;
    p1.y = p0.y;
    for (let i = 0; i < 15; i++) controller.tick();
    syncState(state, controller);
    expect(state.players.get("p0")).toMatchObject({ reviveProgress: 128, reviveNeed: 30 }); // review L2: the need is synced
    resetRunFields(state); // re-review: a lobby return mid-revive clears the need
    expect(state.players.get("p0")).toMatchObject({ reviveProgress: 0, reviveNeed: 0 });
    syncState(state, controller); // still reviving: written again
    expect(state.players.get("p0")?.reviveNeed).toBe(30);
    p1.x = p0.x + 30; // the reviver walks away: no revive, need 0
    controller.tick();
    syncState(state, controller);
    expect(state.players.get("p0")).toMatchObject({ reviveProgress: 0, reviveNeed: 0 });
  });

  it("resetRunFields puts every fight field and Ready back, keeping slot and name", () => {
    const { controller, state } = setup();
    controller.tick();
    syncState(state, controller);
    const s0 = state.players.get("p0");
    if (!s0) throw new Error("no p0");
    s0.kills = 5;
    s0.wallet = 321;
    s0.earned = 221;
    s0.status = "out";
    s0.slowTicks = 12;
    s0.slowPct = 30;
    s0.grab = "3,4,0,0,127,0,10,100,127,0"; // Story 15.7
    state.resultWave = 3;
    resetRunFields(state);
    expect(s0.toJSON()).toEqual(new PlayerState({ slot: 0, name: "Ana", ready: false }).toJSON());
    expect(state.resultWave).toBe(0);
    expect(state.tick).toBe(0);
  });

  it("Story 4.4: writes the run seed and resetRunFields clears it", () => {
    const { controller, state } = setup();
    syncState(state, controller);
    expect(state.runSeed).toBe(7);
    controller.tick();
    syncState(state, controller);
    expect(state.runSeed).toBe(7);
    resetRunFields(state);
    expect(state.runSeed).toBe(0);
  });

  it("Story 4.5: the decay stage and variants are written only when they change (bytes on change, none per tick); reset clears them", () => {
    const { controller, state, encoder } = setup();
    controller.tick(); // Story 15.2: the bodies are laid on the first tick (their mask is sent once)
    syncState(state, controller);
    expect(state.decayStage).toBe(1);
    expect(state.decayVariants).toBe(controller.world.decay.variants);
    expect(state.decayVariants).not.toBe(0); // Downtown always picks one car and one fire
    encoder.encode();
    encoder.discardChanges();
    controller.tick();
    syncState(state, controller);
    const idle = encoder.encode().length; // only `tick`
    encoder.discardChanges();
    expect(changeDecayStage(controller.world, 2)).toBe(true);
    controller.tick();
    syncState(state, controller);
    expect(state.decayStage).toBe(2);
    const change = encoder.encode().length;
    encoder.discardChanges();
    controller.tick();
    syncState(state, controller);
    const after = encoder.encode().length;
    encoder.discardChanges();
    // Bandwidth (brief line 14): the stage costs its field once, on the change tick; nothing after.
    const decayBytes = change - idle;
    expect(decayBytes).toBeGreaterThan(0);
    expect(decayBytes).toBeLessThanOrEqual(4);
    expect(after).toBe(idle);
    (globalThis as unknown as { console: { info(msg: string): void } }).console.info(`[bandwidth] decay stage patch: +${decayBytes} B on the change tick (idle patch ${idle} B); variants once per run`);
    resetRunFields(state);
    expect([state.decayStage, state.decayVariants]).toEqual([0, 0]);
  });

  it("Story 4.8: decayFiresOut is written only when a fire goes out (one field, once); reset clears it", () => {
    const { controller, state, encoder } = setup();
    const w = controller.world;
    expect(changeDecayStage(w, 3)).toBe(true);
    controller.tick();
    syncState(state, controller);
    expect(w.decay.fires).toHaveLength(2);
    expect(state.decayFiresOut).toBe(0);
    encoder.encode();
    encoder.discardChanges();
    controller.tick();
    syncState(state, controller);
    const idle = encoder.encode().length; // burning, nobody inside: only `tick`
    encoder.discardChanges();
    w.decay.firesOut = 0b101; // as the DecaySystem writes it at a build start
    controller.tick();
    syncState(state, controller);
    expect(state.decayFiresOut).toBe(0b101);
    const change = encoder.encode().length;
    encoder.discardChanges();
    controller.tick();
    syncState(state, controller);
    const after = encoder.encode().length;
    encoder.discardChanges();
    expect(change - idle).toBeGreaterThan(0);
    expect(change - idle).toBeLessThanOrEqual(6);
    expect(after).toBe(idle);
    (globalThis as unknown as { console: { info(msg: string): void } }).console.info(`[bandwidth] fires-out patch: +${change - idle} B once per expiry (idle patch ${idle} B)`);
    resetRunFields(state);
    expect(state.decayFiresOut).toBe(0);
  });

  it("Story 6.3: blackoutPct and halfDark are written on change only (≤ 3 B on the change tick, none per tick); reset clears them", () => {
    const { controller, state, encoder } = setup();
    const w = controller.world;
    controller.tick(); // Story 15.2: the bodies are laid on the first tick (their mask is sent once)
    syncState(state, controller);
    expect([state.blackoutPct, state.halfDark]).toEqual([0, false]);
    encoder.encode();
    encoder.discardChanges();
    controller.tick();
    syncState(state, controller);
    const idle = encoder.encode().length;
    encoder.discardChanges();
    setForcedBlackout(w, 5);
    controller.tick();
    syncState(state, controller);
    expect(state.blackoutPct).toBe(5);
    const change = encoder.encode().length;
    encoder.discardChanges();
    controller.tick();
    syncState(state, controller);
    const after = encoder.encode().length;
    encoder.discardChanges();
    expect(change - idle).toBeGreaterThan(0);
    expect(change - idle).toBeLessThanOrEqual(3);
    expect(after).toBe(idle);
    w.lights.halfDark = true; // as refreshBlackout writes it in a build phase at stage 5 (6.4)
    controller.tick();
    syncState(state, controller);
    const halfChange = encoder.encode().length;
    encoder.discardChanges();
    expect(state.halfDark).toBe(true);
    expect(halfChange - idle).toBeLessThanOrEqual(3);
    (globalThis as unknown as { console: { info(msg: string): void } }).console.info(`[bandwidth] blackout patch: +${change - idle} B on a level change, +${halfChange - idle} B on half dark (idle patch ${idle} B)`);
    resetRunFields(state);
    expect([state.blackoutPct, state.halfDark]).toEqual([0, false]);
  });
});

describe("Story 6.5 syncState: the boss record", () => {
  it("syncs every boss field on change, the target as its slot, and resets with the run", () => {
    const { controller, state, encoder } = setup();
    const w = controller.world;
    syncState(state, controller);
    expect(state.boss.state).toBe(0);
    encoder.encode(); // settle the first full patch
    encoder.discardChanges();
    const b = w.boss;
    b.state = 2;
    b.x = 12.5;
    b.y = 3.25;
    b.facing = Math.PI / 2;
    b.hp = 4799.2;
    b.maxHp = 4800;
    b.number = 1;
    b.look = 2;
    b.targetId = "p1";
    b.attack.id = 3;
    b.attack.kind = 1;
    b.attack.startTick = 100;
    b.attack.hitTick = 124;
    b.attack.cx = 12.5;
    b.attack.cy = 3.25;
    b.attack.radiusM = 4.5;
    syncState(state, controller);
    expect({ ...state.boss.toJSON() }).toEqual({
      state: 2,
      x: 12.5,
      y: 3.25,
      heading: quantizeHeading(0, 1),
      hp: 4800,
      maxHp: 4800,
      number: 1,
      look: 2,
      target: 1,
      enraged: false,
      atkId: 3,
      atkKind: 1,
      atkStart: 100,
      atkHit: 124,
      atkX: 12.5,
      atkY: 3.25,
      atkR: 4.5,
      atkEndX: 12.5,
      atkEndY: 3.25,
      atkCrash: false,
      atkSrc: 0,
      atkSrcX: 0,
      atkSrcY: 0,
    });
    // Story 6.6: a charge lane goes out as its exact stop point + CRASH; a throw's chunk source.
    b.attack.kind = 2;
    b.attack.dirX = 0.6;
    b.attack.dirY = 0.8;
    b.attack.lenM = 7.5;
    b.attack.crash = true;
    b.attack.src = 2;
    b.attack.srcX = 4.5;
    b.attack.srcY = 6.25;
    syncState(state, controller);
    expect(state.boss.atkEndX).toBeCloseTo(12.5 + 4.5, 5);
    expect(state.boss.atkEndY).toBeCloseTo(3.25 + 6, 5);
    expect(state.boss.atkCrash).toBe(true);
    expect([state.boss.atkSrc, state.boss.atkSrcX, state.boss.atkSrcY]).toEqual([2, 4.5, 6.25]);
    encoder.encode();
    encoder.discardChanges();
    // Nothing changed: no bytes for the boss.
    syncState(state, controller);
    const patch = encoder.encode();
    expect(patch.length).toBeLessThan(20); // the tick only
    resetRunFields(state);
    expect(state.boss.state).toBe(0);
    expect(state.boss.target).toBe(255);
  });
});

describe("Story 6.8 syncState: the active event record", () => {
  it("writes kind, phase, ticks, marker (cm) and lane on change only; none = 255; resets with the run", () => {
    const { controller, state, encoder } = setup();
    const w = controller.world;
    syncState(state, controller);
    expect([state.eventKind, state.eventLane]).toEqual([255, 255]);
    encoder.encode();
    encoder.discardChanges();
    controller.tick();
    syncState(state, controller);
    const idle = encoder.encode().length;
    encoder.discardChanges();
    const a = w.special.active;
    Object.assign(a, { kind: 1, phase: 3, startTick: 1234, phaseTick: 1234, x: 1, y: 16, lane: 2 });
    syncState(state, controller);
    expect([state.eventKind, state.eventPhase, state.eventStartTick, state.eventPhaseTick, state.eventX, state.eventY, state.eventLane]).toEqual([1, 3, 1234, 1234, 100, 1600, 2]);
    const change = encoder.encode().length;
    encoder.discardChanges();
    expect(change - idle).toBeGreaterThan(0);
    expect(change - idle).toBeLessThanOrEqual(20); // brief 11: ≤ 20 B per change
    syncState(state, controller);
    expect(encoder.encode().length).toBeLessThanOrEqual(idle); // nothing per tick while it runs
    encoder.discardChanges();
    Object.assign(a, { phase: 4, phaseTick: 1294 });
    syncState(state, controller);
    expect([state.eventPhase, state.eventPhaseTick]).toEqual([4, 1294]);
    a.kind = -1;
    syncState(state, controller);
    expect(state.eventKind).toBe(255);
    Object.assign(a, { kind: 0, phase: 1 });
    syncState(state, controller);
    resetRunFields(state);
    expect([state.eventKind, state.eventPhase, state.eventStartTick, state.eventPhaseTick, state.eventX, state.eventY, state.eventLane]).toEqual([255, 0, 0, 0, 0, 0, 255]);
  });
});

describe("Story 14.1 syncState: the wave twist and the marked Brute", () => {
  it("copies both (none: 0 / 65535), also with no event running, and clears them with the run", () => {
    const { controller, state } = setup();
    const t = controller.world.twists;
    syncState(state, controller);
    expect([state.twist, state.bountyZombie]).toEqual([0, 65535]);
    t.current = 4;
    t.bountyId = 0;
    syncState(state, controller);
    expect([state.twist, state.bountyZombie, state.eventKind]).toEqual([4, 0, 255]);
    t.bountyId = -1;
    syncState(state, controller);
    expect(state.bountyZombie).toBe(65535);
    t.bountyId = 12;
    syncState(state, controller);
    resetRunFields(state);
    expect([state.twist, state.bountyZombie]).toEqual([0, 65535]);
  });
});

describe("Stories 6.9 + 6.10 syncState: the crate and the survivor", () => {
  it("writes the crate's weapon / claim and the NPC's record on change only (nothing while idle); bandwidth while the NPC walks; reset clears them", () => {
    const { controller, state, encoder } = setup();
    const w = controller.world;
    syncState(state, controller);
    encoder.encode();
    encoder.discardChanges();
    controller.tick();
    syncState(state, controller);
    const idle = encoder.encode().length;
    encoder.discardChanges();
    // a supply drop (as the module writes it)
    const a = w.special.active;
    a.kind = 3; // supply_drop
    a.phase = 7;
    a.x = 10;
    a.y = 20;
    const d = w.special.supplyDrop;
    d.weapon = 9;
    d.level = 2;
    d.claimSlot = 1;
    d.claimTicks = 4;
    syncState(state, controller);
    expect([state.crateWeapon, state.crateClaimSlot, state.crateClaimTicks]).toEqual([9, 1, 4]);
    encoder.encode();
    encoder.discardChanges();
    syncState(state, controller);
    expect(encoder.encode().length).toBe(0); // unchanged (and no tick): no bytes
    encoder.discardChanges();
    // a survivor walking: ≤ ~12 B per tick on top of the idle patch (≈ 240 B/s at 20 Hz)
    a.kind = 5;
    a.phase = 12;
    d.weapon = -1;
    d.claimSlot = -1;
    d.claimTicks = 0;
    const n = w.special.survivor;
    Object.assign(n, { x: 26, y: 21, hp: 50, state: 2, look: 1, leaderSlot: 0, safeX: 8.5, safeY: 17, status: "alive" });
    syncState(state, controller);
    expect([state.npcX, state.npcY, state.npcHp, state.npcState, state.npcLook, state.npcLeaderSlot, state.safeX, state.safeY]).toEqual([2600, 2100, 50, 2, 1, 0, 850, 1700]);
    encoder.encode();
    encoder.discardChanges();
    let walk = 0;
    for (let i = 0; i < 20; i++) {
      n.x += 0.2;
      a.x = n.x;
      syncState(state, controller);
      walk += encoder.encode().length; // no tick: only the NPC's (and marker's) fields
      encoder.discardChanges();
    }
    expect(idle).toBeGreaterThan(0);
    expect(walk / 20).toBeLessThanOrEqual(12);
    (globalThis as unknown as { console: { info(msg: string): void } }).console.info(`[bandwidth] survivor walking: +${(walk / 20).toFixed(1)} B per patch (≈ ${Math.round(walk)} B/s at 20 Hz)`);
    resetRunFields(state);
    expect([state.crateWeapon, state.crateClaimSlot, state.crateClaimTicks, state.npcX, state.npcState, state.npcLeaderSlot, state.safeX]).toEqual([255, 255, 0, 0, 0, 255, 0]);
  });
});

/**
 * Retro E8-A2 (the copy-chain audit): every building field the World can change after the entry was
 * sent, "sent → changed → synced", through the real shared writer, with the patch decoded into a
 * client copy of the state (the PR #21 nit: the wire, not only the server's schema object). The
 * entry must be the SAME on both sides (an in-place update, never a remove + add).
 */
describe("E8-A2 syncState: building fields changed after the entry was sent reach the wire in place", () => {
  function sent(type: string, gx: number, gy: number, rot: number) {
    const { controller, state, encoder } = setup();
    const w = controller.world;
    w.run.phase = "build";
    const me = w.players.get("p0");
    if (me) me.wallet = 2000;
    const r = controller.placeBuilding("p0", { type, gx, gy, rot });
    if (!r.ok) throw new Error(`placement refused: ${r.error}`);
    controller.tick();
    syncState(state, controller);
    const client = new RunState();
    const decoder = new Decoder(client);
    decoder.decode(encoder.encodeAll());
    encoder.discardChanges();
    const serverEntry = state.buildings.get("1");
    const clientEntry = client.buildings.get("1");
    if (!serverEntry || !clientEntry) throw new Error("not sent");
    const b = w.buildings.list[0];
    if (!b) throw new Error("no building");
    /** One room tick's sync, then that tick's patch onto the client copy. */
    const patch = (): void => {
      syncState(state, controller);
      decoder.decode(encoder.encode());
      encoder.discardChanges();
      expect(state.buildings.get("1")).toBe(serverEntry);
      expect(client.buildings.get("1")).toBe(clientEntry);
    };
    return { controller, w, b, client, clientEntry, patch };
  }

  it("type (setBuildingType via upgradeBuilding, version +1)", () => {
    const { controller, clientEntry, patch } = sent("wood_barricade", 18, 28, 1);
    expect(clientEntry.type).toBe("wood_barricade");
    expect(controller.upgradeBuilding("p0", 1).ok).toBe(true);
    patch();
    expect(clientEntry.type).toBe("reinforced_barricade");
  });

  it("owner (disownBuildings, version +1)", () => {
    const { w, clientEntry, patch } = sent("wood_barricade", 18, 28, 1);
    expect(clientEntry.owner).toBe("p0");
    expect(disownBuildings(w, "p0")).toBe(1);
    patch();
    expect(clientEntry.owner).toBe("");
  });

  it("gx, gy, rot (relocateBuilding via moveBuilding, version +1)", () => {
    const { controller, clientEntry, patch } = sent("wood_barricade", 18, 28, 1);
    expect(controller.moveBuilding("p0", { id: 1, gx: 18, gy: 31, rot: 1 }).ok).toBe(true);
    patch();
    expect([clientEntry.gx, clientEntry.gy, clientEntry.rot]).toEqual([18, 31, 1]);
    expect(controller.moveBuilding("p0", { id: 1, gx: 21, gy: 31, rot: 0 }).ok).toBe(true);
    patch();
    expect([clientEntry.gx, clientEntry.gy, clientEntry.rot]).toEqual([21, 31, 0]);
  });

  it("trap (the jaws: bearTrap's setState writes trapState with version +1)", () => {
    const { w, b, clientEntry, patch } = sent("bear_trap", 18, 28, 0);
    expect(clientEntry.trap).toBe(0);
    b.trapState = 1; // what bearTrap.ts › setState does (a private writer)
    w.buildings.version++;
    patch();
    expect(clientEntry.trap).toBe(1);
  });

  it("hp (damage and repair: compared every tick, no version needed)", () => {
    const { b, clientEntry, patch } = sent("wood_barricade", 18, 28, 1);
    expect(clientEntry.hp).toBe(200);
    b.hp = 120.4; // Story 3.5 damage writes hp only
    patch();
    expect(clientEntry.hp).toBe(121);
  });
});

/**
 * E8-A2: the loot bag's record (x, y, untilTick, variant) is copied when its state or place changes.
 * The World writes the tick and the look only in `lootBag.ts › drop` (NONE → OUT, once per run); Story 14.5's
 * `moveLootBagOut` moves it while it is out; this pins that the copy still equals the World after ticks out and a move.
 */
describe("E8-A2 syncState: the loot bag record while out", () => {
  it("drop → sent; ticks out → the World's record still equals the copy", () => {
    const { controller, state, encoder } = setup();
    const w = controller.world;
    Object.assign(w.loot, { state: LOOT_BAG.OUT, x: 30.5, y: 40.25, dropTick: w.tick, untilTick: w.tick + 400, variant: 2, foundBy: null });
    syncState(state, controller);
    const client = new RunState();
    const decoder = new Decoder(client);
    decoder.decode(encoder.encodeAll());
    encoder.discardChanges();
    for (let i = 0; i < 40; i++) {
      controller.tick();
      syncState(state, controller);
      decoder.decode(encoder.encode());
      encoder.discardChanges();
    }
    expect(w.loot.state).toBe(LOOT_BAG.OUT);
    const sent = () => expect([client.lootBagX, client.lootBagY, client.lootBagUntilTick, client.lootBagVariant]).toEqual([w.loot.x, w.loot.y, w.loot.untilTick, w.loot.variant]);
    sent();
    w.loot.x = 32.5; // Story 14.5: a side objective's prop turned solid on it
    syncState(state, controller);
    decoder.decode(encoder.encode());
    expect(client.lootBagX).toBe(32.5);
    sent();
  });
});
