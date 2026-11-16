"""Code-generated patterns: geometric tilings, procedural repeats, Voronoi cells and medallions.

Unlike the traced plates, these are computed, so every one is exactly periodic. Each painter
returns an index image: 0 ground, 1 ink, 2 fill A, 3 fill B. Cells are seamless tiles (the
image is one period); stamps are single motifs on a ground margin.

cells.py imports CELLS and STAMPS from here and traces them with the rest of the library.
"""
import math

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

N = 1024
R3 = math.sqrt(3)
TAU = 2 * math.pi


# ---- Helpers ---------------------------------------------------------------------------

def grid(aspect=1.0):
    """Pixel centres in cell units: x in [0, 1), y in [0, aspect)."""
    h = round(N * aspect)
    v, u = np.mgrid[0:h, 0:N]
    return (u + 0.5) / N, (v + 0.5) / N


def wrap(a, p=1.0):
    """Signed offset to the nearest multiple of p."""
    return a - p * np.round(a / p)


def frac(a):
    return a - np.floor(a)


def draw_periodic(items, aspect=1.0, base=0, lines=()):
    """Paint polygons [(index, [(x, y), ...])] and lines [(index, width, [(x, y), ...])], in cell
    units, with wrap-around so shapes crossing an edge come back on the other side."""
    w, h = N, round(N * aspect)
    im = Image.new("L", (w, h), base)
    d = ImageDraw.Draw(im)
    for oy in (-h, 0, h):
        for ox in (-w, 0, w):
            for idx, pts in items:
                d.polygon([(x * N + ox, y * N + oy) for x, y in pts], fill=idx)
            for idx, width, pts in lines:
                d.line([(x * N + ox, y * N + oy) for x, y in pts], fill=idx, width=max(1, round(width * N)), joint="curve")
    return np.asarray(im).copy()


def voronoi(sites, x, y, aspect=1.0, metric="l2", images=False):
    """Nearest and second-nearest site on a torus. Returns index, the vector from the nearest
    site to the pixel, and the distance to the cell edge."""
    shape = x.shape
    d1 = np.full(shape, np.inf); d2 = np.full(shape, np.inf)
    i1 = np.zeros(shape, np.int32)
    v1x = np.zeros(shape); v1y = np.zeros(shape); v2x = np.zeros(shape); v2y = np.zeros(shape)
    offs = [(ox, oy * aspect) for ox in (-1, 0, 1) for oy in (-1, 0, 1)] if images else [None]
    for k, (sx, sy) in enumerate(sites):
        for o in offs:
            if o is None:
                dx, dy = wrap(x - sx), wrap(y - sy, aspect)
            else:
                dx, dy = x - sx - o[0], y - sy - o[1]
            if metric == "l1":
                d = np.abs(dx) + np.abs(dy)
            elif metric == "linf":
                d = np.maximum(np.abs(dx), np.abs(dy))
            else:
                d = np.hypot(dx, dy)
            c1 = d < d1
            c2 = ~c1 & (d < d2)
            d2 = np.where(c1, d1, np.where(c2, d, d2))
            v2x = np.where(c1, v1x, np.where(c2, dx, v2x)); v2y = np.where(c1, v1y, np.where(c2, dy, v2y))
            d1 = np.where(c1, d, d1); i1 = np.where(c1, k, i1)
            v1x = np.where(c1, dx, v1x); v1y = np.where(c1, dy, v1y)
    if metric == "l2":
        edge = (d2 ** 2 - d1 ** 2) / (2 * np.hypot(v2x - v1x, v2y - v1y) + 1e-9)
    else:
        edge = (d2 - d1) / 2
    return {"i": i1, "d1": d1, "edge": edge, "vx": v1x, "vy": v1y}


def relax(sites, iters, aspect=1.0):
    """Lloyd relaxation on a torus: sites drift to their cell centres, so cells even out."""
    s = np.array(sites, float)
    v, u = np.mgrid[0:192, 0:192]
    x, y = (u + 0.5) / 192, (v + 0.5) / 192 * aspect
    for _ in range(iters):
        V = voronoi(s, x, y, aspect)
        for k in range(len(s)):
            m = V["i"] == k
            if m.any():
                s[k, 0] = (s[k, 0] + V["vx"][m].mean()) % 1
                s[k, 1] = (s[k, 1] + V["vy"][m].mean()) % aspect
    return s


def random_sites(n, seed, aspect=1.0):
    r = np.random.default_rng(seed)
    return np.column_stack((r.random(n), r.random(n) * aspect))


def hex_sites():
    """Triangular lattice, spacing 1, in a 1 x sqrt(3) cell."""
    return [(0.0, 0.0), (0.5, R3 / 2)]


# ---- Geometric tilings -------------------------------------------------------------------

