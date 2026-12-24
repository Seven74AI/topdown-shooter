# Measures what check-2.mjs rendered (nobody listens). Writes levels-2.json (the page's grey lines).
import json, os, re, sys
from dsp import *
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); W = sys.argv[1] + "/r/"
info = json.load(open(W + "info.json"))
code = open(HERE + "/src/check.py").read()   # round 1's measuring functions, unchanged
exec(code[code.index("def st("):code.index("note, bad")])
rms = lambda y: db(np.sqrt(np.mean(y ** 2)) + 1e-9)
lufs = lambda y: -0.691 + 10 * np.log10(np.mean(sum(kweight(y[:, c]) ** 2 for c in (0, 1))) + 1e-12)
def cen(y): X = np.abs(np.fft.rfft(y)) ** 2; return (np.fft.rfftfreq(len(y), 1 / SR) * X).sum() / X.sum()
note = {}; bad = []
def say(ok, what): bad.append(what) if not ok else None
word = lambda v: f"{v:+.0f} dB".replace("-", "−")
pk = [(db(np.abs(st(k)).max()), k) for k in info]; print("loudest buttons", [(k, round(float(p), 1)) for p, k in sorted(pk)[-4:]]); say(max(pk)[0] < 0, "clips")
print("== generator, each 2 s: loudness, spectral centre, how far it stands out of the fight (typical / worst)")
for k in ("OG-A", "OG-B", "OG-D", "OG-E"):
    cue = st(k + "_fight@cue")[n(2):]; dry = st(k); T = range(0, 20, 2)
    lv = [lufs(dry[n(t + 0.2):n(t + 2)]) for t in T]; ce = [cen(dry[n(t + 0.2):n(t + 2)].sum(1)) for t in T]; so = [standout(cue[n(t + 0.3):n(t + 2)]) for t in T]
    print(f"  {k}: LUFS {np.round(lv, 1)}\n        centre {np.round(ce).astype(int)}\n        stands out {[f'{np.median(s):+.0f}/{s.min():+.0f}' for s in so]}")
    if k in ("OG-D", "OG-E"): say(min(np.diff(lv)) > -0.5 and lv[-1] > lv[0] + 3, k + " does not rise")
    a, z = so[1], so[-1]; m = min(np.median(s) for s in so[1:])
    note[k] = f"Measured in the fight: {word(np.median(a))} over it near the start, {word(np.median(z))} at the end (worst moment {word(min(s.min() for s in so[1:]))})."
print("== generator pauses: level while paused; after stepping back in, the same as if nobody had left?")
for k in ("OG-D", "OG-E"):
    whole = st(k + "@none")
    for name, (at, back) in dict(mid=(8, 11), early=(0.24, 2.24), join=(6.56, 8.56), flutter=(6, 10.6)).items():
        x = st(f"{k}@{name}"); shift = 12 * 0.2 if name == "flutter" else back - at; t = back + 1.2; u = t - shift
        d, dc = lufs(x[n(t):n(t + 2)]) - lufs(whole[n(u):n(u + 2)]), cen(x[n(t):n(t + 2)].sum(1)) / cen(whole[n(u):n(u + 2)].sum(1))
        click = max(np.abs(hp(x[n(e) - n(0.05):n(e) + n(0.1)].sum(1), 7000)).max() for e in (at, back)); usual = np.abs(hp(x[n(12):n(18)].sum(1), 7000)).max()
        print(f"  {k} {name:8} paused {lufs(x[n(at + 0.8):n(back)]) - lufs(x[n(max(0, at - 1)):n(at)]) if back - at > 1 and name != 'flutter' else float('nan'):+.0f} dB; after: level {d:+.2f} dB, centre ×{dc:.3f}; hiss at the edges {db(click / usual):+.0f} dB against the sound's own")
        say(abs(d) < 1 and abs(dc - 1) < 0.05, f"{k} {name} does not come back")
print("== done signals: length, and how far the prop's ending (first 0.28 s) and the signal (after 0.30 s) stand out")
sig = {}
for c in "BCDEFG":
    v, v0 = [], []
    for prop in ("generator", "truck", "radio"):
        x = st(f"OD-{c}-{prop}_fight@cue")[n(2):]; at = 0.22 if c == "B" else 0.30; s = standout(x[n(at):n(at + 1.1)]); e = standout(x[:n(0.2)]); v.append(s); v0.append(e)
        print(f"  OD-{c} {prop:9} peak {db(np.abs(st(f'OD-{c}-{prop}')).max()):6.1f}  loudest 0.4 s {loud2(st(f'OD-{c}-{prop}')):6.1f}  ending {np.median(e):+.0f}/{e.min():+.0f}  signal {np.median(s):+.0f}/{s.min():+.0f} dB")
    a = np.concatenate(v); t, w = np.median(a), a.min(); how = "clear" if w >= 3 else "mostly clear, a loud moment can cover it" if t >= 3 else "about level with the fight, can be covered"; L = ""
    if c != "B":
        y = st(f"OD-{c}-signal").sum(1); e = db(env(y, 10)); q = np.where(e > e.max() - 25)[0]; L = (q[-1] - q[0]) / SR; say(0.4 <= L <= 1.2, f"OD-{c} lasts {L:.2f}"); sig[f"OD-{c}"] = y; L = f"Lasts {L:.1f} s. "
    note[f"OD-{c}"] = f"{L}Measured in the fight: {how} ({word(t)}, worst moment {word(w)})."
print("== likeness of the first 1.2 s, level by level in third-octaves over 12 slices (1 = the same shape)")
G = HERE + "/../../../../apps/client/src/audio/clips/"
sig |= {"bag of coins BK-B": read(HERE + "/clips/BK-B.mp3"), "church bell TW-A": read(HERE + "/clips/TW-A.mp3"), "extraction anvil": read(G + "m_anvil.mp3"), "boss hit": read(G + "m_hit_dark.mp3"), "car alarm A": read(G + "e_car_alarm_a.mp3"), "crate lands": read(G + "e_crate.mp3")}
def shape(y):
    y = fit(from_onset(y, -30), 1.2); m = np.array([bands(np.stack([p, p], 1)).mean(0) for p in np.split(y[: len(y) // 12 * 12], 12)]); m = np.maximum(10 * np.log10(m / m.max()), -50); return (m - m.mean()).ravel()
sh = {k: shape(v) for k, v in sig.items()}; names = list(sh); new = [k for k in names if k.startswith("OD")]
print(" " * 20, *new)
for k in names: print(f"  {k:18}", *[f"{np.dot(sh[k], sh[j]) / np.linalg.norm(sh[k]) / np.linalg.norm(sh[j]):.2f}" for j in new])
print("BAD:", bad); json.dump({"note": note}, open(HERE + "/levels-2.json", "w"), indent=1, ensure_ascii=False); sys.exit(bool(bad))
