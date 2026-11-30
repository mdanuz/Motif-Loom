// Motif Loom Hair: human hair on skin (eyebrows, stubble and beards, moustache, scalp, chest, arm,
// leg and back hair), kept apart from the fur. Fur covers a whole model; this grows sparse hairs
// in painted zones over the skin, so the skin shows between them: every map comes with an
// opacity, and in Painter the hair is a layer over your skin.
//
// The hairs are drawn one by one on the model's UV layout, at their real size: the model's own
// scale (from the mesh) turns millimetres into pixels everywhere, so a 9 mm eyebrow hair is 9 mm
// on the forehead and on a stretched part of the layout alike. Each hair grows from a root
// sampled at the zone's density, shaped by the anatomy of where it grows (hair_anatomy.js: how
// thick, long and which way the hair grows in each part of a brow, a beard, the scalp, the chest,
// arms, legs and back) and by how it is kept: Groomed takes a zone from natural (soft, patchy
// edges with strays, uneven lengths) to maintained (a clean line, trimmed even, combed in line).

import { fieldFor, faceFrame, EDGE, noise3 } from "./hair_anatomy.js";
import { applyGroom, cellAt } from "./hair_groom_data.js";
import { clamp01, hexRGB, hash2 as hash } from "./util.js";

export const ZONES = [
  { id: "scalp", label: "Scalp", flow: "crown" },
  { id: "brows", label: "Eyebrows", flow: "brows" },
  { id: "moustache", label: "Moustache", flow: "moustache" },
  { id: "beard", label: "Beard", flow: "beard" },
  { id: "chest", label: "Chest", flow: "chest" },
  { id: "arms", label: "Arms", flow: "limbs" },
  { id: "legs", label: "Legs", flow: "legs" },
  { id: "back", label: "Back", flow: "back" },
];

// The controls every zone has, with their ranges (low, high, step) and what they mean.
export const CONTROLS = [
  ["density", "Density", 0, 300, 1, "hairs per cm² where it grows thickest"],
  ["length", "Length", 0.2, 80, 0.1, "mm"],
  ["lengthVar", "Length variation", 0, 1, 0.01, ""],
  ["thick", "Thickness", 0.01, 0.15, 0.005, "mm"],
  ["groom", "Groomed", 0, 1, 0.01, "0 natural (soft patchy edges, strays, uneven) .. 1 kept (clean lines, trimmed even)"],
  ["combed", "Combed", 0, 1, 0.01, "brows brushed up, beard and moustache combed down, scalp slicked back"],
  ["patchy", "Patchiness", 0, 1, 0.01, "bare patches where the hair grows thin (cheeks, connectors)"],
  ["whorls", "Whorls", 0, 1, 0.01, "S-curves and swirls in the grain"],
  ["fade", "Fade", 0, 1, 0.01, "scalp: shorter down the sides and back"],
  ["curl", "Curl", 0, 1, 0.01, ""],
  ["curlSize", "Curl size", 0.5, 10, 0.1, "mm"],
  ["lift", "Lift", 0, 1, 0.01, "how far the hair stands off the skin"],
  ["angle", "Direction", -180, 180, 1, "° turned from the natural way"],
  ["spread", "Spread", 0, 1, 0.01, "how much each hair strays from it"],
  ["clump", "Clumping", 0, 1, 0.01, ""],
  ["opacity", "Opacity", 0, 1, 0.01, ""],
  ["colourVar", "Colour variation", 0, 1, 0.01, ""],
  ["greys", "Greys", 0, 1, 0.01, "share of grey and white hairs"],
  ["tipLight", "Lighter tips", 0, 1, 0.01, ""],
  ["shadow", "Skin shadow", 0, 1, 0.01, "the follicles' tint under shaved hair"],
  ["rough", "Roughness", 0.1, 1, 0.01, ""],
];

const P = (o) => ({ density: 80, length: 8, lengthVar: 0.3, thick: 0.06, groom: 0.3, combed: 0, patchy: 0.15, whorls: 0.2, fade: 0,
  curl: 0.1, curlSize: 3, lift: 0.25, angle: 0, spread: 0.15, clump: 0.1, opacity: 1, colourVar: 0.25, greys: 0, tipLight: 0.15,
  shadow: 0, rough: 0.45, colour: "#2a1f17", ...o });

