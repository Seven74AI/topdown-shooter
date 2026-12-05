// R1 listening page: real CC0 recordings shaped in code, beside Now and the v1 recommended takes.
// Same engine as sounds.html (buses, limiter, iOS unlock, sound test, stop all); clips are files beside the page.
import { synthAmbienceLoop, AMBIENCE_SYNTH_RATE, AMBIENCE_GAIN, type AmbienceLoopId } from "../../../../apps/client/src/audio/ambience";
import { BUS_BASE, BUSY_S, BUSY_WARNINGS, LEVEL_DATA, buildGraph, busyWave, cue, cueDur, loopSource, targetDb, type BusySource, type BusyStats, type Graph } from "./player";
import { WEAPON_SOUNDS } from "./weapons";
import { ZOMBIE_SOUNDS } from "./zombies";
import { NOW } from "./now";
import { gain, type Ctx } from "./dsp";
import { SR, rainFor, takeLoop, rainLoop, type Loop, type Stage } from "./ambienceTakes";
import { MAN, PICKED, R1, R2, R3, STAGE_PARTS, allFiles, load, loadAll, pickClip, recFor, rowCodes, stageAmbience, walkerVoice, type Cand } from "./r1sounds";
import LEVELS_R1 from "../levels-r1.json";

const LR = LEVELS_R1 as { gain: Record<string, number>; stats: Record<string, { peak: number; rms: number }>; amb?: Record<string, { peak: number; rms: number }>; busy?: Record<string, BusyStats>; bytes?: number };
const $ = (sel: string) => document.querySelector(sel) as HTMLElement;
const el = (tag: string, cls = "", html = "") => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
const db = (x: number) => (x <= 0 ? -120 : 20 * Math.log10(x));
const fmt = (x: number) => (x < -100 ? "silent" : x.toFixed(1));
const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch] as string);

// ---------------- R1 cues (normalized to the v1 targets) ----------------
/** A row's length: the v1 rows' own, or the Round 3 row's. */
const durOf = (id: string): number => R3[id]?.durS ?? cueDur(id);
function r1cue(c: Ctx, into: AudioNode, k: Cand, id: string, t: number, seed: number): boolean {
  const rec = recFor(id, k);
  if (!rec) return false;
  rec(c, gain(c, into, LR.gain["R" + k + ":" + id] ?? 0.5), t, k, seed);
  return true;
}
const walkerGain = (k: Cand) => (LR.gain["R" + k + ":walker"] ?? 0.5) * 1.6;
const source = (k: Cand, rand: () => number): BusySource => ({
  walker: (c, into, t, seed) => walkerVoice(c, into, t, Math.floor(rand() * 1e6) + seed, k, walkerGain(k)),
  cue: (c, into, id, t, seed) => { r1cue(c, into, k, id, t, Math.floor(rand() * 1e6) + seed); },
});

