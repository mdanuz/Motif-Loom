// Fur markings: where the second colour (Ink) dyes the coat, as a function of the tile
// coordinate (u, v). Periodic, so the maps tile. Shared by the command-line fur baker (the
// Painter fur generator) and the Fur groom view, so the live view shows the same markings.
// Returns [ink, 0, pale] in 0..1, or null for no markings.
export const MARKINGS = ["none", "stripes", "tiger", "spots", "rosettes", "patches", "classic", "tortie", "calico"];

// The markings' angle in degrees (S.markAngle; older settings: markTurn 90). Tiger stripes are drawn
// at any angle; the other markings, which are made from repeating waves, turn to the nearest
// quarter turn (0 or 90), the only turns that still tile.
export const markAngle = (S) => ((((S.markAngle ?? (S.markTurn === 90 ? 90 : 0)) % 180) + 180) % 180);
export function marksFn(S) {
  const ang = markAngle(S);
  if (S.markings !== "tiger" && Math.round(ang / 90) % 2 === 1 && !S._turned) {
    const f = marksFn({ ...S, _turned: true });
    return f && ((u, v) => f(v, u));
  }
  const T = Math.PI * 2, ms = Math.max(1, Math.round(S.markScale ?? 3)), seed = (S.seed ?? 1) * 1.37;
  const h2 = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7 + seed * 74.7) * 43758.5453; return s - Math.floor(s); };
  // Soft periodic noise (a sum of waves whole numbers of times round the tile, so it tiles): -1..1.
  const wave = (k, sd) => {
    const W = [];
    for (let q = 0; q < 12; q++) {
      let a = Math.round((h2(q, sd) - 0.5) * 2 * k), b = Math.round((h2(sd, q + 3) - 0.5) * 2 * k);
      if (!a && !b) a = 1;
      W.push([a, b, T * h2(q + sd, 11), 1 / (1 + q * 0.2)]);
    }
    const tot = W.reduce((t, w) => t + w[3], 0);
    return (u, v) => W.reduce((t, [a, b, ph, w]) => t + w * Math.sin(T * (a * u + b * v) + ph), 0) / tot * 2.2;
  };
  const warp = wave(2, 5), blot = wave(Math.max(2, ms), 9), fine = wave(ms * 3, 13), big = wave(Math.max(1, ms - 1), 21), big2 = wave(Math.max(1, ms - 1), 33);
  return {
    // Classic (blotched) tabby: broad dark swirls round a few centres, bent by a slow warp.
    classic: (u, v) => {
      const k = Math.max(1, Math.round(ms / 3)), cu = u * k + 0.1 * warp(u, v), cv = v * k + 0.1 * warp(v, u);
      const d = Math.hypot(cu - Math.floor(cu) - 0.5, cv - Math.floor(cv) - 0.5);
      return [Math.sin(T * (3 * d) + 0.8 * blot(u, v)) > 0.55 ? 1 : 0, 0, 0];
    },
    // Tortoiseshell: black and orange (Pale) mixed in fine, uneven mottles (the coat is the black).
    tortie: (u, v) => [0, fine(u, v) + 0.7 * blot(u, v) > 0.15 ? 1 : 0, 0],
    // Calico: separate black (Markings) and orange (Pale) patches on a white coat.
    calico: (u, v) => {
      const a = big(u, v), b = big2(u, v);
      return a > 0.45 ? [1, 0, 0] : b > 0.4 ? [0, 1, 0] : [0, 0, 0];
    },
    stripes: (u, v) => [Math.sin(T * (ms * u + 0.3 * Math.sin(T * v * 2 + seed))) > 0 ? 1 : 0, 0, 0],
    tiger: S.markings === "tiger" ? tigerStripes(ms, S.seed ?? 1, Math.round(ang)) : null,
    spots: (u, v) => {
      const k = ms * 2, cu = u * k, cv = v * k, i = Math.floor(cu), j = Math.floor(cv);
      const ox = 0.3 + 0.4 * h2(i, j), oy = 0.3 + 0.4 * h2(j + 7, i), r = 0.12 + 0.1 * h2(i + 3, j + 5);
      return [Math.hypot(cu - i - ox, cv - j - oy) < r ? 1 : 0, 0, 0];
    },
    rosettes: (u, v) => {
      const k = ms + 1, cu = u * k, cv = v * k, i = Math.floor(cu), j = Math.floor(cv);
      const ox = 0.5 + 0.15 * (h2(i, j) - 0.5), oy = 0.5 + 0.15 * (h2(j, i + 9) - 0.5), d = Math.hypot(cu - i - ox, cv - j - oy);
      return [d > 0.2 && d < 0.32 && Math.sin(Math.atan2(cv - j - oy, cu - i - ox) * 3 + T * h2(i, j)) > -0.5 ? 1 : 0, 0, d <= 0.2 ? 1 : 0];
    },
    patches: (u, v) => [Math.sin(T * u + seed) * Math.sin(T * v) + 0.4 * Math.sin(T * (2 * u + v) + seed) > 0.45 ? 1 : 0, 0, 0],
  }[S.markings] || null;
}

