/**
 * Stories 4.6 / 4.7: placeholder ambience that follows the decay stage (GDD › Audio: "Ambience
 * follows decay: Evening = traffic, distant music … Panic = sirens, car alarms"). Architecture ›
 * Audio: its own bus (music, SFX, ambience).
 *
 * Three layers, so Epic 9 can swap in recorded loops without touching callers:
 *
 * 1. Pure choice + state (`ambienceLoopForStage`, `ambienceStep`): what to do this frame given the
 *    stage, whether audio is unlocked and whether the tab is hidden. Unit-tested.
 * 2. Pure synthesis (`synthAmbienceLoop`): a seamless mono loop as a Float32Array (procedural
 *    placeholder; Epic 9 replaces this with decoded files of the same ids).
 * 3. `AmbiencePlayer`: the WebAudio side. One looping source + gain per loop on an ambience bus;
 *    a stage change crossfades the two gains over `AMBIENCE_CROSSFADE_S` with WebAudio ramps.
 *
 * It reads `world.decay.stage` every frame (not only the `decay.stage_changed` event), so a late
 * join, a late Game scene or a tab that slept across a build start converges to the right loop.
 * Per frame: one context check and two integer compares; nothing is allocated after the first
 * start. It starts only once the shared AudioContext runs (after a user gesture: mobile autoplay).
 */
import { audioContextIfRunning } from "./placeholderSfx";
import { getBuses } from "./buses";
import { clipsSettled, getClip, loadClips } from "./clipLoader";

/**
 * Story 6.2 adds `ruins` (stage 4); Story 6.4 adds `collapse` and its ash-style twin without the rain bed (stage 5);
 * Story 9.8 adds `breakdown` (stage 3: heavy rain, crackling fire). Append-only.
 */
export const AMBIENCE_LOOPS = ["evening", "panic", "ruins", "collapse", "collapse_ash", "breakdown"] as const;
export type AmbienceLoopId = (typeof AMBIENCE_LOOPS)[number];

/** Story 4.7: seconds for one loop to hand over to the next on a stage change (or to fade in). */
export const AMBIENCE_CROSSFADE_S = 3;
/**
 * The ambience bus level at 100 % (Story 9.8: `buses.ts` › `BUS_BASE.ambience`, which applies the player's Ambience
 * volume). Kept here for the no-bus fallback (a context without the shared buses: tests).
 */
export const AMBIENCE_GAIN = 0.16;
/** Story 10.1 (B8): the Ambience volume setting (0–100) as a 0–1 factor (the bus multiplies `AMBIENCE_GAIN` by it). */
export function ambienceVolumeGain(volume: number): number {
  return Math.max(0, Math.min(100, volume)) / 100;
}
/** Seconds to duck the bus when the tab is hidden / back on wake. */
export const AMBIENCE_HIDE_FADE_S = 0.25;
/** Length of each placeholder loop and the rate it is synthesized at (WebAudio resamples). */
export const AMBIENCE_LOOP_S = 8;
export const AMBIENCE_SYNTH_RATE = 22050;

/**
 * Stage → loop. Story 9.8: stage 3 → its own `breakdown` loop (FR85). Story 6.2: stage 4 → `ruins` (wind, creaks,
 * distant falls). Story 6.4 (D9): stage 5 → `collapse` (near silence: low wind, rain, a distant growl), or
 * `collapse_ash` with the CO3 ash style (`collapseStyle` 2: no rain bed).
 */
export function ambienceLoopForStage(stage: number, collapseStyle = -1): AmbienceLoopId {
  if (stage <= 1) return "evening";
  if (stage === 2) return "panic";
  if (stage === 3) return "breakdown";
  if (stage === 4) return "ruins";
  return collapseStyle === ASH_STYLE ? "collapse_ash" : "collapse";
}
/** `COLLAPSE_STYLES` index of CO3 ash (shared `decay/collapse.ts`). */
const ASH_STYLE = 2;

export interface AmbienceState {
  /** The loop fading in or playing (null before the first start). */
  playing: AmbienceLoopId | null;
  /** The bus is ducked because the tab is hidden. */
  muted: boolean;
}

export function createAmbienceState(): AmbienceState {
  return { playing: null, muted: false };
}

/** What `ambienceStep` asks the player to do (string constants: no allocation). */
export type AmbienceAction = "none" | "start" | "crossfade" | "mute" | "unmute";

