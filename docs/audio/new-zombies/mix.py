"""Renders recipes.py into page/clips/*.mp3, manifest.json and credits.md.  python3 docs/audio/new-zombies/mix.py <cache dir>
Sources: Freesound previews, CC0 only (the API key is added by the environment's proxy)."""
import json, os, subprocess, sys, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from recipes import Z
H = os.path.dirname(os.path.abspath(__file__)); C = sys.argv[1]; SR = 44100; os.makedirs(C, exist_ok=True); os.makedirs(H + "/page/clips", exist_ok=True)
ids = sorted({l[0] for z in Z for m in z["moments"] for t in m["takes"] for l in t[2]})
def get(url, path):
    if os.path.exists(path): return
    for k in range(4):
        try: b = urllib.request.urlopen(url, timeout=40).read(); open(path, "wb").write(b); time.sleep(.5); return
        except urllib.error.HTTPError as e: err = e; time.sleep(2 + 3 * k)  # Freesound throttles bursts
    raise err
def src(i):
    j, p = f"{C}/{i}.json", f"{C}/{i}.mp3"
    get(f"https://freesound.org/apiv2/sounds/{i}/?fields=id,name,username,license,url,duration,previews", j)
    d = json.load(open(j)); assert "zero" in d["license"], (i, d["license"])
    get(d["previews"]["preview-hq-mp3"], p)
    x = np.frombuffer(subprocess.run(["ffmpeg", "-v", "error", "-i", p, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout, np.float32).astype(float)
    return i, d, x
S = {i: (d, x) for i, d, x in ThreadPoolExecutor(2).map(src, ids)}
def band(x, hp, lp):
    X = np.fft.rfft(x, len(x) * 2); f = np.fft.rfftfreq(len(x) * 2, 1 / SR)
    g = 1 / np.sqrt(1 + (hp / np.maximum(f, 1e-3)) ** 4)
    if lp: g = g / np.sqrt(1 + (f / lp) ** 4)
    return np.fft.irfft(X * g)[:len(x)]
def layer(l):
    i, st, dur, rate, db, at, hp, lp = l; x = S[i][1]
    a = int(st * SR); n = min(int(dur * SR), int((len(x) - a) / rate) - 1); assert n > SR * .05, l
    y = np.interp(a + np.arange(n) * rate, np.arange(len(x)), x); y = band(y, hp, lp)
    f1, f2 = int(.004 * SR), min(n // 4, int(.12 * SR)); y[:f1] *= np.linspace(0, 1, f1); y[-f2:] *= np.linspace(1, 0, f2) ** 1.5
    w = int(.05 * SR); e = np.sqrt(np.convolve(y ** 2, np.ones(w) / w, "same")).max() + 1e-9  # loudest 50 ms = 0 dB
    return int(at * SR), y / e * 10 ** (db / 20)
def out(x, name, kb=64):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(SR), "-ac", "1", "-i", "-", "-b:a", f"{kb}k", f"{H}/page/clips/{name}.mp3"], input=(np.clip(x, -1, 1) * 32767).astype("<i2").tobytes(), check=True)
man = {}
def take(m, t):
    ls = [layer(l) for l in t[2]]; y = np.zeros(max(a + len(q) for a, q in ls))
    for a, q in ls: y[a:a + len(q)] += q
    w = int(.05 * SR); e = np.sqrt(np.convolve(y ** 2, np.ones(w) / w, "same")).max()
    y = np.tanh(y / e * 10 ** ((m["level"] - 9) / 20) * 1.15) / 1.15  # both takes of a moment equally loud, soft limit
    out(y, f"{m['id']}_{t[0]}"); env = [20 * np.log10(np.sqrt((y[k:k + 4410] ** 2).mean()) + 1e-6) for k in range(0, len(y), 4410)]
    bars = "".join(" .:-=+*#%@"[int(np.clip((v + 60) / 5.5, 0, 9))] for v in env)
    X = np.abs(np.fft.rfft(y)) ** 2; c = np.cumsum(X) / X.sum(); f = np.fft.rfftfreq(len(y), 1 / SR)
    return m["id"] + t[0], dict(s=round(len(y) / SR, 2), peak=round(float(np.abs(y).max()), 2), mid=int(f[np.searchsorted(c, .5)]), low=round(float(X[f < 120].sum() / X.sum()), 2), shape=bars)
for k, v in ThreadPoolExecutor(4).map(lambda a: take(*a), [(m, t) for z in Z for m in z["moments"] for t in m["takes"]]): man[k] = v; print(k, v)
# the background: rain, wind and Walkers, from the game's own clips, so a sound is judged in a fight and not in silence
G = os.path.join(H, "../../../apps/client/src/audio/clips/")
def own(n): return np.frombuffer(subprocess.run(["ffmpeg", "-v", "error", "-i", G + n + ".mp3", "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout, np.float32)
bed = np.zeros(SR * 12)
for n, db in (("rain_drizzle", -18), ("amb_ruins", -20)):
    x = own(n)[:len(bed)]; bed[:len(x)] += x / np.sqrt((x ** 2).mean()) * 10 ** ((db - 12) / 20)
R = np.random.default_rng(4)
for k in range(11):
    x = own("z_walker_a" if k % 2 else "z_walker_b"); a = int(k * SR); x = x[:len(bed) - a]; bed[a:a + len(x)] += x / np.abs(x).max() * 10 ** ((-20 - 8 * R.random()) / 20)
for k in range(16):
    x = own("w_smg_fire"); a = int((3 + (k % 8) * .11 + (k // 8) * 4.5) * SR); bed[a:a + len(x)] += x / np.abs(x).max() * 10 ** (-17 / 20)
out(bed, "bed")
json.dump(man, open(H + "/manifest.json", "w"), indent=1)
with open(H + "/credits.md", "w") as f:
    f.write("# Sound credits: new zombies (proposal page)\n\nAll from Freesound, Creative Commons 0 (any use, no attribution needed), credited anyway. Cut, layered and re-pitched by `mix.py`.\n\n| Freesound id | Name | Author | Used in | URL |\n| --- | --- | --- | --- | --- |\n")
    for i in ids:
        d = S[i][0]; u = [m["id"] + "-" + t[0] for z in Z for m in z["moments"] for t in m["takes"] if any(l[0] == i for l in t[2])]
        f.write(f"| {i} | {d['name'].replace('|', '/')} | {d['username']} | {', '.join(u)} | {d['url']} |\n")
