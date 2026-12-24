/** The proposal page: reads the baked atlases, plays the actions, collects picks by code. */
import { ALL, REFS_META } from "@all";
import { type ActionDef, type G, type Zombie } from "./lib";
import { drawAction, put, street, type PicOf } from "./stage";
interface Meta { frames: Record<string, number[]>; layers: Record<string, string[]> }
interface Entry { z: Zombie; m: Meta }
const all = ALL as unknown as Entry[];
const $ = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = "", cls = ""): HTMLElementTagNameMap[K] { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; }
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const DPR = Math.min(2, devicePixelRatio || 1);

// ── pictures ──
const load = (id: string): Promise<HTMLCanvasElement> => new Promise((ok, no) => { const i = new Image(); i.onload = () => { const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; c.getContext("2d")!.drawImage(i, 0, 0); ok(c); }; i.onerror = () => no(new Error("picture " + id)); i.src = `atlas/${id}.webp`; });
/** Frames are cropped in the atlas: put back in their full square once, then kept. */
function pics(m: Meta, img: HTMLCanvasElement, poses: Record<string, { n: number; loop: boolean }>): PicOf {
  const cache = new Map<string, HTMLCanvasElement>();
  return (frame, look, k, glow) => {
    const p = poses[frame];
    if (!p) return null;
    const i = p.loop ? Math.floor((((k % 1) + 1) % 1) * p.n + 1e-6) % p.n : Math.round(Math.min(1, Math.max(0, k)) * (p.n - 1));
    const id = `${frame}/${look}/${i}${glow ? "/g" : ""}`;
    const f = m.frames[id];
    if (!f) return null;
    let c = cache.get(id);
    if (!c) { c = document.createElement("canvas"); c.width = c.height = f[6]!; c.getContext("2d")!.drawImage(img, f[0]!, f[1]!, f[2]!, f[3]!, f[4]!, f[5]!, f[2]!, f[3]!); cache.set(id, c); }
    return { c, sx: 0, sy: 0, sw: c.width, sh: c.height, wM: f[7]! };
  };
}
const refPoses = { "ref:survivor": { n: 1, loop: true }, "ref:walker": { n: 10, loop: true }, "ref:runner": { n: 10, loop: true }, "ref:brute": { n: 1, loop: true } };
let refPic: PicOf = () => null;

// ── live canvases: only what is on screen is redrawn ──
interface Live { c: HTMLCanvasElement; aspect: number; draw(g: G, w: number, h: number, t: number): void; on: boolean; moving: boolean }
const lives = new Map<Element, Live>();
const io = new IntersectionObserver((es) => { for (const e of es) { const l = lives.get(e.target); if (l) { l.on = e.isIntersecting; if (l.on) paint(l, performance.now() / 1000); } } }, { rootMargin: "120px" });
function paint(l: Live, t: number): void {
  const w = Math.round(l.c.clientWidth * DPR);
  if (!w) return;
  const h = Math.round(w / l.aspect);
  if (l.c.width !== w || l.c.height !== h) { l.c.width = w; l.c.height = h; }
  l.draw(l.c.getContext("2d")!, w, h, t);
}
function live(c: HTMLCanvasElement, aspect: number, draw: Live["draw"], moving = true): Live { const l: Live = { c, aspect, draw, on: false, moving }; c.style.aspectRatio = String(aspect); lives.set(c, l); io.observe(c); return l; }
const ro = new ResizeObserver(() => { for (const l of lives.values()) if (l.on) paint(l, performance.now() / 1000); });
ro.observe(document.body);
let last = 0;
function tick(ms: number): void { requestAnimationFrame(tick); if (ms - last < 32) return; last = ms; if (!still) for (const l of lives.values()) if (l.on && l.moving) paint(l, ms / 1000); }

// ── picks ──
const KEY = "new-zombies-picks";
const picks = new Set<string>();
try { for (const p of JSON.parse(localStorage.getItem(KEY) ?? "[]") as string[]) picks.add(p); } catch { /* no storage */ }
const codes = (): string[] => all.flatMap((e) => e.z.looks.map((l) => l.code)).filter((c) => picks.has(c));
function showPicks(): void {
  const c = codes();
  $("picks").textContent = c.length ? `Picked: ${c.join(", ")}` : "No picks yet.";
  document.querySelectorAll<HTMLButtonElement>("button[data-code]").forEach((b) => { const on = picks.has(b.dataset.code!); b.setAttribute("aria-pressed", String(on)); b.textContent = on ? `${b.dataset.code} picked` : `Pick ${b.dataset.code}`; });
  try { localStorage.setItem(KEY, JSON.stringify([...picks])); } catch { /* no storage */ }
}
$("copy").addEventListener("click", () => { const b = $("copy"); const s = codes().join(", ") || "none"; navigator.clipboard.writeText(s).then(() => { b.textContent = "Copied"; }, () => { b.textContent = "Select the codes to copy"; }); setTimeout(() => { b.textContent = "Copy my picks"; }, 1800); });

