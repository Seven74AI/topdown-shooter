import type { ObjectiveKind } from "@topdown/shared";
import type { ObjectiveCode } from "../render/objectivePlan";
import type { ObjectiveShown } from "../render/ObjectiveView";
import { getBuses } from "./buses";
import { getClip } from "./clipLoader";
import { OBJECTIVE_WORK, WORK_CLIPS, type WorkClip } from "./objectiveWorkSpec";
import { audioContextIfRunning, playSfxAt, type SfxName } from "./placeholderSfx";
import { placedOutput, type PlacedOutput } from "./recordedSfx";

/**
 * Epic 14 (designer picks 2026-12-24): the sound of somebody working at a side objective, as the proposal page plays it
 * (`docs/audio/proposals/epic-14/src/page.js › JOBS`). Everything comes from the objective's record as the view reads it
 * (`ObjectiveReader`: solo, online, a late join and a reconnect alike), so the sound has no clock of its own: it rises with the
 * progress, and a phone that joins at two thirds hears two thirds.
 *
 * - Held: it plays. Paused: nothing moves on; the Generator sinks to a low idle, the Radio to a faint hiss, the Truck is
 *   silent (what the page did). Not touched yet, finished, leaving, or `live` false (a solo pause, a hidden tab, my link down, the
 *   run over): it stops.
 * - Finished while I was there: the prop's own ending, once (`objective_done_*`).
 * - On the SFX bus, volume and pan from the listener as every zombie. One voice of its own; recordings only.
 */

/** The levels follow the job this often (s of audio time); nothing here runs per sample or allocates per frame. */
const STEP_S = 0.08;
/** A level is re-aimed only past this relative change. */
const AIM_STEP = 0.01;
/** The whole sound fades with this time constant when it stops, and its sources end this much later (s). */
const STOP_TAU_S = 0.06;
const STOP_AFTER_S = 0.4;
/** A coil that came on longer ago than this (s of work) made its clunk before I was here. */
const LATE_COIL_S = 1;
/** An ending older than this (s: a tab that slept) stays silent. */
const DONE_LATE_S = 0.6;
/** One Morse unit (s of work); the word is DROP: 1 = tone. */
const MORSE_UNIT_S = 0.08;
const MORSE = [1, 1, 1, 0, 1, 0, 1, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0] as const;
const COILS = 3;
const COIL_RATES = [1, 1.5, 2] as const;
const COIL_LEVELS = [1.3, 0.75, 0.6] as const;

export const KIND_OF: Readonly<Record<ObjectiveCode, ObjectiveKind>> = { "GN-E": "generator", "AT-A": "truck", "AT-B": "truck", "RD-A": "radio", "RD-B": "radio" };
const DONE_CUE: Readonly<Record<ObjectiveKind, SfxName>> = { generator: "objective_done_generator", truck: "objective_done_truck", radio: "objective_done_radio" };

/** One audio parameter, re-aimed only when its goal really changes. */
class Aim {
  private goal = Number.NaN;
  constructor(private readonly p: AudioParam) {}
  to(v: number, t: number, tau: number): void {
    if (v === this.goal || (v !== 0 && this.goal !== 0 && Math.abs(v - this.goal) < AIM_STEP * Math.abs(this.goal))) return;
    this.goal = v;
    this.p.setTargetAtTime(v, t, tau);
  }
}

/** A running working sound: its nodes, and `step` = the page's step for `p` 0…1 of a job of `holdS` s. */
abstract class WorkVoice {
  protected readonly out: GainNode;
  private readonly placed: PlacedOutput;
  private readonly sources: AudioScheduledSourceNode[] = [];
  private nextStep = 0;

  constructor(
    protected readonly c: BaseAudioContext,
    bus: AudioNode,
    x: number,
    y: number,
  ) {
    this.placed = placedOutput(c, bus, x, y);
    this.out = c.createGain();
    this.out.connect(this.placed.input);
  }

  update(p: number, holdS: number, on: boolean, x: number, y: number): void {
    this.placed.move(x, y);
    const t = this.c.currentTime;
    this.frame(t, p, p * holdS, on);
    if (t < this.nextStep) return;
    this.nextStep = t + STEP_S;
    this.step(t, p, on);
  }

