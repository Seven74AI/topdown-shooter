# Sheets 440 to 446 from the stills of shoot-legs.mjs.   python3 docs/art/epic-15-choices-2/game/legs-sheets.py <the stills' dir, with its output in "log">
import json, os, re, sys
from PIL import Image, ImageDraw, ImageFont
IN = sys.argv[1]; HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + "/"
at = {m[1]: json.loads(m[2]) for m in re.finditer(r"^STILL (\S+) (\{.*\})$", open(IN + "/log").read(), re.M)}
F = lambda n: ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", n)
def shot(name, w=844, m=(1.0, 0.68), ppm=150):
    """The game's own pixels round it, `m` metres each way."""
    n = f"{name}-{w}"; a = at[n]; z = a["zoom"]
    im = Image.open(f"{IN}/{n}.png").convert("RGB"); f = im.width / (w * 2)
    q = z * f  # the still's pixels a metre
    x, y = a["x"] * f, a["y"] * f
    return im.crop([round(v) for v in (x - m[0] * q, y - m[1] * q, x + m[0] * q, y + m[1] * q)]).resize((round(2 * m[0] * ppm), round(2 * m[1] * ppm)), Image.LANCZOS)
def strip(look, what, i, m=(1.0, 0.68), ppm=150):
    """A frame of the picked strip, turned to face left as in the stills, on a plain grey."""
    im = Image.open(f"{HERE}strips/legs-D-ST-{look}-{what}.webp").convert("RGBA"); s = im.height
    f = im.crop((i * s, 0, i * s + s, s)).rotate(180); g = Image.new("RGBA", (s, s), "#4d5054"); g.alpha_composite(f)
    k = Image.new("RGB", (round(2 * m[0] * 160), round(2 * m[1] * 160)), "#4d5054"); k.paste(g.convert("RGB"), ((k.width - s) // 2, (k.height - s) // 2))
    return k.resize((round(2 * m[0] * ppm), round(2 * m[1] * ppm)), Image.LANCZOS)
def sheet(no, title, rows, heads=None, left=250):
    w, h = rows[0][1][0].size; n = max(len(r[1]) for r in rows); top = 90
    c = Image.new("RGB", (left + n * (w + 6), top + len(rows) * (h + 6)), "#16171a"); d = ImageDraw.Draw(c)
    d.text((16, 12), title, font=F(26), fill="#fff")
    for i, t in enumerate(heads or []): d.text((left + i * (w + 6) + 8, 56), t, font=F(20), fill="#aaacb2")
    for j, (t, pics) in enumerate(rows):
        d.multiline_text((16, top + j * (h + 6) + 20), t, font=F(22), fill="#8fd694" if "game" in t or "after" in t else "#d8d8dc", spacing=6)
        for i, p in enumerate(pics): c.paste(p, (left + i * (w + 6), top + j * (h + 6)))
    c.save(f"{HERE}{no}.png"); print(no, c.size)
def main():
    T = [0.03, 0.1, 0.17, 0.23, 0.3, 0.37, 0.43, 0.5, 0.57]
    heads = [f"{t:.2f} s" for t in T]
    for no, w in (("440-blow-game-beside-strip-844", 844), ("441-blow-game-beside-strip-568", 568)):
        rows = []
        for l in "AB":
            rows.append((f"ST-{l}\npicked strip", [strip(l, "blow", round(t * 30)) for t in T]))
            rows.append((f"ST-{l}\nthe game, I\nwalk away", [shot(f"blow-{l}-{t}-after", w) for t in T]))
            rows.append((f"ST-{l}\nthe game, I\nstand still", [shot(f"still-{l}-{t}-after", w) for t in T]))
        sheet(no, f"{no[:3]}   The blow: the picked strip (35 D) and the real game at {w}. In the game its legs go on from the step it was in, so they are elsewhere in their loop than the strip's", rows, heads)
    rows = []
    for l in "AB":
        rows.append((f"ST-{l}\npicked strip", [strip(l, "run", round(((k / 10 - 0.44) % 1) * 12) % 12) for k in range(10)]))
        rows.append((f"ST-{l}\nthe game, 844", [shot(f"loop-{l}-{k}-after") for k in range(10)]))
        rows.append((f"ST-{l}\nthe game, 568", [shot(f"loop-{l}-{k}-after", 568) for k in range(10)]))
    sheet("442-run-game-beside-strip", "442   One loop of the run: the strip's nearest frame, and the game's ten pictures. The strip's shade on the ground is left out in the game", rows, [f"picture {k}" for k in range(10)])
    for no, w in (("443-standing-near-death-844", 844), ("444-standing-near-death-568", 568)):
        rows = []
        for l in "AB":
            for n in ("before", "after"): rows.append((f"ST-{l}\n{n}", [shot(f"{p}-{l}-{n}", w, (1.0, 0.75), 200) for p in ("far", "near", "falls", "dead")]))
        sheet(no, f"{no[:3]}   Before and after, the real game at {w}", rows, ["watched", "watched, under 3 m", "it falls", "dead"], 200)
    sheet("445-wall-blackout-low-switch", "445   The rest of it, the real game", [(f"ST-{l}\nthe game, {w}", [shot(f"{p}-{l}-{n}", w, (1.3, 0.85), 160) for p, n in (("wall-blow", "after"), ("blackout-far", "after"), ("blackout-run", "after"), ("blackout-blow", "after"), ("switch-near", "after"), ("switch-blow", "after"))]) for l in "AB" for w in (844, 568)], ["behind a wall", "blackout, watched", "blackout, runs", "blackout, blow", "after an app switch", "and its blow"])
    sheet("446-fx-low", "446   fx=low, the real game at 844", [(f"ST-{l}\nthe game", [shot(f"{p}-{l}-low") for p in ("run", "far", "near", "blow", "dead") if p != "blow"] + [shot(f"blow-{l}-{t}-low") for t in (0.1, 0.3, 0.57)]) for l in "AB"], ["runs", "watched", "under 3 m", "dead", "blow 0.10 s", "0.30 s", "0.57 s"])
    a, b = [Image.open(f"{IN}/card-stops-{n}-844.png").convert("RGB") for n in ("before", "after")]; c5 = Image.open(f"{IN}/card-stops-after-568.png").convert("RGB")
    c = Image.new("RGB", (a.width * 2 + 10, a.height + 60 + c5.height + 60), "#16171a"); d = ImageDraw.Draw(c)
    for im, x, y, t in ((a, 0, 60, "447   Its card, before, 844"), (b, a.width + 10, 60, "after, 844"), (c5, 0, a.height + 120, "after, 568")): c.paste(im, (x, y)); d.text((x + 16, y - 46), t, font=F(26), fill="#fff")
    c.save(HERE + "447-card.png")
main()
