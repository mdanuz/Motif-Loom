// PNG reading and writing, no dependencies (shared by fur_bake.mjs and fur_realistic.mjs).
import fs from "node:fs";
import zlib from "node:zlib";

// PNG writing (8-bit RGB or grey), no dependencies. Fast compression: speed matters more here.
const CRC = new Int32Array(256).map((_, k) => { let c = k; for (let j = 0; j < 8; j++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; return c; });
const crc = (b) => { let c = ~0; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
// Each map is compressed on its own thread (zlib's async deflate), all at once; writes resolve
// to the file name.
const deflate = (b) => new Promise((res, rej) => zlib.deflate(b, { level: 1 }, (e, d) => (e ? rej(e) : res(d))));
export function png(file, n, rgba, ch, pick) {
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

// A PNG as RGBA bytes (8 or 16 bits; grey, grey+alpha, RGB or RGBA; not interlaced): the
// groom amounts painted in Painter arrive as one.
export function readPNG(buf) {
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
