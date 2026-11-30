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


def _dist(dx, dy, metric):
    if metric == "l1":
        return np.abs(dx) + np.abs(dy)
    if metric == "linf":
        return np.maximum(np.abs(dx), np.abs(dy))
    return np.hypot(dx, dy)


def voronoi(sites, x, y, aspect=1.0, metric="l2", images=False):
    """Nearest and second-nearest site on a torus. Returns index, the vector from the nearest
    site to the pixel, and the distance to the cell edge.

    Works block by block: a site can only be nearest or second-nearest somewhere in a block if
    it is within (second-nearest to the block centre + twice the block radius) of the centre,
    so each block tests only a handful of sites. That keeps hundreds of cells fast enough to
    rebuild live."""
    if images or len(sites) < 3:
        return _voronoi_all(sites, x, y, aspect, metric, images)
    s = np.asarray(sites, float)
    H, W = x.shape
    i1 = np.zeros((H, W), np.int32)
    d1, d2, v1x, v1y, v2x, v2y = (np.zeros((H, W)) for _ in range(6))
    B = 64
    for r0 in range(0, H, B):
        for c0 in range(0, W, B):
            bx, by = x[r0:r0 + B, c0:c0 + B], y[r0:r0 + B, c0:c0 + B]
            x0, x1, y0, y1 = bx.min(), bx.max(), by.min(), by.max()
            hx, hy = (x1 - x0) / 2, (y1 - y0) / 2
            rad = hx + hy if metric == "l1" else max(hx, hy) if metric == "linf" else math.hypot(hx, hy)
            cd = _dist(wrap((x0 + x1) / 2 - s[:, 0]), wrap((y0 + y1) / 2 - s[:, 1], aspect), metric)
            cand = np.nonzero(cd <= np.partition(cd, 1)[1] + 2 * rad + 1e-9)[0]
            dx = wrap(bx[..., None] - s[cand, 0])
            dy = wrap(by[..., None] - s[cand, 1], aspect)
            d = _dist(dx, dy, metric)
            o = np.argpartition(d, 1, axis=-1)[..., :2]
            dd = np.take_along_axis(d, o, -1)
            swap = dd[..., 1] < dd[..., 0]
            a = np.where(swap, o[..., 1], o[..., 0])
            b = np.where(swap, o[..., 0], o[..., 1])

            def at(arr, idx):
                return np.take_along_axis(arr, idx[..., None], -1)[..., 0]

            sl = (slice(r0, r0 + B), slice(c0, c0 + B))
            i1[sl] = cand[a]
            d1[sl], d2[sl] = at(d, a), at(d, b)
            v1x[sl], v1y[sl], v2x[sl], v2y[sl] = at(dx, a), at(dy, a), at(dx, b), at(dy, b)
    if metric == "l2":
        edge = (d2 ** 2 - d1 ** 2) / (2 * np.hypot(v2x - v1x, v2y - v1y) + 1e-9)
    else:
        edge = (d2 - d1) / 2
    return {"i": i1, "d1": d1, "edge": edge, "vx": v1x, "vy": v1y}


def _voronoi_all(sites, x, y, aspect=1.0, metric="l2", images=False):
    """Every site against every pixel: for the two-site lattices and their mirror images."""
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

def tumbling_blocks(lw=0.012):
    x, y = grid(R3)
    V = voronoi(hex_sites(), x, y, R3, images=True)
    a = np.degrees(np.arctan2(V["vy"], V["vx"])) % 360
    out = np.where((a >= 210) & (a < 330), 2, np.where((a >= 90) & (a < 210), 3, 0)).astype(np.uint8)
    ink = V["edge"] < lw
    for ang in (90, 210, 330):
        dx, dy = math.cos(math.radians(ang)), math.sin(math.radians(ang))
        along = V["vx"] * dx + V["vy"] * dy
        ink |= (along > 0) & (np.abs(V["vx"] * dy - V["vy"] * dx) < lw)
    out[ink] = 1
    return out


def hexd(vx, vy):
    """Hexagon distance for a pointy-top cell of inradius 0.5 (1 on the edge)."""
    ax, ay = np.abs(vx), np.abs(vy)
    return np.maximum(ax, ax / 2 + ay * R3 / 2) / 0.5


def tortoise_shell(inner=0.66, lw=0.022):
    x, y = grid(R3)
    V = voronoi(hex_sites(), x, y, R3, images=True)
    h = hexd(V["vx"], V["vy"])
    out = np.full(x.shape, 3, np.uint8)
    out[h < inner] = 2
    out[(h > inner - 0.04) & (h < inner + 0.04)] = 1
    out[h < 0.2] = 1
    out[V["edge"] < lw] = 1
    return out


def star_of_david_lattice(lw=0.06, core=0.14):
    # Trihexagonal tiling: a hexagon on each lattice point, triangles between.
    x, y = grid(R3)
    V = voronoi(hex_sites(), x, y, R3, images=True)
    ax, ay = np.abs(V["vx"]), np.abs(V["vy"])
    h2 = np.maximum(ay, ay / 2 + ax * R3 / 2) / (0.5 * R3 / 2)
    a = np.degrees(np.arctan2(V["vy"], V["vx"])) % 360
    corner = np.round((a - 30) / 60).astype(int) % 2
    out = np.where(h2 < 1, 2, np.where(corner == 0, 3, 0)).astype(np.uint8)
    out[np.abs(h2 - 1) < lw] = 1
    out[h2 < core] = 1
    return out


def hemp_leaf(lw=0.009):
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
                segs += [(1, lw, [a, b]), (1, lw, [b, c]), (1, lw, [c, a])]
                segs += [(1, lw * 0.8, [(cx, cy), p]) for p in tri]
    return draw_periodic([], R3, 0, segs)