def tumbling_blocks():
    x, y = grid(R3)
    V = voronoi(hex_sites(), x, y, R3, images=True)
    a = np.degrees(np.arctan2(V["vy"], V["vx"])) % 360
    out = np.where((a >= 210) & (a < 330), 2, np.where((a >= 90) & (a < 210), 3, 0)).astype(np.uint8)
    ink = V["edge"] < 0.012
    for ang in (90, 210, 330):
        dx, dy = math.cos(math.radians(ang)), math.sin(math.radians(ang))
        along = V["vx"] * dx + V["vy"] * dy
        ink |= (along > 0) & (np.abs(V["vx"] * dy - V["vy"] * dx) < 0.012)
    out[ink] = 1
    return out


def hexd(vx, vy):
    """Hexagon distance for a pointy-top cell of inradius 0.5 (1 on the edge)."""
    ax, ay = np.abs(vx), np.abs(vy)
    return np.maximum(ax, ax / 2 + ay * R3 / 2) / 0.5


def tortoise_shell():
    x, y = grid(R3)
    V = voronoi(hex_sites(), x, y, R3, images=True)
    h = hexd(V["vx"], V["vy"])
    out = np.full(x.shape, 3, np.uint8)
    out[h < 0.66] = 2
    out[(h > 0.62) & (h < 0.7)] = 1
    out[h < 0.2] = 1
    out[V["edge"] < 0.022] = 1
    return out


def star_of_david_lattice():
    # Trihexagonal tiling: a hexagon on each lattice point, triangles between.
    x, y = grid(R3)
    V = voronoi(hex_sites(), x, y, R3, images=True)
    ax, ay = np.abs(V["vx"]), np.abs(V["vy"])
    h2 = np.maximum(ay, ay / 2 + ax * R3 / 2) / (0.5 * R3 / 2)
    a = np.degrees(np.arctan2(V["vy"], V["vx"])) % 360
    corner = np.round((a - 30) / 60).astype(int) % 2
    out = np.where(h2 < 1, 2, np.where(corner == 0, 3, 0)).astype(np.uint8)
    out[np.abs(h2 - 1) < 0.06] = 1
    out[h2 < 0.14] = 1
    return out


def hemp_leaf():
    # Asanoha: a triangle lattice with each triangle's centre joined to its corners.
    hh = R3 / 2
    segs = []
    for j in range(-2, 4):
        for i in range(-2, 3):
            ox = i + (0.5 if j % 2 else 0)
            a, b = (ox, j * hh), (ox + 1, j * hh)
            for c in ((ox + 0.5, (j + 1) * hh), (ox + 0.5, (j - 1) * hh)):
                tri = [a, b, c]
                cx, cy = sum(p[0] for p in tri) / 3, sum(p[1] for p in tri) / 3
                segs += [(1, 0.009, [a, b]), (1, 0.009, [b, c]), (1, 0.009, [c, a])]
                segs += [(1, 0.007, [(cx, cy), p]) for p in tri]
    return draw_periodic([], R3, 0, segs)


def herringbone():
    items = []
    g = 0.07
    for s in range(-4, 5):
        for k in range(-8, 10):
            ox, oy = 2 * s, -2 * s
            x0, y0 = k + ox, k + oy
            items.append((2, [(x0 + g, y0 + g), (x0 + 2 - g, y0 + g), (x0 + 2 - g, y0 + 1 - g), (x0 + g, y0 + 1 - g)]))
            x0, y0 = k + ox, k + 1 + oy
            items.append((3, [(x0 + g, y0 + g), (x0 + 1 - g, y0 + g), (x0 + 1 - g, y0 + 2 - g), (x0 + g, y0 + 2 - g)]))
    return draw_periodic([(i, [(x / 4, y / 4) for x, y in p]) for i, p in items], 1.0, 1)


def running_bond():
    r = np.random.default_rng(7)
    items, rows, cols, g = [], 6, 3, 0.012
    for j in range(rows):
        off = 0.5 / cols if j % 2 else 0
        for i in range(cols):
            x0, y0 = i / cols + off, j / rows
            items.append((int(r.choice([2, 2, 3, 0])), [(x0 + g, y0 + g), (x0 + 1 / cols - g, y0 + g), (x0 + 1 / cols - g, y0 + 1 / rows - g), (x0 + g, y0 + 1 / rows - g)]))
    return draw_periodic(items, 1.0, 1)


def chevron():
    x, y = grid()
    tri = np.abs(frac(x * 2) - 0.5) * 2
    z = np.floor(y * 4 + tri * 0.9).astype(int) % 4
    return np.array([1, 2, 0, 3], np.uint8)[z]


def khatam():
    # Eight-point stars touching tip to tip, with four-armed crosses between.
    x, y = grid()
    px, py = wrap(x - 0.5), wrap(y - 0.5)
    s = np.minimum(np.maximum(np.abs(px), np.abs(py)), np.maximum(np.abs(px + py), np.abs(px - py)) / math.sqrt(2))
    a = 0.5 / math.sqrt(2)
    out = np.full(x.shape, 3, np.uint8)
    out[s < a] = 2
    out[np.abs(s - a) < 0.012] = 1
    out[np.abs(s - 0.2) < 0.01] = 1
    out[s < 0.07] = 1
    cs = np.hypot(wrap(x), wrap(y))
    out[cs < 0.06] = 0
    return out


