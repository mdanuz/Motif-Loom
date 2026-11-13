"""Motif Loom ingest: plates -> motif candidates -> traced vectors + catalog.

    python -I build_library.py --scans <folder of 39205_NNNN.jpg> [--pages 71,93]
"""
import argparse
import glob
import json
import os
import sys
import time

import numpy as np
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import vectrace as tr  # noqa: E402

Image.MAX_IMAGE_PIXELS = None
DATA = os.path.join(HERE, "data")
LEAN = float(os.environ.get("ML_LEAN", 0.3))  # 0 = half-way edge, 1 = the plate's Otsu level
MASK_GROW = int(os.environ.get("ML_GROW", 13))
FINE = int(os.environ.get("ML_FINE", 4))  # tracing resolution over the quarter-size plate: 2 = half scan, 4 = full scan
SMOOTH = float(os.environ.get("ML_SMOOTH", 4.0))  # outline smoothing; lower keeps corners crisper
DETAIL = float(os.environ.get("ML_DETAIL", 0.4))  # curve simplification; lower = rounder curves, more points
PX = FINE / 2  # field pixels per half-scan pixel; the tracing settings below were tuned at FINE = 2

FAMILIES = [
    (20, 27, "Figures & Animals"), (28, 31, "Plants & Lotus"), (32, 37, "Palmette & Foliage"),
    (38, 43, "Arabesque & Borders"), (44, 47, "Rosettes & Radiates"), (48, 59, "Spirals"),
    (60, 66, "Twists & Plaits"), (67, 67, "Festoons & Scales"), (68, 70, "Circles"),
    (71, 71, "Skirls"), (72, 75, "Shields & Discs"), (76, 79, "Crosses"),
    (80, 83, "Triangles & Rhombs"), (84, 87, "Waves, Mats & Zigzags"), (88, 89, "Swastika"),
    (90, 93, "Steps & Pavements"), (94, 97, "Key Patterns"), (98, 101, "Chequers & Squares"),
    (102, 103, "Metopes & Right Angles"), (104, 107, "Emblems & Waves"),
]
GEOMETRIC = set(range(80, 84)) | {87} | set(range(90, 104))


def family(page):
    return next(n for a, b, n in FAMILIES if a <= page <= b)


def flags_for(page):
    f = []
    if page in (88, 89):
        f.append("sensitive")  # swastika studies: never surfaced without explicit review
    if 76 <= page <= 79:
        f.append("religious")
    if 20 <= page <= 27:
        f.append("figurative")
    return f


def otsu(a):
    h, _ = np.histogram(a, 256, (0, 1))
    p = h / h.sum()
    o = np.cumsum(p)
    m = np.cumsum(p * np.arange(256))
    s = (m[-1] * o - m) ** 2 / (o * (1 - o) + 1e-12)
    return float(np.argmax(s)) / 255


