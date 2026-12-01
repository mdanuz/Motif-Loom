// Motif Loom rendering engine: symmetry layouts, periodic drawing and map generation.
// Every copy is drawn with neighbouring repeats, so tiles wrap exactly by construction.

export const SQRT3 = Math.sqrt(3);
const H = SQRT3 / 2;
const ID = [1, 0, 0, 1, 0, 0]; // x' = a x + b y + e ; y' = c x + d y + f

const mul = (A, B) => [
  A[0] * B[0] + A[1] * B[2], A[0] * B[1] + A[1] * B[3],
  A[2] * B[0] + A[3] * B[2], A[2] * B[1] + A[3] * B[3],
  A[0] * B[4] + A[1] * B[5] + A[4], A[2] * B[4] + A[3] * B[5] + A[5],
];
const T = (x, y) => [1, 0, 0, 1, x, y];
const S = (x, y) => [x, 0, 0, y, 0, 0];
const R = (t) => [Math.cos(t), -Math.sin(t), Math.sin(t), Math.cos(t), 0, 0];

// Hexagonal space-group operators are written in the lattice basis, then converted.
const hx = ([a, b, c, d]) => {
  const B = [1, -0.5, 0, H, 0, 0], Bi = [1, 0.5 / H, 0, 1 / H, 0, 0];
  return mul(mul(B, [a, b, c, d, 0, 0]), Bi);
};
const C3 = [ID.slice(0, 4), [0, -1, 1, -1], [-1, 1, -1, 0]];
const INV = [[-1, 0, 0, -1], [0, 1, -1, 1], [1, -1, 1, 0]];
const M1 = [[0, -1, -1, 0], [-1, 1, 0, 1], [1, 0, 1, -1]];
const M2 = [[0, 1, 1, 0], [1, -1, 0, -1], [-1, 0, -1, 1]];
const centre = (ops, t) => ops.concat(ops.map((o) => mul(T(t[0], t[1]), o)));
const hexOps = (list) => centre(list.map(hx), [0.5, H]);

const SQ = [1, 0, 0, 1];
const op = (a, b, c, d, e = 0, f = 0) => [a, b, c, d, e, f];
const p2 = [ID, op(-1, 0, 0, -1)];
const p4 = [ID, op(-1, 0, 0, -1), op(0, -1, 1, 0), op(0, 1, -1, 0)];
const mirrors = [op(-1, 0, 0, 1), op(1, 0, 0, -1), op(0, 1, 1, 0), op(0, -1, -1, 0)];

const HEX_REPEATS = [[2, 1], [5, 3], [7, 4], [9, 5], [12, 7], [14, 8], [16, 9], [19, 11]];
const sq = (d) => [d, d];
const hexr = (d) => HEX_REPEATS[Math.min(d, HEX_REPEATS.length) - 1];
const rect = (ops, x, y, s, label, hint) => ({ cell: [1, 1], ops, repeats: sq, pos: [x, y], scale: s, label, hint });
const hex = (list, x, y, s, label, hint) => ({ cell: [1, SQRT3], ops: hexOps(list), repeats: hexr, pos: [x, y], scale: s, label, hint });

export const LAYOUTS = {
  grid: rect([ID], 0.5, 0.5, 0.86, "Grid", "p1 · straight repeat"),
  halfdrop: { cell: [2, 1], ops: [ID, op(1, 0, 0, 1, 1, 0.5)], repeats: (d) => [d, 2 * d], pos: [0.25, 0.5], scale: 0.84, label: "Half-drop", hint: "columns offset by half" },
  brick: { cell: [1, 2], ops: [ID, op(1, 0, 0, 1, 0.5, 1)], repeats: (d) => [2 * d, d], pos: [0.5, 0.25], scale: 0.84, label: "Brick", hint: "rows offset by half" },
  hexgrid: { cell: [1, SQRT3], ops: centre([ID], [0.5, H]), repeats: hexr, pos: [0.5, 0.25], scale: 0.9, label: "Hex Grid", hint: "hex lattice, no rotation" },
  p2: rect(p2, 0.25, 0.25, 0.46, "p2", "2-fold turns"),
  pm: rect([ID, op(-1, 0, 0, 1)], 0.25, 0.5, 0.46, "pm", "parallel mirrors"),
  pg: rect([ID, op(-1, 0, 0, 1, 0, 0.5)], 0.25, 0.25, 0.46, "pg", "glide reflections"),
  cm: rect(centre([ID, op(-1, 0, 0, 1)], [0.5, 0.5]), 0.25, 0.25, 0.46, "cm", "mirrors, staggered"),
  pmm: rect([...p2, op(-1, 0, 0, 1), op(1, 0, 0, -1)], 0.25, 0.25, 0.46, "pmm", "two mirror axes"),
  pmg: rect([...p2, op(-1, 0, 0, 1, 0.5, 0), op(1, 0, 0, -1, 0.5, 0)], 0.1, 0.25, 0.28, "pmg", "mirror and glide"),
  pgg: rect([...p2, op(-1, 0, 0, 1, 0.5, 0.5), op(1, 0, 0, -1, 0.5, 0.5)], 0.25, 0.25, 0.46, "pgg", "two glides"),
  cmm: rect(centre([...p2, op(-1, 0, 0, 1), op(1, 0, 0, -1)], [0.5, 0.5]), 0.25, 0.08, 0.3, "cmm", "staggered mirrors"),
  p4: rect(p4, 0.25, 0.25, 0.46, "p4", "4-fold turns"),
  p4m: rect([...p4, ...mirrors], 0.3, 0.12, 0.23, "p4m", "4-fold with mirrors"),
  p4g: rect([...p4, op(-1, 0, 0, 1, 0.5, 0.5), op(1, 0, 0, -1, 0.5, 0.5), op(0, 1, 1, 0, 0.5, 0.5), op(0, -1, -1, 0, 0.5, 0.5)], 0.2, 0.06, 0.3, "p4g", "4-fold, glide mirrors"),
  p3: hex(C3, 0.33, 0, 0.42, "p3", "3-fold turns"),
  p3m1: hex([...C3, ...M1], 0.3, 0.03, 0.26, "p3m1", "3-fold, mirrors through centres"),
  p31m: hex([...C3, ...M2], 0.3, 0.06, 0.26, "p31m", "3-fold, offset mirrors"),
  p6: hex([...C3, ...INV], 0.33, 0, 0.3, "p6", "6-fold turns"),
  p6m: hex([...C3, ...INV, ...M1, ...M2], 0.3, 0.04, 0.17, "p6m", "6-fold with mirrors"),
};

// The layouts in plain words, in the groups the picker shows them in. The short code (p4m and so
// on) is the pattern's name among the 17 wallpaper groups; the picker keeps it in the tooltip.
export const LAYOUT_GROUPS = [
  ["Straight repeats", { grid: ["Grid", "the motif in straight rows and columns"], halfdrop: ["Half-drop", "every other column dropped by half"],
    brick: ["Brick", "every other row shifted by half, like brickwork"], hexgrid: ["Honeycomb", "rows nested like a honeycomb"] }],
  ["Turned", { p2: ["Half turn", "every other motif upside down"], p4: ["Quarter turn", "four motifs turning round a point"],
    p3: ["3-way spin", "three motifs turning round a point"], p6: ["6-way spin", "six motifs turning round a point"] }],
  ["Mirrored", { pm: ["Mirror", "mirrored left and right"], pmm: ["Mirror ×2", "mirrored left-right and up-down"],
    cm: ["Stagger", "mirrored pairs, every other row shifted"], cmm: ["Stagger ×2", "mirrored both ways, every other row shifted"],
    pg: ["Steps", "flipped and stepped along, like footprints"], pgg: ["Steps ×2", "footprint steps both ways"],
    pmg: ["Mirror step", "mirrored one way, footprint steps the other"] }],
  ["Kaleidoscope", { p4m: ["Square", "eight copies in a square kaleidoscope"], p4g: ["Pinwheel", "a pinwheel of four with mirrors between"],
    p3m1: ["Triangle", "six copies in a triangle kaleidoscope"], p31m: ["Trefoil", "a triangle kaleidoscope turned to the corners"],
    p6m: ["Snowflake", "twelve copies, like a snowflake"] }],
];
for (const [group, items] of LAYOUT_GROUPS) for (const [k, [name, plain]] of Object.entries(items)) Object.assign(LAYOUTS[k], { name, plain, group });

export function layoutInfo(key, density) {
  const L = LAYOUTS[key];
  const [nx, ny] = L.repeats(density);
  const distortion = Math.abs((nx * L.cell[0]) / (ny * L.cell[1]) - 1);
  return { L, nx, ny, distortion };
}

// ---- Motif geometry -------------------------------------------------------------

function addContour(path, c, smooth) {
  const n = c.length / 2;
  if (!smooth || n < 4) {
    path.moveTo(c[0], c[1]);
    for (let i = 2; i < c.length; i += 2) path.lineTo(c[i], c[i + 1]);
    path.closePath();
    return;
  }
  const at = (i) => { const k = ((i % n) + n) % n; return [c[2 * k], c[2 * k + 1]]; };
  let [ax, ay] = at(0), [bx, by] = at(1);
  path.moveTo((ax + bx) / 2, (ay + by) / 2);
  for (let i = 1; i <= n; i++) {
    const [cx, cy] = at(i), [dx, dy] = at(i + 1);
    path.quadraticCurveTo(cx, cy, (cx + dx) / 2, (cy + dy) / 2);
  }
  path.closePath();
}