const UP = -Math.PI / 2;
function section(e: Entry, img: HTMLCanvasElement): PicOf {
  const { z, m } = e;
  const poses: Record<string, { n: number; loop: boolean }> = {};
  for (const p of z.poses) poses[p.id] = { n: p.frames, loop: !!p.loop };
  const own = pics(m, img, poses);
  const pic: PicOf = (f, l, k, g) => (f.startsWith("ref:") ? refPic(f, 0, k, g) : own(f, l, k, g));
  const s = $(z.id);
  s.replaceChildren();
  s.append(el("h2", z.name), el("p", z.idea, "idea"), el("p", z.does));
  const looks = el("div", "", "looks");
  const first = z.poses[0]!;
  z.looks.forEach((l, i) => {
    const card = el("div", "", "look");
    const c = el("canvas");
    c.setAttribute("role", "img"); c.setAttribute("aria-label", `${z.name}, look ${l.code}: ${l.name}`);
    card.append(c);
    live(c, 1, (g, w, h, t) => { g.drawImage(street(w, h, 90), 0, 0); put(g, pic, { frame: first.id, x: 0, y: 0, rot: UP, k: still ? 0.25 : t * 0.7 }, i, w / 2, h / 2, w / (2 * z.extentM * 1.02)); }, !!first.loop);
    const d = el("div");
    const b = el("button"); b.dataset.code = l.code;
    b.addEventListener("click", () => { if (!picks.delete(l.code)) picks.add(l.code); showPicks(); });
    d.append(el("b", `${l.code} ${l.name}`), el("p", l.note, "soft"), b);
    card.append(d); looks.append(card);
  });
  s.append(looks);
  // game size
  const gs = el("div", "", "size");
  const gc = el("canvas"); gc.setAttribute("role", "img"); gc.setAttribute("aria-label", `${z.name} at the size it has on a phone, among Walkers, a Brute and a survivor`);
  gs.append(gc, el("small", `As small as on your phone. ${z.sees}`));
  live(gc, innerWidth < 620 ? 2.4 : 5, (g, w, h, t) => {
    const pxm = 36 * DPR;
    g.drawImage(street(w, h, pxm), 0, 0);
    const k = still ? 0.25 : t * 0.7;
    const W2 = w / pxm / 2;
    for (const [f, x, y, l] of [["ref:walker", -0.88, -1.1, 0], ["ref:walker", -0.8, 1.2, 0], ["me", -0.55, 0, 0], ["ref:walker", -0.3, -1.2, 0], ["me", -0.05, 0.95, 1], ["ref:survivor", 0.2, -0.1, 0], ["ref:walker", 0.42, 1.2, 0], ["me", 0.55, -0.7, 2], ["ref:brute", 0.82, 0.6, 0]] as const) {
      const X = x * W2;
      put(g, pic, { frame: f === "me" ? first.id : f, x: X, y, rot: f === "ref:survivor" ? Math.PI : Math.atan2(-0.1 - y, 0.2 * W2 - X), k: k + x }, l, w / 2, h / 2, pxm);
    }
  });
  s.append(gs);
  // actions
  s.append(el("h3", "What it does"));
  let act: ActionDef = z.actions[0]!;
  let look = 0, speed = 1, clock = 0, prev = 0, play = !still;
  const acts = el("div", "", "row"), ctl = el("div", "", "row");
  const cv = el("canvas"); cv.setAttribute("role", "img"); cv.className = "stage";
  const goal = el("p", "", "goal"), keys = el("div", "", "keys"), jobs = el("ul");
  const v = z.actions.reduce((a, b) => { const w = b.view ?? [3.2, 1.8]; return [Math.max(a[0], w[0]), Math.max(a[1], w[1])]; }, [0, 0] as [number, number]);
  const mainL = live(cv, v[0] / v[1], (g, w, h, t) => { const dt = Math.min(0.1, t - prev); prev = t; if (play) clock = (clock + dt * speed) % act.seconds; const vw = act.view ?? [3.2, 1.8]; drawAction(g, pic, act, clock, look, 0, 0, w, h, Math.min(w / 2 / vw[0], h / 2 / vw[1])); });
  let keyLives: HTMLCanvasElement[] = [];
  const btn = (box: HTMLElement, label: string, on: () => boolean, f: () => void): void => { const b = el("button", label); b.setAttribute("aria-pressed", String(on())); b.addEventListener("click", () => { f(); [...box.children].forEach((x) => x.dispatchEvent(new Event("sync"))); }); b.addEventListener("sync", () => b.setAttribute("aria-pressed", String(on()))); box.append(b); };
  const setAct = (a: ActionDef): void => {
    act = a; clock = 0;
    goal.textContent = a.goal; cv.setAttribute("aria-label", `${z.name}: ${a.name}`);
    for (const c of keyLives) { io.unobserve(c); lives.delete(c); }
    keyLives = []; keys.replaceChildren();
    const vw = a.view ?? [3.2, 1.8];
    for (const [t, txt] of a.keys) { const f = el("figure"); const c = el("canvas"); f.append(c, el("figcaption", `${t.toFixed(1)} s: ${txt}`)); keys.append(f); keyLives.push(c); live(c, vw[0] / vw[1], (g, w, h) => drawAction(g, pic, a, t, look, 0, 0, w, h, w / 2 / vw[0]), false); }
    jobs.replaceChildren(...a.parts.map(([p, j]) => { const li = el("li"); li.append(el("b", p + ": "), j); return li; }));
  };
  const redraw = (): void => { for (const c of [cv, ...keyLives]) { const l = lives.get(c); if (l?.on) paint(l, performance.now() / 1000); } };
  for (const a of z.actions) btn(acts, a.name, () => act === a, () => { setAct(a); redraw(); });
  z.looks.forEach((l, i) => btn(ctl, l.code, () => look === i, () => { look = i; redraw(); }));
  btn(ctl, "Slow motion", () => speed < 1, () => { speed = speed < 1 ? 1 : 0.3; });
  btn(ctl, "Pause", () => !play, () => { play = !play; });
  void mainL;
  s.append(acts, cv, goal, ctl);
  setAct(act);
  s.append(keys);
  const det = (title: string, ...n: HTMLElement[]): void => { const d = el("details"); d.append(el("summary", title), ...n); s.append(d); };
  det("Each part's job in this action", jobs);
  const poseBox = el("div", "", "keys");
  for (const p of z.poses) { const f = el("figure"); const c = el("canvas"); f.append(c, el("figcaption", `${p.label}: ${p.when}`)); poseBox.append(f); live(c, 1, (g, w, h, t) => { g.drawImage(street(w, h, 90), 0, 0); const d = p.frames > 1 ? (t % 1.8) / 1.2 : 1; put(g, pic, { frame: p.id, x: 0, y: 0, rot: UP, k: still ? (p.loop ? 0.25 : 1) : p.loop ? t * 0.7 : Math.min(1, d) }, look, w / 2, h / 2, w / (2 * z.extentM * 1.02)); }); }
  det("Every pose and when it shows", poseBox);
  const ord = el("ol");
  const seen = new Set<string>();
  for (const p of z.poses) for (const n of m.layers[p.id] ?? []) if (!seen.has(n)) { seen.add(n); const li = el("li"); li.append(el("b", n + ": "), z.elements[n] ?? ""); ord.append(li); }
  det("Why each part is there, from bottom to top", ord);
  if (z.notes.length) { const u = el("ul"); z.notes.forEach((n) => u.append(el("li", n))); s.append(el("h3", "To know before you pick"), u); }
  return pic;
}

