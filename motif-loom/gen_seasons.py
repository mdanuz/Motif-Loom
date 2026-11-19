"""Generated patterns for American holidays and regions.

Holidays through the year (New Year to Christmas) and regional traditions (quilt blocks,
Pennsylvania Dutch hex signs, New England, the West, the Southwest, the Pacific Northwest, the
Gulf, the South and Hawaii). Every design is drawn here in code: no characters, brands, or designs
that belong to particular Native peoples.

Each motif is a function drawing with a Pen in its own units (a motif spans -1..1, y down), so
the same drawing becomes a stamp (one motif), a cell (motifs tossed or set in a grid across a
seamless tile) and a band (motifs in a row along a border that repeats sideways).

Same contract as gen_patterns: each painter returns an index image, 0 ground, 1 ink, 2 fill A,
3 fill B; cells are exactly one period, bands one period across, stamps a single motif on ground.
"""
import math

import numpy as np
from PIL import Image, ImageDraw

import gen_patterns as G

N = G.N
TAU = 2 * math.pi


# ---- Drawing --------------------------------------------------------------------------------

class Pen:
    """Draws shapes in a motif's own units into an index image. On a cell or band, shapes that
    cross an edge come back on the other side, so the image stays seamless."""

    def __init__(self, w, h, wrap_x=False, wrap_y=False):
        self.w, self.h = w, h
        self.im = Image.new("L", (w, h), 0)
        self.d = ImageDraw.Draw(self.im)
        self.offs = [(dx, dy) for dx in ((-w, 0, w) if wrap_x else (0,)) for dy in ((-h, 0, h) if wrap_y else (0,))]
        self.at(w / 2, h / 2, min(w, h) / 2 * 0.96)

    def at(self, cx, cy, s, rot=0.0, flip=False):
        """Place the motif: its centre at pixel (cx, cy), one unit s pixels, turned rot radians."""
        c, sn, f = math.cos(rot), math.sin(rot), -1 if flip else 1
        self.m = (s * c * f, -s * sn, s * sn * f, s * c, cx, cy)
        self.s = s
        return self

    def sub(self, x, y, s, rot=0.0, flip=False):
        """A pen drawing a smaller motif inside this one: centred at (x, y), s of its size."""
        q = Pen.__new__(Pen)
        q.__dict__ = dict(self.__dict__)
        a, b, c, d, e, f = self.m
        cr, sr, fl = math.cos(rot), math.sin(rot), -1 if flip else 1
        a2, b2, c2, d2 = s * cr * fl, -s * sr, s * sr * fl, s * cr
        q.m = (a * a2 + b * c2, a * b2 + b * d2, c * a2 + d * c2, c * b2 + d * d2, a * x + b * y + e, c * x + d * y + f)
        q.s = self.s * s
        return q

    def tp(self, pts):
        a, b, c, d, e, f = self.m
        return [(a * x + b * y + e, c * x + d * y + f) for x, y in pts]

    seams = 0.0  # when set, every piece is edged with a seam line this wide (quilts)

    def poly(self, pts, k):
        q = self.tp(pts)
        for dx, dy in self.offs:
            self.d.polygon([(x + dx, y + dy) for x, y in q], fill=k)
        if self.seams and k != 1:
            w = max(1, round(self.seams * self.s))
            for dx, dy in self.offs:
                self.d.line([(x + dx, y + dy) for x, y in q + q[:1]], fill=1, width=w)

    def line(self, pts, wd, k, caps=True):
        q = self.tp(pts)
        w = max(1, round(wd * self.s))
        for dx, dy in self.offs:
            qq = [(x + dx, y + dy) for x, y in q]
            self.d.line(qq, fill=k, width=w, joint="curve")
            if caps and w > 2:
                for x, y in (qq[0], qq[-1]):
                    self.d.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill=k)

    def circle(self, x, y, r, k):
        self.poly(circ(x, y, r), k)

    def ring(self, x, y, r, wd, k):
        self.line(circ(x, y, r, 96) + [circ(x, y, r, 96)[0]], wd, k, caps=False)

    def array(self):
        return np.asarray(self.im).copy()


def circ(x, y, r, n=72, ry=None, rot=0.0):
    ry = r if ry is None else ry
    c, s = math.cos(rot), math.sin(rot)
    out = []
    for i in range(n):
        t = TAU * i / n
        px, py = r * math.cos(t), ry * math.sin(t)
        out.append((x + px * c - py * s, y + px * s + py * c))
    return out


def arc(x, y, r, a0, a1, n=40, ry=None):
    ry = r if ry is None else ry
    return [(x + r * math.cos(a0 + (a1 - a0) * i / (n - 1)), y + ry * math.sin(a0 + (a1 - a0) * i / (n - 1))) for i in range(n)]


def bez(*pts, n=20):
    """A chain of cubic Beziers through pts: p0, c1, c2, p1, c1, c2, p2, ..."""
    out = []
    for i in range(0, len(pts) - 3, 3):
        p0, p1, p2, p3 = pts[i:i + 4]
        for j in range(n + (1 if i + 4 >= len(pts) else 0)):
            t = j / n
            u = 1 - t
            out.append((u ** 3 * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t ** 3 * p3[0],
                        u ** 3 * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t ** 3 * p3[1]))
    return out


def sym(half):
    """A shape symmetric about x = 0 from its right half (top to bottom, x >= 0)."""
    return half + [(-x, y) for x, y in reversed(half)]


def tf(pts, dx=0.0, dy=0.0, s=1.0, rot=0.0, sx=None):
    c, sn = math.cos(rot), math.sin(rot)
    sx = s if sx is None else sx
    return [(dx + (x * sx) * c - (y * s) * sn, dy + (x * sx) * sn + (y * s) * c) for x, y in pts]


def star_pts(n=5, R=1.0, r=0.42, rot=-math.pi / 2, x=0.0, y=0.0):
    return [(x + (R if k % 2 == 0 else r) * math.cos(rot + k * math.pi / n), y + (R if k % 2 == 0 else r) * math.sin(rot + k * math.pi / n)) for k in range(2 * n)]


def heart(x=0.0, y=0.0, s=1.0, n=90):
    out = []
    for i in range(n):
        t = TAU * i / n
        out.append((x + s * 16 * math.sin(t) ** 3 / 17, y - s * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 17 - s * 0.1))
    return out


def rrect(x0, y0, x1, y1, r, n=8):
    r = min(r, (x1 - x0) / 2, (y1 - y0) / 2)
    return (arc(x1 - r, y0 + r, r, -math.pi / 2, 0, n) + arc(x1 - r, y1 - r, r, 0, math.pi / 2, n)
            + arc(x0 + r, y1 - r, r, math.pi / 2, math.pi, n) + arc(x0 + r, y0 + r, r, math.pi, 1.5 * math.pi, n))


def leaf(x0, y0, x1, y1, w=0.35, n=24):
    """A pointed leaf (a lens) from (x0, y0) to (x1, y1), w its width as a share of its length."""
    L = math.hypot(x1 - x0, y1 - y0)
    a = math.atan2(y1 - y0, x1 - x0)
    pts = [(L * t, L * w * math.sin(math.pi * t) * (1.0 - 0.25 * t)) for t in (i / n for i in range(n + 1))]
    pts += [(L * t, -L * w * math.sin(math.pi * t) * (1.0 - 0.25 * t)) for t in (i / n for i in range(n - 1, 0, -1))]
    return tf(pts, x0, y0, 1, a)


def outline(out, width=9, wrap_x=False, wrap_y=False):
    """Ink along every border between two different indices; across the edges of a cell or band
    too, so the line is as thick there as anywhere."""
    m = width
    pad = np.pad(out, ((m, m), (0, 0)), mode="wrap" if wrap_y else "edge")
    pad = np.pad(pad, ((0, 0), (m, m)), mode="wrap" if wrap_x else "edge")
    e = np.zeros(pad.shape, bool)
    e[:, 1:] |= pad[:, 1:] != pad[:, :-1]
    e[1:, :] |= pad[1:, :] != pad[:-1, :]
    r = width // 2
    grown = e.copy()
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            if dx * dx + dy * dy <= r * r + r:
                grown |= np.roll(np.roll(e, dy, 0), dx, 1)
    res = out.copy()
    res[grown[m:-m, m:-m]] = 1
    return res


# ---- Layouts: one motif, a toss across a cell, a grid, a row along a band ----------------------

def stamp(draw, line=9, seams=0.0, **kw):
    p = Pen(N, N)
    p.seams = seams
    draw(p, **kw)
    return outline(p.array(), line)


def _sites(n, seed, relax=4):
    return G.relax(G.random_sites(int(n), seed), relax)


def toss(draws, seed=1, n=9, size=0.13, turn=0.5, line=5, shuffle=True):
    """Motifs scattered evenly across a seamless cell, each a little turned."""
    p = Pen(N, N, True, True)
    rng = np.random.default_rng(seed)
    order = rng.permutation(int(n)) if shuffle else range(int(n))
    for i, (x, y) in zip(order, _sites(n, seed)):
        draw = draws[int(i) % len(draws)]
        s = size * (0.8 + 0.4 * rng.random())
        p.at(x * N, y * N, s * N, (rng.random() - 0.5) * turn * 2, bool(rng.random() < 0.5) and turn > 0)
        draw(p)
    return outline(p.array(), line, True, True)


def grid(draws, k=3, size=0.4, drop=True, turn=0.0, line=5, under=None):
    """Motifs in rows (each column dropped half a step, for a half-drop), `under` drawn first.
    size is each motif's width as a share of the spacing."""
    p = Pen(N, N, True, True)
    k = int(k)
    if under:
        under(p)
    for i in range(k):
        for j in range(k):
            x = (i + 0.5) / k
            y = (j + 0.5 + (0.5 if drop and i % 2 else 0)) / k
            draw = draws[(i + j) % len(draws)]
            p.at(x * N, y * N, size / k * N / 2, turn * (1 if (i + j) % 2 else -1))
            draw(p)
    return outline(p.array(), line, True, True)


def band(draws, count=3, aspect=0.32, size=0.82, rules=0.06, line=6, under=None, flip_alt=False):
    """Motifs in a row along a border strip (one period across), between two rules."""
    H = round(N * aspect)
    p = Pen(N, H, True, False)
    if under:
        under(p, H)
    c = int(count)
    for i in range(c):
        x = (i + 0.5) / c * N
        draw = draws[i % len(draws)]
        s = min(N / c, H) / 2 * size
        p.at(x, H / 2, s, 0, flip_alt and i % 2 == 1)
        draw(p)
    out = p.array()
    if rules > 0:
        r = max(2, round(H * rules))
        out[:r] = 3
        out[-r:] = 3
    return outline(out, line, True, False)


def pixels(rows, k=1):
    """A knitted chart ('.' ground, 'x' fill A, 'o' fill B, '#' ink) as an index image, each
    stitch a square."""
    m = {".": 0, "x": 2, "o": 3, "#": 1}
    a = np.array([[m[c] for c in r] for r in rows], np.uint8)
    return a


def knit(chart, width=N):
    """A chart scaled up to full size, stitch by stitch, as one period of a cell or band."""
    h, w = chart.shape
    s = width / w
    out = np.kron(chart, np.ones((int(round(s)), int(round(s))), np.uint8))
    return np.asarray(Image.fromarray(out).resize((width, round(width * h / w)), Image.NEAREST))


# ---- Christmas and winter ------------------------------------------------------------------

def m_snowflake(p, seed=7, arms=6, branches=3, fat=1.0):
    """A snowflake: each arm a spine with branches and a tip, all chosen by the seed, mirrored
    across the arm and repeated round, as a real crystal grows."""
    rng = np.random.default_rng(int(seed))
    arms = int(arms)
    w = 0.07 * fat
    parts = [([(0, 0), (0, -0.92)], w)]  # (points, width) in one arm, pointing up
    for b in range(int(branches)):
        t = 0.28 + 0.62 * (b + rng.random() * 0.6) / (branches + 0.3)
        ln = (0.18 + 0.32 * rng.random()) * (1.1 - t * 0.6)
        ang = math.radians(rng.choice([45, 55, 60, 60]))
        for sx in (1, -1):
            parts.append(([(0, -t), (sx * ln * math.sin(ang), -t - ln * math.cos(ang))], w * (0.75 + 0.3 * rng.random())))
            if rng.random() < 0.4:
                t2, l2 = t + ln * 0.5 * math.cos(ang), ln * 0.4
                bx = sx * ln * 0.5 * math.sin(ang)
                parts.append(([(bx, -t2), (bx + sx * l2 * 0.2, -t2 - l2)], w * 0.6))
    tip = rng.integers(3)
    for a in range(arms):
        rot = a * TAU / arms
        for pts, wd in parts:
            p.line(tf(pts, rot=rot), wd, 2)
        if tip == 0:
            p.poly(tf([(0, -0.82), (0.08, -0.92), (0, -1.02), (-0.08, -0.92)], rot=rot), 2)
        elif tip == 1:
            p.circle(*tf([(0, -0.95)], rot=rot)[0], 0.06, 2)
    hub = rng.integers(3)
    if hub == 0:
        p.poly(circ(0, 0, 0.24, arms, rot=math.pi / 2), 3)
    elif hub == 1:
        p.poly(star_pts(arms, 0.3, 0.14), 3)
    else:
        p.circle(0, 0, 0.16, 3)


def m_tree(p):
    """A Christmas tree in three tiers, with a star on top and baubles."""
    tiers = [(-0.62, 0.42, 0.5), (-0.3, 0.68, 0.66), (0.04, 0.88, 0.85)]
    for top, bot, half in reversed(tiers):
        scal = [(half * (1 - 2 * i / 8), bot + 0.06 * (i % 2)) for i in range(9)]
        p.poly([(0, top - 0.22)] + scal, 2)
        p.line(scal, 0.03, 1)
    for top, bot, half in tiers[:2]:
        p.line(bez((-half * 0.8, bot - 0.22), (-half * 0.3, bot - 0.02), (half * 0.3, bot - 0.06), (half * 0.85, bot - 0.3)), 0.05, 3)
    p.poly([(-0.12, 0.84), (0.12, 0.84), (0.12, 1.0), (-0.12, 1.0)], 3)
    p.poly(star_pts(5, 0.2, 0.09, y=-0.8), 3)
    for x, y in [(-0.2, -0.05), (0.18, 0.2), (-0.35, 0.52), (0.36, 0.6), (0.0, 0.42), (0.1, -0.28)]:
        p.circle(x, y, 0.06, 3)


def m_bauble(p):
    p.circle(0, 0.12, 0.78, 2)
    p.poly(rrect(-0.2, -0.82, 0.2, -0.6, 0.04), 3)
    p.ring(0, -0.92, 0.1, 0.04, 1)
    zz = [(-0.78 + 1.56 * i / 12, 0.12 + (0.1 if i % 2 else -0.1)) for i in range(13)]
    p.poly(zz + [(x, y + 0.14) for x, y in reversed(zz)], 3)
    for x in (-0.45, 0, 0.45):
        p.circle(x, -0.3, 0.06, 3)
        p.circle(x, 0.55, 0.06, 3)


def _along(path, step=0.02):
    pts = []
    for (x0, y0), (x1, y1) in zip(path[:-1], path[1:]):
        k = max(1, int(math.hypot(x1 - x0, y1 - y0) / step))
        pts += [(x0 + (x1 - x0) * i / k, y0 + (y1 - y0) * i / k) for i in range(k)]
    return pts + [path[-1]]


def m_candy_cane(p):
    path = [(0.18, 1.0), (0.18, -0.25)] + arc(-0.15, -0.25, 0.33, 0, -math.pi, 24)[1:] + [(-0.48, -0.05)]
    p.line(path, 0.24, 2)
    pts = _along(path)
    acc = 0.0
    for a, b in zip(pts[:-1], pts[1:]):
        acc += math.hypot(b[0] - a[0], b[1] - a[1])
        if int(acc / 0.16) % 2 == 0:
            p.line([a, b], 0.25, 3, caps=False)


def holly_leaf(x0, y0, x1, y1, w=0.42, spikes=3):
    L = math.hypot(x1 - x0, y1 - y0)
    a = math.atan2(y1 - y0, x1 - x0)
    top, bot = [], []
    n = spikes * 2
    for i in range(n + 1):
        t = i / n
        r = L * w * math.sin(math.pi * t) * (0.55 if i % 2 else 1.0)
        top.append((L * t, r))
        bot.append((L * t, -r))
    return tf(top + list(reversed(bot[1:-1])), x0, y0, 1, a)


def m_holly(p):
    p.poly(holly_leaf(-0.05, 0.1, -0.95, -0.25), 2)
    p.poly(holly_leaf(0.05, 0.1, 0.95, -0.25), 2)
    p.poly(holly_leaf(0.0, 0.15, 0.1, 0.98), 2)
    p.line([(-0.05, 0.1), (-0.85, -0.22)], 0.025, 1)
    p.line([(0.05, 0.1), (0.85, -0.22)], 0.025, 1)
    p.line([(0.0, 0.15), (0.09, 0.88)], 0.025, 1)
    for x, y in [(-0.14, -0.06), (0.14, -0.06), (0.0, -0.24)]:
        p.circle(x, y, 0.15, 3)


def m_poinsettia(p):
    for k in range(5):
        a = -math.pi / 2 + (k + 0.5) * TAU / 5
        p.poly(leaf(0, 0, 0.98 * math.cos(a), 0.98 * math.sin(a), 0.3), 3)
    for k in range(6):
        a = -math.pi / 2 + k * TAU / 6
        p.poly(leaf(0, 0, 0.88 * math.cos(a), 0.88 * math.sin(a), 0.3), 2)
    for k in range(6):
        a = -math.pi / 2 + (k + 0.5) * TAU / 6
        p.poly(leaf(0, 0, 0.6 * math.cos(a), 0.6 * math.sin(a), 0.32), 2)
    for k in range(7):
        a = k * TAU / 7
        p.circle(0.11 * math.cos(a), 0.11 * math.sin(a), 0.06, 1)


def m_gingerbread(p):
    p.circle(0, -0.62, 0.3, 2)
    p.poly(rrect(-0.36, -0.4, 0.36, 0.42, 0.18), 2)
    p.line([(-0.3, -0.25), (-0.78, 0.0)], 0.28, 2)
    p.line([(0.3, -0.25), (0.78, 0.0)], 0.28, 2)
    p.line([(-0.18, 0.3), (-0.42, 0.88)], 0.3, 2)
    p.line([(0.18, 0.3), (0.42, 0.88)], 0.3, 2)
    for x in (-0.11, 0.11):
        p.circle(x, -0.68, 0.045, 1)
    p.line(arc(0, -0.6, 0.13, 0.4, math.pi - 0.4, 12), 0.03, 1)
    for y in (-0.22, 0.0, 0.22):
        p.circle(0, y, 0.07, 3)
    for sx in (-1, 1):
        zz = [(sx * (0.56 + 0.06 * (i % 2)), -0.16 + 0.07 * i) for i in range(4)]
        p.line(zz, 0.035, 0)
        p.line([(sx * 0.26, 0.74), (sx * 0.46, 0.74)], 0.04, 0)


def m_stocking(p):
    shape = ([(-0.42, -0.62), (0.18, -0.62), (0.18, 0.18)]
             + bez((0.18, 0.18), (0.18, 0.4), (0.62, 0.38), (0.72, 0.6), (0.8, 0.82), (0.55, 1.0), (0.2, 0.98))
             + bez((0.2, 0.98), (-0.2, 0.95), (-0.45, 0.8), (-0.42, 0.45)))
    p.poly(shape, 2)
    p.poly(rrect(-0.5, -0.92, 0.26, -0.6, 0.08), 3)
    p.poly([(0.42, 0.52), (0.62, 0.46), (0.78, 0.66), (0.62, 0.92), (0.48, 0.94)], 3)
    p.ring(-0.38, -0.98, 0.07, 0.035, 1)


def m_bell(p):
    half = bez((0, -0.62), (0.32, -0.62), (0.42, -0.35), (0.45, 0.05), (0.48, 0.42), (0.6, 0.55), (0.72, 0.66)) + [(0.72, 0.74), (0, 0.74)]
    p.poly(sym(half), 2)
    p.circle(0, 0.82, 0.14, 3)
    p.poly([(0, -0.66), (0.42, -0.95), (0.5, -0.62), (0, -0.6), (-0.5, -0.62), (-0.42, -0.95)], 3)
    p.line([(-0.6, 0.56), (0.6, 0.56)], 0.05, 3)


def m_wreath(p):
    for k in range(22):
        a = k * TAU / 22
        c = (0.7 * math.cos(a), 0.7 * math.sin(a))
        d = (-math.sin(a) * 0.32, math.cos(a) * 0.32)
        o = 0.12 * (1 if k % 2 else -1)
        q0 = (c[0] - d[0] + o * math.cos(a), c[1] - d[1] + o * math.sin(a))
        q1 = (c[0] + d[0] + o * math.cos(a), c[1] + d[1] + o * math.sin(a))
        p.poly(holly_leaf(*q0, *q1, 0.38, 2), 2)
    for k in range(7):
        a = 0.4 + k * TAU / 7
        p.circle(0.7 * math.cos(a), 0.7 * math.sin(a), 0.07, 3)
    p.poly([(0, 0.62), (0.4, 0.42), (0.42, 0.78), (0.1, 0.7), (0.28, 1.0), (0.14, 1.02), (0, 0.76),
            (-0.14, 1.02), (-0.28, 1.0), (-0.1, 0.7), (-0.42, 0.78), (-0.4, 0.42)], 3)