def herringbone(k=4, gap=0.07):
    # The brick lattice repeats every 4 units, so k (units across the tile) is a multiple of 4.
    items, n = [], int(k)
    g = gap
    for s in range(-n, n + 1):
        for k in range(-2 * n, 2 * n + 2):
            ox, oy = 2 * s, -2 * s
            x0, y0 = k + ox, k + oy
            items.append((2, [(x0 + g, y0 + g), (x0 + 2 - g, y0 + g), (x0 + 2 - g, y0 + 1 - g), (x0 + g, y0 + 1 - g)]))
            x0, y0 = k + ox, k + 1 + oy
            items.append((3, [(x0 + g, y0 + g), (x0 + 1 - g, y0 + g), (x0 + 1 - g, y0 + 2 - g), (x0 + g, y0 + 2 - g)]))
    return draw_periodic([(i, [(x / n, y / n) for x, y in p]) for i, p in items], 1.0, 1)


def running_bond(seed=7, rows=6, cols=3, gap=0.012):
    r = np.random.default_rng(seed)
    items, rows, cols, g = [], int(rows), int(cols), gap
    for j in range(rows):
        off = 0.5 / cols if j % 2 else 0
        for i in range(cols):
            x0, y0 = i / cols + off, j / rows
            items.append((int(r.choice([2, 2, 3, 0])), [(x0 + g, y0 + g), (x0 + 1 / cols - g, y0 + g), (x0 + 1 / cols - g, y0 + 1 / rows - g), (x0 + g, y0 + 1 / rows - g)]))
    return draw_periodic(items, 1.0, 1)


def chevron(zigs=2, rows=4, depth=0.9):
    x, y = grid()
    tri = np.abs(frac(x * int(zigs)) - 0.5) * 2
    z = np.floor(y * int(rows) + tri * depth).astype(int) % 4
    return np.array([1, 2, 0, 3], np.uint8)[z]


def khatam(lw=0.012, ring=0.2):
    # Eight-point stars touching tip to tip, with four-armed crosses between.
    x, y = grid()
    px, py = wrap(x - 0.5), wrap(y - 0.5)
    s = np.minimum(np.maximum(np.abs(px), np.abs(py)), np.maximum(np.abs(px + py), np.abs(px - py)) / math.sqrt(2))
    a = 0.5 / math.sqrt(2)
    out = np.full(x.shape, 3, np.uint8)
    out[s < a] = 2
    out[np.abs(s - a) < lw] = 1
    out[np.abs(s - ring) < lw * 0.8] = 1
    out[s < 0.07] = 1
    cs = np.hypot(wrap(x), wrap(y))
    out[cs < 0.06] = 0
    return out


def ogee(amp=0.5, rows=2):
    x, y = grid()
    A, rows = amp, int(rows)
    s, c = np.sin(TAU * x), np.cos(TAU * x)
    f1, f2 = y * rows - A * s, y * rows + A * s
    g = np.hypot(TAU * A * c, rows)
    d = np.minimum(np.abs(wrap(f1)), np.abs(wrap(f2))) / g
    k1, k2 = np.floor(f1), np.floor(f2)
    out = np.where(k1 == k2, 2, np.where((k1 + k2) % 4 == 1, 3, 0)).astype(np.uint8)
    out[d < 0.011 * rows / 2] = 1
    return out


def seigaiha(rings=10):
    # Overlapping wave fans, each row laid over the one behind it.
    u, v = grid()
    x, y = u * 2, v * 4
    out = np.zeros(u.shape, np.uint8)
    for row in range(9, -3, -1):
        cx0 = 0.5 if row % 2 else 0.0
        for col in range(-2, 5):
            r = np.hypot(x - (cx0 + col), (y - row) / 2)
            m = r < 0.5
            ringline = np.abs(wrap(r * rings)) < 0.13
            fill = 2 if row % 2 else 3
            out[m] = np.where(ringline[m] | (r[m] > 0.47), 1, fill)
            out[m & (r < 0.09)] = 0
    return out


def deco_fans(ribs=9):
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
            rib = np.abs(wrap(th * ribs / math.pi)) * r < 0.012
            band = (np.abs(r - 0.47) < 0.02) | (np.abs(r - 0.18) < 0.015)
            out[m] = np.where(band[m] | (rib[m] & (r[m] > 0.18)), 1, np.where(r[m] < 0.18, 3, 2))
    return out


def houndstooth(k=4):
    x, y = grid()
    k = int(k)
    I, J = np.floor(x * k).astype(int), np.floor(y * k).astype(int)
    fx, fy = frac(x * k), frac(y * k)
    a, b = I % 2, J % 2
    stripe = frac((fx - fy) * 2) < 0.5
    dark = ((a == 0) & (b == 0)) | (((a + b) == 1) & stripe)
    return np.where(dark, 1, 0).astype(np.uint8)


def argyle(dash=7, lw=0.006):
    asp = 1.4
    x, y = grid(asp)
    d1 = np.abs(wrap(x)) / 0.5 + np.abs(wrap(y, asp)) / 0.7
    out = np.where(d1 < 1, 2, 3).astype(np.uint8)
    t1, t2 = x / 0.5 + y / 0.7, x / 0.5 - y / 0.7
    g = math.hypot(1 / 0.5, 1 / 0.7)
    dash = frac((x + y) * int(dash)) < 0.6
    out[((np.abs(wrap(t1, 2)) / g < lw) | (np.abs(wrap(t2, 2)) / g < lw)) & dash] = 1
    return out


