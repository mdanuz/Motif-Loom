// Live shapes: generative designs drawn in the browser, each with its own controls. Tiles
// ("cell") are seamless: they are built from periodic noise and drawn as nine copies, so
// anything that crosses an edge comes back on the other side. Motifs ("stamp") are single
// compositions centred on the origin.

const TAU = Math.PI * 2;
const f = (v) => Math.round(v * 10) / 10;

function rng(seed) {
  let s = (Math.imul(seed | 0, 2654435761) ^ 0x9e3779b9) >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
function hash2(i, j, seed) {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(seed, 1442695041)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
// Value noise that repeats every 1 in x and y (P cells across), -1..1.
function pnoise(x, y, P, seed) {
  x *= P; y *= P;
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, m = (a) => ((a % P) + P) % P;
  const s = (t) => t * t * (3 - 2 * t), u = s(fx), v = s(fy);
  const a = hash2(m(i), m(j), seed), b = hash2(m(i + 1), m(j), seed), c = hash2(m(i), m(j + 1), seed), d = hash2(m(i + 1), m(j + 1), seed);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}
function fbm(x, y, P, seed, oct = 3) {
  let t = 0, a = 1, n = 0;
  for (let o = 0; o < oct; o++) { t += a * pnoise(x, y, Math.max(1, Math.round(P)) << o, seed + o * 17); n += a; a *= 0.5; }
  return t / n;
}
// Shortest offset between two points on the repeating tile.
const tor = (d) => d - Math.round(d / 1000) * 1000;
const poly = (pts) => "M" + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join("L") + "Z";
const line = (pts) => "M" + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join("L");
// Line weights are in thousandths of the tile, times 2.5, so lines read at the size the stage
// shows a tile (about a third of the view).
const LW = 2.5;
const stroke = (C, w, cap = "round") => `fill="none" stroke="${C.ink}" stroke-width="${f(w * LW)}" stroke-linecap="${cap}" stroke-linejoin="round"`;

// ---- Grid ---------------------------------------------------------------------------

function cornerGrid(p, C, R) {
  let d = "";
  const leaf = (x, y, s, depth) => {
    if (depth < p.depth && R() < p.split) {
      const h = s / 2;
      leaf(x, y, h, depth + 1); leaf(x + h, y, h, depth + 1); leaf(x, y + h, h, depth + 1); leaf(x + h, y + h, h, depth + 1);
      return;
    }
    const g = Math.min(p.gap, s * 0.4) / 2, X = x + g, Y = y + g, S = s - 2 * g;
    const r = [0, 1, 2, 3].map(() => (R() < p.round ? S / 2 : 0));
    const arc = (rr, ex, ey) => (rr ? `A${f(rr)} ${f(rr)} 0 0 1 ${f(ex)} ${f(ey)}` : "");
    d += `M${f(X + r[0])} ${f(Y)}H${f(X + S - r[1])}${arc(r[1], X + S, Y + r[1])}V${f(Y + S - r[2])}${arc(r[2], X + S - r[2], Y + S)}`
      + `H${f(X + r[3])}${arc(r[3], X, Y + S - r[3])}V${f(Y + r[0])}${arc(r[0], X + r[0], Y)}Z`;
  };
  const s0 = 1000 / p.base;
  for (let i = 0; i < p.base; i++) for (let j = 0; j < p.base; j++) leaf(i * s0, j * s0, s0, 0);
  return `<path fill="${C.ink}" d="${d}"/>`;
}

function slideTiles(p, C, R) {
  const n = p.n, s = 1000 / n, r = s / 2;
  let defs = "", out = "";
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const dark = p.mix > R() ? R() < 0.5 : (i + j) % 2 === 0;
    const k = (i + j * p.drift) % (p.steps + 1), t = (k / p.steps) * s * p.travel;
    const rot = ((p.turn ? (i + 2 * j) : j) % 4) * 90, x = i * s, y = j * s, id = `st${i}_${j}`;
    defs += `<clipPath id="${id}"><rect x="${f(x)}" y="${f(y)}" width="${f(s + 0.5)}" height="${f(s + 0.5)}"/></clipPath>`;
    out += `<g clip-path="url(#${id})"><rect x="${f(x)}" y="${f(y)}" width="${f(s + 0.5)}" height="${f(s + 0.5)}" fill="${dark ? C.ink : C.paper}"/>`
      + `<path transform="rotate(${rot} ${f(x + r)} ${f(y + r)})" fill="${dark ? C.paper : C.ink}" d="M${f(x + t)} ${f(y)}A${f(r)} ${f(r)} 0 0 1 ${f(x + t)} ${f(y + s)}Z"/></g>`;
  }
  return `<defs>${defs}</defs>${out}`;
}

function cellShift(p, C) {
  const n = p.n, s = 1000 / n;
  let defs = "", out = "";
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = i * s, y = j * s, id = `cs${i}_${j}`;
    const dx = Math.sin(TAU * p.waves * (j / n) + p.phase * TAU * (i / n)) * p.shift * s;
    const dy = Math.cos(TAU * p.waves * (i / n)) * p.shift * s * p.lift;
    const dark = p.checker && (i + j) % 2 === 1;
    defs += `<clipPath id="${id}"><rect x="${f(x)}" y="${f(y)}" width="${f(s + 0.5)}" height="${f(s + 0.5)}"/></clipPath>`;
    out += (dark ? `<rect x="${f(x)}" y="${f(y)}" width="${f(s + 0.5)}" height="${f(s + 0.5)}" fill="${C.ink}"/>` : "")
      + `<circle clip-path="url(#${id})" cx="${f(x + s / 2 + dx)}" cy="${f(y + s / 2 + dy)}" r="${f((s / 2) * p.size)}" fill="${dark ? C.paper : C.ink}"/>`;
  }
  return `<defs>${defs}</defs>${out}`;
}

