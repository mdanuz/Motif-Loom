// Hair cards: the way games give fur and hair real volume and a broken outline. A card is a thin
// strip standing off the skin, textured with a clump of hair on a transparent background. Here
// they are made from the groom: each card grows from the skin the way the hair lies there, as
// long as the hair is there, lifted by Fluff and wider where it is clumped.
//
// Built the way game hair is built (Lashko, Turk, Zatorska, Cecot): one texture sheet holds
// several kinds of clump, dense on the left to sparse on the right, and the cards go on in layers
// that use them in turn: a dense base close to the skin, volume over it, distinct clumps, thin
// clumps, and flyaways that break the outline last. Each layer keeps one width. Besides colour
// and alpha the sheet carries Depth, Root (root to tip), Strand ID and a Normal map, and every card
// carries vertex colours: the fur's colour at its root (so stripes and pale areas carry onto the
// cards; the sheet itself is drawn neutral grey, as game sheets are, to be tinted), darker deep in
// the coat and toward the root, a light top-down gradient and a little variation card to card, so
// the repeats of one sheet do not show.
//
// The groom view shows the cards live; Export writes them as an OBJ (in the model's own
// coordinates, so they sit on it in any app) with its maps, in one zip.

export const TILES = 8;
const AW = 2048, AH = 1024;

// The clump kinds on the sheet (tiles, left to right) and the card layer that uses each:
// strands per tile, tufts the strands gather into, strand length, share of strays, strand width,
// how wide the roots spread across the tile; and for the cards: share of all cards, length, lift
// and width (times the layer's base) and how dark the layer sits in the coat (vertex colour).
export const KINDS = [
  { name: "Base", tiles: [0, 1], strands: [380, 460], tufts: [5, 7], len: [0.55, 0.85], stray: 0.03, width: [1.2, 2.4], spread: 0.92,
    share: 0.34, L: 0.6, lift: 0.35, W: 1.5, ao: 0.55 },
  { name: "Volume", tiles: [2, 3], strands: [200, 260], tufts: [3, 5], len: [0.6, 0.95], stray: 0.06, width: [0.9, 2.2], spread: 0.84,
    share: 0.3, L: 1, lift: 1, W: 1.1, ao: 0.75 },
  { name: "Clumps", tiles: [4, 5], strands: [110, 160], tufts: [2, 3], len: [0.75, 0.98], stray: 0.08, width: [0.8, 1.8], spread: 0.7,
    share: 0.2, L: 1.1, lift: 1.2, W: 0.85, ao: 0.88 },
  { name: "Thin clumps", tiles: [6], strands: [45, 70], tufts: [1, 2], len: [0.8, 0.98], stray: 0.1, width: [0.7, 1.4], spread: 0.45,
    share: 0.09, L: 1.15, lift: 1.3, W: 0.55, ao: 0.95 },
  { name: "Flyaways", tiles: [7], strands: [10, 18], tufts: [0, 0], len: [0.6, 0.98], stray: 1, width: [0.6, 1.1], spread: 0.8,
    share: 0.07, L: 1.3, lift: 1.8, W: 0.7, ao: 1 },
];

const rnd = (seed) => { let s = seed >>> 0 || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9 >>> 0) / 4294967296); };
const hex = (h, f = 1) => { const n = parseInt((h || "#888888").slice(1), 16); return [((n >> 16) & 255) * f, ((n >> 8) & 255) * f, (n & 255) * f]; };
const css = (c, a = 1) => `rgba(${c.map((x) => Math.max(0, Math.min(255, Math.round(x)))).join(",")},${a})`;
const grey = (v) => { const g = Math.max(0, Math.min(255, Math.round(v * 255))); return `rgb(${g},${g},${g})`; };
const canvas = () => Object.assign(document.createElement("canvas"), { width: AW, height: AH });

