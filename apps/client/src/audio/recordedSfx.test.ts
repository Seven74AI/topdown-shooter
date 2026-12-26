import clipCredits from "./clips/clips.json?raw";
import { beforeEach, describe, expect, it } from "vitest";
import { loadBalance } from "@topdown/shared";
import { IMPACT_S } from "./clipImpacts";
import { CLIP_URLS } from "./clipUrls";
import { loadClips, resetClipsForTests } from "./clipLoader";
import { DONE_SIGNAL } from "./objectiveWorkSpec";
import {
  CUES,
  LOOPS,
  POS_FULL_M,
  POS_SILENT_M,
  RECORDED_CLIP_IDS,
  VOICE_LIMITS,
  cueReady,
  playRecorded,
  playRecordedMate,
  activeVoices,
  stopMateReload,
  reloadCueFor,
  MATE_POOL_SIZE,
  positionalGain,
  positionalPan,
  resetVoicesForTests,
  setListener,
  clearListener,
  startRecordedLoop,
  stopVoices,
  reloadNeedsReadyClick,
  voiceStats,
} from "./recordedSfx";

/** Story 9.10: the picked recordings as game cues: fallback, voice limits, positional rule, per-round reloads, variants. */

type Node = { kind: string; to: unknown[]; buffer: { id?: string } | null; startAt: number; stopAt: number; [k: string]: unknown };
function param() {
  const p: Record<string, unknown> = { value: 0 };
  for (const m of ["linearRampToValueAtTime", "exponentialRampToValueAtTime", "setTargetAtTime", "cancelScheduledValues"]) p[m] = () => p;
  p.setValueAtTime = (v: number) => ((p.set = v), p); // the last value set (a source's playback rate)
  return p;
}
function fakeContext() {
  const nodes: Node[] = [];
  const make = (kind: string) => (): Node => {
    const n: Node = {
      kind, to: [], buffer: null, startAt: -1, stopAt: -1, gain: param(), frequency: param(), pan: param(), playbackRate: param(), delayTime: param(), type: "", loop: false,
      connect(t: unknown) { (this.to as unknown[]).push(t); return t; },
      disconnect() {},
      start(at = 0, off = 0) { this.startAt = at; this.offset = off; },
      stop(at = 0) { this.stopAt = at; },
    };
    nodes.push(n);
    return n;
  };
  const ctx = {
    currentTime: 10,
    destination: { kind: "destination" },
    createGain: make("gain"), createOscillator: make("osc"), createBufferSource: make("source"), createBiquadFilter: make("filter"),
    createStereoPanner: make("panner"), createDelay: make("delay"),
  };
  return { ctx: ctx as unknown as BaseAudioContext & { currentTime: number }, nodes };
}
const sourcesOf = (nodes: Node[], since: number) => nodes.slice(since).filter((n) => n.kind === "source");
const bus = { kind: "sfxBus", to: [] } as unknown as AudioNode;

async function loadAll(except: string[] = [], seconds: Record<string, number> = {}) {
  await loadClips({} as BaseAudioContext, RECORDED_CLIP_IDS, {
    fetch: async (url) => {
      const id = [...CLIP_URLS].find(([, u]) => u === url)?.[0] ?? "";
      return { ok: !except.includes(id), arrayBuffer: async () => new TextEncoder().encode(id).buffer as ArrayBuffer };
    },
    decode: async (data) => {
      const id = new TextDecoder().decode(data);
      const len = seconds[id];
      if (len !== undefined) {
        const pcm = new Float32Array(Math.round(len * 100)).fill(0.5); // no padding: loopStart 0, loopEnd = len
        return { id, duration: len, length: pcm.length, sampleRate: 100, getChannelData: () => pcm } as unknown as AudioBuffer;
      }
      return { id, duration: 2, length: 4, sampleRate: 2, getChannelData: () => new Float32Array([0, 0.4, 0.3, 0]) } as unknown as AudioBuffer;
    },
  });
}

beforeEach(() => {
  resetClipsForTests();
  resetVoicesForTests();
  clearListener();
});

describe("positional rule (AC 5)", () => {
  it("full within 2 m, silent at 24 m (curve ^1.6), pan = side offset / 12 m capped at ±0.85; neutral without a listener", () => {
    expect(positionalGain(30, 0)).toBe(1); // no listener yet
    expect(positionalPan(30, 0)).toBe(0);
    setListener(0, 0);
    expect(positionalGain(1, 0)).toBe(1);
    expect(positionalGain(POS_FULL_M, 0)).toBe(1);
    expect(positionalGain(13, 0)).toBeCloseTo(Math.pow(0.5, 1.6), 6);
    expect(positionalGain(0, POS_SILENT_M)).toBe(0);
    expect(positionalPan(6, 0)).toBeCloseTo(0.5);
    expect(positionalPan(-20, 0)).toBe(-0.85);
  });
});

