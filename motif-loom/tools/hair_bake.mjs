// Motif Loom Hair baker: human hair on skin, apart from the fur (see app/hair.js).
//   node hair_bake.mjs settings.json outdir    bake; prints the written files as JSON
//   node hair_bake.mjs --serve                 stay running: one JSON request per line on stdin,
//                                              {"id", "settings", "out"}, one reply per line
//   node hair_bake.mjs --presets               the zones, controls and presets, as JSON
//
// settings: { size (512..8192), mesh: path to the model's OBJ (Painter exports it), textureSet,
//   unitMM (millimetres per model unit; worked out from the model's height when left out),
//   colour (default hair colour), seed, seams (true: hairs carried across UV seams),
//   zones: [{ id: brows | beard | ..., preset, settings: {...} (changes to the preset),
//   groom: path to the zone's groom from the Hair Groom view (optional),
//   mask: { file, channel (0 R, 1 G, 2 B) } }] }
// Writes T_Hair_<Map>.png: BaseColor, Opacity, Normal (DirectX), Roughness, Height, Flow, and the
// skin shadow apart (ShadowColor, Shadow: its strength), so it tints only the skin's colour.

process.env.UV_THREADPOOL_SIZE ||= "8";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { ZONES, CONTROLS, PRESETS, surfaceGrid, drawHair } from "../app/hair.js";
import { seamPortals } from "./seams.mjs";
import { readGroom, emptyGroom, guidesToGroom } from "../app/hair_groom_data.js";

// A zone's groom from the Hair Groom view (exports/_painter_hair/<model>/groom/<zone>.bin).
const groomCache = new Map();
function groomOf(file) {
  if (!file || !fs.existsSync(file)) return null;
  const key = file + "|" + fs.statSync(file).mtimeMs;
  if (!groomCache.has(key)) { groomCache.set(key, readGroom(fs.readFileSync(file))); if (groomCache.size > 16) groomCache.delete(groomCache.keys().next().value); }
  return groomCache.get(key);
}