  stop(): void {
    const t = this.c.currentTime;
    this.out.gain.setTargetAtTime(0, t, STOP_TAU_S);
    const first = this.sources[0];
    if (first) {
      first.onended = () => {
        this.out.disconnect();
        this.placed.drop();
      };
    }
    for (const s of this.sources) s.stop(t + STOP_AFTER_S);
  }

  /** What must be on time (each frame), and the slow levels (every `STEP_S`). `heldS`: seconds worked so far. */
  protected abstract frame(t: number, p: number, heldS: number, on: boolean): void;
  protected abstract step(t: number, p: number, on: boolean): void;

  protected gain(to: AudioNode, v = 0): GainNode {
    const g = this.c.createGain();
    g.gain.value = v;
    g.connect(to);
    return g;
  }
  protected keep<T extends AudioScheduledSourceNode>(s: T): T {
    this.sources.push(s);
    return s;
  }
  protected loop(w: WorkClip, to: AudioNode, rate = 1): AudioBufferSourceNode {
    const L = getClip(w.clip);
    const s = this.keep(this.c.createBufferSource());
    if (L) {
      s.buffer = L.buffer;
      s.loop = true;
      s.loopStart = L.loopStart;
      s.loopEnd = L.loopEnd;
    }
    s.playbackRate.value = rate;
    s.connect(to);
    s.start(this.c.currentTime, L?.loopStart ?? 0);
    return s;
  }
  protected shot(w: WorkClip, t: number, rate: number, gain: number): void {
    const L = getClip(w.clip);
    if (!L) return;
    const s = this.c.createBufferSource();
    s.buffer = L.buffer;
    s.playbackRate.value = rate;
    s.connect(this.gain(this.out, w.gain * gain));
    s.start(t, L.loopStart);
  }
}

/** OG-A: a hum, and for each coil that lights a heavy switch and a higher hum. */
class GeneratorVoice extends WorkVoice {
  private readonly tone: Aim;
  private readonly levels: Aim[] = [];
  private readonly rates: Aim[] = [];
  private coils = -1;

  constructor(c: BaseAudioContext, bus: AudioNode, x: number, y: number) {
    super(c, bus, x, y);
    const f = c.createBiquadFilter();
    f.type = "lowpass";
    f.connect(this.out);
    this.tone = new Aim(f.frequency);
    for (const r of COIL_RATES) {
      const g = this.gain(f);
      this.levels.push(new Aim(g.gain));
      this.rates.push(new Aim(this.loop(OBJECTIVE_WORK.generator.hum, g, r * OBJECTIVE_WORK.generator.spin.from).playbackRate));
    }
  }

  protected frame(t: number, p: number, heldS: number, on: boolean): void {
    if (this.coils < 0) {
      this.coils = 0;
      const late = heldS > 0 ? (LATE_COIL_S * p * COILS) / heldS : 0;
      while (this.coils < COILS && p * COILS > this.coils + late) this.coils++;
    }
    while (on && this.coils < COILS && p * COILS >= this.coils) this.shot(OBJECTIVE_WORK.generator.coil, t, 0.9 + this.coils++ * 0.12, 1);
  }
  protected step(t: number, p: number, on: boolean): void {
    const { hum, spin } = OBJECTIVE_WORK.generator;
    this.tone.to((on ? 500 : 260) + 2300 * p, t, 0.15);
    const k = spin.from + (spin.to - spin.from) * p;
    for (let i = 0; i < COILS; i++) {
      const lit = p * COILS >= i ? (COIL_LEVELS[i] as number) + 0.25 * p : 0;
      (this.levels[i] as Aim).to(hum.gain * lit * (on ? 1 : 0.35), t, on ? 0.12 : 0.2);
      (this.rates[i] as Aim).to((COIL_RATES[i] as number) * k, t, 0.15);
    }
  }
}

/** OT-A: the tarp is pulled back and crates knock down, faster and faster. */
class TruckVoice extends WorkVoice {
  private readonly rustle: Aim;
  private nextS = 0.1;
  private n = 0;
  private seed = 5;

  constructor(c: BaseAudioContext, bus: AudioNode, x: number, y: number) {
    super(c, bus, x, y);
    const g = this.gain(this.out);
    this.rustle = new Aim(g.gain);
    this.loop(OBJECTIVE_WORK.truck.rustle, g);
  }

