"""Book extractions -> the Studio library.

    python -I publish_books.py --work "H:/Pattern Maker/book_work"

Reads the items_<page>.json files that ingest_books.py wrote for each book, and for every item
writes data/motifs/<id>.json and data/svg/<id>.svg, adds it to data/candidates.json under its
style family, and names it. Clean items are approved straight into the library; doubtful ones
(hatched shading, photographs, weak repeats) are left pending for the Review tab. Re-running
replaces the earlier book items but keeps any decision made in Review.
"""
import argparse
import glob
import json
import os
import re
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "data")
sys.path.insert(0, HERE)

# The Grammar of Ornament: the chapter each plate belongs to, by the PDF page its chapter's
# plates start on (a plate takes the style of the last start at or before it).
GRAMMAR_STYLES = [
    (0, "Savage Tribes"), (33, "Egyptian"), (56, "Assyrian & Persian"), (66, "Greek"),
    (90, "Pompeian"), (100, "Roman"), (110, "Byzantine"), (124, "Arabian"), (140, "Turkish"),
    (150, "Moresque"), (174, "Persian"), (190, "Indian"), (210, "Hindoo"), (220, "Chinese"),
    (232, "Celtic"), (246, "Medieval"), (260, "Stained Glass"), (263, "Medieval"),
    (265, "Illuminated Manuscripts"), (274, "Renaissance"), (312, "Elizabethan"),
    (326, "Italian"), (350, "Leaves & Flowers"),
]

BOOKS = {
    "grammar": {"title": "The Grammar of Ornament (Owen Jones, 1856)", "prefix": "gj",
                "family": lambda p: next(s for start, s in reversed(GRAMMAR_STYLES) if p >= start),
                "skip": set(range(0, 20))},
    "day": {"title": "Nature in Ornament (Lewis F. Day, 1892)", "prefix": "ld",
            "family": lambda p: "Nature in Ornament", "mono": True, "skip": {0, 1, 2, 3, 521, 522, 523}},
    "chinese": {"title": "Examples of Chinese Ornament (Owen Jones, 1867)", "prefix": "cj",
                "family": lambda p: "Chinese", "skip": set()},
}

KIND_WORD = {"cell": "Pattern", "band": "Border", "stamp": "Motif"}


def points(item):
    n = sum(len(c) // 2 for c in item["ink"])
    for _, cs in item.get("fx", []):
        n += sum(len(c) // 2 for c in cs)
    return n


def svg_of(item):
    """The item in its plate's colours, on its ground, so the library shows the original."""
    w, h = item["w"], item["h"]
    x0, y0 = -w / 2, -h / 2
    c = item["colours"]
    parts = [f'<rect x="{x0:.1f}" y="{y0:.1f}" width="{w:.1f}" height="{h:.1f}" fill="{c["ground"]}"/>']
    layers = [(c.get("f1" if z == 1 else "f2", "#888888"), cs) for z, cs in item.get("fx", [])]
    layers.append((c.get("ink", "#1b1612"), item["ink"]))
    for colour, contours in layers:
        d = "".join("M" + "L".join(f"{ct[i]:.1f} {ct[i + 1]:.1f}" for i in range(0, len(ct), 2)) + "Z" for ct in contours)
        if d:
            parts.append(f'<path fill="{colour}" fill-rule="evenodd" d="{d}"/>')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x0:.1f} {y0:.1f} {w:.1f} {h:.1f}">'
            + "".join(parts) + "</svg>")


def coverage(item):
    """Share of the item drawn in ink and in the two fills, from a small rendering."""
    import ingest_books as ib
    a = np.asarray(ib.raster(item, size=140, reps=1)).reshape(-1, 3)
    hexrgb = lambda h: np.array([int(h[k:k + 2], 16) for k in (1, 3, 5)])
    c = item["colours"]
    share = lambda key: float((np.abs(a - hexrgb(c[key])).sum(1) < 6).mean()) if key in c else 0.0
    return share("ink"), share("f1") + share("f2")


def specks(item):
    """How many outlines are mere specks (under 2.5% of the item's size across)."""
    lim = 0.025 * max(item["w"], item["h"])
    n = 0
    for cs in [item["ink"]] + [c for _, c in item.get("fx", [])]:
        for c in cs:
            xs, ys = c[0::2], c[1::2]
            n += max(max(xs) - min(xs), max(ys) - min(ys)) < lim
    return n


def clean_enough(item, limits, mono):
    """Approve straight into the library, or leave for Review."""
    if item["resid"] > limits["resid"] or item["edge"] > limits["edge"]:
        return False  # hatching, photographic texture, print noise
    if item["edge"] < 0.02:
        return False  # next to nothing drawn: a plain strip or a blank
    if item["kind"] in ("cell", "band") and item.get("conf", 0) < 0.55:
        return False  # a weak repeat
    if points(item) > 30000:
        return False
    if specks(item) > 40:
        return False  # print grain and stipple traced as islands
    import ingest_books as ib
    lab = lambda h: ib.to_lab(np.array([[[int(h[k:k + 2], 16) for k in (1, 3, 5)]]], float))[0, 0]
    c = item["colours"]
    if np.linalg.norm(lab(c["ink"]) - lab(c["ground"])) < 25:
        return False  # faint: a washed-out photograph, or two near shades
    ink, fills = coverage(item)
    if not 0.1 <= ink + fills <= 0.94:
        return False
    if mono and fills > 0.08:
        return False  # grey tones in a black-and-white book: a photograph of a carving
    return True


