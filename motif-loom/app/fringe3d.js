// The rug's fringe as real yarn, for the 3D view's 3D threads: warp ends come out of the rug's end,
// seven to a tassel, are tied together in an overhand knot and fan out, loose and fraying, on the
// floor. Everything is geometry: each yarn is its own tube, all the way through the knot.

// The centre line of a tight overhand knot along x, in bundle radii: a loose one whose ends were
// pulled, as a rope with thickness, until it would not go further.
const KNOT = [[-2.1,-0.17,0.07],[-1.07,-0.24,0.07],[-0.22,-0.81,0.07],[0.41,-1.44,-0.4],[1.14,-1.49,-1.11],[1.85,-0.99,-1.65],[2.37,-0.12,-1.76],[2.54,0.82,-1.43],[2.4,1.48,-0.66],[1.93,1.68,0.22],[1.29,1.35,0.94],[0.66,0.64,1.34],[0.36,0.27,1.52],[-0.27,-0.49,1.83],[-0.95,-1.23,1.65],[-1.43,-1.78,0.94],[-1.57,-1.97,-0.06],[-1.39,-1.66,-1.01],[-0.86,-1.03,-1.61],[-0.15,-0.3,-1.67],[0.58,0.22,-1.18],[1.22,0.15,-0.4],[2.1,-0.15,0.02]];

const TAU = Math.PI * 2, SIDES = 8, SEGS = 64, YARNS = 7;
const mix = (a, b, t) => a + (b - a) * t;
const sst = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const catmull = (P, t) => {
  const n = P.length - 1, x = Math.min(n - 1e-6, Math.max(0, t * n)), i = Math.floor(x), f = x - i;
  const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(n, i + 2)];
  return [0, 1, 2].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f));
};
// A frame carried along a line without twisting about it.
function frames(P, n0) {
  const T = P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)]; return unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]); });
  let N = n0;
  return T.map((t) => { const d = dot(N, t); N = unit([N[0] - d * t[0], N[1] - d * t[1], N[2] - d * t[2]]); return { t, n: N, b: cross(t, N) }; });
}
function resample(P, n) {
  const L = [0];
  for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2]));
  const out = [], len = L[L.length - 1];
  for (let i = 0, j = 0; i <= n; i++) {
    const s = (len * i) / n;
    while (j < P.length - 2 && L[j + 1] < s) j++;
    const f = (s - L[j]) / Math.max(1e-9, L[j + 1] - L[j]);
    out.push(P[j].map((x, k) => mix(x, P[j + 1][k], f)));
  }
  return { P: out, len };
}