function pixelField(p, C) {
  const n = p.n, s = 1000 / n;
  let d = "";
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const u = (i + 0.5) / n, v = (j + 0.5) / n, F = p.freq;
    let val;
    if (p.field === 0) val = 0.5 + 0.5 * Math.cos(TAU * F * u) * Math.cos(TAU * F * v);
    else if (p.field === 1) val = 0.5 + 0.5 * Math.sin(TAU * (F * u + Math.sin(TAU * v) * 0.5));
    else if (p.field === 2) val = 0.5 + 0.5 * fbm(u, v, F, p.seed) * 1.6;
    else val = 0.5 + 0.5 * Math.cos(TAU * F * (u + v));
    val = Math.min(1, Math.max(0, 0.5 + (val - 0.5) * p.contrast));
    const w = s * (p.min + (1 - p.min) * val) * 0.96;
    if (w < 0.6) continue;
    const x = i * s + (s - w) / 2, y = j * s + (s - w) / 2;
    d += `M${f(x)} ${f(y)}h${f(w)}v${f(w)}h${f(-w)}Z`;
  }
  return `<path fill="${C.ink}" d="${d}"/>`;
}

function quarterArcs(p, C, R) {
  const n = p.n, s = 1000 / n, band = s / 2 / p.rings;
  let d = "";
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    if (R() > p.show) continue;
    const x = i * s, y = j * s, flip = R() < 0.5;
    const corners = flip ? [[x, y, 0], [x + s, y + s, 180]] : [[x + s, y, 90], [x, y + s, 270]];
    for (const [cx, cy, a0] of corners) for (let k = 0; k < p.rings; k++) {
      const rr = (k + 0.5) * band, a = (a0 * Math.PI) / 180, b = a + Math.PI / 2;
      d += `M${f(cx + rr * Math.cos(a))} ${f(cy + rr * Math.sin(a))}A${f(rr)} ${f(rr)} 0 0 1 ${f(cx + rr * Math.cos(b))} ${f(cy + rr * Math.sin(b))}`;
    }
  }
  return `<path ${stroke(C, (band * p.weight) / LW, "butt")} d="${d}"/>`;
}

function packedBlocks(p, C, R) {
  const n = p.cols, s = 1000 / n, used = new Uint8Array(n * n);
  let d = "";
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    if (used[j * n + i]) continue;
    let w = 1 + Math.floor(R() * p.max), h = 1 + Math.floor(R() * p.max);
    w = Math.min(w, n - i); h = Math.min(h, n - j);
    for (let a = 1; a < w; a++) if (used[j * n + i + a]) { w = a; break; }
    for (let b = 1; b < h; b++) { let ok = true; for (let a = 0; a < w; a++) if (used[(j + b) * n + i + a]) ok = false; if (!ok) { h = b; break; } }
    for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) used[(j + b) * n + i + a] = 1;
    const g = p.gap / 2, X = i * s + g, Y = j * s + g, W = w * s - p.gap, H = h * s - p.gap;
    if (W < 1 || H < 1) continue;
    const r = Math.min(W, H) / 2 * p.radius;
    d += `M${f(X + r)} ${f(Y)}H${f(X + W - r)}A${f(r)} ${f(r)} 0 0 1 ${f(X + W)} ${f(Y + r)}V${f(Y + H - r)}A${f(r)} ${f(r)} 0 0 1 ${f(X + W - r)} ${f(Y + H)}H${f(X + r)}A${f(r)} ${f(r)} 0 0 1 ${f(X)} ${f(Y + H - r)}V${f(Y + r)}A${f(r)} ${f(r)} 0 0 1 ${f(X + r)} ${f(Y)}Z`;
  }
  return `<path fill="${C.ink}" d="${d}"/>`;
}

function jitterSquares(p, C, R) {
  const n = p.n, s = 1000 / n;
  let d = "";
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    // Calm at the tile's edges, wildest in the middle, so the tile still repeats.
    const u = (i + 0.5) / n, wild = p.jitter * (0.5 - 0.5 * Math.cos(TAU * u)) ** p.focus;
    const cx = (i + 0.5) * s + (R() - 0.5) * s * wild, cy = (j + 0.5) * s + (R() - 0.5) * s * wild;
    const a = (R() - 0.5) * Math.PI * p.rotate * wild, h = (s * p.size) / 2;
    const pts = [[-h, -h], [h, -h], [h, h], [-h, h]].map(([x, y]) => [cx + x * Math.cos(a) - y * Math.sin(a), cy + x * Math.sin(a) + y * Math.cos(a)]);
    d += poly(pts);
  }
  return p.outline ? `<path ${stroke(C, p.weight)} d="${d}"/>` : `<path fill="${C.ink}" d="${d}"/>`;
}

function triangleMosaic(p, C, R) {
  const n = p.n, s = 1000 / n;
  let d = "";
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const u = (i + 0.5) / n, chaos = p.chaos * (0.5 - 0.5 * Math.cos(TAU * u));
    const x = i * s, y = j * s, A = [x, y], B = [x + s, y], Cc = [x + s, y + s], D = [x, y + s];
    const diag = R() < chaos ? R() < 0.5 : (i + j) % 2 === 0;
    const tris = diag ? [[A, B, Cc], [A, Cc, D]] : [[A, B, D], [B, Cc, D]];
    tris.forEach((t, k) => {
      const on = R() < chaos ? R() < p.fill : (k + (p.rule ? i : j)) % 2 === 0;
      if (on) d += poly(t);
    });
  }
  return `<path fill="${C.ink}" d="${d}"/>`;
}