def m_gift(p):
    p.poly(rrect(-0.72, -0.4, 0.72, 0.9, 0.04), 2)
    p.poly(rrect(-0.82, -0.62, 0.82, -0.36, 0.04), 2)
    p.poly([(-0.12, -0.62), (0.12, -0.62), (0.12, 0.9), (-0.12, 0.9)], 3)
    p.poly([(-0.72, 0.12), (0.72, 0.12), (0.72, 0.3), (-0.72, 0.3)], 3)
    p.poly([(0, -0.62), (0.48, -0.98), (0.56, -0.66), (0, -0.62), (-0.56, -0.66), (-0.48, -0.98)], 3)


def m_mitten(p):
    hand = (bez((-0.42, 0.4), (-0.6, -0.1), (-0.52, -0.82), (0.0, -0.82), (0.42, -0.82), (0.5, -0.4), (0.46, -0.05))
            + bez((0.46, -0.05), (0.62, -0.2), (0.84, -0.12), (0.74, 0.08), (0.62, 0.3), (0.5, 0.36), (0.42, 0.4)))
    p.poly(hand, 2)
    p.poly(rrect(-0.5, 0.36, 0.5, 0.92, 0.06), 3)
    for x in np.linspace(-0.38, 0.38, 6):
        p.line([(x, 0.42), (x, 0.86)], 0.03, 1)
    for x, y in [(-0.2, -0.4), (0.15, -0.3), (-0.05, 0.0), (0.25, 0.05), (-0.28, 0.1)]:
        p.poly(star_pts(4, 0.1, 0.035, x=x, y=y), 3)


def m_snowman(p):
    p.circle(0, 0.5, 0.48, 2)
    p.circle(0, -0.18, 0.34, 2)
    p.circle(0, -0.62, 0.24, 2)
    p.poly(rrect(-0.2, -1.0, 0.2, -0.78, 0.02), 1)
    p.poly(rrect(-0.32, -0.8, 0.32, -0.74, 0.02), 1)
    p.poly([(-0.3, -0.42), (0.3, -0.42), (0.3, -0.32), (-0.3, -0.32)], 3)
    p.poly([(0.12, -0.36), (0.3, -0.36), (0.36, -0.02), (0.18, -0.04)], 3)
    p.poly([(0.0, -0.6), (0.3, -0.56), (0.0, -0.52)], 3)
    for x in (-0.08, 0.08):
        p.circle(x, -0.68, 0.035, 1)
    for y in (-0.15, 0.0, 0.35):
        p.circle(0, y, 0.045, 1)
    p.line([(-0.32, -0.2), (-0.78, -0.48), (-0.9, -0.62)], 0.04, 1)
    p.line([(0.32, -0.2), (0.78, -0.48), (0.86, -0.66)], 0.04, 1)


def m_star(p, points=5, inner=0.42):
    p.poly(star_pts(int(points), 1.0, inner), 2)
    p.poly(star_pts(int(points), 0.5, inner * 0.5), 3)


def m_pine(p):
    p.poly([(0, -1.0), (0.5, -0.2), (0.25, -0.2), (0.68, 0.45), (0.35, 0.45), (0.82, 0.88), (-0.82, 0.88),
            (-0.35, 0.45), (-0.68, 0.45), (-0.25, -0.2), (-0.5, -0.2)], 2)
    p.poly([(-0.1, 0.88), (0.1, 0.88), (0.1, 1.0), (-0.1, 1.0)], 3)


def m_cocoa(p):
    p.poly(rrect(-0.55, -0.3, 0.45, 0.85, 0.12), 2)
    p.ring(0.58, 0.25, 0.22, 0.1, 2)
    p.poly(circ(-0.05, -0.3, 0.5, 40, 0.1), 3)
    for x in (-0.25, 0.0, 0.25):
        p.line(bez((x, -0.48), (x - 0.12, -0.62), (x + 0.12, -0.74), (x, -0.95)), 0.05, 1)
    p.poly(heart(-0.05, 0.3, 0.25), 3)


# ---- Halloween --------------------------------------------------------------------------------

def m_pumpkin(p, face=1):
    for x, rx in [(-0.5, 0.42), (0.5, 0.42), (-0.25, 0.46), (0.25, 0.46), (0, 0.42)]:
        p.poly(circ(x, 0.18, rx, 60, 0.7), 2)
    p.poly([(-0.08, -0.5), (0.06, -0.5), (0.16, -0.9), (0.04, -0.94)], 3)
    p.poly(leaf(0.06, -0.62, 0.55, -0.85, 0.3), 3)
    if face:
        p.poly([(-0.42, 0.0), (-0.12, 0.0), (-0.27, -0.24)], 3)
        p.poly([(0.42, 0.0), (0.12, 0.0), (0.27, -0.24)], 3)
        p.poly([(-0.07, 0.2), (0.07, 0.2), (0, 0.08)], 3)
        top = [(-0.55 + 1.1 * i / 8, 0.36 + (0.1 if i % 2 else 0)) for i in range(9)]
        low = [(x, 0.62 - 0.12 * (1 - (x / 0.55) ** 2) * 0 + 0.1 * math.cos(x * 2.8) - 0.04) for x, _ in reversed(top)]
        p.poly(top + low, 3)


def m_bat(p):
    wing = [(0.12, -0.12), (0.4, -0.5), (0.7, -0.52), (1.0, -0.3), (0.86, -0.05), (0.72, 0.15), (0.55, -0.05), (0.42, 0.18), (0.28, 0.0), (0.14, 0.2)]
    p.poly(sym(wing), 2)
    p.poly(circ(0, 0.04, 0.2, 40, 0.26), 2)
    p.poly([(-0.16, -0.12), (-0.12, -0.38), (-0.04, -0.18), (0.04, -0.18), (0.12, -0.38), (0.16, -0.12)], 2)
    for x in (-0.07, 0.07):
        p.circle(x, -0.06, 0.04, 3)


def m_web(p, spokes=8, rings=5):
    n = int(spokes)
    for k in range(n):
        a = -math.pi / 2 + k * TAU / n
        p.line([(0, 0), (math.cos(a), math.sin(a))], 0.025, 1)
    for r in np.linspace(0.18, 0.95, int(rings)):
        for k in range(n):
            a0, a1 = -math.pi / 2 + k * TAU / n, -math.pi / 2 + (k + 1) * TAU / n
            pts = []
            for i in range(13):
                t = i / 12
                a = a0 + (a1 - a0) * t
                rr = r * (1 - 0.12 * math.sin(math.pi * t))
                pts.append((rr * math.cos(a), rr * math.sin(a)))
            p.line(pts, 0.02, 1, caps=False)


def m_spider(p):
    for sx in (-1, 1):
        for a in (-0.7, -0.25, 0.2, 0.6):
            p.line([(0, 0.1), (sx * 0.5, 0.1 + a * 0.6 - 0.3), (sx * 0.85, 0.1 + a * 0.9 + 0.1)], 0.05, 1)
    p.circle(0, 0.25, 0.32, 2)
    p.circle(0, -0.2, 0.2, 2)
    for x in (-0.07, 0.07):
        p.circle(x, -0.24, 0.045, 3)
    p.line([(0, -0.4), (0, -1.0)], 0.02, 1)


def m_ghost(p):
    half = bez((0, -0.95), (0.42, -0.95), (0.6, -0.6), (0.6, -0.15), (0.6, 0.35), (0.66, 0.6), (0.72, 0.85))
    bottom = []
    for i in range(6):
        x = 0.72 - 1.44 * (i + 1) / 6
        bottom += arc(x + 0.12, 0.85, 0.12, 0, math.pi, 8)
    p.poly(half + bottom + list(reversed([(-x, y) for x, y in half])), 2)
    for x in (-0.2, 0.2):
        p.poly(circ(x, -0.42, 0.09, 30, 0.14), 1)
    p.poly(circ(0, -0.05, 0.12, 30, 0.16), 1)


def m_skull(p):
    p.poly(sym(bez((0, -0.92), (0.5, -0.92), (0.72, -0.6), (0.7, -0.2), (0.68, 0.1), (0.5, 0.22), (0.42, 0.3)) + [(0.4, 0.62), (0, 0.66)]), 2)
    for x in (-0.3, 0.3):
        p.poly(circ(x, -0.15, 0.2, 40, 0.18), 1)
    p.poly([(0, 0.06), (0.09, 0.22), (-0.09, 0.22)], 1)
    for x in np.linspace(-0.28, 0.28, 6):
        p.line([(x, 0.38), (x, 0.6)], 0.035, 1)
    p.line([(-0.36, 0.42), (0.36, 0.42)], 0.03, 1)


def m_witch_hat(p):
    p.poly(circ(0, 0.66, 0.98, 60, 0.18), 2)
    p.poly([(-0.48, 0.62), (0.48, 0.62)]
           + bez((0.48, 0.62), (0.3, 0.0), (0.2, -0.5), (0.05, -0.68), (0.2, -0.85), (0.45, -0.8), (0.62, -0.95))
           + bez((0.62, -0.95), (0.3, -1.0), (0.0, -0.9), (-0.15, -0.6), (-0.3, -0.2), (-0.4, 0.2), (-0.48, 0.62)), 2)
    p.poly([(-0.45, 0.38), (0.45, 0.38), (0.48, 0.6), (-0.48, 0.6)], 3)
    p.poly(rrect(-0.12, 0.34, 0.12, 0.64, 0.02), 1)
    p.poly(rrect(-0.06, 0.41, 0.06, 0.57, 0.01), 3)


def m_cat(p):
    p.poly(circ(-0.05, 0.42, 0.48, 60, 0.52), 2)
    p.circle(0.12, -0.32, 0.32, 2)
    p.poly([(-0.14, -0.42), (-0.12, -0.84), (0.08, -0.56)], 2)
    p.poly([(0.38, -0.42), (0.36, -0.84), (0.16, -0.56)], 2)
    p.line(bez((-0.45, 0.8), (-0.95, 0.75), (-0.95, 0.2), (-0.7, -0.1)), 0.13, 2)
    for x in (0.0, 0.24):
        p.poly(circ(x, -0.34, 0.06, 20, 0.09), 3)
    p.poly([(0.06, -0.2), (0.18, -0.2), (0.12, -0.14)], 3)


def m_moon(p, bats=1):
    p.poly(circ(0, 0, 0.9, 120), 2)
    p.poly(circ(0.42, -0.2, 0.78, 120), 0)
    if bats:
        m_bat(p.sub(0.45, -0.25, 0.24, 0.2))
        m_bat(p.sub(0.62, 0.3, 0.16, -0.2))


def m_candy_corn(p):
    edge = bez((0, -0.95), (0.08, -0.95), (0.6, 0.3), (0.62, 0.7))
    p.poly(sym(edge + bez((0.62, 0.7), (0.6, 0.9), (0.3, 0.92), (0, 0.92))), 3)
    p.poly(sym([pt for pt in edge if pt[1] < 0.36] + [(0, 0.36)]), 2)
    p.poly(sym([pt for pt in edge if pt[1] < -0.3] + [(0, -0.3)]), 0)


def m_haunted_house(p):
    p.poly([(-0.7, 0.95), (-0.7, -0.1), (0.3, -0.1), (0.3, 0.95)], 2)
    p.poly([(-0.85, -0.05), (-0.2, -0.6), (0.45, -0.05)], 2)
    p.poly([(0.25, 0.95), (0.25, -0.3), (0.7, -0.3), (0.7, 0.95)], 2)
    p.poly([(0.18, -0.25), (0.475, -0.95), (0.78, -0.25)], 2)
    for x, y in [(-0.52, 0.12), (-0.08, 0.12), (0.38, -0.12), (0.38, 0.32), (-0.3, -0.3)]:
        p.poly(rrect(x, y, x + 0.18, y + 0.22, 0.02), 3)
    p.poly([(-0.42, 0.95), (-0.42, 0.55), (-0.28, 0.48), (-0.14, 0.55), (-0.14, 0.95)], 1)
    p.circle(0.475, -0.6, 0.06, 3)


def m_tombstone(p):
    p.poly([(-0.48, 0.8)] + arc(0, -0.3, 0.48, math.pi, 2 * math.pi, 30) + [(0.48, 0.8)], 2)
    p.line([(0, -0.45), (0, 0.15)], 0.08, 1)
    p.line([(-0.18, -0.25), (0.18, -0.25)], 0.08, 1)
    p.poly([(-0.95, 0.95)] + [(-0.95 + 1.9 * i / 16, 0.72 + (0.0 if i % 2 else 0.1)) for i in range(17)] + [(0.95, 0.95)], 3)


def m_owl(p):
    p.poly(sym(bez((0, -0.62), (0.3, -0.62), (0.48, -0.75), (0.56, -0.92), (0.66, -0.6), (0.7, -0.2), (0.66, 0.3), (0.6, 0.8), (0.3, 0.95), (0, 0.95))), 2)
    for x in (-0.27, 0.27):
        p.circle(x, -0.32, 0.25, 3)
        p.circle(x, -0.32, 0.1, 1)
    p.poly([(-0.08, -0.12), (0.08, -0.12), (0, 0.06)], 3)
    for y in (0.3, 0.5, 0.7):
        for x in np.linspace(-0.3, 0.3, 4):
            p.line(arc(x, y, 0.08, 0.2, math.pi - 0.2, 8), 0.03, 1)


# ---- Thanksgiving and autumn ---------------------------------------------------------------------

def maple_pts():
    """A maple leaf outline: five pointed lobes."""
    tips = [(0, -1.0), (0.42, -0.58), (0.95, -0.42), (0.7, 0.05), (0.45, 0.32), (0.08, 0.35)]
    notch = [(0.12, -0.42), (0.38, -0.3), (0.5, -0.05), (0.35, 0.15), (0.12, 0.32)]
    half = []
    for i in range(5):
        half += [tips[i], notch[i]]
    half += [tips[5], (0.03, 0.4), (0.03, 0.95)]
    return sym(half)


def m_maple(p):
    p.poly(maple_pts(), 2)
    for x, y in [(0, -0.85), (0.8, -0.38), (-0.8, -0.38), (0.4, 0.25), (-0.4, 0.25)]:
        p.line([(0, 0.32), (x * 0.85, y * 0.85 + 0.05)], 0.03, 1)


def m_oak(p):
    half = [(0, -1.0)]
    for i in range(1, 9):
        t = i / 9
        r = 0.42 * math.sin(math.pi * min(1, t * 1.1)) * (1.25 if i % 2 else 0.6)
        half.append((r, -1.0 + 1.75 * t))
    half += [(0.04, 0.78), (0.04, 1.0)]
    p.poly(sym(half), 2)
    p.line([(0, -0.9), (0, 0.95)], 0.03, 1)
    for i in range(1, 8, 2):
        y = -1.0 + 1.75 * i / 9
        p.line([(0, y + 0.1), (0.3, y)], 0.025, 1)
        p.line([(0, y + 0.1), (-0.3, y)], 0.025, 1)


def m_acorn(p):
    p.poly(circ(0, 0.25, 0.48, 60, 0.62), 2)
    p.poly(sym(bez((0, -0.6), (0.4, -0.6), (0.62, -0.42), (0.6, -0.12)) + [(0.52, 0.0), (0, 0.02)]), 3)
    for x in np.linspace(-0.45, 0.45, 5):
        p.line([(x, -0.5), (x + 0.15, 0.0)], 0.025, 1)
        p.line([(x, -0.5), (x - 0.15, 0.0)], 0.025, 1)
    p.line([(0, -0.6), (0.06, -0.9)], 0.07, 3)


def m_wheat(p):
    p.line([(0, 1.0), (0, -0.6)], 0.04, 1)
    for i in range(6):
        y = -0.55 + i * 0.22
        for sx in (-1, 1):
            p.poly(leaf(0, y, sx * 0.24, y - 0.24, 0.42), 2)
            p.line([(sx * 0.22, y - 0.22), (sx * 0.38, y - 0.62)], 0.015, 1)
    p.poly(leaf(0, -0.6, 0, -0.95, 0.4), 2)
    p.poly(leaf(0, 0.95, -0.4, 0.55, 0.25), 3)


def m_turkey(p):
    feather = sym(bez((0, 0.1), (0.24, -0.2), (0.26, -0.8), (0, -0.98)))
    for k in range(9):
        a = -math.pi / 2 + (k - 4) * math.pi / 9
        p.poly(tf(feather, rot=a + math.pi / 2), 2 if k % 2 else 3)
    p.circle(0, 0.28, 0.42, 2)
    p.circle(0, -0.12, 0.2, 3)
    p.poly([(-0.06, -0.08), (0.06, -0.08), (0, 0.04)], 3)
    p.poly(circ(0.05, 0.02, 0.04, 20, 0.1), 1)
    for x in (-0.07, 0.07):
        p.circle(x, -0.16, 0.03, 1)
    for x in (-0.18, 0.18):
        p.line([(x, 0.68), (x, 0.92), (x - 0.08, 1.0)], 0.04, 1)
        p.line([(x, 0.92), (x + 0.08, 1.0)], 0.04, 1)


def m_sunflower(p, petals=18):
    n = int(petals)
    for k in range(n):
        a = k * TAU / n
        p.poly(leaf(0.3 * math.cos(a), 0.3 * math.sin(a), 0.98 * math.cos(a), 0.98 * math.sin(a), 0.3), 2)
    p.circle(0, 0, 0.42, 3)
    for k in range(60):
        r = 0.4 * math.sqrt((k + 0.5) / 60)
        a = k * 2.39996
        p.circle(r * math.cos(a), r * math.sin(a), 0.025, 1)


def m_corn(p):
    p.poly(circ(0, -0.1, 0.3, 60, 0.8), 2)
    for j in range(9):
        y = -0.8 + j * 0.17
        p.line([(-0.3, y), (0.3, y)], 0.02, 1)
    for x in (-0.15, 0.0, 0.15):
        p.line([(x, -0.85), (x, 0.65)], 0.02, 1)
    p.poly(bez((0.0, 1.0), (-0.1, 0.4), (-0.5, -0.1), (-0.6, -0.6)) + bez((-0.6, -0.6), (-0.3, -0.2), (-0.2, 0.3), (0.05, 0.75)), 3)
    p.poly(bez((0.0, 1.0), (0.1, 0.4), (0.5, -0.1), (0.62, -0.5)) + bez((0.62, -0.5), (0.3, -0.2), (0.2, 0.3), (-0.05, 0.75)), 3)


def m_apple(p):
    p.poly(sym(bez((0, -0.45), (0.25, -0.75), (0.85, -0.65), (0.8, -0.05), (0.75, 0.6), (0.35, 0.95), (0, 0.8))), 2)
    p.line([(0, -0.45), (0.08, -0.9)], 0.06, 1)
    p.poly(leaf(0.08, -0.7, 0.55, -0.95, 0.35), 3)
    p.poly(circ(-0.42, -0.25, 0.1, 20, 0.2, rot=0.4), 0)


def m_cornucopia(p):
    top, bot = [], []
    for i in range(40):
        t = i / 39
        cx = 0.6 - 1.45 * t
        cy = -0.05 - 0.55 * t ** 2 + 0.25 * math.sin(math.pi * t)
        r = 0.42 * (1 - t) ** 1.2 + 0.02
        top.append((cx, cy - r))
        bot.append((cx, cy + r))
    p.poly(top + list(reversed(bot)), 2)
    for i in range(2, 38, 5):
        p.line([top[i], bot[i]], 0.025, 1)
    p.poly(circ(0.6, -0.05, 0.12, 40, 0.44), 1)
    p.circle(0.72, 0.18, 0.2, 3)
    p.circle(0.78, -0.2, 0.17, 3)
    p.poly(circ(0.72, 0.5, 0.26, 40, 0.13, rot=0.3), 3)
    p.poly(leaf(0.72, -0.35, 0.95, -0.75, 0.3), 3)
    for x, y in [(0.92, 0.0), (0.98, 0.14), (0.9, 0.28)]:
        p.circle(x, y, 0.07, 2)


# ---- Patriotic days (Presidents', Memorial, Flag, Independence, Veterans) ---------------------------

def m_star_badge(p):
    p.circle(0, 0, 0.98, 3)
    p.ring(0, 0, 0.84, 0.04, 0)
    p.poly(star_pts(5, 0.72, 0.29), 2)


