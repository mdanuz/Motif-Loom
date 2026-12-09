// Seams, taken care of from the mesh. A groomed fur is drawn flat on the UV layout, so a hair that
// reaches the edge of a UV island stops there, and nothing carries on into the island on the
// other side of the seam: the cut shows as a line on the model. The mesh knows which island edges
// meet on the surface. For every seam edge we work out how the other side lies against this one
// (a similarity: turn, scale and perhaps a flip, matching the edge's two ends), and give each
// pixel just outside the island a portal: the pixel inside the other island that is the same
// point on the model.
//
// The baker then
//   1. fills the band outside each island with what lies across the seam (the way the hair lies,
//      its length, density, clumps, and the markings), so hairs grow on over the edge as they
//      would on the model;
//   2. after drawing, carries the hairs that crossed the edge home into the other island, the
//      higher hair on top, so hairs overlap the seam as real fur does instead of stopping at it;
//   3. fills the band outside each island with what is across the seam, so the texture is the
//      same on both sides of the cut when Painter samples it (and its mipmaps blend it).
//
// Needs mesh.obj in the groom folder (Painter writes it on Groom…).

import fs from "node:fs";

// The OBJ's faces as UV triangles (pixel space: x right, y down, as the maps are stored) with
// their corners' welded positions. Only the faces of one material (texture set) when it has them.
function readOBJ(text, textureSet) {
  const V = [], T = [], faces = [];
  let mtl = "", any = false;
  const groups = new Map();
  for (const line of text.split("\n")) {
    const p = line.trim().split(/\s+/);
    if (p[0] === "v") V.push(`${(+p[1]).toFixed(4)},${(+p[2]).toFixed(4)},${(+p[3]).toFixed(4)}`);
    else if (p[0] === "vt") T.push([+p[1], +p[2]]);
    else if (p[0] === "usemtl") { mtl = p.slice(1).join(" "); any = true; }
    else if (p[0] === "f") {
      const c = p.slice(1).map((q) => q.split("/")).map((a) => [(+a[0] > 0 ? +a[0] - 1 : V.length + +a[0]), a[1] ? (+a[1] > 0 ? +a[1] - 1 : T.length + +a[1]) : -1]);
      for (let k = 1; k + 1 < c.length; k++) {
        const f = [c[0], c[k], c[k + 1]];
        if (f.some((x) => x[1] < 0)) continue;
        if (!groups.has(mtl)) groups.set(mtl, []);
        groups.get(mtl).push(f);
      }
    }
  }
  if (any && textureSet && groups.has(textureSet)) faces.push(...groups.get(textureSet));
  else for (const g of groups.values()) faces.push(...g);
  const weld = new Map(), W = V.map((k) => (weld.has(k) ? weld.get(k) : (weld.set(k, weld.size), weld.size - 1)));
  return faces.map((f) => f.map(([v, t]) => ({ w: W[v], u: T[t][0], v: T[t][1] })));
}