def ogee():
    x, y = grid()
    A = 0.5
    s, c = np.sin(TAU * x), np.cos(TAU * x)
    f1, f2 = y * 2 - A * s, y * 2 + A * s
    g = np.hypot(TAU * A * c, 2)
    d = np.minimum(np.abs(wrap(f1)), np.abs(wrap(f2))) / g
    k1, k2 = np.floor(f1), np.floor(f2)
    out = np.where(k1 == k2, 2, np.where((k1 + k2) % 4 == 1, 3, 0)).astype(np.uint8)
    out[d < 0.011] = 1
    return out


def seigaiha():
    # Overlapping wave fans, each row laid over the one behind it.
    u, v = grid()
    x, y = u * 2, v * 4
    out = np.zeros(u.shape, np.uint8)
    for row in range(9, -3, -1):
        cx0 = 0.5 if row % 2 else 0.0
        for col in range(-2, 5):
            r = np.hypot(x - (cx0 + col), (y - row) / 2)
            m = r < 0.5
            ringline = np.abs(wrap(r * 10)) < 0.13
            fill = 2 if row % 2 else 3
            out[m] = np.where(ringline[m] | (r[m] > 0.47), 1, fill)
            out[m & (r < 0.09)] = 0
    return out


def deco_fans():
    u, v = grid()
    x, y = u * 2, v * 2
    out = np.zeros(u.shape, np.uint8)
    for row in range(5, -3, -1):
        cx0 = 0.5 if row % 2 else 0.0
        for col in range(-2, 5):
            dx, dy = x - (cx0 + col), y - row * 0.5
            r = np.hypot(dx, dy)
            m = (r < 0.5) & (dy < 0.02)
            th = np.arctan2(-dy, dx)
            rib = np.abs(wrap(th * 9 / math.pi)) * r < 0.012
            band = (np.abs(r - 0.47) < 0.02) | (np.abs(r - 0.18) < 0.015)
            out[m] = np.where(band[m] | (rib[m] & (r[m] > 0.18)), 1, np.where(r[m] < 0.18, 3, 2))
    return out


def houndstooth():
    x, y = grid()
    k = 4
    I, J = np.floor(x * k).astype(int), np.floor(y * k).astype(int)
    fx, fy = frac(x * k), frac(y * k)
    a, b = I % 2, J % 2
    stripe = frac((fx - fy) * 2) < 0.5
    dark = ((a == 0) & (b == 0)) | (((a + b) == 1) & stripe)
    return np.where(dark, 1, 0).astype(np.uint8)


def argyle():
    asp = 1.4
    x, y = grid(asp)
    d1 = np.abs(wrap(x)) / 0.5 + np.abs(wrap(y, asp)) / 0.7
    out = np.where(d1 < 1, 2, 3).astype(np.uint8)
    t1, t2 = x / 0.5 + y / 0.7, x / 0.5 - y / 0.7
    g = math.hypot(1 / 0.5, 1 / 0.7)
    dash = frac((x + y) * 7) < 0.6
    out[((np.abs(wrap(t1, 2)) / g < 0.006) | (np.abs(wrap(t2, 2)) / g < 0.006)) & dash] = 1
    return out


def op_art_squares():
    x, y = grid()
    k = 3
    I, J = np.floor(x * k).astype(int), np.floor(y * k).astype(int)
    fx, fy = frac(x * k) - 0.5, frac(y * k) - 0.5
    ring = np.floor(np.maximum(np.abs(fx), np.abs(fy)) * 2 * 6).astype(int) % 2
    return np.where((ring + I + J) % 2 == 0, 1, 0).astype(np.uint8)


def op_art_waves():
    x, y = grid()
    z = y * 12 + 0.6 * np.sin(TAU * x * 2 + TAU * y) * np.cos(TAU * y)
    band = np.floor(z).astype(int) % 2
    half = frac(x * 2) < 0.5
    return np.where((band == 0) ^ half, 1, np.where(half, 2, 0)).astype(np.uint8)


def linked_rings():
    x, y = grid()
    R, w = 0.42, 0.03
    ra = np.hypot(wrap(x), wrap(y))
    rb = np.hypot(wrap(x - 0.5), wrap(y - 0.5))
    ina, inb = ra < R, rb < R
    out = np.where(ina & inb, 2, np.where(ina | inb, 3, 0)).astype(np.uint8)
    out[(np.abs(ra - R) < w) | (np.abs(rb - R) < w)] = 1
    return out


def truchet_arcs():
    x, y = grid()
    n, r = 6, np.random.default_rng(11)
    o = r.integers(0, 2, (n, n))
    I, J = np.floor(x * n).astype(int) % n, np.floor(y * n).astype(int) % n
    fx, fy = frac(x * n), frac(y * n)
    oo = o[J, I]
    c1x, c2x = np.where(oo == 0, 0, 1), np.where(oo == 0, 1, 0)
    d1 = np.hypot(fx - c1x, fy - 0)
    d2 = np.hypot(fx - c2x, fy - 1)
    lune = (d1 < 0.5) | (d2 < 0.5)
    out = np.where((I + J + oo + lune) % 2 == 0, 2, 0).astype(np.uint8)
    out[(np.abs(d1 - 0.5) < 0.09) | (np.abs(d2 - 0.5) < 0.09)] = 1
    return out


