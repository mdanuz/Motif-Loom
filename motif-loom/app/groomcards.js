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

// The card settings, as made. Every setting the panel shows, and each layer's own (from KINDS).
export const CARD_DEFAULTS = { count: 4000, length: 3, width: 1, lift: 10, seed: 3, segments: 6, follow: 1, droop: 0.45,
  taper: 0.35, twist: 0, messy: 1, lengthVar: 0.4, rootDepth: 0.03, curl: 1, clumping: 1, clearance: 1, budget: 0 };
export const layerDefaults = () => KINDS.map((K) => ({ on: true, share: K.share, L: K.L, W: K.W, lift: K.lift, ao: K.ao }));
// Ready-made card setups: the panel's settings and each layer's (share, length, width, lift).
export const CARD_PRESETS = {
  "As made": {},
  "Short fur": { count: 9000, length: 2, width: 0.8, lift: 18, segments: 3, droop: 0.3, taper: 0.4, messy: 0.8, lengthVar: 0.3,
    layers: [[0.45, 0.7, 1.4, 0.4], [0.3, 1, 1, 1], [0.15, 1.05, 0.8, 1.1], [0.06, 1.1, 0.55, 1.2], [0.04, 1.2, 0.6, 1.6]] },
  "Long fur": { count: 6000, length: 5, width: 1.1, lift: 8, segments: 10, droop: 0.55, taper: 0.45, messy: 1.1, lengthVar: 0.5, twist: 20, clearance: 2.5,
    layers: [[0.28, 0.6, 1.5, 0.3], [0.3, 1, 1.1, 0.9], [0.24, 1.15, 0.85, 1.1], [0.11, 1.2, 0.55, 1.2], [0.07, 1.35, 0.7, 1.8]] },
  Plush: { count: 12000, length: 1.6, width: 0.9, lift: 40, segments: 3, droop: 0.15, taper: 0.25, messy: 0.6, lengthVar: 0.2, curl: 0.5,
    layers: [[0.5, 0.8, 1.4, 0.8], [0.3, 1, 1, 1], [0.12, 1, 0.8, 1], [0.05, 1.05, 0.55, 1], [0.03, 1.1, 0.6, 1.3]] },
  "Game budget": { count: 2500, length: 3, width: 1.4, lift: 12, segments: 3, budget: 20000,
    layers: [[0.4, 0.65, 1.6, 0.35], [0.33, 1, 1.2, 1], [0.2, 1.1, 0.95, 1.2], [0.05, 1.15, 0.6, 1.3], [0.02, 1.3, 0.7, 1.8]] },
};
// A preset as card settings (anything it leaves out is as made).
export function cardPreset(name, keep = {}) {
  const P = CARD_PRESETS[name] || {}, o = { ...CARD_DEFAULTS, show: keep.show, seed: keep.seed ?? CARD_DEFAULTS.seed };
  for (const [k, v] of Object.entries(P)) if (k !== "layers") o[k] = v;
  o.layers = layerDefaults();
  if (P.layers) P.layers.forEach(([share, L, W, lift], k) => Object.assign(o.layers[k], { share, L, W, lift }));
  o.preset = name;
  return o;
}

const mix32 = (h) => { h = Math.imul(h ^ (h >>> 16), 0x7feb352d); h = Math.imul(h ^ (h >>> 15), 0x846ca68b); return (h ^ (h >>> 16)) >>> 0; };
const unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// v turned by angle a about axis k (unit).
const turnAbout = (v, k, a) => {
  const c = Math.cos(a), s = Math.sin(a), kv = cross(k, v), kd = dot(k, v);
  return [0, 1, 2].map((q) => v[q] * c + kv[q] * s + k[q] * kd * (1 - c));
};

