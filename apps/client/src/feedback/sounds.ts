/**
 * Story 10.13: the feedback page's sounds and music, played by the game's own audio code (the same cues, recordings,
 * buses and music engine as in a run), so a friend judges exactly what the game plays. Nothing plays before a tap: the
 * first tap unlocks the shared AudioContext (`unlockAudio`, the iOS rule) and loads the recordings once (≈ 100 small
 * MP3s, only on this page); the iPhone's silent switch mutes it as it mutes the game (Web Audio).
 */
import { AMBIENCE_CLIP_GAIN, AMBIENCE_CLIP_IDS, AMBIENCE_CLIP_PARTS, AMBIENCE_LOOPS, RAIN_BEDS, RAIN_CLIPS, type AmbienceLoopId, type RainBed } from "../audio/ambience";
import { getBuses } from "../audio/buses";
import { getClip, loadClips } from "../audio/clipLoader";
import { objectiveDoneSound, startWork } from "../audio/objectiveWork";
import { MUSIC_CLIP_IDS, MusicEngine, type MusicTrack } from "../audio/music";
import {
  SFX_NAMES,
  audioContextIfRunning,
  playSfx,
  playWeaponReload,
  startCarAlarmLoop,
  startChainsawRev,
  startFlameLoop,
  startLinemanLoop,
  startGrabberLoop,
  startLooterLoop,
  startStalkerLoop,
  startBossLoop,
  stopBossLoop,
  stopCarAlarmLoop,
  stopChainsawRev,
  stopFlameLoop,
  stopWeaponReload,
  unlockAudio,
  type SfxName,
} from "../audio/placeholderSfx";
import { CUES, RECORDED_CLIP_IDS } from "../audio/recordedSfx";
import { humanize, type SectionKey } from "./catalog";

/** One playable item. `play` starts it and returns a stop function (called by the next play, or by Stop). */
export interface SoundItem {
  readonly id: string;
  readonly section: Extract<SectionKey, "sounds" | "music">;
  readonly title: string;
  /** How long it plays before stopping by itself (seconds; one-shot cues stop on their own). */
  readonly seconds: number;
  readonly play: () => () => void;
}

/** A loop or a track plays this long on the page. */
export const LOOP_PLAY_S = 6;
export const MUSIC_PLAY_S = 22;
/** Telegraph cues (the Behemoth's warnings, the Brute's windup) last this long here. */
const TELEGRAPH_S = 1.6;
const RELOAD_S = 2.2;
const RELOAD_ROUNDS = 3;

const NOOP = (): void => {};

/** `weapon_pistol_fire` → `Pistol fire`; `boss_slam` → `Behemoth: slam`. */
export function soundTitle(name: string): string {
  const rules: readonly [RegExp, string][] = [
    [/^weapon_/, ""],
    [/^reload_/, "Reload: "],
    [/^zombie_/, ""],
    [/^boss_/, "Behemoth: "],
    [/^fx_/, ""],
    [/^event_/, "Event: "],
    [/^building_/, "Building: "],
    [/^ui_/, "Build menu: "],
    [/^player_/, ""],
    [/^loot_/, "Loot: "],
    [/^turret_/, "Turret: "],
    [/^objective_/, "Side objective: "],
  ];
  for (const [re, prefix] of rules) {
    if (!re.test(name)) continue;
    const rest = humanize(name.replace(re, ""));
    return prefix ? `${prefix}${rest.charAt(0).toLowerCase()}${rest.slice(1)}` : rest;
  }
  return humanize(name);
}

/** A cue that lasts its telegraph: the caller's `durS`. */
const LONG_CUES: ReadonlySet<string> = new Set(["boss_rumble", "boss_slam_telegraph", "boss_charge_scrape", "boss_throw_lift", "zombie_brute_windup"]);

function after(seconds: number, stop: () => void): () => void {
  const t = setTimeout(stop, seconds * 1000);
  return () => {
    clearTimeout(t);
    stop();
  };
}

