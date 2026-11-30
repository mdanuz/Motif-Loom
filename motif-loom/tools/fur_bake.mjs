// Bake a Motif Loom fur as tileable PBR maps, from the command line. Used by the Substance
// Painter fur generator (substance_painter_motifloom.py), and handy on its own.
//
//   node fur_bake.mjs --list                   the fur presets and their settings, as JSON
//   node fur_bake.mjs settings.json outdir     bake; prints the written files as JSON
//   node fur_bake.mjs --serve                  stay running: one JSON request per line on stdin,
//                                              {"settings": {...}, "out": dir}, one JSON reply per
//                                              line. Keeps the drawn hairs, so a change of colour
//                                              only recolours them (the Painter fur generator).
//
// settings.json: { preset, size (512..4096), ground: {puff, curl, density, guard, thick,
//   tipWidth, tip, tipColour, angle, sheen}, colours: [coat, markings, pale, second],
//   markings: none | stripes | tiger | spots | rosettes | patches, markScale, seed, matted }
// groom: {dir, T}, a folder holding groom.bin and groom.json from the Fur groom view: the maps
//   then cover the model's own UV layout (not one tile), with T tiles of fur across it, and the
//   hairs lie, grow and thin the way they were groomed. With paint: true, painted.png in that
//   folder (amounts painted in Painter's Fur groom channels) is laid on top; either can be alone.
// Anything left out keeps the preset's value. Maps are written as T_Fur_<Map>.png: BaseColor,
// Normal (DirectX), Roughness, AO, Height, FurLength, plus FurFlow for engine fur shaders.
// zlib compresses on libuv's thread pool: room for all the maps at once.
process.env.UV_THREADPOOL_SIZE ||= "12";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { bake, presetMaterial, MATERIAL_PRESETS, ANIMAL_GROUPS, setPeltParallel, HAIRY } from "../app/material.js";
import { marksFn, decodeGroom, markAngle, followMask } from "../app/furmarks.js";
import { Worker } from "node:worker_threads";
import { seamPortals, seamGroom, seamMask, seamMaps, autoGroom } from "./seams.mjs";
import os from "node:os";

const furPresets = () => Object.fromEntries(Object.entries(MATERIAL_PRESETS)
  .filter(([, p]) => HAIRY.has(p.ground.type))
  .map(([k, p]) => [k, { label: p.label, hint: p.hint, group: p.group || "fur", type: p.ground.type, ground: p.ground,
    palette: p.palette || ["#8a7a68", "#2b231c", "#e6dccd", "#6b5a48"],
    sub: p.sub ? ANIMAL_GROUPS[p.sub] : undefined, markings: p.markings, markScale: p.markScale }]));

if (process.argv[2] === "--list") {
  process.stdout.write(JSON.stringify(furPresets()));
  process.exit(0);
}