def op_art_squares(k=3, rings=6):
    x, y = grid()
    k = int(k)
    I, J = np.floor(x * k).astype(int), np.floor(y * k).astype(int)
    fx, fy = frac(x * k) - 0.5, frac(y * k) - 0.5
    ring = np.floor(np.maximum(np.abs(fx), np.abs(fy)) * 2 * rings).astype(int) % 2
    return np.where((ring + I + J) % 2 == 0, 1, 0).astype(np.uint8)


def op_art_waves(bands=12, amp=0.6, waves=2):
    x, y = grid()
    z = y * int(bands) + amp * np.sin(TAU * x * int(waves) + TAU * y) * np.cos(TAU * y)
    band = np.floor(z).astype(int) % 2
    half = frac(x * 2) < 0.5
    return np.where((band == 0) ^ half, 1, np.where(half, 2, 0)).astype(np.uint8)


def linked_rings(R=0.42, w=0.03):
    x, y = grid()
    ra = np.hypot(wrap(x), wrap(y))
    rb = np.hypot(wrap(x - 0.5), wrap(y - 0.5))
    ina, inb = ra < R, rb < R
    out = np.where(ina & inb, 2, np.where(ina | inb, 3, 0)).astype(np.uint8)
    out[(np.abs(ra - R) < w) | (np.abs(rb - R) < w)] = 1
    return out


def truchet_arcs(seed=11, n=6, lw=0.09):
    x, y = grid()
    n, r = int(n), np.random.default_rng(seed)
    o = r.integers(0, 2, (n, n))
    I, J = np.floor(x * n).astype(int) % n, np.floor(y * n).astype(int) % n
    fx, fy = frac(x * n), frac(y * n)
    oo = o[J, I]
    c1x, c2x = np.where(oo == 0, 0, 1), np.where(oo == 0, 1, 0)
    d1 = np.hypot(fx - c1x, fy - 0)
    d2 = np.hypot(fx - c2x, fy - 1)
    lune = (d1 < 0.5) | (d2 < 0.5)
    out = np.where((I + J + oo + lune) % 2 == 0, 2, 0).astype(np.uint8)
    out[(np.abs(d1 - 0.5) < lw) | (np.abs(d2 - 0.5) < lw)] = 1
    return out


def truchet_maze(seed=3, n=10, lw=0.1):
    x, y = grid()
    n, r = int(n), np.random.default_rng(seed)
    o = r.integers(0, 2, (n, n))
    I, J = np.floor(x * n).astype(int) % n, np.floor(y * n).astype(int) % n
    fx, fy = frac(x * n), frac(y * n)
    d = np.where(o[J, I] == 0, np.abs(fx - fy), np.abs(fx + fy - 1)) / math.sqrt(2)
    return np.where(d < lw, 1, 0).astype(np.uint8)


def half_square_quilt(seed=5, n=6):
    x, y = grid()
    n, r = int(n), np.random.default_rng(seed)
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


def triangle_mosaic(seed=9, n=6):
    # n rows of n triangles; rows alternate their offset, so n is even.
    n = int(n)
    asp = R3 / 2
    r = np.random.default_rng(seed)
    items, hh = [], R3 / 2 / n
    for j in range(n):
        for i in range(-1, n + 1):
            ox = (i + (0.5 if j % 2 else 0)) / n
            y0, y1 = j * hh, (j + 1) * hh
            items.append((int(r.choice([0, 2, 3, 2])), [(ox, y0), (ox + 1 / n, y0), (ox + 0.5 / n, y1)]))
            items.append((int(r.choice([0, 2, 3, 3])), [(ox + 0.5 / n, y1), (ox + 1.5 / n, y1), (ox + 1 / n, y0)]))
    out = draw_periodic(items, asp, 1)
    # Thin ink seams: grow the ink a hair along every colour change.
    edge = np.zeros(out.shape, bool)
    edge[:, 1:] |= out[:, 1:] != out[:, :-1]
    edge[1:, :] |= out[1:, :] != out[:-1, :]
    e = np.asarray(Image.fromarray(edge.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(7))) > 0
    out[e] = 1
    return out


def swiss_cross(size=0.16, arm=0.05, dot=0.04):
    x, y = grid()
    out = np.zeros(x.shape, np.uint8)
    for cx, cy, idx in ((0.25, 0.25, 2), (0.75, 0.75, 3)):
        dx, dy = np.abs(wrap(x - cx)), np.abs(wrap(y - cy))
        out[((dx < size) & (dy < arm)) | ((dx < arm) & (dy < size))] = idx
    dx, dy = np.abs(wrap(x - 0.75)), np.abs(wrap(y - 0.25))
    out[np.hypot(dx, dy) < dot] = 1
    dx, dy = np.abs(wrap(x - 0.25)), np.abs(wrap(y - 0.75))
    out[np.hypot(dx, dy) < dot] = 1
    return out


def diamond_trellis(k=3, lw=0.008):
    x, y = grid()
    k = int(k)
    t1, t2 = (x + y) * k, (x - y) * k
    d = np.minimum(np.abs(wrap(t1)), np.abs(wrap(t2))) / (k * math.sqrt(2))
    out = np.where((np.floor(t1) + np.floor(t2)) % 2 == 0, 2, 0).astype(np.uint8)
    out[d < lw] = 1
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


def topographic(seed=21, levels=9, freq=3):
    x, y = grid()
    z = periodic_noise(x, y, int(freq), seed)
    lines = np.abs(wrap(z * levels)) < 0.09
    out = np.where(np.floor(z * levels) % 3 == 0, 2, np.where(np.floor(z * levels) % 3 == 1, 0, 3)).astype(np.uint8)
    out[lines] = 1
    return out


def marbled_bands(seed=4, bands=4, swirl=0.9, freq=2):
    # Two stripes per band cycle through four colours, so bands is even to meet at the seam.
    x, y = grid()
    z = y * int(bands) + swirl * periodic_noise(x, y, int(freq), seed)
    k = np.floor(z * 2).astype(int) % 4
    out = np.array([2, 0, 3, 0], np.uint8)[k]
    out[np.abs(wrap(z * 2)) < 0.06] = 1
    return out


