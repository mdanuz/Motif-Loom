"""Turn an artist's image into a Motif Loom motif or seamless tile.

The browser sends a PNG (it rasterises SVGs first). This module finds the background,
splits the artwork into up to three colour zones (Ink, Fill A, Fill B), traces each zone
to vector contours with the same tracer the book uses, and writes the result into the
library as an approved motif.
"""
import io
import json
import os
import re
import secrets
import time

import numpy as np
from PIL import Image, ImageFilter

import vectrace as tr

ROOT = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(ROOT, "data")
USER = os.path.join(DATA, "user.json")
LONG = 1200  # trace at this long-side size, whatever the upload size
THUMB = {"ink": "#1b1612", 1: "#a8693a", 2: "#d8b582"}


def read_user():
    if os.path.exists(USER):
        with open(USER) as f:
            return json.load(f)
    return []


def write_user(items):
    with open(USER, "w") as f:
        json.dump(items, f, separators=(",", ":"))


# ---- Colour -----------------------------------------------------------------------

def oklab(rgb):
    c = np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)
    r, g, b = c[..., 0], c[..., 1], c[..., 2]
    l = np.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
    m = np.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
    s = np.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
    return np.stack((0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
                     1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
                     0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s), axis=-1)


def otsu(a):
    h, _ = np.histogram(a, 256, (0, 1))
    p = h / max(h.sum(), 1)
    o = np.cumsum(p)
    m = np.cumsum(p * np.arange(256))
    s = (m[-1] * o - m) ** 2 / (o * (1 - o) + 1e-12)
    return float(np.argmax(s)) / 255


def kmeans(x, k, seed=7, iters=20):
    rng = np.random.default_rng(seed)
    centres = [x[rng.integers(len(x))]]
    for _ in range(1, k):  # k-means++ start
        d = np.min([((x - c) ** 2).sum(1) for c in centres], axis=0)
        centres.append(x[rng.choice(len(x), p=d / d.sum())] if d.sum() > 0 else x[rng.integers(len(x))])
    c = np.array(centres)
    for _ in range(iters):
        lab = np.argmin(((x[:, None] - c[None]) ** 2).sum(2), 1)
        for j in range(k):
            if (lab == j).any():
                c[j] = x[lab == j].mean(0)
    return c


def hexof(rgb):
    return "#" + "".join(f"{int(round(v * 255)):02x}" for v in np.clip(rgb, 0, 1))


# ---- Segmentation -----------------------------------------------------------------

def load(data, sharp):
    im = Image.open(io.BytesIO(data))
    im.load()
    im = im.convert("RGBA")
    s = LONG / max(im.size)
    if abs(s - 1) > 0.02:
        im = im.resize((max(8, round(im.width * s)), max(8, round(im.height * s))),
                       Image.NEAREST if sharp and s > 1 else Image.LANCZOS)
    a = np.asarray(im, np.float32) / 255
    alpha = a[..., 3]
    rgb = a[..., :3] * alpha[..., None] + (1 - alpha[..., None])  # flatten onto white
    return rgb, alpha


def drop_fringes(sample, centres, bg):
    """Keep the real colours. Anti-aliased edges form clusters that sit on the line between
    two real colours (or a colour and the background); tiny and duplicate clusters go too."""
    share = np.bincount(np.argmin(((sample[:, None] - centres[None]) ** 2).sum(2), 1), minlength=len(centres)) / len(sample)
    order = list(np.argsort(-share))
    keep = []
    for j in order:
        c = centres[j]
        if share[j] < 0.03 or any(np.linalg.norm(c - centres[i]) < 0.08 for i in keep):
            continue
        anchors = [centres[i] for i in order if i != j and share[i] > share[j]] + [bg]
        fringe = False
        for a in range(len(anchors)):
            for b in range(a + 1, len(anchors)):
                p, q = anchors[a], anchors[b]
                t = float(np.dot(c - p, q - p) / max(np.dot(q - p, q - p), 1e-9))
                if 0.1 < t < 0.9 and np.linalg.norm(p + t * (q - p) - c) < 0.035:
                    fringe = True
        if not fringe:
            keep.append(j)
    return centres[keep or [order[0]]]


def dominant(pix):
    """Mean of the most populated colour bin (OKLab, 0.04 wide)."""
    keys = np.round(pix / 0.04).astype(np.int32)
    _, inv, cnt = np.unique(keys, axis=0, return_inverse=True, return_counts=True)
    return pix[inv.ravel() == np.argmax(cnt)].mean(0)