describe("recorded cues", () => {
  it("cover every pick of the R1 rounds (weapons, zombies, Behemoth, events) and every clip they use ships", () => {
    const want = [
      "weapon_pistol_fire", "weapon_smg_fire", "weapon_hunting_rifle_fire", "weapon_shotgun_fire", "weapon_assault_rifle_fire", "weapon_grenade_launch",
      "weapon_machete_swing", "weapon_machete_hit", "weapon_axe_swing", "weapon_axe_hit", "weapon_chainsaw_start", "weapon_grenade_throw", "weapon_molotov_throw",
      "fx_molotov_smash", "fx_explosion", "reload_pistol", "reload_smg", "reload_hunting_rifle", "reload_assault_rifle", "reload_shotgun", "reload_grenade_launcher",
      "reload_flamethrower", "reload_gas_torch", "zombie_walker_groan", "zombie_crawler", "zombie_runner_shriek", "zombie_spitter_gurgle", "zombie_spitter_spit",
      "zombie_bloater_swell", "zombie_bloater_burst", "zombie_brute_roar", "zombie_brute_windup", "zombie_brute_hit", "boss_rumble", "boss_roar", "boss_roar_enrage",
      "boss_slam_telegraph", "boss_slam", "boss_charge_scrape", "boss_charge_rush", "boss_crash", "boss_throw_lift", "boss_throw_impact",
      "event_stampede_rumble", "event_gas_hiss", "event_flare_pop", "event_crate_land", "event_power_down", "event_survivor_help", "event_survivor_saved",
      // Story 9.10b
      "zombie_attack_walker", "zombie_attack_runner", "zombie_attack_crawler", "zombie_spit_hit",
      "zombie_fall_walker", "zombie_fall_runner", "zombie_fall_crawler", "zombie_fall_spitter", "zombie_fall_brute",
      "zombie_gore_land", "zombie_gore_axe", "zombie_gore_saw",
      // Epic 14
      "zombie_screamer_scream", "zombie_shield_hit", "zombie_riot_shove", "zombie_riot_shove_hit", "event_bounty_paid", "event_twist_announced",
      "turret_smart_target", "objective_done_generator", "objective_done_truck", "objective_done_radio", "objective_done_horn",
      // Story 15.2
      "zombie_sleeper_twitch", "zombie_sleeper_rise",
      // Story 15.3
      "zombie_looter_steal", "zombie_looter_paid",
      // Story 15.4
      "zombie_stalker_freeze", "zombie_stalker_stands",
      // Story 15.5
      "zombie_firefighter_breath", "fire_doused",
      // Story 15.6
      "machine_off", "zombie_lineman_strike",
      // Story 15.7
      "zombie_grabber_warn", "zombie_grabber_snatch",
      "zombie_chained_tight", "zombie_chained_hit", "zombie_chained_berserk", "zombie_dog_berserk", "zombie_dog_growl",
    ];
    expect(Object.keys(CUES).sort()).toEqual([...want].sort());
    expect(Object.keys(LOOPS).sort()).toEqual(["car_alarm_a", "car_alarm_b", "chainsaw", "flamethrower", "gas_torch", "grabber_hold", "lineman_hum", "looter_run", "stalker_run"]);
    for (const id of RECORDED_CLIP_IDS) expect(CLIP_URLS.has(id), id).toBe(true);
  });

  it("fallback: not ready (false) while a clip is missing or failed; plays (true) once loaded, on the given output", async () => {
    const f = fakeContext();
    expect(playRecorded(f.ctx, bus, "weapon_pistol_fire")).toBe(false);
    await loadAll(["w_pistol_fire", "z_walker_b"]);
    expect(cueReady("weapon_pistol_fire")).toBe(false); // its clip failed: the procedural shot plays instead
    expect(playRecorded(f.ctx, bus, "weapon_pistol_fire")).toBe(false);
    expect(cueReady("zombie_walker_groan")).toBe(false); // one of its two recordings failed
    expect(playRecorded(f.ctx, bus, "weapon_shotgun_fire", 0.4, 0.7)).toBe(true);
    const top = f.nodes.find((n) => n.kind === "gain") as Node;
    expect((top.gain as { value: number }).value).toBeCloseTo(CUES.weapon_shotgun_fire!.gain * 0.7);
    const panner = f.nodes.find((n) => n.kind === "panner") as Node;
    expect(panner.to).toEqual([bus]);
    expect(sourcesOf(f.nodes, 0).map((n) => n.buffer?.id)).toEqual(["w_shotgun_fire"]);
  });

  it("voice limits: 6 walkers; a nearer 7th replaces the farthest, a farther one is skipped; walkers start ≥ 80 ms apart", async () => {
    const f = fakeContext();
    await loadAll();
    expect(VOICE_LIMITS.walker).toBe(6);
    for (let i = 0; i < 6; i++) {
      f.ctx.currentTime += 0.1;
      expect(playRecorded(f.ctx, bus, "zombie_walker_groan", 0, 0.9 - i * 0.1)).toBe(true);
    }
    expect(voiceStats.played).toBe(6);
    f.ctx.currentTime += 0.1;
    playRecorded(f.ctx, bus, "zombie_walker_groan", 0, 0.1); // farther than all six
    expect(voiceStats).toMatchObject({ played: 6, skipped: 1, stolen: 0 });
    f.ctx.currentTime += 0.1;
    playRecorded(f.ctx, bus, "zombie_walker_groan", 0, 0.95); // nearer: takes the farthest one's voice
    expect(voiceStats).toMatchObject({ played: 7, stolen: 1 });
    f.ctx.currentTime += 0.03; // too soon after the last walker
    playRecorded(f.ctx, bus, "zombie_walker_groan", 0, 1);
    expect(voiceStats).toMatchObject({ played: 7, skipped: 2 });
  });

  it("my gun: 6 shots ring at once, the 7th cuts the oldest (same priority)", async () => {
    const f = fakeContext();
    await loadAll();
    for (let i = 0; i < 7; i++) {
      f.ctx.currentTime += 0.02;
      playRecorded(f.ctx, bus, "weapon_hunting_rifle_fire");
    }
    expect(voiceStats).toMatchObject({ played: 7, stolen: 1, skipped: 0 });
  });

  it("reloads once per round over the reload time (Shotgun 6 shells in 2.5 s, Grenade Launcher 4 rounds in 3 s)", async () => {
    const f = fakeContext();
    await loadAll();
    const t0 = f.ctx.currentTime;
    playRecorded(f.ctx, bus, "reload_shotgun", 0, 1, 2.5, 6);
    const shells = sourcesOf(f.nodes, 0);
    expect(shells.map((n) => n.buffer?.id)).toEqual(Array(6).fill("w_shotgun_reload"));
    const at = shells.map((n) => n.startAt - t0);
    for (let i = 1; i < 6; i++) expect((at[i] as number) - (at[i - 1] as number)).toBeGreaterThan(0.3);
    expect(at[5] as number).toBeLessThan(2.5);
    const since = f.nodes.length;
    f.ctx.currentTime += 5;
    playRecorded(f.ctx, bus, "reload_grenade_launcher", 0, 1, 3, 4);
    expect(sourcesOf(f.nodes, since)).toHaveLength(4);
  });

  it("variants: the survivor's voice (0 man / 1 woman / 2 child, the same for the call and the thanks); car alarm A / B per car", async () => {
    const f = fakeContext();
    await loadAll();
    playRecorded(f.ctx, bus, "event_survivor_help", 0, 1, 0, 0, 2);
    f.ctx.currentTime += 5;
    playRecorded(f.ctx, bus, "event_survivor_saved", 0, 1, 0, 0, 2);
    expect(sourcesOf(f.nodes, 0).map((n) => n.buffer?.id)).toEqual(["v_help_child", "v_thanks_child"]);
    const since = f.nodes.length;
    const loop = startRecordedLoop(f.ctx, bus, "car_alarm_b", 0.4);
    expect(loop?.pan).not.toBe(null);
    const src = sourcesOf(f.nodes, since)[0] as Node;
    expect(src.buffer?.id).toBe("e_car_alarm_b");
    expect(src.loop).toBe(true);
  });

  it("the Brute's wind-up growl fills the windup it is given; the Behemoth's slam telegraph its telegraph", async () => {
    const f = fakeContext();
    await loadAll();
    playRecorded(f.ctx, bus, "zombie_brute_windup", 0, 1, 0.5);
    expect(sourcesOf(f.nodes, 0).map((n) => n.buffer?.id)).toEqual(["z_brute_windup"]);
    expect(CUES.zombie_brute_windup!.holdS({ durS: 0.5, rounds: 0, variant: 0 })).toBe(0.5);
    expect(CUES.boss_slam_telegraph!.holdS({ durS: 1.2, rounds: 0, variant: 0 })).toBe(1.2);
  });

  it("review M3 / RR1-1 / designer S4 b: a one-clip reload longer than its clip starts with the reload (ready click needed); a shorter one skips its head and ends at reloadS", async () => {
    const f = fakeContext();
    // the shipped clips' lengths (clips.json)
    const clips: Record<string, [string, number]> = {
      pistol: ["w_pistol_reload", 1.4], smg: ["w_smg_reload", 2.0], hunting_rifle: ["w_rifle_reload", 1.13], assault_rifle: ["w_ar_reload", 1.39], flamethrower: ["w_flame_reload", 1.22],
    };
    await loadAll([], Object.fromEntries(Object.values(clips)));
    const weapons = loadBalance().weapons as Record<string, { reloadS: number }>;
    const needsClick: string[] = [];
    for (const [w, [id, len]] of Object.entries(clips)) {
      const reloadS = (weapons[w] as { reloadS: number }).reloadS;
      f.ctx.currentTime += 10;
      const t0 = f.ctx.currentTime;
      const since = f.nodes.length;
      expect(playRecorded(f.ctx, bus, `reload_${w}`, 0, 1, reloadS, 0)).toBe(true);
      const [src] = sourcesOf(f.nodes, since) as Node[];
      expect(src?.buffer?.id).toBe(id);
      expect((src as Node).startAt, `${w}: starts with the reload`).toBe(t0);
      const playS = (src as Node).stopAt - 0.02 - (src as Node).startAt; // clip() stops 20 ms after its fade
      const rate = ((src as Node).playbackRate as { set: number }).set;
      // the played part always reaches the clip's end (its last sound)
      expect(((src as Node).offset as number) + playS * rate, `${w}: plays to the clip's end`).toBeCloseTo(len, 6);
      if (len * 1.04 > reloadS) expect(playS, `${w}: a longer clip ends at reloadS`).toBeCloseTo(reloadS, 6);
      if (reloadNeedsReadyClick(w, reloadS)) needsClick.push(w);
    }
    expect(needsClick.sort()).toEqual(["assault_rifle", "flamethrower", "hunting_rifle"]); // the designer's S4 list
    expect(reloadNeedsReadyClick("shotgun", 2.5)).toBe(false); // once per shell: fills the reload
  });

  it("review L1: stopVoices fades a cancelled reload (15 ms) and frees its slot", async () => {
    const f = fakeContext();
    await loadAll();
    const since = f.nodes.length;
    playRecorded(f.ctx, bus, "reload_pistol", 0, 1, 1.0, 0);
    const top = f.nodes.slice(since).find((n) => n.kind === "gain") as Node;
    const targets: unknown[][] = [];
    (top.gain as Record<string, unknown>).setTargetAtTime = (...a: unknown[]) => void targets.push(a);
    f.ctx.currentTime += 0.3;
    stopVoices("reload", f.ctx.currentTime);
    expect(targets).toEqual([[0, f.ctx.currentTime, 0.015]]);
    playRecorded(f.ctx, bus, "reload_smg", 0, 1, 1.6, 0); // the slot is free again: no steal
    expect(voiceStats).toMatchObject({ played: 2, stolen: 0, skipped: 0 });
  });

  it("review L2: a nearby blast plays while my throw and molotov smash hold the throw pool", async () => {
    const f = fakeContext();
    await loadAll();
    expect(VOICE_LIMITS.blast).toBe(2);
    playRecorded(f.ctx, bus, "weapon_molotov_throw");
    playRecorded(f.ctx, bus, "fx_molotov_smash");
    const since = f.nodes.length;
    expect(playRecorded(f.ctx, bus, "fx_explosion", 0.2, 0.75)).toBe(true);
    expect(sourcesOf(f.nodes, since).map((n) => n.buffer?.id)).toEqual(["w_explosion"]);
    expect(voiceStats).toMatchObject({ played: 3, skipped: 0, stolen: 0 });
  });

  it("review N1: the shared per-play options are reset for every clip (a cut reload's length never leaks into the next shot)", async () => {
    const f = fakeContext();
    await loadAll();
    playRecorded(f.ctx, bus, "reload_shotgun", 0, 1, 2.5, 6); // every shell has a length (stop scheduled)
    const since = f.nodes.length;
    f.ctx.currentTime += 5;
    playRecorded(f.ctx, bus, "weapon_pistol_fire");
    const [shot] = sourcesOf(f.nodes, since) as Node[];
    expect(shot?.buffer?.id).toBe("w_pistol_fire");
    expect(shot?.stopAt).toBe(-1); // played whole, no stop
  });

  it("Story 9.10b (review M1): each impact lands on its moment: the clip's pre-roll is skipped (IMPACT_S, from the shipped files); the 3 nearest each", async () => {
    const f = fakeContext();
    await loadAll([], Object.fromEntries(Object.keys(IMPACT_S).map((id) => [id, 2]))); // no leading silence: loopStart 0
    expect([VOICE_LIMITS.attack, VOICE_LIMITS.fall, VOICE_LIMITS.gore]).toEqual([3, 3, 3]);
    // re-review RR1-N3: the second bite and grab keep their start (their impact is their onset, not a late peak)
    expect([IMPACT_S.z_bite_b, IMPACT_S.z_grab_b].every((v) => (v as number) < 0.1)).toBe(true);
    // where the impact sounds: start + (impact − skipped) / rate ≈ start + 30 ms
    const impactAt = (n: Node) => n.startAt + (IMPACT_S[n.buffer?.id as string] as number) - (n.offset as number);
    const t0 = f.ctx.currentTime;
    playRecorded(f.ctx, bus, "zombie_fall_walker", 0, 1, 0.7);
    const [w] = sourcesOf(f.nodes, 0) as Node[];
    expect(impactAt(w as Node) - t0).toBeCloseTo(0.7, 2); // the body hits the ground at DEATH_S (rate jitter ±4 % aside)
    expect(w?.offset as number).toBeGreaterThan(0.3); // both falls have ≥ 0.35 s of pre-roll
    let since = f.nodes.length;
    f.ctx.currentTime += 5;
    playRecorded(f.ctx, bus, "zombie_fall_brute", 0, 1, 0.62);
    const brute = sourcesOf(f.nodes, since) as Node[];
    expect(brute.map((n) => [n.buffer?.id, +(impactAt(n) - f.ctx.currentTime).toFixed(2)])).toEqual([["z_fall_a", 0.3], ["z_fall_heavy", 0.62]]);
    since = f.nodes.length;
    f.ctx.currentTime += 5;
    playRecorded(f.ctx, bus, "zombie_attack_walker");
    const bite = sourcesOf(f.nodes, since) as Node[];
    for (const n of bite) expect(impactAt(n) - f.ctx.currentTime, n.buffer?.id).toBeCloseTo(0.06, 2); // the strike picture
    since = f.nodes.length;
    f.ctx.currentTime += 5;
    playRecorded(f.ctx, bus, "zombie_fall_crawler", 0, 1, 0.45);
    const [cr] = sourcesOf(f.nodes, since) as Node[];
    expect(((cr?.stopAt as number) - (cr?.startAt as number))).toBeGreaterThan(impactAt(cr as Node) - (cr?.startAt as number)); // reaches its impact
    f.ctx.currentTime += 5;
    voiceStats.played = voiceStats.skipped = 0;
    for (let i = 0; i < 4; i++) playRecorded(f.ctx, bus, "zombie_attack_walker", 0, 0.9 - i * 0.2);
    expect(voiceStats).toMatchObject({ played: 3, skipped: 1 }); // the 4th, farthest bite is skipped
  });
});

