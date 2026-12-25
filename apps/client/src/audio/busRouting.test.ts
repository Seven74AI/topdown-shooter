import { describe, expect, it } from "vitest";

/**
 * Story 9.8 (AC 1): every sound goes through exactly one bus. A fake AudioContext records every `connect`; from each
 * source (oscillator, buffer source) every path to the destination must cross exactly one of the three buses: the
 * ambience player → ambience, the boss loop → music, everything else in placeholderSfx → SFX.
 */

type Node = { id: number; kind: string; to: unknown[]; [k: string]: unknown };
function param(): Record<string, unknown> {
  const p: Record<string, unknown> = { value: 0 };
  for (const m of ["setValueAtTime", "linearRampToValueAtTime", "exponentialRampToValueAtTime", "setTargetAtTime", "cancelScheduledValues"]) p[m] = () => p;
  return p;
}
function fakeContext() {
  const nodes: Node[] = [];
  const destination: Node = { id: -1, kind: "destination", to: [] };
  const make = (kind: string) => (): Node => {
    const n: Node = {
      id: nodes.length,
      kind,
      to: [],
      gain: param(),
      frequency: param(),
      detune: param(),
      Q: param(),
      pan: param(),
      playbackRate: param(),
      delayTime: param(),
      type: "",
      buffer: null,
      loop: false,
      connect(t: unknown) {
        (this.to as unknown[]).push(t);
        return t;
      },
      disconnect() {},
      start() {},
      stop() {},
    };
    nodes.push(n);
    return n;
  };
  const ctx = {
    state: "suspended" as string,
    sampleRate: 8000,
    currentTime: 1,
    destination,
    createGain: make("gain"),
    createOscillator: make("osc"),
    createBufferSource: make("source"),
    createBiquadFilter: make("filter"),
    createStereoPanner: make("panner"),
    createDelay: make("delay"),
    createBuffer: (_c: number, len: number) => {
      const d = new Float32Array(len);
      return { getChannelData: () => d, length: len, sampleRate: 8000 };
    },
    resume: () => Promise.resolve(),
    suspend: () => Promise.resolve(),
  };
  return { ctx, nodes, destination };
}

/** Every path from `from` to the destination, as the list of bus names crossed (params are modulation, not output). */
function busesOnPaths(from: Node, dest: Node, busOf: Map<unknown, string>): string[][] {
  const out: string[][] = [];
  const onPath = new Set<Node>();
  const walk = (n: Node, seen: string[]): void => {
    if (onPath.has(n)) return; // a feedback loop (Story 9.10's street echo): each node once per path
    const here = busOf.has(n) ? [...seen, busOf.get(n) as string] : seen;
    if (n === dest) {
      out.push(here);
      return;
    }
    onPath.add(n);
    for (const t of n.to) if (t && typeof t === "object" && "to" in (t as object)) walk(t as Node, here);
    onPath.delete(n);
  };
  walk(from, []);
  return out;
}