// runs: each a stretch of rug edge { len, at(s) -> [x, z] }, s 0..1, with the rug on the right.
// L: fringe length; cm: model units per centimetre; floorY; lift(x, z): how far the rug is raised.
// Returns the yarns (interleaved, see STRIDE) and the loose fibres standing off them (lines).
export const STRIDE = 13; // position 3, normal 3, tangent 3, round 1, along (cm) 1, light 1, tone 1
export function buildFringe({ runs, L, cm, floorY, lift, closed = false, seed = 1 }) {
  let sd = (seed * 7919 + 13) >>> 0;
  const rnd = () => ((sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0) / 4294967296), rs = () => rnd() * 2 - 1;
  const total = runs.reduce((a, r) => a + r.len, 0);
  // Yarn 1.8 mm thick, a tassel about every 1.9 cm; finer when the fringe is too short to knot,
  // coarser on a very big rug (no more than 230 tassels).
  let u = Math.min(cm, L / 4.2);
  u = Math.max(u, total / 230 / 1.9);
  const r0 = 0.09 * u, a0 = 2.7 * r0;
  const counts = runs.map((r) => Math.max(3, Math.round(r.len / (1.9 * u))));
  const tassels = counts.reduce((a, b) => a + b, 0), yarns = tassels * YARNS;
  const V = new Float32Array(yarns * (SEGS + 1) * (SIDES + 1) * STRIDE), I = new Uint32Array(yarns * SEGS * SIDES * 6);
  const FZ = 90, TIP = 12, F = new Float32Array(yarns * (FZ + TIP) * 4 * 8);
  let vo = 0, io = 0, fo = 0, base = 0;
  runs.forEach((run, ri) => {
    const n = counts[ri], pitch = run.len / n;
    for (let k = 0; k < n; k++) {
      const s = (k + 0.5) / n, e = 1e-3;
      const p = run.at(s), q0 = run.at(closed ? s - e : Math.max(0, s - e)), q1 = run.at(closed ? s + e : Math.min(1, s + e));
      const al = unit([q1[0] - q0[0], 0, q1[1] - q0[1]]), out = [al[2], 0, -al[0]]; // along the edge; away from the rug
      const up = lift(p[0], p[1]);
      // Each tassel tied by hand: the knot a little nearer or further, rolled, some tied the other way.
      const a = a0 * (0.94 + 0.14 * rnd()), roll = rnd() * TAU, hand = rnd() < 0.5 ? -1 : 1, cr = Math.cos(roll), sr = Math.sin(roll);
      const kx = 0.75 * u + 2.4 * a + 0.35 * u * rnd(), kz = 0.16 * u * rs(), yaw = 0.16 * rs();
      const K = KNOT.map(([x, y, z]) => [x * a, (y * cr - z * hand * sr) * a, (y * sr + z * hand * cr) * a]);
      const low = Math.min(...K.map((q) => q[1])), ky = floorY + a * 0.98 - low;
      for (const q of K) { q[0] += kx; q[1] += ky; q[2] += kz + (q[0] - kx) * yaw; }
      const inX = K[0][0], end = K[K.length - 1];
      // The bundle's own line through the knot, finely.
      const C = []; for (let i = 0; i <= 60; i++) C.push(catmull(K, i / 60));
      const fr = frames(C, [0, 1, 0]), lf = fr[60];
      const rootY = floorY + 0.0085;
      const off = []; // the yarns' places in the bundle: one in the middle, six round it
      for (let j = 0; j < YARNS; j++) { const w = ((j - 1) / 6) * TAU + 0.3 * roll; off.push(j ? [Math.cos(w) * 1.9 * r0, Math.sin(w) * 1.9 * r0] : [0, 0]); }
      const turn = 0.9 * rs();
      const place = (i, j) => { const f = fr[i], w = (turn * i) / 60, o = off[j], y = o[0] * Math.cos(w) - o[1] * Math.sin(w), z = o[0] * Math.sin(w) + o[1] * Math.cos(w); return [0, 1, 2].map((c) => C[i][c] + f.n[c] * y + f.b[c] * z); };
      const lanes = (i) => { const o = [...Array(YARNS).keys()].sort((x, y) => place(i, x)[2] - place(i, y)[2]), l = []; o.forEach((j, x) => { l[j] = x; }); return l; };
      const laneIn = lanes(0), laneOut = lanes(60), tone0 = 0.96 + 0.06 * rnd();
      const fan = (0.75 + 0.35 * rnd()) * pitch, lean = 0.28 * u * rs();
      for (let j = 0; j < YARNS; j++) {
        const pts = [], A = place(0, j), z0 = ((laneIn[j] + 0.5) / YARNS - 0.5) * pitch;
        // Out of the rug's end and gathered into the knot.
        for (let i = 0; i < 9; i++) {
          const t = i / 9, g = t * t * (3 - 2 * t);
          pts.push([mix(-0.35 * u, A[0], t), mix(rootY, A[1], g) - 0.1 * u * Math.sin(Math.PI * t) * rnd() * 0.3, mix(z0, A[2], g)]);
        }
        const nRoot = pts.length;
        for (let i = 0; i <= 60; i += 1) pts.push(place(i, j));
        const nKnot = pts.length, E = pts[nKnot - 1];
        // Loose on the floor beyond it, fanned out, each with its own bend and length.
        const len = Math.max(0.6 * u, (L - end[0]) * (0.8 + 0.22 * rnd())), ln = laneOut[j] / (YARNS - 1) - 0.5 + 0.1 * rs();
        const w1 = rs() * 0.16 * u, w2 = rs() * 0.1 * u, f1 = 1.2 + rnd(), p1 = rnd() * TAU, pile = rnd() * 1.7 * r0, hump = rnd() < 0.3 ? rnd() * 0.22 * u : 0;
        for (let i = 1; i <= 22; i++) {
          const t = i / 22, g = sst(0, 0.5, t);
          const side = ln * fan * (0.35 * Math.sqrt(t) + 0.75 * t) + lean * t * t + (w1 * Math.sin(p1 + t * f1 * TAU * 0.6) - w1 * Math.sin(p1)) * t + w2 * Math.sin(t * 9 + p1) * t;
          const fy = floorY + r0 * 1.02 + pile * (1 - t) + hump * Math.sin(Math.PI * t) ** 2;
          pts.push([E[0] + len * (t - 0.05 * Math.abs(ln) * t * t), mix(E[1], fy, g), E[2] + side + (E[2] - kz) * 0.2 * t]);
        }
        const R = resample(pts, SEGS), tf = frames(R.P, [0, 1, 0]), r = r0 * (0.93 + 0.14 * rnd()), tone = tone0 * (0.95 + 0.09 * rnd());
        const knotA = (nRoot - 1), phase = rnd() * TAU;
        // How far along (0..1) the knot runs, for the shade between yarns pressed together.
        const D = [0]; for (let i = 1; i < pts.length; i++) D.push(D[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
        const ka = D[knotA] / R.len, kb = D[nKnot - 1] / R.len;
        const world = (q) => { const x = q[0], z = q[2]; const h = up * (1 - sst(0, 1, x / L)); return [p[0] + out[0] * x + al[0] * z, q[1] + h, p[1] + out[2] * x + al[2] * z]; };
        const dir = (d) => [out[0] * d[0] + al[0] * d[2], d[1], out[2] * d[0] + al[2] * d[2]];
        for (let i = 0; i <= SEGS; i++) {
          const t = i / SEGS, c = R.P[i], f = tf[i], W = world(c), Tn = dir(f.t);
          const bound = sst(ka * 0.3, ka, t) * (1 - sst(kb, kb + 0.16, t));
          // The bundle's middle here, to know which side of the yarn is pressed against the others.
          let bc = null;
          if (bound > 0) { const x = Math.min(60, Math.max(0, Math.round(((t - ka) / Math.max(1e-6, kb - ka)) * 60))); bc = C[x]; }
          const thick = r * (1 - 0.08 * bound) * (t > 0.985 ? 0.55 : 1);
          for (let m = 0; m <= SIDES; m++) {
            const th = (m / SIDES) * TAU, cs = Math.cos(th), sn = Math.sin(th);
            const N = [0, 1, 2].map((x) => f.n[x] * cs + f.b[x] * sn);
            let ao = 1;
            if (bc) { const o = [c[0] - bc[0], c[1] - bc[1], c[2] - bc[2]], ol = Math.hypot(...o); ao = mix(1, ol > r * 0.5 ? mix(0.3, 1, sst(-0.5, 0.75, dot(N, o) / ol)) : 0.35, bound); }
            ao *= mix(0.45, 1, sst(-0.2 * r0, 4 * r0, c[1] + N[1] * r - floorY));
            ao *= mix(0.4, 1, sst(0, 0.7 * u, c[0])); // in under the rug's edge
            const Nw = dir(N);
            V[vo++] = W[0] + Nw[0] * thick; V[vo++] = W[1] + Nw[1] * thick; V[vo++] = W[2] + Nw[2] * thick;
            V[vo++] = Nw[0]; V[vo++] = Nw[1]; V[vo++] = Nw[2]; V[vo++] = Tn[0]; V[vo++] = Tn[1]; V[vo++] = Tn[2];
            V[vo++] = th + phase; V[vo++] = (t * R.len) / u; V[vo++] = ao; V[vo++] = tone;
          }
          if (i < SEGS) for (let m = 0; m < SIDES; m++) {
            const x = base + i * (SIDES + 1) + m, y = x + SIDES + 1;
            I[io++] = x; I[io++] = y; I[io++] = x + 1; I[io++] = x + 1; I[io++] = y; I[io++] = y + 1;
          }
        }
        base += (SEGS + 1) * (SIDES + 1);
        // Loose fibres: short ones standing off all along, and the cut end coming apart.
        for (let q = 0; q < FZ + TIP; q++) {
          const tip = q >= FZ, i = tip ? SEGS : Math.floor((0.04 + 0.95 * rnd()) * SEGS), f = tf[i], c = R.P[i], th = rnd() * TAU;
          const N = [0, 1, 2].map((x) => f.n[x] * Math.cos(th) + f.b[x] * Math.sin(th));
          const l = (tip ? 0.16 + 0.3 * rnd() : 0.05 + 0.2 * rnd() * rnd()) * u, d = tip ? 0.45 * rnd() : 0.55 + 0.5 * rnd(), sg = tip || rnd() < 0.6 ? 1 : -1;
          const at = (g) => { const h = l * g * d * (1 - 0.35 * g), o = [0, 1, 2].map((x) => c[x] + N[x] * (r * (tip ? 0.5 : 0.9) + h) + f.t[x] * l * g * sg * (tip ? 1 : 0.9)); o[1] = Math.max(o[1], floorY + 0.1 * r0); return world(o); };
          const Nw = dir(N), P3 = [at(0), at(0.5), at(1)];
          for (const [g, z] of [[0, 0], [1, 0.5], [1, 0.5], [2, 1]]) {
            F[fo++] = P3[g][0]; F[fo++] = P3[g][1]; F[fo++] = P3[g][2]; F[fo++] = Nw[0]; F[fo++] = Nw[1]; F[fo++] = Nw[2]; F[fo++] = z; F[fo++] = tone;
          }
        }
      }
    }
  });
  return { V, I, F: F.subarray(0, fo), r: r0, u, tassels };
}

// The bound edge: wool yarn wrapped over the rug's rolled edge, round and round, a little slanted.
// runs as above, all the way round; b: the edge's radius (its middle is b in from the edge, at y 0).
export function buildBinding({ runs, cm, floorY, lift, b, closed = false, seed = 1 }) {
  let sd = (seed * 4243 + 7) >>> 0;
  const rnd = () => ((sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0) / 4294967296);
  const total = runs.reduce((a, r) => a + r.len, 0), N1 = 14, S1 = 6;
  const r0 = Math.max(0.12 * cm, total / 3200 / 1.75), counts = runs.map((r) => Math.max(8, Math.round(r.len / (1.75 * r0))));
  const wraps = counts.reduce((a, c) => a + c, 0);
  const V = new Float32Array(wraps * (N1 + 1) * (S1 + 1) * STRIDE), I = new Uint32Array(wraps * N1 * S1 * 6);
  let vo = 0, io = 0, base = 0;
  runs.forEach((run, ri) => {
    const n = counts[ri];
    for (let k = 0; k < n; k++) {
      const s = (k + 0.5) / n, e = 1e-3;
      const p = run.at(s), q0 = run.at(closed ? s - e : Math.max(0, s - e)), q1 = run.at(closed ? s + e : Math.min(1, s + e));
      const al = unit([q1[0] - q0[0], 0, q1[1] - q0[1]]), out = [al[2], 0, -al[0]], up = lift(p[0], p[1]);
      const r = r0 * (0.94 + 0.14 * rnd()), reach = 2.1 + 0.35 * rnd(), tone = 0.9 + 0.16 * rnd(), jig = (rnd() - 0.5) * 0.5 * r0, phase = rnd() * TAU;
      const P = [[-reach * b - 1.2 * r, b - 1.5 * r, -1.6 * r0], [-reach * b, b + 0.55 * r, -1.2 * r0]];
      for (let i = 0; i <= 12; i++) { const th = mix(1.65, -1.5, i / 12), R = b + 0.6 * r; P.push([-b + Math.cos(th) * R, Math.max(floorY + 0.25 * r, Math.sin(th) * R), mix(-0.9, 1.1, i / 12) * r0 + jig]); }
      const L = resample(P, N1), f = frames(L.P, [0, 0, 1]);
      const dir = (d) => [out[0] * d[0] + al[0] * d[2], d[1], out[2] * d[0] + al[2] * d[2]];
      for (let i = 0; i <= N1; i++) {
        const c = L.P[i], Tn = dir(f[i].t);
        for (let m = 0; m <= S1; m++) {
          const th = (m / S1) * TAU, Nl = [0, 1, 2].map((x) => f[i].n[x] * Math.cos(th) + f[i].b[x] * Math.sin(th)), Nw = dir(Nl);
          // Dark where a wrap presses on the next, and where it dives into the pile.
          const ao = mix(1, 0.4, Nl[2] * Nl[2]) * mix(0.35, 1, sst(0, 2.2, i)) * mix(0.5, 1, sst(floorY, 0, c[1]));
          const x = c[0] + Nl[0] * r, y = c[1] + Nl[1] * r + up, z = c[2] + Nl[2] * r;
          V[vo++] = p[0] + out[0] * x + al[0] * z; V[vo++] = y; V[vo++] = p[1] + out[2] * x + al[2] * z;
          V[vo++] = Nw[0]; V[vo++] = Nw[1]; V[vo++] = Nw[2]; V[vo++] = Tn[0]; V[vo++] = Tn[1]; V[vo++] = Tn[2];
          V[vo++] = th + phase; V[vo++] = ((i / N1) * L.len) / cm; V[vo++] = ao; V[vo++] = tone;
        }
        if (i < N1) for (let m = 0; m < S1; m++) { const x = base + i * (S1 + 1) + m, y = x + S1 + 1; I[io++] = x; I[io++] = y; I[io++] = x + 1; I[io++] = x + 1; I[io++] = y; I[io++] = y + 1; }
      }
      base += (N1 + 1) * (S1 + 1);
    }
  });
  return { V, I, r: r0, wraps };
}

// ---- Shaders ----------------------------------------------------------------------

// Depth from the light, packed into a colour; and the fringe seen from above, for the soft dark
// it leaves on the floor where it rests.
export const VS_DEPTH = `
attribute vec3 aP; uniform mat4 uS; varying float vD;
void main() { vec3 p = aP; /*BEND*/ gl_Position = uS * vec4(p, 1.0); vD = gl_Position.z * 0.5 + 0.5; }`;
export const FS_DEPTH = `
precision highp float; varying float vD;
void main() { vec4 e = fract(vD * vec4(1.0, 255.0, 65025.0, 16581375.0)); gl_FragColor = e - e.yzww * vec4(1.0 / 255.0, 1.0 / 255.0, 1.0 / 255.0, 0.0); }`;
// The room the 3D threads are lit in: daylight from a large window on the light's side (soft, a
// little warm where it falls direct, strongest in a pool round the rug), a pale ceiling, and the
// floor's warm light coming back up.
export const ROOM_GLSL = `
const vec3 KEY = vec3(1.3, 1.2, 1.07);
vec3 roomFill(vec3 n, vec3 up, vec3 l) {
  float win = 0.5 + 0.5 * dot(n, normalize(l + up * 0.25));
  return mix(vec3(0.17, 0.125, 0.09), vec3(0.25, 0.26, 0.285), 0.5 + 0.5 * dot(n, up)) + vec3(0.17, 0.185, 0.215) * win * win;
}
float pool(vec3 p, vec3 up, vec3 l) {
  vec3 r = normalize(cross(up, l)), u = cross(l, r);
  vec2 q = vec2(dot(p, r), dot(p, u)) - vec2(0.15, 0.05);
  // The window's glazing bars, blurred by its distance to a faint dimming.
  float bars = 1.0 - 0.2 * exp(-pow(q.x / 0.13, 2.0)) - 0.14 * exp(-pow((q.y + 0.1) / 0.13, 2.0));
  return mix(0.3, 1.0, smoothstep(2.1, 0.6, length(q * vec2(1.0, 1.35)))) * bars;
}`;
// Share of the light reaching a point: 12 taps, turned per pixel so the edge is soft, not stepped.
export const SHADOW_GLSL = `
uniform sampler2D tSh; uniform mat4 uS; uniform float uShOn; uniform float uShT;
float shDepth(vec2 p) { return dot(texture2D(tSh, p), vec4(1.0, 1.0 / 255.0, 1.0 / 65025.0, 1.0 / 16581375.0)); }
float lightAt(vec3 p, float spread, float bias) {
  if (uShOn < 0.5) return 1.0;
  vec3 q = (uS * vec4(p, 1.0)).xyz * 0.5 + 0.5;
  if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) return 1.0;
  float a0 = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853, s = 0.0;
  for (int i = 0; i < 12; i++) {
    float f = (float(i) + 0.5) / 12.0, a = a0 + float(i) * 2.39996;
    s += step(q.z - bias, shDepth(q.xy + vec2(cos(a), sin(a)) * sqrt(f) * spread * uShT));
  }
  return s / 12.0;
}
// The same for the floor, from a window rather than a lamp: crisp where the rug touches, softer
// the higher the thing that casts it.
float lightSoft(vec3 p, float bias) {
  if (uShOn < 0.5) return 1.0;
  vec3 q = (uS * vec4(p, 1.0)).xyz * 0.5 + 0.5;
  if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) return 1.0;
  float a0 = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853, s = 0.0, bz = 0.0, bn = 0.0;
  for (int i = 0; i < 12; i++) {
    float f = (float(i) + 0.5) / 12.0, a = a0 + float(i) * 2.39996, d = shDepth(q.xy + vec2(cos(a), sin(a)) * sqrt(f) * 0.008);
    if (d < q.z - bias) { bz += d; bn += 1.0; }
  }
  if (bn < 0.5) return 1.0;
  float spread = clamp((q.z - bz / bn) * 0.3, 1.5 * uShT, 0.011);
  for (int i = 0; i < 20; i++) {
    float f = (float(i) + 0.5) / 20.0, a = a0 + float(i) * 2.39996;
    s += step(q.z - bias, shDepth(q.xy + vec2(cos(a), sin(a)) * sqrt(f) * spread));
  }
  return s / 20.0;
}`;
export const VS_YARN = `
attribute vec3 aP; attribute vec3 aN; attribute vec3 aT; attribute vec4 aQ;
uniform mat4 uProj; uniform mat4 uView; uniform mat4 uModel;
varying vec3 vM; varying vec3 vP; varying vec3 vN; varying vec3 vT; varying vec4 vQ;
void main() {
  vec3 p = aP, n = aN, t = aT; /*BEND*/
  vec4 w = uModel * vec4(p, 1.0); mat3 m = mat3(uModel[0].xyz, uModel[1].xyz, uModel[2].xyz);
  vM = aP; vP = w.xyz; vN = m * n; vT = m * t; vQ = aQ;
  gl_Position = uProj * uView * w;
}`;
export const FS_YARN = `
precision highp float;
uniform vec3 uL; uniform vec3 uCam; uniform vec3 uCol; uniform float uR; uniform float uPx; uniform mat4 uModel;
varying vec3 vM; varying vec3 vP; varying vec3 vN; varying vec3 vT; varying vec4 vQ;
${SHADOW_GLSL}${ROOM_GLSL}
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
float h1(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec3 N = normalize(vN), T = normalize(vT - N * dot(N, vT)), O = cross(T, N);
  vec3 V = normalize(uCam - vP), L = normalize(uL);
  // Pixels across the yarn: the finest detail fades out before it would shimmer.
  float px = uPx * uR * 2.0 / length(uCam - vP), see = smoothstep(2.5, 7.0, px), fine = smoothstep(14.0, 40.0, px);
  // Three plies twisted together, one turn every 8 mm: each a smaller round cord with a groove
  // between it and the next, and its own fibres running the length of it.
  float ph = (3.0 * vQ.x - 6.2831853 * 3.0 / 0.8 * vQ.y) / 6.2831853, c = fract(ph) * 2.0 - 1.0, ply = floor(ph);
  vec3 across = normalize(O * (3.0 / 0.09) - T * (6.2831853 * 3.0 / 0.8));
  float fib = vn(vec2(c * 7.0 + ply * 13.0, vQ.y * 5.0)) - 0.5, fib2 = vn(vec2(c * 19.0 + ply * 7.0, vQ.y * 14.0 + c * 3.0)) - 0.5;
  vec3 Nb = normalize(N + across * (c * 0.75 * see + (fib * 1.3 + fib2 * 1.5) * fine));
  float groove = mix(0.9, 1.0 - 0.45 * pow(abs(c), 4.0), see);
  float sun = lightAt(vM + normalize((vec4(N, 0.0) * uModel).xyz) * uR * 0.6, 1.6, 0.0007);
  float w = 0.35, ndl = max((dot(Nb, L) + w) / (1.0 + w), 0.0) * mix(0.25, 1.0, smoothstep(-0.25, 0.25, dot(N, L)));
  vec3 alb = uCol * vQ.w * (1.0 + (fib * 0.3 + fib2 * 0.34) * mix(0.3, 1.0, fine)) * (0.9 + 0.2 * vn(vec2(vQ.y * 1.3, vQ.w * 91.0)));
  float ao = vQ.z * groove;
  // Light reaching a groove or the next yarn has come through dyed cotton: shade is deeper in colour.
  vec3 deep = alb * mix(alb / max(max(alb.r, alb.g), max(alb.b, 0.02)), vec3(1.0), ao);
  vec3 fd = normalize(T + across * 0.0 + O * 0.7); vec3 H = normalize(L + V); float th = dot(fd, H);
  float sheen = pow(sqrt(max(1.0 - th * th, 0.0)), 18.0) * 0.05 * ndl;
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0) * 0.16;
  vec3 up = normalize(uModel[1].xyz); vec3 key = KEY * pool(vP, up, L);
  vec3 col = deep / 3.14159 * ndl * 2.9 * key * mix(0.5, 1.0, ao) * sun + deep * roomFill(Nb, up, L) * ao * mix(0.75, 1.0, sun) + (sheen * key * sun + alb * rim * 0.5) * ao;
  gl_FragColor = vec4(pow(aces(col), vec3(1.0 / 2.2)), 1.0);
}`;
export const VS_FUZZ = `
attribute vec3 aP; attribute vec3 aN; attribute vec2 aQ;
uniform mat4 uProj; uniform mat4 uView; uniform mat4 uModel; uniform vec3 uCam; uniform vec3 uL; uniform float uPx; uniform float uR;
varying float vA; varying float vLit;
void main() {
  vec3 p = aP, n = aN; /*BEND*/
  vec4 w = uModel * vec4(p, 1.0); n = mat3(uModel[0].xyz, uModel[1].xyz, uModel[2].xyz) * n;
  // A fibre is far finer than a pixel: as faint as the share of the pixel it would cover.
  float px = uPx * uR * 2.0 / length(uCam - w.xyz);
  vA = clamp(px / 24.0, 0.0, 0.7) * (1.0 - 0.75 * aQ.x); vLit = (0.45 + 0.55 * max(dot(n, normalize(uL)), 0.0)) * aQ.y;
  gl_Position = uProj * uView * w;
}`;
export const FS_FUZZ = `
precision highp float; uniform vec3 uCol; varying float vA; varying float vLit;
void main() { gl_FragColor = vec4(pow(uCol, vec3(1.0 / 2.2)) * (0.55 + 0.45 * vLit), vA); }`;