// Complex helpers for the similarity maps (points as [x, y]).
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const div = (a, b) => { const d = b[0] * b[0] + b[1] * b[1] || 1e-12; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
const conj = (a) => [a[0], -a[1]];
const cross = (a, b) => a[0] * b[1] - a[1] * b[0];

const cache = new Map();

// Portals for an n x n map: for each pixel outside the islands near a seam, src (the pixel inside
// the other island that is the same point on the model, or -1), M (2 x 2, turns a direction at
// src into this pixel's frame: m00 m01 m10 m11) and dist (pixels from the seam). W is the band's
// width in pixels. inside marks the islands.
export function seamPortals(objFile, n, W, textureSet = "") {
  const key = `${objFile}|${fs.statSync(objFile).mtimeMs}|${n}|${W}|${textureSet}`;
  if (cache.has(key)) return cache.get(key);
  const tris = readOBJ(fs.readFileSync(objFile, "utf8"), textureSet);
  const N = n * n, inside = new Uint8Array(N);
  const P = (c) => [c.u * n, (1 - c.v) * n];
  // The islands.
  for (const t of tris) {
    const [a, b, c] = t.map(P);
    const area = cross(sub(b, a), sub(c, a));
    if (Math.abs(area) < 1e-9) continue;
    const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), x1 = Math.min(n - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
    const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), y1 = Math.min(n - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const p = [x + 0.5, y + 0.5];
      const w0 = cross(sub(b, p), sub(c, p)) / area, w1 = cross(sub(c, p), sub(a, p)) / area, w2 = 1 - w0 - w1;
      if (w0 >= -1e-4 && w1 >= -1e-4 && w2 >= -1e-4) inside[y * n + x] = 1;
    }
  }
  // Seam edges: an edge of the model whose two faces put it in different places on the layout.
  const edges = new Map();
  tris.forEach((t, fi) => {
    for (let k = 0; k < 3; k++) {
      const A = t[k], B = t[(k + 1) % 3], C = t[(k + 2) % 3];
      const id = A.w < B.w ? `${A.w}_${B.w}` : `${B.w}_${A.w}`;
      if (!edges.has(id)) edges.set(id, []);
      edges.get(id).push({ fi, A, B, C });
    }
  });
  const recs = [];
  for (const L of edges.values()) {
    if (L.length !== 2) continue;
    const [e1, e2] = L;
    // Line the two faces' corners up by the model's point (A and B may come in either order).
    const s2 = e2.A.w === e1.A.w ? e2 : { ...e2, A: e2.B, B: e2.A };
    const same = (p, q) => Math.abs(p.u - q.u) + Math.abs(p.v - q.v) < 1e-6;
    if (same(e1.A, s2.A) && same(e1.B, s2.B)) continue;           // not a seam: the layout is joined here
    for (const [me, ot] of [[e1, s2], [s2, e1]]) {
      const P1 = P(me.A), Q1 = P(me.B), C1 = P(me.C), P2 = P(ot.A), Q2 = P(ot.B), C2 = P(ot.C);
      const e = sub(Q1, P1), len = Math.hypot(e[0], e[1]);
      if (len < 1e-6 || Math.hypot(...sub(Q2, P2)) < 1e-6) continue;
      // The other face laid against this one: its third corner must land across the edge.
      let mirror = false, a = div(e, sub(Q2, P2)), b = sub(P1, mul(a, P2));
      const C2m = [mul(a, C2)[0] + b[0], mul(a, C2)[1] + b[1]];
      if (Math.sign(cross(e, sub(C2m, P1))) === Math.sign(cross(e, sub(C1, P1)))) {
        mirror = true; a = div(e, conj(sub(Q2, P2))); b = sub(P1, mul(a, conj(P2)));
      }
      const r = Math.hypot(a[0], a[1]), c = a[0] / r, s = a[1] / r;
      // Directions at the other side, into this side's frame.
      const M = mirror ? [c, s, s, -c] : [c, -s, s, c];
      recs.push({ P1, Q1, e, len, inSide: Math.sign(cross(e, sub(C1, P1))), a, b, mirror, M });
    }
  }
  // Each pixel outside the islands takes the nearest seam edge it lies beyond.
  const best = new Float32Array(N).fill(Infinity), which = new Int32Array(N).fill(-1);
  recs.forEach((R, ri) => {
    const x0 = Math.max(0, Math.floor(Math.min(R.P1[0], R.Q1[0]) - W)), x1 = Math.min(n - 1, Math.ceil(Math.max(R.P1[0], R.Q1[0]) + W));
    const y0 = Math.max(0, Math.floor(Math.min(R.P1[1], R.Q1[1]) - W)), y1 = Math.min(n - 1, Math.ceil(Math.max(R.P1[1], R.Q1[1]) + W));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const i = y * n + x;
      if (inside[i]) continue;
      const p = [x + 0.5, y + 0.5], d = sub(p, R.P1);
      if (Math.sign(cross(R.e, d)) === R.inSide) continue;         // on the island's side of this edge
      const t = (d[0] * R.e[0] + d[1] * R.e[1]) / (R.len * R.len);
      const tc = Math.max(0, Math.min(1, t)), dist = Math.hypot(p[0] - (R.P1[0] + R.e[0] * tc), p[1] - (R.P1[1] + R.e[1] * tc));
      if (dist < W && dist < best[i]) { best[i] = dist; which[i] = ri; }
    }
  });
  const src = new Int32Array(N).fill(-1), M = new Float32Array(N * 4), dist = new Float32Array(N);
  const pairs = [];
  for (let i = 0; i < N; i++) {
    const ri = which[i];
    if (ri < 0) continue;
    const R = recs[ri], z = sub([(i % n) + 0.5, Math.floor(i / n) + 0.5], R.b);
    let q = div(z, R.a);
    if (R.mirror) q = conj(q);
    const qx = Math.floor(q[0]), qy = Math.floor(q[1]);
    if (qx < 0 || qy < 0 || qx >= n || qy >= n) continue;
    const j = qy * n + qx;
    if (!inside[j]) continue;
    src[i] = j; dist[i] = best[i];
    M.set(R.M, i * 4);
    pairs.push(i);
  }
  const out = { n, W, inside, src, M, dist, pairs: Int32Array.from(pairs), seamEdges: recs.length / 2 };
  cache.set(key, out);
  if (cache.size > 3) cache.delete(cache.keys().next().value);
  return out;
}