// Presets per zone, by how the hair is worn. Real figures: brows about 100 hairs per cm² and 5 to
// 11 mm; a beard 50 to 90 per cm², growing about 0.3 to 0.5 mm a day (so 1 day of stubble is about
// 0.4 mm, a week about 3 mm); scalp about 200 per cm² (clipper guards: #1 3 mm, #2 6 mm); chest,
// arm, leg and back hair 5 to 35 per cm².
export const PRESETS = {
  brows: {
    natural: P({ density: 110, length: 9, lengthVar: 0.35, thick: 0.07, groom: 0.15, patchy: 0.1, whorls: 0.2, curl: 0.04, lift: 0.3, spread: 0.18, clump: 0.25, shadow: 0.12 }),
    "fine (natural)": P({ density: 80, length: 7, lengthVar: 0.3, thick: 0.05, groom: 0.4, patchy: 0.1, whorls: 0.1, curl: 0.03, lift: 0.2, spread: 0.12, clump: 0.15, shadow: 0.06 }),
    bushy: P({ density: 150, length: 12, lengthVar: 0.5, thick: 0.08, groom: 0, patchy: 0.05, whorls: 0.45, curl: 0.12, lift: 0.4, spread: 0.32, clump: 0.35, shadow: 0.15 }),
    "shaped (groomed)": P({ density: 115, length: 8, lengthVar: 0.15, thick: 0.065, groom: 0.85, patchy: 0, whorls: 0.05, curl: 0.03, lift: 0.15, spread: 0.07, clump: 0.4, shadow: 0.1 }),
    "brushed up": P({ density: 125, length: 9, lengthVar: 0.15, thick: 0.075, groom: 0.7, combed: 0.85, patchy: 0, whorls: 0, curl: 0, lift: 0.35, spread: 0.05, clump: 0.55, colourVar: 0.1, shadow: 0.15 }),
  },
  beard: {
    "stubble 1 day": P({ density: 70, length: 0.4, lengthVar: 0.25, thick: 0.1, groom: 0.9, patchy: 0.2, whorls: 0.3, curl: 0, lift: 0.75, spread: 0.3, clump: 0, shadow: 0.55 }),
    "stubble 3 days": P({ density: 70, length: 1.2, lengthVar: 0.3, thick: 0.1, groom: 0.8, patchy: 0.25, whorls: 0.35, curl: 0.05, lift: 0.6, spread: 0.3, clump: 0, shadow: 0.45 }),
    "stubble 7 days": P({ density: 70, length: 2.8, lengthVar: 0.35, thick: 0.1, groom: 0.6, patchy: 0.3, whorls: 0.4, curl: 0.2, lift: 0.5, spread: 0.3, clump: 0.05, shadow: 0.35 }),
    "short boxed (lined)": P({ density: 80, length: 6, lengthVar: 0.15, thick: 0.1, groom: 0.95, combed: 0.3, patchy: 0.1, whorls: 0.2, curl: 0.25, curlSize: 3, lift: 0.4, spread: 0.2, clump: 0.25, shadow: 0.3 }),
    "full natural": P({ density: 85, length: 35, lengthVar: 0.45, thick: 0.1, groom: 0.05, patchy: 0.35, whorls: 0.5, curl: 0.45, curlSize: 6, lift: 0.45, spread: 0.32, clump: 0.4, shadow: 0.25 }),
    "full groomed": P({ density: 85, length: 25, lengthVar: 0.2, thick: 0.1, groom: 0.85, combed: 0.6, patchy: 0.1, whorls: 0.2, curl: 0.3, curlSize: 6, lift: 0.4, spread: 0.18, clump: 0.45, shadow: 0.25 }),
  },
  moustache: {
    "stubble 3 days": P({ density: 75, length: 1.2, lengthVar: 0.3, thick: 0.1, groom: 0.8, patchy: 0.15, curl: 0.05, lift: 0.6, spread: 0.25, shadow: 0.45 }),
    natural: P({ density: 90, length: 9, lengthVar: 0.3, thick: 0.1, groom: 0.3, patchy: 0.1, whorls: 0.2, curl: 0.2, lift: 0.3, spread: 0.2, clump: 0.3, shadow: 0.3 }),
    "chevron (groomed)": P({ density: 100, length: 14, lengthVar: 0.15, thick: 0.1, groom: 0.85, combed: 0.7, patchy: 0, whorls: 0.05, curl: 0.1, lift: 0.25, spread: 0.1, clump: 0.5, shadow: 0.25 }),
    walrus: P({ density: 100, length: 22, lengthVar: 0.3, thick: 0.1, groom: 0.2, combed: 0.4, patchy: 0.05, whorls: 0.15, curl: 0.2, lift: 0.3, spread: 0.2, clump: 0.45, shadow: 0.2 }),
  },
  scalp: {
    "shaved (regrowth)": P({ density: 200, length: 0.4, lengthVar: 0.2, thick: 0.08, groom: 1, patchy: 0, whorls: 0.2, curl: 0, lift: 0.8, spread: 0.2, shadow: 0.55 }),
    "buzz #1 (3 mm)": P({ density: 200, length: 3, lengthVar: 0.1, thick: 0.08, groom: 1, patchy: 0, whorls: 0.25, curl: 0.05, lift: 0.55, spread: 0.15, shadow: 0.4 }),
    "buzz #2 (6 mm)": P({ density: 200, length: 6, lengthVar: 0.1, thick: 0.08, groom: 1, patchy: 0, whorls: 0.25, curl: 0.08, lift: 0.5, spread: 0.15, clump: 0.1, shadow: 0.35 }),
    "crew cut (faded)": P({ density: 200, length: 18, lengthVar: 0.15, thick: 0.08, groom: 0.9, combed: 0.3, fade: 0.85, patchy: 0, whorls: 0.2, curl: 0.12, lift: 0.45, spread: 0.15, clump: 0.25, shadow: 0.3 }),
    "short textured": P({ density: 200, length: 35, lengthVar: 0.3, thick: 0.08, groom: 0.6, patchy: 0, whorls: 0.35, curl: 0.25, curlSize: 8, lift: 0.5, spread: 0.25, clump: 0.45, shadow: 0.2 }),
    "short coily": P({ density: 190, length: 8, lengthVar: 0.3, thick: 0.09, groom: 0.8, patchy: 0, whorls: 0.1, curl: 1, curlSize: 1.2, lift: 0.6, spread: 0.4, clump: 0.3, shadow: 0.4 }),
  },
  chest: {
    sparse: P({ density: 10, length: 14, lengthVar: 0.45, thick: 0.05, groom: 0, patchy: 0.4, whorls: 0.4, curl: 0.5, curlSize: 4, lift: 0.2, spread: 0.45, clump: 0.1, opacity: 0.9 }),
    medium: P({ density: 22, length: 18, lengthVar: 0.45, thick: 0.06, groom: 0, patchy: 0.3, whorls: 0.45, curl: 0.55, curlSize: 4, lift: 0.25, spread: 0.45, clump: 0.15 }),
    hairy: P({ density: 35, length: 24, lengthVar: 0.45, thick: 0.065, groom: 0, patchy: 0.2, whorls: 0.5, curl: 0.6, curlSize: 5, lift: 0.3, spread: 0.45, clump: 0.25 }),
    trimmed: P({ density: 22, length: 5, lengthVar: 0.2, thick: 0.06, groom: 0.9, patchy: 0.25, whorls: 0.35, curl: 0.3, curlSize: 3, lift: 0.3, spread: 0.35, clump: 0.05, shadow: 0.15 }),
  },
  arms: {
    vellus: P({ density: 30, length: 4, lengthVar: 0.4, thick: 0.02, groom: 0, patchy: 0.2, whorls: 0.2, curl: 0.1, lift: 0.15, spread: 0.2, opacity: 0.45, colour: "#8a6e55" }),
    light: P({ density: 18, length: 10, lengthVar: 0.4, thick: 0.04, groom: 0, patchy: 0.25, whorls: 0.25, curl: 0.25, lift: 0.15, spread: 0.25, opacity: 0.8 }),
    hairy: P({ density: 28, length: 15, lengthVar: 0.4, thick: 0.055, groom: 0, patchy: 0.2, whorls: 0.3, curl: 0.35, lift: 0.2, spread: 0.3, clump: 0.15 }),
  },
  legs: {
    vellus: P({ density: 25, length: 5, lengthVar: 0.4, thick: 0.02, groom: 0, patchy: 0.2, whorls: 0.2, curl: 0.1, lift: 0.15, spread: 0.2, opacity: 0.45, colour: "#8a6e55" }),
    light: P({ density: 15, length: 12, lengthVar: 0.4, thick: 0.045, groom: 0, patchy: 0.25, whorls: 0.25, curl: 0.3, lift: 0.15, spread: 0.25, opacity: 0.8 }),
    hairy: P({ density: 25, length: 18, lengthVar: 0.4, thick: 0.06, groom: 0, patchy: 0.2, whorls: 0.3, curl: 0.4, lift: 0.2, spread: 0.3, clump: 0.15 }),
    "shaved (regrowth)": P({ density: 25, length: 0.8, lengthVar: 0.2, thick: 0.05, groom: 1, patchy: 0.1, whorls: 0.1, curl: 0, lift: 0.6, spread: 0.2, shadow: 0.25 }),
  },
  back: {
    vellus: P({ density: 20, length: 4, lengthVar: 0.4, thick: 0.02, groom: 0, patchy: 0.25, whorls: 0.2, curl: 0.1, lift: 0.1, spread: 0.2, opacity: 0.4, colour: "#8a6e55" }),
    hairy: P({ density: 18, length: 16, lengthVar: 0.45, thick: 0.055, groom: 0, patchy: 0.35, whorls: 0.4, curl: 0.5, lift: 0.2, spread: 0.4, clump: 0.15 }),
  },
};