describe("Epic 14: the picked cues", () => {
  it("the Crawler only drags itself along: no breath (designer: \"Remove it too\")", async () => {
    const f = fakeContext();
    await loadAll();
    playRecorded(f.ctx, bus, "zombie_crawler");
    expect(sourcesOf(f.nodes, 0).map((n) => n.buffer?.id)).toEqual(["z_crawler"]);
    expect(CLIP_URLS.has("z_rasp")).toBe(false);
  });

  it("the scream, the shield and the shove in the sound of the zombie's look", async () => {
    const f = fakeContext();
    await loadAll();
    const want = { zombie_screamer_scream: ["z_scream_mourner", "z_scream_steward"], zombie_shield_hit: ["z_shield_police", "z_shield_door"], zombie_riot_shove: ["z_shove_police", "z_shove_door"], zombie_riot_shove_hit: ["z_shove_police", "z_shove_door"] };
    for (const [cue, ids] of Object.entries(want)) {
      for (const look of [0, 1]) {
        const since = f.nodes.length;
        f.ctx.currentTime += 5;
        playRecorded(f.ctx, bus, cue, 0, 1, 0, 0, look);
        expect(sourcesOf(f.nodes, since).map((n) => n.buffer?.id), cue).toEqual([ids[look]]);
      }
    }
  });

  it("steady fire on a shield, 10 a second: every hit sounds, never the same take twice running, easing down; a Shotgun's pellets are one", async () => {
    const f = fakeContext();
    await loadAll([], { z_shield_police: 1.6 });
    const takes: number[] = [];
    const levels: number[] = [];
    for (let i = 0; i < 40; i++) {
      f.ctx.currentTime += 0.1;
      const since = f.nodes.length;
      playRecorded(f.ctx, bus, "zombie_shield_hit");
      const [n] = sourcesOf(f.nodes, since) as Node[];
      takes.push(Math.round((n?.offset as number) / 0.4));
      levels.push(((n?.to[0] as Node).gain as { value: number }).value);
      expect((n?.stopAt as number) - (n?.startAt as number)).toBeLessThan(0.4); // one take, not the next one too
      expect(activeVoices("shield", f.ctx.currentTime)).toBeLessThanOrEqual(VOICE_LIMITS.shield);
    }
    expect(voiceStats).toMatchObject({ played: 40, skipped: 0 });
    for (let i = 1; i < takes.length; i++) expect(takes[i]).not.toBe(takes[i - 1]);
    expect(new Set(takes)).toEqual(new Set([0, 1, 2, 3]));
    const mean = (a: number[]): number => a.reduce((s, v) => s + v, 0) / a.length;
    expect(mean(levels.slice(10)) / (CUES.zombie_shield_hit?.gain ?? 1)).toBeLessThan(mean(levels.slice(0, 2)));
    f.ctx.currentTime += 1;
    const played = voiceStats.played;
    for (let i = 0; i < 6; i++) playRecorded(f.ctx, bus, "zombie_shield_hit");
    expect(voiceStats.played - played).toBe(1);
  });

  it("a far shield under fire never silences the near one; one shot's pellets are still one sound", async () => {
    const f = fakeContext();
    await loadAll([], { z_shield_police: 1.6, z_shield_door: 1.6 });
    let near = 0;
    for (let i = 0; i < 40; i++) {
      f.ctx.currentTime += 0.1; // the far one is hit, and 20 ms later the near one
      playRecorded(f.ctx, bus, "zombie_shield_hit", 0, 0.07);
      f.ctx.currentTime += 0.02;
      const played = voiceStats.played;
      playRecorded(f.ctx, bus, "zombie_shield_hit", 0, 0.8, 0, 0, 1);
      near += voiceStats.played - played;
    }
    expect(near).toBe(40);
    f.ctx.currentTime += 1;
    const played = voiceStats.played;
    for (const prio of [0.4, 0.42, 0.45, 0.41, 0.47]) playRecorded(f.ctx, bus, "zombie_shield_hit", 0, prio);
    expect(voiceStats.played - played).toBe(1);
  });

  it("4 Riots shoving together: every grunt and every slam", async () => {
    const f = fakeContext();
    await loadAll();
    for (let round = 0; round < 5; round++) {
      f.ctx.currentTime += 1.5;
      for (const cue of ["zombie_riot_shove", "zombie_riot_shove_hit"]) {
        for (let i = 0; i < 4; i++) {
          f.ctx.currentTime += 0.02;
          playRecorded(f.ctx, bus, cue, 0, 1 - i * 0.2, cue === "zombie_riot_shove" ? 0.4 : 0.06);
        }
        f.ctx.currentTime += 0.3;
      }
    }
    expect(voiceStats).toMatchObject({ played: 40, skipped: 0, stolen: 0 });
  });

  it("the shove: the grunt alone in the windup, then the slam `durS` after the blow is let go", async () => {
    const f = fakeContext();
    await loadAll([], { z_shove_police: 1.745 });
    playRecorded(f.ctx, bus, "zombie_riot_shove");
    const [grunt] = sourcesOf(f.nodes, 0) as Node[];
    expect(grunt?.offset).toBe(0);
    expect((grunt?.stopAt as number) - (grunt?.startAt as number)).toBeLessThan(0.45);
    f.ctx.currentTime += 0.5;
    const since = f.nodes.length;
    playRecorded(f.ctx, bus, "zombie_riot_shove_hit", 0, 1, 0.06);
    const [slam] = sourcesOf(f.nodes, since) as Node[];
    expect((slam?.startAt as number) + 0.41 - (slam?.offset as number)).toBeCloseTo(f.ctx.currentTime + 0.06, 6);
  });

  it("Smart turrets: 6 choosing 8 targets a second tick at most twice a second together", async () => {
    const f = fakeContext();
    await loadAll();
    for (let i = 0; i < 80; i++) {
      f.ctx.currentTime += 1 / 8;
      playRecorded(f.ctx, bus, "turret_smart_target", 0, 1);
    }
    expect(voiceStats.played).toBe(20); // 10 s
  });

  it("three Screamers within one scream's length are all heard, the near one too; the bounty and the bell play once each at a time", async () => {
    const f = fakeContext();
    await loadAll();
    for (const prio of [1, 1, 0.4]) {
      f.ctx.currentTime += 0.3;
      playRecorded(f.ctx, bus, "zombie_screamer_scream", 0, prio);
    }
    expect(voiceStats).toMatchObject({ played: 3, skipped: 0, stolen: 0 });
    for (let i = 0; i < 3; i++) for (const cue of ["event_bounty_paid", "event_twist_announced"]) playRecorded(f.ctx, bus, cue);
    expect(activeVoices("event", f.ctx.currentTime)).toBe(2);
  });

  it("OD-D: the horn 0.3 s after the ending, and the car alarm neither cuts it nor is cut by it (its own recording and voice)", async () => {
    const f = fakeContext();
    await loadAll();
    const stops: string[] = [];
    const alarm = startRecordedLoop(f.ctx, bus, "car_alarm_a", 0);
    expect(alarm).not.toBe(null);
    const loop = sourcesOf(f.nodes, 0)[0] as Node;
    const since = f.nodes.length;
    const t0 = f.ctx.currentTime;
    playRecorded(f.ctx, bus, "objective_done_truck");
    playRecorded(f.ctx, bus, "objective_done_horn", 0, 1, DONE_SIGNAL.atS);
    expect(sourcesOf(f.nodes, since).map((n) => [n.buffer?.id, +(n.startAt - t0).toFixed(3)])).toEqual([["o_done_truck", 0], ["o_done_horn", 0.3]]);
    expect(loop.stopAt).toBe(-1); // the alarm goes on
    const horn = sourcesOf(f.nodes, since)[1] as Node;
    for (const n of f.nodes.slice(since)) (n.gain as Record<string, unknown>).setTargetAtTime = () => void stops.push(n.kind);
    f.ctx.currentTime += 0.5;
    alarm?.stop(f.ctx.currentTime);
    startRecordedLoop(f.ctx, bus, "car_alarm_a", 0);
    expect([stops, horn.stopAt]).toEqual([[], -1]); // the horn goes on
    expect(CUES.objective_done_horn?.clips).not.toContain("e_car_alarm_a");
  });
});

