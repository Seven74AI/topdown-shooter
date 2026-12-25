# Choice 27 B: the Grabber's walk before / after, one sheet: python3 walk-sheet.py <beforeDir> <afterDir> <out.png>
import sys
from PIL import Image, ImageDraw, ImageFont
B, A, OUT = sys.argv[1:4]
F = lambda s: ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", s)
SZ = {844: (540, 219, 78, 52), 568: (365, 177, 53, 35)}
W, CW, CH = 1500, 340, 227
im = Image.new("RGB", (W, 120 + 2 * (CH + 90) + 2 * 330), (22, 23, 26)); d = ImageDraw.Draw(im)
d.text((24, 16), "420  Grabber's walk: before (57 px/m) and after (97 px/m)", font=F(28), fill="white")
d.text((24, 56), "Same pictures of the walk, same place, real game, solo. Top: phone pixels enlarged. Bottom: as large as on the phone.", font=F(17), fill=(170, 172, 178))
y = 100
for w in (844, 568):
    cx, cy, rx, ry = SZ[w]
    d.text((24, y), f"{w} wide, enlarged", font=F(18), fill=(255, 200, 90))
    x = 24
    for look, k in (("b", 0), ("c", 4)):
        for n, D in (("before", B), ("after", A)):
            s = Image.open(f"{D}/420-walk-{look}{k}-{n}-{w}.png").convert("RGB").crop((2 * (cx - rx), 2 * (cy - ry), 2 * (cx + rx), 2 * (cy + ry)))
            im.paste(s.resize((CW, CH), Image.LANCZOS), (x, y + 28)); d.text((x + 6, y + 30), f"{n} · GR-{look.upper()}", font=F(16), fill="white"); x += CW + (12 if n == "before" else 30)
    y += CH + 60
x = 24
for w, h in ((844, 390), (568, 320)):
    for i, (n, D) in enumerate((("before", B), ("after", A))):
        cx, cy, *_ = SZ[w]; s = Image.open(f"{D}/420-walk-b0-{n}-{w}.png").convert("RGB")
        s = s.crop((2 * (cx - 170), 2 * (cy - 140), 2 * (cx + 170), 2 * (cy + 140))).resize((340, 280), Image.LANCZOS)
        im.paste(s, (x, y + 28)); d.text((x, y), f"{w} wide · {n}", font=F(18), fill=(255, 200, 90)); x += 352 if i == 0 else 370
im.crop((0, 0, W, y + 330)).save(OUT)
