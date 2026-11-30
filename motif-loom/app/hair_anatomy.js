// ---- anatomy: how hair grows in each part of the body, and how people keep it ----
//
// Every zone gets a field over the model: at each point, the way the hair grows there (3D), how
// dense it is (0..1 of the zone's density), how long (x the zone's length) and how far it stands
// up (x its lift). The fields are laid out from the painted zone itself on the model (its extent,
// its two sides, and for a face the mouth and chin), so they fit any character.
//
// What they follow (dermatology, barbering and brow-artistry references):
// - Eyebrows have a head (inner end: hairs grow upward), a body (the lower hairs rise outward, the
//   upper ones lie out and down over them, meeting along a "spine") and a tail (out and down,
//   narrowest and sparsest). Brow hairs are short, 5 to 11 mm, and lie flat but for the head.
// - A beard is densest on the moustache and chin and thins up the cheeks, patchiest at the upper
//   cheek and at the "connectors" beside the mouth; it grows down the cheeks and forward toward
//   the chin, straight down at the sideburns, back toward the throat under the jaw and down the
//   neck, with S-curves and whorls that differ from man to man. Kept beards are lined (cheek line,
//   neckline a couple of fingers above the Adam's apple) and trimmed to an even length; natural
//   ones fade out with stray hairs.
// - Scalp hair turns about a whorl at the crown (most often clockwise), grows forward at the
//   front, down over the sides and the nape; clipper cuts fade the sides and back shorter.
// - Chest hair grows from a node on the upper sternum (up above it, down below), densest in the
//   middle, with a trail down the belly; arm hair converges on the elbow from above and below
//   (forearm hair points up toward it), denser on the outer side; leg hair grows down and out,
//   sparse on the inner thigh; back hair grows down and out from the spine at the shoulders.

import { clamp01 } from "./util.js";
const sstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const nrm3 = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const pct = (arr, q) => { if (!arr.length) return 0; const s = Float64Array.from(arr).sort(); return s[Math.min(s.length - 1, Math.max(0, Math.round(q * (s.length - 1))))]; };

// Smooth value noise in 3D (0..1), for patches and whorls.
const h3 = (x, y, z, s) => {
  let h = (Math.imul(x | 0, 0x8da6b343) ^ Math.imul(y | 0, 0xd8163841) ^ Math.imul(z | 0, 0xcb1ab31f) ^ Math.imul(s | 0, 0x165667b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995) >>> 0;
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};
export function noise3(x, y, z, s = 0) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), fx = x - X, fy = y - Y, fz = z - Z;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const c = (i, j, k) => h3(X + i, Y + j, Z + k, s);
  const a = lerp(lerp(c(0, 0, 0), c(1, 0, 0), u), lerp(c(0, 1, 0), c(1, 1, 0), u), v);
  const b = lerp(lerp(c(0, 0, 1), c(1, 0, 1), u), lerp(c(0, 1, 1), c(1, 1, 1), u), v);
  return lerp(a, b, w);
}

// How soft the zone's edge is when natural (mm of thinning inside it), how far stray hairs reach
// past it, and the size of its patches (mm).
export const EDGE = {
  brows: { feather: 2, stray: 4, patch: 4 },
  moustache: { feather: 2.5, stray: 3, patch: 6 },
  beard: { feather: 5, stray: 7, patch: 9 },
  crown: { feather: 4, stray: 2, patch: 12 },
  chest: { feather: 30, stray: 0, patch: 25 },
  limbs: { feather: 30, stray: 0, patch: 30 },
  legs: { feather: 30, stray: 0, patch: 30 },
  back: { feather: 35, stray: 0, patch: 35 },
};

// Per side (x below or above the middle), the points of a zone.
const sides = (pts, mid) => [-1, 1].map((s) => pts.filter((q) => (q.p[0] - mid) * s >= 0));