// Before drawing: the groom (S x S) outside the islands takes what lies across the seam, so hairs
// rooted there (and hairs leaving the island) grow the way the hair lies on the other side.
export function seamGroom(GR, SP) {
  const S = GR.S, n = SP.n, G = { ...GR, key: `${GR.key}|seams${n}` };
  for (const k of ["dx", "dy", "w", "len", "dens", "clump", "lift", "cover"]) G[k] = Float32Array.from(GR[k]);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = Math.min(n - 1, Math.floor(((y + 0.5) / S) * n)) * n + Math.min(n - 1, Math.floor(((x + 0.5) / S) * n));
    const j = SP.src[i];
    if (j < 0) continue;
    const c = y * S + x, cs = Math.min(S - 1, Math.floor((Math.floor(j / n) + 0.5) / n * S)) * S + Math.min(S - 1, Math.floor(((j % n) + 0.5) / n * S));
    const m = SP.M.subarray(i * 4, i * 4 + 4), dx = GR.dx[cs], dy = GR.dy[cs];
    G.dx[c] = m[0] * dx + m[1] * dy; G.dy[c] = m[2] * dx + m[3] * dy;
    for (const k of ["w", "len", "dens", "clump", "lift", "cover"]) G[k][c] = GR[k][cs];
  }
  return G;
}

// Before drawing: the markings outside the islands are the other side's (in place; doing it again
// changes nothing, as it only reads inside the islands).
export function seamMask(mask, SP) {
  for (const i of SP.pairs) {
    const j = SP.src[i];
    mask[i * 4] = mask[j * 4]; mask[i * 4 + 1] = mask[j * 4 + 1]; mask[i * 4 + 2] = mask[j * 4 + 2];
  }
}

