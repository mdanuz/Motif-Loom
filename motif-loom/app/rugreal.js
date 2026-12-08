// Rug realism: what makes a woven rug read as woven rather than printed. Shared by the Studio
// (the flat view) and the material worker (the Lit and 3D maps, and exports).
//
// - Knot grid: the design snapped to one colour per knot at the job card's knots per square inch,
//   so curves step as they do on a real rug (coarse on a village rug, fine on silk), with a little
//   bleed where a knot takes its neighbour's colour.
// - Hand-made shape: sides not quite straight, one end a touch wider, borders that wander.
// - Abrash: each dye lot a shade apart, in bands across the rug as the weaver worked along it.
// - Knot shading: every knot a hair lighter or darker than the next.
// - Age: the pile worn down where people walk until the foundation threads show, colours faded at
//   the tips, and dark brown and black worn lowest (old iron-mordant dyes eat the wool).
// - Pile direction: the pile leans towards one end, so the rug is lighter seen from one end and
//   deeper from the other, and the sheen runs along its length.
//
// Positions are in the texture's own pixels; geometry comes in as fractions of the texture.

export const REAL_DEFAULTS = { on: true, knots: true, bleed: 0.25, handmade: 0.35, abrash: 0.4, jitter: 0.5, age: 0, corrode: 0.6, pile: 0.5, seed: 7,
  floor: true, wave: 0.4, curl: 0.3 };
export const realOf = (rug) => ({ ...REAL_DEFAULTS, ...(rug?.real || {}) });

const fract = (x) => x - Math.floor(x);
const hash = (a, b = 0, c = 0) => fract(Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453);
// Smooth 1D value noise, -1..1.
function noise1(x, seed) {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return (hash(i, seed) * (1 - u) + hash(i + 1, seed) * u) * 2 - 1;
}
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

// The knot grid over the rug's body: cols x rows cells from x0, y0 (pixels).
export function knotGrid(n, geom, kpsi, tileCm) {
  const per = Math.sqrt(kpsi || 100);
  const x0 = (geom.cx - geom.bx) * n, y0 = (geom.cy - geom.by) * n, w = 2 * geom.bx * n, h = 2 * geom.by * n;
  const cols = Math.max(4, Math.round(((2 * geom.bx * tileCm) / 2.54) * per)), rows = Math.max(4, Math.round(((2 * geom.by * tileCm) / 2.54) * per));
  return { x0, y0, w, h, cols, rows, cw: w / cols, ch: h / rows };
}

// Snap an RGBA image to the knot grid, in place: each knot takes the colour at its middle, or now
// and then a neighbour's where two colours meet (bleed). Cells smaller than a pixel are left alone.
export function knotify(d, n, grid, real) {
  const { x0, y0, cols, rows, cw, ch } = grid;
  if (cw < 1.15 && ch < 1.15) return;
  const src = new Uint8ClampedArray(d);
  const sample = (c, r) => {
    const x = Math.min(n - 1, Math.max(0, Math.floor(x0 + (c + 0.5) * cw))), y = Math.min(n - 1, Math.max(0, Math.floor(y0 + (r + 0.5) * ch)));
    return (y * n + x) * 4;
  };
  const p = (real.bleed || 0) * 0.45;
  for (let r = 0; r < rows; r++) {
    const ya = Math.max(0, Math.floor(y0 + r * ch)), yb = Math.min(n, Math.floor(y0 + (r + 1) * ch));
    for (let c = 0; c < cols; c++) {
      let s = sample(c, r);
      if (p > 0) {
        const h = hash(c, r, real.seed);
        if (h < p) {
          const k = Math.floor(hash(r, c, real.seed + 3) * 4), dc = [1, -1, 0, 0][k], dr = [0, 0, 1, -1][k];
          const cc = c + dc, rr = r + dr;
          if (cc >= 0 && rr >= 0 && cc < cols && rr < rows) {
            const q = sample(cc, rr);
            if (src[q + 3] > 127 && (src[q] !== src[s] || src[q + 1] !== src[s + 1] || src[q + 2] !== src[s + 2])) s = q;
          }
        }
      }
      const xa = Math.max(0, Math.floor(x0 + c * cw)), xb = Math.min(n, Math.floor(x0 + (c + 1) * cw));
      const R = src[s], G = src[s + 1], B = src[s + 2], A = src[s + 3];
      for (let y = ya; y < yb; y++) for (let x = xa; x < xb; x++) {
        const o = (y * n + x) * 4;
        d[o] = R; d[o + 1] = G; d[o + 2] = B; d[o + 3] = A;
      }
    }
  }
}