// ---------------- engine (as sounds.html) ----------------
let ctx: AudioContext | null = null;
let G: Graph | null = null;
let analyser: AnalyserNode | null = null;
let sessionSet = "not available";
let silentEl: HTMLAudioElement | null = null;
let silentBlob = "";
function silentWavUrl(): string {
  const n = 4000, rate = 8000;
  const b = new Uint8Array(44 + n), v = new DataView(b.buffer);
  const w = (o: number, t: string) => { for (let i = 0; i < t.length; i++) b[o + i] = t.charCodeAt(i); };
  w(0, "RIFF"); v.setUint32(4, 36 + n, true); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, "data"); v.setUint32(40, n, true);
  b.fill(128, 44);
  let bin = ""; for (let i = 0; i < b.length; i++) bin += String.fromCharCode(b[i] as number);
  silentBlob = URL.createObjectURL(new Blob([b], { type: "audio/wav" }));
  return "data:audio/wav;base64," + btoa(bin);
}
let loading: Promise<void> | null = null;
function unlock(): void {
  try { const nav = navigator as Navigator & { audioSession?: { type: string } }; if (nav.audioSession) { nav.audioSession.type = "playback"; sessionSet = "playback"; } } catch { sessionSet = "refused"; }
  try {
    if (!silentEl) { silentEl = document.createElement("audio"); silentEl.setAttribute("playsinline", ""); silentEl.setAttribute("webkit-playsinline", ""); silentEl.loop = true; silentEl.preload = "auto"; silentEl.src = silentWavUrl(); }
    if (silentEl.paused) void silentEl.play().catch(() => { if (silentEl && silentBlob && silentEl.src !== silentBlob) { silentEl.src = silentBlob; void silentEl.play().catch(() => {}); } });
  } catch { /* helper only */ }
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    ctx = new Ctor({ latencyHint: "interactive" });
    analyser = ctx.createAnalyser(); analyser.fftSize = 2048; analyser.connect(ctx.destination);
    G = buildGraph(ctx, analyser);
    meter();
  }
  if (ctx.state !== "running" && ctx.state !== "closed") void ctx.resume().catch(() => {});
  const one = ctx.createBuffer(1, 1, ctx.sampleRate), s = ctx.createBufferSource(); s.buffer = one; s.connect(ctx.destination); s.start(0);
  if (!loading) {
    let n = 0; const total = allFiles().length;
    $("#loadinfo").textContent = `Loading recordings 0 / ${total}…`;
    loading = loadAll(ctx, "r1/", () => { n++; $("#loadinfo").textContent = n < total ? `Loading recordings ${n} / ${total}…` : `All ${total} recordings loaded.`; })
      .catch((e) => { $("#loadinfo").textContent = "Some recordings did not load: " + String(e); });
  }
}
function engine(): Graph { unlock(); return G as Graph; }
for (const ev of ["touchend", "pointerup", "keydown"]) document.addEventListener(ev, () => { if (ctx && ctx.state !== "running") unlock(); }, { capture: true, passive: true });
document.addEventListener("visibilitychange", () => { if (document.hidden) stopAll(); else if (ctx && ctx.state !== "running" && ctx.state !== "closed") void ctx.resume().catch(() => {}); });
/** Runs fn once the clips it needs are decoded (the first tap starts loading everything). */
function whenReady(files: string[], fn: () => void): void {
  engine();
  const c = ctx as AudioContext;
  Promise.all(files.map((f) => load(c, f))).then(fn, (e) => { $("#loadinfo").textContent = "A recording did not load: " + String(e); });
}
const filesFor = (slots: string[]) => slots.flatMap((s) => (MAN[s] ?? []).map((x) => x.file));

interface Clip { g: GainNode; btn?: HTMLElement }
const clips = new Set<Clip>();
const timers = new Set<number>();
function track(into: AudioNode, durS: number, btn?: HTMLElement): { g: GainNode; t: number } {
  const c = ctx as AudioContext;
  const n = c.createGain(); n.connect(into);
  const t = c.currentTime + 0.03;
  const k: Clip = { g: n, btn };
  clips.add(k); btn?.classList.add("on");
  const id = window.setTimeout(() => { clips.delete(k); timers.delete(id); btn?.classList.remove("on"); setTimeout(() => n.disconnect(), 400); }, (durS + 0.4) * 1000);
  timers.add(id);
  return { g: n, t };
}
function stopAll(): void {
  if (!ctx) return;
  const now = ctx.currentTime;
  for (const k of clips) { k.g.gain.setTargetAtTime(0, now, 0.02); const g = k.g; setTimeout(() => g.disconnect(), 300); }
  clips.clear();
  for (const id of timers) clearTimeout(id);
  timers.clear();
  stopAmbience(0.15);
  document.querySelectorAll(".on").forEach((b) => b.classList.remove("on"));
  setNow("");
}
function setNow(s: string): void { $("#nowplaying").textContent = s || "Nothing playing"; }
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
function soundTest(btn: HTMLElement): void {
  unlock();
  const c = ctx as AudioContext, t = c.currentTime + 0.05;
  const o = c.createOscillator(), g = c.createGain(); o.frequency.value = 440;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.3, t + 0.02); g.gain.setValueAtTime(0.3, t + 0.95); g.gain.linearRampToValueAtTime(0.0001, t + 1);
  o.connect(g).connect(track((G as Graph).master, 1.05).g); o.start(t); o.stop(t + 1.05); // Stop all cuts it too
  btn.classList.add("on"); setTimeout(() => btn.classList.remove("on"), 1100);
  const show = () => { $("#testinfo").textContent = `Audio: ${c.state} · ${c.sampleRate} Hz · iOS sound session: ${sessionSet} · helper audio: ${silentEl && !silentEl.paused ? "playing" : "not playing"}`; };
  show(); setTimeout(show, 400);
  setNow("Sound test: 1 s beep at 440 Hz");
}

