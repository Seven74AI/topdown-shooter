import { describe, expect, it } from "vitest";
import { loadBalance } from "../config/balance";
import { REWIND_MAX_TICKS, TICK_DT_S } from "../config/constants";
import { setLoadout } from "../combat/loadout";
import { setZombieHistoryEnabled } from "../combat/rewind";
import type { SimEvent } from "../core/simEvents";
import { ticksFor } from "../core/time";
import { createWorld, setInput, step, type World } from "../core/world";
import { DEG_TO_RAD } from "../math/vec";
import { NEUTRAL_INPUT } from "../net/input";
import { addPlayer } from "../player/player";
import { facesSpot } from "./shield";
import { spawnZombie } from "./zombiePool";
import { isWindupState } from "./zombieTypes";

/**
 * Story 14.4, review of 2026-12-24. L4 (designer: A): the Riot zombie shoves only a player inside its shield's front arc;
 * beside or behind it a player is safe, and it keeps turning toward them. L5: guards that had no test.
 */
const NO_WAVES = { waves: () => {} };
const balance = loadBalance();
const riot = balance.zombies.types.riot!;
const SHIELD = riot.shield!;
const HALF = SHIELD.arcDeg / 2;
const TURN_PER_TICK = SHIELD.turnDegPerS * TICK_DT_S;
const PULL = ticksFor(riot.windupS);
const ZX = 24;
const ZY = 16;
const TOUCH = riot.radiusM + balance.player.radiusM;
const count = (ev: SimEvent[], type: SimEvent["type"]): number => ev.filter((e) => e.type === type).length;

/** A Riot zombie at (24, 16) looking along +x and a player touching it at `deg` from its look. */
function setup(deg: number) {
  const w = createWorld({ balance, seed: 1, systems: NO_WAVES });
  const p = addPlayer(w, "p0", ZX + TOUCH * Math.cos(deg * DEG_TO_RAD), ZY + TOUCH * Math.sin(deg * DEG_TO_RAD));
  p.hp = p.maxHp = 1e9;
  const id = spawnZombie(w, "riot", ZX, ZY);
  w.zombies.facing[id] = 0;
  const ev: SimEvent[] = [];
  w.events.subscribe((e) => ev.push({ ...e }));
  const put = (at: number): void => {
    p.x = (w.zombies.x[id] as number) + TOUCH * Math.cos(at);
    p.y = (w.zombies.y[id] as number) + TOUCH * Math.sin(at);
  };
  return { w, p, id, ev, put };
}
const look = (w: World, id: number): number => (w.zombies.facing[id] as number) / DEG_TO_RAD;