def truchet_maze():
    x, y = grid()
    n, r = 10, np.random.default_rng(3)
    o = r.integers(0, 2, (n, n))
    I, J = np.floor(x * n).astype(int) % n, np.floor(y * n).astype(int) % n
    fx, fy = frac(x * n), frac(y * n)
    d = np.where(o[J, I] == 0, np.abs(fx - fy), np.abs(fx + fy - 1)) / math.sqrt(2)
    return np.where(d < 0.1, 1, 0).astype(np.uint8)


def half_square_quilt():
    x, y = grid()
    n, r = 6, np.random.default_rng(5)
    o = r.integers(0, 4, (n, n))
    pairs = np.array([[2, 3], [3, 2], [0, 2], [3, 0]])
    pc = r.integers(0, 4, (n, n))
    I, J = np.floor(x * n).astype(int) % n, np.floor(y * n).astype(int) % n
    fx, fy = frac(x * n), frac(y * n)
    oo = o[J, I]
    side = np.where(oo % 2 == 0, fx > fy, fx + fy > 1) ^ (oo >= 2)
    out = pairs[pc[J, I], side.astype(int)].astype(np.uint8)
    out[(np.minimum(fx, fy) < 0.012) | (np.maximum(fx, fy) > 0.988)] = 1
    return out


def triangle_mosaic():
    asp = 6 * (R3 / 2) / 6
    r = np.random.default_rng(9)
    items, hh = [], R3 / 2 / 6
    for j in range(6):
        for i in range(-1, 7):
            ox = (i + (0.5 if j % 2 else 0)) / 6
            y0, y1 = j * hh, (j + 1) * hh
            items.append((int(r.choice([0, 2, 3, 2])), [(ox, y0), (ox + 1 / 6, y0), (ox + 0.5 / 6, y1)]))
            items.append((int(r.choice([0, 2, 3, 3])), [(ox + 0.5 / 6, y1), (ox + 1.5 / 6, y1), (ox + 1 / 6, y0)]))
    out = draw_periodic(items, asp, 1)
    # Thin ink seams: grow the ink a hair along every colour change.
    edge = np.zeros(out.shape, bool)
    edge[:, 1:] |= out[:, 1:] != out[:, :-1]
    edge[1:, :] |= out[1:, :] != out[:-1, :]
    e = np.asarray(Image.fromarray(edge.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(7))) > 0
    out[e] = 1
    return out


def swiss_cross():
    x, y = grid()
    out = np.zeros(x.shape, np.uint8)
    for cx, cy, idx in ((0.25, 0.25, 2), (0.75, 0.75, 3)):
        dx, dy = np.abs(wrap(x - cx)), np.abs(wrap(y - cy))
        out[((dx < 0.16) & (dy < 0.05)) | ((dx < 0.05) & (dy < 0.16))] = idx
    dx, dy = np.abs(wrap(x - 0.75)), np.abs(wrap(y - 0.25))
    out[np.hypot(dx, dy) < 0.04] = 1
    dx, dy = np.abs(wrap(x - 0.25)), np.abs(wrap(y - 0.75))
    out[np.hypot(dx, dy) < 0.04] = 1
    return out


def diamond_trellis():
    x, y = grid()
    k = 3
    t1, t2 = (x + y) * k, (x - y) * k
    d = np.minimum(np.abs(wrap(t1)), np.abs(wrap(t2))) / (k * math.sqrt(2))
    out = np.where((np.floor(t1) + np.floor(t2)) % 2 == 0, 2, 0).astype(np.uint8)
    out[d < 0.008] = 1
    for cx, cy in ((0, 0), (0.5 / k, 0.5 / k)):
        r = np.hypot(wrap(x - cx, 1 / k), wrap(y - cy, 1 / k))
        out[r < 0.035] = 3
        out[r < 0.016] = 1
    return out


# ---- Procedural (noise and field) patterns ---------------------------------------------

def periodic_noise(x, y, freq, seed, aspect=1.0):
    """Sum of a few random sine waves that all repeat on the cell: smooth, seamless noise."""
    r = np.random.default_rng(seed)
    z = np.zeros(x.shape)
    for _ in range(10):
        kx, ky = r.integers(-freq, freq + 1), r.integers(-freq, freq + 1)
        if kx == 0 and ky == 0:
            continue
        z += np.sin(TAU * (kx * x + ky * y / aspect) + r.random() * TAU) / math.hypot(kx, ky)
    return z / np.abs(z).max()


def topographic():
    x, y = grid()
    z = periodic_noise(x, y, 3, 21)
    lines = np.abs(wrap(z * 9)) < 0.09
    out = np.where(np.floor(z * 9) % 3 == 0, 2, np.where(np.floor(z * 9) % 3 == 1, 0, 3)).astype(np.uint8)
    out[lines] = 1
    return out