def moire_rings(rings=14, shift=0.4):
    x, y = grid()
    ra = np.hypot(wrap(x - 0.3), wrap(y - 0.3))
    rb = np.hypot(wrap(x - 0.3 - shift), wrap(y - 0.3 - shift * 0.75))
    a, b = frac(ra * rings) < 0.5, frac(rb * rings) < 0.5
    return np.where(a & b, 1, np.where(a, 2, np.where(b, 3, 0))).astype(np.uint8)


def spiral_field(turns=9, arms=2, size=0.24):
    x, y = grid()
    out = np.zeros(x.shape, np.uint8)
    for cx, cy, sgn, idx in ((0.25, 0.25, 1, 2), (0.75, 0.75, -1, 3), (0.75, 0.25, 1, 3), (0.25, 0.75, -1, 2)):
        dx, dy = wrap(x - cx), wrap(y - cy)
        r, th = np.hypot(dx, dy), np.arctan2(dy, dx)
        m = r < size
        arm = frac(sgn * th / TAU * int(arms) + r * turns) < 0.5
        out[m] = np.where(arm[m], 1, idx)
    return out


def interference(f1=3, f2=2, levels=1.2):
    x, y = grid()
    f1, f2 = int(f1), int(f2)
    z = np.sin(TAU * f1 * x) + np.sin(TAU * f1 * y) + np.sin(TAU * f1 * (x + y)) + np.sin(TAU * f2 * (x - y))
    k = np.floor((z + 4) * levels).astype(int) % 3
    out = np.array([0, 2, 3], np.uint8)[k]
    out[np.abs(wrap((z + 4) * levels)) < 0.06] = 1
    return out


def dot_grid_gradient(n=14, swing=0.34, waves=1):
    # Halftone: dots that swell and shrink across the tile in a seamless wave.
    x, y = grid()
    n, w = int(n), int(waves)
    s = 0.5 + 0.5 * np.sin(TAU * x * w) * np.cos(TAU * y * w)
    r = np.hypot(frac(x * n) - 0.5, frac(y * n) - 0.5)
    out = np.where(r < 0.08 + swing * s, 1, 0).astype(np.uint8)
    return out


def stripe_weave(k=8):
    x, y = grid()
    k = int(k)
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


def voronoi_mosaic(seed=1, n=26, lead=0.007, smooth=2, choices=(0, 2, 3)):
    x, y = grid()
    s = relax(random_sites(int(n), seed), int(smooth))
    V = voronoi(s, x, y)
    out = _pick(len(s), seed + 100, choices).astype(np.uint8)[V["i"]]
    out[V["edge"] < lead] = 1
    return out


def stained_glass(seed=8, n=18, lead=0.016, smooth=2):
    return voronoi_mosaic(seed, n, lead, smooth, choices=(0, 2, 3, 2, 3))


def crackle(seed=2, n=45, lw=0.003):
    x, y = grid()
    n = int(n)
    V = voronoi(random_sites(n, seed), x, y)
    w = lw + 0.004 * np.random.default_rng(seed).random(n)[V["i"]]
    return np.where(V["edge"] < w, 1, 0).astype(np.uint8)


def fine_crackle(seed=12, n=110, lw=0.003):
    return crackle(seed, n, lw)


def pebbles(seed=4, n=30, gap=0.012, soft=10):
    x, y = grid()
    s = relax(random_sites(int(n), seed), 1)
    V = voronoi(s, x, y)
    m = (V["edge"] > gap).astype(np.uint8) * 255
    # Wrap-safe blur: pad with the opposite edges before rounding the corners.
    p = 40
    ext = np.pad(m, p, mode="wrap")
    b = np.asarray(Image.fromarray(ext).filter(ImageFilter.GaussianBlur(soft)), float)[p:-p, p:-p] / 255
    col = _pick(len(s), seed + 40, (2, 3, 3)).astype(np.uint8)[V["i"]]
    return np.where(b > 0.62, col, 0).astype(np.uint8)


def cell_nuclei(seed=6, n=22, nucleus=0.03):
    x, y = grid()
    s = relax(random_sites(int(n), seed), 2)
    V = voronoi(s, x, y)
    out = _pick(len(s), seed + 60, (2, 3)).astype(np.uint8)[V["i"]]
    out[V["edge"] < 0.006] = 1
    out[V["d1"] < nucleus] = 1
    out[(V["d1"] > nucleus + 0.02) & (V["d1"] < nucleus + 0.03)] = 0
    return out


def organic_honeycomb(seed=13, n=6, jitter=0.18):
    # n rows of n cells; rows alternate their offset, so n is even.
    x, y = grid()
    r = np.random.default_rng(seed)
    n = int(n)
    s = [((i + (0.5 if j % 2 else 0) + r.normal(0, jitter)) / n % 1, (j + r.normal(0, jitter)) / n % 1) for j in range(n) for i in range(n)]
    s = relax(s, 1)
    V = voronoi(s, x, y)
    out = np.full(x.shape, 2, np.uint8)
    out[V["edge"] < 0.016] = 0
    out[V["edge"] < 0.008] = 1
    return out


def manhattan_shards(seed=15, n=20):
    x, y = grid()
    s = random_sites(int(n), seed)
    V = voronoi(s, x, y, metric="l1")
    out = _pick(len(s), seed + 100, (0, 2, 3)).astype(np.uint8)[V["i"]]
    out[V["edge"] < 0.004] = 1
    return out