// ---------------- ambience slot ----------------
const NOW_FOR: Record<Stage, AmbienceLoopId> = { evening: "evening", panic: "panic", breakdown: "panic", ruins: "ruins", collapse: "collapse", collapse_ash: "collapse_ash" };
const nowCache = new Map<string, Loop>();
function nowLoop(stage: Stage): Loop { const id = NOW_FOR[stage]; let l = nowCache.get(id); if (!l) { const m = synthAmbienceLoop(id); l = { L: m, R: m, peakDb: 0, rmsDb: 0 }; nowCache.set(id, l); } return l; }
const NOW_AMB_GAIN = AMBIENCE_GAIN / BUS_BASE.amb;
let amb: { g: GainNode; srcs: AudioBufferSourceNode[] } | null = null;
function startAmb(fill: (c: Ctx, into: AudioNode, t: number) => AudioBufferSourceNode[], label: string, fadeS = 3): void {
  const g = engine(); const c = g.c as AudioContext; const t = c.currentTime + 0.03;
  const v = c.createGain(); v.connect(g.amb);
  v.gain.setValueAtTime(0.0001, t); v.gain.linearRampToValueAtTime(1, t + (amb ? fadeS : 1));
  const srcs = fill(c, v, t);
  stopAmbience(amb ? fadeS : 0.1);
  amb = { g: v, srcs };
  setNow(label);
}
function stopAmbience(fadeS: number): void {
  if (!amb || !ctx) return;
  const t = ctx.currentTime, { g, srcs } = amb;
  g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0.0001, t + fadeS);
  for (const s of srcs) s.stop(t + fadeS + 0.05);
  setTimeout(() => g.disconnect(), (fadeS + 0.2) * 1000);
  amb = null;
  document.querySelectorAll("[data-amb].on").forEach((b) => b.classList.remove("on"));
}
type AmbTake = "Now" | "v1" | "RA" | "RB" | "RC" | "RD";
const AMB_REDO: Record<string, boolean> = { collapse: true, collapse_ash: true };
function stageFill(take: AmbTake, stage: Stage): (c: Ctx, into: AudioNode, t: number) => AudioBufferSourceNode[] {
  return (c, into, t) => {
    if (take === "Now") return [loopSource(c, nowLoop(stage), gain(c, into, NOW_AMB_GAIN), t, AMBIENCE_SYNTH_RATE)];
    if (take === "v1") { const out = [loopSource(c, takeLoop("AM1", stage), into, t, SR)]; const r = rainFor(stage); if (r) out.push(loopSource(c, rainLoop("RN2", r === "heavy"), into, t, SR)); return out; }
    return stageAmbience(c, into, stage, take.slice(1) as Cand, rainFor(stage), t);
  };
}
const stageFiles = (stage: Stage) => filesFor([...STAGE_PARTS[stage]!.parts.map((p) => p[0]), "rain_drizzle", "rain_heavy"]);

