#!/usr/bin/env python3
"""Story 9.8 (R1): builds the game's sound clips from the picked CC0 Freesound recordings (offline tool, not run in CI).

    python3 tools/audio/clips.py [cache_dir] [only_ids_comma_separated]
    python3 tools/audio/clips.py --epic14      (only copies the Epic 14 clips, offline)
    python3 tools/audio/clips.py --epic15      (only copies the Epic 15 clips, offline)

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
    # Story 9.10: weapons (one-shots, cut as on the R1 page: onset at −36 dB, tail at −45 dB, the slot's max length)
    "w_pistol_fire": ("pistol_fire", 1, "sfx", 1.0, 64),
    "w_pistol_reload": ("pistol_reload", 0, "sfx", 1.4, 64),
    "w_smg_fire": ("smg_fire", 0, "sfx", 0.6, 64),
    "w_smg_reload": ("smg_reload", 0, "sfx", 2.0, 64),
    "w_rifle_fire": ("rifle_fire", 1, "sfx", 1.6, 64),
    "w_rifle_reload": ("rifle_reload", 1, "sfx", 2.6, 64),
    "w_machete_swing_a": ("machete_swing", 0, "sfx", 0.5, 64),
    "w_machete_swing_b": ("machete_swing", 1, "sfx", 0.5, 64),
    "w_machete_hit": ("machete_hit", 0, "sfx", 0.6, 64),
    "w_shotgun_fire": ("shotgun_fire", 1, "sfx", 1.5, 64),
    "w_shotgun_reload": ("shotgun_reload", 1, "sfx", 2.6, 64),
    "w_ar_fire": ("ar_fire", 1, "sfx", 0.6, 64),
    "w_ar_reload": ("ar_reload", 0, "sfx", 2.2, 64),
    "w_axe_swing": ("axe_swing", 1, "sfx", 0.6, 64),
    "w_axe_hit": ("axe_hit", 1, "sfx", 0.8, 64),
    "w_chainsaw": ("chainsaw", 1, "sfx", 2.2, 64),
    "w_chainsaw_start": ("chainsaw_start", 1, "sfx", 1.8, 64),
    "w_flame": ("flame2", 0, "sfx", 2.4, 64),
    "w_torch": ("torch2", 0, "sfx", 2.4, 64),
    "w_flame_reload": ("flame_reload", 0, "sfx", 2.5, 64),
    "w_gl_fire": ("gl_fire", 1, "sfx", 1.0, 64),
    "w_gl_reload": ("gl_reload", 0, "sfx", 2.8, 64),
    "w_grenade_throw": ("grenade_throw", 1, "sfx", 1.0, 64),
    "w_explosion": ("explosion", 0, "sfx", 2.2, 64),
    "w_molotov_throw": ("molotov_throw", 0, "sfx", 1.0, 64),
    "w_molotov_land_a": ("molotov_land", 0, "sfx", 1.8, 64),
    "w_molotov_land_b": ("molotov_land", 1, "sfx", 1.8, 64),
    # Story 9.10: zombies
    "z_walker_a": ("walker", 0, "sfx", 1.6, 64),
    "z_walker_b": ("walker", 1, "sfx", 1.6, 64),
    "z_runner_a": ("runner", 0, "sfx", 0.8, 64),
    "z_runner_b": ("runner", 1, "sfx", 0.8, 64),
    "z_crawler": ("crawler2", 0, "sfx", 1.3, 64),
    "z_spitter": ("spitter", 0, "sfx", 0.9, 64),
    "z_spit": ("spit", 0, "sfx", 0.5, 64),
    "z_bloater_swell": ("bloater_swell", 0, "sfx", 1.1, 64),
    "z_bloater_blast": ("bloater_blast", 1, "sfx", 1.0, 64),
    "z_bloater_blast_alt": ("bloater_blast", 0, "sfx", 1.0, 64),
    "z_brute_roar": ("brute_roar2", 0, "sfx", 1.6, 64),
    "z_brute_roar_alt": ("brute_roar", 1, "sfx", 1.4, 64),
    "z_brute_windup": ("brute_windup2", 0, "sfx", 0.7, 64),
    "z_heavy_step": ("heavy_step2", 0, "sfx", 0.9, 64),
    # Story 9.10: the Behemoth
    "b_rumble": ("rumble2", 0, "sfx", 4.0, 64),
    "b_roar": ("enrage2", 0, "sfx", 2.0, 64),
    "b_roar_d": ("enrage2", 1, "sfx", 2.0, 64),
    "b_slam_d": ("slam2", 1, "sfx", 1.6, 64),
    "b_crack_d": ("crack2", 1, "sfx", 1.6, 64),
    "b_slam": ("slam2", 0, "sfx", 1.6, 64),
    "b_crack": ("crack2", 0, "sfx", 1.6, 64),
    "b_crash": ("crash", 0, "sfx", 1.2, 64),
    # Story 9.10: events and survivors
    "e_car_alarm_a": ("car_alarm", 0, "sfx", 2.6, 64),
    "e_car_alarm_b": ("car_alarm", 1, "sfx", 2.6, 64),
    "e_stampede": ("stampede2", 0, "sfx", 3.0, 64),
    "e_stampede_alt": ("stampede", 0, "sfx", 3.0, 64),
    "e_feet": ("feet2", 0, "sfx", 3.0, 64),
    "e_gas_leak": ("gas_leak", 0, "sfx", 2.8, 64),
    "e_flare": ("flare", 0, "sfx", 1.8, 64),
    "e_crate": ("crate_land2", 0, "sfx", 1.0, 64),
    "e_power_down": ("power_down", 0, "sfx", 2.0, 64),
    "v_help_man": ("survivor_help2", 0, "sfx", 2.0, 64),
    "v_help_woman": ("survivor_help2", 1, "sfx", 2.0, 64),
    "v_help_child": ("survivor_help3", 0, "sfx", 2.0, 64),
    "v_thanks_man": ("survivor_saved2", 0, "sfx", 1.6, 64),
    "v_thanks_woman": ("survivor_saved2", 1, "sfx", 1.6, 64),
    "v_thanks_child": ("survivor_saved3", 0, "sfx", 2.2, 64),
    # Story 9.10b (designer 2026-12-05 "you can use the sound you recommend"): the R1 page's round-3 recommendations;
    # two recordings where repeats matter (bites, grabs, flesh hits, body falls)
    "z_bite_a": ("atk_bite", 0, "sfx", 0.8, 64),
    "z_bite_b": ("atk_bite", 1, "sfx", 0.8, 64),
    "z_swipe": ("atk_swipe", 0, "sfx", 0.6, 64),
    "z_flesh_hit_a": ("hit_flesh", 0, "sfx", 0.6, 64),
    "z_flesh_hit_b": ("hit_flesh", 1, "sfx", 0.6, 64),
    "z_grab_a": ("atk_grab", 0, "sfx", 0.9, 64),
    "z_grab_b": ("atk_grab", 1, "sfx", 0.9, 64),
    "z_spit_hit": ("atk_spit", 0, "sfx", 1.2, 64),
    "z_fall_a": ("fall_body", 1, "sfx", 1.2, 64),
    "z_fall_b": ("fall_body", 0, "sfx", 1.2, 64),
    "z_skid": ("fall_skid", 0, "sfx", 1.2, 64),
    "z_fall_heavy": ("fall_heavy", 1, "sfx", 1.4, 64),
    # Story 9.10b, after 9.5: gore (piece landings, two recordings; the Fire Axe arm; the Chainsaw halves)
    "z_gore_a": ("gore_land", 0, "sfx", 0.6, 64),
    "z_gore_b": ("gore_land", 1, "sfx", 0.6, 64),
    "z_limb_off": ("limb_off", 1, "sfx", 1.2, 64),
    "z_saw_half": ("saw_half", 0, "sfx", 1.4, 64),
}

# Story 9.9: the music samples (take MU1 "Rust & Rain"), copied as cut and encoded by the music proposal page
# (docs/audio/proposals/music/fetch_music.py; credits from its manifest): game id -> the page's slot
MUSIC_MANIFEST = os.path.join(ROOT, "docs/audio/proposals/music/manifest.json")
MUSIC = {
    "m_drone_rust": "drone_rust", "m_cymbal_drone": "cymbal_drone", "m_metal_small": "metal_small", "m_metal_med": "metal_med",
    "m_anvil": "anvil", "m_oil_drum": "oil_drum", "m_drum_big": "drum_big", "m_hit_dark": "hit_dark",
}

# Epic 14 (designer 2026-12-24): the picked sounds, copied as the proposal page plays them (docs/audio/proposals/epic-14/,
# made by its src/make.py): game id -> (page clip, kbps, the Freesound ids it is mixed from, the main one first).
E14_DIR = os.path.join(ROOT, "docs/audio/proposals/epic-14")
E14 = {
    "z_scream_mourner": ("SS-A-mourner", 96, (844112,)),
    "z_scream_steward": ("SS-A-steward", 96, (221546, 411441)),
    "z_shield_police": ("RB-B-police", 96, (525105, 525101, 525104, 792354, 340539, 30932)),
    "z_shield_door": ("RB-B-door", 96, (340539, 340492, 320353, 30932)),
    "z_shove_police": ("RS-A-police", 80, (795467, 339363, 792354)),
    "z_shove_door": ("RS-A-door", 80, (795467, 778421, 340492)),
    "o_gen_hum": ("OG-A-hum", 80, (125168,)),  # OG-E: the coils (clips/) and the spin-up hum behind them
    "o_gen_spin": ("OG-B-hum", 80, (641208,)),
    "o_gen_coil": ("OG-A-clunk", 80, (384701,)),
    "o_truck_rustle": ("OT-rustle", 80, (637760,)),
    **{f"o_truck_tarp{i}": (f"OT-tarp{i}", 80, (637762,)) for i in (1, 2, 3, 4)},
    **{f"o_truck_crate{i}": (f"OT-crate{i}", 80, (339363, 240329)) for i in (1, 2, 3)},
    "o_radio_static": ("OR-A-static", 80, (836185,)),
    "o_done_generator": ("OD-A-generator", 80, (262510, 384701, 125168)),
    "o_done_truck": ("OD-A-truck", 80, (811949, 240329)),
    "o_done_radio": ("OD-A-radio", 80, (701326, 47646)),
    "o_done_horn": ("OD-D-signal", 80, (150981,)),  # round 2 (clips-2/)
    "e_bounty": ("BK-B", 80, (485776, 558991)),
    "e_twist_bell": ("TW-A", 96, (219047, 271945)),
    "t_smart_target": ("ST-A", 96, (740238, 740253)),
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

def trim_sfx(x, mx):
    # identical to the R1 page's cut (docs/audio/proposals/r1/fetch.py › trim_sfx)
    pk = np.max(np.abs(x)) or 1
    on = int(np.argmax(np.abs(x) > pk * 10 ** (-36 / 20)))
    x = x[max(0, on - int(0.004 * SR)):]
    env = np.convolve(np.abs(x), np.ones(441) / 441, mode="same")
    above = np.where(env > pk * 10 ** (-45 / 20))[0]
    end = min(len(x), int(mx * SR), (above[-1] + int(0.05 * SR)) if len(above) else len(x))
    x = x[:end].copy()
    f = min(len(x) // 4, int(0.06 * SR))
    if f > 0: x[-f:] *= np.linspace(1, 0, f) ** 2
    x[: int(0.002 * SR)] *= np.linspace(0, 1, int(0.002 * SR))
    return x / (np.max(np.abs(x)) or 1) * 0.89

def main():
    os.makedirs(CACHE, exist_ok=True)
    man = json.load(open(MANIFEST))
    # optional: only these game ids (comma list); every other clip and its credits stay as they are
    only = set(sys.argv[2].split(",")) if len(sys.argv) > 2 else None
    old = json.load(open(os.path.join(OUT, "clips.json"))) if only and os.path.exists(os.path.join(OUT, "clips.json")) else {}
    credits, total = {}, 0
    for gid, (slot, idx, kind, secs, kbps) in CLIPS.items():
        if only and gid not in only and gid in old:
            credits[gid] = old[gid]
            total += old[gid]["bytes"]
            continue
        c = man[slot][idx]
        sid = c["id"]
        # the preview URL needs the uploader's numeric id: read it from the cached Freesound record if present, else ask the CDN index
        cached = os.path.join(CACHE, f"{sid}.mp3")
        src = cached if os.path.exists(cached) else get(c.get("preview") or preview_url(sid), cached)
        y = make_loop(decode(src), secs) if kind == "loop" else trim_sfx(decode(src), secs)
        path = os.path.join(OUT, f"{gid}.mp3")
        encode(y, path, kbps)
        size = os.path.getsize(path)
        total += size
        credits[gid] = {"freesoundId": sid, "name": c["name"], "author": c["author"], "license": "CC0 1.0", "url": c["url"], "seconds": round(len(y) / SR, 2), "kbps": kbps, "bytes": size}
        print(f"{gid:14s} {sid:>7} {size/1024:6.0f} KB  {c['name'][:60]}")
    mus = json.load(open(MUSIC_MANIFEST))
    for gid, slot in MUSIC.items():
        if only and gid not in only and gid in old:
            credits[gid] = old[gid]
            total += old[gid]["bytes"]
            continue
        c = mus[slot]
        data = open(os.path.join(os.path.dirname(MUSIC_MANIFEST), c["file"]), "rb").read()
        open(os.path.join(OUT, f"{gid}.mp3"), "wb").write(data)
        total += len(data)
        credits[gid] = {"freesoundId": c["id"], "name": c["name"], "author": c["author"], "license": "CC0 1.0", "url": c["url"], "seconds": c["dur"], "kbps": 80 if slot == "drone_rust" else 64, "bytes": len(data)}
        print(f"{gid:14s} {c['id']:>7} {len(data)/1024:6.0f} KB  {c['name'][:60]}")
    credits.update(copy_e14())
    total += sum(credits[g]["bytes"] for g in E14)
    json.dump(credits, open(os.path.join(OUT, "clips.json"), "w"), indent=1)
    print(f"total {total/1024:.0f} KB in {len(credits)} clips")

def copy_e14():
    """Copies the Epic 14 clips byte for byte; their credits: the main recording, and `mixedWith` for the others."""
    man, made = json.load(open(os.path.join(E14_DIR, "sources/manifest.json"))), {}
    where = {}
    for d in ("clips", "clips-2"):
        for page, m in json.load(open(os.path.join(E14_DIR, d, "clips.json"))).items(): made[page], where[page] = m, d
    # round 2's sources that round 1 did not have
    for c in json.load(open(os.path.join(E14_DIR, "credits-2.json"))): man.setdefault(str(c["id"]), {"license": "CC0 1.0", **c})
    out = {}
    for gid, (page, kbps, ids) in E14.items():
        data = open(os.path.join(E14_DIR, where[page], f"{page}.mp3"), "rb").read()
        open(os.path.join(OUT, f"{gid}.mp3"), "wb").write(data)
        c = [{"freesoundId": i, **{k: man[str(i)][k] for k in ("name", "author", "license", "url")}} for i in ids]
        out[gid] = {**c[0], "seconds": round(made[page]["dur"], 2), "kbps": kbps, "bytes": len(data)}
        if len(c) > 1:
            out[gid]["mixedWith"] = c[1:]
    return out

# Epic 15 (designer 2026-12-24): the picked sounds of the new zombies, copied as their page plays them (docs/audio/new-zombies/,
# made by its mix.py): game id -> (page clip, the Freesound ids it is mixed from, the main one first).
E15_DIR = os.path.join(ROOT, "docs/audio/new-zombies")
E15 = {
    "z_sleeper_twitch": ("SL1_E", (476437,)),  # Story 15.2
    "z_sleeper_rise": ("SL2_B", (578874, 537883, 398032)),
    "z_looter_steal": ("LO1_B", (767614, 395824)),  # Story 15.3
    "z_looter_run": ("LO2_B", (202096, 184372)),
    "z_looter_paid_a": ("LO3_A", (209578, 395824)),
    "z_looter_paid_b": ("LO3_B", (211447, 395824)),
    "z_stalker_freeze": ("ST1_A", (134025, 621977)),  # Story 15.4
    "z_stalker_run": ("ST2_A", (51148,)),
    "z_stalker_stands": ("ST3_A", (368615,)),
    "z_firefighter_breath": ("FF1_B", (571004, 178566)),  # Story 15.5
    "z_fire_doused": ("FF2_B", (155660, 676003)),
    "z_lineman_hum": ("LM1_A", (677736, 449013)),  # Story 15.6
    "z_machine_off": ("LM2_B", (512471, 853286, 443465)),
    "z_lineman_strike": ("LM3_B", (136542, 399183)),
    "z_grabber_warn": ("GR1_B", (676988, 676479)),  # Story 15.7
    "z_grabber_snatch": ("GR2_A", (60004, 495118)),
    "z_grabber_hold": ("GR3_B", (676986, 803939)),
    "z_chained_tight": ("CH1_F", (676988,)),  # Story 15.8
    "z_chained_hit": ("CH2_D", (340534, 629977, 841404)),
    "z_chained_berserk": ("CH3_B", (416049,)),
    "z_dog_berserk": ("CH4_A", (398430, 190595)),
    "z_dog_growl": ("CH5_A", (372531,)),
}

# Story 15.2 review: a clip whose short peaks are held down (dB), so that it can play as loud as the scream without distorting.
# The page's own clip stays as picked; only the game's copy is limited (3 ms look-ahead) and encoded again at 96 kbps.
E15_TAME = {"z_sleeper_rise": 7}

def tamed(path, db):
    x, w = decode(path).astype(float), int(0.003 * SR)
    g = np.minimum(1, np.abs(x).max() * 10 ** (-db / 20) / np.maximum(np.abs(x), 1e-9))
    low = np.lib.stride_tricks.sliding_window_view(np.pad(g, (w, w), constant_values=1), 2 * w + 1).min(1)
    k = np.hanning(2 * w + 3)[1:-1]
    y = x * np.convolve(np.pad(low, (w, w), mode="edge"), k / k.sum(), mode="valid")
    y *= 10 ** (-1.5 / 20) / np.abs(y).max()
    return subprocess.run(["ffmpeg", "-v", "error", "-f", "f32le", "-ac", "1", "-ar", str(SR), "-i", "-", "-b:a", "96k", "-map_metadata", "-1", "-f", "mp3", "-"],
                          input=y.astype(np.float32).tobytes(), capture_output=True, check=True).stdout

def copy_e15():
    """Copies the Epic 15 clips byte for byte (but `E15_TAME`), with their credits from the page's credits.md."""
    man, rows = json.load(open(os.path.join(E15_DIR, "manifest.json"))), {}
    for line in open(os.path.join(E15_DIR, "credits.md")):
        c = [x.strip() for x in line.strip().strip("|").split("|")]
        if len(c) == 5 and c[0].isdigit(): rows[int(c[0])] = {"freesoundId": int(c[0]), "name": c[1], "author": c[2], "license": "CC0 1.0", "url": c[4]}
    out = {}
    for gid, (page, ids) in E15.items():
        src = os.path.join(E15_DIR, "page/clips", f"{page}.mp3")
        data = tamed(src, E15_TAME[gid]) if gid in E15_TAME else open(src, "rb").read()
        open(os.path.join(OUT, f"{gid}.mp3"), "wb").write(data)
        out[gid] = {**rows[ids[0]], "seconds": man[page.replace("_", "")]["s"], "kbps": 96 if gid in E15_TAME else 64, "bytes": len(data)}
        if len(ids) > 1: out[gid]["mixedWith"] = [rows[i] for i in ids[1:]]
    return out