// The main axis of a set of points (power iteration on the covariance).
function axisOf(P) {
  const m = [0, 0, 0];
  for (const q of P) for (let k = 0; k < 3; k++) m[k] += q.p[k] / P.length;
  const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const q of P) { const d = [q.p[0] - m[0], q.p[1] - m[1], q.p[2] - m[2]]; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i][j] += d[i] * d[j]; }
  let a = [0.3, 1, 0.2];
  for (let it = 0; it < 30; it++) a = nrm3([0, 1, 2].map((i) => C[i][0] * a[0] + C[i][1] * a[1] + C[i][2] * a[2]));
  return { m, a };
}

// The face: mouth and chin, from the beard and moustache zones together (and the gap between the
// lips, when the beard is painted round the mouth).
export function faceFrame(beard, moustache, mid) {
  const F = [...beard, ...moustache];
  if (F.length < 20) return null;
  const wH = pct(F.map((q) => Math.abs(q.p[0] - mid)), 0.97) || 1;
  let col = F.filter((q) => Math.abs(q.p[0] - mid) < 0.08 * wH && q.n[2] > 0.25);
  if (col.length < 10) col = F.filter((q) => Math.abs(q.p[0] - mid) < 0.15 * wH);
  if (col.length < 4) col = F;
  const ys = col.map((q) => q.p[1]);
  const chinY = pct(ys, 0.02), topY = pct(ys, 0.98), H = Math.max(1e-6, topY - chinY);
  let mouthY = chinY + 0.42 * H, mouthW = 0.32 * wH;
  if (moustache.length > 10) {
    const mc = moustache.filter((q) => Math.abs(q.p[0] - mid) < 0.3 * wH);
    const mlo = pct((mc.length ? mc : moustache).map((q) => q.p[1]), 0.03), mhi = pct(moustache.map((q) => q.p[1]), 0.97);
    mouthY = mlo - 0.02 * H;
    const low = moustache.filter((q) => q.p[1] < mlo + 0.35 * (mhi - mlo));
    if (low.length > 4) mouthW = 0.85 * pct(low.map((q) => Math.abs(q.p[0] - mid)), 0.95);
  } else {
    const s = Float64Array.from(ys).sort();
    let best = 0, at = -1;
    for (let i = 1; i < s.length; i++) {
      const g = s[i] - s[i - 1], c = (s[i] + s[i - 1]) / 2;
      if (c > chinY + 0.15 * H && c < chinY + 0.85 * H && g > best) { best = g; at = c; }
    }
    if (best > 0.06 * H) {
      mouthY = at;
      const ring = F.filter((q) => Math.abs(q.p[1] - at) < 0.08 * H && q.n[2] > 0.2);
      // the mouth's corners: where the beard comes back to the lips' height, either side
      const inner = ring.map((q) => Math.abs(q.p[0] - mid)).filter((x) => x > 0.05 * wH);
      if (inner.length > 4) mouthW = Math.max(0.15 * wH, Math.min(0.5 * wH, pct(inner, 0.05)));
    }
  }
  return { mid, wH, chinY, topY, H, mouthY, mouthW: Math.max(1e-6, mouthW) };
}

