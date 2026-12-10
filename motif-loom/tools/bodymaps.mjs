// The body under the fur, worked out from the model's mesh (mesh.obj beside the groom), so the
// coat can respond to it the way real fur does:
//   gravity     long hair hangs: on the flanks and under the belly it falls toward the ground
//   variation   length, thinning and clumping vary in patches laid out on the body in 3D, so they
//               run straight across UV seams and are not stretched where the UVs are
//   occlusion   in creases (armpits, between the legs, under the chin) the fur is shorter, flatter,
//               matted and darker at the root, worn where body parts rub
//   curvature   on high rounded spots (ear rims, paw edges, nose bridge) fur wears short and thin;
//               in folds it parts and clumps
//   thickness   thin parts (ears, tail tips) carry sparser, shorter fur
// Each is a 0..1 strength in the fur's ground settings (gravity, bodyVary, bodyAO, bodyCurv,
// bodyThick); 0 leaves the fur exactly as it was. The maps are made once per mesh at the groom's
// resolution (occlusion and thickness by casting rays against the whole model) and kept.
import fs from "node:fs";

const cache = new Map();
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

function readMesh(text, textureSet) {
  const P = [], T = [], all = [], groups = new Map();
  let mtl = "", any = false;
  for (const line of text.split("\n")) {
    const p = line.trim().split(/\s+/);
    if (p[0] === "v") P.push([+p[1], +p[2], +p[3]]);
    else if (p[0] === "vt") T.push([+p[1], +p[2]]);
    else if (p[0] === "usemtl") { mtl = p.slice(1).join(" "); any = true; }
    else if (p[0] === "f") {
      const c = p.slice(1).map((q) => q.split("/")).map((a) => [(+a[0] > 0 ? +a[0] - 1 : P.length + +a[0]), a[1] ? (+a[1] > 0 ? +a[1] - 1 : T.length + +a[1]) : -1]);
      for (let k = 1; k + 1 < c.length; k++) {
        const f = [c[0], c[k], c[k + 1]];
        all.push(f.map((x) => x[0]));
        if (f.some((x) => x[1] < 0)) continue;
        if (!groups.has(mtl)) groups.set(mtl, []);
        groups.get(mtl).push(f);
      }
    }
  }
  const fur = [];
  if (any && textureSet && groups.has(textureSet)) fur.push(...groups.get(textureSet));
  else for (const g of groups.values()) fur.push(...g);
  return { P, T, all, fur };
}

