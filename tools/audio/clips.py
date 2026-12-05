#!/usr/bin/env python3
"""Story 9.8 (R1): builds the game's sound clips from the picked CC0 Freesound recordings (offline tool, not run in CI).

    python3 tools/audio/clips.py [cache_dir]

For each clip below: downloads the Freesound HQ preview (cached), cuts it exactly as the R1 proposal page did (so the game
plays what the designer picked), re-encodes it as MP3 mono 44.1 kHz (one format Safari decodes), and writes
apps/client/src/audio/clips/<id>.mp3 + clips.json (credits: Freesound id, name, author, licence, URL; bytes).
Needs ffmpeg and numpy. Freesound previews need no API key; the ids, names and authors come from the R1 page's
manifest (docs/audio/proposals/r1/manifest.json), which was built from the Freesound API (licence "Creative Commons 0").
"""
import json, os, subprocess, sys, urllib.request
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "apps/client/src/audio/clips")
MANIFEST = os.path.join(ROOT, "docs/audio/proposals/r1/manifest.json")
CACHE = sys.argv[1] if len(sys.argv) > 1 else "/tmp/clips-cache"
SR = 44100

# game id: (R1 page slot, index: 0 = A / RC, 1 = B / RD, kind, seconds, kbps)
CLIPS = {
    # Story 9.8: stage ambience and rain beds (12 s seamless loops)
    "amb_evening": ("amb_evening", 0, "loop", 12, 80),
    "amb_panic": ("amb_panic", 0, "loop", 12, 80),
    "amb_breakdown": ("amb_breakdown", 0, "loop", 12, 80),
    "amb_ruins": ("amb_ruins", 0, "loop", 12, 80),
    "amb_collapse": ("amb_collapse2", 1, "loop", 12, 80),
    "amb_embers": ("amb_ash", 0, "loop", 12, 80),
    "rain_drizzle": ("rain_drizzle", 0, "loop", 12, 80),
    "rain_heavy": ("rain_heavy", 0, "loop", 12, 80),
}

def get(url, path):
    if not os.path.exists(path):
        req = urllib.request.Request(url, headers={"User-Agent": "clip-tool"})
        open(path, "wb").write(urllib.request.urlopen(req, timeout=120).read())
    return path

def decode(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()

def encode(x, path, kbps):
    pcm = (np.clip(x, -1, 1) * 32767).astype("<i2").tobytes()
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(SR), "-ac", "1", "-i", "-", "-c:a", "libmp3lame", "-b:a", f"{kbps}k", "-ar", str(SR), path], input=pcm, check=True)

def make_loop(x, seconds):
    # identical to the R1 page's cut (docs/audio/proposals/r1/fetch.py › make_loop): from 15 % in, tail folded into the head
    n, fold = int(seconds * SR), int(0.6 * SR)
    start = int(len(x) * 0.15)
    if start + n + fold > len(x): start = max(0, len(x) - n - fold)
    seg = x[start:start + n + fold].copy()
    if len(seg) < n + fold: seg = np.concatenate([seg, np.zeros(n + fold - len(seg), np.float32)])
    out = seg[:n].copy()
    k = np.linspace(0, 1, fold)
    out[:fold] = seg[:fold] * np.sqrt(k) + seg[n:n + fold] * np.sqrt(1 - k)
    rms = np.sqrt(np.mean(out ** 2)) or 1
    return np.clip(out * (10 ** (-20 / 20) / rms), -0.95, 0.95)

def main():
    os.makedirs(CACHE, exist_ok=True)
    man = json.load(open(MANIFEST))
    credits, total = {}, 0
    for gid, (slot, idx, kind, secs, kbps) in CLIPS.items():
        c = man[slot][idx]
        sid = c["id"]
        # the preview URL needs the uploader's numeric id: read it from the cached Freesound record if present, else ask the CDN index
        url = c.get("preview") or preview_url(sid)
        src = get(url, os.path.join(CACHE, f"{sid}.mp3"))
        y = make_loop(decode(src), secs)
        path = os.path.join(OUT, f"{gid}.mp3")
        encode(y, path, kbps)
        size = os.path.getsize(path)
        total += size
        credits[gid] = {"freesoundId": sid, "name": c["name"], "author": c["author"], "license": "CC0 1.0", "url": c["url"], "seconds": secs, "kbps": kbps, "bytes": size}
        print(f"{gid:14s} {sid:>7} {size/1024:6.0f} KB  {c['name'][:60]}")
    json.dump(credits, open(os.path.join(OUT, "clips.json"), "w"), indent=1)
    print(f"total {total/1024:.0f} KB in {len(credits)} clips")

def preview_url(sid):
    # Freesound API (the cloud environment's proxy adds the key): the record carries the HQ preview URL
    rec = json.loads(urllib.request.urlopen(f"https://freesound.org/apiv2/sounds/{sid}/?fields=previews", timeout=60).read())
    return rec["previews"]["preview-hq-mp3"]

if __name__ == "__main__":
    main()