/** A loop of the ambience (its recordings mixed as the game does, through its low-pass), on the ambience bus. */
function playAmbience(parts: readonly (readonly [string, number])[], lowpassHz: number): () => void {
  const c = audioContextIfRunning();
  const bus = getBuses()?.ambience;
  if (!c || !bus) return NOOP;
  const out = c.createGain();
  const t = c.currentTime;
  out.gain.setValueAtTime(0.0001, t);
  out.gain.exponentialRampToValueAtTime(AMBIENCE_CLIP_GAIN, t + 0.4);
  const lp = c.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = lowpassHz;
  lp.connect(out).connect(bus);
  const srcs: AudioBufferSourceNode[] = [];
  for (const [id, gain] of parts) {
    const clip = getClip(id);
    if (!clip) continue;
    const s = c.createBufferSource();
    s.buffer = clip.buffer;
    s.loop = true;
    s.loopStart = clip.loopStart;
    s.loopEnd = clip.loopEnd;
    const g = c.createGain();
    g.gain.value = gain;
    s.connect(g).connect(lp);
    s.start(t, clip.loopStart);
    srcs.push(s);
  }
  return after(LOOP_PLAY_S * 2, () => {
    const now = c.currentTime;
    out.gain.cancelScheduledValues(now);
    out.gain.setValueAtTime(Math.max(0.0001, out.gain.value), now);
    out.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
    for (const s of srcs) s.stop(now + 0.35);
  });
}

/** Epic 14: a side objective's whole job in a few seconds, then its ending. */
const WORK_PLAY_S = 10;
const WORK_HOLD_S = 20;
const WORK_TITLES = { generator: "Side objective: working at the generator", truck: "Side objective: unloading the ammo truck", radio: "Side objective: calling on the radio" } as const;
function playWork(kind: keyof typeof WORK_TITLES): () => void {
  const v = startWork(kind, 0, 0);
  if (!v) return NOOP;
  const t0 = performance.now();
  let over = false;
  const end = (): void => {
    if (over) return;
    over = true;
    clearInterval(timer);
    v.stop();
  };
  const timer = setInterval(() => {
    const p = (performance.now() - t0) / 1000 / WORK_PLAY_S;
    if (p < 1) return v.update(p, WORK_HOLD_S, true, 0, 0);
    end();
    objectiveDoneSound(kind, 0, 0);
  }, 16);
  return end;
}

function playMusic(track: MusicTrack): () => void {
  const c = audioContextIfRunning();
  const bus = getBuses()?.music;
  if (!c || !bus) return NOOP;
  const engine = new MusicEngine(c, bus, (id) => getClip(id)?.buffer ?? null);
  if (track === "wave") engine.setAlive(150); // every layer of the wave track
  engine.go(track);
  engine.pump();
  const timer = setInterval(() => engine.pump(), 100);
  return after(MUSIC_PLAY_S, () => {
    clearInterval(timer);
    engine.stop(1);
  });
}

let looterLoop: ReturnType<typeof startLooterLoop> = null;
let stalkerLoop: ReturnType<typeof startStalkerLoop> = null;
let grabberLoop: ReturnType<typeof startGrabberLoop> = null;
let linemanLoop: ReturnType<typeof startLinemanLoop> = null;
const LOOPS: readonly { id: string; title: string; start: () => boolean; stop: () => void }[] = [
  { id: "loop_chainsaw", title: "Chainsaw running (loop)", start: () => startChainsawRev(), stop: stopChainsawRev },
  { id: "loop_flamethrower", title: "Flamethrower (loop)", start: () => startFlameLoop("flamethrower"), stop: stopFlameLoop },
  { id: "loop_gas_torch", title: "Gas torch (loop)", start: () => startFlameLoop("gas_torch"), stop: stopFlameLoop },
  { id: "loop_car_alarm_a", title: "Event: car alarm A (loop)", start: () => startCarAlarmLoop(0, 0, 0), stop: stopCarAlarmLoop },
  { id: "loop_car_alarm_b", title: "Event: car alarm B (loop)", start: () => startCarAlarmLoop(0, 0, 1), stop: stopCarAlarmLoop },
  { id: "loop_looter_run", title: "Looter running (loop)", start: () => (looterLoop = startLooterLoop(0, 0)) !== null, stop: () => looterLoop?.stop() },
  { id: "loop_stalker_run", title: "Stalker running (loop)", start: () => (stalkerLoop = startStalkerLoop(0, 0)) !== null, stop: () => stalkerLoop?.stop() },
  { id: "loop_lineman_hum", title: "Lineman humming (loop)", start: () => (linemanLoop = startLinemanLoop(0, 0)) !== null, stop: () => linemanLoop?.stop() },
  { id: "loop_grabber_hold", title: "Grabber holding (loop)", start: () => (grabberLoop = startGrabberLoop(0, 0)) !== null, stop: () => grabberLoop?.stop() },
  { id: "loop_behemoth", title: "Behemoth: breathing (loop)", start: () => startBossLoop(), stop: stopBossLoop },
];

