import { bake } from "./material.js";

self.onmessage = (e) => {
  const { id, mask, n, palette, material, strength, full } = e.data;
  const t0 = performance.now();
  try {
    const out = bake(new Uint8ClampedArray(mask), n, palette, material, { strength, full });
    out.ms = Math.round(performance.now() - t0);
    const transfer = ["alb", "nrm", "dir", "orm", "height", "rough", "ao", "metal", "opacity", "wear", "variation", "colormask", "shade"].filter((k) => out[k]).map((k) => out[k].buffer);
    self.postMessage({ id, ok: true, out }, transfer);
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(err && err.stack || err) });
  }
};
