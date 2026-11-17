"""More generated patterns, from pattern traditions around the world.

- Line drawings on dot grids: kolam (South India), sona and Lunda designs (Chokwe, Angola) and
  Celtic knotwork, all from one model: a line that crosses diagonally between the dots and
  bounces off mirrors placed between them (Gerdes' mirror curves, Mercat's knot method).
- Islamic star patterns, jali screens and ajrakh blocks: Hankin's "polygons in contact" on
  periodic tilings, girih included.
- Archimedean tilings and their duals, parquet and paving.
- Lattices: sayagata, ice-ray, bishamon kikko, kagome, yagasuri, uroko.
- Textiles: tartan, gingham, weaves, kente, bandhani, Kuba, rushnyk, Mezen, bogolan, Ndebele.
- Natural growth and line work: Turing patterns, leopard, wood, marble, guilloche, Moore curve.

Same contract as gen_patterns: each painter returns an index image, 0 ground, 1 ink, 2 fill A,
3 fill B; cells are exactly one period, stamps a single motif on ground.
"""
import math

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

import gen_patterns as G

N = G.N
R3 = math.sqrt(3)
TAU = 2 * math.pi
SQ2 = math.sqrt(2)


# ---- Drawing helpers ---------------------------------------------------------------------

def render(ops, aspect=1.0, base=0, caps=True):
    """Draw ops in order, each at every wrap offset before the next, so later ops always lie on
    top. ops, in cell units: ("poly", idx, pts) | ("line", idx, width, pts) | ("disc", idx, r, (x, y))."""
    w, h = N, round(N * aspect)
    im = Image.new("L", (w, h), base)
    d = ImageDraw.Draw(im)
    for op in ops:
        kind = op[0]
        if kind == "disc":
            _, idx, r, (cx, cy) = op
            x0, y0, x1, y1 = (cx - r) * N, (cy - r) * N, (cx + r) * N, (cy + r) * N
        else:
            pts = op[-1]
            pad = op[2] * N if kind == "line" else 0
            xs = [p[0] * N for p in pts]
            ys = [p[1] * N for p in pts]
            x0, x1, y0, y1 = min(xs) - pad, max(xs) + pad, min(ys) - pad, max(ys) + pad
        for oy in (-h, 0, h):
            if y1 + oy < -2 or y0 + oy > h + 2:
                continue
            for ox in (-w, 0, w):
                if x1 + ox < -2 or x0 + ox > w + 2:
                    continue
                if kind == "poly":
                    d.polygon([(x * N + ox, y * N + oy) for x, y in pts], fill=op[1])
                elif kind == "line":
                    px = [(x * N + ox, y * N + oy) for x, y in pts]
                    wd = max(1, round(op[2] * N))
                    d.line(px, fill=op[1], width=wd, joint="curve")
                    if caps and wd > 3:
                        r = wd / 2
                        for x, y in (px[0], px[-1]):
                            d.ellipse((x - r, y - r, x + r, y + r), fill=op[1])
                else:
                    d.ellipse((x0 + ox, y0 + oy, x1 + ox, y1 + oy), fill=op[1])
    return np.asarray(im).copy()


def hashi(*a):
    """Deterministic integer hash of integer arrays (or ints), for per-cell random choices."""
    h = np.int64(1469598103)
    for v in a:
        h = (h ^ (np.asarray(v, np.int64) * np.int64(2654435761) & 0xFFFFFFFF)) * np.int64(16777619) & 0xFFFFFFFF
    return (h >> 7) & 0xFFFFFF


def wrap_blur(img, radius, pad=48):
    ext = np.pad(img, pad, mode="wrap")
    b = Image.fromarray(np.clip(ext * 255, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(radius))
    return np.asarray(b, float)[pad:-pad, pad:-pad] / 255


def fbm(x, y, seed, octaves=3, freq=2, aspect=1.0):
    z, amp, tot = np.zeros(x.shape), 1.0, 0.0
    for o in range(octaves):
        z += amp * G.periodic_noise(x, y, freq * 2 ** o, seed + 17 * o, aspect)
        tot += amp
        amp *= 0.5
    return z / tot


# ---- Mirror curves: kolam, sona, Lunda and Celtic knots -----------------------------------
# Dots sit at the centres of an n x n grid on the torus. The line runs diagonally and meets
# itself at the midpoints of the grid edges ("crossings"). Each crossing is a plain crossing
# (0) or a mirror, which turns the two strands back: 1 keeps each strand on its side of the
# vertical through the crossing, 2 on its side of the horizontal. Crossings live at doubled
# coordinates (U, V) with U + V odd; the curve passes through the half-size "quarter" squares
# one at a time, which is what numbers its steps for Lunda designs.

def _quarter_ends(qx, qy):
    if (qx + qy) % 2 == 0:
        return (qx + 1, qy), (qx, qy + 1)
    return (qx, qy), (qx + 1, qy + 1)


def _trace(S):
    """Walk every loop. Returns the step number of each quarter along its loop and the count."""
    M = S.shape[0]
    step = np.full((M, M), -1, np.int32)
    nl = 0
    for sy in range(M):
        for sx in range(M):
            if step[sy, sx] >= 0:
                continue
            qx, qy = sx, sy
            _, out = _quarter_ends(qx, qy)
            k = 0
            while step[qy % M, qx % M] < 0:
                step[qy % M, qx % M] = k
                k += 1
                U, V = out
                dx = 1 if qx == U else -1
                dy = 1 if qy == V else -1
                st = S[V % M, U % M]
                ex, ey = (-dx, -dy) if st == 0 else (dx, -dy) if st == 1 else (-dx, dy)
                qx, qy = (U if ex > 0 else U - 1), (V if ey > 0 else V - 1)
                a, b = _quarter_ends(qx, qy)
                out = b if a == (U, V) else a
            nl += 1
    return step, nl


def _orbits(M, sym):
    """Crossings grouped by the symmetry: 1 mirrors both ways, 2 adds quarter turns (which swap
    the two mirror types). Each orbit maps crossing -> swapped flag; 'fixed' orbits can only cross."""
    seen, orbits = set(), []
    for V in range(M):
        for U in range(M):
            if (U + V) % 2 == 0 or (U, V) in seen:
                continue
            orb, fixed, stack = {}, False, [((U, V), False)]
            while stack:
                (a, b), sw = stack.pop()
                key = (a % M, b % M)
                if key in orb:
                    fixed |= orb[key] != sw
                    continue
                orb[key] = sw
                if sym >= 1:
                    stack += [((-a, b), sw), ((a, -b), sw)]
                if sym >= 2:
                    stack.append(((-b, a), not sw))
            seen.update(orb)
            orbits.append((orb, fixed))
    return orbits


def _set(S, orbit, t):
    orb, _ = orbit
    for (U, V), sw in orb.items():
        S[V, U] = 0 if t == 0 else (3 - t if sw else t)


def mirror_states(n, seed, breaks, sym=0, one=0):
    """The crossing states for a mirror curve: mirrors at random (per symmetry orbit), then, if
    asked, more mirrors where two different loops cross, until one line draws the whole design."""
    r = np.random.default_rng(seed)
    M = 2 * n
    S = np.zeros((M, M), np.int8)
    orbits = _orbits(M, sym)
    for o in orbits:
        if not o[1] and r.random() < breaks:
            _set(S, o, 1 + int(r.integers(0, 2)))
    if one:
        _, count = _trace(S)
        order = list(range(len(orbits)))
        improved = True
        while count > 1 and improved:
            improved = False
            r.shuffle(order)
            for k in order:
                o = orbits[k]
                (U, V), sw = next(iter(o[0].items()))
                if o[1] or S[V, U] != 0:
                    continue
                for t in r.permutation([1, 2]):
                    _set(S, o, int(t))
                    _, c = _trace(S)
                    if c < count:
                        count, improved = c, True
                        break
                    _set(S, o, 0)
                if count == 1:
                    break
    return S


def mirror_fields(S, n, aspect=1.0):
    """Per-pixel geometry of the curve. In the frame turned 45 degrees (p = u + v, q = u - v)
    each crossing owns a unit square; strands run along its axes, mirrors are arcs round two
    opposite corners. Distances come back in dot spacings."""
    x, y = G.grid(aspect)
    u, v = x * n, y * n
    p, q = u + v, u - v
    a, b = np.floor(p), np.floor(q)
    P, Q = p - a - 0.5, q - b - 0.5
    M = 2 * n
    U = (a + b + 1).astype(np.int64) % M
    V = (a - b).astype(np.int64) % M
    st = S[V, U]
    c1 = np.hypot(P - 0.5, Q - 0.5), np.hypot(P + 0.5, Q + 0.5)
    c2 = np.hypot(P - 0.5, Q + 0.5), np.hypot(P + 0.5, Q - 0.5)
    arc = np.where(st == 1, np.minimum(np.abs(c1[0] - 0.5), np.abs(c1[1] - 0.5)),
                   np.minimum(np.abs(c2[0] - 0.5), np.abs(c2[1] - 0.5)))
    # The corner of the region each pixel is in; regions hold either dots or grid corners.
    sP, sQ = np.where(P >= 0, 1, -1), np.where(Q >= 0, 1, -1)
    m1 = np.where(c1[0] < 0.5, 1, np.where(c1[1] < 0.5, -1, 0))
    m2 = np.where(c2[0] < 0.5, 1, np.where(c2[1] < 0.5, -1, 0))
    half = np.where(st == 0, (sP + sQ) // 2,
                    np.where(st == 1, m1, np.where(m2 == 0, 1, 0)))
    isdot = ((a + b + 1 + half).astype(np.int64) % 2) == 1
    return {"st": st, "dA": np.abs(Q) / SQ2, "dB": np.abs(P) / SQ2, "arc": arc / SQ2,
            "overA": (U % 2) == 1, "isdot": isdot, "u": u, "v": v}


def _plain_line(F):
    return np.where(F["st"] == 0, np.minimum(F["dA"], F["dB"]), F["arc"])


def _dots(F, r):
    return np.hypot(G.frac(F["u"]) - 0.5, G.frac(F["v"]) - 0.5) < r


def kolam(seed=3, n=7, breaks=0.3, sym=2, one=1, lw=0.045, dot=0.085, fill=1):
    n = int(n)
    F = mirror_fields(mirror_states(n, seed, breaks, int(sym), int(one)), n)
    out = np.where(F["isdot"] & (fill > 0), 2, 0).astype(np.uint8)
    out[_plain_line(F) < lw] = 1
    if dot > 0:
        out[_dots(F, dot)] = 1
    return out


def lunda(seed=9, n=6, breaks=0.45, sym=1, one=1, line=0.0):
    """Gerdes' Lunda designs: number the small squares in the order the curve passes through
    them and colour odd and even."""
    n = int(n)
    S = mirror_states(n, seed, breaks, int(sym), int(one))
    step, _ = _trace(S)
    F = mirror_fields(S, n)
    M = 2 * n
    qx = np.floor(F["u"] * 2).astype(np.int64) % M
    qy = np.floor(F["v"] * 2).astype(np.int64) % M
    out = np.where(step[qy, qx] % 2 == 0, 2, 3).astype(np.uint8)
    if line > 0:
        out[_plain_line(F) < line] = 1
    return out


def celtic_knot(seed=5, n=6, breaks=0.3, sym=1, w=0.13, edge=0.03, gap=0.04, back=0):
    """Ribbons that go over and under in turn (the alternation survives every mirror)."""
    n = int(n)
    F = mirror_fields(mirror_states(n, seed, breaks, int(sym), 0), n)
    st, dA, dB, arc = F["st"], F["dA"], F["dB"], F["arc"]
    over = np.where(F["overA"], dA, dB)
    under = np.where(F["overA"], dB, dA)
    out = np.where(F["isdot"] | (back == 0), 0, 3).astype(np.uint8)

    def ribbon(mask, d):
        out[mask] = np.where(d[mask] > w - edge, 1, 2)

    ribbon((st != 0) & (arc < w), arc)
    cross = st == 0
    ribbon(cross & (under < w) & (over >= w + gap), under)
    ribbon(cross & (over < w), over)
    return out


# ---- Hankin's polygons in contact: Islamic star patterns ---------------------------------

def _reg(c, n, R, rot):
    a0 = math.radians(rot)
    return [(c[0] + R * math.cos(a0 + TAU * k / n), c[1] + R * math.sin(a0 + TAU * k / n)) for k in range(n)]


def _hex_points(k):
    L = 1 / k
    return L, [((i + (j % 2) / 2) * L, j * L * R3 / 2) for j in range(2 * k) for i in range(k)]


def _area2(P):
    return sum(P[i][0] * P[(i + 1) % len(P)][1] - P[(i + 1) % len(P)][0] * P[i][1] for i in range(len(P)))


def _centroid(P):
    return (sum(p[0] for p in P) / len(P), sum(p[1] for p in P) / len(P))


def _convex(P):
    s = 0
    n = len(P)
    for i in range(n):
        a, b, c = P[i], P[(i + 1) % n], P[(i + 2) % n]
        z = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])
        if abs(z) < 1e-12:
            continue
        if s == 0:
            s = 1 if z > 0 else -1
        elif (z > 0) != (s > 0):
            return False
    return True


def _snub_square(k):
    a = 1 / k
    s = a * SQ2 / (1 + R3)
    sq = []
    for j in range(k):
        for i in range(k):
            sq.append(_reg((i * a, j * a), 4, s / SQ2, 60))
            sq.append(_reg(((i + 0.5) * a, (j + 0.5) * a), 4, s / SQ2, 30))
    return 1.0, sq, s


def _elongated(k):
    s = 1 / k
    rh = s + s * R3 / 2
    asp = 2 * rh
    sq = []
    for r in range(2):
        for i in range(k):
            sq.append(_reg(((i + 0.5 + r * 0.5) * s, r * rh + s / 2), 4, s / SQ2, 45))
    return asp, sq, s


def _with_triangles(asp, squares, s):
    """Add the triangles of a square-and-triangle tiling: every three vertices that are all one
    edge apart."""
    allsq = [[(x + ox, y + oy) for x, y in P] for P in squares for ox in (-1, 0, 1) for oy in (-asp, 0, asp)]
    verts = []
    for P in allsq:
        for p in P:
            if not any(abs(p[0] - q[0]) < 1e-6 and abs(p[1] - q[1]) < 1e-6 for q in verts):
                verts.append(p)
    V = np.array(verts)
    D = np.hypot(V[:, None, 0] - V[None, :, 0], V[:, None, 1] - V[None, :, 1])
    nb = np.abs(D - s) < 1e-6 * max(1, s * 1e3)
    tris = []
    n = len(V)
    for i in range(n):
        js = np.nonzero(nb[i])[0]
        for j in js[js > i]:
            for l in np.nonzero(nb[i] & nb[j])[0]:
                if l > j:
                    tris.append([tuple(V[i]), tuple(V[j]), tuple(V[l])])
    own = []
    for P in tris:
        c = _centroid(P)
        if 0 <= c[0] < 1 - 1e-9 and 0 <= c[1] < asp - 1e-9:
            own.append(P)
    return squares + own