describe("Story 9.8: bus routing", () => {
  it("every placeholderSfx cue and loop → SFX bus, the boss loop → music bus, the ambience → ambience bus: exactly one bus each", async () => {
    const f = fakeContext();
    const docListeners: Record<string, () => void> = {};
    (globalThis as { document?: unknown }).document = { hidden: false, addEventListener: (ev: string, fn: () => void) => (docListeners[ev] = fn), removeEventListener() {} };
    (globalThis as { window?: unknown }).window = { AudioContext: function () { return f.ctx; }, addEventListener() {} };
    const sfx = await import("./placeholderSfx");
    const { getBuses } = await import("./buses");
    const { AmbiencePlayer, ambienceSynthWork } = await import("./ambience");
    sfx.unlockAudio(); // creates the shared context and the buses; suspended, so the 9.8a 1-sample unlock buffer plays (review L2)
    const b = getBuses();
    if (!b) throw new Error("no buses");
    const busOf = new Map<unknown, string>([[b.music, "music"], [b.sfx, "sfx"], [b.ambience, "ambience"]]);
    const unlock = f.nodes.filter((n) => n.kind === "source");
    expect(unlock, "the unlock buffer").toHaveLength(1);
    expect(busesOnPaths(unlock[0] as Node, f.destination, busOf)).toEqual([["sfx"]]);
    f.ctx.state = "running";

    const sources = () => f.nodes.filter((n) => n.kind === "osc" || n.kind === "source");
    const check = (label: string, since: number, want: string) => {
      const made = sources().filter((n) => n.id >= since);
      expect(made.length, `${label}: plays something`).toBeGreaterThan(0);
      for (const s of made) {
        const paths = busesOnPaths(s, f.destination, busOf);
        // an LFO only modulates a param: no path to the output (its carrier is checked instead)
        for (const p of paths) expect(p, `${label}: source ${s.id} (${s.kind})`).toEqual([want]);
      }
      expect(made.some((s) => busesOnPaths(s, f.destination, busOf).length > 0), `${label}: reaches the output`).toBe(true);
    };

    // every SfxName (the list the type comes from, so a new cue is covered automatically)
    const names = sfx.SFX_NAMES;
    expect(names.length).toBeGreaterThan(40);
    for (const name of names) {
      if (sfx.RECORDED_ONLY.has(name)) continue; // Story 9.10: silent without its recording (as before 9.10)
      const since = f.nodes.length;
      f.ctx.currentTime += 1; // past every rate limit
      sfx.playSfx(name as Parameters<typeof sfx.playSfx>[0], 0.4, 1);
      check(name, since, "sfx");
    }
    for (const [label, start, stop] of [
      ["chainsaw rev", sfx.startChainsawRev, sfx.stopChainsawRev],
      ["flame loop", sfx.startFlameLoop, sfx.stopFlameLoop],
      ["car alarm loop", () => sfx.startCarAlarmLoop(5, 0), sfx.stopCarAlarmLoop],
    ] as const) {
      const since = f.nodes.length;
      expect(start()).toBe(true);
      check(label, since, "sfx");
      stop();
    }
    const since = f.nodes.length;
    expect(sfx.startBossLoop()).toBe(true);
    check("boss loop", since, "music");
    sfx.stopBossLoop();

    // Story 9.10: with every recording loaded, each recorded cue and loop plays on the SFX bus too
    const { loadClips, resetClipsForTests } = await import("./clipLoader");
    const { CUES, LOOPS, RECORDED_CLIP_IDS, cueReady, resetVoicesForTests, voiceStats, setListener, clearListener, POS_PAN_M } = await import("./recordedSfx");
    resetClipsForTests(); // the first gesture asked for the real files (no network here: failed); load fakes instead
    const fakeBuf = { duration: 2, length: 16000, sampleRate: 8000, getChannelData: () => new Float32Array([0, 0.5, 0.2, 0]) };
    await loadClips(f.ctx as unknown as BaseAudioContext, RECORDED_CLIP_IDS, {
      fetch: async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(4) }),
      decode: async () => fakeBuf as unknown as AudioBuffer,
    });
    resetVoicesForTests();
    for (const name of Object.keys(CUES)) expect(cueReady(name), name).toBe(true);
    for (const name of Object.keys(CUES)) {
      if (name.startsWith("reload_")) continue; // played through playWeaponReload below
      const since = f.nodes.length;
      f.ctx.currentTime += 5; // past every voice and rate limit
      sfx.playSfx(name as Parameters<typeof sfx.playSfx>[0], 0.3, 0.8, 1.2, 4, 1);
      check(`recorded ${name}`, since, "sfx");
    }
    for (const w of ["pistol", "smg", "hunting_rifle", "shotgun", "assault_rifle", "grenade_launcher", "flamethrower", "gas_torch"]) {
      const since = f.nodes.length;
      f.ctx.currentTime += 5;
      expect(sfx.playWeaponReload(w, 2.5, 6), w).toBe(true);
      check(`recorded reload ${w}`, since, "sfx");
    }
    expect(voiceStats.played).toBe(Object.keys(CUES).length); // every one really played its recording (no fallback)
    // Story 9.10b review L1 / L2: the scene's end and a hidden page stop the attack / fall / gore sounds (a fall scheduled
    // for later included): their pools are free at once
    for (const [label, stop] of [
      ["scene end", () => sfx.stopZombieMomentSounds()],
      ["page hidden", () => { (globalThis as { document: { hidden: boolean } }).document.hidden = true; docListeners.visibilitychange?.(); (globalThis as { document: { hidden: boolean } }).document.hidden = false; }],
    ] as const) {
      f.ctx.currentTime += 5;
      for (let i = 0; i < 3; i++) sfx.playSfx("zombie_fall_walker", 0, 1, 0.7);
      stop();
      const before = { ...voiceStats };
      for (let i = 0; i < 3; i++) sfx.playSfx("zombie_fall_walker", 0, 1, 0.7);
      expect(voiceStats.played - before.played, label).toBe(3);
      expect(voiceStats.stolen - before.stolen + voiceStats.skipped - before.skipped, label).toBe(0);
    }
    // Epic 15's too (as many as may play at once, stopped, and the same again: none is stolen or left out)
    for (const [cue, n] of [["zombie_sleeper_twitch", 1], ["zombie_sleeper_rise", 3], ["zombie_looter_steal", 2], ["zombie_looter_paid", 1], ["zombie_stalker_freeze", 1], ["zombie_stalker_stands", 1], ["zombie_firefighter_breath", 2], ["fire_doused", 2], ["machine_off", 2], ["zombie_lineman_strike", 2]] as const) {
      f.ctx.currentTime += 5;
      for (let i = 0; i < n; i++) sfx.playSfx(cue, 0, 1);
      sfx.stopZombieMomentSounds();
      const before = { ...voiceStats };
      for (let i = 0; i < n; i++) sfx.playSfx(cue, 0, 1);
      expect([voiceStats.played - before.played, voiceStats.stolen - before.stolen + voiceStats.skipped - before.skipped], cue).toEqual([n, 0]);
    }
    resetVoicesForTests();
    let looter: ReturnType<typeof sfx.startLooterLoop> = null;
    let stalker: ReturnType<typeof sfx.startStalkerLoop> = null;
    let lineman: ReturnType<typeof sfx.startLinemanLoop> = null;
    let grabber: ReturnType<typeof sfx.startGrabberLoop> = null;
    expect(Object.keys(LOOPS).length).toBe(9);
    for (const [label, start, stop] of [
      ["recorded chainsaw", sfx.startChainsawRev, sfx.stopChainsawRev],
      ["recorded flamethrower", () => sfx.startFlameLoop("flamethrower"), sfx.stopFlameLoop],
      ["recorded gas torch", () => sfx.startFlameLoop("gas_torch"), sfx.stopFlameLoop],
      ["recorded car alarm B", () => sfx.startCarAlarmLoop(5, 0, 1), sfx.stopCarAlarmLoop],
      ["recorded Looter", () => (looter = sfx.startLooterLoop(3, 0)) !== null, () => looter?.stop()],
      ["recorded Stalker", () => (stalker = sfx.startStalkerLoop(3, 0)) !== null, () => stalker?.stop()],
      ["recorded Lineman", () => (lineman = sfx.startLinemanLoop(3, 0)) !== null, () => lineman?.stop()],
      ["recorded Grabber", () => (grabber = sfx.startGrabberLoop(3, 0)) !== null, () => grabber?.stop()],
    ] as const) {
      const since2 = f.nodes.length;
      expect(start()).toBe(true);
      check(label, since2, "sfx");
      stop();
    }

    // Epic 14: working at each side objective
    const { startWork } = await import("./objectiveWork");
    for (const kind of ["generator", "truck", "radio"] as const) {
      const since3 = f.nodes.length;
      const v = startWork(kind, 0, 0);
      v?.update(0.7, 20, true, 0, 0);
      check(`work: ${kind}`, since3, "sfx");
      v?.stop();
    }

    // review L4: the car alarm is positional: the team floor (designer S1 a: 50 %) from 30 m, full and panned at 1 m
    setListener(0, 0);
    const alarmSince = f.nodes.length;
    expect(sfx.startCarAlarmLoop(30, 0, 0)).toBe(true);
    const dist = f.nodes.slice(alarmSince).find((n) => n.kind === "gain" && n.to.includes(b.sfx)) as Node;
    const panner = f.nodes.slice(alarmSince).find((n) => n.kind === "panner") as Node;
    expect((dist.gain as { value: number }).value).toBe(0.5);
    const follow: number[] = [];
    (dist.gain as Record<string, unknown>).setTargetAtTime = (v: number) => void follow.push(v);
    (panner.pan as Record<string, unknown>).setTargetAtTime = (v: number) => void follow.push(v);
    sfx.setCarAlarmAt(1, 0);
    expect(follow).toEqual([1, 1 / POS_PAN_M]);
    sfx.stopCarAlarmLoop();
    clearListener();

    while (!ambienceSynthWork(() => true));
    const ambSince = f.nodes.length;
    const p = new AmbiencePlayer(() => f.ctx as unknown as AudioContext, () => false, null, { load() {}, settled: () => true, get: (id) => ({ buffer: { id } as unknown as AudioBuffer, loopStart: 0, loopEnd: 1 }) });
    p.update(3);
    check("ambience (procedural + recordings + rain)", ambSince, "ambience");
    p.dispose();
  });
});