def segment(rgb, alpha, colours, whole=False):
    """Label image: 0 background, 1 Ink, 2 Fill A, 3 Fill B. Also returns the colours found."""
    lab = oklab(rgb)
    transparent = (alpha < 0.5).mean() > 0.02
    if transparent:
        fg = alpha >= 0.5
    else:
        # Background: the most common real colour, around the border for a motif and over the
        # whole image for a repeat (where shapes often run off every edge).
        src = lab.reshape(-1, 3)[:: max(1, lab.size // 3 // 200000)] if whole else \
            np.concatenate((lab[0], lab[-1], lab[:, 0], lab[:, -1]))
        bg = dominant(src)
        d = np.linalg.norm(lab - bg, axis=2)
        top = max(float(d.max()), 1e-6)
        fg = d > max(otsu(d / top) * top, 0.05)
    fg = np.asarray(Image.fromarray(fg.astype(np.uint8) * 255).filter(ImageFilter.MedianFilter(3))) > 127
    if fg.mean() < 0.002:
        raise ValueError("No artwork found. Use a drawing on a plain background, or a PNG with transparency.")

    pix = lab[fg]
    # Pick colours from shape interiors only, so soft edges do not count as colours. Colour
    # boundaries inside a shape are thin, so they rarely survive this either.
    core = np.asarray(Image.fromarray(fg.astype(np.uint8) * 255).filter(ImageFilter.MinFilter(5))) > 127
    edge = np.zeros_like(fg)
    for k in range(3):
        ch = lab[..., k]
        gy, gx = np.gradient(ch)
        edge |= np.hypot(gx, gy) > 0.02
    core &= ~edge
    src = lab[core] if core.sum() > 0.2 * fg.sum() else pix
    sample = src[np.random.default_rng(1).choice(len(src), min(len(src), 40000), replace=False)]
    want = 3 if colours == "auto" else int(colours)
    if want == 1:
        centres = sample.mean(0, keepdims=True)
    else:
        centres = kmeans(sample, want)
        if colours == "auto":
            centres = drop_fringes(sample, centres, lab[~fg].mean(0) if (~fg).any() else oklab(np.ones(3)))
    lab_fg = np.argmin(((pix[:, None] - centres[None]) ** 2).sum(2), 1)
    counts = np.bincount(lab_fg, minlength=len(centres))
    # Darkest colour becomes Ink; the rest become fills, largest first.
    ink = int(np.argmin(centres[:, 0]))
    rest = sorted((j for j in range(len(centres)) if j != ink), key=lambda j: -counts[j])
    order = [ink] + rest
    remap = np.zeros(len(centres), np.uint8)
    for zone, j in enumerate(order, start=1):
        remap[j] = zone
    label = np.zeros(fg.shape, np.uint8)
    label[fg] = remap[lab_fg]
    if len(centres) > 1:
        label = np.asarray(Image.fromarray(label).filter(ImageFilter.ModeFilter(5)))
    # A transparent surround has no colour of its own, so leave the ground to the palette.
    found = {} if transparent or not (label == 0).any() else {"ground": hexof(rgb[label == 0].mean(0))}
    for zone, key in ((1, "ink"), (2, "f1"), (3, "f2")):
        if (label == zone).any():
            found[key] = hexof(rgb[label == zone].mean(0))
    return label, len(centres), found


# ---- Tracing ----------------------------------------------------------------------

def field_of(mask, sharp):
    im = Image.fromarray(mask.astype(np.uint8) * 255).filter(ImageFilter.GaussianBlur(0.6 if sharp else 1.3))
    return 1 - np.asarray(im, np.float32) / 255


def trace(field, units, sharp, min_area):
    return tr.build_paths(field, 0.5, sigma=0 if sharp else 1.0, eps=0.7 if sharp else 0.45,
                          min_area=min_area, to_units=units)


def trace_motif(label, zones, sharp):
    ys, xs = np.nonzero(label)
    pad = 6
    y0, y1 = max(ys.min() - pad, 0), min(ys.max() + 1 + pad, label.shape[0])
    x0, x1 = max(xs.min() - pad, 0), min(xs.max() + 1 + pad, label.shape[1])
    crop = np.pad(label[y0:y1, x0:x1], 4)
    H, W = crop.shape
    k = 1000 / max(W, H)
    min_area = max(10, 2e-5 * W * H)

    def units(p):
        return np.column_stack(((p[:, 0] - W / 2) * k, (p[:, 1] - H / 2) * k))

    def tr_zone(z):
        f = np.pad(field_of(crop == z, sharp), 2, constant_values=1.0)
        return trace(f, lambda p: units(p - 2), sharp, min_area)

    ink = tr_zone(1)
    out = {"kind": "stamp", "w": round(W * k, 1), "h": round(H * k, 1)}
    if zones == 1:
        out.update(ink=ink["ink"], z=ink["z"])  # line art: enclosed areas fill automatically
    else:
        out.update(ink=ink["ink"], z=[0] * len(ink["ink"]),
                   fx=[[zone - 1, tr_zone(zone)["ink"]] for zone in (2, 3) if (crop == zone).any()])
    return out


def trace_tile(label, zones, sharp):
    """The image is one repeat. Trace with wrapped margins so neighbouring copies meet exactly."""
    h, w = label.shape
    m = 24
    k = 1000 / w
    min_area = max(10, 2e-5 * w * h)
    ext = np.take(np.take(label, np.arange(-2 * m, h + 2 * m), axis=0, mode="wrap"), np.arange(-2 * m, w + 2 * m), axis=1, mode="wrap")

    def tr_zone(z):
        f = field_of(ext == z, sharp)[m:-m, m:-m]
        f = np.pad(f, 2, constant_values=1.0)
        off = m + 2
        return trace(f, lambda p: np.column_stack(((p[:, 0] - off - w / 2) * k, (p[:, 1] - off - h / 2) * k)), sharp, min_area)

    ink = tr_zone(1)
    H = round(1000 * h / w, 3)
    out = {"kind": "cell", "w": 1000, "h": H, "period": 1000, "periodY": H}
    if zones == 1:
        out.update(ink=ink["ink"], z=ink["z"])
    else:
        out.update(ink=ink["ink"], z=[0] * len(ink["ink"]),
                   fx=[[zone - 1, tr_zone(zone)["ink"]] for zone in (2, 3) if (label == zone).any()])
    # How much the artwork itself changes across its own edges. High values mean the
    # drawing was not made as a repeat, so the pattern will show a break there.
    mismatch = float(((label[:, 0] != label[:, -1]).mean() + (label[0] != label[-1]).mean()) / 2)
    return out, mismatch


def svg_thumb(m):
    w, h = m["w"], m["h"]
    def d(contours):
        return "".join("M" + "L".join(f"{c[i]:.1f} {c[i + 1]:.1f}" for i in range(0, len(c), 2)) + "Z" for c in contours)
    parts = []
    auto = {1: [], 2: []}
    for c, z in zip(m["ink"], m["z"]):
        if z in auto:
            auto[z].append(c)
    for zone in (1, 2):
        extra = [c for zz, cs in m.get("fx", []) if zz == zone for c in cs]
        if auto[zone] or extra:
            rule = "evenodd" if extra else "nonzero"
            parts.append(f'<path fill="{THUMB[zone]}" fill-rule="{rule}" d="{d(auto[zone] + extra)}"/>')
    parts.append(f'<path fill="{THUMB["ink"]}" fill-rule="evenodd" d="{d(m["ink"])}"/>')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{-w / 2:.1f} {-h / 2:.1f} {w:.1f} {h:.1f}">'
            + "".join(parts) + "</svg>")


# ---- Entry points -----------------------------------------------------------------

def import_artwork(data, name, mode="motif", colours="auto", sharp=False):
    t0 = time.time()
    if mode not in ("motif", "tile") or colours not in ("auto", "1", "2", "3"):
        raise ValueError("Bad import options.")
    name = re.sub(r"\s+", " ", str(name or "")).strip()[:60] or "My artwork"
    rgb, alpha = load(data, sharp)
    if mode == "tile":
        alpha = np.ones_like(alpha)  # a repeat has no transparent surround
    label, zones, found = segment(rgb, alpha, colours, whole=mode == "tile")
    mismatch = None
    if mode == "tile":
        m, mismatch = trace_tile(label, zones, sharp)
    else:
        m = trace_motif(label, zones, sharp)
    if not m["ink"] and not any(cs for _, cs in m.get("fx", [])):
        raise ValueError("Tracing found no shapes. Try fewer colours or a cleaner image.")
    slug = re.sub(r"[^a-z0-9]+", "_", name.lower()).strip("_")[:30] or "art"
    mid = f"u_{slug}_{secrets.token_hex(3)}"
    m.update(id=mid, geom=bool(sharp), sym=0)
    for sub in ("motifs", "svg", "crops"):
        os.makedirs(os.path.join(DATA, sub), exist_ok=True)
    with open(os.path.join(DATA, "motifs", mid + ".json"), "w") as f:
        json.dump(m, f, separators=(",", ":"))
    with open(os.path.join(DATA, "svg", mid + ".svg"), "w") as f:
        f.write(svg_thumb(m))
    thumb = Image.fromarray((rgb * 255).astype(np.uint8))
    thumb.thumbnail((480, 480))
    thumb.save(os.path.join(DATA, "crops", mid + ".jpg"), quality=88)
    points = sum(len(c) // 2 for c in m["ink"]) + sum(len(c) // 2 for _, cs in m.get("fx", []) for c in cs)
    entry = {"id": mid, "page": 0, "family": "My artwork", "kind": m["kind"], "w": m["w"], "h": m["h"],
             "flags": [], "sym": 0, "points": points, "name": name, "user": True}
    items = read_user()
    items.insert(0, entry)
    write_user(items)
    return {"entry": entry, "zones": zones, "colours": found, "mismatch": mismatch, "ms": round((time.time() - t0) * 1000)}


def remove_artwork(mid):
    if not re.match(r"^u_[a-z0-9_]{1,60}$", mid):
        raise ValueError("Only imported artwork can be removed.")
    items = [e for e in read_user() if e["id"] != mid]
    write_user(items)
    for sub, ext in (("motifs", ".json"), ("svg", ".svg"), ("crops", ".jpg")):
        p = os.path.join(DATA, sub, mid + ext)
        if os.path.exists(p):
            os.remove(p)