// After drawing: hairs that crossed a seam go home, and the band outside takes the other side.
// maps: RGBA byte maps of the bake. Vector maps (normal, flow) are turned into each side's frame;
// the anisotropy angle is worked out again from the flow.
export function seamMaps(r, SP) {
  const { src, M, dist, pairs, W } = SP;
  const scalar = ["alb", "orm", "height", "loft", "strandId", "rootMap", "furView"].filter((k) => r[k]);
  const vector = ["nrm", "flow"].filter((k) => r[k]);
  const Z = r.loft || r.height;
  if (!Z) return;
  const orig = {};
  for (const k of [...scalar, ...vector]) orig[k] = Uint8ClampedArray.from(r[k]);
  const turn = (map, from, to, m, inverse, centre) => {
    // a direction stored at 'from' (0..255 around centre), into the frame at 'to'
    const x = map[from * 4] / 127.5 - 1, y = map[from * 4 + 1] / 127.5 - 1;
    const nx = inverse ? m[0] * x + m[2] * y : m[0] * x + m[1] * y, ny = inverse ? m[1] * x + m[3] * y : m[2] * x + m[3] * y;
    return [(nx + 1) * 127.5, (ny + 1) * 127.5];
  };
  const copy = (from, to, m, inverse, O) => {
    for (const k of scalar) { const a = O[k], b = r[k]; b[to * 4] = a[from * 4]; b[to * 4 + 1] = a[from * 4 + 1]; b[to * 4 + 2] = a[from * 4 + 2]; }
    for (const k of vector) {
      const a = O[k], b = r[k], [x, y] = turn(a, from, to, m, inverse);
      b[to * 4] = x; b[to * 4 + 1] = y; b[to * 4 + 2] = a[from * 4 + 2];
    }
    if (r.aniso && r.flow) {
      const fx = r.flow[to * 4] / 127.5 - 1, fy = r.flow[to * 4 + 1] / 127.5 - 1;
      let an = Math.atan2(-fy, fx);
      if (an < 0) an += Math.PI;
      r.aniso[to * 4] = (an / (2 * Math.PI)) * 255 + 0.5;
    }
  };
  // 0. Broad colour: soft patches of colour (variation, markings) are laid out on each island on
  //    its own, so they rarely agree across a cut. Near a seam both sides' broad colour is eased
  //    halfway toward the other's, fading out over a wide band; each hair keeps its own detail.
  levelSeams(r, orig, ["alb", "orm"].filter((k) => r[k]), SP);
  // 1. Hairs across: near a seam each side shows some of the other side's own hairs at the same
  //    point on the model (drawn in its band), whole hairs at a time, half and half at the seam
  //    and none a little way in. Choosing (not "whichever stands higher") keeps the height, the
  //    shading and the density the same as away from the seam, whichever way the hair runs.
  //    Between hairs (no strand) the choice is made pixel by pixel, at the same odds, so the
  //    side keeps its own mix of hair and gaps (choosing only hairs would lighten the seam).
  const F = Math.max(3, W * 0.7), ID = orig.strandId;
  for (const i of pairs) {
    const d = dist[i];
    if (d >= F) continue;
    const j = src[i], w = 0.5 * (1 - d / F);
    const id = ID ? ID[i * 4] | (ID[i * 4 + 1] << 8) | (ID[i * 4 + 2] << 16) : 0;
    const key = id ? id : 0x9e3779b9 ^ j;
    const h = (Math.imul(key, 2654435761) >>> 0) / 4294967296;    // the same for a whole hair
    if (h < w) copy(i, j, M.subarray(i * 4, i * 4 + 4), true, orig);
  }
  // 2. The band outside each island shows the other side as it now is.
  const now = {};
  for (const k of [...scalar, ...vector]) now[k] = r[k];
  for (const i of pairs) copy(src[i], i, M.subarray(i * 4, i * 4 + 4), false, now);
}

// Step 0 of seamMaps. For each pixel of the band outside an island (i, drawn by this island) and
// the other island's pixel at the same point (src[i]): the difference of their broad colour
// (blurred over B px, inside and band only). Pixels inside the island within R px of its band
// take half of it, less the further in.
function levelSeams(r, O, keys, SP) {
  const { n, inside, src, pairs } = SP;
  if (!keys.length || !pairs.length) return;
  const R = Math.max(3 * SP.W, Math.round(n / 64)), B = Math.max(6, Math.round(n / 256));
  const N = n * n, valid = new Float32Array(N);
  for (let i = 0; i < N; i++) if (inside[i]) valid[i] = 1;
  for (const i of pairs) valid[i] = 1;
  const blur = (a) => {                                     // box blur, rows then columns
    const t = new Float32Array(N), u = new Float32Array(N);
    for (let y = 0; y < n; y++) {
      const o = y * n;
      let s = 0;
      for (let x = 0; x <= B && x < n; x++) s += a[o + x];
      for (let x = 0; x < n; x++) {
        t[o + x] = s;
        if (x + B + 1 < n) s += a[o + x + B + 1];
        if (x - B >= 0) s -= a[o + x - B];
      }
    }
    for (let x = 0; x < n; x++) {
      let s = 0;
      for (let y = 0; y <= B && y < n; y++) s += t[y * n + x];
      for (let y = 0; y < n; y++) {
        u[y * n + x] = s;
        if (y + B + 1 < n) s += t[(y + B + 1) * n + x];
        if (y - B >= 0) s -= t[(y - B) * n + x];
      }
    }
    return u;
  };
  const wv = blur(valid);
  // Nearest band pixel of its own island, for pixels inside within R (a breadth-first walk).
  const from = new Int32Array(N).fill(-1), steps = new Uint16Array(N);
  let front = [];
  for (const i of pairs) { from[i] = i; front.push(i); }
  for (let d = 1; d <= R && front.length; d++) {
    const next = [];
    for (const i of front) {
      const x = i % n, y = (i / n) | 0;
      for (const j of [x > 0 ? i - 1 : -1, x < n - 1 ? i + 1 : -1, y > 0 ? i - n : -1, y < n - 1 ? i + n : -1]) {
        if (j < 0 || !inside[j] || from[j] >= 0) continue;
        from[j] = from[i]; steps[j] = d; next.push(j);
      }
    }
    front = next;
  }
  for (const k of keys) {
    const a = O[k], out = r[k];
    for (let c = 0; c < 3; c++) {
      const ch = new Float32Array(N);
      for (let i = 0; i < N; i++) if (valid[i]) ch[i] = a[i * 4 + c];
      const lp = blur(ch), mean = (i) => (wv[i] > 0 ? lp[i] / wv[i] : a[i * 4 + c]);
      const D = new Float32Array(N);
      for (const i of pairs) D[i] = mean(src[i]) - mean(i);
      for (let j = 0; j < N; j++) {
        const i = from[j];
        if (i < 0 || !inside[j]) continue;
        const f = 0.5 * (1 - steps[j] / (R + 1));
        out[j * 4 + c] = Math.max(0, Math.min(255, out[j * 4 + c] + D[i] * f));
      }
    }
  }
}