import { ZONE_KEYS } from "./material.js";
import { gradientEnd } from "./colour.js";
import { drawScroll, SCROLL_DEFAULTS } from "./scroll.js";
import { hex255 } from "./util.js";
export { SCROLL_DEFAULTS };

const shapeCache = new Map();
export function shapeOf(motif, clean) {
  const useClean = clean && motif.clean;
  const key = motif.id + (useClean ? ":c" : "");
  if (shapeCache.has(key)) return shapeCache.get(key);
  const src = useClean ? motif.clean : motif;
  const smooth = !motif.geom;
  const ink = new Path2D(), f1 = new Path2D(), f2 = new Path2D();
  let has1 = false, has2 = false;
  src.ink.forEach((c, i) => {
    addContour(ink, c, smooth);
    const z = src.z[i];
    if (z === 1) { addContour(f1, c, smooth); has1 = true; }
    if (z === 2) { addContour(f2, c, smooth); has2 = true; }
  });
  const fx = !!motif.fx;
  for (const [zone, contours] of motif.fx || []) {
    for (const c of contours) addContour(zone === 1 ? f1 : f2, c, smooth);
    if (zone === 1) has1 = contours.length > 0; else has2 = contours.length > 0;
  }
  const s = { ink, f1: has1 ? f1 : null, f2: has2 ? f2 : null, rule: fx ? "evenodd" : "nonzero" };
  shapeCache.set(key, s);
  return s;
}

function matricesFor(layer, motif, info, W, Ht, shift) {
  const out = [];
  const add = (m0) => {
    const m = shift ? [m0[0], m0[1], m0[2], m0[3], m0[4] + shift, m0[5] + shift] : m0;
    // Bands and cells carry an overlap strip beyond one period. On short periods that
    // strip is proportionally wide, so cull on a generous box.
    const reachOut = motif.kind === "stamp" ? 1 : 1.7;
    const hw = (motif.w / 2) * reachOut, hh = (motif.h / 2) * reachOut;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]]) {
      const px = m[0] * x + m[1] * y + m[4], py = m[2] * x + m[3] * y + m[5];
      x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
    }
    if (x1 > -1 && y1 > -1 && x0 < W + 1 && y0 < Ht + 1) out.push(m);
  };
  if (motif.kind === "band") {
    const per = W / layer.n, k = per / 1000;
    // Tall bands at low repeat counts can overlap several rows, so extend the range to match.
    const reach = Math.ceil(((motif.h / 2) * k * layer.yscale) / (Ht / layer.rows)) + 1;
    for (let r = shift ? -layer.rows - reach : -reach; r < layer.rows + reach; r++) {
      for (let i = shift ? -layer.n - 1 : -1; i <= layer.n; i++) {
        const y = ((r + layer.y) * Ht) / layer.rows, x = (i + 0.5 + layer.x) * per;
        add([k, 0, 0, k * layer.yscale * (layer.flip ? -1 : 1), x, y]);
      }
    }
    return out;
  }
  if (motif.kind === "cell") {
    const aspect = motif.h / 1000;
    const ny = Math.max(1, Math.round(layer.n / aspect));
    const cw = W / layer.n, ch = Ht / ny;
    for (let j = shift ? -ny - 1 : -1; j <= ny; j++) {
      for (let i = shift ? -layer.n - 1 : -1; i <= layer.n; i++) {
        add([cw / 1000, 0, 0, ch / motif.h, (i + 0.5 + layer.x) * cw, (j + 0.5 + layer.y) * ch]);
      }
    }
    return out;
  }
  const { L, nx, ny } = info;
  const [cw, ch] = L.cell;
  const tile = S(W / (nx * cw), Ht / (ny * ch));
  const inner = mul(mul(T(layer.x * cw, layer.y * ch), R((layer.rot * Math.PI) / 180)),
    S((layer.scale * (layer.flip ? -1 : 1)) / 1000, layer.scale / 1000));
  const pad = Math.ceil(layer.scale + 2);
  for (const o of L.ops) {
    const base = mul(o, inner);
    for (let j = shift ? -pad - ny : -pad; j < ny + pad; j++) {
      for (let i = shift ? -pad - nx : -pad; i < nx + pad; i++) add(mul(tile, mul(T(i * cw, j * ch), base)));
    }
  }
  return out;
}

export function drawLayers(ctx, W, Ht, project, motifs, pal, shift = 0) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = pal.ground;
  ctx.fillRect(0, 0, W, Ht);
  const info = layoutInfo(project.layout, project.density);
  ctx.lineJoin = "round";
  const rug = project.rug?.on ? { ...RUG_DEFAULTS, ...project.rug } : null;
  if (rug?.braid && rug.shape !== "rect") {
    drawBraid(ctx, W, Ht, rug, pal);
    finishRug(ctx, W, Ht, rug, pal);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    return;
  }
  for (const layer of project.layers) {
    const motif = motifs.get(layer.id);
    if (!motif || layer.hidden) continue;
    if (rug && layer.role === "ring") { drawRing(ctx, layer, motif, info, W, Ht, pal, rug); continue; }
    if (rug && layer.role === "whole") { drawWhole(ctx, motif, W, Ht, pal, rug); continue; }
    if (rug && layer.role === "centre") { drawCentre(ctx, layer, motif, info, W, Ht, pal, rug); continue; }
    if (rug && layer.role === "corner") { if (rug.shape === "rect") drawCorners(ctx, layer, motif, info, W, Ht, pal, rug, project); continue; }
    const fx = EFFECTS[layer.effect];
    const mirror = rug && rug.mirror !== false;
    if (!fx) { drawField(ctx, layer, motif, info, W, Ht, pal, shift); if (mirror) mirrorQuarters(ctx, W, Ht); continue; }
    // Effects work on the layer's pixels, so the layer is drawn on its own and composited.
    const c = newCanvas(ctx.canvas.width, ctx.canvas.height), g = c.getContext("2d", { willReadFrequently: true });
    g.lineJoin = "round";
    drawField(g, layer, motif, info, W, Ht, pal, shift);
    g.setTransform(1, 0, 0, 1, 0, 0);
    const out = fx(c, layer, W, Ht, shift);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(out, 0, 0);
    ctx.restore();
    if (mirror) mirrorQuarters(ctx, W, Ht);
  }
  if (rug) finishRug(ctx, W, Ht, rug, pal);
  else if (project.patch?.on) drawPatch(ctx, W, Ht, { ...PATCH_DEFAULTS, ...project.patch }, pal);
  else if (project.trim?.on) drawTrim(ctx, W, Ht, { ...TRIM_DEFAULTS, ...project.trim }, pal, shift);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

// A rug's field, mirrored four ways round the rug's centre (the top-left quarter reflected into
// the others), as a woven rug's field is, so it sits square on the medallion and the borders
// whatever the pattern's repeat.
function mirrorQuarters(ctx, W, Ht) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const img = ctx.getImageData(0, 0, W, Ht), d = img.data, hw = W >> 1, hh = Ht >> 1;
  for (let y = 0; y < Ht; y++) {
    const sy = y < hh ? y : Ht - 1 - y;
    for (let x = 0; x < W; x++) {
      if (x < hw && y < hh) continue;
      const sx = x < hw ? x : W - 1 - x, o = (y * W + x) * 4, so = (sy * W + sx) * 4;
      d[o] = d[so]; d[o + 1] = d[so + 1]; d[o + 2] = d[so + 2]; d[o + 3] = d[so + 3];
    }
  }
  ctx.putImageData(img, 0, 0);
}

// ---- Layer effects ------------------------------------------------------------------
// Each takes the layer drawn alone (transparent elsewhere) and returns a canvas to lay down.
// Both stay seamless: everything is measured from the tile origin (which `shift` moves) and
// repeats a whole number of times across the tile.

export const EFFECT_LABELS = { "": "None", ikat: "Ikat bleed", stitch: "Cross stitch" };
const fract = (v) => v - Math.floor(v);
const hash1 = (k) => fract(Math.sin(k * 127.1 + 311.7) * 43758.5453);