// The texture sheet. Root at the bottom of each tile, tip at the top. A clump's strands start
// spread across the root and gather into tufts that end at different heights; strays wander off.
// Strands are darker at the root and lighter (then the tip colour) toward the end. Drawn at once
// into colour (with alpha), depth (strays and outer strands nearer the viewer), root (black at
// the root, white at the tip), strand ID (a random grey per strand) and a height used for the
// normal map (each strand rounded across its width).
export function makeAtlas({ coat = "#8a6a4a", tipColour = "#e8dcc6", tip = 0.3, seed = 7 } = {}) {
  const cv = canvas(), dp = canvas(), rt = canvas(), id = canvas(), ht = canvas();
  const x = cv.getContext("2d"), xd = dp.getContext("2d"), xr = rt.getContext("2d"), xi = id.getContext("2d"), xh = ht.getContext("2d");
  x.clearRect(0, 0, AW, AH);
  for (const c of [xd, xr, xi, xh]) { c.fillStyle = "#000"; c.fillRect(0, 0, AW, AH); c.lineCap = "round"; }
  const tw = AW / TILES, C = hex(coat), T = hex(tipColour);
  x.lineCap = "round";
  const pick = (r, [a, b]) => a + (b - a) * r();
  for (const K of KINDS) for (const t of K.tiles) {
    const r = rnd(seed * 97 + t * 13), x0 = t * tw;
    const nSub = K.tufts[1] ? Math.round(pick(r, K.tufts)) : 0, subs = [];
    for (let k = 0; k < nSub; k++) subs.push({ u: 0.5 + (((k + 0.5) / nSub) - 0.5) * K.spread * 0.8 + (r() - 0.5) * 0.1, len: pick(r, K.len), lean: (r() - 0.5) * 0.25 });
    const lean = (r() - 0.5) * 0.15, strands = Math.round(pick(r, K.strands));
    for (let k = 0; k < strands; k++) {
      const stray = !nSub || r() < K.stray, sb = nSub ? subs[Math.floor(r() * nSub)] : null;
      const u0 = 0.5 + (r() - 0.5) * K.spread;                               // root: across the tile
      const ln = (sb ? sb.len : pick(r, K.len)) * (0.75 + 0.3 * r()) * (stray ? 1.05 : 1);
      const ut = stray ? u0 + (r() - 0.5) * (nSub ? 0.5 : 0.7) : sb.u + sb.lean + (r() - 0.5) * 0.05;   // tip: its tuft's
      const wv = (r() - 0.5) * (stray ? (nSub ? 0.12 : 0.2) : 0.04), ph = r() * 6.28, tone = 0.78 + 0.44 * r();
      const width = pick(r, K.width), steps = 36, sid = r(), depth = stray ? 0.7 + 0.3 * r() : 0.25 + 0.5 * r();
      let px = null, py = null;
      for (let j = 0; j <= steps; j++) {
        const f = j / steps, conv = f ** 1.4;
        const u = u0 + (ut - u0) * conv + lean * f * f + wv * Math.sin(ph + f * (nSub ? 6 : 4));
        const X = x0 + Math.max(0.02, Math.min(0.98, u)) * tw, Y = AH * (0.985 - f * ln * 0.97);
        if (px !== null) {
          const shade = (0.42 + 0.7 * f ** 0.8) * tone, tp = tip * Math.max(0, (f - 0.55) / 0.45);
          const c = C.map((v, q) => (v * shade) * (1 - tp) + T[q] * tp), lw = Math.max(0.3, width * (1 - 0.85 * f));
          x.strokeStyle = css(c, (stray ? 0.7 : 0.95) * Math.min(1, 1.25 - f * f));
          x.lineWidth = lw;
          x.beginPath(); x.moveTo(px, py); x.lineTo(X, Y); x.stroke();
          const seg = (ctx, style, w) => { ctx.strokeStyle = style; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(X, Y); ctx.stroke(); };
          seg(xd, grey(depth), lw);
          seg(xr, grey(f), lw);
          seg(xi, grey(sid), lw);
          seg(xh, grey(0.3 + 0.4 * depth), lw * 1.6);           // rounded across: a wide dim pass, then a narrow bright one
          seg(xh, grey(0.5 + 0.5 * depth), lw * 0.7);
        }
        px = X; py = Y;
      }
    }
  }
  // Normal map (tangent space, OpenGL: green up) from the height, Sobel.
  const H = xh.getImageData(0, 0, AW, AH).data, nm = canvas(), xn = nm.getContext("2d"), im = xn.createImageData(AW, AH), o = im.data;
  const h = (X, Y) => H[(Math.min(AH - 1, Math.max(0, Y)) * AW + Math.min(AW - 1, Math.max(0, X))) * 4] / 255;
  for (let Y = 0; Y < AH; Y++) for (let X = 0; X < AW; X++) {
    const gx = (h(X + 1, Y - 1) + 2 * h(X + 1, Y) + h(X + 1, Y + 1)) - (h(X - 1, Y - 1) + 2 * h(X - 1, Y) + h(X - 1, Y + 1));
    const gy = (h(X - 1, Y + 1) + 2 * h(X, Y + 1) + h(X + 1, Y + 1)) - (h(X - 1, Y - 1) + 2 * h(X, Y - 1) + h(X + 1, Y - 1));
    const nx = -gx * 1.5, ny = gy * 1.5, l = Math.hypot(nx, ny, 1), p = (Y * AW + X) * 4;
    o[p] = (nx / l * 0.5 + 0.5) * 255; o[p + 1] = (ny / l * 0.5 + 0.5) * 255; o[p + 2] = (1 / l * 0.5 + 0.5) * 255; o[p + 3] = 255;
  }
  xn.putImageData(im, 0, 0);
  cv.maps = { depth: dp, root: rt, id, normal: nm };
  return cv;
}

