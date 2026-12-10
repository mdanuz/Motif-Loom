// Fur groom: a live view of fur on a model (the mesh from Substance Painter), groomed with
// flow arrows (a few arrows set the way the whole coat lies) and brushes: Comb, Part, Smooth,
// Noise, Twist, Clump, Fluff, Length, Density and Erase, and Freeze (protects areas from all of them).
//
// The fur here is drawn live on the GPU as shells (copies of the surface stacked outward), with
// each strand found in the fragment shader from a grid of cells, so every brush stroke shows at
// once. It is a preview: Bake writes the groom (groom.bin) beside the mesh, and the Painter fur
// generator bakes the real strands from it (tools/fur_bake.mjs) onto the fur layer.
//
// Opened by the Painter panel's Groom button as groom.html?g=<folder>, the folder under
// exports/_painter_fur/groom/ that holds mesh.obj (exported by Painter) and fur.json (the fur's
// settings, rewritten by the panel when they change). Without ?g, Open OBJ loads a mesh.
import { presetMaterial, MATERIAL_PRESETS, fbm } from "./material.js";
import { marksFn, decodeGroom, followMask } from "./furmarks.js";
import { makeAtlas, buildCards, exportCards, meshOf, KINDS, CARD_DEFAULTS, CARD_PRESETS, cardPreset, layerDefaults } from "./groomcards.js";
import { hexRGB } from "./util.js";

const $ = (id) => document.getElementById(id);
const G = new URLSearchParams(location.search).get("g") || "";
const BASE = G ? `/exports/_painter_fur/groom/${encodeURIComponent(G)}/` : "";
const S = 512;                       // groom resolution over the UV layout
const N = S * S;

// ---- Groom data -------------------------------------------------------------------

const groom = { dx: new Float32Array(N), dy: new Float32Array(N), w: new Float32Array(N), len: new Float32Array(N),
  dens: new Float32Array(N), clump: new Float32Array(N), lift: new Float32Array(N), cover: new Uint8Array(N) };
let comb = Math.PI / 2;              // the fur's own comb angle (image space: +y is down the map)
function resetGroom(i0 = 0, i1 = N) {
  for (let i = i0; i < i1; i++) {
    groom.dx[i] = 1; groom.dy[i] = 0; groom.w[i] = 0;          // no turn from the flow
    groom.len[i] = 1; groom.dens[i] = 1; groom.clump[i] = 0; groom.lift[i] = 0;
  }
}
resetGroom();
// Freeze: 0 free, 1 frozen. Brushes and guide lines leave frozen areas as they are.
const freeze = new Float32Array(N);
// The way the coat lies before any brush: the fur's comb angle, or the flow arrows' field.
const baseX = new Float32Array(N).fill(0), baseY = new Float32Array(N).fill(1);
// A brush stroke is kept as a turn from the flow (dx, dy: cos and sin of the turn; w: how much
// of it), like an operator stacked on the arrows' Surface Comb: moving or adding an arrow still
// turns combed fur, with the combing carried along on top of it.
const effOf = (dx, dy, w, i) => {
  const a = Math.atan2(baseY[i], baseX[i]) + w * Math.atan2(dy, dx);
  return [Math.cos(a), Math.sin(a)];
};
const effDir = (i) => effOf(groom.dx[i], groom.dy[i], groom.w[i], i);
// Store an absolute direction at i as its turn from the flow there.
function setRel(i, x, y, w) {
  const l = Math.hypot(x, y);
  if (l < 1e-6) return;
  let d = Math.atan2(y, x) - Math.atan2(baseY[i], baseX[i]);
  d = Math.atan2(Math.sin(d), Math.cos(d));
  groom.dx[i] = Math.cos(d); groom.dy[i] = Math.sin(d); groom.w[i] = w;
}
// Grooms saved before held absolute directions: turn them into turns from the current flow.
function toRelative() { for (let i = 0; i < N; i++) if (groom.w[i] > 0) setRel(i, groom.dx[i], groom.dy[i], 1); }
// Turn the hair at i toward direction (tx, ty) by share k of the angle between them. Turning
// (not blending the two) lets it go all the way round, as Alt-comb needs.
function turnTo(i, tx, ty, k) {
  const [ex, ey] = effDir(i), a = Math.atan2(ey, ex);
  let d = Math.atan2(ty, tx) - a;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  if (Math.abs(d) > Math.PI - 0.02) d = Math.PI - 0.02;
  const b = a + d * k;
  setDir(i, Math.cos(b), Math.sin(b));
}
const setDir = (i, x, y) => setRel(i, x, y, 1);

const b8 = (v) => Math.max(0, Math.min(255, Math.round(v)));
function encode() {
  const out = new Uint8Array(N * 8);
  for (let i = 0; i < N; i++) {
    const o = i * 8;
    out[o] = b8((groom.dx[i] + 1) * 127.5); out[o + 1] = b8((groom.dy[i] + 1) * 127.5); out[o + 2] = b8(groom.w[i] * 255);
    out[o + 3] = b8((groom.len[i] / 2) * 255); out[o + 4] = b8(groom.dens[i] * 127.5);   // 0..2 (dens2) out[o + 5] = b8(groom.clump[i] * 255);
    out[o + 6] = b8(groom.lift[i] * 255); out[o + 7] = groom.cover[i] ? 255 : 0;
  }
  return out;
}
// What Painter bakes: the direction each point ends up with (arrows and brushes together).
function encodeExport() {
  const out = encode();
  for (let i = 0; i < N; i++) {
    const [ex, ey] = effDir(i), o = i * 8;
    out[o] = b8((ex + 1) * 127.5); out[o + 1] = b8((ey + 1) * 127.5); out[o + 2] = arrows.length ? 255 : out[o + 2];
  }
  return out;
}
// The brushes' own directions (dx, dy, w), kept apart from the arrows so the arrows can still move later.
function editLayer() {
  const b = new Uint8Array(N * 3);
  for (let i = 0; i < N; i++) { b[i * 3] = b8((groom.dx[i] + 1) * 127.5); b[i * 3 + 1] = b8((groom.dy[i] + 1) * 127.5); b[i * 3 + 2] = b8(groom.w[i] * 255); }
  return b64(b);
}
function b64(b) {
  let t = "";
  for (let k = 0; k < b.length; k += 0x8000) t += String.fromCharCode.apply(null, b.subarray(k, k + 0x8000));
  return btoa(t);
}
function readEditLayer(b64) {
  const t = atob(b64);
  if (t.length !== N * 3) return;
  for (let i = 0; i < N; i++) {
    groom.dx[i] = t.charCodeAt(i * 3) / 127.5 - 1; groom.dy[i] = t.charCodeAt(i * 3 + 1) / 127.5 - 1; groom.w[i] = t.charCodeAt(i * 3 + 2) / 255;
  }
}
// dens2: the bytes hold density 0..2 (everything saved since; undo snapshots too), else 0..1.
function decodeInto(bytes, dens2 = true) {
  const d = decodeGroom(bytes, S, 1, "", dens2 ? 2 : 1);
  for (const k of ["dx", "dy", "w", "len", "dens", "clump", "lift"]) groom[k].set(d[k]);
}

// ---- Undo ---------------------------------------------------------------------------

// Painted markings over the UV layout (MP x MP, finer than the groom so stripe edges stay crisp):
// per pixel ink added, generated markings cleared, pale added (0..255 each).
const MP = 1024, markPaint = new Uint8Array(MP * MP * 3);
const undo = [], redo = [];
let dirty = false;
const snapshot = () => ({ g: encode(), a: JSON.stringify(arrows), pt: JSON.stringify(partings), f: Uint8Array.from(freeze, (v) => Math.round(v * 255)), mp: markPaint.slice(),
  cd: cardDens.slice(), cl: cardLen.slice(), ce: JSON.stringify(cardEdits) });
function pushUndo() { undo.push(snapshot()); if (undo.length > 20) undo.shift(); redo.length = 0; syncButtons(); }
function stepHistory(from, to) {
  if (!from.length) return;
  to.push(snapshot());
  const e = from.pop();
  decodeInto(e.g); arrows = JSON.parse(e.a); partings = JSON.parse(e.pt || "[]"); selArrow = null; renderBrush(); for (let i = 0; i < N; i++) freeze[i] = e.f[i] / 255; flowField();
  if (e.mp) { markPaint.set(e.mp); uploadMarks(); }
  if (e.cd) { cardDens.set(e.cd); cardLen.set(e.cl); cardEdits = JSON.parse(e.ce); selCard = null; renderBrush(); saveCardsLocal(); }
  upload(); markDirty(); syncButtons();
}

// ---- Flow arrows -----------------------------------------------------------------------
// Like Ornatrix's Surface Comb: a few arrows placed on the model set the way the whole coat
// lies. Every point takes the arrows' directions, the nearer arrows counting far more (distance
// measured on the model in 3D, so the flow carries across UV seams), laid flat on the surface
// there. Brush strokes then refine it on top.
let arrows = [];                  // {p, d, n}: position, direction along the surface, normal (model space)
let partings = [];                // {id, pts: [{p, d, n}]}: lines the flow does not blend across
let surf = null;                  // per groom pixel: position and the surface's change per u and per v
function surfaceMap(m) {
  const pos = new Float32Array(N * 3), tu = new Float32Array(N * 3), tv = new Float32Array(N * 3), has = new Uint8Array(N);
  const tri = new Int32Array(N), b1 = new Float32Array(N), b2 = new Float32Array(N);
  for (let t = 0; t < m.furCount; t += 3) {
    const a = m.I[t], b = m.I[t + 1], c = m.I[t + 2];
    const ua = m.UV[a * 2] * S, va = m.UV[a * 2 + 1] * S, ub = m.UV[b * 2] * S, vb = m.UV[b * 2 + 1] * S, uc = m.UV[c * 2] * S, vc = m.UV[c * 2 + 1] * S;
    const det = (ub - ua) * (vc - va) - (uc - ua) * (vb - va);
    if (Math.abs(det) < 1e-9) continue;
    const e1 = [0, 1, 2].map((q) => m.P[b * 3 + q] - m.P[a * 3 + q]), e2 = [0, 1, 2].map((q) => m.P[c * 3 + q] - m.P[a * 3 + q]);
    const du1 = (ub - ua) / S, dv1 = (vb - va) / S, du2 = (uc - ua) / S, dv2 = (vc - va) / S, f = 1 / (du1 * dv2 - du2 * dv1);
    const Tu = [0, 1, 2].map((q) => f * (e1[q] * dv2 - e2[q] * dv1)), Tv = [0, 1, 2].map((q) => f * (e2[q] * du1 - e1[q] * du2));
    const x0 = Math.max(0, Math.floor(Math.min(ua, ub, uc))), x1 = Math.min(S - 1, Math.ceil(Math.max(ua, ub, uc)));
    const y0 = Math.max(0, Math.floor(Math.min(va, vb, vc))), y1 = Math.min(S - 1, Math.ceil(Math.max(va, vb, vc)));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const X = x + 0.5, Y = y + 0.5;
      const l1 = ((X - ua) * (vc - va) - (uc - ua) * (Y - va)) / det, l2 = ((ub - ua) * (Y - va) - (X - ua) * (vb - va)) / det, l0 = 1 - l1 - l2;
      if (l0 < -0.01 || l1 < -0.01 || l2 < -0.01) continue;
      const i = y * S + x;
      for (let q = 0; q < 3; q++) {
        pos[i * 3 + q] = l0 * m.P[a * 3 + q] + l1 * m.P[b * 3 + q] + l2 * m.P[c * 3 + q];
        tu[i * 3 + q] = Tu[q]; tv[i * 3 + q] = Tv[q];
      }
      tri[i] = t; b1[i] = l1; b2[i] = l2;
      has[i] = 1;
    }
  }
  // The few pixels the cover adds round each island take their neighbour's values.
  for (let pass = 0; pass < 4; pass++) {
    const was = has.slice();
    for (let i = 0; i < N; i++) {
      if (was[i] || !groom.cover[i]) continue;
      const x = i % S, y = (i / S) | 0;
      for (const j of [x > 0 ? i - 1 : -1, x < S - 1 ? i + 1 : -1, y > 0 ? i - S : -1, y < S - 1 ? i + S : -1]) {
        if (j < 0 || !was[j]) continue;
        for (let q = 0; q < 3; q++) { pos[i * 3 + q] = pos[j * 3 + q]; tu[i * 3 + q] = tu[j * 3 + q]; tv[i * 3 + q] = tv[j * 3 + q]; }
        tri[i] = tri[j]; b1[i] = b1[j]; b2[i] = b2[j];
        has[i] = 1; break;
      }
    }
  }
  return { pos, tu, tv, has, tri, b1, b2 };
}
const dot3 = (a, i, b) => a[i] * b[0] + a[i + 1] * b[1] + a[i + 2] * b[2];
// A direction in 3D, laid flat on the surface at pixel i, as a direction on the map.
function toMap(i, D) {
  const T = surf.tu, B = surf.tv, o = i * 3;
  const a11 = T[o] * T[o] + T[o + 1] * T[o + 1] + T[o + 2] * T[o + 2], a22 = B[o] * B[o] + B[o + 1] * B[o + 1] + B[o + 2] * B[o + 2];
  const a12 = T[o] * B[o] + T[o + 1] * B[o + 1] + T[o + 2] * B[o + 2], b1 = dot3(T, o, D), b2 = dot3(B, o, D);
  const det = a11 * a22 - a12 * a12;
  if (Math.abs(det) < 1e-20) return null;
  const u = (b1 * a22 - b2 * a12) / det, v = (a11 * b2 - a12 * b1) / det, l = Math.hypot(u, v);
  return l > 1e-9 ? [u / l, v / l] : null;
}
// The surface normal at pixel i, from the model's own normals (they face outward, whichever way
// the UVs are laid out).
function normalAt(i) {
  const t = surf.tri[i], l1 = surf.b1[i], l2 = surf.b2[i], l0 = 1 - l1 - l2, M = mesh.N, I = mesh.I;
  const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
  const n = [0, 1, 2].map((q) => l0 * M[a + q] + l1 * M[b + q] + l2 * M[c + q]);
  const l = Math.hypot(...n);
  if (l > 1e-6) return n.map((x) => x / l);
  const T = surf.tu, B = surf.tv, o = i * 3;
  const m = [T[o + 1] * B[o + 2] - T[o + 2] * B[o + 1], T[o + 2] * B[o] - T[o] * B[o + 2], T[o] * B[o + 1] - T[o + 1] * B[o]];
  const lm = Math.hypot(...m) || 1;
  return m.map((x) => x / lm);
}
// pin: the arrows changed, so frozen areas are first fixed to the way they lie now.
function flowField(pin = false) {
  const pinned = [];
  if (pin) for (let i = 0; i < N; i++) {
    const fz = freeze[i];
    if (fz <= 0) continue;
    const [ex, ey] = effDir(i);
    pinned.push([i, ex, ey, fz >= 0.5 ? 1 : Math.max(groom.w[i], fz * 2)]);
  }
  flowBase();
  for (const [i, ex, ey, w] of pinned) setRel(i, ex, ey, w);
}
function flowBase() {
  const cx = Math.cos(comb), cy = Math.sin(comb);
  for (let i = 0; i < N; i++) { baseX[i] = cx; baseY[i] = cy; }
  if (!arrows.length || !surf) return;
  const V = solveFlow();
  if (!V) return;
  const I = mesh.I, W = graph.weld, D = [0, 0, 0];
  for (let i = 0; i < N; i++) {
    if (!surf.has[i]) continue;
    const t = surf.tri[i], l1 = surf.b1[i], l2 = surf.b2[i], l0 = 1 - l1 - l2;
    const va = W[I[t]] * 3, vb = W[I[t + 1]] * 3, vc = W[I[t + 2]] * 3;
    for (let q = 0; q < 3; q++) D[q] = l0 * V[va + q] + l1 * V[vb + q] + l2 * V[vc + q];
    const m = toMap(i, D);
    if (m) { baseX[i] = m[0]; baseY[i] = m[1]; }
  }
}

