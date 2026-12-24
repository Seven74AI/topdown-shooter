// Epic 14 sound page, round 2 (round 1's engine, page.js, plus the picks): decodes the clips on the first tap and plays one thing at a time. Distance and left/right follow the
// game's rule (full to 2 m, silent at 24 m, curve ^1.6; pan = side offset / 12 m, at most 0.85). `scene()` builds each
// button's sound on any context, so src/check-2.mjs renders and measures exactly what the page plays.
/* global DATA */
const { SLOTS, CLIPS, BED, LEVELS } = DATA;
const $ = (s) => document.querySelector(s);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

// ---------------- clips ----------------
const buffers = new Map();
function decode(c, id) {
  if (!buffers.has(id)) {
    const p = new Promise((ok, no) => {
      const s = atob(id === "bed" ? BED.b64 : CLIPS[id].b64), u = new Uint8Array(s.length);
      for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
      const q = c.decodeAudioData(u.buffer, ok, no); // the callback form: older Safari returns nothing
      if (q && q.catch) q.catch(() => {});
    }).then((buffer) => {
      const d = buffer.getChannelData(0); let a = 0, b = d.length - 1;
      while (a < d.length && Math.abs(d[a]) < 1e-4) a++; // MP3 padding: loops and timings run between these
      while (b > a && Math.abs(d[b]) < 1e-4) b--;
      return { buffer, from: a / buffer.sampleRate, to: (b + 1) / buffer.sampleRate };
    });
    p.catch(() => buffers.delete(id));
    buffers.set(id, p);
  }
  return buffers.get(id);
}
const loadAll = async (c, ids) => new Map(await Promise.all([...new Set(ids)].map(async (id) => [id, await decode(c, id)])));

// ---------------- placing sounds ----------------
const posGain = (x, y) => Math.pow(Math.max(0, Math.min(1, 1 - (Math.hypot(x, y) - 2) / 22)), 1.6);
const posPan = (x) => Math.max(-0.85, Math.min(0.85, x / 12));
function vol(c, out, g) { const n = c.createGain(); n.gain.value = g; n.connect(out); return n; }
function place(c, out, at) {
  if (!at) return out;
  let into = out;
  if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = posPan(at[0]); p.connect(out); into = p; }
  return vol(c, into, posGain(at[0], at[1]));
}
function shot(c, out, L, id, t, o = {}) {
  const k = L.get(id), s = c.createBufferSource(), r = o.rate || 1;
  s.buffer = k.buffer; s.playbackRate.value = r; s.connect(vol(c, out, CLIPS[id].gain * (o.gain || 1)));
  if (o.from != null) s.start(t, k.from + o.from, o.len); else s.start(t, k.from);
  return s;
}
function looped(c, out, L, id, t) {
  const k = L.get(id), s = c.createBufferSource();
  s.buffer = k.buffer; s.loop = true; s.loopStart = k.from; s.loopEnd = k.to; s.connect(out); s.start(t, k.from);
  return s;
}
// ---------------- side objectives: the sound follows the job ----------------
const STEP = 0.08;
/** Round 2: one machine. Everything follows p alone (the job's progress, 0 to 1), so it can stop, resume or be joined late at
 *  any point and is always at its right place. Hum and coils turn at one shared speed; each coil runs up to it as it joins. */
