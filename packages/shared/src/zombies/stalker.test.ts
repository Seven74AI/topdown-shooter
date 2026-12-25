/** Story 15.4: the Stalker's own rules: who watches it, how it freezes and thaws, how it hits. What the rest of the game does with it: `stalkerGuards.test.ts`. */
import { describe, expect, it } from "vitest";
import { TICK_DT_S } from "../config/constants";
import { ticksFor } from "../core/time";
import { step } from "../core/world";
import type { MapBox } from "../map/districtMap";
import { holdPlayer, returnPlayer } from "../player/hold";
import { downPlayer } from "../player/downed";
import { removePlayer, type PlayerState } from "../player/player";
import { S, T, balance, face, frozen, input, place, run, spot, stalkerAt, type Rig } from "./stalker.testkit";
import { buildAt } from "./sleeper.testkit";
import { stalkerStats } from "./stalker";
import { isZombieAlive, killZombie, spawnZombie } from "./zombiePool";
import { ZOMBIE_STATE, zombieTypeIndex, type ZombieTypeId } from "./zombieTypes";

const LINGER = ticksFor(S.lingerS);

/** One tick with a Stalker `m` metres away at `deg` degrees from the player's aim: does it stand frozen? */
function seenAt(m: number, deg: number): boolean {
  const r = stalkerAt(20 + m, 16, [[20, 16, deg]]);
  run(r.w, 1);
  return frozen(r.w, r.id);
}

describe("Story 15.4: who watches it", () => {
  it("the approved numbers", () => {
    expect(T).toMatchObject({ hp: 80, speedMps: 5, damage: 30, windupS: 0.6, reward: 20, maxAlive: 1, hearsScream: false, attackIntervalS: 1.5 });
    expect(S).toEqual({ watchM: 12, watchHalfDeg: 35, lingerS: 0.25, nearM: 3 });
    expect(T.speedMps).toBeGreaterThan(balance.player.speedMps);
  });

  it("the edge of the look: 34.9° sees it, 35.1° doesn't, on both sides", () => {
    expect([34.9, 35.1, -34.9, -35.1].map((deg) => seenAt(8, deg))).toEqual([true, false, true, false]);
  });

  it("the edge of its reach: 11.99 m sees it, 12.01 m doesn't", () => {
    expect([11.99, 12.01].map((m) => seenAt(m, 0))).toEqual([true, false]);
  });

  it("the aim swept in 0.01° steps from 34° to 36°: frozen up to 35°, not after, one change", () => {
    const r = stalkerAt(28, 16, [[20, 16, 0]]);
    let changes = 0;
    let last = true;
    let at = 0;
    for (let k = 0; k <= 200; k++) {
      const deg = 34 + k * 0.01;
      place(r.w, r.id, 28, 16);
      r.w.zombies.state[r.id] = ZOMBIE_STATE.CHASE;
      face(r.players[0]!, deg);
      run(r.w, 1);
      const now = frozen(r.w, r.id);
      if (now !== last) {
        changes++;
        at = deg;
      }
      last = now;
    }
    expect([changes, last]).toEqual([1, false]);
    expect(at).toBeGreaterThan(34.99);
    expect(at).toBeLessThan(35.02);
  });

  it("an aim that swings back and forth across the edge every tick holds it: it doesn't move at all", () => {
    const r = stalkerAt(28, 16, [[20, 16, 0]]);
    run(r.w, 1);
    const at = spot(r.w, r.id);
    for (let i = 0; i < 400; i++) {
      face(r.players[0]!, i % 2 ? 34.95 : 35.05);
      run(r.w, 1);
      expect(spot(r.w, r.id)).toEqual(at);
    }
    // away for as long as it lingers, one look, away again: still nothing
    for (let i = 0; i < 60; i++) {
      face(r.players[0]!, i % (LINGER + 1) === 0 ? 0 : 90);
      run(r.w, 1);
      expect(spot(r.w, r.id)).toEqual(at);
    }
  });

  it("behind a barricade nobody watches it (they couldn't shoot it either); the same look over open ground does", () => {
    const seen = (wall: boolean): boolean => {
      const r = stalkerAt(28, 16.25, [[20, 16.25, 0]]);
      if (wall) buildAt(r.w, "wood_barricade", 23, 16);
      run(r.w, 1);
      return frozen(r.w, r.id);
    };
    expect([seen(false), seen(true)]).toEqual([true, false]);
  });

  it("only a standing player's eyes count: not a downed one's, not a held seat's; back in the run they count again", () => {
    const r = stalkerAt(28, 16, [[20, 16, 0], [20, 30, 90]]);
    run(r.w, 1);
    expect(frozen(r.w, r.id)).toBe(true);
    r.players[0]!.status = "downed";
    r.players[0]!.downedTicksLeft = 1000;
    run(r.w, LINGER + 1);
    expect(frozen(r.w, r.id)).toBe(false);
    r.players[0]!.status = "alive";
    place(r.w, r.id, 28, 16);
    run(r.w, 1);
    expect(frozen(r.w, r.id)).toBe(true);
    holdPlayer(r.w, "p0");
    run(r.w, LINGER + 1);
    expect(frozen(r.w, r.id)).toBe(false);
    returnPlayer(r.w, "p0");
    const p = r.w.players.get("p0")!;
    place(r.w, r.id, p.x + 6, p.y);
    face(p, 0);
    run(r.w, 1);
    expect(frozen(r.w, r.id)).toBe(true);
  });
});

