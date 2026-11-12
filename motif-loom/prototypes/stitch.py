"""Prototype: turn a Motif Loom colour mask into embroidered cloth.

    python -I prototypes/stitch.py <folder with mask.png and palette.json>

Writes, per style (satin, cross): BaseColor, Normal (DirectX), Height, Roughness,
AO, a lit preview, and a comparison board. Everything is computed with wrap-around
maths and integer frequencies, so the maps stay seamless.
"""
import json
import os
import sys

import numpy as np
from PIL import Image

TAU = 2 * np.pi


def load(folder):
    m = np.asarray(Image.open(os.path.join(folder, "mask.png")).convert("RGB"), np.float32) / 255
    with open(os.path.join(folder, "palette.json")) as f:
        pal = [np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255 for h in json.load(f)]
    return m, pal


def blur(a, s):
    n = a.shape[0]
    f = np.fft.fftfreq(n)
    g = np.exp(-2 * (np.pi * s) ** 2 * (f[:, None] ** 2 + f[None] ** 2))
    return np.fft.ifft2(np.fft.fft2(a) * g).real.astype(np.float32)


def grad(a):
    return (np.roll(a, -1, 1) - np.roll(a, 1, 1)) / 2, (np.roll(a, -1, 0) - np.roll(a, 1, 0)) / 2


def noise(n, scale, seed):
    r = np.random.default_rng(seed).standard_normal((n, n)).astype(np.float32)
    b = blur(r, scale)
    return (b - b.mean()) / (b.std() + 1e-6)


def ridge(phase, sharp=0.55):
    """Rounded thread profile: 1 on the crown of each thread, 0 in the groove."""
    return np.abs(np.sin(np.pi * phase)) ** sharp


def linen(n, threads):
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    u, v = x * threads / n, y * threads / n
    fu, fv = u % 1, v % 1
    over = ((np.floor(u) + np.floor(v)) % 2) == 0
    warp = np.sin(np.pi * fu) ** 0.7 * (0.55 + 0.45 * np.sin(np.pi * fv))
    weft = np.sin(np.pi * fv) ** 0.7 * (0.55 + 0.45 * np.sin(np.pi * fu))
    h = np.where(over, warp, weft)
    dx = np.where(over, 0.0, 1.0)  # thread direction: warp runs vertically, weft horizontally
    return h.astype(np.float32), dx.astype(np.float32), (1 - dx).astype(np.float32)


def satin(mask, pal, n):
    ink, f1, f2 = mask[..., 0], mask[..., 1], mask[..., 2]
    ground = np.clip(1 - ink - f1 - f2, 0, 1)
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)

    # Fills: tatami stitch. Threads run along one diagonal; stitch ends are staggered
    # row to row (offset steps of 3/7) so they read as a woven surface, not stripes.
    def tatami(sign, k=245, k2=36):
        across = k * (x + sign * y) / n
        along = k2 * (x - sign * y) / n
        row = np.floor(across)
        stagger = ((row * 3) % 7) / 7
        breaks = np.abs(((along + stagger) % 1) - 0.5) * 2  # 1 mid-stitch, 0 at needle holes
        h = ridge(across) * (0.75 + 0.25 * np.clip(breaks * 3, 0, 1))
        d = np.array([1, -sign], np.float32) / np.sqrt(2)
        return h, d

    t1, d1 = tatami(1)
    t2, d2 = tatami(-1)

    # Lines: satin columns. Threads cross the stroke, so their direction follows the
    # gradient of the stroke mask. Four integer-frequency stripe fields are blended by
    # orientation to keep the result periodic.
    soft = blur(ink, 2.5)
    gx, gy = grad(soft)
    theta = np.arctan2(gy, gx)
    spacing = 5.5
    cands = [((1, 0), 0.0), ((1, 1), np.pi / 4), ((0, 1), np.pi / 2), ((-1, 1), 3 * np.pi / 4)]
    acc = np.zeros((n, n), np.float32)
    wsum = np.zeros((n, n), np.float32)
    for (a, b), ang in cands:
        k = round(n / (spacing * np.hypot(a, b)))
        tangent = ang + np.pi / 2  # grooves run along the thread, so stripes step along the tangent
        w = np.maximum(0, np.cos(2 * (theta - tangent + np.pi / 2))) ** 6
        # stripes stepping along the stroke direction
        tx, ty = -b, a
        phase = k * (tx * x + ty * y) / n
        acc += w * ridge(phase)
        wsum += w
    sat = acc / np.maximum(wsum, 1e-4)
    dome = np.sqrt(np.clip(blur(ink, 3.0) * 1.6, 0, 1))
    tdir_x, tdir_y = np.cos(theta), np.sin(theta)

    lin, lx, ly = linen(n, 256)
    H = (ground * (0.08 * lin)
         + f1 * (0.32 + 0.16 * t1)
         + f2 * (0.30 + 0.16 * t2)
         + ink * (0.42 + 0.34 * dome + 0.14 * sat))
    # Thread direction field for the sheen, per material.
    TX = ground * lx + f1 * d1[0] + f2 * d2[0] + ink * tdir_x
    TY = ground * ly + f1 * d1[1] + f2 * d2[1] + ink * tdir_y
    thread = (ground * (0.86 + 0.14 * lin) + f1 * (0.78 + 0.22 * t1) + f2 * (0.78 + 0.22 * t2)
              + ink * (0.74 + 0.26 * sat))
    sheen = ink + f1 + f2  # silk threads catch light; linen barely does
    rough = 0.88 * ground + 0.42 * (ink + f1 + f2)
    return H, TX, TY, thread, sheen, rough, (ground, ink, f1, f2)


