"""Rug pieces from the vector Chinese Ornament plates -> the Studio library.

    python -I publish_rug_pieces.py --src "H:/Codex/output/chinese-ornament-svg"

The plates are whole-page SVG tracings (plate-01.svg ... plate-99.svg). Each piece below is cut
from its plate by shape and given its place on a rug:

    centre  round medallions, the star, the lobed cartouches and whole rug plates (Centre on a
            round rug, Medallion on a rectangular one)
    ring    border strips (a Ring on a round rug, a Border on a rectangular one); only pieces in
            which a repeat is found are kept, so every border closes seamlessly

    whole   plates that are a whole rug, or a field to make one of, kept exactly as they are
            (the SVG itself, in its own colours): the rug's Whole rug layer

Plate medallions (PLATE_MEDALLIONS) are kept as they are too, cut from the plate with their own
colours, as a Centre (Medallion) that is not recoloured.

Each other piece is rendered from its SVG, reduced to the plate's ground, ink and two fills and traced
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

# Whole plates, kept as they are: the round and lobed rugs, the rectangular rug, and plates whose
# field and ends make a rug.
WHOLE = [6, 18, 19, 58, 66, 85, 56, 76, 81, 82]
# Medallions kept in the plate's own colours (cut from the plate; outside the shape is clear).
PLATE_MEDALLIONS = [
    (21, sq(0.535, 0.705, 0.72, disc=True)), (28, sq(0.5, 0.29, 1.0, disc=True)),
    (59, sq(0.5, 0.43, 0.75, disc=True)), (61, sq(0.5, 0.468, 0.74, disc=True)),
    (71, sq(0.5, 0.5, 0.98, disc=True)), (87, (0, 0.32, 1, 1)), (90, (0, 0, 1, 0.31)),
]

KIND_FOR = {"centre": "stamp", "corner": "stamp", "ring": "band"}
WORD = {"centre": "Medallion", "corner": "Corner", "ring": "Border", "whole": "Whole Rug", "plate": "Plate Medallion"}


def render(path, box, longest=1000, keep_alpha=False):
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
    if keep_alpha:
        out = a.astype(np.uint8)
        if disc:
            h, w = out.shape[:2]
            yy, xx = np.mgrid[:h, :w]
            out[np.hypot(xx + 0.5 - w / 2, yy + 0.5 - h / 2) > 0.495 * min(w, h), 3] = 0
        return out, (x0, y0, x1, y1)
    al = a[..., 3:] / 255
    rgb = (a[..., :3] * al + 255 * (1 - al)).astype(np.uint8)
    if disc:
        h, w = rgb.shape[:2]
        yy, xx = np.mgrid[:h, :w]
        rgb[np.hypot(xx + 0.5 - w / 2, yy + 0.5 - h / 2) > 0.495 * min(w, h)] = 255
    return rgb, (x0, y0, x1, y1)


def thumb_svg(rgba, w, h):
    """A light library thumbnail: a small picture of the piece inside an SVG."""
    import base64
    import io
    im = Image.fromarray(rgba, "RGBA")
    im.thumbnail((320, 320))
    buf = io.BytesIO()
    im.save(buf, "WEBP", quality=80)
    b = base64.b64encode(buf.getvalue()).decode()
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{-w / 2:.1f} {-h / 2:.1f} {w:.1f} {h:.1f}">'
            f'<image href="data:image/webp;base64,{b}" x="{-w / 2:.1f}" y="{-h / 2:.1f}" width="{w:.1f}" height="{h:.1f}"/></svg>')


def as_is(src, plate, box):
    """A plate (box None) or a cut of one, kept in its own colours: (motif without id, picture
    file contents and extension, RGBA preview)."""
    path = os.path.join(src, f"plate-{plate:02d}.svg")
    rgba, _ = render(path, box or (0, 0, 1, 1), 1400, keep_alpha=True)
    ph, pw = rgba.shape[:2]
    k = 1000 / max(pw, ph)
    motif = {"kind": "stamp", "w": round(pw * k, 1), "h": round(ph * k, 1), "geom": True, "ink": [], "z": [],
             "colours": {}}
    if box is None:
        data, ext = open(path, "rb").read(), ".svg"  # the SVG exactly as it is
    else:
        import io
        buf = io.BytesIO()
        Image.fromarray(rgba, "RGBA").save(buf, "WEBP", quality=92)
        data, ext = buf.getvalue(), ".webp"
    return motif, data, ext, rgba


def colours_of(rgba):
    """The plate's ground and three strongest colours, for the colour set it suggests."""
    a = rgba.reshape(-1, 4)
    a = a[a[:, 3] > 200, :3]
    if not len(a):
        return {}
    q = (a // 24).astype(int)
    keys, counts = np.unique(q[:, 0] * 10000 + q[:, 1] * 100 + q[:, 2], return_counts=True)
    top = keys[np.argsort(-counts)][:4]
    hexes = ["#%02x%02x%02x" % tuple(int(v) * 24 + 12 for v in (t // 10000, t // 100 % 100, t % 100)) for t in top]
    hexes += [hexes[-1]] * (4 - len(hexes))
    return dict(zip(("ground", "ink", "f1", "f2"), hexes))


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
    # Whole plates and plate medallions, kept as they are.
    os.makedirs(os.path.join(DATA, "plates"), exist_ok=True)
    for role, plate, box in [("whole", p, None) for p in WHOLE] + [("plate", p, b) for p, b in PLATE_MEDALLIONS]:
        motif, data, ext, rgba = as_is(a.src, plate, box)
        mid = f"cs_{'w' if role == 'whole' else 'm'}{plate:02d}"
        live.add(mid)
        pic = f"/data/plates/{mid}{ext}"
        motif = {"id": mid, **motif, "pic": pic, "colours": colours_of(rgba)}
        for old_ext in (".svg", ".webp"):
            q = os.path.join(DATA, "plates", mid + old_ext)
            if old_ext != ext and os.path.exists(q):
                os.remove(q)
        with open(os.path.join(DATA, "plates", mid + ext), "wb") as f:
            f.write(data)
        with open(os.path.join(DATA, "motifs", mid + ".json"), "w") as f:
            json.dump(motif, f, separators=(",", ":"))
        with open(os.path.join(DATA, "svg", mid + ".svg"), "w") as f:
            f.write(thumb_svg(rgba, motif["w"], motif["h"]))
        crop = Image.fromarray(rgba, "RGBA")
        crop.thumbnail((360, 360))
        flat = Image.new("RGB", crop.size, "white")
        flat.paste(crop, mask=crop.split()[3])
        flat.save(os.path.join(DATA, "crops", mid + ".jpg"), quality=82)
        rug = "whole" if role == "whole" else "centre"
        cands.append({"id": mid, "page": plate, "family": FAMILY, "kind": "stamp", "w": motif["w"], "h": motif["h"],
                      "flags": [], "sym": 0, "points": 0, "book": BOOK, "rug": rug, "asIs": True})
        count[role] = count.get(role, 0) + 1
        nm = f"Chinese {WORD[role]} {count[role]}"
        old.discard(mid)
        prev = review.get(mid)
        if prev and prev.get("status") != prev.get("auto"):
            prev["name"] = nm
            continue
        review[mid] = {"status": "approved", "name": nm, "auto": "approved"}
        print(mid, role, ext, len(data) // 1024, "KB", flush=True)
    for f in glob.glob(os.path.join(DATA, "plates", "cs_*")):
        if os.path.splitext(os.path.basename(f))[0] not in live:
            os.remove(f)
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