def chebyshev_blocks(seed=17, n=22):
    x, y = grid()
    s = random_sites(int(n), seed)
    V = voronoi(s, x, y, metric="linf")
    out = _pick(len(s), seed + 100, (0, 2, 3)).astype(np.uint8)[V["i"]]
    out[V["edge"] < 0.005] = 1
    out[V["d1"] < 0.025] = 1
    return out


def agate_cells(seed=19, n=14, bands=40):
    x, y = grid()
    s = relax(random_sites(int(n), seed), 2)
    V = voronoi(s, x, y)
    ring = np.floor(V["d1"] * bands).astype(int) % 3
    out = np.array([2, 0, 3], np.uint8)[ring]
    out[V["edge"] < 0.006] = 1
    return out


def crystal_facets(seed=23, n=20, facets=4):
    # Each cell split into wedges from its site; each wedge lit by its facing, so cells read as gems.
    x, y = grid()
    s = relax(random_sites(int(n), seed), 2)
    V = voronoi(s, x, y)
    rot = np.random.default_rng(seed).random(len(s)) * TAU
    th = np.arctan2(V["vy"], V["vx"]) + rot[V["i"]]
    F = TAU / int(facets)
    k = np.floor(th / F)
    mid = (k + 0.5) * F - rot[V["i"]]
    light = np.cos(mid - math.radians(225))
    out = np.where(light > 0.35, 0, np.where(light > -0.35, 2, 3)).astype(np.uint8)
    out[V["edge"] < 0.005] = 1
    wedge = np.abs(wrap(th, F)) * V["d1"] < 0.003
    out[wedge] = 1
    return out


def packed_circles(seed=29, n=40, fill=0.46):
    x, y = grid()
    s = relax(random_sites(int(n), seed), 3)
    nn = np.full(len(s), 9.0)
    for i in range(len(s)):
        d = np.hypot(wrap(s[:, 0] - s[i, 0]), wrap(s[:, 1] - s[i, 1]))
        d[i] = 9
        nn[i] = d.min()
    V = voronoi(s, x, y)
    rad = (nn * fill)[V["i"]]
    col = _pick(len(s), seed + 100, (2, 3)).astype(np.uint8)[V["i"]]
    out = np.where(V["d1"] < rad, col, 0).astype(np.uint8)
    out[np.abs(V["d1"] - rad * 0.55) < 0.005] = 1
    return out


def voronoi_lace(seed=31, n=24, cord=0.014):
    x, y = grid()
    s = relax(random_sites(int(n), seed), 2)
    V = voronoi(s, x, y)
    out = np.full(x.shape, 2, np.uint8)
    out[V["edge"] < cord] = 1
    out[V["edge"] < cord * 0.64] = 0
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


def star(points=5, inner=0.42):
    n = int(points)
    if True:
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


def nested_polygon(sides=6, rings=5, twist=0.0):
    n, rings = int(sides), int(rings)
    if True:
        im = Image.new("L", (N, N), 0)
        d = ImageDraw.Draw(im)
        for k in range(rings):
            r = 1 - k / rings
            a0 = -math.pi / 2 + k * twist
            pts = [(r * math.cos(a0 + i * TAU / n), r * math.sin(a0 + i * TAU / n)) for i in range(n)]
            d.polygon(to_px(pts), fill=2 if k % 2 == 0 else 3)
        return outline(np.asarray(im).copy())


def petal_rosette(petals=6, plump=0.7):
    n = int(petals)
    if True:
        X, Y = sgrid()
        r, th = np.hypot(X, Y), np.arctan2(Y, X)
        petal = r < np.abs(np.cos(n * th / 2)) ** plump
        which = np.floor((th + math.pi / n) / (TAU / n)).astype(int) % 2
        out = np.where(petal, np.where(which == 0, 2, 3), 0).astype(np.uint8)
        out[r < 0.22] = 3
        out[r < 0.1] = 2
        return outline(out)


def sunburst_disc(rays=24, hole=0.3):
    X, Y = sgrid()
    r, th = np.hypot(X, Y), np.arctan2(Y, X)
    out = np.where(r < 1, np.where(np.floor(th / (TAU / int(rays))).astype(int) % 2 == 0, 2, 3), 0).astype(np.uint8)
    out[r < hole] = 0
    out[r < hole * 0.53] = 2
    return outline(out)


def compass_rose(points=8, ring=0.5):
    im = Image.new("L", (N, N), 0)
    d = ImageDraw.Draw(im)
    n = int(points)
    for k in range(n):
        a = -math.pi / 2 + k * TAU / n
        R, w = (1.0, 0.16 * 8 / n * 1.0) if k % 2 == 0 else (0.62, 0.12 * 8 / n)
        tip = (R * math.cos(a), R * math.sin(a))
        l = (w * math.cos(a - math.pi / 2), w * math.sin(a - math.pi / 2))
        rr = (w * math.cos(a + math.pi / 2), w * math.sin(a + math.pi / 2))
        d.polygon(to_px([(0, 0), l, tip]), fill=2)
        d.polygon(to_px([(0, 0), tip, rr]), fill=3)
    out = np.asarray(im).copy()
    X, Y = sgrid()
    r = np.hypot(X, Y)
    out[(np.abs(r - ring) < 0.03) & (out == 0)] = 1
    return outline(out)


def seed_of_life(circles=6):
    X, Y = sgrid()
    R = 1 / 3
    n = int(circles)
    count = (np.hypot(X, Y) < R).astype(int)
    for k in range(n):
        a = k * TAU / n
        count += np.hypot(X - R * math.cos(a), Y - R * math.sin(a)) < R
    r = np.hypot(X, Y)
    out = np.where(count % 2 == 1, 2, np.where(count > 0, 3, 0)).astype(np.uint8)
    out[(r < 1) & (r > 0.67) & (count == 0)] = 3
    out[np.abs(r - 0.98) < 0.02] = 1
    return outline(out)


