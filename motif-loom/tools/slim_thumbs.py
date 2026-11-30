"""Move the library thumbnails the server can draw from the motifs into data/_svg_unused/.

    python -I tools/slim_thumbs.py

serve.py draws a motif's thumbnail from data/motifs/<id>.json whenever data/svg/<id>.svg is
missing, so those files are a second copy of every motif. Picture thumbnails (plate pieces) and
any without a motif file stay. Nothing is deleted: check the library, then delete the folder.
"""
import os
import shutil

DATA = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data")
src, dst = os.path.join(DATA, "svg"), os.path.join(DATA, "_svg_unused")
os.makedirs(dst, exist_ok=True)
moved = kept = size = 0
for f in os.listdir(src):
    p = os.path.join(src, f)
    if not f.endswith(".svg") or not os.path.exists(os.path.join(DATA, "motifs", f[:-4] + ".json")):
        kept += 1
        continue
    with open(p, encoding="utf-8") as fh:
        if "<image" in fh.read(4000):
            kept += 1
            continue
    size += os.path.getsize(p)
    shutil.move(p, os.path.join(dst, f))
    moved += 1
print(f"moved {moved} thumbnails ({size / 1e6:.0f} MB) to data/_svg_unused, kept {kept}")