def m_shield(p):
    shape = [(-0.8, -0.9), (0.8, -0.9), (0.8, 0.0)] + bez((0.8, 0.0), (0.8, 0.5), (0.4, 0.8), (0, 1.0)) + bez((0, 1.0), (-0.4, 0.8), (-0.8, 0.5), (-0.8, 0.0))
    p.poly(shape, 0)
    for i in range(7):
        x0 = -0.8 + 1.6 * i / 7
        if i % 2 == 0:
            p.poly([(x0, -0.42), (x0 + 1.6 / 7, -0.42), (x0 + 1.6 / 7, 1.1), (x0, 1.1)], 2)
    # Clip the stripes to the shield by redrawing the outside as ground.
    p.poly([(-1, -0.42), (-0.8, -0.42), (-0.8, 0.0)] + bez((-0.8, 0.0), (-0.8, 0.5), (-0.4, 0.8), (0, 1.0)) + [(0, 1.1), (-1, 1.1)], 0)
    p.poly([(1, -0.42), (0.8, -0.42), (0.8, 0.0)] + bez((0.8, 0.0), (0.8, 0.5), (0.4, 0.8), (0, 1.0)) + [(0, 1.1), (1, 1.1)], 0)
    p.poly([(-0.8, -0.9), (0.8, -0.9), (0.8, -0.42), (-0.8, -0.42)], 3)
    for x in (-0.5, 0.0, 0.5):
        p.poly(star_pts(5, 0.14, 0.06, x=x, y=-0.66), 0)
    p.line(shape + [shape[0]], 0.04, 1)


def m_bunting_fan(p, pleats=5):
    """Pleated half-round bunting, as hung from porches and rails: stripes fanning out from a
    star rosette at the top."""
    n = int(pleats) * 2 + 1
    for k in range(n):
        a0 = math.pi * k / n
        a1 = math.pi * (k + 1) / n
        pts = [(0, -0.55)] + [(0.98 * math.cos(a0 + (a1 - a0) * t / 6), -0.55 + 0.98 * math.sin(a0 + (a1 - a0) * t / 6)) for t in range(7)]
        p.poly(pts, 2 if k % 2 == 0 else 0)
    p.poly(arc(0, -0.55, 0.98, 0, math.pi, 60) + list(reversed(arc(0, -0.55, 0.8, 0, math.pi, 60))), 3)
    for k in range(7):
        a = math.pi * (k + 0.5) / 7
        p.poly(star_pts(5, 0.06, 0.025, x=0.89 * math.cos(a), y=-0.55 + 0.89 * math.sin(a)), 0)
    p.poly(arc(0, -0.55, 0.3, 0, math.pi, 30), 3)
    p.poly(star_pts(5, 0.16, 0.07, y=-0.4), 0)


def m_firework(p, rays=16, seed=3):
    rng = np.random.default_rng(int(seed))
    n = int(rays)
    for k in range(n):
        a = k * TAU / n + rng.random() * 0.1
        r0, r1 = 0.2 + 0.1 * rng.random(), 0.75 + 0.2 * rng.random()
        p.line([(r0 * math.cos(a), r0 * math.sin(a)), (r1 * math.cos(a), r1 * math.sin(a))], 0.045, 2 if k % 2 else 3)
        p.circle(r1 * 1.08 * math.cos(a), r1 * 1.08 * math.sin(a), 0.05, 2 if k % 2 else 3)
    for k in range(n):
        a = (k + 0.5) * TAU / n
        p.circle(0.5 * math.cos(a), 0.5 * math.sin(a), 0.035, 3)
    p.poly(star_pts(4, 0.18, 0.06, rot=0), 2)


def m_liberty_bell(p):
    half = bez((0, -0.6), (0.3, -0.6), (0.38, -0.3), (0.4, 0.1), (0.42, 0.45), (0.55, 0.6), (0.66, 0.68)) + [(0.66, 0.78), (0, 0.78)]
    p.poly(sym(half), 2)
    p.poly(rrect(-0.2, -0.82, 0.2, -0.58, 0.04), 3)
    p.poly(rrect(-0.6, -0.95, 0.6, -0.82, 0.03), 3)
    p.line([(-0.62, 0.62), (0.62, 0.62)], 0.05, 3)
    p.line([(-0.08, 0.76), (-0.02, 0.5), (-0.12, 0.3), (-0.03, 0.05), (-0.1, -0.15)], 0.03, 1)


def m_flag(p):
    """A flag waving on its pole (stripes and a field of stars, not counted)."""
    def wave(x, y):
        return (x, y + 0.08 * math.sin(3.2 * x + 0.5))
    for i in range(7):
        y0, y1 = -0.7 + 1.2 * i / 7, -0.7 + 1.2 * (i + 1) / 7
        top = [wave(-0.75 + 1.7 * t / 20, y0) for t in range(21)]
        bot = [wave(-0.75 + 1.7 * t / 20, y1) for t in range(20, -1, -1)]
        p.poly(top + bot, 2 if i % 2 == 0 else 0)
    canton = [wave(-0.75 + 0.75 * t / 10, -0.7) for t in range(11)] + [wave(-0.75 + 0.75 * t / 10, -0.7 + 1.2 * 4 / 7) for t in range(10, -1, -1)]
    p.poly(canton, 3)
    for j in range(3):
        for i in range(4):
            x, y = wave(-0.66 + 0.19 * i, -0.62 + 0.18 * j)
            p.poly(star_pts(5, 0.05, 0.02, x=x, y=y), 0)
    p.line([(-0.8, -0.85), (-0.8, 1.0)], 0.06, 1)
    p.circle(-0.8, -0.88, 0.06, 3)


def m_top_hat(p):
    p.poly(circ(0, 0.72, 0.85, 60, 0.18), 2)
    p.poly([(-0.48, 0.7), (-0.42, -0.8), (0.42, -0.8), (0.48, 0.7)], 0)
    for i in range(5):
        x0 = -0.45 + 0.9 * i / 5
        if i % 2 == 0:
            p.poly([(x0, -0.8), (x0 + 0.18, -0.8), (x0 + 0.18, 0.4), (x0, 0.4)], 2)
    p.poly([(-0.48, 0.32), (0.48, 0.32), (0.48, 0.66), (-0.48, 0.66)], 3)
    for x in (-0.28, 0.0, 0.28):
        p.poly(star_pts(5, 0.1, 0.04, x=x, y=0.49), 0)
    p.poly(circ(0, -0.8, 0.42, 40, 0.07), 0)