// ---- Flow ---------------------------------------------------------------------------

// Evenly spaced streamlines: each new line starts beside a finished one and stops when it
// comes too close to any line already drawn, so the field fills at an even density.
function flowLines(p, C) {
  const sep = p.spacing, step = Math.max(2, sep * 0.4), cell = sep, G = Math.ceil(1000 / cell);
  const grid = Array.from({ length: G * G }, () => []);
  const wrap = (v) => ((v % 1000) + 1000) % 1000;
  const key = (x, y) => Math.floor(wrap(y) / cell) % G * G + Math.floor(wrap(x) / cell) % G;
  const near = (x, y, r, skip) => {
    const gx = Math.floor(wrap(x) / cell), gy = Math.floor(wrap(y) / cell);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      for (const q of grid[((gy + b + G) % G) * G + ((gx + a + G) % G)]) {
        if (q[2] === skip) continue;
        if (Math.hypot(tor(q[0] - x), tor(q[1] - y)) < r) return true;
      }
    }
    return false;
  };
  const ang = (x, y) => p.curl * Math.PI * fbm(wrap(x) / 1000, wrap(y) / 1000, p.scale, p.seed, 3) + p.turn * TAU;
  const lines = [];
  const trace = (x0, y0, id) => {
    const run = (dir) => {
      const pts = [];
      let x = x0, y = y0;
      for (let k = 0; k < p.length; k++) {
        const a = ang(x, y);
        x += Math.cos(a) * step * dir; y += Math.sin(a) * step * dir;
        if (near(x, y, sep * 0.75, id)) break;
        if (k > 4 && Math.hypot(tor(x - x0), tor(y - y0)) < step) break;
        pts.push([x, y]);
      }
      return pts;
    };
    const back = run(-1).reverse(), fwd = run(1), pts = [...back, [x0, y0], ...fwd];
    if (pts.length < 3) return null;
    for (const q of pts) grid[key(q[0], q[1])].push([q[0], q[1], id]);
    return pts;
  };
  const R = rng(p.seed + 5);
  const queue = [];
  const tryAt = (x, y) => {
    if (near(x, y, sep, -1)) return;
    const pts = trace(x, y, lines.length);
    if (!pts) return;
    lines.push(pts);
    queue.push(pts);
  };
  tryAt(500, 500);
  for (let guard = 0; guard < 4000; guard++) {
    if (!queue.length) {
      // Fill whatever space is left from a coarse scan.
      let found = false;
      for (let t = 0; t < 40 && !found; t++) { const x = R() * 1000, y = R() * 1000; if (!near(x, y, sep, -1)) { tryAt(x, y); found = true; } }
      if (!found) break;
      continue;
    }
    const pts = queue.shift();
    for (let k = 0; k < pts.length; k += 3) {
      const [x, y] = pts[k], [x2, y2] = pts[Math.min(pts.length - 1, k + 1)], a = Math.atan2(y2 - y, x2 - x);
      for (const sgn of [1, -1]) tryAt(x - Math.sin(a) * sep * sgn, y + Math.cos(a) * sep * sgn);
    }
  }
  return `<path ${stroke(C, p.weight)} d="${lines.map(line).join("")}"/>`;
}

function dashField(p, C) {
  const n = p.n, s = 1000 / n;
  let d = "";
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = (i + 0.5) * s, y = (j + 0.5) * s;
    const a = p.curl * Math.PI * fbm(x / 1000, y / 1000, p.scale, p.seed) + p.turn * TAU;
    const L = (s * p.length) / 2 * (p.vary ? 0.6 + 0.8 * (0.5 + 0.5 * fbm(x / 1000, y / 1000, p.scale, p.seed + 9)) : 1);
    d += `M${f(x - Math.cos(a) * L)} ${f(y - Math.sin(a) * L)}L${f(x + Math.cos(a) * L)} ${f(y + Math.sin(a) * L)}`;
  }
  return `<path ${stroke(C, p.weight)} d="${d}"/>`;
}

function interference(p, C, R) {
  const src = Array.from({ length: p.sources }, () => [R() * 1000, R() * 1000]);
  let d = "";
  for (let k = 0; k < p.lines; k++) {
    const y0 = ((k + 0.5) / p.lines) * 1000, pts = [];
    for (let x = 0; x <= 1000; x += 5) {
      let w = 0;
      for (const [sx, sy] of src) w += Math.sin((TAU * p.freq * Math.hypot(tor(x - sx), tor(y0 - sy))) / 1000);
      pts.push([x, y0 + (p.amp * w) / Math.sqrt(p.sources)]);
    }
    d += line(pts);
  }
  return `<path ${stroke(C, p.weight)} d="${d}"/>`;
}

function pulseLines(p, C) {
  let out = "";
  for (let k = 0; k < p.lines; k++) {
    const y0 = ((k + 0.5) / p.lines) * 1000, pts = [];
    for (let x = 0; x <= 1000; x += 4) {
      const u = x / 1000, env = Math.exp(-(((u - 0.5) / p.width) ** 2)) * Math.sin(Math.PI * u) ** 2;
      const nse = Math.max(0, 0.35 + fbm(u, k / p.lines, p.detail, p.seed, 3));
      pts.push([x, y0 - p.height * env * nse]);
    }
    // Paper under each line hides the lines behind it, as in a plotted pulse chart.
    out += `<path fill="${C.paper}" d="${line(pts)}L1000 ${f(y0 + 2)}L0 ${f(y0 + 2)}Z"/><path ${stroke(C, p.weight)} d="${line(pts)}"/>`;
  }
  return out;
}

