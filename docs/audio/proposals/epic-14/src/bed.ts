// The fight the options are judged in: a loop of a busy wave 6, played by the GAME's own audio code (read-only imports):
// recordedSfx (my gun, teammates' guns, zombies, voice limits, distance and pan), the MU1 music engine, and the
// breakdown ambience with its rain, on the game's buses at 100 %. Rendered offline by `node src/bed.mjs`.
import { AMBIENCE_CLIP_GAIN, AMBIENCE_CLIP_IDS, AMBIENCE_CLIP_PARTS, RAIN_CLIPS } from "../../../../../apps/client/src/audio/ambience";
import { BUS_BASE } from "../../../../../apps/client/src/audio/buses";
import { getClip, loadClips } from "../../../../../apps/client/src/audio/clipLoader";
import { MUSIC_CLIP_IDS, MusicEngine } from "../../../../../apps/client/src/audio/music";
import { RECORDED_CLIP_IDS, playRecorded, playRecordedMate, positionalGain, positionalPan, setListener } from "../../../../../apps/client/src/audio/recordedSfx";

/** 8 bars of the 90 BPM music: the whole mix repeats on it. */
export const BED_S = (60 / 90) * 4 * 8;
const RATE = 44100;
const ZOMBIES = 60;

type Ev = { t: number; run: (c: OfflineAudioContext, sfx: AudioNode) => void };
const rng = (seed: number) => { let x = seed >>> 0; return () => { x = (x * 1664525 + 1013904223) >>> 0; return x / 4294967296; }; };

/** My Assault Rifle: 6 shots a second (weapons.json), a 30-round magazine with short breaks, a 2 s reload. */
function myShots(): number[] {
  const out: number[] = [];
  for (const [from, n] of [[0.2, 10], [2.2, 12], [4.6, 8], [8.4, 14], [11.2, 10], [13.3, 6], [16.6, 12], [19.0, 12]] as const) for (let i = 0; i < n; i++) out.push(from + i / 6);
  return out;
}
export const SHOTS = myShots();

function events(): Ev[] {
  const ev: Ev[] = [];
  const at = (t: number, run: Ev["run"]) => ev.push({ t: ((t % BED_S) + BED_S) % BED_S, run });
  const zed = (t: number, name: string, x: number, y: number, durS = 0) => at(t, (c, o) => void playRecorded(c, o, name, positionalPan(x), positionalGain(x, y), durS));
  const mate = (t: number, name: string, id: string, x: number, y: number, durS = 0, rounds = 0) => at(t, (c, o) => void playRecordedMate(c, o, name, id, positionalPan(x), positionalGain(x, y), durS, rounds));
  for (const t of SHOTS) at(t, (c, o) => void playRecorded(c, o, "weapon_assault_rifle_fire"));
  at(6.1, (c, o) => void playRecorded(c, o, "reload_assault_rifle", 0, 1, 2.0));
  at(14.5, (c, o) => void playRecorded(c, o, "reload_assault_rifle", 0, 1, 2.0));
  // teammate 1: SMG 6 m to the left, 12 a second; teammate 2: Shotgun 7 m to the right
  for (const [from, n] of [[0.9, 14], [3.4, 18], [7.2, 16], [10.4, 12], [12.6, 18], [17.4, 20]] as const) for (let i = 0; i < n; i++) mate(from + i / 12, "weapon_smg_fire", "p1", -5.5, 2.5);
  mate(5.1, "reload_smg", "p1", -5.5, 2.5, 1.6);
  mate(15.0, "reload_smg", "p1", -5.5, 2.5, 1.6);
  for (const t of [0.5, 1.6, 2.9, 4.1, 5.0, 8.9, 9.9, 11.7, 12.6, 14.2, 15.1, 19.2, 20.3]) mate(t, "weapon_shotgun_fire", "p2", 6.5, -2.5);
  mate(6.2, "reload_shotgun", "p2", 6.5, -2.5, 2.5, 6);
  mate(16.0, "reload_shotgun", "p2", 6.5, -2.5, 2.5, 6);
  // 60 zombies 3 to 20 m away: walker groans every 4 to 9 s each (the game's timing); the voice limit does the rest
  const r = rng(99);
  for (let i = 0; i < ZOMBIES; i++) {
    const a = r() * Math.PI * 2, d = 3 + r() * 17, x = Math.cos(a) * d, y = Math.sin(a) * d;
    for (let t = r() * 6; t < BED_S - 1; t += 4 + r() * 5) zed(t, i % 8 === 0 ? "zombie_crawler" : "zombie_walker_groan", x, y);
  }
  // deaths land all over the wave; a few Runners, a Spitter, one Brute
  for (let i = 0; i < 26; i++) { const a = r() * Math.PI * 2, d = 4 + r() * 7; zed(0.4 + i * 0.8 + r() * 0.3, i % 4 === 3 ? "zombie_fall_runner" : "zombie_fall_walker", Math.cos(a) * d, Math.sin(a) * d, i % 4 === 3 ? 0.6 : 0.7); }
  for (const [t, x, y] of [[3.0, -7, 4], [9.3, 8, 5], [13.9, 4, -8], [18.4, -9, -3]] as const) zed(t, "zombie_runner_shriek", x, y);
  zed(7.9, "zombie_spitter_gurgle", 5, 6);
  zed(16.2, "zombie_attack_walker", 1.5, 0.5);
  zed(10.8, "zombie_brute_roar", 9, 6);
  return ev.sort((p, q) => p.t - q.t);
}