def m_ice_pop(p):
    p.poly(rrect(-0.42, -0.95, 0.42, 0.5, 0.38), 2)
    p.poly([(-0.44, -0.45), (0.44, -0.45), (0.44, 0.0), (-0.44, 0.0)], 0)
    p.poly([(-0.44, 0.0), (0.44, 0.0), (0.44, 0.52), (-0.44, 0.52)], 3)
    p.poly(rrect(-0.1, 0.5, 0.1, 1.0, 0.09), 0)
    body = rrect(-0.42, -0.95, 0.42, 0.5, 0.38)
    p.line(body + [body[0]], 0.035, 1)
    stick = rrect(-0.1, 0.5, 0.1, 1.0, 0.09)
    p.line(stick[: len(stick) // 2 + 1], 0.03, 1)


# ---- Valentine's Day ---------------------------------------------------------------------------

def m_heart(p, inner=1):
    p.poly(heart(0, 0, 1.0), 2)
    if inner:
        p.poly(heart(0, 0, 0.55), 3)


def m_heart_arrow(p):
    p.line([(-0.95, 0.55), (0.75, -0.6)], 0.05, 1)
    p.poly(heart(0, 0.05, 0.75), 2)
    p.line([(-0.2, 0.15), (0.75, -0.6)], 0.05, 1)
    p.poly([(0.95, -0.75), (0.62, -0.68), (0.82, -0.45)], 1)
    for k in (0, 1, 2):
        x, y = -0.95 + 0.12 * k, 0.55 - 0.08 * k
        p.poly([(x, y), (x - 0.05, y - 0.18), (x + 0.07, y - 0.08)], 3)
        p.poly([(x, y), (x - 0.18, y + 0.02), (x - 0.05, y + 0.1)], 3)


def m_rose(p):
    """A rose seen from above: petals in a spiral."""
    for k in range(5):
        a = k * TAU / 5 + 0.3
        p.poly(leaf(0.45 * math.cos(a + 1.2), 0.45 * math.sin(a + 1.2), 1.02 * math.cos(a + 1.2), 1.02 * math.sin(a + 1.2), 0.36), 3)
    p.circle(0, 0, 0.72, 2)
    for i in range(26):
        t = i / 25
        r = 0.7 * (1 - t) + 0.04
        a = t * 3.3 * TAU
        p.line(arc(0, 0, r, a, a + 2.0, 12), 0.018, 1)
        if i > 22:
            break


def m_xo(p):
    p.line([(-0.92, -0.45), (-0.18, 0.45)], 0.2, 2)
    p.line([(-0.92, 0.45), (-0.18, -0.45)], 0.2, 2)
    p.ring(0.52, 0, 0.36, 0.2, 3)


def m_envelope(p):
    p.poly(rrect(-0.92, -0.6, 0.92, 0.65, 0.04), 2)
    p.line([(-0.9, -0.58), (0, 0.12), (0.9, -0.58)], 0.04, 1)
    p.line([(-0.9, 0.63), (-0.25, -0.05)], 0.03, 1)
    p.line([(0.9, 0.63), (0.25, -0.05)], 0.03, 1)
    p.poly(heart(0, 0.06, 0.3), 3)


def m_lovebirds(p):
    for sx in (-1, 1):
        q = p.sub(sx * 0.42, 0.05, 0.62, flip=sx > 0)
        q.poly(bez((0.6, -0.1), (0.6, -0.65), (-0.1, -0.7), (-0.25, -0.35), (-0.45, -0.1), (-0.8, 0.0), (-0.95, 0.25))
               + bez((-0.95, 0.25), (-0.5, 0.7), (0.4, 0.75), (0.6, -0.1)), 2)
        q.poly(leaf(-0.2, 0.0, 0.45, 0.45, 0.35), 3)
        q.circle(0.3, -0.35, 0.06, 1)
        q.poly([(0.55, -0.32), (0.85, -0.22), (0.55, -0.12)], 3)
    p.poly(heart(0, -0.62, 0.32), 3)


# ---- New Year's ---------------------------------------------------------------------------------

def m_champagne(p):
    for sx in (-1, 1):
        q = p.sub(sx * 0.3, 0.0, 0.95, rot=-sx * 0.22)
        q.poly(sym(bez((0, -0.95), (0.18, -0.95), (0.26, -0.4), (0.18, -0.05)) + [(0.04, 0.05)]), 2)
        q.line([(0, 0.0), (0, 0.78)], 0.06, 1)
        q.poly(circ(0, 0.82, 0.26, 40, 0.06), 1)
        for x, y in [(0.0, -0.55), (0.06, -0.38), (-0.05, -0.25)]:
            q.circle(x, y, 0.04, 3)
    for x, y, r in [(0.0, -0.95, 0.05), (0.12, -0.82, 0.035), (-0.1, -0.78, 0.03)]:
        p.circle(x, y, r, 3)


def m_clock(p):
    p.circle(0, 0, 0.95, 2)
    p.circle(0, 0, 0.8, 0)
    for k in range(12):
        a = k * TAU / 12 - math.pi / 2
        r0 = 0.62 if k % 3 == 0 else 0.68
        p.line([(r0 * math.cos(a), r0 * math.sin(a)), (0.76 * math.cos(a), 0.76 * math.sin(a))], 0.05 if k % 3 == 0 else 0.03, 1)
    p.line([(0, 0), (0, -0.6)], 0.07, 1)
    p.line([(0, 0), (-0.06, -0.42)], 0.09, 1)
    p.circle(0, 0, 0.08, 3)


def m_party_hat(p):
    p.poly([(0, -0.85), (0.55, 0.8), (-0.55, 0.8)], 2)
    for t in (0.25, 0.5, 0.75):
        y = -0.85 + 1.65 * t
        x = 0.55 * t
        p.line([(-x, y), (x, y - 0.12)], 0.08, 3)
    p.circle(0, -0.88, 0.12, 3)
    p.poly(circ(0, 0.82, 0.6, 40, 0.1), 3)


def m_disco_ball(p):
    p.circle(0, 0.1, 0.85, 2)
    for i in range(1, 8):
        y = 0.1 - 0.85 + 1.7 * i / 8
        w = math.sqrt(max(0, 0.85 ** 2 - (y - 0.1) ** 2))
        p.line([(-w, y), (w, y)], 0.025, 1)
    for i in range(-3, 4):
        pts = [(0.85 * math.sin(i * 0.4) * math.cos(t), 0.1 + 0.85 * math.sin(t)) for t in np.linspace(-math.pi / 2, math.pi / 2, 30)]
        p.line(pts, 0.025, 1)
    for x, y in [(-0.35, -0.3), (0.2, -0.45), (0.4, 0.3)]:
        p.poly(star_pts(4, 0.14, 0.04, x=x, y=y), 3)
    p.line([(0, -0.75), (0, -1.0)], 0.04, 1)


# ---- Mardi Gras (Louisiana) ------------------------------------------------------------------

def m_fleur_de_lis(p):
    centre = sym(bez((0, -1.0), (0.18, -0.75), (0.24, -0.4), (0.12, 0.05)) + [(0, 0.05)])
    p.poly(centre, 2)
    for sx in (-1, 1):
        petal = bez((sx * 0.1, 0.02), (sx * 0.45, -0.05), (sx * 0.85, -0.4), (sx * 0.62, -0.62),
                    (sx * 0.45, -0.75), (sx * 0.3, -0.45), (sx * 0.5, -0.32), (sx * 0.6, -0.25), (sx * 0.62, -0.48), (sx * 0.55, -0.55)) \
            + bez((sx * 0.55, -0.55), (sx * 0.95, -0.4), (sx * 0.6, 0.15), (sx * 0.1, 0.22))
        p.poly(petal, 2)
    p.poly(rrect(-0.42, 0.02, 0.42, 0.24, 0.05), 3)
    for sx in (-1, 1):
        p.poly(bez((sx * 0.06, 0.24), (sx * 0.1, 0.5), (sx * 0.3, 0.75), (sx * 0.45, 0.6), (sx * 0.5, 0.5), (sx * 0.35, 0.42), (sx * 0.28, 0.5)) + [(0, 0.3)], 2)
    p.poly(sym([(0, 0.24), (0.08, 0.24), (0.06, 0.62), (0, 0.72)]), 2)


def m_mask(p):
    shape = sym(bez((0, -0.25), (0.25, -0.5), (0.7, -0.45), (0.95, -0.4), (0.92, 0.1), (0.7, 0.4), (0.4, 0.3), (0.25, 0.22), (0.12, 0.08), (0, 0.12)))
    p.poly(shape, 2)
    for sx in (-1, 1):
        p.poly(circ(sx * 0.45, -0.05, 0.2, 40, 0.11, rot=sx * 0.2), 0)
    for i, a in enumerate((-0.5, -0.2, 0.15)):
        p.poly(leaf(0.75, -0.42, 0.75 + 0.6 * math.sin(a), -0.42 - 0.6 * math.cos(a), 0.22), 3)
    for x in np.linspace(-0.7, 0.7, 7):
        p.circle(x, -0.35 + 0.1 * (x / 0.7) ** 2, 0.035, 3)


def m_crown(p):
    p.poly([(-0.8, 0.6), (-0.9, -0.5), (-0.45, -0.05), (0, -0.8), (0.45, -0.05), (0.9, -0.5), (0.8, 0.6)], 2)
    p.poly(rrect(-0.82, 0.45, 0.82, 0.75, 0.04), 3)
    for x, y in [(-0.9, -0.55), (0, -0.85), (0.9, -0.55)]:
        p.circle(x, y, 0.1, 3)
    for x in (-0.45, 0, 0.45):
        p.poly(circ(x, 0.6, 0.08, 4), 2)


# ---- St Patrick's Day ---------------------------------------------------------------------------

def m_shamrock(p, leaves=3):
    n = int(leaves)
    p.line(bez((0, 0.05), (0.05, 0.4), (0.2, 0.7), (0.35, 0.95)), 0.08, 2)
    for k in range(n):
        a = -math.pi / 2 + k * TAU / n + (0 if n == 3 else math.pi / 4)
        q = p.sub(0.38 * math.cos(a), 0.38 * math.sin(a), 0.55, rot=a + math.pi / 2)
        q.poly(heart(0, -0.1, 1.0), 2)
    for k in range(n):
        a = -math.pi / 2 + k * TAU / n + (0 if n == 3 else math.pi / 4)
        p.line([(0, 0), (0.4 * math.cos(a), 0.4 * math.sin(a))], 0.03, 1)


def m_horseshoe(p):
    pts = arc(0, -0.15, 0.62, math.pi * 0.85, math.pi * 2.15, 50)
    p.line(pts, 0.32, 2)
    for t in np.linspace(0.08, 0.92, 7):
        x, y = pts[int(t * 49)]
        p.circle(x, y, 0.04, 1)
    p.poly(rrect(-0.75, 0.42, -0.42, 0.62, 0.04), 2)
    p.poly(rrect(0.42, 0.42, 0.75, 0.62, 0.04), 2)


def m_gold_coin(p):
    p.circle(0, 0, 0.9, 3)
    p.ring(0, 0, 0.72, 0.05, 1)
    m_shamrock(p.sub(0, 0, 0.55))


def m_rainbow(p):
    for i, k in enumerate((2, 3, 2, 3)):
        r = 0.95 - 0.16 * i
        p.poly(arc(0, 0.35, r, math.pi, 2 * math.pi, 60) + list(reversed(arc(0, 0.35, r - 0.16, math.pi, 2 * math.pi, 60))), k)
    for x in (-0.72, 0.72):
        for dx, dy, r in [(-0.15, 0.4, 0.17), (0.1, 0.36, 0.2), (0.25, 0.45, 0.14), (0.0, 0.5, 0.18)]:
            p.circle(x + dx, dy, r, 0)
        p.line(arc(x + 0.02, 0.36, 0.3, 0.1, math.pi - 0.1, 20), 0.03, 1)


# ---- Easter and spring ---------------------------------------------------------------------------

def m_egg(p, seed=2):
    rng = np.random.default_rng(int(seed))
    shape = [(0.62 * math.sin(t) * (1 - 0.12 * math.cos(t)), -0.95 * math.cos(t) * (0.95 if math.cos(t) > 0 else 1.0)) for t in np.linspace(0, TAU, 120, endpoint=False)]
    shape = [(x, y * 1.0 + 0.0) for x, y in shape]
    p.poly(shape, 2)

    def width(y):
        return max(0.0, 0.62 * math.sqrt(max(0, 1 - (y / 0.95) ** 2)) * (1 - 0.12 * (-y / 0.95)))

    for band_y in (-0.35, 0.1, 0.5):
        kind = rng.integers(4)
        w = width(band_y) - 0.03
        if kind == 0:
            zz = [(-w + 2 * w * i / 10, band_y + (0.08 if i % 2 else -0.08)) for i in range(11)]
            p.line(zz, 0.06, 3)
        elif kind == 1:
            for x in np.linspace(-w + 0.08, w - 0.08, 5):
                p.circle(x, band_y, 0.06, 3)
        elif kind == 2:
            p.poly([(-w, band_y - 0.07), (w, band_y - 0.07), (w, band_y + 0.07), (-w, band_y + 0.07)], 3)
        else:
            wv = [(-w + 2 * w * i / 30, band_y + 0.07 * math.sin(i / 30 * TAU * 2)) for i in range(31)]
            p.line(wv, 0.05, 3)


def m_bunny(p):
    p.poly(circ(0.0, 0.42, 0.55, 60, 0.5), 2)
    p.circle(-0.38, -0.12, 0.3, 2)
    for a in (-0.25, 0.15):
        p.poly(tf(circ(0, -0.35, 0.11, 30, 0.38), -0.38, -0.12, 1, a), 2)
    p.circle(0.55, 0.55, 0.15, 3)
    p.circle(-0.48, -0.15, 0.04, 1)
    p.poly(circ(-0.35, 0.88, 0.22, 30, 0.08), 2)
    p.poly(circ(0.25, 0.88, 0.22, 30, 0.08), 2)


def m_chick(p):
    p.circle(0, 0.25, 0.6, 2)
    p.circle(0.05, -0.45, 0.36, 2)
    p.poly([(0.35, -0.5), (0.62, -0.42), (0.35, -0.34)], 3)
    p.circle(0.15, -0.55, 0.05, 1)
    p.poly(leaf(-0.35, 0.15, 0.15, 0.4, 0.35), 3)
    p.poly([(-0.05, -0.8), (0.0, -0.98), (0.08, -0.8), (0.16, -0.92), (0.15, -0.76)], 2)
    for x in (-0.15, 0.15):
        p.line([(x, 0.82), (x, 0.98), (x - 0.08, 1.0)], 0.04, 3)


def m_tulip(p):
    p.line(bez((0, 0.0), (0.02, 0.4), (-0.02, 0.7), (0, 1.0)), 0.06, 3)
    p.poly(leaf(0.0, 1.0, -0.55, 0.15, 0.25), 3)
    p.poly(leaf(0.0, 1.0, 0.5, 0.3, 0.25), 3)
    cup = sym(bez((0, 0.15), (0.35, 0.15), (0.45, -0.2), (0.42, -0.55)) + [(0.25, -0.38), (0.12, -0.72), (0, -0.45)])
    p.poly(cup, 2)
    p.poly(sym([(0, -0.45), (0.12, -0.72), (0.16, -0.3), (0, 0.0)]), 2)
    p.line([(0, -0.45), (0, 0.1)], 0.025, 1)


def m_daisy(p, petals=14):
    n = int(petals)
    for k in range(n):
        a = k * TAU / n
        p.poly(circ(0.55 * math.cos(a), 0.55 * math.sin(a), 0.4, 30, 0.12, rot=a), 2)
    p.circle(0, 0, 0.26, 3)


def m_lily(p):
    for k in range(6):
        a = -math.pi / 2 + k * TAU / 6
        p.poly(leaf(0, 0, 0.98 * math.cos(a), 0.98 * math.sin(a), 0.22), 2)
        p.line([(0, 0), (0.6 * math.cos(a), 0.6 * math.sin(a))], 0.02, 1)
    for k in range(6):
        a = -math.pi / 2 + (k + 0.5) * TAU / 6
        p.line([(0, 0), (0.42 * math.cos(a), 0.42 * math.sin(a))], 0.02, 1)
        p.poly(circ(0.45 * math.cos(a), 0.45 * math.sin(a), 0.05, 12, 0.09, rot=a), 3)


def m_butterfly(p):
    for sx in (-1, 1):
        p.poly(bez((0, -0.1), (sx * 0.3, -0.85), (sx * 1.0, -0.9), (sx * 0.9, -0.35), (sx * 0.85, -0.05), (sx * 0.3, 0.0), (0, 0.0)), 2)
        p.poly(bez((0, 0.0), (sx * 0.5, 0.05), (sx * 0.85, 0.3), (sx * 0.6, 0.7), (sx * 0.4, 0.95), (sx * 0.1, 0.5), (0, 0.15)), 3)
        p.circle(sx * 0.55, -0.45, 0.13, 0)
        p.circle(sx * 0.45, 0.4, 0.09, 0)
        p.line(bez((0, -0.55), (sx * 0.05, -0.8), (sx * 0.2, -0.95), (sx * 0.3, -0.95)), 0.025, 1)
    p.poly(circ(0, 0.05, 0.08, 30, 0.6), 1)


def m_carrot(p):
    p.poly([(-0.25, -0.45), (0.25, -0.45), (0.02, 1.0)], 2)
    for y in (-0.15, 0.15, 0.45):
        p.line([(-0.12, y), (0.02, y + 0.04)], 0.03, 1)
    for a in (-0.5, 0.0, 0.5):
        p.poly(leaf(0, -0.45, 0.55 * math.sin(a), -0.45 - 0.5 * math.cos(a), 0.2), 3)


# ---- Cinco de Mayo, Dia de los Muertos (Mexican-American) ---------------------------------------

def m_papel_picado(p, seed=4):
    """A cut-paper banner flag: zigzag hem and a pattern cut through."""
    rng = np.random.default_rng(int(seed))
    p.poly([(-0.8, -0.95), (0.8, -0.95), (0.8, 0.7)] + [(0.8 - 1.6 * i / 10, 0.7 + (0.18 if i % 2 else 0)) for i in range(1, 10)] + [(-0.8, 0.7)], 2)
    p.line([(-1.0, -0.95), (1.0, -0.95)], 0.04, 1)
    kind = rng.integers(3)
    if kind == 0:
        for k in range(8):
            a = k * TAU / 8
            p.poly(leaf(0, -0.1, 0.5 * math.cos(a), -0.1 + 0.5 * math.sin(a), 0.32), 0)
        p.circle(0, -0.1, 0.12, 2)
    elif kind == 1:
        p.poly(heart(0, -0.05, 0.42), 0)
        p.poly(heart(0, -0.05, 0.2), 2)
    else:
        p.poly(star_pts(8, 0.52, 0.24, y=-0.1), 0)
        p.circle(0, -0.1, 0.12, 2)
    for x in (-0.6, 0.6):
        for y in (-0.72, 0.5):
            p.poly(circ(x, y, 0.08, 4), 0)
    for x in np.linspace(-0.6, 0.6, 7):
        p.circle(x, 0.62, 0.035, 0)
        p.circle(x, -0.78, 0.035, 0)


def m_marigold(p):
    for ring, (r, n, k) in enumerate([(0.95, 22, 2), (0.72, 18, 3), (0.48, 14, 2)]):
        pts = []
        for i in range(n * 4):
            a = i * TAU / (n * 4)
            rr = r * (1 - 0.1 * abs(math.sin(a * n / 2)))
            pts.append((rr * math.cos(a), rr * math.sin(a)))
        p.poly(pts, k)
        for i in range(n):
            a = i * TAU / n + ring * 0.2
            p.line([(r * 0.7 * math.cos(a), r * 0.7 * math.sin(a)), (r * 0.92 * math.cos(a), r * 0.92 * math.sin(a))], 0.02, 1)
    p.circle(0, 0, 0.16, 3)


def m_calavera(p):
    """A decorated skull for the Day of the Dead: flower eyes, petal brow and a stitched smile."""
    p.poly(sym(bez((0, -0.95), (0.55, -0.95), (0.78, -0.6), (0.76, -0.15), (0.74, 0.15), (0.55, 0.32), (0.45, 0.42)) + [(0.4, 0.72), (0, 0.78)]), 3)
    for sx in (-1, 1):
        for k in range(8):
            a = k * TAU / 8
            p.circle(sx * 0.33 + 0.17 * math.cos(a), -0.12 + 0.17 * math.sin(a), 0.08, 2)
        p.circle(sx * 0.33, -0.12, 0.13, 1)
        p.circle(sx * 0.33, -0.12, 0.05, 3)
    p.poly(heart(0, 0.24, 0.13), 1)
    p.line([(-0.36, 0.52), (0.36, 0.52)], 0.03, 1)
    for x in np.linspace(-0.3, 0.3, 7):
        p.line([(x, 0.44), (x, 0.6)], 0.025, 1)
    for k in range(5):
        a = -math.pi / 2 + (k - 2) * 0.32
        p.poly(leaf(0, -0.5, 0.36 * math.cos(a), -0.5 + 0.36 * math.sin(a), 0.35), 2)
    p.circle(0, -0.5, 0.07, 1)
    for sx in (-1, 1):
        for i in range(3):
            p.circle(sx * (0.62 - 0.03 * i), -0.5 + 0.18 * i, 0.04, 2)


def m_saguaro(p):
    p.poly(rrect(-0.18, -0.95, 0.18, 0.9, 0.18), 2)
    p.line([(-0.18, 0.15), (-0.55, 0.15), (-0.55, -0.45)], 0.24, 2)
    p.line([(0.18, -0.1), (0.5, -0.1), (0.5, -0.65)], 0.24, 2)
    for x in (-0.06, 0.06):
        p.line([(x, -0.8), (x, 0.8)], 0.02, 1)
    p.poly([(-1.0, 0.9), (1.0, 0.9), (1.0, 1.0), (-1.0, 1.0)], 3)
    p.circle(0.5, -0.75, 0.08, 3)


def m_prickly_pear(p):
    for x, y, rx, ry, a in [(0, 0.45, 0.32, 0.45, 0), (-0.38, -0.2, 0.26, 0.36, -0.5), (0.36, -0.15, 0.25, 0.35, 0.45), (0.0, -0.55, 0.2, 0.28, 0.1)]:
        p.poly(circ(x, y, rx, 50, ry, rot=a), 2)
    for x, y in [(-0.1, 0.3), (0.12, 0.5), (-0.4, -0.25), (0.35, -0.2), (0.0, -0.55), (0.1, 0.75)]:
        p.line([(x - 0.04, y), (x + 0.04, y)], 0.02, 1)
    for x, y in [(-0.55, -0.55), (0.55, -0.48), (0.05, -0.85)]:
        p.circle(x, y, 0.1, 3)


def m_chile(p):
    p.poly(bez((-0.1, -0.6), (0.35, -0.6), (0.35, 0.2), (0.1, 0.85)) + bez((0.1, 0.85), (0.0, 0.3), (-0.3, -0.2), (-0.1, -0.6)), 2)
    p.poly([(-0.18, -0.62), (0.2, -0.62), (0.12, -0.72), (-0.1, -0.72)], 3)
    p.line(bez((0.0, -0.72), (0.0, -0.9), (0.15, -0.95), (0.3, -0.9)), 0.06, 3)


def m_talavera(p):
    """A painted tile in the Puebla manner: a four-fold flower in a frame of corner leaves."""
    p.poly([(-1, -1), (1, -1), (1, 1), (-1, 1)], 0)
    for k in range(4):
        a = k * math.pi / 2
        q = p.sub(0, 0, 1.0, rot=a)
        q.poly(leaf(0.1, -0.1, 0.62, -0.62, 0.32), 3)
        q.poly(arc(-1, -1, 0.42, 0, math.pi / 2, 20) + [(-1, -1)], 2)
        q.circle(-0.62, -0.62, 0.07, 3)
        q.poly(leaf(0, -0.18, 0, -0.95, 0.22), 2)
    p.circle(0, 0, 0.26, 2)
    p.circle(0, 0, 0.12, 3)


# ---- Hanukkah ---------------------------------------------------------------------------------------

def m_menorah(p):
    p.poly(rrect(-0.35, 0.85, 0.35, 0.98, 0.04), 2)
    p.line([(0, 0.85), (0, -0.25)], 0.08, 2)
    for k in range(1, 5):
        r = 0.2 * k
        p.line(arc(0, -0.25, r, 0, math.pi, 20), 0.06, 2)
    for k in range(-4, 5):
        x = 0.2 * k
        top = -0.5 if k == 0 else -0.3
        p.poly(rrect(x - 0.045, top - 0.28, x + 0.045, top, 0.01), 3)
        p.poly(leaf(x, top - 0.28, x, top - 0.48, 0.38), 2)


def m_dreidel(p):
    p.poly([(-0.48, -0.55), (0.48, -0.55), (0.48, 0.3), (0, 0.95), (-0.48, 0.3)], 2)
    p.poly(rrect(-0.08, -0.95, 0.08, -0.55, 0.03), 3)
    p.line([(-0.48, 0.3), (0.48, 0.3)], 0.03, 1)
    p.poly(star_pts(6, 0.3, 0.17, x=0, y=-0.12, rot=0), 3)


def m_star_of_david(p):
    t1 = [(0.95 * math.cos(-math.pi / 2 + k * TAU / 3), 0.95 * math.sin(-math.pi / 2 + k * TAU / 3)) for k in range(3)]
    t2 = [(x, -y) for x, y in t1]
    p.line(t1 + [t1[0]], 0.14, 2)
    p.line(t2 + [t2[0]], 0.14, 3)


def m_olive_branch(p):
    p.line(bez((-0.9, 0.7), (-0.4, 0.3), (0.2, -0.2), (0.85, -0.7)), 0.04, 1)
    pts = bez((-0.9, 0.7), (-0.4, 0.3), (0.2, -0.2), (0.85, -0.7))
    for i in range(2, 20, 3):
        x, y = pts[i]
        for sx in (-1, 1):
            p.poly(leaf(x, y, x + 0.12 + sx * 0.18, y - 0.3 + sx * 0.12, 0.28), 2)
    for i in (5, 12):
        x, y = pts[i]
        p.poly(circ(x + 0.1, y + 0.12, 0.07, 20, 0.1), 3)


def m_candle(p):
    p.poly(rrect(-0.2, -0.35, 0.2, 0.95, 0.04), 2)
    p.line([(0, -0.35), (0, -0.48)], 0.03, 1)
    p.poly(leaf(0, -0.45, 0, -0.95, 0.35), 3)
    for y in (0.0, 0.4):
        p.line([(-0.2, y), (0.2, y - 0.08)], 0.05, 3)


# ---- Kwanzaa and Juneteenth ------------------------------------------------------------------------

def m_kinara(p):
    p.poly(rrect(-0.85, 0.55, 0.85, 0.75, 0.05), 2)
    p.poly([(-0.25, 0.75), (0.25, 0.75), (0.35, 0.98), (-0.35, 0.98)], 2)
    for k in range(-3, 4):
        x = 0.24 * k
        h = 0.95 - 0.05 * abs(k)
        p.poly(rrect(x - 0.07, 0.55 - h, x + 0.07, 0.55, 0.02), 1 if k == 0 else (2 if k < 0 else 3))
        p.poly(leaf(x, 0.55 - h, x, 0.55 - h - 0.22, 0.4), 3)


def m_unity_cup(p):
    p.poly(sym(bez((0, -0.75), (0.5, -0.75), (0.6, -0.2), (0.12, 0.1)) + [(0.08, 0.6), (0.4, 0.8), (0.4, 0.92), (0, 0.92)]), 2)
    p.line([(-0.52, -0.5), (0.52, -0.5)], 0.06, 3)
    for x in np.linspace(-0.3, 0.3, 4):
        p.poly(circ(x, -0.3, 0.06, 4), 3)


def m_nova_star(p):
    """A bursting star in a ring of points, as on the Juneteenth flag."""
    p.poly(star_pts(12, 0.98, 0.62, rot=0), 2)
    p.poly(star_pts(5, 0.55, 0.22), 0)


# ---- Lunar New Year ---------------------------------------------------------------------------------

def m_lantern(p):
    p.poly(circ(0, 0.0, 0.72, 60, 0.6), 2)
    for x in (-0.45, 0.0, 0.45):
        p.line(arc(0, 0, abs(x) + 0.001, -math.pi / 2, math.pi / 2, 20, ry=0.6) if x > 0 else [(0, -0.6), (0, 0.6)] if x == 0 else arc(0, 0, -x, math.pi / 2, 1.5 * math.pi, 20, ry=0.6), 0.03, 1)
    p.poly(rrect(-0.35, -0.75, 0.35, -0.55, 0.03), 3)
    p.poly(rrect(-0.35, 0.55, 0.35, 0.75, 0.03), 3)
    p.line([(0, -0.75), (0, -1.0)], 0.04, 1)
    for x in np.linspace(-0.15, 0.15, 4):
        p.line([(x, 0.75), (x, 1.0)], 0.035, 3)


def m_coin(p):
    p.circle(0, 0, 0.9, 3)
    p.ring(0, 0, 0.78, 0.04, 1)
    p.poly([(-0.25, -0.25), (0.25, -0.25), (0.25, 0.25), (-0.25, 0.25)], 0)
    p.line([(-0.25, -0.25), (0.25, -0.25), (0.25, 0.25), (-0.25, 0.25), (-0.25, -0.25)], 0.05, 1)


def m_plum_blossom(p):
    for k in range(5):
        a = -math.pi / 2 + k * TAU / 5
        p.circle(0.5 * math.cos(a), 0.5 * math.sin(a), 0.42, 2)
    p.circle(0, 0, 0.3, 3)
    for k in range(10):
        a = k * TAU / 10
        p.line([(0, 0), (0.38 * math.cos(a), 0.38 * math.sin(a))], 0.02, 1)
        p.circle(0.4 * math.cos(a), 0.4 * math.sin(a), 0.04, 1)


# ---- Summer, beach, back to school ------------------------------------------------------------------

def m_watermelon(p):
    p.poly(arc(0, -0.3, 0.98, 0, math.pi, 60), 3)
    p.poly(arc(0, -0.3, 0.84, 0, math.pi, 60), 0)
    p.poly(arc(0, -0.3, 0.78, 0, math.pi, 60), 2)
    for x, y in [(-0.4, 0.0), (0.0, 0.1), (0.4, 0.0), (-0.2, 0.25), (0.2, 0.25), (0.0, -0.12)]:
        p.poly(circ(x, y, 0.035, 20, 0.07), 1)


def m_sun(p, rays=12):
    n = int(rays)
    for k in range(n):
        a = k * TAU / n
        p.poly([(0.55 * math.cos(a - 0.15), 0.55 * math.sin(a - 0.15)), (0.98 * math.cos(a), 0.98 * math.sin(a)), (0.55 * math.cos(a + 0.15), 0.55 * math.sin(a + 0.15))], 3)
    p.circle(0, 0, 0.55, 2)


def m_anchor(p):
    p.ring(0, -0.78, 0.15, 0.06, 1)
    p.line([(0, -0.62), (0, 0.85)], 0.12, 2)
    p.line([(-0.4, -0.4), (0.4, -0.4)], 0.1, 2)
    p.line(arc(0, 0.2, 0.68, 0.15, math.pi - 0.15, 40), 0.12, 2)
    for sx in (-1, 1):
        x, y = sx * 0.68 * math.cos(0.15), 0.2 + 0.68 * math.sin(0.15)
        p.poly([(x - 0.12, y + 0.02), (x + 0.12, y + 0.02), (x, y - 0.25)], 2)
    p.poly([(-0.14, 0.82), (0.14, 0.82), (0, 1.0)], 2)
    p.line(bez((0, -0.62), (0.4, -0.55), (0.45, -0.2), (0.15, 0.0), (-0.2, 0.2), (-0.45, 0.3), (-0.3, 0.6)), 0.04, 3)


def m_sailboat(p):
    p.poly([(-0.85, 0.45), (0.85, 0.45), (0.6, 0.78), (-0.6, 0.78)], 2)
    p.poly([(0.0, -0.95), (0.0, 0.35), (0.7, 0.35)], 0)
    p.poly([(-0.06, -0.8), (-0.06, 0.35), (-0.7, 0.35)], 3)
    p.line([(0.0, -0.95), (0.0, 0.45)], 0.04, 1)
    p.poly([(0.0, -0.95), (0.25, -0.88), (0.0, -0.8)], 2)
    wv = [(-1.0 + 2.0 * i / 40, 0.92 + 0.05 * math.sin(i / 40 * TAU * 4)) for i in range(41)]
    p.line(wv, 0.05, 3)


def m_shell(p, ribs=9):
    n = int(ribs)
    for k in range(n):
        a0 = math.pi + 0.15 + (math.pi - 0.3) * k / n
        a1 = math.pi + 0.15 + (math.pi - 0.3) * (k + 1) / n
        pts = [(0, 0.65)] + [(0.95 * math.cos(a0 + (a1 - a0) * t / 8), 0.6 + 1.25 * math.sin(a0 + (a1 - a0) * t / 8)) for t in range(9)]
        p.poly(pts, 2 if k % 2 else 3)
    p.poly([(-0.32, 0.55), (0.32, 0.55), (0.18, 0.85), (-0.18, 0.85)], 2)


def m_palm(p):
    trunk = bez((0.2, 1.0), (0.15, 0.4), (-0.05, -0.1), (0.0, -0.4))
    for i in range(len(trunk) - 1):
        p.line([trunk[i], trunk[i + 1]], 0.15 - 0.05 * i / len(trunk), 3)
    for i in range(0, len(trunk), 3):
        x, y = trunk[i]
        p.line([(x - 0.07, y), (x + 0.07, y - 0.03)], 0.02, 1)
    top = (0.0, -0.45)
    for a, ln in ((-170, 0.85), (-135, 0.8), (-100, 0.6), (-75, 0.65), (-40, 0.8), (-8, 0.85), (25, 0.6), (160, 0.6)):
        r = math.radians(a)
        tip = (top[0] + ln * math.cos(r), top[1] + ln * math.sin(r) + 0.35 * ln)
        mid = (top[0] + ln * 0.5 * math.cos(r), top[1] + ln * 0.5 * math.sin(r) - 0.05)
        pts = bez(top, mid, mid, tip, n=16)
        for j in range(len(pts) - 1):
            p.line([pts[j], pts[j + 1]], 0.16 * (1 - j / len(pts)) + 0.02, 2)
    for x, y in [(-0.06, -0.38), (0.1, -0.36), (0.02, -0.28)]:
        p.circle(x, y, 0.07, 1)


def m_pineapple(p):
    p.poly(circ(0, 0.3, 0.5, 60, 0.68), 2)
    for j in range(-5, 6):
        for i in range(-4, 5):
            x, y = 0.17 * i + (0.085 if j % 2 else 0), 0.3 + 0.12 * j
            if (x / 0.44) ** 2 + ((y - 0.3) / 0.6) ** 2 < 0.85:
                p.poly([(x, y - 0.05), (x + 0.06, y), (x, y + 0.05), (x - 0.06, y)], 3)
    for a in (-0.7, -0.35, 0.0, 0.35, 0.7):
        p.poly(leaf(0, -0.32, 0.6 * math.sin(a), -0.32 - 0.65 * math.cos(a), 0.18), 3)


def m_citrus(p, segs=10):
    n = int(segs)
    p.circle(0, 0, 0.95, 3)
    p.circle(0, 0, 0.84, 0)
    for k in range(n):
        a0, a1 = k * TAU / n + 0.05, (k + 1) * TAU / n - 0.05
        p.poly([(0.08 * math.cos((a0 + a1) / 2), 0.08 * math.sin((a0 + a1) / 2))] + arc(0, 0, 0.76, a0, a1, 10), 2)


def m_flamingo(p):
    p.poly(bez((-0.55, 0.05), (-0.5, -0.3), (0.2, -0.35), (0.45, -0.1), (0.55, 0.05), (0.4, 0.3), (0.0, 0.32)) + bez((0.0, 0.32), (-0.3, 0.32), (-0.75, 0.3), (-0.55, 0.05)), 2)
    p.line(bez((0.3, -0.2), (0.6, -0.5), (0.0, -0.6), (0.05, -0.85), (0.1, -1.0), (0.35, -0.95), (0.42, -0.85)), 0.07, 2)
    p.poly([(0.42, -0.92), (0.62, -0.82), (0.55, -0.72), (0.42, -0.8)], 1)
    p.circle(0.33, -0.9, 0.025, 1)
    p.line([(0.0, 0.3), (0.05, 1.0)], 0.03, 1)
    p.line([(0.05, 0.3), (0.15, 0.62), (-0.1, 0.62)], 0.03, 1)
    p.poly(leaf(-0.4, 0.05, 0.25, -0.05, 0.3), 3)


def m_pencil(p):
    q = p.sub(0, 0, 1.0, rot=-math.pi / 4)
    q.poly([(-0.14, -0.6), (0.14, -0.6), (0.14, 0.75), (-0.14, 0.75)], 2)
    q.poly([(-0.14, 0.75), (0.14, 0.75), (0, 1.15)], 0)
    q.poly([(-0.045, 1.0), (0.045, 1.0), (0, 1.15)], 1)
    q.poly(rrect(-0.14, -0.95, 0.14, -0.72, 0.06), 3)
    q.poly([(-0.14, -0.72), (0.14, -0.72), (0.14, -0.6), (-0.14, -0.6)], 0)
    q.line([(0, -0.6), (0, 0.75)], 0.02, 1)


def m_book(p):
    p.poly([(-0.85, -0.7), (0, -0.55), (0, 0.85), (-0.85, 0.7)], 2)
    p.poly([(0.85, -0.7), (0, -0.55), (0, 0.85), (0.85, 0.7)], 3)
    for y in (-0.3, -0.1, 0.1, 0.3):
        p.line([(-0.7, y - 0.12), (-0.15, y)], 0.025, 1)
        p.line([(0.7, y - 0.12), (0.15, y)], 0.025, 1)


# ---- Regional: Pennsylvania Dutch, New England, the West, the Gulf, the South, Hawaii --------------

def m_hex_sign(p, petals=8, seed=1):
    """A barn hex sign: a scalloped ring round a compass rosette of pointed petals."""
    rng = np.random.default_rng(int(seed))
    n = int(petals)
    p.circle(0, 0, 0.98, 2)
    sc = []
    for i in range(n * 4 * 6):
        a = i * TAU / (n * 4 * 6)
        sc.append((0.8 + 0.06 * abs(math.sin(a * n * 2)), a))
    p.poly([(r * math.cos(a), r * math.sin(a)) for r, a in sc], 0)
    for k in range(n):
        a = -math.pi / 2 + k * TAU / n
        p.poly(leaf(0, 0, 0.74 * math.cos(a), 0.74 * math.sin(a), 0.2), 2 if k % 2 == 0 else 3)
    if rng.random() < 0.5:
        for k in range(n):
            a = -math.pi / 2 + (k + 0.5) * TAU / n
            p.poly(heart(0.5 * math.cos(a), 0.5 * math.sin(a), 0.12), 3)
    p.circle(0, 0, 0.14, 3)
    p.circle(0, 0, 0.06, 2)


def m_distelfink(p):
    """The Pennsylvania Dutch goldfinch: a plump bird with a tulip tail."""
    p.poly(bez((0.55, -0.35), (0.45, -0.75), (-0.1, -0.6), (-0.2, -0.2), (-0.35, 0.1), (-0.3, 0.45), (0.05, 0.45)) + bez((0.05, 0.45), (0.45, 0.45), (0.65, 0.05), (0.55, -0.35)), 2)
    p.poly([(-0.25, 0.15), (-0.9, -0.15), (-0.75, 0.15), (-0.98, 0.35), (-0.7, 0.35), (-0.85, 0.6), (-0.2, 0.38)], 3)
    p.poly(leaf(-0.1, -0.05, 0.4, 0.2, 0.4), 3)
    for t in (0.2, 0.5):
        p.line([(-0.05 + 0.4 * t, -0.05 + 0.25 * t - 0.05), (0.0 + 0.4 * t, 0.12 + 0.25 * t)], 0.02, 1)
    p.poly([(0.55, -0.52), (0.85, -0.45), (0.55, -0.38)], 3)
    p.circle(0.4, -0.5, 0.05, 1)
    for x in (-0.05, 0.15):
        p.line([(x, 0.45), (x, 0.7)], 0.03, 1)
    p.line([(-0.3, 0.72), (0.4, 0.72)], 0.03, 1)


def m_pa_tulip(p):
    """A Pennsylvania Dutch tulip: three petals on a curling stem, as on fraktur and dower chests."""
    p.line([(0, 1.0), (0, 0.0)], 0.06, 3)
    for sx in (-1, 1):
        p.poly(bez((0, 0.75), (sx * 0.3, 0.5), (sx * 0.75, 0.6), (sx * 0.8, 0.25)) + bez((sx * 0.8, 0.25), (sx * 0.45, 0.3), (sx * 0.2, 0.45), (0, 0.6)), 3)
        p.poly(bez((0, 0.1), (sx * 0.15, -0.2), (sx * 0.65, -0.3), (sx * 0.7, -0.75)) + bez((sx * 0.7, -0.75), (sx * 0.35, -0.6), (sx * 0.2, -0.4), (0, -0.15)), 2)
    p.poly(sym([(0, -0.95), (0.18, -0.5), (0.12, 0.05), (0, 0.12)]), 2)
    p.poly(rrect(-0.32, 0.0, 0.32, 0.14, 0.05), 3)


def m_ship_wheel(p, spokes=8):
    n = int(spokes)
    for k in range(n):
        a = k * TAU / n
        p.line([(0, 0), (0.98 * math.cos(a), 0.98 * math.sin(a))], 0.09, 2)
        p.circle(0.98 * math.cos(a), 0.98 * math.sin(a), 0.07, 2)
    p.ring(0, 0, 0.72, 0.12, 3)
    p.circle(0, 0, 0.2, 3)
    p.circle(0, 0, 0.08, 1)


def m_whale(p):
    body = bez((0.85, 0.0), (0.85, -0.45), (0.1, -0.5), (-0.4, -0.1), (-0.6, 0.05), (-0.75, -0.05), (-0.85, -0.35)) \
        + bez((-0.85, -0.35), (-1.0, -0.15), (-0.95, 0.05), (-0.75, 0.1), (-0.5, 0.2), (0.3, 0.45), (0.85, 0.0))
    p.poly(body, 2)
    p.poly(bez((-0.85, -0.35), (-0.95, -0.55), (-0.75, -0.6), (-0.7, -0.4)) + [(-0.82, -0.3)], 2)
    p.poly(bez((0.85, 0.05), (0.5, 0.3), (0.0, 0.3), (-0.3, 0.2)) + bez((-0.3, 0.2), (0.0, 0.42), (0.5, 0.42), (0.85, 0.05)), 3)
    p.circle(0.55, -0.08, 0.04, 1)
    for x in (0.2, 0.3, 0.4):
        p.line([(x, 0.25), (x + 0.05, 0.35)], 0.02, 1)
    for a in (-0.4, 0, 0.4):
        p.line(bez((0.3, -0.48), (0.3, -0.62), (0.3 + 0.2 * a, -0.7), (0.3 + 0.35 * a, -0.65)), 0.03, 3)


def m_lighthouse(p):
    p.poly([(-0.32, 0.9), (0.32, 0.9), (0.2, -0.5), (-0.2, -0.5)], 0)
    for y0, y1 in [(0.62, 0.9), (0.06, 0.34), (-0.5, -0.22)]:
        x0 = 0.32 - 0.12 * (0.9 - y1) / 1.4
        x1 = 0.32 - 0.12 * (0.9 - y0) / 1.4
        p.poly([(-x1, y0), (x1, y0), (x0, y1), (-x0, y1)], 2)
    p.poly(rrect(-0.26, -0.58, 0.26, -0.48, 0.02), 1)
    p.poly([(-0.15, -0.58), (0.15, -0.58), (0.15, -0.78), (-0.15, -0.78)], 3)
    p.poly([(-0.22, -0.78), (0.22, -0.78), (0, -0.98)], 2)
    for sx in (-1, 1):
        p.poly([(sx * 0.18, -0.72), (sx * 0.95, -0.95), (sx * 0.95, -0.45)], 3)
    p.poly([(-1, 0.9), (1, 0.9), (1, 1.0), (-1, 1.0)], 3)


def m_paisley(p):
    """A paisley teardrop with a curled tip, ringed and filled, as on a bandana."""
    out = bez((0.0, 0.85), (-0.7, 0.85), (-0.75, 0.0), (-0.35, -0.45), (-0.05, -0.8), (0.45, -0.95), (0.5, -0.65)) \
        + bez((0.5, -0.65), (0.55, -0.45), (0.3, -0.45), (0.3, -0.25), (0.6, 0.0), (0.7, 0.85), (0.0, 0.85))
    p.poly(out, 2)
    inner = [(x * 0.62 - 0.05, y * 0.62 + 0.12) for x, y in out]
    p.poly(inner, 3)
    for t in np.linspace(0.05, 0.95, 16):
        x, y = out[int(t * (len(out) - 1))]
        p.circle(x * 1.12 - 0.01, y * 1.1 + 0.02, 0.035, 2)
    p.poly(circ(-0.05, 0.3, 0.12, 30, 0.18), 0)


def m_lone_star(p):
    p.circle(0, 0, 0.98, 3)
    p.ring(0, 0, 0.86, 0.04, 0)
    p.poly(star_pts(5, 0.78, 0.3), 2)
    p.line([(0, -0.78), (0, 0)], 0.02, 1)


def m_boot(p):
    shaft = [(-0.45, -0.95), (0.2, -0.95), (0.25, 0.2)]
    toe = bez((0.25, 0.2), (0.45, 0.32), (0.8, 0.4), (0.95, 0.62), (0.98, 0.75), (0.9, 0.8), (0.75, 0.8))
    p.poly(shaft + toe + [(-0.2, 0.8), (-0.25, 0.95), (-0.45, 0.95), (-0.42, 0.5)], 2)
    p.poly([(-0.45, -0.95), (0.2, -0.95), (0.21, -0.72), (-0.44, -0.72)], 3)
    p.poly([(-0.42, 0.62), (-0.2, 0.8), (-0.25, 0.95), (-0.45, 0.95)], 1)
    p.poly([(-0.2, 0.8), (0.75, 0.8), (0.75, 0.88), (-0.2, 0.88)], 1)
    p.line(bez((-0.12, -0.55), (0.12, -0.35), (-0.18, -0.1), (0.02, 0.15)), 0.03, 3)
    p.line(bez((-0.3, -0.5), (-0.1, -0.3), (-0.36, 0.0), (-0.2, 0.3)), 0.03, 3)
    p.poly(star_pts(5, 0.11, 0.045, x=0.5, y=0.55), 3)


def m_magnolia(p):
    for a in (-2.4, -0.7, 0.9, 2.5):
        p.poly(leaf(0, 0, 0.98 * math.cos(a), 0.98 * math.sin(a), 0.3), 3)
    for k in range(6):
        a = -math.pi / 2 + k * TAU / 6
        p.poly(circ(0.38 * math.cos(a), 0.38 * math.sin(a), 0.45, 40, 0.3, rot=a), 2)
    p.circle(0, 0, 0.2, 3)
    for k in range(10):
        a = k * TAU / 10
        p.circle(0.12 * math.cos(a), 0.12 * math.sin(a), 0.03, 1)


def m_peach(p):
    p.poly(sym(bez((0, -0.6), (0.25, -0.75), (0.85, -0.55), (0.85, 0.05), (0.85, 0.6), (0.35, 0.9), (0, 0.85))), 2)
    p.line(bez((0, -0.6), (-0.2, -0.2), (-0.2, 0.4), (0, 0.85)), 0.03, 1)
    p.poly(leaf(0.0, -0.62, 0.6, -0.95, 0.32), 3)
    p.poly(leaf(0.0, -0.62, -0.4, -0.98, 0.32), 3)


def m_hibiscus(p):
    for k in range(5):
        a = -math.pi / 2 + k * TAU / 5
        p.poly(circ(0.48 * math.cos(a), 0.48 * math.sin(a), 0.52, 40, 0.4, rot=a), 2)
    for k in range(5):
        a = -math.pi / 2 + k * TAU / 5
        p.line([(0, 0), (0.45 * math.cos(a), 0.45 * math.sin(a))], 0.02, 1)
    p.circle(0, 0, 0.18, 3)
    p.line([(0, 0), (0.55, -0.55)], 0.05, 3)
    for k in range(5):
        a = -0.8 + k * 0.15
        p.circle(0.55 + 0.12 * math.cos(a * 4), -0.55 + 0.12 * math.sin(a * 4), 0.05, 3)


def m_monstera(p, seed=5):
    """A split-leaf monstera: a heart-shaped leaf cut by slits and holes."""
    rng = np.random.default_rng(int(seed))
    p.poly(sym(bez((0, -0.75), (0.4, -1.0), (0.98, -0.6), (0.9, 0.05), (0.85, 0.6), (0.4, 0.95), (0, 0.98))), 2)
    for sx in (-1, 1):
        for k in range(5):
            y = -0.55 + 0.32 * k
            ln = 0.4 + 0.2 * rng.random()
            p.poly([(sx * (0.98 - ln), y + 0.02), (sx * 1.05, y - 0.05), (sx * 1.05, y + 0.12), (sx * (0.98 - ln), y + 0.07)], 0)
            if k < 4 and rng.random() < 0.7:
                p.poly(circ(sx * 0.32, y + 0.2, 0.06, 20, 0.1), 0)
    p.line([(0, -0.8), (0, 0.98)], 0.035, 1)
    p.line([(0, 0.98), (0.1, 1.1)], 0.05, 1)


def m_plumeria(p):
    for k in range(5):
        a = -math.pi / 2 + k * TAU / 5
        petal = tf(sym(bez((0, 0), (0.3, -0.15), (0.45, -0.75), (0.0, -0.98))), rot=a + math.pi / 2 + 0.35)
        p.poly(petal, 2)
        p.line(tf([(0.0, 0.0), (0.12, -0.5)], rot=a + math.pi / 2 + 0.35), 0.025, 1)
    p.circle(0, 0, 0.2, 3)


def m_quilt_hawaiian(p, seed=3, folds=8):
    """A Hawaiian quilt design: one piece of cloth folded in eighths and cut, so the shape repeats
    round the middle and mirrors in each wedge (breadfruit, leaves and buds chosen by the seed)."""
    rng = np.random.default_rng(int(seed))
    n = int(folds)
    half = TAU / n / 2
    blobs = []
    for _ in range(3 + rng.integers(3)):
        r = 0.3 + 0.6 * rng.random()
        a = half * rng.random()
        blobs.append((r * math.cos(a), r * math.sin(a), 0.08 + 0.12 * rng.random(), 0.6 + rng.random()))
    stems = [(0.15, 0.0, 0.9 * (0.6 + 0.4 * rng.random()), half * (0.3 + 0.6 * rng.random()))]
    for k in range(n):
        for m in (1, -1):
            rot = k * TAU / n
            for bx, by, br, ar in blobs:
                x, y = bx, by * m
                p.poly(circ(*tf([(x, y)], rot=rot)[0], br, 30, br * ar, rot=rot + math.atan2(y, x)), 2)
            for r0, a0, r1, a1 in stems:
                pts = [(r0 + (r1 - r0) * t, a0 + (a1 - a0) * t * t) for t in np.linspace(0, 1, 16)]
                p.line(tf([(r * math.cos(a * m), r * math.sin(a * m)) for r, a in pts], rot=rot), 0.07, 2)
    p.circle(0, 0, 0.22, 2)
    p.circle(0, 0, 0.1, 0)


# ---- Quilt blocks -------------------------------------------------------------------------------
# Blocks are pieced on a grid of n x n units across the block (-1..1). Each piece is a square,
# a half-square triangle (two triangles split on a diagonal) or a quarter-square triangle (four).

def _u(n, i):
    return -1 + 2 * i / n


def q_sq(p, n, i, j, k, w=1, h=1):
    p.poly([(_u(n, i), _u(n, j)), (_u(n, i + w), _u(n, j)), (_u(n, i + w), _u(n, j + h)), (_u(n, i), _u(n, j + h))], k)


def q_hst(p, n, i, j, k1, k2, diag=0):
    """diag 0 splits on '/': k1 above-left, k2 below-right; diag 1 splits on '\\': k1 above-right."""
    a, b, c, d = (_u(n, i), _u(n, j)), (_u(n, i + 1), _u(n, j)), (_u(n, i + 1), _u(n, j + 1)), (_u(n, i), _u(n, j + 1))
    if diag == 0:
        p.poly([a, b, d], k1)
        p.poly([b, c, d], k2)
    else:
        p.poly([a, b, c], k1)
        p.poly([a, c, d], k2)


def q_qst(p, n, i, j, top, right, bottom, left):
    a, b, c, d = (_u(n, i), _u(n, j)), (_u(n, i + 1), _u(n, j)), (_u(n, i + 1), _u(n, j + 1)), (_u(n, i), _u(n, j + 1))
    m = (_u(n, i + 0.5), _u(n, j + 0.5))
    for pts, k in (([a, b, m], top), ([b, c, m], right), ([c, d, m], bottom), ([d, a, m], left)):
        p.poly(pts, k)


def b_log_cabin(p, rounds=3):
    n = 2 * int(rounds) + 2
    c = n // 2 - 1
    q_sq(p, n, c, c, 3, 2, 2)
    lo, hi = c, c + 2
    for r in range(int(rounds)):
        # Two light logs (ground) on the top and left, two dark (fill A) on the bottom and right.
        q_sq(p, n, lo - 1, lo - 1, 0, hi - lo + 1, 1)
        q_sq(p, n, lo - 1, lo, 0, 1, hi - lo)
        q_sq(p, n, hi, lo - 1, 2, 1, hi - lo + 2)
        q_sq(p, n, lo - 1, hi, 2, hi - lo + 1, 1)
        lo, hi = lo - 1, hi + 1


def b_ohio_star(p):
    for i, j in ((0, 0), (2, 0), (0, 2), (2, 2)):
        q_sq(p, 3, i, j, 0)
    q_sq(p, 3, 1, 1, 3)
    q_qst(p, 3, 1, 0, 0, 2, 3, 2)
    q_qst(p, 3, 2, 1, 2, 0, 2, 3)
    q_qst(p, 3, 1, 2, 3, 2, 0, 2)
    q_qst(p, 3, 0, 1, 2, 3, 2, 0)


def b_sawtooth_star(p):
    n = 4
    for i, j in ((0, 0), (3, 0), (0, 3), (3, 3)):
        q_sq(p, n, i, j, 0)
    q_sq(p, n, 1, 1, 3, 2, 2)
    # Flying geese on each side: the goose (fill A) pointing out, sky (ground) either side.
    for side in range(4):
        q = p.sub(0, 0, 1.0, rot=side * math.pi / 2)
        y0, y1 = -1, -0.5
        q.poly([(-0.5, y1), (0.5, y1), (0, y0)], 2)
        q.poly([(-0.5, y0), (0, y0), (-0.5, y1)], 0)
        q.poly([(0.5, y0), (0, y0), (0.5, y1)], 0)


def b_nine_patch(p):
    for i in range(3):
        for j in range(3):
            q_sq(p, 3, i, j, 3 if (i, j) == (1, 1) else (2 if (i + j) % 2 == 0 else 0))


def b_churn_dash(p):
    q_hst(p, 3, 0, 0, 0, 2, 0)
    q_hst(p, 3, 2, 0, 0, 2, 1)
    q_hst(p, 3, 0, 2, 2, 0, 1)
    q_hst(p, 3, 2, 2, 2, 0, 0)
    for side in range(4):
        q = p.sub(0, 0, 1.0, rot=side * math.pi / 2)
        q.poly([(-1 / 3, -1), (1 / 3, -1), (1 / 3, -2 / 3), (-1 / 3, -2 / 3)], 0)
        q.poly([(-1 / 3, -2 / 3), (1 / 3, -2 / 3), (1 / 3, -1 / 3), (-1 / 3, -1 / 3)], 2)
    q_sq(p, 3, 1, 1, 3)


def b_bear_paw(p):
    n = 7
    for qi, qj in ((0, 0), (4, 0), (0, 4), (4, 4)):
        fx, fy = (qi == 0), (qj == 0)
        # The paw: a 2x2 pad toward the middle, claws on the two outer sides, a corner square.
        pi_, pj = (qi + (1 if fx else 0), qj + (1 if fy else 0))
        q_sq(p, n, pi_, pj, 2, 2, 2)
        ci = qi if fx else qi + 2
        cj = qj if fy else qj + 2
        q_sq(p, n, ci, cj, 0)
        for t in range(2):
            ii = pi_ + t
            q_hst(p, n, ii, cj, 0, 2, 0 if (fx == fy) else 1) if fy else q_hst(p, n, ii, cj, 2, 0, 0 if (fx == fy) else 1)
            jj = pj + t
            q_hst(p, n, ci, jj, 0, 2, 0 if (fx == fy) else 1) if fx else q_hst(p, n, ci, jj, 2, 0, 0 if (fx == fy) else 1)
    q_sq(p, n, 3, 0, 3, 1, 7)
    q_sq(p, n, 0, 3, 3, 7, 1)
    q_sq(p, n, 3, 3, 2)


def b_pinwheel(p):
    q_hst(p, 2, 0, 0, 0, 2, 1)
    q_hst(p, 2, 1, 0, 2, 0, 0)
    q_hst(p, 2, 1, 1, 0, 2, 1)
    q_hst(p, 2, 0, 1, 2, 0, 0)
    for i in range(2):
        for j in range(2):
            pass


def b_broken_dishes(p):
    for i in range(2):
        for j in range(2):
            q_hst(p, 2, i, j, 2 if (i + j) % 2 else 3, 0, (i + j) % 2)


def b_hourglass(p):
    q_qst(p, 1, 0, 0, 2, 0, 2, 0)


def b_flying_geese(p, geese=4):
    n = int(geese)
    for k in range(n):
        y0, y1 = -1 + 2 * k / n, -1 + 2 * (k + 1) / n
        p.poly([(-1, y1), (1, y1), (0, y0)], 2 if k % 2 == 0 else 3)
        p.poly([(-1, y0), (0, y0), (-1, y1)], 0)
        p.poly([(1, y0), (0, y0), (1, y1)], 0)


def b_rail_fence(p):
    for k in range(3):
        x0 = -1 + 2 * k / 3
        p.poly([(x0, -1), (x0 + 2 / 3, -1), (x0 + 2 / 3, 1), (x0, 1)], (2, 0, 3)[k])


def b_drunkards_unit(p, a=2, b=0):
    p.poly([(-1, -1), (1, -1), (1, 1), (-1, 1)], b)
    p.poly([(-1, -1)] + arc(-1, -1, 1.25, 0, math.pi / 2, 24), a)


def b_dresden(p, blades=16):
    n = int(blades)
    p.poly([(-1, -1), (1, -1), (1, 1), (-1, 1)], 0)
    for k in range(n):
        a0, a1 = k * TAU / n, (k + 1) * TAU / n
        am = (a0 + a1) / 2
        tip = arc(0.78 * math.cos(am), 0.78 * math.sin(am), 0.78 * math.sin(math.pi / n), am - math.pi / 2, am + math.pi / 2, 12)
        p.poly([(0.25 * math.cos(a0), 0.25 * math.sin(a0)), (0.78 * math.cos(a0), 0.78 * math.sin(a0))] + tip + [(0.78 * math.cos(a1), 0.78 * math.sin(a1)), (0.25 * math.cos(a1), 0.25 * math.sin(a1))], 2 if k % 2 else 3)
    p.circle(0, 0, 0.27, 0)
    p.circle(0, 0, 0.18, 3)


def b_lemoyne_star(p, rows=3):
    """An eight-pointed star of diamonds (LeMoyne or Lone Star), each point pieced in rows of
    small diamonds that ring out from the middle in colour."""
    r = int(rows)
    L = 0.98 / r
    a45 = math.pi / 4
    for k in range(8):
        a = k * a45 - math.pi / 2
        u = (math.cos(a), math.sin(a))
        v = (math.cos(a + a45), math.sin(a + a45))
        for i in range(r):
            for j in range(r):
                o = (u[0] * i * L * 0.72 + v[0] * j * L * 0.72, u[1] * i * L * 0.72 + v[1] * j * L * 0.72)
                q = [o, (o[0] + u[0] * L * 0.72, o[1] + u[1] * L * 0.72), (o[0] + (u[0] + v[0]) * L * 0.72, o[1] + (u[1] + v[1]) * L * 0.72), (o[0] + v[0] * L * 0.72, o[1] + v[1] * L * 0.72)]
                p.poly(q, (2, 3, 0)[(i + j) % 3] if r > 1 else (2 if k % 2 else 3))


def b_center_diamond(p):
    """The Amish Center Diamond: a wide border with corner blocks round a field, a diamond set in
    it, and a square in the diamond."""
    p.poly([(-1, -1), (1, -1), (1, 1), (-1, 1)], 3)
    for sx in (-1, 1):
        for sy in (-1, 1):
            p.poly([(sx * 1, sy * 1), (sx * 0.74, sy * 1), (sx * 0.74, sy * 0.74), (sx * 1, sy * 0.74)], 2)
    p.poly([(-0.74, -0.74), (0.74, -0.74), (0.74, 0.74), (-0.74, 0.74)], 2)
    p.poly([(-0.66, -0.66), (0.66, -0.66), (0.66, 0.66), (-0.66, 0.66)], 0)
    p.poly([(0, -0.62), (0.62, 0), (0, 0.62), (-0.62, 0)], 3)
    p.poly([(-0.25, -0.25), (0.25, -0.25), (0.25, 0.25), (-0.25, 0.25)], 2)
    p.poly([(0, -0.16), (0.16, 0), (0, 0.16), (-0.16, 0)], 0)


def quilt(block, k=2, turns=None, line=3, **kw):
    """Blocks set side by side across a seamless cell, k x k; turns gives each block's quarter
    turns (a function of its column and row), for the settings that make Log Cabin and Drunkard's
    Path patterns."""
    p = Pen(N, N, True, True)
    p.seams = 0.012
    k = int(k)
    for i in range(k):
        for j in range(k):
            t = turns(i, j) if turns else 0
            p.at((i + 0.5) / k * N, (j + 0.5) / k * N, N / k / 2, t * math.pi / 2)
            block(p, **kw)
    return outline(p.array(), line, True, True)


LOG_SETTINGS = {
    0: lambda i, j: 0,                                   # straight furrows
    1: lambda i, j: [[0, 1], [3, 2]][j % 2][i % 2],      # barn raising (diamonds round a centre)
    2: lambda i, j: 2 * ((i + j) % 2),                   # light and dark
    3: lambda i, j: (i + j) % 4,                          # streak of lightning
}
DRUNK_SETTINGS = {
    0: lambda i, j: [[0, 1, 0, 1], [3, 2, 3, 2], [0, 1, 0, 1], [3, 2, 3, 2]][j % 4][i % 4],
    1: lambda i, j: [[0, 1, 2, 3], [3, 2, 1, 0], [2, 3, 0, 1], [1, 0, 3, 2]][j % 4][i % 4],
    2: lambda i, j: (i + j) % 4,
}


def drunkards_path(setting=0):
    p = Pen(N, N, True, True)
    p.seams = 0.012
    k = 4
    f = DRUNK_SETTINGS[int(setting)]
    for i in range(k):
        for j in range(k):
            p.at((i + 0.5) / k * N, (j + 0.5) / k * N, N / k / 2, f(i, j) * math.pi / 2)
            b_drunkards_unit(p, *((2, 0) if (i + j) % 2 == 0 else (0, 2)))
    return outline(p.array(), 3, True, True)


def double_wedding_ring(segs=5):
    """Rings pieced from small arcs, each overlapping its neighbours, with a square where they
    cross."""
    p = Pen(N, N, True, True)
    p.at(0, 0, N)
    n = int(segs) * 4
    R, w = 0.3, 0.07
    for cx, cy in ((0.0, 0.0), (0.5, 0.5), (0.5, 0.0), (0.0, 0.5)):
        for s in range(n):
            t0, t1 = s * TAU / n, (s + 1) * TAU / n
            p.poly(arc(cx, cy, R, t0, t1, 6) + list(reversed(arc(cx, cy, R - w, t0, t1, 6))), 2 if s % 2 else 3)
    c = math.acos(0.25 / (R - w / 2))
    for cx, cy in ((0.0, 0.0), (0.5, 0.5), (0.5, 0.0), (0.0, 0.5)):
        for q in range(4):
            for sgn in (1, -1):
                a = q * math.pi / 2 + sgn * (math.pi / 2 - c)
                x, y = cx + (R - w / 2) * math.cos(a), cy + (R - w / 2) * math.sin(a)
                p.poly(circ(x, y, w * 0.62, 4, rot=math.pi / 4), 0)
    return outline(p.array(), 3, True, True)


def flower_garden():
    """Grandmother's Flower Garden: rosettes of seven hexagons (a centre and six petals) set in a
    path one hexagon wide."""
    C, R = 13, 26  # columns and rows of hexagons in one period
    W = N
    H = round(N * math.sqrt(3))
    p = Pen(W, H, True, True)
    p.at(0, 0, W)
    dx = 1 / C
    r = dx / math.sqrt(3)
    dy = 1.5 * r
    inv = lambda q, rr: ((4 * q + rr) / 13, (-q + 3 * rr) / 13)
    for j in range(R):
        for i in range(C):
            q, rr = i - (j - (j & 1)) // 2, j
            u, v = inv(q, rr)
            best = 9
            for uu in (math.floor(u), math.floor(u) + 1):
                for vv in (math.floor(v), math.floor(v) + 1):
                    cq, cr = 3 * uu - vv, uu + 4 * vv
                    dq, dr = q - cq, rr - cr
                    best = min(best, max(abs(dq), abs(dr), abs(dq + dr)))
            k = 3 if best == 0 else (2 if best == 1 else 0)
            x, y = (i + 0.5 * (j & 1)) * dx, j * dy
            p.poly([(x + r * math.cos(math.pi / 6 + m * math.pi / 3), y + r * math.sin(math.pi / 6 + m * math.pi / 3)) for m in range(6)], k)
    return outline(p.array(), 3, True, True)


def sunshine_shadow(k=12):
    """Amish Sunshine and Shadow: small squares in rings of colour round each centre."""
    out = np.zeros((N, N), np.uint8)
    k = int(k)
    s = N // k
    for i in range(k):
        for j in range(k):
            d = abs(i - k // 2 + 0.5) + abs(j - k // 2 + 0.5)
            out[j * s:(j + 1) * s, i * s:(i + 1) * s] = (2, 3, 0)[int(d) % 3]
    out = np.asarray(Image.fromarray(out).resize((N, N), Image.NEAREST))
    return outline(out, 3, True, True)


def amish_bars(bars=7):
    out = np.zeros((N, N), np.uint8)
    b = int(bars)
    for i in range(b):
        out[:, i * N // b:(i + 1) * N // b] = 2 if i % 2 == 0 else 3
    return outline(out, 3, True, True)


# ---- Fair Isle and Nordic knits (charts) ----------------------------------------------------------

CHART_REINDEER = [
    "....................",
    "..............x.x...",
    "...............x....",
    "..............xxx...",
    "..............xx....",
    "..xxxxxxxxxxxxx.....",
    ".xxxxxxxxxxxxxx.....",
    "..xxxxxxxxxxx.......",
    "..x.x......x.x......",
    "..x.x......x.x......",
    "....................",
]
CHART_OXO = [
    "o.......o.......",
    ".o.....o.o.....o",
    "..o.xx...xx...o.",
    "...xx.x.x.xx.o..",
    "..xx...x...xx...",
    "...xx.x.x.xx.o..",
    "..o.xx...xx...o.",
    ".o.....o.o.....o",
]
CHART_PEERIE = [
    "x.x.x.x.",
    ".o...o..",
    "ooo.ooo.",
    ".o...o..",
    "x.x.x.x.",
]
CHART_STAR = [
    "................",
    ".......x........",
    "...x...x...x....",
    "....x..x..x.....",
    ".....xxxxx......",
    "..xxxxx.xxxxx...",
    ".....xxxxx......",
    "....x..x..x.....",
    "...x...x...x....",
    ".......x........",
    "................",
    "..o.o.o.o.o.o.o.",
    "................",
    "..o.o.o.o.o.o.o.",
    "................",
    "................",
]
CHART_TREES = [
    "......x.......",
    ".....xxx......",
    "....xxxxx.....",
    "......x.......",
    "....xxxxx.....",
    "...xxxxxxx....",
    "......x.......",
    "..xxxxxxxxx...",
    "......o.......",
    "..............",
]
CHART_HEARTS = [
    "..........",
    "..xx.xx...",
    ".xxxxxxx..",
    ".xxxxxxx..",
    "..xxxxx...",
    "...xxx....",
    "....x.....",
    "..........",
]


def knit_band(chart, rules=True):
    rows = list(chart)
    if rules:
        w = len(rows[0])
        rows = ["o" * w, "." * w] + rows + ["." * w, "o" * w]
    return knit(pixels(rows))


def knit_cell(chart, reps=2):
    """A chart repeated reps times across and down, so the stitches stay a sensible size."""
    a = np.tile(pixels(chart), (reps, reps))
    return knit(a)


# ---- Catalogue -------------------------------------------------------------------------------------
# Families: one per holiday and per region, all starting "US" so they sort and search together.

XMAS, WINTER, HALLO, FALL = "US Holiday: Christmas", "US Season: Winter", "US Holiday: Halloween", "US Holiday: Thanksgiving & Autumn"
JULY, VAL, NYE, MARDI = "US Holiday: Patriotic Days", "US Holiday: Valentine's Day", "US Holiday: New Year's", "US Holiday: Mardi Gras"
PADDY, EASTER, FIESTA = "US Holiday: St Patrick's Day", "US Holiday: Easter & Spring", "US Holiday: Cinco de Mayo & Dia de Muertos"
HANUK, KWANZ, LUNAR = "US Holiday: Hanukkah", "US Holiday: Kwanzaa & Juneteenth", "US Holiday: Lunar New Year"
SUMMER, SCHOOL = "US Season: Summer & Beach", "US Season: Back to School"
QUILT, PADUTCH, NENG, WEST = "US Quilt Blocks", "US Region: Pennsylvania Dutch", "US Region: New England", "US Region: Western & Texas"
SW, PNW, GULF, SOUTH = "US Region: Southwest", "US Region: Pacific Northwest", "US Region: Gulf & Florida", "US Region: The South"
HAWAII, PLAINS, KNIT = "US Region: Hawaii", "US Region: Midwest & Plains", "US Knits: Fair Isle & Nordic"

SEED = ("seed", "Seed", 1, 999, 1)
TOSS = [SEED, ("n", "Motifs", 3, 30, 1), ("size", "Size", 0.05, 0.3, 0.005)]
GRID = [("k", "Across", 1, 8, 1), ("size", "Size", 0.2, 0.95, 0.01)]
BAND = [("count", "Repeats", 1, 8, 1), ("size", "Size", 0.4, 1.0, 0.01)]

STAMP_SPECS, CELL_SPECS, BAND_SPECS = [], [], []


def _motif_params(fn):
    import inspect
    return {k: v.default for k, v in inspect.signature(fn).parameters.items() if k != "p"}


def add_stamp(key, name, family, motif, params=(), line=9, seams=0.0, **fixed):
    d = {**_motif_params(motif), **fixed}

    def fn(**kw):
        return stamp(lambda p: motif(p, **{**d, **kw}), line=line, seams=seams)
    STAMP_SPECS.append(G.spec("us_" + key, fn, name, family, False, params, **{n: d[n] for n, *_ in params}))


def add_toss(key, name, family, motifs, n=9, size=0.13, turn=0.5, seed=1):
    def fn(seed=seed, n=n, size=size):
        return toss(motifs, seed, n, size, turn)
    CELL_SPECS.append(G.spec("us_" + key, fn, name, family, False, TOSS, seed=seed, n=n, size=size))


def add_grid(key, name, family, motifs, k=3, size=0.62, drop=True, turn=0.0, under=None):
    def fn(k=k, size=size):
        return grid(motifs, k, size, drop, turn, under=under)
    CELL_SPECS.append(G.spec("us_" + key, fn, name, family, False, GRID, k=k, size=size))


def add_band(key, name, family, motifs, count=3, size=0.82, aspect=0.32, rules=0.06, under=None, flip_alt=False):
    def fn(count=count, size=size):
        return band(motifs, count, aspect, size, rules, under=under, flip_alt=flip_alt)
    BAND_SPECS.append(G.spec("us_" + key, fn, name, family, False, BAND, count=count, size=size))


def add_cell(key, name, family, fn, params=(), geom=True, **defaults):
    CELL_SPECS.append(G.spec("us_" + key, fn, name, family, geom, params, **defaults))


def add_band_fn(key, name, family, fn, params=(), geom=True, **defaults):
    BAND_SPECS.append(G.spec("us_" + key, fn, name, family, geom, params, **defaults))


def with_(motif, **kw):
    return lambda p: motif(p, **kw)


def flakes(seeds):
    return [with_(m_snowflake, seed=s) for s in seeds]


# Underlays for cells and bands.
def stripes_under(k=8, idx=3, width=0.5, slant=0.0):
    def under(p, *_):
        h = p.h
        for i in range(int(k)):
            x0 = i / k * p.w
            q = [(x0, 0), (x0 + width / k * p.w, 0), (x0 + width / k * p.w + slant * h, h), (x0 + slant * h, h)]
            for dx in (-p.w, 0, p.w):
                p.d.polygon([(x + dx, y) for x, y in q], fill=idx)
    return under


def vine_under(idx=3, waves=2, amp=0.22, width=0.025):
    def under(p, H):
        pts = [(x, H / 2 + amp * H * math.sin(TAU * waves * x / p.w)) for x in np.linspace(0, p.w, 200)]
        for dx in (-p.w, 0, p.w):
            p.d.line([(x + dx, y) for x, y in pts], fill=idx, width=max(2, round(width * H)))
    return under


def swag_under(idx=2, swags=3, depth=0.55, width=0.12):
    """Bunting swags hung between points along the top of a band."""
    def under(p, H):
        sw = p.w / swags
        for s in range(int(swags)):
            x0 = s * sw
            top = [(x0 + sw * t, H * 0.08 + depth * H * math.sin(math.pi * t)) for t in np.linspace(0, 1, 30)]
            bot = [(x, y + width * H * (0.3 + 0.7 * math.sin(math.pi * (x - x0) / sw))) for x, y in reversed(top)]
            for dx in (-p.w, 0, p.w):
                p.d.polygon([(x + dx, y) for x, y in top + bot], fill=idx)
    return under


def string_under(idx=1, sag=0.15, width=0.02):
    def under(p, H):
        pts = [(x, H * 0.12 + sag * H * math.sin(math.pi * (x / p.w))) for x in np.linspace(0, p.w, 100)]
        for dx in (-p.w, 0, p.w):
            p.d.line([(x + dx, y) for x, y in pts], fill=idx, width=max(2, round(width * H)))
    return under


def _bunting_band(count=3, size=0.9):
    """Swagged bunting: striped half-swags along a rail, a star rosette at each hanging point."""
    H = round(N * 0.34)
    p = Pen(N, H, True, False)
    c = int(count)
    sw = N / c
    for s in range(c):
        x0 = s * sw
        for b, k in enumerate((2, 0, 3)):
            d0, d1 = 0.15 + 0.22 * b, 0.15 + 0.22 * (b + 1)
            top = [(x0 + sw * t, H * (0.06 + d0 * size * math.sin(math.pi * t) ** 0.8)) for t in np.linspace(0, 1, 40)]
            bot = [(x0 + sw * t, H * (0.06 + d1 * size * math.sin(math.pi * t) ** 0.8)) for t in np.linspace(1, 0, 40)]
            for dx in (-N, 0, N):
                p.d.polygon([(x + dx, y) for x, y in top + bot], fill=k)
        p.at(x0, H * 0.12, H * 0.13)
        p.circle(0, 0, 1.0, 3)
        p.poly(star_pts(5, 0.8, 0.33), 0)
    out = p.array()
    out[: max(2, round(H * 0.04))] = 1
    return outline(out, 5, True, False)


def _stars_stripes(stars=5, stripes=6):
    """Stars on a blue field, stripes below, for a whole cell."""
    out = np.zeros((N, N), np.uint8)
    k = int(stripes)
    for i in range(k):
        if i % 2 == 0:
            out[N // 2 + i * (N // 2) // k: N // 2 + (i + 1) * (N // 2) // k] = 2
    out[: N // 2] = 3
    p = Pen(N, N, True, True)
    p.im = Image.fromarray(out)
    p.d = ImageDraw.Draw(p.im)
    n = int(stars)
    for j in range(2):
        for i in range(n):
            p.at((i + 0.5 + 0.5 * j) / n * N, (j + 0.5) / 2 * N / 2, N / n * 0.3)
            p.poly(star_pts(5, 1.0, 0.4), 0)
    return outline(p.array(), 3, True, True)


def _buffalo_check(k=4):
    """Buffalo check: two colours woven in big blocks; where both cross, the darkest shows."""
    out = np.zeros((N, N), np.uint8)
    s = N // (2 * int(k))
    for i in range(2 * int(k)):
        for j in range(2 * int(k)):
            a, b = i % 2 == 0, j % 2 == 0
            out[j * s:(j + 1) * s, i * s:(i + 1) * s] = 1 if (a and b) else (2 if (a or b) else 0)
    return np.asarray(Image.fromarray(out).resize((N, N), Image.NEAREST))


def _seersucker(k=6, pucker=0.25):
    """Seersucker: stripes whose edges ripple where the puckered threads draw the cloth up."""
    y, x = np.mgrid[0:N, 0:N]
    u = x / N * int(k) + pucker * 0.15 * np.sin(y / N * TAU * 24)
    out = np.where((u % 1) < 0.45, 2, 0).astype(np.uint8)
    return out


def _stripes(seq, k=6):
    """Horizontal stripes: seq gives the colour of each part of one repeat, k repeats down."""
    rows = np.array([seq[int(v * len(seq)) % len(seq)] for v in ((np.arange(N) / N * int(k)) % 1)], np.uint8)
    return np.repeat(rows[:, None], N, 1)


def _cowhide(seed=5, n=9):
    x, y = G.grid()
    v = G.periodic_noise(x, y, 3, int(seed)) + 0.5 * G.periodic_noise(x, y, 7, int(seed) + 1)
    out = np.where(v > np.percentile(v, 64), 2, 0).astype(np.uint8)
    return outline(out, 3, True, True)


def _notebook(lines=16):
    out = np.zeros((N, N), np.uint8)
    for i in range(int(lines)):
        y = int((i + 0.5) * N / lines)
        out[y - 2:y + 2] = 3
    out[:, int(N * 0.12): int(N * 0.12) + 4] = 2
    return out


def _confetti(seed=8, n=60):
    rng = np.random.default_rng(int(seed))
    p = Pen(N, N, True, True)
    p.at(0, 0, N)
    for (x, y) in _sites(n, seed, 2):
        k = (2, 3, 1)[rng.integers(3)]
        a = rng.random() * TAU
        kind = rng.integers(3)
        if kind == 0:
            p.poly(circ(x, y, 0.018, 4, 0.008, rot=a), k)
        elif kind == 1:
            p.circle(x, y, 0.011, k)
        else:
            pts = [(x + 0.035 * t * math.cos(a), y + 0.035 * t * math.sin(a) + 0.008 * math.sin(t * 9)) for t in np.linspace(-1, 1, 12)]
            p.line(pts, 0.005, k)
    return p.array()


def _harlequin(k=4, dots=1):
    x, y = G.grid()
    u, v = (x * int(k)) % 1 - 0.5, (y * int(k)) % 1 - 0.5
    d = np.abs(u) + np.abs(v)
    i, j = np.floor(x * int(k)), np.floor(y * int(k))
    out = np.where(d < 0.5, np.where((i + j) % 2 == 0, 2, 3), 0).astype(np.uint8)
    if dots:
        out[np.hypot(u, v) < 0.06] = 1
    return outline(out, 3, True, True)


def _candy_stripes(k=6):
    x, y = G.grid()
    t = ((x + y) * int(k)) % 1
    return np.where(t < 0.4, 2, np.where((t > 0.5) & (t < 0.6), 3, 0)).astype(np.uint8)


def _beads_band(count=14):
    H = round(N * 0.22)
    p = Pen(N, H, True, False)
    p.at(0, 0, N)
    pts = [(x, 0.11 + 0.06 * math.sin(TAU * x * 2)) for x in np.linspace(0, 1, int(count) * 2 + 1)][:-1]
    for i, (x, y) in enumerate(pts):
        p.circle(x, y * H / N, 0.024, (2, 3)[i % 2])
    return outline(p.array(), 3, True, False)


def _rope_band(twists=8):
    """A twisted rope border: slanted strands one after another."""
    H = round(N * 0.12)
    p = Pen(N, H, True, False)
    p.at(0, 0, N)
    h = H / N
    n = int(twists) * 2
    for i in range(n):
        x = i / n
        p.poly([(x, h * 0.9), (x + 0.5 / n, h * 0.9), (x + 1.5 / n, h * 0.1), (x + 1.0 / n, h * 0.1)], 2 if i % 2 else 3)
    out = p.array()
    out[:2] = 0
    out[-2:] = 0
    return outline(out, 3, True, False)


def _signal_flags(count=6):
    """Maritime signal flags on a halyard: crosses, halves, squares and borders."""
    H = round(N * 0.3)
    p = Pen(N, H, True, False)
    c = int(count)
    w = N / c
    for i in range(c):
        p.at((i + 0.5) * w, H * 0.55, min(w, H) * 0.36)
        kind = i % 6
        p.poly([(-1, -1), (1, -1), (1, 1), (-1, 1)], 2 if kind % 2 == 0 else 3)
        if kind == 0:
            p.poly([(-1, -0.25), (1, -0.25), (1, 0.25), (-1, 0.25)], 0)
            p.poly([(-0.25, -1), (0.25, -1), (0.25, 1), (-0.25, 1)], 0)
        elif kind == 1:
            p.poly([(-1, -1), (0, -1), (0, 1), (-1, 1)], 0)
        elif kind == 2:
            p.poly([(-0.5, -0.5), (0.5, -0.5), (0.5, 0.5), (-0.5, 0.5)], 0)
        elif kind == 3:
            p.poly([(-1, -1), (1, 1), (1, 0.6), (-0.6, -1)], 0)
            p.poly([(1, -1), (-1, 1), (-1, 0.6), (0.6, -1)], 0)
        elif kind == 4:
            p.poly([(-1, -1), (1, -1), (1, 0), (-1, 0)], 0)
        else:
            p.circle(0, 0, 0.45, 0)
    out = p.array()
    r = max(2, round(H * 0.03))
    out[round(H * 0.12): round(H * 0.12) + r] = 1
    return outline(out, 5, True, False)


def _barbed_wire(barbs=4):
    H = round(N * 0.14)
    p = Pen(N, H, True, False)
    p.at(0, 0, N)
    h = H / N
    for s in (0, 1):
        pts = [(x, h / 2 + h * 0.12 * math.sin(TAU * (x * 12) + s * math.pi)) for x in np.linspace(0, 1, 300)]
        p.line(pts, 0.004, 1)
    for i in range(int(barbs)):
        x = (i + 0.5) / barbs
        p.line([(x - 0.02, h * 0.15), (x + 0.02, h * 0.85)], 0.004, 1)
        p.line([(x + 0.02, h * 0.15), (x - 0.02, h * 0.85)], 0.004, 1)
    return p.array()


def _ironwork(count=3):
    """A cast-iron balcony rail, as in New Orleans: S-scrolls between uprights, a rail above and
    below."""
    H = round(N * 0.42)
    p = Pen(N, H, True, False)
    c = int(count)
    for i in range(c):
        p.at((i + 0.5) / c * N, H / 2, min(N / c, H) / 2 * 0.9)
        for sx in (-1, 1):
            p.line(bez((0, 0.0), (sx * 0.1, -0.6), (sx * 0.7, -0.75), (sx * 0.75, -0.3), (sx * 0.78, 0.05), (sx * 0.45, 0.1), (sx * 0.42, -0.15)), 0.05, 2)
            p.line(bez((0, 0.0), (sx * 0.1, 0.6), (sx * 0.7, 0.75), (sx * 0.75, 0.3), (sx * 0.78, -0.05), (sx * 0.45, -0.1), (sx * 0.42, 0.15)), 0.05, 2)
        p.poly(heart(0, -0.05, 0.22), 3)
        p.line([(-1.08, -1.0), (-1.08, 1.0)], 0.06, 2)
    out = p.array()
    r = max(3, round(H * 0.07))
    out[:r] = 2
    out[-r:] = 2
    return outline(out, 5, True, False)


def _mountains(seed=3, peaks=4):
    H = round(N * 0.35)
    p = Pen(N, H, True, False)
    p.at(0, 0, N)
    h = H / N
    rng = np.random.default_rng(int(seed))
    n = int(peaks)
    pts = []
    for i in range(n):
        x = i / n
        pts += [(x, h * 0.95), (x + 0.5 / n, h * (0.12 + 0.25 * rng.random()))]
    pts += [(1.0, h * 0.95)]
    p.poly(pts + [(1.0, h), (0.0, h)], 3)
    for i in range(n):
        x = (i + 0.5) / n
        p.poly([(x - 0.04, h * 0.32), (x, pts[2 * i + 1][1]), (x + 0.04, h * 0.32), (x + 0.015, h * 0.28), (x - 0.01, h * 0.34)], 0)
    for i in range(n * 3):
        x = (i + 0.3) / (n * 3)
        p.poly([(x, h * 0.55), (x + 0.025, h * 0.98), (x - 0.025, h * 0.98)], 2)
    return outline(p.array(), 4, True, False)


def _papel_band(count=5):
    H = round(N * 0.38)
    p = Pen(N, H, True, False)
    c = int(count)
    for i in range(c):
        p.at((i + 0.5) / c * N, H * 0.52, min(N / c, H) / 2 * 0.9)
        m_papel_picado(p, seed=i + 1)
    out = p.array()
    # Alternate flag colours along the string.
    w = N // c
    for i in range(1, c, 2):
        part = out[:, i * w:(i + 1) * w]
        part[part == 2] = 3
    return outline(out, 5, True, False)


def _wave_band(waves=6):
    H = round(N * 0.16)
    y, x = np.mgrid[0:H, 0:N]
    t = (x / N * int(waves)) % 1
    crest = H * (0.55 - 0.35 * np.sin(math.pi * t) ** 2 * (1 - t))
    out = np.where(y > crest, 2, 0).astype(np.uint8)
    out[y > H * 0.82] = 3
    return outline(out, 3, True, False)


def _ruler(marks=40):
    H = round(N * 0.12)
    out = np.full((H, N), 2, np.uint8)
    for i in range(int(marks)):
        x = int(i * N / marks)
        ln = 0.6 if i % 10 == 0 else (0.42 if i % 5 == 0 else 0.25)
        out[: int(H * ln), x: x + 3] = 1
    return out


def _fan_bunting_cell():
    return grid([m_bunting_fan], 2, 0.85, drop=True)


def _hex_signs(k=2, size=0.86):
    return grid([with_(m_hex_sign, seed=1), with_(m_hex_sign, petals=6, seed=2), with_(m_hex_sign, petals=12, seed=3)], k, size, drop=False)


# Christmas and winter
add_stamp("snowflake", "Snowflake", XMAS, m_snowflake, [SEED, ("arms", "Arms", 4, 12, 1), ("branches", "Branches", 1, 5, 1), ("fat", "Thickness", 0.5, 2.0, 0.05)], line=7)
for k, nm, mf in [("xmas_tree", "Christmas Tree", m_tree), ("bauble", "Bauble", m_bauble), ("candy_cane", "Candy Cane", m_candy_cane),
                  ("holly", "Holly and Berries", m_holly), ("poinsettia", "Poinsettia", m_poinsettia), ("gingerbread", "Gingerbread Man", m_gingerbread),
                  ("stocking", "Stocking", m_stocking), ("bell", "Christmas Bell", m_bell), ("wreath", "Wreath", m_wreath), ("gift", "Gift Box", m_gift)]:
    add_stamp(k, nm, XMAS, mf)
add_stamp("xmas_star", "Christmas Star", XMAS, m_star, [("points", "Points", 4, 12, 1), ("inner", "Inner", 0.2, 0.8, 0.01)], points=8, inner=0.45)
add_toss("snowfall", "Snowfall", XMAS, flakes([3, 7, 11, 19, 23, 31]), n=14, size=0.1, turn=0.3)
add_toss("ornaments", "Ornaments", XMAS, [m_bauble, m_bell, with_(m_star, points=8, inner=0.45), m_gift], n=10, size=0.11, turn=0.3)
add_toss("xmas_toss", "Christmas Toss", XMAS, [m_tree, m_holly, m_candy_cane, m_gingerbread, m_stocking, m_poinsettia], n=12, size=0.1, turn=0.35)
add_toss("holly_berries", "Holly Sprigs", XMAS, [m_holly], n=10, size=0.12, turn=0.8)
add_grid("tree_rows", "Tree Rows", XMAS, [m_tree, m_pine], k=4, size=0.75)
add_grid("poinsettia_grid", "Poinsettia Half-Drop", XMAS, [m_poinsettia], k=3, size=0.8)
add_cell("candy_stripe", "Candy Stripe", XMAS, _candy_stripes, [("k", "Stripes", 2, 16, 1)], k=6)
add_cell("buffalo_check", "Buffalo Check", XMAS, _buffalo_check, [("k", "Checks", 1, 12, 1)], k=4)
add_band("holly_garland", "Holly Garland", XMAS, [m_holly], count=4, under=vine_under(3, 2))
add_band("ornament_string", "Ornament String", XMAS, [m_bauble, with_(m_star, points=8, inner=0.45)], count=6, size=0.6, under=string_under(1, 0.1), rules=0)
add_band("candy_cane_border", "Candy Cane Border", XMAS, [m_candy_cane], count=6, size=0.9, flip_alt=True)
add_band("tree_border", "Tree Border", XMAS, [m_tree, m_gift], count=6, size=0.85)
add_stamp("snowman", "Snowman", WINTER, m_snowman)
add_stamp("mitten", "Mitten", WINTER, m_mitten)
add_stamp("pine", "Pine Tree", WINTER, m_pine)
add_stamp("cocoa", "Hot Cocoa", WINTER, m_cocoa)
add_toss("mittens_snow", "Mittens and Snow", WINTER, [m_mitten] + flakes([5, 9]), n=10, size=0.11)
add_toss("snowmen", "Snowmen", WINTER, [m_snowman] + flakes([13, 17]), n=9, size=0.12, turn=0.2)
add_band("pine_border", "Pine Border", WINTER, [m_pine], count=7, size=0.9)
add_band("snowflake_border", "Snowflake Border", WINTER, flakes([3, 11, 23]), count=5, size=0.85)

# Halloween
for k, nm, mf in [("jack_o_lantern", "Jack-o'-Lantern", m_pumpkin), ("bat", "Bat", m_bat), ("spider", "Spider", m_spider), ("ghost", "Ghost", m_ghost),
                  ("skull", "Skull", m_skull), ("witch_hat", "Witch's Hat", m_witch_hat), ("black_cat", "Black Cat", m_cat), ("moon_bats", "Moon and Bats", m_moon),
                  ("candy_corn", "Candy Corn", m_candy_corn), ("haunted_house", "Haunted House", m_haunted_house), ("tombstone", "Tombstone", m_tombstone), ("owl", "Owl", m_owl)]:
    add_stamp(k, nm, HALLO, mf)
add_stamp("web", "Spider Web", HALLO, m_web, [("spokes", "Spokes", 5, 16, 1), ("rings", "Rings", 2, 10, 1)], line=5)
add_toss("pumpkin_patch", "Pumpkin Patch", HALLO, [m_pumpkin, with_(m_pumpkin, face=0)], n=9, size=0.13, turn=0.3)
add_toss("bats", "Flying Bats", HALLO, [m_bat], n=12, size=0.1, turn=0.6)
add_toss("halloween_toss", "Halloween Toss", HALLO, [m_pumpkin, m_bat, m_ghost, m_candy_corn, m_skull, m_witch_hat, m_cat, m_spider], n=14, size=0.1, turn=0.4)
add_toss("ghosts", "Ghosts", HALLO, [m_ghost], n=10, size=0.11, turn=0.4)
add_grid("candy_corn_rows", "Candy Corn Rows", HALLO, [m_candy_corn], k=5, size=0.7, turn=0.3)
add_grid("webs", "Webs", HALLO, [m_web], k=2, size=1.0, drop=True)
add_cell("witch_stripes", "Witch Stripes", HALLO, lambda k=6: _stripes((2, 2, 0, 3, 0), k), [("k", "Stripes", 2, 16, 1)], k=6)
add_band("pumpkin_vine", "Pumpkin Vine", HALLO, [m_pumpkin, with_(m_pumpkin, face=0)], count=4, under=vine_under(3, 2, 0.3))
add_band("bat_garland", "Bat Garland", HALLO, [m_bat], count=5, size=0.8, under=string_under(1, 0.25), rules=0)
add_band("haunted_row", "Haunted Row", HALLO, [m_haunted_house, m_tombstone, m_moon], count=3, size=0.95)
add_band("candy_corn_border", "Candy Corn Border", HALLO, [m_candy_corn], count=9, size=0.85, flip_alt=True)

# Thanksgiving and autumn
for k, nm, mf in [("maple_leaf", "Maple Leaf", m_maple), ("oak_leaf", "Oak Leaf", m_oak), ("acorn", "Acorn", m_acorn), ("wheat", "Wheat Ear", m_wheat),
                  ("turkey", "Turkey", m_turkey), ("cornucopia", "Cornucopia", m_cornucopia), ("pumpkin", "Pumpkin", with_(m_pumpkin, face=0))]:
    add_stamp(k, nm, FALL, mf)
add_toss("falling_leaves", "Falling Leaves", FALL, [m_maple, m_oak, m_acorn, m_maple], n=14, size=0.1, turn=1.0)
add_toss("acorns", "Acorns", FALL, [m_acorn, m_oak], n=10, size=0.11, turn=0.7)
add_grid("wheat_field", "Wheat Field", FALL, [m_wheat], k=5, size=0.95, drop=True)
add_toss("harvest", "Harvest Toss", FALL, [m_turkey, with_(m_pumpkin, face=0), m_corn, m_maple, m_acorn, m_cornucopia], n=12, size=0.11, turn=0.3)
add_cell("plaid_check", "Autumn Buffalo Check", FALL, _buffalo_check, [("k", "Checks", 1, 12, 1)], k=3)
add_band("leaf_garland", "Leaf Garland", FALL, [m_maple, m_oak, m_acorn], count=6, under=vine_under(3, 3))
add_band("turkey_feathers", "Feather Fan Border", FALL, [m_turkey], count=4, size=0.9)
add_band("wheat_border", "Wheat Border", FALL, [m_wheat], count=10, size=0.95, flip_alt=True)

# Patriotic days
for k, nm, mf in [("star_badge", "Star Badge", m_star_badge), ("us_shield", "Stars and Stripes Shield", m_shield), ("bunting_fan", "Pleated Bunting Fan", m_bunting_fan),
                  ("liberty_bell", "Liberty Bell", m_liberty_bell), ("waving_flag", "Waving Flag", m_flag), ("striped_top_hat", "Striped Top Hat", m_top_hat)]:
    add_stamp(k, nm, JULY, mf)
add_stamp("firework", "Firework Burst", JULY, m_firework, [SEED, ("rays", "Rays", 8, 32, 1)], line=5)
add_stamp("patriot_star", "Patriotic Star", JULY, m_star, [("points", "Points", 4, 12, 1), ("inner", "Inner", 0.2, 0.8, 0.01)], points=5, inner=0.4)
add_cell("stars_stripes", "Stars and Stripes", JULY, _stars_stripes, [("stars", "Stars", 2, 10, 1), ("stripes", "Stripes", 2, 12, 2)], stars=5, stripes=6)
add_toss("fireworks", "Fireworks", JULY, [with_(m_firework, seed=s) for s in (1, 2, 3, 4)] + [with_(m_star, points=5, inner=0.4)], n=10, size=0.12, turn=0.3)
add_grid("star_field", "Star Field", JULY, [with_(m_star, points=5, inner=0.4)], k=6, size=0.6)
add_grid("bunting_fans", "Bunting Fans", JULY, [m_bunting_fan], k=2, size=0.85)
add_band_fn("bunting_swags", "Bunting Swags", JULY, _bunting_band, [("count", "Swags", 1, 6, 1), ("size", "Depth", 0.5, 1.2, 0.01)], geom=False, count=3, size=0.9)
add_band("star_border", "Star Border", JULY, [with_(m_star, points=5, inner=0.4), m_star_badge], count=8, size=0.8)
add_band("firecracker_border", "Firework Border", JULY, [with_(m_firework, seed=s) for s in (5, 6)], count=5, size=0.9)

# Valentine's Day
for k, nm, mf in [("heart", "Heart", m_heart), ("heart_arrow", "Heart and Arrow", m_heart_arrow), ("rose", "Rose", m_rose), ("xo", "XO", m_xo),
                  ("love_letter", "Love Letter", m_envelope), ("lovebirds", "Lovebirds", m_lovebirds)]:
    add_stamp(k, nm, VAL, mf)
add_toss("hearts", "Tossed Hearts", VAL, [m_heart, with_(m_heart, inner=0)], n=14, size=0.1, turn=0.6)
add_toss("valentine_toss", "Valentine Toss", VAL, [m_heart, m_rose, m_xo, m_envelope, m_heart_arrow], n=12, size=0.1, turn=0.4)
add_grid("heart_grid", "Heart Half-Drop", VAL, [m_heart], k=4, size=0.7)
add_grid("roses", "Rose Half-Drop", VAL, [m_rose], k=3, size=0.8)
add_band("xoxo", "XOXO Border", VAL, [m_xo, m_heart], count=6, size=0.75)
add_band("heart_string", "Hearts on a String", VAL, [m_heart, with_(m_heart, inner=0)], count=6, size=0.6, under=string_under(1, 0.12), rules=0)

# New Year's
for k, nm, mf in [("champagne", "Champagne Toast", m_champagne), ("clock", "Midnight Clock", m_clock), ("party_hat", "Party Hat", m_party_hat), ("disco_ball", "Mirror Ball", m_disco_ball)]:
    add_stamp(k, nm, NYE, mf)
add_cell("confetti", "Confetti", NYE, _confetti, [SEED, ("n", "Pieces", 20, 160, 1)], geom=False, seed=8, n=70)
add_toss("new_year_toss", "New Year Toss", NYE, [m_champagne, m_clock, m_party_hat, with_(m_firework, seed=9), m_disco_ball], n=10, size=0.11, turn=0.3)
add_band("champagne_border", "Toast Border", NYE, [m_champagne, with_(m_firework, seed=2)], count=4, size=0.9)

# Mardi Gras
for k, nm, mf in [("fleur_de_lis", "Fleur-de-Lis", m_fleur_de_lis), ("carnival_mask", "Carnival Mask", m_mask), ("king_crown", "King's Crown", m_crown)]:
    add_stamp(k, nm, MARDI, mf)
add_cell("harlequin", "Harlequin Diamonds", MARDI, _harlequin, [("k", "Diamonds", 1, 10, 1), ("dots", "Dots", 0, 1, 1)], k=4, dots=1)
add_grid("fleur_grid", "Fleur-de-Lis Half-Drop", MARDI, [m_fleur_de_lis], k=3, size=0.7)
add_toss("mardi_gras_toss", "Mardi Gras Toss", MARDI, [m_mask, m_fleur_de_lis, m_crown], n=9, size=0.12, turn=0.4)
add_band_fn("bead_strand", "Bead Strand", MARDI, _beads_band, [("count", "Beads", 6, 30, 1)], geom=False, count=14)
add_band("fleur_border", "Fleur-de-Lis Border", MARDI, [m_fleur_de_lis, m_crown], count=6, size=0.8)

# St Patrick's Day
add_stamp("shamrock", "Shamrock", PADDY, m_shamrock, [("leaves", "Leaves", 3, 4, 1)])
for k, nm, mf in [("horseshoe", "Lucky Horseshoe", m_horseshoe), ("gold_coin", "Gold Coin", m_gold_coin), ("rainbow", "Rainbow", m_rainbow)]:
    add_stamp(k, nm, PADDY, mf)
add_toss("shamrocks", "Tossed Shamrocks", PADDY, [m_shamrock, with_(m_shamrock, leaves=4)], n=14, size=0.1, turn=0.8)
add_grid("clover_grid", "Clover Half-Drop", PADDY, [m_shamrock, with_(m_shamrock, leaves=4)], k=4, size=0.75)
add_band("shamrock_border", "Shamrock Border", PADDY, [m_shamrock, m_gold_coin], count=6, size=0.8)

# Easter and spring
add_stamp("easter_egg", "Easter Egg", EASTER, m_egg, [SEED])
for k, nm, mf in [("bunny", "Bunny", m_bunny), ("chick", "Chick", m_chick), ("tulip", "Tulip", m_tulip), ("daisy", "Daisy", m_daisy),
                  ("easter_lily", "Easter Lily", m_lily), ("butterfly", "Butterfly", m_butterfly), ("carrot", "Carrot", m_carrot)]:
    add_stamp(k, nm, EASTER, mf)
add_toss("eggs", "Painted Eggs", EASTER, [with_(m_egg, seed=s) for s in (1, 2, 3, 4, 5)], n=12, size=0.1, turn=0.5)
add_toss("spring_toss", "Spring Toss", EASTER, [m_bunny, m_chick, m_tulip, with_(m_egg, seed=6), m_butterfly, m_daisy, m_carrot], n=12, size=0.1, turn=0.3)
add_toss("daisies", "Daisy Field", EASTER, [m_daisy], n=14, size=0.09, turn=1.0)
add_grid("tulip_rows", "Tulip Rows", EASTER, [m_tulip], k=4, size=0.8)
add_band("tulip_border", "Tulip Border", EASTER, [m_tulip], count=6, size=0.9)
add_band("egg_border", "Egg Row", EASTER, [with_(m_egg, seed=s) for s in (7, 8, 9)], count=7, size=0.85)
add_band("bunny_border", "Bunny Border", EASTER, [m_bunny, m_carrot], count=6, size=0.85, flip_alt=True)

# Cinco de Mayo and Dia de Muertos
add_stamp("papel_picado", "Papel Picado Flag", FIESTA, m_papel_picado, [SEED])
for k, nm, mf in [("marigold", "Marigold", m_marigold), ("calavera", "Decorated Skull", m_calavera), ("talavera_tile", "Talavera Tile", m_talavera), ("chile", "Chile Pepper", m_chile)]:
    add_stamp(k, nm, FIESTA, mf)
add_band_fn("papel_picado_banner", "Papel Picado Banner", FIESTA, _papel_band, [("count", "Flags", 2, 8, 1)], geom=False, count=5)
add_grid("talavera", "Talavera Tiles", FIESTA, [m_talavera], k=2, size=1.0, drop=False)
add_toss("marigolds", "Marigolds", FIESTA, [m_marigold], n=10, size=0.12, turn=1.0)
add_toss("fiesta_toss", "Fiesta Toss", FIESTA, [m_calavera, m_marigold, m_chile, m_papel_picado], n=10, size=0.11, turn=0.3)
add_band("chile_ristra", "Chile Ristra", FIESTA, [m_chile], count=9, size=0.9, flip_alt=True, under=string_under(1, 0.0))

# Hanukkah
for k, nm, mf in [("menorah", "Menorah", m_menorah), ("dreidel", "Dreidel", m_dreidel), ("star_of_david_motif", "Star of David", m_star_of_david),
                  ("olive_branch", "Olive Branch", m_olive_branch), ("candle", "Candle", m_candle)]:
    add_stamp(k, nm, HANUK, mf)
add_toss("dreidels", "Dreidels", HANUK, [m_dreidel, m_star_of_david], n=10, size=0.11, turn=0.5)
add_grid("stars_of_david", "Star of David Half-Drop", HANUK, [m_star_of_david], k=4, size=0.7)
add_band("menorah_border", "Menorah Border", HANUK, [m_menorah, m_star_of_david], count=4, size=0.9)
add_band("candle_border", "Candle Border", HANUK, [m_candle], count=9, size=0.9)

# Kwanzaa and Juneteenth
for k, nm, mf in [("kinara", "Kinara", m_kinara), ("unity_cup", "Unity Cup", m_unity_cup), ("ear_of_corn", "Ear of Corn", m_corn), ("nova_star", "Bursting Star", m_nova_star)]:
    add_stamp(k, nm, KWANZ, mf)
add_grid("bursting_stars", "Bursting Stars", KWANZ, [m_nova_star], k=4, size=0.7)
add_band("kinara_border", "Kinara Border", KWANZ, [m_kinara, m_corn, m_unity_cup], count=3, size=0.9)

# Lunar New Year
for k, nm, mf in [("lantern", "Red Lantern", m_lantern), ("lucky_coin", "Lucky Coin", m_coin), ("plum_blossom", "Plum Blossom", m_plum_blossom)]:
    add_stamp(k, nm, LUNAR, mf)
add_toss("plum_blossoms", "Plum Blossoms", LUNAR, [m_plum_blossom], n=12, size=0.1, turn=1.0)
add_band("lantern_string", "Lantern String", LUNAR, [m_lantern, m_coin], count=6, size=0.75, under=string_under(1, 0.08), rules=0)

# Summer, beach and back to school
for k, nm, mf in [("watermelon", "Watermelon Slice", m_watermelon), ("summer_sun", "Summer Sun", m_sun), ("ice_pop", "Ice Pop", m_ice_pop),
                  ("sailboat", "Sailboat", m_sailboat), ("scallop_shell", "Scallop Shell", m_shell), ("palm", "Palm Tree", m_palm), ("citrus", "Citrus Slice", m_citrus)]:
    add_stamp(k, nm, SUMMER, mf)
add_toss("watermelons", "Watermelon Slices", SUMMER, [m_watermelon], n=10, size=0.12, turn=0.8)
add_toss("beach_toss", "Beach Toss", SUMMER, [m_shell, m_sailboat, m_sun, m_ice_pop, m_anchor], n=12, size=0.1, turn=0.3)
add_grid("citrus_grid", "Citrus Slices", SUMMER, [m_citrus], k=4, size=0.8)
add_band_fn("wave_border", "Wave Border", SUMMER, _wave_band, [("waves", "Waves", 2, 16, 1)], geom=False, waves=6)
for k, nm, mf in [("apple", "Apple", m_apple), ("pencil", "Pencil", m_pencil), ("book", "Open Book", m_book)]:
    add_stamp(k, nm, SCHOOL, mf)
add_toss("school_toss", "School Toss", SCHOOL, [m_apple, m_pencil, m_book], n=12, size=0.1, turn=0.6)
add_cell("notebook", "Notebook Paper", SCHOOL, _notebook, [("lines", "Lines", 6, 32, 1)], lines=16)
add_band_fn("ruler", "Ruler Border", SCHOOL, _ruler, [("marks", "Marks", 10, 80, 5)], marks=40)

# Quilt blocks
add_cell("log_cabin", "Log Cabin", QUILT, lambda setting=1, k=2, rounds=3: quilt(b_log_cabin, k * (2 if setting == 1 else 1), LOG_SETTINGS[int(setting)], rounds=rounds),
         [("setting", "Setting", 0, 3, 1), ("k", "Blocks", 1, 4, 1), ("rounds", "Logs", 1, 5, 1)], setting=1, k=1, rounds=3)
add_cell("ohio_star", "Ohio Star", QUILT, lambda k=2: quilt(b_ohio_star, k), [("k", "Blocks", 1, 4, 1)], k=2)
add_cell("sawtooth_star", "Sawtooth Star", QUILT, lambda k=2: quilt(b_sawtooth_star, k), [("k", "Blocks", 1, 4, 1)], k=2)
add_cell("nine_patch", "Nine Patch", QUILT, lambda k=3: quilt(b_nine_patch, k), [("k", "Blocks", 1, 6, 1)], k=3)
add_cell("churn_dash", "Churn Dash", QUILT, lambda k=2: quilt(b_churn_dash, k), [("k", "Blocks", 1, 4, 1)], k=2)
add_cell("bear_paw", "Bear's Paw", QUILT, lambda k=2: quilt(b_bear_paw, k), [("k", "Blocks", 1, 4, 1)], k=2)
add_cell("pinwheel_quilt", "Pinwheels", QUILT, lambda k=3: quilt(b_pinwheel, k), [("k", "Blocks", 1, 6, 1)], k=3)
add_cell("broken_dishes", "Broken Dishes", QUILT, lambda k=3: quilt(b_broken_dishes, k), [("k", "Blocks", 1, 6, 1)], k=3)
add_cell("hourglass", "Hourglass", QUILT, lambda k=4: quilt(b_hourglass, k), [("k", "Blocks", 1, 8, 1)], k=4)
add_cell("flying_geese", "Flying Geese", QUILT, lambda k=4, geese=4: quilt(b_flying_geese, k, lambda i, j: 0, geese=geese), [("k", "Columns", 1, 8, 1), ("geese", "Geese", 2, 8, 1)], k=4, geese=4)
add_cell("rail_fence", "Rail Fence", QUILT, lambda k=4: quilt(b_rail_fence, k, lambda i, j: (i + j) % 2), [("k", "Blocks", 2, 8, 2)], k=4)
add_cell("drunkards_path", "Drunkard's Path", QUILT, drunkards_path, [("setting", "Setting", 0, 2, 1)], setting=0)
add_cell("wedding_ring", "Double Wedding Ring", QUILT, double_wedding_ring, [("segs", "Pieces per arc", 2, 10, 1)], geom=False, segs=5)
add_cell("flower_garden", "Grandmother's Flower Garden", QUILT, flower_garden, [])
add_cell("sunshine_shadow", "Sunshine and Shadow", QUILT, sunshine_shadow, [("k", "Squares", 6, 24, 2)], k=12)
add_cell("amish_bars", "Amish Bars", QUILT, amish_bars, [("bars", "Bars", 3, 15, 2)], bars=7)
add_stamp("dresden_plate", "Dresden Plate", QUILT, b_dresden, [("blades", "Blades", 8, 24, 2)], line=4, seams=0.006)
add_stamp("lone_star_quilt", "Lone Star Quilt", QUILT, b_lemoyne_star, [("rows", "Rows", 1, 5, 1)], line=4, seams=0.006)
add_stamp("center_diamond", "Center Diamond", QUILT, b_center_diamond, line=4, seams=0.006)
add_stamp("barn_quilt", "Barn Quilt Star", QUILT, b_ohio_star, line=6, seams=0.006)
add_band_fn("geese_border", "Flying Geese Border", QUILT, lambda count=8: _geese_band(count), [("count", "Geese", 3, 16, 1)], count=8)


def _geese_band(count=8):
    H = round(N * 0.16)
    p = Pen(N, H, True, False)
    c = int(count)
    for i in range(c):
        p.at((i + 0.5) / c * N, H / 2, H / 2, -math.pi / 2)
        x0, x1 = i / c * N, (i + 1) / c * N
        for dx in (-N, 0, N):
            p.d.polygon([(x0 + dx, 0), (x1 + dx, H / 2), (x0 + dx, H)], fill=2 if i % 2 == 0 else 3)
    return outline(p.array(), 3, True, False)


# Pennsylvania Dutch
add_stamp("hex_sign", "Hex Sign", PADUTCH, m_hex_sign, [("petals", "Petals", 4, 16, 2), SEED], line=7)
add_stamp("distelfink", "Distelfink", PADUTCH, m_distelfink)
add_stamp("pa_tulip", "Dutch Tulip", PADUTCH, m_pa_tulip)
add_cell("hex_signs", "Hex Signs", PADUTCH, _hex_signs, GRID, k=2, size=0.86)
add_toss("fraktur", "Fraktur Toss", PADUTCH, [m_distelfink, m_pa_tulip, m_heart], n=9, size=0.12, turn=0.2)
add_band("tulip_birds", "Tulips and Birds", PADUTCH, [m_pa_tulip, m_distelfink], count=4, size=0.9, flip_alt=True)

# New England
for k, nm, mf in [("anchor", "Anchor", m_anchor), ("ship_wheel", "Ship's Wheel", m_ship_wheel), ("whale", "Whale", m_whale), ("lighthouse", "Lighthouse", m_lighthouse)]:
    add_stamp(k, nm, NENG, mf)
add_toss("nautical", "Nautical Toss", NENG, [m_anchor, m_ship_wheel, m_whale, m_sailboat], n=10, size=0.11, turn=0.3)
add_cell("breton_stripe", "Breton Stripe", NENG, lambda k=10: _stripes((2, 0, 0), k), [("k", "Stripes", 4, 24, 1)], k=10)
add_band_fn("rope", "Rope Border", NENG, _rope_band, [("twists", "Twists", 3, 20, 1)], twists=8)
add_band_fn("signal_flags", "Signal Flags", NENG, _signal_flags, [("count", "Flags", 3, 10, 1)], count=6)
add_band("whale_border", "Whale Border", NENG, [m_whale], count=3, size=0.9, flip_alt=True)


# Western and Texas
for k, nm, mf in [("paisley", "Paisley", m_paisley), ("lone_star", "Lone Star", m_lone_star), ("cowboy_boot", "Cowboy Boot", m_boot), ("west_horseshoe", "Horseshoe", m_horseshoe)]:
    add_stamp(k, nm, WEST, mf)
add_toss("bandana", "Bandana Paisley", WEST, [m_paisley, with_(m_star, points=5, inner=0.4)], n=12, size=0.11, turn=1.0)
add_cell("cowhide", "Cowhide", WEST, _cowhide, [SEED], geom=False, seed=5)
add_band_fn("barbed_wire", "Barbed Wire", WEST, _barbed_wire, [("barbs", "Barbs", 2, 10, 1)], geom=False, barbs=4)
add_band("boot_border", "Boots and Stars", WEST, [m_boot, m_lone_star], count=4, size=0.85)

# Southwest
for k, nm, mf in [("saguaro", "Saguaro", m_saguaro), ("prickly_pear", "Prickly Pear", m_prickly_pear)]:
    add_stamp(k, nm, SW, mf)
add_toss("desert", "Desert Toss", SW, [m_saguaro, m_prickly_pear, m_chile, m_sun], n=10, size=0.11, turn=0.15)
add_grid("mission_tiles", "Mission Tiles", SW, [m_talavera], k=3, size=1.0, drop=False)
add_band("cactus_border", "Cactus Border", SW, [m_saguaro, m_prickly_pear], count=5, size=0.9)

# Pacific Northwest
add_stamp("evergreen", "Evergreen", PNW, m_pine)
add_cell("lumberjack_check", "Lumberjack Check", PNW, _buffalo_check, [("k", "Checks", 1, 12, 1)], k=2)
add_toss("forest", "Evergreen Forest", PNW, [m_pine], n=16, size=0.09, turn=0.0)
add_band_fn("mountain_range", "Mountain Range", PNW, _mountains, [SEED, ("peaks", "Peaks", 2, 8, 1)], seed=3, peaks=4)

# Gulf and Florida
for k, nm, mf in [("flamingo", "Flamingo", m_flamingo), ("citrus_slice", "Orange Slice", m_citrus), ("gulf_palm", "Palm", m_palm)]:
    add_stamp(k, nm, GULF, mf)
add_toss("tropical", "Tropical Toss", GULF, [m_flamingo, m_palm, m_citrus, m_shell], n=10, size=0.12, turn=0.2)
add_band("flamingo_border", "Flamingo Border", GULF, [m_flamingo, m_palm], count=4, size=0.9, flip_alt=True)

# The South
for k, nm, mf in [("magnolia", "Magnolia", m_magnolia), ("peach", "Peach", m_peach)]:
    add_stamp(k, nm, SOUTH, mf)
add_cell("seersucker", "Seersucker", SOUTH, _seersucker, [("k", "Stripes", 2, 16, 1), ("pucker", "Pucker", 0, 1, 0.05)], geom=False, k=6, pucker=0.25)
add_toss("magnolias", "Magnolias", SOUTH, [m_magnolia], n=8, size=0.14, turn=1.0)
add_band_fn("ironwork", "Iron Balcony", SOUTH, _ironwork, [("count", "Panels", 1, 6, 1)], geom=False, count=3)

# Hawaii
add_stamp("hawaiian_quilt", "Hawaiian Quilt", HAWAII, m_quilt_hawaiian, [SEED, ("folds", "Folds", 4, 12, 2)], line=5)
for k, nm, mf in [("hibiscus", "Hibiscus", m_hibiscus), ("plumeria", "Plumeria", m_plumeria), ("pineapple", "Pineapple", m_pineapple)]:
    add_stamp(k, nm, HAWAII, mf)
add_stamp("monstera", "Monstera Leaf", HAWAII, m_monstera, [SEED])
add_toss("aloha", "Aloha Print", HAWAII, [m_hibiscus, m_monstera, m_plumeria], n=10, size=0.14, turn=1.0)
add_grid("hawaiian_quilts", "Hawaiian Quilt Blocks", HAWAII, [with_(m_quilt_hawaiian, seed=s) for s in (3, 8, 12, 21)], k=2, size=0.95, drop=False)
add_band("hibiscus_border", "Hibiscus Border", HAWAII, [m_hibiscus, m_monstera], count=4, size=0.9)

# Midwest and Plains
for k, nm, mf in [("sunflower", "Sunflower", m_sunflower), ("corn", "Corn", m_corn)]:
    add_stamp(k, nm, PLAINS, mf)
add_toss("sunflowers", "Sunflower Field", PLAINS, [m_sunflower], n=9, size=0.13, turn=1.0)
add_grid("barn_stars", "Barn Stars", PLAINS, [lambda p: b_lemoyne_star(p, rows=1), lambda p: b_ohio_star(p.sub(0, 0, 0.8))], k=3, size=0.85)
add_band("corn_rows", "Corn Rows", PLAINS, [m_corn, m_wheat], count=6, size=0.95)

# Fair Isle and Nordic knits
add_band_fn("knit_reindeer", "Reindeer Band", KNIT, lambda: knit_band(CHART_REINDEER), [], geom=True)
add_band_fn("knit_oxo", "OXO Band", KNIT, lambda: knit_band(CHART_OXO), [], geom=True)
add_band_fn("knit_peerie", "Peerie Band", KNIT, lambda: knit_band(CHART_PEERIE, False), [], geom=True)
add_band_fn("knit_trees", "Knitted Trees", KNIT, lambda: knit_band(CHART_TREES), [], geom=True)
add_band_fn("knit_hearts", "Knitted Hearts", KNIT, lambda: knit_band(CHART_HEARTS), [], geom=True)
add_cell("knit_stars", "Nordic Stars", KNIT, lambda reps=2: knit_cell(CHART_STAR, reps), [("reps", "Repeats", 1, 4, 1)], reps=2)
add_cell("knit_hearts_all", "Knitted Heart Allover", KNIT, lambda reps=3: knit_cell(CHART_HEARTS, reps), [("reps", "Repeats", 1, 6, 1)], reps=3)

ALL_SPECS = ([dict(sp, kind="stamp") for sp in STAMP_SPECS] + [dict(sp, kind="cell") for sp in CELL_SPECS]
             + [dict(sp, kind="band") for sp in BAND_SPECS])