describe("Story 9.10a: teammates' weapon sounds (designer S3 a)", () => {
  it("at most 2 voices per teammate: a teammate's new sound cuts their own oldest, never another teammate's", async () => {
    const f = fakeContext();
    await loadAll();
    expect(VOICE_LIMITS.mate).toBe(2);
    expect(MATE_POOL_SIZE).toBe(8); // 2 × MAX_PLAYERS: on a TV all four (Story 16.6); a phone has three teammates at most
    playRecordedMate(f.ctx, bus, "weapon_pistol_fire", "p1", 0, 0.8);
    f.ctx.currentTime += 0.01;
    playRecordedMate(f.ctx, bus, "weapon_pistol_fire", "p2", 0, 0.8);
    f.ctx.currentTime += 0.01;
    for (let i = 0; i < 5; i++) {
      expect(playRecordedMate(f.ctx, bus, "weapon_assault_rifle_fire", "p1", 0, 0.5 - i * 0.05)).toBe(true); // even farther ones: same teammate
      f.ctx.currentTime += 0.01;
    }
    const now = f.ctx.currentTime;
    expect(activeVoices("mate", now, "p1")).toBe(2);
    expect(activeVoices("mate", now, "p2")).toBe(1); // untouched
    expect(voiceStats).toMatchObject({ played: 7, stolen: 4, skipped: 0 });
  });

  it("my own weapon keeps priority: teammates never take a slot of my gun, melee, reload or throw sounds, nor do mine take theirs", async () => {
    const f = fakeContext();
    await loadAll();
    for (let i = 0; i < VOICE_LIMITS.gun; i++) playRecorded(f.ctx, bus, "weapon_smg_fire");
    playRecorded(f.ctx, bus, "reload_pistol", 0, 1, 1.0, 0);
    for (const id of ["p0", "p1", "p2", "p3"]) for (let i = 0; i < 3; i++) playRecordedMate(f.ctx, bus, "weapon_hunting_rifle_fire", id, 0, 1);
    const now = f.ctx.currentTime;
    expect(activeVoices("gun", now)).toBe(VOICE_LIMITS.gun);
    expect(activeVoices("reload", now)).toBe(1);
    expect(activeVoices("mate", now)).toBe(8);
    // the global limits still hold: a 5th survivor's key finds no free slot (the pool is full) and is skipped
    const skipped = voiceStats.skipped;
    playRecordedMate(f.ctx, bus, "weapon_pistol_fire", "p4", 0, 1);
    expect(voiceStats.skipped).toBe(skipped + 1);
    expect(activeVoices("mate", now)).toBe(8);
    // my swap cancelling my reload leaves a teammate's reload alone, and their swap leaves mine alone
    resetVoicesForTests();
    playRecorded(f.ctx, bus, "reload_pistol", 0, 1, 1.0, 0);
    playRecordedMate(f.ctx, bus, reloadCueFor("pistol") as string, "p1", 0, 1, 1.0, 0);
    playRecordedMate(f.ctx, bus, "weapon_pistol_fire", "p1", 0, 1);
    stopMateReload("p1", f.ctx.currentTime);
    expect(activeVoices("reload", f.ctx.currentTime)).toBe(1);
    expect(activeVoices("mate", f.ctx.currentTime, "p1")).toBe(1); // their shot goes on, their reload stopped
    stopVoices("reload", f.ctx.currentTime);
    expect(activeVoices("mate", f.ctx.currentTime, "p1")).toBe(1);
  });

  it("plays the cue's recording at the given positional volume and pan (the caller's listener rule) and the teammate's reload over its reload time", async () => {
    const f = fakeContext();
    await loadAll();
    let since = f.nodes.length;
    playRecordedMate(f.ctx, bus, "weapon_shotgun_fire", "p1", -0.4, 0.3);
    const made = f.nodes.slice(since);
    expect(sourcesOf(made, 0).map((n) => n.buffer?.id)).toEqual(["w_shotgun_fire"]);
    const top = made.find((n) => n.kind === "gain") as Node;
    expect((top.gain as { value: number }).value).toBeCloseTo(CUES.weapon_shotgun_fire!.gain * 0.3, 6);
    expect((made.find((n) => n.kind === "panner")?.pan as { value: number }).value).toBeCloseTo(-0.4, 6);
    since = f.nodes.length;
    f.ctx.currentTime += 5;
    playRecordedMate(f.ctx, bus, reloadCueFor("shotgun") as string, "p1", 0, 1, 2.5, 6);
    expect(sourcesOf(f.nodes, since).map((n) => n.buffer?.id)).toEqual(Array(6).fill("w_shotgun_reload"));
    expect(reloadCueFor("machete")).toBe(null);
    expect(playRecordedMate(f.ctx, bus, "no_such_cue", "p1", 0, 1)).toBe(false);
  });

  it("Story 9.10b review M2: a cue's two recordings play equally loud (the second at the page's RB / RA ratio)", async () => {
    const f = fakeContext();
    await loadAll();
    const levels: Record<string, number> = {};
    for (let i = 0; i < 40 && Object.keys(levels).length < 3; i++) {
      f.ctx.currentTime += 5;
      const since = f.nodes.length;
      playRecorded(f.ctx, bus, "zombie_attack_walker");
      for (const n of sourcesOf(f.nodes, since)) {
        const id = n.buffer?.id as string;
        if (id.startsWith("z_bite")) levels[id] = ((n.to[0] as Node).gain as { value: number }).value; // the clip's own gain
      }
      if (levels.z_bite_a && levels.z_bite_b) break;
    }
    expect((levels.z_bite_b as number) / (levels.z_bite_a as number)).toBeCloseTo(1.595, 3);
    // re-review RR1-N2: the Runner's two slaps too
    const slaps: Record<string, number> = {};
    for (let i = 0; i < 40 && !(slaps.z_flesh_hit_a && slaps.z_flesh_hit_b); i++) {
      f.ctx.currentTime += 5;
      const since = f.nodes.length;
      playRecorded(f.ctx, bus, "zombie_attack_runner");
      for (const n of sourcesOf(f.nodes, since)) if ((n.buffer?.id as string).startsWith("z_flesh_hit")) slaps[n.buffer?.id as string] = ((n.to[0] as Node).gain as { value: number }).value;
    }
    expect((slaps.z_flesh_hit_b as number) / (slaps.z_flesh_hit_a as number)).toBeCloseTo(1.547, 3);
  });
});