// ---------------- UI ----------------
function measLine(key: string, src: Record<string, { peak: number; rms: number }> | undefined): string { const s = src?.[key]; return s ? `${fmt(s.peak)} / ${fmt(s.rms)}` : ""; }
function playBtn(code: string, now: boolean, sub = ""): HTMLButtonElement {
  const b = el("button", "play" + (now ? " now" : ""), `<span class="code">${code}</span>${sub ? `<span class="sub">${sub}</span>` : ""}`) as HTMLButtonElement;
  b.type = "button"; return b;
}
function cell(b: HTMLElement, meas: string): HTMLElement { const w = el("div", "cell"); w.append(b); if (meas) w.append(el("div", "meas", meas)); return w; }
function row(title: string, what: string, buttons: HTMLElement[]): HTMLElement {
  const r = el("div", "row");
  const bs = el("div", "btns"); bs.style.setProperty("--n", String(buttons.length)); bs.append(...buttons);
  r.append(el("div", "rowhead", `<b>${title}</b><span>${what}</span>`), bs);
  return r;
}
function sfxRow(id: string, title: string, what: string, v1: string): HTMLElement {
  const cells: HTMLElement[] = [];
  const nb = playBtn("Now", true);
  if (!NOW[id]) { nb.disabled = true; nb.innerHTML = `<span class="code">Now</span><span class="sub">silent today</span>`; }
  nb.addEventListener("click", () => { const g = engine(); const { g: n, t } = track(g.sfx, cueDur(id), nb); cue(g.c, n, "Now", id, t); setNow("Now · " + title); });
  cells.push(cell(nb, NOW[id] ? measLine("Now:" + id, LEVEL_DATA.stats) : ""));
  const vb = playBtn("v1", false, v1);
  vb.addEventListener("click", () => { const g = engine(); const { g: n, t } = track(g.sfx, cueDur(id), vb); cue(g.c, n, v1, id, t, 1); setNow(`v1 ${v1} · ${title}`); });
  cells.push(cell(vb, measLine(v1 + ":" + id, LEVEL_DATA.stats)));
  const codes = rowCodes(id);
  for (const k of codes) {
    const voice = id.startsWith("survivor_") && (k === "C" || k === "D" || k === "E") ? ({ C: "man", D: "woman", E: "child" } as Record<string, string>)[k] : "";
    const b = playBtn("R" + k, false, voice);
    b.addEventListener("click", () => whenReady(allFiles(), () => { const g = G as Graph; const { g: n, t } = track(g.sfx, cueDur(id) + 0.6, b); r1cue(g.c, n, k, id, t, Math.floor(Math.random() * 1e6)); setNow(`R${k} · ${title}`); }));
    cells.push(cell(b, measLine("R" + k + ":" + id, LR.stats)));
  }
  const names = (k: Cand, slots: string[]) => [...new Set(slots.map((sl) => pickClip(sl, k)?.name).filter(Boolean))].map((n) => "“" + esc((n as string).slice(0, 34)) + "”").join(" + ");
  const r2 = R2[id];
  const picked = PICKED[id] ? `<em class="pick">picked: ${PICKED[id]}</em>` : r2 ? `<em class="pick redo">round 2: find better</em>` : "";
  const src = codes.map((k) => `R${k}: ${names(k, (k === "A" || k === "B" ? R1[id]!.slots : [...new Set(r2!.slots.map((x) => x.replace(/[23]$/, "")))]))}`).join(" · ");
  const how = r2 ? `<i>R1: ${esc(R1[id]!.how)}</i><br><i>Round 2: ${esc(r2.how)}</i>` : `<i>${esc(R1[id]!.how)}</i>`;
  const note = r2?.note ? `<br><b class="hear">What you should hear:</b> ${esc(r2.note)}` : "";
  return row(title + picked, `${what}${note}<br>${how}<br>${src}`, cells);
}
const STAGES: { id: Stage; name: string }[] = [
  { id: "evening", name: "1 · Evening" }, { id: "panic", name: "2 · Panic" }, { id: "breakdown", name: "3 · Breakdown (new)" },
  { id: "ruins", name: "4 · Ruins" }, { id: "collapse", name: "5 · Collapse" }, { id: "collapse_ash", name: "5 · Collapse, ash style" },
];
function ambBtn(take: AmbTake, stage: Stage, label: string): HTMLElement {
  const b = playBtn(take, take === "Now", take === "v1" ? "AM1+RN2" : "");
  b.dataset.amb = take + stage;
  b.addEventListener("click", () => {
    if (b.classList.contains("on")) { stopAmbience(1); setNow(""); return; }
    const go = () => { startAmb(stageFill(take, stage), `${take} · ${label} (loops; tap again to stop)`); document.querySelectorAll("[data-amb].on").forEach((x) => x.classList.remove("on")); b.classList.add("on"); };
    if (take.startsWith("R")) whenReady(allFiles(), go); else { engine(); go(); }
  });
  return cell(b, measLine(take + ":" + stage, take === "Now" || take === "v1" ? LR.amb : LR.amb));
}
function walk(take: "v1" | "RA" | "RB", btn: HTMLElement): void {
  const go = () => {
    stopAll(); btn.classList.add("on");
    STAGES.filter((s) => s.id !== "collapse_ash").forEach((s, i) => { const id = window.setTimeout(() => { startAmb(stageFill(take, s.id), `${take} · walking the decay: ${s.name}`); btn.classList.add("on"); }, i * 7000); timers.add(id); });
    const end = window.setTimeout(() => { stopAmbience(2); btn.classList.remove("on"); setNow(""); }, 5 * 7000 + 1000); timers.add(end);
  };
  if (take === "v1") { engine(); go(); } else whenReady(filesFor(Object.keys(STAGE_PARTS).flatMap((s) => STAGE_PARTS[s]!.parts.map((p) => p[0])).concat(["rain_drizzle", "rain_heavy"])), go);
}
function busyBtn(mode: "v1" | "RA" | "RB"): HTMLElement {
  const b = playBtn(mode, false, "busy wave, 8.6 s"); b.classList.add("big");
  b.addEventListener("click", () => {
    const run = () => {
      const g = G as Graph;
      const { g: n, t } = track(g.sfx, BUSY_S, b);
      const sub: Graph = { ...g, sfx: gain(g.c, n, 1), amb: gain(g.c, n, BUS_BASE.amb / BUS_BASE.sfx), crowd: g.c.createGain() };
      sub.crowd.connect(sub.sfx);
      const limit = ($("#vlimit") as HTMLInputElement).checked, duck = ($("#vduck") as HTMLInputElement).checked;
      const st = mode === "v1"
        ? busyWave(sub, t, "ZS2", { limit, duck, ambience: takeLoop("AM1", "panic"), ambRate: SR })
        : busyWave(sub, t, mode, { limit, duck, source: source(mode === "RA" ? "A" : "B", Math.random), ambLoops: (into, t0, stop) => { for (const s of stageAmbience(g.c, into, "panic", mode === "RA" ? "A" : "B", "drizzle", t0)) s.stop(stop); } });
      $("#busylive").textContent = `${mode}: ${st.attempts} groans asked by 40 walkers, ${st.played} played (${st.stolen} far ones cut for nearer ones, ${st.dropped} skipped).${limit ? "" : " Voice limit OFF."}${duck ? "" : " Ducking OFF."}`;
      setNow("Busy wave · " + mode);
    };
    if (mode === "v1") { engine(); run(); } else whenReady(allFiles(), run);
  });
  const s = mode === "v1" ? LEVEL_DATA.busy?.ZS2 : LR.busy?.[mode];
  return cell(b, s ? `peak ${fmt(s.peakDb ?? -120)}` : "");
}