const EFFECTS = {
  // Ikat: the threads are dyed before weaving, so each bundle of rows lands a little off its
  // neighbours and every edge feathers sideways.
  ikat(src, layer, W, Ht, shift) {
    const out = newCanvas(src.width, src.height), g = out.getContext("2d");
    const amt = layer.effectAmt ?? 0.5;
    const bundles = Math.max(8, Math.round(Ht / Math.max(3, W / 160)));
    const bh = Ht / bundles;
    const swing = 0.014 * amt * W, jitter = 0.01 * amt * W;
    const o = ((shift % bh) + bh) % bh;
    for (let k = -1; k <= bundles; k++) {
      const y = o + k * bh;
      const t = ((y - shift) / Ht % 1 + 1) % 1;
      const idx = Math.round(t * bundles) % bundles;
      const dx = swing * Math.sin(2 * Math.PI * 2 * t) + jitter * (hash1(idx) * 2 - 1);
      const y0 = Math.max(0, Math.floor(y)), y1 = Math.min(src.height, Math.ceil(y + bh));
      if (y1 <= y0) continue;
      for (const wrapX of [-W, 0, W]) g.drawImage(src, 0, y0, src.width, y1 - y0, dx + wrapX, y0, src.width, y1 - y0);
    }
    return out;
  },
  // Cross stitch: the layer resampled on a stitch grid, each square worked as an X.
  stitch(src, layer, W, Ht, shift) {
    const out = newCanvas(src.width, src.height), g = out.getContext("2d");
    const k = Math.max(8, Math.round(layer.stitches || 64));
    const cw = W / k, ky = Math.max(1, Math.round(Ht / cw)), ch = Ht / ky;
    const data = src.getContext("2d").getImageData(0, 0, src.width, src.height).data;
    const ox = ((shift % cw) + cw) % cw, oy = ((shift % ch) + ch) % ch;
    g.lineCap = "round";
    g.lineWidth = Math.min(cw, ch) * 0.3;
    const ins = Math.min(cw, ch) * 0.16;
    for (let j = -1; j <= ky; j++) {
      for (let i = -1; i <= k; i++) {
        const x = ox + i * cw, y = oy + j * ch;
        const sx = Math.floor((((x + cw / 2) % W) + W) % W), sy = Math.floor((((y + ch / 2) % Ht) + Ht) % Ht);
        if (sx >= src.width || sy >= src.height) continue;
        const p = (sy * src.width + sx) * 4;
        if (data[p + 3] < 128) continue;
        g.strokeStyle = `rgb(${data[p]},${data[p + 1]},${data[p + 2]})`;
        g.beginPath();
        g.moveTo(x + ins, y + ins); g.lineTo(x + cw - ins, y + ch - ins);
        g.moveTo(x + cw - ins, y + ins); g.lineTo(x + ins, y + ch - ins);
        g.stroke();
      }
    }
    return out;
  },
};

// A field layer: its motif repeated by the layout, with scrollwork under it when that is on.
function drawField(ctx, layer, motif, info, W, Ht, pal, shift) {
  if (layer.scroll?.on && motif.kind === "stamp") {
    const k = (m) => Math.hypot(m[0], m[2]);
    const flowers = [];
    for (const m of matricesFor(layer, motif, info, W, Ht, 0)) {
      const x = ((m[4] % W) + W) % W, y = ((m[5] % Ht) + Ht) % Ht;
      if (flowers.some((f) => Math.abs(f.x - x) < 0.5 && Math.abs(f.y - y) < 0.5)) continue;
      flowers.push({ x, y, r: 0.5 * Math.max(motif.w, motif.h) * k(m) * 0.85 });
    }
    const base = 3 * (layer.set || 0);
    const col = (slot) => slot === "ground" ? pal.ground : pal[ZONE_KEYS[base + ["ink", "f1", "f2"].indexOf(slot)]] ?? pal[slot] ?? pal.ink;
    const o = { ...SCROLL_DEFAULTS, ...layer.scroll };
    drawScroll(ctx, layer, flowers, W, Ht, { ink: col(layer.inkSlot || "ink"), leaf: col(o.leafCol), bud: col(o.budCol) }, shift);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
  drawLayer(ctx, layer, motif, info, W, Ht, pal, shift);
}

function drawLayer(ctx, layer, motif, info, W, Ht, pal, shift, placed = null) {
  if (motif.pic) {
    // A plate picture keeps its own colours; masks and relief see it as solid line colour.
    const base = 3 * (layer.set || 0);
    const img = picFor(motif, pal, pal[ZONE_KEYS[base]] ?? pal.ink);
    for (const m of placed || matricesFor(layer, motif, info, W, Ht, shift)) {
      ctx.setTransform(m[0], m[2], m[1], m[3], m[4], m[5]);
      ctx.drawImage(img, -motif.w / 2, -motif.h / 2, motif.w, motif.h);
    }
    return;
  }
  {
    const shape = shapeOf(motif, layer.clean);
    const mats = placed || matricesFor(layer, motif, info, W, Ht, shift);
    // Each layer draws with one colour set; its line colour picks within that set.
    const base = 3 * (layer.set || 0), slot = layer.inkSlot || "ink";
    const inkColour = slot === "ground" ? pal.ground : pal[ZONE_KEYS[base + ["ink", "f1", "f2"].indexOf(slot)]] ?? pal.ink;
    const [f1, f2] = [pal[ZONE_KEYS[base + 1]] ?? pal.f1, pal[ZONE_KEYS[base + 2]] ?? pal.f2];
    let [c1, c2] = layer.swap ? [f2, f1] : [f1, f2];
    let ink = inkColour;
    // Gradient: each colour runs to a second one across the motif. It is set in motif units,
    // so every repeat carries the same gradient and the tile stays seamless.
    const gr = layer.grad;
    if (pal.colour && gr?.type) {
      // Cells meet their neighbours edge to edge, so their gradient runs out and back (and only
      // across or down) to match at every cell edge.
      const cell = motif.kind === "cell";
      const hw = motif.w / 2, hh = motif.h / 2;
      const a = ((cell ? (Math.round((gr.angle || 0) / 90) % 2) * 90 : gr.angle || 0) * Math.PI) / 180;
      const make = (from, partner) => {
        const to = gradientEnd(from, partner, gr.mix || "partner", gr.amt ?? 0.7);
        let g;
        if (gr.type === "radial") g = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(hw, hh) * 0.85);
        else {
          const r = Math.abs(hw * Math.cos(a)) + Math.abs(hh * Math.sin(a));
          g = ctx.createLinearGradient(-r * Math.cos(a), -r * Math.sin(a), r * Math.cos(a), r * Math.sin(a));
        }
        g.addColorStop(0, from);
        if (cell && gr.type !== "radial") { g.addColorStop(0.5, to); g.addColorStop(1, from); } else g.addColorStop(1, to);
        return g;
      };
      const [p1, p2] = [c1, c2];
      [c1, c2] = [make(p1, p2), make(p2, p1)];
      if (slot !== "ground") ink = make(inkColour, layer.swap ? f2 : f1);
    }
    const paint = (path, colour, m) => {
      ctx.fillStyle = colour;
      ctx.strokeStyle = colour;
      ctx.lineWidth = 1.5 / Math.max(Math.hypot(m[0], m[2]), Math.hypot(m[1], m[3]), 1e-6);
      ctx.fill(path, shape.rule);
      ctx.stroke(path); // tucks fills under the ink so no hairlines show between them
    };
    // Line weight, in motif units (a motif spans 1000). Positive grows the ink outward
    // from every edge; negative trims it, and the fills grow to close the gap.
    const wgt = layer.weight || 0;
    for (const m of mats) {
      ctx.setTransform(m[0], m[2], m[1], m[3], m[4], m[5]);
      if (shape.f1) paint(shape.f1, c1, m);
      if (shape.f2) paint(shape.f2, c2, m);
      if (wgt < 0) {
        ctx.lineWidth = -2 * wgt;
        if (shape.f1) { ctx.strokeStyle = c1; ctx.stroke(shape.f1); }
        if (shape.f2) { ctx.strokeStyle = c2; ctx.stroke(shape.f2); }
      }
    }
    if (wgt < 0) {
      // Trim on a layer of its own so the cut does not reach the layers underneath.
      const c = newCanvas(ctx.canvas.width, ctx.canvas.height), g = c.getContext("2d");
      g.fillStyle = ink;
      g.lineJoin = "round";
      g.lineWidth = -2 * wgt;
      for (const m of mats) {
        g.setTransform(m[0], m[2], m[1], m[3], m[4], m[5]);
        g.fill(shape.ink, "evenodd");
      }
      g.globalCompositeOperation = "destination-out";
      for (const m of mats) {
        g.setTransform(m[0], m[2], m[1], m[3], m[4], m[5]);
        g.stroke(shape.ink);
      }
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(c, 0, 0);
      ctx.restore();
      return;
    }
    ctx.fillStyle = ink;
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2 * wgt;
    for (const m of mats) {
      ctx.setTransform(m[0], m[2], m[1], m[3], m[4], m[5]);
      ctx.fill(shape.ink, "evenodd");
      if (wgt > 0) ctx.stroke(shape.ink);
    }
  }
}

// A plate picture as drawn in this render: itself in colour, else its silhouette (white in the
// plate mask, the layer's line colour in masks and relief).
const PIC_TINTS = new WeakMap();
function picFor(motif, pal, ink) {
  if (pal.colour) return motif.pic;
  const col = pal.picmask ? "#ffffff" : ink;
  let t = PIC_TINTS.get(motif.pic);
  if (!t) PIC_TINTS.set(motif.pic, (t = new Map()));
  if (!t.has(col)) {
    const c = newCanvas(motif.pic.width, motif.pic.height), g = c.getContext("2d");
    g.drawImage(motif.pic, 0, 0);
    g.globalCompositeOperation = "source-in";
    g.fillStyle = col;
    g.fillRect(0, 0, c.width, c.height);
    t.set(col, c);
  }
  return t.get(col);
}

// ---- Button icons -----------------------------------------------------------------
// Drawn with the real engine, so each icon shows exactly what the option does. The layout
// icons use a plain square with one dot punched off-centre, so every mirror and turn shows.

const ICONS = new Map();
const ICON_PAL = { ground: "#1f1c17", ink: "#d9a441", f1: "#8a6a3f", f2: "#5a4a33" };
const dot = (cx, cy, r) => Array.from({ length: 16 }, (_, i) => [cx + r * Math.cos(i * Math.PI / 8), cy + r * Math.sin(i * Math.PI / 8)]).flat();
const GLYPH = {
  id: "__glyph", kind: "stamp", w: 1000, h: 1000, geom: true, z: [0, 0],
  ink: [[-280, -280, 280, -280, 280, 280, -280, 280], dot(-130, -60, 95)],
};