describe("the Riot zombie shoves only what is in front of its shield (L4)", () => {
  it("the arc's edge is exact to 0.01° on both sides, for every look and distance", () => {
    const { w, id } = setup(0);
    for (const f of [0, 37, 90, 179, -120]) {
      w.zombies.facing[id] = f * DEG_TO_RAD;
      for (const d of [0.1, 0.82, 1.2]) for (const s of [-1, 1]) {
        const at = (off: number) => facesSpot(w, id, d * Math.cos((f + s * off) * DEG_TO_RAD), d * Math.sin((f + s * off) * DEG_TO_RAD), SHIELD);
        expect([at(HALF - 0.01), at(HALF + 0.01), at(180), at(0)]).toEqual([true, false, false, true]);
      }
    }
  });

  it("starts only with the player inside the arc (it turns first, then looks), in 0.01° steps round both edges", () => {
    for (const s of [-1, 1]) {
      let last = true;
      let changes = 0;
      for (let k = -50; k <= 50; k++) {
        const off = HALF + TURN_PER_TICK + k * 0.01;
        const { w, id } = setup(s * off);
        step(w, TICK_DT_S);
        const starts = isWindupState(w.zombies.state[id] as number);
        if (Math.abs(k) > 2) expect([off, starts]).toEqual([off, k < 0]);
        if (starts !== last) changes++;
        last = starts;
      }
      expect(changes).toBe(1);
    }
  });

  it("a player who has left the arc when the pull back ends isn't hit; one just inside is: 0.01° steps", () => {
    for (const s of [-1, 1]) for (let k = -30; k <= 30; k++) {
      const { w, p, id, ev, put } = setup(0);
      step(w, TICK_DT_S);
      expect(isWindupState(w.zombies.state[id] as number)).toBe(true);
      for (let t = 1; t < PULL; t++) step(w, TICK_DT_S);
      // the last tick turns toward the player before the blow
      put(w.zombies.facing[id]! + s * (HALF + TURN_PER_TICK + k * 0.01) * DEG_TO_RAD);
      const x = p.x;
      step(w, TICK_DT_S);
      expect(isWindupState(w.zombies.state[id] as number)).toBe(false);
      if (Math.abs(k) <= 2) continue; // float32 noise at the very edge
      expect([k, count(ev, "player.damaged")]).toEqual([k, k < 0 ? 1 : 0]);
      if (k > 0) expect(p.x).toBeCloseTo(x, 1);
    }
  });

  it("someone standing still at its back: it turns to them at full speed and shoves them, never stuck", () => {
    for (const deg of [180, 179.99, -179.99, 150, -100, 65]) {
      const { w, id, ev } = setup(deg);
      let first = -1;
      let before = look(w, id);
      for (let t = 0; t < ticksFor(3) && first < 0; t++) {
        step(w, TICK_DT_S);
        const now = look(w, id);
        if (!isWindupState(w.zombies.state[id] as number) && first < 0 && count(ev, "player.damaged") === 0) expect(Math.abs(now - before)).toBeCloseTo(TURN_PER_TICK, 2);
        before = now;
        if (count(ev, "player.damaged") > 0) first = t + 1;
      }
      const turn = Math.max(0, Math.ceil((Math.abs(deg) - HALF) / TURN_PER_TICK - 1e-6));
      expect([deg, first >= turn + PULL && first <= turn + PULL + 2]).toEqual([deg, true]);
    }
  });

  it("one player circling it: always behind its turn he is never shoved; slower than it turns, he is; it never stops turning to him", () => {
    for (const [degPerS, shoved] of [[SHIELD.turnDegPerS + 5, false], [SHIELD.turnDegPerS - 30, true]] as const) for (const s of [-1, 1]) {
      const { w, id, ev, put } = setup(s * 100);
      let at = s * 100 * DEG_TO_RAD;
      let turned = 0;
      let last = look(w, id);
      for (let t = 0; t < ticksFor(12); t++) {
        put(at);
        at += s * degPerS * DEG_TO_RAD * TICK_DT_S;
        step(w, TICK_DT_S);
        const d = ((look(w, id) - last + 540) % 360) - 180;
        turned += d * s;
        last = look(w, id);
      }
      expect([degPerS, count(ev, "player.damaged") > 0]).toEqual([degPerS, shoved]);
      expect(turned).toBeGreaterThan(shoved ? 700 : 12 * SHIELD.turnDegPerS - 20); // it kept turning toward him all the time
    }
  });

  it("one in front and one nearer behind: the shove it pulled back for the front one still lands on them", () => {
    const { w, id, ev } = setup(0);
    const back = addPlayer(w, "p1", ZX - 3, ZY);
    back.hp = back.maxHp = 1e9;
    step(w, TICK_DT_S);
    for (let t = 1; t < PULL; t++) step(w, TICK_DT_S);
    back.x = (w.zombies.x[id] as number) - TOUCH + 0.01;
    back.y = w.zombies.y[id] as number;
    step(w, TICK_DT_S);
    expect(ev.filter((e) => e.type === "player.damaged").map((e) => (e.type === "player.damaged" ? e.playerId : ""))).toEqual(["p0"]);
  });
});

describe("guards of the shield that had no test (L5)", () => {
  it("held by a bear trap it still turns its shield toward the player, at its own speed", () => {
    const w = createWorld({ balance, seed: 1, systems: NO_WAVES });
    const p = addPlayer(w, "p0", 30, 16);
    p.hp = p.maxHp = 1e9;
    const id = spawnZombie(w, "riot", 20, 16);
    w.zombies.holdTicks[id] = 60; // a trap's jaws (`bearTrap.ts`)
    p.x = 20;
    p.y = 26;
    const x = w.zombies.x[id];
    const from = look(w, id);
    for (let t = 0; t < 10; t++) step(w, TICK_DT_S);
    expect(w.zombies.holdTicks[id]).toBeGreaterThan(0);
    expect(w.zombies.x[id]).toBe(x);
    expect(look(w, id) - from).toBeCloseTo(10 * TURN_PER_TICK, 1);
  });

  it("online, a real shot is judged by the shield as the shooter saw it: raised then and gone now stops it; gone then and raised now doesn't", () => {
    for (const raisedThen of [true, false]) {
      const w = createWorld({ balance, seed: 1, systems: { ...NO_WAVES, zombies: () => {} } });
      setZombieHistoryEnabled(w, true);
      const p = addPlayer(w, "p0", 20, 16);
      p.rewindMaxTicks = REWIND_MAX_TICKS;
      setLoadout(balance, p.loadout, ["pistol", null]);
      const id = spawnZombie(w, "riot", 22, 16);
      const ev: SimEvent[] = [];
      w.events.subscribe((e) => ev.push({ ...e }));
      const toward = Math.PI; // at the shooter
      w.zombies.facing[id] = raisedThen ? toward : 0;
      let seq = 0;
      const tick = (over = {}): void => {
        setInput(w, "p0", { ...NEUTRAL_INPUT, seq: ++seq, ...over });
        step(w, TICK_DT_S);
      };
      for (let t = 0; t < 12; t++) tick();
      const seen = w.tick;
      tick();
      w.zombies.facing[id] = raisedThen ? 0 : toward;
      tick();
      tick({ aimX: 1, aimY: 0, fire: true, isMouse: true, viewTick: (seen - 1) * 100 });
      for (let t = 0; t < 4; t++) tick();
      expect([raisedThen, count(ev, "zombie.shot_blocked"), count(ev, "zombie.hit")]).toEqual(raisedThen ? [true, 1, 0] : [false, 0, 1]);
    }
  });
});