function contourLines(p, C) {
  let d = "";
  for (let k = 0; k < p.lines; k++) {
    const y0 = ((k + 0.5) / p.lines) * 1000, pts = [];
    for (let x = 0; x <= 1000; x += 5) pts.push([x, y0 + p.amp * fbm(x / 1000, y0 / 1000, p.scale, p.seed, 4)]);
    d += line(pts);
  }
  return `<path ${stroke(C, p.weight)} d="${d}"/>`;
}

// ---- Distortion ---------------------------------------------------------------------

function warpedGrid(p, C) {
  const n = p.n, disp = (x, y) => [x + p.amp * fbm(x / 1000, y / 1000, p.scale, p.seed), y + p.amp * fbm(x / 1000, y / 1000, p.scale, p.seed + 31)];
  let d = "";
  for (let k = 0; k < n; k++) {
    const c = (k / n) * 1000, h = [], v = [];
    for (let t = 0; t <= 1000; t += 8) { h.push(disp(t, c)); v.push(disp(c, t)); }
    d += line(h) + line(v);
  }
  return `<path ${stroke(C, p.weight)} d="${d}"/>`;
}

function rippleGrid(p, C, R) {
  const src = Array.from({ length: p.centres }, () => [R() * 1000, R() * 1000]);
  const disp = (x, y) => {
    let dx = 0, dy = 0;
    for (const [sx, sy] of src) {
      const ox = tor(x - sx), oy = tor(y - sy), r = Math.hypot(ox, oy) || 1, fall = Math.max(0, 1 - r / 500);
      const w = Math.sin((TAU * p.waves * r) / 1000) * p.amp * fall;
      dx += (ox / r) * w; dy += (oy / r) * w;
    }
    return [x + dx, y + dy];
  };
  let d = "";
  for (let k = 0; k < p.n; k++) {
    const c = (k / p.n) * 1000, h = [], v = [];
    for (let t = 0; t <= 1000; t += 6) { h.push(disp(t, c)); v.push(disp(c, t)); }
    d += line(h) + (p.lines ? "" : line(v));
  }
  return `<path ${stroke(C, p.weight)} d="${d}"/>`;
}

function wovenGrid(p, C) {
  const n = p.n, s = 1000 / n;
  const V = (i, j) => {
    const a = ((i % n) + n) % n, b = ((j % n) + n) % n;
    return [i * s + (hash2(a, b, p.seed) - 0.5) * s * p.warp * 2, j * s + (hash2(a, b, p.seed + 7) - 0.5) * s * p.warp * 2];
  };
  const L = (A, B, t) => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t];
  let d = "";
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const A = V(i, j), B = V(i + 1, j), Cc = V(i + 1, j + 1), D = V(i, j + 1);
    const across = (i + j) % 2 === 0;
    for (let k = 0; k < p.density; k++) {
      const t = (k + 0.5) / p.density;
      d += across ? line([L(A, D, t), L(B, Cc, t)]) : line([L(A, B, t), L(D, Cc, t)]);
    }
    if (p.frame) d += poly([A, B, Cc, D]);
  }
  return `<path ${stroke(C, p.weight)} d="${d}"/>`;
}

// ---- Isometric ----------------------------------------------------------------------

// Cubes on an isometric lattice, their heights from repeating noise, drawn back to front.
// Built row by row past the tile's edges itself, so cubes overlap correctly across the seam.
function cubeField(p, C) {
  const n = p.n, a = 1000 / n, rows = 2 * Math.max(2, Math.round((1000 / a) * 1.7)), h = 2000 / rows, unit = h * 0.95;
  let out = "";
  const top = `fill="${C.paper}" stroke="${C.ink}" stroke-width="${f(p.weight * LW)}" stroke-linejoin="round"`;
  const left = `fill="${C.ink}" stroke="${C.ink}" stroke-width="${f(p.weight * LW)}" stroke-linejoin="round"`;
  const right = `fill="${p.shade ? C.ink : C.paper}" fill-opacity="${p.shade ? 0.45 : 1}" stroke="${C.ink}" stroke-width="${f(p.weight * LW)}" stroke-linejoin="round"`;
  for (let j = -4; j < rows + 6; j++) for (let i = -1; i <= n; i++) {
    const jj = ((j % rows) + rows) % rows, ii = ((i % n) + n) % n;
    const z = Math.round(Math.max(0, (0.5 + 0.5 * fbm(ii / n, jj / rows, p.scale, p.seed) * 1.6) * p.height * (1 - p.rough) + hash2(ii, jj, p.seed + 11) * p.height * p.rough));
    if (p.gaps && hash2(ii, jj, p.seed + 3) < p.gaps * 0.5) continue;
    const cx = i * a + (jj % 2 ? a / 2 : 0), cy = (j * h) / 2 - z * unit;
    const T = [cx, cy - h / 2], Rr = [cx + a / 2, cy], B = [cx, cy + h / 2], Ll = [cx - a / 2, cy];
    const dz = (z + 1) * unit;
    out += `<path ${left} d="${poly([Ll, B, [B[0], B[1] + dz], [Ll[0], Ll[1] + dz]])}"/>`
      + `<path ${right} d="${poly([B, Rr, [Rr[0], Rr[1] + dz], [B[0], B[1] + dz]])}"/>`
      + `<path ${top} d="${poly([T, Rr, B, Ll])}"/>`;
  }
  return out;
}

// ---- Organic ------------------------------------------------------------------------

