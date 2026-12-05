// Story 9.9 adaptive music proposal page: three takes (MU1–MU3), each with a build, wave (4 layers following the
// zombies alive), boss and extraction track, a zombies slider, a 60 s simulated run, Sound test and Stop all.
import { MAN, Player, layerLevel, load, type Take, type TrackId } from "./musicEngine";
import { TAKES } from "./musicTakes";

const $ = (s: string) => document.querySelector(s) as HTMLElement;
const el = (tag: string, cls = "", html = "") => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch] as string);
const db = (x: number) => (x <= 0 ? -120 : 20 * Math.log10(x));
const REC = "MU1";
const TRACKS: [TrackId, string][] = [["build", "Build"], ["wave", "Wave"], ["boss", "Boss"], ["extraction", "Extraction"]];
const takeBytes = (t: Take) => t.samples.reduce((s, k) => s + (MAN[k]?.bytes ?? 0), 0);

// ---------------- audio + iOS unlock ----------------
let ctx: AudioContext | null = null;
let music: GainNode | null = null;
let analyser: AnalyserNode | null = null;
let sessionSet = "not available";
let silentEl: HTMLAudioElement | null = null;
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
  try {
    if (!silentEl) { silentEl = document.createElement("audio"); silentEl.setAttribute("playsinline", ""); silentEl.loop = true; silentEl.src = silentWav(); }
    if (silentEl.paused) void silentEl.play().catch(() => {});
  } catch { /* helper only */ }
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    ctx = new Ctor({ latencyHint: "playback" });
    analyser = ctx.createAnalyser(); analyser.fftSize = 2048; analyser.connect(ctx.destination);
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.003; lim.release.value = 0.15; lim.connect(analyser);
    music = ctx.createGain(); music.gain.value = 1; music.connect(lim);
    meter();
  }
  if (ctx.state !== "running") void ctx.resume().catch(() => {});
  const one = ctx.createBuffer(1, 1, ctx.sampleRate), s = ctx.createBufferSource(); s.buffer = one; s.connect(ctx.destination); s.start(0);
  return ctx;
}
for (const ev of ["touchend", "pointerup", "keydown"]) document.addEventListener(ev, () => { if (ctx && ctx.state !== "running") unlock(); }, { capture: true, passive: true });
document.addEventListener("visibilitychange", () => { if (document.hidden) stopAll(); });

// ---------------- state ----------------
let player: Player | null = null;
let takeIx = TAKES.findIndex((t) => t.id === REC);
let alive = 0;
const timers = new Set<number>();
let runRaf = 0;
function setNow(s: string): void { $("#nowplaying").textContent = s || "Nothing playing"; }
function stopAll(): void {
  player?.stop(0.6); player = null;
  for (const id of timers) clearTimeout(id);
  timers.clear(); cancelAnimationFrame(runRaf);
  document.querySelectorAll(".on").forEach((b) => b.classList.remove("on"));
  $("#runinfo").textContent = "";
  setNow(""); paint();
}
async function ensure(t: Take): Promise<void> {
  const c = unlock();
  $("#loadinfo").textContent = `Loading ${t.id}…`;
  await Promise.all(t.samples.map((s) => load(c, s)));
  $("#loadinfo").textContent = `${t.id} ready (${t.samples.length} samples, ${(takeBytes(t) / 1024).toFixed(0)} KB).`;
}
async function play(track: TrackId): Promise<void> {
  const t = TAKES[takeIx] as Take;
  await ensure(t);
  if (!player || player.take !== t) {
    player?.stop(0.8);
    player = new Player(ctx as AudioContext, music as GainNode, t);
    player.onChange = paint;
    player.setAlive(alive);
    player.start(track);
  } else player.go(track);
  setNow(`${t.id} ${t.name} · ${TRACKS.find((x) => x[0] === track)?.[1]}${track === "wave" ? ` · ${alive} alive` : ""}`);
  paint();
}
function setAlive(n: number): void {
  alive = Math.round(n);
  ($("#alive") as HTMLInputElement).value = String(alive);
  $("#aliveout").textContent = String(alive);
  player?.setAlive(alive);
  if (player?.current === "wave") setNow(`${player.take.id} ${player.take.name} · Wave · ${alive} alive`);
  paint();
}