// Where the hand-made shape moves a point of the rug, for the 3D model, so the model's outline is
// the drawn rug's own and not a perfect rectangle or circle under it. In the body's own units:
// (u, v) is -1..1 across the body (u along x, v along y, rows down), and so is the result. Null
// when the shape is left square. The same displacement as handmade() below, run forwards.
export function warpOf(geom, real) {
  const h = real?.handmade || 0;
  if (h <= 0) return null;
  const s = real.seed;
  if (!geom.rect) {
    return (u, v) => {
      const a = Math.atan2(v, u), k = 1 + h * (0.028 * noise1(((a + Math.PI) / (2 * Math.PI)) * 7, s + 4) + 0.01 * Math.cos(2 * a + s));
      return [u * k, v * k];
    };
  }
  const W = (u) => 1 + h * (0.035 * u + 0.03 * noise1(u * 2.3 + 1, s + 1));
  const Bd = (u) => h * (0.03 * noise1(u * 1.4, s + 2) + 0.012 * noise1(u * 6, s + 5));
  const Sx = (v) => h * (0.012 * noise1(v * 1.7, s + 3) + 0.006 * v);
  return (u, v) => {
    // handmade() looks each moved point up backwards; forwards, two rounds settle it.
    let ud = u, vd = v;
    for (let i = 0; i < 2; i++) { vd = Bd(ud) + W(ud) * v; ud = u + Sx(vd); }
    return [ud, vd];
  };
}

// Hand-made shape: every pixel pulled from a gently displaced place, nearest pixel (so masks stay
// clean). The long sides wave a little, one end comes out a touch wider, and the whole thing
// is a hair crooked; a round rug is not quite round.
export function handmade(d, n, geom, real) {
  const h = real.handmade || 0;
  if (h <= 0) return;
  const src = new Uint8ClampedArray(d), s = real.seed;
  const cx = geom.cx * n, cy = geom.cy * n, bx = geom.bx * n, by = geom.by * n;
  // Per column and per row (rectangle), or per angle (round): the displacement varies slowly.
  const W = new Float32Array(n), Bd = new Float32Array(n), Sx = new Float32Array(n), A = 2048, K = new Float32Array(A + 1);
  if (geom.rect) {
    for (let x = 0; x < n; x++) {
      const u = (x - cx) / bx;
      W[x] = 1 + h * (0.035 * u + 0.03 * noise1(u * 2.3 + 1, s + 1));                 // one end wider, sides waving
      Bd[x] = h * by * (0.03 * noise1(u * 1.4, s + 2) + 0.012 * noise1(u * 6, s + 5)); // crooked, borders wander
    }
    for (let y = 0; y < n; y++) { const v = (y - cy) / by; Sx[y] = h * bx * (0.012 * noise1(v * 1.7, s + 3) + 0.006 * v); } // ends not square
  } else {
    for (let i = 0; i <= A; i++) { const a = (i / A) * 2 * Math.PI - Math.PI; K[i] = 1 + h * (0.028 * noise1((i / A) * 7, s + 4) + 0.01 * Math.cos(2 * a + s)); }
  }
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      let sx, sy;
      if (geom.rect) {
        sy = cy + (y - cy - Bd[x]) / W[x];
        sx = x - Sx[y];
      } else {
        const dx = x - cx, dy = y - cy, k = K[Math.round(((Math.atan2(dy, dx) + Math.PI) / (2 * Math.PI)) * A)];
        sx = cx + dx / k; sy = cy + dy / k;
      }
      const ix = Math.round(sx), iy = Math.round(sy), o = (y * n + x) * 4;
      if (ix < 0 || iy < 0 || ix >= n || iy >= n) { d[o + 3] = 0; continue; }
      const q = (iy * n + ix) * 4;
      d[o] = src[q]; d[o + 1] = src[q + 1]; d[o + 2] = src[q + 2]; d[o + 3] = src[q + 3];
    }
  }
}

