"""Rug pieces from the vector Chinese Ornament plates -> the Studio library.

    python -I publish_rug_pieces.py --src "H:/Codex/output/chinese-ornament-svg"

The plates are whole-page SVG tracings (plate-01.svg ... plate-99.svg). Each piece below is cut
from its plate by shape and given its place on a rug:

    centre  round medallions, the star, the lobed cartouches and whole rug plates (Centre on a
            round rug, Medallion on a rectangular one)
    ring    border strips (a Ring on a round rug, a Border on a rectangular one); only pieces in
            which a repeat is found are kept, so every border closes seamlessly

Each piece is rendered from its SVG, reduced to the plate's ground, ink and two fills and traced
with ingest_books's clean-line tracer. Writes data/motifs/cs_*.json, data/svg/cs_*.svg,
data/crops/cs_*.jpg and their entries in data/candidates.json (with a "rug" role) and
data/review.json. Re-running replaces the earlier pieces but keeps decisions made in Review.
"""
import argparse
import glob
import json
import os
import re
import sys

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "data")
sys.path.insert(0, HERE)
import ingest_books as ib  # noqa: E402
from publish_books import points, svg_of  # noqa: E402

BOOK = "Examples of Chinese Ornament (Owen Jones, 1867)"
FAMILY = "Chinese Rug Pieces"


def sq(cx, cy, side, disc=False):
    """A square box centred at (cx, cy), as fractions of the plate, side a fraction of its width.
    Resolved against the plate's proportions when the plate is read. disc: keep only the circle
    inside the square (a round medallion without the plate round it)."""
    return ("sq", cx, cy, side, disc)


# (plate, role, box). A box is (x0, y0, x1, y1) as fractions of the plate, or sq(...).
PIECES = [
    # Medallions
    (6, "centre", sq(0.5, 0.5, 1.0, disc=True)),
    (18, "centre", (0, 0, 1, 1)),
    (19, "centre", (0, 0, 1, 1)),
    (21, "centre", sq(0.535, 0.705, 0.72, disc=True)),
    (26, "centre", sq(0.5, 0.54, 0.6, disc=True)),
    (28, "centre", sq(0.5, 0.29, 1.0, disc=True)),
    (59, "centre", sq(0.5, 0.43, 0.75, disc=True)),
    (61, "centre", sq(0.5, 0.468, 0.74, disc=True)),
    (66, "centre", sq(0.5, 0.5, 1.0, disc=True)),
    (71, "centre", sq(0.5, 0.5, 0.98, disc=True)),
    (85, "centre", (0, 0, 1, 1)),
    (87, "centre", (0, 0.32, 1, 1)),
    (90, "centre", (0, 0, 1, 0.31)),
    # Borders (a plate of stacked borders is cut into its strips)
    (2, "ring", (0.855, 0, 1, 1)),
    (20, "ring", (0, 0, 0.5, 1)),
    (20, "ring", (0.5, 0, 1, 1)),
    (26, "ring", (0, 0, 1, 0.33)),
    (26, "ring", (0, 0.8, 1, 1)),
    (42, "ring", (0, 0.40, 1, 0.44)),
    (42, "ring", (0, 0.45, 1, 0.58)),
    (57, "ring", (0, 0, 1, 0.12)),
    (57, "ring", (0, 0.58, 1, 0.76)),
    (59, "ring", (0, 0, 1, 0.1)),
    (62, "ring", (0, 0, 1, 1)),
    (63, "ring", (0, 0.32, 1, 0.44)),
    (63, "ring", (0, 0.86, 1, 0.98)),
    (65, "ring", (0, 0, 1, 0.1)),
    (67, "ring", (0, 0, 1, 0.06)),
    (67, "ring", (0, 0.07, 1, 0.30)),
    (67, "ring", (0, 0.30, 1, 0.37)),
    (67, "ring", (0, 0.37, 1, 0.44)),
    (67, "ring", (0, 0.86, 1, 1)),
    (71, "ring", (0, 0, 1, 0.14)),
    (71, "ring", (0, 0.86, 1, 1)),
    (73, "ring", (0, 0, 1, 0.35)),
    (73, "ring", (0, 0.36, 1, 0.42)),
    (84, "ring", (0, 0, 1, 0.34)),
    (87, "ring", (0, 0, 1, 0.31)),
    (96, "ring", (0, 0, 0.13, 1)),
    (96, "ring", (0.78, 0, 1, 1)),
    (98, "ring", (0, 0, 0.3, 1)),
]

KIND_FOR = {"centre": "stamp", "corner": "stamp", "ring": "band"}
WORD = {"centre": "Medallion", "corner": "Corner", "ring": "Border"}