// ---------------- the 60 s run ----------------
/** The simulated run: build 0–8 s; wave from 8 s, alive 0 → 40 (8–18 s), → 100 (18–30 s), → 150 (30–40 s); the
 *  Behemoth at 40 s; extraction at 52 s; fade at 60 s. */
const RUN: { at: number; label: string; track?: TrackId; ramp?: [number, number] }[] = [
  { at: 0, label: "Build phase", track: "build" },
  { at: 8, label: "Wave starts", track: "wave", ramp: [0, 40] },
  { at: 18, label: "The horde grows", ramp: [40, 100] },
  { at: 30, label: "Full horde", ramp: [100, 150] },
  { at: 40, label: "The Behemoth arrives", track: "boss" },
  { at: 52, label: "Behemoth down: extraction", track: "extraction" },
];
async function run(btn: HTMLElement): Promise<void> {
  stopAll();
  setAlive(0);
  btn.classList.add("on");
  await play("build");
  const t0 = performance.now();
  for (const step of RUN.slice(1)) {
    const id = window.setTimeout(() => { if (step.track) void play(step.track); }, step.at * 1000);
    timers.add(id);
  }
  const end = window.setTimeout(() => { player?.stop(3); player = null; btn.classList.remove("on"); $("#runinfo").textContent = "Run over."; setNow(""); paint(); }, 60_000);
  timers.add(end);
  const tick = () => {
    const s = (performance.now() - t0) / 1000;
    if (s > 60) return;
    let cur = RUN[0]!;
    for (const st of RUN) if (s >= st.at) cur = st;
    const ramp = RUN.filter((st) => st.ramp && s >= st.at).pop();
    if (ramp?.ramp && cur.track !== "boss" && cur.track !== "extraction") {
      const next = RUN[RUN.indexOf(ramp) + 1]?.at ?? ramp.at + 10;
      const k = Math.min(1, (s - ramp.at) / (next - ramp.at));
      const n = ramp.ramp[0] + (ramp.ramp[1] - ramp.ramp[0]) * k;
      if (Math.round(n) !== alive) setAlive(n);
    }
    if (cur.track === "extraction" && alive !== 0) setAlive(0);
    $("#runinfo").textContent = `${s.toFixed(0)} s · ${cur.label}${player?.current === "wave" ? ` · ${alive} zombies alive` : ""}`;
    runRaf = requestAnimationFrame(tick);
  };
  tick();
}