// ---- The flow between the arrows ----------------------------------------------------------
// The model's fur faces as a network: its points (welded where UV seams split them, so the flow
// crosses seams) joined along the triangle edges. The flow is the smoothest field of directions
// over that network that matches each arrow over a small patch round it: every point takes a
// weighted average of its neighbours, so the hair bends evenly from one arrow to the next, and an
// arrow only reaches places it is joined to across the surface (one leg does not turn the other).
let graph = null;
// For speed on dense meshes the network is coarsened: points closer than a small cell merge into
// one (at most about MAX_NODES), and the flow is blended back across each triangle.
const MAX_NODES = 9000;
function surfaceGraph(m) {
  const used = [];
  const seen = new Uint8Array(m.P.length / 3);
  for (let t = 0; t < m.furCount; t++) { const v = m.I[t]; if (!seen[v]) { seen[v] = 1; used.push(v); } }
  let cell = 0.004, weld, P, cnt, links;
  for (;;) {
    weld = new Int32Array(m.P.length / 3).fill(-1); P = []; cnt = []; links = [];
    const key = new Map(), exact = new Map();
    for (const v of used) {
      // Only points facing roughly the same way merge, so surfaces that merely touch (an arm
      // resting on the body, the two sides of an ear) stay apart.
      const nb3 = `${Math.round(m.N[v * 3] * 1.4)},${Math.round(m.N[v * 3 + 1] * 1.4)},${Math.round(m.N[v * 3 + 2] * 1.4)}`;
      const k = `${Math.floor(m.P[v * 3] / cell)},${Math.floor(m.P[v * 3 + 1] / cell)},${Math.floor(m.P[v * 3 + 2] / cell)},${nb3}`;
      let id = key.get(k);
      if (id === undefined) { id = cnt.length; key.set(k, id); P.push(0, 0, 0); cnt.push(0); }
      P[id * 3] += m.P[v * 3]; P[id * 3 + 1] += m.P[v * 3 + 1]; P[id * 3 + 2] += m.P[v * 3 + 2]; cnt[id]++;
      weld[v] = id;
      // The same point split by a hard edge (different normals) stays joined.
      const ek = `${Math.round(m.P[v * 3] * 1e5)},${Math.round(m.P[v * 3 + 1] * 1e5)},${Math.round(m.P[v * 3 + 2] * 1e5)}`, e0 = exact.get(ek);
      if (e0 === undefined) exact.set(ek, id); else if (e0 !== id) links.push(e0, id);
    }
    if (cnt.length <= MAX_NODES) break;
    cell *= Math.sqrt(cnt.length / MAX_NODES) * 1.05;
  }
  for (let id = 0; id < cnt.length; id++) for (let q = 0; q < 3; q++) P[id * 3 + q] /= cnt[id];
  const nv = P.length / 3, E = new Float64Array(m.furCount + links.length / 2);
  let ne = 0;
  for (let k = 0; k < links.length; k += 2) E[ne++] = Math.min(links[k], links[k + 1]) * nv + Math.max(links[k], links[k + 1]);
  for (let t = 0; t + 2 < m.furCount; t += 3) for (let k = 0; k < 3; k++) {
    const a = weld[m.I[t + k]], b = weld[m.I[t + (k + 1) % 3]];
    if (a !== b) E[ne++] = Math.min(a, b) * nv + Math.max(a, b);
  }
  const edges = E.subarray(0, ne).sort();
  const off = new Int32Array(nv + 1), pairs = [];
  for (let k = 0; k < ne; k++) {
    if (k && edges[k] === edges[k - 1]) continue;
    const a = Math.floor(edges[k] / nv), b = edges[k] - a * nv;
    pairs.push(a, b); off[a + 1]++; off[b + 1]++;
  }
  for (let i = 0; i < nv; i++) off[i + 1] += off[i];
  const nb = new Int32Array(off[nv]), w = new Float32Array(off[nv]), fill = off.slice(0, nv), wsum = new Float32Array(nv);
  const pos = new Float32Array(P);
  for (let k = 0; k < pairs.length; k += 2) {
    const a = pairs[k], b = pairs[k + 1];
    const l = Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]), wt = 1 / Math.max(l, 1e-5);
    nb[fill[a]] = b; w[fill[a]++] = wt; nb[fill[b]] = a; w[fill[b]++] = wt;
    wsum[a] += wt; wsum[b] += wt;
  }
  // Separate pieces of the model (no edge between them).
  const comp = new Int32Array(nv).fill(-1);
  let nc = 0;
  for (let s0 = 0; s0 < nv; s0++) {
    if (comp[s0] >= 0) continue;
    const st = [s0]; comp[s0] = nc;
    while (st.length) { const v = st.pop(); for (let e = off[v]; e < off[v + 1]; e++) if (comp[nb[e]] < 0) { comp[nb[e]] = nc; st.push(nb[e]); } }
    nc++;
  }
  return { weld, pos, nv, off, nb, w, wsum, comp, nc, V: null, key: "" };
}
// Parting lines: an edge of the network that crosses one is cut (weight 0), so the hair on the
// two sides is worked out apart, and an arrow's reach stops at the line too. An edge crosses when
// its ends lie on opposite sides of the line near it (side: across the line, along the surface).
function cutWeights() {
  if (!partings.length) return graph;
  const { pos, nv, off, nb } = graph, w = graph.w.slice(), wsum = new Float32Array(nv);
  const P = [];
  for (const pl of partings) pl.pts.forEach((c, j) => P.push({ c, end: j === 0 ? -1 : j === pl.pts.length - 1 ? 1 : 0 }));
  for (let a = 0; a < nv; a++) for (let e = off[a]; e < off[a + 1]; e++) {
    const b = nb[e];
    if (b < a) continue;
    const L = 1 / graph.w[e], mx = (pos[a * 3] + pos[b * 3]) / 2, my = (pos[a * 3 + 1] + pos[b * 3 + 1]) / 2, mz = (pos[a * 3 + 2] + pos[b * 3 + 2]) / 2;
    let best = null, bd = (Math.max(L, LINE_STEP) * 0.75) ** 2;
    for (const q of P) {
      const d = (q.c.p[0] - mx) ** 2 + (q.c.p[1] - my) ** 2 + (q.c.p[2] - mz) ** 2;
      if (d < bd) { bd = d; best = q; }
    }
    if (!best) continue;
    const { p, d, n } = best.c;
    // Past either end of the line the hair joins up again.
    if (best.end && ((mx - p[0]) * d[0] + (my - p[1]) * d[1] + (mz - p[2]) * d[2]) * best.end > LINE_STEP * 0.5) continue;
    const sx = d[1] * n[2] - d[2] * n[1], sy = d[2] * n[0] - d[0] * n[2], sz = d[0] * n[1] - d[1] * n[0];
    const sa = (pos[a * 3] - p[0]) * sx + (pos[a * 3 + 1] - p[1]) * sy + (pos[a * 3 + 2] - p[2]) * sz;
    const sb = (pos[b * 3] - p[0]) * sx + (pos[b * 3 + 1] - p[1]) * sy + (pos[b * 3 + 2] - p[2]) * sz;
    if (sa * sb < 0) {
      w[e] = 0;
      for (let f = off[b]; f < off[b + 1]; f++) if (nb[f] === a) w[f] = 0;
    }
  }
  for (let a = 0; a < nv; a++) for (let e = off[a]; e < off[a + 1]; e++) wsum[a] += w[e];
  return { w, wsum };
}
// Each arrow holds the points within REACH of its foot, measured along the surface (strongest at
// the foot), to its direction.
const REACH = 0.06;
function solveFlow() {
  if (!graph) return null;
  const { pos, nv, off, nb } = graph;
  const { w, wsum } = cutWeights();
  const lam = new Float32Array(nv), rhs = [new Float32Array(nv), new Float32Array(nv), new Float32Array(nv)];
  for (let v = 0; v < nv; v++) lam[v] = 1e-6 * wsum[v];        // keeps pieces with no arrow solvable
  for (const A of arrows) {
    let s0 = -1, bd = Infinity;
    for (let v = 0; v < nv; v++) {
      const d = (pos[v * 3] - A.p[0]) ** 2 + (pos[v * 3 + 1] - A.p[1]) ** 2 + (pos[v * 3 + 2] - A.p[2]) ** 2;
      if (d < bd) { bd = d; s0 = v; }
    }
    if (s0 < 0) continue;
    // Along the surface from the foot (Dijkstra, cut off at its reach).
    const reach = A.r || REACH;
    const dist = new Map([[s0, 0]]), todo = [[0, s0]];
    while (todo.length) {
      let bi = 0;
      for (let k = 1; k < todo.length; k++) if (todo[k][0] < todo[bi][0]) bi = k;
      const [d0, v] = todo[bi]; todo[bi] = todo[todo.length - 1]; todo.pop();
      if (d0 > dist.get(v)) continue;
      const f = 1 - d0 / reach, k0 = 20 * wsum[v] * f * f * (A.k ?? 1);
      lam[v] += k0;
      for (let q = 0; q < 3; q++) rhs[q][v] += k0 * A.d[q];
      for (let e = off[v]; e < off[v + 1]; e++) {
        if (!w[e]) continue;
        const u = nb[e], du = d0 + 1 / w[e];
        if (du < reach && du < (dist.get(u) ?? Infinity)) { dist.set(u, du); todo.push([du, u]); }
      }
    }
  }
  // (L + lam) x = rhs, by conjugate gradients with the diagonal as preconditioner, from the last answer.
  const V = graph.V && graph.V.length === nv * 3 ? graph.V : new Float32Array(nv * 3);
  const r = new Float32Array(nv), z = new Float32Array(nv), pv = new Float32Array(nv), Ap = new Float32Array(nv), x = new Float32Array(nv);
  const mul = (src, dst) => {
    for (let i = 0; i < nv; i++) {
      let acc = (wsum[i] + lam[i]) * src[i];
      for (let e = off[i]; e < off[i + 1]; e++) acc -= w[e] * src[nb[e]];
      dst[i] = acc;
    }
  };
  for (let q = 0; q < 3; q++) {
    for (let i = 0; i < nv; i++) x[i] = V[i * 3 + q];
    mul(x, Ap);
    // Stop when the residual, weighed point by point (so the arrows' strong hold does not hide
    // the rest of the surface still settling), is tiny next to the arrows' pull.
    let bn = 0, rz = 0;
    for (let i = 0; i < nv; i++) { r[i] = rhs[q][i] - Ap[i]; z[i] = r[i] / (wsum[i] + lam[i]); pv[i] = z[i]; rz += r[i] * z[i]; bn += rhs[q][i] ** 2 / (wsum[i] + lam[i]); }
    const tol = 1e-12 * Math.max(bn, 1e-12);
    for (let it = 0; it < 6000; it++) {
      if (rz <= tol) break;
      mul(pv, Ap);
      let pAp = 0;
      for (let i = 0; i < nv; i++) pAp += pv[i] * Ap[i];
      const al = rz / pAp;
      let rz2 = 0;
      for (let i = 0; i < nv; i++) { x[i] += al * pv[i]; r[i] -= al * Ap[i]; z[i] = r[i] / (wsum[i] + lam[i]); rz2 += r[i] * z[i]; }
      const be = rz2 / rz; rz = rz2;
      for (let i = 0; i < nv; i++) pv[i] = z[i] + be * pv[i];
    }
    for (let i = 0; i < nv; i++) V[i * 3 + q] = x[i];
  }
  // A piece with no arrow of its own (an ear or a paw made as a separate mesh) follows the nearest
  // arrows, the nearer counting far more.
  const held = new Uint8Array(graph.nc);
  for (let v = 0; v < nv; v++) if (lam[v] > 1e-5 * wsum[v]) held[graph.comp[v]] = 1;
  for (let v = 0; v < nv; v++) {
    if (held[graph.comp[v]]) continue;
    let x0 = 0, y0 = 0, z0 = 0;
    for (const A of arrows) {
      const d2 = (pos[v * 3] - A.p[0]) ** 2 + (pos[v * 3 + 1] - A.p[1]) ** 2 + (pos[v * 3 + 2] - A.p[2]) ** 2, wt = 1 / (d2 + 2e-4) ** 2;
      x0 += wt * A.d[0]; y0 += wt * A.d[1]; z0 += wt * A.d[2];
    }
    V[v * 3] = x0; V[v * 3 + 1] = y0; V[v * 3 + 2] = z0;
  }
  graph.V = V;
  return V;
}
// ---- Stripes that follow the hair ---------------------------------------------------------
// Two coordinates laid over the model's surface: su grows along the hair, sv across it (in tiles,
// so Marking size means what it did). Each is the smoothest field whose change along every edge
// of the network matches the hair's direction there (a least-squares solve, as for the flow), so
// it carries on over UV seams. The markings are drawn in (su, sv): stripes then cross the hair
// everywhere, round a leg where the hair runs down it.
let stripeU = null, stripeV = null, stripeTimer = 0, stripeKey = "";
function pcg(nv, off, nb, w, diag, rhs, x) {
  const r = new Float64Array(nv), z = new Float64Array(nv), pv = new Float64Array(nv), Ap = new Float64Array(nv);
  const mul = (src, dst) => {
    for (let i = 0; i < nv; i++) {
      let acc = diag[i] * src[i];
      for (let e = off[i]; e < off[i + 1]; e++) acc -= w[e] * src[nb[e]];
      dst[i] = acc;
    }
  };
  mul(x, Ap);
  let rz = 0, bn = 0;
  for (let i = 0; i < nv; i++) { r[i] = rhs[i] - Ap[i]; z[i] = r[i] / diag[i]; pv[i] = z[i]; rz += r[i] * z[i]; bn += rhs[i] ** 2 / diag[i]; }
  const tol = 1e-10 * Math.max(bn, 1e-20);
  for (let it = 0; it < 5000 && rz > tol; it++) {
    mul(pv, Ap);
    let pAp = 0;
    for (let i = 0; i < nv; i++) pAp += pv[i] * Ap[i];
    const al = rz / pAp;
    let rz2 = 0;
    for (let i = 0; i < nv; i++) { x[i] += al * pv[i]; r[i] -= al * Ap[i]; z[i] = r[i] / diag[i]; rz2 += r[i] * z[i]; }
    const be = rz2 / rz; rz = rz2;
    for (let i = 0; i < nv; i++) pv[i] = z[i] + be * pv[i];
  }
  return x;
}
function stripeField() {
  if (!graph || !surf || !mesh) return;
  const { pos, nv, off, nb, w, wsum } = graph, W = graph.weld, I = mesh.I, Nm = mesh.N;
  // The hair's direction and the surface normal at each point of the network.
  const D = new Float64Array(nv * 3), Nn = new Float64Array(nv * 3);
  for (let v = 0; v < W.length; v++) { const id = W[v]; if (id >= 0) for (let q = 0; q < 3; q++) Nn[id * 3 + q] += Nm[v * 3 + q]; }
  for (let i = 0; i < N; i++) {
    if (!surf.has[i]) continue;
    const [ex, ey] = effDir(i), o = i * 3;
    const dx = ex * surf.tu[o] + ey * surf.tv[o], dy = ex * surf.tu[o + 1] + ey * surf.tv[o + 1], dz = ex * surf.tu[o + 2] + ey * surf.tv[o + 2];
    const l = Math.hypot(dx, dy, dz);
    if (l < 1e-12) continue;
    const t = surf.tri[i], l1 = surf.b1[i], l2 = surf.b2[i];
    for (const [vv, bw] of [[I[t], 1 - l1 - l2], [I[t + 1], l1], [I[t + 2], l2]]) {
      const id = W[vv];
      if (id < 0) continue;
      D[id * 3] += (bw * dx) / l; D[id * 3 + 1] += (bw * dy) / l; D[id * 3 + 2] += (bw * dz) / l;
    }
  }
  const Sd = new Float64Array(nv * 3);
  for (let v = 0; v < nv; v++) {
    const o = v * 3;
    const ln = Math.hypot(Nn[o], Nn[o + 1], Nn[o + 2]) || 1;
    const n0 = Nn[o] / ln, n1 = Nn[o + 1] / ln, n2 = Nn[o + 2] / ln;
    const k = D[o] * n0 + D[o + 1] * n1 + D[o + 2] * n2;
    let d0 = D[o] - k * n0, d1 = D[o + 1] - k * n1, d2 = D[o + 2] - k * n2;
    const ld = Math.hypot(d0, d1, d2);
    if (ld < 1e-9) { D[o] = D[o + 1] = D[o + 2] = 0; continue; }
    d0 /= ld; d1 /= ld; d2 /= ld;
    D[o] = d0; D[o + 1] = d1; D[o + 2] = d2;
    Sd[o] = n1 * d2 - n2 * d1; Sd[o + 1] = n2 * d0 - n0 * d2; Sd[o + 2] = n0 * d1 - n1 * d0;
  }
  // Least squares: the change along each edge a-b should be the edge laid along the hair (or across it).
  const ru = new Float64Array(nv), rv = new Float64Array(nv), diag = new Float64Array(nv);
  for (let a = 0; a < nv; a++) {
    diag[a] = wsum[a] * (1 + 1e-7) + 1e-12;
    for (let e = off[a]; e < off[a + 1]; e++) {
      const b = nb[e], ex = pos[a * 3] - pos[b * 3], ey = pos[a * 3 + 1] - pos[b * 3 + 1], ez = pos[a * 3 + 2] - pos[b * 3 + 2];
      ru[a] += w[e] * 0.5 * ((D[a * 3] + D[b * 3]) * ex + (D[a * 3 + 1] + D[b * 3 + 1]) * ey + (D[a * 3 + 2] + D[b * 3 + 2]) * ez);
      rv[a] += w[e] * 0.5 * ((Sd[a * 3] + Sd[b * 3]) * ex + (Sd[a * 3 + 1] + Sd[b * 3 + 1]) * ey + (Sd[a * 3 + 2] + Sd[b * 3 + 2]) * ez);
    }
  }
  const pu = pcg(nv, off, nb, w, diag, ru, new Float64Array(nv)), pw = pcg(nv, off, nb, w, diag, rv, new Float64Array(nv));
  // Onto the groom pixels, in tiles.
  const tile = mesh.worldPerUV / tiles;
  stripeU = stripeU || new Float32Array(N); stripeV = stripeV || new Float32Array(N);
  // On dense parts of the mesh several corners of a triangle share one network point, so each
  // pixel carries its points' values on along the hair (value + slope x distance), not just blends them.
  const P = surf.pos;
  for (let i = 0; i < N; i++) {
    if (!surf.has[i]) { stripeU[i] = stripeV[i] = NaN; continue; }
    const t = surf.tri[i], l1 = surf.b1[i], l2 = surf.b2[i], o = i * 3;
    let su = 0, sv = 0;
    for (const [vv, bw] of [[I[t], 1 - l1 - l2], [I[t + 1], l1], [I[t + 2], l2]]) {
      const n = W[vv], q = n * 3, dx = P[o] - pos[q], dy = P[o + 1] - pos[q + 1], dz = P[o + 2] - pos[q + 2];
      su += bw * (pu[n] + D[q] * dx + D[q + 1] * dy + D[q + 2] * dz);
      sv += bw * (pw[n] + Sd[q] * dx + Sd[q + 1] * dy + Sd[q + 2] * dz);
    }
    stripeU[i] = su / tile; stripeV[i] = sv / tile;
  }
  stripeKey = "";
}
const following = () => false;   // markings lie as Painter tiles them (following the hair was removed)
function scheduleStripes(now = false) {
  if (!following() || !graph) return;
  clearTimeout(stripeTimer);
  const go = () => { stripeField(); makeMarks(); frame(); };
  if (now) go(); else stripeTimer = setTimeout(go, 400);
}

// An arrow from one point on the model to another (uv on the map).
function arrowFrom(uvA, uvB) {
  if (!surf) return null;
  const at = (uv) => Math.min(S - 1, Math.max(0, Math.floor(uv[1] * S))) * S + Math.min(S - 1, Math.max(0, Math.floor(uv[0] * S)));
  const i = at(uvA), j = at(uvB);
  if (!surf.has[i] || !surf.has[j]) return null;
  const p = [0, 1, 2].map((q) => surf.pos[i * 3 + q]), n = normalAt(i);
  let d = [0, 1, 2].map((q) => surf.pos[j * 3 + q] - p[q]);
  const k = d[0] * n[0] + d[1] * n[1] + d[2] * n[2];
  d = d.map((x, q) => x - k * n[q]);
  const l = Math.hypot(...d);
  if (l < 1e-4) return null;
  return { p, d: d.map((x) => x / l), n };
}
const mirrored = (A) => ({ ...A, p: [-A.p[0], A.p[1], A.p[2]], d: [-A.d[0], A.d[1], A.d[2]], n: [-A.n[0], A.n[1], A.n[2]],
  ...(A.line ? { line: `${A.line}m` } : {}) });

// ---- Guide lines -------------------------------------------------------------------------
// A stroke drawn on the model, the way the hair runs. It becomes a row of arrows along it (every
// LINE_STEP along the surface, each pointing along the stroke there and holding a small patch),
// so the hair follows the whole curve. The arrows share a line id: drawn and removed as one.
const LINE_STEP = 0.025;
let lineSeq = 0;
// The point of the model under uv, worked out inside its triangle (a groom pixel's centre is a
// step of up to half a pixel off, which made drawn lines jagged).
function exactPos(uv, i) {
  const t = surf.tri[i], I = mesh.I, U = mesh.UV, P = mesh.P;
  const a = I[t], b = I[t + 1], c = I[t + 2];
  const ua = U[a * 2], va = U[a * 2 + 1], ub = U[b * 2], vb = U[b * 2 + 1], uc = U[c * 2], vc = U[c * 2 + 1];
  const det = (ub - ua) * (vc - va) - (uc - ua) * (vb - va);
  if (Math.abs(det) < 1e-14) return [surf.pos[i * 3], surf.pos[i * 3 + 1], surf.pos[i * 3 + 2]];
  let l1 = ((uv[0] - ua) * (vc - va) - (uc - ua) * (uv[1] - va)) / det, l2 = ((ub - ua) * (uv[1] - va) - (uv[0] - ua) * (vb - va)) / det;
  l1 = Math.max(0, Math.min(1, l1)); l2 = Math.max(0, Math.min(1 - l1, l2));
  const l0 = 1 - l1 - l2;
  return [0, 1, 2].map((q) => l0 * P[a * 3 + q] + l1 * P[b * 3 + q] + l2 * P[c * 3 + q]);
}
function lineFrom(uvs) {
  if (!surf || uvs.length < 2) return [];
  const at = (uv) => Math.min(S - 1, Math.max(0, Math.floor(uv[1] * S))) * S + Math.min(S - 1, Math.max(0, Math.floor(uv[0] * S)));
  const pts = [];
  for (const uv of uvs) {
    const i = at(uv);
    if (!surf.has[i]) continue;
    const p = exactPos(uv, i);
    if (pts.length && Math.hypot(p[0] - pts[pts.length - 1].p[0], p[1] - pts[pts.length - 1].p[1], p[2] - pts[pts.length - 1].p[2]) < 1e-4) continue;
    pts.push({ p, i });
  }
  if (pts.length < 2) return [];
  // Even spacing along the stroke.
  const out = [pts[0]];
  let carry = 0;
  for (let k = 1; k < pts.length; k++) {
    const a = pts[k - 1].p, b = pts[k].p, L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    let t = LINE_STEP - carry;
    while (t <= L) { const f = t / L; out.push({ p: a.map((x, q) => x + (b[q] - x) * f), i: f < 0.5 ? pts[k - 1].i : pts[k].i }); t += LINE_STEP; }
    carry = L - (t - LINE_STEP);
  }
  const lastP = pts[pts.length - 1];
  if (Math.hypot(...lastP.p.map((x, q) => x - out[out.length - 1].p[q])) > LINE_STEP * 0.4) out.push(lastP);
  if (out.length < 2) return [];
  // Smooth what is left of the hand's shake: each point eases toward its neighbours, a few times
  // over (the ends stay where they were drawn).
  for (let pass = 0; pass < 6; pass++) {
    const prev = out.map((o) => o.p.slice());
    for (let k = 1; k < out.length - 1; k++) out[k].p = prev[k].map((x, q) => 0.25 * prev[k - 1][q] + 0.5 * x + 0.25 * prev[k + 1][q]);
  }
  const id = `L${Date.now().toString(36)}${lineSeq++}`;
  // The surface's facing along the line, eased too: where the line crosses a tight crease or the
  // gap between two pieces of mesh, the facing can flip from one point to the next, which kinked
  // the line. A point facing against both neighbours takes theirs; then all are eased.
  const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
  let N = out.map((o) => normalAt(o.i));
  for (let k = 1; k < N.length - 1; k++) {
    const dp = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
    if (dp(N[k], N[k - 1]) < 0 && dp(N[k], N[k + 1]) < 0) N[k] = unit(N[k - 1].map((x, q) => x + N[k + 1][q]));
  }
  for (let pass = 0; pass < 3; pass++) {
    const prev = N.map((v) => v.slice());
    for (let k = 1; k < N.length - 1; k++) N[k] = unit(prev[k].map((x, q) => 0.25 * prev[k - 1][q] + 0.5 * x + 0.25 * prev[k + 1][q]));
  }
  const flat = (d, n) => { const dn = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]; return d.map((x, q) => x - dn * n[q]); };
  let D = out.map((o, k) => unit(flat(out[Math.min(out.length - 1, k + 1)].p.map((x, q) => x - out[Math.max(0, k - 1)].p[q]), N[k])));
  // And the way it points, eased along the line, then laid flat again.
  for (let pass = 0; pass < 3; pass++) {
    const prev = D.map((v) => v.slice());
    for (let k = 1; k < D.length - 1; k++) D[k] = unit(flat(prev[k].map((x, q) => 0.25 * prev[k - 1][q] + 0.5 * x + 0.25 * prev[k + 1][q]), N[k]));
  }
  const line = [];
  for (let k = 0; k < out.length; k++) {
    if (!D[k].every(Number.isFinite) || Math.hypot(...D[k]) < 0.5) continue;
    line.push({ p: out[k].p, d: D[k], n: N[k], line: id, r: 0.04, k: 0.7 });
  }
  return line.length >= 2 ? line : [];
}
const lineCount = () => new Set(arrows.filter((A) => A.line).map((A) => A.line)).size;
const flowStatus = () => {
  const nl = lineCount(), na = arrows.filter((A) => !A.line).length;
  const msg = [na ? `${na} flow arrow${na === 1 ? "" : "s"}` : "", nl ? `${nl} guide line${nl === 1 ? "" : "s"}` : ""].filter(Boolean).join(", ");
  status(msg ? `${msg}.` : "No guide lines.");
};