// Each card is grown as a record first: its centre line (points from root to tip), the way its
// face spreads (side) and its half width at each point, its tile on the sheet and its colours. The
// groom view picks and reshapes cards from these; the triangles are made from them last.
//
// ctx: surf (pos, tu, tv, has per groom pixel), S, effDir(i), normalAt(i), groom (len, dens, clump,
// lift, cover), amounts (painted amounts or null), furLen (the hair's length on the model),
// colourAt(i); curl, curlSize and clump (the fur's own);
// cardDens, cardLen (the card brushes, 1 as made, per groom pixel); edits: {del: [{k, p}],
// pin: [{id, rec}]}, cards removed or reshaped by hand. opts: CARD_DEFAULTS and layers.
// Returns pos, nrm, uv, col (vertex colour), idx, cards, per layer the number of cards, and recs.
export function buildCards(ctx, opts) {
  const o = { ...CARD_DEFAULTS, ...opts }, layers = o.layers || layerDefaults();
  const { surf, S, effDir, normalAt, groom, amounts, cardDens, cardLen } = ctx, N = S * S;
  const edits = ctx.edits || { del: [], pin: [] };
  // Where cards may grow, weighted by how much skin each groom pixel covers, how long and dense
  // the hair is there, and the card brushes: long hair gets more cards (the outline breaks there).
  const cand = [], wts = [];
  let wsum = 0, tsum = 0, tn = 0;
  const lenAt = (i) => {
    let len = groom.len[i];
    if (amounts) len = Math.min(2, len * 2 * (amounts[i * 4] / 255));
    return len * (cardLen ? cardLen[i] : 1);
  };
  for (let i = 0; i < N; i++) {
    if (!surf.has[i] || !groom.cover[i]) continue;
    const q = i * 3, T = surf.tu, B = surf.tv;
    const cx = T[q + 1] * B[q + 2] - T[q + 2] * B[q + 1], cy = T[q + 2] * B[q] - T[q] * B[q + 2], cz = T[q] * B[q + 1] - T[q + 1] * B[q];
    let dens = groom.dens[i] * (cardDens ? cardDens[i] : 1);
    if (amounts) dens *= amounts[i * 4 + 1] / 255;
    const len = lenAt(i), area = Math.hypot(cx, cy, cz), w = area * dens * (0.3 + len * len);
    if (w <= 0) continue;
    cand.push(i); wsum += w; wts.push(wsum);
    tsum += Math.sqrt(area); tn++;
  }
  const recs = [], counts = layers.map((L) => (L.on === false ? 0 : Math.round(o.count * L.share)));
  // The triangle budget: fewer cards (the same share per layer) once it would be passed.
  const SEG = Math.max(2, Math.min(16, Math.round(o.segments))), want = counts.reduce((a, b) => a + b, 0);
  let cut = false;
  if (o.budget > 0 && want * SEG * 2 > o.budget) {
    const f = o.budget / (want * SEG * 2);
    for (let k = 0; k < counts.length; k++) counts[k] = Math.floor(counts[k] * f);
    cut = true;
  }
  if (cand.length) {
    // Clumps: cards whose roots share a cell of this grid gather toward the cell's own centre,
    // the cell about as wide as the cards are long.
    const uvPer = tn ? tsum / tn : 1, Luv = (ctx.furLen * o.length) / Math.max(1e-9, uvPer);
    const G = Math.max(4, Math.min(400, Math.round(1 / Math.max(1e-4, 0.8 * Luv))));
    const cellCentre = (u, v) => {
      const cx = Math.floor(u * G), cy = Math.floor(v * G), h = mix32(cx * 73856093 ^ cy * 19349663 ^ (o.seed * 83492791));
      const uu = (cx + 0.25 + 0.5 * ((h & 1023) / 1023)) / G, vv = (cy + 0.25 + 0.5 * (((h >>> 10) & 1023) / 1023)) / G;
      const j = Math.min(S - 1, Math.max(0, Math.floor(vv * S))) * S + Math.min(S - 1, Math.max(0, Math.floor(uu * S)));
      return surf.has[j] ? [surf.pos[j * 3], surf.pos[j * 3 + 1], surf.pos[j * 3 + 2]] : null;
    };
    const flowAt = (j, n) => {
      const [ex, ey] = effDir(j), q = j * 3;
      const D = [0, 1, 2].map((a) => surf.tu[q + a] * ex + surf.tv[q + a] * ey), dn = dot(D, n);
      return unit(D.map((a, k) => a - dn * n[k]));
    };
    const pixel = (u, v) => Math.min(S - 1, Math.max(0, Math.floor(v * S))) * S + Math.min(S - 1, Math.max(0, Math.floor(u * S)));
    // A step t (3D, along the surface) at pixel j, as a step on the map.
    const onMap = (j, t) => {
      const q = j * 3, T = [surf.tu[q], surf.tu[q + 1], surf.tu[q + 2]], B = [surf.tv[q], surf.tv[q + 1], surf.tv[q + 2]];
      const a11 = dot(T, T), a22 = dot(B, B), a12 = dot(T, B), b1 = dot(T, t), b2 = dot(B, t), det = a11 * a22 - a12 * a12;
      if (Math.abs(det) < 1e-20) return [0, 0];
      return [(b1 * a22 - b2 * a12) / det, (a11 * b2 - a12 * b1) / det];
    };
    const curlAmt = (ctx.curl ?? 0) * o.curl, waves = Math.max(0.3, Math.min(6, 1.5 / Math.max(0.15, ctx.curlSize ?? 1)));
    const ease = 1 - Math.pow(1 - Math.max(0, Math.min(0.98, o.droop)), 4 / SEG);   // the same droop whatever the segments
    layers.forEach((Ly, kind) => {
      const K = KINDS[kind], fly = K.name === "Flyaways";
      for (let c = 0; c < counts[kind]; c++) {
        // Each card has its own random numbers, so more cards add cards and leave the others be.
        const r = rnd(mix32((o.seed * 2654435761) ^ mix32(kind * 1000003 + c * 7919 + 1)));
        const t0 = r() * wsum;
        let lo = 0, hi = wts.length - 1;
        while (lo < hi) { const m = (lo + hi) >> 1; if (wts[m] < t0) lo = m + 1; else hi = m; }
        const i = cand[lo], q = i * 3;
        const u0 = ((i % S) + r()) / S, v0 = (Math.floor(i / S) + r()) / S;
        const du = u0 - ((i % S) + 0.5) / S, dv = v0 - (Math.floor(i / S) + 0.5) / S;
        const root = [0, 1, 2].map((a) => surf.pos[q + a] + surf.tu[q + a] * du + surf.tv[q + a] * dv);
        const n0 = normalAt(i);
        const lv = Math.max(0, Math.min(1, o.lengthVar));
        const L = ctx.furLen * o.length * lenAt(i) * Ly.L * (1 - lv / 2 + lv * r());
        if (L <= 1e-5) continue;
        let cl = groom.clump[i];
        if (amounts) cl = Math.min(1, cl + amounts[i * 4 + 2] / 255);
        cl = Math.min(1, cl + 0.5 * (ctx.clump ?? 0)) * o.clumping;
        const lift = ((o.lift * Ly.lift + 45 * groom.lift[i]) * Math.PI) / 180 * (0.7 + 0.6 * r()) + (fly ? 0.25 * r() : 0);
        const W = (L / Math.max(0.05, Ly.L)) * o.width * Ly.W * (0.45 + 0.3 * groom.clump[i]) * (0.9 + 0.2 * r());
        // A turn of its own about the skin normal, so cards do not line up like tiles; less in a
        // clump (its cards lie together).
        const turn = (r() - 0.5) * (fly ? 0.9 : 0.35) * o.messy * (1 - 0.6 * cl);
        const tile = K.tiles[Math.floor(r() * K.tiles.length)], flip = r() < 0.5;
        const vary = 0.92 + 0.16 * r(), top = 0.88 + 0.12 * (0.5 + 0.5 * n0[1]);
        const rc = ctx.colourAt ? ctx.colourAt(i).map((x) => x / 0.816) : [1, 1, 1];
        const phase = r() * 6.283, twistA = ((o.twist * Math.PI) / 180) * (r() < 0.5 ? -1 : 1);
        // The clump's pull: toward its cell's centre, along the skin, growing toward the tip.
        let pull = null;
        if (cl > 0.01) {
          const cc = cellCentre(u0, v0);
          if (cc) {
            let d = cc.map((x, a) => x - root[a]);
            const dn = dot(d, n0);
            d = d.map((x, a) => x - dn * n0[a]);
            const l = Math.hypot(...d), m = Math.min(l, 0.5 * L);
            if (l > 1e-9) pull = d.map((x) => (x / l) * m * cl * 0.8);
          }
        }
        const D0 = turnAbout(flowAt(i, n0), n0, turn);
        let dir = unit(D0.map((a, k) => a * Math.cos(lift) + n0[k] * Math.sin(lift)));
        let p = root.map((a, k) => a - n0[k] * L * o.rootDepth);             // root tucked into the skin
        let u = u0, v = v0, j = i, n = n0, Dk = D0;
        const pts = [], sides = [], wid = [], cols = [], tap = Math.min(0.95, o.taper + 0.3 * cl);
        for (let k = 0; k <= SEG; k++) {
          const f = k / SEG;
          // Off the centre line: the curl's wave across the card (it grows in from the root, as hair
          // only curls once it has some length) and the clump's pull.
          const sideK = unit(cross(n, Dk));
          const wave = curlAmt > 0 ? curlAmt * L * 0.09 * Math.min(1, f * 2) * Math.sin(phase + f * waves * 6.283) : 0;
          const off = [0, 1, 2].map((a) => sideK[a] * wave + (pull ? pull[a] * f * f : 0));
          pts.push([p[0] + off[0], p[1] + off[1], p[2] + off[2]]);
          // The card's face: across the hair, turned on its own (Twist) toward the tip.
          let sd = turnAbout(sideK, dir, twistA * f);
          sd = unit(sd.map((a, q2) => a - dot(sd, dir) * dir[q2]));
          // Keep the face on one side all along (else the strip folds into a bow-tie).
          if (sides.length && dot(sd, sides[sides.length - 1]) < 0) sd = sd.map((a) => -a);
          sides.push(sd);
          wid.push(W * (1 - tap * f) * 0.5);
          const sh = Math.min(1, Ly.ao * (0.72 + 0.28 * f) * vary * top);
          cols.push([Math.min(1, rc[0] * sh), Math.min(1, rc[1] * sh), Math.min(1, rc[2] * sh)]);
          if (k === SEG) break;
          // The next point: on along the hair; the hair lies back toward the skin the way the coat
          // runs where it now is (Follow: 0 keeps the root's way all along, as before).
          const step = L / SEG;
          p = p.map((a, q2) => a + dir[q2] * step);
          const t = dir.map((a, q2) => a - dot(dir, n) * n[q2]), m = onMap(j, t.map((x) => x * step));
          const un = u + m[0], vn = v + m[1], jn = pixel(un, vn);
          if (un >= 0 && un < 1 && vn >= 0 && vn < 1 && surf.has[jn]) { u = un; v = vn; j = jn; n = normalAt(j); }
          // Stay above the skin: where the body curves away under a card lying close, the skin
          // would cut through it (wide cards need more room, their edges dip first).
          const fn = (k + 1) / SEG, clear = Math.min(1, fn * 3) * (0.01 * L + 0.12 * W * (1 - tap * fn) * 0.5) * o.clearance;
          const h = dot(p.map((a, q2) => a - surf.pos[j * 3 + q2]), n);
          if (h < clear) p = p.map((a, q2) => a + n[q2] * (clear - h));
          // The coat's way where the card now is. A sudden turn back means the step crossed onto
          // another piece of the layout (or a stacked one): keep the way it had.
          const Df = turnAbout(flowAt(j, n), n, turn);
          if (dot(Df, Dk) > -0.2) Dk = unit(D0.map((a, q2) => a + (Df[q2] - a) * o.follow));
          dir = unit(dir.map((a, q2) => a + (Dk[q2] - a) * (fly ? ease * 0.55 : ease)));
        }
        recs.push({ k: kind, c, root, pts, sides, wid, cols, n: n0, tile, flip });
      }
    });
  }
  // Hand edits: removed cards go, reshaped ones take their place (each matched to the card that
  // now grows nearest where it was, in its layer, so they hold when other settings change).
  const near = (kind, p, tol) => {
    let best = -1, bd = tol * tol;
    recs.forEach((R, x) => {
      if (R.k !== kind || R.gone) return;
      const d = (R.root[0] - p[0]) ** 2 + (R.root[1] - p[1]) ** 2 + (R.root[2] - p[2]) ** 2;
      if (d < bd) { bd = d; best = x; }
    });
    return best;
  };
  const tol = Math.max(1e-5, 0.6 * ctx.furLen * o.length * 0.05);
  for (const d of edits.del || []) { const x = near(d.k, d.p, tol); if (x >= 0) recs[x].gone = true; }
  for (const P of edits.pin || []) {
    const x = near(P.rec.k, P.rec.root, tol);
    if (x >= 0) recs[x].gone = true;
    if (layers[P.rec.k] && layers[P.rec.k].on !== false) recs.push({ ...P.rec, pinned: true, id: P.id });
  }
  const live = recs.filter((R) => !R.gone);
  const out = meshOf(live);
  out.recs = live; out.cut = cut; out.wanted = want;
  return out;
}

