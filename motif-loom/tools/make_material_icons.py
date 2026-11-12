"""Light the raw swatches from make_material_icons.mjs and write app/icons/<preset>.png.

    python -I tools/make_material_icons.py
"""
import json
import os
import shutil

import numpy as np
from PIL import Image

here = os.path.dirname(os.path.abspath(__file__))
raw = os.path.join(here, ".icon_raw")
dest = os.path.join(here, "..", "app", "icons")
os.makedirs(dest, exist_ok=True)
SIZE = 112
index = json.load(open(os.path.join(raw, "index.json")))

L = np.array([-0.5, -0.55, 0.67]); L /= np.linalg.norm(L)  # light from the upper left
H = L + np.array([0, 0, 1.0]); H /= np.linalg.norm(H)
for key, info in index.items():
    n = info["n"]
    load = lambda ext: np.frombuffer(open(os.path.join(raw, f"{key}.{ext}"), "rb").read(), np.uint8).reshape(n, n, 4).astype(np.float32) / 255
    alb, nrm, orm = load("alb"), load("nrm"), load("orm")
    N = nrm[..., :3] * 2 - 1  # y points down the image, as stored
    N[..., 1] *= -1           # to y up, to match the light
    N /= np.linalg.norm(N, axis=2, keepdims=True) + 1e-6
    lin = alb[..., :3] ** 2.2
    diff = np.clip((N * L).sum(2), 0, 1)[..., None]
    rough, metal, ao = orm[..., 1:2], orm[..., 2:3], orm[..., 0:1]
    spec = np.clip((N * H).sum(2), 0, 1)[..., None] ** (4 + 120 * (1 - rough) ** 2) * (1 - rough) * 1.4
    f0 = 0.04 * (1 - metal) + lin * metal
    col = (lin * (1 - metal) * (0.25 + 0.95 * diff) + f0 * (0.35 + spec * 2.5) + lin * metal * 0.25) * ao
    col = np.clip(col, 0, 1) ** (1 / 2.2)
    a = alb[..., 3:4]
    col = col * a + np.array([0.09, 0.08, 0.07]) * (1 - a)  # lace over a dark backing
    # One whole motif: the top-left cell of the 2 x 2 repeat.
    h = n // 2
    crop = (col[:h, :h] * 255 + 0.5).astype(np.uint8)
    Image.fromarray(crop).resize((SIZE, SIZE), Image.LANCZOS).save(os.path.join(dest, f"{key}.png"), optimize=True)
shutil.rmtree(raw)
print(f"wrote {len(index)} icons to app/icons")
