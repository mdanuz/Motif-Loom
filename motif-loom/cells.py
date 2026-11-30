"""Hand-rebuilt all-over repeat cells, and the seed list of approved motifs.

The book's all-over patterns are hand-drawn fragments showing one to three repeats,
so they are redrawn here as exact periodic geometry. Each painter returns an index
image: 0 ground, 1 ink, 2 fill A, 3 fill B.

    python -I cells.py
"""
import json
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import vectrace as tr  # noqa: E402
import gen_patterns as gen  # noqa: E402

DATA = os.path.join(HERE, "data")
N = 1024
ROOT3 = math.sqrt(3)


def uv(w=N, h=N):
    v, u = np.mgrid[0:h, 0:w]
    return (u + 0.5) / w, (v + 0.5) / h


def wrapdist(a):
    return np.abs(a - np.round(a))


def polys(items, w=N, h=N, unit=1.0):
    """Paint [(index, [(x,y),...])...] with wrap-around. Coordinates are in `unit` cells."""
    im = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(im)
    sx, sy = w / unit, h / unit
    for dy in (-h, 0, h):
        for dx in (-w, 0, w):
            for idx, pts in items:
                d.polygon([(x * sx + dx, y * sy + dy) for x, y in pts], fill=idx)
    return np.asarray(im)


def rot4(p, c):
    x, y = p[0] - c, p[1] - c
    return (-y + c, x + c)


def lozenge_chequer():
    u, v = uv()
    a = np.abs(u - 0.5) + np.abs(v - 0.5) < 0.5
    out = np.full(a.shape, 2, np.uint8)
    out[a] = 1
    return out