describe("Story 15.4: how it freezes and thaws", () => {
  it("nobody looks: it runs at 5 m/s to the nearest player; a look stops it on that very tick", () => {
    const r = stalkerAt(40, 16, [[20, 16, 180]]);
    run(r.w, 1);
    const [x0] = spot(r.w, r.id);
    run(r.w, 20);
    expect(x0 - spot(r.w, r.id)[0]).toBeCloseTo(5, 2);
    place(r.w, r.id, 30, 16);
    face(r.players[0]!, 0);
    run(r.w, 1);
    expect([frozen(r.w, r.id), ...spot(r.w, r.id)]).toEqual([true, 30, 16]);
  });

  it("after the last look it stands exactly 0.25 s more, then runs at full speed", () => {
    const r = stalkerAt(28, 16, [[20, 16, 0]]);
    run(r.w, 5);
    const at = spot(r.w, r.id);
    face(r.players[0]!, 180);
    for (let i = 0; i < LINGER; i++) {
      run(r.w, 1);
      expect([frozen(r.w, r.id), ...spot(r.w, r.id)]).toEqual([true, ...at]);
    }
    run(r.w, 1);
    expect(frozen(r.w, r.id)).toBe(false);
    expect(at[0] - spot(r.w, r.id)[0]).toBeCloseTo(T.speedMps * TICK_DT_S, 4);
  });

  it("closer than 3 m it freezes with its hands up, and keeps the picture it froze with whoever comes or goes", () => {
    const state = (m: number): number => {
      const r = stalkerAt(20 + m, 16, [[20, 16, 0]]);
      run(r.w, 1);
      return r.w.zombies.state[r.id] as number;
    };
    expect([2.99, 3.01].map(state)).toEqual([ZOMBIE_STATE.FROZEN_NEAR, ZOMBIE_STATE.FROZEN]);
    const r = stalkerAt(28, 16, [[20, 16, 0]]);
    run(r.w, 1);
    r.players[0]!.x = 26.5;
    run(r.w, 10);
    expect(r.w.zombies.state[r.id]).toBe(ZOMBIE_STATE.FROZEN);
  });

  it("two players, one looks away as the other looks: it never moves; with one tick more than it lingers between them it does", () => {
    const moved = (gap: number): number => {
      const r = stalkerAt(28, 16, [[20, 16, 0], [28, 23, 90]]);
      run(r.w, 3);
      const at = spot(r.w, r.id);
      let far = 0;
      for (let turn = 0; turn < 20; turn++) {
        const a = r.players[turn % 2]!;
        const b = r.players[1 - (turn % 2)]!;
        face(a, turn % 2 ? 90 : 180); // looks away
        run(r.w, gap);
        face(b, turn % 2 ? 0 : -90); // looks
        run(r.w, 7);
        far = Math.max(far, Math.hypot(spot(r.w, r.id)[0] - at[0], spot(r.w, r.id)[1] - at[1]));
      }
      return far;
    };
    expect([moved(0), moved(LINGER)]).toEqual([0, 0]);
    expect(moved(LINGER + 1)).toBeGreaterThan(0.2);
  });

  it("watched for 60 s in the middle of a full horde it doesn't move by a hair; a Walker there is shoved about", () => {
    const drift = (type: "stalker" | "walker"): number => {
      const r = stalkerAt(26, 16, [[20, 16, 0]], { type });
      for (let i = 0; i < 149; i++) spawnZombie(r.w, "walker", 27 + (i % 15) * 0.8, 10 + Math.floor(i / 15) * 1.2);
      run(r.w, 1);
      const at = spot(r.w, r.id);
      let far = 0;
      for (let i = 0; i < 60 * 20; i++) {
        run(r.w, 1);
        far = Math.max(far, Math.hypot(spot(r.w, r.id)[0] - at[0], spot(r.w, r.id)[1] - at[1]));
      }
      expect(r.w.zombies.aliveCount).toBe(150);
      return far;
    };
    expect(drift("stalker")).toBe(0);
    expect(drift("walker")).toBeGreaterThan(1);
  }, 30_000);
});