// The triangles of the cards (records from buildCards).
export function meshOf(recs) {
  const tw = 1 / TILES, layers = KINDS.map(() => 0);
  let nv = 0, ni = 0;
  for (const R of recs) { nv += R.pts.length * 2; ni += (R.pts.length - 1) * 6; }
  const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), col = new Float32Array(nv * 3), idx = new Uint32Array(ni);
  let v = 0, x = 0;
  for (const R of recs) {
    const base = v, SEG = R.pts.length - 1;
    for (let k = 0; k <= SEG; k++) {
      const f = k / SEG, P = R.pts[k], sd = R.sides[k], w = R.wid[k], C = R.cols[k];
      for (const s of [-1, 1]) {
        pos.set([P[0] + sd[0] * w * s, P[1] + sd[1] * w * s, P[2] + sd[2] * w * s], v * 3);
        nrm.set(R.n, v * 3);
        uv.set([R.tile * tw + (((s < 0) !== R.flip) ? 0.02 : 0.98) * tw, 1 - f * 0.98], v * 2);
        col.set(C, v * 3);
        v++;
      }
    }
    for (let k = 0; k < SEG; k++) { const a = base + k * 2; idx.set([a, a + 1, a + 3, a, a + 3, a + 2], x); x += 6; }
    layers[R.k]++;
  }
  return { pos, nrm, uv, col, idx, cards: recs.length, layers };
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
