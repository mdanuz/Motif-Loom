"""Carpet designs: the fields, medallions and borders of Persian, Kashmiri and village rugs.

Persian (city workshops: Tabriz, Kashan, Kerman, Isfahan, Senneh, Varamin)
    Herati            the "fish" field: a rosette in a diamond, four curved lancet leaves round it
    Mina Khani        big and small flowers joined by stems into a diamond net (Varamin)
    Shah Abbasi       palmettes and rosettes on a crossing arabesque vine (Isfahan, Kashan)
    Garden panels     khesti: compartments with cypress, flowering trees and flower vases (Bakhtiari)
    Toranj            the lobed central medallion with its pendants (lechak toranj design)
    Herati border     the main border: palmettes and rosettes on a weaving vine ("turtle" border)
    Reciprocal guard  interlocking trefoils, the classic narrow guard stripe
    Pearl guard       little rosettes between lozenges

Kashmiri (silk and wool, Mughal naturalism)
    Millefleur        rows of small flowering plants, each one different
    Chinar trellis    the plane-tree leaf of Kashmir in a vine lattice
    Kashmir boteh     the paisley, filled with flowers, in rows that face both ways
    Kashmir medallion chinar leaves and flowers round a full-blown rosette, in a leaf wreath
    Tree of life      a flowering tree rising from a vase
    Boteh border      paisleys along a border, nodding left and right

Village and tribal (Heriz, Caucasus, Turkmen)
    Turkmen gul       octagon guls quartered in two colours, minor guls, joined by lines (Tekke)
    Caucasian stars   hooked eight-point stars and latch hooks (Kazak, Shirvan)
    Heriz medallion   the bold angular medallion with anchor arms
    Running dog       the hooked wave border of the Caucasus
    Kufic border      the stepped pseudo-Kufic of early Anatolian and Persian rugs

Same contract as gen_patterns: each painter returns an index image, 0 ground, 1 ink, 2 fill A,
3 fill B; cells are exactly one period, stamps one motif on ground, bands one period across.
"""
import math

import numpy as np

import gen_patterns as G
from gen_world import TAU, render, petal_pts, _shape, leaf, disc, flower, boteh

PERSIAN = "Carpets: Persian"
KASHMIR = "Carpets: Kashmiri"
VILLAGE = "Carpets: Village & Tribal"


# ---- Shapes ---------------------------------------------------------------------------------

def frame(x, y, ang):
    """Local frame at (x, y) facing ang: maps (u along, v across) to the page."""
    ca, sa = math.cos(ang), math.sin(ang)
    return lambda u, v: (x + u * ca - v * sa, y + u * sa + v * ca)


def qbez(p0, p1, p2, m=28):
    return [((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0],
             (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1]) for t in np.linspace(0, 1, m)]


