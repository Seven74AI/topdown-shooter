// Listening page: builds the UI, plays everything live, and exposes the offline level checks (window.__measure*).
import { synthAmbienceLoop, AMBIENCE_SYNTH_RATE, AMBIENCE_GAIN, type AmbienceLoopId } from "../../../../apps/client/src/audio/ambience";
import { BUS_BASE, BUSY_S, BUSY_WARNINGS, LEVEL_DATA, buildGraph, busyWave, cue, cueDur, loopSource, targetDb, type BusyStats, type Graph } from "./player";
import { WEAPON_SOUNDS } from "./weapons";
import { ZOMBIE_SOUNDS } from "./zombies";
import { NOW } from "./now";
import { gain } from "./dsp";
import { LOOP_S, SR, rainFor, rainLoop, takeLoop, type Loop, type Rain, type Stage, type Take } from "./ambienceTakes";

const $ = (sel: string) => document.querySelector(sel) as HTMLElement;
const el = (tag: string, cls = "", html = "") => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
const db = (x: number) => (x <= 0 ? -120 : 20 * Math.log10(x));
const fmt = (x: number) => (x < -100 ? "silent" : x.toFixed(1));

// ---------------- Now ambience (the game's own synthesis, read-only) ----------------
const NOW_FOR: Record<Stage, AmbienceLoopId> = { evening: "evening", panic: "panic", breakdown: "panic", ruins: "ruins", collapse: "collapse", collapse_ash: "collapse_ash" };
const nowCache = new Map<string, Loop>();
function nowLoop(stage: Stage): Loop {
  const id = NOW_FOR[stage];
  let l = nowCache.get(id);
  if (!l) { const m = synthAmbienceLoop(id); l = { L: m, R: m, peakDb: 0, rmsDb: 0 }; nowCache.set(id, l); }
  return l;
}
const NOW_AMB_GAIN = AMBIENCE_GAIN / BUS_BASE.amb; // today's 0.16 ambience bus, at today's absolute level