// ---- OBJ ------------------------------------------------------------------------------

// Faces of the material `only` (a Painter texture set) get fur and the brushes; the rest of the
// model shows plain, so texture sets that share the same UV space never paint into each other.
function parseOBJ(text, only = "") {
  const v = [], vt = [], vn = [], key = new Map(), P = [], UV = [], NR = [], I = [], I2 = [];
  let mtl = "";
  if (only && !text.split("\n").some((l) => l.trim() === `usemtl ${only}`)) only = "";
  let hasN = true;
  const idx = (s, arr) => { const k = parseInt(s, 10); return k < 0 ? arr.length / (arr === vt ? 2 : 3) + k : k - 1; };
  for (const line of text.split("\n")) {
    const t = line.trim().split(/\s+/);
    if (t[0] === "v") v.push(+t[1], +t[2], +t[3]);
    else if (t[0] === "vt") vt.push(+t[1], +t[2]);
    else if (t[0] === "vn") vn.push(+t[1], +t[2], +t[3]);
    else if (t[0] === "usemtl") mtl = t.slice(1).join(" ");
    else if (t[0] === "f") {
      const ids = [];
      for (let k = 1; k < t.length; k++) {
        if (!t[k]) continue;
        let id = key.get(t[k]);
        if (id === undefined) {
          const [a, b, c] = t[k].split("/");
          const pi = idx(a, v), ti = b ? idx(b, vt) : -1, ni = c ? idx(c, vn) : -1;
          if (ti < 0) { if (only && mtl !== only) continue; throw new Error("This mesh has no UVs, so it cannot be groomed."); }
          if (ni < 0) hasN = false;
          id = P.length / 3;
          P.push(v[pi * 3], v[pi * 3 + 1], v[pi * 3 + 2]);
          UV.push(vt[ti * 2], 1 - vt[ti * 2 + 1]);         // image space: row 0 at the top, as the maps
          NR.push(ni >= 0 ? vn[ni * 3] : 0, ni >= 0 ? vn[ni * 3 + 1] : 0, ni >= 0 ? vn[ni * 3 + 2] : 0);
          key.set(t[k], id);
        }
        ids.push(id);
      }
      const into = !only || mtl === only ? I : I2;
      if (ids.length >= 3) for (let k = 1; k + 1 < ids.length; k++) into.push(ids[0], ids[k], ids[k + 1]);
    }
  }
  if (!I.length) throw new Error("No faces found in that OBJ.");
  const nv = P.length / 3;
  // Centre and fit in a unit sphere.
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < nv; i++) for (let q = 0; q < 3; q++) { lo[q] = Math.min(lo[q], P[i * 3 + q]); hi[q] = Math.max(hi[q], P[i * 3 + q]); }
  const c = lo.map((x, q) => (x + hi[q]) / 2);
  let r = 1e-9;
  for (let i = 0; i < nv; i++) r = Math.max(r, Math.hypot(P[i * 3] - c[0], P[i * 3 + 1] - c[1], P[i * 3 + 2] - c[2]));
  for (let i = 0; i < nv; i++) for (let q = 0; q < 3; q++) P[i * 3 + q] = (P[i * 3 + q] - c[q]) / r;
  // Normals (if missing), and tangents along the map's u and v, per vertex.
  const T = new Float32Array(nv * 3), B = new Float32Array(nv * 3), Nn = new Float32Array(NR);
  let areaW = 0, areaUV = 0;
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, d] = [I[t], I[t + 1], I[t + 2]];
    const e1 = [0, 1, 2].map((q) => P[b * 3 + q] - P[a * 3 + q]), e2 = [0, 1, 2].map((q) => P[d * 3 + q] - P[a * 3 + q]);
    const du1 = UV[b * 2] - UV[a * 2], dv1 = UV[b * 2 + 1] - UV[a * 2 + 1], du2 = UV[d * 2] - UV[a * 2], dv2 = UV[d * 2 + 1] - UV[a * 2 + 1];
    const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    areaW += Math.hypot(...cr) / 2; areaUV += Math.abs(du1 * dv2 - du2 * dv1) / 2;
    const det = du1 * dv2 - du2 * dv1, f = Math.abs(det) > 1e-12 ? 1 / det : 0;
    for (const k of [a, b, d]) for (let q = 0; q < 3; q++) {
      T[k * 3 + q] += f * (e1[q] * dv2 - e2[q] * dv1);
      B[k * 3 + q] += f * (e2[q] * du1 - e1[q] * du2);
      if (!hasN) Nn[k * 3 + q] += cr[q];
    }
  }
  if (!hasN) {
    // Smooth across split UV seams: average by position.
    const pos = new Map();
    for (let i = 0; i < nv; i++) { const k = `${P[i * 3].toFixed(5)},${P[i * 3 + 1].toFixed(5)},${P[i * 3 + 2].toFixed(5)}`; if (!pos.has(k)) pos.set(k, []); pos.get(k).push(i); }
    for (const ids of pos.values()) {
      const s = [0, 0, 0];
      for (const i of ids) for (let q = 0; q < 3; q++) s[q] += Nn[i * 3 + q];
      for (const i of ids) for (let q = 0; q < 3; q++) Nn[i * 3 + q] = s[q];
    }
  }
  for (let i = 0; i < nv; i++) {
    const l = Math.hypot(Nn[i * 3], Nn[i * 3 + 1], Nn[i * 3 + 2]) || 1;
    for (let q = 0; q < 3; q++) Nn[i * 3 + q] /= l;
  }
  if (!hasN) for (let t = 0; t < I2.length; t += 3) {
    const [a, b, d] = [I2[t], I2[t + 1], I2[t + 2]];
    const e1 = [0, 1, 2].map((q) => P[b * 3 + q] - P[a * 3 + q]), e2 = [0, 1, 2].map((q) => P[d * 3 + q] - P[a * 3 + q]);
    const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    for (const k of [a, b, d]) for (let q = 0; q < 3; q++) Nn[k * 3 + q] += cr[q];
  }
  if (!hasN) for (let i = 0; i < nv; i++) { const l = Math.hypot(Nn[i * 3], Nn[i * 3 + 1], Nn[i * 3 + 2]) || 1; for (let q = 0; q < 3; q++) Nn[i * 3 + q] /= l; }
  return { P: new Float32Array(P), N: Nn, T, B, UV: new Float32Array(UV), I: new Uint32Array([...I, ...I2]), furCount: I.length, only,
    worldPerUV: Math.sqrt(areaW / Math.max(1e-9, areaUV)), centre: c, radius: r };
}

// Where the layout holds the model: its UV triangles filled in, grown by a couple of pixels.
function coverOf(m) {
  const cv = Object.assign(document.createElement("canvas"), { width: S, height: S }), x = cv.getContext("2d");
  x.fillStyle = x.strokeStyle = "#fff"; x.lineWidth = 3; x.lineJoin = "round";
  x.beginPath();
  for (let t = 0; t < m.furCount; t += 3) {
    for (let k = 0; k < 3; k++) { const i = m.I[t + k]; (k ? x.lineTo : x.moveTo).call(x, m.UV[i * 2] * S, m.UV[i * 2 + 1] * S); }
    x.closePath();
  }
  x.fill(); x.stroke();
  const d = x.getImageData(0, 0, S, S).data;
  for (let i = 0; i < N; i++) groom.cover[i] = d[i * 4] > 0 ? 1 : 0;
}

// ---- Fur settings (from Painter's fur.json) -----------------------------------------

let fur = { preset: "fur", tiling: 4, markings: "none", markScale: 3, seed: 1 }, mat = presetMaterial("fur"), palette = ["#8a7a68", "#2b231c", "#e6dccd", "#6b5a48"];
let tiles = 4, furJsonText = "";
function applyFur(S0) {
  fur = { ...fur, ...S0 };
  const p = MATERIAL_PRESETS[fur.preset] ? fur.preset : "fur";
  mat = presetMaterial(p);
  for (const [k, v] of Object.entries(fur.ground || {})) if (v !== null && v !== undefined) mat.ground[k] = v;
  palette = (fur.colours && fur.colours.length ? fur.colours : MATERIAL_PRESETS[p].palette || palette).slice(0, 4);
  while (palette.length < 4) palette.push(palette[0]);
  const old = comb;
  comb = ((mat.ground.angle ?? 90) * Math.PI) / 180;
  if (old !== comb) flowField();
  makeMarks();
  makeMats();
  upload();
  if (cardOpt.show) scheduleCards();
}

// ---- WebGL ------------------------------------------------------------------------------

const canvas = $("gl");
const gl = canvas.getContext("webgl2", { antialias: true, preserveDrawingBuffer: true });
if (!gl) { $("drop").textContent = "This browser has no WebGL 2."; throw new Error("no webgl2"); }

const VS = `#version 300 es
in vec3 aP; in vec3 aN; in vec3 aT; in vec3 aB; in vec2 aUV;
uniform mat4 uMVP; uniform float uH; uniform float uHw; uniform sampler2D tA; uniform sampler2D tB; uniform float uComb;
out vec3 vN; out vec3 vT; out vec3 vB; out vec2 vUV; out vec3 vP;
void main() {
  vec4 a = texture(tA, aUV); vec4 b = texture(tB, aUV);
  vec2 d = mix(vec2(cos(uComb), sin(uComb)), a.rg * 2.0 - 1.0, a.b);
  vec3 N = normalize(aN), T = aT - N * dot(N, aT), Bv = aB - N * dot(N, aB);
  vec3 lie = T * d.x + Bv * d.y; lie = length(lie) > 1e-6 ? normalize(lie) : vec3(0.0);
  float len = a.a * 2.0, lift = b.b;
  // Shells: pushed out along the normal, and a little the way the hair lies, so the outline leans.
  vec3 P = aP + (N * (0.55 + 0.45 * lift) + lie * uH * 0.9 * (1.0 - lift)) * uH * uHw * len;
  vN = N; vT = T; vB = Bv; vUV = aUV; vP = P;
  gl_Position = uMVP * vec4(P, 1.0);
}`;

const FS = `#version 300 es
precision highp float;
in vec3 vN; in vec3 vT; in vec3 vB; in vec2 vUV; in vec3 vP;
uniform sampler2D tA; uniform sampler2D tB; uniform sampler2D tM; uniform sampler2D tW; uniform sampler2D tC; uniform sampler2D tF; uniform float uHasC, uFz;
uniform sampler2D tMU; uniform float uFollow; uniform sampler2D tPM;
uniform float uH, uComb, uK, uLean, uRad, uTiles, uTip, uSheen, uCurl, uShowDir, uMirror, uPlain;
uniform vec3 uC0, uC1, uC2, uTipC, uL, uCam; uniform mat4 uModel;
out vec4 o;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 hue(float a) { return 0.5 + 0.45 * cos(a + vec3(0.0, 2.094, 4.189)); }
void main() {
  if (uPlain > 0.5) {
    // The rest of the model (other texture sets): plain grey clay.
    vec3 Np = normalize(mat3(uModel) * vN);
    float l = 0.12 + 0.7 * max((dot(Np, normalize(uL)) + 0.3) / 1.3, 0.0);
    o = vec4(vec3(pow(0.42 * l, 1.0 / 2.2)), 1.0);
    return;
  }
  vec4 a = texture(tA, vUV); vec4 b = texture(tB, vUV);
  vec2 d = normalize(mix(vec2(cos(uComb), sin(uComb)), a.rg * 2.0 - 1.0, a.b) + 1e-5);
  float len = a.a * 2.0, dens = b.r * 2.0, clump = b.g, lift = b.b, h = uH;
  // Matting (as the baker): mats press the hair a little off the groom, shorter and darker.
  vec2 wm = texture(tW, vUV).rg; float mt = wm.r;
  if (mt > 0.0) { float ma = atan(d.y, d.x) + 0.5 * (wm.g * 8.0 - 4.0); d = normalize(mix(d, vec2(cos(ma), sin(ma)), mt) + 1e-5); len *= 1.0 - 0.35 * mt; }
  vec2 q = vUV * uK;
  float slen = len, tone = 1.0;
  vec2 root = vUV;
  if (h > 0.0) {
    // Which strand is here: step back along the lie to its root (lifted hair leans less), pull
    // strands toward their clump's centre, then test the strand in that cell.
    vec2 qs = q - d * h * uLean * len * (1.0 - 0.75 * lift);
    qs += vec2(-d.y, d.x) * sin(h * 9.0 + hash(floor(qs)) * 6.28) * uCurl * h * 0.6;
    // Clumps gather round scattered centres (the nearest of a jittered set, as Voronoi cells), so
    // they are irregular tufts rather than a grid of squares across the layout; the hair's lean
    // draws each one out along the way it lies.
    float cs = 6.0, k = clamp(clump * h * 0.8, 0.0, 0.75);
    if (k > 0.0) {
      vec2 lq = qs / cs, g0 = floor(lq), best = g0 + 0.5;
      float bd = 1e9;
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
        vec2 g = g0 + vec2(float(i), float(j));
        vec2 pt = g + 0.1 + 0.8 * vec2(hash(g + 3.17), hash(g + 7.71));
        vec2 dd = lq - pt; float e = dot(dd, dd);
        if (e < bd) { bd = e; best = pt; }
      }
      // gathered across the way the hair lies (tips meet), only a little along it, so no stars
      vec2 cc = best * cs, rel = qs - cc, ay = vec2(-d.y, d.x);
      float al = dot(rel, d) / (1.0 - 0.3 * k), ac = dot(rel, ay) / (1.0 - k);
      qs = cc + d * al + ay * ac;
    }
    vec2 cell = floor(qs), f = fract(qs);
    float r1 = hash(cell), r2 = hash(cell + 17.0), r3 = hash(cell + 31.0), r4 = hash(cell + 57.0);
    if (r4 > dens) discard;
    slen = len * (0.55 + 0.45 * r3);
    if (h > slen) discard;
    vec2 c = vec2(0.25 + 0.5 * r1, 0.25 + 0.5 * r2);
    float rad = uRad * (1.0 - 0.8 * h / max(slen, 1e-3));
    if (length(f - c) > rad) discard;
    tone = 0.7 + 0.6 * r1 * r1;
    root = (cell + c) / uK;
  }
  vec3 m = uFollow > 0.5 ? texture(tMU, root).rgb : texture(tM, fract(root * uTiles)).rgb;
  // Painted markings: r ink added, g made markings cleared, b pale added. Ink shows over pale.
  vec3 pm = texture(tPM, root).rgb;
  m.r = max(m.r * (1.0 - pm.g), pm.r);
  m.b = max(m.b * (1.0 - pm.g), pm.b) * (1.0 - m.r);
  // The coat colour: painted in Painter (Fur colour) at the strand's root, else the fur's own.
  vec3 coat = uHasC > 0.5 ? texture(tC, root).rgb : uC0;
  vec3 col = mix(mix(coat, uC1, m.r), uC2, m.b);
  float t = h > 0.0 ? h / max(slen, 1e-3) : 0.0;
  col = mix(col, uTipC, uTip * smoothstep(0.45, 0.95, t)) * (1.0 - 0.22 * mt);
  if (uShowDir > 0.5 && uShowDir < 1.5) col = mix(col, hue(atan(d.y, d.x)), 0.65);
  // Length and density as a heat colour: green as made, blue shorter or thinner, red longer.
  else if (uShowDir > 1.5) {
    float v = clamp(uShowDir < 2.5 ? len * 0.5 : dens * 0.5, 0.0, 1.0);
    col = v < 0.5 ? mix(vec3(0.1, 0.3, 1.0), vec3(0.2, 0.9, 0.3), v * 2.0) : mix(vec3(0.2, 0.9, 0.3), vec3(1.0, 0.25, 0.1), v * 2.0 - 1.0);
  }
  // Frozen areas: tinted blue (stronger while the Freeze brush is in hand).
  col = mix(col, vec3(0.3, 0.55, 1.0), uFz * texture(tF, vUV).r);
  // Darker deep in the coat, a soft wrap of light, and a broad sheen along the strands.
  mat3 mm = mat3(uModel);
  vec3 N = normalize(mm * vN), lie = mm * (vT * d.x + vB * d.y);
  lie = length(lie) > 1e-6 ? normalize(lie) : N;
  vec3 Sd = normalize(lie * (1.0 - lift) + N * (0.35 + lift));
  vec3 P = (uModel * vec4(vP, 1.0)).xyz, V = normalize(uCam - P), L = normalize(uL), H = normalize(L + V);
  float wrap = max((dot(N, L) + 0.45) / 1.45, 0.0);
  float th = dot(Sd, H), kk = pow(sqrt(max(1.0 - th * th, 0.0)), 24.0) * uSheen * 0.35;
  vec3 lin = pow(col, vec3(2.2));
  float occl = h > 0.0 ? mix(0.18, 1.0, pow(t, 0.8)) : 0.12;
  vec3 c3 = lin * (0.12 + 1.05 * wrap) * occl * tone + kk * mix(vec3(1.0), lin * 3.0, 0.5) * wrap * occl;
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0) * max(dot(-L, V), 0.0);
  c3 += lin * rim * 0.8 * t;
  c3 = c3 / (1.0 + c3);
  o = vec4(pow(c3 * 1.25, vec3(1.0 / 2.2)), 1.0);
}`;

// Picking: the UV under the pointer, packed into the colour (u in 16 bits, v in 15).
const FS_PICK = `#version 300 es
precision highp float;
in vec2 vUV; out vec4 o; uniform float uPlain;
void main() {
  if (uPlain > 0.5) { o = vec4(0.0); return; }   // hides what is behind it, but is not groomable
  vec2 f = clamp(vUV, 0.0, 0.9999);
  float u = floor(f.x * 65535.0), v = floor(f.y * 32767.0);
  o = vec4(floor(u / 256.0) / 255.0, mod(u, 256.0) / 255.0, floor(v / 128.0) / 255.0, (128.0 + mod(v, 128.0)) / 255.0);
}`;

function program(vs, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  return p;
}
const prog = program(VS, FS), pickProg = program(VS, FS_PICK);

// ---- Hair cards ---------------------------------------------------------------------------
const VS_CARD = `#version 300 es
in vec3 aP; in vec3 aN; in vec2 aUV; in vec3 aC;
uniform mat4 uMVP;
out vec3 vN; out vec2 vUV; out vec3 vC;
void main() { vN = aN; vUV = aUV; vC = aC; gl_Position = uMVP * vec4(aP, 1.0); }`;
const FS_CARD = `#version 300 es
precision highp float;
in vec3 vN; in vec2 vUV; in vec3 vC;
uniform sampler2D tAtlas; uniform vec3 uL; uniform mat4 uModel;
out vec4 o;
void main() {
  vec4 c = texture(tAtlas, vUV);
  if (c.a < 0.08) discard;
  vec3 N = normalize(mat3(uModel) * vN);
  float wrap = max((dot(N, normalize(uL)) + 0.5) / 1.5, 0.0);
  vec3 lin = pow(c.rgb * vC, vec3(2.2)) * (0.18 + 1.0 * wrap);   // vertex colour: depth in the coat
  lin = lin / (1.0 + lin);
  o = vec4(pow(lin * 1.25, vec3(1.0 / 2.2)), clamp((c.a - 0.08) / 0.5, 0.0, 1.0));
}`;
const cardProg = program(VS_CARD, FS_CARD);
const cardOpt = { show: false, ...CARD_DEFAULTS, layers: layerDefaults(), preset: "As made" };
// The card brushes (Card density, Card length: 1 as made, 0..3) and cards removed or reshaped by
// hand (Card tool), kept apart from the groom: they only change the cards.
const cardDens = new Float32Array(N).fill(1), cardLen = new Float32Array(N).fill(1);
let cardEdits = { del: [], pin: [] }, selCard = null;
let cards = null, cardVao = null, cardKey = "", atlas = null, atlasKey = "", cardTimer = 0;
const tAtlas = (() => {
  const t = gl.createTexture();
  gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
})();
// The hair's length on the model (the same tile length the baker uses, over the tiles across).
const furLen = () => ((0.015 + 0.13 * (mat.ground.puff ?? 0.6)) / tiles) * (mesh ? mesh.worldPerUV : 1);
const cardText = () => `${cards.cards} cards, ${cards.idx.length / 3} triangles: ${KINDS.map((K, k) => `${K.name.toLowerCase()} ${cards.layers[k]}`).join(", ")}.`
  + (cards.cut ? ` Fewer than the ${cardOpt.count} asked for, to stay inside the triangle budget.` : "")
  + (cardEdits.pin.length || cardEdits.del.length ? ` Edited by hand: ${cardEdits.pin.length} reshaped, ${cardEdits.del.length} removed.` : "");