function build(): void {
  $("#size").textContent = LR.bytes ? `${(LR.bytes / 1048576).toFixed(1)} MB` : "about 2 MB";
  const at = $("#amb-rows");
  for (const s of STAGES) {
    const parts = STAGE_PARTS[s.id]!;
    const names = parts.parts.map(([slot]) => MAN[slot]!.map((x, i) => `${"AB"[i]}: “${esc(x.name.slice(0, 34))}”`).join(" · ")).join(" | ");
    const redo = AMB_REDO[s.id];
    const takes: AmbTake[] = redo ? ["Now", "v1", "RC", "RD"] : ["Now", "v1", "RA", "RB"];
    const names2 = redo ? (["C", "D"] as Cand[]).map((k) => `R${k}: “${esc(pickClip("amb_collapse", k)?.name.slice(0, 40) ?? "")}”`).join(" · ") : names;
    const tag = PICKED[s.id] ? `<em class="pick">picked: ${PICKED[s.id]}</em>` : redo ? `<em class="pick redo">round 2: find better</em>` : "";
    const note = redo ? `<br><b class="hear">What you should hear:</b> a dead city: wind through empty streets, far creaks, no traffic, no hum${s.id === "collapse_ash" ? ", embers instead of rain" : ""}` : "";
    at.append(row(s.name + tag, `${esc(parts.how)}${note}<br>${names2}`, takes.map((t) => ambBtn(t, s.id, s.name))));
  }
  const wr = $("#walk-btns");
  for (const t of ["v1", "RA", "RB"] as const) { const b = playBtn(t, false, "5 stages · 35 s"); b.addEventListener("click", () => walk(t, b)); wr.append(cell(b, "")); }
  const rr = $("#rain-btns");
  for (const [k, heavy] of [["A", false], ["B", false], ["A", true], ["B", true]] as [Cand, boolean][]) {
    const slot = heavy ? "rain_heavy" : "rain_drizzle";
    const b = playBtn("R" + k, false, heavy ? "Heavy" : "Drizzle"); b.dataset.amb = slot + k;
    b.addEventListener("click", () => { if (b.classList.contains("on")) { stopAmbience(1); setNow(""); return; } whenReady(filesFor([slot]), () => { startAmb((c, into, t) => stageAmbience(c, into, "evening", k, null, t, 0).concat(stageAmbience(c, into, "evening", k, heavy ? "heavy" : "drizzle", t).slice(-1)), `R${k} ${heavy ? "heavy" : "drizzle"} rain alone`, 1.5); document.querySelectorAll("[data-amb].on").forEach((x) => x.classList.remove("on")); b.classList.add("on"); }); });
    rr.append(cell(b, measLine("R" + k + ":" + slot, LR.amb)));
  }
  const wt = $("#wpn-rows"); let last = "";
  for (const w of WEAPON_SOUNDS) { if (w.weapon !== last) { wt.append(el("h3", "", w.weapon)); last = w.weapon; } wt.append(sfxRow(w.id, w.label, w.what, "WS1")); }
  const zt = $("#zmb-rows"); let lastG = "";
  for (const z of ZOMBIE_SOUNDS) { if (z.group !== lastG) { zt.append(el("h3", "", z.group === "Events" ? "Special events" : z.group)); lastG = z.group; } zt.append(sfxRow(z.id, z.label, z.what, "ZS2")); }
  const r3t = $("#r3-rows"); let lastR3 = "";
  for (const [id, r] of Object.entries(R3)) {
    if (r.group !== lastR3) { r3t.append(el("h3", "", r.group)); lastR3 = r.group; }
    const cells = (["A", "B"] as Cand[]).map((k) => {
      const b = playBtn("R" + k, false, "");
      b.addEventListener("click", () => whenReady(allFiles(), () => { const g = G as Graph; const { g: n, t } = track(g.sfx, r.durS + 0.6, b); r1cue(g.c, n, k, id, t, Math.floor(Math.random() * 1e6)); setNow(`R${k} · ${r.title}`); }));
      return cell(b, measLine("R" + k + ":" + id, LR.stats));
    });
    const src = (["A", "B"] as Cand[]).map((k) => `R${k}: ${[...new Set(r.slots.map((sl) => pickClip(sl, k)?.name).filter(Boolean))].map((n) => "“" + esc((n as string).slice(0, 34)) + "”").join(" + ")}`).join(" · ");
    r3t.append(row(r.title + `<em class="pick redo">round 3</em>`, `${esc(r.what)}<br><b class="hear">What you should hear:</b> ${esc(r.note)}<br><i>${esc(r.how)}</i><br>${src}`, cells));
  }
  const bb = $("#busy-btns"); for (const m of ["v1", "RA", "RB"] as const) bb.append(busyBtn(m));
  const bm = LR.busy;
  if (bm?.RA?.warnOverCrowdDb) {
    const rows = BUSY_WARNINGS.map((w, i) => `<tr><td>${w.at.toFixed(1)} s</td><td>${w.label}</td>${(["RA", "RB"] as const).map((m) => { const v = bm[m]?.warnOverCrowdDb?.[String(i)]; return `<td>${v === undefined ? "" : `${v > 0 ? "+" : ""}${v.toFixed(1)} dB`}</td>`; }).join("")}<td>${LEVEL_DATA.busy?.ZS2?.warnOverCrowdDb?.[String(i)]?.toFixed(1) ?? ""} dB</td></tr>`).join("");
    $("#busy-table").innerHTML = `<p class="lede">How much louder each warning is than the crowd (first 0.6 s, measured offline with a fixed seed):</p><div class="scroll"><table><thead><tr><th>When</th><th>Warning</th><th>RA</th><th>RB</th><th>v1 ZS2</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }
  const cr = $("#credits");
  for (const [slot, list] of Object.entries(MAN)) list.forEach((x, i) => { const tr = el("tr"); tr.innerHTML = `<td>${slot} ${"AB"[i]}</td><td><a href="${esc(x.url)}" target="_blank" rel="noopener">#${x.id}</a></td><td>${esc(x.name)}</td><td>${esc(x.author)}</td><td>${esc(x.license)}</td>`; cr.append(tr); });
  $("#stopall").addEventListener("click", stopAll);
  $("#soundtest").addEventListener("click", () => soundTest($("#soundtest")));
}
build();

// ---------------- offline level checks (measure-r1.mjs, served over http) ----------------
const RATE = 44100, T0 = 0.3;
function stats(b: AudioBuffer): { peak: number; rms: number } {
  let p = 0; const w = Math.round(0.4 * b.sampleRate); let best = 0, acc = 0;
  const chs = Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i)), n = b.length, sq = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (const ch of chs) { const v = ch[i] as number; p = Math.max(p, Math.abs(v)); s += v * v; } sq[i] = s / chs.length; }
  for (let i = 0; i < n; i++) { acc += sq[i] as number; if (i >= w) acc -= sq[i - w] as number; if (i >= w - 1) best = Math.max(best, acc / w); }
  if (n < w) best = acc / Math.max(1, n);
  return { peak: db(p), rms: db(Math.sqrt(best)) };
}
async function render(dur: number, fn: (c: OfflineAudioContext, g: Graph) => void, limiterOn = true): Promise<AudioBuffer> {
  const c = new OfflineAudioContext(2, Math.ceil(dur * RATE), RATE); const g = buildGraph(c, c.destination, limiterOn); fn(c, g); return c.startRendering();
}
const ids = () => [...WEAPON_SOUNDS.map((w) => w.id), ...ZOMBIE_SOUNDS.map((z) => z.id), ...Object.keys(R3)];
const seeded = (s: number) => { let x = s; return () => { x = (x * 1664525 + 1013904223) >>> 0; return x / 4294967296; }; };
const api = {
  async load(): Promise<number> { const c = new OfflineAudioContext(1, 1, RATE); await loadAll(c); return allFiles().length; },
  async raw(): Promise<Record<string, number>> {
    const out: Record<string, number> = {};
    for (const id of ids()) for (const k of rowCodes(id)) {
      const b = await render(durOf(id) + 0.6 + T0, (c, g) => { const n = c.createGain(); n.gain.value = 1 / (LR.gain["R" + k + ":" + id] ?? 0.5); n.connect(g.sfx); r1cue(c, n, k, id, T0, 1); }, false);
      out["R" + k + ":" + id] = stats(b).peak;
    }
    return out;
  },
  targets(): Record<string, number> { const o: Record<string, number> = {}; for (const id of ids()) o[id] = R3[id] ? R3[id]!.target - 3 : targetDb(id); return o; },
  async verify(): Promise<Record<string, { peak: number; rms: number }>> {
    const out: Record<string, { peak: number; rms: number }> = {};
    for (const id of ids()) for (const k of rowCodes(id)) out["R" + k + ":" + id] = stats(await render(durOf(id) + 0.6 + T0, (c, g) => { r1cue(c, g.sfx, k, id, T0, 1); }));
    return out;
  },
  async ambience(): Promise<Record<string, { peak: number; rms: number }>> {
    const out: Record<string, { peak: number; rms: number }> = {};
    for (const s of STAGES) for (const t of (AMB_REDO[s.id] ? ["Now", "v1", "RC", "RD"] : ["Now", "v1", "RA", "RB"]) as AmbTake[]) out[t + ":" + s.id] = stats(await render(12 + T0, (c, g) => { stageFill(t, s.id)(c, g.amb, T0); }));
    for (const k of ["A", "B"] as Cand[]) for (const slot of ["rain_drizzle", "rain_heavy"]) out["R" + k + ":" + slot] = stats(await render(12 + T0, (c, g) => { stageAmbience(c, g.amb, "evening", k, slot === "rain_heavy" ? "heavy" : "drizzle", T0).slice(0, -1).forEach((s) => s.stop(0)); }));
    return out;
  },
  async busy(): Promise<Record<string, BusyStats>> {
    const out: Record<string, BusyStats> = {};
    for (const mode of ["RA", "RB"] as const) {
      const k: Cand = mode === "RA" ? "A" : "B";
      const base = (stems?: "crowd" | "warn") => ({ limit: true, duck: true, stems, source: source(k, seeded(7)), ambLoops: stems ? undefined : (into: AudioNode, t0: number, stop: number) => { for (const s of stageAmbience(into.context as Ctx, into, "panic", k, "drizzle", t0)) s.stop(stop); } });
      let st: BusyStats = { attempts: 0, played: 0, dropped: 0, stolen: 0 };
      const full = await render(BUSY_S + 0.5 + T0, (_c, g) => { st = busyWave(g, T0, mode, base()); });
      const pre = await render(BUSY_S + 0.5 + T0, (_c, g) => { busyWave(g, T0, mode, base()); }, false);
      st.peakDb = stats(full).peak; st.prePeakDb = stats(pre).peak;
      const crowd = await render(BUSY_S + 0.5 + T0, (_c, g) => { busyWave(g, T0, mode, base("crowd")); }, false);
      const warn = await render(BUSY_S + 0.5 + T0, (_c, g) => { busyWave(g, T0, mode, base("warn")); }, false);
      st.warnOverCrowdDb = {};
      BUSY_WARNINGS.forEach((w, i) => {
        const a = Math.round((T0 + w.at) * RATE), b2 = Math.round((T0 + w.at + Math.min(0.6, cueDur(w.id))) * RATE);
        const rmsOf = (buf: AudioBuffer) => { let s = 0; for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let j = a; j < b2; j++) s += (d[j] as number) ** 2; } return Math.sqrt(s / (2 * (b2 - a))); };
        (st.warnOverCrowdDb as Record<string, number>)[String(i)] = db(rmsOf(warn)) - db(rmsOf(crowd));
      });
      out[mode] = st;
    }
    return out;
  },
};
(window as unknown as { __r1: typeof api }).__r1 = api;