def stepped_lozenge():
    n = 14
    g = np.zeros((n, n), np.uint8)
    for j in range(n):
        for i in range(n):
            d = min(abs(i - cx) + abs(j - cy) for cx, cy in ((6.5, 6.5), (-0.5, -0.5), (13.5, -0.5), (-0.5, 13.5), (13.5, 13.5)))
            g[j, i] = 1 if d <= 1 or 4 <= d <= 5 else (2 if d in (2, 3) else 3)
    return g.repeat(N // n, 0).repeat(N // n, 1)


def greek_cross_mosaic():
    n = 10
    g = np.zeros((n, n), np.uint8)
    for a in range(-12, 13):
        for b in range(-12, 13):
            cx, cy = 2 * a - b, a + 2 * b
            for dx, dy in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1)):
                g[(cy + dy) % n, (cx + dx) % n] = 1 if (a + b) % 2 == 0 else 2
    return g.repeat(N // n, 0).repeat(N // n, 1)


def ostia_discs():
    u, v = uv()
    out = np.zeros(u.shape, np.uint8)
    for cx, cy, hollow in ((0, 0, False), (0.5, 0, True), (0, 0.5, True), (0.5, 0.5, False)):
        dx, dy = wrapdist(u - cx), wrapdist(v - cy)
        r = np.hypot(dx, dy)
        out[r < 0.285] = 1
        if hollow:
            out[r < 0.175] = 2
    return out


def nimrud_hex():
    h = round(N * ROOT3)
    v, u = np.mgrid[0:h, 0:N]
    x, y = (u + 0.5) / N, (v + 0.5) / N
    best = np.full(x.shape, 9.0)
    for cx in (0, 0.5, 1):
        for cy in (0, ROOT3 / 2, ROOT3):
            if (cx == 0.5) != (cy == ROOT3 / 2):
                continue
            dx, dy = np.abs(x - cx), np.abs(y - cy)
            best = np.minimum(best, np.maximum(dx, dx / 2 + dy * ROOT3 / 2))
    out = np.zeros(x.shape, np.uint8)
    out[best < 0.485] = 1
    out[best < 0.405] = 2
    out[best < 0.325] = 1
    out[best < 0.245] = 3
    out[best < 0.165] = 1
    out[best < 0.085] = 2
    return out


def faceted_star():
    items = []
    bases = [(1, [(2, 2), (1, 1), (2, 0)]), (2, [(2, 2), (2, 0), (3, 1)]), (3, [(0, 0), (2, 0), (1, 1)])]
    for idx, pts in bases:
        p = pts
        for _ in range(4):
            items.append((idx, p))
            p = [rot4(q, 2) for q in p]
    return polys(items, unit=4.0)


def pinwheel_diamond():
    c = (0.5, 0.5)
    rim = [(0.5, 0), (0.75, 0.25), (1, 0.5), (0.75, 0.75), (0.5, 1), (0.25, 0.75), (0, 0.5), (0.25, 0.25)]
    items = [(2, [(0, 0), (1, 0), (1, 1), (0, 1)])]
    for i in range(8):
        items.append((1 if i % 2 == 0 else 3, [c, rim[i], rim[(i + 1) % 8]]))
    return polys(items)


def basket_mat():
    u, v = uv()
    q, w = (u * 2) % 1, (v * 2) % 1
    parity = (np.floor(u * 2) + np.floor(v * 2)) % 2 == 0
    along, across = np.where(parity, q, w), np.where(parity, w, q)
    out = np.full(u.shape, 0, np.uint8)
    inside = (along > 0.035) & (along < 0.965)
    out[inside & parity] = 2
    out[inside & ~parity] = 3
    bars = wrapdist(across * 3 - 0.5) < 0.2
    out[inside & bars] = 1
    return out


def scales():
    u, v = uv()
    x, y = u * 2, v * 4
    out = np.zeros(u.shape, np.uint8)
    # Rows paint bottom to top, so each row's rounded tips lie over the row below.
    for row in range(9, -3, -1):
        cx0 = 0.5 if row % 2 else 0.0
        for col in range(-2, 5):
            cx = cx0 + col
            r = np.hypot(x - cx, (y - row) / 2)
            out[r < 0.5] = 1
            out[r < 0.43] = 2 + (row % 2 == 0)
            out[r < 0.1] = 1
    return out


def circle_net():
    u, v = uv()
    r = 1 / math.sqrt(2)
    count = 0
    for cx in (0, 1):
        for cy in (0, 1):
            count = count + (np.hypot(u - cx, v - cy) < r).astype(np.uint8)
    out = np.full(u.shape, 2, np.uint8)
    out[count >= 2] = 1
    return out


def cappadocia():
    u, v = uv()
    p = (np.floor(u * 2) + np.floor(v * 2)) % 2 == 0
    r = np.hypot((u * 2) % 1 - 0.5, (v * 2) % 1 - 0.5)
    out = np.where(p, 1, 0).astype(np.uint8)
    out[(r < 0.2) & p] = 2
    out[(r < 0.2) & ~p] = 1
    return out


def seven_circle_net():
    h = round(N * ROOT3)
    v, u = np.mgrid[0:h, 0:N]
    x, y = (u + 0.5) / N, (v + 0.5) / N
    count = np.zeros(x.shape, np.uint8)
    for j in range(-2, 7):
        off = 0.5 if j % 2 else 0.0
        for i in range(-2, 4):
            count += np.hypot(x - (i + off), y - j * ROOT3 / 2) < 1
    out = np.zeros(x.shape, np.uint8)
    # With radius equal to spacing, coverage alternates from region to region, so
    # parity picks out the petals and the triangles between them.
    out = np.full(x.shape, 2, np.uint8)
    out[count % 2 == 0] = 1
    return out


CELLS = [
    ("lozenge_chequer", lozenge_chequer, "Lozenge Chequer", 98, True),
    ("stepped_lozenge", stepped_lozenge, "Stepped Lozenge", 98, True),
    ("greek_cross_mosaic", greek_cross_mosaic, "Interlocked Cross Mosaic", 98, True),
    ("ostia_discs", ostia_discs, "Ostia Discs", 93, False),
    ("nimrud_hex", nimrud_hex, "Nimrud Nested Hexagons", 93, True),
    ("faceted_star", faceted_star, "Hadrian Faceted Star", 93, True),
    ("pinwheel_diamond", pinwheel_diamond, "Pinwheel Diamond", 93, True),
    ("basket_mat", basket_mat, "Basket Mat", 86, True),
    ("scales", scales, "Imbricated Scales", 67, False),
    ("circle_net", circle_net, "Quatrefoil Circle Net", 69, False),
    ("cappadocia", cappadocia, "Cappadocia Dotted Check", 98, False),
    ("seven_circle_net", seven_circle_net, "Six-Petal Circle Net", 69, False),
]

STAMPS = {
    "p0045_000": "Beaded Lotus Roundel", "p0045_003": "Eight-Point Star", "p0045_009": "Ringed Rosette",
    "p0045_012": "Nine-Petal Rosette", "p0045_018": "Open Daisy", "p0045_021": "Dotted Petal Rosette",
    "p0045_025": "Double Lotus", "p0045_032": "Dark-Heart Rosette", "p0047_004": "Eight-Ray Radiate",
    "p0047_019": "Sunburst", "p0047_024": "Toothed Rings", "p0071_005": "Five-Arm Whirl",
    "p0071_007": "Cuma Star Whirl", "p0071_008": "Narce Sun Roundel", "p0071_022": "Cividale Whirl",
    "p0071_024": "Beaded Whirl",
    "p0051_006": "Running Spiral", "p0051_013": "Black Wave", "p0051_033": "Paired Scroll Frieze",
    "p0061_022": "Twin Guilloche", "p0062_004": "Three-Strand Braid", "p0087_011": "Peaked Zigzag",
    "p0087_029": "Dotted Triangle Row", "p0095_008": "Framed Meander", "p0095_023": "Fine Meander",
    "p0094_021": "Step Key Frieze",
}


def periodic_paths(mask, sigma_eps):
    """Trace a 0/1 periodic mask with a wrapped margin so copies overlap exactly."""
    h, w = mask.shape
    m = 24
    ext = np.take(np.take(mask.astype(float), np.arange(-m * 2, h + m * 2), axis=0, mode="wrap"),
                  np.arange(-m * 2, w + m * 2), axis=1, mode="wrap")
    blurred = np.asarray(Image.fromarray((ext * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.0)), float) / 255
    f = 1 - blurred[m:-m, m:-m]
    f = np.pad(f, 2, constant_values=1.0)
    off = m + 2
    k = 1000 / w

    def units(p):
        return np.column_stack(((p[:, 0] - off - w / 2) * k, (p[:, 1] - off - h / 2) * k))

    return tr.build_paths(f, 0.5, sigma=0, eps=sigma_eps, min_area=12, to_units=units)


def stamp_paths(mask, sigma_eps):
    """Trace a 0/1 single-motif mask (ground all round it)."""
    h, w = mask.shape
    m = 8
    ext = np.pad(mask.astype(float), m)
    blurred = np.asarray(Image.fromarray((ext * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.0)), float) / 255
    f = np.pad(1 - blurred, 2, constant_values=1.0)
    off = m + 2
    k = 1000 / w

    def units(p):
        return np.column_stack(((p[:, 0] - off - w / 2) * k, (p[:, 1] - off - h / 2) * k))

    return tr.build_paths(f, 0.5, sigma=0, eps=sigma_eps, min_area=12, to_units=units)


def band_paths(mask, sigma_eps):
    """Trace a 0/1 band mask: one period across (wrapped, so copies meet exactly), open top and
    bottom."""
    h, w = mask.shape
    m = 24
    ext = np.take(mask.astype(float), np.arange(-m * 2, w + m * 2), axis=1, mode="wrap")
    ext = np.pad(ext, ((8, 8), (0, 0)))
    blurred = np.asarray(Image.fromarray((ext * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.0)), float) / 255
    f = 1 - blurred[:, m:-m]
    f = np.pad(f, 2, constant_values=1.0)
    offx, offy = m + 2, 8 + 2
    k = 1000 / w

    def units(p):
        return np.column_stack(((p[:, 0] - offx - w / 2) * k, (p[:, 1] - offy - h / 2) * k))

    return tr.build_paths(f, 0.5, sigma=0, eps=sigma_eps, min_area=12, to_units=units)


def build(idx, kind, eps=0.45):
    trace = {"cell": periodic_paths, "band": band_paths}.get(kind, stamp_paths)
    ink = trace(idx == 1, eps)
    fx = []
    for zone, value in ((1, 2), (2, 3)):
        if (idx == value).any():
            fx.append([zone, trace(idx == value, eps)["ink"]])
    return ink, fx


def svg_zones(ink, fx, box):
    """SVG with fills under the ink, so fill-only patterns still show in the library."""
    x0, y0, w, h = box
    parts = []
    for colour, contours in [("#c08a52", fx[0][1] if len(fx) > 0 else []), ("#5f7f8f", fx[1][1] if len(fx) > 1 else []), ("#1b1612", ink["ink"])]:
        d = "".join("M" + "L".join(f"{c[i]:.1f} {c[i+1]:.1f}" for i in range(0, len(c), 2)) + "Z" for c in contours)
        if d:
            parts.append(f'<path fill="{colour}" fill-rule="evenodd" d="{d}"/>')
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x0:.1f} {y0:.1f} {w:.1f} {h:.1f}">{"".join(parts)}</svg>'