function scheduleCards() { if (cardOpt.show) { clearTimeout(cardTimer); cardTimer = setTimeout(makeCards, 250); } }
function makeCards() {
  if (!mesh || !surf) return;
  // The sheet is drawn neutral (light grey, as game hair sheets are), and each card takes the fur's
  // colour at its root through its vertex colour, so cards keep the stripes and painted colours.
  const g = mat.ground, ak = `sheet|${g.tip ?? 0.3}`;
  if (ak !== atlasKey) {
    atlasKey = ak;
    atlas = makeAtlas({ coat: "#d0d0d0", tipColour: "#ffffff", tip: g.tip ?? 0.3 });
    gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, tAtlas);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
    gl.generateMipmap(gl.TEXTURE_2D);
  }
  const g2 = mat.ground;
  cards = buildCards({ surf, S, effDir, normalAt, groom, amounts, furLen: furLen(), colourAt, curl: g2.curl ?? 0, curlSize: g2.curlSize ?? 1,
    clump: g2.clump ?? 0, cardDens, cardLen, edits: cardEdits }, cardOpt);
  if (selCard) selCard = cards.recs.find((R) => R.id && R.id === selCard.id) || null;
  sendCards();
  saveCardsLocal();
}
// The cards' triangles to the GPU (after building, or while one is reshaped by hand).
function sendCards() {
  if (!cardVao) cardVao = { vao: gl.createVertexArray(), b: [gl.createBuffer(), gl.createBuffer(), gl.createBuffer(), gl.createBuffer(), gl.createBuffer()] };
  gl.bindVertexArray(cardVao.vao);
  [["aP", cards.pos, 3], ["aN", cards.nrm, 3], ["aUV", cards.uv, 2], ["aC", cards.col, 3]].forEach(([name, data, size], k) => {
    if (k === 3) k = 4;
    gl.bindBuffer(gl.ARRAY_BUFFER, cardVao.b[k]); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(cardProg, name);
    if (loc >= 0) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0); }
  });
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, cardVao.b[3]); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, cards.idx, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  const cc = $("cardCount");
  if (cc) cc.textContent = cardText();
  frame();
}

function tex(unit, wrap) {
  const t = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  return t;
}
const tA = tex(0, gl.CLAMP_TO_EDGE), tB = tex(1, gl.CLAMP_TO_EDGE), tM = tex(2, gl.REPEAT), tW = tex(3, gl.CLAMP_TO_EDGE), tC = tex(4, gl.CLAMP_TO_EDGE), tF = tex(6, gl.CLAMP_TO_EDGE);
const bufF = new Uint8Array(N);
let hasColour = false;
// The matted patches, made as the baker makes them (same noise, seed and tiles), so they match.
let matsKey = "";
function makeMats() {
  const matted = +fur.matted || 0, key = `${matted}|${fur.seed ?? 1}|${tiles}`;
  if (key === matsKey) return;
  matsKey = key;
  const d = new Uint8Array(N * 4), wseed = ((fur.seed ?? 1) | 0) * 101;
  if (matted > 0) {
    const mats = fbm(S, Math.round(5 * tiles), 3, wseed + 7), flow = fbm(S, Math.round(2 * tiles), 2, wseed + 8);
    for (let i = 0; i < N; i++) {
      d[i * 4] = b8(Math.max(0, Math.min(1, (mats[i] - (1.3 - 1.8 * matted)) * 1.5)) * 255);
      d[i * 4 + 1] = b8(((flow[i] + 4) / 8) * 255);
    }
  }
  gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, tW);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, S, S, 0, gl.RGBA, gl.UNSIGNED_BYTE, d);
}
const bufA = new Uint8Array(N * 4), bufB = new Uint8Array(N * 4);
// Amounts painted in Painter (Paint in Painter), shown on top of this groom as the baker lays them:
// painted.png R length (50% grey as made), G density, B clump; painted_fluff.png fluff, both read
// into one RGBA array. Null when nothing is painted there.
let amounts = null, paintedTag = "";
function upload() {
  const P = amounts;
  for (let i = 0; i < N; i++) {
    const o = i * 4;
    let len = groom.len[i], dens = groom.dens[i], clump = groom.clump[i], lift = groom.lift[i];
    if (P) { len = Math.min(2, len * 2 * (P[o] / 255)); dens *= P[o + 1] / 255; clump = Math.min(1, clump + P[o + 2] / 255); lift = Math.min(1, lift + P[o + 3] / 255); }
    const [ex, ey] = effDir(i);
    bufA[o] = b8((ex + 1) * 127.5); bufA[o + 1] = b8((ey + 1) * 127.5); bufA[o + 2] = b8(arrows.length ? 255 : groom.w[i] * 255); bufA[o + 3] = b8((len / 2) * 255);
    bufB[o] = b8(dens * 127.5); bufB[o + 1] = b8(clump * 255); bufB[o + 2] = b8(lift * 255); bufB[o + 3] = groom.cover[i] ? 255 : 0;
  }
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tA);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, S, S, 0, gl.RGBA, gl.UNSIGNED_BYTE, bufA);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tB);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, S, S, 0, gl.RGBA, gl.UNSIGNED_BYTE, bufB);
  for (let i = 0; i < N; i++) bufF[i] = freeze[i] * 255;
  gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, tF);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, S, S, 0, gl.RED, gl.UNSIGNED_BYTE, bufF);
  scheduleCards();
  scheduleStripes();
  if (marksChanged) uploadMarks();
  frame();
}
// The painted markings (texture unit 8), sent to the GPU only when they change.
let tPM = null, marksChanged = true;
function uploadMarks() {
  if (!tPM) tPM = tex(8, gl.CLAMP_TO_EDGE);
  gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, tPM);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, MP, MP, 0, gl.RGB, gl.UNSIGNED_BYTE, markPaint);
  marksChanged = false;
  scheduleCards();
  frame();
}
const marksPainted = () => { for (let i = 0; i < markPaint.length; i++) if (markPaint[i]) return true; return false; };
// As a PNG (mostly empty, so small), for groom.json and the groom file.
async function marksPNG() {
  if (!marksPainted()) return undefined;
  const cv = Object.assign(document.createElement("canvas"), { width: MP, height: MP }), x = cv.getContext("2d"), im = x.createImageData(MP, MP);
  for (let i = 0; i < MP * MP; i++) { im.data[i * 4] = markPaint[i * 3]; im.data[i * 4 + 1] = markPaint[i * 3 + 1]; im.data[i * 4 + 2] = markPaint[i * 3 + 2]; im.data[i * 4 + 3] = 255; }
  x.putImageData(im, 0, 0);
  const blob = await new Promise((r) => cv.toBlob(r, "image/png"));
  return b64(new Uint8Array(await blob.arrayBuffer()));
}
async function readMarksPNG(b64s) {
  markPaint.fill(0);
  if (b64s) {
    const img = new Image();
    img.src = `data:image/png;base64,${b64s}`;
    await img.decode();
    const cv = Object.assign(document.createElement("canvas"), { width: MP, height: MP }), x = cv.getContext("2d", { willReadFrequently: true });
    x.drawImage(img, 0, 0, MP, MP);
    const d = x.getImageData(0, 0, MP, MP).data;
    for (let i = 0; i < MP * MP; i++) { markPaint[i * 3] = d[i * 4]; markPaint[i * 3 + 1] = d[i * 4 + 1]; markPaint[i * 3 + 2] = d[i * 4 + 2]; }
  }
  uploadMarks();
}

let tileMarks = null, paintedRGB = null;
// The fur's colour at a groom pixel, as the coat shows it there: Painter's painted colour (Paint in
// Painter) or the coat, then the markings (made and painted) over it: what a card rooted there takes.
function colourAt(i) {
  const x = i % S, y = (i / S) | 0, u = (x + 0.5) / S, v = (y + 0.5) / S;
  let m0 = 0, m2 = 0;
  if (followOn && stripeU) { const j = (Math.min(MU - 1, Math.floor(v * MU)) * MU + Math.min(MU - 1, Math.floor(u * MU))) * 4; m0 = bufMU[j] / 255; m2 = bufMU[j + 2] / 255; }
  else if (tileMarks) { const j = (Math.floor((((v * tiles) % 1) * 256)) * 256 + Math.floor((((u * tiles) % 1) * 256))) * 4; m0 = tileMarks[j] / 255; m2 = tileMarks[j + 2] / 255; }
  const k = (Math.min(MP - 1, Math.floor(v * MP)) * MP + Math.min(MP - 1, Math.floor(u * MP))) * 3, pi = markPaint[k] / 255, pc = markPaint[k + 1] / 255, pp = markPaint[k + 2] / 255;
  const ink = Math.max(m0 * (1 - pc), pi), pale = Math.max(m2 * (1 - pc), pp) * (1 - ink);
  const coat = hasColour && paintedRGB ? [paintedRGB[i * 4] / 255, paintedRGB[i * 4 + 1] / 255, paintedRGB[i * 4 + 2] / 255] : hexRGB(palette[0]);
  const C1 = hexRGB(palette[1]), C2 = hexRGB(palette[2]);
  return coat.map((c, q) => (c * (1 - ink) + C1[q] * ink) * (1 - pale) + C2[q] * pale);
}

// The markings drawn in stripe coordinates, over the UV layout (texture unit 5).
const MU = 1024, bufMU = new Uint8ClampedArray(MU * MU * 4);
let tMU = null, followOn = false;
function makeMarks() {
  followOn = following() && !!graph;
  if (followOn) {
    if (!stripeU) stripeField();
    const k = `${fur.markings}|${fur.markScale}|${fur.seed}|${fur.markAngle}|${fur.markTurn}`;
    if (k !== stripeKey && stripeU) {
      stripeKey = k;
      followMask(fur, stripeU, stripeV, S, MU, bufMU);
      if (!tMU) tMU = tex(5, gl.CLAMP_TO_EDGE);
      gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, tMU);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, MU, MU, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(bufMU.buffer));
    }
    return;
  }
  const M = 256, f = marksFn(fur), d = new Uint8Array(M * M * 4);
  tileMarks = d;
  for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) {
    const m = f ? f((x + 0.5) / M, (y + 0.5) / M) : [0, 0, 0], i = (y * M + x) * 4;
    d[i] = m[0] * 255; d[i + 2] = m[2] * 255; d[i + 3] = 255;
  }
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tM);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, M, M, 0, gl.RGBA, gl.UNSIGNED_BYTE, d);
}

let mesh = null;
function setMesh(m) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const attr = (name, data, size) => {
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    for (const p of [prog, pickProg]) {
      const loc = gl.getAttribLocation(p, name);
      if (loc >= 0) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0); }
    }
  };
  attr("aP", m.P, 3); attr("aN", m.N, 3); attr("aT", m.T, 3); attr("aB", m.B, 3); attr("aUV", m.UV, 2);
  const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.I, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  mesh = { ...m, vao, count: m.furCount, plain: m.I.length - m.furCount };
  coverOf(m);
  let h = m.furCount >>> 0;
  for (let t = 0; t < m.furCount; t++) { const i = m.I[t]; h = (Math.imul(h, 31) + Math.round(m.UV[i * 2] * 4096) * 7 + Math.round(m.UV[i * 2 + 1] * 4096)) >>> 0; }
  m.uvSig = mesh.uvSig = `${m.furCount}:${h}`;
  surf = surfaceMap(m);
  graph = surfaceGraph(mesh);
  flowField();
  $("drop").style.display = "none";
  pickKey = "";
  upload();
}

// ---- Camera -----------------------------------------------------------------------------

const cam = { yaw: 0.4, pitch: 0.2, dist: 3.2, lightAz: 0.8, lightEl: 0.7, panX: 0, panY: 0 };
const M4 = {
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; },
  persp(fov, asp, n, f) { const t = 1 / Math.tan(fov / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0]); },
  rotX(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); },
  rotY(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); },
  trans(x, y, z) { return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]); },
  scale(x, y, z) { return new Float32Array([x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1]); },
};
function matrices(mirror = false) {
  const w = canvas.width, h = canvas.height;
  let model = M4.mul(M4.rotX(cam.pitch), M4.rotY(cam.yaw));
  if (mirror) model = M4.mul(model, M4.scale(-1, 1, 1));
  const mvp = M4.mul(M4.persp(0.6, w / h, 0.05, 50), M4.mul(M4.trans(cam.panX, cam.panY, -cam.dist), model));
  return { model, mvp };
}
const lightDir = () => [Math.cos(cam.lightEl) * Math.cos(cam.lightAz), Math.sin(cam.lightEl), Math.cos(cam.lightEl) * Math.sin(cam.lightAz)];

// ---- Drawing -------------------------------------------------------------------------------

const view = { shells: 32, length: 1, show: 0 };
function furParams() {
  const g = mat.ground, type = g.type, puff = g.puff ?? 0.6, dens = g.density ?? 1;
  // The strand length on a tile, as in the baker; the map holds `tiles` tiles across the layout.
  const Lt = type === "shag" ? 0.035 + 0.11 * puff : type === "curly" ? 0.05 + 0.13 * puff : 0.012 + 0.09 * puff;
  // Strands across the layout: as many as the real coat, but never finer than about 6 pixels on
  // screen, so the live view reads as hair instead of shimmering velvet.
  const perTile = type === "shag" ? 70 : type === "curly" ? 90 : 150 * Math.sqrt(dens);
  // Measured at a fixed view (900 px tall, the starting zoom), not the current one, so the strands
  // stay where they are on the model when you zoom or resize the window.
  const pxPerUV = (900 / (2 * 3.2 * Math.tan(0.3))) * (mesh ? mesh.worldPerUV : 1);
  const K = Math.max(8, Math.min(perTile * tiles, pxPerUV / 6));
  const lenUV = Lt / tiles;
  return {
    K, lean: lenUV * K * 0.8,
    Hw: Math.min(0.25, lenUV * (mesh ? mesh.worldPerUV : 1) * 0.45 * view.length),
    rad: Math.min(0.45, (type === "shag" ? 0.4 : type === "curly" ? 0.3 : 0.22) * (g.thick ?? 1)),
    curl: type === "curly" ? 0.6 + (g.curl ?? 0.8) : (g.curl ?? 0.3) * 0.4,
  };
}

