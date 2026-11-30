// Small helpers shared by the Studio, the material baker, the fur groom and the hair tools.

export const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

// "#rrggbb" (or "#rgb", with or without the #) as [r, g, b] from 0 to 1; anything else gives the
// fallback colour.
export function hexRGB(h, fallback = "#888888") {
  let s = typeof h === "string" ? h.trim() : "";
  if (/^#[0-9a-f]{3}$/i.test(s)) s = s.replace(/[0-9a-f]/gi, "$&$&");
  s = s.replace(/^#/, "");
  if (!/^[0-9a-f]{6}/i.test(s)) return fallback === h ? [0.5, 0.5, 0.5] : hexRGB(fallback);
  const n = parseInt(s.slice(0, 6), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

// The same, from 0 to 255.
export const hex255 = (h, fallback) => hexRGB(h, fallback).map((v) => Math.round(v * 255));

// A well-mixed number from 0 to 1 for two integers (grid cells, strand indices).
export function hash2(a, b) {
  let h = (Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0; h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0;
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
