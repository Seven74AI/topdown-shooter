# Round 2: the five "job done" signals (OD-C to OD-G), each after the three props' own endings, plus each signal alone.
#   python3 docs/audio/proposals/epic-14/src/make-2.py        needs ffmpeg, numpy, scipy → clips-2/*.mp3 + clips-2/clips.json
# The generator (OG-D, OG-E) needs no new clip: page-2.js plays round 1's OG-A and OG-B loops together.
# freesound.org was refused by the network that day, so every recording comes from this repo (all CC0, see ../credits.md).
# Nobody has listened to these: they were made and checked by measurement and by looking at spectrograms (check-2.py).
import json, os
import numpy as np
from dsp import *

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def src(i): return read(f"{HERE}/sources/{i}.mp3")
def r1(k): return read(f"{HERE}/../r1/clips/{k}.mp3")
def game(k): return read(f"{HERE}/../../../../apps/client/src/audio/clips/{k}.mp3")
LUFS, PEAK = -20.0, -10.0          # round 1's level for this family (make.py, LEVEL["OD"])
AT = 0.30                          # the signal starts this long after the prop's own sound
OUT = {}
def clip(name, x):
    x = fade(norm(x - np.mean(x)), 0.002, 0.03); x = x * lin(LUFS - loud(x)); cap = lin(PEAK)
    if np.max(np.abs(x)) > cap: x = limit(x, cap)
    pk = np.max(np.abs(x)); OUT[name] = dict(gain=round(float(pk / 0.89), 5), dur=round(len(x) / SR, 4))
    write(f"{HERE}/clips-2/{name}.mp3", x / pk * 0.89, 80)

# ---------------- the props' own endings, exactly as in round 1 (make.py, od) ----------------
def endings():
    th, k, hum = from_onset(cut(src(262510), 0.55), -14), from_onset(src(384701), -14), cut(src(125168), 1, 2.6)
    gen = mix(1.6, (norm(peak_eq(hp(rate(th, 0.8), 80), 700, 9, 1)), 0, 1), (norm(peak_eq(hp(rate(k, 0.6), 80), 1100, 9, 1)), 0, 1), (sub(70, 0.35), 0, 0.3), (fade(lp(norm(hum), 1500), 0.02, 1.1), 0.05, 0.5))
    gate, br = from_onset(cut(src(811949), 0.6), -12), src(240329)
    trk = mix(1.4, (norm(gate), 0, 1), (sub(75, 0.25), 0, 0.25), (norm(cut(br, 1.0, 2.2)), 0.3, 0.6))
    beep, sq = from_onset(src(701326), -20), src(47646)
    rad = mix(1.1, (norm(bp(fit(beep, 0.36), 350, 5000)), 0, 1), (norm(cut(sq, 0.15, 0.28)), 0.38, 0.5))
    return dict(generator=gen, truck=trk, radio=rad)

# ---------------- the signals ----------------
def breaker():
    """A big wall breaker: two notches of the lever, the slam, then the power humming up behind it."""
    tick, k, th = from_onset(src(740253), -10), from_onset(src(384701), -14), from_onset(cut(src(262510), 0.55), -14)
    gate = from_onset(cut(src(811949), 0.6), -12); t = 0.17
    slam = mix(0.8, (norm(peak_eq(rate(k, 0.45), 900, 8, 1)), 0, 1), (norm(rate(th, 0.6)), 0, 0.6), (norm(hp(rate(gate, 0.85), 120)), 0, 0.6), (norm(hp(rate(k, 1.0), 900)), 0, 0.5), (sub(65, 0.35), 0, 0.45))
    up = rate(cut(src(641208), 1), [(0, 0.9), (0.3, 2.0), (0.8, 2.0)], 0.8) * curve([(0, 0), (0.28, 1), (0.8, 0)], 0.8)
    return sat(norm(mix(1.0, (norm(rate(tick, 0.5)), 0, 0.8), (norm(rate(tick, 0.6)), 0.085, 0.9), (norm(decay(slam, 0.14, 0.02)), t, 1), (norm(peak_eq(up, 960, 8, 1)), t + 0.03, 0.24))), 1.6)
def horn():
    """A truck's air horn, one short and one long: the real car horn of the game's alarm, about an octave down, as a chord."""
    h = cut(r1("car_alarm_A"), 0.53, 0.97); f0 = 498.4
    def blast(s):
        x = sum(norm(ride(rate(h, [(0, 0.97 * f / f0), (0.05, f / f0), (s - 0.07, f / f0), (s, 0.95 * f / f0)], s), [(0, 0), (s, 0)], 40, 0.8)) * g for f, g in ((185.0, 1), (220.0, 0.9), (293.7, 0.8)))
        return fade(norm(sat(norm(peak_eq(hp(x, 120), 1100, 5, 0.9)), 1.8)), 0.018, 0.09)
    air = lambda s: fade(hp(np.random.default_rng(3).standard_normal(n(s)), 2500), 0.02, 0.08) * 0.03
    b = lambda s: blast(s) + air(s)
    return mix(1.0, (b(0.15), 0, 0.85), (b(0.6), 0.22, 1))