// ---------------- live engine ----------------
let ctx: AudioContext | null = null;
let G: Graph | null = null;
let analyser: AnalyserNode | null = null;
const vol = { music: 1, sfx: 1, amb: 1 };
// iOS: Web Audio follows the ring/silent switch unless the page is a "playback" session. Two fixes, both made
// inside the tap: navigator.audioSession.type = "playback" (iOS 17+), and a looping silent <audio> element,
// which makes WebKit treat the page's sound as media. Nothing audio is created before the first tap.
let sessionSet = "not available";
let silentEl: HTMLAudioElement | null = null;
function silentWavUrl(): string {
  const n = 4000, rate = 8000; // 0.5 s of 8-bit silence
  const b = new Uint8Array(44 + n), v = new DataView(b.buffer);
  const w = (o: number, t: string) => { for (let i = 0; i < t.length; i++) b[o + i] = t.charCodeAt(i); };
  w(0, "RIFF"); v.setUint32(4, 36 + n, true); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, "data"); v.setUint32(40, n, true);
  b.fill(128, 44);
  let bin = ""; for (let i = 0; i < b.length; i++) bin += String.fromCharCode(b[i] as number);
  silentBlob = URL.createObjectURL(new Blob([b], { type: "audio/wav" }));
  return "data:audio/wav;base64," + btoa(bin);
}
let silentBlob = "";
/** Call first thing in every tap handler (synchronously, inside the gesture). */
function unlock(): void {
  try {
    const nav = navigator as Navigator & { audioSession?: { type: string } };
    if (nav.audioSession) { nav.audioSession.type = "playback"; sessionSet = "playback"; }
  } catch { sessionSet = "refused"; }
  try {
    if (!silentEl) {
      silentEl = document.createElement("audio");
      silentEl.setAttribute("playsinline", ""); silentEl.setAttribute("webkit-playsinline", "");
      silentEl.loop = true; silentEl.preload = "auto"; silentEl.src = silentWavUrl();
    }
    // the data: URL first; if the page's sandbox refuses it, the same bytes as a blob: URL
    if (silentEl.paused) void silentEl.play().catch(() => { if (silentEl && silentBlob && silentEl.src !== silentBlob) { silentEl.src = silentBlob; void silentEl.play().catch(() => {}); } });
  } catch { /* the silent element is only a helper */ }
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    ctx = new Ctor({ latencyHint: "interactive" });
    analyser = ctx.createAnalyser(); analyser.fftSize = 2048;
    analyser.connect(ctx.destination);
    G = buildGraph(ctx, analyser);
    meter();
  }
  if (ctx.state !== "running" && ctx.state !== "closed") void ctx.resume().catch(() => {}); // "suspended" or iOS "interrupted"
  // the classic WebKit unlock: play a 1-sample silent buffer inside the gesture
  const one = ctx.createBuffer(1, 1, ctx.sampleRate), s = ctx.createBufferSource();
  s.buffer = one; s.connect(ctx.destination); s.start(0);
}
function engine(): Graph {
  unlock();
  return G as Graph;
}
// any tap anywhere (and coming back to the tab) re-resumes a context iOS interrupted (a call, Siri, the lock screen)
for (const ev of ["touchend", "pointerup", "keydown"]) document.addEventListener(ev, () => { if (ctx && ctx.state !== "running") unlock(); }, { capture: true, passive: true });
document.addEventListener("visibilitychange", () => { if (!document.hidden && ctx && ctx.state !== "running" && ctx.state !== "closed") void ctx.resume().catch(() => {}); });
function soundTest(btn: HTMLElement): void {
  unlock();
  const c = ctx as AudioContext;
  const t = c.currentTime + 0.05;
  const o = c.createOscillator(), g = c.createGain();
  o.frequency.value = 440;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.3, t + 0.02); g.gain.setValueAtTime(0.3, t + 0.95); g.gain.linearRampToValueAtTime(0.0001, t + 1);
  o.connect(g).connect(clip((G as Graph).master, 1.05).g); o.start(t); o.stop(t + 1.05); // Stop all cuts it too
  btn.classList.add("on"); setTimeout(() => btn.classList.remove("on"), 1100);
  const show = () => { $("#testinfo").textContent = `Audio: ${c.state} · ${c.sampleRate} Hz · iOS sound session: ${sessionSet} · helper audio: ${silentEl && !silentEl.paused ? "playing" : "not playing"}`; };
  show(); setTimeout(show, 400);
  setNow("Sound test: 1 s beep at 440 Hz");
}

interface Clip { g: GainNode; end: number; btn?: HTMLElement }
const clips = new Set<Clip>();
const timers = new Set<number>();
function clip(into: AudioNode, durS: number, btn?: HTMLElement): { g: GainNode; t: number } {
  const g = engine();
  const c = g.c as AudioContext;
  const n = c.createGain(); n.connect(into);
  const t = c.currentTime + 0.03;
  const k: Clip = { g: n, end: t + durS, btn };
  clips.add(k);
  if (btn) { btn.classList.add("on"); }
  const id = window.setTimeout(() => { clips.delete(k); timers.delete(id); btn?.classList.remove("on"); setTimeout(() => n.disconnect(), 400); }, (durS + 0.4) * 1000);
  timers.add(id);
  return { g: n, t };
}
function stopAll(): void {
  if (!ctx) return;
  const now = ctx.currentTime;
  for (const k of clips) { k.g.gain.setTargetAtTime(0, now, 0.02); k.btn?.classList.remove("on"); const g = k.g; setTimeout(() => g.disconnect(), 300); }
  clips.clear();
  for (const id of timers) clearTimeout(id);
  timers.clear();
  stopAmbience(0.15);
  stopMix();
  document.querySelectorAll(".on").forEach((b) => b.classList.remove("on"));
  setNow("");
}
function setNow(s: string): void { $("#nowplaying").textContent = s || "Nothing playing"; }

