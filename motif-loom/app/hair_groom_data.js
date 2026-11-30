// A hair groom: what the Hair Groom view's brushes changed in one zone, as a map over the UV
// layout (R x R cells), applied on top of the anatomy (hair_anatomy.js) when the hair is drawn.
//
// File: "HGR1", u32 R (little endian), then one byte per cell for each plane, in this order:
//   dx, dy, dz  the way the hair is combed, a 3D direction (byte - 128) / 127
//   w           how much the comb takes over from the natural way (0..255)
//   len, dens   length and density, x 2^((byte - 128) / 42) (128: as grown; dens 0: none)
//   lift, clump, curl   added to the zone's own, (byte - 128) / 127
//   frz         frozen by the Freeze brush (the brushes leave it alone)
export const PLANES = ["dx", "dy", "dz", "w", "len", "dens", "lift", "clump", "curl", "frz"];
const NEUTRAL = { dx: 128, dy: 128, dz: 128, w: 0, len: 128, dens: 128, lift: 128, clump: 128, curl: 128, frz: 0 };

export function emptyGroom(R) {
  const g = { R };
  for (const k of PLANES) g[k] = new Uint8Array(R * R).fill(NEUTRAL[k]);
  return g;
}

export function readGroom(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  if (b.length < 8 || String.fromCharCode(b[0], b[1], b[2], b[3]) !== "HGR1") return null;
  const R = b[4] | (b[5] << 8) | (b[6] << 16) | (b[7] << 24), N = R * R;
  if (!(R > 0) || b.length < 8 + PLANES.length * N) return null;
  const g = { R };
  PLANES.forEach((k, i) => { g[k] = b.slice(8 + i * N, 8 + (i + 1) * N); });
  return g;
}

export function writeGroom(g) {
  const N = g.R * g.R, out = new Uint8Array(8 + PLANES.length * N);
  out.set([72, 71, 82, 49, g.R & 255, (g.R >> 8) & 255, (g.R >> 16) & 255, (g.R >> 24) & 255]);
  PLANES.forEach((k, i) => out.set(g[k], 8 + i * N));
  return out;
}

export const mult = (v) => (v === 128 ? 1 : 2 ** ((v - 128) / 42));

// Is anything in this groom changed from as grown?
export function groomUsed(g) {
  if (!g) return false;
  for (const k of ["w", "len", "dens", "lift", "clump", "curl"]) {
    const a = g[k], v = NEUTRAL[k];
    for (let i = 0; i < a.length; i++) if (a[i] !== v) return true;
  }
  return false;
}

// The groom's cell under a UV point (u right, v up as in OBJ).
export const cellAt = (g, u, v) => Math.min(g.R - 1, Math.max(0, Math.floor((1 - v) * g.R))) * g.R + Math.min(g.R - 1, Math.max(0, Math.floor(u * g.R)));

// The anatomy's answer f ({ d, dens, len, lift }) with the groom at cell k laid over it; n: the
// skin's normal there (the comb is laid flat on the skin). Adds clumpAdd and curlAdd.
export function applyGroom(g, k, f, n) {
  const w = g.w[k] / 255;
  let d = f.d;
  if (w > 0) {
    let t = [(g.dx[k] - 128) / 127, (g.dy[k] - 128) / 127, (g.dz[k] - 128) / 127];
    const tn = t[0] * n[0] + t[1] * n[1] + t[2] * n[2];
    t = [t[0] - tn * n[0], t[1] - tn * n[1], t[2] - tn * n[2]];
    const m = [d[0] * (1 - w) + t[0] * w, d[1] * (1 - w) + t[1] * w, d[2] * (1 - w) + t[2] * w], l = Math.hypot(m[0], m[1], m[2]);
    if (l > 1e-6) d = [m[0] / l, m[1] / l, m[2] / l];
  }
  return {
    ...f, d,
    len: f.len * mult(g.len[k]),
    dens: g.dens[k] === 0 ? 0 : f.dens * mult(g.dens[k]),
    liftAdd: (g.lift[k] - 128) / 127,
    clumpAdd: (g.clump[k] - 128) / 127,
    curlAdd: (g.curl[k] - 128) / 127,
  };
}

// ---- guide curves --------------------------------------------------------------------------
// A guide: { pts: [[x, y, z] x K] from the root on the skin to the tip (model units), n: the
// skin's normal at the root, reach: how far its pull spreads (mm) }. Drawn and shaped in the Hair
// Groom view; hairs near it take its shape (direction, length and how it stands off the skin, in
// 3D), blended by distance; further away the brushes and the anatomy have the hair.

const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit3 = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return l > 1e-12 ? [a[0] / l, a[1] / l, a[2] / l] : null; };
const flat3 = (v, n) => unit3(sub3(v, n.map((x) => x * dot3(v, n))));