// UV seams for hair on skin. Hairs rooted near a seam walk off their island into the band outside
// it, which is the other island's skin: lay them over that side (alpha over, as they would lie on
// it), then fill the band from the other side so filtering across the seam matches. The fur's
// seam pass swaps whole pixels, right for a dense coat but it punches holes where skin shows.
function seamHair(r, SP) {
  const { src, M, pairs } = SP;
  const A = r.orm, C = r.alb, Hh = r.height, Nn = r.nrm, Fl = r.flow;
  const rot = (map, from, m, inverse) => {
    const x = map[from * 4] / 127.5 - 1, y = map[from * 4 + 1] / 127.5 - 1;
    return inverse ? [m[0] * x + m[2] * y, m[1] * x + m[3] * y] : [m[0] * x + m[1] * y, m[2] * x + m[3] * y];
  };
  const band = new Uint8Array(A.length / 4); for (const i of pairs) band[i] = 1;   // the bands outside the islands
  const O = { A: Uint8ClampedArray.from(A), C: Uint8ClampedArray.from(C), H: Uint8ClampedArray.from(Hh), N: Uint8ClampedArray.from(Nn), F: Uint8ClampedArray.from(Fl) };
  const hits = new Uint16Array(band.length);
  for (const i of pairs) if (!band[src[i]] && hits[src[i]] < 65535) hits[src[i]]++;
  for (const i of pairs) {
    const a0 = O.A[i * 4] / 255;
    if (a0 < 0.02 || band[src[i]]) continue;
    const j = src[i], m = M.subarray(i * 4, i * 4 + 4);
    // where the other side has fewer pixels for the same skin, several band pixels land on one of
    // its pixels: each covers only its share of it
    const a = hits[j] > 1 ? 1 - Math.pow(1 - Math.min(a0, 0.999), 1 / hits[j]) : a0;
    const b = A[j * 4] / 255, out = a + b * (1 - a);
    for (let q = 0; q < 3; q++) C[j * 4 + q] = b > 0.004 ? (O.C[i * 4 + q] * a + C[j * 4 + q] * b * (1 - a)) / out : O.C[i * 4 + q];
    A[j * 4 + 1] = (O.A[i * 4 + 1] * a + A[j * 4 + 1] * b * (1 - a)) / Math.max(1e-6, out);
    A[j * 4] = out * 255;
    Hh[j * 4] = Hh[j * 4 + 1] = Hh[j * 4 + 2] = Math.max(Hh[j * 4], O.H[i * 4]);
    for (const [map, orig] of [[Nn, O.N], [Fl, O.F]]) {
      const [x, y] = rot(orig, i, m, true), px = map[j * 4] / 127.5 - 1, py = map[j * 4 + 1] / 127.5 - 1;
      map[j * 4] = ((x * a + px * (1 - a)) + 1) * 127.5; map[j * 4 + 1] = ((y * a + py * (1 - a)) + 1) * 127.5;
    }
  }
  // the band shows the other side under whatever hair is already drawn there (edge pixels of
  // this island that the seam map counts in the band keep their own hair on top)
  const own = { A: Uint8ClampedArray.from(A), C: Uint8ClampedArray.from(C), H: Uint8ClampedArray.from(Hh), N: Uint8ClampedArray.from(Nn), F: Uint8ClampedArray.from(Fl) };
  const filled = new Uint8Array(band.length);
  for (const i of pairs) {
    const j = src[i], m = M.subarray(i * 4, i * 4 + 4);
    if (band[j]) continue;
    filled[i] = 1;
    const a = own.A[i * 4] / 255, b = A[j * 4] / 255, out = a + b * (1 - a);
    for (let q = 0; q < 3; q++) C[i * 4 + q] = out > 0.004 ? (own.C[i * 4 + q] * a + C[j * 4 + q] * b * (1 - a)) / out : C[j * 4 + q];
    A[i * 4 + 1] = out > 0.004 ? (own.A[i * 4 + 1] * a + A[j * 4 + 1] * b * (1 - a)) / out : A[j * 4 + 1];
    A[i * 4] = out * 255;
    Hh[i * 4] = Hh[i * 4 + 1] = Hh[i * 4 + 2] = Math.max(own.H[i * 4], Hh[j * 4]);
    for (const [map, o] of [[Nn, own.N], [Fl, own.F]]) {
      const [x, y] = rot(map, j, m, false), ox = o[i * 4] / 127.5 - 1, oy = o[i * 4 + 1] / 127.5 - 1;
      map[i * 4] = ((ox * a + x * (1 - a)) + 1) * 127.5; map[i * 4 + 1] = ((oy * a + y * (1 - a)) + 1) * 127.5;
    }
  }
  // band pixels whose other side lands in that side's own band: take a filled neighbour's
  const n = Math.round(Math.sqrt(band.length));
  for (let pass = 0; pass < 4; pass++) {
    const add = [];
    for (const i of pairs) {
      if (filled[i]) continue;
      const x = i % n, y = (i / n) | 0;
      for (const k of [x > 0 ? i - 1 : -1, x < n - 1 ? i + 1 : -1, y > 0 ? i - n : -1, y < n - 1 ? i + n : -1]) {
        if (k < 0 || !filled[k]) continue;
        for (let q = 0; q < 4; q++) { C[i * 4 + q] = C[k * 4 + q]; A[i * 4 + q] = A[k * 4 + q]; Hh[i * 4 + q] = Hh[k * 4 + q]; Nn[i * 4 + q] = Nn[k * 4 + q]; Fl[i * 4 + q] = Fl[k * 4 + q]; }
        add.push(i);
        break;
      }
    }
    for (const i of add) filled[i] = 1;
  }
}

