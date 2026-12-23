import { describe, expect, it } from "vitest";
import { TICK_DT_S } from "../config/constants";
import { createWorld, step, type World } from "../core/world";
import { DOWNTOWN_MAP } from "../map/downtown";
import { addPlayer } from "../player/player";
import { holdPlayer } from "../player/hold";
import { igniteMolotov } from "../hazards/molotov";
import { consumableIndex } from "../economy/consumables";
import { killZombie } from "../zombies/zombiePool";
import { zombieTypeIndex } from "../zombies/zombieTypes";
import { createFogRadii, fogRadiiOf } from "../decay/collapse";
import { EVENT_KINDS } from "../events/eventState";
import { skipWave, startBuild, startWave } from "../run/runStateMachine";
import { waveMixOf, waveSize } from "../waves/waveDirector";
import { balance } from "../events/testEvents";
import { TWIST_KINDS, twistOfWave, type TwistKind } from "./twistState";

const TW = balance.waves.twists;

/** A run at its first build phase, its twists drawn. */
function run(seed: number, players = 2): World {
  const w = createWorld({ balance, seed, map: DOWNTOWN_MAP });
  for (let i = 0; i < players; i++) addPlayer(w, `p${i}`, 24 + i, 16);
  startBuild(w);
  step(w, TICK_DT_S);
  return w;
}

/** The run at the start of wave `wave`, which has `kind` (and no other twist). */
function atWave(wave: number, kind: TwistKind | null, seed = 5): World {
  const w = run(seed);
  w.debug.godMode = true;
  w.twists.byWave.fill(0);
  if (kind) w.twists.byWave[wave] = TWIST_KINDS.indexOf(kind) + 1;
  w.special.count = 0;
  w.waves.number = wave - 1;
  startWave(w);
  return w;
}

const drawnWaves = (w: World): number[] => Array.from(w.twists.byWave, (_, i) => i).filter((i) => w.twists.byWave[i] !== 0);
const eventsIn = (w: World, wave: number) => w.special.schedule.slice(0, w.special.count).filter((e) => e.wave === wave);

describe("Story 14.1: the draw", () => {
  it("300 seeds: 3 different twists on 3 waves of 3–8, always wave 6; the same seed draws the same", () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 300; seed++) {
      const w = run(seed, 1);
      const waves = drawnWaves(w);
      expect(waves, `seed ${seed}`).toHaveLength(TW.perRun);
      expect(waves).toContain(6);
      for (const n of waves) expect(n >= 3 && n <= 8).toBe(true);
      const kinds = waves.map((n) => twistOfWave(w.twists, n));
      expect(new Set(kinds).size).toBe(TW.perRun);
      waves.forEach((n, i) => seen.add(`${n}:${kinds[i]}`));
      if (seed % 50 === 0) expect(Array.from(run(seed, 1).twists.byWave)).toEqual(Array.from(w.twists.byWave));
    }
    expect(seen.size).toBe(6 * 4 - 1); // every kind on every wave, except Double event on wave 5
  });

  it("300 seeds: Fog never meets a power failure; Double event has two events, a short one first, no kind twice in the run", () => {
    let doubles = 0;
    let fallbacks = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const w = run(seed, 1);
      const all = w.special.schedule.slice(0, w.special.count);
      expect(new Set(all.map((e) => e.kind)).size, `seed ${seed}`).toBe(all.length);
      for (const n of drawnWaves(w)) {
        const kind = twistOfWave(w.twists, n);
        const names = eventsIn(w, n).map((e) => EVENT_KINDS[e.kind] as string);
        if (kind === "fog") expect(names).not.toContain("power_failure");
        if (kind !== "double_event") continue;
        doubles++;
        expect(names, `seed ${seed}`).toHaveLength(2);
        const short = TW.doubleEvent.firstKinds as readonly string[];
        const elsewhere = all.filter((e) => e.wave !== n).map((e) => EVENT_KINDS[e.kind] as string);
        // the car alarm (up to 35 s) goes first only when both short events are used in other waves or can't run here
        if (names[0] === TW.doubleEvent.firstFallback) fallbacks++;
        else expect(short, `seed ${seed}`).toContain(names[0]);
        if (short.every((k) => !elsewhere.includes(k)) && n >= 4) expect(short).toContain(names[0]);
        expect(eventsIn(w, n).map((e) => e.startFraction)).toEqual([TW.doubleEvent.firstFraction, TW.doubleEvent.secondFraction]);
      }
    }
    expect(doubles).toBeGreaterThan(50);
    expect(fallbacks).toBeLessThan(doubles / 5);
  });

  it("the scheduled events of a seed are the ones it had before the twists", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const off = createWorld({ balance: { ...balance, waves: { ...balance.waves, twists: { ...TW, perRun: 0 } } }, seed, map: DOWNTOWN_MAP });
      addPlayer(off, "p0", 24, 16);
      startBuild(off);
      step(off, TICK_DT_S);
      expect(drawnWaves(off)).toEqual([]);
      const on = run(seed, 1);
      const kept = on.special.schedule.slice(0, on.special.count).map((e) => `${e.kind}@${e.wave}`);
      for (const e of off.special.schedule.slice(0, off.special.count)) expect(kept).toContain(`${e.kind}@${e.wave}`);
    }
  });

  it("the coming wave's twist is known in the build phase, stays in the wave, and is gone after it; none in endless", () => {
    const w = run(3);
    w.twists.byWave.fill(0);
    w.twists.byWave[4] = 2;
    w.waves.number = 3;
    step(w, TICK_DT_S);
    expect(w.twists.current).toBe(2);
    startWave(w);
    step(w, TICK_DT_S);
    expect([w.waves.number, w.twists.current]).toEqual([4, 2]);
    w.waves.number = 5;
    step(w, TICK_DT_S);
    expect(w.twists.current).toBe(0);
    w.waves.number = 4;
    w.run.endless = true;
    step(w, TICK_DT_S);
    expect(w.twists.current).toBe(0);
  });
});

