import sys
from PIL import Image

def process(src, dst):
    im = Image.open(src).convert('RGB')
    px = im.load()
    w, h = im.size
    out = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    op = out.load()
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            mx = r if r > b else b
            if g > mx * 1.20 and g > 70:
                continue
            a = int(((mx - g) + 18) * 255 / 60.0)
            if a <= 0:
                continue
            if a > 255:
                a = 255
            if g > mx:
                g = mx
            op[x, y] = (r, g, b, a)
    bbox = out.getbbox()
    if not bbox:
        raise SystemExit('empty ' + src)
    img = out.crop(bbox)
    iw, ih = img.size
    side = int(max(iw, ih) * 448 / 424)
    canvas = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    canvas.paste(img, ((side - iw) // 2, (side - ih) // 2), img)
    canvas = canvas.resize((448, 448), Image.LANCZOS)
    canvas.save(dst, optimize=True)
    print('ok', dst, 'bbox', iw, ih)

if __name__ == '__main__':
    process(sys.argv[1], sys.argv[2])