function nodeGarden(p, C, R) {
  const pts = [];
  // Points kept apart a little, so the web spreads evenly.
  for (let t = 0; pts.length < p.nodes && t < p.nodes * 30; t++) {
    const x = R() * 1000, y = R() * 1000, min = (p.even * 1000) / Math.sqrt(p.nodes) * 0.7;
    if (pts.every(([u, v]) => Math.hypot(tor(u - x), tor(v - y)) > min)) pts.push([x, y]);
  }
  let d = "", dots = "";
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      const dx = tor(pts[j][0] - pts[i][0]), dy = tor(pts[j][1] - pts[i][1]);
      if (Math.hypot(dx, dy) < p.reach) d += `M${f(pts[i][0])} ${f(pts[i][1])}l${f(dx)} ${f(dy)}`;
    }
    if (p.dot > 0) dots += `<circle cx="${f(pts[i][0])}" cy="${f(pts[i][1])}" r="${f(p.dot * (p.vary ? 0.5 + R() : 1))}"/>`;
  }
  return `<path ${stroke(C, p.weight)} d="${d}"/><g fill="${C.ink}">${dots}</g>`;
}

function wobblyCircles(p, C, R) {
  const n = p.n, s = 1000 / n;
  let d = "";
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const cx = (i + 0.5) * s, cy = (j + 0.5) * s;
    for (let k = 1; k <= p.rings; k++) for (let q = 0; q < p.passes; q++) {
      const r0 = (s / 2) * 0.92 * (k / p.rings), ph = R() * TAU, seed = Math.floor(R() * 999), pts = [];
      for (let t = 0; t <= 64; t++) {
        const a = (t / 64) * TAU + ph, rr = r0 * (1 + p.wobble * 0.25 * pnoise(t / 64, k * 0.13 + q, 5, seed));
        pts.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]);
      }
      d += line(pts);
    }
  }
  return `<path ${stroke(C, p.weight)} d="${d}"/>`;
}

function lissajousField(p, C) {
  const n = p.n, s = 1000 / n;
  let d = "";
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const cx = (i + 0.5) * s, cy = (j + 0.5) * s, ph = (p.phase + p.drift * ((i + j) / n)) * TAU, r = (s / 2) * p.size, pts = [];
    for (let t = 0; t <= 400; t++) { const u = (t / 400) * TAU; pts.push([cx + r * Math.sin(p.a * u + ph), cy + r * Math.sin(p.b * u)]); }
    d += line(pts);
  }
  return `<path ${stroke(C, p.weight)} d="${d}"/>`;
}

// ---- Radial (motifs) ----------------------------------------------------------------

function barBurst(p, C, R) {
  let d = "";
  const Rm = 480, w = (p.width * TAU * Rm * 0.35) / p.bars;
  for (let k = 0; k < p.bars; k++) {
    const a = (k / p.bars) * TAU + (R() - 0.5) * p.scatter * (TAU / p.bars);
    const r0 = Rm * (p.inner + p.fray * 0.25 * R()), r1 = Rm * (p.inner + p.length * (1 - p.inner)) * (1 - p.fray * 0.45 * R());
    if (r1 <= r0 + 2) continue;
    const ca = Math.cos(a), sa = Math.sin(a), nx = -sa * w / 2, ny = ca * w / 2;
    d += poly([[ca * r0 + nx, sa * r0 + ny], [ca * r1 + nx, sa * r1 + ny], [ca * r1 - nx, sa * r1 - ny], [ca * r0 - nx, sa * r0 - ny]]);
  }
  return `<path fill="${C.ink}" d="${d}"/>`;
}

function nestedPolygons(p, C) {
  let out = "", r = 470, rot = -Math.PI / 2;
  for (let k = 0; k < p.count && r > 2; k++) {
    const pts = Array.from({ length: p.sides }, (_, i) => [r * Math.cos(rot + (i / p.sides) * TAU), r * Math.sin(rot + (i / p.sides) * TAU)]);
    out += p.fill && k % 2 === 0 ? `<path fill="${C.ink}" d="${poly(pts)}"/>` : p.fill ? `<path fill="${C.paper}" d="${poly(pts)}"/>` : `<path ${stroke(C, p.weight)} d="${poly(pts)}"/>`;
    rot += (p.twist * Math.PI) / 180;
    r *= p.shrink;
  }
  return out;
}

function goldenBloom(p, C) {
  let out = "";
  const ga = (p.angle * Math.PI) / 180, c = 470 / Math.sqrt(p.count);
  for (let k = 0; k < p.count; k++) {
    const r = c * Math.sqrt(k + 0.5), a = k * ga, rr = p.size * c * 0.45 * (1 - p.grow + p.grow * (r / 470) * 1.6);
    out += `<circle cx="${f(r * Math.cos(a))}" cy="${f(r * Math.sin(a))}" r="${f(Math.max(0.3, rr))}"/>`;
  }
  return `<g fill="${C.ink}">${out}</g>`;
}

function halftoneSphere(p, C) {
  const n = p.n, s = 1000 / n, L = [p.lx, p.ly, 0.8], ll = Math.hypot(...L);
  let out = "";
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = -500 + (i + 0.5) * s, y = -500 + (j + 0.5) * s, u = x / 470, v = y / 470, q = u * u + v * v;
    if (q > 1) continue;
    const z = Math.sqrt(1 - q), lit = Math.max(0, (u * L[0] + v * L[1] + z * L[2]) / ll);
    const dark = Math.min(1, p.min + (1 - lit) ** p.gamma);
    const r = (s / 2) * Math.sqrt(dark) * 1.05;
    if (r > 0.4) out += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}"/>`;
  }
  return `<g fill="${C.ink}">${out}</g>`;
}

