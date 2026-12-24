"""Builds the listening page: page.html + recipes + pictures (from the look page's atlases) -> page/index.html.  python3 docs/audio/new-zombies/build.py"""
import base64, io, json, os
from PIL import Image
from recipes import PICKS, Z
H = os.path.dirname(os.path.abspath(__file__)); A = os.path.join(H, "../../art/new-zombies/page/atlas/")
PIC = dict(sleeper="sleeper lie/1/2", looter="looter flee/0/2", stalker="stalker near/0/0", firefighter="firefighter walk/0/2", lineman="lineman walk/0/2", grabber="grabber reach/1/3", chained="dog pair/0/0")
def pic(v):
    n, k = v.split(" "); fr = json.load(open(A + n + ".json"))["frames"]; im = Image.open(A + n + ".webp").convert("RGBA")
    x, y, w, h = fr[k][:4]; c = im.crop((x, y, x + w, y + h)); c.thumbnail((180, 180)); b = io.BytesIO(); c.save(b, "webp", quality=88)
    return "data:image/webp;base64," + base64.b64encode(b.getvalue()).decode()
data = [dict(id=z["id"], name=z["name"], line=z["line"], pic=pic(PIC[z["id"]]), moments=[dict(id=m["id"], name=m["name"], when=m["when"], takes=[[t[0], t[1]] for t in m["takes"] if t[0] not in "AB"]) for m in z["moments"] if not PICKS[m["id"]]]) for z in Z if any(not PICKS[m["id"]] for m in z["moments"])]
os.makedirs(H + "/page/", exist_ok=True)
s = open(H + "/page.html").read().replace("/*DATA*/[]", json.dumps(data, ensure_ascii=False).replace("</", "<\\/"))
open(H + "/page/index.html", "w").write(s); print(len(s) // 1024, "KB,", sum(len(z["moments"]) for z in data), "moments")