/**
 * The pure core: updates `s` and returns the one thing to do now. Nothing happens until audio is
 * unlocked. Hidden → mute (once); visible again → unmute (the next call then catches up with a
 * stage that changed meanwhile). First start = fade in from silence; a different loop = crossfade.
 */
export function ambienceStep(s: AmbienceState, stage: number, audioRunning: boolean, hidden: boolean, collapseStyle = -1): AmbienceAction {
  if (!audioRunning) return "none";
  if (hidden) {
    if (s.muted) return "none";
    s.muted = true;
    return "mute";
  }
  if (s.muted) {
    s.muted = false;
    return "unmute";
  }
  const want = ambienceLoopForStage(stage, collapseStyle);
  if (s.playing === null) {
    s.playing = want;
    return "start";
  }
  if (s.playing === want) return "none";
  s.playing = want;
  return "crossfade";
}

// ---- synthesis (pure) ----------------------------------------------------------------------------

/** Tiny LCG (deterministic noise, no Math.random). */
function lcg(seed: number): () => number {
  let x = seed >>> 0;
  return () => {
    x = (x * 1664525 + 1013904223) >>> 0;
    return (x / 4294967296) * 2 - 1;
  };
}

const TAU = Math.PI * 2;
const bump = (t: number, at: number, width: number): number => Math.exp(-(((t - at) / width) ** 2));

/** Evening: traffic rumble with three cars passing, distant muffled music (chords + a soft kick). */
function* evening(out: Float32Array, rate: number): Generator<void, void, void> {
  const n = out.length;
  const noise = lcg(7);
  let brown = 0;
  let hiss = 0;
  const chords = [
    [220, 261.63, 329.63], // Am
    [174.61, 220, 261.63], // F
    [196, 261.63, 329.63], // C
    [196, 246.94, 293.66], // G
  ];
  const chordS = AMBIENCE_LOOP_S / chords.length;
  const beatS = 0.5; // 120 bpm
  for (let i = 0; i < n; i++) {
    if (i % SYNTH_SLICE === SYNTH_SLICE - 1) yield;
    const t = i / rate;
    const w = noise();
    brown = brown * 0.995 + w * 0.05;
    hiss = hiss * 0.6 + w * 0.4;
    const cars = 0.35 + bump(t, 1.4, 0.8) + 0.8 * bump(t, 4.3, 0.6) + 0.9 * bump(t, 6.7, 0.9);
    let v = brown * 0.55 * cars + hiss * 0.025 * cars;
    const ci = Math.min(chords.length - 1, Math.floor(t / chordS));
    const ct = t - ci * chordS;
    const win = 0.5 - 0.5 * Math.cos((TAU * ct) / chordS); // 0 at each chord edge: seamless
    for (const f of chords[ci] as number[]) v += 0.03 * win * Math.sin(TAU * f * t);
    const bt = t % beatS;
    v += 0.12 * Math.exp(-bt / 0.09) * Math.sin(TAU * 55 * bt);
    out[i] = v;
  }
}

/** Panic: a wailing siren, a hi-lo siren further off, a car alarm beeping, low rumble. */
function* panic(out: Float32Array, rate: number): Generator<void, void, void> {
  const n = out.length;
  const noise = lcg(11);
  let brown = 0;
  let phA = 0;
  let phB = 0;
  let phC = 0;
  for (let i = 0; i < n; i++) {
    if (i % SYNTH_SLICE === SYNTH_SLICE - 1) yield;
    const t = i / rate;
    brown = brown * 0.996 + noise() * 0.04;
    // Wail: 600 → 1300 Hz and back every 4 s (two cycles per loop: periodic).
    const fA = 950 - 350 * Math.cos((TAU * t) / 4);
    phA += (TAU * fA) / rate;
    // Hi-lo: 650 / 870 Hz alternating each 0.5 s, swelling in and out over the loop.
    const fB = Math.floor(t / 0.5) % 2 === 0 ? 650 : 870;
    phB += (TAU * fB) / rate;
    const swellB = 0.5 - 0.5 * Math.cos((TAU * t) / AMBIENCE_LOOP_S);
    // Car alarm: 1.1 kHz square-ish beeps, 0.15 s on / 0.15 s off, from 0.6 s to 4.8 s.
    phC += (TAU * 1100) / rate;
    const beepOn = t > 0.6 && t < 4.8 && (t - 0.6) % 0.3 < 0.15 ? 1 : 0;
    const square = Math.sin(phC) + Math.sin(3 * phC) / 3 + Math.sin(5 * phC) / 5;
    out[i] = 0.1 * Math.sin(phA) + 0.05 * swellB * Math.sin(phB) + 0.045 * beepOn * square + brown * 0.35;
  }
}