const AMBIENCE_TITLES: Readonly<Record<AmbienceLoopId, string>> = {
  evening: "Ambience: evening (stage 1)",
  panic: "Ambience: panic (stage 2)",
  breakdown: "Ambience: breakdown (stage 3)",
  ruins: "Ambience: ruins (stage 4)",
  collapse: "Ambience: collapse (stage 5)",
  collapse_ash: "Ambience: collapse, ash style (stage 5)",
};
const MUSIC_TITLES: Readonly<Record<Exclude<MusicTrack, "none">, string>> = {
  build: "Music: build phase",
  wave: "Music: wave (all layers)",
  boss: "Music: the Behemoth",
  extraction: "Music: extraction",
};

const slug = (s: string): string => s.toLowerCase().replace(/[^a-z0-9_.-]+/g, "_");

/** Every sound and music item, in page order. */
export function soundItems(): SoundItem[] {
  const out: SoundItem[] = [];
  for (const name of SFX_NAMES) {
    const long = LONG_CUES.has(name);
    out.push({ id: `sounds/${slug(name)}`, section: "sounds", title: soundTitle(name), seconds: long ? TELEGRAPH_S : 2, play: () => (playSfx(name as SfxName, 0, 1, long ? TELEGRAPH_S : 0.6, RELOAD_ROUNDS, 0), NOOP) });
  }
  for (const cue of Object.keys(CUES).filter((k) => k.startsWith("reload_")).sort()) {
    const weapon = cue.slice("reload_".length);
    out.push({ id: `sounds/${slug(cue)}`, section: "sounds", title: soundTitle(cue), seconds: RELOAD_S, play: () => (playWeaponReload(weapon, RELOAD_S, RELOAD_ROUNDS), stopWeaponReload) });
  }
  for (const l of LOOPS) out.push({ id: `sounds/${l.id}`, section: "sounds", title: l.title, seconds: LOOP_PLAY_S, play: () => (l.start() ? after(LOOP_PLAY_S, l.stop) : NOOP) });
  for (const k of ["generator", "truck", "radio"] as const) out.push({ id: `sounds/work_${k}`, section: "sounds", title: WORK_TITLES[k], seconds: WORK_PLAY_S + 2.5, play: () => playWork(k) });
  out.sort((a, b) => a.title.localeCompare(b.title, "en", { numeric: true }));
  const music: SoundItem[] = [];
  for (const t of ["build", "wave", "boss", "extraction"] as const) music.push({ id: `music/${t}`, section: "music", title: MUSIC_TITLES[t], seconds: MUSIC_PLAY_S, play: () => playMusic(t) });
  for (const a of AMBIENCE_LOOPS) {
    const p = AMBIENCE_CLIP_PARTS[a];
    music.push({ id: `music/ambience_${a}`, section: "music", title: AMBIENCE_TITLES[a], seconds: LOOP_PLAY_S * 2, play: () => playAmbience(p.parts, p.lowpassHz) });
  }
  for (const r of RAIN_BEDS as readonly RainBed[]) music.push({ id: `music/rain_${r}`, section: "music", title: `Ambience: rain, ${r}`, seconds: LOOP_PLAY_S * 2, play: () => playAmbience([RAIN_CLIPS[r]], 20_000) });
  return [...out, ...music];
}

let loading: Promise<void> | null = null;
/**
 * Call from the tap itself: unlocks the context (inside the gesture, as iOS needs), then loads every recording the page
 * plays, once. Resolves when they are loaded (or failed: the game's procedural sounds play instead, as in a run).
 */
export function readyAudio(): Promise<void> {
  unlockAudio();
  const c = audioContextIfRunning();
  if (loading) return loading;
  if (!c) {
    // the resume is pending (a first tap): wait for it (up to ~1 s), then load
    return new Promise((res) => {
      let n = 0;
      const tick = (): void => {
        if (audioContextIfRunning()) res(readyAudio());
        else if (++n > 60) res();
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }
  loading = loadClips(c, [...new Set([...RECORDED_CLIP_IDS, ...MUSIC_CLIP_IDS, ...AMBIENCE_CLIP_IDS])]);
  return loading;
}
