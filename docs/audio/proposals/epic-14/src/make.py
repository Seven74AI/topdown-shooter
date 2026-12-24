# Makes every Epic 14 sound from sources/ → clips/*.mp3 + clips/clips.json (level each clip plays at, length).
#   python3 docs/audio/proposals/epic-14/src/make.py [only-prefix]        needs ffmpeg, numpy, scipy
# Nobody has listened to these: they were made and checked by measurement and by looking at spectrograms (check.py).
import json, os, sys
import numpy as np
from dsp import *

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
_cache = {}
def src(i):
    if i not in _cache: _cache[i] = read(f"{HERE}/sources/{i}.mp3")
    return _cache[i].copy()

# Level of each family at the output (sliders at 100 %, right next to you): loudest 0.4 s in LUFS, highest peak in dBFS.
# Peaks follow the R1 page's targets (levels.json: Brute roar −12, Runner −14, Behemoth −9 to −10, gas leak −16, teammates −15).
LEVEL = {
    "SB": (-13.5, -6.5), "SS": (-14.5, -8.0), "RB": (-27.5, -8.0), "RS": (-19.5, -10.0), "OG": (-26.0, -16.0), "OT": (-19.5, -9.0), "OR": (-26.0, -16.0),
    "OD": (-20.0, -10.0), "BK": (-20.0, -9.0), "TW": (-18.0, -10.0), "ST": (-38.0, -20.0),
}
OUT = {}
def clip(name, x, kbps=80, rel=0.0, fades=(0.002, 0.012)):
    """Saves a clip at full scale with the gain it plays at; rel: dB against its family's level."""
    fam = name[:2]; L, P = LEVEL[fam]; x = fade(norm(x - np.mean(x)), *fades)
    g = lin(L + rel - loud(x)); x = x * g; cap = lin(P + rel)
    if np.max(np.abs(x)) > cap: x = limit(x, cap)
    pk = np.max(np.abs(x)); y = x / pk * 0.89
    OUT[name] = dict(gain=round(float(pk / 0.89), 5), dur=round(len(y) / SR, 4))
    if len(sys.argv) < 2 or name.startswith(sys.argv[1]): write(f"{HERE}/clips/{name}.mp3", y, kbps)

# ---------------- SB: the Screamer's breath in (exactly 1.5 s, only ever rising) ----------------
RISE = [(0, -9), (0.08, -7), (1.5, 0)]
def sb_a():
    air = stretch(cut(src(394732), 0.38, 1.35), 1.5)
    throat = rate(stretch(cut(src(65620), 0.42, 1.05), 1.5), [(0, 0.95), (1.5, 1.55)], 1.5)
    gasp = stretch(cut(src(608216), 0.05, 0.355), 1.5)
    x = norm(hp(air, 400)) * 0.7 + norm(hp(throat, 300)) + norm(hp(gasp, 500)) * 0.5
    r = norm(sweep_res(x, 900, 2700, 7)) + 0.8 * norm(sweep_res(x, 1900, 4600, 8))
    clip("SB-A", ride(norm(x) * 0.35 + r, RISE), 96, fades=(0.004, 0.008))
def sb_b():
    s = cut(src(844112), 0.32, 1.72)[::-1]
    v = rate(s, [(0, 0.78), (0.9, 0.95), (1.5, 1.18)], 1.5); v2 = rate(s, [(0, 0.52), (1.5, 0.79)], 1.5)
    x = peak_eq(norm(hp(v, 600)) + 0.4 * norm(hp(v2, 500)), 3100, 7, 1.2)
    clip("SB-B", ride(x, RISE), 96, fades=(0.004, 0.008))
def sb_c():
    a, b = from_onset(cut(src(608216), 0, 0.362)), from_onset(cut(src(338197), 0.28, 0.53))
    at = [0, 0.40, 0.72, 0.98, 1.19, 1.35]; parts = []
    for i, t in enumerate(at):
        L = (at[i + 1] if i < 5 else 1.5) - t - (0.035 if i < 5 else 0)
        g = norm(rate(a, 0.72 + i * 0.13)) + 0.7 * norm(fit(rate(b, 0.7 + i * 0.12), len(rate(a, 0.72 + i * 0.13)) / SR))
        g = stretch(g, L) if len(g) > n(L) * 0.6 else fit(g, L)
        g = norm(g * 0.4 + 1.2 * norm(sweep_res(g, 1300 + i * 220, 2300 + i * 380, 6)))
        parts.append((fade(ride(g, [(0, -9), (L, 0)], 25), 0.006, 0.012), t, float(lin(-5 + i))))
    clip("SB-C", mix(1.5, *parts), 96, fades=(0.004, 0.008))