it("Story 15.2: a Sleeper's getting up is as loud as the Screamer's scream, never louder, and peaks at most 2 dB above it", () => {
  // the shipped clips' integrated loudness (LUFS) and sample peak (dBFS): ffmpeg ebur128=peak=sample, 2026-12-24
  const CLIP = { mourner: [-10.1, -1.0], steward: [-9.8, -1.4], rise: [-12.4, -1.6] } as const;
  const credits = JSON.parse(clipCredits) as Record<string, { bytes: number }>;
  expect(credits.z_sleeper_rise?.bytes).toBe(16659); // another clip: measure it again
  const db = (cue: "zombie_screamer_scream" | "zombie_sleeper_rise") => 20 * Math.log10(CUES[cue]!.gain);
  const scream = db("zombie_screamer_scream");
  const rise = db("zombie_sleeper_rise");
  expect(Math.abs(CLIP.rise[0] + rise - (CLIP.mourner[0] + scream))).toBeLessThan(0.1);
  expect(CLIP.rise[0] + rise).toBeLessThanOrEqual(CLIP.mourner[0] + scream + 0.01);
  expect(CLIP.rise[1] + rise).toBeLessThanOrEqual(CLIP.mourner[1] + scream + 2);
});

it("Story 15.3: every Looter sound stays under the Screamer's scream and peaks at most 2 dB above it, at the picked levels between them", () => {
  // integrated loudness (LUFS) and peak (dBFS) of the shipped clips: ffmpeg ebur128, 2026-12-24
  const CLIP = { mourner: [-10.1, -1.0], steal: [-20.6, -2.3], run: [-24.8, -6.3], paidA: [-15.8, -1.6], paidB: [-18.4, -2.8] } as const;
  const credits = JSON.parse(clipCredits) as Record<string, { bytes: number }>;
  expect(["z_looter_steal", "z_looter_run", "z_looter_paid_a", "z_looter_paid_b"].map((k) => credits[k]?.bytes)).toEqual([7149, 21359, 12164, 11746]); // another clip: measure it again
  const db = (gain: number): number => 20 * Math.log10(gain);
  const scream = db(CUES.zombie_screamer_scream!.gain);
  const { zombie_looter_steal: steal, zombie_looter_paid: paid } = CUES;
  for (const [clip, gain] of [[CLIP.steal, steal!.gain], [CLIP.run, LOOPS.looter_run.gain], [CLIP.paidA, paid!.gain], [CLIP.paidB, paid!.gain]] as const) {
    expect(clip[0] + db(gain)).toBeLessThan(CLIP.mourner[0] + scream);
    expect(clip[1] + db(gain)).toBeLessThanOrEqual(CLIP.mourner[1] + scream + 2);
  }
  expect(new Set([steal!.gain, LOOPS.looter_run.gain, paid!.gain]).size).toBe(1); // the levels are in the clips
});