// The hairs are drawn on all but two of the CPU's threads: each helper (fur_worker.mjs) draws one
// band of rows into arrays shared with this thread, which waits for them all. MOTIF_THREADS=1
// draws them here, one at a time, as before.
const THREADS = Math.max(1, Math.min(31, +(process.env.MOTIF_THREADS || 0) || os.cpus().length - 2));
let pool = null;
const sharedGroom = new Map();
const shareOf = (a) => { const b = new a.constructor(new SharedArrayBuffer(a.byteLength)); b.set(a); return b; };
const blankOf = (a) => new a.constructor(new SharedArrayBuffer(a.byteLength));
function groomShared(GR) {
  if (!GR) return null;
  let g = sharedGroom.get(GR.key);
  if (!g) {
    g = { S: GR.S, T: GR.T, key: GR.key };
    for (const k of ["dx", "dy", "w", "len", "dens", "clump", "lift", "cover"]) g[k] = shareOf(GR[k]);
    sharedGroom.clear(); sharedGroom.set(GR.key, g);
  }
  return g;
}
if (THREADS > 1) setPeltParallel(({ mat, n, s, F, Z, labels }) => {
  if (!pool) pool = Array.from({ length: THREADS }, () => { const w = new Worker(new URL("./fur_worker.mjs", import.meta.url)); w.unref(); return w; });
  const SF = {};
  for (const [k, a] of Object.entries(F)) if (k !== "h" && a && a.length === n * n) SF[k] = blankOf(a);
  const SZ = blankOf(Z), SL = shareOf(labels), done = new Int32Array(new SharedArrayBuffer(8));
  const { groom, furColour, ...rest } = mat;
  const m2 = { ...rest, groom: groomShared(groom) };
  const K = pool.length;
  pool.forEach((w, k) => w.postMessage({ mat: m2, n, s, F: SF, Z: SZ, labels: SL, y0: Math.round((k * n) / K), y1: Math.round(((k + 1) * n) / K), done }));
  for (;;) {
    const c = Atomics.load(done, 0);
    if (c >= K) break;
    if (Atomics.wait(done, 0, c, 300000) === "timed-out") return false;
  }
  if (Atomics.load(done, 1)) return false;
  for (const [k, a] of Object.entries(SF)) F[k].set(a);
  Z.set(SZ);
  return true;
});

const masks = new Map();
function maskOf(S, n, T = 1, GR = null) {
  const follow = false;   // markings lie as Painter tiles them (following the hair was removed)
  // Markings painted in the groom view (not when the fur takes your own painted colours).
  const paint = GR && GR.marks && !(S.groom && S.groom.below) ? GR.marks : null;
  const key = `${S.markings}|${S.markScale ?? 3}|${S.seed ?? 1}|${markAngle(S)}|${n}|${T}|${follow || paint ? GR.key : ""}`;
  if (masks.has(key)) return [masks.get(key), key];
  const keep = (mask) => {
    if (paint) addPainted(mask, n, paint);
    masks.set(key, mask);
    if (masks.size > 6) masks.delete(masks.keys().next().value);
    return [mask, key];
  };
  if (follow) return keep(followMask(S, GR.su, GR.sv, GR.S, n));
  const mask = new Uint8ClampedArray(n * n * 4), f = marksFn(S);
  if (f) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const m = f((((x + 0.5) / n) * T) % 1, (((y + 0.5) / n) * T) % 1), i = (y * n + x) * 4;
    mask[i] = m[0] * 255; mask[i + 1] = m[1] * 255; mask[i + 2] = m[2] * 255; mask[i + 3] = 255;
  } else for (let i = 3; i < mask.length; i += 4) mask[i] = 255;
  return keep(mask);
}
// Painted markings (an RGBA image over the UV layout: R ink added, G made markings cleared,
// B pale added) on top of the made ones, sampled bilinearly. Ink shows over pale.
function addPainted(mask, n, P) {
  const at = (x, y, c) => P.data[(y * P.w + x) * 4 + c] / 255;
  for (let y = 0; y < n; y++) {
    const fy = Math.max(0, ((y + 0.5) / n) * P.h - 0.5), y0 = Math.min(P.h - 1, Math.floor(fy)), y1 = Math.min(P.h - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < n; x++) {
      const fx = Math.max(0, ((x + 0.5) / n) * P.w - 0.5), x0 = Math.min(P.w - 1, Math.floor(fx)), x1 = Math.min(P.w - 1, x0 + 1), tx = fx - x0;
      const s = (c) => (at(x0, y0, c) * (1 - tx) + at(x1, y0, c) * tx) * (1 - ty) + (at(x0, y1, c) * (1 - tx) + at(x1, y1, c) * tx) * ty;
      const ink = s(0), clr = s(1), pale = s(2);
      if (ink <= 0 && clr <= 0 && pale <= 0) continue;
      const i = (y * n + x) * 4;
      const r = Math.max((mask[i] / 255) * (1 - clr), ink), b = Math.max((mask[i + 2] / 255) * (1 - clr), pale) * (1 - r);
      mask[i] = r * 255; mask[i + 1] = (mask[i + 1] / 255) * (1 - clr) * 255; mask[i + 2] = b * 255;
    }
  }
}