async function render(): Promise<Float32Array[]> {
  const probe = new OfflineAudioContext(1, 1, RATE);
  await loadClips(probe, [...new Set([...RECORDED_CLIP_IDS, ...MUSIC_CLIP_IDS, ...AMBIENCE_CLIP_IDS])]);
  // two passes: the second one is kept, so its start already holds the tails of the first (a seamless loop)
  const total = BED_S * 2 + 1;
  const c = new OfflineAudioContext(2, Math.ceil(total * RATE), RATE);
  const bus = (g: number) => { const n = c.createGain(); n.gain.value = g; n.connect(c.destination); return n; };
  const sfx = bus(BUS_BASE.sfx), amb = bus(BUS_BASE.ambience), mus = bus(BUS_BASE.music);
  setListener(0, 0);
  // the breakdown ambience as AmbiencePlayer builds it from its recordings
  const spec = AMBIENCE_CLIP_PARTS.breakdown;
  const v = c.createGain(); v.gain.value = AMBIENCE_CLIP_GAIN; v.connect(amb);
  const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = spec.lowpassHz; lp.connect(v);
  const loop = (id: string, g: number, into: AudioNode) => {
    const L = getClip(id); if (!L) throw new Error("no clip " + id);
    const s = c.createBufferSource(), n = c.createGain(); n.gain.value = g; s.buffer = L.buffer; s.loop = true; s.loopStart = L.loopStart; s.loopEnd = L.loopEnd; s.connect(n).connect(into); s.start(0, L.loopStart);
  };
  for (const [id, g] of spec.parts) loop(id, g, lp);
  loop(RAIN_CLIPS.heavy[0], RAIN_CLIPS.heavy[1], v);
  const music = new MusicEngine(c, mus, (id) => getClip(id)?.buffer ?? null);
  music.alive = ZOMBIES; music.go("wave"); music.renderUntil(total);
  const all = events();
  const byQuantum = new Map<number, Ev[]>();
  for (const pass of [0, 1]) for (const e of all) { const q = Math.round(((e.t + pass * BED_S) * RATE) / 128); byQuantum.set(q, [...(byQuantum.get(q) ?? []), e]); }
  for (const e of byQuantum.get(0) ?? []) e.run(c, sfx);
  byQuantum.delete(0);
  for (const [q, list] of byQuantum) void c.suspend((q * 128) / RATE).then(() => { for (const e of list) e.run(c, sfx); return c.resume(); });
  const b = await c.startRendering();
  const n = Math.round(BED_S * RATE), fold = Math.round(0.35 * RATE);
  return [0, 1].map((ch) => {
    const d = b.getChannelData(ch), out = d.slice(n, 2 * n);
    // what plays on after the loop's end fades out over its start (equal power): no click at the seam
    for (let i = 0; i < fold; i++) { const k = i / fold; out[i] = (out[i] as number) * Math.sqrt(k) + (d[2 * n + i] as number) * Math.sqrt(1 - k); }
    return out;
  });
}
(window as unknown as { __bed: unknown }).__bed = {
  s: BED_S, shots: SHOTS,
  async run() {
    const ch = await render();
    const f = new Float32Array((ch[0] as Float32Array).length * 2);
    for (let i = 0; i < (ch[0] as Float32Array).length; i++) { f[2 * i] = ch[0]![i] as number; f[2 * i + 1] = ch[1]![i] as number; }
    const u = new Uint8Array(f.buffer); let s = "";
    for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
    return btoa(s);
  },
};
