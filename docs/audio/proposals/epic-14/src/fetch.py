# Fetches the Epic 14 source recordings from Freesound (Creative Commons 0 only, checked on the API's licence field) and
# keeps the stretch each sound uses: sources/<id>.mp3 (the HQ preview, cut without re-encoding) + sources/manifest.json.
#   python3 docs/audio/proposals/epic-14/src/fetch.py [cache_dir]
# The Freesound key is added by the environment's proxy (none is stored here).
import json, os, subprocess, sys, time, urllib.request

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = sys.argv[1] if len(sys.argv) > 1 else "/tmp/epic14-cache"
os.makedirs(CACHE, exist_ok=True)
# id: (sounds it is used in, start s, length s; None = whole file)
USE = {
    394732: ("SB-A", None), 65620: ("SB-A", None), 608216: ("SB-A SB-C", None), 338197: ("SB-C", None),
    844112: ("SB-B SS-A SS-C", None), 241592: ("SS-B SS-C", None), 850699: ("SS-B", None),
    221546: ("SS-A SS-B", None), 537684: ("SS-B", None), 489566: ("SS-C", None), 411441: ("SS-A", None),
    525105: ("RB-A RB-B RB-C", None), 525101: ("RB-A RB-B RB-C", None), 525104: ("RB-A RB-B RB-C", None), 91040: ("RB-C", None),
    792354: ("RB-A RB-B RS-A RS-B", None), 340539: ("RB-A RB-B RB-C", None), 340492: ("RB-A RB-B RS-A", None), 778419: ("RB-C", None),
    320353: ("RB-A RB-B", None), 30932: ("RB-B", None),
    795467: ("RS-A", None), 426627: ("RS-B", None), 339363: ("RS-A RS-B OT-A", None), 778421: ("RS-A RS-B", None), 811949: ("RS-B OD", None),
    125168: ("OG-A OD", (9, 8)), 641208: ("OG-B", (18, 10)), 449013: ("OG-B", (20, 9)), 384701: ("OG-A OD", None), 262510: ("OD", (6.5, 4)),
    637762: ("OT-A OT-B", (0, 24)), 637760: ("OT-A OT-B", (0, 17)), 240329: ("OT-A OD", None), 812058: ("OT-B", None), 812057: ("OT-B", None),
    836185: ("OR-A", (2, 9)), 724703: ("OR-B", (1, 9)), 701326: ("OD", None), 47646: ("OD TW-C", None),
    202531: ("BK-A", None), 435780: ("BK-A", None), 485776: ("BK-B", None), 558991: ("BK-B", None), 407138: ("BK-C", (0, 7)), 387976: ("BK-C", None),
    219047: ("TW-A", None), 271945: ("TW-A TW-C", None), 607382: ("TW-B", (11, 8)),
    740238: ("ST-A", None), 740253: ("ST-A ST-B ST-C", None),
}
FIELDS = "id,name,username,license,duration,description,tags,previews,url"

def get(url, path):
    if not os.path.exists(path):
        for i in range(6):
            try:
                data = urllib.request.urlopen(url, timeout=60).read()
                break
            except Exception as e:  # the API allows about 60 calls a minute
                print("  retry", e); time.sleep(10 * (i + 1))
        else: raise RuntimeError(url)
        open(path, "wb").write(data); time.sleep(1)
    return path

man = {}
for i, (used, cut) in USE.items():
    s = json.load(open(get(f"https://freesound.org/apiv2/sounds/{i}/?fields={FIELDS}", f"{CACHE}/s_{i}.json")))
    assert s["license"].startswith(("http://creativecommons.org/publicdomain/zero/", "https://creativecommons.org/publicdomain/zero/")), (i, s["license"])
    src, out = get(s["previews"]["preview-hq-mp3"], f"{CACHE}/{i}.mp3"), f"{HERE}/sources/{i}.mp3"
    span = ["-ss", str(cut[0]), "-t", str(cut[1])] if cut else []
    subprocess.run(["ffmpeg", "-v", "error", "-y", *span, "-i", src, "-map", "0:a", "-map_metadata", "-1", "-c", "copy", out], check=True)
    man[i] = dict(used=used, name=s["name"], author=s["username"], license="CC0 1.0", url=s["url"], cut=cut)
json.dump(man, open(f"{HERE}/sources/manifest.json", "w"), indent=1, ensure_ascii=False)
print(len(man), "recordings,", sum(os.path.getsize(f"{HERE}/sources/{i}.mp3") for i in man) // 1024, "KB")
