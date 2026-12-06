// Bakes a small lit swatch for every material preset, for the Material panel buttons.
//
//   node tools/make_material_icons.mjs            (writes raw maps to tools/.icon_raw)
//   python -I tools/make_material_icons.py        (lights them and writes app/icons/*.png)
//
// Run both again after adding or changing a preset.
import { mkdirSync, writeFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath, pathToFileURL } from "url";

const here = dirname(fileURLToPath(import.meta.url));
const M = await import(pathToFileURL(join(here, "..", "app", "material.js")).href);
const out = join(here, ".icon_raw");
mkdirSync(out, { recursive: true });

// A simple 2 x 2 repeat with all three zones: a ring (ink), a disc inside it (fill A),
// a centre dot (ink) and small diamonds between the motifs (fill B).
const n = 512, mask = new Uint8ClampedArray(n * n * 4);
const cover = (d, w) => Math.max(0, Math.min(1, 0.5 - d / w));
for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
  const u = ((x + 0.5) / n) * 2, v = ((y + 0.5) / n) * 2;
  const cu = u - Math.floor(u) - 0.5, cv = v - Math.floor(v) - 0.5, r = Math.hypot(cu, cv);
  const aa = 2 / (n / 2);
  const ring = cover(Math.abs(r - 0.33) - 0.045, aa), dot = cover(r - 0.06, aa);
  const disc = cover(r - 0.27, aa) * (1 - dot);
  const du = Math.abs(u - Math.floor(u + 0.5)), dv = Math.abs(v - Math.floor(v + 0.5));
  const diamond = cover(du + dv - 0.11, aa);
  const i = (y * n + x) * 4;
  const ink = Math.max(ring, dot), f1 = disc * (1 - ink), f2 = diamond * (1 - ink) * (1 - f1);
  mask[i] = ink * 255; mask[i + 1] = f1 * 255; mask[i + 2] = f2 * 255; mask[i + 3] = 255;
}

// Representative colours for each preset (the button shows the material, not the user's palette).
const PAL = {
  flat: ["#14305e", "#e0b84f", "#25549a", "#0d2042"], embroidery: ["#14305e", "#e0b84f", "#25549a", "#0d2042"],
  cross: ["#e8dcc2", "#7a1f1d", "#2e6f66", "#c8553d"], goldwork: ["#1b3a4b", "#e0b84f", "#7e2c2a", "#efe0b3"],
  applique: ["#e8d9b0", "#7a1f1d", "#2e6f66", "#b5892f"], brocade: ["#431a4f", "#e6c67b", "#7b2f7b", "#2b1033"],
  knit: ["#d8cfae", "#7a1f1d", "#2e6f66", "#1f4b46"], crewel: ["#3b2a1e", "#e9dcc0", "#a8452b", "#d9a441"],
  netlace: ["#f4f1e8", "#ffffff", "#efeadf", "#e4ddcc"], guipure: ["#cfdcb8", "#d9e5c2", "#c9d6b0", "#bccaa2"],
  crochet: ["#f6f3ea", "#fbf8f0", "#f1ede2", "#e8e3d6"], rug: ["#7a1f1d", "#e8d9b0", "#2a2422", "#b5892f"],
  mosaic: ["#39b6b0", "#10343d", "#e9f0dc", "#1c7f8c"], cloisonne: ["#0f2b5b", "#d8b24a", "#c0392b", "#2e8b57"],
  inlay: ["#3a3d42", "#d4af37", "#c0c0c0", "#b87333"], leather: ["#7a4a2a", "#5a3218", "#8c5a35", "#6b3e22"],
  wood: ["#a0703f", "#7a5230", "#a87a48", "#946634"], glazetile: ["#f1ead8", "#1f3b6e", "#2f7fbf", "#e3a33b"],
  printed: ["#e8dcc2", "#1f4f7a", "#c8553d", "#7fb0c2"], stone: ["#8a8478", "#b9b2a3", "#6e695f", "#9c9281"],
  sculpted: ["#1f3b4d", "#e8d9b0", "#2a2422", "#b5892f"], fur: ["#d9c7a8", "#3b2a1e", "#8a5a34", "#f2e8d6"],
  plush: ["#c98b5a", "#5a3218", "#f0dcc0", "#8c5a35"], shag: ["#e9e1d0", "#7a1f1d", "#b5892f", "#2a2422"],
  velvet: ["#4a0f24", "#d9a441", "#7b2f7b", "#2b1033"], tipped: ["#3a3532", "#1c1a19", "#6b6560", "#2a2624"],
  soumak: ["#7a1f1d", "#e8d9b0", "#1f3b4d", "#b5892f"], hooked: ["#2f4a3a", "#e8d9b0", "#a8452b", "#d9a441"],
  shyrdak: ["#a8322b", "#efe3c8", "#1f2a44", "#d9a441"], jute: ["#b8955f", "#4a3524", "#e3d3b0", "#8a6a42"],
  loop: ["#d8cdb8", "#5a4a3a", "#a89880", "#8a7a66"], hilo: ["#cfc6b4", "#4a5a6a", "#8a9aa8", "#e8e0d0"],
  viscose: ["#2a3f6b", "#d9c9a8", "#8a9fc4", "#c8a85a"], moss: ["#5d7a2e", "#2f4a1c", "#9fae4a", "#7c8f3a"],
};

const index = {};
// Pass preset keys to bake only those (node tools/make_material_icons.mjs fur shag); default all.
const only = process.argv.slice(2);
for (const key of Object.keys(M.MATERIAL_PRESETS).filter((k) => !only.length || only.includes(k))) {
  const mat = { ...M.presetMaterial(key), scale: 2.2 }; // bigger stitches so they read at icon size
  const pal = PAL[key] || PAL.flat;
  const o = M.bake(mask, n, pal, mat, { strength: 1.4 });
  writeFileSync(join(out, `${key}.alb`), o.alb);
  writeFileSync(join(out, `${key}.nrm`), o.nrm);
  writeFileSync(join(out, `${key}.orm`), o.orm);
  index[key] = { n, cut: o.cut };
}
writeFileSync(join(out, "index.json"), JSON.stringify(index));
console.log(`baked ${Object.keys(index).length} presets`);