export function layoutIcon(key, size = 64) {
  const id = `layout:${key}:${size}`;
  if (ICONS.has(id)) return ICONS.get(id);
  const L = LAYOUTS[key], hexLike = L.cell[1] !== 1;
  const c = newCanvas(size, size), ctx = c.getContext("2d");
  const project = { layout: key, density: hexLike ? 1 : 2,
    layers: [{ id: GLYPH.id, x: L.pos[0], y: L.pos[1], scale: L.scale * (hexLike ? 1 : 1.05), rot: 0, flip: false, swap: false, inkSlot: "ink" }] };
  drawLayers(ctx, size, size, project, new Map([[GLYPH.id, GLYPH]]), ICON_PAL);
  const url = c.toDataURL();
  ICONS.set(id, url);
  return url;
}

export function patchIcon(shape, size = 32) {
  const id = `patch:${shape}:${size}`;
  if (ICONS.has(id)) return ICONS.get(id);
  const c = newCanvas(size, size), ctx = c.getContext("2d");
  const p = patchPath(shape, size / 2, size / 2, size * 0.42);
  ctx.fillStyle = ICON_PAL.f1; ctx.fill(p);
  ctx.strokeStyle = ICON_PAL.ink; ctx.lineWidth = Math.max(1.5, size * 0.07); ctx.stroke(p);
  const url = c.toDataURL();
  ICONS.set(id, url);
  return url;
}

export function edgeIcon(edge, size = 32) {
  const id = `edge:${edge}:${size}`;
  if (ICONS.has(id)) return ICONS.get(id);
  const w = size * 1.6, c = newCanvas(w, size), ctx = c.getContext("2d");
  const top = size * 0.18, bottom = size * 0.86, depth = size * 0.32, per = w / 2;
  const at = (x) => bottom - edgeLift((((x / per) % 1) + 1) % 1, edge, depth);
  const p = new Path2D();
  p.moveTo(0, top); p.lineTo(w, top);
  for (let x = w; x >= 0; x -= 1) p.lineTo(x, at(x));
  p.closePath();
  ctx.fillStyle = ICON_PAL.f1; ctx.fill(p);
  ctx.fillStyle = ICON_PAL.ink; ctx.fillRect(0, top, w, size * 0.1);
  ctx.strokeStyle = ICON_PAL.ink; ctx.lineWidth = Math.max(1.2, size * 0.05);
  ctx.beginPath(); for (let x = 0; x <= w; x += 1) x ? ctx.lineTo(x, at(x)) : ctx.moveTo(x, at(x)); ctx.stroke();
  const url = c.toDataURL();
  ICONS.set(id, url);
  return url;
}

// ---- Patches and badges -----------------------------------------------------------
// One embroidered patch in the middle of the texture, with a satin (merrowed) border and an
// optional running-stitch line inside it. Everything outside is transparent; it does not tile.

export const PATCH_SHAPES = { circle: "Circle", oval: "Oval", shield: "Shield", rounded: "Square", diamond: "Diamond", hexagon: "Hexagon" };
export const PATCH_DEFAULTS = { on: false, shape: "circle", size: 0.86, border: 0.35, stitchLine: true };

function patchPath(shape, cx, cy, r) {
  const p = new Path2D();
  if (shape === "circle") p.arc(cx, cy, r, 0, Math.PI * 2);
  else if (shape === "oval") p.ellipse(cx, cy, r, r * 0.72, 0, 0, Math.PI * 2);
  else if (shape === "diamond") { p.moveTo(cx, cy - r); p.lineTo(cx + r * 0.8, cy); p.lineTo(cx, cy + r); p.lineTo(cx - r * 0.8, cy); p.closePath(); }
  else if (shape === "hexagon") {
    for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + (k * Math.PI) / 3; k ? p.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a)) : p.moveTo(cx + r * Math.cos(a), cy + r * Math.sin(a)); }
    p.closePath();
  } else if (shape === "shield") {
    const w = r * 0.82, top = cy - r * 0.9, c = r * 0.12;
    p.moveTo(cx - w + c, top); p.lineTo(cx + w - c, top); p.quadraticCurveTo(cx + w, top, cx + w, top + c);
    p.lineTo(cx + w, cy + r * 0.05);
    p.bezierCurveTo(cx + w, cy + r * 0.55, cx + r * 0.35, cy + r * 0.82, cx, cy + r);
    p.bezierCurveTo(cx - r * 0.35, cy + r * 0.82, cx - w, cy + r * 0.55, cx - w, cy + r * 0.05);
    p.lineTo(cx - w, top + c); p.quadraticCurveTo(cx - w, top, cx - w + c, top); p.closePath();
  } else {
    const s = r * 0.86, c = r * 0.2;
    p.roundRect(cx - s, cy - s, 2 * s, 2 * s, c);
  }
  return p;
}

function drawPatch(ctx, W, Ht, pc, pal) {
  const cx = W / 2, cy = Ht / 2, r = (pc.size * Math.min(W, Ht)) / 2;
  const bw = Math.max(1, pc.border * 0.24 * r);
  const outer = patchPath(pc.shape, cx, cy, r - bw / 2);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "destination-in";
  ctx.fill(outer);
  ctx.globalCompositeOperation = "source-over";
  ctx.lineJoin = "round";
  if (bw > 1) {
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = bw;
    ctx.stroke(outer);
  }
  if (pc.stitchLine) {
    // A running stitch just inside the border, the way badges are finished.
    const inset = (r - bw * 1.6) / r;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(inset, inset);
    ctx.translate(-cx, -cy);
    ctx.setLineDash([r * 0.035, r * 0.022]);
    ctx.lineWidth = Math.max(1, r * 0.012) / inset;
    ctx.strokeStyle = pal.ink;
    ctx.stroke(patchPath(pc.shape, cx, cy, r - bw / 2));
    ctx.restore();
  }
}

// ---- Round rugs ---------------------------------------------------------------------
// A rug designed in the round, as most real round rugs are: the layers take roles. A Field
// layer is drawn as usual (a pattern running straight across, as on a rug cut from broadloom);
// a Centre layer is one motif in the middle (the medallion); a Ring layer is its motif bent
// round into a ring, repeating a whole number of times so it closes without a seam. Then the
// rug is cut to a circle and finished at the edge with binding, serging or fringe. A braided
// rug instead coils one long three-strand braid out from the middle, in bands of colour.
// Like a patch it is a single decal: everything outside the circle is transparent.
//
// A rectangular rug (shape "rect") is laid out the way most carpets are: a field, a medallion in
// the middle (which can stretch into an oval along the length), quarter-medallions in the four
// corners of the field, and borders running round it. A border repeats a whole number of times
// along each side and turns each corner on a mitre (the pattern meets itself on the diagonal) or
// round a corner block. Fringe runs along the two short ends only, as the warp ends of a woven
// rug do. The rug lies across the square texture, long way left to right, transparent round it.

export const RUG_EDGES = { none: "None", binding: "Binding", serging: "Serging", fringe: "Fringe" };
export const RUG_DEFAULTS = { on: false, shape: "round", mirror: true, ratio: 0.6, size: 0.96, edge: "binding", edgeWidth: 0.35, edgeColour: "ink", fringe: 0.12,
  braid: false, coils: 10, band: 2, seed: 3 };
export const RUG_RATIOS = { 0.8: "4:5", 0.667: "2:3", 0.6: "3:5", 0.5: "1:2", 0.333: "Runner 1:3" };
export const RING_DEFAULTS = { inner: 0.72, outer: 0.9, count: 0, back: "ground", corner: "mitre" };
export const CENTRE_DEFAULTS = { size: 0.4, back: "none", stretch: 1 };
export const CORNER_DEFAULTS = { size: 0.45, back: "none" };

// The rug's outline and body (inside any fringe), as half sizes about the middle. rs is the
// body's short half: centres, rings and borders are all measured against it.
export function rugGeom(W, Ht, rug) {
  const cx = W / 2, cy = Ht / 2;
  if (rug.shape !== "rect") {
    const R = rugRadius(W, Ht, rug), Rb = bodyRadius(W, Ht, rug);
    return { rect: false, cx, cy, hx: R, hy: R, bx: Rb, by: Rb, rs: Rb };
  }
  const hx = (rug.size * Math.min(W, Ht)) / 2, hy = hx * Math.min(1, Math.max(0.2, rug.ratio));
  const f = rug.edge === "fringe" ? rug.fringe * hy : 0;
  return { rect: true, cx, cy, hx, hy, bx: hx - f, by: hy, rs: hy };
}

const rugRadius = (W, Ht, rug) => (rug.size * Math.min(W, Ht)) / 2;
// The body's edge: inside the fringe, if there is one.
// A rectangle allows a longer fringe on its ends than a round rug takes all round.
const bodyRadius = (W, Ht, rug) => rugRadius(W, Ht, rug) * (rug.edge === "fringe" ? 1 - Math.min(rug.fringe, 0.25) : 1);
const colourOf = (pal, key) => (key === "ground" ? pal.ground : pal[key] || pal.ink);

const hexRGB = (c) => hex255(c, "#000000");

