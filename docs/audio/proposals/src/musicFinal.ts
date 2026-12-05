// Story 9.9 reference listening page: the game's own music engine (apps/client/src/audio/music.ts, MU1 "Rust & Rain"),
// played through a music bus at the game's base level, with the tracks, the zombies slider, the layer meters and the 60 s
// simulated run. Not a pick: what the game now plays.
import { MusicEngine, MUSIC_CLIP_IDS, WAVE_LAYERS, layerLevel, type MusicTrack } from "../../../../apps/client/src/audio/music";
import { BUS_BASE } from "../../../../apps/client/src/audio/buses";
import CLIPS from "../../../../apps/client/src/audio/clips/clips.json";

const $ = (s: string) => document.querySelector(s) as HTMLElement;
const el = (tag: string, cls = "", html = "") => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch] as string);
const db = (x: number) => (x <= 0 ? -120 : 20 * Math.log10(x));
const CL = CLIPS as Record<string, { freesoundId: number; name: string; author: string; url: string; bytes: number }>;
const LAYER_NAMES = ["L1 drone + bass pulse", "L2 metal pulse + oil drums", "L3 big drums + driven bass", "L4 anvil + hats + swells"];
const TRACKS: [MusicTrack, string][] = [["build", "Build"], ["wave", "Wave"], ["boss", "Boss"], ["extraction", "Extraction"]];

let ctx: AudioContext | null = null;
let bus: GainNode | null = null;
let analyser: AnalyserNode | null = null;
let silentEl: HTMLAudioElement | null = null;
let sessionSet = "not available";
const buffers = new Map<string, AudioBuffer>();
function silentWav(): string {
  const n = 4000, rate = 8000, b = new Uint8Array(44 + n), v = new DataView(b.buffer);
  const w = (o: number, t: string) => { for (let i = 0; i < t.length; i++) b[o + i] = t.charCodeAt(i); };
  w(0, "RIFF"); v.setUint32(4, 36 + n, true); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, "data"); v.setUint32(40, n, true); b.fill(128, 44);
  let s = ""; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i] as number);
  return "data:audio/wav;base64," + btoa(s);
}
function unlock(): AudioContext {
  try { const nav = navigator as Navigator & { audioSession?: { type: string } }; if (nav.audioSession) { nav.audioSession.type = "playback"; sessionSet = "playback"; } } catch { sessionSet = "refused"; }
  try { if (!silentEl) { silentEl = document.createElement("audio"); silentEl.setAttribute("playsinline", ""); silentEl.loop = true; silentEl.src = silentWav(); } if (silentEl.paused) void silentEl.play().catch(() => {}); } catch { /* helper only */ }
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    ctx = new Ctor({ latencyHint: "playback" });
    analyser = ctx.createAnalyser(); analyser.fftSize = 2048; analyser.connect(ctx.destination);
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -3; lim.ratio.value = 20; lim.knee.value = 0; lim.attack.value = 0.003; lim.release.value = 0.15; lim.connect(analyser);
    // the game's music bus at its base level, + the page's listening boost (the game mixes it under the effects)
    bus = ctx.createGain(); bus.gain.value = BUS_BASE.music * 2; bus.connect(lim);
    meter();
  }
  if (ctx.state !== "running") void ctx.resume().catch(() => {});
  const one = ctx.createBuffer(1, 1, ctx.sampleRate), s = ctx.createBufferSource(); s.buffer = one; s.connect(ctx.destination); s.start(0);
  return ctx;
}
for (const ev of ["touchend", "pointerup", "keydown"]) document.addEventListener(ev, () => { if (ctx && ctx.state !== "running") unlock(); }, { capture: true, passive: true });
document.addEventListener("visibilitychange", () => { if (document.hidden) stopAll(); });
async function loadAll(c: BaseAudioContext): Promise<void> {
  await Promise.all(MUSIC_CLIP_IDS.map(async (id) => {
    if (buffers.has(id)) return;
    const r = await fetch(`clips/${id}.mp3`);
    if (!r.ok) throw new Error(id + " " + r.status);
    const a = await r.arrayBuffer();
    buffers.set(id, await new Promise<AudioBuffer>((res, rej) => c.decodeAudioData(a, res, rej)));
  }));
}