def marbled_bands():
    x, y = grid()
    z = y * 5 + 0.9 * periodic_noise(x, y, 2, 4)
    k = np.floor(z * 2).astype(int) % 4
    out = np.array([2, 0, 3, 0], np.uint8)[k]
    out[np.abs(wrap(z * 2)) < 0.06] = 1
    return out


def moire_rings():
    x, y = grid()
    ra = np.hypot(wrap(x - 0.3), wrap(y - 0.3))
    rb = np.hypot(wrap(x - 0.7), wrap(y - 0.6))
    a, b = frac(ra * 14) < 0.5, frac(rb * 14) < 0.5
    return np.where(a & b, 1, np.where(a, 2, np.where(b, 3, 0))).astype(np.uint8)


def spiral_field():
    x, y = grid()
    out = np.zeros(x.shape, np.uint8)
    for cx, cy, sgn, idx in ((0.25, 0.25, 1, 2), (0.75, 0.75, -1, 3), (0.75, 0.25, 1, 3), (0.25, 0.75, -1, 2)):
        dx, dy = wrap(x - cx), wrap(y - cy)
        r, th = np.hypot(dx, dy), np.arctan2(dy, dx)
        m = r < 0.24
        arm = frac(sgn * th / TAU * 2 + r * 9) < 0.5
        out[m] = np.where(arm[m], 1, idx)
    return out


def interference():
    x, y = grid()
    z = np.sin(TAU * 3 * x) + np.sin(TAU * 3 * y) + np.sin(TAU * 3 * (x + y)) + np.sin(TAU * 2 * (x - y))
    k = np.floor((z + 4) * 1.2).astype(int) % 3
    out = np.array([0, 2, 3], np.uint8)[k]
    out[np.abs(wrap((z + 4) * 1.2)) < 0.06] = 1
    return out


def dot_grid_gradient():
    # Halftone: dots that swell and shrink across the tile in a seamless wave.
    x, y = grid()
    n = 14
    s = 0.5 + 0.5 * np.sin(TAU * x) * np.cos(TAU * y)
    r = np.hypot(frac(x * n) - 0.5, frac(y * n) - 0.5)
    out = np.where(r < 0.08 + 0.34 * s, 1, 0).astype(np.uint8)
    return out


def stripe_weave():
    x, y = grid()
    k = 8
    over = (np.floor(x * k * 2) + np.floor(y * k * 2)).astype(int) % 2 == 0
    warp = frac(x * k * 2) < 0.75
    weft = frac(y * k * 2) < 0.75
    out = np.zeros(x.shape, np.uint8)
    out[warp & ~over] = 2
    out[weft & over] = 3
    out[(frac(x * k * 2) > 0.7) & (frac(x * k * 2) < 0.78)] = 1
    return out


# ---- Voronoi -----------------------------------------------------------------------------

def _pick(n, seed, choices):
    return np.random.default_rng(seed).choice(choices, n)


def voronoi_mosaic(seed=1, n=26, lead=0.007, choices=(0, 2, 3)):
    x, y = grid()
    s = relax(random_sites(n, seed), 2)
    V = voronoi(s, x, y)
    out = _pick(len(s), seed + 100, choices).astype(np.uint8)[V["i"]]
    out[V["edge"] < lead] = 1
    return out


def stained_glass():
    return voronoi_mosaic(seed=8, n=18, lead=0.016, choices=(0, 2, 3, 2, 3))


def crackle(seed=2, n=45):
    x, y = grid()
    V = voronoi(random_sites(n, seed), x, y)
    w = 0.003 + 0.004 * np.random.default_rng(seed).random(n)[V["i"]]
    return np.where(V["edge"] < w, 1, 0).astype(np.uint8)


def fine_crackle():
    return crackle(seed=12, n=110)


def pebbles():
    x, y = grid()
    s = relax(random_sites(30, 4), 1)
    V = voronoi(s, x, y)
    m = (V["edge"] > 0.012).astype(np.uint8) * 255
    # Wrap-safe blur: pad with the opposite edges before rounding the corners.
    p = 40
    ext = np.pad(m, p, mode="wrap")
    b = np.asarray(Image.fromarray(ext).filter(ImageFilter.GaussianBlur(10)), float)[p:-p, p:-p] / 255
    col = _pick(len(s), 44, (2, 3, 3)).astype(np.uint8)[V["i"]]
    return np.where(b > 0.62, col, 0).astype(np.uint8)


def cell_nuclei():
    x, y = grid()
    s = relax(random_sites(22, 6), 2)
    V = voronoi(s, x, y)
    out = _pick(len(s), 66, (2, 3)).astype(np.uint8)[V["i"]]
    out[V["edge"] < 0.006] = 1
    out[V["d1"] < 0.03] = 1
    out[(V["d1"] > 0.05) & (V["d1"] < 0.06)] = 0
    return out