// A bounding-volume tree over all the model's triangles (every texture set: eyes and teeth shade
// the fur round them too), for the rays.
function bvh(P, tris) {
  const n = tris.length, idx = new Int32Array(n).map((_, i) => i), cen = new Float32Array(n * 3), box = new Float32Array(n * 6);
  tris.forEach((t, i) => {
    for (let q = 0; q < 3; q++) {
      const a = P[t[0]][q], b = P[t[1]][q], c = P[t[2]][q];
      box[i * 6 + q] = Math.min(a, b, c); box[i * 6 + 3 + q] = Math.max(a, b, c); cen[i * 3 + q] = (a + b + c) / 3;
    }
  });
  const nodes = [];
  const build = (s, e) => {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let k = s; k < e; k++) { const i = idx[k]; for (let q = 0; q < 3; q++) { lo[q] = Math.min(lo[q], box[i * 6 + q]); hi[q] = Math.max(hi[q], box[i * 6 + 3 + q]); } }
    const id = nodes.length;
    nodes.push({ lo, hi, s, e, l: -1, r: -1 });
    if (e - s <= 4) return id;
    const ax = hi[0] - lo[0] > hi[1] - lo[1] ? (hi[0] - lo[0] > hi[2] - lo[2] ? 0 : 2) : (hi[1] - lo[1] > hi[2] - lo[2] ? 1 : 2);
    const part = idx.subarray(s, e).sort((a, b) => cen[a * 3 + ax] - cen[b * 3 + ax]);
    idx.set(part, s);
    const m = (s + e) >> 1;
    nodes[id].l = build(s, m); nodes[id].r = build(m, e);
    return id;
  };
  build(0, n);
  return { nodes, idx, tris, P };
}
// Distance to the nearest hit along the ray (o, d), up to tmax; Infinity for none.
function cast(B, o, d, tmax) {
  const inv = [1 / d[0], 1 / d[1], 1 / d[2]], stack = [0];
  let best = tmax;
  while (stack.length) {
    const N = B.nodes[stack.pop()];
    let t0 = 0, t1 = best;
    for (let q = 0; q < 3; q++) {
      let a = (N.lo[q] - o[q]) * inv[q], b = (N.hi[q] - o[q]) * inv[q];
      if (a > b) { const c = a; a = b; b = c; }
      t0 = Math.max(t0, a); t1 = Math.min(t1, b);
      if (t0 > t1) break;
    }
    if (t0 > t1) continue;
    if (N.l < 0) {
      for (let k = N.s; k < N.e; k++) {
        const t = B.tris[B.idx[k]], a = B.P[t[0]], b = B.P[t[1]], c = B.P[t[2]];
        const e1 = sub(b, a), e2 = sub(c, a), p = cross(d, e2), det = dot(e1, p);
        if (Math.abs(det) < 1e-12) continue;
        const s = sub(o, a), u = dot(s, p) / det;
        if (u < 0 || u > 1) continue;
        const qv = cross(s, e1), v = dot(d, qv) / det;
        if (v < 0 || u + v > 1) continue;
        const tt = dot(e2, qv) / det;
        if (tt > 1e-5 && tt < best) best = tt;
      }
    } else stack.push(N.l, N.r);
  }
  return best < tmax ? best : Infinity;
}

// Smooth 3D value noise, -1..1.
const hash3 = (x, y, z, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296 * 2 - 1; };
function noise3(x, y, z, s) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), fx = x - xi, fy = y - yi, fz = z - zi;
  const S = (t) => t * t * (3 - 2 * t), u = S(fx), v = S(fy), w = S(fz);
  const L = (a, b, t) => a + (b - a) * t;
  const c = (dx, dy, dz) => hash3(xi + dx, yi + dy, zi + dz, s);
  return L(L(L(c(0, 0, 0), c(1, 0, 0), u), L(c(0, 1, 0), c(1, 1, 0), u), v), L(L(c(0, 0, 1), c(1, 0, 1), u), L(c(0, 1, 1), c(1, 1, 1), u), v), w);
}
const fbm3 = (p, f, s) => 0.65 * noise3(p[0] * f, p[1] * f, p[2] * f, s) + 0.35 * noise3(p[0] * f * 2.1, p[1] * f * 2.1, p[2] * f * 2.1, s + 17);

