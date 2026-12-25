# Puts shoot-card-wall.mjs's stills on sheet 431: python3 card-wall-sheet.py <dir> <outDir>
import sys
from PIL import Image, ImageDraw, ImageFont
D, OUT = sys.argv[1:3]
F = lambda s: ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", s)
im = Image.new("RGB", (1480, 1190), (22, 23, 26)); d = ImageDraw.Draw(im)
d.text((24, 14), "431  The Grabber's card, and his silhouette behind a wall", font=F(28), fill="white")
d.text((24, 54), "Real game, enlarged. Before: both cut his sharper walk pictures in the wrong place. After: whole.", font=F(16), fill=(170, 172, 178))
CARD = {844: (570, 86, 1118, 274), 568: (300, 86, 848, 290)}
for r, w in enumerate((844, 568)):
    y = 122 + r * 535
    d.text((24, y - 26), f"{w} wide", font=F(18), fill="white")
    for c, k in enumerate(("before", "after")):
        x = 24 + c * 725; col = (255, 120, 110) if k == "before" else (143, 214, 148)
        d.text((x + 120, y - 26), k, font=F(18), fill=col)
        for i, t in enumerate((900, 1500)):
            s = Image.open(f"{D}/card-{k}-{t}-{w}.png").convert("RGB"); b = CARD[w]; s = s.crop(b); im.paste(s.resize((352, int(352 * s.height / s.width)), Image.LANCZOS), (x + i * 358, y))
        s = Image.open(f"{D}/wall-{k}-{w}.png").convert("RGB"); z = 140.6 if w == 844 else 94.7; cx, cy = s.width / 2, s.height / 2
        im.paste(s.crop(tuple(int(v) for v in (cx - 0.6 * z, cy - 0.75 * z, cx + 5.4 * z, cy + 2.25 * z))).resize((710, 355), Image.LANCZOS), (x, y + 140))
im.save(f"{OUT}/431-card-and-wall.png")