// ambience slot: crossfades like the game (3 s between stages; 1 s fade-in from silence)
interface AmbVoice { g: GainNode; srcs: AudioBufferSourceNode[] }
let amb: AmbVoice | null = null;
function playAmbience(loops: { l: Loop; gain: number; rate: number }[], label: string, fadeS = 3): void {
  const g = engine();
  const c = g.c as AudioContext;
  const t = c.currentTime + 0.03;
  const v = c.createGain(); v.connect(g.amb);
  v.gain.setValueAtTime(0.0001, t); v.gain.linearRampToValueAtTime(1, t + (amb ? fadeS : 1));
  const srcs = loops.map(({ l, gain, rate }) => { const gg = c.createGain(); gg.gain.value = gain; gg.connect(v); return loopSource(c, l, gg, t, rate); });
  stopAmbience(amb ? fadeS : 0.1);
  amb = { g: v, srcs };
  setNow(label);
}
function stopAmbience(fadeS: number): void {
  if (!amb || !ctx) return;
  const t = ctx.currentTime;
  const { g, srcs } = amb;
  g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0.0001, t + fadeS);
  for (const s of srcs) s.stop(t + fadeS + 0.05);
  setTimeout(() => g.disconnect(), (fadeS + 0.2) * 1000);
  amb = null;
  document.querySelectorAll("[data-amb].on").forEach((b) => b.classList.remove("on"));
}
let rainChoice: Rain | "off" = "RN2";
function stageLoops(take: Take | "Now", stage: Stage): { l: Loop; gain: number; rate: number }[] {
  if (take === "Now") return [{ l: nowLoop(stage), gain: NOW_AMB_GAIN, rate: AMBIENCE_SYNTH_RATE }];
  const out = [{ l: takeLoop(take, stage), gain: 1, rate: SR }];
  const rain = rainFor(stage);
  if (rain && rainChoice !== "off") out.push({ l: rainLoop(rainChoice, rain === "heavy"), gain: 1, rate: SR });
  return out;
}

// meter: peak at the output and the limiter's gain reduction
const meterState = { peakDb: -120, maxDb: -120, gr: 0 };
(window as unknown as { __meter: typeof meterState }).__meter = meterState;
function meter(): void {
  const buf = new Float32Array(2048);
  const bar = $("#meterbar"), txt = $("#metertxt");
  const tick = () => {
    if (analyser) {
      analyser.getFloatTimeDomainData(buf);
      let p = 0; for (let i = 0; i < buf.length; i++) p = Math.max(p, Math.abs(buf[i] as number));
      const d = db(p);
      meterState.peakDb = d; meterState.maxDb = Math.max(meterState.maxDb, d); meterState.gr = G?.limiter?.reduction ?? 0;
      bar.style.width = `${Math.max(0, Math.min(100, ((d + 48) / 48) * 100))}%`;
      bar.dataset.hot = d > -1.5 ? "1" : "0";
      txt.textContent = d < -90 ? "silent" : `${d.toFixed(0)} dB${meterState.gr < -0.5 ? ` · limiter ${meterState.gr.toFixed(1)}` : ""}`;
    }
    requestAnimationFrame(tick);
  };
  tick();
}