function coilsAndHum(c, out, L, t0, mix) {
  const f = c.createBiquadFilter(); f.type = "lowpass"; f.connect(out);
  const near = (t, tau) => (t <= 0 ? 0 : 1 - Math.exp(-t / tau));
  const h = vol(c, f, 0), hum = looped(c, h, L, "OG-B-hum", t0); hum.playbackRate.value = 0.15;
  const coils = [0.8, 1.2, 1.6].map((ratio) => { const g = vol(c, f, 0), s = looped(c, g, L, "OG-A-hum", t0); s.playbackRate.value = 0.15; return { ratio, g, s }; });
  let joined = 0;
  return (t, p, on) => {
    const sec = p * 20, speed = 0.15 + 0.45 * near(sec + STEP, 0.7) + 1.0 * p, run = on ? 1 : 0.6, lvl = on ? 1 : 0.28, tc = on ? 0.1 : 0.25;
    f.frequency.setTargetAtTime(on ? 1500 + 4000 * p : 420, t, tc);
    hum.playbackRate.setTargetAtTime(speed * run, t, tc);
    h.gain.setTargetAtTime(CLIPS["OG-B-hum"].gain * mix.hum * (0.75 + 0.5 * p) * near(sec + STEP, 0.4) * lvl, t, tc);
    coils.forEach((k, i) => {
      const since = sec - (i * 20) / 3 + STEP;
      k.s.playbackRate.setTargetAtTime(speed * k.ratio * (0.45 + 0.55 * near(since, 0.5)) * run, t, tc);
      k.g.gain.setTargetAtTime(CLIPS["OG-A-hum"].gain * mix.coil[i] * (0.8 + 0.4 * p) * near(since, 0.3) * lvl, t, tc);
    });
    // the switch of a coil: once, only when the progress really passes its third (never again after a pause)
    while (on && joined < 3 && p * 3 >= joined) { shot(c, out, L, "OG-A-clunk", t, { rate: 0.9 + joined * 0.12, gain: mix.clunk }); joined++; }
  };
}
/** A job of T seconds. `step(t)` is called every STEP s of sound time; p only grows while someone stands in the ring. */
const JOBS = {
  "OG-A": { T: 20, ids: ["OG-A-hum", "OG-A-clunk"], make(c, out, L, t0) {
    const f = c.createBiquadFilter(); f.type = "lowpass"; f.connect(out);
    const K = CLIPS["OG-A-hum"].gain, g = [1, 1.5, 2].map((r) => { const v = vol(c, f, 0); looped(c, v, L, "OG-A-hum", t0).playbackRate.value = r; return v; });
    let coils = 0;
    return (t, p, on) => {
      f.frequency.setTargetAtTime((on ? 500 : 260) + 2300 * p, t, 0.15);
      g.forEach((v, i) => v.gain.setTargetAtTime(K * (p * 3 >= i ? [1.3, 0.75, 0.6][i] + 0.25 * p : 0) * (on ? 1 : 0.35), t, on ? 0.12 : 0.2));
      while (on && coils < 3 && p * 3 >= coils) { shot(c, out, L, "OG-A-clunk", t, { rate: 0.9 + coils * 0.12 }); coils++; }
    };
  } },
  "OG-B": { T: 20, ids: ["OG-B-hum", "OG-B-arc"], make(c, out, L, t0) {
    const a = vol(c, out, 0), b = vol(c, out, 0), h = looped(c, a, L, "OG-B-hum", t0); looped(c, b, L, "OG-B-arc", t0); h.playbackRate.value = 0.55;
    return (t, p, on) => {
      h.playbackRate.setTargetAtTime((0.55 + 1.05 * p) * (on ? 1 : 0.8), t, on ? 0.1 : 0.35);
      a.gain.setTargetAtTime(CLIPS["OG-B-hum"].gain * (0.9 + 0.6 * p) * (on ? 1 : 0.35), t, 0.15);
      b.gain.setTargetAtTime(on ? CLIPS["OG-B-arc"].gain * (0.08 + 1.1 * p * p) : 0, t, 0.08);
    };
  } },
  "OG-D": { T: 20, ids: ["OG-B-hum", "OG-A-hum", "OG-A-clunk"], make: (c, out, L, t0) => coilsAndHum(c, out, L, t0, { hum: 1.25, coil: [0.4, 0.34, 0.3], clunk: 0.6 }) },
  "OG-E": { T: 20, ids: ["OG-B-hum", "OG-A-hum", "OG-A-clunk"], make: (c, out, L, t0) => coilsAndHum(c, out, L, t0, { hum: 0.7, coil: [1.5, 0.85, 0.65], clunk: 1.1 }) },
};

