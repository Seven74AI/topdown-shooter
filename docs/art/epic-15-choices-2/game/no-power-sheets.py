# Puts shoot-no-power.mjs's stills on sheets 428 (the game beside the picked still) , 429 (how it comes and goes) and 437 (stacked machines): python3 no-power-sheets.py <dir> <outDir>
import sys
from PIL import Image, ImageDraw, ImageFont
D, OUT = sys.argv[1:3]
F = lambda s: ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", s)
Z = {844: 140.6, 568: 94.7}  # screen pixels a metre
def cut(name, w, x0, y0, x1, y1, size):
    s = Image.open(f"{D}/np-{name}-{w}.png").convert("RGB"); z = Z[w]; cx, cy = s.width / 2, s.height / 2
    return s.crop(tuple(int(v) for v in (cx + x0 * z, cy + y0 * z, cx + x1 * z, cy + y1 * z))).resize(size, Image.LANCZOS)
def page(w, h, title, sub):
    im = Image.new("RGB", (w, h), (22, 23, 26)); d = ImageDraw.Draw(im); d.text((24, 14), title, font=F(28), fill="white"); d.text((24, 54), sub, font=F(16), fill=(170, 172, 178)); return im, d
ROWS = [("wave-lit", "normal wave,\nin a lamp's\nlight"), ("wave-unlit", "normal wave,\nno light"), ("blackout-lit", "blackout,\nin the light"), ("blackout-unlit", "blackout,\nno light")]
CW, CH = 440, 348
im, d = page(150 + 4 * (CW + 10), 120 + 4 * (CH + 10), "428  In the game: the crossed-out bolt over machines a Lineman switched off", "Real game, enlarged. Turret, Smart Turret, floodlight; below them the same, damaged. Same bolt as picked: fuller and all white, the stroke blue, so it doesn't read as a star when small.")
for i, (w, k) in enumerate([(568, "game"), (568, "picked"), (844, "game"), (844, "picked")]): d.text((150 + i * (CW + 10), 86), f"{w} wide, " + ("in the game" if k == "game" else "the picked drawing"), font=F(19), fill=(255, 200, 90) if k == "game" else (170, 172, 178))
for r, (k, t) in enumerate(ROWS):
    y = 118 + r * (CH + 10); d.multiline_text((16, y + 120), t, font=F(17), fill="white")
    for i, (w, v) in enumerate([(568, "game"), (568, "picked"), (844, "game"), (844, "picked")]): im.paste(cut(f"{k}-{v}", w, 0.7, -2.0, 5.0, 1.4, (CW, CH)), (150 + i * (CW + 10), y))
im.save(f"{OUT}/428-no-power-game.png")
im, d = page(20 + 8 * 262, 560, "429  In the game: how the icon comes and goes", "In his reach the machines flicker as before; the icon pops in as the last light is gone. He dies: 2 s later the power is back and the icon is gone in 0.15 s.")
ST = [("go-0", "on"), ("go-0.1", "0.10 s: flickers"), ("go-0.31", "0.31 s: pops in"), ("go-0.36", "0.36 s"), ("go-0.6", "stays while off"), ("back-0.02", "back: 0.02 s"), ("back-0.09", "0.09 s: fades"), ("back-0.3", "on again")]
for j, w in enumerate((844, 568)):
    for i, (n, t) in enumerate(ST):
        x, y = 20 + i * 262, 118 + j * 222; im.paste(cut(n, w, 0.8, -1.35, 3.8, 0.8, (256, 184)), (x, y))
        if j == 0: d.text((x, 92), t, font=F(16), fill=(255, 200, 90))
    d.text((26, 118 + j * 222 + 160), f"{w} wide", font=F(15), fill="white")
im.save(f"{OUT}/429-no-power-comes-and-goes.png")
im, d = page(1480, 1110, "437  Choice 39: the icon lower, on its own machine", "Real game. Stacked, from the left: only the LOWER is off, only the UPPER, both. Below: the left of two; the lower lamp of two.")
for j, w in enumerate((844, 568)):
    for i, (k, t) in enumerate((("whole", "whole"), ("damaged", "damaged"))):
        x, y = 24 + i * 725, 118 + j * 495; d.text((x, y - 24), f"{w} wide, {t}", font=F(17), fill=(255, 200, 90)); im.paste(cut(f"stack-{k}", w, 0.4, -2.0 if w == 844 else -1.65, 6.0 if w == 844 else 5.4, 1.6 if w == 844 else 1.65, (708, 455 if w == 844 else 467)), (x, y))
im.save(f"{OUT}/437-icon-on-its-machine.png")