// The model's mirror plane, if it has one: { ax: 0 (x) or 2 (z), c: where it crosses }, when
// nearly every point has a twin across it (within 1% of the model's size).
function mirrorAxis(pos, lo, hi) {
  const tol = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) * 0.01 || 1e-6;
  const grid = new Map(), cell = (p) => p.map((x) => Math.floor(x / tol));
  pos.forEach((p, i) => { const k = cell(p).join(","); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); });
  const near = (q) => {
    const c = cell(q);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let d = -1; d <= 1; d++) {
      const L = grid.get(`${c[0] + a},${c[1] + b},${c[2] + d}`);
      if (L) for (const i of L) { const p = pos[i]; if (Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < tol) return true; }
    }
    return false;
  };
  const step = Math.max(1, Math.floor(pos.length / 4000));
  let best = null;
  for (const ax of [0, 2]) for (const c of [0, (lo[ax] + hi[ax]) / 2]) {
    let hit = 0, n = 0;
    for (let i = 0; i < pos.length; i += step) { const q = [...pos[i]]; q[ax] = 2 * c - q[ax]; n++; if (near(q)) hit++; }
    if (hit / n > 0.9 && (!best || hit / n > best.score)) best = { ax, c, score: hit / n };
  }
  return best;
}

// A coat combed over the model when nothing is groomed: the hair runs from the head toward the
// tail along the body and down the legs, the face and the flanks, the way an animal's coat lies.
// Worked out in 3D (a comb direction laid flat on the surface everywhere), so it is the same on
// both sides of every UV seam, where a tile repeated over the layout turns with each island.
// Returns groom channels (S x S) like a groom from the Fur groom view.
export function autoGroom(objFile, S, textureSet = "") {
  const key = `auto2|${objFile}|${fs.statSync(objFile).mtimeMs}|${S}|${textureSet}`;
  if (cache.has(key)) return cache.get(key);
  const tris = readOBJ(fs.readFileSync(objFile, "utf8"), textureSet);
  // Positions by welded point, from the OBJ again (readOBJ keeps only the weld ids).
  const pos = [], seen = new Map();
  for (const line of fs.readFileSync(objFile, "utf8").split("\n")) {
    const p = line.trim().split(/\s+/);
    if (p[0] !== "v") continue;
    const k = `${(+p[1]).toFixed(4)},${(+p[2]).toFixed(4)},${(+p[3]).toFixed(4)}`;
    if (!seen.has(k)) { seen.set(k, pos.length); pos.push([+p[1], +p[2], +p[3]]); }
  }
  // Smooth normals per point.
  const nrm = pos.map(() => [0, 0, 0]);
  const vsub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };
  for (const t of tris) {
    const n = vcross(vsub(pos[t[1].w], pos[t[0].w]), vsub(pos[t[2].w], pos[t[0].w]));
    for (const c of t) for (let q = 0; q < 3; q++) nrm[c.w][q] += n[q];
  }
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of pos) for (let q = 0; q < 3; q++) { lo[q] = Math.min(lo[q], p[q]); hi[q] = Math.max(hi[q], p[q]); }
  // The model's mirror (left and right), if it has one: across x or z, at 0 or the middle.
  // The comb then runs in that plane, so both sides lie as mirror images of each other.
  const mirror = mirrorAxis(pos, lo, hi);
  // The body: the longer of the two level axes (y is up), never the mirror's; the head is the end
  // that stands higher.
  const ax = mirror ? 2 - mirror.ax : hi[0] - lo[0] >= hi[2] - lo[2] ? 0 : 2, span = hi[ax] - lo[ax] || 1;
  const back = [0, 0, 0];
  let comb;
  if (mirror && hi[1] - lo[1] > 1.1 * span) {
    // Standing up (a toy, a figure): the hair falls down, a little toward the back. A standing
    // model faces +z (Maya's and Painter's front, and Blender's once exported y-up).
    back[ax] = -1;
    comb = unit([back[0] * 0.35, -1, back[2] * 0.35]);
  } else {
    let topA = -Infinity, topB = -Infinity;
    for (const p of pos) {
      const f = (p[ax] - lo[ax]) / span;
      if (f < 0.25) topA = Math.max(topA, p[1]);
      if (f > 0.75) topB = Math.max(topB, p[1]);
    }
    back[ax] = topA > topB ? 1 : -1;                                // from the head toward the tail
    comb = unit([back[0], -0.8, back[2]]);
  }
  const N = S * S, G = { dx: new Float32Array(N), dy: new Float32Array(N), w: new Float32Array(N), len: new Float32Array(N).fill(1),
    dens: new Float32Array(N).fill(1), clump: new Float32Array(N), lift: new Float32Array(N), cover: new Float32Array(N) };
  for (const t of tris) {
    const P3 = t.map((c) => pos[c.w]), Nn = t.map((c) => unit(nrm[c.w]));
    const uv = t.map((c) => [c.u, c.v]);
    const e1 = vsub(P3[1], P3[0]), e2 = vsub(P3[2], P3[0]);
    const d1 = [uv[1][0] - uv[0][0], uv[1][1] - uv[0][1]], d2 = [uv[2][0] - uv[0][0], uv[2][1] - uv[0][1]];
    const det = d1[0] * d2[1] - d2[0] * d1[1];
    if (Math.abs(det) < 1e-14) continue;
    const Tu = e1.map((x, q) => (x * d2[1] - e2[q] * d1[1]) / det), Tv = e2.map((x, q) => (x * d1[0] - e1[q] * d2[0]) / det);
    const g = [[vdot(Tu, Tu), vdot(Tu, Tv)], [vdot(Tu, Tv), vdot(Tv, Tv)]], gd = g[0][0] * g[1][1] - g[0][1] * g[1][0];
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
      const n = unit([0, 1, 2].map((q) => w0 * Nn[0][q] + w1 * Nn[1][q] + w2 * Nn[2][q]));
      // The comb laid flat on the surface, then written in the layout's directions (u, v).
      const dn = vdot(comb, n), d = comb.map((c, q) => c - dn * n[q]);
      const r0 = vdot(d, Tu), r1 = vdot(d, Tv);
      const a = (g[1][1] * r0 - g[0][1] * r1) / gd, b = (g[0][0] * r1 - g[0][1] * r0) / gd;
      const l = Math.hypot(a, -b) || 1, i = y * S + x;
      G.dx[i] = a / l; G.dy[i] = -b / l; G.w[i] = 1; G.cover[i] = 1;        // pixel y runs down, against v
    }
  }
  // Outside the islands: the nearest inside direction, so hairs leaving an edge keep their way
  // (the seams then carry them across).
  let front = [];
  for (let i = 0; i < N; i++) if (G.w[i]) front.push(i);
  const done = Uint8Array.from(G.w, (v) => (v ? 1 : 0));
  for (let ring = 0; ring < 24 && front.length; ring++) {
    const next = [];
    for (const i of front) {
      const x = i % S, y = (i / S) | 0;
      for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const X = x + ox, Y = y + oy;
        if (X < 0 || Y < 0 || X >= S || Y >= S) continue;
        const j = Y * S + X;
        if (done[j]) continue;
        done[j] = 1; G.dx[j] = G.dx[i]; G.dy[j] = G.dy[i]; G.w[j] = 1; G.cover[j] = 1;
        next.push(j);
      }
    }
    front = next;
  }
  cache.set(key, G);
  return G;
}