def organic_honeycomb():
    x, y = grid()
    r = np.random.default_rng(13)
    s = [((i + (0.5 if j % 2 else 0) + r.normal(0, 0.18)) / 6 % 1, (j + r.normal(0, 0.18)) / 6 % 1) for j in range(6) for i in range(6)]
    s = relax(s, 1)
    V = voronoi(s, x, y)
    out = np.full(x.shape, 2, np.uint8)
    out[V["edge"] < 0.016] = 0
    out[V["edge"] < 0.008] = 1
    return out


def manhattan_shards():
    x, y = grid()
    s = random_sites(20, 15)
    V = voronoi(s, x, y, metric="l1")
    out = _pick(len(s), 115, (0, 2, 3)).astype(np.uint8)[V["i"]]
    out[V["edge"] < 0.004] = 1
    return out


def chebyshev_blocks():
    x, y = grid()
    s = random_sites(22, 17)
    V = voronoi(s, x, y, metric="linf")
    out = _pick(len(s), 117, (0, 2, 3)).astype(np.uint8)[V["i"]]
    out[V["edge"] < 0.005] = 1
    out[V["d1"] < 0.025] = 1
    return out


def agate_cells():
    x, y = grid()
    s = relax(random_sites(14, 19), 2)
    V = voronoi(s, x, y)
    ring = np.floor(V["d1"] * 40).astype(int) % 3
    out = np.array([2, 0, 3], np.uint8)[ring]
    out[V["edge"] < 0.006] = 1
    return out


def crystal_facets():
    # Each cell split into wedges from its site; each wedge lit by its facing, so cells read as gems.
    x, y = grid()
    s = relax(random_sites(20, 23), 2)
    V = voronoi(s, x, y)
    rot = np.random.default_rng(23).random(len(s)) * TAU
    th = np.arctan2(V["vy"], V["vx"]) + rot[V["i"]]
    k = np.floor(th / (TAU / 4))
    mid = (k + 0.5) * (TAU / 4) - rot[V["i"]]
    light = np.cos(mid - math.radians(225))
    out = np.where(light > 0.35, 0, np.where(light > -0.35, 2, 3)).astype(np.uint8)
    out[V["edge"] < 0.005] = 1
    wedge = np.abs(wrap(th, TAU / 4)) * V["d1"] < 0.003
    out[wedge] = 1
    return out


def packed_circles():
    x, y = grid()
    s = relax(random_sites(40, 29), 3)
    nn = np.full(len(s), 9.0)
    for i in range(len(s)):
        d = np.hypot(wrap(s[:, 0] - s[i, 0]), wrap(s[:, 1] - s[i, 1]))
        d[i] = 9
        nn[i] = d.min()
    V = voronoi(s, x, y)
    rad = (nn * 0.46)[V["i"]]
    col = _pick(len(s), 129, (2, 3)).astype(np.uint8)[V["i"]]
    out = np.where(V["d1"] < rad, col, 0).astype(np.uint8)
    out[np.abs(V["d1"] - rad * 0.55) < 0.005] = 1
    return out


def voronoi_lace():
    x, y = grid()
    s = relax(random_sites(24, 31), 2)
    V = voronoi(s, x, y)
    out = np.full(x.shape, 2, np.uint8)
    out[V["edge"] < 0.014] = 1
    out[V["edge"] < 0.009] = 0
    out[V["d1"] < 0.02] = 3
    return out


# ---- Medallions (stamps) -----------------------------------------------------------------

def sgrid():
    v, u = np.mgrid[0:N, 0:N]
    return ((u + 0.5) / N * 2 - 1) / 0.96, ((v + 0.5) / N * 2 - 1) / 0.96


def to_px(pts):
    return [((x * 0.96 + 1) / 2 * N, (y * 0.96 + 1) / 2 * N) for x, y in pts]


def outline(out, width=9):
    """Ink along every border between two different indices (ground included)."""
    e = np.zeros(out.shape, bool)
    e[:, 1:] |= out[:, 1:] != out[:, :-1]
    e[1:, :] |= out[1:, :] != out[:-1, :]
    e = np.asarray(Image.fromarray(e.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(width))) > 0
    out = out.copy()
    out[e] = 1
    return out


def star(n, inner, name_seed=0):
    def paint():
        im = Image.new("L", (N, N), 0)
        d = ImageDraw.Draw(im)
        pts = []
        for k in range(2 * n):
            a = -math.pi / 2 + k * math.pi / n
            r = 1 if k % 2 == 0 else inner
            pts.append((r * math.cos(a), r * math.sin(a)))
        d.polygon(to_px(pts), fill=2)
        poly = [(inner * 0.8 * math.cos(-math.pi / 2 + (k + 0.5) * TAU / n), inner * 0.8 * math.sin(-math.pi / 2 + (k + 0.5) * TAU / n)) for k in range(n)]
        d.polygon(to_px(poly), fill=3)
        out = np.asarray(im).copy()
        X, Y = sgrid()
        out[np.hypot(X, Y) < inner * 0.25] = 2
        return outline(out)
    return paint