// ---------------- one button's sound ----------------
const LEAD = 2, BED_FADE = 0.25;
function idsOf(b) {
  const ids = [...(b.ids || []), ...(b.work ? [...JOBS[b.work].ids, b.done] : [])];
  return b.fight ? ["bed", ...ids] : ids;
}
/** Builds the button's sound at t0; returns its length, when the sound itself starts, and the job's stepper if it has one. */
function scene(c, out, L, b, t0, seed = 1, only) {
  const lead = b.fight ? LEAD : 0; let len = 0; const marks = [];
  if (b.fight && only !== "cue") {
    const g = vol(c, out, 1), k = L.get("bed"), s = c.createBufferSource(), from = (((b.bed ?? 0) - lead) % BED.s + BED.s) % BED.s;
    s.buffer = k.buffer; s.loop = true; s.loopStart = k.from; s.loopEnd = k.to; s.connect(g);
    g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(1, t0 + BED_FADE);
    s.start(t0, k.from + from); b.bedGain = g;
  }
  const cueOut = only === "bed" ? vol(c, vol(c, out, 0), 0) : out, t = t0 + lead, into = place(c, cueOut, b.at);
  let job = null;
  if (b.bedOnly) len = b.bedOnly;
  else if (b.work) {
    const J = JOBS[b.work], v = vol(c, into, 1), step = J.make(c, v, L, t);
    job = { T: J.T, held: b.skip || 0, on: true, next: t, doneAt: null, step(until) {
      while (this.next < until && this.doneAt === null) {
        if (this.held >= J.T) { this.doneAt = this.next; v.gain.setTargetAtTime(0, this.next, 0.06); shot(c, into, L, b.done, this.next); break; }
        step(this.next, this.held / J.T, this.on);
        if (this.on) this.held += STEP;
        this.next += STEP;
      }
    } };
    len = J.T - (b.skip || 0) + 2.2; marks.push(0);
  } else {
    let at = 0;
    b.ids.forEach((id, i) => {
      const g = vol(c, into, 1); shot(c, g, L, id, t + at); marks.push(at);
      if (b.cut && i === 0) g.gain.setTargetAtTime(0, t + b.cut, 0.015);
      len = at + (b.cut || CLIPS[id].dur); at += b.gap || CLIPS[id].dur;
    });
  }
  if (b.fight && !b.bedOnly) len += 1.2;
  if (b.bedGain && !job) { b.bedGain.gain.setValueAtTime(1, t0 + lead + len - 0.4); b.bedGain.gain.linearRampToValueAtTime(0.0001, t0 + lead + len); }
  return { len: lead + len, lead, marks, job };
}
// ---------------- live engine: one sound at a time ----------------
let ctx = null, master = null, now = null, token = 0, helper = null;
function wav() { // 0.5 s of silence: keeps an iPhone playing with the silent switch on (this page only, never the game)
  const m = 4000, b = new Uint8Array(44 + m), v = new DataView(b.buffer), w = (o, s) => { for (let i = 0; i < s.length; i++) b[o + i] = s.charCodeAt(i); };
  w(0, "RIFF"); v.setUint32(4, 36 + m, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, "data"); v.setUint32(40, m, true); b.fill(128, 44);
  return "data:audio/wav;base64," + btoa(String.fromCharCode(...b));
}
function unlock() {
  try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch { /* not on this browser */ }
  try {
    if (!helper) { helper = document.createElement("audio"); helper.setAttribute("playsinline", ""); helper.loop = true; helper.src = wav(); }
    if (helper.paused) { const q = helper.play(); if (q && q.catch) q.catch(() => {}); }
  } catch { /* helper only */ }
  if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); master = vol(ctx, ctx.destination, 1); }
  if (ctx.state !== "running") { const q = ctx.resume(); if (q && q.catch) q.catch(() => {}); }
  const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, ctx.sampleRate); s.connect(ctx.destination); s.start(0);
}
function stop() {
  token++;
  if (helper) helper.pause();
  if (!now) return;
  const n = now; now = null;
  clearInterval(n.timer); n.btn.classList.remove("on"); n.btn.setAttribute("aria-pressed", "false");
  n.g.gain.setTargetAtTime(0, ctx.currentTime, 0.015); setTimeout(() => n.g.disconnect(), 200);
  $("#what").textContent = "Nothing playing"; $("#time").textContent = ""; $("#fill").style.width = "0"; $("#marks").textContent = ""; $("#job").hidden = true;
}
async function play(b, btn, label) {
  const same = now && now.btn === btn; stop(); if (same) return;
  unlock(); const my = token; $("#what").textContent = "Loading…";
  let L; try { L = await loadAll(ctx, idsOf(b)); } catch { $("#what").textContent = "This sound did not load"; return; }
  if (my !== token) return;
  const g = vol(ctx, master, 1), t0 = ctx.currentTime + 0.08, sc = scene(ctx, g, L, b, t0, Math.floor(Math.random() * 1e6));
  btn.classList.add("on"); btn.setAttribute("aria-pressed", "true"); $("#what").textContent = label;
  for (const m of sc.marks) { const i = el("i"); i.style.left = ((sc.lead + m) / sc.len) * 100 + "%"; $("#marks").append(i); }
  now = { g, btn, job: sc.job, timer: 0 }; const n = now;
  if (sc.job) { $("#job").hidden = false; $("#ring").textContent = "Step out (pause)"; }
  const tick = () => {
    const t = ctx.currentTime, j = sc.job;
    if (!j) { $("#fill").style.width = Math.min(100, ((t - t0) / sc.len) * 100) + "%"; $("#time").textContent = Math.max(0, t - t0).toFixed(1) + " s"; if (t > t0 + sc.len + 0.15) stop(); return; }
    j.step(t + 0.2);
    $("#fill").style.width = Math.min(100, (j.held / j.T) * 100) + "%"; $("#time").textContent = j.doneAt !== null ? "done" : `${Math.min(j.T, Math.floor(j.held))} of ${j.T} s${j.on ? "" : ", paused"}`;
    if (j.doneAt !== null && t > j.doneAt + 2.4) stop();
  };
  if (sc.job) $("#marks").textContent = "";
  tick(); n.timer = setInterval(tick, 60);
}
document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });

