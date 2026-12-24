import { describe, expect, it, vi } from "vitest";
import { DOWNTOWN_MAP, ZOMBIE_STATE, ZOMBIE_TYPES, createWorld, loadBalance, spawnZombie } from "@topdown/shared";

vi.mock("phaser", () => ({ BlendModes: { ADD: 1, NORMAL: 0, MULTIPLY: 2 }, TintModes: { MULTIPLY: 0, FILL: 1, ADD: 2 } }));
vi.mock("./city/spriteAtlas", async (orig) => ({ ...(await orig<typeof import("./city/spriteAtlas")>()), ensureAtlases: () => ({}) }));
vi.mock("../audio/placeholderSfx", () => ({ playSfx: () => {}, playSfxAt: () => {}, playWeaponReload: () => false }));
vi.mock("../debug/urlOptions", () => ({ urlOptions: () => ({ lowFx: false }) }));

import { ZombieView } from "./ZombieView";
import { ART_INDEX, ART_TYPES } from "./artTypes";
import { fakeScene } from "./darkness/fakeScene.testkit";

/** Stories 14.3 / 14.4: until their art lands the two new types borrow a drawing, and nothing breaks in any state. */
const balance = loadBalance();

describe("the new zombies' placeholder looks (Stories 14.3 / 14.4)", () => {
  it("every type has an art to borrow; the types with their own keep their index", () => {
    ZOMBIE_TYPES.forEach((t, i) => expect(ART_TYPES[ART_INDEX[i] as number]).toBe(t === "screamer" ? "walker" : t === "riot" ? "brute" : t));
  });

  it("they draw at their own size, the Riot zombie turned where its shield points, through every state, a hit and a death", () => {
    const fs = fakeScene();
    const sc = fs.scene as unknown as Record<string, unknown>;
    const time = { now: 1000 };
    sc.time = time;
    sc.cameras = { main: { worldView: { x: 0, y: 0, width: 48, height: 32 } } };
    const w = createWorld({ balance, seed: 1, map: DOWNTOWN_MAP, systems: { waves: () => {}, zombies: () => {} } });
    const s = spawnZombie(w, "screamer", 22, 16);
    const r = spawnZombie(w, "riot", 26, 16);
    w.zombies.facing[r] = 1;
    const zv = new ZombieView(fs.scene as never, balance, 64);
    for (const state of [ZOMBIE_STATE.CHASE, ZOMBIE_STATE.WINDUP, ZOMBIE_STATE.SCREAM, ZOMBIE_STATE.CHASE, ZOMBIE_STATE.RUSH, ZOMBIE_STATE.RUSH_WINDUP, ZOMBIE_STATE.RUSH]) {
      w.zombies.state[s] = state;
      w.zombies.state[r] = state === ZOMBIE_STATE.SCREAM ? ZOMBIE_STATE.CHASE : state;
      for (let k = 0; k < 5; k++) {
        time.now += 16;
        zv.update(w, 1);
      }
      expect(zv.drawnImage(s)).toBeDefined();
      expect(Math.abs((zv.drawnImage(r)?.rotation ?? 0) - 1)).toBeLessThan(0.1);
    }
    expect((zv.drawnImage(r) as unknown as { displayWidth: number }).displayWidth).toBeLessThan(1.4); // 0.35 m body, not the Brute's 0.6
    zv.flash(s);
    zv.strike(r);
    time.now += 500;
    zv.update(w, 1);
    zv.killed(s, "smg");
    zv.killed(r, "smg");
    zv.update(w, 1);
  });
});
