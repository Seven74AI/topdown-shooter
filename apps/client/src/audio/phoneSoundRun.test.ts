import { DOWNTOWN_MAP, ZOMBIE_STATE, addPlayer, consumableIds, createWorld, ensureBodies, loadBalance, setBody, spawnZombie, weaponIds, type SimEvent } from "@topdown/shared";
import { describe, expect, it, vi } from "vitest";
import { fakeScene, type FakeObject } from "../render/darkness/fakeScene.testkit";
import type { ZombieView } from "../render/ZombieView";

vi.mock("../render/city/spriteAtlas", async (orig) => ({ ...(await orig<typeof import("../render/city/spriteAtlas")>()), ensureAtlases: () => ({}) }));
vi.mock("../render/city/charactersAtlas", async (orig) => ({ ...(await orig<typeof import("../render/city/charactersAtlas")>()), ensureCharacterSheets: () => {} }));
vi.mock("../debug/urlOptions", () => ({ urlOptions: () => ({ lowFx: false }) }));
vi.mock("phaser", () => ({ TintModes: { MULTIPLY: 0, FILL: 1, ADD: 2 }, BlendModes: { ADD: 1, NORMAL: 0, MULTIPLY: 2 }, Math: { Vector2: class { constructor(public x: number, public y: number) {} } } }));
vi.mock("../render/fx/fxQuality", () => ({ fxLow: () => false, halfCap: (c: number) => c }));

/**
 * Story 16.6 (AC 11): a phone game's sounds are the same numbers as before the TV's ears. A made-up 60 s run (a survivor on the
 * move, three teammates, zombies) through the real code on a fake Web Audio that writes down every number. In it: the sound events
 * of `FxView` that this story touched or that sit beside them, `ZombieView`, `BodiesView`, `StalkerSounds`, `DustView`, Epic 14's
 * events, the car alarm and the placed loops. Not in it: what `GameScene` itself calls (it can't run here; the story file lists it).
 * The digest below was recorded by this same file on master 6477176, before the story's code.
 */
const RECORDED = { numbers: 18830, digest: "2da5fca3" };

/** FNV-1a over every line. */
function digest(lines: readonly string[]): string {
  let h = 0x811c9dc5;
  for (const l of lines) for (let i = 0; i <= l.length; i++) h = Math.imul(h ^ (i < l.length ? l.charCodeAt(i) : 10), 0x01000193) >>> 0;
  return h.toString(16);
}

function recorder() {
  const log: string[] = [];
  const param = (name: string): object => {
    let value = 0;
    const p: Record<string, unknown> = {};
    Object.defineProperty(p, "value", { get: () => value, set: (v: number) => void ((value = v), log.push(`${name}=${v.toFixed(6)}`)) });
    for (const m of ["setValueAtTime", "linearRampToValueAtTime", "exponentialRampToValueAtTime", "setTargetAtTime"]) p[m] = (v: number, t: number, tau = 0) => (log.push(`${name}.${m}(${v.toFixed(6)},${t.toFixed(4)},${tau})`), p);
    p.cancelScheduledValues = () => p;
    return p;
  };
  const node = (kind: string) => () => {
    log.push(kind);
    return { gain: param("gain"), frequency: param("f"), detune: param("d"), Q: param("q"), pan: param("pan"), playbackRate: param("r"), delayTime: param("dt"), connect: (t: unknown) => t, disconnect() {}, start() {}, stop() {} };
  };
  const ctx = {
    state: "running", sampleRate: 8000, currentTime: 1, destination: {},
    createGain: node("gain"), createOscillator: node("osc"), createBufferSource: node("source"), createBiquadFilter: node("filter"), createStereoPanner: node("panner"), createDelay: node("delay"), createWaveShaper: node("shaper"),
    createBuffer: (_c: number, len: number) => { const d = new Float32Array(len); return { getChannelData: () => d, length: len, sampleRate: 8000, duration: len / 8000 }; },
    addEventListener() {}, resume: () => Promise.resolve(), suspend: () => Promise.resolve(),
  };
  return { ctx, log };
}