// Cards from the groom. ctx gives the groom view's data:
//   surf (pos, tu, tv, has per groom pixel), S, effDir(i), normalAt(i), groom (len, dens, clump,
//   lift, cover), amounts (painted amounts or null), furLen (the hair's length on the model).
// opts: count, length (times the hair), width, lift (degrees), seed.
// Returns pos, nrm, uv, col (vertex colour), idx, cards, and per layer the number of cards.
export function buildCards(ctx, opts) {
  const { surf, S, effDir, normalAt, groom, amounts } = ctx, N = S * S;
  const r = rnd(opts.seed || 3);
  // Where cards may grow, weighted by how much skin each groom pixel covers and how long and
  // dense the hair is there: long hair gets more cards (that is where the outline breaks).
  const cand = [], wts = [];
  let wsum = 0;
  for (let i = 0; i < N; i++) {
    if (!surf.has[i] || !groom.cover[i]) continue;
    const o = i * 3, T = surf.tu, B = surf.tv;
    const cx = T[o + 1] * B[o + 2] - T[o + 2] * B[o + 1], cy = T[o + 2] * B[o] - T[o] * B[o + 2], cz = T[o] * B[o + 1] - T[o + 1] * B[o];
    let len = groom.len[i], dens = groom.dens[i];
    if (amounts) { len = Math.min(2, len * 2 * (amounts[i * 4] / 255)); dens *= amounts[i * 4 + 1] / 255; }
    const w = Math.hypot(cx, cy, cz) * dens * (0.3 + len * len);
    if (w <= 0) continue;
    cand.push(i); wsum += w; wts.push(wsum);
  }
  const pos = [], nrm = [], uv = [], col = [], idx = [], layers = KINDS.map(() => 0);
  if (!cand.length) return { pos: new Float32Array(0), nrm: new Float32Array(0), uv: new Float32Array(0), col: new Float32Array(0), idx: new Uint32Array(0), cards: 0, layers };
  const SEG = 4, tw = 1 / TILES, unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((a) => a / l); };
  // Layers in order, base first (so the dense cards sit under the rest when drawn in order).
  const counts = KINDS.map((K) => Math.round(opts.count * K.share));
  let cards = 0;
  KINDS.forEach((K, kind) => {
    for (let c = 0; c < counts[kind]; c++) {
      // Pick a root (binary search on the running weights), at a random spot inside its pixel.
      const t0 = r() * wsum;
      let lo = 0, hi = wts.length - 1;
      while (lo < hi) { const m = (lo + hi) >> 1; if (wts[m] < t0) lo = m + 1; else hi = m; }
      const i = cand[lo], o = i * 3;
      const du = (r() - 0.5) / S, dv = (r() - 0.5) / S;
      const root = [0, 1, 2].map((q) => surf.pos[o + q] + surf.tu[o + q] * du + surf.tv[o + q] * dv);
      const n = normalAt(i), [ex, ey] = effDir(i);
      let D = unit([0, 1, 2].map((q) => surf.tu[o + q] * ex + surf.tv[o + q] * ey));
      const dn = D[0] * n[0] + D[1] * n[1] + D[2] * n[2];
      D = unit(D.map((a, q) => a - dn * n[q]));
      let len = groom.len[i];
      if (amounts) len = Math.min(2, len * 2 * (amounts[o / 3 * 4] / 255));
      const L = ctx.furLen * opts.length * len * K.L * (0.8 + 0.4 * r());
      if (L <= 1e-5) continue;
      const fly = K.name === "Flyaways";
      const lift = ((opts.lift * K.lift + 45 * groom.lift[i]) * Math.PI) / 180 * (0.7 + 0.6 * r()) + (fly ? 0.25 * r() : 0);
      // One width per layer (a little variation only), as the clumps on its tiles are drawn.
      const W = (L / K.L) * opts.width * K.W * (0.45 + 0.3 * groom.clump[i]) * (0.9 + 0.2 * r());
      const side = unit([n[1] * D[2] - n[2] * D[1], n[2] * D[0] - n[0] * D[2], n[0] * D[1] - n[1] * D[0]]);
      // A turn of its own about the skin normal, so cards do not line up like tiles (flyaways more).
      const turn = (r() - 0.5) * (fly ? 0.9 : 0.35), ct = Math.cos(turn), st = Math.sin(turn);
      const D2 = D.map((a, q) => a * ct + side[q] * st), S2 = side.map((a, q) => a * ct - D[q] * st);
      // The strip: rises off the skin at the lift angle, then lies back toward the skin.
      let dir = unit(D2.map((a, q) => a * Math.cos(lift) + n[q] * Math.sin(lift)));
      let p = root.map((a, q) => a - n[q] * L * 0.03);              // root tucked into the skin
      const tile = K.tiles[Math.floor(r() * K.tiles.length)], flip = r() < 0.5, base = pos.length / 3;
      // Vertex colour: the layer's depth in the coat, darker toward the root, lighter on top
      // (normal facing up), and a little brightness variation card to card.
      const vary = 0.92 + 0.16 * r(), top = 0.88 + 0.12 * (0.5 + 0.5 * n[1]);
      // The fur's colour at the root (stripes, pale areas, painted colour), over the neutral sheet.
      const rc = ctx.colourAt ? ctx.colourAt(i).map((x) => x / 0.816) : [1, 1, 1];
      for (let k = 0; k <= SEG; k++) {
        const f = k / SEG, w = W * (1 - 0.35 * f) * 0.5, v = Math.min(1, K.ao * (0.72 + 0.28 * f) * vary * top);
        for (const s of [-1, 1]) {
          pos.push(p[0] + S2[0] * w * s, p[1] + S2[1] * w * s, p[2] + S2[2] * w * s);
          nrm.push(n[0], n[1], n[2]);
          uv.push(tile * tw + (((s < 0) !== flip) ? 0.02 : 0.98) * tw, 1 - f * 0.98);
          col.push(Math.min(1, rc[0] * v), Math.min(1, rc[1] * v), Math.min(1, rc[2] * v));
        }
        dir = unit(dir.map((a, q) => a + (D2[q] - a) * (fly ? 0.25 : 0.45)));
        p = p.map((a, q) => a + dir[q] * (L / SEG));
      }
      for (let k = 0; k < SEG; k++) {
        const a = base + k * 2;
        idx.push(a, a + 1, a + 3, a, a + 3, a + 2);
      }
      cards++; layers[kind]++;
    }
  });
  return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), uv: new Float32Array(uv), col: new Float32Array(col), idx: new Uint32Array(idx), cards, layers };
}