# Story 9.10b review M1: where each timed clip's impact is (the loudest 10 ms, decoded from the shipped file), so a cue can
# skip the clip's pre-roll and land the impact on its moment. Written to apps/client/src/audio/clipImpacts.ts.
IMPACT_IDS = ["z_bite_a", "z_bite_b", "z_swipe", "z_flesh_hit_a", "z_flesh_hit_b", "z_grab_a", "z_grab_b", "z_spit_hit",
              "z_fall_a", "z_fall_b", "z_skid", "z_fall_heavy", "z_gore_a", "z_gore_b", "z_limb_off", "z_saw_half"]

# re-review RR1-N3: clips whose loudest moment comes late in a longer sound (a bite's crunch, a grab's tug): their impact is
# their onset (the first 10 ms within −12 dB of the loudest), so the cue keeps their start
ONSET_IDS = {"z_bite_b", "z_grab_b"}

def impact_s(path, gid=""):
    x = decode(path)
    w = int(0.01 * SR)
    e = np.sqrt(np.convolve(x ** 2, np.ones(w) / w, mode="valid"))
    if gid in ONSET_IDS:
        return round(float(np.argmax(e >= e.max() * 10 ** (-12 / 20))) / SR, 3)
    return round(float(np.argmax(e)) / SR, 3)