async function boot(): Promise<void> {
  for (const { z } of all) { const a = el("a", z.name); a.href = "#" + z.id; $("nav").append(a); const s = el("section", "", "w"); s.id = z.id; s.append(el("h2", z.name), el("p", "Loading its pictures…", "soft")); $("app").append(s); }
  refPic = pics(REFS_META as unknown as Meta, await load("refs"), refPoses);
  const own: (PicOf | null)[] = all.map(() => null);
  const hero = live($("hero") as HTMLCanvasElement, innerWidth < 620 ? 1.15 : 2.7, (g, w, h, t) => {
    const small = w / h < 2;
    const cols = small ? 4 : 6, rows = small ? 3 : 2;
    const span = small ? 1.75 : 2.2;
    const pxm = Math.min(w / (cols * span), h / (rows * 1.9));
    g.drawImage(street(w, h, pxm), 0, 0);
    const list: (Entry | null)[] = [...all.slice(0, 5), null, ...all.slice(5)];
    list.forEach((e, i) => {
      const x = ((i % cols) - (cols - 1) / 2 + (i >= (small ? 8 : 6) ? 0.5 : 0)) * span;
      const y = (Math.floor(i / cols) - (rows - 1) / 2) * 1.85;
      if (!e) { put(g, refPic, { frame: "ref:survivor", x, y, rot: Math.PI / 2 }, 0, w / 2, h / 2, pxm); return; }
      const p = own[all.indexOf(e)];
      if (p) put(g, p, { frame: e.z.poses[0]!.id, x, y, rot: Math.PI / 2, k: still ? 0.25 : t * 0.7 + i * 0.13 }, i % 3, w / 2, h / 2, pxm);
    });
  });
  requestAnimationFrame(tick);
  for (let i = 0; i < all.length; i++) {
    const e = all[i]!;
    try { own[i] = section(e, await load(e.z.id)); } catch (err) { $(e.z.id).append(el("p", "Its pictures did not load. Reload the page to try again.")); console.error(err); }
    showPicks();
    if (hero.on) paint(hero, performance.now() / 1000);
  }
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
}
showPicks();
void boot();