// The field for one zone. pts: [{p, n, w}] (the painted zone on the model), kind: the zone's flow,
// S: its settings, ctx: { mid, face, unitMM }. Returns (p, n) => { d: [x,y,z], dens, len, lift }.
export function fieldFor(kind, pts, S, ctx) {
  const mid = ctx.mid;
  const combed = S.combed || 0, whorls = S.whorls || 0, groom = S.groom || 0;
  const mm = ctx.unitMM;
  const swirl = (p, n, d, amount, scaleMM, seed) => {
    // turn the way about the skin's normal by a slowly changing angle: S-curves and whorls
    if (!(amount > 0)) return d;
    const k = mm / scaleMM, th = amount * 1.6 * (noise3(p[0] * k, p[1] * k, p[2] * k, seed) - 0.5) * 2;
    const c = Math.cos(th), s = Math.sin(th);
    const x = [n[1] * d[2] - n[2] * d[1], n[2] * d[0] - n[0] * d[2], n[0] * d[1] - n[1] * d[0]];
    return [d[0] * c + x[0] * s, d[1] * c + x[1] * s, d[2] * c + x[2] * s];
  };
  const side = (p) => (p[0] >= mid ? 1 : -1);

  if (kind === "brows") {
    // per brow: its inner and outer ends, and its lower and upper edges along it
    const B = 16, per = sides(pts, mid).map((P) => {
      if (P.length < 8) return null;
      const ax = P.map((q) => Math.abs(q.p[0] - mid)), a0 = pct(ax, 0.02), a1 = pct(ax, 0.98);
      const bins = Array.from({ length: B }, () => []);
      P.forEach((q, i) => bins[Math.min(B - 1, Math.max(0, Math.floor(clamp01((ax[i] - a0) / Math.max(1e-6, a1 - a0)) * B)))].push(q.p[1]));
      let lo = bins.map((b) => (b.length > 2 ? pct(b, 0.08) : NaN)), hi = bins.map((b) => (b.length > 2 ? pct(b, 0.92) : NaN));
      const fill = (a) => { for (let i = 0; i < B; i++) if (isNaN(a[i])) { let l = i - 1, r = i + 1; while (l >= 0 && isNaN(a[l])) l--; while (r < B && isNaN(a[r])) r++; a[i] = l >= 0 && r < B ? (a[l] + a[r]) / 2 : l >= 0 ? a[l] : r < B ? a[r] : 0; } return a.map((_, i) => (a[Math.max(0, i - 1)] + 2 * a[i] + a[Math.min(B - 1, i + 1)]) / 4); };
      return { a0, a1, lo: fill(lo), hi: fill(hi) };
    });
    return (p, n) => {
      const s = side(p), b = per[s > 0 ? 1 : 0] || per[s > 0 ? 0 : 1];
      if (!b) return { d: [s, 0.3, 0], dens: 1, len: 1, lift: 1 };
      const t = clamp01((Math.abs(p[0] - mid) - b.a0) / Math.max(1e-6, b.a1 - b.a0)), f = t * (B - 1), i = Math.min(B - 2, Math.floor(f)), u = f - i;
      const lo = lerp(b.lo[i], b.lo[i + 1], u), hi = lerp(b.hi[i], b.hi[i + 1], u), r = clamp01((p[1] - lo) / Math.max(1e-6, hi - lo));
      const head = 1 - sstep(0.1, 0.3, t), tail = sstep(0.6, 0.88, t);
      // degrees from "outward" toward "up"
      const lowerA = lerp(50, 28, sstep(0.15, 0.6, t)), upperA = lerp(2, -18, sstep(0.15, 0.6, t));
      const bodyA = lerp(lowerA, upperA, sstep(0.35, 0.65, r)), headA = lerp(84, 70, r), tailA = lerp(-8, -30, r);
      let a = head * headA + (1 - head) * ((1 - tail) * bodyA + tail * tailA);
      a = lerp(a, 78 - 25 * t, combed);                                          // brushed up
      const ar = (a * Math.PI) / 180;
      let d = [s * Math.cos(ar), Math.sin(ar), 0];
      d = swirl(p, n, d, whorls * 0.35, 3, 11);
      const dens = lerp(0.55, 1, sstep(0, 0.08, t)) * (1 - 0.5 * sstep(0.62, 1, t)) * (1 - 0.4 * sstep(0.8, 1, r)) * (1 - 0.2 * sstep(0.12, 0, r));
      const len = lerp(0.62, 1, sstep(0.04, 0.3, t)) * (1 - 0.3 * sstep(0.7, 1, t));
      return { d, dens, len: lerp(len, 0.5 + 0.5 * len, groom), lift: lerp(0.7, 1.7, head) };
    };
  }

  if (kind === "beard" || kind === "moustache") {
    const F = ctx.face;
    if (!F) return () => ({ d: [0, -1, 0.1], dens: 1, len: 1, lift: 1 });
    const { wH, chinY, H, mouthY, mouthW } = F;
    return (p, n) => {
      const s = side(p), dx = Math.abs(p[0] - mid), ry = (p[1] - mouthY) / H;
      const under = sstep(-0.25, -0.65, n[1]) * (1 - sstep(-0.05, 0.1, ry));             // under the jaw
      const neck = sstep(chinY - 0.04 * H, chinY - 0.18 * H, p[1]) * (1 - under) * sstep(-0.1, 0.25, n[2]);
      const moust = sstep(-0.04, 0.02, ry) * (1 - sstep(mouthW * 1.05, mouthW * 1.55, dx)) * (1 - sstep(0.22, 0.38, ry)) * (1 - under);
      const chin = (1 - sstep(-0.03, 0.03, ry)) * (1 - sstep(mouthW * 0.8, mouthW * 1.25, dx)) * (1 - under) * (1 - neck);
      const sb = sstep(0.72, 0.9, dx / wH) * sstep(0.05, 0.3, ry) * sstep(0.4, 0.75, Math.abs(n[0]));
      const conn = sstep(mouthW * 0.8, mouthW * 1.1, dx) * (1 - sstep(mouthW * 1.5, mouthW * 1.9, dx)) * sstep(-0.4, -0.22, ry) * (1 - sstep(0.04, 0.16, ry));
      const rest = Math.max(0, 1 - moust - chin - under - neck - sb);
      const cheek = rest * (1 - conn), cn = rest * conn;
      const W = { moust, chin, under, neck, sb, cheek, cn };
      const D = {
        moust: [s * (0.25 + 0.9 * clamp01(dx / mouthW)), -1, 0.1], chin: [s * 0.12, -1, 0.15], under: [s * 0.1, -0.35, -1],
        neck: [0, -1, -0.1], sb: [0, -1, -0.05], cheek: [-s * 0.15, -1, 0.3], cn: [s * 0.2, -1, 0.15],
      };
      const dens0 = { moust: 1, chin: 1, under: 0.85, neck: 0.7, sb: 0.8, cheek: lerp(0.78, 0.42, sstep(0, 0.5, ry)), cn: 0.55 };
      const patch = { moust: 0.2, chin: 0.25, under: 0.5, neck: 0.7, sb: 0.4, cheek: 1, cn: 1 };
      const len0 = { moust: 0.9, chin: 1.15, under: 1, neck: 0.85, sb: 0.8, cheek: 0.95, cn: 0.8 };
      let d = [0, 0, 0], dens = 0, pf = 0, len = 0, tot = 0;
      for (const k in W) {
        const w = W[k];
        if (!(w > 0)) continue;
        d = [d[0] + D[k][0] * w, d[1] + D[k][1] * w, d[2] + D[k][2] * w];
        dens += dens0[k] * w; pf += patch[k] * w; len += len0[k] * w; tot += w;
      }
      if (tot > 0) { dens /= tot; pf /= tot; len /= tot; } else { d = D.cheek; dens = 0.6; pf = 1; len = 1; }
      d = nrm3(d);
      d = nrm3([lerp(d[0], s * 0.05 * (moust > 0.5 ? 3 : 1), combed), lerp(d[1], -1, combed), lerp(d[2], d[2] * 0.5, combed)]);   // combed down
      d = swirl(p, n, d, whorls * (0.35 + 0.65 * (neck + under + cheek)), 14, 23);
      return { d, dens, patch: pf, len: lerp(len, 1, groom), lift: 1 };
    };
  }

  if (kind === "crown") {
    const ys = pts.map((q) => q.p[1]), zs = pts.map((q) => q.p[2]);
    const maxY = pct(ys, 0.99), minY = pct(ys, 0.01), zF = pct(zs, 0.98), zB = pct(zs, 0.02), depth = Math.max(1e-6, zF - zB), Hs = Math.max(1e-6, maxY - minY);
    const wH = pct(pts.map((q) => Math.abs(q.p[0] - mid)), 0.97) || 1;
    const crown = [mid + 0.04 * wH, maxY - 0.05 * Hs, zB + 0.33 * depth], R = 0.22 * depth;
    return (p, n) => {
      const r = [p[0] - crown[0], p[1] - crown[1], p[2] - crown[2]], dist = Math.hypot(...r);
      const rn = r[0] * n[0] + r[1] * n[1] + r[2] * n[2], rad = nrm3([r[0] - rn * n[0], r[1] - rn * n[1], r[2] - rn * n[2]]);
      const tan = [n[1] * rad[2] - n[2] * rad[1], n[2] * rad[0] - n[0] * rad[2], n[0] * rad[1] - n[1] * rad[0]];
      const w = Math.exp(-((dist / R) ** 2));
      let d = [rad[0] * (1 - 0.7 * w) + tan[0] * w * 1.1, rad[1] * (1 - 0.7 * w) + tan[1] * w * 1.1, rad[2] * (1 - 0.7 * w) + tan[2] * w * 1.1];
      // the nape: down and in toward the middle
      const nape = sstep(-0.2, -0.6, n[2]) * (1 - sstep(minY + 0.25 * Hs, minY + 0.45 * Hs, p[1]));
      d = nrm3([d[0] * (1 - nape) - side(p) * 0.35 * nape, d[1] * (1 - nape) - nape, d[2] * (1 - nape)]);
      d = nrm3([lerp(d[0], d[0] * 0.3, combed), lerp(d[1], 0.15, combed), lerp(d[2], -1, combed)]);   // slicked back
      d = swirl(p, n, d, whorls * 0.5, 25, 37);
      // a clipper fade: shorter down the sides and back
      const fadeT = sstep(minY + 0.08 * Hs, minY + 0.55 * Hs, p[1]);
      const len = lerp(1, 0.04 + 0.96 * fadeT, S.fade || 0);
      return { d, dens: 1, len, lift: 1 };
    };
  }

  if (kind === "chest") {
    const ys = pts.map((q) => q.p[1]), topY = pct(ys, 0.98), botY = pct(ys, 0.02), Hc = Math.max(1e-6, topY - botY);
    const wH = pct(pts.map((q) => Math.abs(q.p[0] - mid)), 0.97) || 1, nodeY = topY - 0.15 * Hc;
    return (p, n) => {
      const s = side(p), dx = Math.abs(p[0] - mid) / wH, ry = (p[1] - nodeY) / Hc;
      const above = sstep(-0.02, 0.04, ry), belly = sstep(-0.42, -0.55, ry);
      const dUp = [s * 0.6, 1, 0], dPec = [s * 0.45 * dx, -1, 0], dBelly = [-s * 0.35 * Math.min(1, dx * 3), -1, 0];
      let d = [0, 1, 2].map((k) => dUp[k] * above + dPec[k] * (1 - above) * (1 - belly) + dBelly[k] * (1 - above) * belly);
      d = nrm3(d);
      d = swirl(p, n, d, whorls * 0.6 + 0.25, 30, 41);
      const pec = 1 - 0.55 * sstep(0.2, 1, dx), trail = 0.12 + 0.88 * Math.exp(-((dx / 0.16) ** 2));
      const dens = lerp(0.6, 1, 1 - above) * lerp(pec, trail, belly);
      return { d, dens, len: lerp(lerp(1, 0.75, sstep(0.3, 1, dx)), 1, groom), lift: 1 };
    };
  }

  if (kind === "back") {
    const ys = pts.map((q) => q.p[1]), topY = pct(ys, 0.98), botY = pct(ys, 0.02), Hb = Math.max(1e-6, topY - botY);
    const wH = pct(pts.map((q) => Math.abs(q.p[0] - mid)), 0.97) || 1;
    return (p, n) => {
      const s = side(p), ry = (p[1] - botY) / Hb, dx = Math.abs(p[0] - mid) / wH, up = sstep(0.45, 0.65, ry);
      let d = nrm3([s * lerp(-0.25, 0.7, up), -1, 0]);
      d = swirl(p, n, d, whorls * 0.6 + 0.2, 35, 43);
      const dens = lerp(0.8, 1, up) * (1 - 0.4 * (1 - sstep(0.03, 0.08, dx)));
      return { d, dens, len: 1, lift: 1 };
    };
  }

  // limbs: arms converge on the elbow; legs grow down and out
  const isLeg = kind === "legs";
  const per = sides(pts, mid).map((P) => {
    if (P.length < 8) return null;
    let { m, a } = axisOf(P);
    const ts = P.map((q) => (q.p[0] - m[0]) * a[0] + (q.p[1] - m[1]) * a[1] + (q.p[2] - m[2]) * a[2]);
    let t0 = pct(ts, 0.02), t1 = pct(ts, 0.98);
    // the end at the body first: for legs the higher end, for arms the one nearer the middle
    const e0 = [m[0] + a[0] * t0, m[1] + a[1] * t0, m[2] + a[2] * t0], e1 = [m[0] + a[0] * t1, m[1] + a[1] * t1, m[2] + a[2] * t1];
    const flip = isLeg ? e1[1] > e0[1] : Math.abs(e1[0] - mid) < Math.abs(e0[0] - mid);
    if (flip) { a = a.map((x) => -x); [t0, t1] = [-t1, -t0]; }
    return { m, a, t0, t1 };
  });
  return (p, n) => {
    const s = side(p), L = per[s > 0 ? 1 : 0] || per[s > 0 ? 0 : 1];
    if (!L) return { d: [s * 0.3, -1, 0], dens: 1, len: 1, lift: 1 };
    const tau = clamp01(((p[0] - L.m[0]) * L.a[0] + (p[1] - L.m[1]) * L.a[1] + (p[2] - L.m[2]) * L.a[2] - L.t0) / Math.max(1e-6, L.t1 - L.t0));
    // outward from the body, across the limb
    const ob = [s - L.a[0] * (L.a[0] * s), -L.a[1] * (L.a[0] * s), -L.a[2] * (L.a[0] * s)], ol = Math.hypot(...ob) || 1;
    const outer = sstep(-0.35, 0.5, (n[0] * ob[0] + n[1] * ob[1] + n[2] * ob[2]) / ol);
    let d, dens, len;
    if (isLeg) {
      d = nrm3([L.a[0] + s * 0.3, L.a[1] - 0.1, L.a[2]]);
      if (d[1] > 0) d = nrm3([s * 0.3, -1, 0]);
      const knee = Math.exp(-(((tau - 0.5) / 0.07) ** 2)) * sstep(-0.1, -0.5, n[2]);
      const shin = sstep(0.45, 0.55, tau) * sstep(-0.1, 0.4, n[2]);
      dens = lerp(lerp(0.35, 0.85, outer), 1, shin) * (1 - 0.7 * knee) * (1 - 0.6 * sstep(0.9, 1, tau));
      len = lerp(0.85, 1, sstep(0.45, 0.55, tau));
    } else {
      const te = 0.45, toward = 1 - 2 * sstep(te - 0.05, te + 0.05, tau);           // +1 above the elbow, -1 below
      const wrap = [L.a[1] * n[2] - L.a[2] * n[1], L.a[2] * n[0] - L.a[0] * n[2], L.a[0] * n[1] - L.a[1] * n[0]];
      d = nrm3([L.a[0] * toward + wrap[0] * 0.35 * s, L.a[1] * toward + wrap[1] * 0.35 * s, L.a[2] * toward + wrap[2] * 0.35 * s]);
      dens = (tau > te ? 1 : 0.6) * lerp(0.35, 1, outer) * (1 - 0.7 * sstep(0.9, 1, tau));
      len = tau > te ? 1 : 0.8;
    }
    d = swirl(p, n, d, whorls * 0.5 + 0.15, 30, 53);
    return { d, dens, len: lerp(len, 1, groom), lift: 1 };
  };
}
