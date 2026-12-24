# Small sound toolbox for make.py: read / write, filters, pitch curves, envelopes, a street echo, a megaphone, loudness.
import subprocess
import numpy as np
from scipy import signal as sg

SR = 44100
def db(x): return 20 * np.log10(np.maximum(x, 1e-12))
def lin(d): return 10 ** (np.asarray(d) / 20)
def n(s): return int(round(s * SR))

def read(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(np.float64)
def write(path, x, kbps=80):
    pcm = (np.clip(x, -1, 1) * 32767).astype("<i2").tobytes()
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(SR), "-ac", "1", "-i", "-", "-c:a", "libmp3lame", "-b:a", f"{kbps}k", "-map_metadata", "-1", path], input=pcm, check=True)

def norm(x, peak=1.0): return x * (peak / (np.max(np.abs(x)) or 1))
def fade(x, a=0.002, b=0.01):
    x = x.copy(); i, o = min(n(a), len(x)), min(n(b), len(x))
    if i: x[:i] *= np.linspace(0, 1, i)
    if o: x[-o:] *= np.linspace(1, 0, o) ** 2
    return x
def fit(x, s):
    m = n(s); return x[:m] if len(x) >= m else np.concatenate([x, np.zeros(m - len(x))])
def flt(x, kind, hz, order=2):
    return sg.sosfilt(sg.butter(order, hz, kind, fs=SR, output="sos"), x)
def hp(x, hz, o=2): return flt(x, "highpass", hz, o)
def lp(x, hz, o=2): return flt(x, "lowpass", hz, o)
def bp(x, a, b, o=2): return flt(x, "bandpass", [a, b], o)
def peak_eq(x, hz, gain_db, q=1.5):
    A, w = 10 ** (gain_db / 40), 2 * np.pi * hz / SR; al = np.sin(w) / (2 * q)
    b = [1 + al * A, -2 * np.cos(w), 1 - al * A]; a = [1 + al / A, -2 * np.cos(w), 1 - al / A]
    return sg.lfilter(np.array(b) / a[0], np.array(a) / a[0], x)
def sat(x, k): return np.tanh(x * k) / np.tanh(k)

def rate(x, r, s=None):
    """Plays x at speed r (a number, or [(time s, speed), ...] over the output) as a sampler does: pitch follows speed."""
    if np.isscalar(r): m = int(len(x) / r) if s is None else n(s); pos = np.arange(m) * r
    else:
        t, v = zip(*r); m = n(s if s is not None else t[-1]); pos = np.concatenate([[0], np.cumsum(np.interp(np.arange(m) / SR, t, v))[:-1]])
    out = np.interp(pos, np.arange(len(x)), x, right=0.0)
    return out
def stretch(x, s):
    """Same pitch, new length (ffmpeg's atempo in steps)."""
    k = len(x) / n(s); steps = []
    while k < 0.5: steps.append(0.5); k /= 0.5
    while k > 2: steps.append(2.0); k /= 2
    steps.append(k)
    raw = subprocess.run(["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-af", ",".join(f"atempo={v:.6f}" for v in steps), "-f", "f32le", "-"], input=x.astype(np.float32).tobytes(), capture_output=True, check=True).stdout
    return fit(np.frombuffer(raw, np.float32).astype(np.float64), s)
def env(x, ms=30):
    w = np.hanning(n(ms / 1000) | 1); w /= w.sum()
    return np.sqrt(np.maximum(np.convolve(x ** 2, w, mode="same"), 1e-12))
def curve(points, s): t, v = zip(*points); return np.interp(np.arange(n(s)) / SR, t, v)
def ride(x, points_db, ms=60, amount=1.0):
    """Flattens x's own loudness, then gives it the loudness curve points_db [(s, dB), ...]."""
    e = env(x, ms); e = np.maximum(e, e.max() * 0.03)
    return x / e ** amount * lin(curve(points_db, len(x) / SR))[: len(x)]
def decay(x, tau, hold=0.0):
    t = np.arange(len(x)) / SR; return x * np.where(t < hold, 1, np.exp(-(t - hold) / tau))
def sweep_res(x, f0, f1, q=4.0, block=256):
    """A resonance gliding from f0 to f1 Hz over the sound (a throat closing)."""
    out, zi = np.zeros_like(x), np.zeros(2); m = len(x)
    for i in range(0, m, block):
        w = 2 * np.pi * f0 * (f1 / f0) ** (i / m) / SR; al = np.sin(w) / (2 * q); a0 = 1 + al
        out[i:i + block], zi = sg.lfilter([al / a0, 0, -al / a0], [1, -2 * np.cos(w) / a0, (1 - al) / a0], x[i:i + block], zi=zi)
    return out