// The guide in its own frame at the root: t along the skin the way it leaves, b across, n off
// the skin; its points as (along, across, up) there; its length along the curve.
export function guideFrame(g) {
  const n = unit3(g.n) || [0, 1, 0], P = g.pts;
  let t = null;
  for (let k = 1; k < P.length && !t; k++) t = flat3(sub3(P[k], P[0]), n);
  t = t || flat3([1, 0, 0], n) || [1, 0, 0];
  const b = cross3(n, t);
  const local = P.map((p) => { const a = sub3(p, P[0]); return [dot3(a, t), dot3(a, b), dot3(a, n)]; });
  let len = 0;
  for (let k = 1; k < P.length; k++) len += Math.hypot(...sub3(P[k], P[k - 1]));
  return { n, t, b, local, len, root: P[0] };
}

// The guides' pull at a point on the skin p (model units): [{ f, w }] with weight w (0..1, by
// distance within reach) and their total; unitMM: millimetres per model unit.
export function guidePull(frames, guides, p, unitMM) {
  const out = [];
  let total = 0;
  for (let i = 0; i < guides.length; i++) {
    const R = (guides[i].reach || 15) / unitMM, f = frames[i];
    const d = Math.hypot(p[0] - f.root[0], p[1] - f.root[1], p[2] - f.root[2]);
    if (d >= R) continue;
    const w = (1 - (d / R) ** 2) ** 2;
    out.push({ f, w });
    total += w;
  }
  return { list: out, total };
}

// A hair shaped by the guides at its root r (normal n): points (count np) as the guides' local
// shapes laid in the hair's own frame there, blended by weight; scale: the hair's own length jitter.
export function guidedPoints(pull, r, n, np, scale = 1) {
  const pts = [];
  const frames = pull.list.map(({ f, w }) => {
    const t = flat3(f.t, n) || flat3(f.b, n) || [1, 0, 0];
    return { f, w: w / pull.total, t, b: cross3(n, t) };
  });
  for (let s = 0; s < np; s++) {
    const u = s / (np - 1);
    let x = 0, y = 0, z = 0;
    for (const { f, w, t, b } of frames) {
      const L = f.local, q = u * (L.length - 1), i = Math.min(L.length - 2, Math.floor(q)), a = q - i;
      const l = [L[i][0] + (L[i + 1][0] - L[i][0]) * a, L[i][1] + (L[i + 1][1] - L[i][1]) * a, L[i][2] + (L[i + 1][2] - L[i][2]) * a];
      x += w * (l[0] * t[0] + l[1] * b[0] + l[2] * n[0]);
      y += w * (l[0] * t[1] + l[1] * b[1] + l[2] * n[1]);
      z += w * (l[0] * t[2] + l[1] * b[2] + l[2] * n[2]);
    }
    pts.push([r[0] + x * scale, r[1] + y * scale, r[2] + z * scale]);
  }
  return pts;
}

// The guides written into a groom (a copy), for the bake: where they pull, the hair is combed
// their way, grown to their length and stood off the skin as much as they are. cells: the groom's
// cells on the model [{ k, p, n }]; S: the zone's settings (length mm, lift).
export function guidesToGroom(base, guides, cells, unitMM, S) {
  if (!guides || !guides.length) return base;
  const g = { R: base.R };
  for (const k of PLANES) g[k] = base[k].slice();
  const frames = guides.map(guideFrame);
  for (const cl of cells) {
    const pull = guidePull(frames, guides, cl.p, unitMM);
    if (!pull.total) continue;
    const a = Math.min(1, pull.total), k = cl.k;
    let dir = [0, 0, 0], lenMM = 0, elev = 0;
    for (const { f, w } of pull.list) {
      const t = flat3(f.t, cl.n) || [0, 0, 0], ww = w / pull.total;
      dir = [dir[0] + t[0] * ww, dir[1] + t[1] * ww, dir[2] + t[2] * ww];
      lenMM += f.len * unitMM * ww;
      // how steeply it rises over its first third
      const L = f.local, j = Math.max(1, Math.round((L.length - 1) / 3));
      elev += Math.atan2(Math.max(0, L[j][2]), Math.max(1e-9, Math.hypot(L[j][0], L[j][1]))) * ww;
    }
    const d = unit3(dir);
    if (d) {
      const w0 = g.w[k] / 255, old = [(g.dx[k] - 128) / 127, (g.dy[k] - 128) / 127, (g.dz[k] - 128) / 127];
      const m = unit3([old[0] * w0 * (1 - a) + d[0] * a, old[1] * w0 * (1 - a) + d[1] * a, old[2] * w0 * (1 - a) + d[2] * a]) || d;
      g.dx[k] = 128 + Math.round(127 * m[0]); g.dy[k] = 128 + Math.round(127 * m[1]); g.dz[k] = 128 + Math.round(127 * m[2]);
      g.w[k] = Math.round(255 * (w0 + (1 - w0) * a));
    }
    const lenB = 128 + 42 * Math.log2(Math.max(1e-3, lenMM / Math.max(0.05, S.length)));
    g.len[k] = Math.max(1, Math.min(255, Math.round(g.len[k] * (1 - a) + lenB * a)));
    const liftAdd = Math.max(-1, Math.min(1, (elev - 0.07) / 1.2 - (S.lift ?? 0)));
    g.lift[k] = Math.max(0, Math.min(255, Math.round(g.lift[k] * (1 - a) + (128 + 127 * liftAdd) * a)));
  }
  return g;
}