class Pages:
    """Page images of a book's source (a PDF or a folder of scans), small, for the Review crops."""

    def __init__(self, src):
        self.src, self.cache = src, {}
        if os.path.isdir(src):
            self.files = sorted(f for f in os.listdir(src) if f.lower().endswith((".jpg", ".jpeg", ".png")))
        else:
            import pymupdf
            self.doc = pymupdf.open(src)

    def crop(self, page, box, size=360):
        from PIL import Image
        Image.MAX_IMAGE_PIXELS = None
        if page not in self.cache:
            self.cache.clear()
            if os.path.isdir(self.src):
                im = Image.open(os.path.join(self.src, self.files[page]))
                w0 = im.width
                im.draft("RGB", (im.width // 4, im.height // 4))  # JPEG decodes small, fast
                im = im.convert("RGB")
                scale = im.width / w0
            else:
                import pymupdf
                pg = self.doc[page]
                full = max((i[2] for i in pg.get_images()), default=int(pg.rect.width * 300 / 72))
                scale = 0.25  # a quarter of the size the pattern was traced at
                z = full * scale / pg.rect.width
                pix = pg.get_pixmap(matrix=pymupdf.Matrix(z, z))
                im = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
            self.cache[page] = (im, scale)
        im, scale = self.cache[page]
        x0, y0, x1, y1 = box
        c = im.crop((int(x0 * scale), int(y0 * scale), int(x1 * scale), int(y1 * scale)))
        c.thumbnail((size, size))
        return c


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--work", required=True)
    for b in BOOKS:
        ap.add_argument("--" + b, help=f"source of {b} (PDF or folder), for the Review crops")
    a = ap.parse_args()
    # Keep everything but this script's own items (the rug pieces have their own script).
    cands = [c for c in json.load(open(os.path.join(DATA, "candidates.json"))) if not re.match(r"^(gj|ld|cj)_", c["id"])]
    review_path = os.path.join(DATA, "review.json")
    review = json.load(open(review_path))
    old = {k for k in review if re.match(r"^(gj|ld|cj)_", k)}
    count = {}
    added = approved = 0
    for book, cfg in BOOKS.items():
        files = glob.glob(os.path.join(a.work, book, "items_*.json"))
        pages = sorted(int(re.search(r"items_(\d+)", f).group(1)) for f in files)
        allitems = []
        for p in pages:
            if p in cfg["skip"]:
                continue
            for k, it in enumerate(json.load(open(os.path.join(a.work, book, f"items_{p}.json")))):
                allitems.append((p, k, it))
        if not allitems:
            continue
        # Each book is printed differently (flat litho colour, engraved line, painted plates), so
        # judge cleanliness against the book's own spread: only its cleaner half can go straight in.
        res = np.array([it["resid"] for _, _, it in allitems])
        edg = np.array([it["edge"] for _, _, it in allitems])
        limits = {"resid": float(np.percentile(res, 55)), "edge": float(np.percentile(edg, 85))}
        print(book, len(allitems), "items; limits", {k: round(v, 2) for k, v in limits.items()})
        src = getattr(a, book, None)
        pages = Pages(src) if src else None
        for p, k, it in allitems:
            mid = f"{cfg['prefix']}_{p:03d}_{k:02d}"
            crop = os.path.join(DATA, "crops", mid + ".jpg")
            if pages:
                pages.crop(p, it["src"]).save(crop, quality=82)
            fam = cfg["family"](p)
            motif = {"id": mid, "kind": it["kind"], "w": it["w"], "h": it["h"], "geom": it["geom"],
                     "ink": it["ink"], "z": it["z"], "colours": it["colours"]}
            for key in ("fx", "period", "periodY"):
                if key in it:
                    motif[key] = it[key]
            with open(os.path.join(DATA, "motifs", mid + ".json"), "w") as f:
                json.dump(motif, f, separators=(",", ":"))
            with open(os.path.join(DATA, "svg", mid + ".svg"), "w") as f:
                f.write(svg_of(it))
            cands.append({"id": mid, "page": p, "family": fam, "kind": it["kind"], "w": it["w"], "h": it["h"],
                          "flags": [], "sym": 0, "points": points(it), "book": cfg["title"]})
            added += 1
            key = (fam, it["kind"])
            count[key] = count.get(key, 0) + 1
            nm = f"{fam} {KIND_WORD[it['kind']]} {count[key]}"
            old.discard(mid)
            prev = review.get(mid)
            if prev and prev.get("status") != prev.get("auto"):
                review[mid].setdefault("name", nm)
                approved += prev.get("status") == "approved"
                continue  # a decision made in Review stands
            if clean_enough(it, limits, cfg.get("mono")):
                review[mid] = {"status": "approved", "name": nm, "auto": "approved"}
                approved += 1
            else:
                review[mid] = {"status": "pending", "name": nm, "auto": "pending"}
    for k in old:  # items a re-run no longer produces
        review.pop(k, None)
    live = {c["id"] for c in cands if c.get("book")}
    for sub, ext in (("motifs", ".json"), ("svg", ".svg"), ("crops", ".jpg")):
        for f in glob.glob(os.path.join(DATA, sub, "*" + ext)):
            mid = os.path.basename(f)[: -len(ext)]
            if re.match(r"^(gj|ld|cj)_\d{3}_\d{2}$", mid) and mid not in live:
                os.remove(f)
    with open(os.path.join(DATA, "candidates.json"), "w") as f:
        json.dump(cands, f, separators=(",", ":"))
    with open(review_path, "w") as f:
        json.dump(review, f, indent=1)
    print(added, "book items,", approved, "approved,", added - approved, "for review")


if __name__ == "__main__":
    main()
