/**
 * Story 9.8 (AC 1, 2): the three audio buses (music, SFX, ambience) under one master, on the shared AudioContext
 * (architecture › Audio). Every sound connects to exactly one bus: `placeholderSfx` cues and loops → SFX, the ambience
 * player → ambience, the boss loop → music. Each bus applies its Story 10.1 volume (0–100 %) at start and within 100 ms of
 * a slider change (`setTargetAtTime`, time constant `BUS_RAMP_S`: 99 % of the way after 4.6 × 15 ms ≈ 70 ms), no reload.
 *
 * At 100 % the buses keep the mix the game had before 9.8: SFX 0.25 (the old SFX master), ambience 0.16 (the old
 * ambience bus), music 0.25 (the boss loop rode the 0.25 SFX master).
 */
import type { PlayerSettings } from "@topdown/shared";
import { getSettings, subscribeSettings } from "../settings/settings";

export const BUS_NAMES = ["music", "sfx", "ambience"] as const;
export type BusName = (typeof BUS_NAMES)[number];

/** Bus level at 100 % volume (cosmetic mix, not a gameplay number). */
export const BUS_BASE: Readonly<Record<BusName, number>> = Object.freeze({ music: 0.25, sfx: 0.25, ambience: 0.16 });
/** The Story 10.1 setting each bus follows. */
export const BUS_VOLUME_KEY = Object.freeze({ music: "musicVolume", sfx: "sfxVolume", ambience: "ambienceVolume" } as const);
/** `setTargetAtTime` time constant for a volume change (AC 2: within 100 ms). */
export const BUS_RAMP_S = 0.015;

/** A bus's gain for a volume setting of 0–100. */
export function busGain(bus: BusName, volume: number): number {
  return (BUS_BASE[bus] * Math.max(0, Math.min(100, volume))) / 100;
}

/** The slice of the WebAudio API the buses use (a fake in tests). */
export type BusContext = Pick<BaseAudioContext, "createGain" | "destination" | "currentTime">;

export interface Buses {
  readonly master: GainNode;
  readonly music: GainNode;
  readonly sfx: GainNode;
  readonly ambience: GainNode;
  /** Story 16.6: the TV's limiter, and what goes to the speakers after it; null on a phone (the master does). */
  limiter: DynamicsCompressorNode | null;
  out: GainNode | null;
}

let current: Buses | null = null;
let currentCtx: BusContext | null = null;
let unsub: (() => void) | null = null;

function setGain(c: BusContext, g: GainNode, value: number): void {
  const p = g.gain;
  if (typeof p.setTargetAtTime === "function") {
    if (typeof p.cancelScheduledValues === "function") p.cancelScheduledValues(c.currentTime);
    p.setTargetAtTime(value, c.currentTime, BUS_RAMP_S);
  } else p.value = value;
}

/** Applies the three saved volumes to the buses (a ramp of `BUS_RAMP_S`). */
export function applyBusVolumes(c: BusContext, b: Buses, s: Pick<PlayerSettings, "musicVolume" | "sfxVolume" | "ambienceVolume">): void {
  for (const bus of BUS_NAMES) setGain(c, b[bus], busGain(bus, s[BUS_VOLUME_KEY[bus]]));
}

/**
 * Builds master + the three buses on `c` (once per context: the shared one from `placeholderSfx`), set to the saved
 * volumes at once, and follows the settings. A second context (tests) replaces the first and its listener.
 */
export function createBuses(c: BusContext): Buses {
  if (current && currentCtx === c) return current;
  unsub?.();
  const master = c.createGain();
  master.gain.value = 1;
  master.connect(c.destination);
  const s = getSettings();
  const make = (bus: BusName): GainNode => {
    const g = c.createGain();
    g.gain.value = busGain(bus, s[BUS_VOLUME_KEY[bus]]); // the start value: no ramp from 0
    g.connect(master);
    return g;
  };
  current = { master, music: make("music"), sfx: make("sfx"), ambience: make("ambience"), limiter: null, out: null };
  currentCtx = c;
  const b = current;
  unsub = subscribeSettings((next) => applyBusVolumes(c, b, next));
  return current;
}

/**
 * Story 16.6: a limiter after the master, on the TV's page only: four players' sounds come out of one pair of speakers. In
 * play it does nothing (four guns at once peak at 0.65); blasts, roars and shots on one instant summed to twice what a speaker
 * can play. `knee` 0, so everything under the threshold passes unchanged.
 */
export const LIMITER = { thresholdDb: -3, ratio: 20, attackS: 0.002, releaseS: 0.1 } as const;
/** Undoes the gain a `DynamicsCompressorNode` adds by itself (Web Audio: (1 / what is left of a full-scale sample) ^ 0.6). */
export const LIMITER_MAKEUP = Math.pow(10, (0.6 * LIMITER.thresholdDb * (1 - 1 / LIMITER.ratio)) / 20);

export function limitMaster(c: BusContext & Pick<BaseAudioContext, "createDynamicsCompressor">, b: Buses): void {
  if (b.limiter) return;
  const l = c.createDynamicsCompressor();
  l.threshold.value = LIMITER.thresholdDb;
  l.knee.value = 0;
  l.ratio.value = LIMITER.ratio;
  l.attack.value = LIMITER.attackS;
  l.release.value = LIMITER.releaseS;
  const out = c.createGain();
  out.gain.value = LIMITER_MAKEUP;
  b.master.disconnect();
  b.master.connect(l);
  l.connect(out);
  out.connect(c.destination);
  b.limiter = l;
  b.out = out;
}

/** The buses once the shared context exists (after the first gesture), else null. */
export function getBuses(): Buses | null {
  return current;
}