def tiling(kind, k):
    """A periodic tiling: (aspect, polygons owned by one cell), in cell units."""
    if kind == "4.4.4.4":
        L = 1 / k
        return 1.0, [_reg(((i + 0.5) * L, (j + 0.5) * L), 4, L / SQ2, 45) for i in range(k) for j in range(k)]
    if kind == "4.8.8":
        L = 1 / k
        s = L / (1 + SQ2)
        R8 = s / (2 * math.sin(math.pi / 8))
        polys = []
        for i in range(k):
            for j in range(k):
                polys.append(_reg(((i + 0.5) * L, (j + 0.5) * L), 8, R8, 22.5))
                polys.append(_reg((i * L, j * L), 4, s / SQ2, 0))
        return 1.0, polys
    if kind == "3.3.4.3.4":
        asp, sq, s = _snub_square(k)
        return asp, _with_triangles(asp, sq, s)
    if kind == "3.3.3.4.4":
        asp, sq, s = _elongated(k)
        return asp, _with_triangles(asp, sq, s)
    if kind == "girih":
        return _girih(k)
    L, pts = _hex_points(k)
    up = lambda p: (p[0] + L / 2, p[1] + L * R3 / 6)
    dn = lambda p: (p[0] + L / 2, p[1] - L * R3 / 6)
    mids = lambda p: [(p[0] + L / 2 * math.cos(math.radians(d)), p[1] + L / 2 * math.sin(math.radians(d)), d) for d in (0, 60, 120)]
    polys = []
    for p in pts:
        if kind == "6.6.6":
            polys.append(_reg(p, 6, L / R3, 30))
        elif kind == "3.6.3.6":
            polys += [_reg(p, 6, L / 2, 0), _reg(up(p), 3, L / (2 * R3), 30), _reg(dn(p), 3, L / (2 * R3), 90)]
        elif kind == "4.6.12":
            s = L / (3 + R3)
            polys.append(_reg(p, 12, s / (2 * math.sin(math.pi / 12)), 15))
            polys += [_reg((mx, my), 4, s / SQ2, d + 45) for mx, my, d in mids(p)]
            polys += [_reg(up(p), 6, s, 0), _reg(dn(p), 6, s, 0)]
        elif kind == "3.12.12":
            s = L / (2 + R3)
            polys.append(_reg(p, 12, s / (2 * math.sin(math.pi / 12)), 15))
            polys += [_reg(up(p), 3, s / R3, 30), _reg(dn(p), 3, s / R3, 90)]
        elif kind == "3.4.6.4":
            s = L / (1 + R3)
            polys.append(_reg(p, 6, s, 30))
            polys += [_reg((mx, my), 4, s / SQ2, d + 45) for mx, my, d in mids(p)]
            polys += [_reg(up(p), 3, s / R3, 90), _reg(dn(p), 3, s / R3, 30)]
    return R3, polys


def _inside(pt, P):
    x, y = pt
    c = False
    n = len(P)
    for i in range(n):
        (x1, y1), (x2, y2) = P[i], P[(i + 1) % n]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            c = not c
    return c


def _girih(k):
    """Decagons in zigzag rows (each touching four others) with a bowtie in every gap: the
    periodic girih layout. Width 1 holds k decagons."""
    d = 1 / k                      # centre spacing = twice the apothem
    s = d * math.tan(math.pi / 10)  # side
    R = s / (2 * math.sin(math.pi / 10))
    v1 = (d, 0.0)
    v2 = (d * math.cos(math.radians(72)), d * math.sin(math.radians(72)))
    v3 = (-v2[0], v2[1])
    asp = 2 * v2[1] * k
    centres = []
    for j in range(k):
        for i in range(k):
            base = (i * d, j * 2 * v2[1])
            centres += [base, (base[0] + v2[0], base[1] + v2[1])]
    polys = [_reg(c, 10, R, 18) for c in centres]
    deca = lambda c: _reg(c, 10, R, 18)
    for c in centres:
        lower = abs((c[1] / (2 * v2[1])) - round(c[1] / (2 * v2[1]))) < 1e-9
        w = v2 if lower else v3
        quad = [c, (c[0] + v1[0], c[1]), (c[0] + v1[0] + w[0], c[1] + w[1]), (c[0] + w[0], c[1] + w[1])]
        pts = []
        for cc in quad:
            for p in deca(cc):
                if _inside(p, quad) and not any(math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-7 for q in pts):
                    pts.append(p)
        cx, cy = _centroid(pts)
        pts.sort(key=lambda p: math.atan2(p[1] - cy, p[0] - cx))
        polys.append(pts)
    return asp, polys


def laves(kind, k):
    """The dual tiling: a face round every vertex, through the centres of the faces there."""
    asp, polys = tiling(kind, k)
    allp = [[(x + ox, y + oy) for x, y in P] for P in polys for ox in (-1, 0, 1) for oy in (-asp, 0, asp)]
    cents = [_centroid(P) for P in allp]
    verts = []
    for P in polys:
        for p in P:
            q = (p[0] % 1, p[1] % asp)
            q = (0.0 if abs(q[0] - 1) < 1e-7 else q[0], 0.0 if abs(q[1] - asp) < 1e-7 else q[1])
            if not any(abs(q[0] - r[0]) < 1e-6 and abs(q[1] - r[1]) < 1e-6 for r in verts):
                verts.append(q)
    duals = []
    for vx, vy in verts:
        fc = [cents[i] for i, P in enumerate(allp) if any(abs(px - vx) < 1e-6 and abs(py - vy) < 1e-6 for px, py in P)]
        fc.sort(key=lambda c: math.atan2(c[1] - vy, c[0] - vx))
        if len(fc) >= 3:
            duals.append(fc)
    return asp, duals


def _isect(o1, d1, o2, d2):
    den = d1[0] * d2[1] - d1[1] * d2[0]
    if abs(den) < 1e-12:
        return None
    wx, wy = o2[0] - o1[0], o2[1] - o1[1]
    t1 = (wx * d2[1] - wy * d2[0]) / den
    t2 = (wx * d1[1] - wy * d1[0]) / den
    return t1, t2


def hankin(P, theta, delta):
    """Lines of a star pattern inside polygon P: from each edge midpoint (split by delta) two
    rays at theta to the edge, each running until it meets its partner. Returns (polylines,
    star polygon or None)."""
    n = len(P)
    sgn = 1 if _area2(P) > 0 else -1
    th = math.radians(theta)
    rays = []
    size = max(math.hypot(a[0] - b[0], a[1] - b[1]) for a in P for b in P)
    for i in range(n):
        A, B = P[i], P[(i + 1) % n]
        L = math.hypot(B[0] - A[0], B[1] - A[1])
        e = ((B[0] - A[0]) / L, (B[1] - A[1]) / L)
        nm = (-e[1] * sgn, e[0] * sgn)
        M = ((A[0] + B[0]) / 2, (A[1] + B[1]) / 2)
        oa = (M[0] - e[0] * delta * L, M[1] - e[1] * delta * L)
        ob = (M[0] + e[0] * delta * L, M[1] + e[1] * delta * L)
        rays.append((oa, (-math.cos(th) * e[0] + math.sin(th) * nm[0], -math.cos(th) * e[1] + math.sin(th) * nm[1])))
        rays.append((ob, (math.cos(th) * e[0] + math.sin(th) * nm[0], math.cos(th) * e[1] + math.sin(th) * nm[1])))
    if _convex(P):
        lines, star, ok = [], [], True
        for i in range(n):
            (o1, d1), (o2, d2) = rays[2 * i + 1], rays[(2 * i + 2) % (2 * n)]
            r = _isect(o1, d1, o2, d2)
            if r is None or r[0] <= 0 or r[1] <= 0 or r[0] > size:
                ok = False
                break
            X = (o1[0] + d1[0] * r[0], o1[1] + d1[1] * r[0])
            lines.append([o1, X, o2])
            star += [rays[2 * i][0], o1, X]
        if ok:
            return lines, star
    # Irregular or concave tiles: pair rays greedily, shortest meeting first.
    cand = []
    for i in range(2 * n):
        for j in range(i + 1, 2 * n):
            if i // 2 == j // 2:
                continue
            r = _isect(rays[i][0], rays[i][1], rays[j][0], rays[j][1])
            if r is None or r[0] <= 1e-9 or r[1] <= 1e-9:
                continue
            X = (rays[i][0][0] + rays[i][1][0] * r[0], rays[i][0][1] + rays[i][1][1] * r[0])
            if _inside(X, P):
                cand.append((max(r), i, j, X))
    cand.sort()
    used, lines = set(), []
    for _, i, j, X in cand:
        if i in used or j in used:
            continue
        used |= {i, j}
        lines.append([rays[i][0], X, rays[j][0]])
    return lines, None


def _rank_fill(polys):
    """Fill A for the stars of the tiles with most sides, ground for the rest."""
    most = max(len(P) for P in polys)
    return {len(P): (2 if len(P) == most else 0) for P in polys}


def star_pattern(kind="4.8.8", k=2, angle=67.5, gap=0.0, lw=0.008, strap=0, dual=0, fills=1):
    k = int(k)
    asp, polys = laves(kind, k) if dual else tiling(kind, k)
    fill = _rank_fill(polys)
    ops, lines = [], []
    for P in polys:
        ls, star = hankin(P, angle, gap)
        lines += ls
        if fills:
            ops.append(("poly", 3, P))
            if star:
                ops.append(("poly", fill[len(P)], star))
    if strap:
        ops += [("line", 1, lw * 2 + 0.006, L) for L in lines] + [("line", 0, lw * 2 - 0.002, L) for L in lines]
    else:
        ops += [("line", 1, lw, L) for L in lines]
    return render(ops, asp, 0)


def jali(kind="6.6.6", k=2, angle=60, gap=0.0, stone=0.03, groove=0.006):
    """A pierced stone screen: the star lines are the stone, everything else is the holes."""
    k = int(k)
    asp, polys = tiling(kind, k)
    lines = [L for P in polys for L in hankin(P, angle, gap)[0]]
    frame = [P + [P[0]] for P in polys]
    ops = [("line", 2, stone, L) for L in lines + frame]
    if groove > 0:
        ops += [("line", 3, groove, L) for L in lines]
    return render(ops, asp, 1)


def ajrakh(kind="4.8.8", k=2, angle=60, lw=0.006, dot=0.012):
    """Block-printed star grid: madder stars, indigo between, every line resisted in white
    around a black core, with a white dot in each star."""
    k = int(k)
    asp, polys = tiling(kind, k)
    fill = _rank_fill(polys)
    ops, lines, cents = [], [], []
    for P in polys:
        ls, star = hankin(P, angle, 0)
        lines += ls
        ops.append(("poly", 3, P))
        if star:
            ops.append(("poly", 2 if fill[len(P)] == 2 else 3, star))
        cents.append(_centroid(P))
    frame = [P + [P[0]] for P in polys]
    ops += [("line", 0, lw * 3.2, L) for L in lines] + [("line", 1, lw, L) for L in lines]
    ops += [("line", 0, lw * 1.2, L) for L in frame]
    for c in cents:
        ops += [("disc", 0, dot, c), ("disc", 1, dot * 0.4, c)]
    return render(ops, asp, 0)


def tiling_pattern(kind="4.8.8", k=2, lw=0.007, dual=0):
    """Plain tiles with ink joints; Archimedean tiles coloured by side count, dual (Laves)
    tiles by which way they face."""
    k = int(k)
    asp, polys = laves(kind, k) if dual else tiling(kind, k)
    ops = []
    if dual:
        keys = []
        for P in polys:
            c = _centroid(P)
            far = max(P, key=lambda p: math.hypot(p[0] - c[0], p[1] - c[1]))
            keys.append(round(math.degrees(math.atan2(far[1] - c[1], far[0] - c[0]))) % 360)
        uniq = sorted(set(keys))
        cols = [2, 3, 0]
        for P, kk in zip(polys, keys):
            ops.append(("poly", cols[uniq.index(kk) % 3], P))
    else:
        sides = sorted({len(P) for P in polys}, reverse=True)
        cols = [2, 3, 0]
        for P in polys:
            ops.append(("poly", cols[sides.index(len(P)) % 3], P))
    ops += [("line", 1, lw, P + [P[0]]) for P in polys]
    return render(ops, asp, 0)


# ---- Lattices -----------------------------------------------------------------------------

def _clip(poly, a, b, c):
    """Keep the part of poly with a*x + b*y <= c."""
    out = []
    n = len(poly)
    for i in range(n):
        p, q = poly[i], poly[(i + 1) % n]
        fp, fq = a * p[0] + b * p[1] - c, a * q[0] + b * q[1] - c
        if fp <= 0:
            out.append(p)
        if (fp < 0) != (fq < 0) and fp != fq:
            t = fp / (fp - fq)
            out.append((p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])))
    return out


def voronoi_polys(sites, aspect=1.0):
    """Voronoi cells on the torus as polygons around each site (unwrapped)."""
    polys = []
    for i, (sx, sy) in enumerate(sites):
        P = [(sx - 1, sy - 1), (sx + 1, sy - 1), (sx + 1, sy + 1), (sx - 1, sy + 1)]
        for j, (tx, ty) in enumerate(sites):
            for ox in (-1, 0, 1):
                for oy in (-aspect, 0, aspect):
                    if i == j and ox == 0 and oy == 0:
                        continue
                    qx, qy = tx + ox, ty + oy
                    a, b = qx - sx, qy - sy
                    P = _clip(P, a, b, (qx * qx + qy * qy - sx * sx - sy * sy) / 2)
        polys.append(P)
    return polys


def _parea(P):
    return abs(_area2(P)) / 2


