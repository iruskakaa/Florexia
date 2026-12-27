#!/usr/bin/env python3
"""Florexia APK ikonu üretir (PIL ile, font gerektirmez)."""
import os
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.join(os.path.dirname(__file__), '..', 'android', 'res')
RES = os.path.abspath(ROOT)


def draw_icon(size, pad_ratio=0.0):
    """Koyu arka plan + altın çerçeve + F harfi. pad_ratio: adaptive icon güvenli alanı."""
    S = 4  # supersampling
    W = size * S
    img = Image.new('RGBA', (W, W), (10, 5, 7, 255))
    d = ImageDraw.Draw(img)

    # arka plan ışıması
    glow = Image.new('RGBA', (W, W), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    r = int(W * 0.46)
    cx = cy = W // 2
    gd.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(122, 28, 58, 210))
    glow = glow.filter(ImageFilter.GaussianBlur(int(W * 0.10)))
    img = Image.alpha_composite(img, glow)
    d = ImageDraw.Draw(img)

    # içerik ölçeği
    k = 1.0 - pad_ratio * 2
    def P(x, y):
        return (cx + (x - 0.5) * W * k, cy + (y - 0.5) * W * k)

    gold = (222, 184, 108, 255)
    gold2 = (250, 226, 166, 255)
    gold_dark = (150, 110, 52, 255)

    # çift yuvarlak çerçeve
    def ring(rad, width, col):
        r_px = rad * W * k
        d.ellipse([cx - r_px, cy - r_px, cx + r_px, cy + r_px], outline=col, width=int(W * k * width))
    ring(0.44, 0.022, gold)
    ring(0.40, 0.008, gold_dark)

    # F harfi (serifli, bloklardan)
    sw = 0.085   # dikey kalınlık
    x0, x1 = 0.37, 0.45   # dikey gövde
    top, bot = 0.30, 0.72
    def rect(a, b, c, e, col):
        p1 = P(a, b); p2 = P(c, e)
        d.rounded_rectangle([p1[0], p1[1], p2[0], p2[1]], radius=int(W * k * 0.012), fill=col)
    rect(x0, top, x1, bot, gold2)                 # gövde
    rect(0.34, top, 0.67, top + sw, gold2)        # üst kol
    rect(0.34, top - 0.025, 0.70, top + 0.012, gold)  # üst serif
    rect(0.34, bot - 0.012, 0.56, bot + 0.025, gold)  # alt serif
    rect(x0, 0.48, 0.59, 0.48 + sw * 0.9, gold2)  # orta kol
    rect(0.59, 0.45, 0.62, 0.48 + sw * 0.9 + 0.03, gold)  # orta kol ucu

    # elmas süs
    def diamond(px, py, rr, col):
        p = P(px, py); q = rr * W * k
        d.polygon([(p[0], p[1] - q), (p[0] + q * 0.78, p[1]), (p[0], p[1] + q), (p[0] - q * 0.78, p[1])], fill=col)
    diamond(0.50, 0.215, 0.045, gold2)
    diamond(0.50, 0.215, 0.022, (160, 30, 70, 255))

    return img.resize((size, size), Image.LANCZOS)


def save(img, rel):
    p = os.path.join(RES, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    img.save(p, 'PNG')
    print('yazıldı', rel)


def main():
    # eski Android (API < 26) için normal ikonlar
    for dpi, sz in (('mdpi', 48), ('hdpi', 72), ('xhdpi', 96), ('xxhdpi', 144), ('xxxhdpi', 192)):
        save(draw_icon(sz), 'mipmap-%s/ic_launcher.png' % dpi)
    # adaptive icon foreground (432x432, güvenli alan)
    save(draw_icon(432, pad_ratio=0.16), 'drawable-nodpi/ic_launcher_fg.png')


if __name__ == '__main__':
    main()