def nested_polygon(n, rings=5, twist=0.0):
    def paint():
        im = Image.new("L", (N, N), 0)
        d = ImageDraw.Draw(im)
        for k in range(rings):
            r = 1 - k / rings
            a0 = -math.pi / 2 + k * twist
            pts = [(r * math.cos(a0 + i * TAU / n), r * math.sin(a0 + i * TAU / n)) for i in range(n)]
            d.polygon(to_px(pts), fill=2 if k % 2 == 0 else 3)
        return outline(np.asarray(im).copy())
    return paint


def petal_rosette(n):
    def paint():
        X, Y = sgrid()
        r, th = np.hypot(X, Y), np.arctan2(Y, X)
        petal = r < np.abs(np.cos(n * th / 2)) ** 0.7
        which = np.floor((th + math.pi / n) / (TAU / n)).astype(int) % 2
        out = np.where(petal, np.where(which == 0, 2, 3), 0).astype(np.uint8)
        out[r < 0.22] = 3
        out[r < 0.1] = 2
        return outline(out)
    return paint


def sunburst_disc():
    X, Y = sgrid()
    r, th = np.hypot(X, Y), np.arctan2(Y, X)
    out = np.where(r < 1, np.where(np.floor(th / (TAU / 24)).astype(int) % 2 == 0, 2, 3), 0).astype(np.uint8)
    out[r < 0.3] = 0
    out[r < 0.16] = 2
    return outline(out)


def compass_rose():
    im = Image.new("L", (N, N), 0)
    d = ImageDraw.Draw(im)
    for k in range(8):
        a = -math.pi / 2 + k * math.pi / 4
        R, w = (1.0, 0.16) if k % 2 == 0 else (0.62, 0.12)
        tip = (R * math.cos(a), R * math.sin(a))
        l = (w * math.cos(a - math.pi / 2), w * math.sin(a - math.pi / 2))
        rr = (w * math.cos(a + math.pi / 2), w * math.sin(a + math.pi / 2))
        d.polygon(to_px([(0, 0), l, tip]), fill=2)
        d.polygon(to_px([(0, 0), tip, rr]), fill=3)
    out = np.asarray(im).copy()
    X, Y = sgrid()
    r = np.hypot(X, Y)
    out[(np.abs(r - 0.5) < 0.03) & (out == 0)] = 1
    return outline(out)


def seed_of_life():
    X, Y = sgrid()
    R = 1 / 3
    count = (np.hypot(X, Y) < R).astype(int)
    for k in range(6):
        a = k * TAU / 6
        count += np.hypot(X - R * math.cos(a), Y - R * math.sin(a)) < R
    r = np.hypot(X, Y)
    out = np.where(count % 2 == 1, 2, np.where(count > 0, 3, 0)).astype(np.uint8)
    out[(r < 1) & (r > 0.67) & (count == 0)] = 3
    out[np.abs(r - 0.98) < 0.02] = 1
    return outline(out)


def polar_chequer():
    X, Y = sgrid()
    r, th = np.hypot(X, Y), np.arctan2(Y, X)
    ring = np.floor(r ** 0.8 * 8).astype(int)
    sec = np.floor(th / (TAU / 20) + ring * 0.5).astype(int)
    out = np.where(r < 1, np.where((ring + sec) % 2 == 0, 1, 2), 0).astype(np.uint8)
    return out


def quatrefoil_medallion():
    X, Y = sgrid()
    m = np.zeros(X.shape, bool)
    for cx, cy in ((0.5, 0), (-0.5, 0), (0, 0.5), (0, -0.5)):
        m |= np.hypot(X - cx, Y - cy) < 0.5
    out = np.where(m, 2, 0).astype(np.uint8)
    out[(np.abs(X) + np.abs(Y)) < 0.5] = 3
    out[np.maximum(np.abs(X), np.abs(Y)) < 0.18] = 2
    return outline(out)


def shattered_disc():
    X, Y = sgrid()
    r = np.hypot(X, Y)
    s = random_sites(16, 41)
    V = voronoi(s, (X + 1) / 2, (Y + 1) / 2)
    col = _pick(len(s), 141, (2, 3, 2)).astype(np.uint8)[V["i"]]
    out = np.where(r < 1, col, 0).astype(np.uint8)
    out[(r < 1) & (V["edge"] < 0.006)] = 1
    return outline(out, 7)


def hex_medallion():
    X, Y = sgrid()
    h = hexd(X / 2, Y / 2)
    out = np.where(h < 1, 3, 0).astype(np.uint8)
    out[h < 0.75] = 2
    th = np.arctan2(Y, X)
    rr = np.hypot(X, Y)
    out[(rr < 0.62 * (0.6 + 0.4 * np.abs(np.cos(3 * th)))) & (h < 0.75)] = 3
    return outline(out)


# ---- Catalogue ---------------------------------------------------------------------------
# (key, painter, name, family, geom). geom keeps straight edges straight when drawn.

GEO, PROC, VOR = "Generated Geometry", "Procedural", "Voronoi"