def ice_ray(seed=7, cells=4, size=0.014, lw=0.006, fill=0.2):
    """Cracked-ice window lattice: polygons split by straight cuts into triangles, quadrilaterals
    and pentagons until small (after Stiny's ice-ray grammar)."""
    r = np.random.default_rng(seed)
    sites = G.relax(G.random_sites(int(cells), seed), 2)
    todo = voronoi_polys([tuple(s) for s in sites])
    leaves = []
    while todo:
        P = todo.pop()
        n = len(P)
        if n < 3 or _parea(P) < size * (0.6 + 0.8 * r.random()):
            leaves.append(P)
            continue
        lens = [math.hypot(P[(i + 1) % n][0] - P[i][0], P[(i + 1) % n][1] - P[i][1]) for i in range(n)]
        opts = []
        for i in range(n):
            for j in range(n):
                g = (j - i) % n
                if g == 0:
                    continue
                a1, a2 = g + 2, n - g + 2
                ok = (3 <= a1 <= 5 and 3 <= a2 <= 5) if n <= 5 else (a1 >= 3 and a2 >= 3)
                if ok:
                    opts.append((lens[i] + lens[j] + r.random() * 0.02, i, j))
        if not opts:
            leaves.append(P)
            continue
        opts.sort(reverse=True)
        _, i, j = opts[int(r.integers(0, min(3, len(opts))))]
        t1, t2 = 0.3 + 0.4 * r.random(), 0.3 + 0.4 * r.random()
        A = (P[i][0] + t1 * (P[(i + 1) % n][0] - P[i][0]), P[i][1] + t1 * (P[(i + 1) % n][1] - P[i][1]))
        B = (P[j][0] + t2 * (P[(j + 1) % n][0] - P[j][0]), P[j][1] + t2 * (P[(j + 1) % n][1] - P[j][1]))
        p1 = [A] + [P[(i + 1 + m) % n] for m in range((j - i) % n)] + [B]
        p2 = [B] + [P[(j + 1 + m) % n] for m in range((i - j) % n)] + [A]
        todo += [p1, p2]
    ops = []
    for P in leaves:
        z = r.random()
        ops.append(("poly", 2 if z < fill / 2 else 3 if z < fill else 0, P))
    ops += [("line", 1, lw, P + [P[0]]) for P in leaves]
    return render(ops, 1.0, 0)


def sayagata(k=2, lw=0.022):
    """Interlocked manji fret: a manji on every point of the lattice x + 3y = 0 (mod 5), each
    arm hooking into the next."""
    k = int(k)
    u = 1 / (5 * k)
    arms = [((1, 0), (1, 1)), ((0, 1), (-1, 1)), ((-1, 0), (-1, -1)), ((0, -1), (1, -1))]
    ops = []
    for y in range(5 * k):
        for x in range(5 * k):
            if (x + 3 * y) % 5:
                continue
            for (a, b), (c, d) in arms:
                ops.append(("line", 1, lw, [(x * u, y * u), ((x + a) * u, (y + b) * u), ((x + c) * u, (y + d) * u)]))
    return render(ops, 1.0, 0)


