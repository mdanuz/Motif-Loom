"""More carpet traditions: Chinese and Tibetan, Moroccan, Anatolian, Qashqai and Gabbeh,
French Aubusson and the Indian dhurrie. Same contract and helpers as gen_carpets.

Chinese (Peking, Ningxia)   shou roundel, auspicious clouds, key-fret border
Tibetan                     tiger stripes, double vajra (dorje), wave-and-cloud border
Moroccan                    Beni Ourain lozenges, Berber diamond band
Anatolian                   Star Ushak medallion, Lotto arabesque, kilim stepped diamonds,
                            kilim zigzag band
Qashqai and Gabbeh          stacked lozenge medallion, tribal small-motif field, Gabbeh abrash
Aubusson                    rococo cartouche, flower sprays, rose-and-ribbon border
Dhurrie                     banded flat-weave stripes
"""
import math

import numpy as np

import gen_patterns as G
from gen_world import TAU, render, petal_pts, _shape, leaf, disc, flower, boteh, fbm, scatter
from gen_carpets import frame, qbez, ribbon, rosette, palmette, spiral, lobed, ring_line, _rules, _latch, _octagon, _star8

CHINA = "Carpets: Chinese & Tibetan"
MOROCCO = "Carpets: Moroccan & Anatolian"
TRIBAL = "Carpets: Village & Tribal"
EUROPE = "Carpets: European"
INDIA = "Carpets: Kashmiri"
N = G.N


def grid(aspect=1.0):
    h = round(N * aspect)
    y, x = np.mgrid[0:h, 0:N]
    return (x + 0.5) / N, (y + 0.5) / N


# ---- Chinese and Tibetan ----------------------------------------------------------------------

def _ruyi(ops, cx, cy, R, ang, idx, lw):
    """A ruyi cloud head: three spiralling lobes on a pointed base, facing ang."""
    f = frame(cx, cy, ang)
    pts = []
    for phi in np.linspace(-2.4, 2.4, 120):
        lob = 0.78 + 0.22 * abs(math.cos(phi * 3 / 2.4 * math.pi / 2)) ** 0.5
        r = R * lob * (0.55 + 0.45 * math.cos(phi / 2.4 * math.pi / 2))
        pts.append(f(r * math.cos(phi), r * math.sin(phi)))
    pts.append(f(-R * 0.55, 0))
    _shape(ops, pts, idx, lw)
    for k in (-1, 0, 1):
        a = k * 1.25
        ox, oy = 0.55 * R * math.cos(a), 0.55 * R * math.sin(a)
        c = f(ox, oy)
        ops.append(("line", 1, lw, spiral(c[0], c[1], R * 0.2, 1.3, ang + a + math.pi, 1)))


def shou_medallion(clouds=8, ring=1, lw=0.004):
    """Chinese roundel: a symmetrical shou (long life) sign built from key-fret bars, inside a
    ring of ruyi cloud heads."""
    clouds = int(clouds)
    ops = []
    c, R = 0.5, 0.44
    if ring:
        disc(ops, c, c, R, 3, lw)
        for q in range(clouds):
            a = -math.pi / 2 + TAU * q / clouds
            _ruyi(ops, c + R * 0.78 * math.cos(a), c + R * 0.78 * math.sin(a), R * 0.17, a, 2, lw * 0.8)
        disc(ops, c, c, R * 0.58, 0, lw)
    s = R * 0.5
    b = s * 0.13
    bars = []
    # the shou sign: a symmetric stack of frets, mirrored left and right
    for y0, w in ((-0.95, 0.9), (-0.55, 0.6), (-0.15, 1.0), (0.25, 0.6), (0.65, 0.9)):
        bars.append((-w, y0, w, y0 + 0.16))
    for x0, y0, y1 in ((-0.9, -0.95, -0.55), (0.74, -0.95, -0.55), (-0.08, -0.95, 0.95), (-0.9, 0.25, 0.81), (0.74, 0.25, 0.81),
                       (-0.6, -0.55, -0.15), (0.44, -0.55, -0.15)):
        bars.append((x0, y0, x0 + 0.16, y1))
    for x0, y0, x1, y1 in bars:
        _shape(ops, [(c + x0 * s, c + y0 * s), (c + x1 * s, c + y0 * s), (c + x1 * s, c + y1 * s), (c + x0 * s, c + y1 * s)], 2, lw * 0.7)
    ring_line(ops, c, c, R * 0.97, lw * 1.5)
    return render(ops, 1.0, 0)