# ---------------- SS: the scream, 0.8 s + tail ----------------
def body(x, s=0.8): return fade(ride(x, [(0, -3), (0.05, 0), (0.62, 0), (s, -5)], 40, 0.7)[: n(s)], 0.008, 0.04)
def tail(x, s=1.7, wet=0.34): return fit(street(x, 1.1, wet), s)
def ss():
    raw, art, torn, man = cut(src(844112), 0.3), cut(src(241592), 0.30), cut(src(850699), 0.12), cut(src(221546), 0.42)
    # A: one long shriek / a man's yell over the megaphone with its feedback after
    m = norm(rate(raw, [(0, 0.86), (0.12, 1.06), (0.8, 1.0)], 0.8)) + 0.45 * norm(rate(raw, 0.5, 0.8)) + 0.3 * norm(rate(raw, 1.03, 0.8))
    clip("SS-A-mourner", tail(body(hp(m, 250))), 96)
    y = norm(rate(man, [(0, 1.0), (0.15, 1.3), (0.8, 1.2)], 0.8)) + 0.4 * norm(rate(man, 0.86, 0.8))
    fb = fade(cut(src(411441), 0.45, 1.5), 0.05, 0.6)
    clip("SS-A-steward", mix(1.7, (tail(body(megaphone(y, 7)), 1.7, 0.22), 0, 1), (norm(bp(fb, 900, 3400)), 0.55, 0.16)), 96)
    # B: torn, two voices grinding / the megaphone's own siren button with the yell behind it
    t = np.arange(n(0.8)) / SR; grind = 1 - 0.55 * (0.5 + 0.5 * np.sin(2 * np.pi * (62 + 20 * t) * t))
    m = sat(norm(norm(rate(torn, 1.0, 0.8)) + 0.8 * norm(rate(art, 0.92, 0.8)) + 0.5 * norm(rate(art, 0.55, 0.8))), 2.5) * grind
    clip("SS-B-mourner", tail(body(hp(m, 200))), 96)
    s = norm(cut(src(537684), 0.1, 0.95)); y = megaphone(norm(rate(man, 1.12, 0.85)), 8)
    clip("SS-B-steward", mix(1.7, (tail(body(norm(bp(s, 480, 3500, 3)) + 0.55 * fit(y, 0.85)[: len(s)]), 1.7, 0.22), 0, 1)), 96)
    # C: a falling wail, three mourners at once / the same woman through the megaphone, the feedback squeal on top
    vib = lambda d, f: [(k * 0.02, (1.22 - 0.55 * (k * 0.02 / 0.8) ** 1.3) * d * (1 + 0.035 * np.sin(2 * np.pi * f * k * 0.02))) for k in range(41)]
    m = sum(norm(rate(cut(raw, o), vib(d, f), 0.8)) * g for o, d, f, g in ((0, 1, 6.1, 1), (0.12, 0.79, 5.3, 0.8), (0.2, 0.6, 6.7, 0.6)))
    clip("SS-C-mourner", tail(body(hp(m, 200)), 1.9, 0.5), 96)
    sq = fade(cut(src(489566), 0.12, 0.9), 0.01, 0.2); y = megaphone(norm(rate(art, [(0, 0.8), (0.1, 0.98), (0.8, 0.9)], 0.8)), 7)
    clip("SS-C-steward", mix(1.7, (tail(body(y), 1.7, 0.22), 0, 1), (norm(rate(bp(sq, 4200, 6000), 0.62)), 0.02, 0.22)), 96)

# ---------------- RB: a bullet stopped (four takes each, laid 0.4 s apart in one clip) ----------------
STEP = 0.4
def four(name, hits, L):
    """Four takes made equally loud, L s long at most, 0.4 s apart: the page (and the game) picks one at random."""
    ys = [fade(fit(h, L), 0.0005, 0.02) for h in hits]; ref = np.mean([loud(norm(y)) for y in ys])
    clip(name, mix(STEP * 4, *[(norm(y) * lin(ref - loud(norm(y))), i * STEP, 1) for i, y in enumerate(ys)]), 96, fades=(0.0003, 0.01))