def bishamon_kikko(k=1, lw=0.01, inner=0.62):
    """Bishamon tortoise shell: hexagons in threes, each triad outlined, each hexagon with an
    inner hexagon."""
    k = int(k)
    L = 1 / (3 * k)
    R = L / R3
    asp = R3 / 3
    nb = [(1, 0), (0, 1), (-1, 1), (-1, 0), (0, -1), (1, -1)]

    def rep(i, j):
        c = (i - j) % 3
        return (i, j) if c == 0 else (i - 1, j) if c == 1 else (i, j - 1)

    ops, edges = [], []
    rows = round(asp / (L * R3 / 2))
    for j in range(rows):
        for i in range(-j - 2, 3 * k + 2):
            cx, cy = (i + j / 2) * L, j * L * R3 / 2
            if not (-1e-9 <= cx < 1 - 1e-9):
                continue
            ri, rj = rep(i, j)
            col = [2, 3, 0][((ri - rj) // 3 + rj) % 3]
            ops.append(("poly", col, _reg((cx, cy), 6, R, 30)))
            ih = _reg((cx, cy), 6, R * inner, 30)
            edges.append(("line", 1, lw * 0.6, ih + [ih[0]]))
            for m, (di, dj) in enumerate(nb):
                a0, a1 = math.radians(60 * m - 30), math.radians(60 * m + 30)
                seg = [(cx + R * math.cos(a0), cy + R * math.sin(a0)), (cx + R * math.cos(a1), cy + R * math.sin(a1))]
                same = rep(i + di, j + dj) == (ri, rj)
                edges.append(("line", 1, lw * (0.6 if same else 1.8), seg))
    return render(ops + edges, asp, 0)


def kagome(k=4, w=0.24, edge=0.05):
    """Kagome basket weave: three sets of strands, each over one set and under the other, so
    every strand goes over and under in turn."""
    k = int(k)
    x, y = G.grid(R3)
    d = R3 / (2 * k)
    fams = [((0.0, 1.0), 0.0), ((R3 / 2, 0.5), 0.0), ((-R3 / 2, 0.5), 0.5)]
    dist = []
    for (nx, ny), o in fams:
        t = (x * nx + y * ny) / d - o
        dist.append(np.abs(G.wrap(t)))
    inb = [dd < w for dd in dist]
    out = np.ones(x.shape, np.uint8)
    cols = [2, 3, 0]
    top = np.full(x.shape, -1)
    for f in range(3):
        h = (f + 2) % 3          # f lies under h, over the other
        top[inb[f] & ~inb[h] & (top < 0)] = f
    for f in range(3):
        m = top == f
        out[m] = np.where(dist[f][m] > w - edge, 1, cols[f])
    return out


def yagasuri(cols=4, rows=3, slope=0.6, lw=0.006):
    """Arrow-feather stripes: columns of chevron feathers, each feather in two shades, columns
    half a feather apart."""
    cols, rows = max(2, int(cols) // 2 * 2), int(rows)
    x, y = G.grid()
    c = np.floor(x * cols).astype(int)
    fx = G.frac(x * cols)
    t = y * rows * 2 + (c % 2) * 1.0 + slope * np.abs(fx - 0.5) * 2
    band = np.floor(t).astype(int) % 2
    left = fx < 0.5
    out = np.where(band == 0, np.where(left, 2, 3), 0).astype(np.uint8)
    out[np.abs(fx - 0.5) / cols < lw / 2] = 1
    out[np.minimum(fx, 1 - fx) / cols < lw / 2] = 1
    return out


def uroko(n=6, rows=6):
    """Fish-scale triangles: rows of triangles, every upright one filled, rows alternating."""
    n, rows = int(n), max(2, int(rows) // 2 * 2)
    h = 1 / rows
    ops = []
    for j in range(rows):
        for i in range(-1, n + 1):
            x0 = (i + (0.5 if j % 2 else 0)) / n
            ops.append(("poly", 2 if j % 2 else 3, [(x0, (j + 1) * h), (x0 + 1 / n, (j + 1) * h), (x0 + 0.5 / n, j * h)]))
    return render(ops, 1.0, 0)


# ---- Paving and parquet -------------------------------------------------------------------

def parquet_basket(k=3, planks=3, gap=0.005):
    k, planks = int(k), int(planks)
    s = 1 / k
    ops = []
    for j in range(k):
        for i in range(k):
            x0, y0 = i * s, j * s
            for p in range(planks):
                a, b = p * s / planks + gap, (p + 1) * s / planks - gap
                if (i + j) % 2 == 0:
                    pts, col = [(x0 + gap, y0 + a), (x0 + s - gap, y0 + a), (x0 + s - gap, y0 + b), (x0 + gap, y0 + b)], 2
                else:
                    pts, col = [(x0 + a, y0 + gap), (x0 + b, y0 + gap), (x0 + b, y0 + s - gap), (x0 + a, y0 + s - gap)], 3
                ops.append(("poly", col, pts))
    return render(ops, 1.0, 1)


def parquet_chevron(cols=4, planks=8, slope=0.5, gap=0.004):
    """Chevron parquet: planks cut at an angle, meeting point to point down each seam."""
    cols, planks = max(2, int(cols) // 2 * 2), int(planks)
    x, y = G.grid()
    c = np.floor(x * cols).astype(int)
    fx = G.frac(x * cols)
    edge = np.where(c % 2 == 0, fx, 1 - fx)
    t = y * planks + slope * planks / cols * edge * 2
    out = np.where((np.floor(t).astype(int) + c) % 2 == 0, 2, 3).astype(np.uint8)
    out[np.abs(G.wrap(t)) / planks < gap] = 1
    out[np.minimum(fx, 1 - fx) / cols < gap / 2] = 1
    return out


def fan_cobbles(seed=3, rings=4, stone=0.11, gap=0.012):
    """Fan (segmental arc) paving: rows of overlapping fans, each laid in rings of stones."""
    u, v = G.grid()
    x, y = u * 2, v * 4
    rings = int(rings)
    out = np.ones(u.shape, np.uint8)
    for row in range(9, -3, -1):
        cx0 = 0.5 if row % 2 else 0.0
        for col in range(-2, 5):
            dx, dy = x - (cx0 + col), (y - row) / 2
            r = np.hypot(dx, dy)
            m = r < 0.5
            if not m.any():
                continue
            ring = np.floor(r * 2 * rings).astype(int)
            rm = (ring + 0.5) / (2 * rings)
            th = np.arctan2(dy, dx) + math.pi
            count = np.maximum(2, np.round(TAU * rm / stone)).astype(int)
            idx = np.floor(th / TAU * count).astype(int)
            colr = np.array([2, 3, 2, 0, 3], np.uint8)[hashi(seed, row % 4, col % 2, ring, idx) % 5]
            ringgap = np.abs(G.wrap(r * 2 * rings)) / (2 * rings) < gap / 2
            stgap = np.abs(G.wrap(th / TAU * count)) * TAU * rm / count < gap / 2
            val = np.where(ringgap | stgap | (r > 0.5 - gap), 1, colr)
            out[m] = val[m]
    return out


def ashlar(seed=5, courses=6, gap=0.008):
    """Coursed stone walling: courses of random height, stones of random length."""
    r = np.random.default_rng(seed)
    courses = int(courses)
    hs = r.uniform(0.6, 1.4, courses)
    hs = hs / hs.sum()
    ops, y = [], 0.0
    for h in hs:
        start = x = r.random()
        while x < start + 1 - 1e-6:
            w = min(r.uniform(0.12, 0.32), start + 1 - x)
            if start + 1 - (x + w) < 0.08:
                w = start + 1 - x
            ops.append(("poly", int(r.choice([2, 3, 2, 0])), [(x + gap, y + gap), (x + w - gap, y + gap), (x + w - gap, y + h - gap), (x + gap, y + h - gap)]))
            x += w
        y += h
    return render(ops, 1.0, 1)


# ---- Textiles -----------------------------------------------------------------------------

def tartan(seed=12, threads=48, stripes=5, twill=1):
    """Tartan from a sett: a run of coloured stripes mirrored about its last stripe, the same
    across and down, woven in 2/2 twill so crossing colours show as fine diagonals."""
    r = np.random.default_rng(seed)
    T, stripes = int(threads), int(stripes)
    cols, prev = [], -1
    for _ in range(stripes):
        c = int(r.choice([z for z in (0, 1, 2, 3) if z != prev]))
        cols.append(c)
        prev = c
    widths = r.integers(1, 9, stripes).astype(float)
    seq = cols + cols[-2:0:-1]
    ws = np.array(list(widths) + list(widths[-2:0:-1]))
    ws = np.maximum(1, np.round(ws / ws.sum() * T)).astype(int)
    sett = np.resize(np.repeat(seq, ws), T)
    x, y = G.grid()
    i = np.floor(x * T).astype(int) % T
    j = np.floor(y * T).astype(int) % T
    a, b = sett[i], sett[j]
    top = (((i + j) % 4) < 2) if twill else (((i + j) % 2) == 0)
    return np.where(a == b, a, np.where(top, a, b)).astype(np.uint8)


def gingham(n=8, ratio=0.5):
    x, y = G.grid()
    a = G.frac(x * int(n)) < ratio
    b = G.frac(y * int(n)) < ratio
    return np.where(a & b, 1, np.where(a | b, 2, 0)).astype(np.uint8)


def _runs(top):
    """Position within, and length of, each cyclic run of True along each row."""
    T = top.shape[1]
    pos = np.zeros(top.shape, int)
    ln = np.zeros(top.shape, int)
    for r in range(top.shape[0]):
        row = top[r]
        if row.all():
            pos[r], ln[r] = np.arange(T), T
            continue
        if not row.any():
            continue
        start = next(k for k in range(T) if row[k] and not row[k - 1])
        k = 0
        while k < T:
            q = (start + k) % T
            if not row[q]:
                k += 1
                continue
            m = 0
            while m < T and row[(q + m) % T]:
                m += 1
            for z in range(m):
                pos[r, (q + z) % T] = z
                ln[r, (q + z) % T] = m
            k += m
    return pos, ln


def weave(threads=16, over=2, under=2, shift=1, group=1, gap=0.12):
    """Woven cloth thread by thread: warp floats (fill A) and weft floats (fill B), rounded bars
    with dark gaps. over/under/shift give the weave (1/1/1 plain, 2/2/1 twill, 4/1/2 satin);
    group 2 doubles every thread for basketweave."""
    P, g = int(over) + int(under), int(group)
    T = max(P * g, round(int(threads) / (P * g)) * P * g)
    I, J = np.meshgrid(np.arange(T), np.arange(T))
    warp_top = ((I // g - int(shift) * (J // g)) % P) < int(over)
    wpos, wlen = _runs(warp_top.T)
    wpos, wlen = wpos.T, wlen.T
    fpos, flen = _runs(~warp_top)
    x, y = G.grid()
    i = np.floor(x * T).astype(int) % T
    j = np.floor(y * T).astype(int) % T
    fx, fy = G.frac(x * T), G.frac(y * T)
    wt = warp_top[j, i]
    along = np.where(wt, wpos[j, i] + fy, fpos[j, i] + fx)
    length = np.where(wt, wlen[j, i], flen[j, i])
    across = np.where(wt, fx, fy)
    out = np.where(wt, 2, 3).astype(np.uint8)
    out[(np.abs(across - 0.5) > 0.5 - gap) | (along < gap) | (along > length - gap)] = 1
    return out


def kente(seed=4, strips=6, blocks=4):
    """Strip-woven cloth: narrow strips sewn edge to edge, each alternating warp-striped
    sections with weft-faced blocks, neighbouring strips half a block apart."""
    r = np.random.default_rng(seed)
    S, B = max(2, int(strips) // 2 * 2), max(2, int(blocks) // 2 * 2)
    x, y = G.grid()
    s = np.floor(x * S).astype(int) % S
    fx = G.frac(x * S)
    by = y * B + (s % 2) * 0.5
    b = np.floor(by).astype(int) % B
    fy = G.frac(by)
    base = r.choice([2, 3], S)
    acc = r.choice([1, 0], S)
    nst = r.integers(3, 8, S)
    motif = r.integers(0, 5, (S, B))
    pin = np.floor(fx * nst[s] * 2).astype(int) % 2 == 0
    warp = np.where(pin, base[s], acc[s])
    alt = np.where(base[s] == 2, 3, 2)
    mt = motif[s, b]
    bars = np.floor(fy * 8).astype(int) % 2 == 0
    chk = (np.floor(fx * 4) + np.floor(fy * 6)).astype(int) % 2 == 0
    zig = np.floor(fy * 6 + np.abs(fx - 0.5) * 2).astype(int) % 2 == 0
    dia = np.floor((np.abs(fx - 0.5) + np.abs(fy - 0.5)) * 6).astype(int) % 2 == 0
    lad = (G.frac(fy * 5) < 0.3) | (np.abs(fx - 0.5) > 0.36)
    pat = np.select([mt == 0, mt == 1, mt == 2, mt == 3], [bars, chk, zig, dia], lad)
    weft = np.where(pat, alt, acc[s])
    out = np.where(b % 2 == 0, warp, weft).astype(np.uint8)
    out[np.minimum(fx, 1 - fx) / S < 0.0025] = 1
    return out


def bandhani(seed=3, motifs=3, dot=0.011, rings=3):
    """Tie-dye dots: rings of tiny dots round each motif centre, diamonds of dots between, each
    dot with a dark eye where the thread was tied."""
    r = np.random.default_rng(seed)
    m = int(motifs)
    sp = 1 / m
    ops = []

    def dotat(px, py):
        ops.append(("disc", 2, dot, (px % 1, py % 1)))
        ops.append(("disc", 1, dot * 0.38, (px % 1, py % 1)))

    for j in range(m):
        for i in range(m):
            cx, cy = (i + 0.5) * sp, (j + 0.5) * sp
            dotat(cx, cy)
            for k in range(1, int(rings) + 1):
                rad = k * sp * 0.38 / int(rings)
                cnt = max(4, round(TAU * rad / (dot * 3.2)))
                ph = r.random()
                for q in range(cnt):
                    a = (q + ph) / cnt * TAU
                    dotat(cx + rad * math.cos(a), cy + rad * math.sin(a))
            dx, dy = i * sp, j * sp
            rr = sp * 0.22
            steps = max(2, round(rr / (dot * 3.2)))
            corners = [(rr, 0), (0, rr), (-rr, 0), (0, -rr)]
            for q in range(4 * steps):
                side, t = divmod(q, steps)
                a, b = corners[side], corners[(side + 1) % 4]
                dotat(dx + a[0] + (b[0] - a[0]) * t / steps, dy + a[1] + (b[1] - a[1]) * t / steps)
            dotat(dx, dy)
    return render(ops, 1.0, 0)


def kuba(seed=8, blocks=3, steps=9):
    """Kuba-style labyrinth: blocks of stepped bands (diamonds, squares, zigzags, stairs), each
    shifted or turned at random so the bands break off and restart, as in Kuba raffia cloth."""
    r = np.random.default_rng(seed)
    Bk, St = int(blocks), int(steps)
    x, y = G.grid()
    n = Bk * St
    ix = np.floor(x * n).astype(int) % n
    iy = np.floor(y * n).astype(int) % n
    bx, by = ix // St, iy // St
    lx, ly = ix % St, iy % St
    kind = r.integers(0, 5, (Bk, Bk))[by, bx]
    sh = r.integers(0, 3, (Bk, Bk))[by, bx]
    fl = r.integers(0, 2, (Bk, Bk))[by, bx] == 1
    lx2, ly2 = np.where(fl, ly, lx), np.where(fl, lx, ly)
    h = (St - 1) / 2
    z = np.select([kind == 0, kind == 1, kind == 2, kind == 3],
                  [np.abs(lx2 - h) + np.abs(ly2 - h), np.maximum(np.abs(lx2 - h), np.abs(ly2 - h)),
                   ly2 + np.abs(lx2 % 4 - 1.5), lx2 + ly2], np.abs(lx2 - ly2))
    band = (np.floor(z).astype(int) + sh) % 3
    return np.array([1, 2, 0], np.uint8)[band]


def rushnyk(seed=6, motif=13, style=1, reps=3):
    """Slavic embroidered band: mirrored geometric motifs (hooked lozenges, eight-point stars)
    in a row between borders of small triangles, in cross stitch."""
    r = np.random.default_rng(seed)
    Mz = int(motif) // 2 * 2 + 1
    reps = int(reps)
    W, border = Mz + 1, 4
    H = Mz + 2 * border + 2
    gw = W * reps
    grid = np.zeros((H, gw), np.uint8)
    h = Mz // 2
    first = int(r.integers(0, 2))
    for k in range(reps):
        cy, cx = border + 1 + h, k * W + W // 2
        kind = (first + k) % 2
        for dy in range(-h, h + 1):
            for dx in range(-h, h + 1):
                ax, ay = abs(dx), abs(dy)
                s = ax + ay
                v = 0
                if kind == 0:     # hooked lozenge
                    if s == h or s == h - 3:
                        v = 1
                    elif 1 < s < h - 3:
                        v = 2 if s % 2 == 0 else 0
                    elif s <= 1:
                        v = 3
                    if s == h - 1 and min(ax, ay) <= 1 and max(ax, ay) >= h - 2:
                        v = 1
                else:             # eight-point star
                    a = round(h * 0.62)
                    inside = max(ax, ay) <= a or s <= h
                    inner = max(ax, ay) <= a - 2 or s <= h - 2
                    if inside and not inner:
                        v = 1
                    elif inner:
                        v = 2 if s % 3 else 3
                    if s <= 1:
                        v = 1
                grid[cy + dy, (cx + dx) % gw] = v
    for xx in range(gw):
        t = xx % 4
        hgt = min(t, 3 - t) + 1
        for q in range(hgt):
            grid[border - 1 - q, xx] = 2
            grid[H - border + q, xx] = 2
    gh = H
    asp = gh / gw
    x, y = G.grid(asp)
    ci = np.floor(x * gw).astype(int) % gw
    cj = np.floor(y * gw).astype(int) % gh
    val = grid[cj, ci]
    if style:
        fx, fy = G.frac(x * gw), G.frac(y * gw)
        cross = (np.abs(fx - fy) < 0.2) | (np.abs(fx + fy - 1) < 0.2)
        val = np.where(cross, val, 0)
    return val.astype(np.uint8)


def mezen_border(seed=11, bands=6, reps=8):
    """Northern Russian (Mezen) border work: stacked bands of small triangles, arcs, zigzags,
    dots and crosses in red and black."""
    r = np.random.default_rng(seed)
    nb, reps = int(bands), int(reps)
    x, y = G.grid()
    bi = np.floor(y * nb).astype(int) % nb
    fy = G.frac(y * nb)
    fx = G.frac(x * reps)
    k = r.integers(0, 6, nb)[bi]
    c = r.choice([1, 2], nb)[bi]
    tri = (fy > 0.15 + 0.7 * (1 - np.abs(fx - 0.5) * 2)) & (fy < 0.85)
    arc = np.abs(np.hypot((fx - 0.5) * 1.2, fy - 0.85) - 0.45) < 0.08
    zig = np.abs(fy - 0.5 - 0.6 * (np.abs(G.frac(x * reps * 2) - 0.5) - 0.25)) < 0.09
    dots = np.hypot(G.frac(x * reps * 2) - 0.5, fy - 0.5) < 0.18
    cross = ((np.abs(fx - 0.5) < 0.06) | (np.abs(fy - 0.5) < 0.06)) & (np.abs(fx - 0.5) < 0.3) & (np.abs(fy - 0.5) < 0.3)
    dbl = (np.abs(fy - 0.35) < 0.05) | (np.abs(fy - 0.65) < 0.05)
    m = np.select([k == 0, k == 1, k == 2, k == 3, k == 4], [tri, arc, zig, dots, cross], dbl)
    out = np.where(m, c, 0).astype(np.uint8)
    out[(fy < 0.035) | (fy > 0.965)] = 1
    return out


def bogolan(seed=7, rows=4, cols=3):
    """Mudcloth-style marks: blocks of dots, combs, zigzags, crosses and targets in pale marks
    on a dark ground, with plain divider bars."""
    r = np.random.default_rng(seed)
    R_, C = int(rows), int(cols)
    x, y = G.grid()
    bi = np.floor(y * R_).astype(int) % R_
    bj = np.floor(x * C).astype(int) % C
    fy, fx = G.frac(y * R_), G.frac(x * C)
    k = r.integers(0, 6, (R_, C))[bi, bj]
    n = 4
    gx, gy = G.frac(fx * n), G.frac(fy * n)
    dots = np.hypot(gx - 0.5, gy - 0.5) < 0.17
    comb = (np.abs(G.frac(fx * n * 3) - 0.5) < 0.12) & (gy > 0.2) & (gy < 0.8)
    zig = np.abs(gy - 0.5 - 0.7 * (np.abs(gx - 0.5) - 0.25)) < 0.1
    crs = ((np.abs(gx - gy) < 0.09) | (np.abs(gx + gy - 1) < 0.09)) & (np.hypot(gx - 0.5, gy - 0.5) < 0.42)
    tgt = (np.abs(np.hypot(gx - 0.5, gy - 0.5) - 0.32) < 0.07) | (np.hypot(gx - 0.5, gy - 0.5) < 0.08)
    m = np.select([k == 0, k == 1, k == 2, k == 3, k == 4], [dots, comb, zig, crs, tgt], np.zeros(x.shape, bool))
    out = np.where(k == 5, np.where(dots, 0, 3), np.where(m, 2, 0)).astype(np.uint8)
    out[(np.minimum(fy, 1 - fy) < 0.03) | (np.minimum(fx, 1 - fx) < 0.03)] = 2
    return out


def ndebele(seed=2, panels=3, lw=0.016):
    """Ndebele-style wall panels: bold figures (steps, chevrons, diamonds, nested frames) in
    flat colour with heavy black outlines."""
    r = np.random.default_rng(seed)
    P = int(panels)
    ops, edges = [], []
    ws = r.uniform(0.7, 1.3, P)
    ws = ws / ws.sum()
    x0 = 0.0
    for p in range(P):
        w = ws[p]
        for row in range(2):
            y0, h = row * 0.5, 0.5
            bg = int(r.choice([0, 2, 3]))
            fg = int(r.choice([z for z in (0, 2, 3) if z != bg]))
            box = [(x0, y0), (x0 + w, y0), (x0 + w, y0 + h), (x0, y0 + h)]
            ops.append(("poly", bg, box))
            edges.append(box + [box[0]])
            kind = int(r.integers(0, 4))
            cx, cy = x0 + w / 2, y0 + h / 2
            if kind == 0:
                st = 4
                pts = [(x0 + w * 0.1, y0 + h * 0.9)]
                for s in range(st):
                    xa = x0 + w * (0.1 + 0.4 * s / st)
                    ya = y0 + h * (0.9 - 0.7 * (s + 1) / st)
                    pts += [(xa, ya), (xa + w * 0.4 / st, ya)]
                pts += [(2 * cx - px, py) for px, py in reversed(pts)]
                shapes = [pts]
            elif kind == 1:
                shapes = [[(x0 + w * 0.1, y0 + h * 0.2), (cx, y0 + h * 0.55), (x0 + w * 0.9, y0 + h * 0.2),
                           (x0 + w * 0.9, y0 + h * 0.45), (cx, y0 + h * 0.8), (x0 + w * 0.1, y0 + h * 0.45)]]
            elif kind == 2:
                shapes = [[(cx, y0 + h * 0.1), (x0 + w * 0.9, cy), (cx, y0 + h * 0.9), (x0 + w * 0.1, cy)],
                          [(cx, y0 + h * 0.32), (x0 + w * 0.7, cy), (cx, y0 + h * 0.68), (x0 + w * 0.3, cy)]]
            else:
                shapes = [[(x0 + w * a, y0 + h * a), (x0 + w * (1 - a), y0 + h * a), (x0 + w * (1 - a), y0 + h * (1 - a)),
                           (x0 + w * a, y0 + h * (1 - a))] for a in (0.12, 0.28)]
            for q, sh in enumerate(shapes):
                ops.append(("poly", fg if q % 2 == 0 else bg, sh))
                edges.append(sh + [sh[0]])
        x0 += w
    return render(ops + [("line", 1, lw, e) for e in edges], 1.0, 0)


# ---- Natural growth -----------------------------------------------------------------------

def _turing(seed, scale, bias, n=256, iters=26):
    """A Turing (activator-inhibitor) pattern by repeated band-pass filtering and squashing on a
    torus: bias near 0 grows mazes, away from 0 spots."""
    r = np.random.default_rng(seed)
    z = r.normal(size=(n, n))
    f = np.fft.fftfreq(n)
    k2 = f[None, :] ** 2 + f[:, None] ** 2
    sa = max(1.0, scale * n / 2.6)
    K = np.exp(-2 * math.pi ** 2 * sa ** 2 * k2) - np.exp(-2 * math.pi ** 2 * (2 * sa) ** 2 * k2)
    for _ in range(iters):
        z = np.real(np.fft.ifft2(np.fft.fft2(z) * K))
        z = np.tanh(3 * z / (z.std() + 1e-9) + bias)
    pad = 16
    ext = np.pad(z, pad, mode="wrap")
    size = (n + 2 * pad) * N // n
    big = Image.fromarray(((ext + 1) * 127.5).astype(np.uint8)).resize((size, size), Image.BICUBIC)
    a = np.asarray(big, float) / 127.5 - 1
    o = pad * N // n
    return a[o:o + N, o:o + N]


def turing(seed=5, scale=0.05, bias=0.0, edge=0.12):
    z = _turing(seed, scale, bias)
    out = np.where(z > 0, 2, 3).astype(np.uint8)
    out[np.abs(z) < edge] = 1
    return out


def leopard(seed=14, scale=0.07, broken=0.35):
    """Rosettes: dark broken rings round tawny centres on a paler coat."""
    z = _turing(seed, scale, 1.5)
    x, y = G.grid()
    nz = G.periodic_noise(x, y, 7, seed + 3)
    out = np.full(x.shape, 2, np.uint8)
    out[(z < 0.55) & (nz > broken - 0.7)] = 1
    out[z < -0.15] = 3
    return out


def wood_grain(seed=6, rings=14, warp=0.5, knots=2):
    """Plain-sawn wood: growth rings drifting across the board, bending round knots."""
    x, y = G.grid()
    r = np.random.default_rng(seed)
    z = y * int(rings) + warp * 3 * fbm(x, y, seed, 3, 1)
    for _ in range(int(knots)):
        kx, ky = r.random(), r.random()
        d = np.hypot(G.wrap(x - kx) * 1.6, G.wrap(y - ky))
        z += 2.2 * np.exp(-(d / 0.07) ** 2) * (1 + 0.3 * r.random())
    f = G.frac(z)
    out = np.where(f < 0.62, 2, 3).astype(np.uint8)
    out[(f < 0.05) | (f > 0.97)] = 1
    return out


def marble(seed=8, veins=2, turb=0.7, detail=4):
    """Veined marble: a few dark veins with a soft halo and fine hairline cracks."""
    x, y = G.grid()
    z = (x + y) * int(veins) + turb * 1.6 * fbm(x, y, seed, int(detail), 2)
    s = np.abs(np.sin(math.pi * z))
    z2 = (x - y) * int(veins) * 2 + turb * 2.4 * fbm(x, y, seed + 5, int(detail), 3)
    s2 = np.abs(np.sin(math.pi * z2))
    out = np.zeros(x.shape, np.uint8)
    out[s < 0.16] = 3
    out[s < 0.07] = 2
    out[(s < 0.022) | (s2 < 0.008)] = 1
    return out


# ---- Line work ----------------------------------------------------------------------------

def guilloche_waves(lines=24, amp=0.35, waves=3, drift=2, lw=0.0025):
    """Engine-turned waves: two families of wavy lines, each line a little out of step with the
    last, crossing into a fine net."""
    x, y = G.grid()
    n, w, dr = int(lines), int(waves), int(drift)
    best = np.full(x.shape, 9.0)
    for sgn in (1, -1):
        for i in range(n):
            yi = (i + amp * np.sin(TAU * w * x + TAU * dr * i / n * sgn)) / n
            best = np.minimum(best, np.abs(G.wrap(y - yi)))
    out = np.zeros(x.shape, np.uint8)
    out[best < 0.5 / n] = 2
    out[best < lw] = 1
    return out


def moore_curve(order=4, lw=0.32):
    """A Moore curve: one closed line that visits every cell of a 2^order grid."""
    order = int(order)
    s = "LFL+F+LFL"
    for _ in range(order - 1):
        s = "".join({"L": "-RF+LFL+FR-", "R": "+LF-RFR-FL+"}.get(c, c) for c in s)
    x = y = 0
    dx, dy = 0, 1
    pts = [(0, 0)]
    for c in s:
        if c == "F":
            x, y = x + dx, y + dy
            pts.append((x, y))
        elif c == "+":
            dx, dy = -dy, dx
        elif c == "-":
            dx, dy = dy, -dx
    mx, my = min(p[0] for p in pts), min(p[1] for p in pts)
    m = 2 ** order
    pts = [((px - mx + 0.5) / m, (py - my + 0.5) / m) for px, py in pts]
    return render([("line", 1, lw / m, pts + [pts[0]])], 1.0, 0)


def hex_truchet(seed=7, k=5, lw=0.05):
    """Hexagonal Truchet: three arcs in each hexagon, turned one of two ways at random; the
    curves never cross, so the regions take two colours."""
    k = int(k)
    L = 1 / k
    R = L / R3
    x, y = G.grid(R3)
    sites = [((i + (j % 2) / 2) * L, j * L * R3 / 2) for j in range(2 * k) for i in range(k)]
    V = G.voronoi(sites, x, y, R3)
    orient = np.random.default_rng(seed).integers(0, 2, len(sites))[V["i"]]
    best = np.full(x.shape, 9.0)
    cap = np.full(x.shape, -1)
    for m in range(6):
        a = math.radians(30 + 60 * m)
        d = np.hypot(V["vx"] - R * math.cos(a), V["vy"] - R * math.sin(a))
        use = (m % 2) == orient
        best = np.where(use, np.minimum(best, np.abs(d - R / 2)), best)
        cap = np.where(use & (d < R / 2), m % 2, cap)
    cls = np.where(cap >= 0, cap, 1 - orient)
    out = np.where(cls == 0, 2, 3).astype(np.uint8)
    out[best < lw * L] = 1
    return out


def guilloche_rosette(lobes=12, lines=10, depth=0.12, lw=0.0025):
    """Banknote rosette: wavy rings, each turned a little from the last, in two bands."""
    im = Image.new("L", (N, N), 0)
    d = ImageDraw.Draw(im)
    box = lambda r: G.to_px([(-r, -r)])[0] + G.to_px([(r, r)])[0]
    d.ellipse(box(0.98), fill=2)
    d.ellipse(box(0.5), fill=3)
    L, n = int(lobes), int(lines)
    wd = max(1, round(lw * N))
    for R0, dep in ((0.74, depth), (0.32, depth * 0.7)):
        for m in range(n):
            ph = TAU * m / (n * L)
            pts = []
            for t in range(721):
                th = TAU * t / 720
                rr = R0 + dep * math.cos(L * (th + ph))
                pts.append((rr * math.cos(th), rr * math.sin(th)))
            d.line(G.to_px(pts), fill=1, width=wd, joint="curve")
    d.ellipse(box(0.98), outline=1, width=wd * 3)
    return np.asarray(im).copy()


# ---- Catalogue ----------------------------------------------------------------------------
# Merged into gen_patterns' catalogue (import gen_patterns, not this module, first).

KNOT, STARS, TILE = "Knots & Line Drawings", "Islamic Stars", "Tilings & Paving"
LATT, TEX, NAT = "Lattices", "Textiles", "Natural"
spec, SEED = G.spec, G.SEED

MIRROR = [SEED, ("n", "Dots across", 3, 14, 1), ("breaks", "Turns", 0, 1, 0.05), ("sym", "Symmetry", 0, 2, 1)]
KOLAM = MIRROR + [("one", "One line", 0, 1, 1), ("lw", "Line", 0.02, 0.12, 0.005), ("dot", "Dots", 0, 0.15, 0.005), ("fill", "Fill", 0, 1, 1)]
CELTIC = [SEED, ("n", "Grid", 2, 12, 1), ("breaks", "Turns", 0, 1, 0.05), ("sym", "Symmetry", 0, 2, 1),
          ("w", "Ribbon", 0.06, 0.3, 0.01), ("edge", "Edge", 0.01, 0.08, 0.005), ("gap", "Gap", 0, 0.1, 0.005), ("back", "Background", 0, 1, 1)]
HANK = [("k", "Repeats", 1, 4, 1), ("angle", "Contact angle", 30, 85, 0.5), ("gap", "Gap", 0, 0.3, 0.01), ("lw", "Line", 0.002, 0.03, 0.001)]
JALI = [("k", "Repeats", 1, 4, 1), ("angle", "Contact angle", 30, 85, 0.5), ("stone", "Stone", 0.01, 0.06, 0.002), ("groove", "Groove", 0, 0.02, 0.001)]
TIL = [("k", "Repeats", 1, 6, 1), ("lw", "Joint", 0.002, 0.03, 0.001)]
WEAVE = [("threads", "Threads", 8, 48, 1), ("over", "Over", 1, 5, 1), ("under", "Under", 1, 5, 1), ("shift", "Step", 1, 4, 1),
         ("group", "Threads together", 1, 3, 1), ("gap", "Gap", 0.04, 0.3, 0.01)]
TURING = [SEED, ("scale", "Size", 0.02, 0.12, 0.005), ("bias", "Spots", 0, 2, 0.05), ("edge", "Outline", 0, 0.3, 0.01)]

CELL_SPECS = [
    spec("kolam", kolam, "Kolam Loops", KNOT, False, KOLAM),
    spec("kolam_web", kolam, "Pulli Kolam Web", KNOT, False, KOLAM, seed=8, n=6, one=0, sym=1, breaks=0.4),
    spec("sona", kolam, "Sona Sand Drawing", KNOT, False, KOLAM, seed=4, n=5, breaks=0.5, sym=0, fill=0),
    spec("lunda", lunda, "Lunda Design", KNOT, True, MIRROR + [("one", "One line", 0, 1, 1), ("line", "Curve", 0, 0.08, 0.005)]),
    spec("celtic_knot", celtic_knot, "Celtic Knotwork", KNOT, False, CELTIC),
    spec("celtic_panel", celtic_knot, "Celtic Interlace Panel", KNOT, False, CELTIC, seed=2, n=4, back=1, w=0.2),
    spec("hex_truchet", hex_truchet, "Hexagonal Truchet", KNOT, False, [SEED, ("k", "Hexagons", 2, 10, 1), ("lw", "Line", 0.01, 0.15, 0.005)]),
    spec("moore_curve", moore_curve, "Moore Curve", KNOT, True, [("order", "Order", 2, 6, 1), ("lw", "Line", 0.1, 0.7, 0.01)]),
    spec("guilloche_waves", guilloche_waves, "Guilloche Waves", KNOT, False,
         [("lines", "Lines", 8, 48, 1), ("amp", "Wave", 0, 1, 0.01), ("waves", "Waves", 1, 6, 1), ("drift", "Drift", 0, 6, 1), ("lw", "Line", 0.001, 0.008, 0.0005)]),
    spec("star_octagon", star_pattern, "Octagon Star Lattice", STARS, True, HANK, kind="4.8.8", k=2, angle=67.5),
    spec("star_square", star_pattern, "Eight-Point Square Stars", STARS, True, HANK, kind="4.4.4.4", k=2, angle=67.5),
    spec("star_hex", star_pattern, "Six-Point Star Strapwork", STARS, True, HANK, kind="6.6.6", k=2, angle=70),
    spec("star_trihex", star_pattern, "Star and Hexagon Strapwork", STARS, True, HANK, kind="3.6.3.6", k=2, angle=60),
    spec("star_twelve", star_pattern, "Twelve-Point Rosettes", STARS, True, HANK, kind="4.6.12", k=1, angle=65),
    spec("star_dodeca", star_pattern, "Dodecagon Stars", STARS, True, HANK, kind="3.12.12", k=1, angle=70),
    spec("star_3464", star_pattern, "Hexagon and Square Stars", STARS, True, HANK, kind="3.4.6.4", k=1, angle=60),
    spec("girih", star_pattern, "Girih Ten-Point Stars", STARS, True, HANK, kind="girih", k=1, angle=54),
    spec("girih_strap", star_pattern, "Girih Strapwork", STARS, True, HANK, kind="girih", k=1, angle=54, strap=1),
    spec("star_cairo", star_pattern, "Cairo Star Pattern", STARS, True, HANK, kind="3.3.4.3.4", k=1, angle=60, dual=1),
    spec("jali_hex", jali, "Jali Hexagonal Screen", STARS, True, JALI),
    spec("jali_oct", jali, "Jali Octagonal Screen", STARS, True, JALI, kind="4.8.8", angle=67.5),
    spec("ajrakh", ajrakh, "Ajrakh Star Block", STARS, True, [("k", "Repeats", 1, 4, 1), ("angle", "Contact angle", 30, 85, 0.5), ("lw", "Line", 0.002, 0.015, 0.0005), ("dot", "Dots", 0, 0.03, 0.001)]),
    spec("snub_square", tiling_pattern, "Snub Square Tiling", TILE, True, TIL, kind="3.3.4.3.4", k=2),
    spec("elongated_tri", tiling_pattern, "Squares and Triangles in Rows", TILE, True, TIL, kind="3.3.3.4.4", k=3),
    spec("tiling_4612", tiling_pattern, "Dodecagon, Hexagon and Square", TILE, True, TIL, kind="4.6.12", k=1),
    spec("tiling_3464", tiling_pattern, "Hexagon, Square and Triangle", TILE, True, TIL, kind="3.4.6.4", k=1),
    spec("tiling_488", tiling_pattern, "Octagon and Square", TILE, True, TIL, kind="4.8.8", k=2),
    spec("tiling_31212", tiling_pattern, "Dodecagon and Triangle", TILE, True, TIL, kind="3.12.12", k=1),
    spec("cairo", tiling_pattern, "Cairo Pentagons", TILE, True, TIL, kind="3.3.4.3.4", k=2, dual=1),
    spec("kisrhombille", tiling_pattern, "Kisrhombille Triangles", TILE, True, TIL, kind="4.6.12", k=1, dual=1),
    spec("deltoidal", tiling_pattern, "Deltoidal Kites", TILE, True, TIL, kind="3.4.6.4", k=1, dual=1),
    spec("tetrakis", tiling_pattern, "Tetrakis Squares", TILE, True, TIL, kind="4.8.8", k=2, dual=1),
    spec("triakis", tiling_pattern, "Triakis Triangles", TILE, True, TIL, kind="3.12.12", k=1, dual=1),
    spec("prismatic", tiling_pattern, "Prismatic Pentagons", TILE, True, TIL, kind="3.3.3.4.4", k=3, dual=1),
    spec("parquet_basket", parquet_basket, "Basketweave Parquet", TILE, True, [("k", "Squares", 1, 6, 1), ("planks", "Planks", 2, 6, 1), ("gap", "Gap", 0.001, 0.02, 0.001)]),
    spec("parquet_chevron", parquet_chevron, "Chevron Parquet", TILE, True, [("cols", "Columns", 2, 10, 2), ("planks", "Planks", 2, 16, 1), ("slope", "Slope", 0, 2, 0.05), ("gap", "Gap", 0.001, 0.02, 0.001)]),
    spec("fan_cobbles", fan_cobbles, "Fan Cobbles", TILE, False, [SEED, ("rings", "Rings", 2, 8, 1), ("stone", "Stone", 0.05, 0.25, 0.01), ("gap", "Gap", 0.004, 0.03, 0.001)]),
    spec("ashlar", ashlar, "Ashlar Courses", TILE, True, [SEED, ("courses", "Courses", 2, 12, 1), ("gap", "Gap", 0.002, 0.03, 0.001)]),
    spec("ice_ray", ice_ray, "Ice-Ray Lattice", LATT, True, [SEED, ("cells", "Panes", 2, 10, 1), ("size", "Piece size", 0.004, 0.05, 0.001), ("lw", "Line", 0.002, 0.02, 0.001), ("fill", "Filled", 0, 1, 0.05)]),
    spec("sayagata", sayagata, "Sayagata Fret", LATT, True, [("k", "Repeats", 1, 4, 1), ("lw", "Line", 0.008, 0.05, 0.001)]),
    spec("bishamon_kikko", bishamon_kikko, "Bishamon Tortoise Shell", LATT, True, [("k", "Repeats", 1, 3, 1), ("lw", "Line", 0.004, 0.03, 0.001), ("inner", "Inner hexagon", 0.3, 0.85, 0.01)]),
    spec("kagome", kagome, "Kagome Weave", LATT, True, [("k", "Strands", 2, 8, 1), ("w", "Strand width", 0.12, 0.32, 0.01), ("edge", "Edge", 0.02, 0.1, 0.005)]),
    spec("yagasuri", yagasuri, "Arrow Feathers", LATT, True, [("cols", "Columns", 2, 12, 2), ("rows", "Feathers", 1, 8, 1), ("slope", "Slope", 0, 2, 0.05), ("lw", "Line", 0, 0.02, 0.001)]),
    spec("uroko", uroko, "Fish-Scale Triangles", LATT, True, [("n", "Across", 2, 12, 1), ("rows", "Rows", 2, 12, 2)]),
    spec("tartan", tartan, "Tartan", TEX, True, [SEED, ("threads", "Threads", 16, 96, 4), ("stripes", "Stripes", 2, 9, 1), ("twill", "Twill", 0, 1, 1)]),
    spec("gingham", gingham, "Gingham", TEX, True, [("n", "Checks", 2, 24, 1), ("ratio", "Stripe", 0.2, 0.8, 0.01)]),
    spec("twill", weave, "Twill Weave", TEX, True, WEAVE),
    spec("satin", weave, "Satin Weave", TEX, True, WEAVE, threads=20, over=4, under=1, shift=2),
    spec("basket_cloth", weave, "Basketweave Cloth", TEX, True, WEAVE, over=1, under=1, shift=1, group=2),
    spec("kente", kente, "Kente Strips", TEX, True, [SEED, ("strips", "Strips", 2, 12, 2), ("blocks", "Blocks", 2, 10, 2)]),
    spec("bandhani", bandhani, "Bandhani Dots", TEX, False, [SEED, ("motifs", "Motifs", 1, 6, 1), ("dot", "Dot", 0.005, 0.02, 0.001), ("rings", "Rings", 1, 6, 1)]),
    spec("kuba", kuba, "Kuba Labyrinth", TEX, True, [SEED, ("blocks", "Blocks", 1, 6, 1), ("steps", "Steps", 5, 15, 1)]),
    spec("rushnyk", rushnyk, "Rushnyk Embroidery", TEX, True, [SEED, ("motif", "Motif", 7, 21, 2), ("style", "Cross stitch", 0, 1, 1), ("reps", "Motifs", 1, 6, 1)]),
    spec("mezen", mezen_border, "Mezen Borders", TEX, False, [SEED, ("bands", "Bands", 3, 12, 1), ("reps", "Repeats", 3, 16, 1)]),
    spec("bogolan", bogolan, "Bogolan Marks", TEX, False, [SEED, ("rows", "Rows", 1, 8, 1), ("cols", "Columns", 1, 6, 1)]),
    spec("ndebele", ndebele, "Ndebele Panels", TEX, True, [SEED, ("panels", "Panels", 1, 6, 1), ("lw", "Outline", 0.004, 0.03, 0.001)]),
    spec("turing_maze", turing, "Turing Maze", NAT, False, TURING),
    spec("turing_spots", turing, "Turing Spots", NAT, False, TURING, seed=9, bias=1.5),
    spec("leopard", leopard, "Leopard Rosettes", NAT, False, [SEED, ("scale", "Size", 0.03, 0.12, 0.005), ("broken", "Broken", 0, 1, 0.05)]),
    spec("wood_grain", wood_grain, "Wood Grain", NAT, False, [SEED, ("rings", "Rings", 4, 30, 1), ("warp", "Wander", 0, 1.5, 0.05), ("knots", "Knots", 0, 5, 1)]),
    spec("marble", marble, "Veined Marble", NAT, False, [SEED, ("veins", "Veins", 1, 5, 1), ("turb", "Wander", 0, 2, 0.05), ("detail", "Detail", 1, 5, 1)]),
]

STAMP_SPECS = [
    spec("guilloche_rosette", guilloche_rosette, "Guilloche Rosette", KNOT, False,
         [("lobes", "Lobes", 3, 30, 1), ("lines", "Lines", 3, 24, 1), ("depth", "Depth", 0, 0.25, 0.005)]),
]


# ---- Batik (Java) -------------------------------------------------------------------------

def outline_wrap(out, width=5):
    """Ink along every border between two indices, wrapping round the tile edges."""
    p = width + 2
    ext = np.pad(out, p, mode="wrap")
    e = np.zeros(ext.shape, bool)
    e[:, 1:] |= ext[:, 1:] != ext[:, :-1]
    e[1:, :] |= ext[1:, :] != ext[:-1, :]
    e = np.asarray(Image.fromarray(e.astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(width))) > 0
    res = out.copy()
    res[e[p:-p, p:-p]] = 1
    return res


def kawung(k=3, plump=0.5, lw=0.011, inner=0.45):
    """Kawung: four ovals round every grid point, laid along the diagonals like the halves of a
    palm fruit, so four tips also meet at every cell centre; a seed line in each oval and a
    small lozenge in the gaps between."""
    k = int(k)
    x, y = G.grid()
    fu, fv = G.frac(x * k), G.frac(y * k)
    a = 0.25 * SQ2 * 0.98
    b = a * plump
    out = np.zeros(x.shape, np.uint8)
    ink = np.zeros(x.shape, bool)
    for cx, cy, sgn in ((0.25, 0.25, 1), (0.75, 0.75, 1), (0.75, 0.25, -1), (0.25, 0.75, -1)):
        dx, dy = fu - cx, fv - cy
        along = (dx + sgn * dy) / SQ2
        across = (dx - sgn * dy) / SQ2
        r = np.hypot(along / a, across / b)
        out[r < 1] = 2
        out[r < inner] = 3
        ink |= np.abs(r - 1) * b * k < lw
        ink |= np.abs(r - inner) * b * k < lw * 0.6
    for cx, cy in ((0.5, 0.0), (0.0, 0.5), (0.5, 1.0), (1.0, 0.5)):
        c = np.abs(fu - cx) + np.abs(fv - cy)
        out[c < 0.07] = 3
        ink |= np.abs(c - 0.07) * k < lw * 0.6
    for cx, cy in ((0, 0), (0.5, 0.5)):
        ink |= np.hypot(G.wrap(fu - cx), G.wrap(fv - cy)) < 0.035
    out[ink] = 1
    return out


def parang(bands=3, reps=2, wave=0.3, lw=0.008):
    """Parang: diagonal bands of S-shaped blades with echo lines, each band edged by a narrow
    border of small lozenges."""
    bands, reps = int(bands), int(reps)
    x, y = G.grid()
    t = (x + y) * bands
    u = G.frac(t)
    s = (x - y) * reps
    c = 0.41 + wave * 0.5 * np.sin(TAU * s)
    out = np.where(u < c, 2, 3).astype(np.uint8)
    sc = 1 / (bands * SQ2)
    for off, wd in ((0, 1.0), (-0.11, 0.6), (0.11, 0.6), (-0.22, 0.45), (0.22, 0.45)):
        line = np.abs(u - (c + off)) * sc < lw * wd
        out[line & (u < 0.82)] = 1
    sep = u >= 0.82
    out[sep] = 0
    dia = np.abs(G.frac(s * 3) - 0.5) * 0.9 + np.abs(u - 0.91) * 2.2 < 0.13
    out[sep & dia] = 2
    out[(np.abs(u - 0.82) * sc < lw * 0.7) | (np.abs(u - 1) * sc < lw * 0.7) | (u * sc < lw * 0.7)] = 1
    return out


def ceplok(seed=5, k=3, petals=8, plump=0.6):
    """Ceplok: a family of four-fold rosettes in a square grid, petals, rings and corner
    quarter-flowers joining the neighbours; the seed picks the variant."""
    r = np.random.default_rng(seed)
    k, n = int(k), int(petals)
    x, y = G.grid()
    fu, fv = G.frac(x * k) - 0.5, G.frac(y * k) - 0.5
    R, th = np.hypot(fu, fv), np.arctan2(fv, fu)
    out = np.zeros(x.shape, np.uint8)
    ring = r.random() < 0.6
    leaves = r.random() < 0.6
    cor = 0.14 + 0.12 * r.random()
    if leaves:      # diagonal leaves reaching to the corners
        d = np.abs(np.sin(2 * th))
        out[(R < 0.55) & (R > 0.18) & (np.abs(np.cos(2 * th)) < 0.25 * (1 - R) + 0.02) & (d > 0.5)] = 3
    shape = np.abs(np.cos(n * th / 2)) ** plump
    out[R < 0.38 * shape] = 2
    out[R < 0.2 * shape] = 3
    if ring:
        out[np.abs(R - 0.24) < 0.025] = 0
    out[R < 0.07] = 2
    Rc = np.hypot(G.wrap(fu + 0.5), G.wrap(fv + 0.5))
    out[Rc < cor] = 3
    out[Rc < cor * 0.5] = 2
    return outline_wrap(out, 5)


def truntum(k=5, size=0.4, dots=1):
    """Truntum: small eight-point flowers scattered on a dark ground in a diamond grid, with
    tiny dots between."""
    k = int(k)
    ops = []
    for j in range(2 * k):
        for i in range(k):
            cx, cy = (i + (0.5 if j % 2 else 0)) / k, j / (2 * k)
            big = (i + j // 2) % 2 == 0
            rr = size / k * (1 if big else 0.7)
            pts = []
            for q in range(16):
                rad = rr if q % 2 == 0 else rr * 0.45
                a = q * math.pi / 8
                pts.append((cx + rad * math.cos(a), cy + rad * math.sin(a)))
            ops.append(("poly", 2, pts))
            ops.append(("disc", 3, rr * 0.3, (cx, cy)))
            ops.append(("disc", 1, rr * 0.1, (cx, cy)))
            if dots:
                ops.append(("disc", 3, 0.05 / k, ((cx + 0.5 / k) % 1, cy)))
    return render(ops, 1.0, 0)


# ---- Fair Isle (Shetland) -----------------------------------------------------------------

def _peerie(kind, w, h=5):
    g = np.zeros((h, w), bool)
    c = h // 2
    for yy in range(h):
        for xx in range(w):
            dx, dy = abs(xx - w // 2), abs(yy - c)
            if kind == 0:
                g[yy, xx] = (xx + yy) % w == 0 or (xx - yy) % w == 0
            elif kind == 1:
                g[yy, xx] = dx + dy == min(c, w // 2)
            elif kind == 2:
                g[yy, xx] = (xx % 2 == 0) and (yy % 2 == 1)
            else:
                g[yy, xx] = (dx == 0 and dy <= 1) or (dy == 0 and dx <= 1)
    return g


def fair_isle(seed=3, reps=2, style=1):
    """Fair Isle: bands of large O and X motifs between small 'peerie' bands, two colours to a
    row, knitted stitch by stitch."""
    r = np.random.default_rng(seed)
    reps = int(reps)
    W = 24 * reps
    rows = []

    def band(grid, bg, fg):
        for row in grid:
            rows.append(np.where(row, fg, bg))

    def plain(c):
        rows.append(np.full(W, c))

    for part in range(2):
        pw = int(r.choice([4, 6, 8, 12]))
        pk = int(r.integers(0, 4))
        pg = np.tile(_peerie(pk, pw), (1, W // pw))
        bg, fg = (3, 1) if part == 0 else (2, 1)
        plain(1)
        band(pg, bg, fg)
        plain(1)
        # OXO band: alternate O and X motifs, 12 stitches each, 11 rows.
        g = np.zeros((11, W), bool)
        for m in range(2 * reps):
            for yy in range(11):
                for xx in range(12):
                    dx, dy = abs(xx - 5.5), abs(yy - 5)
                    if m % 2 == 0:
                        oc = max(dx, dy, (dx + dy) * 0.72)
                        on = 3.4 <= oc <= 4.6 or (dx + dy <= 1.5)
                    else:
                        on = (abs(dx - dy) < 0.8 and max(dx, dy) <= 5) or (dx + dy <= 1.5)
                    g[yy, m * 12 + xx] = on
        band(g, 0, 2 if part == 0 else 3)
    grid = np.array(rows)
    gh, gw = grid.shape
    sa = 0.8 if style else 1.0
    asp = gh * sa / gw
    x, y = G.grid(asp)
    ci = np.floor(x * gw).astype(int) % gw
    cj = np.floor(y * gw / sa).astype(int) % gh
    val = grid[cj, ci].astype(np.uint8)
    if style:
        fx, fy = G.frac(x * gw), G.frac(y * gw / sa)

        def seg(px, py, ax, ay, bx, by):
            vx, vy = bx - ax, by - ay
            t = np.clip(((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy), 0, 1)
            return np.hypot(px - ax - t * vx, (py - ay - t * vy) * sa)

        legs = np.minimum(seg(fx, fy, 0.12, 0.0, 0.5, 0.95), seg(fx, fy, 0.88, 0.0, 0.5, 0.95))
        val = np.where(legs < 0.24, val, 1).astype(np.uint8)
    return val


# ---- Stepped frets (the Americas) ---------------------------------------------------------

def xicalcoliuhqui(steps=3, reps=3, gap=1):
    """Xicalcoliuhqui, the Mesoamerican stepped fret: stairs that rise and turn into a square
    hook, interlocked with the same fret turned upside down from above."""
    n, reps, gp = int(steps), int(reps), int(gap)
    P = n + 3 + gp
    H = 2 * n + 1 + 2
    pts = [(0, 0)]
    for s in range(n):
        pts += [(s, s + 1), (s + 1, s + 1)] if s < n - 1 else [(s, s + 1)]
    pts += [(n + 2, n), (n + 2, n - 3), (n, n - 3), (n, n - 2), (n + 1, n - 2), (n + 1, n - 1), (n - 1, n - 1), (n - 1, 0)]
    pts = [(px, py) for px, py in pts]
    Wd = P * reps
    ops = []
    for k in range(reps + 1):
        x0 = k * P
        A = [((x0 + px) / Wd, (H - 1 - py) / Wd) for px, py in pts]
        B = [((x0 + P / 2 + (n + 2) - px) / Wd, (1 + py) / Wd) for px, py in pts]
        ops += [("poly", 2, A), ("poly", 3, B)]
    asp = H / Wd
    ops += [("poly", 1, [(0, 0), (1, 0), (1, 1 / Wd), (0, 1 / Wd)]), ("poly", 1, [(0, asp - 1 / Wd), (1, asp - 1 / Wd), (1, asp), (0, asp)])]
    return render(ops, asp, 0)


def chakana(k=3, steps=3, hole=0.35, offset=1):
    """Chakana, the Andean stepped cross: three steps to each arm and a round hole at the
    centre, set in a grid with small stepped diamonds between."""
    k, st = int(k), int(steps)
    x, y = G.grid()
    out = np.zeros(x.shape, np.uint8)
    rows = k if not offset else k
    for j in range(rows):
        for i in range(k):
            cx = (i + 0.5 + (0.5 if (offset and j % 2) else 0)) / k
            cy = (j + 0.5) / k
            dx, dy = np.abs(G.wrap(x - cx)), np.abs(G.wrap(y - cy))
            u = 0.42 / k / (st + 1)
            m = np.zeros(x.shape, bool)
            for s in range(st + 1):
                m |= (dx <= (s + 1) * u) & (dy <= (st + 1 - s) * u)
            out[m] = 2
            inner = np.zeros(x.shape, bool)
            for s in range(st + 1):
                inner |= (dx <= (s + 1) * u - u * 0.35) & (dy <= (st + 1 - s) * u - u * 0.35)
            out[m & ~inner] = 1
            out[np.hypot(dx, dy) < hole * u * 1.6] = 3
    # Small stepped diamonds between the crosses.
    fu, fv = G.frac(x * k), G.frac(y * k)
    d = np.floor(np.abs(G.wrap(fu)) * 16) + np.floor(np.abs(G.wrap(fv)) * 16)
    out[(d <= 2) & (out == 0)] = 3
    return out


def tocapu(seed=6, k=6):
    """Tocapu: a chequer of small square panels, each holding its own geometric sign, as on
    Inca tunics."""
    r = np.random.default_rng(seed)
    k = int(k)
    x, y = G.grid()
    i = np.floor(x * k).astype(int) % k
    j = np.floor(y * k).astype(int) % k
    fu, fv = G.frac(x * k), G.frac(y * k)
    kind = r.integers(0, 7, (k, k))[j, i]
    bg = r.choice([0, 2, 3], (k, k))[j, i]
    fg = np.where(bg == 2, 3, np.where(bg == 3, 2, r.choice([2, 3], (k, k))[j, i]))
    du, dv = np.abs(fu - 0.5), np.abs(fv - 0.5)
    sq = np.maximum(du, dv)
    sigs = [
        (np.floor(fu * 4) + np.floor(fv * 4)).astype(int) % 2 == 0,
        fu > fv,
        (np.floor(sq * 8).astype(int) % 2 == 0),
        (np.floor(du * 6) + np.floor(dv * 6)) <= 2,
        ((du < 0.12) | (dv < 0.12)) & (sq < 0.38),
        np.floor(fv * 6).astype(int) % 2 == 0,
        (np.abs(du - dv) < 0.07) & (sq < 0.4),
    ]
    on = np.select([kind == q for q in range(6)], sigs[:6], sigs[6])
    out = np.where(on, fg, bg).astype(np.uint8)
    out[(np.minimum(fu, 1 - fu) < 0.03) | (np.minimum(fv, 1 - fv) < 0.03)] = 1
    return out


# ---- Jogakbo (Korea) ----------------------------------------------------------------------

def jogakbo(seed=4, size=0.03, seam=0.005, allowance=0.4):
    """Jogakbo: wrapping-cloth patchwork of scraps, cut into rectangles of every size and joined
    with flat seams, the folded seam allowances showing darker through the sheer cloth."""
    r = np.random.default_rng(seed)
    todo = [(0.0, 0.0, 1.0, 1.0)]
    leaves = []
    while todo:
        x0, y0, x1, y1 = todo.pop()
        w, h = x1 - x0, y1 - y0
        if w * h < size * (0.5 + r.random()) or min(w, h) < 0.05:
            leaves.append((x0, y0, x1, y1))
            continue
        t = 0.25 + 0.5 * r.random()
        if (w > h) ^ (r.random() < 0.2):
            xm = x0 + w * t
            todo += [(x0, y0, xm, y1), (xm, y0, x1, y1)]
        else:
            ym = y0 + h * t
            todo += [(x0, y0, x1, ym), (x0, ym, x1, y1)]
    ops, seams = [], []
    a = seam * 2.6
    for x0, y0, x1, y1 in leaves:
        c = int(r.choice([0, 2, 3, 0, 2]))
        box = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
        ops.append(("poly", c, box))
        if r.random() < allowance:
            band = 3 if c != 3 else 2
            ops += [("poly", band, [(x0, y0), (x1, y0), (x1, y0 + a), (x0, y0 + a)]),
                    ("poly", band, [(x0, y0), (x0 + a, y0), (x0 + a, y1), (x0, y1)])]
        seams.append(("line", 1, seam, box + [box[0]]))
    return render(ops + seams, 1.0, 0)


BATIK, STEP = "Batik", "Key Patterns"
CELL_SPECS += [
    spec("kawung", kawung, "Kawung", BATIK, False, [("k", "Repeats", 1, 8, 1), ("plump", "Plumpness", 0.3, 0.9, 0.01), ("lw", "Line", 0.004, 0.03, 0.001), ("inner", "Seed", 0.2, 0.8, 0.01)]),
    spec("parang", parang, "Parang", BATIK, False, [("bands", "Bands", 1, 6, 1), ("reps", "Blades", 1, 6, 1), ("wave", "Wave", 0, 0.6, 0.01), ("lw", "Line", 0.003, 0.02, 0.001)]),
    spec("ceplok", ceplok, "Ceplok Rosettes", BATIK, False, [SEED, ("k", "Repeats", 1, 6, 1), ("petals", "Petals", 4, 16, 2), ("plump", "Plumpness", 0.2, 2, 0.05)]),
    spec("truntum", truntum, "Truntum Flowers", BATIK, False, [("k", "Repeats", 2, 12, 1), ("size", "Flower", 0.15, 0.45, 0.01), ("dots", "Dots", 0, 1, 1)]),
    spec("fair_isle", fair_isle, "Fair Isle Bands", TEX, True, [SEED, ("reps", "Repeats", 1, 4, 1), ("style", "Knit stitch", 0, 1, 1)]),
    spec("jogakbo", jogakbo, "Jogakbo Patchwork", TEX, True, [SEED, ("size", "Piece size", 0.008, 0.12, 0.002), ("seam", "Seam", 0.002, 0.015, 0.0005), ("allowance", "Seam allowances", 0, 1, 0.05)]),
    spec("tocapu", tocapu, "Tocapu Squares", TEX, True, [SEED, ("k", "Squares", 2, 12, 1)]),
    spec("xicalcoliuhqui", xicalcoliuhqui, "Xicalcoliuhqui Stepped Fret", STEP, True, [("steps", "Steps", 2, 6, 1), ("reps", "Repeats", 1, 6, 1), ("gap", "Gap", 0, 3, 1)]),
    spec("chakana", chakana, "Chakana Crosses", STEP, True, [("k", "Repeats", 1, 6, 1), ("steps", "Steps", 1, 5, 1), ("hole", "Centre", 0, 1, 0.05), ("offset", "Offset rows", 0, 1, 1)]),
]


# ---- Florals ------------------------------------------------------------------------------
# One flower builder (petal shapes, leaves, stems, a handful of flower kinds) and the prints
# made from it. Everything is drawn as polygons with ink outlines, in tile units, with wrap.

def _profile(shape, t):
    taper = 0.35 + 0.65 * min(1.0, t / 0.3)
    s = math.sin(math.pi * t)
    if shape == "pointed":
        return max(0.0, s) * taper
    if shape == "leaf":
        return max(0.0, s) ** 1.1
    return max(0.0, s) ** 0.55 * taper          # round (and notched)


def petal_pts(cx, cy, ang, L, W, shape="round", m=20):
    """A petal (or leaf) from base (cx, cy) pointing along ang, length L, width W."""
    ca, sa = math.cos(ang), math.sin(ang)
    end = 0.97 if shape == "notched" else 1.0
    left, right = [], []
    for i in range(m + 1):
        t = end * i / m
        w = _profile(shape, t) * W / 2
        left.append((t * L, w))
        right.append((t * L, -w))
    pts = left + ([(0.84 * L, 0.0)] if shape == "notched" else []) + right[::-1]
    return [(cx + px * ca - py * sa, cy + px * sa + py * ca) for px, py in pts]


def _shape(ops, pts, idx, lw):
    ops.append(("poly", idx, pts))
    if lw > 0:
        ops.append(("line", 1, lw, pts + [pts[0]]))


def leaf(ops, cx, cy, ang, L, W, idx=3, lw=0.003):
    _shape(ops, petal_pts(cx, cy, ang, L, W, "leaf"), idx, lw)
    if lw > 0:
        ops.append(("line", 1, lw * 0.7, [(cx, cy), (cx + 0.8 * L * math.cos(ang), cy + 0.8 * L * math.sin(ang))]))


def disc(ops, cx, cy, r, idx, lw):
    ops.append(("disc", 1 if lw > 0 else idx, r + (lw / 2 if lw > 0 else 0), (cx, cy)))
    ops.append(("disc", idx, r - (lw / 2 if lw > 0 else 0), (cx, cy)))


def flower(ops, cx, cy, R, kind="five", rot=0.0, a=2, b=3, lw=0.003):
    """Add one flower. kind: five, sakura, daisy, kiku, rose, tulip, carnation. For tulip and
    carnation, rot is the direction the flower faces."""
    if kind in ("five", "sakura", "daisy"):
        n, W, sh = {"five": (5, 0.78, "round"), "sakura": (5, 0.82, "notched"), "daisy": (12, 0.3, "round")}[kind]
        for q in range(n):
            _shape(ops, petal_pts(cx, cy, rot + TAU * q / n, R, W * R, sh), a, lw)
        if kind == "sakura":
            for q in range(5):
                an = rot + TAU * (q + 0.5) / 5
                tip = (cx + 0.38 * R * math.cos(an), cy + 0.38 * R * math.sin(an))
                ops.append(("line", 1, max(lw * 0.6, 0.001), [(cx, cy), tip]))
                ops.append(("disc", 1, 0.05 * R, tip))
        disc(ops, cx, cy, R * (0.28 if kind != "sakura" else 0.14), b, lw)
    elif kind == "kiku":
        for layer, (n, L, W) in enumerate(((20, 1.0, 0.2), (14, 0.68, 0.24))):
            for q in range(n):
                an = rot + TAU * (q + 0.5 * layer) / n
                _shape(ops, petal_pts(cx, cy, an, L * R, W * R, "round"), a if layer == 0 else b, lw)
        disc(ops, cx, cy, R * 0.16, a, lw)
    elif kind == "rose":
        for q in range(5):
            _shape(ops, petal_pts(cx, cy, rot + TAU * q / 5, R, 0.95 * R, "round"), a, lw)
        for q in range(5):
            _shape(ops, petal_pts(cx, cy, rot + TAU * (q + 0.5) / 5, 0.68 * R, 0.8 * R, "round"), b, lw)
        disc(ops, cx, cy, R * 0.3, a, lw)
        spiral = [(cx + R * 0.26 * (1 - t) * math.cos(rot + t * 9), cy + R * 0.26 * (1 - t) * math.sin(rot + t * 9)) for t in np.linspace(0, 0.85, 30)]
        ops.append(("line", 1, max(lw, 0.0015), spiral))
    elif kind == "tulip":
        for s in (-1, 1):
            _shape(ops, petal_pts(cx, cy, rot + s * 0.42, 0.9 * R, 0.5 * R, "pointed"), b, lw)
        _shape(ops, petal_pts(cx, cy, rot, R, 0.58 * R, "pointed"), a, lw)
    elif kind == "carnation":
        for scale, idx in ((1.0, a), (0.72, b)):
            pts = [(cx, cy)]
            teeth = 13
            for q in range(teeth + 1):
                an = rot - 1.05 + 2.1 * q / teeth
                rr = R * scale * (1.0 if q % 2 == 0 else 0.84)
                pts.append((cx + rr * math.cos(an), cy + rr * math.sin(an)))
            _shape(ops, pts, idx, lw)
        _shape(ops, petal_pts(cx, cy, rot + math.pi, 0.45 * R, 0.5 * R, "pointed"), b, lw)


def scatter(seed, n, rmin, aspect=1.0):
    """Points spread evenly at random on the torus (dart throwing)."""
    r = np.random.default_rng(seed)
    pts = []
    tries = 0
    while len(pts) < n and tries < n * 80:
        tries += 1
        p = (r.random(), r.random() * aspect)
        if all(math.hypot(G.wrap(p[0] - q[0]), G.wrap(p[1] - q[1], aspect)) >= rmin for q in pts):
            pts.append(p)
    return pts


def _spiral(cx, cy, r0, turns, ang0, sgn=1, m=40):
    return [(cx + r0 * (1 - 0.85 * t) * math.cos(ang0 + sgn * TAU * turns * t),
             cy + r0 * (1 - 0.85 * t) * math.sin(ang0 + sgn * TAU * turns * t)) for t in np.linspace(0, 1, m)]


def ditsy(seed=4, n=36, size=0.035, leaves=1, mix=1):
    """Ditsy print: small flowers strewn evenly at random, with leaves and tiny dots."""
    r = np.random.default_rng(seed)
    n = int(n)
    pts = scatter(seed, n, size * 2.6)
    ops = []
    lw = size * 0.08
    for x, y in pts:
        R = size * (0.8 + 0.4 * r.random())
        kind = ["five", "daisy", "sakura"][int(r.integers(0, 3))] if mix else "five"
        a, b = (2, 3) if r.random() < 0.65 else (3, 2)
        if leaves:
            for _ in range(2):
                an = r.random() * TAU
                leaf(ops, x + 0.6 * R * math.cos(an), y + 0.6 * R * math.sin(an), an, R * 1.2, R * 0.55, 3 if a == 2 else 2, lw)
        flower(ops, x, y, R, kind, r.random() * TAU, a, b, lw)
    for x, y in scatter(seed + 1, n, size * 1.4):
        ops.append(("disc", 1, size * 0.07, (x, y)))
    return render(ops, 1.0, 0)


def sakura(seed=7, n=20, size=0.06, fall=14):
    """Cherry blossom: five notched petals with fine stamens, and loose petals drifting."""
    r = np.random.default_rng(seed)
    ops = []
    lw = size * 0.05
    for x, y in scatter(seed, int(n), size * 2.1):
        R = size * (0.75 + 0.5 * r.random())
        flower(ops, x, y, R, "sakura", r.random() * TAU, 2, 3, lw)
    for _ in range(int(fall)):
        x, y = r.random(), r.random()
        _shape(ops, petal_pts(x, y, r.random() * TAU, size * 0.7, size * 0.55, "notched"), 2, lw)
    return render(ops, 1.0, 0)


def chrysanthemum(seed=3, n=12, size=0.12, mix=1):
    """Kiku: large many-petalled chrysanthemums overlapping, as on kimono, with a few smaller
    blossoms between."""
    r = np.random.default_rng(seed)
    ops = []
    lw = size * 0.035
    pts = scatter(seed, int(n), size * 1.5)
    order = r.permutation(len(pts))
    for k in order:
        x, y = pts[k]
        R = size * (0.7 + 0.5 * r.random())
        a, b = (2, 3) if r.random() < 0.5 else (3, 2)
        flower(ops, x, y, R, "kiku", r.random() * TAU, a, b, lw)
        if mix and r.random() < 0.5:
            an = r.random() * TAU
            flower(ops, x + R * 1.05 * math.cos(an), y + R * 1.05 * math.sin(an), R * 0.35, "five", r.random() * TAU, b, a, lw)
    return render(ops, 1.0, 0)


def _mirror(ops, cx):
    out = []
    for op in ops:
        if op[0] == "disc":
            out.append(("disc", op[1], op[2], (2 * cx - op[3][0], op[3][1])))
        else:
            out.append(op[:-1] + ([(2 * cx - x, y) for x, y in op[-1]],))
    return out


def damask_motif(cx, cy, s, r, lw):
    """A mirrored damask palmette: a central bud under a fan of petals, scrolling leaves to each
    side, a small flower and leaves at the foot."""
    side, mid = [], []
    p = int(r.integers(2, 4))
    for q in range(1, p + 1):
        an = -math.pi / 2 + q * 0.34
        _shape(side, petal_pts(cx, cy - 0.07 * s, an, 0.15 * s, 0.06 * s, "round"), 2, lw)
    # Scrolling side branch with leaves.
    bend = 0.12 + 0.08 * r.random()
    curve = [(cx + (0.02 + 0.17 * t) * s, cy + (0.12 - 0.22 * t - bend * math.sin(math.pi * t) * 0.5) * s) for t in np.linspace(0, 1, 24)]
    side.append(("line", 1, lw * 1.6, curve))
    for t in (0.3, 0.6, 0.88):
        i = int(t * 23)
        x, y = curve[i]
        leaf(side, x, y, -0.3 - t * 0.9, 0.09 * s, 0.04 * s, 3, lw)
    ex, ey = curve[-1]
    side.append(("line", 1, lw * 1.5, _spiral(ex - 0.035 * s, ey, 0.035 * s, 1.3, 0.0, -1)))
    leaf(side, cx + 0.01 * s, cy + 0.17 * s, 0.6, 0.1 * s, 0.045 * s, 3, lw)
    flower(side, cx + 0.15 * s, cy + 0.21 * s, 0.035 * s, "five", 0.3, 3, 2, lw)
    # The centre: bud over a stem.
    mid.append(("line", 1, lw * 2, [(cx, cy + 0.24 * s), (cx, cy + 0.02 * s)]))
    _shape(mid, petal_pts(cx, cy + 0.08 * s, -math.pi / 2, 0.24 * s, 0.12 * s, "pointed"), 2, lw)
    _shape(mid, petal_pts(cx, cy + 0.04 * s, -math.pi / 2, 0.14 * s, 0.055 * s, "pointed"), 3, lw)
    return side + _mirror(side, cx) + mid


def damask(seed=2, size=1.75, sprigs=1):
    """Damask: a mirrored palmette in a half-drop, small sprigs between; tone on tone."""
    r = np.random.default_rng(seed)
    lw = 0.0025
    ops = []
    for cx, cy in ((0.5, 0.5), (0.0, 0.0), (1.0, 0.0), (0.0, 1.0), (1.0, 1.0)):
        ops += damask_motif(cx, cy, size, np.random.default_rng(seed), lw)
    if sprigs:
        for cx, cy in ((0.5, 0.0), (0.0, 0.5)):
            for q in range(4):
                leaf(ops, cx, cy, q * math.pi / 2 + 0.785, 0.07, 0.03, 3, lw)
            flower(ops, cx, cy, 0.035, "five", 0, 2, 3, lw)
    return render(ops, 1.0, 0)


FLOWERS = ["five", "rose", "tulip", "carnation", "daisy", "sakura"]


def vine_scroll(seed=5, rows=2, waves=2, amp=0.28, kind=1):
    """Rinceau: a wavy stem across the tile, a tendril curling out of every crest to end in a
    flower, leaves along the way."""
    r = np.random.default_rng(seed)
    rows, waves = int(rows), int(waves)
    h = 1 / rows
    lw = 0.003
    fk = FLOWERS[int(kind) % len(FLOWERS)]
    stems, ops = [], []
    for row in range(rows):
        y0 = (row + 0.5) * h
        ph = 0.5 * (row % 2)
        f = lambda x: y0 + amp * h * 0.5 * math.sin(TAU * (waves * x + ph))
        stems.append(("line", 1, lw * 2.2, [(x, f(x)) for x in np.linspace(-0.02, 1.02, 160)]))
        for m in range(waves):
            for c, sgn in ((0.25, -1), (0.75, 1)):
                xc = ((m + c) / waves - ph / waves) % 1
                yc = f(xc)
                tx, ty = xc + 0.12 / waves, yc + sgn * 0.3 * h
                tend = [(xc, yc)] + [(xc + (tx - xc) * t + 0.03 * math.sin(math.pi * t) / waves, yc + (ty - yc) * t) for t in np.linspace(0.1, 1, 12)]
                stems.append(("line", 1, lw * 1.4, tend))
                stems.append(("line", 1, lw * 1.2, _spiral(tx - 0.025, ty, 0.025, 1.2, 0, 1)))
                face = -math.pi / 2 if sgn < 0 else math.pi / 2
                flower(ops, tx + 0.045 / waves, ty + sgn * 0.02 * h, (0.22 if fk in ("tulip", "carnation") else 0.15) * h, fk, face if fk in ("tulip", "carnation") else r.random() * TAU, 2, 3, lw)
                for t in (0.35, 0.65):
                    xl = ((m + c + t * 0.5) / waves - ph / waves) % 1
                    yl = f(xl)
                    leaf(ops, xl, yl, (math.pi / 2 if (t < 0.5) == (sgn < 0) else -math.pi / 2) + 0.4, 0.13 * h, 0.06 * h, 3, lw)
    return render(stems + ops, 1.0, 0)


def boteh(ops, cx, cy, R, L, curl, flip, lw, detail):
    """Paisley (boteh): a rounded body tapering into a curled tip, one outline."""
    m = 60
    ang = -math.pi / 2
    x, y = 0.0, 0.0
    cl = []
    for i in range(m + 1):
        t = i / m
        cl.append((x, y, ang, R * (1 - t) ** 0.9))
        ang += curl * 3.2 * t * t / m
        x += math.cos(ang) * L / m
        y += math.sin(ang) * L / m
    left, right = [], []
    for x, y, a, w in cl:
        nx, ny = -math.sin(a), math.cos(a)
        left.append((x + nx * w, y + ny * w))
        right.append((x - nx * w, y - ny * w))
    # Round bottom: half circle from the right edge (t = 0) round the bottom to the left edge.
    bottom = [(R * math.cos(a), R * math.sin(a)) for a in np.linspace(math.pi, 0, 24)]
    outline = list(reversed(right)) + bottom + left
    sx = -1 if flip else 1
    P = [(cx + sx * px, cy + py) for px, py in outline]
    _shape(ops, P, 2, lw)
    inner = [(cx + sx * px * 0.72, cy + py * 0.72 + R * 0.2) for px, py in outline]
    _shape(ops, inner, 3, lw * 0.8)
    flower(ops, cx, cy + R * 0.15, R * 0.42, "five", 0.3, 2, 3, lw * 0.8)
    if detail:
        for q in range(0, len(outline), 4):
            px, py = outline[q]
            d = math.hypot(px, py) or 1
            ops.append(("disc", 1, R * 0.05, (cx + sx * px * (1 + 0.16 * R / d), cy + py * (1 + 0.16 * R / d))))


def paisley(seed=3, rows=4, cols=3, curl=1.0, detail=1):
    """Paisley: boteh in rows, each row turned the other way and set half a step over."""
    rows, cols = max(2, int(rows) // 2 * 2), int(cols)
    ops = []
    lw = 0.003
    R = 0.27 / max(rows * 0.8, cols)
    for j in range(rows):
        for i in range(-1, cols + 1):
            cx = (i + 0.5 + 0.5 * (j % 2)) / cols
            cy = (j + 0.62) / rows
            boteh(ops, cx, cy, R, R * 2.2, curl, j % 2 == 1, lw, detail)
    return render(ops, 1.0, 0)


def buta(seed=6, rows=2, cols=3, top=1):
    """Mughal buta: a flowering plant on a small mound, paired leaves up the stem, side flowers
    on curving stalks and one at the top, in a half-drop."""
    r = np.random.default_rng(seed)
    rows, cols = max(2, int(rows) // 2 * 2), int(cols)
    ops = []
    lw = 0.0028
    hh = 0.8 / rows
    tk = FLOWERS[int(top) % len(FLOWERS)]
    for j in range(rows):
        for i in range(-1, cols + 1):
            cx = (i + 0.5 + 0.5 * (j % 2)) / cols
            base = (j + 0.9) / rows
            topy = base - hh
            ops.append(("line", 1, lw * 2, [(cx + 0.01 * math.sin(t * 5) * hh, base - t * hh * 0.86) for t in np.linspace(0, 1, 20)]))
            for q, t in enumerate((0.25, 0.5)):
                y = base - t * hh
                for s in (-1, 1):
                    leaf(ops, cx, y, -math.pi / 2 + s * (0.9 - 0.2 * q), 0.28 * hh, 0.11 * hh, 3, lw)
            for s in (-1, 1):
                sy = base - 0.62 * hh
                stalk = [(cx + s * 0.2 * hh * t, sy - 0.12 * hh * math.sin(math.pi * t * 0.8)) for t in np.linspace(0, 1, 12)]
                ops.append(("line", 1, lw * 1.4, stalk))
                ex, ey = stalk[-1]
                flower(ops, ex, ey, 0.09 * hh, "tulip", -math.pi / 2 + s * 0.6, 2, 3, lw)
            flower(ops, cx, topy + 0.1 * hh, 0.15 * hh, tk, -math.pi / 2 if tk in ("tulip", "carnation") else 0.2, 2, 3, lw)
            for s in (-1, 0, 1):
                ops.append(("line", 1, lw * 1.3, [(cx + s * 0.07 * hh + 0.05 * hh * math.cos(a), base + 0.05 * hh * math.sin(a) * 0.6) for a in np.linspace(math.pi, TAU, 12)]))
    return render(ops, 1.0, 0)


def floral_trellis(seed=8, k=2, amp=0.8, kind=1):
    """Floral trellis: an ogee lattice of leafy stems with a flower in every cell and a small
    one where the stems cross."""
    k = int(k)
    lw = 0.003
    stems, ops = [], []
    fk = FLOWERS[int(kind) % len(FLOWERS)]
    for rr in range(k + 1):
        for sgn in (1, -1):
            f = lambda x, rr=rr, sgn=sgn: (rr + sgn * amp / 2 * math.sin(TAU * k * x)) / k
            stems.append(("line", 1, lw * 2, [(x, f(x)) for x in np.linspace(-0.02, 1.02, 200)]))
            for q in range(4 * k):
                x = (q + 0.5) / (4 * k)
                y = f(x)
                slope = sgn * amp / 2 * TAU * math.cos(TAU * k * x)
                an = math.atan2(slope, 1) + (math.pi / 2 if q % 2 else -math.pi / 2) * 0.7
                leaf(ops, x, y, an, 0.09 / k, 0.04 / k, 3, lw)
    for rr in range(k + 1):
        for m in range(2 * k + 1):
            # Cells sit where the stems are furthest apart, between the crossings.
            flower(ops, (2 * m + 1) / (4 * k), (rr + 0.5) / k, (0.26 if fk in ("tulip", "carnation") else 0.16) / k, fk, -math.pi / 2 if fk in ("tulip", "carnation") else 0.3, 2, 3, lw)
            flower(ops, m / (2 * k), rr / k, 0.06 / k, "five", 0, 3, 2, lw)
    return render(stems + ops, 1.0, 0)


def flower_medallion(petals=16, layers=3, sepals=8):
    """A full-blown flower: sepals behind, rings of pointed and round petals, a seeded centre."""
    ops = []
    lw = 0.003
    c, R = 0.5, 0.46
    for q in range(int(sepals)):
        _shape(ops, petal_pts(c, c, TAU * (q + 0.5) / int(sepals), R, R * 0.32, "leaf"), 3, lw)
    n = int(petals)
    for L in range(int(layers)):
        f = 1 - L * 0.24
        sh = "pointed" if L % 2 == 0 else "round"
        cnt = max(5, n - 4 * L)
        for q in range(cnt):
            _shape(ops, petal_pts(c, c, TAU * (q + 0.5 * L) / cnt, R * 0.88 * f, R * 0.32 * f, sh), 2 if L % 2 == 0 else 3, lw)
    disc(ops, c, c, R * 0.18, 3, lw)
    for q in range(12):
        a = TAU * q / 12
        ops.append(("disc", 1, R * 0.025, (c + R * 0.12 * math.cos(a), c + R * 0.12 * math.sin(a))))
    return render(ops, 1.0, 0)


FLORAL = "Florals"
FK = ("kind", "Flower (rose, tulip, carnation...)", 0, 5, 1)
CELL_SPECS += [
    spec("ditsy", ditsy, "Ditsy Florals", FLORAL, False, [SEED, ("n", "Flowers", 6, 90, 1), ("size", "Size", 0.015, 0.08, 0.001), ("leaves", "Leaves", 0, 1, 1), ("mix", "Mixed flowers", 0, 1, 1)]),
    spec("sakura", sakura, "Cherry Blossom", FLORAL, False, [SEED, ("n", "Blossoms", 4, 50, 1), ("size", "Size", 0.025, 0.12, 0.001), ("fall", "Loose petals", 0, 40, 1)]),
    spec("chrysanthemum", chrysanthemum, "Chrysanthemums", FLORAL, False, [SEED, ("n", "Flowers", 3, 30, 1), ("size", "Size", 0.05, 0.2, 0.005), ("mix", "Small blossoms", 0, 1, 1)]),
    spec("damask", damask, "Damask", FLORAL, False, [SEED, ("size", "Size", 0.8, 2.2, 0.01), ("sprigs", "Sprigs", 0, 1, 1)]),
    spec("vine_scroll", vine_scroll, "Flowering Vine Scroll", FLORAL, False, [SEED, ("rows", "Rows", 1, 4, 1), ("waves", "Waves", 1, 4, 1), ("amp", "Wave", 0, 0.6, 0.01), FK]),
    spec("paisley", paisley, "Paisley", FLORAL, False, [SEED, ("rows", "Rows", 2, 8, 2), ("cols", "Across", 1, 6, 1), ("curl", "Curl", 0, 2, 0.05), ("detail", "Dots", 0, 1, 1)]),
    spec("buta", buta, "Mughal Buta", FLORAL, False, [SEED, ("rows", "Rows", 2, 6, 2), ("cols", "Across", 1, 6, 1), ("top", "Top flower", 0, 5, 1)]),
    spec("floral_trellis", floral_trellis, "Floral Trellis", FLORAL, False, [SEED, ("k", "Repeats", 1, 4, 1), ("amp", "Swell", 0.1, 0.9, 0.01), FK]),
]
STAMP_SPECS += [
    spec("flower_medallion", flower_medallion, "Flower Medallion", FLORAL, False, [("petals", "Petals", 6, 28, 1), ("layers", "Layers", 1, 4, 1), ("sepals", "Sepals", 0, 16, 1)]),
]