// ---- random numbers (stable per hair) ----
const lin = (c) => c.map((x) => x ** 2.2), srgb = (x) => Math.max(0, Math.min(1, x)) ** (1 / 2.2);
const sstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

// ---- the model on the layout ----
// mesh: { tris: [[{p:[x,y,z], n:[x,y,z]?, u, v} x3], ...], unitMM } (v up, as in OBJ).
// Rasterised on a G x G grid of the layout: per cell the point on the model, its normal and how the
// layout's u and v run on the model there (Tu, Tv: model units per unit of u or v).
export function surfaceGrid(mesh, G) {
  const N = G * G, pos = new Float32Array(N * 3), nrm = new Float32Array(N * 3), Tu = new Float32Array(N * 3), Tv = new Float32Array(N * 3), has = new Uint8Array(N);
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  for (const t of mesh.tris) {
    const e1 = sub(t[1].p, t[0].p), e2 = sub(t[2].p, t[0].p);
    const d1 = [t[1].u - t[0].u, t[1].v - t[0].v], d2 = [t[2].u - t[0].u, t[2].v - t[0].v];
    const det = d1[0] * d2[1] - d2[0] * d1[1];
    if (Math.abs(det) < 1e-14) continue;
    const tu = e1.map((x, q) => (x * d2[1] - e2[q] * d1[1]) / det), tv = e2.map((x, q) => (x * d1[0] - e1[q] * d2[0]) / det);
    const fn = cross(e1, e2), fl = Math.hypot(...fn) || 1;
    const px = t.map((c) => [c.u * G, (1 - c.v) * G]);
    const area = (px[1][0] - px[0][0]) * (px[2][1] - px[0][1]) - (px[2][0] - px[0][0]) * (px[1][1] - px[0][1]);
    if (Math.abs(area) < 1e-9) continue;
    const x0 = Math.max(0, Math.floor(Math.min(px[0][0], px[1][0], px[2][0]))), x1 = Math.min(G - 1, Math.ceil(Math.max(px[0][0], px[1][0], px[2][0])));
    const y0 = Math.max(0, Math.floor(Math.min(px[0][1], px[1][1], px[2][1]))), y1 = Math.min(G - 1, Math.ceil(Math.max(px[0][1], px[1][1], px[2][1])));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const qx = x + 0.5, qy = y + 0.5;
      const w0 = ((px[1][0] - qx) * (px[2][1] - qy) - (px[2][0] - qx) * (px[1][1] - qy)) / area;
      const w1 = ((px[2][0] - qx) * (px[0][1] - qy) - (px[0][0] - qx) * (px[2][1] - qy)) / area, w2 = 1 - w0 - w1;
      if (w0 < -0.02 || w1 < -0.02 || w2 < -0.02) continue;
      const i = y * G + x;
      if (has[i] && (w0 < 0 || w1 < 0 || w2 < 0)) continue;
      has[i] = 1;
      for (let q = 0; q < 3; q++) {
        pos[i * 3 + q] = w0 * t[0].p[q] + w1 * t[1].p[q] + w2 * t[2].p[q];
        nrm[i * 3 + q] = t[0].n ? w0 * t[0].n[q] + w1 * t[1].n[q] + w2 * t[2].n[q] : fn[q] / fl;
        Tu[i * 3 + q] = tu[q]; Tv[i * 3 + q] = tv[q];
      }
      const l = Math.hypot(nrm[i * 3], nrm[i * 3 + 1], nrm[i * 3 + 2]) || 1;
      for (let q = 0; q < 3; q++) nrm[i * 3 + q] /= l;
    }
  }
  // Grow each island by two cells (taking the nearest cell's surface): the maps are finer than
  // the grid, and without it the pixels along every island's edge would find no skin under them,
  // leaving a bare line at each UV seam.
  const from = new Int32Array(G * G).fill(-1);      // a grown cell: the island cell it copies
  for (let ring = 0; ring < 2; ring++) {
    const add = [];
    for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
      const i = y * G + x;
      if (has[i]) continue;
      for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const X = x + ox, Y = y + oy;
        if (X < 0 || Y < 0 || X >= G || Y >= G || !has[Y * G + X]) continue;
        add.push([i, Y * G + X]);
        break;
      }
    }
    for (const [i, j] of add) {
      has[i] = 2; from[i] = has[j] === 1 ? j : from[j];
      for (let q = 0; q < 3; q++) { pos[i * 3 + q] = pos[j * 3 + q]; nrm[i * 3 + q] = nrm[j * 3 + q]; Tu[i * 3 + q] = Tu[j * 3 + q]; Tv[i * 3 + q] = Tv[j * 3 + q]; }
    }
  }
  return { G, pos, nrm, Tu, Tv, has, from };
}