def tick(k): return decay(hp(from_onset(cut(src(340539), 0.08), -20), 1500), 0.004) * k
def rb():
    P = [from_onset(src(525105), -12), from_onset(src(525101), -12), from_onset(src(525104), -12), from_onset(cut(src(792354), 0.095), -8)]
    ammo = src(320353); on = [0.0, 0.42, 0.97, 1.52]
    M = [from_onset(cut(src(340539), 0.08), -12), from_onset(src(340492), -12), from_onset(cut(ammo, on[1]), -12), from_onset(cut(ammo, on[3]), -12)]
    def plast(x, i, f=1.0, tau=0.018):  # hard clear plastic: a crack, then a short box note near 1 kHz
        y = fit(rate(x, 1.35 * f), 0.12); y = norm(peak_eq(peak_eq(lp(hp(y, 380), 2600 if i == 3 else 6000), 1250 * f, 9, 3), 2600 * f, 6, 3)); return norm(decay(y, tau, 0.004) + fit(tick(0.5), 0.12))
    def door(x, i, f=1.0, tau=0.026):   # thin steel with a hollow behind it: lower, a touch of rattle
        y = fit(rate(x, 0.95 * f), 0.14); y = norm(peak_eq(peak_eq(lp(hp(y, 180), 6500), 520 * f, 7, 3), 1750 * f, 6, 4)); return norm(decay(y, tau, 0.006) + fit(tick(0.3), 0.14))
    V = [1.0, 1.07, 0.94, 1.12]
    four("RB-A-police", [plast(x, i, V[i]) for i, x in enumerate(P)], 0.09); four("RB-A-door", [door(x, i, V[i]) for i, x in enumerate(M)], 0.11)
    ric = src(30932); R = [from_onset(cut(ric, a, a + 0.4), -14) for a in (0.0, 0.52, 0.97, 1.6)]
    def whiz(y, i, g): return mix(0.34, (y, 0, 1), (decay(norm(bp(rate(R[i], 0.8), 900, 4200)), 0.07), 0.006, g))
    four("RB-B-police", [whiz(plast(x, i, V[i]), i, (0.5, 0.12, 0.4, 0.12)[i]) for i, x in enumerate(P)], 0.3)
    four("RB-B-door", [whiz(door(x, i, V[i]), i, (0.5, 0.12, 0.4, 0.12)[i]) for i, x in enumerate(M)], 0.3)
    b = src(91040); B = [from_onset(cut(b, a, a + 0.25), -10) for a in (0.02, 0.33, 0.63, 0.92)]; c = src(778419)
    def dull(x, f, hz): y = norm(peak_eq(lp(hp(fit(rate(x, f), 0.12), 150), 2100), hz, 8, 2)); return norm(decay(y, 0.022, 0.006) + fit(tick(0.12), 0.12))
    four("RB-C-police", [dull(x, 1.25 * V[i], 700 * V[i]) for i, x in enumerate(B)], 0.09)
    four("RB-C-door", [dull(from_onset(cut(c, 0.03 + 0.012 * i), -9), 1.0 * V[i], 380 * V[i]) for i in range(4)], 0.11)

# ---------------- RS: the shove, a grunt then the hit exactly 0.41 s later ----------------
HIT = 0.41
def rs():
    box, slam, sheet = from_onset(src(339363), -14), from_onset(cut(src(778421), 0.01), -14), from_onset(src(340492), -14)
    shields, gate = from_onset(cut(src(792354), 0.095), -8), from_onset(cut(src(811949), 0.6), -12)
    def shove(g, hit, L=1.1): return mix(L, (g, 0, 0.62), (hit, HIT, 1))
    man = fade(norm(peak_eq(lp(from_onset(src(795467), -22), 1900), 480, 6, 2)), 0.004, 0.06)  # behind a visor
    man = fade(rate(man, [(0, 0.8), (0.36, 0.95)], 0.36), 0.004, 0.08)
    p = norm(mix(0.5, (norm(rate(box, 0.8)), 0, 1), (decay(norm(rate(shields, 0.9)), 0.05), 0, 0.5), (sub(95, 0.25), 0, 0.8)))
    d = norm(mix(0.6, (norm(rate(slam, 0.85)), 0, 1), (decay(norm(rate(sheet, 0.7)), 0.09), 0, 0.45), (sub(85, 0.25), 0, 0.8)))
    clip("RS-A-police", street(shove(man, p), 0.6, 0.18)); clip("RS-A-door", street(shove(man, d), 0.6, 0.18))
    z = norm(rate(cut(src(426627), 0.26, 0.85), [(0, 0.95), (0.4, 1.25)], 0.4)); z = fade(sat(norm(z + 0.5 * norm(rate(cut(src(426627), 0.26, 0.85), 0.6, 0.4))), 2), 0.004, 0.05)
    p2 = norm(mix(0.7, (norm(rate(shields, 0.75)), 0, 0.8), (norm(rate(box, 0.6)), 0, 1), (sub(70, 0.35), 0, 1)))
    d2 = norm(mix(0.8, (norm(rate(gate, 0.85)), 0, 1), (norm(rate(slam, 0.65)), 0, 0.8), (sub(65, 0.35), 0, 1)))
    clip("RS-B-police", street(shove(z, p2, 1.2), 0.7, 0.22)); clip("RS-B-door", street(shove(z, d2, 1.3), 0.7, 0.22))

