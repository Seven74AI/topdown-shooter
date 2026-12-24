# Measures what check.mjs rendered (nobody listens): levels, clipping, timing, how far each sound stands out of the fight,
# left / right, loop seams, how the objective sounds rise and pause. Writes levels.json (the page's grey lines).
import glob, json, os, sys
from dsp import *
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); W = sys.argv[1] + "/r/"
info = json.load(open(W + "info.json")); clips = json.load(open(HERE + "/clips/clips.json"))
def st(name): return np.fromfile(W + name + ".f32", np.float32).reshape(-1, 2).astype(np.float64)
def loud2(x, win=0.4):
    k = sum(kweight(x[:, c]) ** 2 for c in (0, 1)); w = min(n(win), len(k)); c = np.concatenate([[0], np.cumsum(k)])
    return -0.691 + 10 * np.log10(np.max(c[w:] - c[:-w]) / n(win) + 1e-12)
# the fight as floats (from the shipped mp3), in third-octave bands every 25 ms
raw = subprocess.run(["ffmpeg", "-v", "error", "-i", HERE + "/bed/fight.mp3", "-f", "f32le", "-"], capture_output=True, check=True).stdout
BED = np.frombuffer(raw, np.float32).reshape(-1, 2).astype(np.float64)
NF, HOP = 2048, n(0.025); F = np.fft.rfftfreq(NF, 1 / SR); C = 1000 * 2 ** (np.arange(-9, 11) / 3); IX = [(F >= c / 2 ** (1 / 6)) & (F < c * 2 ** (1 / 6)) for c in C]
def bands(x):
    w = np.hanning(NF); m = max(1, (len(x) - NF) // HOP + 1); out = np.zeros((m, len(C)))
    for i in range(m):
        s = x[i * HOP:i * HOP + NF]; s = np.pad(s, ((0, NF - len(s)), (0, 0)))
        P = sum(np.abs(np.fft.rfft(s[:, c] * w)) ** 2 for c in (0, 1)); out[i] = [P[k].sum() + 1e-12 for k in IX]
    return out
BB = bands(np.concatenate([BED, BED[:n(12)]])); NB = int(len(BED) / HOP)
AVG = BB[:NB].mean(0)
def standout(cue, offs=None):
    """How far the sound's most telling third-octave (picked slice by slice against the fight's AVERAGE, so a lucky quiet
    moment can't help) is above the fight, dB: the median 25 ms slice, for each start in the fight."""
    q = bands(cue); live = np.where(q.sum(1) > q.sum(1).max() * 10 ** -2.0)[0]; b = np.argmax(q[live] / AVG, 1); v = 10 * np.log10(q[live, b])
    return np.array([np.median(v - 10 * np.log10(BB[o + live, b])) for o in (range(0, NB, 8) if offs is None else offs)])
note, bad = {}, []
print("== every button: peak of the whole mix, clipped samples")
worst = []
for k in info:
    x = st(k); pk = db(np.abs(x).max()); c = int((np.abs(x) >= 1).sum()); worst.append((pk, k, c))
    if c: bad.append((k, "clips", c))
print("  loudest:", [(k, round(p, 1)) for p, k, c in sorted(worst)[-6:]], "| clipping:", sum(c > 0 for _, _, c in worst))
S = {}
for k in sorted(info):
    if not k.endswith("@cue") or k.startswith("O") and not k.startswith("OD"): continue
    i = info[k]; x = st(k)[n(i["lead"]):]; s = standout(x); S[k] = s; L = loud2(x)
    print(f"  {k:30} peak {db(np.abs(x).max()):6.1f}  loudest 0.4 s {L:6.1f}  stands out: typical {np.median(s):+5.1f}  worst moment {s.min():+5.1f} dB")
print("== SB: the breath")
for o in "ABC":
    x = st(f"SB-{o}"); m = x.sum(1); on, last = onset(m, -60), len(m) - onset(m[::-1], -60); e = [db(np.sqrt(np.mean(m[on + n(a):on + n(a + 0.15)] ** 2))) for a in np.arange(0, 1.5, 0.15)]
    c = st(f"SB-{o}_cut").sum(1); q = db(np.sqrt(np.mean(c[n(0.9):n(1.0)] ** 2)) / np.sqrt(np.mean(c[n(0.7):n(0.8)] ** 2)))
    l, r = st(f"SB-{o}_fight@cue"), st(f"SB-{o}_right@cue"); d = lambda y: db(np.sqrt(np.mean(y[:, 0] ** 2)) / np.sqrt(np.mean(y[:, 1] ** 2)))
    pw = [np.median(standout(l[n(2 + a):n(2 + a + 0.3)])) for a in (0, 0.3, 0.6, 0.9, 1.2)]
    print(f"  SB-{o}: sounds from {on / SR:.3f} to {last / SR:.3f} s; level per 0.15 s {np.round(np.array(e) - e[-1], 1)}; 0.1 s after the cut {q:.0f} dB; left-right {d(l):+.1f} / {d(r):+.1f} dB; stands out per 0.3 s {np.round(pw, 1)}")
print("== RS: the hit")
for k in ("RS-A-police", "RS-A-door", "RS-B-police", "RS-B-door"):
    m = st(k).sum(1); on = onset(m, -40); hf = np.abs(hp(m, 3000)); e = np.convolve(m ** 2, np.ones(n(0.004)) / n(0.004), "same"); w = slice(on + n(0.37), on + n(0.47)); j = np.argmax(np.diff(np.log(e[w] + 1e-9)[::20])) * 20
    print(f"  {k}: starts {on / SR:.3f} s, steepest rise at {(j + n(0.37)) / SR:.3f} s after")
print("== RB: spectral centre and length of a hit; flesh for comparison")
def cen(y): X = np.abs(np.fft.rfft(y)) ** 2; return (np.fft.rfftfreq(len(y), 1 / SR) * X).sum() / X.sum()
def l20(y): e = env(y, 5); a = np.where(e > e.max() * 0.1)[0]; return (a[-1] - a[0]) / SR * 1000
for k in [q for q in clips if q.startswith("RB")]:
    x = read(f"{HERE}/clips/{k}.mp3"); y = [x[n(i * 0.4):n(i * 0.4 + 0.35)] for i in range(4)]; print(f"  {k}: centre {[round(cen(v)) for v in y]} Hz, −20 dB after {[round(l20(v)) for v in y]} ms")
for k in ("z_flesh_hit_a", "z_flesh_hit_b", "z_bite_a", "w_machete_hit"): x = read(f"{HERE}/../../../../apps/client/src/audio/clips/{k}.mp3"); print(f"  game {k}: centre {round(cen(x))} Hz, −20 dB after {round(l20(x))} ms")
print("== objectives: loudness and spectral centre at 5 / 35 / 65 / 95 % (alone), paused level, back at its place")
for k, T in (("OG-A", 20), ("OG-B", 20), ("OT-A", 30), ("OT-B", 30), ("OR-A", 20), ("OR-B", 20)):
    x = st(k); q = st(k + "@pause"); at = [x[n(T * f):n(T * f + 2.4)] for f in (0.05, 0.35, 0.65, 0.87)]; lv = [-0.691 + 10 * np.log10(np.mean(sum(kweight(a[:, c]) ** 2 for c in (0, 1)))) for a in at]
    r = lambda y: db(np.sqrt(np.mean(y ** 2)))
    s = standout(st(k + "_fight@cue")[n(2):n(2 + T)][: n(3.5)]); s2 = standout(st(k + "_fight@cue")[n(2 + T - 4):n(2 + T - 0.5)])
    S[k + "_fight@cue"] = s2
    print(f"  {k}: {np.round(lv, 1)} LUFS, centre {[round(cen(a.sum(1))) for a in at]} Hz; paused {r(q[n(9):n(10.8)]) - r(q[n(6):n(7.9)]):+.0f} dB; stands out start {np.median(s):+.1f} end {np.median(s2):+.1f} dB")
print("== loop seams: jump at the seam against the loop's usual step; level across it")
for k in ("OG-A-hum", "OG-B-hum", "OG-B-arc", "OT-rustle", "OR-A-static", "OR-B-static"):
    x = read(f"{HERE}/clips/{k}.mp3"); a = np.where(np.abs(x) > 1e-4)[0]; x = x[a[0]:a[-1] + 1]; d = np.abs(np.diff(x)); y = np.concatenate([x[-n(0.2):], x[:n(0.2)]]); hfe = lambda z: np.sqrt(np.mean(hp(z, 6000) ** 2)); usual = np.percentile([hfe(x[i:i + n(0.01)]) for i in range(0, len(x) - n(0.02), n(0.01))], 99)
    print(f"  {k}: jump {abs(x[0] - x[-1]):.4f}, usual step 99 % {np.percentile(d, 99):.4f}; hiss at the seam {hfe(y[n(0.195):n(0.205)]) / usual:.2f} × the loop's own 99 %")
b0 = BED[0] - BED[-1]; print("  fight: jump", np.round(np.abs(b0), 4), "usual step 99 %", round(float(np.percentile(np.abs(np.diff(BED[:, 0])), 99)), 4))
print("BAD:", bad)
def word(v): return f"{v:+.0f} dB".replace("-", "−")
groups = {}
for k, s in S.items(): c = "-".join(k.split("_")[0].split("@")[0].split("-")[:2]); groups.setdefault(c, []).append(s) if "scream" not in k and "right" not in k else None
for c, v in groups.items():
    a = np.concatenate(v); t, w = np.median(a), a.min()
    v = "clear in the fight" if w >= 3 else "mostly clear, a loud moment can cover it" if t >= 3 else "about level with the fight, can be covered" if t >= 0 else "covered by the fight"
    note[c] = f"Measured{', in the last seconds of the job (it starts fainter)' if c[:2] in ('OG', 'OT', 'OR') else ''}: {v} ({word(t)}, worst moment {word(w)})."
json.dump({"note": note}, open(HERE + "/levels.json", "w"), indent=1, ensure_ascii=False)
