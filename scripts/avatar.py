"""Аватарка Noventis для Instagram: 3 варианта в стиле сайта (Unbounded, тёмный фон, золото).
Запуск: python scripts/avatar.py <папка вывода> <папка со шрифтами Unbounded/Manrope>"""
import math, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops, ImageEnhance

OUT = Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
F = Path(sys.argv[2])
ROOT = Path(__file__).resolve().parent.parent
S = 1080
BG = (6, 7, 11)
INK = (244, 241, 234)
GOLD = (226, 189, 127)
GOLD2 = (246, 220, 170)


def font(name, size, w):
    f = ImageFont.truetype(str(F / name), size)
    try:
        f.set_variation_by_axes([w])
    except Exception:
        pass
    return f


def radial(c1, c2, center=(0.5, 0.4), r=0.8):
    n = 270
    im = Image.new("RGB", (n, n)); px = im.load()
    cx, cy = center[0] * n, center[1] * n
    for y in range(n):
        for x in range(n):
            t = min(1, math.hypot(x - cx, y - cy) / (r * n)); t = t * t * (3 - 2 * t)
            px[x, y] = tuple(int(c1[i] + (c2[i] - c1[i]) * t) for i in range(3))
    return im.resize((S, S), Image.BICUBIC)


def glow(base, layer, radius, k):
    g = layer.filter(ImageFilter.GaussianBlur(radius))
    g = Image.eval(g, lambda v: int(v * k))
    return ImageChops.screen(ImageChops.screen(base, g), layer)


def put(d, txt, f, fill, cx, cy):
    b = d.textbbox((0, 0), txt, font=f)
    d.text((cx - (b[0] + b[2]) / 2, cy - (b[1] + b[3]) / 2), txt, font=f, fill=fill)
    return b[2] - b[0], b[3] - b[1]


def mono(d, size, cx, cy):
    """«N» + золотая точка, как wordmark на сайте"""
    f = font("Unbounded[wght].ttf", size, 700)
    bn = d.textbbox((0, 0), "N", font=f)
    wn = bn[2] - bn[0]
    r = size * 0.075
    gap = size * 0.06
    x0 = cx - (wn + gap + 2 * r) / 2 + r * 0.6
    d.text((x0 - bn[0], cy - (bn[1] + bn[3]) / 2), "N", font=f, fill=INK)
    dx = x0 + wn + gap + r
    dy = cy + (bn[3] - bn[1]) / 2 - r
    d.ellipse((dx - r, dy - r, dx + r, dy + r), fill=GOLD)


def v1():
    """Монограмма N. на тёмном фоне сайта"""
    im = radial((26, 24, 30), BG)
    lay = Image.new("RGB", (S, S)); d = ImageDraw.Draw(lay)
    mono(d, 470, S / 2, S / 2)
    return glow(im, lay, 50, 0.35)


def v2():
    """Полное слово Noventis. + тонкое золотое кольцо"""
    im = radial((24, 22, 28), BG)
    lay = Image.new("RGB", (S, S)); d = ImageDraw.Draw(lay)
    m = 70
    d.ellipse((m, m, S - m, S - m), outline=GOLD, width=8)
    f = font("Unbounded[wght].ttf", 122, 700)
    w, h = put(d, "Noventis", f, INK, S / 2 - 14, S / 2)
    r = 11
    x = S / 2 - 14 + w / 2 + 10 + r; y = S / 2 + h / 2 - r
    d.ellipse((x - r, y - r, x + r, y + r), fill=GOLD)
    return glow(im, lay, 30, 0.3)


def v3():
    """N. на фоне Земли — «вузы мира»"""
    src = ROOT / "public" / "img" / "earth.jpg"
    e = Image.open(src).convert("RGB")
    s = min(e.size); e = e.crop(((e.width - s) // 2, (e.height - s) // 2, (e.width + s) // 2, (e.height + s) // 2)).resize((S, S), Image.LANCZOS)
    e = ImageEnhance.Brightness(e).enhance(0.75)
    e = ImageEnhance.Color(e).enhance(0.7)
    dark = radial((0, 0, 0), (0, 0, 0))
    vign = radial((255, 255, 255), (60, 60, 60), center=(0.5, 0.5), r=0.75).convert("L")
    im = Image.composite(e, dark, vign)
    lay = Image.new("RGB", (S, S)); d = ImageDraw.Draw(lay)
    mono(d, 450, S / 2, S / 2)
    return glow(im, lay, 45, 0.45)


def circle(im):
    m = Image.new("L", (S, S), 0); ImageDraw.Draw(m).ellipse((0, 0, S, S), fill=255)
    c = Image.new("RGB", (S, S), (250, 250, 250)); c.paste(im, mask=m)
    return c


sheet = Image.new("RGB", (S * 3 + 80, S + 260), (250, 250, 250))
ds = ImageDraw.Draw(sheet)
for i, fn in enumerate((v1, v2, v3), 1):
    im = fn(); im.save(OUT / f"noventis_ava{i}.png")
    x = 20 + (S + 20) * (i - 1)
    sheet.paste(circle(im), (x, 20))
    sheet.paste(circle(im).resize((150, 150), Image.LANCZOS), (x + S // 2 - 75, S + 60))
    put(ds, str(i), font("Manrope[wght].ttf", 40, 800), (40, 40, 40), x + S // 2, S + 235)
sheet.save(OUT / "noventis_sheet.png")
print("ok")
