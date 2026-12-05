/**
 * Story 9.3 review M2 (AGENTS §5: no per-frame allocation): measures what the pose path allocates once warm. V8's
 * sampling heap profiler (every 64 bytes, objects collected by minor and major GC included, as `tools/perf/simAlloc.ts`)
 * runs over 4000 frames of `poseAt` + `SurvivorPoseView.update` cycling through hold, walk, fire kick, shotgun pump,
 * reload with an item in the hand, machete swing, flame and downed / revive; every sample whose allocating function
 * lives in the pose modules is counted, per frame. Budget 400 B/frame (V8's own double boxing is the floor: ~220).
 */
import { describe, expect, it, vi } from "vitest";
vi.mock("phaser", () => ({ BlendModes: { ADD: 1, NORMAL: 0 } }));
import { loadBalance, type PlayerState } from "@topdown/shared";
import { SurvivorPoseView, type PoseFrame } from "./SurvivorPoseView";
import { clockFlame, clockReload, clockShot, newPoseClock, newPoseNow, poseAt, type PoseInput } from "./survivorPosePlan";
import type { SurvivorPoseTextures } from "./SurvivorPoseTextures";

class Img {
  texture = { key: "" };
  frame = { name: "" };
  x = 0;
  y = 0;
  depth = 0;
  visible = true;
  alpha = 1;
  blendMode = 0;
  setTexture(k: string, f: string): this {
    this.texture.key = k; // reused objects: the test's fakes must not allocate either
    this.frame.name = f;
    return this;
  }
  setOrigin(): this {
    return this;
  }
  setPosition(x: number, y: number): this {
    this.x = x;
    this.y = y;
    return this;
  }
  setRotation(): this {
    return this;
  }
  setScale(): this {
    return this;
  }
  setAlpha(a: number): this {
    this.alpha = a;
    return this;
  }
  setVisible(v: boolean): this {
    this.visible = v;
    return this;
  }
  setDepth(d: number): this {
    this.depth = d;
    return this;
  }
  setTint(): this {
    return this;
  }
  setBlendMode(b: number): this {
    this.blendMode = b;
    return this;
  }
  destroy(): void {}
}
const scene = { add: { image: (_x: number, _y: number, k: string, f: string) => new Img().setTexture(k, f) } } as never;
const INFO = { ox: 0.5, oy: 0.5 };
const tex = { kitKey: "kit", keyOf: (_id: string, g: string) => (g === "base" ? "t_base" : "t_fam"), frameInfo: () => INFO } as unknown as SurvivorPoseTextures;

const POSE_FILES = /survivorPose\.ts|survivorPosePlan\.ts|SurvivorPoseView\.ts|survivorPoseAnim\.ts/;
interface ProfNode {
  callFrame: { url: string; functionName: string; lineNumber: number };
  selfSize: number;
  children: ProfNode[];
}