// The maps, per groom pixel (S x S, image rows downward as the groom): cover, position, normal,
// gravity's way on the map (gx, gy) and how much of it lies along the skin (tilt), openness (ao,
// 1 open), curvature (curv, + rounded out, - folded in, -1..1) and thickness (thick, 0..1).
export function bodyMaps(objFile, S, textureSet = "") {
  const key = `${objFile}|${fs.statSync(objFile).mtimeMs}|${S}|${textureSet}`;
  if (cache.has(key)) return cache.get(key);
  const M = readMesh(fs.readFileSync(objFile, "utf8"), textureSet), P = M.P;
  // Smooth normals and curvature by welded point.
  const wk = P.map((p) => `${p[0].toFixed(4)},${p[1].toFixed(4)},${p[2].toFixed(4)}`), weld = new Map();
  const W = wk.map((k) => (weld.has(k) ? weld.get(k) : (weld.set(k, weld.size), weld.size - 1)));
  const WP = new Array(weld.size);
  P.forEach((p, i) => { WP[W[i]] = p; });
  const nrm = WP.map(() => [0, 0, 0]);
  for (const t of M.all) {
    const n = cross(sub(P[t[1]], P[t[0]]), sub(P[t[2]], P[t[0]]));
    for (const v of t) for (let q = 0; q < 3; q++) nrm[W[v]][q] += n[q];
  }
  const NW = nrm.map(unit);
  // Mean curvature at each point, from how the normal turns along its edges (+ convex).
  const ks = new Float32Array(WP.length), kn = new Float32Array(WP.length);
  for (const t of M.all) for (let k = 0; k < 3; k++) {
    const a = W[t[k]], b = W[t[(k + 1) % 3]], e = sub(WP[a], WP[b]), l2 = dot(e, e);
    if (l2 < 1e-14) continue;
    const c = dot(sub(NW[a], NW[b]), e) / l2;
    ks[a] += c; kn[a]++; ks[b] += c; kn[b]++;
  }
  const kv = Array.from(ks, (v, i) => (kn[i] ? v / kn[i] : 0));
  // Two passes of smoothing, then scaled so most of the body falls within -1..1.
  const nb = WP.map(() => new Set());
  for (const t of M.all) for (let k = 0; k < 3; k++) { const a = W[t[k]], b = W[t[(k + 1) % 3]]; nb[a].add(b); nb[b].add(a); }
  let kk = kv;
  for (let pass = 0; pass < 2; pass++) kk = kk.map((v, i) => { let s = v, c = 1; for (const j of nb[i]) { s += kk[j]; c++; } return s / c; });
  // Against the body's own roundness (a round body is convex all over): what stands out from it.
  const med = kk.slice().sort((a, b) => a - b)[kk.length >> 1] || 0;
  const sorted = kk.map((v) => Math.abs(v - med)).sort((a, b) => a - b), k95 = sorted[Math.floor(sorted.length * 0.95)] || 1;
  const curvW = kk.map((v) => Math.max(-1, Math.min(1, (v - med) / k95)));
  // The model's size, for ray lengths and the variation's scale.
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of WP) for (let q = 0; q < 3; q++) { lo[q] = Math.min(lo[q], p[q]); hi[q] = Math.max(hi[q], p[q]); }
  const size = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1;
  const N = S * S, R = {
    S, size, cover: new Uint8Array(N), pos: new Float32Array(N * 3), nrm: new Float32Array(N * 3), gx: new Float32Array(N), gy: new Float32Array(N),
    tilt: new Float32Array(N), ao: new Float32Array(N).fill(1), curv: new Float32Array(N), thick: new Float32Array(N).fill(1),
  };
  const down = [0, -1, 0];
  for (const t of M.fur) {
    const vi = t.map((c) => c[0]), P3 = vi.map((v) => P[v]), Nn = vi.map((v) => NW[W[v]]), Kc = vi.map((v) => curvW[W[v]]);
    const uv = t.map((c) => M.T[c[1]]);
    const e1 = sub(P3[1], P3[0]), e2 = sub(P3[2], P3[0]);
    const d1 = [uv[1][0] - uv[0][0], uv[1][1] - uv[0][1]], d2 = [uv[2][0] - uv[0][0], uv[2][1] - uv[0][1]];
    const det = d1[0] * d2[1] - d2[0] * d1[1];
    if (Math.abs(det) < 1e-14) continue;
    const Tu = e1.map((x, q) => (x * d2[1] - e2[q] * d1[1]) / det), Tv = e2.map((x, q) => (x * d1[0] - e1[q] * d2[0]) / det);
    const g00 = dot(Tu, Tu), g01 = dot(Tu, Tv), g11 = dot(Tv, Tv), gd = g00 * g11 - g01 * g01;
    if (Math.abs(gd) < 1e-20) continue;
    const px = uv.map(([u, v]) => [u * S, (1 - v) * S]);
    const area = (px[1][0] - px[0][0]) * (px[2][1] - px[0][1]) - (px[2][0] - px[0][0]) * (px[1][1] - px[0][1]);
    if (Math.abs(area) < 1e-9) continue;
    const x0 = Math.max(0, Math.floor(Math.min(px[0][0], px[1][0], px[2][0]))), x1 = Math.min(S - 1, Math.ceil(Math.max(px[0][0], px[1][0], px[2][0])));
    const y0 = Math.max(0, Math.floor(Math.min(px[0][1], px[1][1], px[2][1]))), y1 = Math.min(S - 1, Math.ceil(Math.max(px[0][1], px[1][1], px[2][1])));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const p = [x + 0.5, y + 0.5];
      const w0 = ((px[1][0] - p[0]) * (px[2][1] - p[1]) - (px[2][0] - p[0]) * (px[1][1] - p[1])) / area;
      const w1 = ((px[2][0] - p[0]) * (px[0][1] - p[1]) - (px[0][0] - p[0]) * (px[2][1] - p[1])) / area, w2 = 1 - w0 - w1;
      if (w0 < -1e-3 || w1 < -1e-3 || w2 < -1e-3) continue;
      const i = y * S + x, n = unit([0, 1, 2].map((q) => w0 * Nn[0][q] + w1 * Nn[1][q] + w2 * Nn[2][q]));
      for (let q = 0; q < 3; q++) { R.pos[i * 3 + q] = w0 * P3[0][q] + w1 * P3[1][q] + w2 * P3[2][q]; R.nrm[i * 3 + q] = n[q]; }
      R.curv[i] = w0 * Kc[0] + w1 * Kc[1] + w2 * Kc[2];
      // Down, laid flat on the skin, written in the map's directions (as the groom: y runs down).
      const dn = dot(down, n), d = down.map((c, q) => c - dn * n[q]), tl = Math.hypot(d[0], d[1], d[2]);
      const r0 = dot(d, Tu), r1 = dot(d, Tv), a = (g11 * r0 - g01 * r1) / gd, b = (g00 * r1 - g01 * r0) / gd, l = Math.hypot(a, b) || 1;
      R.gx[i] = a / l; R.gy[i] = -b / l; R.tilt[i] = tl;
      R.cover[i] = 1;
    }
  }
  // Openness and thickness by rays, on a half-size grid (the body's scale), then spread back.
  const B = bvh(P, M.all), H = Math.max(64, S >> 1), RAYS = 24, reach = size * 0.25;
  const aoH = new Float32Array(H * H).fill(1), thH = new Float32Array(H * H).fill(1), hasH = new Uint8Array(H * H);
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let y = 0; y < H; y++) for (let x = 0; x < H; x++) {
    const sx = Math.min(S - 1, Math.floor(((x + 0.5) / H) * S)), sy = Math.min(S - 1, Math.floor(((y + 0.5) / H) * S)), i = sy * S + sx;
    if (!R.cover[i]) continue;
    const o = [R.pos[i * 3], R.pos[i * 3 + 1], R.pos[i * 3 + 2]], n = [R.nrm[i * 3], R.nrm[i * 3 + 1], R.nrm[i * 3 + 2]];
    const t1 = unit(Math.abs(n[0]) < 0.9 ? cross(n, [1, 0, 0]) : cross(n, [0, 1, 0])), t2 = cross(n, t1);
    let occ = 0, th = 0, thn = 0;
    const rot = ((x * 73 + y * 151) % 97) / 97 * 6.283;
    for (let k = 0; k < RAYS; k++) {
      // Cosine-weighted directions over the hemisphere (spiral), turned a little per pixel.
      const r = Math.sqrt((k + 0.5) / RAYS), ph = k * golden + rot, cz = Math.sqrt(1 - r * r);
      const dl = [0, 1, 2].map((q) => t1[q] * r * Math.cos(ph) + t2[q] * r * Math.sin(ph));
      const dOut = unit(dl.map((v, q) => v + n[q] * cz)), dIn = unit(dl.map((v, q) => v * 0.6 - n[q] * cz));
      const h = cast(B, o.map((v, q) => v + n[q] * size * 1e-4), dOut, reach);
      if (h < Infinity) occ += 1 - h / reach;
      const hi2 = cast(B, o.map((v, q) => v - n[q] * size * 1e-4), dIn, size);
      if (hi2 < Infinity) { th += hi2; thn++; }
    }
    const j = y * H + x;
    aoH[j] = Math.max(0, 1 - (occ / RAYS) * 1.6);
    thH[j] = thn ? Math.min(1, th / thn / (size * 0.2)) : 1;
    hasH[j] = 1;
  }
  // Smoothed (the rays leave a fine grain), each sample with its neighbours on the model.
  for (let pass = 0; pass < 2; pass++) for (const A of [aoH, thH]) {
    const src = A.slice();
    for (let j = 0; j < H * H; j++) {
      if (!hasH[j]) continue;
      const x = j % H, y = (j / H) | 0;
      let s1 = src[j] * 2, c = 2;
      for (const k of [x > 0 ? j - 1 : -1, x < H - 1 ? j + 1 : -1, y > 0 ? j - H : -1, y < H - 1 ? j + H : -1]) if (k >= 0 && hasH[k]) { s1 += src[k]; c++; }
      A[j] = s1 / c;
    }
  }
  // Spread into the pixels round each sample that have none (island edges), then up to S.
  for (let pass = 0; pass < 3; pass++) {
    const was = hasH.slice();
    for (let j = 0; j < H * H; j++) {
      if (was[j]) continue;
      const x = j % H, y = (j / H) | 0;
      let s1 = 0, s2 = 0, c = 0;
      for (const k of [x > 0 ? j - 1 : -1, x < H - 1 ? j + 1 : -1, y > 0 ? j - H : -1, y < H - 1 ? j + H : -1]) if (k >= 0 && was[k]) { s1 += aoH[k]; s2 += thH[k]; c++; }
      if (c) { aoH[j] = s1 / c; thH[j] = s2 / c; hasH[j] = 1; }
    }
  }
  const at = (A, u, v) => {
    const fx = Math.max(0, u * H - 0.5), fy = Math.max(0, v * H - 0.5), x0 = Math.min(H - 1, Math.floor(fx)), y0 = Math.min(H - 1, Math.floor(fy));
    const x1 = Math.min(H - 1, x0 + 1), y1 = Math.min(H - 1, y0 + 1), tx = fx - x0, ty = fy - y0;
    return (A[y0 * H + x0] * (1 - tx) + A[y0 * H + x1] * tx) * (1 - ty) + (A[y1 * H + x0] * (1 - tx) + A[y1 * H + x1] * tx) * ty;
  };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x;
    if (!R.cover[i]) continue;
    R.ao[i] = at(aoH, (x + 0.5) / S, (y + 0.5) / S); R.thick[i] = at(thH, (x + 0.5) / S, (y + 0.5) / S);
  }
  R.aoH = aoH; R.H = H;
  cache.clear(); cache.set(key, R);
  return R;
}