// One ring: the motif repeated across a strip as long as the ring's middle circumference and as
// tall as the ring is wide, then wrapped round (top of the strip to the outside).
// The motif repeated `count` times across a strip SW wide and SH tall (the top of the strip is the
// ring's or border's outside edge). Whole repeats, so the strip wraps round seamlessly.
function bandStrip(layer, motif, info, pal, SW, SH, count) {
  const strip = newCanvas(SW, SH), sg = strip.getContext("2d", { willReadFrequently: true });
  sg.lineJoin = "round";
  const cw = SW / count, mats = [];
  for (let i = -1; i <= count; i++) {
    const x = (i + 0.5) * cw;
    if (motif.kind === "stamp") {
      const k = Math.min(cw, SH) / 1000 * (layer.scale ?? 0.9);
      mats.push([k, 0, 0, k * (layer.flip ? -1 : 1), x, SH / 2]);
    } else {
      mats.push([cw / 1000, 0, 0, (SH / motif.h) * (layer.flip ? -1 : 1), x, SH / 2]);
    }
  }
  drawLayer(sg, { ...layer, effect: undefined }, motif, info, SW, SH, pal, 0, mats);
  return sg.getImageData(0, 0, SW, SH).data;
}
// How long one repeat of the motif is along a band SH tall.
const bandUnit = (motif, SH) => (motif.kind === "stamp" ? SH : SH / Math.min(motif.h / motif.w, 4));

function drawRing(ctx, layer, motif, info, W, Ht, pal, rug) {
  if (rug.shape === "rect") { drawBorder(ctx, layer, motif, info, W, Ht, pal, rug); return; }
  const g = { ...RING_DEFAULTS, ...layer.ring };
  const R = bodyRadius(W, Ht, rug), cx = W / 2, cy = Ht / 2;
  const ro = Math.max(g.inner, g.outer) * R, ri = Math.min(g.inner, g.outer) * R;
  if (ro - ri < 1) return;
  const SH = Math.max(4, Math.round(ro - ri)), circ = 2 * Math.PI * ((ro + ri) / 2);
  let count = Math.round(g.count) || Math.max(1, Math.round(circ / bandUnit(motif, SH)));
  if (motif.kind === "stamp") count = Math.round(g.count) || Math.max(3, Math.round(circ / SH));
  const SW = Math.max(16, Math.round(circ));
  const src = bandStrip(layer, motif, info, pal, SW, SH, count);
  // Paint the ring's own background, then lay the strip over it pixel by pixel.
  const x0 = Math.max(0, Math.floor(cx - ro)), y0 = Math.max(0, Math.floor(cy - ro));
  const x1 = Math.min(W, Math.ceil(cx + ro)), y1 = Math.min(Ht, Math.ceil(cy + ro));
  if (x1 <= x0 || y1 <= y0) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const img = ctx.getImageData(x0, y0, x1 - x0, y1 - y0), d = img.data, bw = x1 - x0;
  const back = g.back !== "none" ? hexRGB(colourOf(pal, g.back)) : null;
  for (let y = y0; y < y1; y++) {
    const dy = y + 0.5 - cy;
    for (let x = x0; x < x1; x++) {
      const dx = x + 0.5 - cx, r = Math.hypot(dx, dy);
      if (r > ro || r < ri) continue;
      const o = ((y - y0) * bw + (x - x0)) * 4;
      if (back) { d[o] = back[0]; d[o + 1] = back[1]; d[o + 2] = back[2]; d[o + 3] = 255; }
      const t = (Math.atan2(dy, dx) / (2 * Math.PI) + 1) % 1;
      const sx = Math.min(SW - 1, Math.floor(t * SW)), sy = Math.min(SH - 1, Math.max(0, Math.floor(ro - r)));
      const s = (sy * SW + sx) * 4, a = src[s + 3] / 255;
      if (a <= 0) continue;
      d[o] = src[s] * a + d[o] * (1 - a);
      d[o + 1] = src[s + 1] * a + d[o + 1] * (1 - a);
      d[o + 2] = src[s + 2] * a + d[o + 2] * (1 - a);
      d[o + 3] = Math.max(d[o + 3], src[s + 3]);
    }
  }
  ctx.putImageData(img, x0, y0);
}

// A border round a rectangular rug: four sides of the same band, each a whole number of repeats,
// meeting on a mitre or round corner blocks. Drawn pixel by pixel from a strip per side length,
// with the strip's top along the rug's outside edge on every side (it runs clockwise).
function drawBorder(ctx, layer, motif, info, W, Ht, pal, rug) {
  const g = { ...RING_DEFAULTS, ...layer.ring }, G = rugGeom(W, Ht, rug), { cx, cy } = G;
  const a = (1 - Math.max(g.inner, g.outer)) * G.rs, b = (1 - Math.min(g.inner, g.outer)) * G.rs;
  const ox = G.bx - a, oy = G.by - a, bw = b - a;
  if (bw < 1 || ox <= bw || oy <= bw) return;
  const block = g.corner === "block";
  const SH = Math.max(4, Math.round(bw)), unit = bandUnit(motif, SH);
  const Lh = 2 * ox - (block ? 2 : 1) * bw, Lv = 2 * oy - (block ? 2 : 1) * bw;
  const nH = Math.round(g.count) || Math.max(1, Math.round(Lh / unit));
  const nV = Math.round(g.count) ? Math.max(1, Math.round((g.count * Lv) / Lh)) : Math.max(1, Math.round(Lv / unit));
  const SWh = Math.max(16, Math.round(Lh)), SWv = Math.max(16, Math.round(Lv));
  const sh = bandStrip(layer, motif, info, pal, SWh, SH, nH), sv = bandStrip(layer, motif, info, pal, SWv, SH, nV);
  // A corner block holds one repeat of the motif, mirrored into each corner.
  let sq = null;
  if (block) {
    const c = newCanvas(SH, SH), q = c.getContext("2d", { willReadFrequently: true });
    q.lineJoin = "round";
    const k = (SH / 1000) * (motif.kind === "stamp" ? (layer.scale ?? 0.9) : 1);
    const m = motif.kind === "stamp" ? [k, 0, 0, k, SH / 2, SH / 2] : [SH / 1000, 0, 0, SH / motif.h, SH / 2, SH / 2];
    drawLayer(q, { ...layer, effect: undefined }, motif, info, SH, SH, pal, 0, [m]);
    sq = q.getImageData(0, 0, SH, SH).data;
  }
  const x0 = Math.max(0, Math.floor(cx - ox)), y0 = Math.max(0, Math.floor(cy - oy));
  const x1 = Math.min(W, Math.ceil(cx + ox)), y1 = Math.min(Ht, Math.ceil(cy + oy));
  if (x1 <= x0 || y1 <= y0) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const img = ctx.getImageData(x0, y0, x1 - x0, y1 - y0), d = img.data, iw = x1 - x0;
  const back = g.back !== "none" ? hexRGB(colourOf(pal, g.back)) : null;
  const wrap = (u) => u - Math.floor(u);
  for (let y = y0; y < y1; y++) {
    const dy = y + 0.5 - cy, dT = dy + oy, dB = oy - dy;
    for (let x = x0; x < x1; x++) {
      const dx = x + 0.5 - cx, dL = dx + ox, dR = ox - dx;
      const m = Math.min(dT, dB, dL, dR);
      if (m < 0 || m >= bw) continue;
      let src, sx, sy, SW;
      if (block && Math.min(dT, dB) < bw && Math.min(dL, dR) < bw) {
        src = sq; SW = SH;
        sx = Math.min(SH - 1, Math.floor(Math.min(dL, dR)));
        sy = Math.min(SH - 1, Math.floor(Math.min(dT, dB)));
      } else {
        const off = block ? bw : bw / 2;
        let u, horiz;
        if (m === dT) { u = (dx + ox - off) / Lh; horiz = true; }
        else if (m === dR) { u = (dy + oy - off) / Lv; horiz = false; }
        else if (m === dB) { u = (ox - off - dx) / Lh; horiz = true; }
        else { u = (oy - off - dy) / Lv; horiz = false; }
        src = horiz ? sh : sv; SW = horiz ? SWh : SWv;
        sx = Math.min(SW - 1, Math.floor(wrap(u) * SW));
        sy = Math.min(SH - 1, Math.floor(m));
      }
      const o = ((y - y0) * iw + (x - x0)) * 4;
      if (back) { d[o] = back[0]; d[o + 1] = back[1]; d[o + 2] = back[2]; d[o + 3] = 255; }
      const si = (sy * SW + sx) * 4, al = src[si + 3] / 255;
      if (al <= 0) continue;
      d[o] = src[si] * al + d[o] * (1 - al);
      d[o + 1] = src[si + 1] * al + d[o + 1] * (1 - al);
      d[o + 2] = src[si + 2] * al + d[o + 2] * (1 - al);
      d[o + 3] = Math.max(d[o + 3], src[si + 3]);
    }
  }
  ctx.putImageData(img, x0, y0);
}

// A whole plate as the rug: on a rectangle it fills the body (turned to lie the long way, as the
// rug does); on a round rug it is cut to the circle, centred (a round plate's disc fills it).
function drawWhole(ctx, motif, W, Ht, pal, rug) {
  if (!motif.pic) return;
  const G = rugGeom(W, Ht, rug), img = picFor(motif, pal, pal.ink);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.save();
  ctx.translate(G.cx, G.cy);
  if (G.rect) {
    const turn = (motif.w < motif.h) !== (G.bx < G.by);
    if (turn) ctx.rotate(Math.PI / 2);
    const [w, h] = turn ? [2 * G.by, 2 * G.bx] : [2 * G.bx, 2 * G.by];
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
  } else {
    const k = (2 * G.rs) / Math.min(motif.w, motif.h);
    ctx.drawImage(img, (-motif.w * k) / 2, (-motif.h * k) / 2, motif.w * k, motif.h * k);
  }
  ctx.restore();
}