// ---------------- picks: one per sound, and the answer as text ----------------
const KEY = "dead-city-sounds-2", picks = {}, why = {}; // picks[slot] = a code or "none"
try { const o = JSON.parse(localStorage.getItem(KEY) || "{}"); Object.assign(picks, o.picks); Object.assign(why, o.why); } catch { /* the page works without memory */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ picks, why })); } catch { /* as above */ } };
function answer() {
  return "Sounds, round 2\n" + SLOTS.map((s) => {
    const p = picks[s.code], w = (why[s.code] || "").trim().replace(/\s+/g, " ");
    if (!p) return `${s.code}: not picked yet`;
    return p === "none" ? `${s.code}: none${w ? ", because " + w : ""}` : p + (w ? ` (note: ${w})` : "");
  }).join("\n");
}
function show() {
  for (const b of document.querySelectorAll("[data-pick]")) {
    const on = picks[b.dataset.slot] === b.dataset.pick; b.setAttribute("aria-pressed", String(on)); b.classList.toggle("sel", on);
    b.textContent = b.dataset.pick === "none" ? (on ? "✓ None of these" : "None of these") : on ? `✓ Picked ${b.dataset.pick}` : `Pick ${b.dataset.pick}`;
    const card = b.closest(".card"); if (card && b.dataset.pick !== "none") card.classList.toggle("picked", on);
  }
  $("#mine").textContent = SLOTS.map((s) => (picks[s.code] === "none" ? `${s.code}: none` : picks[s.code] || `${s.code}: ?`)).join(" · ");
  $("#answer").value = answer(); $("#copy").textContent = "Copy answer";
}
function choose(slot, code) { if (picks[slot] === code) delete picks[slot]; else picks[slot] = code; save(); show(); }
function pickButton(slot, code) {
  const b = el("button", "pick"); b.type = "button"; b.dataset.slot = slot; b.dataset.pick = code; b.addEventListener("click", () => choose(slot, code)); return b;
}
function noneBox(s) {
  const d = el("div", "card none"), l = el("label", "", "None, because…"), t = el("textarea"); t.id = "why-" + s.code; l.htmlFor = t.id; t.rows = 2; t.value = why[s.code] || "";
  t.placeholder = s.hint;
  // writing a reason with nothing picked means none; with a pick, the text goes along as a note
  t.addEventListener("input", () => { why[s.code] = t.value; if (t.value.trim() && !picks[s.code]) picks[s.code] = "none"; save(); show(); });
  d.append(l, t, pickButton(s.code, "none"), el("p", "meas", "If you picked one and write here too, your words go along as a note.")); return d;
}
async function copy() {
  const text = answer(), box = $("#answer"); let ok = false; box.value = text;
  try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); ok = true; } } catch { /* refused: try the old way */ }
  $("#fallback").hidden = false;
  if (!ok) { box.focus({ preventScroll: true }); box.select(); box.setSelectionRange(0, text.length); try { ok = document.execCommand("copy"); } catch { ok = false; } }
  $("#copy").textContent = ok ? "Copied ✓" : "Copy it below"; $("#say").textContent = ok ? "Copied. Paste it in the chat. This is what it says:" : "Your browser refused the copy. Hold your finger on the text, then Copy:";
}