describe("Story 15.4: its blow", () => {
  /** A Stalker that touches the player, whose back is turned; the tick its arms open. */
  const opening = () => {
    const r = stalkerAt(20.75, 16, [[20, 16, 180]]);
    for (let i = 0; i < 5 && r.w.zombies.state[r.id] !== ZOMBIE_STATE.WINDUP; i++) run(r.w, 1);
    expect(r.w.zombies.state[r.id]).toBe(ZOMBIE_STATE.WINDUP);
    return { ...r, hp: r.players[0]!.hp };
  };

  it("arms open 0.6 s, then 30 damage, and again every 1.5 s", () => {
    const r = opening();
    run(r.w, ticksFor(T.windupS) - 1);
    expect(r.players[0]!.hp).toBe(r.hp);
    run(r.w, 1);
    expect(r.players[0]!.hp).toBe(r.hp - 30);
    let n = 0;
    while (r.players[0]!.hp === r.hp - 30 && n < 100) {
      run(r.w, 1);
      n++;
    }
    expect(n).toBe(ticksFor(T.attackIntervalS) + ticksFor(T.windupS));
  });

  it("a look on any tick of the opening arms stops the blow, the last one too; the next one starts from zero", () => {
    for (let at = 0; at < ticksFor(T.windupS); at++) {
      const r = opening();
      const stopped = stalkerStats.stopped;
      run(r.w, at);
      face(r.players[0]!, 0);
      run(r.w, 1);
      expect([r.w.zombies.state[r.id], stalkerStats.stopped - stopped], `tick ${at}`).toEqual([ZOMBIE_STATE.FROZEN_NEAR, 1]);
      run(r.w, 20);
      expect(r.players[0]!.hp).toBe(r.hp);
      face(r.players[0]!, 180);
      run(r.w, LINGER + 1); // thawed; it touches: the arms open on this tick
      expect(r.w.zombies.state[r.id]).toBe(ZOMBIE_STATE.WINDUP);
      run(r.w, ticksFor(T.windupS) - 1);
      expect(r.players[0]!.hp).toBe(r.hp);
      run(r.w, 1);
      expect(r.players[0]!.hp).toBe(r.hp - 30);
    }
  });

  it("a teammate's look stops it as well", () => {
    const r = stalkerAt(20.75, 16, [[20, 16, 180], [20.75, 22, 0]]);
    run(r.w, 2);
    expect(r.w.zombies.state[r.id]).toBe(ZOMBIE_STATE.WINDUP);
    face(r.players[1]!, -90);
    run(r.w, 40);
    expect(r.players[0]!.hp).toBe(1e9);
  });

  it("running straight away doesn't save anyone, turning round does", () => {
    const hurt = (turns: boolean): number => {
      const r = stalkerAt(24, 16, [[20, 16, 180]]);
      let seq = 0;
      for (let i = 0; i < 120; i++) {
        const touched = r.w.zombies.state[r.id] === ZOMBIE_STATE.WINDUP || frozen(r.w, r.id);
        input(r.w, r.players[0]!, ++seq, i % 40 < 20 ? -1 : 0, 0, turns && touched ? 0 : 180);
        step(r.w, TICK_DT_S);
      }
      return 1e9 - r.players[0]!.hp;
    };
    expect(hurt(false)).toBeGreaterThanOrEqual(30);
    expect(hurt(true)).toBe(0);
  });

  /** It comes at a player whose back is to it; from the tick its arms open `then` drives them. */
  const chase = (ticks: number, then: (seq: number, p: PlayerState, r: Rig) => void) => {
    const r = stalkerAt(26, 16, [[20, 16, 180]]);
    let opened = -1;
    for (let i = 1; i <= ticks; i++) {
      if (opened < 0 && r.w.zombies.state[r.id] === ZOMBIE_STATE.WINDUP) opened = r.w.tick;
      if (opened >= 0) then(i, r.players[0]!, r);
      step(r.w, TICK_DT_S);
    }
    return { ...r, opened };
  };

  it("runs on while its arms open: whoever runs straight away from that moment is hit at its end; turning on any tick of it saves them, and it stops there", () => {
    const n = ticksFor(T.windupS);
    let xAtOpen = 0;
    const away = chase(60, (seq, p, r) => {
      if (xAtOpen === 0) xAtOpen = spot(r.w, r.id)[0];
      input(r.w, p, seq, -1, 0, 180);
    });
    expect(away.opened).toBeGreaterThan(0);
    const blow = away.ev.findIndex((e) => e.type === "player.damaged");
    expect([blow >= 0, away.players[0]!.hp]).toEqual([true, 1e9 - 30]);
    expect(xAtOpen - spot(away.w, away.id)[0]).toBeGreaterThan(4.5 * T.windupS); // it kept up with them
    for (let at = 0; at < n; at++) {
      let k = 0;
      let stopX = 0;
      const r = chase(60, (seq, p, g) => {
        if (k === at + 1) stopX = spot(g.w, g.id)[0];
        input(g.w, p, seq, -1, 0, k++ >= at ? 0 : 180); // still running, now looking back
      });
      expect([r.players[0]!.hp, frozen(r.w, r.id), spot(r.w, r.id)[0]], `turned on tick ${at}`).toEqual([1e9, true, stopX]);
    }
  });

  it("it never comes nearer than touching while its arms open, also when they run into it or stop dead", () => {
    const touch = T.radiusM + balance.player.radiusM;
    for (const move of [1, 0, -1]) {
      let nearest = 9;
      const r = chase(40, (seq, p, g) => {
        input(g.w, p, seq, move, 0, 180);
        if (g.w.zombies.state[g.id] === ZOMBIE_STATE.WINDUP) nearest = Math.min(nearest, Math.hypot(spot(g.w, g.id)[0] - g.w.players.get("p0")!.prevX, spot(g.w, g.id)[1] - 16));
      });
      expect(r.opened).toBeGreaterThan(0);
      expect(Math.hypot(spot(r.w, r.id)[0] - r.players[0]!.x, spot(r.w, r.id)[1] - r.players[0]!.y)).toBeGreaterThanOrEqual(touch - 1e-3);
      expect(nearest).toBeGreaterThan(touch - 0.3); // (their place one step before: 0.225 m a tick)
    }
  });

  it("a wall that comes between while its arms open stops the blow; without it the blow lands", () => {
    const blows = (wall: boolean): number => {
      let k = 0;
      const r = chase(24 + 30, (_seq, p, g) => {
        if (k++ === 3) {
          // a step away and, in one run, a wall in between (within the blow's reach)
          p.x = p.prevX = spot(g.w, g.id)[0] - 1.5;
          const box = { name: "wall", minX: p.x + 0.5, minY: 10, maxX: p.x + 0.7, maxY: 22 } as unknown as MapBox;
          if (wall) for (const list of [g.w.obstacles.solids, g.w.obstacles.shotBlockers] as MapBox[][]) list.push(box);
        }
      });
      return r.ev.filter((e) => e.type === "player.damaged").length;
    };
    expect([blows(true), blows(false)]).toEqual([0, 1]);
  });

  it("two players: one looks on the first tick of the opening arms and saves the other; when they look away the arms open again from zero and the other is hit", () => {
    const r = stalkerAt(20.75, 16, [[20, 16, 180], [20.75, 22, 0]]);
    run(r.w, 1);
    expect(r.w.zombies.state[r.id]).toBe(ZOMBIE_STATE.WINDUP);
    face(r.players[1]!, -90);
    run(r.w, 1);
    expect(r.w.zombies.state[r.id]).toBe(ZOMBIE_STATE.FROZEN_NEAR);
    face(r.players[1]!, 0);
    run(r.w, LINGER + 1);
    expect(r.w.zombies.state[r.id]).toBe(ZOMBIE_STATE.WINDUP);
    run(r.w, ticksFor(T.windupS) - 1);
    expect(r.players[0]!.hp).toBe(1e9);
    run(r.w, 1);
    expect(r.players.map((p) => p.hp)).toEqual([1e9 - 30, 1e9]);
  });

  it("the one it opened its arms for goes down or leaves meanwhile: the blow lands on a teammate who stands right there (designer's choice 22), and on nobody when none does", () => {
    for (const gone of ["down", "left"] as const) for (const mateAt of [16.6, 22]) {
      const r = stalkerAt(20.75, 16, [[20, 16, 180], [20, mateAt, 180]]);
      run(r.w, 1);
      expect(r.w.zombies.state[r.id]).toBe(ZOMBIE_STATE.WINDUP);
      run(r.w, 3);
      if (gone === "down") downPlayer(r.w, r.players[0]!);
      else removePlayer(r.w, "p0");
      let hp = 0;
      for (let i = 0; i < ticksFor(T.windupS); i++) {
        hp = r.players[1]!.hp;
        run(r.w, 1);
        if (r.w.zombies.state[r.id] !== ZOMBIE_STATE.WINDUP) break;
      }
      expect([hp - r.players[1]!.hp, r.w.zombies.state[r.id]], `${gone}, teammate at ${mateAt}`).toEqual([mateAt === 22 ? 0 : 30, ZOMBIE_STATE.CHASE]);
      expect(r.ev.filter((e) => e.type === "player.damaged").length).toBe(mateAt === 22 ? 0 : 1);
    }
  });

  it("killed while its arms open, on any tick of it, it hits nobody", () => {
    for (let at = 0; at < ticksFor(T.windupS); at++) {
      const r = opening();
      run(r.w, at);
      killZombie(r.w, r.id, "p0", "pistol");
      run(r.w, 40);
      expect([isZombieAlive(r.w.zombies, r.id), r.players[0]!.hp], `tick ${at}`).toEqual([false, r.hp]);
    }
  });

  it("only a Stalker runs on in its windup: a Brute that winds up stands", () => {
    const way = (type: ZombieTypeId): number => {
      const r = stalkerAt(26, 16, [[20, 16, 180]], { type });
      r.w.zombies.state[r.id] = ZOMBIE_STATE.WINDUP;
      r.w.zombies.spitTicks[r.id] = 100;
      run(r.w, 8);
      return 26 - spot(r.w, r.id)[0];
    };
    expect(way("stalker")).toBeGreaterThan(1);
    expect(way("brute")).toBe(0);
  });

  it("its number on the wire is the last one", () => {
    expect([zombieTypeIndex("stalker"), ZOMBIE_STATE.FROZEN, ZOMBIE_STATE.FROZEN_NEAR]).toEqual([10, 12, 13]);
  });
});