def cross(mask, pal, n, cell=16):
    ink, f1, f2 = mask[..., 0], mask[..., 1], mask[..., 2]
    ground = np.clip(1 - ink - f1 - f2, 0, 1)
    c = n // cell
    stack = np.stack([ground, ink, f1, f2])
    means = stack.reshape(4, c, cell, c, cell).mean(axis=(2, 4))
    # Lines are thin, so favour them a little when a cell is mixed.
    means[1] *= 1.6
    label = np.argmax(means, axis=0).repeat(cell, 0).repeat(cell, 1)
    y, x = np.mgrid[0:n, 0:n].astype(np.float32)
    u, v = (x % cell) / cell, (y % cell) / cell
    w = 0.2
    da, db = np.abs(u - v) / np.sqrt(2), np.abs(u + v - 1) / np.sqrt(2)
    ra = np.sqrt(np.clip(1 - (da / w) ** 2, 0, 1))
    rb = np.sqrt(np.clip(1 - (db / w) ** 2, 0, 1))
    twist_a = 0.82 + 0.18 * np.sin(TAU * (5 * (u + v) + 14 * da))
    twist_b = 0.82 + 0.18 * np.sin(TAU * (5 * (u - v) + 14 * db))
    top = rb >= ra * 0.92  # the second leg of each X lies over the first
    stitch = np.where(top, rb * twist_b + 0.15, ra * twist_a)
    cover = np.maximum(ra, rb)
    # Aida cloth: a raised block per cell with holes at the corners.
    aida = (np.sin(np.pi * u) * np.sin(np.pi * v)) ** 0.35
    aida *= 0.85 + 0.15 * linen(n, n // cell * 4)[0]
    sel = [(label == i).astype(np.float32) for i in range(4)]
    stitched = 1 - sel[0]
    on = stitched * (cover > 0.02)
    H = 0.2 * aida * (1 - on) + on * (0.35 + 0.45 * stitch)
    tx = np.where(top, 1.0, 1.0) / np.sqrt(2)
    ty = np.where(top, -1.0, 1.0) / np.sqrt(2)
    thread = np.where(on > 0, 0.72 + 0.28 * np.where(top, rb * twist_b, ra * twist_a), 0.8 + 0.2 * aida)
    zones = (1 - on, on * sel[1], on * sel[2], on * sel[3])
    rough = 0.9 * (1 - on) + 0.45 * on
    return H, tx * on + (1 - on) * 1.0, ty * on, thread, on, rough, zones


def shade(H, TX, TY, thread, sheen, rough, zones, pal, n, strength):
    ground, ink, f1, f2 = zones
    jitter = 1 + 0.06 * noise(n, 6, 1) + 0.04 * noise(n, 40, 2)
    alb = np.zeros((n, n, 3), np.float32)
    for z, col in zip((ground, ink, f1, f2), pal):
        alb += z[..., None] * col
    alb *= (thread * jitter)[..., None]
    alb = np.clip(alb, 0, 1)
    gx, gy = grad(H)
    k = strength * n / 64
    nrm = np.dstack((-gx * k, -gy * k, np.ones_like(H)))  # y down here; flip later per format
    nrm /= np.linalg.norm(nrm, axis=2, keepdims=True)
    ao = np.clip(1 - 1.5 * np.clip(blur(H, 5) - H, 0, 1) - 0.8 * np.clip(blur(H, 18) - H, 0, 1), 0.5, 1)
    L = np.array([-0.45, -0.55, 0.7], np.float32)
    L /= np.linalg.norm(L)
    V = np.array([0, 0, 1], np.float32)
    Hv = (L + V) / np.linalg.norm(L + V)
    diff = np.clip(np.tensordot(nrm, L, axes=([2], [0])), 0, 1)
    tn = np.hypot(TX, TY) + 1e-6
    T = np.dstack((TX / tn, TY / tn, np.zeros_like(TX)))
    th = np.tensordot(T, Hv, axes=([2], [0]))
    kk = np.sqrt(np.clip(1 - th ** 2, 0, 1)) ** 160  # Kajiya-Kay highlight across the thread
    spec = kk * sheen * (1 - rough) * 0.32 + 0.02 * diff ** 12
    # Tint the highlight with the thread colour so silk stays saturated instead of going pastel.
    tint = 0.55 * alb + 0.45
    lit = alb * (0.3 + 0.7 * diff)[..., None] * ao[..., None] + spec[..., None] * tint
    return alb, nrm, ao, np.clip(lit, 0, 1)


def save(arr, path):
    Image.fromarray((np.clip(arr, 0, 1) * 255 + 0.5).astype(np.uint8)).save(path)


def seam_ratio(img):
    a = img.astype(np.float32)
    inner = np.mean([np.abs(a[:, k] - a[:, k + 1]).mean() for k in range(64, a.shape[1] - 64, 113)])
    return float(np.abs(a[:, 0] - a[:, -1]).mean() / inner), float(np.abs(a[0] - a[-1]).mean() / inner)


def main():
    folder = sys.argv[1]
    mask, pal = load(folder)
    n = mask.shape[0]
    report = {}
    previews = {}
    for name, fn, strength in (("Satin", satin, 1.0), ("CrossStitch", cross, 0.9)):
        H, TX, TY, thread, sheen, rough, zones = fn(mask, pal, n)
        alb, nrm, ao, lit = shade(H, TX, TY, thread, sheen, rough, zones, pal, n, strength)
        dx = nrm.copy()
        dx[..., 1] *= 1  # image y is down, which matches the DirectX green convention
        save(alb, os.path.join(folder, f"T_{name}_BaseColor.png"))
        save(dx * 0.5 + 0.5, os.path.join(folder, f"T_{name}_Normal_DX.png"))
        save(H / max(H.max(), 1e-6), os.path.join(folder, f"T_{name}_Height.png"))
        save(rough, os.path.join(folder, f"T_{name}_Roughness.png"))
        save(ao, os.path.join(folder, f"T_{name}_AO.png"))
        save(lit, os.path.join(folder, f"{name}_lit_preview.png"))
        report[name] = {"lit_seam_x_y": [round(v, 2) for v in seam_ratio(lit * 255)],
                        "normal_seam_x_y": [round(v, 2) for v in seam_ratio(dx * 127 + 128)]}
        previews[name] = lit
    # Comparison board: flat colour, then each style tiled 2x2 and at 1:1 close-up.
    flat = np.asarray(Image.open(os.path.join(folder, "color.png")).convert("RGB"))
    T = 700
    tiles = [Image.fromarray(flat)] + [Image.fromarray((previews[k] * 255).astype(np.uint8)) for k in ("Satin", "CrossStitch")]
    board = Image.new("RGB", (3 * T + 40, 2 * T + 30), (21, 19, 15))
    for i, t in enumerate(tiles):
        small = t.resize((T // 2, T // 2), Image.LANCZOS)
        for a in range(2):
            for b in range(2):
                board.paste(small, (10 + i * (T + 10) + a * T // 2, 10 + b * T // 2))
        board.paste(t.crop((n // 2 - T // 2, n // 2 - T // 2, n // 2 + T // 2, n // 2 + T // 2)), (10 + i * (T + 10), T + 20))
    board.save(os.path.join(folder, "stitch_board.jpg"), quality=90)
    print(json.dumps(report))


if __name__ == "__main__":
    main()
