/**
 * Story 9.3 review M2 (AGENTS §5: no per-frame allocation): measures what the pose path allocates once warm. V8's
 * sampling heap profiler (every 64 bytes, objects collected by minor and major GC included, as `tools/perf/simAlloc.ts`)
 * runs over 4000 frames of `poseAt` + `SurvivorPoseView.update` cycling through hold, walk, fire kick, shotgun pump,
 * reload with an item in the hand, machete swing, flame and downed / revive; every sample whose allocating function
 * lives in the pose modules is counted. The lookups (names, keys, plans) must allocate nothing; everything else stays
 * within 180 B/frame (V8's own double boxing is the floor: ~155).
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
/** The per-frame lookups (names, keys, plans): they must not allocate at all once warm (review R1-L1). */
const LOOKUPS: ReadonlySet<string> = new Set(["armsName", "kitWeapon", "kitItem", "downArmsName", "keyOf", "glowName", "cachedReload", "frameInfo", "zOf", "weaponZ", "familyOf"]);
interface ProfNode {
  callFrame: { url: string; functionName: string; lineNumber: number };
  selfSize: number;
  children: ProfNode[];
}

describe("Story 9.3 review M2: the pose path allocates nothing per frame once warm", () => {
  it("V8 heap sampling over 4000 frames: no allocation in the pose lookups, and the rest within budget", async () => {
    // deterministic (E8-A1): every tier compiles on the main thread (no concurrent TurboFan, no Maglev), so the
    // measured window never runs half-optimised code because a busy machine delivered a background compile late
    // (repro: 1 local run in 12 under load measured 300 B/frame, a CI shard 348; synchronous: 213–220 under load).
    // Review R1-N1: the flags go back to what they were (read, not assumed: Node 22's default is no Maglev), in a finally.
    const v8m = (await import(/* @vite-ignore */ `node:${"v8"}`)) as { setFlagsFromString(s: string): void };
    const proc = (globalThis as { process?: { execArgv: string[]; env: Record<string, string | undefined> } }).process;
    const opts = [...(proc?.execArgv ?? []), ...(proc?.env.NODE_OPTIONS ?? "").split(/\s+/)];
    const natives = (src: string): unknown => {
      const had = opts.includes("--allow-natives-syntax");
      v8m.setFlagsFromString("--allow-natives-syntax");
      try {
        return new Function(src)() as unknown;
      } finally {
        if (!had) v8m.setFlagsFromString("--no-allow-natives-syntax");
      }
    };
    const hadMaglev = natives("return %IsMaglevEnabled()") === true;
    const hadConcurrent = !opts.includes("--no-concurrent-recompilation"); // on by default in every Node
    type Insp = { Session: new () => { connect(): void; disconnect(): void; post(m: string, p?: object): Promise<unknown> } };
    const { Session } = (await import(/* @vite-ignore */ `node:${"inspector/promises"}`)) as Insp; // the client's tsconfig has no node types
    const s = new Session();
    let profile: { head: ProfNode } | undefined;
    try {
      v8m.setFlagsFromString("--no-concurrent-recompilation");
      v8m.setFlagsFromString("--no-maglev");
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
      for (let i = 0; i < 40000; i++) frame(i); // warm: every plan, name and sprite made, every function optimised
      s.connect();
      await s.post("HeapProfiler.enable");
      await s.post("HeapProfiler.startSampling", { samplingInterval: 64, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
      for (let i = 40000; i < 44000; i++) frame(i);
      profile = ((await s.post("HeapProfiler.stopSampling")) as { profile: { head: ProfNode } }).profile;
    } finally {
      s.disconnect();
      if (hadConcurrent) v8m.setFlagsFromString("--concurrent-recompilation");
      if (hadMaglev) v8m.setFlagsFromString("--maglev");
    }
    const hits: string[] = [];
    const lookupHits: string[] = [];
    let total = 0;
    const walk = (n: ProfNode): void => {
      total += n.selfSize;
      if (n.selfSize > 0 && POSE_FILES.test(n.callFrame.url)) {
        const h = `${n.callFrame.functionName || "(anon)"} ${n.callFrame.url.split("/").pop()}:${n.callFrame.lineNumber + 1} ${n.selfSize} B`;
        hits.push(h);
        if (LOOKUPS.has(n.callFrame.functionName)) lookupHits.push(h);
      }
      for (const ch of n.children) walk(ch);
    };
    walk((profile as { head: ProfNode }).head);
    const perFrame = hits.reduce((a, h) => a + Number(/ (\d+) B$/.exec(h)?.[1] ?? 0), 0) / 4000;
    expect(total).toBeGreaterThan(0); // the profiler ran
    // (1) Review R1-L1: the per-frame lookups allocate nothing at all, on any Node (a template name, a memo-key string or
    // a find() closure put back shows up here by itself, however small).
    expect(lookupHits).toEqual([]);
    // (2) Everything per frame. Measured 2026-12-05 (Node 22, 3 runs each): 605 B/frame before review M2; 153–156 after
    // the R1-L1 fix (per-view weapon layer names, flat internalised names). What is left is V8 boxing doubles passed to
    // or returned from calls (`lerp`, a pure arithmetic function, showed up): no string, array or closure. Each old M2
    // item put back alone (inlined lookups are counted in their caller, so (1) misses them): `keyOf` with a find()
    // closure 200–202, `kitWeapon` building its template every call 231–237, `armsName`'s memo-key string 315–318.
    // The budget sits between, ~25 B from each side; the value is logged so another Node's floor shows in CI's log.
    console.log(`[pose alloc] ${perFrame.toFixed(1)} B/frame`);
    expect(perFrame, hits.join("\n")).toBeLessThan(180);
  });
});