def ratchet():
    """Four ratchet clicks, each quicker and higher, then a heavy latch locks."""
    a, b = src(812058), src(812057); c = [from_onset(cut(a, 0.09, 0.24), -12), from_onset(cut(b, 0.06, 0.16), -12), from_onset(cut(a, 0.265, 0.42), -12), from_onset(cut(b, 0.155, 0.28), -12)]
    box, can, gate = from_onset(cut(src(240329), 1.30, 1.55), -12), from_onset(cut(r1("torch_reload_A"), 0.40, 0.84), -12), from_onset(cut(src(811949), 0.6), -12)
    lock = mix(0.6, (norm(hp(rate(can, 0.72), 90)), 0, 0.9), (norm(peak_eq(rate(box, 0.8), 1400, 6, 1)), 0, 0.8), (norm(rate(gate, 1.0)), 0, 0.5), (norm(hp(rate(c[0], 0.6), 500)), 0.0, 0.7), (sub(80, 0.25), 0, 0.3))
    clicks = [(norm(fade(fit(rate(c[i], 0.72 + 0.11 * i), 0.1), 0.0005, 0.04)), t, 0.6 + 0.07 * i) for i, t in enumerate((0, 0.13, 0.235, 0.32))]
    return sat(norm(peak_eq(mix(1.05, *clicks, (norm(decay(lock, 0.17, 0.04)), 0.43, 1)), 2000, 6, 0.8)), 2.2)
def ring_bell():
    """A boxing-ring bell struck once: a domed brass gong in code (each overtone a close pair, so it shimmers) under a real metal strike."""
    s = 1.15; t = np.arange(n(s)) / SR; f = 830.0
    x = sum(g * np.exp(-t / tau) * (np.sin(2 * np.pi * f * k * t) + 0.3 * np.sin(2 * np.pi * (f * k + d) * t + 1)) for k, g, tau, d in ((1, 1, 0.42, 5), (1.83, 0.45, 0.30, 7), (2.74, 0.9, 0.34, 9), (4.16, 0.55, 0.2, 13), (5.9, 0.28, 0.07, 17), (7.8, 0.18, 0.04, 21)))
    hit = norm(hp(from_onset(cut(r1("torch_reload_A"), 0.40, 0.55), -12), 700))
    return mix(s, (norm(x * np.minimum(1, t / 0.0015)), 0, 1), (fade(rate(hit, 1.3), 0.0005, 0.06), 0, 0.55))
def brass():
    """A big drum, low horns swelling up out of it, and a second drum hit that closes them (the horns are made in code)."""
    d, o = game("m_drum_big"), game("m_oil_drum"); d, o = fit(from_onset(d, -14), 1), fit(from_onset(o, -14), 1); t = np.arange(n(0.62)) / SR
    def voice(f, seed):
        r = np.random.default_rng(seed); out = 0
        for det in (-0.004, 0.0, 0.005):
            w = f * (1 + det) * (1 - 0.03 * np.exp(-t / 0.03)); ph = np.cumsum(w) / SR + r.random()
            # brass: the louder it swells, the more overtones join
            out = out + sum(np.sin(2 * np.pi * k * ph) / k ** 0.8 * np.minimum(1, t / 0.42) ** (0.5 + 0.22 * k) for k in range(1, 15) if f * k < 6000)
        return out
    h = sum(voice(f, i) * g for i, (f, g) in enumerate(((73.42, 1), (110.0, 0.9), (146.83, 0.8), (220.0, 0.35))))
    h = fade(sat(norm(peak_eq(h, 900, 5, 0.8)), 1.6), 0.004, 0.16)
    dr = lambda r, tau: norm(decay(norm(peak_eq(rate(d, r), 180, 4, 1)) + 0.6 * norm(peak_eq(rate(o, r), 450, 6, 1)), tau))
    return mix(1.1, (dr(1.0, 0.1), 0, 0.9), (norm(h), 0.04, 0.8), (dr(1.2, 0.12), 0.5, 1))

SIGNALS = {"OD-C": breaker, "OD-D": horn, "OD-E": ratchet, "OD-F": ring_bell, "OD-G": brass}
if __name__ == "__main__":
    os.makedirs(f"{HERE}/clips-2", exist_ok=True); ends = endings()
    for code, make in SIGNALS.items():
        s = fade(norm(make()), 0.0005, 0.25 if code == "OD-F" else 0.06); s = s * lin(-20 - loud(s)); wet = lambda x: street(x, 0.6, 0.14)
        clip(f"{code}-signal", fit(wet(s), 1.4))
        for prop, e in ends.items():
            # both at one loudness, the prop's own ending 2 dB under the signal, so each can be told apart
            e = fade(e, 0.001, 0.2); e = e * lin(-22 - loud(e)); clip(f"{code}-{prop}", mix(2.0, (e, 0, 1), (wet(s), AT, 1)))
    json.dump(OUT, open(f"{HERE}/clips-2/clips.json", "w"), indent=0)
    print(len(OUT), "clips,", sum(os.path.getsize(f"{HERE}/clips-2/{k}.mp3") for k in OUT) // 1024, "KB")
