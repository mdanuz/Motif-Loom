// Colour-theory palettes in OKLCH, a space where equal steps look equally different.
//
// A scheme picks hues around the wheel; roles then follow the 60-30-10 rule:
//   Ground (about 60% of the tile): the dominant colour, calm (lower chroma).
//   Fill A (about 30%): the secondary colour.
//   Fill B and Ink (about 10%): accents. Ink carries the drawing, so it gets the strongest
//   lightness contrast with the ground.
// Every colour is mapped into sRGB by lowering chroma, never by clipping, so hues stay true.

export const SCHEMES = {
  monochrome: { label: "Monochromatic", hues: [0, 0, 0] },
  analogous: { label: "Analogous", hues: [0, 30, -30] },
  complementary: { label: "Complementary", hues: [0, 180, 180] },
  split: { label: "Split-complementary", hues: [0, 150, 210] },
  triadic: { label: "Triadic", hues: [0, 120, 240] },
  square: { label: "Square (tetradic)", hues: [0, 90, 180, 270] },
};

const MOODS = {
  muted: { label: "earthy", c: 0.55 },
  balanced: { label: "balanced", c: 0.8 },
  vivid: { label: "vivid", c: 1 },
};

function oklabToLinear(L, a, b) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}

const inGamut = (rgb) => rgb.every((v) => v >= -1e-4 && v <= 1 + 1e-4);

// Lower chroma until the colour fits sRGB, keeping its lightness and hue.
export function lch(L, C, hDeg) {
  const h = (hDeg * Math.PI) / 180;
  let lo = 0, hi = C;
  if (!inGamut(oklabToLinear(L, C * Math.cos(h), C * Math.sin(h)))) {
    for (let k = 0; k < 18; k++) {
      const mid = (lo + hi) / 2;
      if (inGamut(oklabToLinear(L, mid * Math.cos(h), mid * Math.sin(h)))) lo = mid; else hi = mid;
    }
    C = lo;
  }
  const rgb = oklabToLinear(L, C * Math.cos(h), C * Math.sin(h));
  const g = (v) => {
    const x = Math.min(1, Math.max(0, v));
    return Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055));
  };
  return "#" + rgb.map((v) => g(v).toString(16).padStart(2, "0")).join("");
}

export function hexToOklab(hex) {
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}

const dE = (x, y) => { const p = hexToOklab(x), q = hexToOklab(y); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };

// Is the palette readable? Ink must stand clear of the ground, and both fills must be told
// apart from the ground and from each other. Returns a list of problems (empty when fine).
export function checkPalette([ground, ink, a, b]) {
  const L = (h) => hexToOklab(h)[0], out = [];
  if (Math.abs(L(ground) - L(ink)) < 0.35) out.push("Ink is close to the ground in lightness, so lines may get lost.");
  if (dE(ground, a) < 0.09) out.push("Fill A is hard to tell from the ground.");
  if (dE(ground, b) < 0.09) out.push("Fill B is hard to tell from the ground.");
  if (dE(a, b) < 0.07) out.push("Fill A and Fill B look alike.");
  return out;
}

const pick = (a, r) => a[Math.floor(r() * a.length)];

// One palette from colour theory. opts: scheme key or "any", ground "light" | "dark" | "any",
// mood key or "any", hue in degrees (random if left out). Returns { colours, name }.
export function generate(opts = {}, r = Math.random) {
  // A random hue can land a fill on top of the ground (yellow and cream, say); try again then.
  let best = null;
  for (let t = 0; t < 12; t++) {
    const p = generateOnce(opts, r);
    const bad = checkPalette(p.colours).length;
    if (!best || bad < best.bad) best = { ...p, bad };
    if (!bad) break;
  }
  return { colours: best.colours, name: best.name };
}

