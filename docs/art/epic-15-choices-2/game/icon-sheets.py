# Puts shoot-icons.mjs's stills on sheets 422, 423, 426 and 427: python3 icon-sheets.py <dir844> <dir568> <outDir>
import sys
from PIL import Image, ImageDraw, ImageFont
D = {844: sys.argv[1], 568: sys.argv[2]}; OUT = sys.argv[3]
F = lambda s: ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", s)
Z = {844: 140.6, 568: 94.7}  # screen pixels a metre
NAMES = {"A": "A  crossed-out plug", "B": "B  crossed-out bolt", "C": "C  power sign (my pick)", "0": "now, no icon"}
def cut(name, w, x0, y0, x1, y1, size):
    s = Image.open(f"{D[w]}/{name}-{w}.png").convert("RGB"); z = Z[w]; cx, cy = s.width / 2, s.height / 2
    return s.crop(tuple(int(v) for v in (cx + x0 * z, cy + y0 * z, cx + x1 * z, cy + y1 * z))).resize(size, Image.LANCZOS)
def page(w, h, title, sub):
    im = Image.new("RGB", (w, h), (22, 23, 26)); d = ImageDraw.Draw(im); d.text((24, 14), title, font=F(28), fill="white"); d.text((24, 54), sub, font=F(16), fill=(170, 172, 178)); return im, d
ROWS = [("day-lit", "normal wave,\nin a lamp's\nlight"), ("day-unlit", "normal wave,\nno light"), ("blackout-lit", "blackout,\nin the light"), ("blackout-unlit", "blackout,\nno light")]
for w in (844, 568):
    CW, CH = 420, 350
    im, d = page(150 + 4 * (CW + 10), 120 + 4 * (CH + 10), f"422  Icon above a turret a Lineman switched off, {w} wide", "Real game, enlarged. Top pair: plain and Smart side by side. Bottom pair: Smart and plain, damaged (the icon sits over the health bar). A proposal: not in the game.")
    for i, c in enumerate("ABC0"): d.text((150 + i * (CW + 10), 86), NAMES[c], font=F(20), fill=(255, 200, 90) if c != "0" else (170, 172, 178))
    for r, (k, t) in enumerate(ROWS):
        y = 118 + r * (CH + 10); d.multiline_text((16, y + 120), t, font=F(17), fill="white")
        for i, c in enumerate("ABC0"): im.paste(cut(f"icon-{k}-{c}", w, 0.0, -2.35, 5.6 - 0.8, 1.65, (CW, CH)), (150 + i * (CW + 10), y))
    im.save(f"{OUT}/422-icons-{w}.png")
im, d = page(20 + 8 * 232, 560, "423  How the icon comes and goes (C; the same for A and B)", "He comes in reach: the turret flickers as today, and the icon pops in as its last light is gone. He dies: 2 s later the power is back and the icon is gone in 0.15 s.")
ST = [("go-C-0", "on"), ("go-C-0.1", "0.10 s: flickers"), ("go-C-0.31", "0.31 s: pops in"), ("go-C-0.36", "0.36 s"), ("go-C-0.6", "stays while off"), ("back-C-0.02", "back: 0.02 s"), ("back-C-0.09", "0.09 s: fades"), ("back-C-0.3", "on again")]
for j, w in enumerate((844, 568)):
    for i, (n, t) in enumerate(ST):
        x, y = 20 + i * 232, 118 + j * 222; im.paste(cut("icon-" + n, w, 0.9, -1.3, 3.4, 0.75, (226, 186)), (x, y))
        if j == 0: d.text((x, 92), t, font=F(16), fill=(255, 200, 90))
    d.text((26, 118 + j * 222 + 160), f"{w} wide", font=F(15), fill="white")
im.save(f"{OUT}/423-icon-comes-and-goes.png")
im, d = page(20 + 3 * 640, 1010, "427  Option: the same icon on every machine he switches off", "Left: a turret. Right: a floodlight. The rule switches off turrets and floodlights only; Med Station, traps and mines work on, so they get none.")
for j, w in enumerate((844, 568)):
    for i, c in enumerate("ABC"):
        im.paste(cut(f"icon-lamps-{c}", w, 0.4, -1.3, 5.4, 2.05, (620, 415)), (20 + i * 640, 122 + j * 445)); d.text((24 + i * 640, 98 + j * 445), f"{NAMES[c]}, {w} wide", font=F(16), fill=(255, 200, 90))
im.save(f"{OUT}/427-icon-lamps.png")
for w in (844, 568):
    for k in ("day-unlit", "blackout-unlit"): Image.open(f"{D[w]}/icon-{k}-C-{w}.png").convert("RGB").save(f"{OUT}/426-icon-C-{k.replace("day", "wave")}-{w}.png")