CELLS = [
    ("tumbling_blocks", tumbling_blocks, "Tumbling Blocks", GEO, True),
    ("tortoise_shell", tortoise_shell, "Tortoise Shell Hexagons", GEO, True),
    ("star_of_david", star_of_david_lattice, "Star and Hexagon Lattice", GEO, True),
    ("hemp_leaf", hemp_leaf, "Hemp Leaf Lattice", GEO, True),
    ("herringbone", herringbone, "Herringbone", GEO, True),
    ("running_bond", running_bond, "Running Bond Bricks", GEO, True),
    ("chevron", chevron, "Chevron Stripes", GEO, True),
    ("khatam", khatam, "Eight-Point Star and Cross", GEO, True),
    ("ogee", ogee, "Ogee Lattice", GEO, False),
    ("seigaiha", seigaiha, "Wave Fans", GEO, False),
    ("deco_fans", deco_fans, "Deco Fans", GEO, False),
    ("houndstooth", houndstooth, "Houndstooth", GEO, True),
    ("argyle", argyle, "Argyle", GEO, True),
    ("op_squares", op_art_squares, "Op Art Squares", GEO, True),
    ("linked_rings", linked_rings, "Linked Rings", GEO, False),
    ("half_square_quilt", half_square_quilt, "Half-Square Quilt", GEO, True),
    ("triangle_mosaic", triangle_mosaic, "Triangle Mosaic", GEO, True),
    ("swiss_cross", swiss_cross, "Cross and Dot Grid", GEO, True),
    ("diamond_trellis", diamond_trellis, "Diamond Trellis", GEO, True),
    ("truchet_arcs", truchet_arcs, "Truchet Arcs", PROC, False),
    ("truchet_maze", truchet_maze, "Diagonal Maze", PROC, True),
    ("op_waves", op_art_waves, "Op Art Waves", PROC, False),
    ("topographic", topographic, "Topographic Contours", PROC, False),
    ("marbled_bands", marbled_bands, "Marbled Bands", PROC, False),
    ("moire_rings", moire_rings, "Moire Rings", PROC, False),
    ("spiral_field", spiral_field, "Spiral Field", PROC, False),
    ("interference", interference, "Wave Interference", PROC, False),
    ("halftone_wave", dot_grid_gradient, "Halftone Wave", PROC, False),
    ("stripe_weave", stripe_weave, "Stripe Weave", PROC, True),
    ("voronoi_mosaic", voronoi_mosaic, "Voronoi Mosaic", VOR, True),
    ("stained_glass", stained_glass, "Stained Glass", VOR, True),
    ("crackle", crackle, "Crackle", VOR, True),
    ("fine_crackle", fine_crackle, "Fine Crackle", VOR, True),
    ("pebbles", pebbles, "Pebbles", VOR, False),
    ("cell_nuclei", cell_nuclei, "Cells and Nuclei", VOR, False),
    ("organic_honeycomb", organic_honeycomb, "Organic Honeycomb", VOR, True),
    ("manhattan_shards", manhattan_shards, "Angular Shards", VOR, True),
    ("chebyshev_blocks", chebyshev_blocks, "Block Cells", VOR, True),
    ("agate_cells", agate_cells, "Agate Cells", VOR, False),
    ("crystal_facets", crystal_facets, "Crystal Facets", VOR, True),
    ("packed_circles", packed_circles, "Packed Circles", VOR, False),
    ("voronoi_lace", voronoi_lace, "Voronoi Lace", VOR, True),
]

STAMPS = [
    ("star5", star(5, 0.42), "Five-Point Star", GEO, True),
    ("star6", star(6, 0.58), "Six-Point Star", GEO, True),
    ("star8", star(8, 0.6), "Octagram Medallion", GEO, True),
    ("star12", star(12, 0.72), "Twelve-Point Star", GEO, True),
    ("nested_hex", nested_polygon(6, 5), "Nested Hexagons", GEO, True),
    ("nested_squares", nested_polygon(4, 6, math.pi / 4), "Square in Square", GEO, True),
    ("nested_triangles", nested_polygon(3, 5, math.pi / 3), "Nested Triangles", GEO, True),
    ("twist_squares", nested_polygon(4, 8, 0.18), "Twisted Squares", GEO, True),
    ("rosette6", petal_rosette(6), "Six-Petal Rosette", GEO, False),
    ("rosette8", petal_rosette(8), "Eight-Petal Rosette", GEO, False),
    ("rosette12", petal_rosette(12), "Twelve-Petal Rosette", GEO, False),
    ("sunburst", sunburst_disc, "Sunburst Disc", GEO, True),
    ("compass", compass_rose, "Compass Rose", GEO, True),
    ("seed_of_life", seed_of_life, "Seed of Life", GEO, False),
    ("polar_chequer", polar_chequer, "Polar Chequer", PROC, False),
    ("quatrefoil", quatrefoil_medallion, "Quatrefoil Medallion", GEO, False),
    ("hex_medallion", hex_medallion, "Hexagon Flower", GEO, False),
    ("shattered_disc", shattered_disc, "Shattered Disc", VOR, True),
]