function generateOnce(opts, r) {
  const schemeKey = opts.scheme && opts.scheme !== "any" ? opts.scheme : pick(Object.keys(SCHEMES), r);
  const moodKey = opts.mood && opts.mood !== "any" ? opts.mood : pick(["muted", "muted", "balanced", "balanced", "vivid"], r);
  const scheme = SCHEMES[schemeKey], mood = MOODS[moodKey];
  // With no ground asked for, about one palette in four gets a mid-tone, coloured ground (terracotta,
  // teal, ochre) instead of the usual pale or deep one, so palettes don't all read as cream or black.
  const mid = (!opts.ground || opts.ground === "any") && schemeKey !== "monochrome" && r() < 0.25;
  const light = opts.ground === "light" ? true : opts.ground === "dark" ? false : r() < 0.5;
  const base = opts.hue ?? r() * 360;
  const jit = () => (r() - 0.5) * 12; // a few degrees off the exact angle reads as less mechanical
  const [h0, h1, h2, h3] = scheme.hues.map((d) => base + d);
  const c = mood.c;
  const gl = (r() - 0.5) * 0.1, gc = 0.6 + 0.9 * r(); // ground lightness and chroma vary a little
  let ground, ink, a, b;
  if (mid) {
    const third = scheme.hues.length > 3 ? h3 : h2;
    ground = lch(0.58 + gl, 0.11 * c * gc, h0);
    ink = lch(light ? 0.95 : 0.17, 0.04 * c, h0 + jit());
    a = lch(0.84, 0.1 * c, h1 + jit());
    b = lch(0.36, 0.12 * c, third + jit());
    return { colours: [ground, ink, a, b], name: `${scheme.label}, coloured ground, ${mood.label}` };
  }
  if (schemeKey === "monochrome") {
    // One hue, told apart by lightness and chroma only.
    ground = lch((light ? 0.86 : 0.27) + gl, 0.05 * c * gc, h0);
    ink = lch(light ? 0.25 : 0.88, 0.09 * c, h0 + jit());
    a = lch(light ? 0.64 : 0.47, 0.14 * c, h0 + jit());
    b = lch(light ? 0.48 : 0.64, 0.1 * c, h0 + jit());
  } else {
    // Ground takes the base hue, softly; Fill A the second hue; Fill B the third (or the fourth
    // in a square scheme). Ink sits on the far side of lightness, in the hue that contrasts most.
    const third = scheme.hues.length > 3 ? h3 : h2;
    ground = lch((light ? 0.88 : 0.28) + gl, (light ? 0.04 : 0.07) * c * gc, h0);
    a = lch(light ? 0.62 : 0.55, 0.15 * c, h1 + jit());
    b = lch(light ? 0.72 : 0.42, 0.12 * c, third + jit());
    ink = lch(light ? 0.26 : 0.86, (light ? 0.08 : 0.1) * c, (schemeKey === "analogous" ? h0 : h1) + jit());
    if (scheme.hues.length > 3) ink = lch(light ? 0.26 : 0.86, 0.1 * c, h2 + jit());
  }
  return { colours: [ground, ink, a, b], name: `${scheme.label}, ${light ? "light" : "dark"} ground, ${mood.label}` };
}

// Tone-on-tone: three colours just off the ground (same hue, a little lighter or darker), for an
// underlay pattern that adds depth without competing with the main motif.
// strength scales the lightness step (1 for an underlay, about 2 for a texture you should see).
export function tonal(ground, r = Math.random, strength = 1) {
  const [L, A, B] = hexToOklab(ground);
  const C = Math.hypot(A, B), h = (Math.atan2(B, A) * 180) / Math.PI;
  const dir = L > 0.55 ? -1 : 1, s = (0.75 + 0.5 * r()) * strength;
  return [lch(L + dir * 0.11 * s, C * 1.2 + 0.01, h), lch(L + dir * 0.06 * s, C * 1.1 + 0.01, h), lch(L + dir * 0.085 * s, C + 0.015, h + 8)];
}

// Extra colour sets (2 and 3) that belong with set 1: same scheme, the wheel turned a little.
export function companions(colours, count, r = Math.random) {
  const out = [];
  for (let s = 0; s < count; s++) {
    const turn = (s + 1) * (r() < 0.5 ? 30 : -30);
    for (const hex of colours.slice(1)) {
      const [L, A, B] = hexToOklab(hex);
      const C = Math.hypot(A, B), h = (Math.atan2(B, A) * 180) / Math.PI;
      out.push(lch(L, C, h + turn));
    }
  }
  return out;
}

// ---- Gradient helpers -------------------------------------------------------------------

const toLch = (hex) => { const [L, A, B] = hexToOklab(hex); return [L, Math.hypot(A, B), (Math.atan2(B, A) * 180) / Math.PI]; };

// Mix two colours in OKLab (even-looking steps, no muddy grey middle).
export function mixHex(a, b, t) {
  const p = hexToOklab(a), q = hexToOklab(b);
  const [L, A, B] = p.map((v, i) => v + (q[i] - v) * t);
  return lch(L, Math.hypot(A, B), (Math.atan2(B, A) * 180) / Math.PI);
}

// The colour a gradient runs to. mix: "partner" (toward the other colour given), "hue" (turned
// round the wheel) or "light" (lighter if dark, darker if light). amt 0..1 sets how far.
export function gradientEnd(hex, partner, mix, amt) {
  if (mix === "partner" && partner) return mixHex(hex, partner, amt);
  const [L, C, h] = toLch(hex);
  if (mix === "hue") return lch(L, Math.max(C, 0.06), h + 120 * amt);
  return lch(Math.min(0.97, Math.max(0.08, L + (L > 0.55 ? -0.45 : 0.45) * amt)), C, h);
}