// The edge round a backed medallion or corner piece: a firm line with a fine one just inside,
// in ink (or ground, when the backing is ink). shape(r) traces the outline at radius r.
const MEDAL_FILL = 0.86;
function medalEdge(ctx, pal, back, rad, shape) {
  const col = back === "ink" ? pal.ground : pal.ink, w = Math.max(1.2, rad * 0.035);
  ctx.strokeStyle = col;
  ctx.lineWidth = w; shape(rad - w / 2); ctx.stroke();
  ctx.lineWidth = w * 0.4; shape(rad - w * 2.1); ctx.stroke();
}

// The medallion: one copy of the motif in the middle (a tile pattern is cut to a disc). On a
// rectangular rug it can stretch along the length into an oval.
function drawCentre(ctx, layer, motif, info, W, Ht, pal, rug) {
  const c = { ...CENTRE_DEFAULTS, ...layer.centre }, G = rugGeom(W, Ht, rug);
  const { cx, cy } = G, rad = c.size * G.rs, st = G.rect ? Math.max(1, c.stretch || 1) : 1;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const shape = (r = rad) => { ctx.beginPath(); ctx.ellipse(cx, cy, r + rad * (st - 1), r, 0, 0, Math.PI * 2); };
  const backed = c.back !== "none";
  if (backed) { ctx.fillStyle = colourOf(pal, c.back); shape(); ctx.fill(); }
  const fit = backed ? MEDAL_FILL : 1;
  const k = (2 * rad * fit) / Math.max(motif.w, motif.h) * (motif.kind === "stamp" ? 1 : SQRT2);
  const a = ((layer.rot || 0) * Math.PI) / 180, f = layer.flip ? -1 : 1;
  const m = [k * Math.cos(a) * f * st, -k * Math.sin(a), k * Math.sin(a) * f * st, k * Math.cos(a), cx, cy];
  ctx.save();
  if (motif.kind !== "stamp" || backed) { shape(backed ? rad * 0.93 : rad); ctx.clip(); }
  drawLayer(ctx, layer, motif, info, W, Ht, pal, 0, [m]);
  ctx.restore();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (backed) medalEdge(ctx, pal, c.back, rad, shape);
}

// Quarter-medallions: the motif centred on each corner of the field (inside the innermost
// border), mirrored so the four match, and cut to the field so only a quarter shows.
function drawCorners(ctx, layer, motif, info, W, Ht, pal, rug, project) {
  const c = { ...CORNER_DEFAULTS, ...layer.corner }, G = rugGeom(W, Ht, rug), { cx, cy } = G;
  const rings = project.layers.filter((l) => l.role === "ring" && !l.hidden);
  const inner = rings.length ? Math.min(...rings.map((l) => { const g = { ...RING_DEFAULTS, ...l.ring }; return Math.min(g.inner, g.outer); })) : 1;
  const inset = (1 - inner) * G.rs, fx = G.bx - inset, fy = G.by - inset;
  if (fx <= 0 || fy <= 0) return;
  const rad = c.size * G.rs, backed = c.back !== "none";
  const k = (2 * rad * (backed ? MEDAL_FILL : 1)) / Math.max(motif.w, motif.h) * (motif.kind === "stamp" ? 1 : SQRT2);
  const a = ((layer.rot || 0) * Math.PI) / 180, f = layer.flip ? -1 : 1;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.save();
  ctx.beginPath(); ctx.rect(cx - fx, cy - fy, 2 * fx, 2 * fy); ctx.clip();
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const px = cx + sx * fx, py = cy + sy * fy;
    ctx.setTransform(1, 0, 0, 1, 0, 0); // drawing a motif leaves its own transform behind
    if (c.back !== "none") { ctx.fillStyle = colourOf(pal, c.back); ctx.beginPath(); ctx.arc(px, py, rad, 0, Math.PI * 2); ctx.fill(); }
    // Mirror left to right and top to bottom, so each corner is a reflection of the first.
    const mx = -sx * f, my = -sy;
    const m = [k * Math.cos(a) * mx, -k * Math.sin(a) * my, k * Math.sin(a) * mx, k * Math.cos(a) * my, px, py];
    const ring = (r) => { ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); };
    ctx.save();
    if (motif.kind !== "stamp" || backed) { ring(backed ? rad * 0.93 : rad); ctx.clip(); }
    drawLayer(ctx, layer, motif, info, W, Ht, pal, 0, [m]);
    ctx.restore();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (backed) medalEdge(ctx, pal, c.back, rad, ring);
  }
  ctx.restore();
}
const SQRT2 = Math.SQRT2;

// A braided rag rug: one braid of three strands coiled outward from the middle. Each band of
// a few coils takes three colours; dark creases run between the coils.
function drawBraid(ctx, W, Ht, rug, pal) {
  const R = bodyRadius(W, Ht, rug), cx = W / 2, cy = Ht / 2;
  const rowW = R / Math.max(2, rug.coils);
  const cols = [pal.ground, pal.f1, pal.f2, pal.ink].map(hexRGB);
  const crease = hexRGB(pal.ink);
  // Each band's three strand colours, chosen from ground and the fills by the seed.
  const sets = [];
  let h = (rug.seed * 9301 + 49297) % 233280;
  for (let b = 0; b < 64; b++) {
    const perm = [0, 1, 2].map(() => { h = (h * 9301 + 49297) % 233280; return [h, sets.length]; });
    const order = [0, 1, 2].sort((p, q) => perm[p][0] - perm[q][0]);
    sets.push(order.map((i) => cols[i]));
  }
  // Where each colour band ends, in turns of the coil: a little longer or shorter each time,
  // so the joins fall at different places round the rug, as real ones do.
  const ends = [];
  for (let b = 0, acc = 0; b < 64; b++) { h = (h * 9301 + 49297) % 233280; acc += Math.max(1, rug.band) * (0.7 + 0.6 * (h / 233280)); ends.push(acc); }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const img = ctx.getImageData(0, 0, W, Ht), d = img.data;
  for (let y = 0; y < Ht; y++) {
    const dy = y + 0.5 - cy;
    for (let x = 0; x < W; x++) {
      const dx = x + 0.5 - cx, r = Math.hypot(dx, dy);
      if (r > R) continue;
      const th = (Math.atan2(dy, dx) / (2 * Math.PI) + 1) % 1;
      const s = r / rowW - th;                  // coils: one turn moves out one braid width
      const row = Math.floor(s), v = s - row;   // across the braid
      // Along the braid, in braid widths: arc length of the spiral after T turns is pi*rowW*T^2,
      // measured on the braid's centre line so it does not change across the braid.
      const T = Math.max(0, th + row), along = Math.PI * T * T;
      // Each strand shows as a slanted bar about one braid-width long, leaning one way on each
      // side of the braid's middle, so the bars read as chevrons; the three strands take turns.
      const lean = along * 1.1 + Math.abs(v - 0.5) * 1.3;
      const k = Math.floor(lean), strand = ((k % 3) + 3) % 3;
      let band = 0;
      while (band < ends.length - 1 && T >= ends[band]) band++;
      let c = sets[band][strand];
      const f = lean - k;
      if (v < 0.06 || v > 0.94 || f < 0.1 || Math.abs(v - 0.5) < 0.025) c = crease;
      const o = (y * W + x) * 4;
      d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

// Cut to the circle and finish the edge.
function finishRug(ctx, W, Ht, rug, pal) {
  if (rug.shape === "rect") { finishRect(ctx, W, Ht, rug, pal); return; }
  const cx = W / 2, cy = Ht / 2, R = rugRadius(W, Ht, rug), Rb = bodyRadius(W, Ht, rug);
  const ew = Math.max(1, rug.edgeWidth * 0.06 * Rb);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "destination-in";
  ctx.beginPath(); ctx.arc(cx, cy, Rb, 0, Math.PI * 2); ctx.fill();
  ctx.globalCompositeOperation = "source-over";
  const colour = colourOf(pal, rug.edgeColour);
  if (rug.edge === "fringe") {
    // Cotton warp ends, knotted in bundles, lying out from the binding.
    const n = Math.round((2 * Math.PI * Rb) / Math.max(2, ew * 0.55));
    ctx.strokeStyle = colourOf(pal, rug.edgeColour === "ink" ? "f1" : rug.edgeColour);
    ctx.lineCap = "round";
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, j = Math.sin(i * 12.9898) * 43758.5453;
      const len = (R - Rb) * (0.82 + 0.18 * (j - Math.floor(j)));
      ctx.lineWidth = Math.max(1, ew * 0.22);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (Rb - ew * 0.3), cy + Math.sin(a) * (Rb - ew * 0.3));
      ctx.lineTo(cx + Math.cos(a) * (Rb + len), cy + Math.sin(a) * (Rb + len));
      ctx.stroke();
    }
  }
  if (rug.edge === "none") return;
  ctx.strokeStyle = colour;
  ctx.lineWidth = ew;
  ctx.beginPath(); ctx.arc(cx, cy, Rb - ew / 2, 0, Math.PI * 2); ctx.stroke();
  if (rug.edge === "serging") {
    // Yarn wrapped round and round the edge: fine slanted wraps across the band.
    const n = Math.round((2 * Math.PI * Rb) / Math.max(1.5, ew * 0.18));
    ctx.strokeStyle = pal.ground;
    ctx.lineWidth = Math.max(0.6, ew * 0.05);
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, b = a + 0.25 * ew / Rb;
      ctx.moveTo(cx + Math.cos(a) * (Rb - ew), cy + Math.sin(a) * (Rb - ew));
      ctx.lineTo(cx + Math.cos(b) * Rb, cy + Math.sin(b) * Rb);
    }
    ctx.stroke();
  }
}