# ---------------- side objectives: loops and one-shots the progress code plays ----------------
def flat(x, ms=400): e = env(x, ms); return x / np.maximum(e, e.max() * 0.05)
def og():
    clip("OG-A-hum", loop(flat(lp(hp(src(125168)[n(0.4):], 45), 2600, 4)), 6), 80, fades=(0, 0))
    k = from_onset(src(384701), -14); clip("OG-A-clunk", norm(mix(0.7, (norm(rate(k, 0.55)), 0, 1), (sub(75, 0.3), 0, 0.7))), rel=5)
    clip("OG-B-hum", loop(flat(hp(src(641208)[n(0.4):], 45)), 8), 80, fades=(0, 0))
    clip("OG-B-arc", loop(lp(hp(src(449013)[n(0.3):], 700), 5000, 3), 7), 80, fades=(0, 0))
def crank(i, f): return norm(hp(fit(rate(from_onset(src(i), -14), f), 0.42), 250))
def ot():
    t, u, a, m = src(637762), src(637760), src(240329), src(320353)
    pulls = [cut(t, 1.75, 3.1), cut(t, 9.4, 10.7), cut(t, 14.3, 15.4), cut(t, 18.5, 19.9)]
    for i, p in enumerate(pulls): clip(f"OT-tarp{i + 1}", fade(hp(p, 120), 0.06, 0.25), rel=-1)
    wood = from_onset(src(339363), -14)
    for i, (f, g) in enumerate(((0.62, 0.95), (0.7, 1.05), (0.56, 0.6))):
        brass = from_onset(cut(a, (1.02, 1.36, 1.86)[i]), -14)
        clip(f"OT-crate{i + 1}", norm(peak_eq(hp(mix(0.75, (norm(rate(wood, f)), 0, 1), (norm(rate(brass, g)), 0.015, 0.55)), 110), 420, 7, 1.2)), rel=2)
    clip("OT-rustle", loop(flat(hp(np.concatenate([cut(u, 1, 3.2), cut(u, 6, 8.4), cut(u, 13, 14.8)]), 200), 250), 5.5), 80, rel=-8, fades=(0, 0))
    clip("OT-crank1", crank(812058, 1)); clip("OT-crank2", crank(812057, 1))
def oro():
    clip("OR-A-static", loop(src(836185)[n(0.2):], 8), 80, fades=(0, 0)); clip("OR-B-static", loop(hp(src(724703), 150), 8), 80, fades=(0, 0))

BELL = lambda: mix(1.5, (struck(587.33), 0, 0.8), (struck(880.0), 0.16, 1))   # D then A: the music's key (D minor)
def od():
    lights = src(262510); th = from_onset(cut(lights, 0.55), -14); k = from_onset(src(384701), -14); hum = cut(src(125168), 1, 2.6)
    gen = mix(1.6, (norm(peak_eq(hp(rate(th, 0.8), 80), 700, 9, 1)), 0, 1), (norm(peak_eq(hp(rate(k, 0.6), 80), 1100, 9, 1)), 0, 1), (sub(70, 0.35), 0, 0.3), (fade(lp(norm(hum), 1500), 0.02, 1.1), 0.05, 0.5))
    gate = from_onset(cut(src(811949), 0.6), -12); br = src(240329)
    trk = mix(1.4, (norm(gate), 0, 1), (sub(75, 0.25), 0, 0.25), (norm(cut(br, 1.0, 2.2)), 0.3, 0.6))
    beep, sq = from_onset(src(701326), -20), src(47646)
    rad = mix(1.1, (norm(bp(fit(beep, 0.36), 350, 5000)), 0, 1), (norm(cut(sq, 0.15, 0.28)), 0.38, 0.5))
    for nm, x in (("generator", gen), ("truck", trk), ("radio", rad)):
        clip(f"OD-A-{nm}", street(x, 0.7, 0.15))
        clip(f"OD-B-{nm}", mix(2.0, (norm(fade(x, 0.001, 0.2)), 0, 0.8), (street(norm(BELL()), 0.8, 0.2), 0.22, 0.75)))

