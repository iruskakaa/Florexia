"""Generate three animated GIF profile frames."""
from PIL import Image, ImageDraw
import math, random, os

OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'img', 'frames')
SIZE = 448
SS = 2  # supersampling for the sparkle frames
N = 14


def save_gif(frames, path, duration=80):
    frames[0].save(path, save_all=True, append_images=frames[1:], duration=duration,
                   loop=0, disposal=2, optimize=False)


def blank(size, ss=1):
    return Image.new('RGBA', (size * ss, size * ss), (0, 0, 0, 0))


def finish(img, size, ss):
    img = img.resize((size, size), Image.LANCZOS)
    # GIF has 1-bit alpha: make the cut-out smooth and clean
    px = img.load()
    for y in range(size):
        for x in range(size):
            r, g, b, a = px[x, y]
            if a < 110:
                px[x, y] = (0, 0, 0, 0)
            else:
                px[x, y] = (r, g, b, 255)
    return img


def star(d, cx, cy, r, color=(255, 255, 255, 255)):
    pts = []
    for i in range(8):
        ang = i * math.pi / 4
        rad = r if i % 2 == 0 else r * 0.34
        pts.append((cx + math.cos(ang) * rad, cy + math.sin(ang) * rad))
    d.polygon(pts, fill=color)


def diamond(d, cx, cy, r, color=(255, 255, 255, 255)):
    d.polygon([(cx, cy - r), (cx + r * 0.72, cy), (cx, cy + r), (cx - r * 0.72, cy)], fill=color)


# ---------------------------------------------------------------- frame 1
def make_wreath():
    rng = random.Random(41)
    particles = []
    for _ in range(1250):
        th = rng.uniform(0, math.tau)
        rr = rng.uniform(127, 214)
        # denser near the middle of the wreath band
        rr = 170 + (rr - 170) * rng.uniform(0.55, 1.15)
        particles.append((th, rr, rng.uniform(0.6, 2.4), rng.uniform(0, math.tau),
                          rng.choice(['dot', 'dot', 'dot', 'star', 'diamond']), rng.uniform(0.55, 1.0)))
    flowers = []
    for _ in range(30):
        th = rng.uniform(0, math.tau)
        rr = rng.uniform(142, 204)
        petals = rng.randint(5, 8)
        flowers.append((th, rr, rng.uniform(4.0, 7.5), petals, rng.uniform(0, math.tau), rng.uniform(0, math.tau)))
    leaves = []
    for _ in range(44):
        th = rng.uniform(0, math.tau)
        rr = rng.uniform(145, 206)
        ln = rng.uniform(9, 23)
        leaves.append((th, rr, ln, rng.uniform(-0.55, 0.55), rng.uniform(0, math.tau)))

    frames = []
    for f in range(N):
        t = f / N
        img = blank(SIZE, SS)
        d = ImageDraw.Draw(img)
        rot = 0.035 * f
        s = SS
        # faint silver guide rings
        for rr, a in ((136, 70), (152, 55), (204, 65)):
            d.ellipse([(SIZE / 2 - rr) * s, (SIZE / 2 - rr) * s, (SIZE / 2 + rr) * s, (SIZE / 2 + rr) * s],
                      outline=(235, 240, 255, a), width=int(1.2 * s))
        # leafy branches
        for th, rr, ln, bend, ph in leaves:
            a = th + rot
            x0 = SIZE / 2 + math.cos(a) * rr
            y0 = SIZE / 2 + math.sin(a) * rr
            x1 = SIZE / 2 + math.cos(a + bend) * (rr + ln)
            y1 = SIZE / 2 + math.sin(a + bend) * (rr + ln)
            b = 0.45 + 0.55 * abs(math.sin(math.tau * t + ph))
            c = int(150 + 90 * b)
            # curved twig made of a few short segments
            prev = (x0, y0)
            for k in range(1, 5):
                tt = k / 4
                aa = a + bend * tt
                px = SIZE / 2 + math.cos(aa) * (rr + ln * tt)
                py = SIZE / 2 + math.sin(aa) * (rr + ln * tt)
                d.line([(prev[0] * s, prev[1] * s), (px * s, py * s)], fill=(c, c + 6, min(255, c + 18), 250), width=int(1.2 * s))
                rr2 = 1.7 * s
                d.ellipse([px * s - rr2, py * s - rr2, px * s + rr2, py * s + rr2], fill=(250, 250, 255, 255))
                prev = (px, py)
        # flower clusters (tiny bright petals)
        for th, rr, petal, petals, ph, rotph in flowers:
            a = th + rot
            cx = SIZE / 2 + math.cos(a) * rr
            cy = SIZE / 2 + math.sin(a) * rr
            b = 0.55 + 0.45 * abs(math.sin(math.tau * t + ph))
            c = int(180 + 75 * b)
            for p in range(petals):
                pa = rotph + p * math.tau / petals + t * 0.5
                px = cx + math.cos(pa) * petal
                py = cy + math.sin(pa) * petal
                r2 = 1.7 * s
                d.ellipse([px * s - r2, py * s - r2, px * s + r2, py * s + r2], fill=(c, c, min(255, c + 15), 255))
            core = 1.9 * s
            d.ellipse([cx * s - core, cy * s - core, cx * s + core, cy * s + core], fill=(255, 255, 255, 255))
        # dense sparkle dust
        for th, rr, sz, ph, kind, base in particles:
            a = th + rot
            b = base * (0.35 + 0.65 * abs(math.sin(math.tau * t + ph)))
            c = int(175 + 80 * b)
            col = (c, c, min(255, int(c * 1.04)), 255)
            x = SIZE / 2 + math.cos(a) * rr
            y = SIZE / 2 + math.sin(a) * rr
            if kind == 'star' and sz > 1.4:
                star(d, x * s, y * s, sz * 2.15 * s, col)
            elif kind == 'diamond' and sz > 1.4:
                diamond(d, x * s, y * s, sz * 2.0 * s, col)
            else:
                r2 = sz * s
                d.ellipse([x * s - r2, y * s - r2, x * s + r2, y * s + r2], fill=col)
        frames.append(finish(img, SIZE, SS))
    save_gif(frames, os.path.join(OUT, 'frame_diamondwreath.gif'), 75)