def mix(s, *parts):
    """parts: (sound, at s, gain)."""
    out = np.zeros(n(s))
    for x, at, g in parts:
        a = n(at); m = min(len(x), len(out) - a)
        if m > 0: out[a:a + m] += x[:m] * g
    return out
_rng = np.random.default_rng(14)
def street(x, tail_s=0.9, wet=0.3, slap=0.045, dark=3200):
    """The game's street: a slap 45 ms later and a short dark tail between buildings."""
    m = n(tail_s); t = np.arange(m) / SR
    ir = np.random.default_rng(7).standard_normal(m) * np.exp(-t / (tail_s / 5)); ir = lp(ir, dark); ir /= np.sqrt(np.sum(ir ** 2))
    w = np.concatenate([np.zeros(n(slap)), np.convolve(x, ir) if len(x) < 2000 else sg.fftconvolve(x, ir)])
    dry = np.concatenate([x, np.zeros(len(w) - len(x))])
    w2 = np.concatenate([np.zeros(n(slap)), lp(x, dark)]); w2 = fit(w2, len(w) / SR)[: len(w)]; w2 = np.concatenate([w2, np.zeros(len(w) - len(w2))])
    return dry + wet * (w * 0.6 + w2 * 0.5)
def megaphone(x, drive=5.0):
    """A battery megaphone: only 500 to 3500 Hz gets through, the horn rings, the little amplifier breaks up."""
    x = norm(hp(lp(x, 4200, 4), 420, 3)); x = sat(x, drive)
    x = peak_eq(peak_eq(x, 1150, 7, 3), 2300, 8, 3.5)
    d = n(0.0034); y = x.copy(); y[d:] += 0.45 * x[:-d]                    # the horn's own echo
    return norm(lp(hp(y, 480, 4), 3500, 6))
def tone(hz, s, tau=None, kind="sine"):
    t = np.arange(n(s)) / SR; ph = 2 * np.pi * (np.cumsum(hz) / SR if np.ndim(hz) else hz * t)
    x = np.sin(ph) if kind == "sine" else 2 / np.pi * np.arcsin(np.sin(ph))
    return x * np.exp(-t / tau) if tau else x
def sub(hz, s=0.2, end=38): 
    t = np.arange(n(s)) / SR; return np.sin(2 * np.pi * np.cumsum(hz * (end / hz) ** (t / s)) / SR) * np.exp(-t / (s / 4)) * np.minimum(1, t / 0.003)
def struck(hz, s=1.2):
    """A struck iron bar in code (its overtones are not in tune, as in real metal)."""
    return sum(tone(hz * k, s, tau) * g for k, g, tau in ((1, 1, 0.32), (2.76, 0.45, 0.16), (5.4, 0.2, 0.07), (0.5, 0.25, 0.25))) * np.minimum(1, np.arange(n(s)) / n(0.002))
def loop(x, s, fold=0.5):
    m, f = n(s), n(fold); x = x[: m + f]; assert len(x) == m + f, (len(x) / SR, s)
    k = np.linspace(0, 1, f); out = x[:m].copy(); out[:f] = x[:f] * np.sqrt(k) + x[m:] * np.sqrt(1 - k)
    return out
def onset(x, thr=-26):
    a = np.abs(x); return int(np.argmax(a > a.max() * lin(thr)))
def cut(x, a, b=None): return x[n(a): None if b is None else n(b)].copy()
def from_onset(x, thr=-26, pre=0.001): return x[max(0, onset(x, thr) - n(pre)):].copy()

def kweight(x):
    x = sg.lfilter([1.53090959966, -2.65116903469, 1.16916686012], [1, -1.66363794, 0.71248619], x)
    return sg.lfilter([1, -2, 1], [1, -1.98916967, 0.98919159], x)
def loud(x, win=0.4):
    """Loudest 0.4 s, K-weighted (LUFS of a mono sound in one channel pair, as the page plays it centred)."""
    k = kweight(x) ** 2; w = n(win)
    if len(k) < w: k = np.concatenate([k, np.zeros(w - len(k))])
    c = np.concatenate([[0], np.cumsum(k)]); return -0.691 + 10 * np.log10(np.max(c[w:] - c[:-w]) / w + 1e-12)
def limit(x, ceil=1.0, rel=0.05):
    g = np.minimum(1, ceil / np.maximum(np.abs(x), 1e-9)); w = n(0.0015); g = -sg.order_filter(-g, np.ones(2 * w + 1), 2 * w)
    g = np.convolve(np.pad(g, w, mode="edge"), np.ones(2 * w + 1) / (2 * w + 1), mode="valid"); return np.clip(x * g, -ceil, ceil)