def bk():
    r, c = src(202531), src(435780)
    coins = [from_onset(cut(c, a, a + 0.6), -14) for a in (1.2, 2.35, 3.55, 4.7)]
    reg = fade(cut(r, 1.50, 2.25), 0.002, 0.2); ching = norm(struck(2093, 0.9) + 0.7 * struck(2637, 0.9))
    clip("BK-A", mix(1.5, (norm(reg), 0, 0.8), (ching, 0.10, 0.5), (norm(coins[0]), 0.32, 0.6), (norm(coins[1]), 0.46, 0.5), (norm(coins[2]), 0.64, 0.4)))
    bag, pile = from_onset(src(485776), -16), cut(src(558991), 0.4, 1.2)
    clip("BK-B", mix(1.4, (norm(bag), 0, 1), (sub(110, 0.18), 0, 0.25), (norm(pile), 0.10, 0.7), (norm(rate(bag, 1.2)), 0.38, 0.4), (norm(rate(pile, 1.15)), 0.44, 0.35)))
    b = src(407138); f = [from_onset(cut(b, a, a + 0.3), -14) for a in (0.98, 1.95, 2.25, 3.1)]
    snap = from_onset(cut(src(387976), 0.9), -14)
    clip("BK-C", mix(1.2, *[(norm(hp(fade(fit(rate(f[i % 4], 1.1 + 0.04 * i), 0.12), 0.001, 0.05), 300)), i * 0.075, 0.55 + 0.05 * i) for i in range(8)], (norm(snap), 0.64, 1.0), (sub(110, 0.15), 0.64, 0.5)))

def tw():
    bell, drum = from_onset(src(219047), -20), from_onset(src(271945), -20)
    clip("TW-A", fade(mix(3.0, (norm(rate(bell, 0.62)), 0, 1), (norm(rate(bell, 0.31)), 0, 0.35), (norm(lp(drum, 900)), 0, 0.6), (norm(rate(bell, 0.62)), 1.15, 0.5)), 0.001, 0.8), 96)
    s = src(607382); w = rate(s, [(0, 0.35), (1.1, 0.92), (1.9, 0.92), (3.0, 0.4)], 3.0)
    clip("TW-B", fade(norm(lp(peak_eq(hp(w, 180), 900, 4, 1), 3800)) * curve([(0, 0.15), (0.9, 1), (1.9, 1), (3.0, 0.0)], 3.0), 0.02, 0.3), 96)
    sq = cut(src(47646), 0.15, 0.28)
    notes = mix(1.6, *[(tone(h, 0.7, 0.2, "tri") * np.minimum(1, np.arange(n(0.7)) / n(0.004)), i * 0.26, 1) for i, h in enumerate((880, 698.46, 587.33))])
    clip("TW-C", fade(street(mix(2.2, (norm(sq), 0, 0.35), (megaphone(notes, 2.5), 0.16, 0.8), (norm(lp(drum, 1500)), 0.68, 0.9)), 1.0, 0.35), 0.001, 0.5), 96)

def st():
    ck = from_onset(src(740253), -10)
    clip("ST-A", mix(0.12, (norm(decay(rate(cut(src(740238), 0.06, 0.24), [(0, 1.5), (0.08, 2.3)], 0.08), 0.06)), 0, 0.8), (decay(norm(ck), 0.006), 0.078, 0.8)), 96, fades=(0.004, 0.01))
    bl = lambda h: fade(tone(h, 0.028), 0.003, 0.01)
    clip("ST-B", mix(0.1, (bl(1975), 0, 0.8), (bl(2637), 0.05, 0.8), (decay(norm(hp(ck, 1500)), 0.004), 0, 0.3)), 96)
    clip("ST-C", mix(0.05, (decay(norm(peak_eq(rate(ck, 0.7), 2400, 12, 1.5)), 0.014), 0, 1)), 96, rel=6, fades=(0.0003, 0.01))

os.makedirs(f"{HERE}/clips", exist_ok=True)
for f in (sb_a, sb_b, sb_c, ss, rb, rs, og, ot, oro, od, bk, tw, st): f()
json.dump(OUT, open(f"{HERE}/clips/clips.json", "w"), indent=0)
print(len(OUT), "clips,", sum(os.path.getsize(f"{HERE}/clips/{k}.mp3") for k in OUT) // 1024, "KB")