// Which pixels lie on the model (any triangle of the layout), and edge padding: pixels outside
// every island (and outside the seam bands) take the nearest island pixel's hair, all maps, so
// filtering at an island's border never pulls in an empty ring.
function coverage(tris, n) {
  const cov = new Uint8Array(n * n);
  for (const t of tris) {
    const P = t.map((c) => [c.u * n, (1 - c.v) * n]);
    const x0 = Math.max(0, Math.floor(Math.min(P[0][0], P[1][0], P[2][0]))), x1 = Math.min(n - 1, Math.ceil(Math.max(P[0][0], P[1][0], P[2][0])));
    const y0 = Math.max(0, Math.floor(Math.min(P[0][1], P[1][1], P[2][1]))), y1 = Math.min(n - 1, Math.ceil(Math.max(P[0][1], P[1][1], P[2][1])));
    const d = (P[1][0] - P[0][0]) * (P[2][1] - P[0][1]) - (P[2][0] - P[0][0]) * (P[1][1] - P[0][1]);
    if (Math.abs(d) < 1e-9) continue;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const qx = x + 0.5, qy = y + 0.5;
      const a = ((P[1][0] - qx) * (P[2][1] - qy) - (P[2][0] - qx) * (P[1][1] - qy)) / d, b = ((P[2][0] - qx) * (P[0][1] - qy) - (P[0][0] - qx) * (P[2][1] - qy)) / d;
      if (a >= -1e-4 && b >= -1e-4 && 1 - a - b >= -1e-4) cov[y * n + x] = 1;
    }
  }
  return cov;
}
function pad(r, n, filled, rings) {
  const maps = [r.alb, r.orm, r.height, r.nrm, r.flow, r.shade].filter(Boolean);
  let front = [];
  for (let i = 0; i < n * n; i++) if (!filled[i]) { const x = i % n, y = (i / n) | 0; if ((x > 0 && filled[i - 1]) || (x < n - 1 && filled[i + 1]) || (y > 0 && filled[i - n]) || (y < n - 1 && filled[i + n])) front.push(i); }
  for (let ring = 0; ring < rings && front.length; ring++) {
    const done = [];
    for (const i of front) {
      if (filled[i]) continue;
      const x = i % n, y = (i / n) | 0;
      const k = [x > 0 ? i - 1 : -1, x < n - 1 ? i + 1 : -1, y > 0 ? i - n : -1, y < n - 1 ? i + n : -1].find((q) => q >= 0 && filled[q] === 1);
      if (k === undefined) continue;
      for (const m of maps) for (let c = 0; c < 4; c++) m[i * 4 + c] = m[k * 4 + c];
      done.push(i);
    }
    const next = new Set();
    for (const i of done) filled[i] = 2;
    for (const i of done) { filled[i] = 1; const x = i % n, y = (i / n) | 0; for (const q of [x > 0 ? i - 1 : -1, x < n - 1 ? i + 1 : -1, y > 0 ? i - n : -1, y < n - 1 ? i + n : -1]) if (q >= 0 && !filled[q]) next.add(q); }
    front = [...next];
  }
}
if (process.argv[2] === "--presets") {
  process.stdout.write(JSON.stringify({ zones: ZONES, controls: CONTROLS, presets: PRESETS }));
  process.exit(0);
}

const CRC = new Int32Array(256).map((_, k) => { let c = k; for (let j = 0; j < 8; j++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; return c; });
const crc = (b) => { let c = ~0; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
const deflate = (b) => new Promise((res, rej) => zlib.deflate(b, { level: 1 }, (e, d) => (e ? rej(e) : res(d))));
function png(file, n, rgba, ch, pick) {
  const row = n * ch + 1, raw = Buffer.alloc(row * n);
  for (let y = 0; y < n; y++) {
    raw[y * row] = 0;
    for (let x = 0; x < n; x++) {
      const s = (y * n + x) * 4, o = y * row + 1 + x * ch;
      if (ch === 3) { raw[o] = rgba[s]; raw[o + 1] = rgba[s + 1]; raw[o + 2] = rgba[s + 2]; } else raw[o] = rgba[s + pick];
    }
  }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(n, 0); ih.writeUInt32BE(n, 4); ih[8] = 8; ih[9] = ch === 3 ? 2 : 0;
  return deflate(raw).then((z) => {
    fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ih), chunk("IDAT", z), chunk("IEND", Buffer.alloc(0))]));
    return file;
  });
}

// A PNG as RGBA bytes (8 or 16 bits; grey, grey+alpha, RGB or RGBA; not interlaced).
function readPNG(buf) {
  let o = 8, w = 0, h = 0, depth = 8, type = 6;
  const idat = [];
  while (o < buf.length) {
    const len = buf.readUInt32BE(o), t = buf.toString("latin1", o + 4, o + 8), d = buf.subarray(o + 8, o + 8 + len);
    if (t === "IHDR") { w = d.readUInt32BE(0); h = d.readUInt32BE(4); depth = d[8]; type = d[9]; if (d[12]) throw new Error("interlaced PNG"); }
    else if (t === "IDAT") idat.push(d);
    else if (t === "IEND") break;
    o += 12 + len;
  }
  const ch = { 0: 1, 2: 3, 4: 2, 6: 4 }[type], bpp = (ch * depth) / 8, stride = w * bpp, raw = zlib.inflateSync(Buffer.concat(idat));
  if (!ch || (depth !== 8 && depth !== 16)) throw new Error("unsupported PNG");
  const px = Buffer.alloc(stride * h), out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, row = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? px[row + x - bpp] : 0, b = y ? px[row - stride + x] : 0, c = x >= bpp && y ? px[row - stride + x - bpp] : 0;
      let v = raw[src + x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      px[row + x] = v & 255;
    }
  }
  const B = depth / 8;
  for (let i = 0; i < w * h; i++) {
    const g = (k) => px[i * bpp + k * B];
    const [r, gg, bb, al] = ch === 1 ? [g(0), g(0), g(0), 255] : ch === 2 ? [g(0), g(0), g(0), g(1)] : ch === 3 ? [g(0), g(1), g(2), 255] : [g(0), g(1), g(2), g(3)];
    out[i * 4] = r; out[i * 4 + 1] = gg; out[i * 4 + 2] = bb; out[i * 4 + 3] = al;
  }
  return { w, h, data: out };
}