// ---------------- mixer demo ----------------
function musicLoop(): Loop {
  // a placeholder wave-music bed for the demo only (Story 9.9 designs the real music): A minor pulse + pad
  const n = SR * 8, L = new Float32Array(n), R = new Float32Array(n);
  const notes = [55, 55, 65.41, 49];
  for (let i = 0; i < n; i++) {
    const t = i / SR, bar = Math.floor(t / 2), f = notes[bar % 4] as number, e8 = (t % 0.25) / 0.25;
    const bass = Math.sin(2 * Math.PI * f * t) * Math.exp(-e8 * 3) * 0.5;
    const pad = [2, 3, 4.76].reduce((s, h, j) => s + Math.sin(2 * Math.PI * f * h * t + j) * 0.07, 0) * (0.6 + 0.4 * Math.sin(Math.PI * (t % 2) / 2));
    const kick = Math.exp(-((t % 0.5) / 0.06)) * Math.sin(2 * Math.PI * 50 * (t % 0.5)) * 0.6;
    L[i] = (bass + pad * 1.1 + kick) * 0.6; R[i] = (bass + pad * 0.9 + kick) * 0.6;
  }
  return { L, R, peakDb: 0, rmsDb: 0 };
}
let mix: { srcs: AudioBufferSourceNode[]; timer: number; g: GainNode } | null = null;
function startMix(btn: HTMLElement): void {
  stopMix();
  const g = engine(); const c = g.c as AudioContext; const t = c.currentTime + 0.05;
  const v = c.createGain(); v.connect(g.music);
  const m = loopSource(c, musicLoop(), v, t, SR);
  const ambG = c.createGain(); ambG.connect(g.amb);
  const a1 = loopSource(c, takeLoop("AM1", "panic"), ambG, t, SR);
  const a2 = loopSource(c, rainLoop("RN2", false), ambG, t, SR);
  const sfxG = c.createGain(); sfxG.connect(g.sfx);
  let k = 0;
  const step = () => {
    const tt = c.currentTime + 0.05;
    cue(c, sfxG, "WS1", "assault_rifle_fire", tt);
    cue(c, sfxG, "ZS2", "walker", tt + 0.8, k);
    if (k % 2 === 1) cue(c, sfxG, "WS1", "assault_rifle_reload", tt + 1.6);
    if (k % 3 === 2) cue(c, sfxG, "ZS2", "brute_windup", tt + 2.6);
    k++;
  };
  step();
  const timer = window.setInterval(step, 4000);
  mix = { srcs: [m, a1, a2], timer, g: v };
  (mix as unknown as { extra: GainNode[] }).extra = [ambG, sfxG];
  btn.classList.add("on");
  setNow("Mixer demo: music + SFX + ambience");
}
function stopMix(): void {
  if (!mix || !ctx) return;
  clearInterval(mix.timer);
  const t = ctx.currentTime;
  for (const s of mix.srcs) s.stop(t + 0.1);
  for (const n of [mix.g, ...((mix as unknown as { extra: GainNode[] }).extra ?? [])]) { n.gain.setTargetAtTime(0, t, 0.02); setTimeout(() => n.disconnect(), 300); }
  mix = null;
  $("#mixbtn").classList.remove("on");
}
function setVol(bus: "music" | "sfx" | "amb", pct: number): void {
  vol[bus] = pct / 100;
  if (G && ctx) G[bus].gain.setTargetAtTime(BUS_BASE[bus] * vol[bus], ctx.currentTime, 0.02); // applied within ~50 ms
}

// ---------------- UI builders ----------------
function statLine(take: string, id: string): string {
  const s = LEVEL_DATA.stats[take + ":" + id];
  return s ? `${fmt(s.peak)} / ${fmt(s.rms)}` : "";
}
function cueButton(take: string, id: string, label?: string): HTMLElement {
  const wrap = el("div", "cell");
  const b = el("button", "play" + (take === "Now" ? " now" : ""), `<span class="code">${label ?? take}</span>`) as HTMLButtonElement;
  b.type = "button";
  const has = take !== "Now" || !!NOW[id];
  if (!has) { b.disabled = true; b.innerHTML = `<span class="code">Now</span><span class="sub">silent today</span>`; }
  b.dataset.take = take; b.dataset.cue = id;
  b.addEventListener("click", () => {
    const g = engine();
    const dur = cueDur(id);
    const { g: n, t } = clip(g.sfx, dur, b);
    cue(g.c, n, take, id, t, 1);
    setNow(`${take} · ${id.replace(/_/g, " ")}`);
  });
  wrap.append(b);
  if (has) wrap.append(el("div", "meas", statLine(take, id)));
  return wrap;
}
function row(title: string, what: string, buttons: HTMLElement[], tag = ""): HTMLElement {
  const r = el("div", "row");
  const h = el("div", "rowhead", `<b>${title}${tag}</b><span>${what}</span>`);
  const bs = el("div", "btns"); bs.style.setProperty("--n", String(buttons.length)); bs.append(...buttons);
  r.append(h, bs);
  return r;
}

