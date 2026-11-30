# Fetches the R1 candidates from Freesound (CC0 only), trims and encodes them, writes manifest.json + credits.md.
#   python3 docs/audio/proposals/r1/fetch.py [cache_dir]
# The Freesound API key is added by the environment's proxy (none is stored here). Previews (HQ MP3) are used.
import json, math, os, subprocess, sys, time, urllib.parse, urllib.request
import numpy as np
from slots import SLOTS, EXCLUDE

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = sys.argv[1] if len(sys.argv) > 1 else "/tmp/r1cache"
os.makedirs(CACHE, exist_ok=True)
OVERRIDE = json.load(open(os.path.join(HERE, "picks.json"))) if os.path.exists(os.path.join(HERE, "picks.json")) else {}
SR = 44100
FIELDS = "id,name,username,license,duration,avg_rating,num_ratings,num_downloads,tags,previews,url"

def get(url, path):
    if os.path.exists(path): return open(path, "rb").read()
    for i in range(4):
        try:
            data = urllib.request.urlopen(url, timeout=40).read()
            open(path, "wb").write(data); time.sleep(0.4); return data
        except Exception as e:
            print("  retry", e); time.sleep(2 * (i + 1))
    raise RuntimeError(url)

def search(q):
    u = "https://freesound.org/apiv2/search/text/?" + urllib.parse.urlencode({"query": q, "filter": 'license:"Creative Commons 0"', "fields": FIELDS, "page_size": 40})
    return json.loads(get(u, os.path.join(CACHE, "q_" + "".join(c if c.isalnum() else "_" for c in q) + ".json")))["results"]

def bad(r):
    text = (r["name"] + " " + " ".join(r.get("tags", []))).lower()
    return any(w in text.split() or (len(w) > 3 and w in text) for w in EXCLUDE)

def pick(slot, s):
    seen, cands = set(), []
    for qi, q in enumerate(s["q"]):
        for rank, r in enumerate(search(q)):
            if r["id"] in seen or "zero" not in r["license"]: continue
            seen.add(r["id"])
            if not (s["dur"][0] <= r["duration"] <= s["dur"][1]) or bad(r): continue
            score = math.log1p(r["num_downloads"]) + (r["avg_rating"] or 3) * (1 if r["num_ratings"] >= 3 else 0.5) - rank * 0.08 - qi * 0.5
            cands.append((score, r))
    cands.sort(key=lambda x: -x[0])
    if slot in OVERRIDE:  # hand-checked ids (after looking at names, tags and the spectra)
        byid = {r["id"]: r for _, r in cands}
        for f in os.listdir(CACHE):  # any cached search result (the API may be unreachable later)
            if f.startswith("q_"):
                for r in json.load(open(os.path.join(CACHE, f)))["results"]: byid.setdefault(r["id"], r)
        out = []
        for i in OVERRIDE[slot]:
            r = byid.get(i) or json.loads(get(f"https://freesound.org/apiv2/sounds/{i}/?fields={FIELDS}", os.path.join(CACHE, f"s_{i}.json")))
            assert "zero" in r["license"], (slot, i, r["license"])
            out.append(r)
        return out, cands
    out = []
    for _, r in cands:
        if len(out) == 1 and r["username"] == out[0]["username"] and any(c[1]["username"] != out[0]["username"] for c in cands): continue
        out.append(r)
        if len(out) == 2: break
    return out, cands

def decode(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()

def encode(x, path, kbps):
    pcm = (np.clip(x, -1, 1) * 32767).astype("<i2").tobytes()
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(SR), "-ac", "1", "-i", "-", "-c:a", "libmp3lame", "-b:a", f"{kbps}k", "-ar", str(SR), path], input=pcm, check=True)