describe("Story 16.6 AC 11: a phone's run sounds as it did", () => {
  it("every volume, pan and pitch of a 60 s run", async () => {
    const { ctx, log } = recorder();
    vi.stubGlobal("document", { hidden: false, addEventListener() {}, removeEventListener() {} });
    vi.stubGlobal("window", { AudioContext: function () { return ctx; }, addEventListener() {} });
    let seed = 7;
    const rnd = (): number => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    vi.spyOn(Math, "random").mockImplementation(rnd);
    const sfx = await import("./placeholderSfx");
    const { RECORDED_CLIP_IDS, setListener } = await import("./recordedSfx");
    const { FxView } = await import("../render/FxView");
    const { loadClips, resetClipsForTests } = await import("./clipLoader");
    sfx.unlockAudio();
    resetClipsForTests(); // its own load has no network here
    await loadClips(ctx as unknown as BaseAudioContext, RECORDED_CLIP_IDS, {
      fetch: async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(4) }),
      decode: async () => ({ duration: 1.5, length: 12000, sampleRate: 8000, getChannelData: () => new Float32Array([0, 0.5, 0.2, 0]) }) as unknown as AudioBuffer,
    });
    const balance = loadBalance();
    const fs = fakeScene(["fx_gunfire"]);
    const sc = fs.scene as unknown as Record<string, unknown>;
    sc.time = { now: 1000 };
    sc.cameras = { main: { worldView: { x: 0, y: 0, width: 48, height: 32, contains: () => true } } };
    sc.tweens = { add: () => ({}), killTweensOf: () => {} };
    const add = sc.add as Record<string, (...a: unknown[]) => FakeObject>;
    add.rectangle = () => Object.assign(add.circle!(), { setSize() { return this; }, setFillStyle() { return this; } });
    const zv = { flash() {}, flashLit() {}, killed: () => null, diedLying: () => false, killDir() {}, strike() {}, burnt: () => false, explosion() {}, fireKill() {}, deaths: { goreBlood: null, smear: null } };
    const fx = new FxView(fs.scene, zv as unknown as ZombieView, "p0");
    fx.balance = balance;
    const w = createWorld({ balance, seed: 1, map: DOWNTOWN_MAP, systems: { waves: () => {}, zombies: () => {} } });
    fx.world = w;
    const ids = ["p0", "p1", "p2", "p3"];
    ids.forEach((id, i) => addPlayer(w, id, 20 + i, 16));
    const { ZombieView: RealZombies } = await import("../render/ZombieView");
    const { BodiesView } = await import("../render/BodiesView");
    const { StalkerSounds } = await import("../render/StalkerSounds");
    const { DustView } = await import("../render/city/DustView");
    const { epic14EventSound, sleeperRattleSound } = await import("./epic14Sounds");
    const cues: Record<string, number> = {};
    const { CHASE, WINDUP, FROZEN, LYING } = ZOMBIE_STATE;
    w.run.phase = "wave";
    ensureBodies(w);
    w.decay.stage = 4;
    w.obstacles.walls.push({ minX: 20, minY: 12, maxX: 30, maxY: 20, name: "rubble_test" } as never);
    w.obstacles.version++;
    const zombies = new RealZombies(fs.scene, balance, w.zombies.capacity);
    const bodies = new BodiesView(fs.scene, sleeperRattleSound);
    const stalker = new StalkerSounds(balance);
    const dust = new DustView(fs.scene, 20, 20, false);
    const walking = ["stalker", "walker", "walker", "crawler", "runner", "spitter", "bloater", "brute", "grabber"].map((t, i) => spawnZombie(w, t as "walker", 10 + 3 * i, 16, true));
    const sleeper = spawnZombie(w, "sleeper", w.bodies.x[0] as number, w.bodies.y[0] as number, true);
    w.zombies.state[sleeper] = LYING;
    setBody(w.bodies, 0, false);
    const loops = [sfx.startTeammateLoop("chainsaw", 20, 16), sfx.startLooterLoop(25, 16), sfx.startLinemanLoop(15, 10), sfx.startGrabberLoop(30, 20)];
    expect(loops.every((l) => l !== null)).toBe(true);
    expect(sfx.startCarAlarmLoop(40, 10)).toBe(true);
    const items = consumableIds(balance);
    const weapons = weaponIds(balance).filter((x) => !["flamethrower", "grenade_launcher"].includes(x));
    const buildings = Object.keys(balance.buildings.types ?? balance.buildings).filter((b) => b.includes("barricade") || b.includes("turret"));
    log.length = 0;
    for (let f = 0; f < 60 * 30; f++) {
      ctx.currentTime += 1 / 30;
      ids.forEach((id, i) => {
        const p = w.players.get(id)!;
        p.x = 24 + 20 * Math.sin(f / (300 + 90 * i));
        p.y = 16 + 13 * Math.cos(f / (240 + 70 * i));
      });
      const me = w.players.get("p0")!;
      setListener(me.x, me.y);
      if (rnd() < 0.5) {
        const id = ids[Math.floor(rnd() * 4)] as string;
        const p = w.players.get(id)!;
        const weapon = weapons[Math.floor(rnd() * weapons.length)] as string;
        const at = { x: rnd() * 48, y: rnd() * 32 };
        const cell = { gx: Math.floor(at.x * 2), gy: Math.floor(at.y * 2), rot: 0, buildingType: buildings[Math.floor(rnd() * buildings.length)] as string, buildingId: 1 };
        const events = [
          { type: "weapon.fired", playerId: id, weapon, x: p.x, y: p.y, dirX: 1, dirY: 0 },
          { type: "weapon.reload_started", playerId: id, weapon, reloadS: 1.4 },
          { type: "weapon.reloaded", playerId: id, weapon },
          { type: "weapon.swap_started", playerId: id, weapon },
          { type: "weapon.swapped", playerId: id, weapon },
          { type: "melee.swung", playerId: id, weapon: ["machete", "fire_axe", "chainsaw"][Math.floor(rnd() * 3)], x: p.x, y: p.y, dirX: 1, dirY: 0, arcDeg: 110, rangeM: 1.8 },
          { type: "consumable.used", playerId: id, item: Math.floor(rnd() * items.length) },
          { type: "molotov.ignited", ...at },
          { type: "bear_trap.snapped", buildingId: 2, ...at },
          { type: "zombie.hit", zombieId: 0, ...at, dirX: 1, dirY: 0, damage: 1, weapon, sourceId: id },
          { type: "building.destroyed", ...at, ...cell, ownerId: id },
          { type: "building.sold", ...at, ...cell, ownerId: id },
          { type: "building.repaired", ...at, ...cell, playerId: id },
          { type: "building.upgraded", ...at, ...cell, playerId: id, level: 2 },
          { type: "turret.fired", ...at, ...cell, dirX: 1, dirY: 0 },
        ];
        const e = events[Math.floor(rnd() * events.length)] as unknown as SimEvent;
        cues[e.type] = (cues[e.type] ?? 0) + 1;
        fx.handle(e);
        const other = [
          { type: "screamer.screamed", zombieId: 1, ...at },
          { type: "zombie.shot_blocked", zombieId: 1, ...at },
          { type: "money.earned", playerId: id, amount: 50, reason: "bounty" },
          { type: "turret.fired", ...at, newTarget: true },
        ];
        epic14EventSound(other[Math.floor(rnd() * 4)] as unknown as SimEvent, w, "p0", () => 0);
      }
      sc.time = { now: 1000 + (f * 1000) / 30 };
      walking.forEach((id, i) => {
        const z = w.zombies;
        z.prevX[id] = z.x[id] as number;
        z.prevY[id] = z.y[id] as number;
        z.x[id] = 24 + 18 * Math.sin(f / (70 + 20 * i) + i);
        z.y[id] = 16 + 12 * Math.cos(f / (90 + 15 * i) + i);
        z.state[id] = (f + 40 * i) % 200 < 60 ? (i === 0 ? FROZEN : WINDUP) : CHASE;
      });
      const counted = (name: string, run: () => void): void => {
        const n = log.length;
        run();
        if (log.length > n) cues[name] = (cues[name] ?? 0) + 1;
      };
      counted("ZombieView", () => zombies.update(w, 1));
      counted("BodiesView", () => bodies.update(w, 1 / 30, me.x, me.y, 0, 0, 48, 32));
      counted("StalkerSounds", () => stalker.update(w, zombies, 1 / 30, me.x, me.y, true));
      counted("DustView", () => dust.update(w, 0, 0, 0, 48, 32, 1 / 30));
      counted("placed loops", () => loops.forEach((l, i) => l?.move(24 + 15 * Math.sin(f / 60 + i), 16)));
      counted("car alarm", () => sfx.setCarAlarmAt(40, 10));
      fx.update(1000 / 30);
    }
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    // every part was heard
    for (const name of ["melee.swung", "consumable.used", "molotov.ignited", "weapon.swap_started", "bear_trap.snapped", "ZombieView", "BodiesView", "StalkerSounds", "DustView", "placed loops", "car alarm"]) expect(cues[name] ?? 0, name).toBeGreaterThan(1);
    expect({ numbers: log.length, digest: digest(log) }).toEqual(RECORDED);
  });
});