def ribbon(line, width):
    """A closed shape along a centre line, width(t) wide (each side may differ: (left, right))."""
    left, right = [], []
    n = len(line)
    for i, (x, y) in enumerate(line):
        a, b = line[max(0, i - 1)], line[min(n - 1, i + 1)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        d = math.hypot(dx, dy) or 1
        nx, ny = -dy / d, dx / d
        wl, wr = width(i / (n - 1))
        left.append((x + nx * wl, y + ny * wl))
        right.append((x - nx * wr, y - ny * wr))
    return left + right[::-1]


def lancet(ops, p0, p1, bend, W, idx=2, inner=3, lw=0.003, teeth=7):
    """The curved, serrated lancet leaf of the Herati design (the "fish"), with a vein and an
    inner leaf in the second colour."""
    mx, my = (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2
    dx, dy = p1[0] - p0[0], p1[1] - p0[1]
    ctrl = (mx - dy * bend, my + dx * bend)
    line = qbez(p0, ctrl, p1, 40)
    prof = lambda t: max(0.0, math.sin(math.pi * t)) ** 0.75 * (1 - 0.25 * t)
    saw = lambda t: 1 + 0.22 * (0.5 + 0.5 * math.cos(TAU * teeth * t)) * (0.2 < t < 0.92)
    _shape(ops, ribbon(line, lambda t: (W * prof(t) * saw(t), W * prof(t))), idx, lw)
    if inner is not None:
        _shape(ops, ribbon(line[6:34], lambda t: (W * 0.42 * math.sin(math.pi * t), W * 0.42 * math.sin(math.pi * t))), inner, lw * 0.7)
    ops.append(("line", 1, lw * 0.8, line[3:37]))


def palmette(ops, x, y, ang, L, W, a=2, b=3, lw=0.003, lobes=7):
    """A Shah Abbasi palmette: a cup at the base, a scalloped fan in three layers, a pointed
    tongue up the middle and a row of seeds. Points along ang, L long, W wide."""
    f = frame(x, y, ang)
    s = W / L

    def fan(scale, n, lift):
        pts = [f(lift * L, 0)]
        for phi in np.linspace(-1.3, 1.3, 90):
            sc = 1 - 0.14 * (1 - abs(math.cos(n * phi * math.pi / 2.6)))
            r = scale * L * sc
            pts.append(f(lift * L + r * math.cos(phi), r * math.sin(phi) * s * 1.05))
        return pts
    # cup (calyx) with two curls
    cup = [f(-0.06 * L, 0)] + [f(0.24 * L * t, (0.36 * math.sin(math.pi * min(1, t * 1.2)) + 0.04) * W * (1 if k else -1))
                                for k in (1,) for t in np.linspace(0, 1, 12)]
    cup += [f(0.24 * L * t, -(0.36 * math.sin(math.pi * min(1, t * 1.2)) + 0.04) * W) for t in np.linspace(1, 0, 12)]
    _shape(ops, fan(0.82, lobes, 0.16), a, lw)
    _shape(ops, fan(0.6, max(3, lobes - 2), 0.18), b, lw)
    _shape(ops, fan(0.38, max(3, lobes - 4), 0.2), a, lw)
    _shape(ops, cup, b, lw)
    for k in (-1, 1):
        ops.append(("line", 1, lw, [f(0.12 * L - 0.1 * L * math.cos(t), k * (0.3 * W + 0.12 * W * math.sin(t))) for t in np.linspace(0, 4.2, 18)]))
    _shape(ops, petal_pts(*f(0.22 * L, 0), ang, 0.84 * L, 0.2 * W, "pointed"), b, lw)
    for q in range(lobes):
        phi = -1.05 + 2.1 * q / max(1, lobes - 1)
        r = 0.7 * L
        ops.append(("disc", 1, 0.022 * L + lw / 2, f(0.16 * L + r * math.cos(phi), r * math.sin(phi) * s * 1.05)))


def rosette(ops, cx, cy, R, n=8, a=2, b=3, lw=0.003, rot=0.0):
    """A layered rosette: pointed petals, round petals between them, a seeded centre."""
    for q in range(n):
        _shape(ops, petal_pts(cx, cy, rot + TAU * q / n, R, R * 0.5, "pointed"), a, lw)
    for q in range(n):
        _shape(ops, petal_pts(cx, cy, rot + TAU * (q + 0.5) / n, R * 0.72, R * 0.5, "round"), b, lw)
    disc(ops, cx, cy, R * 0.34, a, lw)
    disc(ops, cx, cy, R * 0.18, b, lw)
    if R > 0.02:
        for q in range(n):
            an = rot + TAU * (q + 0.5) / n
            ops.append(("disc", 1, R * 0.045, (cx + R * 0.26 * math.cos(an), cy + R * 0.26 * math.sin(an))))


def chinar(ops, cx, cy, R, ang=-math.pi / 2, idx=2, inner=3, lw=0.003):
    """The chinar (plane-tree) leaf of Kashmir: five pointed lobes on a short stalk, veined."""
    f = frame(cx, cy, ang)
    lobes = [(0.0, 1.0), (0.85, 0.82), (-0.85, 0.82), (1.75, 0.55), (-1.75, 0.55)]

    def r_at(phi, k=1.0):
        r = 0.28
        for c, h in lobes:
            d = (phi - c + math.pi) % TAU - math.pi
            r = max(r, h * math.exp(-(d / 0.34) ** 2) ** 0.6 + 0.24 * (abs(d) < 0.9))
        return r * R * k
    pts = [f(r_at(p) * math.cos(p), r_at(p) * math.sin(p)) for p in np.linspace(-2.5, 2.5, 140)]
    pts += [f(-0.12 * R, 0.06 * R), f(-0.12 * R, -0.06 * R)]
    _shape(ops, pts, idx, lw)
    if inner is not None:
        _shape(ops, [f(r_at(p, 0.5) * math.cos(p), r_at(p, 0.5) * math.sin(p)) for p in np.linspace(-2.4, 2.4, 100)], inner, lw * 0.8)
    for c, h in lobes:
        ops.append(("line", 1, lw * 0.8, [f(0, 0), f(h * 0.9 * R * math.cos(c), h * 0.9 * R * math.sin(c))]))
    ops.append(("line", 1, lw * 1.4, [f(-0.1 * R, 0), f(-0.42 * R, 0.05 * R)]))


def spiral(cx, cy, r0, turns, ang0, sgn=1, m=40):
    return [(cx + r0 * (1 - 0.8 * t) * math.cos(ang0 + sgn * TAU * turns * t),
             cy + r0 * (1 - 0.8 * t) * math.sin(ang0 + sgn * TAU * turns * t)) for t in np.linspace(0, 1, m)]


def lobed(cx, cy, R, n, depth=0.14, sharp=1.4, ry=None, rot=-math.pi / 2, m=720):
    """A lobed outline with pointed peaks (a medallion or cartouche edge)."""
    ry = ry or R
    pts = []
    for i in range(m):
        t = i / m
        u = (t * n) % 1
        k = 1 - depth + depth * (1 - abs(2 * u - 1)) ** sharp
        a = rot + TAU * t
        pts.append((cx + R * k * math.cos(a), cy + ry * k * math.sin(a)))
    return pts


def ring_line(ops, cx, cy, r, lw, ry=None, idx=1):
    ry = ry or r
    ops.append(("line", idx, lw, [(cx + r * math.cos(a), cy + ry * math.sin(a)) for a in np.linspace(0, TAU, 240)]))


# ---- Persian fields ---------------------------------------------------------------------------

def herati(k=2, leaves=1.0, frame_=1, lw=0.0028):
    """Herati: in each unit a rosette inside a diamond, palmettes at the diamond's points and four
    serrated lancet leaves curving round it like fish; small rosettes where units meet."""
    k = int(k)
    u = 1 / k
    ops = []
    for j in range(-1, k + 1):
        for i in range(-1, k + 1):
            cx, cy = (i + 0.5) * u, (j + 0.5) * u
            d = 0.25 * u
            V = [(cx + d, cy), (cx, cy + d), (cx - d, cy), (cx, cy - d)]
            if frame_:
                _shape(ops, V, 3, lw * 1.3)
            for q, (vx, vy) in enumerate(V):
                an = q * math.pi / 2
                palmette(ops, vx - 0.02 * u * math.cos(an), vy - 0.02 * u * math.sin(an), an, 0.15 * u, 0.12 * u, 2, 3, lw * 0.8, 5)
            rosette(ops, cx, cy, 0.12 * u, 8, 2, 3, lw)
            if leaves > 0:
                for q in range(4):
                    A, B = V[q], V[(q + 1) % 4]
                    mx, my = (A[0] + B[0]) / 2 - cx, (A[1] + B[1]) / 2 - cy
                    nl = math.hypot(mx, my)
                    ox, oy = mx / nl, my / nl
                    p0 = (A[0] * 0.8 + B[0] * 0.2 + ox * 0.07 * u, A[1] * 0.8 + B[1] * 0.2 + oy * 0.07 * u)
                    p1 = (A[0] * 0.05 + B[0] * 0.95 + ox * 0.16 * u, A[1] * 0.05 + B[1] * 0.95 + oy * 0.16 * u)
                    lancet(ops, p0, p1, 0.22, 0.07 * u * leaves, 2, 3, lw)
    for j in range(k + 1):
        for i in range(k + 1):
            x, y = i * u, j * u
            for q in range(4):
                leaf(ops, x, y, math.pi / 4 + q * math.pi / 2, 0.08 * u, 0.035 * u, 3, lw * 0.8)
            rosette(ops, x, y, 0.06 * u, 6, 3, 2, lw * 0.8, math.pi / 6)
            for x2, y2 in ((x + 0.5 * u, y), (x, y + 0.5 * u)):
                flower(ops, x2, y2, 0.035 * u, "five", 0.3, 2, 3, lw * 0.7)
    return render(ops, 1.0, 0)


def mina_khani(k=2, leaves=1, lw=0.0028):
    """Mina Khani: large flowers on a square grid and on its centres, joined by curving stems
    into a diamond net, with small five-petalled flowers half-way along every stem."""
    k = int(k)
    u = 1 / k
    stems, ops = [], []
    big = []
    for j in range(-1, k + 2):
        for i in range(-1, k + 2):
            big.append(((i) * u, (j) * u, 0))
            big.append(((i + 0.5) * u, (j + 0.5) * u, 1))
    for x, y, t in big:
        if t:
            continue
        for sx, sy in ((1, 1), (1, -1), (-1, 1), (-1, -1)):
            p0, p2 = (x, y), (x + 0.5 * u * sx, y + 0.5 * u * sy)
            for bend in (0.12, -0.12):
                mx, my = (p0[0] + p2[0]) / 2, (p0[1] + p2[1]) / 2
                dx, dy = p2[0] - p0[0], p2[1] - p0[1]
                line = qbez(p0, (mx - dy * bend, my + dx * bend), p2, 26)
                stems.append(("line", 1, lw * 1.6, line))
                if leaves:
                    for t in (0.3, 0.7):
                        i0 = int(t * 25)
                        (ax, ay), (bx, by) = line[i0], line[i0 + 1]
                        an = math.atan2(by - ay, bx - ax) + (0.9 if bend > 0 else -0.9)
                        leaf(ops, ax, ay, an, 0.07 * u, 0.03 * u, 3, lw * 0.7)
            flower(ops, x + 0.25 * u * sx, y + 0.25 * u * sy, 0.05 * u, "five", 0.4, 3, 2, lw * 0.8)
    for x, y, t in big:
        if t == 0:
            rosette(ops, x, y, 0.13 * u, 8, 2, 3, lw)
        else:
            flower(ops, x, y, 0.13 * u, "kiku", 0, 3, 2, lw)
    return render(stems + ops, 1.0, 0)


def shah_abbasi(k=1, amp=0.75, tendrils=1, lw=0.0028):
    """Shah Abbasi: palmettes and rosettes on two crossing arabesque vines (islimi), with
    serrated leaves and curling tendrils."""
    k = int(k)
    stems, ops = [], []
    for rr in range(-1, k + 2):
        for sgn in (1, -1):
            f = lambda x, rr=rr, sgn=sgn: (rr + sgn * amp / 2 * math.sin(TAU * k * x)) / k
            line = [(x, f(x)) for x in np.linspace(-0.02, 1.02, 260)]
            stems.append(("line", 1, lw * 3, line))
            for q in range(4 * k):
                x = (q + 0.5) / (4 * k)
                y = f(x)
                slope = sgn * amp / 2 * TAU * math.cos(TAU * k * x)
                tang = math.atan2(slope, 1)
                side = 1 if q % 2 else -1
                p0 = (x, y)
                L = 0.13 / k
                an = tang + side * 0.75
                lancet(ops, p0, (x + L * math.cos(an), y + L * math.sin(an)), 0.18 * side, 0.024 / k, 3, None, lw * 0.8, 5)
                if tendrils:
                    an2 = tang - side * 0.9
                    sx, sy = x + 0.05 / k * math.cos(an2), y + 0.05 / k * math.sin(an2)
                    stems.append(("line", 1, lw * 1.1, [(x, y)] + spiral(sx, sy, 0.03 / k, 1.1, an2 + math.pi, side)))
    for rr in range(-1, k + 2):
        for m in range(-1, 2 * k + 1):
            # The cells between the crossings hold the palmettes, facing up and down by turns.
            cx, cy = (2 * m + 1) / (4 * k), (rr + 0.5) / k
            up = (m + rr) % 2 == 0
            palmette(ops, cx, cy + (0.1 if up else -0.1) / k, -math.pi / 2 if up else math.pi / 2, 0.24 / k, 0.22 / k, 2, 3, lw, 7)
            rosette(ops, m / (2 * k), rr / k, 0.075 / k, 8, 3, 2, lw * 0.8)
            for s2 in (-1, 1):
                leaf(ops, m / (2 * k) + s2 * 0.07 / k, rr / k, math.pi / 2 * (1 - s2), 0.07 / k, 0.03 / k, 2, lw * 0.7)
            # the bays beside each palmette: a rosette in a ring of four leaves
            bx, by = m / (2 * k), (rr + 0.5) / k
            for q in range(4):
                leaf(ops, bx, by, math.pi / 4 + q * math.pi / 2, 0.09 / k, 0.035 / k, 3, lw * 0.7)
            rosette(ops, bx, by, 0.06 / k, 8, 2, 3, lw * 0.8)
    return render(stems + ops, 1.0, 0)


def _cypress(ops, cx, base, h, w, lw):
    pts = []
    n = 9
    for i in range(n + 1):
        t = i / n
        y = base - t * h
        ww = w * (1 - t) ** 0.8 * (1 if i % 2 == 0 else 0.78)
        pts.append((cx + ww, y))
    pts.append((cx, base - h * 1.06))
    left = [(2 * cx - x, y) for x, y in pts[:-1]][::-1]
    _shape(ops, pts + left, 2, lw)
    _shape(ops, [(cx + (x - cx) * 0.45, base - (base - y) * 0.92) for x, y in pts] + [(cx + (x - cx) * 0.45, base - (base - y) * 0.92) for x, y in left], 3, lw * 0.7)
    _shape(ops, [(cx - w * 0.08, base), (cx + w * 0.08, base), (cx + w * 0.08, base + h * 0.08), (cx - w * 0.08, base + h * 0.08)], 3, lw)


def _tree(ops, cx, base, h, w, lw, kind):
    ops.append(("line", 1, lw * 3, [(cx, base + h * 0.06), (cx, base - h * 0.75)]))
    for q, t in enumerate((0.3, 0.5, 0.68)):
        y = base - t * h
        for s in (-1, 1):
            tip = (cx + s * w * (0.9 - 0.2 * q), y - h * 0.16)
            ops.append(("line", 1, lw * 1.6, qbez((cx, y), (cx + s * w * 0.5, y), tip, 14)))
            flower(ops, tip[0], tip[1], w * 0.2, kind, -math.pi / 2 if kind in ("tulip", "carnation") else 0.3, 2, 3, lw * 0.8)
            leaf(ops, cx + s * w * 0.3, y - 0.02 * h, -math.pi / 2 + s * 1.1, w * 0.32, w * 0.14, 3, lw * 0.7)
    flower(ops, cx, base - h * 0.86, w * 0.3, "rose", 0, 2, 3, lw)


def _vase(ops, cx, base, h, w, lw):
    body = [(cx + w * 0.5 * math.sin(math.pi * t) ** 0.7 * (0.6 + 0.4 * t), base - h * 0.32 * t) for t in np.linspace(0, 1, 16)]
    body += [(2 * cx - x, y) for x, y in body[::-1]]
    _shape(ops, body, 3, lw)
    for s in (-1, 1):
        ops.append(("line", 1, lw * 1.2, [(cx + s * w * (0.32 + 0.12 * math.sin(a)), base - h * (0.2 + 0.08 * math.cos(a))) for a in np.linspace(0, math.pi, 10)]))
    top = base - h * 0.34
    for q, an in enumerate((-math.pi / 2, -math.pi / 2 - 0.6, -math.pi / 2 + 0.6, -math.pi / 2 - 1.1, -math.pi / 2 + 1.1)):
        L = h * (0.5 if q == 0 else 0.38 if q < 3 else 0.25)
        tip = (cx + L * math.cos(an), top + L * math.sin(an))
        ops.append(("line", 1, lw * 1.2, qbez((cx, top), (cx + L * 0.5 * math.cos(an) * 0.6, top + L * 0.5 * math.sin(an)), tip, 12)))
        flower(ops, tip[0], tip[1], w * (0.22 if q == 0 else 0.16), ("tulip", "carnation", "carnation", "five", "five")[q], an, 2, 3, lw * 0.8)


def garden(cols=3, rows=2, lw=0.003):
    """Garden carpet (khesti): a grid of compartments, each framed, holding a cypress, a
    flowering tree or a vase of flowers in turn."""
    cols, rows = int(cols), int(rows)
    ops = []
    w, h = 1 / cols, 1 / rows
    kinds = ("tulip", "carnation", "rose")
    for j in range(rows):
        for i in range(cols):
            x0, y0 = i * w, j * h
            m, b = 0.025, 0.05
            outer = [(x0 + m * w, y0 + m * h), (x0 + (1 - m) * w, y0 + m * h), (x0 + (1 - m) * w, y0 + (1 - m) * h), (x0 + m * w, y0 + (1 - m) * h)]
            _shape(ops, outer, 3, lw)
            inner = [(x0 + b * w * 1.6, y0 + b * h * 1.2), (x0 + (1 - b * 1.6) * w, y0 + b * h * 1.2),
                     (x0 + (1 - b * 1.6) * w, y0 + (1 - b * 1.2) * h), (x0 + b * w * 1.6, y0 + (1 - b * 1.2) * h)]
            _shape(ops, inner, 0, lw)
            for q in range(10):
                t = (q + 0.5) / 10
                for (ax, ay), (bx, by) in ((outer[0], outer[1]), (outer[3], outer[2])):
                    ops.append(("disc", 2, 0.012 * min(w, h), (ax + (bx - ax) * t, (ay + by) / 2 + (inner[0][1] - outer[0][1]) / 2 * (1 if ay == outer[0][1] else -1))))
            cx, base = x0 + w / 2, y0 + (1 - 0.1) * h
            kind = (i + j) % 3
            if kind == 0:
                _cypress(ops, cx, base, h * 0.72, w * 0.2, lw)
                for s in (-1, 1):
                    flower(ops, cx + s * w * 0.3, base - h * 0.08, w * 0.07, "tulip", -math.pi / 2, 2, 3, lw * 0.8)
                    ops.append(("line", 1, lw, [(cx + s * w * 0.3, base), (cx + s * w * 0.3, base - h * 0.08)]))
            elif kind == 1:
                _tree(ops, cx, base, h * 0.74, w * 0.36, lw, kinds[(i + 2 * j) % 3])
            else:
                _vase(ops, cx, base, h * 0.78, w * 0.4, lw)
    return render(ops, 1.0, 0)


# ---- Kashmiri fields ------------------------------------------------------------------------

def millefleur(seed=5, rows=4, cols=4, lw=0.0026):
    """Kashmiri millefleur: rows of small flowering plants in a half-drop, each a different
    flower on a curving stem with paired leaves."""
    r = np.random.default_rng(seed)
    rows, cols = max(2, int(rows) // 2 * 2), int(cols)
    ops = []
    hh = 0.78 / rows
    kinds = ("rose", "tulip", "carnation", "five", "daisy", "kiku")
    for j in range(rows):
        for i in range(-1, cols + 1):
            cx = (i + 0.5 + 0.5 * (j % 2)) / cols
            base = (j + 0.92) / rows
            kind = kinds[int(r.integers(len(kinds)))]
            lean = r.uniform(-0.25, 0.25)
            top = (cx + lean * hh * 0.4, base - hh * 0.8)
            stem = qbez((cx, base), (cx - lean * hh * 0.3, base - hh * 0.45), top, 18)
            ops.append(("line", 1, lw * 1.6, stem))
            for q, t in enumerate((0.35, 0.6)):
                x, y = stem[int(t * 17)]
                for s in (-1, 1):
                    leaf(ops, x, y, -math.pi / 2 + s * (1.0 - 0.25 * q), hh * (0.3 - 0.06 * q), hh * 0.12, 3, lw * 0.7)
            fx, fy = stem[int(0.5 * 17)]
            side = 1 if r.random() < 0.5 else -1
            bud = (fx + side * hh * 0.18, fy - hh * 0.12)
            ops.append(("line", 1, lw, qbez((fx, fy), (fx + side * hh * 0.12, fy), bud, 8)))
            flower(ops, bud[0], bud[1], hh * 0.07, "tulip", -math.pi / 2 + side * 0.5, 3, 2, lw * 0.7)
            flower(ops, top[0], top[1], hh * (0.17 if kind not in ("tulip", "carnation") else 0.2), kind,
                   -math.pi / 2 if kind in ("tulip", "carnation") else r.uniform(0, 1), 2, 3, lw * 0.8)
            for s in (-1, 1):
                ops.append(("line", 1, lw, [(cx + s * hh * 0.04 * t, base + hh * 0.02 * math.sin(t * 3)) for t in np.linspace(0, 1.5, 6)]))
    return render(ops, 1.0, 0)


def chinar_trellis(k=2, amp=0.5, lw=0.0028):
    """Chinar trellis: leafy vines in a diamond lattice, a chinar leaf in every diamond, facing
    up and down by rows, and small rosettes where the vines cross."""
    k = int(k)
    u = 1 / k
    stems, ops = [], []
    for c in range(-2 * k - 1, 2 * k + 2):
        for sgn in (1, -1):
            pts = []
            for t in np.linspace(-0.1, 1.1, 220):
                x = t
                y = sgn * t + c * u
                off = amp * 0.03 * u * math.sin(TAU * t * k * 2)
                pts.append((x + off, y - off))
            stems.append(("line", 1, lw * 2.6, pts))
            for q in range(1, 22, 2):
                x, y = pts[q * 10]
                leaf(ops, x, y, math.atan2(sgn, 1) + (1.2 if q % 4 == 1 else -1.9), 0.05 * u, 0.02 * u, 3, lw * 0.6)
    for j in range(-1, 2 * k + 1):
        for i in range(-1, k + 1):
            cx = (i + 0.5 * (j % 2)) * u
            cy = j * u / 2
            up = j % 2 == 0
            chinar(ops, cx, cy + (0.06 if up else -0.06) * u, 0.16 * u, -math.pi / 2 if up else math.pi / 2, 2, 3, lw)
            x2, y2 = cx + 0.5 * u, cy
            rosette(ops, x2 - 0.25 * u, y2 - 0.25 * u, 0.06 * u, 8, 3, 2, lw * 0.8)
    return render(stems + ops, 1.0, 0)


def kashmir_boteh(seed=4, rows=4, cols=3, lw=0.0028):
    """Kashmir boteh: large paisleys in rows facing left and right in turn, each holding a
    flower, with flowering sprigs in between."""
    r = np.random.default_rng(seed)
    rows, cols = max(2, int(rows) // 2 * 2), int(cols)
    ops = []
    R = 0.24 / max(rows * 0.8, cols)
    for j in range(rows):
        for i in range(-1, cols + 1):
            cx = (i + 0.5 + 0.5 * (j % 2)) / cols
            cy = (j + 0.66) / rows
            boteh(ops, cx, cy, R, R * 2.3, 1.15, j % 2 == 1, lw, 1)
            sx, sy = cx + 0.5 / cols, cy - 0.22 / rows
            ops.append(("line", 1, lw, [(sx, sy + 0.12 / rows), (sx, sy - 0.04 / rows)]))
            for s in (-1, 1):
                leaf(ops, sx, sy + 0.05 / rows, -math.pi / 2 + s * 0.9, 0.08 / rows, 0.035 / rows, 3, lw * 0.7)
            flower(ops, sx, sy - 0.06 / rows, 0.045 / rows, ("five", "sakura")[int(r.integers(2))], 0.2, 2, 3, lw * 0.7)
    return render(ops, 1.0, 0)


# ---- Village and tribal fields --------------------------------------------------------------

def _octagon(cx, cy, w, h, cut=0.3):
    c = cut
    return [(cx - w * (0.5 - c), cy - h / 2), (cx + w * (0.5 - c), cy - h / 2), (cx + w / 2, cy - h * (0.5 - c)), (cx + w / 2, cy + h * (0.5 - c)),
            (cx + w * (0.5 - c), cy + h / 2), (cx - w * (0.5 - c), cy + h / 2), (cx - w / 2, cy + h * (0.5 - c)), (cx - w / 2, cy - h * (0.5 - c))]


def turkmen_gul(cols=2, rows=3, lines=1, lw=0.004):
    """Turkmen guls (Tekke): elongated octagons quartered in two colours, a small trefoil in each
    quarter, minor guls between, and lines joining the gul centres."""
    cols, rows = int(cols), int(rows)
    ops = []
    w, h = 1 / cols, 1 / rows
    if lines:
        for i in range(cols + 1):
            ops.append(("line", 1, lw * 1.4, [((i + 0.5) * w, -0.1), ((i + 0.5) * w, 1.1)]))
        for j in range(rows + 1):
            ops.append(("line", 1, lw * 1.4, [(-0.1, (j + 0.5) * h), (1.1, (j + 0.5) * h)]))
    for j in range(-1, rows + 1):
        for i in range(-1, cols + 1):
            cx, cy = (i + 0.5) * w, (j + 0.5) * h
            gw, gh = 0.7 * w, 0.62 * h
            O = _octagon(cx, cy, gw, gh, 0.28)
            _shape(ops, _octagon(cx, cy, gw * 1.1, gh * 1.12, 0.28), 0, lw)
            _shape(ops, O, 2, lw)
            # quarters: the diagonal pair in fill B
            for qx, qy in ((1, -1), (-1, 1)):
                quad = [(cx, cy), (cx + qx * gw / 2, cy), (cx + qx * gw / 2, cy + qy * gh * (0.5 - 0.28)), (cx + qx * gw * (0.5 - 0.28), cy + qy * gh / 2), (cx, cy + qy * gh / 2)]
                _shape(ops, quad, 3, lw)
            ops.append(("line", 1, lw, [(cx - gw / 2, cy), (cx + gw / 2, cy)]))
            ops.append(("line", 1, lw, [(cx, cy - gh / 2), (cx, cy + gh / 2)]))
            for qx in (-1, 1):
                for qy in (-1, 1):
                    tx, ty = cx + qx * gw * 0.24, cy + qy * gh * 0.24
                    for q in range(3):
                        an = math.atan2(qy, qx) + (q - 1) * 0.9
                        ops.append(("line", 1, lw * 1.2, [(tx, ty), (tx + 0.05 * w * math.cos(an), ty + 0.05 * h * math.sin(an))]))
                        ops.append(("disc", 1, 0.012 * w, (tx + 0.06 * w * math.cos(an), ty + 0.06 * h * math.sin(an))))
            core = _octagon(cx, cy, gw * 0.22, gh * 0.22, 0.3)
            _shape(ops, core, 0, lw)
            ops.append(("disc", 1, 0.02 * w, (cx, cy)))
            for (ex, ey) in ((cx + gw * 0.56, cy), (cx - gw * 0.56, cy), (cx, cy + gh * 0.58), (cx, cy - gh * 0.58)):
                ops.append(("poly", 1, [(ex - 0.018 * w, ey), (ex, ey - 0.018 * h), (ex + 0.018 * w, ey), (ex, ey + 0.018 * h)]))
            # minor gul (chemche) at the cell corner
            mx, my = cx + w / 2, cy + h / 2
            s1, s2 = 0.13 * w, 0.045 * w
            cross = [(mx - s2, my - s1), (mx + s2, my - s1), (mx + s2, my - s2), (mx + s1, my - s2), (mx + s1, my + s2), (mx + s2, my + s2),
                     (mx + s2, my + s1), (mx - s2, my + s1), (mx - s2, my + s2), (mx - s1, my + s2), (mx - s1, my - s2), (mx - s2, my - s2)]
            _shape(ops, cross, 3, lw)
            _shape(ops, [(mx - 0.06 * w, my), (mx, my - 0.06 * w), (mx + 0.06 * w, my), (mx, my + 0.06 * w)], 2, lw)
    return render(ops, 1.0, 0)


def _star8(cx, cy, R, r):
    pts = []
    for q in range(16):
        a = -math.pi / 2 + TAU * q / 16
        rr = R if q % 2 == 0 else r
        pts.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
    return pts


def _latch(ops, x, y, s, ang, idx, lw):
    """A latch hook: a short arm ending in a hook that turns back."""
    f = frame(x, y, ang)
    pts = [f(0, -0.18 * s), f(0.7 * s, -0.18 * s), f(0.7 * s, -0.6 * s), f(1.05 * s, -0.6 * s), f(1.05 * s, 0.18 * s), f(0, 0.18 * s)]
    _shape(ops, pts, idx, lw)


def caucasian_stars(k=2, hooks=1, lw=0.004):
    """Caucasian stars (Kazak, Shirvan): large eight-point stars with an octagon heart, small
    hooked diamonds between, latch hooks and little S-motifs scattered over the field."""
    k = int(k)
    u = 1 / k
    ops = []
    for j in range(-1, k + 1):
        for i in range(-1, k + 1):
            cx, cy = (i + 0.5) * u, (j + 0.5) * u
            _shape(ops, _star8(cx, cy, 0.4 * u, 0.25 * u), 2, lw)
            _shape(ops, _octagon(cx, cy, 0.3 * u, 0.3 * u, 0.29), 3, lw)
            _shape(ops, _star8(cx, cy, 0.13 * u, 0.07 * u), 2, lw)
            ops.append(("disc", 1, 0.03 * u, (cx, cy)))
            if hooks:
                for q in range(8):
                    a = -math.pi / 2 + TAU * q / 8
                    _latch(ops, cx + 0.4 * u * math.cos(a), cy + 0.4 * u * math.sin(a), 0.06 * u, a, 3, lw * 0.8)
            mx, my = cx + u / 2, cy + u / 2
            d = 0.12 * u
            _shape(ops, [(mx - d, my), (mx, my - d), (mx + d, my), (mx, my + d)], 3, lw)
            _shape(ops, [(mx - d * 0.45, my), (mx, my - d * 0.45), (mx + d * 0.45, my), (mx, my + d * 0.45)], 2, lw)
            for q in range(4):
                a = q * math.pi / 2
                _latch(ops, mx + d * math.cos(a), my + d * math.sin(a), 0.035 * u, a + math.pi / 4, 2, lw * 0.7)
            for sx, sy in ((cx + u / 2, cy), (cx, cy + u / 2)):
                s = 0.03 * u
                ops.append(("line", 1, lw * 2, [(sx - s, sy - 1.6 * s), (sx + s, sy - 1.6 * s), (sx + s, sy), (sx - s, sy), (sx - s, sy + 1.6 * s), (sx + s, sy + 1.6 * s)]))
    return render(ops, 1.0, 0)


# ---- Medallions ------------------------------------------------------------------------------

def toranj(lobes=16, pendants=1, rings=3, lw=0.003):
    """Toranj: the Persian central medallion. A lobed outer edge with pointed peaks and little
    finials, a band of palmettes on an arabesque ring, a star, a lobed heart and a rosette,
    with a cartouche and palmette pendant above and below."""
    lobes = int(lobes)
    ops = []
    c = 0.5
    R = 0.3 if pendants else 0.46
    if pendants:
        for s in (-1, 1):
            py = c + s * (R + 0.07)
            ops.append(("line", 1, lw * 2.5, [(c, c + s * R * 0.95), (c, py)]))
            _shape(ops, lobed(c, py, 0.075, 8, 0.2, 1.2, 0.048), 2, lw)
            rosette(ops, c, py, 0.03, 6, 2, 3, lw * 0.8)
            palmette(ops, c, py + s * 0.04, s * math.pi / 2, 0.075, 0.085, 2, 3, lw, 5)
            for t in (-1, 1):
                leaf(ops, c, c + s * (R + 0.02), s * math.pi / 2 + t * 1.0, 0.05, 0.02, 2, lw * 0.8)
    outer = lobed(c, c, R, lobes, 0.12, 1.6)
    for q in range(lobes):
        a = -math.pi / 2 + TAU * q / lobes
        fx, fy = c + R * 1.02 * math.cos(a), c + R * 1.02 * math.sin(a)
        _shape(ops, petal_pts(fx, fy, a, R * 0.09, R * 0.05, "pointed"), 2, lw * 0.8)
    # a frame in fill A round a body in fill B, so the medallion stands on its own over any field
    _shape(ops, outer, 2, lw * 1.2)
    _shape(ops, lobed(c, c, R * 0.93, lobes, 0.12, 1.6), 3, lw)
    ring_line(ops, c, c, R * 0.78, lw * 1.2)
    ring_line(ops, c, c, R * 0.74, lw)
    n = lobes // 2
    vine = [(c + R * (0.66 + 0.04 * math.sin(n * 2 * a)) * math.cos(a), c + R * (0.66 + 0.04 * math.sin(n * 2 * a)) * math.sin(a)) for a in np.linspace(0, TAU, 400)]
    ops.append(("line", 1, lw * 1.4, vine))
    for q in range(n):
        a = -math.pi / 2 + TAU * q / n
        palmette(ops, c + R * 0.46 * math.cos(a), c + R * 0.46 * math.sin(a), a, R * 0.32, R * 0.24, 2, 3, lw * 0.8, 5)
        a2 = a + math.pi / n
        rosette(ops, c + R * 0.84 * math.cos(a2), c + R * 0.84 * math.sin(a2), R * 0.06, 6, 2, 3, lw * 0.7)
        leaf(ops, c + R * 0.66 * math.cos(a2), c + R * 0.66 * math.sin(a2), a2 + 0.8, R * 0.12, R * 0.05, 3, lw * 0.7)
    if rings >= 2:
        _shape(ops, lobed(c, c, R * 0.42, n, 0.22, 1.2, rot=-math.pi / 2 + math.pi / n), 2, lw)
    if rings >= 3:
        _shape(ops, [(c + R * (0.34 if q % 2 == 0 else 0.22) * math.cos(-math.pi / 2 + TAU * q / (2 * n)),
                      c + R * (0.34 if q % 2 == 0 else 0.22) * math.sin(-math.pi / 2 + TAU * q / (2 * n))) for q in range(2 * n)], 3, lw)
    rosette(ops, c, c, R * 0.2, 8, 2, 3, lw)
    return render(ops, 1.0, 0)


def kashmir_medallion(leaves=8, wreath=1, lw=0.003):
    """Kashmiri medallion: a full-blown rosette, chinar leaves radiating between flowers on
    curving stems, all inside a wreath of small leaves."""
    leaves = int(leaves)
    ops = []
    c = 0.5
    R = 0.45
    if wreath:
        ring_line(ops, c, c, R * 0.9, lw * 2)
        for q in range(48):
            a = TAU * q / 48
            x, y = c + R * 0.9 * math.cos(a), c + R * 0.9 * math.sin(a)
            for s in (-1, 1):
                leaf(ops, x, y, a + math.pi / 2 + s * 0.6 + (0.5 if s > 0 else -0.5) * 0, R * 0.09, R * 0.035, 3 if q % 2 else 2, lw * 0.6)
        for q in range(12):
            a = TAU * (q + 0.5) / 12
            flower(ops, c + R * 0.9 * math.cos(a), c + R * 0.9 * math.sin(a), R * 0.045, "five", a, 2, 3, lw * 0.7)
    for q in range(leaves):
        a = -math.pi / 2 + TAU * q / leaves
        chinar(ops, c + R * 0.36 * math.cos(a), c + R * 0.36 * math.sin(a), R * 0.3, a, 2, 3, lw)
        a2 = a + math.pi / leaves
        tip = (c + R * 0.68 * math.cos(a2), c + R * 0.68 * math.sin(a2))
        ops.append(("line", 1, lw * 1.2, qbez((c + R * 0.25 * math.cos(a2), c + R * 0.25 * math.sin(a2)),
                                             (c + R * 0.5 * math.cos(a2 + 0.25), c + R * 0.5 * math.sin(a2 + 0.25)), tip, 14)))
        flower(ops, tip[0], tip[1], R * 0.1, ("rose", "carnation", "tulip", "five")[q % 4], a2, 2, 3, lw * 0.8)
    rosette(ops, c, c, R * 0.24, 12, 2, 3, lw)
    return render(ops, 1.0, 0)


def heriz_medallion(arms=1, hooks=1, lw=0.005):
    """Heriz medallion: a bold angular star-octagon with anchor arms on the axes, an inner
    stepped star and a cross at its heart, its edge hooked."""
    ops = []
    c = 0.5
    R = 0.3

    def oct_pts(r):
        return [(c + r * math.cos(math.pi / 8 + TAU * q / 8), c + r * math.sin(math.pi / 8 + TAU * q / 8)) for q in range(8)]
    if arms:
        for q in range(4):
            a = q * math.pi / 2
            f = frame(c, c, a)
            arm = [f(R * 0.7, -0.035), f(0.4, -0.035), f(0.4, -0.09), f(0.46, -0.09), f(0.46, 0.09), f(0.4, 0.09), f(0.4, 0.035), f(R * 0.7, 0.035)]
            _shape(ops, arm, 3, lw)
            _shape(ops, [f(0.415, -0.06), f(0.445, -0.06), f(0.445, 0.06), f(0.415, 0.06)], 2, lw * 0.6)
    O = oct_pts(R)
    _shape(ops, O, 2, lw)
    if hooks:
        for q in range(8):
            (ax, ay), (bx, by) = O[q], O[(q + 1) % 8]
            for t in (0.25, 0.5, 0.75):
                x, y = ax + (bx - ax) * t, ay + (by - ay) * t
                an = math.atan2(y - c, x - c)
                _latch(ops, x, y, 0.03, an, 2, lw * 0.6)
    _shape(ops, oct_pts(R * 0.78), 3, lw)
    st = _star8(c, c, R * 0.66, R * 0.42)
    _shape(ops, st, 2, lw)
    _shape(ops, oct_pts(R * 0.34), 3, lw)
    s1, s2 = R * 0.26, R * 0.08
    _shape(ops, [(c - s2, c - s1), (c + s2, c - s1), (c + s2, c - s2), (c + s1, c - s2), (c + s1, c + s2), (c + s2, c + s2),
                 (c + s2, c + s1), (c - s2, c + s1), (c - s2, c + s2), (c - s1, c + s2), (c - s1, c - s2), (c - s2, c - s2)], 2, lw)
    _shape(ops, [(c - s2, c), (c, c - s2), (c + s2, c), (c, c + s2)], 3, lw * 0.6)
    for q in range(8):
        a = TAU * q / 8
        ops.append(("disc", 1, 0.012, (c + R * 0.88 * math.cos(a + math.pi / 8), c + R * 0.88 * math.sin(a + math.pi / 8))))
    return render(ops, 1.0, 0)


def tree_of_life(branches=4, birds=0, lw=0.003):
    """Tree of life: a trunk rising from a vase, branches curling out in pairs to flowers and
    buds, leaves all along, a palmette crown."""
    branches = int(branches)
    ops = []
    c = 0.5
    base, top = 0.84, 0.1
    _vase_only(ops, c, base + 0.1, 0.16, 0.2, lw)
    trunk = [(c + 0.012 * math.sin(t * 9), base - (base - top) * t) for t in np.linspace(0, 0.92, 40)]
    _shape(ops, ribbon(trunk, lambda t: (0.022 * (1 - 0.7 * t) + 0.004, 0.022 * (1 - 0.7 * t) + 0.004)), 3, lw)
    for q in range(branches):
        t = 0.15 + 0.7 * q / max(1, branches - 1)
        y = base - (base - top) * t
        reach = 0.36 * (1 - 0.55 * t)
        for s in (-1, 1):
            tip = (c + s * reach, y - 0.1)
            br = qbez((c, y), (c + s * reach * 0.6, y + 0.02), tip, 20)
            _shape(ops, ribbon(br, lambda t: (0.008 * (1 - t) + 0.002, 0.008 * (1 - t) + 0.002)), 3, lw * 0.7)
            ops.append(("line", 1, lw * 1.2, [tip] + spiral(tip[0] - s * 0.025, tip[1] + 0.02, 0.025, 1.0, 0 if s < 0 else math.pi, s)))
            flower(ops, br[13][0], br[13][1] - 0.035, 0.035, ("tulip", "carnation")[q % 2], -math.pi / 2, 2, 3, lw * 0.8)
            ops.append(("line", 1, lw, [br[13], (br[13][0], br[13][1] - 0.02)]))
            rosette(ops, tip[0], tip[1], 0.06 * (1 - 0.3 * t), 8, 2, 3, lw * 0.8)
            for k in (3, 5, 7, 9, 11, 15, 17):
                x, y2 = br[k]
                leaf(ops, x, y2, -math.pi / 2 + s * 0.4 + (0.9 if k % 4 == 1 else -0.5) * s, 0.055, 0.022, 2 if k % 4 == 3 else 3, lw * 0.6)
    palmette(ops, c, top + 0.14, -math.pi / 2, 0.16, 0.2, 2, 3, lw, 7)
    return render(ops, 1.0, 0)


def _vase_only(ops, cx, base, h, w, lw):
    body = [(cx + w * 0.5 * math.sin(math.pi * t) ** 0.7 * (0.6 + 0.4 * t), base - h * t) for t in np.linspace(0, 1, 18)]
    body += [(2 * cx - x, y) for x, y in body[::-1]]
    _shape(ops, body, 3, lw)
    _shape(ops, [(cx + (x - cx) * 0.55, base - (base - y) * 0.8 - h * 0.08) for x, y in body], 2, lw * 0.7)
    for s in (-1, 1):
        ops.append(("line", 1, lw * 1.6, [(cx + s * w * (0.38 + 0.14 * math.sin(a)), base - h * (0.45 + 0.25 * math.cos(a))) for a in np.linspace(0, math.pi, 12)]))


# ---- Borders (one period across, aspect high) ----------------------------------------------

BAR = 0.06


def _rules(ops, H, idx=3):
    r = H * BAR
    ops.append(("poly", idx, [(-0.1, 0), (1.1, 0), (1.1, r), (-0.1, r)]))
    ops.append(("poly", idx, [(-0.1, H - r), (1.1, H - r), (1.1, H), (-0.1, H)]))
    ops.append(("line", 1, 0.004, [(-0.1, r), (1.1, r)]))
    ops.append(("line", 1, 0.004, [(-0.1, H - r), (1.1, H - r)]))


def herati_border(count=2, aspect=0.32, lw=0.003):
    """The Herati main border ("turtle"): a vine weaving along the border, palmettes in the
    bays it leaves, rosettes where it crosses the middle, lancet leaves along it."""
    c = int(count)
    H = aspect
    ops = []
    _rules(ops, H)
    mid, amp = H / 2, H * 0.22
    vy = lambda x: mid + amp * math.sin(TAU * c * x)
    ops.append(("line", 1, lw * 2.4, [(x, vy(x)) for x in np.linspace(-0.05, 1.05, 300)]))
    for q in range(2 * c):
        x = (q + 0.25) / (2 * c)
        up = q % 2 == 0      # the vine is low here (y large): a palmette hangs from the top
        y0 = H * BAR + 0.012 if up else H - H * BAR - 0.012
        palmette(ops, x, y0, math.pi / 2 if up else -math.pi / 2, H * 0.42, H * 0.4, 2, 3, lw, 5)
        xr = (q + 0.75) / (2 * c)
        rosette(ops, xr, vy(xr), H * 0.12, 8, 2, 3, lw * 0.9)
        for s in (-1, 1):
            x0 = xr + s * 0.09 / c
            y1 = vy(x0)
            lancet(ops, (x0, y1), (x0 + s * 0.11 / c, y1 + (H * 0.18 if (q % 2) else -H * 0.18)), 0.2 * s, H * 0.055, 3, None, lw * 0.8, 5)
    return render(ops, H, 0)


def reciprocal_guard(count=8, aspect=0.16, lw=0.003):
    """Reciprocal trefoil guard: trefoils from the top in one colour lock between trefoils from
    the bottom in the other."""
    c = int(count)
    H = aspect
    ops = []
    w = 1 / c
    for q in range(-1, c + 1):
        for top in (True, False):
            x = (q + (0 if top else 0.5)) * w + w / 2
            s = 1 if top else -1
            y0 = 0 if top else H
            idx = 2 if top else 3
            stem_end = y0 + s * H * 0.48
            ops.append(("poly", idx, [(x - w * 0.12, y0), (x + w * 0.12, y0), (x + w * 0.12, stem_end), (x - w * 0.12, stem_end)]))
            ops.append(("poly", idx, [(x - w * 0.42, y0), (x + w * 0.42, y0), (x + w * 0.12, y0 + s * H * 0.22), (x - w * 0.12, y0 + s * H * 0.22)]))
            r = w * 0.17
            for dx, dy in ((0, 0.62), (-0.2, 0.5), (0.2, 0.5)):
                ops.append(("disc", idx, r, (x + dx * w, y0 + s * H * dy)))
    for q in range(-1, c + 1):
        for top in (True, False):
            x = (q + (0 if top else 0.5)) * w + w / 2
            s = 1 if top else -1
            y0 = 0 if top else H
            ops.append(("line", 1, lw, [(x, y0 + s * H * 0.1), (x, y0 + s * H * 0.5)]))
    ops.append(("line", 1, lw * 1.5, [(-0.1, 0.002), (1.1, 0.002)]))
    ops.append(("line", 1, lw * 1.5, [(-0.1, H - 0.002), (1.1, H - 0.002)]))
    return render(ops, H, 0)


def pearl_guard(count=10, aspect=0.12, lw=0.003):
    """Pearl guard: small rosettes and lozenges in turn between two thin rules."""
    c = int(count)
    H = aspect
    ops = []
    _rules(ops, H, 3)
    w = 1 / c
    for q in range(-1, c + 1):
        x = (q + 0.5) * w
        rosette(ops, x, H / 2, min(w, H) * 0.3, 6, 2, 3, lw * 0.7)
        x2 = x + w / 2
        d = min(w, H) * 0.22
        _shape(ops, [(x2 - d * 0.6, H / 2), (x2, H / 2 - d), (x2 + d * 0.6, H / 2), (x2, H / 2 + d)], 3, lw * 0.7)
    return render(ops, H, 0)


def boteh_border(count=4, aspect=0.3, lw=0.003):
    """Boteh border: paisleys along the border nodding left and right by turns, with small
    flowers between them."""
    c = int(count)
    H = aspect
    ops = []
    _rules(ops, H)
    w = 1 / c
    R = min(w, H) * 0.2
    for q in range(-1, c + 1):
        x = (q + 0.5) * w
        boteh(ops, x - (0.15 if q % 2 else -0.15) * w, H * 0.66, R, R * 2.2, 1.1, q % 2 == 1, lw, 1)
        flower(ops, x + w / 2, H / 2, R * 0.45, "five", 0.3, 2, 3, lw * 0.7)
    return render(ops, H, 0)


def running_dog(count=5, aspect=0.2, lw=0.004):
    """Running dog: the hooked wave of Caucasian borders, a squared scroll running along a
    band, reciprocal in two colours."""
    c = int(count)
    H = aspect
    ops = []
    ops.append(("poly", 3, [(-0.1, 0), (1.1, 0), (1.1, H), (-0.1, H)]))
    w = 1 / c
    for q in range(-1, c + 1):
        x0 = q * w
        b = H * 0.14
        pts = [(x0, H - b), (x0 + w * 0.18, H - b), (x0 + w * 0.18, b), (x0 + w * 0.82, b), (x0 + w * 0.82, H * 0.62),
               (x0 + w * 0.46, H * 0.62), (x0 + w * 0.46, H * 0.42), (x0 + w * 0.62, H * 0.42), (x0 + w * 0.62, H * 0.32),
               (x0 + w * 0.34, H * 0.32), (x0 + w * 0.34, H * 0.74), (x0 + w * 0.82, H * 0.74), (x0 + w * 0.82, H - b), (x0 + w, H - b),
               (x0 + w, H), (x0, H)]
        _shape(ops, pts, 2, lw)
    ops.append(("line", 1, lw * 1.2, [(-0.1, 0.002), (1.1, 0.002)]))
    return render(ops, H, 0)


def kufic_border(count=3, aspect=0.26, lw=0.004):
    """Pseudo-Kufic border: tall stems rising from a base bar, their tops turned into hooks
    and knots, as in early Anatolian and Persian rugs."""
    c = int(count)
    H = aspect
    ops = []
    _rules(ops, H)
    w = 1 / c
    b0, b1 = H * 0.66, H * 0.8
    ops.append(("poly", 2, [(-0.1, b0), (1.1, b0), (1.1, b1), (-0.1, b1)]))
    for q in range(-1, c + 1):
        x = q * w
        for k, sx in enumerate((0.2, 0.5, 0.8)):
            xs = x + sx * w
            sw = w * 0.07
            top = H * (0.2 if k != 1 else 0.14)
            _shape(ops, [(xs - sw, b0), (xs - sw, top), (xs + sw, top), (xs + sw, b0)], 2, lw)
            if k == 1:
                _shape(ops, [(xs - w * 0.13, top), (xs + w * 0.13, top), (xs + w * 0.13, top + H * 0.09), (xs - w * 0.13, top + H * 0.09)], 2, lw)
                _shape(ops, [(xs - w * 0.04, top + H * 0.025), (xs + w * 0.04, top + H * 0.025), (xs + w * 0.04, top + H * 0.065), (xs - w * 0.04, top + H * 0.065)], 3, lw * 0.6)
            else:
                d = 1 if k == 0 else -1
                _shape(ops, [(xs - sw, top), (xs + d * w * 0.15, top), (xs + d * w * 0.15, top + H * 0.14), (xs + d * w * 0.08, top + H * 0.14),
                             (xs + d * w * 0.08, top + H * 0.07), (xs + sw * d, top + H * 0.07)], 2, lw)
        _shape(ops, [(x + 0.35 * w, H * 0.5), (x + 0.38 * w, H * 0.44), (x + 0.41 * w, H * 0.5), (x + 0.38 * w, H * 0.56)], 3, lw * 0.6)
        _shape(ops, [(x + 0.62 * w, H * 0.5), (x + 0.65 * w, H * 0.44), (x + 0.68 * w, H * 0.5), (x + 0.65 * w, H * 0.56)], 3, lw * 0.6)
    return render(ops, H, 0)


# ---- Library ----------------------------------------------------------------------------------

S = G.spec
CELL_SPECS = [
    S("rug_herati", herati, "Herati (Fish) Field", PERSIAN, False, [("k", "Repeats", 1, 4, 1), ("leaves", "Leaf width", 0, 1.6, 0.05), ("frame_", "Diamond", 0, 1, 1)]),
    S("rug_mina_khani", mina_khani, "Mina Khani Field", PERSIAN, False, [("k", "Repeats", 1, 4, 1), ("leaves", "Leaves", 0, 1, 1)]),
    S("rug_shah_abbasi", shah_abbasi, "Shah Abbasi Arabesque", PERSIAN, False, [("k", "Repeats", 1, 3, 1), ("amp", "Swell", 0.3, 0.95, 0.01), ("tendrils", "Tendrils", 0, 1, 1)]),
    S("rug_garden", garden, "Garden Panels (Khesti)", PERSIAN, False, [("cols", "Across", 2, 5, 1), ("rows", "Down", 1, 4, 1)]),
    S("rug_millefleur", millefleur, "Kashmiri Millefleur", KASHMIR, False, [("seed", "Seed", 1, 99, 1), ("rows", "Rows", 2, 8, 2), ("cols", "Across", 2, 7, 1)]),
    S("rug_chinar", chinar_trellis, "Chinar Leaf Trellis", KASHMIR, False, [("k", "Repeats", 1, 3, 1), ("amp", "Wave", 0, 1.5, 0.05)]),
    S("rug_kashmir_boteh", kashmir_boteh, "Kashmir Boteh Field", KASHMIR, False, [("seed", "Seed", 1, 99, 1), ("rows", "Rows", 2, 8, 2), ("cols", "Across", 1, 6, 1)]),
    S("rug_turkmen_gul", turkmen_gul, "Turkmen Gul (Tekke)", VILLAGE, True, [("cols", "Across", 1, 4, 1), ("rows", "Down", 1, 6, 1), ("lines", "Lines", 0, 1, 1)]),
    S("rug_caucasian_stars", caucasian_stars, "Caucasian Stars (Kazak)", VILLAGE, True, [("k", "Repeats", 1, 4, 1), ("hooks", "Latch hooks", 0, 1, 1)]),
]
STAMP_SPECS = [
    S("rug_toranj", toranj, "Toranj Medallion", PERSIAN, False, [("lobes", "Lobes", 8, 28, 2), ("pendants", "Pendants", 0, 1, 1), ("rings", "Inner rings", 1, 3, 1)]),
    S("rug_kashmir_medallion", kashmir_medallion, "Kashmiri Medallion", KASHMIR, False, [("leaves", "Chinar leaves", 4, 12, 1), ("wreath", "Wreath", 0, 1, 1)]),
    S("rug_tree_of_life", tree_of_life, "Tree of Life", KASHMIR, False, [("branches", "Branches", 2, 6, 1)]),
    S("rug_heriz", heriz_medallion, "Heriz Medallion", VILLAGE, True, [("arms", "Anchor arms", 0, 1, 1), ("hooks", "Hooks", 0, 1, 1)]),
]
BAND_SPECS = [
    S("rug_herati_border", herati_border, "Herati Border", PERSIAN, False, [("count", "Repeats", 1, 4, 1), ("aspect", "Depth", 0.2, 0.45, 0.01)]),
    S("rug_reciprocal", reciprocal_guard, "Reciprocal Trefoil Guard", PERSIAN, False, [("count", "Repeats", 4, 16, 1), ("aspect", "Depth", 0.1, 0.25, 0.01)]),
    S("rug_pearl_guard", pearl_guard, "Pearl Guard", PERSIAN, False, [("count", "Repeats", 4, 20, 1), ("aspect", "Depth", 0.08, 0.2, 0.01)]),
    S("rug_boteh_border", boteh_border, "Boteh Border", KASHMIR, False, [("count", "Repeats", 2, 8, 1), ("aspect", "Depth", 0.2, 0.4, 0.01)]),
    S("rug_running_dog", running_dog, "Running Dog Border", VILLAGE, True, [("count", "Repeats", 2, 10, 1), ("aspect", "Depth", 0.12, 0.3, 0.01)]),
    S("rug_kufic", kufic_border, "Kufic Border", VILLAGE, True, [("count", "Repeats", 1, 6, 1), ("aspect", "Depth", 0.18, 0.4, 0.01)]),
]