def polar_chequer(rings=8, sectors=20):
    X, Y = sgrid()
    r, th = np.hypot(X, Y), np.arctan2(Y, X)
    ring = np.floor(r ** 0.8 * int(rings)).astype(int)
    sec = np.floor(th / (TAU / int(sectors)) + ring * 0.5).astype(int)
    out = np.where(r < 1, np.where((ring + sec) % 2 == 0, 1, 2), 0).astype(np.uint8)
    return out


def quatrefoil_medallion(lobes=4):
    X, Y = sgrid()
    n = int(lobes)
    m = np.zeros(X.shape, bool)
    sn = math.sin(math.pi / n)
    lr = 1.2071 * sn / (1 + sn)  # lobes overlap by the same share as the classic four
    for k in range(n):
        a = k * TAU / n
        m |= np.hypot(X - (1 - lr) * math.cos(a), Y - (1 - lr) * math.sin(a)) < lr
    out = np.where(m, 2, 0).astype(np.uint8)
    r, th = np.hypot(X, Y), np.arctan2(Y, X)
    poly = r * np.cos(wrap(th - math.pi / n, TAU / n)) / math.cos(math.pi / n)  # n-gon, vertices toward the lobes
    out[poly < 0.5] = 3
    out[np.maximum(np.abs(X), np.abs(Y)) < 0.18] = 2
    return outline(out)


def shattered_disc(seed=41, n=16):
    X, Y = sgrid()
    r = np.hypot(X, Y)
    s = random_sites(int(n), seed)
    V = voronoi(s, (X + 1) / 2, (Y + 1) / 2)
    col = _pick(len(s), seed + 100, (2, 3, 2)).astype(np.uint8)[V["i"]]
    out = np.where(r < 1, col, 0).astype(np.uint8)
    out[(r < 1) & (V["edge"] < 0.006)] = 1
    return outline(out, 7)


def hex_medallion(petals=3):
    X, Y = sgrid()
    h = hexd(X / 2, Y / 2)
    out = np.where(h < 1, 3, 0).astype(np.uint8)
    out[h < 0.75] = 2
    th = np.arctan2(Y, X)
    rr = np.hypot(X, Y)
    out[(rr < 0.62 * (0.6 + 0.4 * np.abs(np.cos(int(petals) * th)))) & (h < 0.75)] = 3
    return outline(out)


# ---- Catalogue ---------------------------------------------------------------------------
# (key, painter, name, family, geom). geom keeps straight edges straight when drawn.

GEO, PROC, VOR = "Generated Geometry", "Procedural", "Voronoi"

# Shape parameters, shown as sliders in the Studio: (name, label, min, max, step). A "seed"
# parameter also gets a New seed button. Each painter's keyword defaults are the library look.
SEED = ("seed", "Seed", 1, 999, 1)
LW = ("lw", "Line", 0.003, 0.04, 0.001)


def spec(key, fn, name, family, geom, params=(), **defaults):
    return {"key": key, "fn": fn, "name": name, "family": family, "geom": geom, "params": list(params), "defaults": defaults}