describe("Story 14.1: the four twists", () => {
  it("Fog: 10 m of sight in the wave only, before the collapse's own fog", () => {
    const w = atWave(4, "fog");
    const r = createFogRadii();
    step(w, TICK_DT_S);
    expect(fogRadiiOf(w, r)).toEqual({ clearM: TW.fog.clearM, radiusM: TW.fog.radiusM });
    w.run.phase = "build";
    w.waves.number = 3;
    expect(fogRadiiOf(w, r).radiusM).toBe(Infinity);
    const plain = atWave(4, null);
    step(plain, TICK_DT_S);
    expect(fogRadiiOf(plain, r).radiusM).toBe(Infinity);
  });

  it("Sprint: 30 % fewer zombies, half of them Runners, every other type still there", () => {
    const runner = zombieTypeIndex("runner");
    for (let wave = 3; wave <= 8; wave++) {
      const w = atWave(wave, "sprint");
      expect(w.waves.size).toBe(Math.round(waveSize(balance, wave, 2) * 0.7));
      expect(Math.abs((w.waves.typeTarget[runner] as number) / w.waves.size - 0.5), `wave ${wave}`).toBeLessThan(0.05);
      expect(w.waves.typeTarget.reduce((a, b) => a + b, 0)).toBe(w.waves.size);
      const had = Object.values(waveMixOf(balance, wave)).filter((n) => n > 0).length;
      expect(Array.from(w.waves.typeTarget).filter((n) => n > 0).length).toBeGreaterThanOrEqual(had);
    }
  });

  it("Bounty: one Brute more than the wave has, the first is marked; its death pays everyone once, no other Brute does", () => {
    const brute = zombieTypeIndex("brute");
    for (const wave of [3, 7]) {
      const w = atWave(wave, "bounty");
      expect(w.waves.fixedTarget[brute]).toBe((balance.waves.fixed[wave - 1]?.brute ?? 0) + 1);
      expect(w.waves.size).toBe(waveSize(balance, wave, 2));
      const out = w.players.get("p1")!;
      out.status = "out";
      let marked = -1;
      const paid: string[] = [];
      let killed = 0;
      w.events.subscribe((e) => {
        if (e.type === "money.earned" && e.reason === "bounty") paid.push(`${e.playerId}:${e.amount}`);
      });
      for (let t = 0; t < 20 * 90 && w.waves.queued > 0; t++) {
        step(w, TICK_DT_S);
        if (w.twists.bountyId >= 0) marked = w.twists.bountyId;
        if (marked >= 0 && killed < 2) {
          const z = w.zombies;
          for (let i = z.aliveCount - 1; i >= 0; i--) {
            const id = z.aliveIds[i] as number;
            if (z.type[id] === brute) {
              killZombie(w, id, "p0", "pistol");
              killed++;
            }
          }
        } else if (w.zombies.aliveCount > 60) {
          for (let i = w.zombies.aliveCount - 1; i >= 30; i--) if (w.zombies.type[w.zombies.aliveIds[i] as number] !== brute) killZombie(w, w.zombies.aliveIds[i] as number, null, "test");
        }
      }
      expect(marked, `wave ${wave}`).toBeGreaterThanOrEqual(0);
      expect(killed).toBeGreaterThan(0);
      expect(paid.sort()).toEqual([`p0:${TW.bounty.reward}`, `p1:${TW.bounty.reward}`]);
      expect(w.twists.bountyId).toBe(-1);
    }
  });

  it("Bounty: fire pays it too (a molotov's or a car fire's), and the mark never moves to another zombie", () => {
    for (const by of ["molotov", "car"] as const) {
      const w = atWave(3, "bounty");
      const paid: string[] = [];
      const marked = new Set<number>();
      w.events.subscribe((e) => {
        if (e.type === "money.earned" && e.reason === "bounty") paid.push(e.playerId);
      });
      let lit = false;
      for (let t = 0; t < 20 * 60 && !(lit && w.twists.bountyId < 0); t++) {
        step(w, TICK_DT_S);
        const id = w.twists.bountyId;
        if (id < 0) continue;
        marked.add(id);
        const z = w.zombies;
        z.hp[id] = 1;
        if (by === "molotov") {
          z.x[id] = z.prevX[id] = 24; // held in the open, in one fire at a time
          z.y[id] = z.prevY[id] = 20;
        }
        if (by === "molotov" && t % 40 === 0) igniteMolotov(w, consumableIndex(balance, "molotovs"), z.x[id] as number, z.y[id] as number, "p0");
        if (by === "car") (w.decay.fires as { x: number; y: number; radiusM: number }[]).splice(0, 1, { x: z.x[id] as number, y: z.y[id] as number, radiusM: 3 } as never);
        lit = true;
      }
      expect(marked.size, by).toBe(1);
      expect(w.twists.bountyId, by).toBe(-1);
      expect(paid.sort(), by).toEqual(["p0", "p1"]);
      for (let t = 0; t < 60; t++) step(w, TICK_DT_S);
      expect(w.twists.bountyId, by).toBe(-1);
    }
  });

  it("Bounty: a held player is paid too; the dev skip-wave pays nothing", () => {
    const w = atWave(3, "bounty");
    for (let t = 0; t < 20 * 60 && w.twists.bountyId < 0; t++) step(w, TICK_DT_S);
    const id = w.twists.bountyId;
    expect(id).toBeGreaterThanOrEqual(0);
    const held = w.players.get("p1")!;
    holdPlayer(w, "p1");
    const before = held.earned;
    killZombie(w, id, null, "pistol");
    step(w, TICK_DT_S);
    expect(held.earned - before).toBe(TW.bounty.reward);

    const s = atWave(3, "bounty");
    for (let t = 0; t < 20 * 60 && s.twists.bountyId < 0; t++) step(s, TICK_DT_S);
    let paid = 0;
    s.events.subscribe((e) => {
      if (e.type === "money.earned" && e.reason === "bounty") paid++;
    });
    skipWave(s);
    step(s, TICK_DT_S);
    expect([paid, s.twists.bountyId]).toEqual([0, -1]);
  });

  it("Double event: both events run in the wave, one after the other", () => {
    let both = 0;
    for (let seed = 1; seed <= 60 && both < 3; seed++) {
      const w = run(seed);
      const wave = drawnWaves(w).find((n) => twistOfWave(w.twists, n) === "double_event");
      if (wave === undefined || eventsIn(w, wave).some((e) => EVENT_KINDS[e.kind] === "survivor")) continue;
      w.debug.godMode = true;
      w.waves.number = wave - 1;
      w.run.phase = "wave";
      startBuild(w); // the wave's own decay stage (the gas leak needs it)
      startWave(w);
      const started: string[] = [];
      w.events.subscribe((e) => {
        if (e.type === "event.triggered") started.push(String(e.kind));
      });
      for (let t = 0; t < 20 * 150 && w.waves.number === wave && w.run.phase === "wave"; t++) {
        step(w, TICK_DT_S);
        const z = w.zombies;
        if (z.aliveCount > 40) for (let i = z.aliveCount - 1; i >= 20; i--) killZombie(w, z.aliveIds[i] as number, null, "test");
      }
      expect(started, `seed ${seed}`).toHaveLength(2);
      both++;
    }
    expect(both).toBe(3);
  });
});
