// Colour gradients: any colour of the palette can run into a second colour across the whole piece
// (the rug, or the tile). Stored on the project as colourGrads[paletteIndex] = { type, to, angle,
// mid }:
//   type   "linear" or "radial"
//   to     the colour it runs into
//   angle  for linear: the direction, in degrees (0 runs left to right, 90 top to bottom)
//   mid    0..1: where the half-way colour falls (0.5 even; lower brings the end colour in sooner)
// Every pixel of that colour keeps its own light and shade (stitches, tufts, wear) and takes the
// gradient's colour at its place. A tile repeats, so on a tile a linear gradient runs out and back
// across or down and a radial one is centred, so the repeat stays seamless.

const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const rgbOf = (hex) => [1, 3, 5].map((o) => lin(parseInt(hex.slice(o, o + 2), 16) / 255));

export const gradsOn = (grads) => !!grads && Object.values(grads).some((g) => g?.type);

// Where a point (u, v in 0..1 across the piece) falls along the gradient, 0..1.
export function gradT(g, u, v, decal) {
  let t;
  if (g.type === "radial") t = Math.min(1, Math.hypot(u - 0.5, v - 0.5) / (decal ? 0.5 : Math.SQRT1_2));
  else if (decal) {
    const a = ((g.angle ?? 90) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), r = (Math.abs(c) + Math.abs(s)) / 2;
    t = Math.min(1, Math.max(0, 0.5 + ((u - 0.5) * c + (v - 0.5) * s) / (2 * r)));
  } else {
    // A repeating tile: out and back, across or down only.
    const down = Math.round(((((g.angle ?? 90) % 180) + 180) % 180) / 90) === 1;
    t = 1 - Math.abs(2 * (down ? v : u) - 1);
  }
  const m = Math.min(0.95, Math.max(0.05, g.mid ?? 0.5));
  t = t < m ? (0.5 * t) / m : 0.5 + (0.5 * (t - m)) / (1 - m);
  return t * t * (3 - 2 * t) * 0.35 + t * 0.65; // a little easing at the ends
}

// Recolour RGBA pixels in place. zoneAt(i) gives each pixel's palette index (or -1 for none).
// Each pixel is scaled by (gradient colour / flat colour), channel by channel in linear light,
// so whatever shading it has stays.
export function applyGrads(d, n, palette, grads, decal, zoneAt) {
  if (!gradsOn(grads)) return;
  const G = [];
  for (const [k, g] of Object.entries(grads)) {
    if (!g?.type || !palette[+k] || !g.to) continue;
    const from = rgbOf(palette[+k]), to = rgbOf(g.to);
    G[+k] = { g, from, to };
  }
  // The gradient position is smooth, so it is worked out on a coarse grid and looked up.
  const S = 128, tabs = new Map();
  const tab = (k) => {
    if (tabs.has(k)) return tabs.get(k);
    const T = new Float32Array(S * S), { g } = G[k];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) T[y * S + x] = gradT(g, (x + 0.5) / S, (y + 0.5) / S, decal);
    tabs.set(k, T);
    return T;
  };
  const enc = new Uint8ClampedArray(4096), dec = new Float32Array(256);
  for (let i = 0; i < 256; i++) dec[i] = lin(i / 255);
  for (let i = 0; i < 4096; i++) { const c = i / 4095; enc[i] = 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055) + 0.5; }
  for (let y = 0; y < n; y++) {
    const ty = Math.min(S - 1, Math.floor((y / n) * S));
    for (let x = 0; x < n; x++) {
      const i = y * n + x, k = zoneAt(i);
      const Z = k >= 0 ? G[k] : undefined;
      if (!Z) continue;
      const t = tab(k)[ty * S + Math.min(S - 1, Math.floor((x / n) * S))], p = i * 4;
      for (let c = 0; c < 3; c++) {
        const f = Z.from[c], want = f + (Z.to[c] - f) * t;
        const v = dec[d[p + c]] * (f > 0.002 ? want / f : 1) + (f > 0.002 ? 0 : want * 0.9);
        d[p + c] = enc[Math.min(4095, Math.round(Math.min(1, v) * 4095))];
      }
    }
  }
}