// Tiger stripes, drawn as strokes the way they grow on a tiger: separate stripes, each a band
// that swells in the middle and tapers to a point at both ends, bends a little along its length
// and hooks at the tips. Many fork into a Y (a branch leaving below the middle, tapering off to
// one side), some are doubled (two thinner stripes side by side that merge at one end), and short
// dashes and broken stripes sit between them. Widths and spacing vary stripe to stripe.
// `angle` turns the stripes (0: they run along v, the tile's height); each stripe is drawn at that
// angle and wrapped around the tile, so any angle still tiles. Stripe centres are spread so
// neighbours keep about one stripe spacing apart across the stripes. Drawn once into a periodic
// R x R raster, then looked up per point.
const tigerCache = new Map();
function tigerStripes(ms, seed, angle = 0) {
  const key = `${ms}|${seed}|${angle}`;
  if (tigerCache.has(key)) return tigerCache.get(key);
  const R = 1024, img = new Float32Array(R * R);
  let st = (Math.floor(seed * 9973) ^ 0x9e3779b9) >>> 0;
  const rnd = () => { st = (st + 0x6d2b79f5) >>> 0; let t = st; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const rr = (a, b) => a + (b - a) * rnd();
  const th = (angle * Math.PI) / 180, A = [Math.sin(th), Math.cos(th)], C = [Math.cos(th), -Math.sin(th)];   // along, across
  // A disc of radius r (in tile units) with a soft edge one pixel wide, wrapped around the tile.
  const disc = (cx, cy, r) => {
    const rp = r * R, x0 = Math.floor((cx * R) - rp - 1), x1 = Math.ceil((cx * R) + rp + 1), y0 = Math.floor((cy * R) - rp - 1), y1 = Math.ceil((cy * R) + rp + 1);
    for (let y = y0; y <= y1; y++) {
      const yy = ((y % R) + R) % R, dy = y + 0.5 - cy * R;
      for (let x = x0; x <= x1; x++) {
        const d = Math.hypot(x + 0.5 - cx * R, dy), a = rp + 0.5 - d;
        if (a <= 0) continue;
        const i = yy * R + (((x % R) + R) % R);
        if (a > img[i]) img[i] = Math.min(1, a);
      }
    }
  };
  // A stroke in the stripe's own frame (x across, y along, around centre c), turned into the tile.
  const stroke = (c, pt, wid, len) => {
    const steps = Math.max(24, Math.ceil(len * R * 1.2));
    for (let k = 0; k <= steps; k++) {
      const t = k / steps, [x, y] = pt(t), w = wid(t);
      if (w > 0.4 / R) disc(c[0] + x * C[0] + y * A[0], c[1] + x * C[1] + y * A[1], w);
    }
  };
  // Swells in the middle and tapers to points; a little ragged along the edge.
  const taper = (t, p, ph, rag) => Math.pow(Math.max(0, Math.sin(Math.PI * t)), p) * (1 + rag * Math.sin(ph + t * 23) * Math.sin(ph * 1.7 + t * 9));
  const K = Math.max(3, Math.round(ms * 2 + 2)), gap = 1 / K, Lavg = 0.6;
  // Stripe centres: thrown at random, kept if no other is closer than about one spacing across
  // the stripes (or half a stripe's length along them), measured round the tile.
  const centres = [], want = Math.round(K * 1.7);
  for (let tries = 0; tries < 3000 && centres.length < want; tries++) {
    const c = [rnd(), rnd()];
    const ok = centres.every((o) => {
      let du = c[0] - o[0], dv = c[1] - o[1];
      du -= Math.round(du); dv -= Math.round(dv);
      const a = du * C[0] + dv * C[1], b = du * A[0] + dv * A[1];
      return Math.hypot(a / (gap * 0.75), b / (Lavg * 0.4)) > 1;
    });
    if (ok) centres.push(c);
  }
  for (const c of centres) {
    const W = gap * rr(0.17, 0.3);                       // half-width at the widest
    const L = rr(0.45, 0.8), bend = rr(-0.7, 0.7) * gap, hook = rr(-0.45, 0.45) * gap, f = rr(0.6, 1.3), ph = rr(0, 6.28), lean = rr(-0.5, 0.5) * gap;
    const path = (t) => [lean * (t - 0.5) + bend * Math.sin(Math.PI * t * f + ph) * 0.5 + hook * Math.pow(Math.abs(2 * t - 1), 3) * Math.sign(2 * t - 1) + 0.015 * gap * Math.sin(t * 13 + ph), L * (t - 0.5)];
    const p = rr(0.3, 0.55);
    if (rnd() < 0.22) {
      // Double: two thinner stripes side by side, joined at one end.
      const sep = W * rr(1.6, 2.3), joinTop = rnd() < 0.5;
      for (const sd of [-1, 1]) {
        stroke(c, (t) => { const [x, y] = path(t); const open = joinTop ? Math.pow(t, 0.7) : Math.pow(1 - t, 0.7); return [x + sd * 0.5 * sep * open, y]; },
          (t) => W * 0.55 * taper(t, p, ph + sd, 0.06), L);
      }
    } else {
      stroke(c, path, (t) => W * taper(t, p, ph, 0.06), L);
    }
    // Forks: a branch leaving below the middle, tapering off to one side.
    if (rnd() < 0.55) {
      const tb = rr(0.3, 0.7), side = rnd() < 0.5 ? -1 : 1, bl = L * rr(0.25, 0.4), sweep = side * gap * rr(0.3, 0.55);
      const [bx, by] = path(tb), w0 = W * taper(tb, p, ph, 0) * rr(0.55, 0.8);
      stroke(c, (t) => [bx + sweep * Math.pow(t, 0.8), by + bl * t], (t) => w0 * Math.pow(1 - t, 0.9) * (0.6 + 0.4 * Math.sin(Math.PI * Math.min(1, t * 2 + 0.5))), bl);
    }
    // Now and then a short dash beside the stripe.
    if (rnd() < 0.3) {
      const dc = [c[0] + C[0] * gap * 0.5 * (rnd() < 0.5 ? -1 : 1), c[1] + C[1] * gap * 0.5], dl = rr(0.06, 0.14), dw = W * rr(0.35, 0.6), tilt = rr(-0.3, 0.3) * gap, oy = rr(-0.3, 0.3);
      stroke(dc, (t) => [tilt * t, oy + dl * (t - 0.5)], (t) => dw * taper(t, 0.6, 1, 0), dl);
    }
  }
  const fn = (u, v) => {
    const x = Math.min(R - 1, Math.floor((u - Math.floor(u)) * R)), y = Math.min(R - 1, Math.floor((v - Math.floor(v)) * R));
    return [img[y * R + x], 0, 0];
  };
  tigerCache.set(key, fn);
  if (tigerCache.size > 8) tigerCache.delete(tigerCache.keys().next().value);
  return fn;
}

// Markings that follow the hair. su, sv (S x S, NaN off the model) are coordinates laid on the
// model's surface by the Fur groom view: su runs along the hair and sv across it, in tiles. Drawn
// in them, stripes cross the hair everywhere (rings round a leg where the hair runs down it) and
// carry on over UV seams. Markings angle tilts them away from straight across (90 is straight).
export const followAngle = (S) => (markAngle(S) - 90 + 180) % 180;
export function followMask(S, su, sv, gs, n, out = null) {
  const f = marksFn({ ...S, markAngle: followAngle(S), markTurn: undefined });
  const mask = out || new Uint8ClampedArray(n * n * 4);
  const fr = (x) => x - Math.floor(x);
  for (let y = 0; y < n; y++) {
    const gy = ((y + 0.5) / n) * gs - 0.5, y0 = Math.max(0, Math.min(gs - 1, Math.floor(gy))), y1 = Math.min(gs - 1, y0 + 1), ty = Math.max(0, Math.min(1, gy - y0));
    for (let x = 0; x < n; x++) {
      const gx = ((x + 0.5) / n) * gs - 0.5, x0 = Math.max(0, Math.min(gs - 1, Math.floor(gx))), x1 = Math.min(gs - 1, x0 + 1), tx = Math.max(0, Math.min(1, gx - x0));
      // Bilinear over the corners that are on the model.
      let a = 0, b = 0, wt = 0;
      for (const [j, w] of [[y0 * gs + x0, (1 - tx) * (1 - ty)], [y0 * gs + x1, tx * (1 - ty)], [y1 * gs + x0, (1 - tx) * ty], [y1 * gs + x1, tx * ty]]) {
        if (w <= 0 || su[j] !== su[j]) continue;
        a += w * su[j]; b += w * sv[j]; wt += w;
      }
      const i = (y * n + x) * 4;
      mask[i + 3] = 255;
      if (!f || wt <= 0) { mask[i] = mask[i + 1] = mask[i + 2] = 0; continue; }
      const m = f(fr(a / wt), fr(b / wt));
      mask[i] = m[0] * 255; mask[i + 1] = m[1] * 255; mask[i + 2] = m[2] * 255;
    }
  }
  return mask;
}

// The groom file (groom.bin, written by the Fur groom view): S x S points of the model's UV
// layout (row 0 at the top, as in the maps), 8 bytes each: dx, dy (-1..1 as 0..255), combed
// amount w, length (0..2 as 0..255), density, clump, lift, cover. Density is the share of the
// coat's hairs grown there: 0..1 in older grooms; grooms saved with dens2 (meta) store 0..2 (as
// 0..255), so the Density brush can thicken the coat up to twice as dense as made.
export const GROOM_CH = ["dx", "dy", "w", "len", "dens", "clump", "lift", "cover"];
export function decodeGroom(bytes, S, T, key = "", densMax = 1) {
  const N = S * S, G = { S, T, key };
  for (const c of GROOM_CH) G[c] = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const o = i * 8;
    G.dx[i] = bytes[o] / 127.5 - 1; G.dy[i] = bytes[o + 1] / 127.5 - 1; G.w[i] = bytes[o + 2] / 255;
    G.len[i] = (bytes[o + 3] / 255) * 2; G.dens[i] = densMax === 1 ? bytes[o + 4] / 255 : (bytes[o + 4] === 128 ? 1 : (bytes[o + 4] / 255) * densMax); G.clump[i] = bytes[o + 5] / 255;
    G.lift[i] = bytes[o + 6] / 255; G.cover[i] = bytes[o + 7] > 0 ? 1 : 0;
  }
  return G;
}