function noiseRings(p, C) {
  let d = "";
  for (let k = 1; k <= p.rings; k++) {
    const r0 = (470 * k) / p.rings, pts = [];
    for (let t = 0; t <= 180; t++) {
      const u = t / 180, r = r0 * (1 + p.noise * 0.3 * fbm(u, k / p.rings * p.flow, p.detail, p.seed));
      pts.push([r * Math.cos(u * TAU), r * Math.sin(u * TAU)]);
    }
    d += line(pts);
  }
  return `<path ${stroke(C, p.weight)} d="${d}"/>`;
}

function roseCurves(p, C) {
  let d = "";
  const k = p.n / p.d, turns = p.d % 2 === 1 && p.n % 2 === 1 ? p.d : 2 * p.d;
  for (let L = 0; L < p.layers; L++) {
    const R = 470 * (1 - (L / p.layers) * p.inset), rot = (L * p.twist * Math.PI) / 180, pts = [];
    for (let t = 0; t <= 720; t++) {
      const a = (t / 720) * Math.PI * turns, r = R * Math.cos(k * a);
      pts.push([r * Math.cos(a + rot), r * Math.sin(a + rot)]);
    }
    d += line(pts);
  }
  return `<path ${stroke(C, p.weight)} d="${d}"/>`;
}

// ---- Catalogue ----------------------------------------------------------------------