// ---------------- UI ----------------
function paint(): void {
  const t = TAKES[takeIx] as Take;
  document.querySelectorAll<HTMLElement>("[data-take]").forEach((b) => b.classList.toggle("sel", b.dataset.take === t.id));
  document.querySelectorAll<HTMLElement>("[data-track]").forEach((b) => b.classList.toggle("on", !!player && player.take === t && player.current === b.dataset.track));
  const lv = $("#layers"); lv.innerHTML = "";
  for (const l of t.tracks.wave.layers) {
    const k = layerLevel(l, alive);
    const row = el("div", "lrow", `<span>${esc(l.name)}</span><div class="lbar"><i style="width:${(k * 100).toFixed(0)}%"></i></div><b>${l.at ? `${l.at[0]}→${l.at[1]}` : "always"}</b>`);
    lv.append(row);
  }
}
function meter(): void {
  const buf = new Float32Array(2048); const bar = $("#meterbar"), txt = $("#metertxt");
  const tick = () => {
    if (analyser) { analyser.getFloatTimeDomainData(buf); let p = 0; for (let i = 0; i < buf.length; i++) p = Math.max(p, Math.abs(buf[i] as number)); const d = db(p); bar.style.width = `${Math.max(0, Math.min(100, ((d + 48) / 48) * 100))}%`; bar.dataset.hot = d > -1.5 ? "1" : "0"; txt.textContent = d < -90 ? "silent" : `${d.toFixed(0)} dB`; }
    requestAnimationFrame(tick);
  };
  tick();
}
function soundTest(btn: HTMLElement): void {
  const c = unlock(), t = c.currentTime + 0.05;
  const o = c.createOscillator(), g = c.createGain(); o.frequency.value = 440;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.3, t + 0.02); g.gain.setValueAtTime(0.3, t + 0.95); g.gain.linearRampToValueAtTime(0.0001, t + 1);
  o.connect(g).connect(music as GainNode); o.start(t); o.stop(t + 1.05);
  btn.classList.add("on"); setTimeout(() => btn.classList.remove("on"), 1100);
  const show = () => { $("#testinfo").textContent = `Audio: ${c.state} · ${c.sampleRate} Hz · iOS sound session: ${sessionSet} · helper audio: ${silentEl && !silentEl.paused ? "playing" : "not playing"}`; };
  show(); setTimeout(show, 400);
}
function build(): void {
  const cards = $("#cards");
  for (const t of TAKES) {
    const kb = takeBytes(t) / 1024;
    const c = el("div", "take" + (t.id === REC ? " rec" : ""), `<h4>${t.id} · ${esc(t.name)}${t.id === REC ? '<span class="tag">Recommended</span>' : ""}</h4><p class="idea">${esc(t.idea)}</p><ul><li>${t.bpm} BPM, D minor</li><li>Samples streamed after the game starts: <b>${kb.toFixed(0)} KB</b> (${t.samples.length} CC0 recordings; the rest is made in code)</li></ul>`);
    const b = el("button", "play big", `▶ 60 s run <span class="sub">${t.id}</span>`) as HTMLButtonElement;
    b.dataset.run = t.id;
    b.addEventListener("click", () => { takeIx = TAKES.indexOf(t); void run(b); });
    c.append(b);
    cards.append(c);
  }
  const ts = $("#takesel");
  for (const t of TAKES) { const b = el("button", "chip", `${t.id}`) as HTMLButtonElement; b.dataset.take = t.id; b.addEventListener("click", () => { const tr = player?.current; takeIx = TAKES.indexOf(t); if (player && tr) void play(tr); else paint(); }); ts.append(b); }
  const tr = $("#tracks");
  for (const [id, label] of TRACKS) { const b = el("button", "play", label) as HTMLButtonElement; b.dataset.track = id; b.addEventListener("click", () => void play(id)); tr.append(b); }
  const sl = $("#alive") as HTMLInputElement; sl.addEventListener("input", () => setAlive(Number(sl.value)));
  const stops = $("#stops"); for (const n of [0, 40, 100, 150]) { const b = el("button", "chip", String(n)); b.addEventListener("click", () => setAlive(n)); stops.append(b); }
  const cr = $("#credits");
  for (const [slot, m] of Object.entries(MAN)) { const r = el("tr"); r.innerHTML = `<td>${slot}</td><td><a href="${esc(m.url)}" target="_blank" rel="noopener">#${m.id}</a></td><td>${esc(m.name)}</td><td>${esc(m.author)}</td><td>CC0 1.0</td><td>${esc(m.what)}</td>`; cr.append(r); }
  $("#stopall").addEventListener("click", stopAll);
  $("#soundtest").addEventListener("click", () => soundTest($("#soundtest")));
  paint();
}
build();

// ---------------- offline loudness (measure-music.mjs) ----------------
async function renderTake(t: Take, track: TrackId, n: number, bars: number): Promise<{ rms: number; peak: number }> {
  const RATE = 44100;
  const c0 = new OfflineAudioContext(1, 1, RATE);
  await Promise.all(t.samples.map((s) => load(c0, s)));
  const p0 = new Player(c0, c0.destination, t, true);
  const dur = p0.barS * bars + 1;
  const c = new OfflineAudioContext(2, Math.ceil(dur * RATE), RATE);
  const p = new Player(c, c.destination, { ...t, level: 1 }, true);
  p.alive = n;
  p.start(track, 0);
  p.renderUntil(p.barS * bars);
  const b = await c.startRendering();
  let pk = 0, acc = 0; const from = Math.floor(p.barS * 2 * RATE);
  for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = from; i < d.length; i++) { const v = d[i] as number; pk = Math.max(pk, Math.abs(v)); acc += v * v; } }
  return { rms: db(Math.sqrt(acc / (2 * (b.length - from)))), peak: db(pk) };
}
(window as unknown as { __mu: unknown }).__mu = {
  async measure(): Promise<Record<string, unknown>> {
    const out: Record<string, unknown> = {};
    for (const t of TAKES) {
      const full = await renderTake(t, "wave", 150, 8);
      out[t.id] = { wave150: full, wave0: await renderTake(t, "wave", 0, 8), build: await renderTake(t, "build", 0, 8), boss: await renderTake(t, "boss", 0, 8), extraction: await renderTake(t, "extraction", 0, 8), bytes: takeBytes(t) };
    }
    return out;
  },
};