// ---------------- the page ----------------
const esc = (v) => (v === undefined ? "" : v);
function button(b, text, sub, label) {
  const e = el("button", "play" + (b.fight ? " fight" : "")); e.type = "button"; e.setAttribute("aria-pressed", "false"); e.dataset.key = b.key;
  e.append(el("span", "t", text)); if (sub) e.append(el("span", "s", sub));
  e.addEventListener("click", () => void play(b, e, label)); return e;
}
const ALL = [];
function build() {
  const root = $("#slots");
  for (const s of SLOTS) {
    const sec = el("section", "slot"); sec.id = s.code; sec.append(el("h2", "", s.title));
    sec.append(el("p", "", s.what)); if (s.ask) sec.append(el("p", "ask", s.ask));
    for (const o of s.options) {
      const card = el("div", "card" + (o.rec ? " rec" : "")), h = el("h3"); h.append(el("b", "", o.code), document.createTextNode(" " + o.name)); if (o.old) h.append(el("i", "", "round 1")); if (o.rec) h.append(el("em", "", "I recommend"));
      card.append(h, el("p", "", o.how)); card.dataset.code = o.code;
      for (const row of o.rows) {
        if (row.name) card.append(el("div", "look", row.name));
        const bs = el("div", "btns"); if (row.buttons.length % 2) bs.classList.add("odd");
        for (const b of row.buttons) { ALL.push(b); bs.append(button(b, b.text, b.sub, `${o.code} ${row.name ? row.name + " " : ""}· ${b.text}`)); }
        card.append(bs);
      }
      if (LEVELS.note && LEVELS.note[o.code]) card.append(el("p", "meas", LEVELS.note[o.code]));
      card.append(pickButton(s.code, o.code));
      sec.append(card);
    }
    sec.append(noneBox(s));
    root.append(sec); const a = el("a", "", s.short); a.href = "#" + s.code; $("#jump").append(a);
  }
  const bed = { key: "bed", bedOnly: 12, fight: true, bed: 4 }; ALL.push(bed);
  $("#test").append(button({ key: "beep", beep: true }, "Sound test", "a 1 second beep", "Sound test"), button(bed, "Only the fight", "12 seconds, nothing new in it", "Only the fight"));
  const beep = $("#test button"), clone = beep.cloneNode(true); beep.replaceWith(clone);
  clone.addEventListener("click", () => {
    stop(); unlock(); const g = vol(ctx, master, 0), t = ctx.currentTime + 0.05, o = ctx.createOscillator(); o.frequency.value = 440; o.connect(g); g.gain.linearRampToValueAtTime(0.15, t + 0.02); g.gain.setValueAtTime(0.15, t + 0.95); g.gain.linearRampToValueAtTime(0, t + 1); o.start(t); o.stop(t + 1.05);
    clone.classList.add("on"); $("#what").textContent = "Sound test"; now = { g, btn: clone, job: null, timer: setInterval(() => { if (ctx.currentTime > t + 1.1) stop(); }, 60) };
  });
  $("#stop").addEventListener("click", stop);
  $("#copy").addEventListener("click", () => void copy()); $("#hide").addEventListener("click", () => { $("#fallback").hidden = true; });
  $("#ring").addEventListener("click", () => { if (!now || !now.job) return; now.job.on = !now.job.on; $("#ring").textContent = now.job.on ? "Step out (pause)" : "Step back in"; });
  $("#skip").addEventListener("click", () => { if (now && now.job) { now.job.held = Math.max(now.job.held, now.job.T - 5); } });
  for (const r of DATA.CREDITS) { const tr = el("tr"), a = el("a", "", r.name); a.href = r.url; a.target = "_blank"; a.rel = "noopener"; const td = el("td"); td.append(a); tr.append(td, el("td", "", r.author), el("td", "", esc(r.used))); $("#credits").append(tr); }
}
build(); show();

// ---------------- for check-2.mjs ----------------
window.__e14 = {
  keys: ALL.map((b) => b.key),
  state: () => ({ on: document.querySelectorAll(".on").length, what: $("#what").textContent, ctx: ctx && ctx.state, held: now && now.job ? now.job.held : null }),
  /** Renders button `key` (or only its cue / only the fight) → base64 of interleaved 32-bit stereo. pauses: [[from, to] s of sound time]. */
  async render(key, only, { pauses = [], at, bed, tail = 0.2 } = {}) {
    const b = { ...ALL.find((q) => q.key === key) }; if (at) b.at = at; if (bed !== undefined) b.bed = bed;
    const probe = new OfflineAudioContext(1, 1, 44100), L = await loadAll(probe, idsOf(b));
    const dc = new OfflineAudioContext(2, 128, 44100), dry = scene(dc, dc.destination, L, { ...b }, 0).len;
    const extra = pauses.reduce((s, [p, q]) => s + q - p, 0), c = new OfflineAudioContext(2, Math.ceil((dry + extra + tail) * 44100), 44100);
    const sc = scene(c, c.destination, L, b, 0, 1, only);
    if (sc.job) for (let t = sc.lead; t < dry + extra; t += STEP) { sc.job.on = !pauses.some(([p, q]) => t - sc.lead >= p && t - sc.lead < q); sc.job.step(t + 1e-6); }
    const r = await c.startRendering(), l = r.getChannelData(0), h = r.getChannelData(1), f = new Float32Array(l.length * 2);
    for (let i = 0; i < l.length; i++) { f[2 * i] = l[i]; f[2 * i + 1] = h[i]; }
    const u = new Uint8Array(f.buffer); let s = ""; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
    return { lead: sc.lead, marks: sc.marks, b64: btoa(s) };
  },
};