const STAGES: { id: Stage; name: string; note: string }[] = [
  { id: "evening", name: "1 · Evening", note: "Now: traffic + distant music · rain: drizzle" },
  { id: "panic", name: "2 · Panic", note: "Now: sirens + car alarm · rain: drizzle" },
  { id: "breakdown", name: "3 · Breakdown (new)", note: "Now: reuses Panic · rain: heavy" },
  { id: "ruins", name: "4 · Ruins", note: "Now: wind, creaks, falls · rain: heavy" },
  { id: "collapse", name: "5 · Collapse", note: "Now: near silence + growl · rain: heavy" },
  { id: "collapse_ash", name: "5 · Collapse, ash style", note: "Now: same without rain · no rain (ash)" },
];
function ambButton(take: Take | "Now", stage: Stage, label: string): HTMLElement {
  const wrap = el("div", "cell");
  const b = el("button", "play" + (take === "Now" ? " now" : ""), `<span class="code">${take}</span>`) as HTMLButtonElement;
  b.type = "button"; b.dataset.amb = take + ":" + stage;
  b.addEventListener("click", () => {
    if (b.classList.contains("on")) { stopAmbience(1); setNow(""); return; }
    unlock(); // inside the tap (iOS), before the deferred start below
    b.disabled = true;
    setTimeout(() => { // let the "on" state paint before a first-time synthesis (~0.1–0.4 s on a phone)
      playAmbience(stageLoops(take, stage), `${take} · ${label} (loops; tap again to stop)`);
      document.querySelectorAll("[data-amb].on").forEach((x) => x.classList.remove("on"));
      b.classList.add("on"); b.disabled = false;
    }, 20);
  });
  wrap.append(b);
  const s = LEVEL_DATA.amb?.[take + ":" + stage];
  if (s) wrap.append(el("div", "meas", `${fmt(s.peak)} / ${fmt(s.rms)}`));
  return wrap;
}
function walk(take: Take | "Now", btn: HTMLElement): void {
  unlock();
  stopAll();
  btn.classList.add("on");
  STAGES.filter((s) => s.id !== "collapse_ash").forEach((s, i) => {
    const id = window.setTimeout(() => { playAmbience(stageLoops(take, s.id), `${take} · walking the decay: ${s.name}`); btn.classList.add("on"); }, i * 7000);
    timers.add(id);
  });
  const end = window.setTimeout(() => { stopAmbience(2); btn.classList.remove("on"); setNow(""); }, 5 * 7000 + 1000);
  timers.add(end);
}