def render(path, box, longest=1000):
    """The piece's box of the plate, rendered on white (the plates' paper is transparent)."""
    import pymupdf
    pg = pymupdf.open(path)[0]
    W, H = pg.rect.width, pg.rect.height
    disc = False
    if box[0] == "sq":
        _, cx, cy, side, disc = box
        s = side * W
        x0, y0, x1, y1 = cx * W - s / 2, cy * H - s / 2, cx * W + s / 2, cy * H + s / 2
    else:
        x0, y0, x1, y1 = box[0] * W, box[1] * H, box[2] * W, box[3] * H
    x0, y0, x1, y1 = max(0, x0), max(0, y0), min(W, x1), min(H, y1)
    z = longest / max(x1 - x0, y1 - y0)
    pix = pg.get_pixmap(matrix=pymupdf.Matrix(z, z), clip=pymupdf.Rect(x0, y0, x1, y1), alpha=True)
    a = np.frombuffer(pix.samples, np.uint8).reshape(pix.height, pix.width, 4).astype(float)
    al = a[..., 3:] / 255
    rgb = (a[..., :3] * al + 255 * (1 - al)).astype(np.uint8)
    if disc:
        h, w = rgb.shape[:2]
        yy, xx = np.mgrid[:h, :w]
        rgb[np.hypot(xx + 0.5 - w / 2, yy + 0.5 - h / 2) > 0.495 * min(w, h)] = 255
    return rgb, (x0, y0, x1, y1)


def stamp_of(rgb):
    """The whole piece as one motif: no repeat is looked for."""
    keep = ib.periods
    ib.periods = lambda sm: (None, None)
    try:
        return ib.process_sm(ib.soften(rgb))
    finally:
        ib.periods = keep


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", required=True)
    a = ap.parse_args()
    cpath = os.path.join(DATA, "candidates.json")
    cands = [c for c in json.load(open(cpath)) if not c["id"].startswith("cs_")]
    rpath = os.path.join(DATA, "review.json")
    review = json.load(open(rpath))
    old = {k for k in review if k.startswith("cs_")}
    count, per_plate, live = {}, {}, set()
    for plate, role, box in PIECES:
        path = os.path.join(a.src, f"plate-{plate:02d}.svg")
        rgb, px = render(path, box, 900 if role == "ring" else 1000)
        items = stamp_of(rgb) if role != "ring" else [it for it in ib.process_panel(rgb) if it["kind"] == "band"]
        for it in items:
            if points(it) > 60000:
                print("  too detailed, skipped:", plate, role, points(it))
                continue
            k = per_plate.get(plate, 0)
            per_plate[plate] = k + 1
            mid = f"cs_{plate:03d}_{k:02d}"
            live.add(mid)
            motif = {"id": mid, "kind": it["kind"], "w": it["w"], "h": it["h"], "geom": it["geom"],
                     "ink": it["ink"], "z": it["z"], "colours": it["colours"]}
            for key in ("fx", "period", "periodY"):
                if key in it:
                    motif[key] = it[key]
            with open(os.path.join(DATA, "motifs", mid + ".json"), "w") as f:
                json.dump(motif, f, separators=(",", ":"))
            with open(os.path.join(DATA, "svg", mid + ".svg"), "w") as f:
                f.write(svg_of(it))
            crop = Image.fromarray(rgb)
            crop.thumbnail((360, 360))
            crop.save(os.path.join(DATA, "crops", mid + ".jpg"), quality=82)
            cands.append({"id": mid, "page": plate, "family": FAMILY, "kind": it["kind"], "w": it["w"], "h": it["h"],
                          "flags": [], "sym": 0, "points": points(it), "book": BOOK, "rug": role})
            count[role] = count.get(role, 0) + 1
            nm = f"Chinese Rug {WORD[role]} {count[role]}"
            old.discard(mid)
            prev = review.get(mid)
            if prev and prev.get("status") != prev.get("auto"):
                prev["name"] = nm
                continue  # a decision made in Review stands
            review[mid] = {"status": "approved", "name": nm, "auto": "approved"}
            print(mid, role, it["kind"], "points", points(it), "edge", it["edge"], "resid", it["resid"], flush=True)
    for k in old:
        review.pop(k, None)
    for sub, ext in (("motifs", ".json"), ("svg", ".svg"), ("crops", ".jpg")):
        for f in glob.glob(os.path.join(DATA, sub, "cs_*" + ext)):
            if os.path.basename(f)[: -len(ext)] not in live:
                os.remove(f)
    with open(cpath, "w") as f:
        json.dump(cands, f, separators=(",", ":"))
    with open(rpath, "w") as f:
        json.dump(review, f, indent=1)
    print(count)


if __name__ == "__main__":
    main()