// The model: triangles with positions, smooth normals and UVs, one texture set when it has them.
const meshCache = new Map();
function readMesh(file, textureSet) {
  const key = `${file}|${fs.statSync(file).mtimeMs}|${textureSet}`;
  if (meshCache.has(key)) return meshCache.get(key);
  const V = [], T = [], groups = new Map();
  let mtl = "";
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const p = line.trim().split(/\s+/);
    if (p[0] === "v") V.push([+p[1], +p[2], +p[3]]);
    else if (p[0] === "vt") T.push([+p[1], +p[2]]);
    else if (p[0] === "usemtl") mtl = p.slice(1).join(" ");
    else if (p[0] === "f") {
      const c = p.slice(1).map((q) => q.split("/")).map((a) => [+a[0] > 0 ? +a[0] - 1 : V.length + +a[0], a[1] ? (+a[1] > 0 ? +a[1] - 1 : T.length + +a[1]) : -1]);
      if (!groups.has(mtl)) groups.set(mtl, []);
      for (let k = 1; k + 1 < c.length; k++) if (c[0][1] >= 0 && c[k][1] >= 0 && c[k + 1][1] >= 0) groups.get(mtl).push([c[0], c[k], c[k + 1]]);
    }
  }
  const faces = textureSet && groups.has(textureSet) ? groups.get(textureSet) : [...groups.values()].flat();
  // smooth normals over points welded by position (UV seams split them)
  const weld = new Map(), wid = V.map((p) => { const k = p.map((x) => x.toFixed(4)).join(","); if (!weld.has(k)) weld.set(k, weld.size); return weld.get(k); });
  const acc = new Float64Array(weld.size * 3);
  for (const f of faces) {
    const [a, b, c] = f.map((x) => V[x[0]]);
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    for (const x of f) for (let q = 0; q < 3; q++) acc[wid[x[0]] * 3 + q] += n[q];
  }
  const nrm = (w) => { const v = [acc[w * 3], acc[w * 3 + 1], acc[w * 3 + 2]], l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
  const tris = faces.map((f) => f.map(([v, t]) => ({ p: V[v], n: nrm(wid[v]), u: T[t][0], v: T[t][1] })));
  // the whole model's height (all texture sets), for its units
  let lo = Infinity, hi = -Infinity, xl = Infinity, xh = -Infinity;
  for (const p of V) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); xl = Math.min(xl, p[0]); xh = Math.max(xh, p[0]); }
  const out = { tris, height: hi - lo, midX: (xl + xh) / 2 };     // midX: the body's middle, for left and right
  meshCache.set(key, out);
  if (meshCache.size > 2) meshCache.delete(meshCache.keys().next().value);
  return out;
}
// Millimetres per model unit, from the model's height when not given: a character a few units
// tall is in metres, a few hundred in centimetres, else millimetres.
const unitOf = (h) => (h < 5 ? 1000 : h < 400 ? 10 : 1);

const gridCache = new Map();
const maskCache = new Map();
function maskOf(m, n) {
  if (!m || !m.file || !fs.existsSync(m.file)) return null;
  const key = `${m.file}|${fs.statSync(m.file).mtimeMs}|${m.channel ?? 0}|${n}`;
  if (maskCache.has(key)) return maskCache.get(key);
  const P = readPNG(fs.readFileSync(m.file)), ch = m.channel ?? 0, W = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const j = (Math.min(P.h - 1, Math.floor(((y + 0.5) / n) * P.h)) * P.w + Math.min(P.w - 1, Math.floor(((x + 0.5) / n) * P.w))) * 4;
    W[y * n + x] = P.data[j + ch] / 255;
  }
  maskCache.set(key, W);
  if (maskCache.size > 12) maskCache.delete(maskCache.keys().next().value);
  return W;
}