function busyButton(mode: "Now" | "ZS1" | "ZS2"): HTMLElement {
  const wrap = el("div", "cell");
  const b = el("button", "play big" + (mode === "Now" ? " now" : ""), `<span class="code">${mode}</span><span class="sub">busy wave, 8.6 s</span>`) as HTMLButtonElement;
  b.type = "button";
  b.addEventListener("click", () => {
    const g = engine();
    const { g: n, t } = clip(g.sfx, BUSY_S, b);
    // the wave runs on its own copy of the buses' inputs so Stop all can cut it: route its buses through `n`
    const sub: Graph = { ...g, sfx: gain(g.c, n, 1), amb: gain(g.c, n, BUS_BASE.amb / BUS_BASE.sfx), crowd: g.c.createGain() };
    sub.crowd.connect(sub.sfx);
    const limit = ($("#vlimit") as HTMLInputElement).checked, duck = ($("#vduck") as HTMLInputElement).checked;
    const ambience = mode === "Now" ? nowLoop("panic") : takeLoop("AM1", "panic");
    const st = busyWave(sub, t, mode, { limit, duck, ambience, ambRate: mode === "Now" ? AMBIENCE_SYNTH_RATE : SR, ambGain: mode === "Now" ? NOW_AMB_GAIN : 1 });
    $("#busylive").textContent = mode === "Now" ? `Now: today the 40 walkers are silent (${st.attempts} groans asked, 0 played).` : `${mode}: ${st.attempts} groans asked by 40 walkers, ${st.played} played (${st.stolen} far ones cut for nearer ones, ${st.dropped} skipped).${limit ? "" : " Voice limit OFF."}${duck ? "" : " Ducking OFF."}`;
    setNow(`Busy wave · ${mode}`);
  });
  wrap.append(b);
  const s = LEVEL_DATA.busy?.[mode];
  if (s) wrap.append(el("div", "meas", `peak ${fmt(s.peakDb ?? -120)}`));
  return wrap;
}