// Distance over the skin (mm) from every cell to the nearest cell where seed(c) holds; only
// through the model's own cells, so the gaps between UV islands are never taken for an edge.
export function distOnSkin(grid, G, cellMM, seed) {
  const D = new Float32Array(G * G).fill(1e9), has = grid.has, r2 = Math.SQRT2;
  // An island's own border is no edge of the zone: a mask often reads 0 there just from where its
  // pixels fall, so only cells at least two cells inside an island can be where the zone ends.
  const border = new Uint8Array(G * G);
  for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
    const c = y * G + x;
    if (has[c] === 1) continue;
    for (let oy = -2; oy <= 2; oy++) for (let ox = -2; ox <= 2; ox++) {
      const X = x + ox, Y = y + oy;
      if (X >= 0 && Y >= 0 && X < G && Y < G) border[Y * G + X] = 1;
    }
  }
  for (let c = 0; c < G * G; c++) if (has[c] === 1 && !border[c] && seed(c)) D[c] = 0;
  const relax = (c, j, k) => { if (has[j]) { const v = D[j] + k * cellMM[c]; if (v < D[c]) D[c] = v; } };
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
      const c = y * G + x;
      if (!has[c] || D[c] === 0) continue;
      if (x > 0) relax(c, c - 1, 1);
      if (y > 0) { relax(c, c - G, 1); if (x > 0) relax(c, c - G - 1, r2); if (x < G - 1) relax(c, c - G + 1, r2); }
    }
    for (let y = G - 1; y >= 0; y--) for (let x = G - 1; x >= 0; x--) {
      const c = y * G + x;
      if (!has[c] || D[c] === 0) continue;
      if (x < G - 1) relax(c, c + 1, 1);
      if (y < G - 1) { relax(c, c + G, 1); if (x < G - 1) relax(c, c + G + 1, r2); if (x > 0) relax(c, c + G - 1, r2); }
    }
  }
  return D;
}