def generate(key, values=None):
    """One generated pattern with its shape parameters, traced to a motif (not saved). The
    Studio asks for these live as you move the pattern's sliders."""
    sp = gen.SPECS[key]
    idx = gen.paint(key, values)
    h, w = idx.shape
    ink, fx = build(idx, sp["kind"])
    H = round(1000 * h / w, 3)
    m = {"kind": sp["kind"], "w": 1000, "h": H, "geom": sp["geom"], "ink": ink["ink"], "z": [0] * len(ink["ink"]), "fx": fx}
    if sp["kind"] == "cell":
        m.update(period=1000, periodY=H)
    elif sp["kind"] == "band":
        m.update(period=1000)
    m["points"] = sum(len(c) // 2 for c in ink["ink"]) + sum(len(c) // 2 for _, cs in fx for c in cs)
    return m, svg_zones(ink, fx, (-500, -H / 2, 1000, H))


def gen_params(key):
    """Slider specs for the Studio: [name, label, min, max, step, library value]."""
    sp = gen.SPECS[key]
    d = gen.param_defaults(sp)
    return [[n, label, lo, hi, step, d[n]] for n, label, lo, hi, step in sp["params"]]


def main():
    # --only PREFIX rebuilds just the generated patterns whose key starts with PREFIX (rug_ for the
    # carpets) and keeps every other entry already in cells.json.
    only = sys.argv[sys.argv.index("--only") + 1] if "--only" in sys.argv else None
    os.makedirs(os.path.join(DATA, "motifs"), exist_ok=True)
    os.makedirs(os.path.join(DATA, "svg"), exist_ok=True)
    catalog = []
    for key, fn, name, page, geom in ([] if only else CELLS):
        idx = fn()
        h, w = idx.shape
        eps = 0.45
        ink = periodic_paths(idx == 1, eps)
        fx = []
        for zone, value in ((1, 2), (2, 3)):
            if (idx == value).any():
                fx.append([zone, periodic_paths(idx == value, eps)["ink"]])
        H = round(1000 * h / w, 3)
        mid = "cell_" + key
        m = {"id": mid, "kind": "cell", "w": 1000, "h": H, "period": 1000, "periodY": H, "geom": geom,
             "ink": ink["ink"], "z": [0] * len(ink["ink"]), "fx": fx}
        with open(os.path.join(DATA, "motifs", mid + ".json"), "w") as f:
            json.dump(m, f, separators=(",", ":"))
        with open(os.path.join(DATA, "svg", mid + ".svg"), "w") as f:
            f.write(tr.svg_of(ink, (-500, -H / 2, 1000, H)))
        catalog.append({"id": mid, "page": page, "family": "Rebuilt Geometry", "kind": "cell", "w": 1000, "h": H,
                        "flags": [], "sym": 0, "points": sum(len(c) // 2 for c in ink["ink"]), "name": name,
                        "note": f"Redrawn from the pattern type on page {page:04d}"})
        print(mid, len(ink["ink"]), "contours", catalog[-1]["points"], "points")
    for kind, entries in (("cell", gen.CELLS), ("stamp", gen.STAMPS), ("band", gen.BANDS)):
        for key, fn, name, family, geom in entries:
            if only and not key.startswith(only):
                continue
            idx = fn()
            h, w = idx.shape
            ink, fx = build(idx, kind)
            H = round(1000 * h / w, 3)
            mid = {"cell": "cell_", "band": "band_"}.get(kind, "gen_") + key
            m = {"id": mid, "kind": kind, "w": 1000, "h": H, "geom": geom,
                 "ink": ink["ink"], "z": [0] * len(ink["ink"]), "fx": fx}
            if kind == "cell":
                m.update(period=1000, periodY=H)
            elif kind == "band":
                m.update(period=1000)
            with open(os.path.join(DATA, "motifs", mid + ".json"), "w") as f:
                json.dump(m, f, separators=(",", ":"))
            with open(os.path.join(DATA, "svg", mid + ".svg"), "w") as f:
                f.write(svg_zones(ink, fx, (-500, -H / 2, 1000, H)))
            pts = sum(len(c) // 2 for c in ink["ink"]) + sum(len(c) // 2 for _, cs in fx for c in cs)
            catalog.append({"id": mid, "page": None, "family": family, "kind": kind, "w": 1000, "h": H,
                            "flags": ["generated"], "sym": 0, "points": pts, "name": name,
                            "note": "Generated in code", "gen": key, "params": gen_params(key)})
            print(mid, len(ink["ink"]), "ink contours", pts, "points")
    if only:
        with open(os.path.join(DATA, "cells.json")) as f:
            old = json.load(f)
        fresh = {c["id"] for c in catalog}
        catalog = [c for c in old if c["id"] not in fresh] + catalog
    with open(os.path.join(DATA, "cells.json"), "w") as f:
        json.dump(catalog, f, separators=(",", ":"))
    path = os.path.join(DATA, "review.json")
    review = {}
    if os.path.exists(path):
        with open(path) as f:
            review = json.load(f)
    for mid, name in STAMPS.items():
        review.setdefault(mid, {"status": "approved", "name": name})
    for c in catalog:
        review.setdefault(c["id"], {"status": "approved", "name": c["name"]})
    with open(path, "w") as f:
        json.dump(review, f, indent=0)  # the same layout the server writes
    print("approved seeds", len(review))


if __name__ == "__main__":
    main()