describe("Story 9.3 review M2: the pose path allocates nothing per frame once warm", () => {
  it("V8 heap sampling over 4000 frames finds no allocation in the pose modules", async () => {
    // deterministic (E8-A1): every tier compiles on the main thread (no concurrent TurboFan, no Maglev), so the
    // measured window never runs half-optimised code because a busy machine delivered a background compile late
    // (repro: 1 local run in 12 under load measured 300 B/frame, a CI shard 348; synchronous: 213–220 under load)
    const v8m = (await import(/* @vite-ignore */ `node:${"v8"}`)) as { setFlagsFromString(s: string): void };
    v8m.setFlagsFromString("--no-concurrent-recompilation");
    v8m.setFlagsFromString("--no-maglev"); // and no mid tier compiled in the background either
    const B = loadBalance();
    const c = newPoseClock();
    const o = newPoseNow();
    const v = new SurvivorPoseView(scene, 0.4);
    const states = ["hold", "walk", "pistol", "shotgun", "reload", "machete", "flame", "downed", "revive"] as const;
    const player = { status: "alive" } as PlayerState;
    const input: { -readonly [K in keyof PoseInput]: PoseInput[K] } = { weapon: "pistol", status: "alive", nowS: 0, timeMs: 0, stats: undefined, swapS: B.player.swapS, downedLeftS: 20, reviverSide: 0, reviverAngle: 0, pulsePeriodS: 0.8 };
    const f: PoseFrame = { playerId: "p", x: 0, y: 0, face: 0, sway: 0, breath: 1, timeMs: 0, alpha: 1, tint: 0xffffff, depth: 10, glow: 1, sheenStep: 0, walkM: 0, walkDir: 0, walk: 0 };
    const frame = (i: number): void => {
      const st = states[Math.floor(i / 50) % states.length] as (typeof states)[number];
      const t = i / 60;
      const w = st === "shotgun" ? "shotgun" : st === "reload" ? "assault_rifle" : st === "machete" ? "machete" : st === "flame" ? "flamethrower" : "pistol";
      if (i % 50 === 0) {
        if (st === "pistol" || st === "shotgun" || st === "machete") clockShot(c, w, t, 2);
        if (st === "reload") clockReload(c, w, 2, t);
        clockFlame(c, st === "flame", t);
      }
      player.status = st === "downed" || st === "revive" ? "downed" : "alive";
      input.weapon = w;
      input.status = player.status;
      input.nowS = t + (i % 50) * 0.02;
      input.timeMs = input.nowS * 1000;
      input.stats = B.weapons[w] as PoseInput["stats"];
      input.reviverSide = st === "revive" ? (i % 2 ? 1 : -1) : 0;
      f.walk = st === "walk" ? 1 : 0;
      f.walkM = t * 4.5;
      f.walkDir = 0.3;
      f.sheenStep = i % 8;
      v.update(tex, player, w, poseAt(c, input, o), f);
    };
    for (let i = 0; i < 40000; i++) frame(i); // warm (long enough for the optimising compiler: unoptimised code boxes doubles): every plan, name and sprite made
    // node:inspector (the client's tsconfig has no node types: typed here by hand)
    type Insp = { Session: new () => { connect(): void; disconnect(): void; post(m: string, p?: object): Promise<unknown> } };
    const { Session } = (await import(/* @vite-ignore */ `node:${"inspector/promises"}`)) as Insp;
    const s = new Session();
    s.connect();
    await s.post("HeapProfiler.enable");
    await s.post("HeapProfiler.startSampling", { samplingInterval: 64, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
    for (let i = 40000; i < 44000; i++) frame(i);
    const { profile } = (await s.post("HeapProfiler.stopSampling")) as unknown as { profile: { head: ProfNode } };
    s.disconnect();
    const hits: string[] = [];
    let total = 0;
    const walk = (n: ProfNode): void => {
      total += n.selfSize;
      if (n.selfSize > 0 && POSE_FILES.test(n.callFrame.url)) hits.push(`${n.callFrame.functionName || "(anon)"} ${n.callFrame.url.split("/").pop()}:${n.callFrame.lineNumber + 1} ${n.selfSize} B`);
      for (const ch of n.children) walk(ch);
    };
    walk(profile.head);
    const perFrame = hits.reduce((a, h) => a + Number(/ (\d+) B$/.exec(h)?.[1] ?? 0), 0) / 4000;
    expect(total).toBeGreaterThan(0); // the profiler ran
    // Measured 2026-12-05: 605 B/frame before review M2 (memo-key strings, kit names, find() closures, plan keys, hand
    // arrays, the order list), 213–229 B/frame after. What is left is V8 boxing doubles returned from or passed to calls
    // (`lerp`, a pure arithmetic function, shows up): no string, array or closure. The budget leaves room for another
    // machine's inlining; a regression to the old object churn crosses it.
    v8m.setFlagsFromString("--concurrent-recompilation"); // back to the defaults for the worker's other tests
    v8m.setFlagsFromString("--maglev");
    expect(perFrame, hits.join("\n")).toBeLessThan(400);
  });
});