// Draw the hairs. zones: [{ id, weight: Float32Array(n*n) 0..1, settings }], skin: grid from
// surfaceGrid, unitMM: millimetres per model unit, opts.mid: the body's middle (x). Returns RGBA
// maps (n x n): colour, opacity, height, normal (DirectX), roughness, and the flow (the way the
// hair lies) for the seams, with stats (hairs drawn per zone).
export function drawHair(zones, grid, n, unitMM, seed = 1, opts = {}) {
  const N = n * n, G = grid.G;
  // colour (linear, premultiplied), alpha, height
  const R = new Float32Array(N), Gc = new Float32Array(N), B = new Float32Array(N), A = new Float32Array(N), H = new Float32Array(N);
  // the skin shadow (follicles tinting the skin under short hair): kept apart from the hair, so it
  // only tints the skin's colour and never takes over its roughness or normals
  const SR = new Float32Array(N), SG = new Float32Array(N), SB = new Float32Array(N), SA = new Float32Array(N);
  let shadeBase = null;
  const FX = new Float32Array(N), FY = new Float32Array(N), RO = new Float32Array(N);
  const cellOf = (x, y) => { const gx = Math.min(G - 1, Math.max(0, Math.floor((x / n) * G))), gy = Math.min(G - 1, Math.max(0, Math.floor((y / n) * G))); return gy * G + gx; };
  // A direction on the model at cell c, written as a pixel step (x right, y down), and how many
  // pixels a millimetre is along it.
  const toPixel = (c, d) => {
    const o = c * 3, Tu = grid.Tu, Tv = grid.Tv, nx = grid.nrm[o], ny = grid.nrm[o + 1], nz = grid.nrm[o + 2];
    const dn = d[0] * nx + d[1] * ny + d[2] * nz, t = [d[0] - dn * nx, d[1] - dn * ny, d[2] - dn * nz];
    const g00 = Tu[o] ** 2 + Tu[o + 1] ** 2 + Tu[o + 2] ** 2, g11 = Tv[o] ** 2 + Tv[o + 1] ** 2 + Tv[o + 2] ** 2;
    const g01 = Tu[o] * Tv[o] + Tu[o + 1] * Tv[o + 1] + Tu[o + 2] * Tv[o + 2], gd = g00 * g11 - g01 * g01;
    if (!(Math.abs(gd) > 1e-20)) return null;
    const r0 = t[0] * Tu[o] + t[1] * Tu[o + 1] + t[2] * Tu[o + 2], r1 = t[0] * Tv[o] + t[1] * Tv[o + 1] + t[2] * Tv[o + 2];
    const a = (g11 * r0 - g01 * r1) / gd, b = (g00 * r1 - g01 * r0) / gd;      // du, dv per unit of t
    // pixels per model unit along it: |(a, -b)| * n / |t|
    const tl = Math.hypot(...t) || 1e-9, pl = Math.hypot(a, b) * n;
    if (!(pl > 0)) return null;
    return { dx: a / Math.hypot(a, b), dy: -b / Math.hypot(a, b), pxPerMM: pl / tl / unitMM };
  };
  // Each zone on the model: the points painted (w > 0.2), on the grid's cells.
  const cellW = (W, c) => W[Math.min(n - 1, Math.floor(((Math.floor(c / G) + 0.5) / G) * n)) * n + Math.min(n - 1, Math.floor((((c % G) + 0.5) / G) * n))];
  const ptsOf = (W) => {
    const out = [];
    for (let c = 0; c < G * G; c++) {
      if (!grid.has[c]) continue;
      const w = cellW(W, c);
      if (!(w > 0.2)) continue;
      out.push({ c, w, p: [grid.pos[c * 3], grid.pos[c * 3 + 1], grid.pos[c * 3 + 2]], n: [grid.nrm[c * 3], grid.nrm[c * 3 + 1], grid.nrm[c * 3 + 2]] });
    }
    return out;
  };
  const zonePts = zones.map((Z) => ptsOf(Z.weight));
  // The middle of the body (x): given by the baker from the whole model, else the zones' own.
  let mid = opts.mid;
  if (mid == null) { let s = 0, k = 0; for (const P of zonePts) for (const q of P) { s += q.p[0]; k++; } mid = k ? s / k : 0; }
  const ptsById = (id) => zones.reduce((a, Z, i) => (Z.id === id ? a.concat(zonePts[i]) : a), []);
  const face = faceFrame(ptsById("beard"), ptsById("moustache"), mid);
  // The size of a grid cell on the skin, in mm.
  const cellMM = new Float32Array(G * G);
  for (let c = 0; c < G * G; c++) {
    if (!grid.has[c]) continue;
    const o = c * 3, Tu = grid.Tu, Tv = grid.Tv;
    const cx = Tu[o + 1] * Tv[o + 2] - Tu[o + 2] * Tv[o + 1], cy = Tu[o + 2] * Tv[o] - Tu[o] * Tv[o + 2], cz = Tu[o] * Tv[o + 1] - Tu[o + 1] * Tv[o];
    cellMM[c] = (Math.sqrt(Math.hypot(cx, cy, cz)) / G) * unitMM;
  }
  const stats = { hairs: 0, zones: {} };

  zones.forEach((Z, zi) => {
    const S = Z.settings, W = Z.weight, flowKind = (ZONES.find((z) => z.id === Z.id) || {}).flow || "limbs";
    const pts = zonePts[zi];
    if (!pts.length) return;
    const groom = clamp01(S.groom ?? 0), edgeK = EDGE[flowKind] || EDGE.limbs;
    const field = fieldFor(flowKind, pts, S, { mid, face, unitMM });
    // Distance (mm, over the skin) from inside the zone to its edge, and from outside to the zone.
    const inside = new Uint8Array(G * G);
    for (const q of pts) inside[q.c] = 1;
    const dIn = distOnSkin(grid, G, cellMM, (c) => !inside[c]);
    const strayMM = edgeK.stray * (1 - groom), dOut = strayMM > 0 ? distOnSkin(grid, G, cellMM, (c) => inside[c] === 1) : null;
    const feather = lerp(edgeK.feather, 0.4, groom);
    // The field per cell, worked out when first needed.
    const fd = new Float32Array(G * G * 3), fdens = new Float32Array(G * G), flen = new Float32Array(G * G), flift = new Float32Array(G * G), fpatch = new Float32Array(G * G), done = new Uint8Array(G * G);
    // the zone's groom (from the Hair Groom view), laid over the anatomy
    const Gm = Z.groom || null, fla = new Float32Array(G * G), fcl = new Float32Array(G * G), fcu = new Float32Array(G * G);
    const at = (c) => {
      if (!done[c]) {
        done[c] = 1;
        const p = [grid.pos[c * 3], grid.pos[c * 3 + 1], grid.pos[c * 3 + 2]], nn = [grid.nrm[c * 3], grid.nrm[c * 3 + 1], grid.nrm[c * 3 + 2]];
        let f = field(p, nn);
        if (Gm) {
          f = applyGroom(Gm, cellAt(Gm, ((c % G) + 0.5) / G, 1 - (Math.floor(c / G) + 0.5) / G), f, nn);
          fla[c] = f.liftAdd; fcl[c] = f.clumpAdd; fcu[c] = f.curlAdd;
        }
        fd[c * 3] = f.d[0]; fd[c * 3 + 1] = f.d[1]; fd[c * 3 + 2] = f.d[2];
        fdens[c] = f.dens; flen[c] = f.len; flift[c] = f.lift; fpatch[c] = f.patch ?? 0.7;
      }
      return c;
    };
    const flow = (c) => [fd[c * 3], fd[c * 3 + 1], fd[c * 3 + 2]];
    const turn = (S.angle * Math.PI) / 180;
    const col = lin(hexRGB(S.colour, "#2a1f17")), grey = lin([0.72, 0.71, 0.69]), white = lin([0.93, 0.92, 0.9]);
    // Skin shadow: the follicles under shaved or short hair tint the skin.
    if (S.shadow > 0) {
      shadeBase ||= col.map((c) => c * 0.6);
      for (let i = 0; i < N; i++) {
        const w = W[i];
        if (!(w > 0)) continue;
        const a = S.shadow * 0.45 * w * w * (3 - 2 * w);
        SR[i] = col[0] * 0.6 * a + SR[i] * (1 - a); SG[i] = col[1] * 0.6 * a + SG[i] * (1 - a); SB[i] = col[2] * 0.6 * a + SB[i] * (1 - a);
        SA[i] = a + SA[i] * (1 - a);
      }
    }
    // Roots: per pixel, the expected number of hairs is density x the skin it covers x how much
    // hair grows there: the anatomy, the zone's edge (soft and patchy when natural, a clean line
    // when groomed), its patches, and how strongly it is painted. Natural zones also get a few
    // stray hairs just past the edge.
    let k = 0;
    const pk = unitMM / edgeK.patch, patchy = clamp01(S.patchy ?? 0), ek = unitMM / (edgeK.feather * 0.6 + 0.5);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x, w0 = W[i];
      const c = cellOf(x + 0.5, y + 0.5);
      if (!grid.has[c]) continue;
      let w;
      if (w0 > 0.01) {
        w = w0;
      } else if (dOut && dOut[c] < strayMM) {
        w = 0.07 * (1 - dOut[c] / strayMM) ** 2;
      } else continue;
      at(c);
      const p0 = grid.pos[c * 3], p1 = grid.pos[c * 3 + 1], p2 = grid.pos[c * 3 + 2];
      if (w0 > 0.01 && feather > 0.45) {
        // thinning toward the edge, with a ragged line
        const e = dIn[c] / feather + (noise3(p0 * ek, p1 * ek, p2 * ek, 5 + zi) - 0.5) * 0.9 * (1 - groom);
        w *= sstep(0, 1, e);
      }
      if (patchy > 0) w *= lerp(1, sstep(0.28, 0.62, noise3(p0 * pk, p1 * pk, p2 * pk, 7 + zi)), patchy * fpatch[c]);
      w *= fdens[c];
      if (!(w > 0)) continue;
      const o = c * 3, Tu = grid.Tu, Tv = grid.Tv;
      const cx = Tu[o + 1] * Tv[o + 2] - Tu[o + 2] * Tv[o + 1], cy = Tu[o + 2] * Tv[o] - Tu[o] * Tv[o + 2], cz = Tu[o] * Tv[o + 1] - Tu[o + 1] * Tv[o];
      const mm2 = (Math.hypot(cx, cy, cz) / (n * n)) * unitMM * unitMM;          // the pixel's skin, mm²
      const expect = (S.density / 100) * mm2 * w;
      let m = Math.floor(expect); if (hash(i, seed * 7 + zi) < expect - m) m++;
      for (let h = 0; h < m; h++) {
        k++;
        const id = k * 31 + zi * 7919 + seed * 104729;
        drawOne(x + hash(id, 1), y + hash(id, 2), id, S, Math.max(0.6, w0), c);
      }
    }
    stats.hairs += k; stats.zones[Z.id] = k;
    function drawOne(x, y, id, S, w0, c0) {
      const r = (q) => hash(id, q);
      // groomed: trimmed to an even length and combed into line; natural: as it grows
      const L = Math.max(0.05, S.length * flen[c0] * (1 + S.lengthVar * (1 - 0.75 * groom) * (r(3) * 2 - 1)) * (0.6 + 0.4 * w0));
      const thick = S.thick * (0.8 + 0.4 * r(4));
      const lift = clamp01((S.lift * flift[c0] + fla[c0]) * (0.7 + 0.6 * r(5)));
      const clumpK = clamp01(S.clump + fcl[c0]), curlK = clamp01(S.curl + fcu[c0]);
      const flat = Math.cos(lift * 1.2);                       // a lifted hair looks shorter from above
      const jit = (r(6) * 2 - 1) * S.spread * (1 - 0.6 * groom) * 1.2;
      // Curl: a hair leaves the follicle nearly straight and its curl shows as it grows, so the wave
      // fades in over the first one and a half curl lengths (stubble stays straight).
      const curlA = curlK * (0.5 + r(7)) * S.curlSize * 0.3, curlP = r(8) * 6.283, curlF = 1 / Math.max(0.3, S.curlSize * (0.7 + 0.6 * r(9)));
      // colour of this hair: grey or white for a share (greys), else the zone's with variation
      let hc = col;
      if (r(10) < S.greys) hc = r(11) < 0.5 ? grey : white;
      const v = 1 + S.colourVar * (r(12) * 2 - 1) * 0.6;
      hc = hc.map((c) => c * v);
      const op = S.opacity * (0.75 + 0.25 * r(13));
      // Clumping: hairs gather by their tips toward the middle of their clump (cells about a
      // couple of millimetres across on the skin), so they read as locks, as brows and beards do.
      let clumpOff = 0;
      // The hair, as a list of points first (walked along the flow), then drawn as one line.
      const pts = [];
      // A hair is stiff: it leaves the root the way the skin there grows it and turns only slowly
      // toward the grain further along (so it does not pile up where a groom turns it sharply).
      let px = x, py = y, d = null, dir3 = null;
      const steps = Math.max(2, Math.ceil(L * 3));
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const c = cellOf(px, py);
        if (grid.has[c]) {
          const f3 = flow(at(c));
          if (!dir3) dir3 = f3;
          else { const m = [dir3[0] * 0.8 + f3[0] * 0.2, dir3[1] * 0.8 + f3[1] * 0.2, dir3[2] * 0.8 + f3[2] * 0.2], l = Math.hypot(m[0], m[1], m[2]); if (l > 1e-6) dir3 = [m[0] / l, m[1] / l, m[2] / l]; }
          const nd = toPixel(c, dir3);
          if (nd) {
            const a = Math.atan2(nd.dy, nd.dx) + turn + jit * (1 - 0.5 * t);
            d = { dx: Math.cos(a), dy: Math.sin(a), pxPerMM: nd.pxPerMM };
            if (s === 0 && clumpK > 0) {
              // where this root sits across the hair's way, in clump cells: pull to the cell's middle
              const cw = 2.2 * Math.max(0.5, S.length / 8) ** 0.5 * d.pxPerMM;
              const across = (-d.dy * x + d.dx * y) / cw;
              clumpOff = (Math.round(across + (hash(Math.floor((d.dx * x + d.dy * y) / (cw * 2)), 77) - 0.5)) - across) * cw;
            }
          }
        }
        if (!d) return;
        pts.push([px, py, t, d.pxPerMM, d.dx, d.dy]);
        if (s === steps) break;
        const curlAt = (tt) => { const mm = tt * L; return curlA * sstep(0, 1.5 / curlF, mm) * Math.sin(curlP + 6.283 * curlF * mm); };
        const stepMM = L / steps, ds = curlAt(t + 1 / steps) - curlAt(t);
        const pull = clumpK * clumpOff * ((t + 1 / steps) ** 2 - t * t) / d.pxPerMM;   // mm sideways this step
        px += (d.dx * stepMM * flat - d.dy * (ds + pull)) * d.pxPerMM;
        py += (d.dy * stepMM * flat + d.dx * (ds + pull)) * d.pxPerMM;
      }
      // Draw: each pixel takes the most this hair covers it (so the steps do not pile up).
      const cov = new Map();
      for (let k = 0; k + 1 < pts.length; k++) {
        const [ax, ay, ta, ppm, fx, fy] = pts[k], [bx, by, tb] = pts[k + 1];
        const tm = (ta + tb) / 2, wpx = thick * ppm * (1 - 0.75 * tm ** 2), rad = Math.max(0.5, wpx / 2);
        const a0 = Math.min(1, wpx) * op;                                   // a hair finer than a pixel covers part of it
        const ex = bx - ax, ey = by - ay, el = ex * ex + ey * ey || 1e-9;
        const x0 = Math.floor(Math.min(ax, bx) - rad - 1), x1 = Math.ceil(Math.max(ax, bx) + rad + 1);
        const y0 = Math.floor(Math.min(ay, by) - rad - 1), y1 = Math.ceil(Math.max(ay, by) + rad + 1);
        for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
          if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue;
          const qx = xx + 0.5 - ax, qy = yy + 0.5 - ay, u = Math.max(0, Math.min(1, (qx * ex + qy * ey) / el));
          const dd = Math.hypot(qx - u * ex, qy - u * ey), f = clamp01(rad + 0.5 - dd);
          if (f <= 0) continue;
          const i = yy * n + xx, a = a0 * f, t = ta + (tb - ta) * u;
          const prev = cov.get(i);
          if (!prev || a > prev[0]) cov.set(i, [a, t, 1 - dd / (rad + 0.5), fx, fy]);
        }
      }
      for (const [i, [a, t, prof, fx, fy]] of cov) {
        const shade = (0.55 + 0.45 * t) * (1 + S.tipLight * t * t);
        R[i] = hc[0] * shade * a + R[i] * (1 - a); Gc[i] = hc[1] * shade * a + Gc[i] * (1 - a); B[i] = hc[2] * shade * a + B[i] * (1 - a);
        A[i] = a + A[i] * (1 - a);
        const top = lift * t * L + 0.03 * prof;
        if (top > H[i]) H[i] = top;
        FX[i] = FX[i] * (1 - a) + fx * a; FY[i] = FY[i] * (1 - a) + fy * a; RO[i] = RO[i] * (1 - a) + S.rough * a;
      }
    }
  });
  function stamp(x, y, rad, cov, r, g, b, hz, fx, fy, rough) {
    const x0 = Math.floor(x - rad - 0.5), x1 = Math.floor(x + rad + 0.5), y0 = Math.floor(y - rad - 0.5), y1 = Math.floor(y + rad + 0.5);
    for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
      if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue;
      const dd = Math.hypot(xx + 0.5 - x, yy + 0.5 - y), f = clamp01(rad + 0.5 - dd);
      if (f <= 0) continue;
      const a = cov * f * 0.55, i = yy * n + xx;
      R[i] = r * a + R[i] * (1 - a); Gc[i] = g * a + Gc[i] * (1 - a); B[i] = b * a + B[i] * (1 - a);
      A[i] = a + A[i] * (1 - a);
      const top = hz + 0.03 * (1 - dd / (rad + 0.5));
      if (top > H[i]) H[i] = top;
      FX[i] = FX[i] * (1 - a) + fx * a; FY[i] = FY[i] * (1 - a) + fy * a; RO[i] = RO[i] * (1 - a) + rough * a;
    }
  }
  return finish();

  function finish() {
    const shade = new Uint8ClampedArray(N * 4), sb = shadeBase || [0.02, 0.015, 0.01];
    const col = new Uint8ClampedArray(N * 4), nrm = new Uint8ClampedArray(N * 4), orm = new Uint8ClampedArray(N * 4), hgt = new Uint8ClampedArray(N * 4), flow = new Uint8ClampedArray(N * 4);
    let hmax = 1e-6;
    for (let i = 0; i < N; i++) if (H[i] > hmax) hmax = H[i];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x, p = i * 4, a = A[i];
      // colour un-premultiplied (where there is hair), so the hair's edges keep its colour
      if (a > 1e-4) { col[p] = srgb(R[i] / a) * 255; col[p + 1] = srgb(Gc[i] / a) * 255; col[p + 2] = srgb(B[i] / a) * 255; }
      col[p + 3] = 255;
      // skin shadow: its colour (where there is some) and how strong it is (alpha)
      const sa = SA[i];
      if (sa > 1e-4) { shade[p] = srgb(SR[i] / sa) * 255; shade[p + 1] = srgb(SG[i] / sa) * 255; shade[p + 2] = srgb(SB[i] / sa) * 255; }
      else { shade[p] = srgb(sb[0]) * 255; shade[p + 1] = srgb(sb[1]) * 255; shade[p + 2] = srgb(sb[2]) * 255; }
      shade[p + 3] = clamp01(sa) * 255;
      // normals from the hair's height (each hair a ridge, the lifted ends higher): DirectX
      const h = (xx, yy) => H[Math.min(n - 1, Math.max(0, yy)) * n + Math.min(n - 1, Math.max(0, xx))];
      const gx = (h(x + 1, y) - h(x - 1, y)) * 0.5, gy = (h(x, y + 1) - h(x, y - 1)) * 0.5, k = 6;
      const nx = -gx * k, ny = -gy * k, l = Math.hypot(nx, ny, 1);
      nrm[p] = (nx / l * 0.5 + 0.5) * 255; nrm[p + 1] = (ny / l * 0.5 + 0.5) * 255; nrm[p + 2] = (1 / l * 0.5 + 0.5) * 255; nrm[p + 3] = 255;
      // orm: R opacity, G roughness
      orm[p] = clamp01(a) * 255; orm[p + 1] = clamp01(a > 1e-4 ? RO[i] / a : 0.45) * 255; orm[p + 3] = 255;
      hgt[p] = hgt[p + 1] = hgt[p + 2] = clamp01(H[i] / hmax) * 255; hgt[p + 3] = 255;
      const fl = Math.hypot(FX[i], FY[i]) || 1;
      flow[p] = (0.5 + 0.5 * FX[i] / fl) * 255; flow[p + 1] = (0.5 + 0.5 * FY[i] / fl) * 255; flow[p + 2] = 128; flow[p + 3] = 255;
    }
    // the colour under the bare skin: the nearest hair's, so mipmaps do not darken the edges
    spread(col, orm, n);
    return { n, alb: col, nrm, orm, height: hgt, loft: hgt, flow, shade, stats };
  }
}

// Where there is no hair, give the colour the nearest hair's (a few rings), so filtering does not
// pull black into the hair's edges.
function spread(col, orm, n) {
  const N = n * n, done = new Uint8Array(N);
  let front = [];
  for (let i = 0; i < N; i++) if (orm[i * 4] > 3) { done[i] = 1; front.push(i); }
  for (let ring = 0; ring < 8 && front.length; ring++) {
    const next = [];
    for (const i of front) {
      const x = i % n, y = (i / n) | 0;
      for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const X = x + ox, Y = y + oy;
        if (X < 0 || Y < 0 || X >= n || Y >= n) continue;
        const j = Y * n + X;
        if (done[j]) continue;
        done[j] = 1; col[j * 4] = col[i * 4]; col[j * 4 + 1] = col[i * 4 + 1]; col[j * 4 + 2] = col[i * 4 + 2];
        next.push(j);
      }
    }
    front = next;
  }
}