/** Story 6.2 Ruins: wind (filtered noise, slow swell), wooden/metal creaks, two distant falls. */
function* ruins(out: Float32Array, rate: number): Generator<void, void, void> {
  const n = out.length;
  const noise = lcg(23);
  let wind = 0;
  let low = 0;
  let ph = 0;
  for (let i = 0; i < n; i++) {
    if (i % SYNTH_SLICE === SYNTH_SLICE - 1) yield;
    const t = i / rate;
    const w = noise();
    wind = wind * 0.985 + w * 0.06;
    low = low * 0.997 + w * 0.03;
    const swell = 0.6 + 0.4 * Math.sin((TAU * t) / AMBIENCE_LOOP_S);
    // creaks: short frequency sweeps
    const creak = bump(t, 2.1, 0.18) + 0.7 * bump(t, 5.6, 0.22);
    ph += (TAU * (180 + 120 * Math.sin(t * 9))) / rate;
    // distant falls: low thumps with a rubble tail
    const fall = bump(t, 3.4, 0.05) + 0.8 * bump(t, 6.9, 0.06);
    const tail = bump(t, 3.6, 0.3) + 0.8 * bump(t, 7.1, 0.3);
    out[i] = wind * 0.5 * swell + creak * 0.04 * Math.sin(ph) + fall * 0.5 * low * 8 + tail * 0.12 * w;
  }
}

/** Story 6.4 Collapse (D9): near silence — low wind, soft rain (none for `ash`), one distant growl per loop. */
function* collapse(out: Float32Array, rate: number, rain: boolean): Generator<void, void, void> {
  const n = out.length;
  const noise = lcg(31);
  let wind = 0;
  let hiss = 0;
  let ph = 0;
  for (let i = 0; i < n; i++) {
    if (i % SYNTH_SLICE === SYNTH_SLICE - 1) yield;
    const t = i / rate;
    const w = noise();
    wind = wind * 0.992 + w * 0.03;
    hiss = hiss * 0.3 + w * 0.7;
    const g = bump(t, 4.8, 0.45);
    ph += (TAU * (62 + 10 * Math.sin(t * 3))) / rate;
    const growl = g * (Math.sin(ph) + 0.4 * Math.sin(2.03 * ph)) * (0.7 + 0.3 * w);
    out[i] = wind * 0.35 + (rain ? hiss * 0.03 : 0) + growl * 0.09;
  }
}

/** Story 9.8 Breakdown (the fallback when its recording is missing): heavy rain, a burning car's roar and crackle, a far siren. */
function* breakdown(out: Float32Array, rate: number): Generator<void, void, void> {
  const n = out.length;
  const noise = lcg(41);
  let rainHp = 0;
  let prev = 0;
  let roar = 0;
  let crackle = 0;
  let ph = 0;
  for (let i = 0; i < n; i++) {
    if (i % SYNTH_SLICE === SYNTH_SLICE - 1) yield;
    const t = i / rate;
    const w = noise();
    rainHp = 0.7 * (rainHp + w - prev); // a one-pole high-pass: the rain's hiss
    prev = w;
    roar = roar * 0.996 + w * 0.04; // the fire's low roar
    const pop = noise();
    if (pop > 0.9985) crackle = 0.6 + 0.4 * noise(); // a crackle every few ms on average
    crackle *= 0.985;
    const fA = 900 - 250 * Math.cos((TAU * t) / 4); // a far wailing siren, two cycles per loop
    ph += (TAU * fA) / rate;
    out[i] = rainHp * 0.22 + roar * 0.5 * (0.8 + 0.2 * Math.sin((TAU * t) / AMBIENCE_LOOP_S)) + crackle * w * 0.35 + 0.025 * Math.sin(ph);
  }
}

/** Counts loops synthesized (tests: the game synthesizes each loop once per page, whatever the runs). */
export const ambienceSynthStats = { loops: 0 };

/** Samples synthesized between two yields (~0.4 s of audio: a few ms on a phone). */
const SYNTH_SLICE = 8192;