  protected frame(t: number, p: number, heldS: number, on: boolean): void {
    if (!on || heldS < this.nextS) return;
    const { tarps, crates } = OBJECTIVE_WORK.truck;
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    const i = this.n++;
    const w = i % 3 === 0 ? tarps[(i / 3) % tarps.length] : crates[(i % 7) % crates.length];
    this.shot(w as WorkClip, t, 0.88 + 0.3 * p + (this.seed / 4294967296) * 0.06, 0.62 + 0.5 * p);
    this.nextS = heldS + 1.75 - 0.95 * p;
  }
  protected step(t: number, p: number, on: boolean): void {
    this.rustle.to(on ? OBJECTIVE_WORK.truck.rustle.gain * (0.7 + 0.5 * p) : 0, t, 0.12);
  }
}

/** OR-A: static that clears while a Morse signal comes up out of it. */
class RadioVoice extends WorkVoice {
  private readonly tone: Aim;
  private readonly hiss: Aim;
  private readonly morse: Aim;

  constructor(c: BaseAudioContext, bus: AudioNode, x: number, y: number) {
    super(c, bus, x, y);
    const f = c.createBiquadFilter();
    f.type = "lowpass";
    const v = this.gain(this.out);
    f.connect(v);
    this.loop(OBJECTIVE_WORK.radio.static, f);
    const m = this.gain(this.out);
    const o = this.keep(c.createOscillator());
    o.frequency.value = OBJECTIVE_WORK.radio.morse.hz;
    o.connect(m);
    o.start(c.currentTime);
    this.tone = new Aim(f.frequency);
    this.hiss = new Aim(v.gain);
    this.morse = new Aim(m.gain);
  }

  protected frame(t: number, p: number, heldS: number, on: boolean): void {
    const { from, add } = OBJECTIVE_WORK.radio.morse;
    const key = on && MORSE[Math.floor(heldS / MORSE_UNIT_S + 0.01) % MORSE.length] === 1;
    this.morse.to(key ? from + add * p : 0, t, 0.005);
  }
  protected step(t: number, p: number, on: boolean): void {
    this.tone.to(5200 - 3600 * p, t, 0.15);
    this.hiss.to(OBJECTIVE_WORK.radio.static.gain * (on ? 0.95 - 0.6 * p : 0.3), t, 0.15);
  }
}

const VOICES = { generator: GeneratorVoice, truck: TruckVoice, radio: RadioVoice } as const;

/** Starts a prop's working sound at (x, y); null while audio isn't running or a clip isn't loaded (asked again next frame). */
export function startWork(kind: ObjectiveKind, x: number, y: number): WorkVoice | null {
  const c = audioContextIfRunning();
  const bus = getBuses()?.sfx;
  if (!c || !bus) return null;
  const need = WORK_CLIPS[kind];
  for (let i = 0; i < need.length; i++) if (getClip(need[i] as string) === null) return null;
  return new VOICES[kind](c, bus, x, y);
}

/** The side objective's sound: `update` once per frame with what the view shows. */
export class ObjectiveSound {
  private voice: WorkVoice | null = null;
  private id = -1;
  /** It stood here unfinished the last time I looked: its ending may sound. */
  private unfinished = false;

  update(s: ObjectiveShown | null, live: boolean): void {
    if (s === null || s.id !== this.id) {
      this.stop();
      this.id = s?.id ?? -1;
      this.unfinished = false;
      if (s === null) return;
    }
    const kind = KIND_OF[s.code];
    if (s.doneS >= 0) {
      this.stop();
      if (this.unfinished && live && s.doneS <= DONE_LATE_S) playSfxAt(DONE_CUE[kind], s.x, s.y);
      this.unfinished = false;
      return;
    }
    this.unfinished = true;
    if (!live || s.leaveS >= 0 || (!s.held && s.progress <= 0)) {
      this.stop();
      return;
    }
    this.voice ??= startWork(kind, s.x, s.y);
    this.voice?.update(s.progress, s.holdS, s.held, s.x, s.y);
  }

  /** Also the scene's end. */
  stop(): void {
    this.voice?.stop();
    this.voice = null;
  }
  get playing(): boolean {
    return this.voice !== null;
  }
}