it("Story 15.4: every Stalker sound stays under the Screamer's scream and peaks at most 2 dB above it, at the picked levels between them", () => {
  // integrated loudness (LUFS) and peak (dBFS) of the shipped clips: ffmpeg ebur128=peak=sample, 2026-12-25
  const CLIP = { mourner: [-10.1, -1.0], freeze: [-22.6, -1.7], run: [-17.8, 0.1], stands: [-24.3, -11.7] } as const;
  const credits = JSON.parse(clipCredits) as Record<string, { bytes: number }>;
  expect(["z_stalker_freeze", "z_stalker_run", "z_stalker_stands"].map((k) => credits[k]?.bytes)).toEqual([6940, 21359, 13418]); // another clip: measure it again
  const db = (gain: number): number => 20 * Math.log10(gain);
  const scream = db(CUES.zombie_screamer_scream!.gain);
  const { zombie_stalker_freeze: freeze, zombie_stalker_stands: stands } = CUES;
  for (const [clip, gain] of [[CLIP.freeze, freeze!.gain], [CLIP.run, LOOPS.stalker_run.gain], [CLIP.stands, stands!.gain]] as const) {
    expect(clip[0] + db(gain)).toBeLessThan(CLIP.mourner[0] + scream);
    expect(clip[1] + db(gain)).toBeLessThanOrEqual(CLIP.mourner[1] + scream + 2);
  }
  expect(new Set([freeze!.gain, LOOPS.stalker_run.gain, stands!.gain]).size).toBe(1); // the levels are in the clips
});