// Cut to the rectangle and finish it: fringe on the two short ends (the warp ends), and the
// binding or serging round the body.
function finishRect(ctx, W, Ht, rug, pal) {
  const G = rugGeom(W, Ht, rug), { cx, cy, bx, by, hx } = G;
  const ew = Math.max(1, rug.edgeWidth * 0.06 * G.rs);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "destination-in";
  ctx.fillRect(cx - bx, cy - by, 2 * bx, 2 * by);
  ctx.globalCompositeOperation = "source-over";
  // Made by hand (rug realism): the warp ends knotted in bundles, uneven, a few strays.
  const hm = rug.real?.on === false ? 0 : (rug.real?.handmade ?? 0.35);
  if (rug.edge === "fringe" && hm > 0) {
    const n = Math.round((2 * by) / Math.max(2, ew * 0.55)), per = 6;
    ctx.strokeStyle = colourOf(pal, rug.edgeColour === "ink" ? "f1" : rug.edgeColour);
    ctx.lineCap = "round";
    ctx.lineWidth = Math.max(1, ew * 0.22);
    const rnd = (i, k) => { const j = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return j - Math.floor(j); };
    ctx.beginPath();
    for (const s of [-1, 1]) {
      for (let b0 = 0; b0 < n; b0 += per) {
        const b1 = Math.min(n, b0 + per), mid = cy - by + (((b0 + b1) / 2) / n) * 2 * by;
        const kx = cx + s * (bx + (hx - bx) * (0.16 + 0.06 * rnd(b0, s))), ky = mid + (rnd(b0, s + 7) - 0.5) * ew * 0.6;
        for (let i = b0; i < b1; i++) {
          const y = cy - by + ((i + 0.5) / n) * 2 * by, r = rnd(i, s + 3);
          const len = (hx - bx) * (1 - hm * (0.25 + 0.5 * rnd(i, s + 5)));
          const spread = (i - (b0 + b1 - 1) / 2) * (2 * by / n) * (0.6 + 0.8 * rnd(i, s + 9));
          const ex = cx + s * (bx + len), ey = ky + spread + (r - 0.5) * ew * 0.5;
          ctx.moveTo(cx + s * (bx - ew * 0.3), y);
          ctx.lineTo(kx, ky + (y - ky) * 0.25);
          if (rnd(i, s + 11) < 0.06 * hm * 2) ctx.quadraticCurveTo(ex - s * len * 0.2, ey + (r - 0.5) * ew * 3, ex, ey + (r - 0.3) * ew * 2); // a stray
          else ctx.lineTo(ex, ey);
        }
      }
    }
    ctx.stroke();
    // The knots themselves.
    ctx.fillStyle = ctx.strokeStyle;
    for (const s of [-1, 1]) for (let b0 = 0; b0 < n; b0 += per) {
      const b1 = Math.min(n, b0 + per), mid = cy - by + (((b0 + b1) / 2) / n) * 2 * by;
      const kx = cx + s * (bx + (hx - bx) * (0.16 + 0.06 * rnd(b0, s))), ky = mid + (rnd(b0, s + 7) - 0.5) * ew * 0.6;
      ctx.beginPath(); ctx.ellipse(kx, ky, ew * 0.42, ew * 0.55, 0, 0, Math.PI * 2); ctx.fill();
    }
  } else if (rug.edge === "fringe") {
    const n = Math.round((2 * by) / Math.max(2, ew * 0.55));
    ctx.strokeStyle = colourOf(pal, rug.edgeColour === "ink" ? "f1" : rug.edgeColour);
    ctx.lineCap = "round";
    ctx.lineWidth = Math.max(1, ew * 0.22);
    ctx.beginPath();
    for (const s of [-1, 1]) {
      for (let i = 0; i < n; i++) {
        const y = cy - by + ((i + 0.5) / n) * 2 * by, j = Math.sin((i + (s > 0 ? 977 : 0)) * 12.9898) * 43758.5453;
        const len = (hx - bx) * (0.82 + 0.18 * (j - Math.floor(j)));
        ctx.moveTo(cx + s * (bx - ew * 0.3), y);
        ctx.lineTo(cx + s * (bx + len), y + (j - Math.floor(j) - 0.5) * ew * 0.4);
      }
    }
    ctx.stroke();
  }
  if (rug.edge === "none") return;
  ctx.strokeStyle = colourOf(pal, rug.edgeColour);
  ctx.lineWidth = ew;
  ctx.strokeRect(cx - bx + ew / 2, cy - by + ew / 2, 2 * bx - ew, 2 * by - ew);
  if (hm > 0) {
    // The long sides overcast by hand: a cord wrapped round and round, a little uneven.
    const step = Math.max(1.5, ew * 0.32), cw = ew * 1.15;
    ctx.fillStyle = colourOf(pal, rug.edgeColour);
    ctx.fillRect(cx - bx, cy - by, 2 * bx, cw); ctx.fillRect(cx - bx, cy + by - cw, 2 * bx, cw);
    ctx.strokeStyle = colourOf(pal, rug.edgeColour === "ink" ? "f1" : "ink");
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = Math.max(0.6, ew * 0.08);
    ctx.beginPath();
    for (let x = cx - bx; x < cx + bx; x += step) {
      const j = Math.sin(x * 0.731) * 0.5 * step * hm;
      ctx.moveTo(x + j, cy - by + cw); ctx.lineTo(x + j + cw * 0.6, cy - by);
      ctx.moveTo(x + j, cy + by); ctx.lineTo(x + j + cw * 0.6, cy + by - cw);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  if (rug.edge === "serging") {
    const step = Math.max(1.5, ew * 0.18), lean = ew * 0.25;
    ctx.strokeStyle = pal.ground;
    ctx.lineWidth = Math.max(0.6, ew * 0.05);
    ctx.beginPath();
    for (let x = cx - bx; x < cx + bx; x += step) {
      ctx.moveTo(x, cy - by + ew); ctx.lineTo(x + lean, cy - by);
      ctx.moveTo(x, cy + by - ew); ctx.lineTo(x + lean, cy + by);
    }
    for (let y = cy - by; y < cy + by; y += step) {
      ctx.moveTo(cx - bx + ew, y); ctx.lineTo(cx - bx, y + lean);
      ctx.moveTo(cx + bx - ew, y); ctx.lineTo(cx + bx, y + lean);
    }
    ctx.stroke();
  }
}

// ---- Lace trim --------------------------------------------------------------------
// Cuts the tile to a border strip: a heading band along the top and a shaped edge along
// the bottom, repeating a whole number of times across, so it tiles sideways. Everything
// outside the strip becomes transparent.

export const TRIM_EDGES = { scallop: "Scallops", points: "Points", fans: "Fans", straight: "Straight" };
export const TRIM_DEFAULTS = { on: false, edge: "scallop", count: 3, depth: 0.16, top: 0.06, band: 0.09, bottom: 0.94, heading: true, picots: true };

function edgeLift(t, edge, depth) {
  const s = Math.sqrt(Math.max(0, Math.sin(Math.PI * t)));
  if (edge === "scallop") return depth * (1 - s);
  if (edge === "points") return depth * Math.abs(2 * t - 1);
  if (edge === "fans") return depth * (1 - s) * 0.8 + 0.2 * depth * (1 - Math.abs(Math.sin(Math.PI * t * 5)));
  return 0;
}

function drawTrim(ctx, W, Ht, tr, pal, shift) {
  const count = Math.max(1, Math.round(tr.count)), per = W / count;
  const top = tr.top * Ht, band = tr.heading ? tr.band * Ht : 0, bottom = tr.bottom * Ht, depth = tr.depth * Ht;
  const edgeAt = (x) => bottom - edgeLift((((x / per) % 1) + 1) % 1, tr.edge, depth);
  const steps = count * 96;
  const body = new Path2D(), edge = new Path2D();
  body.moveTo(-2, top);
  body.lineTo(W + 2, top);
  for (let s = steps; s >= 0; s--) { const x = (s / steps) * W; body.lineTo(x + (s === steps ? 2 : s === 0 ? -2 : 0), edgeAt(x)); }
  body.closePath();
  for (let s = 0; s <= steps; s++) { const x = (s / steps) * W; s ? edge.lineTo(x, edgeAt(x)) : edge.moveTo(x, edgeAt(x)); }
  const offsets = [];
  for (const dy of [-Ht, 0, Ht]) for (const dx of [-W, 0, W]) offsets.push([dx + shift, dy + shift]);

  // Keep only what lies inside the strip.
  const all = new Path2D();
  for (const [dx, dy] of offsets) all.addPath(body, new DOMMatrix().translate(dx, dy));
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "destination-in";
  ctx.fill(all);
  ctx.globalCompositeOperation = "source-over";

  const cord = Math.max(1.2, Ht * 0.0065), rp = Ht * 0.0095;
  for (const [dx, dy] of offsets) {
    ctx.setTransform(1, 0, 0, 1, dx, dy);
    if (band > 0) {
      // Heading: a solid band with a row of ladder holes and a cord along each side.
      ctx.fillStyle = pal.f1;
      ctx.fillRect(-2, top, W + 4, band);
      ctx.fillStyle = pal.ground;
      const holes = count * 9, hw = W / holes;
      for (let i = 0; i < holes; i++) {
        ctx.beginPath();
        ctx.ellipse((i + 0.5) * hw, top + band / 2, hw * 0.3, band * 0.26, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = pal.ink;
      ctx.fillRect(-2, top, W + 4, cord);
      ctx.fillRect(-2, top + band - cord, W + 4, cord);
    }
    ctx.strokeStyle = pal.ink;
    ctx.lineWidth = cord * 1.2;
    ctx.lineJoin = "round";
    ctx.stroke(edge);
    if (tr.picots) {
      // Picots: the little loops that stand out along both edges.
      ctx.fillStyle = pal.ink;
      const n = count * 12;
      for (let i = 0; i < n; i++) {
        const x = ((i + 0.5) / n) * W;
        ctx.beginPath();
        ctx.arc(x, top - rp * 0.55, rp, 0, Math.PI * 2);
        ctx.fill();
        if (tr.edge !== "straight" || i % 2 === 0) {
          ctx.beginPath();
          ctx.arc(x, edgeAt(x) + rp * 0.7, rp * 1.05, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
}

// Colours keyed by zone (ground, ink, f1, f2, ink2, f3, f4, ink3, f5, f6). The mask for colour
// set s paints that set's zones red, green and blue and everything else black, so a layer of
// another set on top correctly hides what it covers.
export function paletteFor(mode, project, set = 0) {
  const p = project.palette, out = {};
  if (mode === "mask") {
    out.ground = "#000000";
    ZONE_KEYS.forEach((k, i) => { out[k] = Math.floor(i / 3) === set ? ["#ff0000", "#00ff00", "#0000ff"][i % 3] : "#000000"; });
    return out;
  }
  if (mode === "picmask") {
    // Where plate pictures show (white) and where anything else covers them (black).
    out.ground = "#000000";
    ZONE_KEYS.forEach((k) => { out[k] = "#000000"; });
    out.picmask = true;
    return out;
  }
  if (mode === "height") {
    const g = project.invertRelief ? ["#ffffff", "#000000", "#8c8c8c", "#b3b3b3"] : ["#000000", "#ffffff", "#737373", "#4d4d4d"];
    out.ground = g[0];
    ZONE_KEYS.forEach((k, i) => { out[k] = g[1 + (i % 3)]; });
    return out;
  }
  out.ground = p[0];
  ZONE_KEYS.forEach((k, i) => { out[k] = p[i + 1] ?? p[1 + (i % 3)]; });
  out.colour = true; // gradients only show in colour renders, not in masks or relief
  return out;
}

export function newCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

export function renderTile(size, mode, project, motifs, set = 0) {
  const c = newCanvas(size, size);
  const ctx = c.getContext("2d", { willReadFrequently: mode === "height" || mode === "normal" });
  drawLayers(ctx, size, size, project, motifs, paletteFor(mode === "normal" ? "height" : mode, project, set));
  if (mode === "height" || mode === "normal") return finishRelief(c, ctx, size, mode, project);
  return c;
}

// ---- Height and normal maps (wrap-safe) ------------------------------------------

function boxBlur(src, n, r) {
  if (r < 1) return src;
  const dst = new Float32Array(src.length);
  const w = 2 * r + 1;
  for (let y = 0; y < n; y++) {
    let sum = 0;
    const row = y * n;
    for (let i = -r; i <= r; i++) sum += src[row + ((i + n) % n)];
    for (let x = 0; x < n; x++) {
      dst[y * n + x] = sum / w;
      sum += src[row + ((x + r + 1) % n)] - src[row + ((x - r + n) % n)];
    }
  }
  const out = new Float32Array(src.length);
  for (let x = 0; x < n; x++) {
    let sum = 0;
    for (let i = -r; i <= r; i++) sum += dst[((i + n) % n) * n + x];
    for (let y = 0; y < n; y++) {
      out[y * n + x] = sum / w;
      sum += dst[((y + r + 1) % n) * n + x] - dst[((y - r + n) % n) * n + x];
    }
  }
  return out;
}

const gauss = (a, n, sigma) => {
  const r = Math.max(1, Math.round(sigma * 0.9));
  return boxBlur(boxBlur(boxBlur(a, n, r), n, r), n, r);
};

function finishRelief(canvas, ctx, n, mode, project) {
  const img = ctx.getImageData(0, 0, n, n);
  const px = img.data;
  const raw = new Float32Array(n * n);
  for (let i = 0; i < raw.length; i++) raw[i] = px[i * 4] / 255;
  const fine = gauss(raw, n, n / 800), wide = gauss(raw, n, n / 220);
  const h = new Float32Array(n * n);
  for (let i = 0; i < h.length; i++) h[i] = 0.7 * fine[i] + 0.3 * wide[i];
  if (mode === "height") {
    for (let i = 0; i < h.length; i++) {
      const v = Math.round(h[i] * 255);
      px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = v;
      px[i * 4 + 3] = 255;
    }
  } else {
    const k = (project.normalStrength ?? 1) * n * 0.012;
    const flip = project.normalFormat === "directx" ? -1 : 1;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const gx = h[y * n + ((x + 1) % n)] - h[y * n + ((x - 1 + n) % n)];
        const gy = h[((y + 1) % n) * n + x] - h[((y - 1 + n) % n) * n + x];
        const nx = -gx * k, ny = gy * k * flip;
        const len = Math.hypot(nx, ny, 1);
        const i = (y * n + x) * 4;
        px[i] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
        px[i + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
        px[i + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
        px[i + 3] = 255;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

// True seam test. Re-render the pattern shifted by half a tile, which puts the tile
// edges in the middle of the image, then compare with the original wrapped by the
// same amount. Any seam shows as a difference along the centre lines.
export function seamReport(project, motifs, size = 1024) {
  const n = size - (size % 2);
  const pal = paletteFor("color", project);
  const read = (shift) => {
    const c = newCanvas(n, n);
    const ctx = c.getContext("2d", { willReadFrequently: true });
    drawLayers(ctx, n, n, project, motifs, pal, shift);
    return ctx.getImageData(0, 0, n, n).data;
  };
  const a = read(0), b = read(n / 2);
  const half = n / 2, band = 3;
  let sum = 0, count = 0, bad = 0;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (Math.abs(x - half) > band && Math.abs(y - half) > band) continue;
      const wrapped = (((y + half) % n) * n + ((x + half) % n)) * 4; // same point in the unshifted tile
      const shifted = (y * n + x) * 4;
      const d = Math.max(Math.abs(a[wrapped] - b[shifted]), Math.abs(a[wrapped + 1] - b[shifted + 1]), Math.abs(a[wrapped + 2] - b[shifted + 2]));
      sum += d;
      if (d > 48) bad++;
      count++;
    }
  }
  return { mean: sum / count, bad: bad / count, ok: bad / count < 0.002 };
}

// ---- Colour ----------------------------------------------------------------------

export function oklchToHex(L, C, h) {
  const a = C * Math.cos(h), b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const g = (v) => {
    const x = Math.min(1, Math.max(0, v));
    return Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055));
  };
  const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  return "#" + rgb.map((v) => g(v).toString(16).padStart(2, "0")).join("");
}

export function extractPalette(img) {
  const c = newCanvas(64, 64);
  const x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(img, 0, 0, 64, 64);
  const d = x.getImageData(0, 0, 64, 64).data;
  const pts = [];
  for (let i = 0; i < d.length; i += 4) pts.push([d[i], d[i + 1], d[i + 2]]);
  const centres = [0.1, 0.4, 0.65, 0.9].map((f) => {
    const sorted = [...pts].sort((a, b) => a[0] + a[1] + a[2] - b[0] - b[1] - b[2]);
    return [...sorted[Math.floor(f * (sorted.length - 1))]];
  });
  for (let it = 0; it < 14; it++) {
    const sum = centres.map(() => [0, 0, 0, 0]);
    for (const p of pts) {
      let b = 0, bd = Infinity;
      centres.forEach((c2, i) => {
        const dd = (p[0] - c2[0]) ** 2 + (p[1] - c2[1]) ** 2 + (p[2] - c2[2]) ** 2;
        if (dd < bd) { bd = dd; b = i; }
      });
      sum[b][0] += p[0]; sum[b][1] += p[1]; sum[b][2] += p[2]; sum[b][3]++;
    }
    sum.forEach((s, i) => { if (s[3]) centres[i] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]; });
  }
  centres.sort((a, b) => a[0] + a[1] + a[2] - b[0] - b[1] - b[2]);
  const hexOf = (v) => "#" + v.map((n) => Math.round(n).toString(16).padStart(2, "0")).join("");
  // Darkest becomes ground only if the image is mostly dark; otherwise ink stays darkest.
  return [centres[2], centres[0], centres[3], centres[1]].map(hexOf);
}