const S = (k, label, lo, hi, step, def) => [k, label, lo, hi, step, def];
const seed = (d = 7) => S("seed", "Seed", 1, 999, 1, d);
export const SHAPES = [
  { id: "corner_grid", name: "Rounded Corners", cat: "Grid", kind: "cell", draw: cornerGrid, about: "Squares split into smaller squares, each corner either sharp or fully round.",
    params: [seed(4), S("base", "Grid", 1, 8, 1, 3), S("depth", "Splits", 0, 5, 1, 3), S("split", "Split chance", 0, 1, 0.01, 0.55), S("round", "Rounded", 0, 1, 0.01, 0.5), S("gap", "Gap", 0, 40, 1, 10)] },
  { id: "slide_tiles", name: "Sliding Halves", cat: "Grid", kind: "cell", draw: slideTiles, about: "Ink and paper squares, each with a half circle that slides across it step by step.",
    params: [seed(3), S("n", "Tiles", 2, 16, 1, 6), S("steps", "Steps", 1, 8, 1, 4), S("travel", "Travel", 0, 1, 0.01, 1), S("drift", "Drift", 0, 4, 1, 1), S("turn", "Turn", 0, 1, 1, 1), S("mix", "Random", 0, 1, 0.01, 0)] },
  { id: "cell_shift", name: "Shifting Circles", cat: "Grid", kind: "cell", draw: cellShift, about: "One circle per square, cut by its square, sliding across the grid in waves.",
    params: [S("n", "Grid", 2, 20, 1, 8), S("size", "Size", 0.2, 1.8, 0.01, 1), S("shift", "Shift", 0, 1, 0.01, 0.45), S("waves", "Waves", 0, 4, 1, 1), S("phase", "Phase", 0, 4, 1, 1), S("lift", "Lift", 0, 1, 0.01, 0), S("checker", "Checker", 0, 1, 1, 0)] },
  { id: "pixel_field", name: "Pixel Field", cat: "Grid", kind: "cell", draw: pixelField, about: "Squares on a grid, sized by a field, so a shape appears from their sizes alone.",
    params: [seed(2), S("n", "Grid", 6, 60, 1, 28), S("field", "Field", 0, 3, 1, 0), S("freq", "Scale", 1, 6, 1, 2), S("contrast", "Contrast", 0.5, 3, 0.05, 1.2), S("min", "Smallest", 0, 0.6, 0.01, 0.05)] },
  { id: "quarter_arcs", name: "Quarter Arcs", cat: "Grid", kind: "cell", draw: quarterArcs, about: "Concentric quarter circles from opposite corners, turned at random, joining into paths.",
    params: [seed(11), S("n", "Grid", 2, 14, 1, 5), S("rings", "Rings", 1, 8, 1, 3), S("weight", "Weight", 0.1, 1, 0.01, 0.55), S("show", "Shown", 0, 1, 0.01, 1)] },
  { id: "packed_blocks", name: "Packed Blocks", cat: "Grid", kind: "cell", draw: packedBlocks, about: "Rounded blocks of mixed sizes packed into a grid with even gaps.",
    params: [seed(9), S("cols", "Grid", 4, 30, 1, 12), S("max", "Largest", 1, 6, 1, 4), S("radius", "Rounding", 0, 1, 0.01, 0.4), S("gap", "Gap", 2, 30, 1, 8)] },
  { id: "jitter_squares", name: "Jitter Squares", cat: "Grid", kind: "cell", draw: jitterSquares, about: "A calm grid of squares that comes loose towards the middle.",
    params: [seed(5), S("n", "Grid", 4, 30, 1, 12), S("jitter", "Jitter", 0, 1.5, 0.01, 0.7), S("focus", "Focus", 0.3, 4, 0.05, 1.5), S("rotate", "Turn", 0, 1, 0.01, 0.6), S("size", "Size", 0.3, 1, 0.01, 0.75), S("outline", "Outline", 0, 1, 1, 1), S("weight", "Line", 0.5, 8, 0.1, 2.5)] },
  { id: "triangle_mosaic", name: "Triangle Mosaic", cat: "Grid", kind: "cell", draw: triangleMosaic, about: "Squares halved into triangles, strict order at the edges dissolving to chance.",
    params: [seed(9), S("n", "Grid", 2, 20, 1, 8), S("chaos", "Chaos", 0, 1, 0.01, 0.7), S("fill", "Filled", 0, 1, 0.01, 0.5), S("rule", "Rule", 0, 1, 1, 0)] },

  { id: "flow_lines", name: "Flow Lines", cat: "Flow", kind: "cell", draw: flowLines, about: "Evenly spaced streamlines through a smooth field: each stops before touching another.",
    params: [seed(3), S("scale", "Scale", 1, 6, 1, 2), S("curl", "Curl", 0, 3, 0.01, 1), S("turn", "Turn", 0, 1, 0.01, 0), S("spacing", "Spacing", 6, 50, 1, 20), S("length", "Length", 10, 400, 5, 200), S("weight", "Line", 0.5, 6, 0.1, 1.6)] },
  { id: "dash_field", name: "Dash Field", cat: "Flow", kind: "cell", draw: dashField, about: "A grid of short strokes turned by a smooth field, so streams appear across it.",
    params: [seed(6), S("n", "Grid", 8, 70, 1, 24), S("length", "Length", 0.2, 2, 0.01, 0.8), S("scale", "Scale", 1, 6, 1, 2), S("curl", "Curl", 0, 3, 0.01, 1), S("turn", "Turn", 0, 1, 0.01, 0), S("vary", "Vary", 0, 1, 1, 1), S("weight", "Line", 0.5, 8, 0.1, 2)] },
  { id: "interference", name: "Interference Lines", cat: "Flow", kind: "cell", draw: interference, about: "Horizontal lines pushed up and down by waves spreading from a few sources.",
    params: [seed(4), S("lines", "Lines", 10, 140, 1, 36), S("sources", "Sources", 1, 5, 1, 2), S("freq", "Rings", 2, 40, 1, 10), S("amp", "Height", 0, 60, 1, 14), S("weight", "Line", 0.4, 5, 0.1, 1.4)] },
  { id: "pulse_lines", name: "Pulse Lines", cat: "Flow", kind: "cell", draw: pulseLines, about: "Stacked noise lines that rise in the middle, each hiding the ones behind it.",
    params: [seed(7), S("lines", "Lines", 8, 90, 1, 30), S("height", "Height", 0, 300, 1, 120), S("width", "Spread", 0.08, 0.6, 0.01, 0.2), S("detail", "Detail", 2, 14, 1, 7), S("weight", "Line", 0.5, 5, 0.1, 1.6)] },
  { id: "contour_lines", name: "Contour Lines", cat: "Flow", kind: "cell", draw: contourLines, about: "Horizontal lines bent by smooth noise, like a map's contours.",
    params: [seed(8), S("lines", "Lines", 8, 120, 1, 28), S("amp", "Height", 0, 120, 1, 40), S("scale", "Scale", 1, 8, 1, 3), S("weight", "Line", 0.4, 5, 0.1, 1.3)] },

  { id: "warped_grid", name: "Warped Grid", cat: "Distortion", kind: "cell", draw: warpedGrid, about: "A square grid pushed around by smooth noise.",
    params: [seed(5), S("n", "Grid", 3, 50, 1, 12), S("amp", "Warp", 0, 120, 1, 45), S("scale", "Scale", 1, 6, 1, 2), S("weight", "Line", 0.4, 5, 0.1, 1.4)] },
  { id: "ripple_grid", name: "Ripple Grid", cat: "Distortion", kind: "cell", draw: rippleGrid, about: "A grid rippled by rings of waves from one or more centres.",
    params: [seed(2), S("n", "Grid", 4, 60, 1, 16), S("centres", "Centres", 1, 4, 1, 1), S("waves", "Waves", 1, 24, 1, 7), S("amp", "Height", 0, 60, 0.5, 24), S("lines", "Lines only", 0, 1, 1, 0), S("weight", "Line", 0.4, 5, 0.1, 1.3)] },
  { id: "woven_grid", name: "Woven Grid", cat: "Distortion", kind: "cell", draw: wovenGrid, about: "A warped grid whose cells are filled with fine lines, turning cell by cell like a weave.",
    params: [seed(12), S("n", "Grid", 2, 14, 1, 6), S("warp", "Warp", 0, 0.45, 0.01, 0.22), S("density", "Lines", 2, 24, 1, 7), S("frame", "Frame", 0, 1, 1, 0), S("weight", "Line", 0.3, 4, 0.1, 1.2)] },

  { id: "cube_field", name: "Cube Field", cat: "Isometric", kind: "cell", draw: cubeField, about: "Isometric cubes raised to heights from smooth noise, like a little landscape.",
    params: [seed(4), S("n", "Grid", 4, 20, 1, 9), S("height", "Height", 0, 10, 1, 5), S("scale", "Scale", 1, 4, 1, 2), S("rough", "Rough", 0, 1, 0.01, 0.5), S("gaps", "Gaps", 0, 1, 0.01, 0), S("shade", "Shade", 0, 1, 1, 1), S("weight", "Line", 0.4, 4, 0.1, 1.2)] },

  { id: "node_garden", name: "Node Garden", cat: "Organic", kind: "cell", draw: nodeGarden, about: "Points joined to their near neighbours into a web.",
    params: [seed(6), S("nodes", "Nodes", 10, 400, 1, 110), S("reach", "Reach", 20, 250, 1, 110), S("even", "Even", 0, 1, 0.01, 0.5), S("dot", "Dot", 0, 14, 0.5, 4), S("vary", "Vary", 0, 1, 1, 1), S("weight", "Line", 0.3, 4, 0.1, 0.9)] },
  { id: "wobbly_circles", name: "Wobbly Circles", cat: "Organic", kind: "cell", draw: wobblyCircles, about: "Rings drawn by an unsteady hand, gone over more than once.",
    params: [seed(5), S("n", "Grid", 1, 8, 1, 3), S("rings", "Rings", 1, 14, 1, 6), S("wobble", "Wobble", 0, 1, 0.01, 0.4), S("passes", "Passes", 1, 4, 1, 2), S("weight", "Line", 0.4, 5, 0.1, 1.4)] },
  { id: "lissajous", name: "Lissajous Field", cat: "Organic", kind: "cell", draw: lissajousField, about: "A grid of Lissajous figures, the phase drifting from one to the next.",
    params: [S("n", "Grid", 1, 8, 1, 4), S("a", "Across", 1, 9, 1, 3), S("b", "Down", 1, 9, 1, 2), S("phase", "Phase", 0, 1, 0.01, 0.25), S("drift", "Drift", 0, 1, 0.01, 0.3), S("size", "Size", 0.4, 1, 0.01, 0.86), S("weight", "Line", 0.4, 5, 0.1, 1.5)] },

  { id: "bar_burst", name: "Bar Burst", cat: "Radial", kind: "stamp", draw: barBurst, about: "Hard-edged bars bursting from the centre, frayed at both ends.",
    params: [seed(5), S("bars", "Bars", 8, 240, 1, 90), S("inner", "Hole", 0, 0.7, 0.01, 0.16), S("length", "Length", 0.1, 1, 0.01, 0.85), S("fray", "Fray", 0, 1, 0.01, 0.6), S("width", "Width", 0.05, 1, 0.01, 0.55), S("scatter", "Scatter", 0, 1, 0.01, 0.2)] },
  { id: "nested_polygons", name: "Nested Polygons", cat: "Radial", kind: "stamp", draw: nestedPolygons, about: "Polygons inside polygons, each turned and shrunk a little.",
    params: [S("sides", "Sides", 3, 12, 1, 6), S("count", "Count", 2, 80, 1, 28), S("twist", "Twist", -30, 30, 0.5, 5), S("shrink", "Shrink", 0.8, 0.99, 0.001, 0.93), S("fill", "Filled", 0, 1, 1, 0), S("weight", "Line", 0.4, 6, 0.1, 1.8)] },
  { id: "golden_bloom", name: "Golden Bloom", cat: "Radial", kind: "stamp", draw: goldenBloom, about: "Dots placed by the golden angle, the way seeds pack in a sunflower.",
    params: [S("count", "Dots", 30, 2500, 10, 700), S("angle", "Angle", 135, 140, 0.01, 137.51), S("size", "Size", 0.2, 3, 0.05, 1.4), S("grow", "Grow", 0, 1, 0.01, 0.6)] },
  { id: "halftone_sphere", name: "Halftone Sphere", cat: "Radial", kind: "stamp", draw: halftoneSphere, about: "A lit ball drawn only with dots of different sizes.",
    params: [S("n", "Dots", 10, 90, 1, 42), S("lx", "Light across", -1, 1, 0.01, -0.45), S("ly", "Light down", -1, 1, 0.01, -0.55), S("gamma", "Contrast", 0.3, 3, 0.05, 1.1), S("min", "Floor", 0, 0.4, 0.01, 0.04)] },
  { id: "noise_rings", name: "Noise Rings", cat: "Radial", kind: "stamp", draw: noiseRings, about: "Nested circles bent by noise, like growth rings.",
    params: [seed(3), S("rings", "Rings", 3, 70, 1, 26), S("noise", "Noise", 0, 1.5, 0.01, 0.45), S("detail", "Detail", 1, 10, 1, 3), S("flow", "Flow", 0, 4, 0.05, 1), S("weight", "Line", 0.4, 5, 0.1, 1.5)] },
  { id: "rose_curves", name: "Rose Curves", cat: "Radial", kind: "stamp", draw: roseCurves, about: "Rose curves layered, inset and turned into a petalled knot.",
    params: [S("n", "Petals", 1, 12, 1, 5), S("d", "Divide", 1, 12, 1, 3), S("layers", "Layers", 1, 24, 1, 8), S("inset", "Inset", 0, 1, 0.01, 0.6), S("twist", "Twist", -20, 20, 0.5, 4), S("weight", "Line", 0.4, 4, 0.1, 1.1)] },
];
export const shapeById = new Map(SHAPES.map((s) => [s.id, s]));

// A shape as SVG text, in the given ink and paper colours.
export function shapeSVG(id, values, C = { ink: "#000", paper: "#fff" }) {
  const sh = shapeById.get(id);
  const p = {};
  for (const [k, , , , , d] of sh.params) p[k] = values?.[k] ?? d;
  const R = rng(p.seed ?? 1);
  const body = sh.draw(p, C, R);
  if (sh.kind === "stamp")
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-500 -500 1000 1000"><rect x="-500" y="-500" width="1000" height="1000" fill="${C.paper}"/>${body}</svg>`;
  // Nine copies, so whatever crosses an edge returns on the other side. The cube field draws
  // past its own edges in the right order, so it needs only one.
  const offs = sh.id === "cube_field" ? [[0, 0]] : [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000"><rect width="1000" height="1000" fill="${C.paper}"/>`
    + (offs.length === 1 ? body : `<defs><g id="t">${body}</g></defs>${offs.map(([a, b]) => `<use href="#t" x="${a * 1000}" y="${b * 1000}"/>`).join("")}`)
    + `</svg>`;
}
