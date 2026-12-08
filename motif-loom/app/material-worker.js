import { bake } from "./material.js";

self.onmessage = (e) => {
  const { id, masks, n, pic, palette, material, strength, full, real, grads } = e.data;
  const t0 = performance.now();
  try {
    const out = bake(masks.map((b) => new Uint8ClampedArray(b)), n, palette, material, { strength, full, real, grads, pic: pic && new Uint8ClampedArray(pic) });
    out.ms = Math.round(performance.now() - t0);
    const transfer = ["alb", "nrm", "dir", "orm", "height", "rough", "ao", "metal", "opacity", "wear", "variation", "colormask", "colormask2", "colormask3", "shade", "loft", "furView", "relief", "flow", "strands"].filter((k) => out[k]).map((k) => out[k].buffer);
    self.postMessage({ id, ok: true, out }, transfer);
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(err && err.stack || err) });
  }
};