def cloud_field(seed=3, rows=4, cols=3, lw=0.0035):
    """Auspicious clouds: lingzhi cloud clusters, three ruyi heads on a long tail that curls at
    its end, in a half-drop, facing left and right by turns, small flowers between."""
    rows, cols = max(2, int(rows) // 2 * 2), int(cols)
    ops = []
    s = 1.0 / max(rows, cols)
    for j in range(rows):
        for i in range(-1, cols + 1):
            cx = (i + 0.5 + 0.5 * (j % 2)) / cols
            cy = (j + 0.5) / rows
            d = -1 if (i + j) % 2 else 1
            tail = [(cx + d * (0.05 + 0.4 * t) * s, cy + 0.1 * s + 0.08 * s * math.sin(TAU * t * 1.2)) for t in np.linspace(0, 1, 40)]
            end = tail[-1]
            tail += spiral(end[0] - d * 0.04 * s, end[1] - 0.02 * s, 0.05 * s, 0.9, 0 if d > 0 else math.pi, d)[1:]
            _shape(ops, ribbon(tail, lambda t: (0.045 * s * (1 - 0.8 * t) + 0.004, 0.045 * s * (1 - 0.8 * t) + 0.004)), 3, lw)
            for dx, dy, r, a in ((-0.06, -0.06, 0.16, -math.pi / 2), (-0.2, 0.06, 0.12, -math.pi + 0.5), (0.1, 0.06, 0.12, -0.4)):
                _ruyi(ops, cx + d * dx * s, cy + dy * s, r * s, a if d > 0 else math.pi - a, 2, lw)
            flower(ops, cx + 0.5 / cols, cy + 0.5 / rows, 0.05 * s, "five", 0.3, 3, 2, lw * 0.8)
    return render(ops, 1.0, 0)


def key_fret(count=6, aspect=0.2, lw=0.004):
    """Chinese key fret (huiwen): a squared spiral running along the band, every turn locking
    into the next."""
    c = int(count)
    H = aspect
    ops = []
    _rules(ops, H, 3)
    w = 1 / c
    t = H * 0.09
    y0, y1 = H * 0.18, H * 0.82
    for q in range(-1, c + 1):
        x = q * w
        path = [(x, y1), (x, y0), (x + 0.86 * w, y0), (x + 0.86 * w, y1 - 0.0 * H), (x + 0.28 * w, y1), (x + 0.28 * w, H * 0.4),
                (x + 0.6 * w, H * 0.4), (x + 0.6 * w, H * 0.6)]
        ops.append(("line", 2, t, path))
        ops.append(("line", 2, t, [(x + 0.86 * w, y1), (x + w, y1)]))
    return render(ops, H, 0, caps=False)


def tiger(stripes=7, seed=11, broken=0.5):
    """Tibetan tiger: tapered, broken stripes across the coat, each edged in a lighter band."""
    x, y = grid()
    n1 = fbm(x, y, int(seed), 3, 2)
    n2 = fbm(x, y, int(seed) + 5, 2, 3)
    k = int(stripes)
    v = np.sin(TAU * (k * x + 0.6 * n1 + 0.25 * np.sin(TAU * y)))
    thr = 0.45 + 0.4 * broken * n2 + 0.25 * np.abs(np.sin(TAU * 2 * y + 2 * n1))
    out = np.zeros(x.shape, np.uint8)
    out[v > thr - 0.25] = 3
    out[v > thr] = 1
    out[(v < -0.92) & (n2 > 0.35)] = 2
    return out


def dorje(prongs=1, lw=0.004):
    """Double vajra (dorje): four arms from a lotus hub, each a lotus bulb with three prongs."""
    ops = []
    c = 0.5
    for q in range(4):
        a = q * math.pi / 2
        f = frame(c, c, a)
        _shape(ops, [f(0.09, -0.025), f(0.16, -0.025), f(0.16, 0.025), f(0.09, 0.025)], 3, lw)
        bulb = [f(0.16 + 0.12 * t, 0.07 * math.sin(math.pi * t) ** 0.7 * (1 if s > 0 else -1)) for s in (1,) for t in np.linspace(0, 1, 16)]
        bulb += [f(0.16 + 0.12 * t, -0.07 * math.sin(math.pi * t) ** 0.7) for t in np.linspace(1, 0, 16)]
        _shape(ops, bulb, 2, lw)
        for k in range(5):
            ops.append(("line", 1, lw * 0.6, [f(0.18 + 0.02 * k, -0.06 * math.sin(math.pi * (0.1 + 0.18 * k))), f(0.18 + 0.02 * k, 0.06 * math.sin(math.pi * (0.1 + 0.18 * k)))]))
        _shape(ops, petal_pts(*f(0.28, 0), a, 0.17, 0.035, "pointed"), 3, lw)
        if prongs:
            for s in (-1, 1):
                pr = qbez(f(0.28, s * 0.03), f(0.36, s * 0.11), f(0.44, s * 0.01), 16)
                _shape(ops, ribbon(pr, lambda t: (0.012 * (1 - t) + 0.003, 0.012 * (1 - t) + 0.003)), 2, lw * 0.8)
                ops.append(("disc", 1, 0.008, f(0.44, s * 0.012)))
    disc(ops, c, c, 0.1, 2, lw)
    for q in range(8):
        _shape(ops, petal_pts(c, c, TAU * (q + 0.5) / 8, 0.1, 0.05, "round"), 3, lw * 0.7)
    disc(ops, c, c, 0.045, 2, lw)
    for q in range(3):
        a = TAU * q / 3
        ops.append(("line", 1, lw * 1.3, spiral(c + 0.012 * math.cos(a), c + 0.012 * math.sin(a), 0.03, 0.6, a, 1)))
    return render(ops, 1.0, 0)


def wave_border(count=4, aspect=0.3, lw=0.003):
    """Waves and mountains: slanted water stripes (lishui) along the foot, curling scalloped
    waves above them, small cloud heads in the sky."""
    c = int(count)
    H = aspect
    ops = []
    _rules(ops, H, 3)
    base = H * 0.94
    for q in range(-12, 13 * c):
        x = q / (12 * c)
        ops.append(("line", 2 if q % 2 else 3, H * 0.035, [(x, base), (x + H * 0.2, base - H * 0.2)]))
    w = 1 / c
    for q in range(-1, c + 1):
        for k in range(3):
            cx = (q + 0.2 + 0.3 * k) * w
            cy = H * 0.62
            r = w * 0.15
            pts = [(cx + r * math.cos(a), cy + r * math.sin(a)) for a in np.linspace(math.pi, TAU, 30)] + [(cx + r, base - H * 0.2), (cx - r, base - H * 0.2)]
            _shape(ops, pts, 2, lw)
            ops.append(("line", 1, lw * 1.2, spiral(cx + r * 0.25, cy - r * 0.15, r * 0.55, 1.2, math.pi, 1)))
        _ruyi(ops, (q + 0.5) * w, H * 0.24, H * 0.1, -math.pi / 2, 3, lw * 0.8)
    return render(ops, H, 0)


# ---- Moroccan and Anatolian -------------------------------------------------------------------

def beni_ourain(k=2, wobble=0.5, dots=1, lw=0.009):
    """Beni Ourain: thin hand-drawn dark lines in a lozenge lattice on undyed wool, a few
    lozenges crossed or dotted."""
    k = int(k)
    ops = []
    wob = lambda t, s: wobble * 0.012 * (math.sin(TAU * (3 * t + s)) + 0.5 * math.sin(TAU * (7 * t + 2 * s)))
    for c in range(-2 * k, 2 * k + 2):
        for sgn in (1, -1):
            pts = []
            for t in np.linspace(0, 1, 200):
                xx = t
                yy = (c + sgn * 2 * k * t) / (2 * k) if False else c / k + sgn * t
                cm = c % k
                pts.append((xx + wob(t, cm * 0.37 + sgn), yy + wob(t, cm * 0.11 - sgn)))
            ops.append(("line", 1, lw, pts))
    for m in range(2 * k):
        for n in range(2 * k):
            if (m + n) % 2 == 0:
                continue
            cx, cy = m / (2 * k), n / (2 * k)
            h = (m * 7 + n * 13) % 5
            if dots and h in (0, 3):
                for d in (-1, 0, 1):
                    ops.append(("disc", 1, lw * 0.9, (cx + d * 0.05 / k, cy)))
            elif h == 1:
                q = 0.1 / k
                ops.append(("line", 1, lw * 0.8, [(cx - q, cy - q * 0.5), (cx + q, cy + q * 0.5)]))
                ops.append(("line", 1, lw * 0.8, [(cx - q, cy + q * 0.5), (cx + q, cy - q * 0.5)]))
    return render(ops, 1.0, 0)


def berber_band(count=5, aspect=0.22, lw=0.004):
    """Berber band: a chain of diamonds with combs above and below, between zigzag stripes."""
    c = int(count)
    H = aspect
    ops = []
    w = 1 / c
    for q in range(-1, c + 1):
        x = (q + 0.5) * w
        d, dh = w * 0.42, H * 0.34
        _shape(ops, [(x - d, H / 2), (x, H / 2 - dh), (x + d, H / 2), (x, H / 2 + dh)], 2, lw)
        _shape(ops, [(x - d * 0.45, H / 2), (x, H / 2 - dh * 0.45), (x + d * 0.45, H / 2), (x, H / 2 + dh * 0.45)], 3, lw)
        ops.append(("disc", 1, H * 0.04, (x, H / 2)))
        for s in (-1, 1):
            xs = x + w / 2
            for t in range(4):
                ops.append(("line", 1, lw * 1.2, [(xs - 0.06 * w + t * 0.04 * w, H / 2 + s * H * 0.08), (xs - 0.06 * w + t * 0.04 * w, H / 2 + s * H * 0.3)]))
    zig = lambda y0, s: [(x, y0 + s * H * 0.05 * (1 if int(x * c * 4) % 2 else -1)) for x in np.linspace(-0.05, 1.05, int(c * 8 + 2))]
    ops.append(("line", 3, H * 0.04, [(i / (c * 8), H * 0.05 + (H * 0.06 if i % 2 else 0)) for i in range(-2, c * 8 + 3)]))
    ops.append(("line", 3, H * 0.04, [(i / (c * 8), H * 0.95 - (H * 0.06 if i % 2 else 0)) for i in range(-2, c * 8 + 3)]))
    return render(ops, H, 0)


def ushak_star(points=8, lw=0.003):
    """Star Ushak: an eight-lobed star medallion with curving lobes, a lozenge heart and
    arabesque leaves, as on the 16th-century Ushak carpets."""
    points = int(points)
    ops = []
    c, R = 0.5, 0.46
    outer = lobed(c, c, R, points, 0.38, 2.2)
    _shape(ops, outer, 3, lw * 1.2)
    _shape(ops, lobed(c, c, R * 0.92, points, 0.38, 2.2), 2, lw)
    _shape(ops, lobed(c, c, R * 0.8, points, 0.38, 2.2), 3, lw)
    for q in range(points):
        a = -math.pi / 2 + TAU * q / points
        palmette(ops, c + R * 0.3 * math.cos(a), c + R * 0.3 * math.sin(a), a, R * 0.42, R * 0.28, 2, 0, lw * 0.8, 5)
        a2 = a + math.pi / points
        leaf(ops, c + R * 0.42 * math.cos(a2), c + R * 0.42 * math.sin(a2), a2, R * 0.14, R * 0.05, 0, lw * 0.7)
    d = R * 0.26
    _shape(ops, [(c - d, c), (c, c - d * 1.3), (c + d, c), (c, c + d * 1.3)], 2, lw)
    rosette(ops, c, c, R * 0.15, 8, 3, 0, lw)
    return render(ops, 1.0, 0)


def lotto(k=2, lw=0.004):
    """Lotto arabesque: an angular yellow lattice of split leaves on red, crosses at the
    nodes, octagons between them."""
    k = int(k)
    u = 1 / k
    ops = []

    def split_leaf(x, y, ang, L, W, idx):
        f = frame(x, y, ang)
        pts = [f(0, 0)]
        for t in np.linspace(0, 1, 9):
            pts.append(f(L * t, W * (0.5 + 0.5 * (int(t * 8) % 2)) * math.sin(math.pi * min(1, t * 1.15)) + 0.001))
        pts += [f(L * 1.08, 0)]
        for t in np.linspace(1, 0, 9):
            pts.append(f(L * t, -W * (0.5 + 0.5 * (int(t * 8) % 2)) * math.sin(math.pi * min(1, t * 1.15)) - 0.001))
        _shape(ops, pts, idx, lw * 0.8)
    for j in range(-1, k + 2):
        for i in range(-1, k + 2):
            x, y = i * u, j * u
            for q in range(4):
                a = q * math.pi / 2
                split_leaf(x, y, a, 0.3 * u, 0.06 * u, 2)
                split_leaf(x + 0.3 * u * math.cos(a), y + 0.3 * u * math.sin(a), a + 0.8, 0.12 * u, 0.04 * u, 2)
                split_leaf(x + 0.3 * u * math.cos(a), y + 0.3 * u * math.sin(a), a - 0.8, 0.12 * u, 0.04 * u, 2)
            _shape(ops, _star8(x, y, 0.08 * u, 0.045 * u), 3, lw)
            cx, cy = x + u / 2, y + u / 2
            O = _octagon(cx, cy, 0.42 * u, 0.42 * u, 0.29)
            ops.append(("line", 2, 0.02 * u, O + [O[0]]))
            for q in range(8):
                a = TAU * q / 8
                split_leaf(cx, cy, a, 0.15 * u, 0.03 * u, 2)
            disc(ops, cx, cy, 0.035 * u, 3, lw)
    return render(ops, 1.0, 0)


def _stepped_diamond(cx, cy, w, h, steps):
    pts = []
    for q in range(steps + 1):
        t = q / steps
        pts += [(cx + w * (1 - t) / 2, cy - h * t / 2)]
        if q < steps:
            pts += [(cx + w * (1 - t) / 2, cy - h * (t + 1 / steps) / 2)]
    right = pts
    full = right + [(2 * cx - x, y) for x, y in right[::-1]]
    full += [(x, 2 * cy - y) for x, y in full[::-1]]
    return full


def kilim_diamonds(cols=3, rows=3, steps=5, lw=0.004):
    """Anatolian kilim: rows of stepped diamonds with hooked sides and a stepped heart, bands
    of small triangles between the rows."""
    cols, rows, steps = int(cols), int(rows), int(steps)
    ops = []
    w, h = 1 / cols, 1 / rows
    for j in range(rows + 1):
        y = j * h
        for q in range(cols * 8 + 1):
            x = q / (cols * 8)
            _shape(ops, [(x, y - h * 0.03), (x + 0.5 / (cols * 8), y + h * 0.03), (x + 1 / (cols * 8), y - h * 0.03)], 3 if q % 2 else 2, lw * 0.6)
    for j in range(rows):
        for i in range(-1, cols + 1):
            cx, cy = (i + 0.5 + 0.5 * (j % 2)) * w, (j + 0.5) * h
            _shape(ops, _stepped_diamond(cx, cy, w * 0.9, h * 0.8, steps), 2 if (i + j) % 2 else 3, lw)
            _shape(ops, _stepped_diamond(cx, cy, w * 0.55, h * 0.48, max(2, steps - 2)), 0, lw)
            _shape(ops, _stepped_diamond(cx, cy, w * 0.25, h * 0.22, 2), 3 if (i + j) % 2 else 2, lw)
            for s in (-1, 1):
                _latch(ops, cx + s * w * 0.45, cy, w * 0.07, 0 if s > 0 else math.pi, 3 if (i + j) % 2 else 2, lw * 0.7)
    return render(ops, 1.0, 0, caps=False)


def kilim_band(count=6, aspect=0.2, lw=0.004):
    """Kilim zigzag band: stepped triangles meeting point to point in two colours, a hook on
    every step."""
    c = int(count)
    H = aspect
    ops = []
    w = 1 / c
    st = 4
    for q in range(-1, c + 1):
        x = q * w
        up = []
        for k in range(st + 1):
            t = k / st
            up += [(x + w * 0.5 * t, H * (1 - t) * 0.9 + H * 0.05), (x + w * 0.5 * (t + 1 / st), H * (1 - t) * 0.9 + H * 0.05)]
        up = up[:-1]
        tri = [(x, H)] + up + [(x + w - px + x, py) for px, py in up[::-1]][1:] + [(x + w, H)]
        _shape(ops, tri, 2, lw)
        _shape(ops, [(x + w * 0.4, H * 0.75), (x + w * 0.5, H * 0.55), (x + w * 0.6, H * 0.75)], 3, lw * 0.7)
    ops.append(("poly", 3, [(-0.1, 0), (1.1, 0), (1.1, H * 0.05), (-0.1, H * 0.05)]))
    return render(ops, H, 0, caps=False)


# ---- Qashqai and Gabbeh -----------------------------------------------------------------------

def qashqai_medallions(lozenges=3, hooks=1, lw=0.004):
    """Qashqai: lozenge medallions stacked on a pole, each hooked along its sides, with a small
    star in each heart and little birds on the pole between them."""
    n = int(lozenges)
    ops = []
    c = 0.5
    hgt = 0.9 / n
    ops.append(("line", 1, lw * 2.5, [(c, 0.04), (c, 0.96)]))
    for q in range(n):
        cy = 0.05 + hgt * (q + 0.5)
        w, h = 0.42, hgt * 0.9
        D = [(c - w, cy), (c, cy - h / 2), (c + w, cy), (c, cy + h / 2)]
        _shape(ops, D, 2 if q % 2 == 0 else 3, lw)
        if hooks:
            for (ax, ay), (bx, by) in zip(D, D[1:] + D[:1]):
                for t in (0.3, 0.55, 0.8):
                    x, y = ax + (bx - ax) * t, ay + (by - ay) * t
                    _latch(ops, x, y, 0.025, math.atan2(y - cy, x - c), 3 if q % 2 == 0 else 2, lw * 0.6)
        _shape(ops, [(c - w * 0.55, cy), (c, cy - h * 0.28), (c + w * 0.55, cy), (c, cy + h * 0.28)], 0, lw)
        _shape(ops, _star8(c, cy, h * 0.16, h * 0.08), 3 if q % 2 == 0 else 2, lw)
    for q in range(n - 1):
        y = 0.05 + hgt * (q + 1)
        for s in (-1, 1):
            bx = c + s * 0.18
            body = [(bx - 0.03, y), (bx + 0.03, y - 0.015), (bx + 0.045 * s, y - 0.04), (bx + 0.03, y + 0.01), (bx - 0.02, y + 0.012)]
            _shape(ops, body, 3, lw * 0.6)
    return render(ops, 1.0, 0, caps=False)


def qashqai_field(seed=7, n=40, size=0.05, lw=0.004):
    """Qashqai field: small tribal motifs scattered close: stars, little botehs, hooked
    lozenges, combs and birds."""
    pts = scatter(int(seed), int(n), size * 1.7)
    r = np.random.default_rng(int(seed))
    ops = []
    for x, y in pts:
        kind = int(r.integers(5))
        s = size * r.uniform(0.8, 1.1)
        idx = 2 if r.random() < 0.5 else 3
        if kind == 0:
            _shape(ops, _star8(x, y, s, s * 0.45), idx, lw * 0.6)
        elif kind == 1:
            boteh(ops, x, y + s * 0.4, s * 0.35, s * 0.8, 1.0, r.random() < 0.5, lw * 0.6, 0)
        elif kind == 2:
            D = [(x - s * 0.7, y), (x, y - s), (x + s * 0.7, y), (x, y + s)]
            _shape(ops, D, idx, lw * 0.6)
            ops.append(("disc", 1, s * 0.15, (x, y)))
        elif kind == 3:
            ops.append(("line", 1, lw * 1.2, [(x - s * 0.6, y + s * 0.4), (x + s * 0.6, y + s * 0.4)]))
            for t in range(5):
                xx = x - s * 0.6 + t * s * 0.3
                ops.append(("line", 1, lw, [(xx, y + s * 0.4), (xx, y - s * 0.5)]))
        else:
            body = [(x - s * 0.6, y), (x + s * 0.3, y - s * 0.25), (x + s * 0.6, y - s * 0.7), (x + s * 0.5, y + s * 0.1), (x - s * 0.3, y + s * 0.3)]
            _shape(ops, body, idx, lw * 0.6)
            ops.append(("line", 1, lw, [(x - s * 0.1, y + s * 0.25), (x - s * 0.15, y + s * 0.6)]))
    return render(ops, 1.0, 0, caps=False)


def gabbeh(seed=4, streaks=4, motifs=5):
    """Gabbeh: an almost plain field of thick wool with abrash, the soft streaks of wool dyed in
    different batches, and a few small naive figures: trees and little squares."""
    x, y = grid()
    n = fbm(x, y, int(seed), 3, 2)
    band = np.sin(TAU * (int(streaks) * y + 0.35 * n + 0.08 * np.sin(TAU * x * 2)))
    out = np.zeros(x.shape, np.uint8)
    n2 = fbm(x, y, int(seed) + 9, 3, 4)
    out[band + 0.45 * n2 > 0.25] = 3
    ops = []
    r = np.random.default_rng(int(seed))
    for px, py in scatter(int(seed) + 1, int(motifs), 0.26):
        if r.random() < 0.6:
            h = r.uniform(0.08, 0.12)
            ops.append(("line", 1, 0.008, [(px, py + h * 0.5), (px, py - h * 0.2)]))
            for k in range(4):
                yy = py - h * 0.1 - k * h * 0.12
                ww = h * (0.32 - 0.07 * k)
                ops.append(("poly", 2, [(px - ww, yy), (px + ww, yy), (px, yy - h * 0.18)]))
        else:
            s = r.uniform(0.02, 0.035)
            ops.append(("poly", 2, [(px - s, py - s), (px + s, py - s), (px + s, py + s), (px - s, py + s)]))
            ops.append(("poly", 1, [(px - s * 0.4, py - s * 0.4), (px + s * 0.4, py - s * 0.4), (px + s * 0.4, py + s * 0.4), (px - s * 0.4, py + s * 0.4)]))
    top = render(ops, 1.0, 0, caps=False)
    out[top > 0] = top[top > 0]
    return out


# ---- Aubusson ---------------------------------------------------------------------------------

def _cscroll(ops, x, y, ang, L, flip, idx, lw):
    """A rococo C-scroll: a curling acanthus band with leaves along its back."""
    f = frame(x, y, ang)
    s = -1 if flip else 1
    line = [f(L * t, s * L * 0.35 * math.sin(math.pi * t)) for t in np.linspace(0, 1, 30)]
    end = line[-1]
    line += spiral(end[0] - math.cos(ang) * L * 0.08, end[1] - math.sin(ang) * L * 0.08, L * 0.12, 1.1, ang - s * math.pi / 2, -s)[1:]
    _shape(ops, ribbon(line, lambda t: (L * 0.05 * (1 - 0.7 * t) + 0.003, L * 0.05 * (1 - 0.7 * t) + 0.003)), idx, lw)
    for t in (0.2, 0.4, 0.6, 0.8):
        px, py = line[int(t * 29)]
        an = ang + math.pi / 2 * s + (t - 0.5) * 1.2 * s
        leaf(ops, px, py, an, L * 0.16, L * 0.06, 3 if idx == 2 else 2, lw * 0.7)


def _bouquet(ops, cx, cy, R, lw):
    for q, (dx, dy, k) in enumerate(((0, 0, "rose"), (-0.5, 0.3, "rose"), (0.5, 0.32, "rose"), (-0.2, -0.55, "carnation"), (0.35, -0.45, "five"), (-0.6, -0.15, "five"), (0.65, -0.1, "tulip"))):
        a = math.atan2(dy, dx) if (dx or dy) else 0
        for s in (-1, 1):
            leaf(ops, cx + dx * R * 1.1, cy + dy * R * 1.1, a + s * 0.8, R * 0.42, R * 0.16, 3, lw * 0.7)
    for q, (dx, dy, k) in enumerate(((0, 0, "rose"), (-0.5, 0.3, "rose"), (0.5, 0.32, "rose"), (-0.2, -0.55, "carnation"), (0.35, -0.45, "five"), (-0.6, -0.15, "five"), (0.65, -0.1, "tulip"))):
        flower(ops, cx + dx * R, cy + dy * R, R * (0.42 if q < 3 else 0.28), k, -math.pi / 2 if k in ("tulip", "carnation") else q, 2, 3, lw * 0.8)


def aubusson_medallion(scrolls=4, lw=0.003):
    """Aubusson cartouche: a scalloped oval framed by rococo C-scrolls and acanthus, a bouquet
    of roses at its heart."""
    n = int(scrolls)
    ops = []
    c = 0.5
    rx, ry = 0.3, 0.3
    for q in range(n):
        a = -math.pi / 2 + TAU * q / n + math.pi / n
        for s in (-1, 1):
            px, py = c + rx * 1.05 * math.cos(a), c + ry * 1.05 * math.sin(a)
            _cscroll(ops, px, py, a + s * 1.25, 0.2, s < 0, 2, lw)
    for q in range(n):
        a = -math.pi / 2 + TAU * q / n
        palmette(ops, c + rx * 0.98 * math.cos(a), c + ry * 0.98 * math.sin(a), a, 0.12, 0.13, 2, 3, lw, 5)
    _shape(ops, lobed(c, c, rx, 2 * n + 8, 0.06, 0.8, ry), 3, lw * 1.3)
    _shape(ops, lobed(c, c, rx * 0.9, 2 * n + 8, 0.06, 0.8, ry * 0.9), 0, lw)
    _bouquet(ops, c, c + 0.02, 0.13, lw)
    return render(ops, 1.0, 0)


def flower_sprays(seed=5, rows=4, cols=3, lw=0.003):
    """Aubusson field: loose sprays of roses and leaves strewn in a half-drop over an open
    ground."""
    rows, cols = max(2, int(rows) // 2 * 2), int(cols)
    ops = []
    for j in range(rows):
        for i in range(-1, cols + 1):
            cx = (i + 0.5 + 0.5 * (j % 2)) / cols
            cy = (j + 0.5) / rows
            R = 0.12 / max(rows, cols) * 2
            stem = qbez((cx - R * 1.2, cy + R * 1.1), (cx, cy + R * 0.2), (cx + R * 0.6, cy - R * 0.6), 20)
            ops.append(("line", 1, lw * 1.5, stem))
            for k in (4, 8, 12, 15):
                px, py = stem[k]
                leaf(ops, px, py, -math.pi / 2 + (0.9 if k % 8 == 4 else -1.6), R * 0.5, R * 0.2, 3, lw * 0.7)
            flower(ops, stem[-1][0], stem[-1][1], R * 0.5, "rose", (i + j) * 0.7, 2, 3, lw)
            flower(ops, stem[9][0] + R * 0.45, stem[9][1] + R * 0.1, R * 0.28, "rose", 1.0, 2, 3, lw * 0.8)
            flower(ops, stem[6][0] - R * 0.4, stem[6][1] - R * 0.25, R * 0.2, "tulip", -2.3, 2, 3, lw * 0.8)
    return render(ops, 1.0, 0)


def ribbon_border(count=3, aspect=0.3, lw=0.003):
    """Rose and ribbon border: a ribbon twisting along the border in two colours, a rose with
    leaves at each crossing."""
    c = int(count)
    H = aspect
    ops = []
    _rules(ops, H)
    mid, amp = H / 2, H * 0.24
    for ph, idx in ((0, 2), (0.5, 3)):
        line = [(x, mid + amp * math.sin(TAU * (c * x + ph))) for x in np.linspace(-0.05, 1.05, 260)]
        _shape(ops, ribbon(line, lambda t: (H * 0.05, H * 0.05)), idx, lw)
    for q in range(-1, 2 * c + 1):
        x = (q + 0.5) / (2 * c) - 0.25 / c + 0.25 / c
        x = q / (2 * c)
        for s in (-1, 1):
            leaf(ops, x + s * 0.03 / c, mid, (0 if s > 0 else math.pi) + 0.4, H * 0.3, H * 0.1, 3, lw * 0.7)
        flower(ops, x, mid, H * 0.16, "rose", q * 0.8, 2, 3, lw)
    return render(ops, H, 0)


# ---- Dhurrie ----------------------------------------------------------------------------------

def dhurrie(bands=5, seed=2, lw=0.004):
    """Dhurrie: a flat-weave of broad stripes, each alternate stripe carrying a running row of
    small stepped diamonds or arrows."""
    n = int(bands)
    r = np.random.default_rng(int(seed))
    ops = []
    h = 1 / n
    for j in range(n):
        y0 = j * h
        idx = (2, 3, 0, 2, 3)[j % 5]
        ops.append(("poly", idx if idx else 0, [(-0.1, y0), (1.1, y0), (1.1, y0 + h * 0.55), (-0.1, y0 + h * 0.55)]))
        ops.append(("poly", 1, [(-0.1, y0 + h * 0.55), (1.1, y0 + h * 0.55), (1.1, y0 + h * 0.6), (-0.1, y0 + h * 0.6)]))
        m = int(r.integers(5, 10))
        kind = j % 2
        for q in range(m):
            x = (q + 0.5) / m
            yc = y0 + h * 0.8
            s = h * 0.15
            if kind == 0:
                ops.append(("poly", 3 if idx == 2 else 2, _stepped_diamond(x, yc, s * 2.4, s * 2, 3)))
            else:
                ops.append(("poly", 2 if idx != 2 else 3, [(x - s, yc + s * 0.6), (x, yc - s * 0.6), (x + s, yc + s * 0.6), (x + s * 0.5, yc + s * 0.6), (x, yc), (x - s * 0.5, yc + s * 0.6)]))
    return render(ops, 1.0, 0, caps=False)


# ---- Library ----------------------------------------------------------------------------------

S = G.spec
SEED = ("seed", "Seed", 1, 99, 1)
CELL_SPECS = [
    S("rug_clouds", cloud_field, "Auspicious Clouds", CHINA, False, [SEED, ("rows", "Rows", 2, 6, 2), ("cols", "Across", 1, 5, 1)]),
    S("rug_tiger", tiger, "Tibetan Tiger Stripes", CHINA, False, [("stripes", "Stripes", 3, 14, 1), SEED, ("broken", "Broken", 0, 1, 0.05)]),
    S("rug_beni_ourain", beni_ourain, "Beni Ourain Lozenges", MOROCCO, False, [("k", "Repeats", 1, 4, 1), ("wobble", "Hand wobble", 0, 1.5, 0.05), ("dots", "Dots", 0, 1, 1)]),
    S("rug_lotto", lotto, "Lotto Arabesque", MOROCCO, True, [("k", "Repeats", 1, 4, 1)]),
    S("rug_kilim", kilim_diamonds, "Kilim Stepped Diamonds", MOROCCO, True, [("cols", "Across", 1, 5, 1), ("rows", "Down", 1, 5, 1), ("steps", "Steps", 2, 8, 1)]),
    S("rug_qashqai_field", qashqai_field, "Qashqai Small Motifs", TRIBAL, False, [SEED, ("n", "Motifs", 10, 90, 1), ("size", "Size", 0.025, 0.09, 0.001)]),
    S("rug_gabbeh", gabbeh, "Gabbeh Abrash", TRIBAL, False, [SEED, ("streaks", "Streaks", 2, 20, 1), ("motifs", "Figures", 0, 12, 1)]),
    S("rug_flower_sprays", flower_sprays, "Aubusson Flower Sprays", EUROPE, False, [SEED, ("rows", "Rows", 2, 6, 2), ("cols", "Across", 1, 5, 1)]),
    S("rug_dhurrie", dhurrie, "Dhurrie Stripes", INDIA, True, [("bands", "Bands", 2, 10, 1), SEED]),
]
STAMP_SPECS = [
    S("rug_shou", shou_medallion, "Shou Roundel", CHINA, False, [("clouds", "Clouds", 4, 12, 1), ("ring", "Cloud ring", 0, 1, 1)]),
    S("rug_dorje", dorje, "Double Vajra (Dorje)", CHINA, False, [("prongs", "Prongs", 0, 1, 1)]),
    S("rug_ushak_star", ushak_star, "Star Ushak Medallion", MOROCCO, False, [("points", "Points", 4, 12, 1)]),
    S("rug_qashqai", qashqai_medallions, "Qashqai Lozenges", TRIBAL, True, [("lozenges", "Lozenges", 1, 5, 1), ("hooks", "Hooks", 0, 1, 1)]),
    S("rug_aubusson", aubusson_medallion, "Aubusson Cartouche", EUROPE, False, [("scrolls", "Scrolls", 2, 8, 1)]),
]
BAND_SPECS = [
    S("rug_key_fret", key_fret, "Chinese Key Fret", CHINA, True, [("count", "Repeats", 2, 12, 1), ("aspect", "Depth", 0.12, 0.3, 0.01)]),
    S("rug_waves", wave_border, "Waves and Clouds Border", CHINA, False, [("count", "Repeats", 1, 8, 1), ("aspect", "Depth", 0.2, 0.45, 0.01)]),
    S("rug_berber", berber_band, "Berber Diamond Band", MOROCCO, False, [("count", "Repeats", 2, 10, 1), ("aspect", "Depth", 0.14, 0.35, 0.01)]),
    S("rug_kilim_band", kilim_band, "Kilim Zigzag Band", MOROCCO, True, [("count", "Repeats", 2, 12, 1), ("aspect", "Depth", 0.12, 0.3, 0.01)]),
    S("rug_ribbon", ribbon_border, "Rose and Ribbon Border", EUROPE, False, [("count", "Repeats", 1, 6, 1), ("aspect", "Depth", 0.2, 0.45, 0.01)]),
]