CELL_SPECS = [
    spec("tumbling_blocks", tumbling_blocks, "Tumbling Blocks", GEO, True, [LW]),
    spec("tortoise_shell", tortoise_shell, "Tortoise Shell Hexagons", GEO, True, [("inner", "Inner hexagon", 0.3, 0.9, 0.01), ("lw", "Line", 0.008, 0.05, 0.001)]),
    spec("star_of_david", star_of_david_lattice, "Star and Hexagon Lattice", GEO, True, [("lw", "Line", 0.02, 0.14, 0.005), ("core", "Centre dot", 0, 0.5, 0.01)]),
    spec("hemp_leaf", hemp_leaf, "Hemp Leaf Lattice", GEO, True, [("lw", "Line", 0.004, 0.03, 0.001)]),
    spec("herringbone", herringbone, "Herringbone", GEO, True, [("k", "Bricks", 4, 8, 4), ("gap", "Gap", 0, 0.2, 0.005)]),
    spec("running_bond", running_bond, "Running Bond Bricks", GEO, True, [SEED, ("rows", "Rows", 2, 12, 2), ("cols", "Bricks per row", 1, 8, 1), ("gap", "Gap", 0.004, 0.04, 0.001)]),
    spec("chevron", chevron, "Chevron Stripes", GEO, True, [("zigs", "Zigzags", 1, 6, 1), ("rows", "Stripes", 4, 16, 4), ("depth", "Depth", 0.2, 3, 0.05)]),
    spec("khatam", khatam, "Eight-Point Star and Cross", GEO, True, [LW, ("ring", "Inner ring", 0.06, 0.34, 0.01)]),
    spec("ogee", ogee, "Ogee Lattice", GEO, False, [("amp", "Swell", 0.1, 0.9, 0.01), ("rows", "Rows", 2, 6, 2)]),
    spec("seigaiha", seigaiha, "Wave Fans", GEO, False, [("rings", "Rings", 3, 18, 1)]),
    spec("deco_fans", deco_fans, "Deco Fans", GEO, False, [("ribs", "Ribs", 3, 18, 1)]),
    spec("houndstooth", houndstooth, "Houndstooth", GEO, True, [("k", "Checks", 2, 12, 2)]),
    spec("argyle", argyle, "Argyle", GEO, True, [("dash", "Dashes", 2, 16, 1), ("lw", "Line", 0.002, 0.02, 0.001)]),
    spec("op_squares", op_art_squares, "Op Art Squares", GEO, True, [("k", "Squares", 1, 8, 1), ("rings", "Rings", 2, 12, 1)]),
    spec("linked_rings", linked_rings, "Linked Rings", GEO, False, [("R", "Ring size", 0.3, 0.7, 0.01), ("w", "Line", 0.01, 0.08, 0.002)]),
    spec("half_square_quilt", half_square_quilt, "Half-Square Quilt", GEO, True, [SEED, ("n", "Squares", 2, 12, 1)]),
    spec("triangle_mosaic", triangle_mosaic, "Triangle Mosaic", GEO, True, [SEED, ("n", "Rows", 2, 14, 2)]),
    spec("swiss_cross", swiss_cross, "Cross and Dot Grid", GEO, True, [("size", "Cross size", 0.06, 0.24, 0.005), ("arm", "Arm width", 0.02, 0.12, 0.005), ("dot", "Dot", 0, 0.12, 0.005)]),
    spec("diamond_trellis", diamond_trellis, "Diamond Trellis", GEO, True, [("k", "Diamonds", 1, 8, 1), ("lw", "Line", 0.002, 0.03, 0.001)]),
    spec("truchet_arcs", truchet_arcs, "Truchet Arcs", PROC, False, [SEED, ("n", "Tiles", 2, 14, 2), ("lw", "Line", 0.03, 0.2, 0.005)]),
    spec("truchet_maze", truchet_maze, "Diagonal Maze", PROC, True, [SEED, ("n", "Tiles", 4, 24, 1), ("lw", "Line", 0.03, 0.25, 0.005)]),
    spec("op_waves", op_art_waves, "Op Art Waves", PROC, False, [("bands", "Bands", 4, 24, 2), ("amp", "Wave", 0, 2, 0.05), ("waves", "Waves across", 1, 5, 1)]),
    spec("topographic", topographic, "Topographic Contours", PROC, False, [SEED, ("levels", "Contours", 3, 16, 1), ("freq", "Hills", 1, 6, 1)]),
    spec("marbled_bands", marbled_bands, "Marbled Bands", PROC, False, [SEED, ("bands", "Bands", 2, 12, 2), ("swirl", "Swirl", 0, 3, 0.05), ("freq", "Detail", 1, 5, 1)]),
    spec("moire_rings", moire_rings, "Moire Rings", PROC, False, [("rings", "Rings", 4, 28, 1), ("shift", "Shift", 0, 0.5, 0.01)]),
    spec("spiral_field", spiral_field, "Spiral Field", PROC, False, [("turns", "Turns", 2, 20, 1), ("arms", "Arms", 1, 6, 1), ("size", "Size", 0.1, 0.35, 0.01)]),
    spec("interference", interference, "Wave Interference", PROC, False, [("f1", "Wave A", 1, 6, 1), ("f2", "Wave B", 0, 6, 1), ("levels", "Bands", 0.4, 3, 0.05)]),
    spec("halftone_wave", dot_grid_gradient, "Halftone Wave", PROC, False, [("n", "Dots", 6, 28, 1), ("swing", "Swell", 0, 0.42, 0.01), ("waves", "Waves", 1, 4, 1)]),
    spec("stripe_weave", stripe_weave, "Stripe Weave", PROC, True, [("k", "Threads", 2, 16, 1)]),
    spec("voronoi_mosaic", voronoi_mosaic, "Voronoi Mosaic", VOR, True, [SEED, ("n", "Cells", 4, 120, 1), ("lead", "Lead", 0.002, 0.03, 0.001), ("smooth", "Evenness", 0, 6, 1)]),
    spec("stained_glass", stained_glass, "Stained Glass", VOR, True, [SEED, ("n", "Cells", 4, 80, 1), ("lead", "Lead", 0.004, 0.04, 0.001), ("smooth", "Evenness", 0, 6, 1)]),
    spec("crackle", crackle, "Crackle", VOR, True, [SEED, ("n", "Cracks", 8, 200, 1), ("lw", "Line", 0.001, 0.012, 0.0005)]),
    spec("fine_crackle", fine_crackle, "Fine Crackle", VOR, True, [SEED, ("n", "Cracks", 30, 300, 1), ("lw", "Line", 0.001, 0.008, 0.0005)]),
    spec("pebbles", pebbles, "Pebbles", VOR, False, [SEED, ("n", "Pebbles", 6, 90, 1), ("gap", "Gap", 0.004, 0.04, 0.001), ("soft", "Roundness", 2, 20, 1)]),
    spec("cell_nuclei", cell_nuclei, "Cells and Nuclei", VOR, False, [SEED, ("n", "Cells", 4, 70, 1), ("nucleus", "Nucleus", 0.01, 0.08, 0.002)]),
    spec("organic_honeycomb", organic_honeycomb, "Organic Honeycomb", VOR, True, [SEED, ("n", "Rows", 2, 12, 2), ("jitter", "Wobble", 0, 0.4, 0.01)]),
    spec("manhattan_shards", manhattan_shards, "Angular Shards", VOR, True, [SEED, ("n", "Shards", 4, 80, 1)]),
    spec("chebyshev_blocks", chebyshev_blocks, "Block Cells", VOR, True, [SEED, ("n", "Blocks", 4, 80, 1)]),
    spec("agate_cells", agate_cells, "Agate Cells", VOR, False, [SEED, ("n", "Cells", 3, 50, 1), ("bands", "Bands", 10, 90, 1)]),
    spec("crystal_facets", crystal_facets, "Crystal Facets", VOR, True, [SEED, ("n", "Crystals", 4, 70, 1), ("facets", "Facets", 3, 8, 1)]),
    spec("packed_circles", packed_circles, "Packed Circles", VOR, False, [SEED, ("n", "Circles", 6, 120, 1), ("fill", "Size", 0.2, 0.5, 0.01)]),
    spec("voronoi_lace", voronoi_lace, "Voronoi Lace", VOR, True, [SEED, ("n", "Cells", 6, 90, 1), ("cord", "Cord", 0.006, 0.03, 0.001)]),
]