def trim_sfx(x, mx):
    pk = np.max(np.abs(x)) or 1
    thr = pk * 10 ** (-36 / 20)
    on = int(np.argmax(np.abs(x) > thr))
    x = x[max(0, on - int(0.004 * SR)):]
    # end: where the level stays 45 dB under the peak, or the max length
    env = np.convolve(np.abs(x), np.ones(441) / 441, mode="same")
    above = np.where(env > pk * 10 ** (-45 / 20))[0]
    end = min(len(x), int(mx * SR), (above[-1] + int(0.05 * SR)) if len(above) else len(x))
    x = x[:end].copy()
    f = min(len(x) // 4, int(0.06 * SR))
    if f > 0: x[-f:] *= np.linspace(1, 0, f) ** 2
    x[: int(0.002 * SR)] *= np.linspace(0, 1, int(0.002 * SR))
    return x / (np.max(np.abs(x)) or 1) * 0.89

def make_loop(x, L):
    n, fold = int(L * SR), int(0.6 * SR)
    start = int(len(x) * 0.15)
    if start + n + fold > len(x): start = max(0, len(x) - n - fold)
    seg = x[start:start + n + fold].copy()
    if len(seg) < n + fold: seg = np.concatenate([seg, np.zeros(n + fold - len(seg), np.float32)])
    out = seg[:n].copy()
    k = np.linspace(0, 1, fold)
    out[:fold] = seg[:fold] * np.sqrt(k) + seg[n:n + fold] * np.sqrt(1 - k)
    rms = np.sqrt(np.mean(out ** 2)) or 1
    out = out * (10 ** (-20 / 20) / rms)
    return np.clip(out, -0.95, 0.95)

def spectrum(x):
    X = np.abs(np.fft.rfft(x[: SR * 4] * np.hanning(min(len(x), SR * 4))))
    f = np.fft.rfftfreq(min(len(x), SR * 4), 1 / SR)
    c = float(np.sum(f * X) / (np.sum(X) or 1))
    lo = float(np.sum(X[f < 250] ** 2) / (np.sum(X ** 2) or 1))
    return round(c), round(lo, 3)

manifest = {}
only = set(sys.argv[2].split(",")) if len(sys.argv) > 2 else None
old = json.load(open(os.path.join(HERE, "manifest.json"))) if os.path.exists(os.path.join(HERE, "manifest.json")) else {}
for slot, s in SLOTS.items():
    if only and slot not in only and slot in old:
        manifest[slot] = old[slot]; continue
    chosen, cands = pick(slot, s)
    print(f"{slot}: {len(cands)} usable")
    manifest[slot] = []
    for tag, r in zip("AB", chosen[:2] if len(chosen) > 1 and chosen[0]["id"] != chosen[1]["id"] else chosen[:1] if len(chosen) == 1 else chosen[:2]):
        src = os.path.join(CACHE, f"{r['id']}.mp3")
        get(r["previews"]["preview-hq-mp3"], src)
        x = decode(src)
        y = make_loop(x, s["max"]) if s["kind"] == "loop" else trim_sfx(x, s["max"])
        fn = f"{slot}_{tag}.mp3"
        encode(y, os.path.join(HERE, "clips", fn), 48 if s["kind"] == "loop" else 56)
        cen, lo = spectrum(y)
        manifest[slot].append(dict(file="clips/" + fn, id=r["id"], name=r["name"], author=r["username"], license="CC0 1.0", url=r["url"], src_dur=round(r["duration"], 2), dur=round(len(y) / SR, 2), downloads=r["num_downloads"], rating=round(r["avg_rating"] or 0, 2), centroid_hz=cen, low_share=lo))
        print(f"  {tag} {r['id']} {r['name'][:50]!r} by {r['username']} dl={r['num_downloads']} r={r['avg_rating']:.1f} {r['duration']:.1f}s -> {len(y)/SR:.2f}s cent={cen}Hz low={lo}")
json.dump(manifest, open(os.path.join(HERE, "manifest.json"), "w"), indent=1)
total = sum(os.path.getsize(os.path.join(HERE, c["file"])) for v in manifest.values() for c in v)
print("total", round(total / 1024), "KB in", sum(len(v) for v in manifest.values()), "clips")
with open(os.path.join(HERE, "..", "credits.md"), "w") as f:
    f.write("# Sound credits (R1 proposal page)\n\nEvery recording on `sounds-r1.html`. All are Creative Commons 0 (public domain dedication, any use, no attribution required); credited anyway. Previews downloaded from Freesound, trimmed and re-encoded (MP3 mono 48–56 kbps) by `r1/fetch.py`.\n\n| Clip | Freesound id | Name | Author | Licence | URL |\n| --- | --- | --- | --- | --- | --- |\n")
    for slot, v in manifest.items():
        for i, c in enumerate(v):
            f.write(f"| {slot} {'AB'[i]} | {c['id']} | {c['name'].replace('|', '/')} | {c['author']} | CC0 1.0 | {c['url']} |\n")
