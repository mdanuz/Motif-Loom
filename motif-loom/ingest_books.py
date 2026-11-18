"""Pattern books -> Motif Loom library: The Grammar of Ornament, Nature in Ornament and
Examples of Chinese Ornament (and books like them).

    python -I ingest_books.py --book grammar --src <pdf> [--pages 46,78] [--out <dir>]

Stages, per page:
  1. render at the scan's own resolution and find the printed page;
  2. split the plate into panels along the paper gutters (recursive XY cut);
  3. per panel: find its repeat (2D lattice for an all-over field, 1D for a border band);
     where it repeats, take the median of every copy, which cancels print noise, hatching
     and hand wobble before anything is traced;
  4. reduce the panel's colours to ground, ink and two fills; smooth them flat;
  5. trace each colour as clean vector outlines with the shared tracer.
"""
import argparse
import json
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
Image.MAX_IMAGE_PIXELS = None


# ---- Pages ------------------------------------------------------------------------------

def render(doc, i, width=None):
    """A page as an RGB array, at the width of its largest scan image (or `width`)."""
    import pymupdf
    page = doc[i]
    if width is None:
        imgs = page.get_images()
        width = max((im[2] for im in imgs), default=int(page.rect.width * 300 / 72))
    z = width / page.rect.width
    pix = page.get_pixmap(matrix=pymupdf.Matrix(z, z))
    return np.frombuffer(pix.samples, np.uint8).reshape(pix.height, pix.width, pix.n)[:, :, :3].copy()


def page_box(rgb):
    """The printed page inside the scan (scans show a dark surround and the book's edge)."""
    L = rgb.mean(axis=2)
    light = L > 150
    rows = np.nonzero(light.mean(axis=1) > 0.6)[0]
    cols = np.nonzero(light.mean(axis=0) > 0.6)[0]
    if not len(rows) or not len(cols):
        return 0, 0, rgb.shape[1], rgb.shape[0]
    return int(cols[0]), int(rows[0]), int(cols[-1]) + 1, int(rows[-1]) + 1


def paper_colour(rgb):
    """The paper: the commonest light colour on the page."""
    small = rgb[::8, ::8].reshape(-1, 3).astype(int)
    L = small.mean(axis=1)
    light = small[L > np.percentile(L, 70)]
    return np.median(light, axis=0)


def not_paper(rgb, paper, tol=38):
    d = np.abs(rgb.astype(int) - paper[None, None, :]).max(axis=2)
    return d > tol


# ---- Panels -----------------------------------------------------------------------------

def xy_cut(mask, x0, y0, x1, y1, min_gap, min_size, out, depth=0):
    """Split a region along empty rows/columns (paper gutters), recursively."""
    sub = mask[y0:y1, x0:x1]
    if sub.size == 0 or not sub.any():
        return
    # Trim empty margins.
    rows = np.nonzero(sub.any(axis=1))[0]
    cols = np.nonzero(sub.any(axis=0))[0]
    y0, y1 = y0 + rows[0], y0 + rows[-1] + 1
    x0, x1 = x0 + cols[0], x0 + cols[-1] + 1
    sub = mask[y0:y1, x0:x1]
    if min(y1 - y0, x1 - x0) < min_size:
        return
    for axis in (0, 1):  # 0: horizontal gutters (split rows), 1: vertical
        prof = sub.mean(axis=1 - axis)
        empty = prof < 0.004
        runs, start = [], None
        for k, e in enumerate(empty):
            if e and start is None:
                start = k
            if (not e or k == len(empty) - 1) and start is not None:
                end = k if not e else k + 1
                if end - start >= min_gap and start > 0 and end < len(empty):
                    runs.append((start, end))
                start = None
        if runs and depth < 12:
            cuts = [0] + [v for r in runs for v in r] + [len(empty)]
            for a, b in zip(cuts[::2], cuts[1::2]):
                if axis == 0:
                    xy_cut(mask, x0, y0 + a, x1, y0 + b, min_gap, min_size, out, depth + 1)
                else:
                    xy_cut(mask, x0 + a, y0, x0 + b, y1, min_gap, min_size, out, depth + 1)
            return
    out.append((x0, y0, x1, y1))