STAR = [("points", "Points", 3, 24, 1), ("inner", "Inner", 0.2, 0.9, 0.01)]
NEST = [("sides", "Sides", 3, 12, 1), ("rings", "Rings", 2, 12, 1), ("twist", "Twist", 0, 1.2, 0.01)]
ROSE = [("petals", "Petals", 3, 24, 1), ("plump", "Plumpness", 0.2, 2, 0.05)]
STAMP_SPECS = [
    spec("star5", star, "Five-Point Star", GEO, True, STAR, points=5, inner=0.42),
    spec("star6", star, "Six-Point Star", GEO, True, STAR, points=6, inner=0.58),
    spec("star8", star, "Octagram Medallion", GEO, True, STAR, points=8, inner=0.6),
    spec("star12", star, "Twelve-Point Star", GEO, True, STAR, points=12, inner=0.72),
    spec("nested_hex", nested_polygon, "Nested Hexagons", GEO, True, NEST, sides=6, rings=5),
    spec("nested_squares", nested_polygon, "Square in Square", GEO, True, NEST, sides=4, rings=6, twist=round(math.pi / 4, 4)),
    spec("nested_triangles", nested_polygon, "Nested Triangles", GEO, True, NEST, sides=3, rings=5, twist=round(math.pi / 3, 4)),
    spec("twist_squares", nested_polygon, "Twisted Squares", GEO, True, NEST, sides=4, rings=8, twist=0.18),
    spec("rosette6", petal_rosette, "Six-Petal Rosette", GEO, False, ROSE, petals=6),
    spec("rosette8", petal_rosette, "Eight-Petal Rosette", GEO, False, ROSE, petals=8),
    spec("rosette12", petal_rosette, "Twelve-Petal Rosette", GEO, False, ROSE, petals=12),
    spec("sunburst", sunburst_disc, "Sunburst Disc", GEO, True, [("rays", "Rays", 6, 64, 2), ("hole", "Centre", 0, 0.7, 0.01)]),
    spec("compass", compass_rose, "Compass Rose", GEO, True, [("points", "Points", 4, 16, 2), ("ring", "Ring", 0, 0.9, 0.01)]),
    spec("seed_of_life", seed_of_life, "Seed of Life", GEO, False, [("circles", "Circles", 3, 12, 1)]),
    spec("polar_chequer", polar_chequer, "Polar Chequer", PROC, False, [("rings", "Rings", 2, 16, 1), ("sectors", "Sectors", 4, 48, 2)]),
    spec("quatrefoil", quatrefoil_medallion, "Quatrefoil Medallion", GEO, False, [("lobes", "Lobes", 3, 10, 1)]),
    spec("hex_medallion", hex_medallion, "Hexagon Flower", GEO, False, [("petals", "Petals", 1, 8, 1)]),
    spec("shattered_disc", shattered_disc, "Shattered Disc", VOR, True, [SEED, ("n", "Shards", 4, 60, 1)]),
]
# Patterns from other traditions (kolam, girih, kente, tartan and more) live in gen_world.
import gen_world as _world  # noqa: E402
CELL_SPECS += _world.CELL_SPECS
STAMP_SPECS += _world.STAMP_SPECS
# American holidays, seasons and regions (with borders of their own) live in gen_seasons.
import gen_seasons as _seasons  # noqa: E402
CELL_SPECS += _seasons.CELL_SPECS
STAMP_SPECS += _seasons.STAMP_SPECS
BAND_SPECS = list(_seasons.BAND_SPECS)
# Carpet fields, medallions and borders (Persian, Kashmiri, village and tribal) live in gen_carpets.
import gen_carpets as _carpets  # noqa: E402
CELL_SPECS += _carpets.CELL_SPECS
STAMP_SPECS += _carpets.STAMP_SPECS
BAND_SPECS += _carpets.BAND_SPECS
import gen_carpets_world as _carpets2  # noqa: E402
CELL_SPECS += _carpets2.CELL_SPECS
STAMP_SPECS += _carpets2.STAMP_SPECS
BAND_SPECS += _carpets2.BAND_SPECS
SPECS = {sp["key"]: dict(sp, kind=kind) for kind, specs in (("cell", CELL_SPECS), ("stamp", STAMP_SPECS), ("band", BAND_SPECS)) for sp in specs}


def param_defaults(sp):
    """Every parameter's library value: the spec's override, else the painter's keyword default."""
    import inspect
    sig = inspect.signature(sp["fn"]).parameters
    return {name: sp["defaults"][name] if name in sp["defaults"] else sig[name].default for name, *_ in sp["params"]}


def paint(key, values=None):
    """Index image for a pattern, with any parameters clamped to their slider ranges."""
    sp = SPECS[key]
    kw = dict(sp["defaults"])
    for name, _, lo, hi, step in sp["params"]:
        if values and name in values:
            v = min(hi, max(lo, float(values[name])))
            v = lo + round((v - lo) / step) * step
            kw[name] = int(round(v)) if float(step).is_integer() else round(v, 6)
    return sp["fn"](**kw)


# The library list cells.py builds from: (key, painter, name, family, geom).
CELLS = [(sp["key"], (lambda k=sp["key"]: paint(k)), sp["name"], sp["family"], sp["geom"]) for sp in CELL_SPECS]
STAMPS = [(sp["key"], (lambda k=sp["key"]: paint(k)), sp["name"], sp["family"], sp["geom"]) for sp in STAMP_SPECS]
BANDS = [(sp["key"], (lambda k=sp["key"]: paint(k)), sp["name"], sp["family"], sp["geom"]) for sp in BAND_SPECS]