it("Story 15.5: a Firefighter's breath and the hiss stay under the Screamer's scream, at the picked levels between them", () => {
  // integrated loudness (LUFS) and peak (dBFS) of the shipped clips: ffmpeg ebur128, 2026-12-25
  const CLIP = { mourner: [-10.1, -1.0], breath: [-25.1, -9.0], doused: [-18.2, -2.5] } as const;
  const credits = JSON.parse(clipCredits) as Record<string, { bytes: number }>;
  expect(["z_firefighter_breath", "z_fire_doused"].map((k) => credits[k]?.bytes)).toEqual([27838, 12164]); // another clip: measure it again
  const db = (gain: number): number => 20 * Math.log10(gain);
  const scream = db(CUES.zombie_screamer_scream!.gain);
  const { zombie_firefighter_breath: breath, fire_doused: doused, zombie_looter_paid: paid } = CUES;
  for (const [clip, gain] of [[CLIP.breath, breath!.gain], [CLIP.doused, doused!.gain]] as const) {
    expect(clip[0] + db(gain)).toBeLessThan(CLIP.mourner[0] + scream);
    expect(clip[1] + db(gain)).toBeLessThanOrEqual(CLIP.mourner[1] + scream + 2);
  }
  expect([breath!.gain, doused!.gain]).toEqual([paid!.gain, paid!.gain]); // the levels are in the clips
});