# ---------------------------------------------------------------- frame 2
def make_liquid():
    half = SIZE / 2
    frames = []
    for f in range(N):
        phase = math.tau * f / N
        img = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
        px = img.load()
        for y in range(SIZE):
            dy = y - half
            for x in range(SIZE):
                dx = x - half
                r = math.hypot(dx, dy)
                if r < 110 or r > 220:
                    continue
                th = math.atan2(dy, dx)
                r_in = 132 + 6 * math.sin(3 * th + phase)
                r_out = 186 + 13 * math.sin(2 * th - phase * 1.25) + 5 * math.sin(5 * th + phase * 0.8)
                if r < r_in or r > r_out:
                    continue
                v = (r - r_in) / max(1.0, (r_out - r_in))
                # liquid metal: flowing highlights around the ring
                band = 0.5 + 0.5 * math.sin(th * 5 + phase + v * 5.2)
                bands = 0.5 + 0.5 * math.sin(th * 2 - phase * 1.7 + v * 11)
                edge = math.sin(v * math.pi)
                val = 0.30 + 0.42 * band + 0.20 * bands + 0.22 * edge
                # dark chrome creases
                crease = math.sin(th * 9 + phase * 2 + v * 8)
                if crease < -0.72:
                    val *= 0.42
                val = max(0.0, min(1.0, val))
                c = int(60 + 200 * val)
                px[x, y] = (min(255, c), min(255, c + 4), min(255, int(c * 1.08) + 4), 255)
        # a few moving glints
        d = ImageDraw.Draw(img)
        for k in range(10):
            a = phase * 1.0 + k * math.tau / 10
            rr = 162 + 10 * math.sin(a * 3 + phase)
            cx = half + math.cos(a) * rr
            cy = half + math.sin(a) * rr
            star(d, cx, cy, 4.0 + 1.5 * math.sin(phase + k), (255, 255, 255, 255))
        frames.append(img)
    save_gif(frames, os.path.join(OUT, 'frame_liquidchrome.gif'), 80)


# ---------------------------------------------------------------- frame 3
def make_beaded():
    half = SIZE / 2
    lobes = 9  # abs(sin) -> 18 scallops
    frames = []
    for f in range(N):
        phase = math.tau * f / N
        rot = 0.18 * f
        img = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
        px = img.load()
        for y in range(SIZE):
            dy = y - half
            for x in range(SIZE):
                dx = x - half
                r = math.hypot(dx, dy)
                if r < 125 or r > 228:
                    continue
                th = math.atan2(dy, dx)
                wave = abs(math.sin(lobes * (th + rot)))
                r_in = 138 + 5 * wave
                r_out = 181 + 30 * wave
                if r < r_in or r > r_out:
                    continue
                v = (r - r_in) / max(1.0, (r_out - r_in))
                bead = 0.5 + 0.5 * math.sin(th * 61 + phase + r * 0.45)
                bead2 = 0.5 + 0.5 * math.sin(th * 23 - phase * 1.4 + r * 0.9)
                val = 0.30 + 0.34 * bead + 0.26 * bead2 + 0.16 * math.sin(v * math.pi)
                if bead > 0.86:
                    val = 0.95
                val = max(0.0, min(1.0, val))
                c = int(55 + 198 * val)
                px[x, y] = (min(255, c), min(255, c + 3), min(255, c + 10), 255)
        # filigree flowers at the scallop peaks
        d = ImageDraw.Draw(img)
        for k in range(2 * lobes):
            a = (k * math.pi / lobes) + rot
            rr = 203
            cx = half + math.cos(a) * rr
            cy = half + math.sin(a) * rr
            pulse = 0.65 + 0.35 * abs(math.sin(math.tau * f / N + k))
            cc = int(190 + 60 * pulse)
            for p in range(6):
                pa = k * 0.9 + p * math.tau / 6 + phase * 0.3
                px2 = cx + math.cos(pa) * 5.6
                py2 = cy + math.sin(pa) * 5.6
                r2 = 2.5
                d.ellipse([px2 - r2, py2 - r2, px2 + r2, py2 + r2], fill=(cc, cc, min(255, cc + 10), 255))
            core = 2.6
            d.ellipse([cx - core, cy - core, cx + core, cy + core], fill=(255, 255, 255, 255))
        frames.append(img)
    save_gif(frames, os.path.join(OUT, 'frame_silverbeads.gif'), 80)


if __name__ == '__main__':
    make_wreath()
    make_liquid()
    make_beaded()
    print('done')