// ---- Export: OBJ + MTL + texture sheet in one zip -------------------------------------------

const crcTable = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = crcTable[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
// A zip with the files stored as they are (no compression): every app can open it.
function zip(files) {
  const enc = new TextEncoder(), parts = [], dir = [];
  let off = 0;
  for (const [name, data] of files) {
    const nb = enc.encode(name), crc = crc32(data), h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint32(14, crc, true);
    h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nb.length, true);
    parts.push(new Uint8Array(h.buffer), nb, data);
    const d = new DataView(new ArrayBuffer(46));
    d.setUint32(0, 0x02014b50, true); d.setUint16(4, 20, true); d.setUint16(6, 20, true); d.setUint32(16, crc, true);
    d.setUint32(20, data.length, true); d.setUint32(24, data.length, true); d.setUint16(28, nb.length, true); d.setUint32(42, off, true);
    dir.push(new Uint8Array(d.buffer), nb);
    off += 30 + nb.length + data.length;
  }
  const size = dir.reduce((s, a) => s + a.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
  e.setUint32(12, size, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...dir, new Uint8Array(e.buffer)], { type: "application/zip" });
}

// cards in the groom view's space (model centred and scaled to a unit sphere); centre and radius
// put them back where the model is in its own file. Vertex colours go on the v lines (x y z r g b),
// which Blender, Maya, 3ds Max, ZBrush and Marmoset read.
export async function exportCards(cards, atlas, { centre, radius, name = "fur_cards" }) {
  const L = [`# Motif Loom hair cards: ${cards.cards} cards (${KINDS.map((K, k) => `${K.name} ${cards.layers ? cards.layers[k] : "?"}`).join(", ")})`, `mtllib ${name}.mtl`, `o ${name}`];
  const P = cards.pos, Nn = cards.nrm, U = cards.uv, Cc = cards.col, n = P.length / 3;
  for (let v = 0; v < n; v++) {
    const c = Cc ? ` ${Cc[v * 3].toFixed(3)} ${Cc[v * 3 + 1].toFixed(3)} ${Cc[v * 3 + 2].toFixed(3)}` : "";
    L.push(`v ${(P[v * 3] * radius + centre[0]).toFixed(5)} ${(P[v * 3 + 1] * radius + centre[1]).toFixed(5)} ${(P[v * 3 + 2] * radius + centre[2]).toFixed(5)}${c}`);
  }
  for (let v = 0; v < n; v++) L.push(`vt ${U[v * 2].toFixed(5)} ${(1 - U[v * 2 + 1]).toFixed(5)}`);
  for (let v = 0; v < n; v++) L.push(`vn ${Nn[v * 3].toFixed(4)} ${Nn[v * 3 + 1].toFixed(4)} ${Nn[v * 3 + 2].toFixed(4)}`);
  L.push(`usemtl ${name}`);
  const I = cards.idx;
  for (let k = 0; k < I.length; k += 3) { const a = I[k] + 1, b = I[k + 1] + 1, c = I[k + 2] + 1; L.push(`f ${a}/${a}/${a} ${b}/${b}/${b} ${c}/${c}/${c}`); }
  const mtl = [`newmtl ${name}`, "Kd 1 1 1", "Ka 0 0 0", "Ks 0.05 0.05 0.05", "Ns 20", "d 1", "illum 2",
    `map_Kd ${name}_color.png`, `map_d ${name}_color.png`, `norm ${name}_normal.png`, `map_Bump ${name}_normal.png`].join("\n");
  const png = async (cv) => new Uint8Array(await (await new Promise((res) => cv.toBlob(res, "image/png"))).arrayBuffer());
  const M = atlas.maps || {}, files = [];
  const enc = new TextEncoder();
  files.push([`${name}.obj`, enc.encode(L.join("\n") + "\n")], [`${name}.mtl`, enc.encode(mtl + "\n")], [`${name}_color.png`, await png(atlas)]);
  for (const k of ["depth", "root", "id", "normal"]) if (M[k]) files.push([`${name}_${k}.png`, await png(M[k])]);
  const sheet = KINDS.map((K) => `  tiles ${K.tiles.join(" and ")} (of 8, left to right): ${K.name}`).join("\n");
  files.push(["README.txt", enc.encode(`Motif Loom hair cards (${cards.cards} cards).

${name}.obj sits on the model in its own coordinates. Each card's root is at the bottom of its
tile, its tip at the top, and the cards come in layers, densest first:
${KINDS.map((K, k) => `  ${K.name}: ${cards.layers ? cards.layers[k] : "?"} cards`).join("\n")}

The texture sheet, dense on the left to sparse on the right:
${sheet}

Maps (2048 x 1024):
  ${name}_color.png   Base Color, with the hair's alpha (opacity: alpha test / masked about 0.4,
                      or dithered). Two-sided.
  ${name}_normal.png  Normal map, tangent space, OpenGL (green up); flip green for DirectX.
  ${name}_depth.png   Depth: white nearer the viewer (pixel depth offset, or to sort and shade).
  ${name}_root.png    Root: black at the root, white at the tip (root-to-tip colour and shine).
  ${name}_id.png      Strand ID: a random grey per strand (colour variation strand to strand).

The sheet is neutral grey: the colour is in the vertex colours (on the OBJ's v lines), which carry
the fur's colour at each card's root (stripes, pale areas, painted colour), darker for cards deep in
the coat and toward each root, lighter on top, with a little variation card to card. Multiply them
into Base Color: that colours the cards and hides the repeats of the one sheet.

Under the cards, keep the model's own fur textures from Painter: they are the "hair cap" that
fills the skin between cards.
`)]);
  return zip(files);
}
