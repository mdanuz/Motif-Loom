"""Scalar-field to vector contour tracing, shared by the scan pipeline and the
hand-rebuilt repeat cells. NumPy only."""
import numpy as np


def contours(field, level):
    """Marching squares. Cells are 'inside' where field < level.
    Returns closed polylines (Nx2 arrays, x,y), ink on the visual left of travel."""
    b = field < level
    H, W = b.shape
    idx = (b[:-1, :-1] * 8 + b[:-1, 1:] * 4 + b[1:, 1:] * 2 + b[1:, :-1] * 1).astype(np.uint8)
    ys, xs = np.nonzero((idx > 0) & (idx < 15))
    T, R, B, L = 0, 1, 2, 3
    table = {
        1: [(B, L)], 2: [(R, B)], 4: [(T, R)], 8: [(L, T)],
        3: [(R, L)], 6: [(T, B)], 12: [(L, R)], 9: [(B, T)],
        7: [(T, L)], 11: [(R, T)], 13: [(B, R)], 14: [(L, B)],
        5: [(B, L), (T, R)], 10: [(R, B), (L, T)],
    }

    def key(y, x, e):
        if e == T:
            return (y * W + x) * 2
        if e == B:
            return ((y + 1) * W + x) * 2
        if e == L:
            return (y * W + x) * 2 + 1
        return (y * W + x + 1) * 2 + 1

    nxt = {}
    for y, x in zip(ys.tolist(), xs.tolist()):
        for a, b_ in table[int(idx[y, x])]:
            nxt[key(y, x, a)] = key(y, x, b_)

    def point(k):
        vertical = k & 1
        k //= 2
        y, x = divmod(k, W)
        if vertical:
            f0, f1 = field[y, x], field[y + 1, x]
            t = 0.5 if f0 == f1 else (level - f0) / (f1 - f0)
            return x, y + t
        f0, f1 = field[y, x], field[y, x + 1]
        t = 0.5 if f0 == f1 else (level - f0) / (f1 - f0)
        return x + t, y

    out = []
    seen = set()
    for start in nxt:
        if start in seen:
            continue
        loop = []
        k = start
        while k is not None and k not in seen:
            seen.add(k)
            loop.append(point(k))
            k = nxt.get(k)
        if len(loop) >= 4 and k == start:
            out.append(np.array(loop, float))
    return out


def area(p):
    x, y = p[:, 0], p[:, 1]
    return 0.5 * float(np.dot(x, np.roll(y, -1)) - np.dot(y, np.roll(x, -1)))


def smooth(p, sigma):
    """Gaussian smoothing along a closed polyline."""
    if sigma <= 0 or len(p) < 8:
        return p
    r = int(3 * sigma + 1)
    r = min(r, (len(p) - 1) // 2)
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    k /= k.sum()
    q = np.empty_like(p)
    n = len(p)
    for c in range(2):
        ext = np.r_[p[n - r:, c], p[:, c], p[:r, c]]
        q[:, c] = np.convolve(ext, k, "valid")
    return q


def _rdp(p, eps):
    keep = np.zeros(len(p), bool)
    keep[0] = keep[-1] = True
    stack = [(0, len(p) - 1)]
    while stack:
        a, b = stack.pop()
        if b <= a + 1:
            continue
        seg = p[b] - p[a]
        norm = np.hypot(*seg)
        rel = p[a + 1:b] - p[a]
        if norm == 0:
            d = np.hypot(rel[:, 0], rel[:, 1])
        else:
            d = np.abs(seg[0] * rel[:, 1] - seg[1] * rel[:, 0]) / norm
        i = int(np.argmax(d))
        if d[i] > eps:
            m = a + 1 + i
            keep[m] = True
            stack.append((a, m))
            stack.append((m, b))
    return p[keep]


def simplify(p, eps):
    """Ramer-Douglas-Peucker for a closed polyline."""
    far = int(np.argmax(np.hypot(*(p - p[0]).T)))
    if far == 0 or len(p) < 6:
        return p
    a = _rdp(p[: far + 1], eps)
    b = _rdp(np.vstack((p[far:], p[:1])), eps)
    return np.vstack((a[:-1], b[:-1]))


def classify_zones(holes):
    """Assign enclosed regions to colour zones 1 (major) or 2 (minor) by area."""
    if not holes:
        return []
    biggest = max(holes)
    return [1 if a >= 0.35 * biggest else 2 for a in holes]


def build_paths(field, level, *, sigma, eps, min_area, to_units):
    """Trace a field and return {'ink': [[x,y,...],...], 'z': [...]}.
    z is 0 for ink outlines; 1 or 2 for enclosed regions, which also receive a fill."""
    loops = contours(field, level)
    rows = []
    for p in loops:
        a = area(p)
        if abs(a) < min_area:
            continue
        rows.append((p, a))
    if not rows:
        return {"ink": [], "z": []}
    # Exterior outlines dominate the signed area, so their sign identifies them.
    sign = 1 if max(rows, key=lambda r: abs(r[1]))[1] > 0 else -1
    holes = [abs(a) for _, a in rows if a * sign < 0]
    zones = iter(classify_zones(holes))
    # Largest first so nested regions paint on top of their parents.
    rows.sort(key=lambda r: -abs(r[1]))
    holes_sorted = sorted(holes, reverse=True)
    zones = dict(zip(range(len(holes_sorted)), classify_zones(holes_sorted)))
    ink, z = [], []
    h = 0
    for p, a in rows:
        q = simplify(smooth(p, sigma), eps)
        if len(q) < 3:
            continue
        u = to_units(q)
        ink.append([round(float(v), 1) for v in u.ravel()])
        if a * sign < 0:
            z.append(zones[h])
            h += 1
        else:
            z.append(0)
    return {"ink": ink, "z": z}


def svg_of(paths, box, fill="#1b1612"):
    x0, y0, w, h = box
    d = []
    for c in paths["ink"]:
        pts = [f"{c[i]:.1f} {c[i+1]:.1f}" for i in range(0, len(c), 2)]
        d.append("M" + "L".join(pts) + "Z")
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x0:.1f} {y0:.1f} {w:.1f} {h:.1f}">'
        f'<path fill="{fill}" fill-rule="evenodd" d="{"".join(d)}"/></svg>'
    )
