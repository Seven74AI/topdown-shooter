# Fetches the CC0 samples for the music proposal page (Story 9.9) from Freesound, trims / loops and encodes them,
# writes music/manifest.json and music/credits.md.   python3 docs/audio/proposals/music/fetch_music.py [cache_dir]
# Every id is checked to be Creative Commons 0 before use. The API key is added by the environment's proxy.
import json, os, subprocess, sys, time, urllib.request
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = sys.argv[1] if len(sys.argv) > 1 else "/tmp/musiccache"
os.makedirs(CACHE, exist_ok=True)
SR = 44100
F = "id,name,username,license,duration,url,previews"
# slot: (freesound id, kind, max seconds, what it is for)
SLOTS = {
  "drone_rust":   (799333, "loop", 16.0, "MU1 base drone"),
  "cymbal_drone": (372202, "sfx", 8.0, "MU1/MU2 bowed-metal swell"),
  "metal_med":    (337838, "sfx", 2.0, "MU1 metal hit"),
  "metal_small":  (337875, "sfx", 1.5, "MU1 small metal hit"),
  "anvil":        (270588, "sfx", 1.3, "MU1 anvil accent"),
  "drum_big":     (139507, "sfx", 2.0, "MU1/MU3 big drum"),
  "oil_drum":     (506274, "sfx", 0.8, "MU1 oil-drum hit"),
  "drum_hit2":    (139506, "sfx", 1.2, "MU2 kick"),
  "timp_massive": (573255, "sfx", 4.0, "MU3 boss timpani"),
  "timp_dark":    (573245, "sfx", 3.5, "MU3 timpani"),
  "cello":        (329777, "sfx", 4.2, "MU3 strings (pitched in code)"),
  "choir_dark":   (413713, "sfx", 8.0, "MU3 dark male choir"),
  "choir_short":  (444491, "sfx", 2.4, "MU3 short choir"),
  "rev_cymbal":   (240712, "sfx", 6.2, "transitions: reverse cymbal swell"),
  "hit_dark":     (701308, "sfx", 4.6, "boss entrance: dark cinematic hit"),
}
def get(url, path):
    if os.path.exists(path): return open(path, "rb").read()
    for i in range(4):
        try:
            d = urllib.request.urlopen(url, timeout=40).read(); open(path, "wb").write(d); time.sleep(0.5); return d
        except Exception as e:
            print("  retry", e); time.sleep(2 * (i + 1))
    raise RuntimeError(url)
def decode(p):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", p, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()
def encode(x, p, kbps):
    pcm = (np.clip(x, -1, 1) * 32767).astype("<i2").tobytes()
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(SR), "-ac", "1", "-i", "-", "-c:a", "libmp3lame", "-b:a", f"{kbps}k", p], input=pcm, check=True)
def trim(x, mx):
    pk = np.max(np.abs(x)) or 1
    on = int(np.argmax(np.abs(x) > pk * 10 ** (-36 / 20)))
    x = x[max(0, on - int(0.004 * SR)):][: int(mx * SR)].copy()
    f = min(len(x) // 4, int(0.12 * SR)); x[-f:] *= np.linspace(1, 0, f) ** 2
    return x / (np.max(np.abs(x)) or 1) * 0.89
def loop(x, L):
    n, fold = int(L * SR), int(1.5 * SR)
    st = max(0, min(int(len(x) * 0.2), len(x) - n - fold))
    seg = x[st:st + n + fold].copy(); out = seg[:n].copy(); k = np.linspace(0, 1, fold)
    out[:fold] = seg[:fold] * np.sqrt(k) + seg[n:n + fold] * np.sqrt(1 - k)
    return np.clip(out * (10 ** (-18 / 20) / (np.sqrt(np.mean(out ** 2)) or 1)), -0.95, 0.95)
man = {}
for slot, (i, kind, mx, what) in SLOTS.items():
    r = json.loads(get(f"https://freesound.org/apiv2/sounds/{i}/?fields={F}", os.path.join(CACHE, f"s_{i}.json")))
    assert "zero" in r["license"], (slot, i, r["license"])
    src = os.path.join(CACHE, f"{i}.mp3"); get(r["previews"]["preview-hq-mp3"], src)
    x = decode(src); y = loop(x, mx) if kind == "loop" else trim(x, mx)
    fn = f"clips/{slot}.mp3"; encode(y, os.path.join(HERE, fn), 80 if kind == "loop" else 64)
    man[slot] = dict(file=fn, id=i, name=r["name"], author=r["username"], license="CC0 1.0", url=r["url"], dur=round(len(y) / SR, 2), what=what, bytes=os.path.getsize(os.path.join(HERE, fn)))
    print(slot, i, r["name"][:40], r["username"], f"{len(y)/SR:.1f}s", man[slot]["bytes"])
json.dump(man, open(os.path.join(HERE, "manifest.json"), "w"), indent=1)
with open(os.path.join(HERE, "credits.md"), "w") as f:
    f.write("# Music proposal credits (Story 9.9)\n\nEvery recording on `music.html`. All Creative Commons 0 (public domain dedication); credited anyway. Previews from Freesound, trimmed and re-encoded by `music/fetch_music.py`. Everything else (bass, pads, arpeggios, noise, the adaptive mixing) is made in code.\n\n| Sample | Freesound id | Name | Author | Licence | Used for |\n| --- | --- | --- | --- | --- | --- |\n")
    for s, c in man.items(): f.write(f"| {s} | [{c['id']}]({c['url']}) | {c['name'].replace('|', '/')} | {c['author']} | CC0 1.0 | {c['what']} |\n")
print("total", sum(c["bytes"] for c in man.values()) // 1024, "KB")