// The worn and corroded share of each pixel (0..1), from the age. Traffic wears the middle and a
// path along the length most; dark dyes wear down first.
function wearAt(x, y, n, geom, real) {
  const age = real.age || 0;
  if (age <= 0) return 0;
  const u = (x / n - geom.cx) / geom.bx, v = (y / n - geom.cy) / geom.by;
  const centre = Math.exp(-(u * u * 1.4 + v * v * 2.6));
  const path = Math.exp(-((v - 0.1 * noise1(u * 2, real.seed + 9)) ** 2) * 9) * 0.7;
  const blot = 0.5 + 0.5 * noise1(x / n * 11 + 1.5 * noise1(y / n * 9, real.seed + 11), real.seed + 10);
  const fine = 0.5 + 0.5 * noise1(y / n * 37 + 2 * noise1(x / n * 23, real.seed + 13), real.seed + 12);
  return clamp01(Math.max(centre, path) * (0.35 + 0.9 * blot) * (0.6 + 0.6 * fine) * age * 1.3 - 0.4);
}
const lum = (r, g, b) => 0.3 * r + 0.59 * g + 0.11 * b;
const FOUND = [222, 212, 190]; // undyed cotton warp and weft

// Colour: knot shading, abrash and age, on RGBA d (in place). zone(i) gives each pixel's dye
// (0 ground, 1.. the fills), so each dye lot bands on its own.
export function realColour(d, n, geom, grid, real, zone) {
  const ab = real.abrash || 0, jit = real.jitter || 0, age = real.age || 0;
  if (!ab && !jit && !age) return;
  const bandsFor = new Map();
  // Abrash runs across the rug's width and changes along its length (the weaving goes from one
  // end to the other): a value per dye per column of knots, in irregular bands.
  const band = (z, t) => {
    let b = bandsFor.get(z);
    if (!b) { b = { f: 2.5 + 3 * hash(z, real.seed, 1), s: real.seed + 20 + z * 7, a: 0.6 + 0.8 * hash(z, real.seed, 2) }; bandsFor.set(z, b); }
    // Dye lots change fairly sharply: a band, then the next lot.
    const v = noise1(t * b.f, b.s) + 0.45 * noise1(t * b.f * 3.1, b.s + 1);
    return Math.sign(v) * Math.min(1, Math.pow(Math.abs(v) * 1.5, 0.6)) * b.a;
  };
  const len = geom.rect ? geom.bx : geom.by;
  // Abrash per dye per column, and shading per knot, worked out once.
  const cols = new Map();
  const bandCol = (z) => {
    let t = cols.get(z);
    if (!t) { t = new Float32Array(n); for (let x = 0; x < n; x++) t[x] = band(z, (x / n - geom.cx + len) / (2 * len)) * ab * (z === 0 ? 0.24 : 0.15); cols.set(z, t); }
    return t;
  };
  let jt = null;
  if (jit && grid) { jt = new Float32Array(grid.cols * grid.rows); for (let i = 0; i < jt.length; i++) jt[i] = (hash(i % grid.cols, Math.floor(i / grid.cols), real.seed + 30) - 0.5) * 0.09 * jit; }
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const o = (y * n + x) * 4;
      if (d[o + 3] < 8) continue;
      let r = d[o], g = d[o + 1], b = d[o + 2];
      const i = y * n + x, z = zone(i);
      if (ab) {
        const k = bandCol(z)[x];
        // Lighter lots are also a touch warmer: less dye, more of the wool's own cream.
        r *= 1 + k * 1.05; g *= 1 + k; b *= 1 + k * 0.85;
      }
      if (jt) {
        const c = Math.floor((x - grid.x0) / grid.cw), rr = Math.floor((y - grid.y0) / grid.ch);
        if (c >= 0 && rr >= 0 && c < grid.cols && rr < grid.rows) { const k = jt[rr * grid.cols + c]; r *= 1 + k; g *= 1 + k; b *= 1 + k; }
      }
      if (age) {
        // Faded at the tips: colour drains towards a light grey-cream.
        const l = lum(r, g, b), f = 0.22 * age;
        r += (l * 0.9 + 40 - r) * f; g += (l * 0.9 + 36 - g) * f; b += (l * 0.9 + 28 - b) * f;
        const w = wearAt(x, y, n, geom, real);
        if (w > 0) {
          // Worn pile: lower, so a little darker and duller; worn through, the cotton foundation
          // shows in the rows of knots.
          const l2 = lum(r, g, b), dull = 0.3 * w;
          r = (r + (l2 - r) * dull) * (1 - 0.14 * w); g = (g + (l2 - g) * dull) * (1 - 0.14 * w); b = (b + (l2 - b) * dull) * (1 - 0.14 * w);
          const through = w > 0.6 ? ((w - 0.6) / 0.4) ** 1.5 : 0;
          if (through > 0) {
            const row = grid ? Math.abs(Math.sin(((y - grid.y0) / grid.ch) * Math.PI)) : 1;
            const q = through * 0.75 * (0.35 + 0.65 * row);
            r += (FOUND[0] - r) * q; g += (FOUND[1] - g) * q; b += (FOUND[2] - b) * q;
          }
        }
      }
      d[o] = r; d[o + 1] = g; d[o + 2] = b;
    }
  }
}

