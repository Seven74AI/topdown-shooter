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
import { armsName, downArmsName, handAtInto, keyOf, kitItem, kitWeapon, KEYS, FAMILIES, DOWN_KEY_IDS, ITEMS, POSE_WEAPONS, ZS } from "./city/survivorPose";
import { cachedReload, cachedSwing, clockFlame, clockReload, clockShot, newPoseClock, newPoseNow, poseAt, type PoseInput } from "./survivorPosePlan";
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
/**
 * Review R1-L1: the lookups called on their own in a tight loop inside the measured window. Inlined into this loop,
 * anything they allocate is counted here, whichever Node inlines what (in the frame loop an inlined lookup is counted
 * in its caller, among the double boxing). Results go into a fixed sink so nothing is optimised away.
 */
const SINK: unknown[] = new Array(8).fill(null);
const ARMS_ARGS = FAMILIES.flatMap((f) => KEYS[f].map((k) => [f, k.id] as const));
function lookupLoop(i: number): void {
  const a = ARMS_ARGS[i % ARMS_ARGS.length] as (typeof ARMS_ARGS)[number];
  SINK[0] = armsName(a[0], a[1], ZS[i % 3] as (typeof ZS)[number]);
  SINK[1] = keyOf(a[0], a[1]);
  SINK[2] = kitWeapon(POSE_WEAPONS[i % POSE_WEAPONS.length] as string);
  SINK[3] = kitItem(ITEMS[i % ITEMS.length] as (typeof ITEMS)[number]);
  SINK[4] = downArmsName(DOWN_KEY_IDS[i % DOWN_KEY_IDS.length] as string);
  SINK[5] = keyOf("down", DOWN_KEY_IDS[i % DOWN_KEY_IDS.length] as string);
  // review R2-L1: the plan caches (a machete holder looks its swing up every frame of a swing) and the hand point
  SINK[6] = cachedSwing(i % 2 ? "machete" : "axe", (i & 2) !== 0, i % 3 ? 0.4 : 1 / 1.4);
  SINK[7] = cachedReload(i % 2 ? "assault_rifle" : "shotgun", i % 3 ? 2 : 2.5, i % 2 ? AR_STATS : SG_STATS);
  const k = SINK[1] as ReturnType<typeof keyOf>;
  const h = handAtInto(k, k.L, HAND);
  HAND_ACC[0] = (HAND_ACC[0] as number) + h[0]; // a typed slot: a module-level number would box on each write
}
const AR_STATS = { rateHz: 6, magazine: 30 };
const SG_STATS = { rateHz: 1.2, magazine: 6 };
const HAND: [number, number] = [0, 0];
const HAND_ACC = new Float64Array(1);
/**
 * The frame loop's total, per Node major (measured 2026-12-05, 3 runs each; the fixed code / each old M2 item alone):
 * Node 22: 153–156 / keyOf find() 200–202, kitWeapon template 231–237, armsName memo key 315–318 → 180.
 * Node 26 (CI): 314–320 / keyOf 333–337 (caught by the lookup loop, not here), kitWeapon (lookup loop), armsName
 * 478–481 → 360.
 */
const proc0 = (globalThis as { process?: { versions: { node: string } } }).process;
const nodeMajor = Number(proc0?.versions.node.split(".")[0] ?? 0);
const budgetFor = (major: number): number => (major <= 22 ? 180 : 360);
/** The per-frame lookups (names, keys, plans): they must not allocate at all once warm (review R1-L1). */
/** The most the lookups may allocate in the whole measured window (see (1) below: noise ≤ 1.3 KB, regressions ≥ 125 KB). */
const LOOKUP_BOUND_B = 8 * 1024;
const LOOKUPS: ReadonlySet<string> = new Set(["armsName", "kitWeapon", "kitItem", "downArmsName", "keyOf", "glowName", "cachedReload", "cachedSwing", "frameInfo", "zOf", "weaponZ", "familyOf"]);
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
      for (let i = 0; i < 40000; i++) {
        frame(i);
        lookupLoop(i);
      }
      // (warm: every plan, name and sprite made, every function optimised
      s.connect();
      await s.post("HeapProfiler.enable");
      await s.post("HeapProfiler.startSampling", { samplingInterval: 64, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
      for (let i = 40000; i < 44000; i++) {
        frame(i);
        lookupLoop(i);
      }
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
      if (n.selfSize > 0 && n.callFrame.functionName === "lookupLoop") lookupHits.push(`lookupLoop (an inlined lookup) ${n.selfSize} B`);
      for (const ch of n.children) walk(ch);
    };
    walk((profile as { head: ProfNode }).head);
    const perFrame = hits.reduce((a, h) => a + Number(/ (\d+) B$/.exec(h)?.[1] ?? 0), 0) / 4000;
    expect(total).toBeGreaterThan(0); // the profiler ran
    expect(Number.isFinite(HAND_ACC[0] as number)).toBe(true); // the hand points were used (not optimised away)
    // (1) Review R1-L1: the per-frame lookups allocate nothing per call, on any Node. A byte bound, not "no sample":
    // the measured window is 4,000 frames plus 4,000 lookup-loop rounds (8 lookups each), and the profiler takes a
    // sample about every 64 B allocated (a random interval around that mean, so a sample stands for that many bytes).
    // Something allocated once in the window (V8 recompiling, an inline cache or feedback growing, a deopt) can land one
    // or two samples on an inlined lookup: CI saw 576, 672 and 1312 B on runs whose code allocates nothing per call,
    // never reproduced locally (Node 22 and 26, under load). Anything a lookup allocates PER CALL is multiplied by
    // the 4,000 rounds: each old M2 item put back alone measured, on Node 22 / 26 (2026-12-05), `kitWeapon` building
    // its template 126 / 156 KB, fresh hand arrays 128 / 129 KB, `armsName`'s memo-key string 632 / 621 KB, the swing
    // string key 619 / 611 KB, `keyOf` with a find() closure 775 / 779 KB; even 2 B per round would be 8 KB. So the bound
    // sits at 8 KB: 6× the worst noise seen, 15× under the smallest regression.
    const lookupBytes = lookupHits.reduce((a, h) => a + Number(/ (\d+) B$/.exec(h)?.[1] ?? 0), 0);
    console.log(`[pose alloc] lookups ${lookupBytes} B in the window (bound ${LOOKUP_BOUND_B} B)`);
    expect(lookupBytes, lookupHits.join("\n")).toBeLessThanOrEqual(LOOKUP_BOUND_B);
    // (2) Everything per frame (budget per Node major: V8 versions box doubles differently). Measured 2026-12-05 (Node 22, 3 runs each): 605 B/frame before review M2; 153–156 after
    // the R1-L1 fix (per-view weapon layer names, flat internalised names). What is left is V8 boxing doubles passed to
    // or returned from calls (`lerp`, a pure arithmetic function, showed up): no string, array or closure. Each old M2
    // item put back alone (inlined lookups are counted in their caller, so (1) misses them): `keyOf` with a find()
    // closure 200–202, `kitWeapon` building its template every call 231–237, `armsName`'s memo-key string 315–318.
    // The budget sits between, ~25 B from each side; the value is logged so another Node's floor shows in CI's log.
    console.log(`[pose alloc] ${perFrame.toFixed(1)} B/frame`);
    expect(perFrame, hits.join("\n")).toBeLessThan(budgetFor(nodeMajor));
  });
});