export const BODY_KEYS = ["gravity", "bodyVary", "bodyAO", "bodyCurv", "bodyThick"];
export const bodyOn = (g) => BODY_KEYS.some((k) => (+g[k] || 0) > 0);

// The groom (from fur_bake's groomOf, never changed) with the body's effects laid on: a copy.
export function bodyGroom(GR, BM, g, seed = 1) {
  const S = GR.S, N = S * S, out = { ...GR, key: `${GR.key}|body|${BODY_KEYS.map((k) => +g[k] || 0).join(",")}|${seed}` };
  for (const k of ["dx", "dy", "len", "dens", "clump", "lift"]) out[k] = GR[k].slice();
  const grav = +g.gravity || 0, vary = +g.bodyVary || 0, ao = +g.bodyAO || 0, cv = +g.bodyCurv || 0, th = +g.bodyThick || 0;
  const f = 3.5 / BM.size, sc = BM.S / S;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, j = Math.min(BM.S - 1, Math.floor((y + 0.5) * sc)) * BM.S + Math.min(BM.S - 1, Math.floor((x + 0.5) * sc));
    if (!BM.cover[j]) continue;
    let len = out.len[i], dens = out.dens[i], clump = out.clump[i], lift = out.lift[i];
    if (grav > 0) {
      // Long hair hangs: more where the skin is steep (flanks, under the belly), and the longer
      // the hair the more it gives; on top of the back there is nowhere to fall.
      const k = Math.min(1, grav * BM.tilt[j] * Math.min(1.2, 0.35 + 0.55 * len));
      let dx = out.dx[i] + (BM.gx[j] - out.dx[i]) * k, dy = out.dy[i] + (BM.gy[j] - out.dy[i]) * k;
      const l = Math.hypot(dx, dy);
      if (l > 1e-4) { out.dx[i] = dx / l; out.dy[i] = dy / l; }
      lift *= 1 - 0.4 * k;
    }
    if (vary > 0) {
      const p = [BM.pos[j * 3], BM.pos[j * 3 + 1], BM.pos[j * 3 + 2]];
      const a = fbm3(p, f, seed * 7 + 1), b = fbm3(p, f * 1.7, seed * 7 + 2), c = fbm3(p, f * 2.3, seed * 7 + 3);
      len *= 1 + 0.4 * vary * a;
      dens *= 1 - 0.35 * vary * Math.max(0, b);
      clump = Math.min(1, clump + 0.45 * vary * Math.max(0, c));
    }
    if (ao > 0) {
      const o = 1 - BM.ao[j];
      len *= 1 - 0.5 * ao * o; clump = Math.min(1, clump + 0.6 * ao * o); lift *= 1 - ao * o; dens *= 1 - 0.15 * ao * o;
    }
    if (cv > 0) {
      const c = BM.curv[j];
      if (c > 0) { len *= 1 - 0.55 * cv * c; dens *= 1 - 0.45 * cv * c; }
      else { clump = Math.min(1, clump - 0.55 * cv * c); len *= 1 - 0.12 * cv * c; }
    }
    if (th > 0) {
      const t = 1 - BM.thick[j];
      dens *= 1 - 0.5 * th * t; len *= 1 - 0.4 * th * t;
    }
    out.len[i] = Math.max(0.02, Math.min(2, len)); out.dens[i] = Math.max(0, Math.min(2, dens));
    out.clump[i] = Math.max(0, clump); out.lift[i] = Math.max(0, Math.min(1, lift));
  }
  return out;
}