/**
 * The loop `id` as a seamless mono buffer of `AMBIENCE_LOOP_S` at `rate`, step by step: the
 * generator yields every `SYNTH_SLICE` samples (so idle time can spread the work over frames) and
 * returns the buffer. Synthesized a little longer, then the tail crossfaded into the head (no click
 * at the loop point), normalized to a 0.9 peak.
 */
export function* synthAmbienceSteps(id: AmbienceLoopId, rate = AMBIENCE_SYNTH_RATE): Generator<void, Float32Array, void> {
  const n = Math.round(AMBIENCE_LOOP_S * rate);
  const fade = Math.round(0.25 * rate);
  const raw = new Float32Array(n + fade);
  if (id === "evening") yield* evening(raw, rate);
  else if (id === "panic") yield* panic(raw, rate);
  else if (id === "ruins") yield* ruins(raw, rate);
  else if (id === "breakdown") yield* breakdown(raw, rate);
  else yield* collapse(raw, rate, id === "collapse");
  const out = new Float32Array(n);
  let peak = 0;
  for (let i = 0; i < n; i++) {
    let v = raw[i] as number;
    if (i < fade) {
      const k = i / fade;
      v = v * k + (raw[n + i] as number) * (1 - k);
    }
    out[i] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  const scale = peak > 0 ? 0.9 / peak : 0;
  for (let i = 0; i < n; i++) out[i] = (out[i] as number) * scale;
  ambienceSynthStats.loops++;
  return out;
}

/** The whole loop at once (pure; tests). The game uses the cached, idle-time data (`prewarmAmbience`). */
export function synthAmbienceLoop(id: AmbienceLoopId, rate = AMBIENCE_SYNTH_RATE): Float32Array {
  const it = synthAmbienceSteps(id, rate);
  for (;;) {
    const r = it.next();
    if (r.done) return r.value;
  }
}

// ---- the loop data, synthesized once per page in idle time ----------------------------------------

/** Review M: the synthesized loops, kept for the page's lifetime (every run, every restart reuses them). */
const loopData = new Map<AmbienceLoopId, Float32Array>();
let pending: { id: AmbienceLoopId; it: Generator<void, Float32Array, void> } | null = null;
let prewarmScheduled = false;

/** The cached data of `id`, or null while it is still being synthesized. */
export function ambienceLoopData(id: AmbienceLoopId): Float32Array | null {
  return loopData.get(id) ?? null;
}

export function ambienceLoopsReady(): boolean {
  return loopData.size === AMBIENCE_LOOPS.length;
}

/**
 * Runs synthesis slices until `hasTime()` says stop or every loop is done; returns whether all are
 * ready. Pure of timers: `prewarmAmbience` drives it from idle callbacks; tests call it directly.
 */
export function ambienceSynthWork(hasTime: () => boolean): boolean {
  while (!ambienceLoopsReady()) {
    if (pending === null) {
      const id = AMBIENCE_LOOPS.find((l) => !loopData.has(l)) as AmbienceLoopId;
      pending = { id, it: synthAmbienceSteps(id) };
    }
    const r = pending.it.next();
    if (r.done) {
      loopData.set(pending.id, r.value);
      pending = null;
    }
    if (!hasTime()) break;
  }
  return ambienceLoopsReady();
}

type IdleDeadline = { timeRemaining(): number };
type IdleScheduler = (cb: (d: IdleDeadline) => void) => void;
const IDLE_FALLBACK_MS = 8;
const defaultIdle: IdleScheduler = (cb) => {
  const ric = (globalThis as { requestIdleCallback?: (cb: (d: IdleDeadline) => void, o?: { timeout: number }) => number }).requestIdleCallback;
  if (ric) ric(cb, { timeout: 1000 });
  else setTimeout(() => {
    const t0 = Date.now();
    cb({ timeRemaining: () => IDLE_FALLBACK_MS - (Date.now() - t0) });
  }, 0);
};

/**
 * Review M: synthesizes the loops in idle time, a slice at a time (start screen / lobby; the Boot
 * scene calls it), once per page. Idempotent. The player waits for the data instead of synthesizing
 * on the main thread at the first tap.
 */
export function prewarmAmbience(idle: IdleScheduler = defaultIdle): void {
  if (prewarmScheduled || ambienceLoopsReady()) return;
  prewarmScheduled = true;
  const tick = (d: IdleDeadline): void => {
    if (ambienceSynthWork(() => d.timeRemaining() > 2)) return;
    idle(tick);
  };
  idle(tick);
}

// ---- the recordings (Story 9.8, R1) -------------------------------------------------------------

/**
 * Story 9.8 (R1, docs/audio/audio-decisions.md): each loop as the picked CC0 recordings, layered and filtered as on the
 * R1 page (`docs/audio/proposals/src/r1sounds.ts` › `STAGE_PARTS`): [clip id, gain] parts through a low-pass that darkens
 * as the city decays.
 */
export const AMBIENCE_CLIP_PARTS: Readonly<Record<AmbienceLoopId, { readonly parts: readonly (readonly [string, number])[]; readonly lowpassHz: number }>> = {
  evening: { parts: [["amb_evening", 1]], lowpassHz: 9000 },
  panic: { parts: [["amb_panic", 1], ["amb_evening", 0.3]], lowpassHz: 7000 },
  breakdown: { parts: [["amb_breakdown", 1], ["amb_panic", 0.25]], lowpassHz: 6000 },
  ruins: { parts: [["amb_ruins", 1]], lowpassHz: 4500 },
  collapse: { parts: [["amb_collapse", 1]], lowpassHz: 3000 },
  collapse_ash: { parts: [["amb_embers", 0.8], ["amb_collapse", 0.6]], lowpassHz: 3500 },
};
export const RAIN_BEDS = ["drizzle", "heavy"] as const;
export type RainBed = (typeof RAIN_BEDS)[number];
/** The rain bed recordings and their gains (R1 page). */
export const RAIN_CLIPS: Readonly<Record<RainBed, readonly [string, number]>> = { drizzle: ["rain_drizzle", 0.3], heavy: ["rain_heavy", 0.55] };
/** Story 9.8 (AC 5): drizzle from stage 1, heavy rain from stage 3, none for the ash style. */
export function rainForLoop(loop: AmbienceLoopId): RainBed | null {
  if (loop === "evening" || loop === "panic") return "drizzle";
  if (loop === "collapse_ash") return null;
  return "heavy";
}
/**
 * The recordings are normalized to −20 dB RMS; the R1 page played them at 0.56 × an ambience bus of 0.6 (≈ 0.34). The
 * game's ambience bus is 0.16, so the clip voices get ×2.1 to sound as on the page (cosmetic mix).
 */
export const AMBIENCE_CLIP_GAIN = 2.1;
/** Every clip the ambience uses (asked for once, after the game starts). */
export const AMBIENCE_CLIP_IDS: readonly string[] = [
  ...new Set([...Object.values(AMBIENCE_CLIP_PARTS).flatMap((v) => v.parts.map((p) => p[0])), ...RAIN_BEDS.map((r) => RAIN_CLIPS[r][0])]),
];

// ---- WebAudio player -----------------------------------------------------------------------------

/** The slice of the WebAudio API the player uses (a fake in tests). */
export type AmbienceContext = Pick<AudioContext, "currentTime" | "destination" | "createGain" | "createBuffer" | "createBufferSource" | "createBiquadFilter">;

interface Voice {
  readonly gain: GainNode;
  readonly sources: AudioBufferSourceNode[];
  readonly extra: AudioNode[];
}

function rampTo(g: GainNode, value: number, now: number, durS: number): void {
  const p = g.gain;
  p.cancelScheduledValues(now);
  p.setValueAtTime(p.value, now);
  p.linearRampToValueAtTime(value, now + durS);
}

/** What the player asks the clip loader (fakes in tests). */
export interface AmbienceClips {
  /** Starts loading (once; called when a context first runs). */
  load(c: AmbienceContext): void;
  /** Every ambience clip has settled (loaded or failed). Called per frame: no allocation. */
  settled(): boolean;
  get(id: string): { buffer: AudioBuffer; loopStart: number; loopEnd: number } | null;
}
const defaultClips: AmbienceClips = {
  load: (c) => void loadClips(c as unknown as BaseAudioContext, AMBIENCE_CLIP_IDS),
  settled: () => clipsSettled(AMBIENCE_CLIP_IDS),
  get: getClip,
};

/**
 * Plays the ambience for the stage it is given each frame. `getContext` defaults to the shared SFX context (unlocked by
 * the HUD's first touch/click); `getHidden` to `document.hidden`, and a `visibilitychange` listener ducks the output at
 * once (rendering stops while hidden, so `update` would not run). `getBus` is Story 9.8's ambience bus (it applies the
 * player's Ambience volume). `dispose()` stops everything (scene shutdown).
 *
 * Story 9.8: two sets of voices on one duck node. The procedural loops (`synthAmbienceSteps`, prewarmed) start first and
 * stay the fallback; once the recordings have settled, the clip voices are built once (stage loops + the two rain beds)
 * and the player crossfades onto them over `AMBIENCE_CROSSFADE_S`. A loop whose recordings failed keeps its procedural
 * voice; a failed rain bed is simply absent. Per frame: the pure step, one settled check, integer compares.
 */
export class AmbiencePlayer {
  private readonly state = createAmbienceState();
  private ctx: AmbienceContext | null = null;
  /** The hide/show duck (0 / `duckOn`), into the ambience bus. */
  private bus: GainNode | null = null;
  private duckOn = 1;
  private readonly voices = new Map<AmbienceLoopId, Voice>();
  /** Story 9.8: the recordings' voices, built once when the clips settle. */
  private readonly clipVoices = new Map<AmbienceLoopId, Voice>();
  private readonly rainVoices = new Map<RainBed, Voice>();
  private clipsBuilt = false;
  private loadAsked = false;
  private lastStage = 1;
  private lastStyle = -1;
  private readonly onVisibility = (): void => this.update(this.lastStage, this.lastStyle);
  /** Counts WebAudio node creations (tests: nothing per frame). */
  nodesCreated = 0;

  constructor(
    private readonly getContext: () => AmbienceContext | null = audioContextIfRunning,
    private readonly getHidden: () => boolean = () => typeof document !== "undefined" && document.hidden,
    private readonly doc: Pick<Document, "addEventListener" | "removeEventListener"> | null = typeof document !== "undefined" ? document : null,
    private readonly clips: AmbienceClips = defaultClips,
    private readonly getBus: () => AudioNode | null = () => getBuses()?.ambience ?? null,
  ) {
    this.doc?.addEventListener("visibilitychange", this.onVisibility);
  }

  /** The loop that is playing or fading in (tests, browser checks). */
  get playing(): AmbienceLoopId | null {
    return this.state.playing;
  }

  /** True once the recordings play (tests, browser checks). */
  get onRecordings(): boolean {
    return this.clipsBuilt && this.clipVoices.size > 0;
  }

  /** Once per frame: the decay stage and (Story 6.4) the Collapse style (`collapseStyleAt`, −1 below stage 5). */
  update(stage: number, collapseStyle = -1): void {
    this.lastStage = stage;
    this.lastStyle = collapseStyle;
    const c = this.ctx ?? this.getContext();
    // Review M: the loops are synthesized in idle time (`prewarmAmbience`), never here; until they
    // are ready the ambience simply waits (like before the first gesture).
    const ready = ambienceLoopsReady();
    if (!ready && c !== null) prewarmAmbience();
    if (c !== null && !this.loadAsked) {
      this.loadAsked = true;
      this.clips.load(c); // Story 9.8: the recordings load after the game starts (never in the first-load budget)
    }
    let action = ambienceStep(this.state, stage, c !== null && ready, this.getHidden(), collapseStyle);
    // Story 9.8: the recordings arrived after the procedural loops started: move onto them once (a crossfade).
    if (action === "none" && this.ctx !== null && !this.clipsBuilt && !this.state.muted && this.state.playing !== null && this.clips.settled()) {
      this.buildClips(this.ctx);
      action = "crossfade";
    }
    if (action === "none" || c === null) return;
    if (this.ctx === null) this.build(c);
    const now = c.currentTime;
    const bus = this.bus as GainNode;
    switch (action) {
      case "mute":
        rampTo(bus, 0, now, AMBIENCE_HIDE_FADE_S);
        return;
      case "unmute":
        rampTo(bus, this.duckOn, now, AMBIENCE_HIDE_FADE_S);
        return;
      default:
        this.fadeTo(now);
    }
  }

  /** Start (fade in from silence) or crossfade: the wanted loop's voice (recording, else procedural) and rain bed up, every other one down. */
  private fadeTo(now: number): void {
    const want = this.state.playing;
    const clip = want !== null ? this.clipVoices.get(want) : undefined;
    for (const [id, v] of this.voices) rampTo(v.gain, id === want && clip === undefined ? 1 : 0, now, AMBIENCE_CROSSFADE_S);
    for (const [id, v] of this.clipVoices) rampTo(v.gain, id === want ? 1 : 0, now, AMBIENCE_CROSSFADE_S);
    // a recorded rain bed only under a recorded loop: the procedural loops (breakdown, collapse) carry their own rain (review L1)
    const rain = want !== null && clip !== undefined ? rainForLoop(want) : null;
    for (const [bed, v] of this.rainVoices) rampTo(v.gain, bed === rain ? 1 : 0, now, AMBIENCE_CROSSFADE_S);
  }

  private build(c: AmbienceContext): void {
    this.ctx = c;
    const bus = c.createGain();
    const out = this.getBus();
    // Story 9.8: the ambience bus applies the level and the player's volume; without it (tests), the old level.
    this.duckOn = out ? 1 : AMBIENCE_GAIN;
    bus.gain.value = this.duckOn;
    bus.connect(out ?? c.destination);
    this.bus = bus;
    this.nodesCreated++;
    for (const id of AMBIENCE_LOOPS) {
      const data = ambienceLoopData(id) as Float32Array; // cached once per page (review M)
      const buf = c.createBuffer(1, data.length, AMBIENCE_SYNTH_RATE);
      buf.getChannelData(0).set(data);
      const source = c.createBufferSource();
      source.buffer = buf;
      source.loop = true;
      const gain = c.createGain();
      gain.gain.value = 0;
      source.connect(gain).connect(bus);
      source.start();
      this.voices.set(id, { gain, sources: [source], extra: [] });
      this.nodesCreated += 2;
    }
    if (this.clips.settled()) this.buildClips(c); // the recordings were already there (a second run, a restart)
  }

  /** Story 9.8: the clip voices, once: each loop whose recordings all loaded, and each loaded rain bed. */
  private buildClips(c: AmbienceContext): void {
    this.clipsBuilt = true;
    const bus = this.bus as GainNode;
    const looping = (src: { buffer: AudioBuffer; loopStart: number; loopEnd: number }, into: AudioNode): AudioBufferSourceNode => {
      const s = c.createBufferSource();
      s.buffer = src.buffer;
      s.loop = true;
      s.loopStart = src.loopStart;
      s.loopEnd = src.loopEnd;
      s.connect(into);
      s.start(0, src.loopStart);
      this.nodesCreated++;
      return s;
    };
    for (const id of AMBIENCE_LOOPS) {
      const spec = AMBIENCE_CLIP_PARTS[id];
      const loaded = spec.parts.map(([clip]) => this.clips.get(clip));
      if (loaded.some((x) => x === null)) continue; // a recording failed: this loop keeps its procedural voice
      const gain = c.createGain();
      gain.gain.value = 0;
      gain.connect(bus);
      const lp = c.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = spec.lowpassHz;
      lp.connect(gain);
      const extra: AudioNode[] = [lp];
      const sources = spec.parts.map(([, partGain], i) => {
        const pg = c.createGain();
        pg.gain.value = partGain * AMBIENCE_CLIP_GAIN;
        pg.connect(lp);
        extra.push(pg);
        this.nodesCreated++;
        return looping(loaded[i] as { buffer: AudioBuffer; loopStart: number; loopEnd: number }, pg);
      });
      this.nodesCreated += 2;
      this.clipVoices.set(id, { gain, sources, extra });
    }
    for (const bed of RAIN_BEDS) {
      const [clip, bedGain] = RAIN_CLIPS[bed];
      const src = this.clips.get(clip);
      if (!src) continue; // a failed rain bed is simply absent
      const gain = c.createGain();
      gain.gain.value = 0;
      gain.connect(bus);
      const pg = c.createGain();
      pg.gain.value = bedGain * AMBIENCE_CLIP_GAIN;
      pg.connect(gain);
      this.nodesCreated += 2;
      this.rainVoices.set(bed, { gain, sources: [looping(src, pg)], extra: [pg] });
    }
  }

  /** Review L: stops the sources and disconnects every node (scene shutdown, restart). */
  dispose(): void {
    this.doc?.removeEventListener("visibilitychange", this.onVisibility);
    for (const set of [this.voices, this.clipVoices, this.rainVoices] as Map<unknown, Voice>[]) {
      for (const v of set.values()) {
        for (const s of v.sources) {
          s.stop();
          s.disconnect();
        }
        for (const n of v.extra) n.disconnect();
        v.gain.disconnect();
      }
      set.clear();
    }
    this.bus?.disconnect();
    this.ctx = null;
    this.bus = null;
    this.clipsBuilt = false;
    this.state.playing = null;
    this.state.muted = false;
  }
}