function build(): void {
  // A. ambience
  const at = $("#amb-rows");
  for (const s of STAGES) at.append(row(s.name, s.note, [ambButton("Now", s.id, s.name), ...(["AM1", "AM2", "AM3"] as Take[]).map((t) => ambButton(t, s.id, s.name))]));
  const walkRow = $("#walk-btns");
  for (const t of ["Now", "AM1", "AM2", "AM3"] as const) { const b = el("button", "play" + (t === "Now" ? " now" : ""), `<span class="code">${t}</span><span class="sub">5 stages · 35 s</span>`); b.addEventListener("click", () => walk(t, b)); const w = el("div", "cell"); w.append(b); walkRow.append(w); }
  const rainRow = $("#rain-btns");
  for (const [k, heavy, lab] of [["RN1", false, "Drizzle"], ["RN2", false, "Drizzle"], ["RN1", true, "Heavy"], ["RN2", true, "Heavy"]] as [Rain, boolean, string][]) {
    const w = el("div", "cell");
    const b = el("button", "play", `<span class="code">${k}</span><span class="sub">${lab}</span>`) as HTMLButtonElement;
    b.dataset.amb = k + heavy;
    b.addEventListener("click", () => { if (b.classList.contains("on")) { stopAmbience(1); setNow(""); return; } playAmbience([{ l: rainLoop(k, heavy), gain: 1, rate: SR }], `${k} ${lab} rain alone`, 1.5); document.querySelectorAll("[data-amb].on").forEach((x) => x.classList.remove("on")); b.classList.add("on"); });
    w.append(b);
    const s = LEVEL_DATA.amb?.[k + ":" + (heavy ? "heavy" : "drizzle")];
    if (s) w.append(el("div", "meas", `${fmt(s.peak)} / ${fmt(s.rms)}`));
    rainRow.append(w);
  }
  document.querySelectorAll<HTMLInputElement>("input[name=rain]").forEach((r) => r.addEventListener("change", () => { rainChoice = r.value as Rain | "off"; }));
  for (const bus of ["music", "sfx", "amb"] as const) {
    const s = $("#vol-" + bus) as HTMLInputElement, o = $("#out-" + bus);
    s.addEventListener("input", () => { setVol(bus, Number(s.value)); o.textContent = s.value + " %"; });
  }
  $("#mixbtn").addEventListener("click", () => { if (mix) { stopMix(); setNow(""); } else startMix($("#mixbtn")); });

  // B. weapons
  const wt = $("#wpn-rows");
  let last = "";
  for (const w of WEAPON_SOUNDS) {
    if (w.weapon !== last) { wt.append(el("h3", "", w.weapon)); last = w.weapon; }
    wt.append(row(w.label, w.what, ["Now", "WS1", "WS2"].map((t) => cueButton(t, w.id))));
  }
  // C. zombies
  const zt = $("#zmb-rows");
  let lastG = "";
  for (const z of ZOMBIE_SOUNDS) {
    if (z.group !== lastG) { zt.append(el("h3", "", z.group === "Events" ? "Special events" : z.group)); lastG = z.group; }
    zt.append(row(z.label, z.what + (z.tellWhat ? ` · <i>ZS2 tell: ${z.tellWhat}</i>` : ""), ["Now", "ZS1", "ZS2"].map((t) => cueButton(t, z.id)), z.warn ? `<em class="warn">warning</em>` : ""));
  }
  const bb = $("#busy-btns");
  for (const m of ["Now", "ZS1", "ZS2"] as const) bb.append(busyButton(m));
  const bm = LEVEL_DATA.busy;
  if (bm?.ZS1?.warnOverCrowdDb) {
    const rows = BUSY_WARNINGS.map((w, i) => `<tr><td>${w.at.toFixed(1)} s</td><td>${w.label}</td><td>${(["ZS1", "ZS2"] as const).map((m) => { const v = bm[m]?.warnOverCrowdDb?.[String(i)]; return v === undefined ? "" : `${v > 0 ? "+" : ""}${v.toFixed(1)} dB`; }).join("</td><td>")}</td></tr>`).join("");
    $("#busy-table").innerHTML = `<div class="scroll"><table><thead><tr><th>When</th><th>Warning</th><th>ZS1 over the crowd</th><th>ZS2 over the crowd</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }
  $("#stopall").addEventListener("click", stopAll);
  $("#soundtest").addEventListener("click", () => soundTest($("#soundtest")));
  document.addEventListener("visibilitychange", () => { if (document.hidden) stopAll(); });
}
build();

// ---------------- offline level checks (run by measure.mjs in Chromium) ----------------
const RATE = 44100;
/** Offline renders start sounds 0.3 s in: Chromium's compressor starts clamped and needs ~0.2 s to open. */
const T0 = 0.3;
function stats(b: AudioBuffer): { peak: number; rms: number } {
  let p = 0; const w = Math.round(0.4 * b.sampleRate); let best = 0;
  const chs = Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i));
  const n = b.length; let acc = 0; const sq = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (const ch of chs) { const v = ch[i] as number; p = Math.max(p, Math.abs(v)); s += v * v; } sq[i] = s / chs.length; }
  for (let i = 0; i < n; i++) { acc += sq[i] as number; if (i >= w) acc -= sq[i - w] as number; if (i >= w - 1) best = Math.max(best, acc / w); }
  if (n < w) best = acc / Math.max(1, n);
  return { peak: db(p), rms: db(Math.sqrt(best)) };
}
async function render(dur: number, fn: (c: OfflineAudioContext, g: Graph) => void, limiterOn = true): Promise<AudioBuffer> {
  const c = new OfflineAudioContext(2, Math.ceil(dur * RATE), RATE);
  const g = buildGraph(c, c.destination, limiterOn);
  fn(c, g);
  return c.startRendering();
}
const allCues = (): { take: string; id: string }[] => [
  ...WEAPON_SOUNDS.flatMap((w) => ["Now", "WS1", "WS2"].map((take) => ({ take, id: w.id }))),
  ...ZOMBIE_SOUNDS.flatMap((z) => ["Now", "ZS1", "ZS2"].map((take) => ({ take, id: z.id }))),
].filter((x) => x.take !== "Now" || !!NOW[x.id]);
const api = {
  /** Raw peak of each take cue at the output before normalization (gain 1, no limiter). */
  async raw(): Promise<Record<string, number>> {
    const out: Record<string, number> = {};
    for (const { take, id } of allCues()) {
      if (take === "Now") continue;
      const b = await render(cueDur(id) + 0.3 + T0, (c, g) => { const n = c.createGain(); n.gain.value = 1 / (LEVEL_DATA.gain[take + ":" + id] ?? 0.5); n.connect(g.sfx); cue(c, n, take, id, T0); }, false);
      out[take + ":" + id] = stats(b).peak;
    }
    return out;
  },
  targets(): Record<string, number> { const o: Record<string, number> = {}; for (const { id } of allCues()) o[id] = targetDb(id); return o; },
  /** Every cue through the full chain (buses + limiter) at 100 %: peak and loudest 0.4 s (dBFS). */
  async verify(): Promise<Record<string, { peak: number; rms: number }>> {
    const out: Record<string, { peak: number; rms: number }> = {};
    for (const { take, id } of allCues()) out[take + ":" + id] = stats(await render(cueDur(id) + 0.3 + T0, (c, g) => { cue(c, g.sfx, take, id, T0); }));
    return out;
  },
  async ambience(): Promise<Record<string, { peak: number; rms: number }>> {
    const out: Record<string, { peak: number; rms: number }> = {};
    for (const s of STAGES) for (const t of ["Now", "AM1", "AM2", "AM3"] as const) {
      const loops = stageLoops(t, s.id);
      out[t + ":" + s.id] = stats(await render(LOOP_S + T0, (c, g) => { for (const { l, gain: gg, rate } of loops) { const n = c.createGain(); n.gain.value = gg; n.connect(g.amb); loopSource(c, l, n, T0, rate); } }));
    }
    for (const k of ["RN1", "RN2"] as Rain[]) for (const heavy of [false, true]) out[k + ":" + (heavy ? "heavy" : "drizzle")] = stats(await render(LOOP_S + T0, (c, g) => { loopSource(c, rainLoop(k, heavy), g.amb, T0, SR); }));
    return out;
  },
  /** The busy wave: output peak, peak before the limiter, and each warning's level over the crowd. */
  async busy(): Promise<Record<string, BusyStats>> {
    const out: Record<string, BusyStats> = {};
    for (const mode of ["Now", "ZS1", "ZS2"] as const) {
      const ambience = mode === "Now" ? nowLoop("panic") : takeLoop("AM1", "panic");
      const base = { limit: true, duck: true, ambience, ambRate: mode === "Now" ? AMBIENCE_SYNTH_RATE : SR, ambGain: mode === "Now" ? NOW_AMB_GAIN : 1 };
      let st: BusyStats = { attempts: 0, played: 0, dropped: 0, stolen: 0 };
      const full = await render(BUSY_S + 0.5 + T0, (_c, g) => { st = busyWave(g, T0, mode, base); });
      const pre = await render(BUSY_S + 0.5 + T0, (_c, g) => { busyWave(g, T0, mode, base); }, false);
      const noLim = await render(BUSY_S + 0.5 + T0, (_c, g) => { busyWave(g, T0, mode, { ...base, limit: false }); }, false);
      st.peakDb = stats(full).peak; st.prePeakDb = stats(pre).peak; st.noLimitPrePeakDb = stats(noLim).peak;
      if (mode !== "Now") {
        const crowd = await render(BUSY_S + 0.5 + T0, (_c, g) => { busyWave(g, T0, mode, { ...base, stems: "crowd" }); }, false);
        const warn = await render(BUSY_S + 0.5 + T0, (_c, g) => { busyWave(g, T0, mode, { ...base, stems: "warn" }); }, false);
        st.warnOverCrowdDb = {};
        BUSY_WARNINGS.forEach((w, i) => {
          const a = Math.round((T0 + w.at) * RATE), b2 = Math.round((T0 + w.at + Math.min(0.6, cueDur(w.id))) * RATE);
          const rmsOf = (buf: AudioBuffer) => { let s = 0; for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let j = a; j < b2; j++) s += (d[j] as number) ** 2; } return Math.sqrt(s / (2 * (b2 - a))); };
          (st.warnOverCrowdDb as Record<string, number>)[String(i)] = db(rmsOf(warn)) - db(rmsOf(crowd));
        });
      }
      out[mode] = st;
    }
    return out;
  },
};
(window as unknown as { __measure: typeof api }).__measure = api;