let engine: MusicEngine | null = null;
let raf = 0;
let alive = 0;
const timers = new Set<number>();
function loop(): void { engine?.pump(); paint(); raf = requestAnimationFrame(loop); }
async function play(track: MusicTrack): Promise<void> {
  const c = unlock();
  $("#loadinfo").textContent = "Loading the music samples…";
  await loadAll(c);
  $("#loadinfo").textContent = `Ready: ${MUSIC_CLIP_IDS.length} samples, ${(MUSIC_CLIP_IDS.reduce((s, id) => s + (CL[id]?.bytes ?? 0), 0) / 1024).toFixed(0)} KB.`;
  if (!engine) { engine = new MusicEngine(c, bus as GainNode, (id) => buffers.get(id) ?? null); engine.setAlive(alive); cancelAnimationFrame(raf); loop(); }
  engine.go(track);
  setNow(`${TRACKS.find((t) => t[0] === track)?.[1]}${track === "wave" ? ` · ${alive} alive` : ""}`);
}
function setAlive(n: number): void {
  alive = Math.round(n);
  ($("#alive") as HTMLInputElement).value = String(alive);
  $("#aliveout").textContent = String(alive);
  engine?.setAlive(alive);
  if (engine?.current === "wave") setNow(`Wave · ${alive} alive`);
}
function stopAll(): void {
  engine?.stop(0.6); engine = null;
  for (const id of timers) clearTimeout(id);
  timers.clear();
  $("#runinfo").textContent = "";
  document.querySelectorAll(".on").forEach((b) => b.classList.remove("on"));
  setNow("");
}
function setNow(s: string): void { $("#nowplaying").textContent = s || "Nothing playing"; }
function paint(): void {
  document.querySelectorAll<HTMLElement>("[data-track]").forEach((b) => b.classList.toggle("on", engine?.current === b.dataset.track));
  const lv = $("#layers");
  if (!lv.childElementCount) for (let i = 0; i < 4; i++) { const r = WAVE_LAYERS[i]; lv.append(el("div", "lrow", `<span>${LAYER_NAMES[i]}</span><div class="lbar"><i></i></div><b>${r ? `${r[0]}→${r[1]}` : "always"}</b>`)); }
  lv.querySelectorAll<HTMLElement>(".lbar i").forEach((b, i) => { b.style.width = `${(layerLevel(i, alive) * 100).toFixed(0)}%`; });
}
const RUN: { at: number; label: string; track?: MusicTrack; ramp?: [number, number] }[] = [
  { at: 0, label: "Build phase", track: "build" }, { at: 8, label: "Wave starts", track: "wave", ramp: [0, 40] }, { at: 18, label: "The horde grows", ramp: [40, 100] },
  { at: 30, label: "Full horde", ramp: [100, 150] }, { at: 40, label: "The Behemoth arrives", track: "boss" }, { at: 52, label: "Behemoth down: extraction", track: "extraction" },
];
async function run(btn: HTMLElement): Promise<void> {
  stopAll(); setAlive(0); btn.classList.add("on");
  await play("build");
  const t0 = performance.now();
  for (const st of RUN.slice(1)) { const id = window.setTimeout(() => { if (st.track) void play(st.track); }, st.at * 1000); timers.add(id); }
  timers.add(window.setTimeout(() => { engine?.go("none"); btn.classList.remove("on"); $("#runinfo").textContent = "Run over (the Results fade the music out)."; setNow(""); }, 60_000));
  const tick = () => {
    const s = (performance.now() - t0) / 1000;
    if (s > 60 || !engine) return;
    let cur = RUN[0]!; for (const st of RUN) if (s >= st.at) cur = st;
    const ramp = RUN.filter((st) => st.ramp && s >= st.at).pop();
    if (ramp?.ramp && s < 40) { const next = RUN[RUN.indexOf(ramp) + 1]?.at ?? ramp.at + 10; const n = ramp.ramp[0] + (ramp.ramp[1] - ramp.ramp[0]) * Math.min(1, (s - ramp.at) / (next - ramp.at)); if (Math.round(n) !== alive) setAlive(n); }
    if (s >= 52 && alive !== 0) setAlive(0);
    $("#runinfo").textContent = `${s.toFixed(0)} s · ${cur.label}${engine.current === "wave" ? ` · ${alive} zombies alive` : ""}`;
    timers.add(window.setTimeout(tick, 200));
  };
  tick();
}
function meter(): void {
  const b = new Float32Array(2048), bar = $("#meterbar"), txt = $("#metertxt");
  const tick = () => { if (analyser) { analyser.getFloatTimeDomainData(b); let p = 0; for (let i = 0; i < b.length; i++) p = Math.max(p, Math.abs(b[i] as number)); const d = db(p); bar.style.width = `${Math.max(0, Math.min(100, ((d + 48) / 48) * 100))}%`; txt.textContent = d < -90 ? "silent" : `${d.toFixed(0)} dB`; } requestAnimationFrame(tick); };
  tick();
}
function soundTest(btn: HTMLElement): void {
  const c = unlock(), t = c.currentTime + 0.05, o = c.createOscillator(), g = c.createGain(); o.frequency.value = 440;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.3, t + 0.02); g.gain.setValueAtTime(0.3, t + 0.95); g.gain.linearRampToValueAtTime(0.0001, t + 1);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + 1.05);
  btn.classList.add("on"); setTimeout(() => btn.classList.remove("on"), 1100);
  const show = () => { $("#testinfo").textContent = `Audio: ${c.state} · ${c.sampleRate} Hz · iOS sound session: ${sessionSet} · helper audio: ${silentEl && !silentEl.paused ? "playing" : "not playing"}`; };
  show(); setTimeout(show, 400);
}
function build(): void {
  const rb = $("#runbtn"); rb.addEventListener("click", () => void run(rb));
  const tr = $("#tracks"); for (const [id, label] of TRACKS) { const b = el("button", "play", label); b.dataset.track = id; b.addEventListener("click", () => void play(id)); tr.append(b); }
  const sl = $("#alive") as HTMLInputElement; sl.addEventListener("input", () => setAlive(Number(sl.value)));
  const st = $("#stops"); for (const n of [0, 40, 100, 150]) { const b = el("button", "chip", String(n)); b.addEventListener("click", () => setAlive(n)); st.append(b); }
  const cr = $("#credits"); for (const id of MUSIC_CLIP_IDS) { const c = CL[id]; if (!c) continue; const r = el("tr"); r.innerHTML = `<td>${id}</td><td><a href="${esc(c.url)}" target="_blank" rel="noopener">#${c.freesoundId}</a></td><td>${esc(c.name)}</td><td>${esc(c.author)}</td><td>CC0 1.0</td>`; cr.append(r); }
  $("#stopall").addEventListener("click", stopAll);
  $("#soundtest").addEventListener("click", () => soundTest($("#soundtest")));
  paint();
}
build();