// After the bake: darker roots and a deeper AO in the creases (the maps are n x n, RGBA bytes).
export function bodyShade(r, n, BM, g) {
  const ao = +g.bodyAO || 0;
  if (ao <= 0) return;
  const H = BM.H, A = BM.aoH;
  for (let y = 0; y < n; y++) {
    const fy = Math.max(0, ((y + 0.5) / n) * H - 0.5), y0 = Math.min(H - 1, Math.floor(fy)), y1 = Math.min(H - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < n; x++) {
      const fx = Math.max(0, ((x + 0.5) / n) * H - 0.5), x0 = Math.min(H - 1, Math.floor(fx)), x1 = Math.min(H - 1, x0 + 1), tx = fx - x0;
      const v = (A[y0 * H + x0] * (1 - tx) + A[y0 * H + x1] * tx) * (1 - ty) + (A[y1 * H + x0] * (1 - tx) + A[y1 * H + x1] * tx) * ty;
      const o = 1 - v;
      if (o <= 0.002) continue;
      const i = (y * n + x) * 4, kAO = 1 - 0.85 * ao * o, kC = 1 - 0.35 * ao * o;
      r.orm[i] *= kAO;
      r.alb[i] *= kC; r.alb[i + 1] *= kC; r.alb[i + 2] *= kC;
    }
  }
}