it("Story 15.6: a Lineman's hum, the machines going off and his hit stay under the Screamer's scream, at the picked levels between them", () => {
  // integrated loudness (LUFS) and peak (dBFS) of the shipped clips: ffmpeg ebur128, 2026-12-25
  const CLIP = { mourner: [-10.1, -1.0], hum: [-23.4, -8.4], off: [-17.0, -0.8], strike: [-13.4, -0.8] } as const;
  const credits = JSON.parse(clipCredits) as Record<string, { bytes: number }>;
  expect(["z_lineman_hum", "z_machine_off", "z_lineman_strike"].map((k) => credits[k]?.bytes)).toEqual([32644, 13836, 5059]); // another clip: measure it again
  const db = (gain: number): number => 20 * Math.log10(gain);
  const scream = db(CUES.zombie_screamer_scream!.gain);
  const { machine_off: off, zombie_lineman_strike: strike } = CUES;
  for (const [clip, gain] of [[CLIP.hum, LOOPS.lineman_hum.gain], [CLIP.off, off!.gain], [CLIP.strike, strike!.gain]] as const) {
    expect(clip[0] + db(gain)).toBeLessThan(CLIP.mourner[0] + scream);
    expect(clip[1] + db(gain)).toBeLessThanOrEqual(CLIP.mourner[1] + scream + 2);
  }
  expect(new Set([LOOPS.lineman_hum.gain, off!.gain, strike!.gain]).size).toBe(1); // the levels are in the clips
});

it("Story 15.7: a Grabber's warning, its snatch and its hold stay under the Screamer's scream, at the picked levels between them", () => {
  // integrated loudness (LUFS) and peak (dBFS) of the shipped clips: ffmpeg ebur128, 2026-12-25
  const CLIP = { mourner: [-10.1, -1.0], warn: [-17.3, -1.6], snatch: [-19.1, -1.9], hold: [-23.9, -1.3] } as const;
  const credits = JSON.parse(clipCredits) as Record<string, { bytes: number }>;
  expect(["z_grabber_warn", "z_grabber_snatch", "z_grabber_hold"].map((k) => credits[k]?.bytes)).toEqual([7149, 6104, 24494]); // another clip: measure it again
  const db = (gain: number): number => 20 * Math.log10(gain);
  const scream = db(CUES.zombie_screamer_scream!.gain);
  const { zombie_grabber_warn: warn, zombie_grabber_snatch: snatch } = CUES;
  for (const [clip, gain] of [[CLIP.warn, warn!.gain], [CLIP.snatch, snatch!.gain], [CLIP.hold, LOOPS.grabber_hold.gain]] as const) {
    expect(clip[0] + db(gain)).toBeLessThan(CLIP.mourner[0] + scream);
    expect(clip[1] + db(gain)).toBeLessThanOrEqual(CLIP.mourner[1] + scream + 2);
  }
  expect(new Set([LOOPS.grabber_hold.gain, warn!.gain, snatch!.gain]).size).toBe(1); // the levels are in the clips
});

it("Story 15.8: the line that goes tight, its hit, the scream of the one left, the dog's howl and its growl stay under the Screamer's scream, at the picked levels between them", () => {
  // integrated loudness (LUFS) and peak (dBFS) of the shipped clips: ffmpeg ebur128, 2026-12-25
  const CLIP = { mourner: [-10.1, -1.0], tight: [-20.0, -1.5], hit: [-19.6, -2.0], berserk: [-17.7, -6.3], howl: [-15.0, -5.5], growl: [-23.7, -7.4] } as const;
  const credits = JSON.parse(clipCredits) as Record<string, { bytes: number }>;
  expect(["z_chained_tight", "z_chained_hit", "z_chained_berserk", "z_dog_berserk", "z_dog_growl"].map((k) => credits[k]?.bytes)).toEqual([11328, 5268, 14254, 17389, 13418]); // another clip: measure it again
  const db = (gain: number): number => 20 * Math.log10(gain);
  const scream = db(CUES.zombie_screamer_scream!.gain);
  const { zombie_chained_tight: tight, zombie_chained_hit: hit, zombie_chained_berserk: berserk, zombie_dog_berserk: howl, zombie_dog_growl: growl } = CUES;
  for (const [clip, gain] of [[CLIP.tight, tight!.gain], [CLIP.hit, hit!.gain], [CLIP.berserk, berserk!.gain], [CLIP.howl, howl!.gain], [CLIP.growl, growl!.gain]] as const) {
    expect(clip[0] + db(gain)).toBeLessThan(CLIP.mourner[0] + scream);
    expect(clip[1] + db(gain)).toBeLessThanOrEqual(CLIP.mourner[1] + scream + 2);
  }
  expect(CLIP.howl[0] + db(howl!.gain)).toBeGreaterThanOrEqual(CLIP.berserk[0] + db(berserk!.gain)); // its small body tells less, and it doesn't hop (designer 2026-12-25, choice 34B)
  expect(new Set([tight!.gain, hit!.gain, berserk!.gain, howl!.gain, growl!.gain]).size).toBe(1); // the levels are in the clips
});