let raf = 0;
function frame() { if (!raf) raf = requestAnimationFrame(draw); }
function resize() {
  const r = canvas.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
  const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; pickKey = ""; }
}
function draw() {
  raf = 0;
  resize();
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.clearColor(0.07, 0.075, 0.085, 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  if (!mesh) return;
  gl.enable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);
  gl.useProgram(prog);
  const U = (n) => gl.getUniformLocation(prog, n), { model, mvp } = matrices(), fp = furParams(), g = mat.ground;
  gl.uniformMatrix4fv(U("uMVP"), false, mvp); gl.uniformMatrix4fv(U("uModel"), false, model);
  gl.uniform1i(U("tA"), 0); gl.uniform1i(U("tB"), 1); gl.uniform1i(U("tM"), 2); gl.uniform1i(U("tW"), 3); gl.uniform1i(U("tC"), 4); gl.uniform1f(U("uHasC"), hasColour ? 1 : 0);
  gl.uniform1i(U("tMU"), 5); gl.uniform1f(U("uFollow"), followOn ? 1 : 0); gl.uniform1i(U("tPM"), 8);
  gl.uniform1i(U("tF"), 6); gl.uniform1f(U("uFz"), brush.tool === "freeze" ? 0.6 : 0.3);
  gl.uniform1f(U("uComb"), comb); gl.uniform1f(U("uK"), fp.K); gl.uniform1f(U("uLean"), fp.lean); gl.uniform1f(U("uRad"), fp.rad);
  gl.uniform1f(U("uHw"), fp.Hw); gl.uniform1f(U("uTiles"), tiles); gl.uniform1f(U("uCurl"), fp.curl);
  gl.uniform1f(U("uTip"), g.tip ?? 0); gl.uniform1f(U("uSheen"), g.sheen ?? 0.3); gl.uniform1f(U("uShowDir"), view.show);
  gl.uniform3fv(U("uC0"), hexRGB(palette[0])); gl.uniform3fv(U("uC1"), hexRGB(palette[1])); gl.uniform3fv(U("uC2"), hexRGB(palette[2]));
  gl.uniform3fv(U("uTipC"), hexRGB(g.tipColour || "#f3efe8"));
  gl.uniform3fv(U("uL"), lightDir());
  // The camera in model-independent world space: the view only moves back along z.
  gl.uniform3fv(U("uCam"), [-cam.panX, -cam.panY, cam.dist]);
  gl.bindVertexArray(mesh.vao);
  const n = view.shells;
  gl.uniform1f(U("uPlain"), 0);
  for (let k = 0; k <= n; k++) {
    gl.uniform1f(U("uH"), k / n);
    gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0);
  }
  if (mesh.plain) {
    gl.uniform1f(U("uPlain"), 1); gl.uniform1f(U("uH"), 0);
    gl.drawElements(gl.TRIANGLES, mesh.plain, gl.UNSIGNED_INT, mesh.count * 4);
  }
  gl.bindVertexArray(null);
  if (cardOpt.show && cards && cards.idx.length) {
    gl.useProgram(cardProg);
    const C = (n) => gl.getUniformLocation(cardProg, n);
    gl.uniformMatrix4fv(C("uMVP"), false, mvp); gl.uniformMatrix4fv(C("uModel"), false, model);
    gl.uniform3fv(C("uL"), lightDir()); gl.uniform1i(C("tAtlas"), 7);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);              // soft card edges, in any order
    gl.bindVertexArray(cardVao.vao);
    gl.drawElements(gl.TRIANGLES, cards.idx.length, gl.UNSIGNED_INT, 0);
    gl.bindVertexArray(null);
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
  }
  drawArrows(mvp, model);
}
// The arrows, on a 2D canvas over the view. Arrows on the far side of the model show faint.
const ov = $("ov"), ovx = ov.getContext("2d");
let dragArrow = null, dragLine = null;
// The drawn stroke, smoothed on screen: evened out to a point every 4 px, then each point eased
// toward its neighbours many times over (the ends stay put). Lines are made from this, never from
// the raw pointer, so they never jitter, while drawing or after.
function smoothPath(pts) {
  if (pts.length < 2) return pts.slice();
  const out = [pts[0]];
  let carry = 0;
  for (let k = 1; k < pts.length; k++) {
    const a = pts[k - 1], b = pts[k], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let t = 4 - carry;
    while (t <= L) { out.push([a[0] + ((b[0] - a[0]) * t) / L, a[1] + ((b[1] - a[1]) * t) / L]); t += 4; }
    carry = L - (t - 4);
  }
  const last = pts[pts.length - 1];
  if (Math.hypot(last[0] - out[out.length - 1][0], last[1] - out[out.length - 1][1]) > 1) out.push(last.slice());
  for (let pass = 0; pass < 12; pass++) {
    const prev = out.map((q) => q.slice());
    for (let k = 1; k < out.length - 1; k++) {
      out[k][0] = 0.25 * prev[k - 1][0] + 0.5 * prev[k][0] + 0.25 * prev[k + 1][0];
      out[k][1] = 0.25 * prev[k - 1][1] + 0.5 * prev[k][1] + 0.25 * prev[k + 1][1];
    }
  }
  return out;
}
// The smoothed stroke as points on the model (uv), for lineFrom.
function strokeUVs(dl) {
  const uvs = [];
  for (const [x, y] of smoothPath(dl.screen)) { const at = pick(x, y); if (at) uvs.push(at); }
  return uvs;
}
function drawArrows(mvp, model) {
  const r = canvas.getBoundingClientRect(), dpr = canvas.width / Math.max(1, r.width);
  if (ov.width !== canvas.width || ov.height !== canvas.height) { ov.width = canvas.width; ov.height = canvas.height; }
  ovx.clearRect(0, 0, ov.width, ov.height);
  // Hidden (Show arrows and lines off, or H): only what is being drawn right now shows.
  const shown = $("showFlow").checked, shownArrows = shown ? arrows : [], shownPartings = shown ? partings : [];
  const proj = (p) => {
    const x = mvp[0] * p[0] + mvp[4] * p[1] + mvp[8] * p[2] + mvp[12], y = mvp[1] * p[0] + mvp[5] * p[1] + mvp[9] * p[2] + mvp[13];
    const w = mvp[3] * p[0] + mvp[7] * p[1] + mvp[11] * p[2] + mvp[15];
    return [((x / w) * 0.5 + 0.5) * ov.width, (0.5 - (y / w) * 0.5) * ov.height];
  };
  const on = brush.tool === "lines", L = ARROW_LEN;
  const one = (A, live) => {
    if (A === selArrow && !live) {
      // Its reach: a ring on the surface round the foot.
      const r = A.r || REACH, t2 = [A.n[1] * A.d[2] - A.n[2] * A.d[1], A.n[2] * A.d[0] - A.n[0] * A.d[2], A.n[0] * A.d[1] - A.n[1] * A.d[0]];
      ovx.globalAlpha = 0.8; ovx.setLineDash([5 * dpr, 4 * dpr]); ovx.strokeStyle = "#ffd166"; ovx.lineWidth = 1.5 * dpr;
      ovx.beginPath();
      for (let k = 0; k <= 48; k++) {
        const th = (k / 48) * 6.283, c = Math.cos(th) * r, sn = Math.sin(th) * r;
        const q = proj(A.p.map((x, j) => x + A.d[j] * c + t2[j] * sn + A.n[j] * 0.01));
        k ? ovx.lineTo(q[0], q[1]) : ovx.moveTo(q[0], q[1]);
      }
      ovx.stroke(); ovx.setLineDash([]);
      live = true;
    }
    const nz = model[2] * A.n[0] + model[6] * A.n[1] + model[10] * A.n[2], front = nz > -0.05;
    const a = proj(A.p), b = proj(A.p.map((x, q) => x + A.d[q] * L + A.n[q] * 0.01));
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), h = 9 * dpr;
    ovx.globalAlpha = live ? 1 : front ? (on ? 0.95 : 0.45) : on ? 0.25 : 0.1;
    for (const [col, wd] of [["rgba(0,0,0,.6)", 4.5], [live ? "#ffd166" : "#7fd8ff", 2.2]]) {
      ovx.strokeStyle = col; ovx.lineWidth = wd * dpr; ovx.lineCap = "round";
      ovx.beginPath(); ovx.moveTo(a[0], a[1]); ovx.lineTo(b[0], b[1]);
      ovx.moveTo(b[0] - h * Math.cos(ang - 0.45), b[1] - h * Math.sin(ang - 0.45)); ovx.lineTo(b[0], b[1]);
      ovx.lineTo(b[0] - h * Math.cos(ang + 0.45), b[1] - h * Math.sin(ang + 0.45)); ovx.stroke();
    }
    ovx.fillStyle = live ? "#ffd166" : "#7fd8ff"; ovx.beginPath(); ovx.arc(a[0], a[1], 3 * dpr, 0, 6.283); ovx.fill();
  };
  const lines = new Map();
  for (const A of shownArrows) { if (A.line) { if (!lines.has(A.line)) lines.set(A.line, []); lines.get(A.line).push(A); } else one(A, false); }
  const curve = (pts, live) => {
    if (pts.length < 2) return;
    const xy = pts.map((A) => proj(A.p.map((x, q) => x + A.n[q] * 0.01)));
    const front = pts.map((A) => model[2] * A.n[0] + model[6] * A.n[1] + model[10] * A.n[2] > -0.05);
    const nf = front.filter(Boolean).length / pts.length;
    ovx.globalAlpha = live ? 1 : nf > 0.5 ? (on ? 0.95 : 0.45) : on ? 0.25 : 0.1;
    const a = xy[xy.length - 2], b = xy[xy.length - 1], ang = Math.atan2(b[1] - a[1], b[0] - a[0]), h = 10 * dpr;
    for (const [col, wd] of [["rgba(0,0,0,.6)", 4.5], [live ? "#ffd166" : "#b39dff", 2.4]]) {
      ovx.strokeStyle = col; ovx.lineWidth = wd * dpr; ovx.lineCap = ovx.lineJoin = "round";
      ovx.beginPath(); ovx.moveTo(xy[0][0], xy[0][1]);
      for (let k = 1; k < xy.length; k++) ovx.lineTo(xy[k][0], xy[k][1]);
      ovx.moveTo(b[0] - h * Math.cos(ang - 0.45), b[1] - h * Math.sin(ang - 0.45)); ovx.lineTo(b[0], b[1]);
      ovx.lineTo(b[0] - h * Math.cos(ang + 0.45), b[1] - h * Math.sin(ang + 0.45)); ovx.stroke();
    }
    ovx.fillStyle = live ? "#ffd166" : "#b39dff"; ovx.beginPath(); ovx.arc(xy[0][0], xy[0][1], 3 * dpr, 0, 6.283); ovx.fill();
  };
  for (const pts of lines.values()) curve(pts, false);
  // Partings: a dashed red line on the surface.
  for (const pl of shownPartings) {
    const xy = pl.pts.map((c) => proj(c.p.map((x, q) => x + c.n[q] * 0.01)));
    const nf = pl.pts.filter((c) => model[2] * c.n[0] + model[6] * c.n[1] + model[10] * c.n[2] > -0.05).length / pl.pts.length;
    const onP = brush.tool === "parting";
    ovx.globalAlpha = nf > 0.5 ? (onP ? 0.95 : 0.55) : onP ? 0.25 : 0.1;
    for (const [col, wd, dash] of [["rgba(0,0,0,.6)", 4.5, []], ["#ff6b6b", 2.4, [7 * dpr, 5 * dpr]]]) {
      ovx.setLineDash(dash); ovx.strokeStyle = col; ovx.lineWidth = wd * dpr; ovx.lineCap = ovx.lineJoin = "round";
      ovx.beginPath(); xy.forEach((q, k) => (k ? ovx.lineTo(q[0], q[1]) : ovx.moveTo(q[0], q[1]))); ovx.stroke();
    }
    ovx.setLineDash([]);
  }
  if (dragLine && dragLine.lazy) {
    const rr = canvas.getBoundingClientRect(), k = ov.width / rr.width;
    const a = [(dragLine.lazy[0] - rr.left) * k, (dragLine.lazy[1] - rr.top) * k], b = [(dragLine.cur[0] - rr.left) * k, (dragLine.cur[1] - rr.top) * k];
    ovx.globalAlpha = 0.9; ovx.strokeStyle = "rgba(255,255,255,.7)"; ovx.lineWidth = 1.2 * dpr; ovx.setLineDash([3 * dpr, 3 * dpr]);
    ovx.beginPath(); ovx.moveTo(a[0], a[1]); ovx.lineTo(b[0], b[1]); ovx.stroke(); ovx.setLineDash([]);
    ovx.fillStyle = "#ffd166"; ovx.beginPath(); ovx.arc(a[0], a[1], 4 * dpr, 0, 6.283); ovx.fill();
  }
  if (dragLine && dragLine.screen.length > 1) {
    const rr = canvas.getBoundingClientRect(), k = ov.width / rr.width;
    const xy = smoothPath(dragLine.screen).map(([x, y]) => [(x - rr.left) * k, (y - rr.top) * k]);
    const col = mode === "parting" ? "#ff6b6b" : mode === "stripe" ? (dragLine.inv ? "#9ad1ff" : "#1b1612") : "#ffd166";
    ovx.globalAlpha = 1;
    for (const [c, wd] of [["rgba(0,0,0,.6)", 4.5], [col, 2.4]]) {
      ovx.strokeStyle = c; ovx.lineWidth = wd * dpr; ovx.lineCap = ovx.lineJoin = "round";
      ovx.beginPath(); xy.forEach((q, j) => (j ? ovx.lineTo(q[0], q[1]) : ovx.moveTo(q[0], q[1]))); ovx.stroke();
    }
  }
  if (dragArrow && dragArrow.arrow) { one(dragArrow.arrow, true); if ($("mirror").checked) one(mirrored(dragArrow.arrow), true); }
  // The selected card: its outline and centre line.
  if (selCard && cardOpt.show && brush.tool === "card") {
    const R = selCard, ed = (s) => R.pts.map((P, k) => proj(P.map((x, q) => x + R.sides[k][q] * R.wid[k] * s)));
    const a = ed(-1), b = ed(1), c = R.pts.map(proj);
    ovx.globalAlpha = 1;
    for (const [col, wd] of [["rgba(0,0,0,.65)", 4], ["#ffd166", 1.8]]) {
      ovx.strokeStyle = col; ovx.lineWidth = wd * dpr; ovx.lineJoin = ovx.lineCap = "round";
      ovx.beginPath(); a.forEach((q, k) => (k ? ovx.lineTo(q[0], q[1]) : ovx.moveTo(q[0], q[1])));
      for (let k = b.length - 1; k >= 0; k--) ovx.lineTo(b[k][0], b[k][1]);
      ovx.closePath(); ovx.stroke();
    }
    ovx.setLineDash([3 * dpr, 3 * dpr]); ovx.strokeStyle = "#ffd166"; ovx.lineWidth = 1 * dpr;
    ovx.beginPath(); c.forEach((q, k) => (k ? ovx.lineTo(q[0], q[1]) : ovx.moveTo(q[0], q[1]))); ovx.stroke(); ovx.setLineDash([]);
    ovx.fillStyle = "#ffd166"; const t = c[c.length - 1]; ovx.beginPath(); ovx.arc(t[0], t[1], 4 * dpr, 0, 6.283); ovx.fill();
  }
  ovx.globalAlpha = 1;
}
let selArrow = null, edit = null;
const ARROW_LEN = 0.065;
// The card nearest the pointer on screen (its centre line within a few pixels), facing the viewer.
function cardAt(e) {
  if (!cards || !cards.recs) return null;
  const { mvp, model } = matrices(), r = canvas.getBoundingClientRect(), sx = canvas.width / r.width;
  const x = (e.clientX - r.left) * sx, y = (e.clientY - r.top) * sx;
  let best = null, bd = 9 * sx, bz = Infinity;
  const proj = (p) => {
    const X = mvp[0] * p[0] + mvp[4] * p[1] + mvp[8] * p[2] + mvp[12], Y = mvp[1] * p[0] + mvp[5] * p[1] + mvp[9] * p[2] + mvp[13], W = mvp[3] * p[0] + mvp[7] * p[1] + mvp[11] * p[2] + mvp[15];
    return [((X / W) * 0.5 + 0.5) * canvas.width, (0.5 - (Y / W) * 0.5) * canvas.height, W];
  };
  for (const R of cards.recs) {
    if (model[2] * R.n[0] + model[6] * R.n[1] + model[10] * R.n[2] < -0.1) continue;
    let a = proj(R.pts[0]);
    for (let k = 1; k < R.pts.length; k++) {
      const b = proj(R.pts[k]), ex = b[0] - a[0], ey = b[1] - a[1], l2 = ex * ex + ey * ey || 1;
      const t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (y - a[1]) * ey) / l2));
      const d = Math.hypot(a[0] + ex * t - x, a[1] + ey * t - y), z = a[2] + (b[2] - a[2]) * t;
      // Nearest on screen, and of cards about as near, the one in front.
      if (d < bd - 1.5 * sx || (d < bd + 1.5 * sx && z < bz)) { bd = Math.min(bd, d); bz = z; best = R; }
      a = b;
    }
  }
  return best;
}
// A card about to be reshaped becomes a kept card (its shape stored with the groom).
function pinCard(R) {
  if (R.pinned) return;
  R.pinned = true; R.id = `c${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
}
function storePin(R) {
  const rec = { k: R.k, c: R.c, root: R.root, pts: R.pts, sides: R.sides, wid: R.wid, cols: R.cols, n: R.n, tile: R.tile, flip: R.flip };
  const j = cardEdits.pin.findIndex((P) => P.id === R.id);
  const copy = JSON.parse(JSON.stringify(rec));
  if (j >= 0) cardEdits.pin[j].rec = copy; else cardEdits.pin.push({ id: R.id, rec: copy });
}
// Bend a card: its tip moves with the pointer (dx, dy in screen pixels from where the drag
// started), the root stays, the points between follow more toward the tip; each segment keeps
// its length, so the card bends instead of stretching.
function bendCard(R, from, dx, dy) {
  const { model } = matrices(), tip = from[from.length - 1];
  const z = model[2] * tip[0] + model[6] * tip[1] + model[10] * tip[2];
  const perPx = (2 * Math.max(0.1, cam.dist - z) * Math.tan(0.3)) / Math.max(1, canvas.clientHeight);
  const vx = dx * perPx, vy = -dy * perPx;
  const move = [model[0] * vx + model[1] * vy, model[4] * vx + model[5] * vy, model[8] * vx + model[9] * vy];
  const n = from.length - 1, seg = [];
  for (let k = 1; k <= n; k++) seg.push(Math.hypot(...from[k].map((v, q) => v - from[k - 1][q])));
  const want = from.map((P, k) => P.map((v, q) => v + move[q] * Math.pow(k / n, 1.6)));
  const out = [from[0].slice()];
  for (let k = 1; k <= n; k++) {
    const d = want[k].map((v, q) => v - out[k - 1][q]), l = Math.hypot(...d) || 1;
    out.push(out[k - 1].map((v, q) => v + (d[q] / l) * seg[k - 1]));
  }
  R.pts = out;
  R.sides = out.map((P, k) => {
    const a = out[Math.max(0, k - 1)], b = out[Math.min(n, k + 1)], t = b.map((v, q) => v - a[q]), tl = Math.hypot(...t) || 1;
    const s0 = R.sides[k], kd = (s0[0] * t[0] + s0[1] * t[1] + s0[2] * t[2]) / (tl * tl);
    const sd = s0.map((v, q) => v - kd * t[q]), sl = Math.hypot(...sd) || 1;
    return sd.map((v) => v / sl);
  });
}
function deleteCard() {
  const R = selCard;
  if (!R) return;
  pushUndo();
  // A reshaped card loses its kept shape, and the card it took the place of goes too.
  if (R.pinned) cardEdits.pin = cardEdits.pin.filter((P) => P.id !== R.id);
  cardEdits.del.push({ k: R.k, p: R.root });
  selCard = null; markDirty(); saveCardsLocal(); makeCards(); renderBrush();
  status("Card removed.");
}
// The arrow whose head is nearest the pointer on screen (within a few pixels), if any.
function headAt(e) {
  const { mvp, model } = matrices(), r = canvas.getBoundingClientRect(), sx = canvas.width / r.width;
  const x = (e.clientX - r.left) * sx, y = (e.clientY - r.top) * sx;
  let best = -1, bd = 12 * sx;
  arrows.forEach((A, k) => {
    if (A.line || model[2] * A.n[0] + model[6] * A.n[1] + model[10] * A.n[2] < -0.05) return;
    const p = A.p.map((v, q) => v + A.d[q] * ARROW_LEN + A.n[q] * 0.01);
    const X = mvp[0] * p[0] + mvp[4] * p[1] + mvp[8] * p[2] + mvp[12], Y = mvp[1] * p[0] + mvp[5] * p[1] + mvp[9] * p[2] + mvp[13], W = mvp[3] * p[0] + mvp[7] * p[1] + mvp[11] * p[2] + mvp[15];
    const d = Math.hypot(((X / W) * 0.5 + 0.5) * canvas.width - x, (0.5 - (Y / W) * 0.5) * canvas.height - y);
    if (d < bd) { bd = d; best = k; }
  });
  return best;
}
// Its mirror image across X, if there is one (made with Mirror on).
function twinOf(A) {
  let best = null, bd = 4e-4;
  for (const B of arrows) {
    if (B === A || B.line) continue;
    const d = (B.p[0] + A.p[0]) ** 2 + (B.p[1] - A.p[1]) ** 2 + (B.p[2] - A.p[2]) ** 2;
    if (d < bd) { bd = d; best = B; }
  }
  return best;
}
const pixelAt = (uv) => Math.min(S - 1, Math.max(0, Math.floor(uv[1] * S))) * S + Math.min(S - 1, Math.max(0, Math.floor(uv[0] * S)));
// Lay direction D flat on the surface at an arrow's foot.
function layFlat(A, D) {
  const k = D[0] * A.n[0] + D[1] * A.n[1] + D[2] * A.n[2], d = D.map((x, q) => x - k * A.n[q]), l = Math.hypot(...d);
  if (l > 1e-6) A.d = d.map((x) => x / l);
}
function copyMirror(A, B) { if (!B) return; B.p = [-A.p[0], A.p[1], A.p[2]]; B.d = [-A.d[0], A.d[1], A.d[2]]; B.n = [-A.n[0], A.n[1], A.n[2]]; if (A.r) B.r = A.r; else delete B.r; }
function removeArrow(A) {
  if (!A) return;
  pushUndo();
  const tw = $("mirror").checked ? twinOf(A) : null;
  arrows = arrows.filter((B) => B !== A && B !== tw);
  if (selArrow === A || selArrow === tw) selArrow = null;
  flowField(true); upload(); markDirty(); syncButtons(); flowStatus(); renderBrush();
}
// The arrow whose foot is nearest the pointer on screen (within a few pixels), if any.
// The parting line nearest the pointer on screen (within a few pixels), if any.
function partingAt(e) {
  const { mvp } = matrices(), r = canvas.getBoundingClientRect(), sx = canvas.width / r.width;
  const x = (e.clientX - r.left) * sx, y = (e.clientY - r.top) * sx;
  let best = -1, bd = 10 * sx;
  partings.forEach((pl, k) => {
    for (const c of pl.pts) {
      const p = c.p, X = mvp[0] * p[0] + mvp[4] * p[1] + mvp[8] * p[2] + mvp[12], Y = mvp[1] * p[0] + mvp[5] * p[1] + mvp[9] * p[2] + mvp[13], W = mvp[3] * p[0] + mvp[7] * p[1] + mvp[11] * p[2] + mvp[15];
      const d = Math.hypot(((X / W) * 0.5 + 0.5) * canvas.width - x, (0.5 - (Y / W) * 0.5) * canvas.height - y);
      if (d < bd) { bd = d; best = k; }
    }
  });
  return best;
}
function arrowAt(e, lineTool = false) {
  const { mvp, model } = matrices(), r = canvas.getBoundingClientRect(), sx = canvas.width / r.width;
  const x = (e.clientX - r.left) * sx, y = (e.clientY - r.top) * sx;
  let best = -1, bd = 14 * sx;
  arrows.forEach((A, k) => {
    if (!!A.line !== lineTool) return;
    const nz = model[2] * A.n[0] + model[6] * A.n[1] + model[10] * A.n[2];
    if (nz < -0.05) return;
    const p = A.p, X = mvp[0] * p[0] + mvp[4] * p[1] + mvp[8] * p[2] + mvp[12], Y = mvp[1] * p[0] + mvp[5] * p[1] + mvp[9] * p[2] + mvp[13], W = mvp[3] * p[0] + mvp[7] * p[1] + mvp[11] * p[2] + mvp[15];
    const d = Math.hypot(((X / W) * 0.5 + 0.5) * canvas.width - x, (0.5 - (Y / W) * 0.5) * canvas.height - y);
    if (d < bd) { bd = d; best = k; }
  });
  return best;
}

// ---- Picking (cached until the camera moves) --------------------------------------------

let pickKey = "";
const picks = [{}, {}];
function pickBuffers() {
  const key = [cam.yaw, cam.pitch, cam.dist, cam.panX, cam.panY, canvas.width, canvas.height].join(",");
  if (key === pickKey) return;
  pickKey = key;
  const w = canvas.width, h = canvas.height;
  picks.forEach((pb, mi) => {
    if (!pb.fbo || pb.w !== w || pb.h !== h) {
      pb.fbo = pb.fbo || gl.createFramebuffer(); pb.tex = pb.tex || gl.createTexture(); pb.depth = pb.depth || gl.createRenderbuffer();
      gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, pb.tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.bindRenderbuffer(gl.RENDERBUFFER, pb.depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, pb.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, pb.tex, 0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, pb.depth);
      pb.w = w; pb.h = h;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, pb.fbo);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(pickProg);
    const U = (n) => gl.getUniformLocation(pickProg, n);
    gl.uniformMatrix4fv(U("uMVP"), false, matrices(mi === 1).mvp);
    gl.uniform1f(U("uH"), 0); gl.uniform1f(U("uHw"), 0); gl.uniform1i(U("tA"), 0); gl.uniform1i(U("tB"), 1);
    // The mirror flips the winding; draw both faces for picking.
    gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(mesh.vao);
    gl.uniform1f(U("uPlain"), 0);
    gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0);
    if (mesh.plain) { gl.uniform1f(U("uPlain"), 1); gl.drawElements(gl.TRIANGLES, mesh.plain, gl.UNSIGNED_INT, mesh.count * 4); }
    gl.bindVertexArray(null);
  });
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}
const px4 = new Uint8Array(4);
function pick(clientX, clientY, mirror = false) {
  if (!mesh) return null;
  resize(); pickBuffers();
  const r = canvas.getBoundingClientRect(), w = canvas.width, h = canvas.height;
  const x = Math.floor(((clientX - r.left) / r.width) * w), y = h - 1 - Math.floor(((clientY - r.top) / r.height) * h);
  if (x < 0 || y < 0 || x >= w || y >= h) return null;
  gl.bindFramebuffer(gl.FRAMEBUFFER, picks[mirror ? 1 : 0].fbo);
  gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px4);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  if (px4[3] < 128) return null;
  return [(px4[0] * 256 + px4[1]) / 65535, (px4[2] * 128 + (px4[3] - 128)) / 32767];
}

// ---- Brushes ---------------------------------------------------------------------------------

const TOOLS = [
  ["lines", "Guide lines", "Draw along the model the way the hair runs (down the back, round a shoulder): the hair follows the whole curve, and the coat blends between your lines. A short flick makes a single arrow, for a small turn: drag its dot to move it, its head to turn it, click its dot to select it (set its reach, or Delete). Click a line to remove it."],
  ["parting", "Parting lines", "Draw a line the hair should part along, such as down the spine or round the face: the flow on each side is worked out on its own, with a clean edge between, so arrows on one side do not bend the other. Click a line to remove it."],
  ["comb", "Comb", "Drag the way the hair should lie."],
  ["part", "Part", "Draw a parting: the hair falls away from the line on both sides."],
  ["smooth", "Smooth", "Evens out the direction, length and clumps under the brush."],
  ["noise", "Noise", "Roughs up the direction a little, so it looks natural."],
  ["twist", "Twist", "Swirls the hair round the brush, for whorls and cowlicks. Alt twists the other way."],
  ["clump", "Clump", "Gathers hairs into tufts. Set how much with Amount."],
  ["fluff", "Fluff", "Lifts the hair up off the surface. Set how much with Amount."],
  ["len", "Length", "Drag to grow the hair longer, Alt-drag to cut it shorter."],
  ["dens", "Density", "Drag to thin the coat, Alt-drag to thicken it, up to twice as dense as made."],
  ["freeze", "Freeze", "Paint areas the other brushes and the guide lines must leave alone, such as the face or paws. Frozen areas show blue. Alt-drag to unfreeze."],
  ["erase", "Erase", "Back to the plain coat under the brush."],
  ["card", "Card", "Click a hair card to select it, then drag to bend it: the tip follows the pointer, the root stays put. Delete (or Alt-click) removes a card. Reshaped and removed cards stay that way when you change the card settings."],
  ["cdens", "Card density", "Drag for more cards here, Alt-drag for fewer. Only the cards change, not the baked fur."],
  ["clen", "Card length", "Drag to make the cards here longer, Alt-drag shorter. Only the cards change, not the baked fur."],
  ["stripe", "Stripe", "Draw a stripe: it swells in the middle and tapers to points at both ends, as tiger stripes do. Size sets its width. Alt-draw cuts a gap through the stripes instead."],
  ["ink", "Ink", "Paint the markings colour (Ink), for the dark rims round the eyes, the nose, the ear backs. Alt-drag takes ink away."],
  ["pale", "Pale", "Paint the pale colour, for white cheeks, muzzle, the spots over the eyes, belly and inner legs. Stripes still show through it. Alt-drag takes it away."],
  ["unmark", "Clear marks", "Clears the made markings and your painting under the brush, back to the plain coat, so you can draw your own (the face, say). Alt-drag brings the made markings back."],
];
const MARK_TOOLS = ["stripe", "ink", "pale", "unmark"], CARD_TOOLS = ["card", "cdens", "clen"];
const brush = { lazy: 30, tool: "comb", size: 40, strength: 0.5, amount: { clump: 0.7, fluff: 0.6, len: 1.4, dens: 0.4 }, exact: false };
const noiseF = (() => {
  // A smooth noise field over the layout, for the Noise brush.
  const f = new Float32Array(N), C = 24, g = new Float32Array((C + 1) * (C + 1));
  for (let i = 0; i < g.length; i++) g[i] = Math.random() * 2 - 1;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = (x / S) * C, v = (y / S) * C, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
    const s = (t) => t * t * (3 - 2 * t), at = (ii, jj) => g[jj * (C + 1) + ii];
    f[y * S + x] = (at(i, j) * (1 - s(a)) + at(i + 1, j) * s(a)) * (1 - s(b)) + (at(i, j + 1) * (1 - s(a)) + at(i + 1, j + 1) * s(a)) * s(b) + 0.35 * (Math.random() * 2 - 1);
  }
  return f;
})();

// One dab of the current brush at uv c (radius R in UV), d the stroke direction there (UV).
// inv: do the opposite (Alt, or Ctrl as before). tool: the brush to use (Shift makes it Smooth).
function dab(c, R, d, inv, tool = brush.tool) {
  // Opposites: Comb combs the other way, Part draws the hair in to the line, Smooth roughens
  // (Noise) and Noise smooths, Twist turns the other way, Clump and Fluff take it back out,
  // Length cuts and Density fills in, Freeze unfreezes. Erase has no opposite.
  let t = tool;
  if (t === "ink" || t === "pale" || t === "unmark") { paintMarks(c, R, inv, t); return; }
  if (inv && t === "smooth") t = "noise";
  else if (inv && t === "noise") t = "smooth";
  if (inv && t === "erase") return;
  if (inv && d && (t === "comb" || t === "part")) d = [-d[0], -d[1]];
  const ctrl = inv;
  const st = brush.strength, x0 = Math.max(0, Math.floor((c[0] - R) * S)), x1 = Math.min(S - 1, Math.ceil((c[0] + R) * S));
  const y0 = Math.max(0, Math.floor((c[1] - R) * S)), y1 = Math.min(S - 1, Math.ceil((c[1] + R) * S));
  let src = null;
  if (t === "smooth") {
    // Smooth reads from a copy, so the result does not depend on the order pixels are visited.
    src = {};
    for (const k of ["dx", "dy", "w", "len", "dens", "clump", "lift"]) src[k] = groom[k].slice();
  }
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * S + x;
    if (!groom.cover[i]) continue;
    const px = (x + 0.5) / S - c[0], py = (y + 0.5) / S - c[1], r = Math.hypot(px, py) / R;
    if (r >= 1) continue;
    let f = st * (1 - r * r) ** 2;
    if (t === "freeze") { freeze[i] += ((ctrl ? 0 : 1) - freeze[i]) * Math.min(1, f * 1.6); continue; }
    f *= 1 - freeze[i];
    if (f <= 0) continue;
    if (t === "cdens") { cardDens[i] = Math.min(3, Math.max(0, cardDens[i] + (ctrl ? -1 : 1) * f * 0.4)); continue; }
    if (t === "clen") { cardLen[i] = Math.min(3, Math.max(0.1, cardLen[i] + (ctrl ? -1 : 1) * f * 0.25)); continue; }
    if (t === "comb" && d) {
      turnTo(i, d[0], d[1], Math.min(1, f * 0.9));
    } else if (t === "part" && d) {
      // (Opposite: d was turned round, which flips the side, so the hair falls in to the line.)
      const side = Math.sign(d[0] * py - d[1] * px) || 1;
      turnTo(i, -d[1] * side * (inv ? -1 : 1), d[0] * side * (inv ? -1 : 1), Math.min(1, f * 0.8));
    } else if (t === "twist") {
      const l = Math.hypot(px, py) || 1, sg = ctrl ? -1 : 1;
      turnTo(i, (-py / l) * sg, (px / l) * sg, Math.min(1, f * 0.25));
    } else if (t === "noise") {
      const [ex, ey] = effDir(i), a = noiseF[i] * f * 0.25, ca = Math.cos(a), sa = Math.sin(a);
      setDir(i, ex * ca - ey * sa, ex * sa + ey * ca);
    } else if (t === "smooth") {
      let sx = 0, sy = 0, sl = 0, sd = 0, sc = 0, sf = 0, n = 0;
      for (let q = -3; q <= 3; q += 1.5) for (let p = -3; p <= 3; p += 1.5) {
        const xx = Math.min(S - 1, Math.max(0, Math.round(x + p))), yy = Math.min(S - 1, Math.max(0, Math.round(y + q))), j = yy * S + xx;
        if (!groom.cover[j]) continue;
        const w = src.w[j];
        const e = effOf(src.dx[j], src.dy[j], w, j); sx += e[0]; sy += e[1];
        sl += src.len[j]; sd += src.dens[j]; sc += src.clump[j]; sf += src.lift[j]; n++;
      }
      if (!n) continue;
      const [ex, ey] = effDir(i), k = Math.min(1, f * 0.8), l = Math.hypot(sx, sy) || 1;
      setDir(i, ex + (sx / l - ex) * k, ey + (sy / l - ey) * k);
      groom.len[i] += (sl / n - groom.len[i]) * k; groom.dens[i] += (sd / n - groom.dens[i]) * k;
      groom.clump[i] += (sc / n - groom.clump[i]) * k; groom.lift[i] += (sf / n - groom.lift[i]) * k;
    } else if ((t === "len" || t === "dens") && !brush.exact) {
      // Build up stroke by stroke: Length grows (Ctrl cuts), Density thins (Ctrl thickens, to 2x).
      const k = f * 0.06;
      if (t === "len") groom.len[i] = Math.min(2, Math.max(0.05, groom.len[i] + (ctrl ? -2 : 2) * k));
      else groom.dens[i] = Math.min(2, Math.max(0, groom.dens[i] + (ctrl ? 1 : -1) * k));
    } else if (t === "clump" || t === "fluff" || t === "len" || t === "dens") {
      const key = t === "fluff" ? "lift" : t, k = Math.min(1, f * 0.35);
      const target = inv ? (t === "len" || t === "dens" ? 1 : 0) : brush.amount[t];   // the opposite: back to as made
      groom[key][i] += (target - groom[key][i]) * k;
    } else if (t === "erase") {
      const k = Math.min(1, f * 0.6);
      groom.w[i] *= 1 - k; groom.len[i] += (1 - groom.len[i]) * k; groom.dens[i] += (1 - groom.dens[i]) * k;
      groom.clump[i] *= 1 - k; groom.lift[i] *= 1 - k;
      cardDens[i] += (1 - cardDens[i]) * k; cardLen[i] += (1 - cardLen[i]) * k;
    }
  }
}

// Marks brushes: a firm round brush on the marks layer (its edge one or two pixels soft).
function paintMarks(c, R, inv, t) {
  const st = brush.strength, x0 = Math.max(0, Math.floor((c[0] - R) * MP)), x1 = Math.min(MP - 1, Math.ceil((c[0] + R) * MP));
  const y0 = Math.max(0, Math.floor((c[1] - R) * MP)), y1 = Math.min(MP - 1, Math.ceil((c[1] + R) * MP)), soft = Math.max(1.5 / (R * MP), 0.08);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const r = Math.hypot((x + 0.5) / MP - c[0], (y + 0.5) / MP - c[1]) / R;
    if (r >= 1) continue;
    const k = Math.min(1, (1 - r) / soft) * st, o = (y * MP + x) * 3;
    const up = (q) => { markPaint[o + q] = Math.round(markPaint[o + q] + (255 - markPaint[o + q]) * k); };
    const down = (q) => { markPaint[o + q] = Math.round(markPaint[o + q] * (1 - k)); };
    if (t === "ink") { if (inv) { down(0); up(1); } else up(0); }
    else if (t === "pale") { if (inv) down(2); else up(2); }
    else if (inv) down(1);
    else { up(1); down(0); down(2); }
  }
  marksChanged = true;
}
// A stripe along a path on the model (uv points, with the brush radius at each in uv): swells in
// the middle, tapers to points at both ends, a little ragged along its edges. Alt: a gap instead.
function drawStripe(pts, inv) {
  if (pts.length < 2) return false;
  const len = [0];
  for (let k = 1; k < pts.length; k++) len.push(len[k - 1] + Math.hypot(pts[k].uv[0] - pts[k - 1].uv[0], pts[k].uv[1] - pts[k - 1].uv[1]));
  const L = len[len.length - 1];
  if (L <= 0) return false;
  const ph = Math.random() * 6.28, lean = 0.35 + 0.3 * Math.random();
  // Width along the stripe (t 0..1): widest a little off centre, a point at each end.
  const prof = (t) => Math.max(0, Math.sin(Math.PI * Math.pow(t, lean / 0.5 * 0.5 + 0.5))) ** 0.7 * (1 + 0.1 * Math.sin(ph + t * 23) + 0.06 * Math.sin(ph * 2 + t * 61));
  let any = false;
  for (let k = 1; k < pts.length; k++) {
    const A = pts[k - 1], B = pts[k];
    if (Math.hypot(B.uv[0] - A.uv[0], B.uv[1] - A.uv[1]) > 4 * Math.max(A.r, B.r)) continue;   // jumped a seam
    const rA = A.r * prof(len[k - 1] / L), rB = B.r * prof(len[k] / L), rm = Math.max(rA, rB);
    if (rm <= 0) continue;
    const x0 = Math.max(0, Math.floor((Math.min(A.uv[0], B.uv[0]) - rm) * MP)), x1 = Math.min(MP - 1, Math.ceil((Math.max(A.uv[0], B.uv[0]) + rm) * MP));
    const y0 = Math.max(0, Math.floor((Math.min(A.uv[1], B.uv[1]) - rm) * MP)), y1 = Math.min(MP - 1, Math.ceil((Math.max(A.uv[1], B.uv[1]) + rm) * MP));
    const dx = B.uv[0] - A.uv[0], dy = B.uv[1] - A.uv[1], dd = dx * dx + dy * dy || 1e-12;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = (x + 0.5) / MP - A.uv[0], py = (y + 0.5) / MP - A.uv[1];
      const t = Math.max(0, Math.min(1, (px * dx + py * dy) / dd)), d = Math.hypot(px - t * dx, py - t * dy), r = rA + (rB - rA) * t;
      const cov = Math.max(0, Math.min(1, (r - d) * MP + 0.5));
      if (cov <= 0) continue;
      const o = (y * MP + x) * 3, v = Math.round(cov * 255);
      if (inv) { markPaint[o + 1] = Math.max(markPaint[o + 1], v); markPaint[o] = Math.min(markPaint[o], 255 - v); }
      else markPaint[o] = Math.max(markPaint[o], v);
      any = true;
    }
  }
  if (any) marksChanged = true;
  return any;
}
// The stripe's path: the smoothed screen stroke picked onto the model, with the brush's radius
// on the model at each point.
function stripePath(screen, mirror) {
  const out = [];
  for (const [x, y] of smoothPath(screen)) {
    const uv = pick(x, y, mirror);
    if (!uv) continue;
    out.push({ uv, r: uvRadius(uv, brush.size * 0.5, mirror) });
  }
  return out;
}

// A stroke on the model: picks along the pointer's path, dabs spaced a fraction of the brush
// apart, the direction from one pick to the next. A jump in UV (across a seam) starts afresh.
const strokes = [null, null];
// px screen pixels at the picked point, as a radius on the UV layout: the size on the model (from
// the point's distance to the camera) over how much model one UV unit covers there. Measured on
// the surface, so a brush by the edge of a UV island does not reach into another one.
function uvRadius(at, px, mirror = false) {
  const i = pixelAt(at);
  if (!surf || !surf.has[i]) return 0.02;
  const o = i * 3, { model } = matrices(mirror), P = surf.pos;
  const z = model[2] * P[o] + model[6] * P[o + 1] + model[10] * P[o + 2] + model[14];
  const perPx = (2 * Math.max(0.1, cam.dist - z) * Math.tan(0.3)) / Math.max(1, canvas.clientHeight);
  // The surface's change per u and v is in the mesh's own units; the view scales the mesh to a
  // common size (the model matrix), so measure it in the same units as the pixels.
  const sc = Math.hypot(model[0], model[1], model[2]) || 1;
  const lu = sc * Math.hypot(surf.tu[o], surf.tu[o + 1], surf.tu[o + 2]), lv = sc * Math.hypot(surf.tv[o], surf.tv[o + 1], surf.tv[o + 2]);
  return Math.max(0.0005, Math.min(0.25, (px * perPx) / Math.max(1e-6, Math.sqrt(lu * lv))));
}
// The brush's size on the map, measured on the surface under the pointer: the map points a brush
// width away on screen (right and down). Measured this way it holds on stretched layouts and where
// pieces of the layout are stacked (there the map remembers only one of them).
function brushRadiusUV(e, at, mirror) {
  const r = brush.size, d = [];
  for (const [ox, oy] of [[r, 0], [-r, 0], [0, r], [0, -r]]) {
    const q = pick(e.clientX + ox, e.clientY + oy, mirror);
    if (q) { const du = Math.abs(q[0] - at[0]), dv = Math.abs(q[1] - at[1]); if (du < 0.5 && dv < 0.5) d.push(Math.hypot(du, dv)); }
  }
  if (d.length >= 2) { d.sort((a, b) => a - b); return Math.max(0.002, Math.min(0.25, d[Math.floor((d.length - 1) / 2)])); }
  return Math.max(0.002, uvRadius(at, r, mirror));
}
function strokeTo(e, si, mirror) {
  const at = pick(e.clientX, e.clientY, mirror);
  if (!at) { strokes[si] = null; return false; }
  const R = brushRadiusUV(e, at, mirror), s = strokes[si];
  const tool = e.shiftKey ? "smooth" : brush.tool, inv = e.altKey || e.ctrlKey;
  if (!s) { strokes[si] = { last: at, R }; if (!["comb", "part"].includes(tool)) dab(at, R, null, inv, tool); return true; }
  const dx = at[0] - s.last[0], dy = at[1] - s.last[1], L = Math.hypot(dx, dy);
  if (L > Math.max(0.08, R * 4)) { strokes[si] = { last: at, R }; return false; }
  const step = R * 0.25;
  if (L < step) return false;
  const d = [dx / L, dy / L], n = Math.floor(L / step);
  for (let k = 1; k <= n; k++) dab([s.last[0] + (dx * k) / n, s.last[1] + (dy * k) / n], (s.R + R) / 2, d, inv, tool);
  strokes[si] = { last: at, R };
  return true;
}

// ---- Pointer ------------------------------------------------------------------------------------

let mode = null, last = null, painted = false;
const ring = $("ring");
function showRing(e) {
  const r = canvas.getBoundingClientRect();
  const flowTool = brush.tool === "lines" || brush.tool === "parting" || brush.tool === "card";
  // Shift: Smooth (green); Alt: the opposite (red, dashed).
  ring.style.borderColor = e.shiftKey ? "rgba(120,230,140,.9)" : e.altKey || e.ctrlKey ? "rgba(255,120,110,.9)" : "rgba(255,255,255,.75)";
  ring.style.borderStyle = !e.shiftKey && (e.altKey || e.ctrlKey) ? "dashed" : "solid";
  Object.assign(ring.style, { display: mode === "orbit" || mode === "light" || (flowTool && !e.shiftKey) || mode === "line" || mode === "parting" ? "none" : "block", width: `${brush.size * 2}px`, height: `${brush.size * 2}px`,
    left: `${e.clientX - r.left - brush.size}px`, top: `${e.clientY - r.top - brush.size}px` });
}
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener("pointerdown", (e) => {
  canvas.setPointerCapture(e.pointerId);
  last = [e.clientX, e.clientY];
  // Middle-drag (or Ctrl + right-drag) pans; right-drag turns; Shift + right-drag moves the light.
  if (e.button === 1 || (e.button === 2 && (e.ctrlKey || e.metaKey))) mode = "pan";
  else if (e.button === 2) mode = e.shiftKey ? "light" : "orbit";
  else if (mesh && e.shiftKey && pick(e.clientX, e.clientY)) {
    // Shift + drag: smooth, whatever tool is in hand.
    mode = "paint"; pushUndo(); strokes[0] = strokes[1] = null; painted = false;
    painted = strokeTo(e, 0, false) || painted;
    if ($("mirror").checked) painted = strokeTo(e, 1, true) || painted;
    if (painted) { upload(); markDirty(); }
  } else if (mesh && brush.tool === "card") {
    const R = cardOpt.show && cards ? cardAt(e) : null;
    if (R && (e.altKey || e.ctrlKey)) { selCard = R; deleteCard(); mode = null; }
    else if (R) {
      selCard = R; mode = "cardbend";
      edit = { R, x: e.clientX, y: e.clientY, moved: false, pts: R.pts.map((q) => q.slice()) };
      renderBrush(); frame();
    } else { mode = "orbit"; edit = { x: e.clientX, y: e.clientY, deselect: true }; }
  } else if (mesh && brush.tool === "lines") {
    // A single arrow first (its head turns it, its dot moves it), then a line to remove, then a new line.
    const hk = headAt(e), ka = hk >= 0 ? -1 : arrowAt(e);
    const k = hk >= 0 || ka >= 0 ? -1 : arrowAt(e, true), at = pick(e.clientX, e.clientY);
    if (hk >= 0 || ka >= 0) {
      const A = arrows[hk >= 0 ? hk : ka];
      mode = hk >= 0 ? "turn" : "move";
      edit = { A, twin: $("mirror").checked ? twinOf(A) : null, x: e.clientX, y: e.clientY, moved: false };
    } else if (k >= 0) {
      const id = arrows[k].line;
      pushUndo(); arrows = arrows.filter((A) => A.line !== id); flowField(true); upload(); markDirty(); mode = null; syncButtons(); flowStatus();
    } else if (at) { mode = "line"; dragLine = { from: at, screen: [[e.clientX, e.clientY]], lazy: [e.clientX, e.clientY], cur: [e.clientX, e.clientY] }; }
    else mode = "orbit";
  } else if (mesh && brush.tool === "stripe") {
    if (pick(e.clientX, e.clientY)) { mode = "stripe"; dragLine = { screen: [[e.clientX, e.clientY]], lazy: [e.clientX, e.clientY], cur: [e.clientX, e.clientY], inv: e.altKey || e.ctrlKey }; }
    else mode = "orbit";
  } else if (mesh && brush.tool === "parting") {
    const k = partingAt(e), at = pick(e.clientX, e.clientY);
    if (k >= 0) {
      pushUndo(); partings.splice(k, 1); flowField(true); upload(); markDirty(); mode = null; syncButtons();
      status(`${partings.length} parting line${partings.length === 1 ? "" : "s"}.`);
    } else if (at) { mode = "parting"; dragLine = { screen: [[e.clientX, e.clientY]], lazy: [e.clientX, e.clientY], cur: [e.clientX, e.clientY] }; }
    else mode = "orbit";
  } else if (mesh && pick(e.clientX, e.clientY)) {
    mode = "paint"; pushUndo(); strokes[0] = strokes[1] = null; painted = false;
    painted = strokeTo(e, 0, false) || painted;
    if ($("mirror").checked) painted = strokeTo(e, 1, true) || painted;
    if (painted) { upload(); markDirty(); }
  } else mode = "orbit";
  showRing(e);
});
canvas.addEventListener("pointermove", (e) => {
  showRing(e);
  if (!mode) return;
  const dx = (e.clientX - last[0]) / canvas.clientWidth, dy = (e.clientY - last[1]) / canvas.clientHeight;
  last = [e.clientX, e.clientY];
  if (mode === "orbit") { if (edit && edit.deselect) edit.deselect = false; cam.yaw += dx * 4; cam.pitch = Math.max(-1.4, Math.min(1.4, cam.pitch + dy * 3)); frame(); }
  else if (mode === "pan") {
    // The model follows the pointer: one screen height is the view's height at the model's centre.
    const span = 2 * cam.dist * Math.tan(0.3);
    cam.panX += dx * span * (canvas.clientWidth / Math.max(1, canvas.clientHeight)); cam.panY -= dy * span; frame();
  }
  else if (mode === "light") { cam.lightAz -= dx * 4; cam.lightEl = Math.max(0.05, Math.min(1.5, cam.lightEl - dy * 3)); frame(); }
  else if (mode === "cardbend") {
    if (!edit.moved && Math.hypot(e.clientX - edit.x, e.clientY - edit.y) < 3) return;
    if (!edit.moved) { pushUndo(); edit.moved = true; pinCard(edit.R); }
    bendCard(edit.R, edit.pts, e.clientX - edit.x, e.clientY - edit.y);
    const m = meshOf(cards.recs);
    Object.assign(cards, m); sendCards();
  }
  else if (mode === "arrow") {
    const at = pick(e.clientX, e.clientY);
    if (at && Math.hypot(e.clientX - dragArrow.x, e.clientY - dragArrow.y) > 6) dragArrow.arrow = arrowFrom(dragArrow.from, at) || dragArrow.arrow;
    frame();
  } else if (mode === "move" || mode === "turn") {
    if (!edit.moved && Math.hypot(e.clientX - edit.x, e.clientY - edit.y) < 5) return;
    const at = pick(e.clientX, e.clientY);
    if (!at || !surf) return;
    const i = pixelAt(at);
    if (!surf.has[i]) return;
    if (!edit.moved) { pushUndo(); edit.moved = true; }
    const A = edit.A, P = [surf.pos[i * 3], surf.pos[i * 3 + 1], surf.pos[i * 3 + 2]];
    if (mode === "move") { A.p = P; A.n = normalAt(i); layFlat(A, A.d); }
    else layFlat(A, P.map((x, q) => x - A.p[q]));
    copyMirror(A, edit.twin);
    selArrow = A;
    frame();
  } else if (mode === "line" || mode === "parting" || mode === "stripe") {
    // Lazy mouse (as in ZBrush): the line is drawn by a point on a string behind the pointer,
    // which moves only once the string is pulled tight, so the line comes out smooth.
    const L = dragLine.lazy, R = brush.lazy, gx = e.clientX - L[0], gy = e.clientY - L[1], g = Math.hypot(gx, gy);
    dragLine.cur = [e.clientX, e.clientY];
    if (g > R) {
      L[0] += (gx * (g - R)) / g; L[1] += (gy * (g - R)) / g;
      dragLine.screen.push([L[0], L[1]]);
    }
    frame();
  } else if (mode === "paint") {
    let any = strokeTo(e, 0, false);
    if ($("mirror").checked) any = strokeTo(e, 1, true) || any;
    if (any) { painted = true; upload(); markDirty(); }
  }
});
const endDrag = () => {
  if (mode === "paint" && !painted) undo.pop();
  if (mode === "arrow") {
    if (dragArrow && dragArrow.arrow) {
      pushUndo();
      arrows.push(dragArrow.arrow);
      if ($("mirror").checked) arrows.push(mirrored(dragArrow.arrow));
      flowField(true); upload(); markDirty();
      flowStatus();
    }
    dragArrow = null; frame();
  }
  if (mode === "move" || mode === "turn") {
    if (edit.moved) { flowField(true); upload(); markDirty(); }
    else { selArrow = selArrow === edit.A ? null : edit.A; frame(); }
    edit = null; renderBrush();
  }
  if (mode === "parting") {
    const line = dragLine ? lineFrom(strokeUVs(dragLine)) : [];
    if (line.length) {
      pushUndo();
      const pl = { id: line[0].line, pts: line.map(({ p, d, n }) => ({ p, d, n })) };
      partings.push(pl);
      if ($("mirror").checked) partings.push({ id: `${pl.id}m`, pts: pl.pts.map((c) => ({ p: [-c.p[0], c.p[1], c.p[2]], d: [-c.d[0], c.d[1], c.d[2]], n: [-c.n[0], c.n[1], c.n[2]] })) });
      flowField(true); upload(); markDirty();
      status(`${partings.length} parting line${partings.length === 1 ? "" : "s"}.`);
    } else status("Draw a longer line along the model.");
    dragLine = null; frame();
  }
  if (mode === "stripe") {
    if (dragLine && dragLine.screen.length > 1) {
      pushUndo();
      let any = drawStripe(stripePath(dragLine.screen, false), dragLine.inv);
      if ($("mirror").checked) any = drawStripe(stripePath(dragLine.screen, true), dragLine.inv) || any;
      if (any) { uploadMarks(); markDirty(); } else { undo.pop(); status("Draw the stripe along the model."); }
    }
    dragLine = null; frame();
  }
  if (mode === "cardbend") {
    if (edit.moved) { storePin(edit.R); markDirty(); saveCardsLocal(); const cc = $("cardCount"); if (cc) cc.textContent = cardText(); }
    edit = null;
  }
  if (mode === "orbit" && edit && edit.deselect) { selCard = null; renderBrush(); frame(); }
  if (mode === "orbit") edit = null;
  // A short flick with Guide lines: a single arrow.
  const flick = mode === "line" && dragLine && (() => {
    const P = dragLine.screen.concat([dragLine.cur]);
    let L = 0;
    for (let k = 1; k < P.length; k++) L += Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]);
    return L > 6 && L < 45 ? P[P.length - 1] : null;
  })();
  if (flick) {
    const to = pick(flick[0], flick[1]), A = to ? arrowFrom(dragLine.from, to) : null;
    if (A) {
      pushUndo();
      arrows.push(A);
      if ($("mirror").checked) arrows.push(mirrored(A));
      flowField(true); upload(); markDirty(); flowStatus(); renderBrush();
    }
    dragLine = null; frame();
  }
  if (mode === "line" && dragLine) {
    const line = dragLine ? lineFrom(strokeUVs(dragLine)) : [];
    if (line.length) {
      pushUndo();
      arrows.push(...line);
      if ($("mirror").checked) arrows.push(...line.map(mirrored));
      flowField(true); upload(); markDirty(); flowStatus();
    } else status("Draw a longer line along the model.");
    dragLine = null; frame();
  }
  mode = null; syncButtons();
};
canvas.addEventListener("pointerup", endDrag);
canvas.addEventListener("pointercancel", endDrag);
canvas.addEventListener("pointerleave", () => { if (!mode) ring.style.display = "none"; });
canvas.addEventListener("wheel", (e) => { e.preventDefault(); cam.dist = Math.max(1.2, Math.min(10, cam.dist * Math.exp(e.deltaY * 0.001))); frame(); }, { passive: false });
addEventListener("resize", frame);
addEventListener("keyup", (e) => { if (e.key === "Alt") e.preventDefault(); });
addEventListener("keydown", (e) => {
  if (e.key === "Alt") e.preventDefault();
  if (e.target.tagName === "INPUT" && e.target.type !== "checkbox" && e.target.type !== "range") return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); stepHistory(e.shiftKey ? redo : undo, e.shiftKey ? undo : redo); }
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") { e.preventDefault(); stepHistory(redo, undo); }
  else if ((e.key === "Delete" || e.key === "Backspace") && selArrow && brush.tool === "lines") { e.preventDefault(); removeArrow(selArrow); }
  else if ((e.key === "Delete" || e.key === "Backspace") && selCard && brush.tool === "card") { e.preventDefault(); deleteCard(); }
  else if (e.key.toLowerCase() === "h" && !e.ctrlKey && !e.metaKey && !e.altKey) { $("showFlow").checked = !$("showFlow").checked; frame(); }
  else if (e.key.toLowerCase() === "f" && !e.ctrlKey && !e.metaKey && !e.altKey) { cam.panX = cam.panY = 0; cam.dist = 3.2; frame(); }
  else if (e.key === "[" || e.key === "]") { brush.size = Math.max(5, Math.min(200, Math.round(brush.size * (e.key === "]" ? 1.15 : 1 / 1.15)))); renderBrush(); }
});

// ---- Panel ------------------------------------------------------------------------------------

function slider(host, label, value, min, max, step, onInput, fmt) {
  const row = document.createElement("label");
  row.className = "row";
  const name = document.createElement("span"), out = document.createElement("span"), input = document.createElement("input");
  name.textContent = label;
  Object.assign(input, { type: "range", min, max, step, value });
  out.textContent = fmt(value);
  input.oninput = () => { const v = +input.value; out.textContent = fmt(v); onInput(v); };
  row.append(name, input, out);
  host.append(row);
}
// Line icons for the brushes and buttons (24 x 24, drawn in the text colour).
const ICONS = {
  lines: '<path d="M4 19c3-1 4-6 7-8s6-1 8-6"/><path d="M15 4.5l4 .5-.8 3.9"/>',
  parting: '<path d="M12 3v18" stroke-dasharray="2.5 2.5"/><path d="M10 6C7 8 5 12 4.5 17M14 6c3 2 5 6 5.5 11M9 10c-1.5 2-2 4-2 7M15 10c1.5 2 2 4 2 7"/>',
  comb: '<path d="M4 7h16v3H4z"/><path d="M6 10v8M9 10v8M12 10v8M15 10v8M18 10v8"/>',
  part: '<path d="M12 4v16"/><path d="M9 8L5 12l4 4M15 8l4 4-4 4"/>',
  smooth: '<path d="M3 9c2-3 4 3 6 0s4 3 6 0 4 3 6 0"/><path d="M3 16h18"/>',
  noise: '<path d="M3 13l2-4 2 7 2-9 2 8 2-6 2 7 2-5 2 4 2-2"/>',
  twist: '<path d="M12 12a2 2 0 1 1 2 2 4 4 0 0 1-6-1 6 6 0 0 1 4-7 8 8 0 0 1 8 6"/>',
  clump: '<path d="M5 20c2-5 5-9 7-16M12 20V4M19 20c-2-5-5-9-7-16M8.5 20c1-5 2.5-10 3.5-16M15.5 20c-1-5-2.5-10-3.5-16"/>',
  fluff: '<path d="M4 20c1-4 0-7-1-9M8 20c1-5 1-8 0-11M12 20c0-5 1-9 2-12M16 20c0-4 2-7 4-9"/><path d="M17 3l3 3M20 3l-3 3"/>',
  len: '<path d="M12 21V8"/><path d="M8 7l4-4 4 4"/><path d="M6 21h12"/>',
  dens: '<circle cx="6" cy="6" r="1.3"/><circle cx="12" cy="6" r="1.3"/><circle cx="18" cy="6" r="1.3"/><circle cx="9" cy="12" r="1.3"/><circle cx="15" cy="12" r="1.3"/><circle cx="6" cy="18" r="1.3"/><circle cx="12" cy="18" r="1.3"/><circle cx="18" cy="18" r="1.3"/>',
  freeze: '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/><path d="M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5"/>',
  erase: '<path d="M14.5 4.5l5 5-9 9H6l-2.5-2.5z"/><path d="M10 9l5 5M10.5 18.5H20"/>',
  card: '<path d="M7 20c-1-6 1-12 5-17l3 1c-3 5-4 10-3 16z"/>',
  cdens: '<path d="M4 20c-.5-5 1-10 4-14l2.5 1C8 11 7 15 7.5 20zM10.5 20c-.5-5 1-10 4-14l2.5 1c-2.5 4-3.5 8-3 13zM17 20c0-4 1-8 3-11"/>',
  clen: '<path d="M6 21c-1-6 1-11 4-16l2.5 1C10 11 9 16 9.5 21z"/><path d="M18 20V6M15 9l3-3 3 3"/>',
  stripe: '<path d="M4 19C8 13 14 8 20 5 16 11 10 16 4 19z"/>',
  ink: '<path d="M12 3c3 4.5 6 8 6 11a6 6 0 0 1-12 0c0-3 3-6.5 6-11z" fill="currentColor" fill-opacity=".85"/>',
  pale: '<path d="M12 3c3 4.5 6 8 6 11a6 6 0 0 1-12 0c0-3 3-6.5 6-11z"/><path d="M9 14.5a3 3 0 0 0 3 3"/>',
  unmark: '<circle cx="12" cy="12" r="8"/><path d="M6.5 6.5l11 11"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>',
  clear: '<path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13"/>',
  save: '<path d="M12 3v11M7.5 9.5L12 14l4.5-4.5"/><path d="M4 16v4h16v-4"/>',
  load: '<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5"/><path d="M4 16v4h16v-4"/>',
  open: '<path d="M3 7V5h6l2 2h10v12H3z"/><path d="M3 10h18"/>',
  bake: '<path d="M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-3.5 2-5 1 1.5 1 2.5 2.5 3 .5-3-.5-5.5.5-8z"/>',
};
const icon = (k) => ICONS[k] ? `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k]}</svg>` : "";
// The fixed buttons get their icons once.
for (const [id, k] of [["undo", "undo"], ["redo", "redo"], ["clear", "clear"], ["saveGroom", "save"], ["loadGroom", "load"], ["open", "open"], ["bake", "bake"]]) {
  const b = document.getElementById(id);
  if (b && !b.querySelector(".ico")) { b.insertAdjacentHTML("afterbegin", icon(k)); b.classList.add("withIco"); }
}
function renderTools() {
  const host = $("tools");
  host.textContent = "";
  for (const [k, label] of TOOLS) {
    if (k === "stripe") host.append(Object.assign(document.createElement("div"), { className: "toolGroup", textContent: "Markings" }));
    if (k === "card") host.append(Object.assign(document.createElement("div"), { className: "toolGroup", textContent: "Cards" }));
    const b = document.createElement("button");
    b.innerHTML = `${icon(k)}<span>${label}</span>`; b.className = `tool${brush.tool === k ? " on" : ""}`;
    b.title = TOOLS.find((x) => x[0] === k)[2];
    b.onclick = () => {
      brush.tool = k;
      // Picking a flow tool shows the arrows and lines again, so you see what you edit.
      if (k === "lines" || k === "parting") $("showFlow").checked = true;
      // The card tools need the cards on screen.
      if (CARD_TOOLS.includes(k) && !cardOpt.show) { cardOpt.show = true; renderCards(); makeCards(); saveCardsLocal(); }
      if (k !== "card") selCard = null;
      renderTools(); renderBrush(); upload();
    };
    host.append(b);
  }
}
function renderBrush() {
  const host = $("brushOpts");
  host.textContent = "";
  if (brush.tool === "freeze") {
    const b = Object.assign(document.createElement("button"), { textContent: "Unfreeze all" });
    b.onclick = () => { if (!freeze.some((v) => v > 0)) return; pushUndo(); freeze.fill(0); upload(); markDirty(); };
    host.append(b);
  }
  if (brush.tool === "parting" || brush.tool === "lines" || brush.tool === "stripe")
    slider(host, "Lazy mouse", brush.lazy, 0, 120, 5, (v) => { brush.lazy = v; }, (v) => (v ? `${v}px` : "off"));
  if (brush.tool === "parting") {
    const b = Object.assign(document.createElement("button"), { textContent: "Remove all partings" });
    b.onclick = () => { if (!partings.length) return; pushUndo(); partings = []; flowField(true); upload(); markDirty(); };
    host.append(b);
    $("toolHint").textContent = TOOLS.find((x) => x[0] === "parting")[2];
    frame();
    return;
  }
  if (brush.tool === "card") {
    const add = (label, fn, on = true) => { const b = Object.assign(document.createElement("button"), { textContent: label, disabled: !on }); b.onclick = fn; host.append(b); };
    add("Remove card", () => deleteCard(), !!selCard);
    add("Reset card shape", () => {
      if (!selCard || !selCard.pinned) return;
      pushUndo(); cardEdits.pin = cardEdits.pin.filter((P) => P.id !== selCard.id); selCard = null;
      markDirty(); saveCardsLocal(); makeCards(); renderBrush();
    }, !!(selCard && selCard.pinned));
    add("Undo all card edits", () => {
      if (!cardEdits.pin.length && !cardEdits.del.length) return;
      pushUndo(); cardEdits = { del: [], pin: [] }; selCard = null; markDirty(); saveCardsLocal(); makeCards(); renderBrush();
    }, !!(cardEdits.pin.length || cardEdits.del.length));
    $("toolHint").textContent = TOOLS.find((x) => x[0] === "card")[2];
    frame();
    return;
  }
  if (brush.tool === "lines") {
    const b = Object.assign(document.createElement("button"), { textContent: "Remove all lines" });
    b.onclick = () => {
      const keep = arrows.filter((A) => !A.line);
      if (keep.length === arrows.length) return;
      pushUndo(); arrows = keep; flowField(true); upload(); markDirty(); flowStatus();
    };
    host.append(b);
    if (arrows.some((A) => !A.line)) {
      const b2 = Object.assign(document.createElement("button"), { textContent: "Remove all arrows" });
      b2.onclick = () => { pushUndo(); arrows = arrows.filter((A) => A.line); selArrow = null; flowField(true); upload(); markDirty(); flowStatus(); renderBrush(); };
      host.append(b2);
    }
    if (selArrow && arrows.includes(selArrow)) {
      let t = 0;
      slider(host, "Reach", selArrow.r || REACH, 0.02, 0.3, 0.01, (v) => {
        selArrow.r = v;
        if ($("mirror").checked) copyMirror(selArrow, twinOf(selArrow));
        frame();
        clearTimeout(t); t = setTimeout(() => { flowField(true); upload(); markDirty(); }, 120);
      }, (v) => v.toFixed(2));
      const rm = Object.assign(document.createElement("button"), { textContent: "Remove arrow" });
      rm.onclick = () => removeArrow(selArrow);
      host.append(rm);
    }
    $("toolHint").textContent = TOOLS.find((x) => x[0] === brush.tool)[2];
    frame();
    return;
  }
  slider(host, "Size", brush.size, 5, 200, 1, (v) => { brush.size = v; }, (v) => `${v}px`);
  slider(host, "Strength", brush.strength, 0.05, 1, 0.05, (v) => { brush.strength = v; }, (v) => `${Math.round(v * 100)}%`);
  const t = brush.tool;
  if (t === "len" || t === "dens") {
    const c = Object.assign(document.createElement("label"), { className: "check" }), box = Object.assign(document.createElement("input"), { type: "checkbox", checked: brush.exact });
    box.onchange = () => { brush.exact = box.checked; renderBrush(); };
    c.append(box, " Paint an exact value");
    host.append(c);
    if (brush.exact && t === "len") slider(host, "Length", brush.amount.len, 0.05, 2, 0.05, (v) => { brush.amount.len = v; }, (v) => `${v.toFixed(2)}×`);
    if (brush.exact && t === "dens") slider(host, "Density", brush.amount.dens, 0, 1, 0.05, (v) => { brush.amount.dens = v; }, (v) => `${Math.round(v * 100)}%`);
  }
  if (t === "cdens" || t === "clen") {
    const b = Object.assign(document.createElement("button"), { textContent: "Clear card painting" });
    b.onclick = () => {
      if (!cardDens.some((v) => v !== 1) && !cardLen.some((v) => v !== 1)) return;
      pushUndo(); cardDens.fill(1); cardLen.fill(1); markDirty(); saveCardsLocal(); makeCards();
    };
    host.append(b);
  }
  if (MARK_TOOLS.includes(t)) {
    const b = Object.assign(document.createElement("button"), { textContent: "Remove all painted marks" });
    b.onclick = () => { if (!marksPainted()) return; pushUndo(); markPaint.fill(0); uploadMarks(); markDirty(); };
    host.append(b);
  }
  if (t === "clump" || t === "fluff") slider(host, "Amount", brush.amount[t], 0, 1, 0.05, (v) => { brush.amount[t] = v; }, (v) => `${Math.round(v * 100)}%`);
  $("toolHint").textContent = TOOLS.find((x) => x[0] === t)[2];
}
function renderView() {
  const host = $("viewOpts");
  host.textContent = "";
  slider(host, "Hair size", tiles, 1, 12, 1, (v) => { tiles = v; markDirty(); makeMats(); frame(); }, (v) => `${v} tiles`);
  host.append(Object.assign(document.createElement("p"), { className: "hint", textContent: "Hair size: how many tiles of fur span the model's UVs. More tiles, finer and shorter hair." }));
  slider(host, "Live length", view.length, 0.3, 3, 0.05, (v) => { view.length = v; frame(); }, (v) => `${v.toFixed(2)}×`);
  slider(host, "Shells", view.shells, 8, 64, 4, (v) => { view.shells = v; frame(); }, (v) => `${v}`);
}
function syncButtons() { $("undo").disabled = !undo.length; $("redo").disabled = !redo.length; }
function markDirty() { dirty = true; }
const status = (t) => { $("status").textContent = t; };

$("undo").onclick = () => stepHistory(undo, redo);
$("redo").onclick = () => stepHistory(redo, undo);
$("clear").onclick = () => { pushUndo(); resetGroom(); arrows = []; partings = []; freeze.fill(0); flowField(); upload(); markDirty(); };
$("showDir").onchange = (e) => { view.show = +e.target.value; frame(); };
$("showFlow").onchange = () => frame();
$("open").onclick = () => $("file").click();

// Save and load a groom as a file, to reuse it. On a model with the same UVs everything comes
// back (brushes, arrows, freeze). On another model only the flow arrows carry over: they live
// on the model in 3D (models are centred and scaled alike), so each is moved onto the nearest
// point of the new surface. Brush work is painted on the UVs and cannot move to other UVs.
$("saveGroom").onclick = async () => {
  if (!mesh) return;
  const data = { kind: "motif-loom-groom", version: 1, rel: 1, S, tiles, uvSig: mesh.uvSig, arrows, partings, groom: b64(encode()), dens2: 1,
    freeze: freeze.some((v) => v > 0) ? b64(Uint8Array.from(freeze, (v) => Math.round(v * 255))) : undefined, marks: await marksPNG(), cards: cardSave() };
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" })),
    download: `${(G || "groom").replace(/[^\w.-]+/g, "_")}.groom.json` });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  status("Groom saved (in your Downloads folder).");
};
$("loadGroom").onclick = () => { if (mesh) $("groomFile").click(); else status("Open a model first."); };
$("groomFile").onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (d.kind !== "motif-loom-groom") throw new Error("That is not a Motif Loom groom file.");
    pushUndo();
    const bytes = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
    if (d.S === S && d.uvSig && d.uvSig === mesh.uvSig) {
      decodeInto(bytes(d.groom), !!d.dens2);
      arrows = d.arrows || [];
      partings = d.partings || [];
      const fz = d.freeze ? bytes(d.freeze) : null;
      for (let i = 0; i < N; i++) freeze[i] = fz ? fz[i] / 255 : 0;
      await readMarksPNG(d.marks);
      if (d.tiles) { tiles = d.tiles; renderView(); makeMats(); }
      if (cardLoad(d.cards)) { renderCards(); renderBrush(); }
      flowField();
      if (!d.rel) toRelative();              // saved before strokes were turns from the flow
      status(`Groom loaded: ${f.name}.`);
    } else {
      arrows = (d.arrows || []).map(onSurface).filter(Boolean);
      partings = (d.partings || []).map((pl) => ({ id: pl.id, pts: pl.pts.map(onSurface).filter(Boolean) })).filter((pl) => pl.pts.length > 1);
      flowField(true);
      status(arrows.length ? `Different model: brought over ${arrows.length} flow arrow${arrows.length === 1 ? "" : "s"}. Brush work only loads onto the same model.`
        : "Different model, and that groom has no guide lines to bring over.");
    }
    upload(); markDirty(); syncButtons(); frame();
  } catch (err) { status(String(err.message || err)); }
};
// An arrow from another model, moved onto the nearest point of this one and laid flat on it.
function onSurface(A) {
  if (!surf || !A || !A.p || !A.d) return null;
  let best = -1, bd = Infinity;
  const P = surf.pos;
  for (let i = 0; i < N; i++) {
    if (!surf.has[i]) continue;
    const dd = (P[i * 3] - A.p[0]) ** 2 + (P[i * 3 + 1] - A.p[1]) ** 2 + (P[i * 3 + 2] - A.p[2]) ** 2;
    if (dd < bd) { bd = dd; best = i; }
  }
  if (best < 0) return null;
  const p = [P[best * 3], P[best * 3 + 1], P[best * 3 + 2]], n = normalAt(best);
  const k = A.d[0] * n[0] + A.d[1] * n[1] + A.d[2] * n[2];
  const d = A.d.map((x, q) => x - k * n[q]), l = Math.hypot(...d);
  return l > 1e-4 ? { ...A, p, d: d.map((x) => x / l), n } : null;
}
$("file").onchange = async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  try { setMesh(parseOBJ(await f.text())); $("sub").textContent = f.name; status(""); } catch (err) { status(String(err.message || err)); }
};

// Bake: save the groom beside the mesh; the Painter panel watches groom.json and bakes from it.
let bakeId = 0;
$("bake").onclick = async () => {
  if (!G) { status("Open this from Painter (Motif Loom fur panel → Groom…) to bake onto a fur layer."); return; }
  $("bake").disabled = true;
  try {
    // Painter reads these files as they change; if one is busy for a moment, try again.
    const put = async (file, body) => {
      for (let k = 0; ; k++) {
        try {
          const r = await fetch(`/api/groom?g=${encodeURIComponent(G)}&file=${file}`, { method: "POST", body });
          if (r.ok) return;
          if (k >= 5) throw new Error(`Could not save ${file}.`);
        } catch (err) { if (k >= 5) throw new Error(`Could not save ${file} (is Motif Loom still running?).`); }
        await new Promise((res) => setTimeout(res, 300));
      }
    };
    bakeId = Date.now();
    await put("groom.bin", encodeExport());
    const stripes = undefined;   // markings lie as Painter tiles them, so no stripe coordinates
    await put("groom.json", JSON.stringify({ S, T: tiles, bakeId, dens2: 1, arrows, partings, edit: editLayer(), rel: 1, freeze: freeze.some((v) => v > 0) ? b64(Uint8Array.from(freeze, (v) => Math.round(v * 255))) : undefined, stripes, marks: await marksPNG(), cards: cardSave() }));
    dirty = false;
    status("Sent. Painter is baking…");
    waitForPainter(bakeId);
  } catch (err) { status(String(err.message || err)); }
  $("bake").disabled = false;
};
async function waitForPainter(id) {
  for (let k = 0; k < 240 && id === bakeId; k++) {
    await new Promise((r) => setTimeout(r, 500));
    try {
      const r = await fetch(`${BASE}painter.json?t=${Date.now()}`, { cache: "no-store" });
      if (!r.ok) continue;
      const p = await r.json();
      if (p.bakeId !== id) continue;
      status(p.ok ? `Baked in Painter: ${p.size} px in ${p.seconds} s.` : `Painter could not bake: ${p.error}`);
      return;
    } catch {}
  }
  if (id === bakeId) status("No answer from Painter. Is the Motif Loom fur panel open there?");
}
addEventListener("beforeunload", (e) => { if (dirty) { e.preventDefault(); e.returnValue = ""; } });

// The fur's settings follow Painter: the panel rewrites fur.json when they change.
async function pollFur() {
  try {
    const r = await fetch(`${BASE}fur.json?t=${Date.now()}`, { cache: "no-store" });
    if (r.ok) { const t = await r.text(); if (t !== furJsonText) { furJsonText = t; applyFur(JSON.parse(t)); } }
  } catch {}
  loadPainted();
}
// painted.png, re-read when Painter exports a new one.
async function loadPainted() {
  try {
    const r = await fetch(`${BASE}painted.png`, { method: "HEAD", cache: "no-store" });
    const tag = r.ok ? `${r.headers.get("Last-Modified")}|${r.headers.get("Content-Length")}` : "";
    if (tag === paintedTag) return;
    paintedTag = tag;
    if (!tag) { amounts = null; hasColour = false; upload(); return; }
    const read = async (name) => {
      const r2 = await fetch(`${BASE}${name}?t=${Date.now()}`, { cache: "no-store" });
      if (!r2.ok) return null;
      const img = await createImageBitmap(await r2.blob(), { colorSpaceConversion: "none" });
      const cv = new OffscreenCanvas(S, S), x = cv.getContext("2d");
      x.drawImage(img, 0, 0, S, S);
      return x.getImageData(0, 0, S, S).data;
    };
    const [rgb, fl, pc] = await Promise.all([read("painted.png"), read("painted_fluff.png"), read("painted_colour.png")]);
    if (!rgb) return;
    hasColour = !!pc;
    paintedRGB = pc || null;
    if (pc) { gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, tC); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, S, S, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(pc.buffer)); }
    for (let i = 0; i < N; i++) rgb[i * 4 + 3] = fl ? fl[i * 4] : 0;
    amounts = rgb;
    upload();
    status("Showing the amounts painted in Painter.");
  } catch {}
}

function renderCards() {
  const host = $("cardOpts");
  host.textContent = "";
  const c = Object.assign(document.createElement("label"), { className: "check" }), box = Object.assign(document.createElement("input"), { type: "checkbox", checked: cardOpt.show });
  box.onchange = () => { cardOpt.show = box.checked; if (box.checked) makeCards(); else { selCard = null; frame(); } renderCards(); saveCardsLocal(); };
  c.append(box, " Show hair cards");
  host.append(c);
  if (!cardOpt.show) return;
  const again = () => { cardOpt.preset = "Custom"; $("cardPreset").value = "Custom"; clearTimeout(cardTimer); cardTimer = setTimeout(makeCards, 120); };
  // Presets.
  const pr = Object.assign(document.createElement("label"), { className: "row" }), sel = Object.assign(document.createElement("select"), { id: "cardPreset" });
  sel.style.gridColumn = "span 2";
  for (const name of [...Object.keys(CARD_PRESETS), "Custom"]) sel.append(new Option(name, name));
  sel.value = cardOpt.preset || "Custom";
  sel.onchange = () => {
    if (sel.value === "Custom") return;
    Object.assign(cardOpt, cardPreset(sel.value, cardOpt));
    renderCards(); makeCards();
  };
  pr.append(Object.assign(document.createElement("span"), { textContent: "Preset" }), sel);
  host.append(pr);
  const S1 = (label, key, lo, hi, st, fmt, tip) => {
    slider(host, label, cardOpt[key], lo, hi, st, (v) => { cardOpt[key] = v; again(); }, fmt);
    if (tip) host.lastChild.title = tip;
  };
  const x = (v) => `${v.toFixed(2)}×`, pc = (v) => `${Math.round(v * 100)}%`, deg = (v) => `${v}°`;
  S1("Cards", "count", 200, 30000, 100, (v) => `${v}`);
  S1("Length", "length", 0.5, 10, 0.25, x, "How long the cards are, times the hair's length.");
  S1("Width", "width", 0.2, 3, 0.05, x);
  S1("Lift", "lift", 0, 80, 1, deg, "How steeply the cards rise off the skin at the root.");
  host.append(Object.assign(document.createElement("div"), { className: "toolGroup", textContent: "Shape" }));
  S1("Segments", "segments", 2, 16, 1, (v) => `${v}`, "Points along each card. More bend more smoothly round curves (and cost triangles: two per segment).");
  S1("Follow", "follow", 0, 1, 0.05, pc, "How far each card follows the guide lines and combing along its length. 0: straight on the way it starts at the root.");
  S1("Droop", "droop", 0, 0.95, 0.05, pc, "How fast the cards fall back toward the skin after the root.");
  S1("Taper", "taper", 0, 0.95, 0.05, pc, "How much narrower the card is at the tip.");
  S1("Twist", "twist", 0, 180, 5, deg, "How far each card turns about itself from root to tip.");
  S1("Messy", "messy", 0, 3, 0.05, x, "How far each card turns off the way the hair lies, at random.");
  S1("Length var.", "lengthVar", 0, 1, 0.05, pc, "How much card lengths differ, card to card.");
  S1("Root depth", "rootDepth", 0, 0.2, 0.01, pc, "How far the root sinks into the skin (of the card's length), to hide where it starts.");
  S1("Off skin", "clearance", 0, 4, 0.1, x, "How far the cards keep off the skin where the body curves under them. Raise it if the skin cuts through cards (flat dark slivers); 0 lets them sink in.");
  S1("Curl", "curl", 0, 3, 0.05, x, "The fur's Curl, carried onto the cards as a wave (times the fur's own; 0 for straight cards).");
  S1("Clumping", "clumping", 0, 2, 0.05, x, "How strongly the cards gather where the fur clumps (Clump brush and the fur's Clumps).");
  S1("Budget", "budget", 0, 200000, 1000, (v) => (v ? `${Math.round(v / 1000)}k` : "off"), "Most triangles the cards may have. Past it, fewer cards are made (each layer keeps its share).");
  S1("Seed", "seed", 1, 99, 1, (v) => `${v}`);
  // The layers: a row each.
  host.append(Object.assign(document.createElement("div"), { className: "toolGroup", textContent: "Layers" }));
  const tb = Object.assign(document.createElement("table"), { className: "cardLayers" });
  tb.innerHTML = "<tr><th></th><th title='Share of the cards'>Share</th><th title='Length, times the cards'>Len</th><th title='Width'>Wid</th><th title='Lift, times the cards'>Lift</th></tr>";
  const fields = [["share", 0, 1, 0.01, 100, "%"], ["L", 0.1, 3, 0.05, 1, "×"], ["W", 0.1, 3, 0.05, 1, "×"], ["lift", 0, 4, 0.1, 1, "×"]];
  KINDS.forEach((K, k) => {
    const Ly = cardOpt.layers[k], tr = document.createElement("tr"), td0 = document.createElement("td");
    const cb = Object.assign(document.createElement("input"), { type: "checkbox", checked: Ly.on !== false, title: `Show ${K.name.toLowerCase()} cards (export takes only the layers shown)` });
    cb.onchange = () => { Ly.on = cb.checked; again(); };
    const lab = document.createElement("label");
    lab.append(cb, ` ${K.name}`); td0.append(lab); tr.append(td0);
    for (const [key, lo, hi, st, mul, unit] of fields) {
      const td = document.createElement("td"), inp = Object.assign(document.createElement("input"), { type: "number", min: lo * mul, max: hi * mul, step: st * mul, title: unit });
      inp.value = +(Ly[key] * mul).toFixed(2);
      inp.onchange = () => { const v = Math.max(lo, Math.min(hi, (+inp.value || 0) / mul)); Ly[key] = v; inp.value = +(v * mul).toFixed(2); again(); };
      td.append(inp); tr.append(td);
    }
    tb.append(tr);
  });
  host.append(tb);
  host.append(Object.assign(document.createElement("p"), { className: "hint", id: "cardCount", textContent: cards ? cardText() : "" }));
  host.append(Object.assign(document.createElement("p"), { className: "hint", textContent: "Cards grow the way the hair lies and follow the guide lines along their length, as long as the hair is (Length brush), lifted by Fluff, gathered where clumped and waved by Curl. They come in layers, as game hair is built: a dense base near the skin, volume, clumps, thin clumps, then flyaways that break the outline. The Cards brushes paint more or longer cards in places; the Card tool bends or removes single cards." }));
  const b = Object.assign(document.createElement("button"), { textContent: "Export cards…" });
  b.onclick = async () => {
    if (!cards || !cards.cards) { status("No cards to export yet."); return; }
    b.disabled = true;
    try {
      const name = `${(G || "fur").replace(/[^\w.-]+/g, "_")}_cards`;
      const blob = await exportCards(cards, atlas, { centre: mesh.centre, radius: mesh.radius, name });
      const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `${name}.zip` });
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      status(`Exported ${cards.cards} hair cards (${name}.zip, in your Downloads folder).`);
    } catch (err) { status(String(err.message || err)); }
    b.disabled = false;
  };
  host.append(b);
}

// ---- Keeping the card settings ------------------------------------------------------------------
// With the groom (Bake to Painter and Save groom), and in this browser between visits.
const cardBytes = (a) => (a.some((v) => v !== 1) ? b64(Uint8Array.from(a, (v) => Math.round(Math.min(3, v) * 85))) : undefined);
function cardSave() {
  const { show, ...opt } = cardOpt;
  return { t: Date.now(), show, opt, dens: cardBytes(cardDens), len: cardBytes(cardLen), edits: cardEdits };
}
function cardLoad(d) {
  if (!d || !d.opt) return false;
  const { layers, ...rest } = d.opt;
  Object.assign(cardOpt, CARD_DEFAULTS, rest, { show: !!d.show });
  cardOpt.layers = layerDefaults();
  if (Array.isArray(layers)) layers.forEach((Ly, k) => { if (cardOpt.layers[k]) Object.assign(cardOpt.layers[k], Ly); });
  const fill = (arr, t) => {
    arr.fill(1);
    if (!t) return;
    const s2 = atob(t);
    if (s2.length === N) for (let i = 0; i < N; i++) arr[i] = s2.charCodeAt(i) / 85;
  };
  fill(cardDens, d.dens); fill(cardLen, d.len);
  cardEdits = { del: (d.edits && d.edits.del) || [], pin: (d.edits && d.edits.pin) || [] };
  selCard = null;
  return true;
}
let cardSaveTimer = 0;
const cardKeyLocal = () => `motifloom.cards.${G || "local"}`;
function saveCardsLocal() {
  clearTimeout(cardSaveTimer);
  cardSaveTimer = setTimeout(() => { try { localStorage.setItem(cardKeyLocal(), JSON.stringify(cardSave())); } catch {} }, 800);
}
function cardsLocal() { try { return JSON.parse(localStorage.getItem(cardKeyLocal()) || "null"); } catch { return null; } }

async function start() {
  renderTools(); renderBrush(); renderView(); syncButtons(); renderCards();
  if (!G) { tiles = 4; $("drop").textContent = "Open an OBJ with UVs to groom it, or open this from Painter's Motif Loom fur panel (Groom…)."; makeMarks(); return; }
  $("sub").textContent = G;
  try {
    const fr = await fetch(`${BASE}fur.json`, { cache: "no-store" });
    if (fr.ok) { furJsonText = await fr.text(); const s0 = JSON.parse(furJsonText); tiles = Math.max(4, Math.min(12, Math.round(s0.tiling || 4))); applyFur(s0); } else makeMarks();
    const mr = await fetch(`${BASE}mesh.obj`, { cache: "no-store" });
    if (!mr.ok) throw new Error("Painter's mesh was not found. Click Groom… in Painter again.");
    setMesh(parseOBJ(await mr.text(), JSON.parse(furJsonText || "{}").textureSet || ""));
    if (mesh.only) $("sub").textContent = `${G} · ${mesh.only}`;
    const [gb, gj] = await Promise.all([fetch(`${BASE}groom.bin`, { cache: "no-store" }), fetch(`${BASE}groom.json`, { cache: "no-store" })]);
    if (gb.ok && gj.ok) {
      const meta = await gj.json();
      if (meta.S === S) {
        decodeInto(new Uint8Array(await gb.arrayBuffer()), !!meta.dens2); tiles = meta.T || tiles;
        if (meta.freeze) { const t = atob(meta.freeze); if (t.length === N) for (let i = 0; i < N; i++) freeze[i] = t.charCodeAt(i) / 255; }
        if (Array.isArray(meta.partings)) partings = meta.partings;
        if (meta.marks) await readMarksPNG(meta.marks);
        if (Array.isArray(meta.arrows) && meta.arrows.length) arrows = meta.arrows;
        // Cards: as last sent with the groom, or as last left here if that is newer.
        const lc = cardsLocal(), mc = meta.cards;
        cardLoad(lc && (!mc || (lc.t || 0) > (mc.t || 0)) ? lc : mc);
        flowField();
        if (meta.edit) readEditLayer(meta.edit);
        if (!(meta.rel && meta.edit)) toRelative();       // saved before strokes were turns from the flow
        renderView(); makeMats(); upload();
      }
    }
    if (!(gb.ok && gj.ok)) cardLoad(cardsLocal());
    renderCards(); renderBrush();
    if (cardOpt.show) makeCards();
    setInterval(pollFur, 2000);
  } catch (err) { $("drop").textContent = String(err.message || err); }
}
start();
window.furGroom = { groom, brush, cam, view, pick, dab, upload, frame, drawStripe, stripePath, uploadMarks, markPaint, flowField, effDir, uvRadius, get surf() { return surf; }, get arrows() { return arrows; }, get mesh() { return mesh; },
  cardOpt, cardDens, cardLen, makeCards, renderCards, matrices, get cards() { return cards; }, get cardEdits() { return cardEdits; },
  get selCard() { return selCard; }, set selCard(R) { selCard = R; }, cardAt, bendCard, pinCard, storePin, deleteCard, sendCards };