def write_impacts():
    rows = "".join(f"  {gid}: {impact_s(os.path.join(OUT, gid + '.mp3'), gid)},\n" for gid in IMPACT_IDS)
    ts = ("/**\n * Story 9.10b review M1 (generated by tools/audio/clips.py: do not edit): where each timed clip's impact is, in s from\n"
          " * the clip's start (the loudest 10 ms of the shipped file, decoded), so a cue can skip the pre-roll and land the impact\n"
          " * on its moment.\n */\nexport const IMPACT_S: Readonly<Record<string, number>> = {\n" + rows + "};\n")
    open(os.path.join(ROOT, "apps/client/src/audio/clipImpacts.ts"), "w").write(ts)

def preview_url(sid):
    # Freesound API (the cloud environment's proxy adds the key): the record carries the HQ preview URL
    rec = json.loads(urllib.request.urlopen(f"https://freesound.org/apiv2/sounds/{sid}/?fields=previews", timeout=60).read())
    return rec["previews"]["preview-hq-mp3"]

if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "--impacts":
        write_impacts()
    elif len(sys.argv) > 1 and sys.argv[1] == "--epic15":  # only the Epic 15 clips and their credits (no network)
        path = os.path.join(OUT, "clips.json")
        json.dump({**json.load(open(path)), **copy_e15()}, open(path, "w"), indent=1)
    elif len(sys.argv) > 1 and sys.argv[1] == "--epic14":  # only the Epic 14 clips and their credits (no network)
        path = os.path.join(OUT, "clips.json")
        json.dump({**json.load(open(path)), **copy_e14()}, open(path, "w"), indent=1)
    else:
        main()
        write_impacts()