// PNG writing (8-bit RGB or grey), no dependencies. Fast compression: speed matters more here.
const CRC = new Int32Array(256).map((_, k) => { let c = k; for (let j = 0; j < 8; j++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; return c; });
const crc = (b) => { let c = ~0; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
// Each map is compressed on its own thread (zlib's async deflate), all at once; writes resolve
// to the file name.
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

const hairCache = { key: "", store: new Map(), max: 4 };
let groomLoaded = null;
// A PNG as RGBA bytes (8 or 16 bits; grey, grey+alpha, RGB or RGBA; not interlaced): the
// groom amounts painted in Painter arrive as one.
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
// The groom: groom.bin from the browser view (direction and all), and/or painted.png from
// Painter (R length, 50% grey = as made; G density, white = full; B clump) with
// painted_fluff.png (fluff), laid on top: length and density multiply, clump and fluff add.
function groomOf(G) {
  if (!G || !G.dir) return null;
  const bin = path.join(G.dir, "groom.bin"), pn = path.join(G.dir, "painted.png");
  const hasBin = fs.existsSync(bin), hasPaint = G.paint && fs.existsSync(pn);
  const hasColour = (G.paint || G.below) && fs.existsSync(path.join(G.dir, "painted_colour.png"));
  const mesh = path.join(G.dir, "mesh.obj"), hasMesh = fs.existsSync(mesh);
  // auto: no groom yet, the coat combed over the model from its mesh (seamless on it).
  if (!hasBin && !hasPaint && !hasColour && !(G.auto && hasMesh)) return null;
  let meta = { S: 512, T: 4 };
  try { meta = JSON.parse(fs.readFileSync(path.join(G.dir, "groom.json"), "utf8")); } catch { /* painted only */ }
  const T = Math.max(1, Math.min(16, +G.T || meta.T || 4));
  const pf = path.join(G.dir, "painted_fluff.png"), hasFluff = hasPaint && fs.existsSync(pf);
  const gj = path.join(G.dir, "groom.json");
  const key = `${G.dir}|${hasMesh ? fs.statSync(mesh).mtimeMs : 0}|${hasBin ? fs.statSync(bin).mtimeMs : 0}|${fs.existsSync(gj) ? fs.statSync(gj).mtimeMs : 0}|${hasPaint ? fs.statSync(pn).mtimeMs : 0}|${hasFluff ? fs.statSync(pf).mtimeMs : 0}|${T}`;
  if (groomLoaded?.key === key) return groomLoaded;
  let bytes;
  if (hasBin) bytes = fs.readFileSync(bin);
  else {
    meta.S = 512;
    bytes = new Uint8Array(meta.S * meta.S * 8);
    for (let i = 0; i < meta.S * meta.S; i++) { bytes[i * 8 + 3] = 128; bytes[i * 8 + 4] = 255; bytes[i * 8 + 7] = 255; }
  }
  const GR = decodeGroom(bytes, meta.S, T, key);
  if (!hasBin && hasMesh) {
    // Not combed in the groom view: comb the coat over the model, so it lies the same way on both
    // sides of every UV seam (a flat comb turns with each UV island).
    try {
      const A = autoGroom(mesh, meta.S, G.textureSet || "");
      for (const k of ["dx", "dy", "w", "cover"]) GR[k].set(A[k]);
    } catch (e) { process.stderr.write(`auto groom: ${e && e.stack || e}
`); }
  }
  if (hasBin && meta.marks) {
    try { GR.marks = readPNG(Buffer.from(meta.marks, "base64")); } catch { /* unreadable: no painted marks */ }
  }
  if (hasBin && meta.stripes) {
    // Stripe coordinates from the groom view (su, then sv, float32, NaN off the model).
    const b = Buffer.from(meta.stripes, "base64"), NN = GR.S * GR.S;
    if (b.length === NN * 8) {
      const f = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
      GR.su = f.subarray(0, NN); GR.sv = f.subarray(NN);
    }
  }
  if (hasPaint) {
    const P = readPNG(fs.readFileSync(pn)), F = hasFluff ? readPNG(fs.readFileSync(pf)) : null, S0 = GR.S;
    for (let y = 0; y < S0; y++) for (let x = 0; x < S0; x++) {
      const i = y * S0 + x, j = (Math.min(P.h - 1, Math.floor(((y + 0.5) / S0) * P.h)) * P.w + Math.min(P.w - 1, Math.floor(((x + 0.5) / S0) * P.w))) * 4;
      GR.len[i] = Math.min(2, GR.len[i] * 2 * (P.data[j] / 255));
      GR.dens[i] *= P.data[j + 1] / 255;
      GR.clump[i] = Math.min(1, GR.clump[i] + P.data[j + 2] / 255);
      if (F) {
        const k = (Math.min(F.h - 1, Math.floor(((y + 0.5) / S0) * F.h)) * F.w + Math.min(F.w - 1, Math.floor(((x + 0.5) / S0) * F.w))) * 4;
        GR.lift[i] = Math.min(1, GR.lift[i] + F.data[k] / 255);
      }
    }
  }
  return (groomLoaded = GR);
}
// The groom with the seams' bands filled in, kept while the groom and the map size stay.
let seamGroomLoaded = null;
function seamGroomOf(GR, SP) {
  const key = `${GR.key}|seams${SP.n}|${SP.W}`;
  if (seamGroomLoaded?.key === key) return seamGroomLoaded;
  const G = seamGroom(GR, SP);
  G.key = key;
  return (seamGroomLoaded = G);
}
// Fur colours painted in Painter (painted_colour.png, RGB): each hair takes the colour at its root.
// Kept apart from the groom, so changing only colours recolours the drawn hairs instead of
// drawing them again.
let colourLoaded = null;
function colourOf(G) {
  if (!G || !G.dir || !(G.paint || G.below)) return null;
  const pc = path.join(G.dir, "painted_colour.png");
  if (!fs.existsSync(pc)) return null;
  const key = `${pc}|${fs.statSync(pc).mtimeMs}`;
  if (colourLoaded?.key === key) return colourLoaded;
  const P = readPNG(fs.readFileSync(pc)), S0 = 512, rgb = new Float32Array(S0 * S0 * 3);
  for (let y = 0; y < S0; y++) for (let x = 0; x < S0; x++) {
    const j = (Math.min(P.h - 1, Math.floor(((y + 0.5) / S0) * P.h)) * P.w + Math.min(P.w - 1, Math.floor(((x + 0.5) / S0) * P.w))) * 4, i = (y * S0 + x) * 3;
    rgb[i] = P.data[j] / 255; rgb[i + 1] = P.data[j + 1] / 255; rgb[i + 2] = P.data[j + 2] / 255;
  }
  return (colourLoaded = { key, S: S0, rgb });
}

async function bakeOne(S, outDir, full) {
  const t0 = Date.now(), presets = furPresets();
  const P = presets[S.preset] ? S.preset : "fur";
  const n = Math.max(256, Math.min(4096, S.size | 0 || 2048));
  const mat = presetMaterial(P);
  for (const [k, v] of Object.entries(S.ground || {})) if (v !== null && v !== undefined) mat.ground[k] = v;
  if (S.type && HAIRY.has(S.type)) mat.ground.type = S.type;
  mat.wear = { seed: S.seed ?? 1, matted: S.matted ?? 0 };
  if (S.quick) mat.quick = true;
  let GR = groomOf(S.groom);
  // Seams: from the groom's mesh, the band outside each UV island is the surface across the seam,
  // so hairs grow over the cut and are carried home (tools/seams.mjs). seams: false turns it off.
  let SP = null;
  const obj = GR && S.seams !== false && S.groom.dir ? path.join(S.groom.dir, "mesh.obj") : null;
  if (obj && fs.existsSync(obj)) {
    try {
      const Lg = (0.015 + 0.13 * (mat.ground.puff ?? 0.6)) / GR.T;
      SP = seamPortals(obj, n, Math.max(6, Math.min(n / 10, Math.ceil(1.3 * Lg * n) + 4)), S.groom.textureSet || "");
      if (!SP.pairs.length) SP = null;
      else GR = seamGroomOf(GR, SP);
    } catch (e) { SP = null; process.stderr.write(`seams: ${e && e.stack || e}
`); }
  }
  if (GR) { mat.groom = GR; mat.strokes = []; }
  const FC = GR ? colourOf(S.groom) : null;
  if (FC) mat.furColour = FC;
  const pal = (S.colours && S.colours.length ? S.colours : presets[P].palette).slice(0, 4);
  while (pal.length < 4) pal.push(pal[0]);
  const [mask, mkey] = maskOf(S, n, GR ? GR.T : 1, GR);
  if (SP) seamMask(mask, SP);
  hairCache.key = mkey + (SP ? "|seams" : "");
  const r = bake([mask], n, pal, mat, { full, furMaps: !S.quick, hairCache });
  if (SP) seamMaps(r, SP);
  const baked = Date.now() - t0;
  fs.mkdirSync(outDir, { recursive: true });
  const out = {}, at = (m) => path.join(outDir, `T_Fur_${m}.png`);
  out.BaseColor = png(at("BaseColor"), n, r.alb, 3);
  out.Normal = png(at("Normal"), n, r.nrm, 3);
  out.AO = png(at("AO"), n, r.orm, 1, 0);
  out.Roughness = png(at("Roughness"), n, r.orm, 1, 1);
  if (r.height) out.Height = png(at("Height"), n, r.height, 1, 0);
  if (r.loft) out.FurLength = png(at("FurLength"), n, r.loft, 1, 0);
  if (r.flow) out.FurFlow = png(at("FurFlow"), n, r.flow, 3);
  if (r.aniso) out.Anisotropy = png(at("Anisotropy"), n, r.aniso, 1, 0);
  if (r.strandId) out.StrandID = png(at("StrandID"), n, r.strandId, 1, 0);
  if (r.rootMap) out.Root = png(at("Root"), n, r.rootMap, 1, 0);
  const names = Object.keys(out), files = await Promise.all(Object.values(out));
  names.forEach((k, i) => { out[k] = files[i]; });
  fs.writeFileSync(path.join(outDir, "fur.json"), JSON.stringify({ preset: P, size: n, settings: S, material: mat, palette: pal,
    normal: "directx", lengthTiles: r.furLen || 0, groomed: !!GR, bakeMs: baked, ms: Date.now() - t0 }, (k, v) => ((k === "groom" && v && v.S) || k === "furColour" ? undefined : v), 1));
  return { ok: true, maps: out, bakeMs: baked, ms: Date.now() - t0 };
}

if (process.argv[2] === "--serve") {
  // One request per line. Replies carry the request's id, so the caller can drop stale ones.
  const rl = (await import("node:readline")).createInterface({ input: process.stdin });
  process.stdout.write(JSON.stringify({ ready: true }) + "\n");
  for await (const line of rl) {
    if (!line.trim()) continue;
    let req = {};
    try {
      req = JSON.parse(line);
      const res = await bakeOne(req.settings, req.out, false);
      process.stdout.write(JSON.stringify({ id: req.id, ...res }) + "\n");
    } catch (e) {
      process.stdout.write(JSON.stringify({ id: req.id, ok: false, error: String(e && e.stack || e) }) + "\n");
    }
  }
} else {
  const [, , settingsFile, outDir] = process.argv;
  const res = await bakeOne(JSON.parse(fs.readFileSync(settingsFile, "utf8")), outDir, true);
  process.stdout.write(JSON.stringify(res));
}