async function bakeOne(S, outDir) {
  const t0 = Date.now(), n = Math.max(256, Math.min(8192, S.size | 0 || 2048));
  const M = readMesh(S.mesh, S.textureSet || "");
  // millimetres per model unit: given, or from the character's height (cm), or guessed from the units
  const unitMM = S.unitMM || (S.heightCM > 0 ? (S.heightCM * 10) / M.height : unitOf(M.height));
  const G = Math.min(1024, n);
  const gk = `${S.mesh}|${S.textureSet}|${G}|${fs.statSync(S.mesh).mtimeMs}`;
  if (!gridCache.has(gk)) { if (gridCache.size > 2) gridCache.clear(); gridCache.set(gk, surfaceGrid(M, G)); }
  const grid = gridCache.get(gk);
  const zones = [];
  for (const z of S.zones || []) {
    if (z.enabled === false) continue;
    const w = maskOf(z.mask, n);
    if (!w) continue;
    const set = PRESETS[z.id] || PRESETS.brows, base = set[z.preset] || Object.values(set)[0];
    const settings = { ...base, ...(S.colour ? { colour: S.colour } : {}), ...(z.settings || {}) };
    let groom = groomOf(z.groom);
    // guide curves (Hair Groom view): written into the groom where they pull
    if (z.guides && fs.existsSync(z.guides)) {
      const guides = JSON.parse(fs.readFileSync(z.guides, "utf8")).guides || [];
      if (guides.length) {
        const R = groom ? groom.R : 1024, gk = `${S.mesh}|${S.textureSet}|${R}|${fs.statSync(S.mesh).mtimeMs}`;
        if (!gridCache.has(gk)) gridCache.set(gk, surfaceGrid(M, R));
        const gr = gridCache.get(gk), cells = [];
        for (let c = 0; c < R * R; c++) {
          if (gr.has[c] !== 1) continue;
          const x = Math.floor((((c % R) + 0.5) / R) * n), y = Math.floor(((Math.floor(c / R) + 0.5) / R) * n);
          if (!(w[y * n + x] > 0.01)) continue;
          cells.push({ k: c, p: [gr.pos[c * 3], gr.pos[c * 3 + 1], gr.pos[c * 3 + 2]], n: [gr.nrm[c * 3], gr.nrm[c * 3 + 1], gr.nrm[c * 3 + 2]] });
        }
        groom = guidesToGroom(groom || emptyGroom(R), guides, cells, unitMM, settings);
      }
    }
    zones.push({ id: z.id, weight: w, groom, settings });
  }
  const r = drawHair(zones, grid, n, unitMM, S.seed ?? 1, { mid: S.midX ?? M.midX });
  if (S.seams !== false) {
    try {
      const SP = seamPortals(S.mesh, n, Math.max(8, Math.round(n / 160)), S.textureSet || "");
      if (SP.pairs.length) seamHair(r, SP);
      // islands and the seam bands hold hair; pad out from them
      const filled = coverage(M.tris, n); for (const i of SP.pairs) filled[i] = 1;
      pad(r, n, filled, 4);
    } catch (e) { process.stderr.write(`seams: ${e && e.stack || e}\n`); }
  }
  const baked = Date.now() - t0;
  fs.mkdirSync(outDir, { recursive: true });
  const at = (m) => path.join(outDir, `T_Hair_${m}.png`);
  const jobs = { BaseColor: png(at("BaseColor"), n, r.alb, 3), Opacity: png(at("Opacity"), n, r.orm, 1, 0), Normal: png(at("Normal"), n, r.nrm, 3),
    Roughness: png(at("Roughness"), n, r.orm, 1, 1), Height: png(at("Height"), n, r.height, 1, 0), Flow: png(at("Flow"), n, r.flow, 3),
    ShadowColor: png(at("ShadowColor"), n, r.shade, 3), Shadow: png(at("Shadow"), n, r.shade, 1, 3) };
  const maps = {};
  for (const [k, p] of Object.entries(jobs)) maps[k] = await p;
  fs.writeFileSync(path.join(outDir, "hair.json"), JSON.stringify({ settings: S, size: n, unitMM, normal: "directx", hairs: r.stats, bakeMs: baked, ms: Date.now() - t0 }, null, 1));
  return { ok: true, maps, unitMM, heightMM: M.height * unitMM, hairs: r.stats, bakeMs: baked, ms: Date.now() - t0 };
}

if (process.argv[2] === "--serve") {
  const rl = (await import("node:readline")).createInterface({ input: process.stdin });
  process.stdout.write(JSON.stringify({ ready: true }) + "\n");
  for await (const line of rl) {
    if (!line.trim()) continue;
    let req = {};
    try {
      req = JSON.parse(line);
      const res = await bakeOne(req.settings, req.out);
      process.stdout.write(JSON.stringify({ id: req.id, ...res }) + "\n");
    } catch (e) {
      process.stdout.write(JSON.stringify({ id: req.id, ok: false, error: String(e && e.stack || e) }) + "\n");
    }
  }
} else if (process.argv[2]) {
  const [, , settingsFile, outDir] = process.argv;
  const res = await bakeOne(JSON.parse(fs.readFileSync(settingsFile, "utf8")), outDir);
  process.stdout.write(JSON.stringify(res));
}