// Surface (worker only): age lowers the pile where it is worn and where the dye is dark (and so
// corroded), and the pile leans along the rug. alb: the colours as dyed (RGBA); H: height
// (changed in place); nrm, dir, orm: the normal, thread direction and occlusion-roughness-metal
// maps (RGBA, changed in place).
export function realSurface({ alb, H, nrm, dir, orm }, n, geom, real) {
  const age = real.age || 0, cor = (real.corrode || 0) * age, pile = real.pile || 0;
  const N = n * n;
  let low = null;
  if (age > 0) {
    low = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      if (alb[i * 4 + 3] < 8) continue;
      const x = i % n, y = (i - x) / n;
      const w = wearAt(x, y, n, geom, real);
      const dk = clamp01((75 - lum(alb[i * 4], alb[i * 4 + 1], alb[i * 4 + 2])) / 45);
      const l = clamp01(w * 0.8 + dk * cor * 0.6);
      low[i] = l;
      if (l > 0) { H[i] *= 1 - l; orm[i * 4 + 1] = Math.min(255, orm[i * 4 + 1] + 50 * l); }
    }
  }
  const tilt = pile * 0.55, s = 3;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x, p = i * 4;
      if (alb[p + 3] < 8) continue;
      let nx = nrm[p] / 127.5 - 1, ny = nrm[p + 1] / 127.5 - 1;
      const nz = nrm[p + 2] / 127.5 - 1;
      if (low) {
        // Where the pile drops away (worn or corroded) its edge faces outward, as a step.
        const xl = x > 0 ? i - 1 : i, xr = x < n - 1 ? i + 1 : i, yu = y > 0 ? i - n : i, yd = y < n - 1 ? i + n : i;
        nx += (low[xr] - low[xl]) * s; ny += (low[yd] - low[yu]) * s;
        // Worn pile is crushed flat: its own texture fades.
        const f = 1 - 0.7 * low[i];
        nx *= f; ny *= f;
      }
      nx -= tilt; // the pile leans towards +x, so its face turns back towards -x
      const l = Math.hypot(nx, ny, nz) || 1;
      nrm[p] = (nx / l) * 127.5 + 127.5; nrm[p + 1] = (ny / l) * 127.5 + 127.5; nrm[p + 2] = (nz / l) * 127.5 + 127.5;
      if (pile && dir) {
        // The sheen runs along the rug's length (direction stored as a doubled angle: 0 = +x).
        const a = pile * 0.7;
        dir[p] = dir[p] * (1 - a) + 255 * a; dir[p + 1] = dir[p + 1] * (1 - a) + 127.5 * a;
        dir[p + 2] = Math.min(255, dir[p + 2] + 110 * pile);
      }
    }
  }
}