def panels(rgb, scale=2):
    """Panels on a plate, as boxes in full-resolution pixels."""
    bx0, by0, bx1, by1 = page_box(rgb)
    page = rgb[by0:by1, bx0:bx1]
    paper = paper_colour(page)
    small = np.asarray(Image.fromarray(page).resize((page.shape[1] // scale, page.shape[0] // scale), Image.BOX))
    m = not_paper(small, paper)
    # Speckle (foxing, dust) is not a panel.
    m = np.asarray(Image.fromarray(m.astype(np.uint8) * 255).filter(ImageFilter.MedianFilter(5))) > 0
    h, w = m.shape
    # Figure numbers and captions sit in the gutters and would bridge them: drop every
    # small, isolated mark before cutting.
    from scipy import ndimage
    lab, n = ndimage.label(m)
    if n:
        sizes = ndimage.sum(m, lab, range(1, n + 1))
        sl = ndimage.find_objects(lab)
        small = np.zeros(n + 1, bool)
        for k, (sz, s_) in enumerate(zip(sizes, sl), 1):
            bh, bw = s_[0].stop - s_[0].start, s_[1].stop - s_[1].start
            small[k] = max(bh, bw) < w * 0.03 or sz < (w * 0.012) ** 2
        m = m & ~small[lab]
    # Running heads and page numbers sit in the top and bottom margins.
    m[: int(h * 0.045)] = False
    m[int(h * 0.975):] = False
    out = []
    xy_cut(m, 0, 0, w, h, min_gap=2, min_size=max(12, w // 40), out=out)
    # Layouts that are not a grid (panels set beside and inside each other) leave boxes holding
    # several solid blocks: split those into the blocks when every block is itself solid.
    split = []
    for x0, y0, x1, y1 in out:
        sub = m[y0:y1, x0:x1]
        lab2, n2 = ndimage.label(sub)
        parts = []
        if n2 > 1:
            for k, s_ in enumerate(ndimage.find_objects(lab2), 1):
                bh, bw = s_[0].stop - s_[0].start, s_[1].stop - s_[1].start
                if bh * bw < (w * h) * 0.002:
                    continue
                parts.append((s_, (lab2[s_] == k).mean()))
        def overlap(a, b):
            return (min(a[0].stop, b[0].stop) > max(a[0].start, b[0].start)
                    and min(a[1].stop, b[1].stop) > max(a[1].start, b[1].start))
        # Real panels sit apart; blocks whose boxes overlap are pieces of one design (a dark
        # ground broken up by light lines), so the box stays whole.
        apart = all(not overlap(a[0], b[0]) for i, a in enumerate(parts) for b in parts[i + 1:])
        if len(parts) > 1 and apart and all(f > 0.55 for _, f in parts):
            for s_, _ in parts:
                sub2 = []
                xy_cut(m, x0 + s_[1].start, y0 + s_[0].start, x0 + s_[1].stop, y0 + s_[0].stop, 2, max(12, w // 40), sub2)
                split.extend(sub2)
        else:
            split.append((x0, y0, x1, y1))
    boxes = []
    for x0, y0, x1, y1 in split:
        fill = m[y0:y1, x0:x1].mean()
        if (x1 - x0) * (y1 - y0) < (w * h) * 0.002 or fill < 0.25:
            continue
        boxes.append((bx0 + x0 * scale, by0 + y0 * scale, bx0 + x1 * scale, by0 + y1 * scale))
    return boxes, paper, (bx0, by0, bx1, by1)


# ---- Colour ------------------------------------------------------------------------------

def soften(rgb, scale=1.5):
    """Engraved hatching and print grain removed, line work kept: a median filter (which
    deletes thin hatch strokes but keeps the drawn bands of colour) at a little under full
    size, then a light blur."""
    im = Image.fromarray(rgb).filter(ImageFilter.MedianFilter(5))
    w, h = im.size
    im = im.resize((max(8, int(w / scale)), max(8, int(h / scale))), Image.BOX).filter(ImageFilter.GaussianBlur(0.7))
    return np.asarray(im, float)


def to_lab(rgb):
    c = rgb / 255.0
    c = np.where(c > 0.04045, ((c + 0.055) / 1.055) ** 2.4, c / 12.92)
    M = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
    xyz = c @ M.T / np.array([0.9505, 1.0, 1.089])
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def kmeans(X, k, iters=14, seed=1):
    rng = np.random.default_rng(seed)
    S = X[rng.choice(len(X), min(len(X), 24000), replace=False)]
    C = [S[rng.integers(len(S))]]
    for _ in range(1, k):
        d = np.min([((S - c) ** 2).sum(1) for c in C], axis=0)
        C.append(S[rng.choice(len(S), p=d / d.sum())] if d.sum() > 0 else S[rng.integers(len(S))])
    C = np.array(C)
    for _ in range(iters):
        a = np.argmin(((S[:, None] - C[None]) ** 2).sum(2), 1)
        C = np.array([S[a == i].mean(0) if (a == i).any() else C[i] for i in range(k)])
    return C


def zones_of(sm, k=8):
    """Reduce a softened panel to ground (0), ink (1), fill A (2) and fill B (3).
    Returns the zone image, the four colours, and how much colour the merge threw away."""
    H, W = sm.shape[:2]
    L = to_lab(sm).reshape(-1, 3)
    C = kmeans(L, k)
    lab = np.argmin(((L[:, None] - C[None]) ** 2).sum(2), 1).reshape(H, W).astype(np.uint8)
    lab = np.asarray(Image.fromarray(lab).filter(ImageFilter.ModeFilter(5)))
    rgbf = sm.reshape(-1, 3)
    pal = np.array([rgbf[lab.ravel() == i].mean(0) if (lab == i).any() else [0, 0, 0] for i in range(k)])
    labc = {i: C[i] for i in range(k)}
    ids = [i for i in range(k) if (lab == i).any()]
    count = {i: int((lab == i).sum()) for i in ids}
    col = {i: pal[i] for i in ids}
    # Merge near-identical colours first.
    merged = True
    while merged and len(ids) > 1:
        merged = False
        best = None
        for a in ids:
            for b in ids:
                if a < b:
                    d = float(np.linalg.norm(labc[a] - labc[b]))
                    if d < 15 and (best is None or d < best[0]):
                        best = (d, a, b)
        if best:
            _, a, b = best
            keep, drop = (a, b) if count[a] >= count[b] else (b, a)
            col[keep] = (col[keep] * count[keep] + col[drop] * count[drop]) / (count[keep] + count[drop])
            labc[keep] = (labc[keep] * count[keep] + labc[drop] * count[drop]) / (count[keep] + count[drop])
            count[keep] += count[drop]
            lab = np.where(lab == drop, keep, lab)
            ids.remove(drop)
            merged = True
    # Fringes: where two colours meet, softening leaves a thin band of the colour between
    # them, which would trace as an outline round every shape. A thin cluster whose colour
    # lies between two others is handed back to them, pixel by pixel.
    Lp = to_lab(sm)
    changed = True
    while changed and len(ids) > 2:
        changed = False
        for c in sorted(ids, key=lambda i: count[i]):
            m = lab == c
            core = np.asarray(Image.fromarray(m.astype(np.uint8) * 255).filter(ImageFilter.MinFilter(5))) > 0
            if core.sum() > 0.2 * m.sum():
                continue
            others = [i for i in ids if i != c]
            best = None
            for ai, a in enumerate(others):
                for b in others[ai + 1:]:
                    A, B, P = labc[a], labc[b], labc[c]
                    t = np.clip(np.dot(P - A, B - A) / max(np.dot(B - A, B - A), 1e-6), 0, 1)
                    d = float(np.linalg.norm(A + t * (B - A) - P))
                    if 0.1 < t < 0.9 and (best is None or d < best[0]):
                        best = (d, a, b)
            if best and best[0] < 14:
                _, a, b = best
                px_ = Lp[m]
                da = ((px_ - labc[a]) ** 2).sum(1)
                db = ((px_ - labc[b]) ** 2).sum(1)
                lab = lab.copy()
                lab[m] = np.where(da <= db, a, b)
                count[a] = int((lab == a).sum())
                count[b] = int((lab == b).sum())
                ids.remove(c)
                changed = True
                break
    lab = np.asarray(Image.fromarray(lab.astype(np.uint8)).filter(ImageFilter.ModeFilter(3)))
    # Ground: the commonest colour round the edge of the panel (it frames the pattern),
    # else overall.
    edge = np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])
    ground = max(ids, key=lambda i: (edge == i).sum() * 2 + count[i] / lab.size * len(edge))
    rest = sorted([i for i in ids if i != ground], key=lambda i: -count[i])
    lost = 0
    # Keep three colours besides the ground; fold the rest into the nearest kept one.
    keep = rest[:3]
    for i in rest[3:]:
        tgt = min(keep + [ground], key=lambda j: float(np.linalg.norm(labc[j] - labc[i])))
        lab = np.where(lab == i, tgt, lab)
        lost += count[i]
    lum = lambda c: c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11
    # Ink: the darkest kept colour (or, if the ground is darker than all, the most contrasting).
    ink = min(keep, key=lambda i: lum(col[i])) if keep else None
    fills = [i for i in keep if i != ink]
    out = np.zeros(lab.shape, np.uint8)
    order = [ground, ink] + fills
    for zi, i in enumerate(order):
        if i is not None:
            out[lab == i] = zi
    hexc = lambda c: "#%02x%02x%02x" % tuple(int(round(v)) for v in c)
    colours = {"ground": hexc(col[ground])}
    for name, i in zip(["ink", "f1", "f2"], [ink] + fills + [None, None]):
        if i is not None:
            colours[name] = hexc(col[i])
    return out, colours, lost / lab.size


# ---- Repeats -----------------------------------------------------------------------------

def autocorr(sm):
    """Normalised autocorrelation of a colour image, indexed [dy, dx] for non-negative shifts."""
    a = sm - sm.mean(axis=(0, 1))
    H, W = a.shape[:2]
    F = np.zeros((2 * H, 2 * W))
    one = np.zeros((2 * H, 2 * W))
    one[:H, :W] = 1
    O = np.fft.rfft2(one)
    ov = np.fft.irfft2(O * np.conj(O), s=(2 * H, 2 * W))
    tot = np.zeros((2 * H, 2 * W))
    for c in range(a.shape[2]):
        F[:] = 0
        F[:H, :W] = a[:, :, c]
        G = np.fft.rfft2(F)
        tot += np.fft.irfft2(G * np.conj(G), s=(2 * H, 2 * W))
    var = (a ** 2).sum() / (H * W)
    with np.errstate(divide="ignore", invalid="ignore"):
        r = tot / np.maximum(ov, 1) / max(var, 1e-6)
    return r[:H, :W], ov[:H, :W]


def first_peak(line, lo, hi, thresh=0.5):
    best = None
    peaks = [k for k in range(max(lo, 1), min(hi, len(line) - 1)) if line[k] >= line[k - 1] and line[k] >= line[k + 1] and line[k] >= thresh]
    if not peaks:
        return None
    top = max(line[k] for k in peaks)
    k = next(k for k in peaks if line[k] >= 0.85 * top)
    # Sub-pixel: a parabola through the peak and its neighbours.
    y0, y1, y2 = line[k - 1], line[k], line[k + 1]
    d = y0 - 2 * y1 + y2
    off = 0.5 * (y0 - y2) / d if d < 0 else 0
    return k + off, float(line[k])


def periods(sm):
    """(px, cx), (py, cy) of a panel's rectangular repeat, either None."""
    H, W = sm.shape[:2]
    r, _ = autocorr(sm)
    # Allow a little skew in the scan: best over a few rows/columns either side.
    rowx = np.max(r[0:3, :], axis=0)
    coly = np.max(r[:, 0:3], axis=1)
    px = first_peak(rowx, max(6, int(W * 0.06)), int(W * 0.67))
    py = first_peak(coly, max(6, int(H * 0.06)), int(H * 0.67))
    return px, py


def refine(sm, p, axis):
    """Exact repeat length: the shift (to a tenth of a pixel) at which the panel best
    matches itself, searched round the autocorrelation's estimate."""
    g = sm.mean(axis=2)
    if axis == 0:
        g = g.T
    n = g.shape[1]
    best = (np.inf, p)
    xs = np.arange(n)
    for q in np.arange(p - 1.5, p + 1.51, 0.1):
        if q <= 2 or q >= n - 4:
            continue
        lo = xs[: int(n - q - 1)]
        sh = np.array([np.interp(lo + q, xs, row) for row in g[:: max(1, g.shape[0] // 120)]])
        d = np.abs(g[:: max(1, g.shape[0] // 120), : len(lo)] - sh).mean()
        if d < best[0]:
            best = (d, q)
    return best[1]


def median_cell(sm, px, py):
    """Median of every copy of one repeat (px by py; py None for a band), each copy nudged
    into register with the first estimate before the median is taken."""
    H, W = sm.shape[:2]
    cw = int(round(px))
    ch = int(round(py)) if py else H
    nx = int(W // px)
    ny = int(H // py) if py else 1
    ox = (W - nx * px) / 2
    oy = (H - ny * py) / 2 if py else 0
    pos = [(int(round(ox + i * px)), int(round(oy + j * py)) if py else 0) for j in range(ny) for i in range(nx)]
    pos = [(x, y) for x, y in pos if x + cw <= W and y + ch <= H]
    if not pos:
        return None, 0
    stack = np.stack([sm[y: y + ch, x: x + cw] for x, y in pos])
    ref = np.median(stack, axis=0)
    r = 3
    for k, (x, y) in enumerate(pos):
        best = (np.inf, x, y)
        for dy in range(-r, r + 1) if py else [0]:
            for dx in range(-r, r + 1):
                X, Y = x + dx, y + dy
                if X < 0 or Y < 0 or X + cw > W or Y + ch > H:
                    continue
                d = np.abs(sm[Y: Y + ch: 2, X: X + cw: 2] - ref[::2, ::2]).mean()
                if d < best[0]:
                    best = (d, X, Y)
        stack[k] = sm[best[2]: best[2] + ch, best[1]: best[1] + cw]
    return np.median(stack, axis=0), len(pos)


def split_stacked(sm):
    """A panel holding several bands stacked one above another (divided by plain rules or
    ground): the row ranges of the bands, or None."""
    H, W = sm.shape[:2]
    sd = sm.std(axis=1).mean(axis=1)
    plain = sd < 9
    cuts, start = [], None
    for y, p in enumerate(plain):
        if p and start is None:
            start = y
        if (not p or y == H - 1) and start is not None:
            cuts.append((start, y))
            start = None
    if not cuts:
        return None
    segs, prev = [], 0
    for a, b in cuts:
        if a - prev > 0:
            segs.append((prev, a))
        prev = b
    if H - prev > 0:
        segs.append((prev, H))
    segs = [(a, b) for a, b in segs if b - a >= max(6, H * 0.08)]
    if len(segs) >= 2 and all(W / (b - a) >= 2.2 for a, b in segs):
        return segs
    return None


# ---- Tracing -----------------------------------------------------------------------------

def trace_zone(mask, to_units, sigma, eps, min_area):
    import vectrace as tr
    f = 1 - np.asarray(Image.fromarray((mask * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.9)), float) / 255
    f = np.pad(f, 2, constant_values=1.0)
    out = []
    for p in tr.contours(f, 0.5):
        if abs(tr.area(p)) < min_area:
            continue
        q = tr.simplify(tr.smooth(p, sigma), eps)
        if len(q) < 3:
            continue
        u = to_units(q - 2)
        out.append([round(float(v), 1) for v in u.ravel()])
    return out


def straightness(zone):
    """Share of zone edges that run straight across or down: high for geometric swatches."""
    gx = np.abs(np.diff(zone.astype(int), axis=1)) > 0
    gy = np.abs(np.diff(zone.astype(int), axis=0)) > 0
    e = gx.sum() + gy.sum()
    if not e:
        return 0
    # Straight edges line up: count edge pixels whose neighbour along the edge is also an edge.
    sx = (gx[1:] & gx[:-1]).sum()
    sy = (gy[:, 1:] & gy[:, :-1]).sum()
    return (sx + sy) / e


def build_item(zone, colours, kind, unit, cx, cy, wrap=0):
    """Trace a zone image into a library item. unit: pixels per 1000 units."""
    geom = straightness(zone) > 0.8
    sigma, eps = (0.7, 0.8) if geom else (2.6, 0.6)
    k = 1000 / unit
    to_units = lambda p: np.column_stack(((p[:, 0] - cx) * k, (p[:, 1] - cy) * k))
    min_area = max(6.0, (unit * 0.006) ** 2)
    ink = trace_zone(zone == 1, to_units, sigma, eps, min_area)
    f1 = trace_zone(zone == 2, to_units, sigma, eps, min_area)
    f2 = trace_zone(zone == 3, to_units, sigma, eps, min_area)
    if not ink and f1:
        ink, f1, f2 = f1, f2, []
        colours = {**colours, "ink": colours.get("f1"), "f1": colours.get("f2")}
    if not ink:
        return None
    item = {"kind": kind, "geom": bool(geom), "ink": ink, "z": [0] * len(ink), "colours": colours}
    fx = [[z, c] for z, c in ((1, f1), (2, f2)) if c]
    if fx:
        item["fx"] = fx
    return item


def process_panel(rgb):
    """One panel -> a list of items (a stacked panel gives several)."""
    sm = soften(rgb)
    med = np.median(sm.reshape(-1, 3), axis=0)
    if (np.abs(sm - med).max(axis=2) > 40).mean() < 0.05:
        return []  # nearly blank: printed rules, a page edge
    px, py = periods(sm)
    H, W = sm.shape[:2]
    field = px and py and W / px[0] >= 1.8 and H / py[0] >= 1.8
    segs = None if field else split_stacked(sm)
    if segs:
        out = []
        for a, b in segs:
            out += process_sm(sm[a:b])
        return out
    return process_sm(sm)


def process_sm(sm):
    H, W = sm.shape[:2]
    rotated = False
    if H > 1.8 * W:
        sm = np.rot90(sm).copy()
        H, W = W, H
        rotated = True
    px, py = periods(sm)
    note = {}
    if px and W / px[0] >= 1.8 and py and H / py[0] >= 1.8:
        cell, n = median_cell(sm, refine(sm, px[0], 1), refine(sm, py[0], 0))
        kind = "cell"
        note = {"copies": n, "conf": round(min(px[1], py[1]), 2)}
    elif px and W / px[0] >= 1.8 and W / H >= 1.4:
        cell, n = median_cell(sm, refine(sm, px[0], 1), None)
        kind = "band"
        note = {"copies": n, "conf": round(px[1], 2)}
    else:
        cell, kind = sm, "stamp"
    zone, colours, lost = zones_of(cell)
    ch, cw = zone.shape
    # Cleanliness: how much of the swatch is edge between colours (engraved hatching and
    # photographic texture are nearly all edge), and how much is not ground at all.
    d = (zone[1:, 1:] != zone[:-1, 1:]) | (zone[1:, 1:] != zone[1:, :-1])
    edge = float(d.mean()) * min(cw, ch) / 100  # per 100 px of swatch, so size does not matter
    cover = float((zone != 0).mean())
    # Fidelity: how far the flat colours are from the softened swatch (Lab distance). Hatched
    # shading and photographs, which flat colour cannot hold, score high.
    flat = np.zeros_like(cell)
    for zi, name in enumerate(["ground", "ink", "f1", "f2"]):
        if name in colours:
            flat[zone == zi] = [int(colours[name][k:k + 2], 16) for k in (1, 3, 5)]
    resid = float(np.linalg.norm(to_lab(cell) - to_lab(flat), axis=2).mean())
    if cover < 0.03 or max(cw, ch) > 14 * min(cw, ch):
        return []  # a printed rule or frame line, not a pattern
    if kind in ("cell", "band"):
        # Trace with a wrapped margin so shapes crossing the repeat's edge come out whole in
        # every copy, and neighbouring copies overlap exactly.
        m = max(4, int(cw * 0.08))
        my = m if kind == "cell" else 0
        ext = np.take(np.take(zone, np.arange(-my, ch + my), axis=0, mode="wrap"), np.arange(-m, cw + m), axis=1, mode="wrap")
        item = build_item(ext, colours, kind, cw, cw / 2 + m, ch / 2 + my)
        if item:
            item["w"] = 1000
            item["h"] = round(ch / cw * 1000, 1)
            item["period"] = 1000
            if kind == "cell":
                item["periodY"] = item["h"]
    else:
        unit = max(cw, ch)
        item = build_item(zone, colours, "stamp", unit, cw / 2, ch / 2)
        if item:
            item["w"] = round(cw / unit * 1000, 1)
            item["h"] = round(ch / unit * 1000, 1)
    if not item:
        return []
    if rotated:
        item["rotated"] = True
    item["lost"] = round(lost, 3)
    item["edge"] = round(edge, 3)
    item["cover"] = round(cover, 3)
    item["resid"] = round(resid, 1)
    item.update(note)
    return [item]


# ---- Preview -----------------------------------------------------------------------------

def raster(item, size=360, reps=2):
    """Draw an item (repeated reps x reps for cells, reps along for bands) for checking."""
    from PIL import ImageDraw, ImageChops
    w, h = item["w"], item["h"]
    nx = reps if item["kind"] in ("cell", "band") else 1
    ny = reps if item["kind"] == "cell" else 1
    s = size / max(w * nx, h * ny)
    W, H = int(w * nx * s) + 2, int(h * ny * s) + 2
    c = item["colours"]
    img = Image.new("RGB", (W, H), c["ground"])

    def layer(contours, colour):
        acc = Image.new("1", (W, H), 0)
        for j in range(ny):
            for i in range(nx):
                ox, oy = (i + 0.5) * w * s, (j + 0.5) * h * s
                copy = Image.new("1", (W, H), 0)
                for ct in contours:
                    pts = [(ct[k] * s + ox, ct[k + 1] * s + oy) for k in range(0, len(ct), 2)]
                    one = Image.new("1", (W, H), 0)
                    ImageDraw.Draw(one).polygon(pts, fill=1)
                    copy = ImageChops.logical_xor(copy, one)
                acc = ImageChops.logical_or(acc, copy)
        img.paste(Image.new("RGB", (W, H), colour), mask=acc)

    for z, cts in item.get("fx", []):
        layer(cts, c.get("f1" if z == 1 else "f2", "#888888"))
    layer(item["ink"], c.get("ink", "#000000"))
    return img


def run_page(a, load, p):
    if True:
        rgb = load(p)
        boxes, paper, (px0, py0, px1, py1) = panels(rgb)
        items = []
        for bi, (x0, y0, x1, y1) in enumerate(boxes):
            tol = 0.02 * (px1 - px0)
            thin = max(x1 - x0, y1 - y0) > 8 * min(x1 - x0, y1 - y0)
            if thin and (x0 <= px0 + tol or y0 <= py0 + tol or x1 >= px1 - tol or y1 >= py1 - tol):
                continue  # the edge of the page or the book's binding, caught in the scan
            inset = 6  # the printed frame line round each swatch
            for it in process_panel(rgb[y0 + inset: y1 - inset, x0 + inset: x1 - inset]):
                it["src"] = [int(x0), int(y0), int(x1), int(y1)]
                items.append(it)
        print(p, len(boxes), "panels ->", len(items), "items:",
              ", ".join(f"{it['kind']}{'(%d)' % it.get('copies', 0) if it.get('copies') else ''} e{it['edge']} r{it['resid']}" for it in items), flush=True)
        tmp = os.path.join(a.out, f"items_{p}.json.part")
        with open(tmp, "w") as f:
            json.dump(items, f)
        os.replace(tmp, os.path.join(a.out, f"items_{p}.json"))  # whole, or not there at all
        if a.preview:
            for k, it in enumerate(items):
                x0, y0, x1, y1 = it["src"]
                src = Image.fromarray(rgb[y0:y1, x0:x1])
                src.thumbnail((360, 360))
                r = raster(it)
                sheet = Image.new("RGB", (src.width + r.width + 30, max(src.height, r.height) + 20), "white")
                sheet.paste(src, (10, 10))
                sheet.paste(r, (src.width + 20, 10))
                sheet.save(os.path.join(a.out, f"it_{p}_{k:02d}_{it['kind']}.png"))


def main():
    import pymupdf
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True)
    ap.add_argument("--pages", default="all")
    ap.add_argument("--out", required=True)
    ap.add_argument("--preview", action="store_true")
    a = ap.parse_args()
    if os.path.isdir(a.src):  # a folder of page images
        files = sorted(f for f in os.listdir(a.src) if f.lower().endswith((".jpg", ".jpeg", ".png")))
        load = lambda i: np.asarray(Image.open(os.path.join(a.src, files[i])).convert("RGB"))
    else:
        doc = pymupdf.open(a.src)
        load = lambda i: render(doc, i)
    total = len(files) if os.path.isdir(a.src) else len(doc)
    resume = a.pages == "all" or a.pages.startswith("every")
    if a.pages == "all":
        pages = range(total)
    elif a.pages.startswith("every"):  # every<n>:<k>, pages p with p % n == k, for parallel workers
        n, k = (int(v) for v in a.pages[5:].split(":"))
        pages = range(k, total, n)
    else:
        pages = [int(v) for v in a.pages.split(",")]
    os.makedirs(a.out, exist_ok=True)
    for p in pages:
        if resume and os.path.exists(os.path.join(a.out, f"items_{p}.json")):
            continue  # done on an earlier run
        try:
            run_page(a, load, p)
        except Exception as e:  # one bad page must not stop a book
            print(p, "failed:", repr(e), flush=True)


if __name__ == "__main__":
    main()