def ratio_image(im):
    """Flat-field: divide by a paper estimate so tone and staining drop out."""
    small = im.resize((im.width // 2, im.height // 2), Image.BOX)
    bg = small.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(25)).resize(im.size, Image.BICUBIC)
    return np.clip(np.asarray(im, float) / (np.asarray(bg, float) + 1), 0, 1)


class Union:
    def __init__(self):
        self.p = [0]

    def new(self):
        self.p.append(len(self.p))
        return len(self.p) - 1

    def find(self, x):
        p = self.p
        while p[x] != x:
            p[x] = p[p[x]]
            x = p[x]
        return x

    def join(self, a, b):
        self.p[self.find(a)] = self.find(b)


def label(mask):
    """Run-based connected components. Returns label image and {label: [x0,y0,x1,y1,area]}."""
    u = Union()
    runs = []
    prev = []
    for y in range(mask.shape[0]):
        d = np.diff(np.r_[0, mask[y].astype(np.int8), 0])
        cur = []
        for a, b in zip(np.flatnonzero(d == 1).tolist(), np.flatnonzero(d == -1).tolist()):
            l = None
            for pa, pb, pl in prev:
                if pa < b and pb > a:
                    if l is None:
                        l = pl
                    else:
                        u.join(l, pl)
            if l is None:
                l = u.new()
            cur.append((a, b, l))
            runs.append((y, a, b, l))
        prev = cur
    lab = np.zeros(mask.shape, np.int32)
    boxes = {}
    for y, a, b, l in runs:
        r = u.find(l)
        lab[y, a:b] = r
        c = boxes.get(r)
        if c is None:
            boxes[r] = [a, y, b, y + 1, b - a]
        else:
            c[0] = min(c[0], a)
            c[2] = max(c[2], b)
            c[3] = y + 1
            c[4] += b - a
    return lab, boxes


def lut_mask(lab, boxes, keep):
    t = np.zeros(int(lab.max()) + 1, bool)
    t[list(keep)] = True
    return t[lab]


def morph(mask, f):
    return np.asarray(Image.fromarray(mask.astype(np.uint8) * 255).filter(f)) > 0


def fill_holes(mask):
    lab, boxes = label(~mask)
    H, W = mask.shape
    inner = [l for l, b in boxes.items() if b[0] > 0 and b[1] > 0 and b[2] < W and b[3] < H]
    return mask | lut_mask(lab, boxes, inner) if inner else mask


def is_big(b):
    w, h, a = b[2] - b[0], b[3] - b[1], b[4]
    if max(w, h) < 36 or a < 60:
        return False
    # Caption words: short, wide, loosely filled.
    if h <= 20 and w / h >= 2.2 and a / (w * h) < 0.65:
        return False
    return True


def detect(page_path):
    im = Image.open(page_path)
    W, H = im.size
    im.draft("L", (W // 4, H // 4))
    im = im.convert("L")
    fine = Image.open(page_path)
    fine.draft("L", (W * FINE // 4, H * FINE // 4))
    fine = fine.convert("L")
    # Same paper estimate as the detection plate, at twice its resolution.
    fs = fine.resize(im.size, Image.BOX)
    fbg = fs.filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(25)).resize(fine.size, Image.BICUBIC)
    rf = np.clip(np.asarray(fine, float) / (np.asarray(fbg, float) + 1), 0, 1)
    r = ratio_image(im)
    t = otsu(r)
    ink = r < t
    h, w = ink.shape
    ink[: int(h * 0.07)] = False
    ink[int(h * 0.985):] = False
    ink[:, : int(w * 0.03)] = False
    ink[:, int(w * 0.97):] = False
    lab, boxes = label(ink)
    big = lut_mask(lab, boxes, [l for l, b in boxes.items() if is_big(b)])
    # Hull at 1/8 scale: close gaps, fill interiors, then each blob is one motif.
    h8, w8 = h // 2, w // 2
    b8 = big[: h8 * 2, : w8 * 2].reshape(h8, 2, w8, 2).max(axis=(1, 3))
    closed = morph(morph(b8, ImageFilter.MaxFilter(5)), ImageFilter.MinFilter(5)) | b8
    hull8 = fill_holes(closed)
    g8, gb = label(hull8)
    groups = np.zeros((h, w), np.int32)
    groups[: h8 * 2, : w8 * 2] = g8.repeat(2, 0).repeat(2, 1)
    out = []
    for g, b in sorted(gb.items(), key=lambda kv: (kv[1][1] // 40, kv[1][0])):
        x0, y0, x1, y1 = [v * 2 for v in b[:4]]
        if min(x1 - x0, y1 - y0) < 50 or max(x1 - x0, y1 - y0) < 70:
            continue
        pad = 8
        X0, Y0, X1, Y1 = max(x0 - pad, 0), max(y0 - pad, 0), min(x1 + pad, w), min(y1 + pad, h)
        region = groups[Y0:Y1, X0:X1] == g
        sel = ink[Y0:Y1, X0:X1] & region
        keep = morph(sel, ImageFilter.MaxFilter(5))
        # Trace at FINE scale; the motif's own ink region (labels excluded) masks the crop.
        # Wider than the detection mask: hairline sprays and dots barely register at
        # quarter size, but they belong to the motif.
        k2 = morph(keep.repeat(FINE, 0).repeat(FINE, 1), ImageFilter.MaxFilter(int(MASK_GROW * PX) | 1)) & (groups[Y0:Y1, X0:X1] == g).repeat(FINE, 0).repeat(FINE, 1)
        sub = rf[Y0 * FINE: Y1 * FINE, X0 * FINE: X1 * FINE]
        k2 = k2[: sub.shape[0], : sub.shape[1]]
        rr = np.where(k2, sub[: k2.shape[0], : k2.shape[1]], 1.0)
        dark = rr[rr < t]
        paper = float(np.median(rr[k2 & (rr >= t)])) if (k2 & (rr >= t)).any() else 1.0
        inkv = float(np.percentile(dark, 10)) if dark.size else t - 0.2
        # Half-way between paper and ink: the edge sits where the drawn line's edge is.
        half = (paper + inkv) / 2
        level = min(max(half + LEAN * (t - half), 0.3), 0.8)
        out.append({"box": (X0, Y0, X1, Y1), "ratio": rr, "t": t, "level": level})
    return im, out


def make_field(rr):
    """Half-scan ratio crop -> lightly smoothed field. Traced from the scan itself rather
    than an enlarged quarter-size copy, so fine lines keep their drawn width and close
    lines (spiral turns, hatching) stay apart. The slight blur only removes JPEG noise."""
    im = Image.fromarray((np.clip(rr, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8 * PX))
    f = np.asarray(im, float) / 255
    f[:3] = 1
    f[-3:] = 1
    f[:, :3] = 1
    f[:, -3:] = 1
    return f


def ink_bbox(f, level):
    ys, xs = np.nonzero(f < level)
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def find_period(f, level):
    """Best repeat length of a horizontal strip, or None."""
    L = f.shape[1]
    s = (f < level).astype(float)
    a = np.asarray(Image.fromarray((1 - f) * 255).convert("L").resize((max(L // 2, 8), max(f.shape[0] // 2, 4)), Image.BILINEAR), float)
    n = a.shape[1]
    lo = max(8, int(0.18 * a.shape[0]))
    hi = int(n * 0.62)
    if hi <= lo + 2 or s.sum() == 0:
        return None
    corr = np.zeros(hi + 1)
    for k in range(lo, hi + 1):
        u, v = a[:, :-k].ravel(), a[:, k:].ravel()
        if u.std() < 1e-6 or v.std() < 1e-6:
            continue
        corr[k] = np.corrcoef(u, v)[0, 1]
    peaks = [k for k in range(lo + 1, hi) if corr[k] >= corr[k - 1] and corr[k] >= corr[k + 1] and corr[k] >= 0.5]
    if not peaks:
        return None
    best = max(corr[k] for k in peaks)
    k = next(k for k in peaks if corr[k] >= 0.88 * best)
    return k * 2, float(corr[k])


def periodic_band(f, level, period):
    """Cross-fade one period into a seamless strip; pad with wrapped margin so
    neighbouring copies overlap identically when drawn."""
    L = f.shape[1]
    B = max(6, min(int(period * 0.3), L - period - 1))
    x0 = max(0, (L - period - B) // 2)
    C = f[:, x0: x0 + period + B]
    w = np.linspace(0, 1, B)[None]
    F = C[:, :period].copy()
    F[:, :B] = C[:, period: period + B] * (1 - w) + C[:, :B] * w
    m = max(10, int(period * 0.04))
    ext = np.take(F, np.arange(-m, period + m), axis=1, mode="wrap")
    ext = np.pad(ext, ((4, 4), (2, 2)), constant_values=1.0)
    return ext, m + 2


def rotational_order(f, level):
    """Dominant n-fold rotational symmetry and the n-fold averaged field."""
    x0, y0, x1, y1 = ink_bbox(f, level)
    side = max(x1 - x0, y1 - y0) + 8
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    box = (int(cx - side / 2), int(cy - side / 2), int(cx - side / 2) + side, int(cy - side / 2) + side)
    im = Image.fromarray(f.astype(np.float32), "F").crop(box)
    small = im.resize((192, 192), Image.BILINEAR)
    yy, xx = np.mgrid[:192, :192]
    disk = np.hypot(xx - 95.5, yy - 95.5) < 94
    a = 1 - np.asarray(small)
    if a[disk].std() < 1e-6:
        return 0, None
    # Compare only the angular part: rings and discs correlate at every angle, and
    # a slight blur stops hand-drawn wobble from hiding genuine repetition.
    blurred = Image.fromarray((np.clip(np.asarray(small), 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(3))
    radii = np.hypot(xx - 95.5, yy - 95.5).astype(int)

    def angular(arr):
        counts = np.bincount(radii[disk], minlength=100)
        means = np.bincount(radii[disk], arr[disk], minlength=100) / np.maximum(counts, 1)
        return arr[disk] - means[radii[disk]]

    base = angular(1 - np.asarray(blurred, float) / 255)
    if base.std() < 0.01:
        return 0, None
    best = 0
    for n in range(3, 25):
        rot = angular(1 - np.asarray(blurred.rotate(360 / n, Image.BILINEAR, fillcolor=255), float) / 255)
        if np.corrcoef(base, rot)[0, 1] >= 0.62:
            best = n
    if not best:
        return 0, None
    stack = [np.asarray(im.rotate(360 * k / best, Image.BICUBIC, fillcolor=1.0), float) for k in range(best)]
    avg = np.mean(stack, axis=0)
    avg[:3], avg[-3:], avg[:, :3], avg[:, -3:] = 1, 1, 1, 1
    return best, avg


def trace_candidate(c, page):
    f = make_field(c["ratio"])
    level = c["level"]
    if not (f < level).any():
        return None
    geom = page in GEOMETRIC
    sigma, eps = (0.8, 0.9) if geom else (1.2, 0.45)
    # The scans are enlarged from a much smaller original, so every edge carries a
    # short wobble; smoothing along the outline irons it out. Geometric plates keep
    # crisp corners, so they get only a little.
    sigma, eps = sigma * PX * (min(SMOOTH, 1.5) if geom else SMOOTH), eps * PX * DETAIL
    x0, y0, x1, y1 = ink_bbox(f, level)
    W, H = x1 - x0, y1 - y0
    min_area = 110 * PX * PX
    extra = {}

    # Long strips: try to recover one seamless repeat along the long axis.
    aspect = max(W, H) / max(min(W, H), 1)
    kind = "stamp"
    if aspect >= 1.8:
        strip = f[y0:y1, x0:x1]
        if H > W:
            strip = np.rot90(strip)
            extra["rotated"] = True
        # Find the repeat on a softened copy: fine hand-drawn wobble lowers the match
        # score, and the old, blurrier trace found these periods reliably.
        soft = np.asarray(Image.fromarray((np.clip(strip, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(3.0 * PX)), float) / 255
        got = find_period(soft, level)
        # Needs a confident match, at least 1.5 repeats, and a period that is not
        # a sliver of the strip's height.
        if got and got[1] >= 0.58 and strip.shape[1] >= 1.5 * got[0] and got[0] >= 0.4 * strip.shape[0]:
            period, conf = got
            field, offs = periodic_band(strip, level, period)
            ys = np.nonzero((field < level).any(axis=1))[0]
            yc = (ys.min() + ys.max() + 1) / 2
            k = 1000 / period

            def units(p):
                return np.column_stack(((p[:, 0] - offs - period / 2) * k, (p[:, 1] - yc) * k))

            paths = tr.build_paths(field, level, sigma=sigma, eps=eps, min_area=min_area, to_units=units)
            if paths["ink"]:
                h = (ys.max() + 1 - ys.min()) * k
                return {"kind": "band", "w": 1000, "h": round(h, 1), "period": 1000, "conf": round(conf, 2),
                        "geom": geom, "paths": paths, **extra}

    k = 1000 / max(W, H)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2

    def units(p):
        return np.column_stack(((p[:, 0] - cx) * k, (p[:, 1] - cy) * k))

    paths = tr.build_paths(f, level, sigma=sigma, eps=eps, min_area=min_area, to_units=units)
    if not paths["ink"]:
        return None
    out = {"kind": kind, "w": round(W * k, 1), "h": round(H * k, 1), "geom": geom, "paths": paths}
    if 0.86 <= W / H <= 1.16:
        n, avg = rotational_order(f, level)
        if n:
            s = avg.shape[0]
            kk = 1000 / max(W, H)
            clean = tr.build_paths(avg, level, sigma=sigma, eps=eps, min_area=min_area,
                                   to_units=lambda p: (p - s / 2) * kk)
            if clean["ink"]:
                out["sym"] = n
                out["clean"] = clean
    return out


def write(path, text):
    """Write, retrying briefly: on Windows a virus scanner or indexer can hold a file
    that was just rewritten, and open() then fails with EINVAL or a permission error."""
    for attempt in range(20):
        try:
            with open(path, "w") as f:
                f.write(text)
            return
        except OSError:
            if attempt == 19:
                raise
            time.sleep(0.25)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--scans", required=True)
    ap.add_argument("--pages", default="")
    a = ap.parse_args()
    only = {int(p) for p in a.pages.split(",") if p}
    for d in ("motifs", "svg", "crops"):
        os.makedirs(os.path.join(DATA, d), exist_ok=True)
    catalog = []
    for path in sorted(glob.glob(os.path.join(a.scans, "*.jpg"))):
        page = int(os.path.basename(path)[6:10])
        if not 20 <= page <= 107 or (only and page not in only):
            continue
        im, cands = detect(path)
        n = 0
        for i, c in enumerate(cands):
            m = trace_candidate(c, page)
            if m is None:
                continue
            mid = f"p{page:04d}_{i:03d}"
            paths = m.pop("paths")
            clean = m.pop("clean", None)
            motif = {"id": mid, **m, "ink": paths["ink"], "z": paths["z"]}
            if clean:
                motif["clean"] = clean
            write(os.path.join(DATA, "motifs", mid + ".json"), json.dumps(motif, separators=(",", ":")))
            w, h = m["w"], m["h"]
            box = (-w / 2 - 20, -h / 2 - 20, w + 40, h + 40) if m["kind"] == "stamp" else (-540, -h / 2 - 40, 1080, h + 80)
            write(os.path.join(DATA, "svg", mid + ".svg"), tr.svg_of(paths, box))
            crop = im.crop(c["box"]).convert("L")
            crop.thumbnail((220, 220))
            crop.save(os.path.join(DATA, "crops", mid + ".jpg"), quality=70)
            catalog.append({"id": mid, "page": page, "family": family(page), "kind": m["kind"], "w": m["w"], "h": m["h"],
                            "flags": flags_for(page), "sym": m.get("sym", 0), "points": sum(len(p) // 2 for p in paths["ink"]),
                            "box": [v * 4 for v in c["box"]]})
            n += 1
        print(f"page {page:04d}: {n} motifs", flush=True)
    merged = catalog
    catalog_path = os.path.join(DATA, "candidates.json")
    if only and os.path.exists(catalog_path):
        with open(catalog_path) as f:
            merged = [c for c in json.load(f) if c["page"] not in only] + catalog
    with open(catalog_path, "w") as f:
        json.dump(sorted(merged, key=lambda c: c["id"]), f, separators=(",", ":"))
    print("total", len(merged))


if __name__ == "__main__":
    main()
